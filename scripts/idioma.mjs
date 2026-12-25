#!/usr/bin/env node
// Pone Atajo en inglés, o de vuelta en español: las skills, el manual del sistema (CLAUDE.md), el LEEME y los nombres de
// las carpetas de la persona. Lo que ella escribió no se toca: cambia el nombre del archivo, no lo que dice.
//
// Uso:
//   node scripts/idioma.mjs en    todo en inglés
//   node scripts/idioma.mjs es    de vuelta al español
//   node scripts/idioma.mjs       dice qué idioma está activo
//   Opciones: --solo-kit   deja quietas las carpetas de la persona (los instaladores, mientras actualizan)
//             --raiz <carpeta>
//
// El kit vive en español. Con "en", por cada par de idiomas/en/mapa.json que ya tiene su versión en inglés: guarda la
// skill en español en .atajo/idioma-es/ (fuera de git), quita su copia de .agents/skills/ y pone la de inglés en las dos
// carpetas. Con CLAUDE.md, AGENTS.md y LEEME.txt, lo mismo. Con "es" hace lo contrario. Nunca toca skills con prefijo mi-.
// Los nombres de las carpetas están en lib/lugares.mjs y los mueve mudanza.mjs, que nunca pisa ni borra.
// Correrlo dos veces deja lo mismo.

import fs from 'node:fs';
import path from 'node:path';
import {
  crearDatosFaltantes,
  encontrarRaiz,
  escribirEncima,
  escribirSiCambio,
  leerTexto,
  leerArgumentos,
  listarArchivos,
  rutaRelativa,
  esEjecucionDirecta,
  copiarCarpeta,
} from './lib/comun.mjs';
import { enIngles, hablarComo } from './lib/idiomas.mjs';
import { orden, otrosNombres, rutaDe } from './lib/lugares.mjs';
import { generarIndice } from './indice.mjs';
import { mudar, quedaAlgoSuelto, quedoEsperando } from './mudanza.mjs';
import { paraCodex } from './sincronizar-skills.mjs';

const NOMBRE_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

/** Carpeta donde quedan las skills en español mientras el inglés está activo. */
export function carpetaGuardada(raiz) {
  return path.join(raiz, '.atajo', 'idioma-es');
}

/** Lee y valida idiomas/<idioma>/mapa.json. */
export function leerMapa(raiz, idioma = 'en') {
  const ruta = path.join(raiz, 'idiomas', idioma, 'mapa.json');
  if (!fs.existsSync(ruta)) throw new Error(`no existe idiomas/${idioma}/mapa.json`);
  const mapa = JSON.parse(leerTexto(ruta));
  if (!mapa.skills || typeof mapa.skills !== 'object') throw new Error('mapa.json no tiene "skills"');
  if (!mapa.marca) throw new Error('mapa.json no tiene "marca"');
  for (const [es, otro] of Object.entries(mapa.skills)) {
    for (const nombre of [es, otro]) {
      if (typeof nombre !== 'string' || !NOMBRE_VALIDO.test(nombre) || nombre.startsWith('mi-')) {
        throw new Error(`mapa.json: nombre de skill no válido "${nombre}"`);
      }
    }
  }
  return mapa;
}

/** Verdadero si la carpeta tiene un SKILL.md con la marca del otro idioma. */
export function tieneMarca(carpeta, marca) {
  const ruta = path.join(carpeta, 'SKILL.md');
  return fs.existsSync(ruta) && leerTexto(ruta).includes(marca);
}

function listarRelativos(carpeta) {
  const salida = new Map();
  if (!fs.existsSync(carpeta)) return salida;
  const recorrer = (actual) => {
    for (const entrada of fs.readdirSync(actual, { withFileTypes: true })) {
      const completa = path.join(actual, entrada.name);
      if (entrada.isDirectory()) recorrer(completa);
      else salida.set(path.relative(carpeta, completa).split(path.sep).join('/'), completa);
    }
  };
  recorrer(carpeta);
  return salida;
}

function carpetasIguales(a, b) {
  const de = listarRelativos(a);
  const en = listarRelativos(b);
  if (de.size !== en.size) return false;
  for (const [rel, ruta] of de) {
    if (!en.has(rel) || !fs.readFileSync(ruta).equals(fs.readFileSync(en.get(rel)))) return false;
  }
  return true;
}

/** Copia una carpeta encima de otra solo si son distintas. Devuelve true si copió. */
function copiarSiCambia(de, a) {
  if (fs.existsSync(a) && carpetasIguales(de, a)) return false;
  fs.rmSync(a, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(a), { recursive: true });
  copiarCarpeta(de, a);
  return true;
}

function mover(de, a) {
  fs.rmSync(a, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(a), { recursive: true });
  try {
    fs.renameSync(de, a);
  } catch {
    copiarCarpeta(de, a);
    fs.rmSync(de, { recursive: true, force: true });
  }
}

function rutas(raiz, es, otro) {
  return {
    claudeEs: path.join(raiz, '.claude', 'skills', es),
    agentsEs: path.join(raiz, '.agents', 'skills', es),
    claudeOtro: path.join(raiz, '.claude', 'skills', otro),
    agentsOtro: path.join(raiz, '.agents', 'skills', otro),
    guardada: path.join(carpetaGuardada(raiz), es),
  };
}

/** Activa las skills del idioma (por ahora, "en"). Devuelve el informe. */
export function activarOtroIdioma(raiz, idioma = 'en') {
  const mapa = leerMapa(raiz, idioma);
  const informe = { cambiadas: [], yaEstaban: [], sinTraduccion: [], choques: [] };
  for (const [es, otro] of Object.entries(mapa.skills)) {
    const fuente = path.join(raiz, 'idiomas', idioma, 'skills', otro);
    if (!fs.existsSync(path.join(fuente, 'SKILL.md'))) {
      informe.sinTraduccion.push(es);
      continue;
    }
    const r = rutas(raiz, es, otro);
    // Una carpeta con el nombre en inglés que no es del kit (sin la marca) no se pisa.
    if (es !== otro && [r.claudeOtro, r.agentsOtro].some((c) => fs.existsSync(c) && !tieneMarca(c, mapa.marca))) {
      informe.choques.push(otro);
      continue;
    }
    let cambio = false;
    if (fs.existsSync(r.claudeEs) && !tieneMarca(r.claudeEs, mapa.marca)) {
      mover(r.claudeEs, r.guardada);
      cambio = true;
    }
    if (fs.existsSync(r.agentsEs) && !tieneMarca(r.agentsEs, mapa.marca)) {
      // La copia para Codex se regenera al volver; solo se guarda si no hay otra copia.
      if (fs.existsSync(r.guardada)) fs.rmSync(r.agentsEs, { recursive: true, force: true });
      else mover(r.agentsEs, r.guardada);
      cambio = true;
    }
    if (copiarSiCambia(fuente, r.claudeOtro)) cambio = true;
    if (copiarSiCambia(fuente, r.agentsOtro)) cambio = true;
    (cambio ? informe.cambiadas : informe.yaEstaban).push(otro);
  }
  return informe;
}

/** Vuelve al español. Devuelve el informe. */
export function activarEspanol(raiz, idioma = 'en') {
  const mapa = leerMapa(raiz, idioma);
  const informe = { cambiadas: [], yaEstaban: [], faltan: [] };
  for (const [es, otro] of Object.entries(mapa.skills)) {
    const r = rutas(raiz, es, otro);
    let cambio = false;
    for (const carpeta of [r.claudeOtro, r.agentsOtro]) {
      if (fs.existsSync(carpeta) && tieneMarca(carpeta, mapa.marca)) {
        fs.rmSync(carpeta, { recursive: true, force: true });
        cambio = true;
      }
    }
    if (fs.existsSync(r.guardada)) {
      // Si el kit ya trae la skill en español (por ejemplo, tras actualizar), esa es la más nueva.
      if (fs.existsSync(r.claudeEs)) fs.rmSync(r.guardada, { recursive: true, force: true });
      else {
        mover(r.guardada, r.claudeEs);
        cambio = true;
      }
    }
    if (fs.existsSync(r.claudeEs)) {
      if (copiarSiCambia(r.claudeEs, r.agentsEs)) cambio = true;
      (cambio ? informe.cambiadas : informe.yaEstaban).push(es);
    } else {
      informe.faltan.push(es);
    }
  }
  return informe;
}

/** El LEEME de la carpeta. En inglés se llama de otra manera, así que uno se guarda y el otro se pone. */
export function cambiarLeeme(raiz, a) {
  const [leeme, guardado] = [path.join(raiz, 'LEEME.txt'), path.join(carpetaGuardada(raiz), 'LEEME.txt')];
  const [ingles, fuente] = [path.join(raiz, 'Start here.txt'), path.join(raiz, 'idiomas', 'en', 'Start here.txt')];
  if (a === 'en') {
    if (!fs.existsSync(fuente)) return;
    if (fs.existsSync(leeme)) mover(leeme, guardado);
    fs.copyFileSync(fuente, ingles);
  } else {
    if (fs.existsSync(ingles) && /^ATAJO\r?\n/.test(leerTexto(ingles))) fs.rmSync(ingles);
    if (fs.existsSync(guardado) && !fs.existsSync(leeme)) mover(guardado, leeme);
    fs.rmSync(guardado, { force: true });
  }
}

const DEL_INGLES = /^# Atajo: operating manual/;
/** El manual del sistema y su copia para Codex. Mientras está el de inglés, el de español espera en .atajo/idioma-es/. */
export function cambiarManual(raiz, a) {
  const [manual, guardado, ingles] = [
    path.join(raiz, 'CLAUDE.md'),
    path.join(carpetaGuardada(raiz), 'CLAUDE.md'),
    path.join(raiz, 'idiomas', 'en', 'CLAUDE.md'),
  ];
  const estaElIngles = fs.existsSync(manual) && DEL_INGLES.test(leerTexto(manual));
  if (a === 'en') {
    if (!fs.existsSync(ingles)) return;
    if (fs.existsSync(manual) && !estaElIngles) {
      fs.mkdirSync(path.dirname(guardado), { recursive: true });
      fs.copyFileSync(manual, guardado);
    }
    escribirEncima(manual, fs.readFileSync(ingles));
  } else {
    if (estaElIngles && !fs.existsSync(guardado))
      throw new Error(
        'no encontré el CLAUDE.md en español. Recupéralo con git checkout -- CLAUDE.md o corre otra vez el instalador',
      );
    if (estaElIngles) {
      if (fs.existsSync(ingles) && leerTexto(manual) !== leerTexto(ingles)) {
        // lo había cambiado: su versión no se pierde
        const suyo = path.join(
          raiz,
          '.atajo',
          'de-antes',
          `programa-${new Date().toISOString().replace(/[:.]/g, '-')}`,
          'CLAUDE.md',
        );
        fs.mkdirSync(path.dirname(suyo), { recursive: true });
        fs.copyFileSync(manual, suyo);
      }
      escribirEncima(manual, fs.readFileSync(guardado));
    }
    fs.rmSync(guardado, { force: true });
  }
  if (fs.existsSync(manual)) escribirSiCambio(path.join(raiz, 'AGENTS.md'), paraCodex(leerTexto(manual)));
}

/** Los nombres de las carpetas van con el idioma de las skills. Si no, le hablaría de carpetas que no existen. */
export const carpetasAlReves = (raiz) => {
  const a = enIngles(raiz) ? 'en' : 'es';
  return (
    orden(raiz) !== a ||
    quedoEsperando(raiz) ||
    otrosNombres(a).some(([de]) => !de.includes('/') && fs.existsSync(path.join(raiz, de)))
  );
};

/** Le cambia el nombre a las carpetas de la persona. Devuelve lo que estaba abierto en otro programa y lo que tenía dos versiones. */
export function cambiarCarpetas(raiz, a) {
  if (quedaAlgoSuelto(raiz)) mudar(raiz); // de antes de la 1.0: primero se junta
  // Una plantilla sin tocar no se traduce: se quita, y abajo se crea la del otro idioma
  for (const datos of ['plantillas/datos', 'idiomas/en/datos'].map((d) => path.join(raiz, d))) {
    for (const modelo of listarArchivos(datos)) {
      const suya = path.join(raiz, rutaRelativa(datos, modelo));
      const texto = (r) => leerTexto(r).replace(/\r\n/g, '\n').trim();
      if (fs.existsSync(suya) && texto(suya) === texto(modelo)) fs.rmSync(suya);
    }
  }
  const { esperan, dobles } = mudar(raiz, { nombres: otrosNombres(a) });
  hablarComo(a === 'en');
  crearDatosFaltantes(raiz, a);
  if (fs.existsSync(rutaDe(raiz, 'conocimiento/indice.md'))) generarIndice(raiz);
  return { esperan, dobles };
}

/** Todo en el otro idioma. Con soloKit, las carpetas de la persona se quedan quietas. Devuelve lo que pasó con cada cosa. */
export function ponerIdioma(raiz, a, { soloKit = false } = {}) {
  const informe = a === 'en' ? activarOtroIdioma(raiz, 'en') : activarEspanol(raiz, 'en');
  cambiarManual(raiz, a);
  cambiarLeeme(raiz, a);
  const carpetas = soloKit ? { esperan: [], dobles: [] } : cambiarCarpetas(raiz, a);
  const guardadas = carpetaGuardada(raiz);
  if (a === 'es' && fs.existsSync(guardadas) && fs.readdirSync(guardadas).length === 0) fs.rmdirSync(guardadas);
  return { ...informe, ...carpetas };
}

/**
 * Quien lo usa en inglés copió encima una versión nueva (viene en español), o una actualización se cortó: vuelve al inglés.
 * Lo llaman el ícono y el inicio de sesión. Devuelve si había algo que reparar.
 */
export function repararIdioma(raiz) {
  const marca = path.join(raiz, '.atajo', 'en-ingles'); // la ponen los instaladores mientras actualizan
  const manual = path.join(raiz, 'CLAUDE.md');
  const llegoElEspanol = () =>
    fs.existsSync(path.join(raiz, '.claude/skills/arranque/SKILL.md')) ||
    (fs.existsSync(manual) && !DEL_INGLES.test(leerTexto(manual)));
  if (
    !fs.existsSync(marca) &&
    !(fs.existsSync(carpetaGuardada(raiz)) && fs.existsSync(path.join(raiz, 'my-stuff')) && llegoElEspanol())
  )
    return false;
  ponerIdioma(raiz, 'en');
  fs.rmSync(marca, { force: true });
  return true;
}

/** "es", "en" o "mixto", según las skills del mapa que están en .claude/skills. */
export function idiomaActivo(raiz, idioma = 'en') {
  const mapa = leerMapa(raiz, idioma);
  let otro = 0;
  let espanol = 0;
  for (const [es, nombre] of Object.entries(mapa.skills)) {
    const r = rutas(raiz, es, nombre);
    if (fs.existsSync(r.claudeOtro) && tieneMarca(r.claudeOtro, mapa.marca)) otro++;
    else if (fs.existsSync(r.claudeEs)) espanol++;
  }
  if (otro && espanol) return 'mixto';
  return otro ? idioma : 'es';
}

function principal() {
  const { banderas, posicionales } = leerArgumentos(process.argv.slice(2), { sinValor: ['solo-kit'] });
  const raiz = encontrarRaiz([banderas.raiz]);
  if (!raiz) {
    console.error('Atajo: no encontré kit.json hacia arriba.');
    process.exitCode = 1;
    return;
  }
  const pedido = (posicionales[0] || '').toLowerCase();
  if (!pedido) {
    const activo = idiomaActivo(raiz);
    console.log(
      {
        es: 'Atajo está en español. Para pasarlo a inglés: node scripts/idioma.mjs en',
        en: 'Atajo is in English. To switch to Spanish: node scripts/idioma.mjs es',
        mixto:
          'Atajo está mitad en inglés y mitad en español (half English, half Spanish). Para dejarlo parejo: node scripts/idioma.mjs en | es',
      }[activo],
    );
    return;
  }
  if (pedido !== 'en' && pedido !== 'es') {
    console.error(`Atajo: solo en o es, no "${pedido}" (only en or es).`);
    process.exitCode = 1;
    return;
  }
  if (!banderas['solo-kit']) fs.rmSync(path.join(raiz, '.atajo', 'en-ingles'), { force: true });
  const i = ponerIdioma(raiz, pedido, { soloKit: Boolean(banderas['solo-kit']) });
  const carpetas = (di) => {
    if (i.esperan.length) console.log(`${di[0]}: ${i.esperan.join(', ')}.`);
    if (i.dobles.length) console.log(`${di[1]}: ${i.dobles.map((x) => x.join(' / ')).join('; ')}.`);
  };
  if (pedido === 'en') {
    if (!banderas['solo-kit'])
      console.log(
        `Atajo now speaks English (${i.cambiadas.length} skills switched, ${i.yaEstaban.length} already were). Folders: my-stuff, inbox and deliverables. What the person wrote is untouched. To see it everywhere, close Atajo and open it again. Back to Spanish: node scripts/idioma.mjs es`,
      );
    carpetas([
      'Open in another program, so a copy was made in the new place',
      'There were two versions of these, and both were kept',
    ]);
    if (i.sinTraduccion.length)
      console.log(`Still in Spanish (no English version yet): ${i.sinTraduccion.join(', ')}.`);
    if (i.choques.length)
      console.log(`Not touched (a folder with that name is not from the kit): ${i.choques.join(', ')}.`);
    return;
  }
  if (!banderas['solo-kit'])
    console.log(
      `Atajo habla otra vez en español (${i.cambiadas.length} skills cambiadas, ${i.yaEstaban.length} ya estaban). Lo que la persona escribió no se tocó. Para verlo en todas partes, que cierre Atajo y lo vuelva a abrir.`,
    );
  carpetas([
    'Abierto en otro programa (ya hay copia en su sitio nuevo)',
    'De esto había dos versiones y se guardaron las dos',
  ]);
  if (i.faltan.length) {
    console.log(
      `No encontré en español: ${i.faltan.join(', ')}. Recupéralas con git checkout -- .claude/skills/<nombre> o corre otra vez el instalador.`,
    );
    process.exitCode = 1;
  }
}

if (esEjecucionDirecta(import.meta.url)) {
  try {
    principal();
  } catch (error) {
    console.error(`Atajo: idioma.mjs falló: ${error.message}`);
    process.exitCode = 1;
  }
}
