#!/usr/bin/env node
// Cambia el idioma de las skills activas: español (el del kit, en .claude/skills/) o inglés (idiomas/en/).
//
// Uso:
//   node scripts/idioma.mjs en    activa las skills en inglés
//   node scripts/idioma.mjs es    vuelve al español
//   node scripts/idioma.mjs       dice qué idioma está activo
//   Opción: --raiz <carpeta>
//
// Con "en", por cada par de idiomas/en/mapa.json que ya tiene su versión en inglés:
// guarda la skill en español de .claude/skills/ en .atajo/idioma-es/ (fuera de git), quita su copia
// de .agents/skills/ y pone la versión en inglés en las dos carpetas. Con "es" hace lo contrario.
// Nunca toca skills con prefijo mi- ni las carpetas de datos. Correrlo dos veces deja lo mismo.

import fs from 'node:fs';
import path from 'node:path';
import { encontrarRaiz, leerTexto, leerArgumentos, esEjecucionDirecta } from './lib/comun.mjs';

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
  fs.cpSync(de, a, { recursive: true });
  return true;
}

function mover(de, a) {
  fs.rmSync(a, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(a), { recursive: true });
  try {
    fs.renameSync(de, a);
  } catch {
    fs.cpSync(de, a, { recursive: true });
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
    if (!fs.existsSync(path.join(fuente, 'SKILL.md'))) { informe.sinTraduccion.push(es); continue; }
    const r = rutas(raiz, es, otro);
    // Una carpeta con el nombre en inglés que no es del kit (sin la marca) no se pisa.
    if (es !== otro && [r.claudeOtro, r.agentsOtro].some((c) => fs.existsSync(c) && !tieneMarca(c, mapa.marca))) {
      informe.choques.push(otro);
      continue;
    }
    let cambio = false;
    if (fs.existsSync(r.claudeEs) && !tieneMarca(r.claudeEs, mapa.marca)) { mover(r.claudeEs, r.guardada); cambio = true; }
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
      else { mover(r.guardada, r.claudeEs); cambio = true; }
    }
    if (fs.existsSync(r.claudeEs)) {
      if (copiarSiCambia(r.claudeEs, r.agentsEs)) cambio = true;
      (cambio ? informe.cambiadas : informe.yaEstaban).push(es);
    } else {
      informe.faltan.push(es);
    }
  }
  const guardadas = carpetaGuardada(raiz);
  if (fs.existsSync(guardadas) && fs.readdirSync(guardadas).length === 0) fs.rmSync(guardadas, { recursive: true, force: true });
  return informe;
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
  const { banderas, posicionales } = leerArgumentos();
  const raiz = encontrarRaiz([banderas.raiz]);
  if (!raiz) {
    console.error('Atajo: no encontré kit.json hacia arriba.');
    process.exitCode = 1;
    return;
  }
  const pedido = (posicionales[0] || '').toLowerCase();
  if (!pedido) {
    const activo = idiomaActivo(raiz);
    const nombres = { es: 'español', en: 'inglés (English)', mixto: 'mixto (parte en inglés)' };
    console.log(`Atajo: skills en ${nombres[activo]}. Cambia con node scripts/idioma.mjs en | es`);
    return;
  }
  if (pedido === 'en') {
    const i = activarOtroIdioma(raiz, 'en');
    console.log(`Atajo: English skills active (${i.cambiadas.length} switched, ${i.yaEstaban.length} already were). Spanish ones saved in .atajo/idioma-es/. Back to Spanish: node scripts/idioma.mjs es`);
    if (i.sinTraduccion.length) console.log(`Still in Spanish (no English version yet): ${i.sinTraduccion.join(', ')}.`);
    if (i.choques.length) console.log(`Not touched (a folder with that name is not from the kit): ${i.choques.join(', ')}.`);
    return;
  }
  if (pedido === 'es') {
    const i = activarEspanol(raiz, 'en');
    console.log(`Atajo: skills en español activas (${i.cambiadas.length} cambiadas, ${i.yaEstaban.length} ya estaban).`);
    if (i.faltan.length) {
      console.log(`No encontré en español: ${i.faltan.join(', ')}. Recupéralas con git checkout -- .claude/skills/<nombre> o corre otra vez el instalador.`);
      process.exitCode = 1;
    }
    return;
  }
  console.error(`Atajo: idioma "${pedido}" no existe. Usa en o es.`);
  process.exitCode = 1;
}

if (esEjecucionDirecta(import.meta.url)) {
  try {
    principal();
  } catch (error) {
    console.error(`Atajo: idioma.mjs falló: ${error.message}`);
    process.exitCode = 1;
  }
}
