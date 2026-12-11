#!/usr/bin/env node
// Revisor de Atajo: una página local para que la persona apruebe muchas piezas con una tecla.
//
// Uso:
//   node scripts/revisor.mjs abrir <lote> [--puerto 8770] [--sin-abrir] [--idioma es|en]
//   node scripts/revisor.mjs partir <archivo.md> [--nivel 2|3] [--lote <lote>] [--grupo "Nombre"] [--titulo "Título"]
//   node scripts/revisor.mjs agregar <archivo-o-carpeta> --lote <lote> [--grupo "Nombre"] [--titulo "Título"]
//   node scripts/revisor.mjs validar <lote>
//   node scripts/revisor.mjs lista
//   node scripts/revisor.mjs ejemplo [--sin-abrir] [--puerto N]
//   Opción común: --raiz <carpeta del kit>
//
// <lote> es un nombre (vive en revisiones/lotes/<nombre>/, fuera de git) o la ruta de una carpeta.
// Un lote es una carpeta con lote.json (formato en plantillas/revisor/CONTRATO.md). La página guarda
// cada marca en revision.json y revision.md dentro de esa carpeta.
// partir: una pieza por encabezado "## " (o también "### " con --nivel 3). Sin --lote imprime el JSON.
// agregar: una pieza por archivo; las imágenes, audios, videos, PDF y páginas se copian a <lote>/archivos/.
// Con ATAJO_ABRIR_SIMULAR=1 no abre el navegador (para pruebas).

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { encontrarRaiz, leerTexto, leerArgumentos, esEjecucionDirecta } from './lib/comun.mjs';
import { leerLote, leerRevision, todasLasPiezas, partirMarkdown, tituloMd, ponerGrupo, TIPOS } from './lib/revisor-lote.mjs';
import { crearServidor, escuchar } from './lib/revisor-servidor.mjs';
import { textos, IDIOMAS } from './lib/revisor-textos.mjs';
import { idiomaActivo } from './idioma.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const EJEMPLO = path.resolve(AQUI, '..', 'plantillas', 'revisor', 'ejemplo');
const PUERTO = 8770;
const NOMBRE_LOTE = /^[\p{L}\p{N}][\p{L}\p{N}._-]{0,79}$/u;

/** Carpeta del lote: un nombre va a revisiones/lotes/<nombre>; algo con barras o punto es una ruta. */
export function resolverLote(raiz, valor) {
  if (!valor || valor === true) throw new Error('falta el lote (un nombre o la ruta de una carpeta)');
  const v = String(valor);
  if (/[\\/]/.test(v) || v.startsWith('.') || path.isAbsolute(v)) return path.resolve(v);
  if (!NOMBRE_LOTE.test(v)) throw new Error(`"${v}" no sirve como nombre de lote: usa letras, números, guiones o puntos`);
  if (!raiz) throw new Error('no encontré kit.json hacia arriba; pasa la ruta de la carpeta del lote');
  return path.join(raiz, 'revisiones', 'lotes', v);
}

/** es o en: la bandera manda; si no, el idioma activo de las skills del kit; si no, español. */
export function idiomaDeLaPagina(raiz, pedido) {
  if (IDIOMAS.includes(pedido)) return pedido;
  if (!raiz) return 'es';
  try { return idiomaActivo(raiz) === 'es' ? 'es' : 'en'; } catch { return 'es'; }
}

function leerCrudo(carpeta) {
  const ruta = path.join(carpeta, 'lote.json');
  if (!fs.existsSync(ruta)) return null;
  try { return JSON.parse(leerTexto(ruta)); } catch (e) { throw new Error(`lote.json no es JSON válido (${e.message})`); }
}

function escribirCrudo(carpeta, crudo) {
  fs.mkdirSync(carpeta, { recursive: true });
  fs.writeFileSync(path.join(carpeta, 'lote.json'), `${JSON.stringify(crudo, null, 2)}\n`, 'utf8');
}

function mostrable(raiz, ruta) {
  const rel = raiz ? path.relative(raiz, ruta) : '';
  return (rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : ruta).split(path.sep).join('/');
}

/** Agrega (o reemplaza) un grupo en lote.json. Devuelve la ruta de lote.json. */
function guardarGrupo(carpeta, { grupo, titulo, piezas }) {
  const crudo = leerCrudo(carpeta) || { titulo: titulo || path.basename(carpeta), grupos: [] };
  if (titulo) crudo.titulo = titulo;
  escribirCrudo(carpeta, ponerGrupo(crudo, grupo, piezas));
  return path.join(carpeta, 'lote.json');
}

/** Piezas de un Markdown partido por encabezados. */
export function piezasDeMarkdown(archivo, { nivel = 2, idioma = 'es', origen = archivo } = {}) {
  return partirMarkdown(leerTexto(archivo), { nivel, introduccion: textos(idioma).introduccion })
    .map((p) => ({ titulo: p.titulo, texto: p.texto, origen }));
}

/** Copia un archivo a <lote>/archivos/ (si no está ya dentro del lote). Devuelve la ruta relativa al lote. */
function traerAlLote(carpeta, archivo) {
  const rel = path.relative(carpeta, archivo);
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return rel.split(path.sep).join('/');
  const destinoDir = path.join(carpeta, 'archivos');
  fs.mkdirSync(destinoDir, { recursive: true });
  const ext = path.extname(archivo);
  const base = path.basename(archivo, ext);
  let nombre = path.basename(archivo);
  for (let n = 2; fs.existsSync(path.join(destinoDir, nombre)); n++) {
    if (fs.statSync(path.join(destinoDir, nombre)).size === fs.statSync(archivo).size) break; // ya se copió antes
    nombre = `${base}-${n}${ext}`;
  }
  fs.copyFileSync(archivo, path.join(destinoDir, nombre));
  return `archivos/${nombre}`;
}

/** Piezas de un archivo o de los archivos de una carpeta (sin subcarpetas). */
export function piezasDeArchivos(carpetaLote, entrada, { raiz = null } = {}) {
  const ruta = path.resolve(entrada);
  if (!fs.existsSync(ruta)) throw new Error(`no existe ${entrada}`);
  const archivos = fs.statSync(ruta).isDirectory()
    ? fs.readdirSync(ruta, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(ruta, e.name)).sort()
    : [ruta];
  const piezas = [];
  const omitidos = [];
  for (const archivo of archivos) {
    const tipo = TIPOS[path.extname(archivo).toLowerCase()];
    const nombre = path.basename(archivo, path.extname(archivo));
    const origen = mostrable(raiz, archivo);
    if (!tipo) { omitidos.push(path.basename(archivo)); continue; }
    if (tipo === 'texto') {
      const contenido = leerTexto(archivo);
      piezas.push({ titulo: tituloMd(contenido) || nombre, texto: contenido, origen });
    } else {
      piezas.push({ titulo: nombre, archivo: traerAlLote(carpetaLote, archivo), origen });
    }
  }
  return { piezas, omitidos };
}

function abrirNavegador(url) {
  if (process.env.ATAJO_ABRIR_SIMULAR === '1') { console.log(`Abriría: ${url}`); return; }
  // Sin intérprete de comandos: la dirección va como argumento suelto.
  const [programa, argumentos] =
    process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
    : process.platform === 'darwin' ? ['open', [url]]
    : ['xdg-open', [url]];
  const hijo = spawn(programa, argumentos, { detached: true, stdio: 'ignore' });
  hijo.on('error', () => console.log(`No pude abrir el navegador. Ábrelo a mano: ${url}`));
  hijo.unref();
}

function contarPorGrupo(lote) {
  return lote.grupos.map((g) => `  ${String(g.piezas.length).padStart(3)}  ${g.nombre}`).join('\n');
}

/** Arranca el servidor del lote. Devuelve { servidor, puerto, url }. */
export async function abrirLote(carpeta, { puerto = PUERTO, puertoFijo = false, sinAbrir = false, idioma = 'es', raiz = null } = {}) {
  const lote = leerLote(carpeta, { idioma });
  const servidor = crearServidor({ carpeta, idioma });
  const real = await escuchar(servidor, puerto, { intentos: puertoFijo ? 1 : 10 });
  const url = `http://127.0.0.1:${real}/`;
  const piezas = todasLasPiezas(lote).length;
  console.log(`Revisor de «${lote.titulo}» en ${url} · ${piezas} piezas`);
  console.log(contarPorGrupo(lote));
  for (const p of lote.problemas) console.log(`Aviso: ${p}`);
  console.log(`Las marcas quedan en ${mostrable(raiz, path.join(carpeta, 'revision.md'))}. Ctrl+C para cerrar.`);
  if (!sinAbrir) abrirNavegador(url);
  return { servidor, puerto: real, url };
}

function listarLotes(raiz) {
  const base = path.join(raiz, 'revisiones', 'lotes');
  const filas = [];
  if (fs.existsSync(base)) {
    for (const e of fs.readdirSync(base, { withFileTypes: true })) {
      if (!e.isDirectory() || !fs.existsSync(path.join(base, e.name, 'lote.json'))) continue;
      try {
        const carpeta = path.join(base, e.name);
        const lote = leerLote(carpeta);
        const marcas = leerRevision(carpeta).piezas;
        const total = todasLasPiezas(lote).length;
        const hechas = todasLasPiezas(lote).filter((p) => marcas[p.id] && marcas[p.id].estado).length;
        filas.push(`- ${e.name}: «${lote.titulo}», ${hechas} de ${total} revisadas`);
      } catch (error) {
        filas.push(`- ${e.name}: ${error.message}`);
      }
    }
  }
  return filas;
}

const AYUDA = `Revisor de Atajo. Uso:
  node scripts/revisor.mjs abrir <lote> [--puerto 8770] [--sin-abrir] [--idioma es|en]
  node scripts/revisor.mjs partir <archivo.md> [--nivel 2|3] [--lote <lote>] [--grupo "Nombre"] [--titulo "Título"]
  node scripts/revisor.mjs agregar <archivo-o-carpeta> --lote <lote> [--grupo "Nombre"] [--titulo "Título"]
  node scripts/revisor.mjs validar <lote>
  node scripts/revisor.mjs lista
  node scripts/revisor.mjs ejemplo [--sin-abrir]
<lote> es un nombre (revisiones/lotes/<nombre>/) o la ruta de una carpeta. Formato: plantillas/revisor/CONTRATO.md`;

async function principal() {
  const { banderas, posicionales } = leerArgumentos();
  // "--sin-abrir" no lleva valor: si se tragó el siguiente argumento, se devuelve.
  if (typeof banderas['sin-abrir'] === 'string') { posicionales.push(banderas['sin-abrir']); banderas['sin-abrir'] = true; }
  const raiz = encontrarRaiz([banderas.raiz, path.join(AQUI, '..')]);
  const [orden, objetivo] = posicionales;
  const idioma = idiomaDeLaPagina(raiz, banderas.idioma);
  const puertoFijo = banderas.puerto !== undefined && banderas.puerto !== true;
  const puerto = puertoFijo ? Number(banderas.puerto) : PUERTO;
  if (puertoFijo && !(Number.isInteger(puerto) && puerto >= 0 && puerto < 65536)) throw new Error(`puerto no válido: ${banderas.puerto}`);

  if (orden === 'abrir') {
    const carpeta = resolverLote(raiz, objetivo);
    if (!fs.existsSync(path.join(carpeta, 'lote.json'))) {
      throw new Error(`no hay lote.json en ${mostrable(raiz, carpeta)}. Arma uno con "partir" o "agregar", o mira plantillas/revisor/CONTRATO.md`);
    }
    await abrirLote(carpeta, { puerto, puertoFijo, sinAbrir: !!banderas['sin-abrir'], idioma, raiz });
    return;
  }
  if (orden === 'ejemplo') {
    if (!raiz) throw new Error('no encontré kit.json hacia arriba');
    const carpeta = resolverLote(raiz, 'ejemplo');
    if (!fs.existsSync(path.join(carpeta, 'lote.json'))) fs.cpSync(EJEMPLO, carpeta, { recursive: true });
    await abrirLote(carpeta, { puerto, puertoFijo, sinAbrir: !!banderas['sin-abrir'], idioma, raiz });
    return;
  }
  if (orden === 'partir') {
    if (!objetivo || !fs.existsSync(objetivo) || !fs.statSync(objetivo).isFile()) throw new Error(`no existe el archivo ${objetivo || ''}`.trim());
    const nivel = Number(banderas.nivel) || 2;
    const piezas = piezasDeMarkdown(path.resolve(objetivo), { nivel, idioma, origen: mostrable(raiz, path.resolve(objetivo)) });
    if (!banderas.lote) { console.log(JSON.stringify(piezas, null, 2)); return; }
    const carpeta = resolverLote(raiz, banderas.lote);
    const grupo = typeof banderas.grupo === 'string' ? banderas.grupo : tituloMd(leerTexto(objetivo)) || path.basename(objetivo, path.extname(objetivo));
    const destino = guardarGrupo(carpeta, { grupo, titulo: typeof banderas.titulo === 'string' ? banderas.titulo : '', piezas });
    console.log(`${piezas.length} piezas en el grupo «${grupo}» de ${mostrable(raiz, destino)}`);
    return;
  }
  if (orden === 'agregar') {
    if (!banderas.lote || banderas.lote === true) throw new Error('falta --lote <lote>');
    const carpeta = resolverLote(raiz, banderas.lote);
    fs.mkdirSync(carpeta, { recursive: true });
    const { piezas, omitidos } = piezasDeArchivos(carpeta, objetivo || '', { raiz });
    const grupo = typeof banderas.grupo === 'string' ? banderas.grupo : (fs.statSync(path.resolve(objetivo)).isDirectory() ? path.basename(path.resolve(objetivo)) : 'Archivos');
    const destino = guardarGrupo(carpeta, { grupo, titulo: typeof banderas.titulo === 'string' ? banderas.titulo : '', piezas });
    console.log(`${piezas.length} piezas en el grupo «${grupo}» de ${mostrable(raiz, destino)}`);
    if (omitidos.length) console.log(`Sin vista, no se agregaron: ${omitidos.join(', ')}`);
    return;
  }
  if (orden === 'validar') {
    const carpeta = resolverLote(raiz, objetivo);
    const lote = leerLote(carpeta, { idioma });
    console.log(`«${lote.titulo}»: ${todasLasPiezas(lote).length} piezas`);
    console.log(contarPorGrupo(lote));
    for (const p of lote.problemas) console.log(`Aviso: ${p}`);
    if (lote.problemas.length) process.exitCode = 1;
    return;
  }
  if (orden === 'lista') {
    if (!raiz) throw new Error('no encontré kit.json hacia arriba');
    const filas = listarLotes(raiz);
    console.log(filas.length ? filas.join('\n') : 'No hay lotes en revisiones/lotes/. Prueba con: node scripts/revisor.mjs ejemplo');
    return;
  }
  console.log(AYUDA);
  if (orden) process.exitCode = 1;
}

if (esEjecucionDirecta(import.meta.url)) {
  principal().catch((error) => {
    console.error(`Atajo: revisor.mjs falló: ${error.message}`);
    process.exitCode = 1;
  });
}
