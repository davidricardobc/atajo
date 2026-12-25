#!/usr/bin/env node
// Saca cuadros de un video y arma una hoja de contacto para revisarlo de un vistazo.
// También compara grados de color lado a lado y marca zonas seguras aproximadas.
// Uso: node cuadros.mjs <video> [--tiempos 1,2.5 | --cada 2 | --cantidad 12] [--salida carpeta]
//                              [--columnas 4] [--ancho 360] [--zonas] [--grados archivo.txt]

import fs from 'node:fs';
import path from 'node:path';
import { ffmpeg, duracion, sondear, numero, seg, arrancar } from './herramientas.mjs';

const AYUDA = `
Saca cuadros de un video y arma una hoja de contacto (hoja.png) para revisarlo de un vistazo.

Uso:
  node cuadros.mjs <video> [opciones]

Qué cuadros:
  --tiempos 1,2.5,4   segundos exactos.
  --cada 2            uno cada N segundos.
  --cantidad 12       N cuadros repartidos en todo el video (por defecto 12).
Salida:
  --salida carpeta    dónde quedan (por defecto ./cuadros junto a donde corres el comando).
  --columnas 4        columnas de la hoja (por defecto 4).
  --ancho 360         ancho de cada cuadro en píxeles (por defecto 360).
  --zonas             pinta encima las franjas que suelen tapar las redes (arriba, abajo y botones
                      a la derecha). Son aproximadas: confirma con la guía de cada red.
  --grados archivo    compara grados de color: una línea por grado con "nombre | filtro de ffmpeg".
                      La hoja queda con una fila por tiempo y una columna por grado, con el
                      original en la primera columna.
Necesita ffmpeg y ffprobe.
`;

// Franjas aproximadas que tapan los botones y textos de las redes en un video vertical (fracción del alto o ancho).
export const ZONAS = { arriba: 0.07, abajo: 0.2, derecha: 0.12 };

/** Tiempos a sacar según las opciones. */
export function elegirTiempos(total, { tiempos = null, cada = null, cantidad = 12 } = {}) {
  const margen = Math.min(0.1, total / 10);
  const limite = Math.max(0, total - margen);
  if (tiempos && tiempos.length) return tiempos.map((t) => Math.min(Math.max(0, t), limite));
  if (cada) {
    const lista = [];
    for (let t = 0; t <= limite + 1e-9; t += cada) lista.push(+t.toFixed(3));
    return lista;
  }
  const n = Math.max(1, Math.round(cantidad));
  return Array.from({ length: n }, (_, i) => +(((i + 0.5) * total) / n).toFixed(3));
}

/** Lee el archivo de grados: "nombre | filtro" por línea; las líneas vacías o con # al inicio se saltan. */
export function leerGrados(texto) {
  return texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((linea, i) => {
      const corte = linea.indexOf('|');
      const nombre = corte >= 0 ? linea.slice(0, corte).trim() : `grado-${i + 1}`;
      const filtro = corte >= 0 ? linea.slice(corte + 1).trim() : linea;
      if (!filtro) throw new Error(`la línea ${i + 1} del archivo de grados no tiene filtro`);
      return { nombre, filtro };
    });
}

function filtroZonas() {
  const caja = (x, y, w, h) => `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=red@0.3:t=fill`;
  return [
    caja(0, 0, 'iw', `ih*${ZONAS.arriba}`),
    caja(0, `ih*${1 - ZONAS.abajo}`, 'iw', `ih*${ZONAS.abajo}`),
    caja(`iw*${1 - ZONAS.derecha}`, 0, `iw*${ZONAS.derecha}`, 'ih'),
  ].join(',');
}

function sacarCuadro(video, t, destino, filtros) {
  // Para ffmpeg, un % en el nombre de una imagen es un número por llenar: por eso va el nombre solo, desde su carpeta.
  ffmpeg(
    [
      '-y',
      '-loglevel',
      'error',
      '-ss',
      t.toFixed(3),
      '-i',
      path.resolve(video),
      '-frames:v',
      '1',
      '-vf',
      filtros,
      path.basename(destino),
    ],
    { en: path.dirname(destino) },
  );
  if (!fs.existsSync(destino)) throw new Error(`ffmpeg no sacó el cuadro del segundo ${seg(t)}`);
}

/**
 * Saca los cuadros y arma la hoja. Devuelve { cuadros: [{ archivo, t, grado }], hoja, columnas, filas }.
 * Con grados, cada fila es un tiempo y cada columna un grado (la primera, el original).
 */
export function hacerCuadros(
  video,
  { tiempos, salida = 'cuadros', columnas = 4, ancho = 360, zonas = false, grados = [] } = {},
) {
  const info = sondear(video);
  if (!(info.streams || []).some((s) => s.codec_type === 'video')) throw new Error(`${video} no tiene video`);
  fs.mkdirSync(salida, { recursive: true });
  // Cuadros de una vuelta anterior se borran: si no, se colarían en la hoja.
  for (const viejo of fs.readdirSync(salida).filter((f) => /^cuadro-\d{3}\.png$/.test(f)))
    fs.rmSync(path.join(salida, viejo));
  const base = `scale=${Math.round(ancho)}:-2`;
  const extra = zonas ? `,${filtroZonas()}` : '';
  const variantes = grados.length ? [{ nombre: 'original', filtro: '' }, ...grados] : [{ nombre: '', filtro: '' }];
  const cuadros = [];
  let n = 0;
  for (const t of tiempos) {
    for (const g of variantes) {
      n++;
      const archivo = path.join(salida, `cuadro-${String(n).padStart(3, '0')}.png`);
      sacarCuadro(video, t, archivo, `${base}${g.filtro ? `,${g.filtro}` : ''}${extra}`);
      cuadros.push({ archivo, t, grado: g.nombre });
    }
  }
  const cols = grados.length ? variantes.length : Math.min(Math.max(1, Math.round(columnas)), cuadros.length);
  const filas = Math.ceil(cuadros.length / cols);
  const hoja = path.join(salida, grados.length ? 'comparacion.png' : 'hoja.png');
  ffmpeg(
    [
      '-y',
      '-loglevel',
      'error',
      '-framerate',
      '1',
      '-start_number',
      '1',
      '-i',
      'cuadro-%03d.png',
      '-vf',
      `tile=${cols}x${filas}:padding=4:color=black`,
      '-frames:v',
      '1',
      path.basename(hoja),
    ],
    { en: salida },
  );
  fs.writeFileSync(
    path.join(salida, 'cuadros.json'),
    `${JSON.stringify({ video, cuadros, hoja, columnas: cols, filas }, null, 2)}\n`,
    'utf8',
  );
  return { cuadros, hoja, columnas: cols, filas };
}

arrancar(import.meta.url, AYUDA, ({ banderas, posicionales }) => {
  const video = posicionales[0];
  if (!video) throw new Error('falta el video. Usa --ayuda para ver cómo se llama.');
  const total = duracion(video);
  const tiempos = elegirTiempos(total, {
    tiempos:
      banderas.tiempos && banderas.tiempos !== true
        ? String(banderas.tiempos)
            .split(',')
            .map((x) => numero(x.trim(), 'tiempos'))
        : null,
    cada: banderas.cada ? numero(banderas.cada, 'cada', null) : null,
    cantidad: numero(banderas.cantidad, 'cantidad', 12),
  });
  let grados = [];
  if (banderas.grados && banderas.grados !== true) {
    if (!fs.existsSync(banderas.grados)) throw new Error(`no existe el archivo de grados ${banderas.grados}`);
    grados = leerGrados(fs.readFileSync(banderas.grados, 'utf8'));
  }
  const r = hacerCuadros(video, {
    tiempos,
    salida: banderas.salida && banderas.salida !== true ? banderas.salida : 'cuadros',
    columnas: numero(banderas.columnas, 'columnas', 4),
    ancho: numero(banderas.ancho, 'ancho', 360),
    zonas: Boolean(banderas.zonas),
    grados,
  });
  for (const c of r.cuadros) console.log(`${path.basename(c.archivo)}  ${seg(c.t)} s${c.grado ? `  ${c.grado}` : ''}`);
  console.log(`Hoja: ${r.hoja} (${r.columnas} columnas x ${r.filas} filas)`);
});
