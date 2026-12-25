#!/usr/bin/env node
// Detecta los silencios de una toma, propone cortes de pausas y, si se pide, arma la toma limpia.
// Uso: node pausas.mjs <toma> [--umbral -38] [--minima 0.3] [--deja 0.24] [--cortes a-b,c-d]
//                              [--json propuesta.json] [--aplicar toma-limpia.mp4 [--grado "filtro"] [--fps 30]]

import fs from 'node:fs';
import path from 'node:path';
import {
  ffmpeg,
  duracion,
  detectarSilencios,
  codificadorVideo,
  carpetaTemporal,
  numero,
  leerRangos,
  seg,
  arrancar,
} from './herramientas.mjs';

const AYUDA = `
Detecta los silencios de una toma y propone cómo comprimir las pausas.

Uso:
  node pausas.mjs <toma> [opciones]

Opciones:
  --umbral -38        nivel en dB por debajo del cual cuenta como silencio (por defecto -38).
  --minima 0.3        segundos mínimos de una pausa para acortarla (por defecto 0.3).
  --deja 0.24         segundos de pausa que se conservan, mitad a cada lado (por defecto 0.24).
  --cortes a-b,c-d    tramos que se quitan además, en segundos de la toma (errores, repeticiones).
  --json archivo      guarda la propuesta (silencios, partes y duraciones) en JSON.
  --aplicar salida    arma la toma limpia con esas partes, con microfundidos de audio en cada unión.
  --grado "filtro"    filtro de color de ffmpeg que se aplica al armar (el que ganó en la comparación).
  --fps 30            fija los cuadros por segundo de la salida (útil si la toma los trae variables).

Sin --aplicar no escribe ningún video: solo muestra la propuesta.
Necesita ffmpeg y ffprobe.
`;

/**
 * Partes que se conservan. Cada pausa de "minima" o más queda en "deja" segundos (mitad a cada lado);
 * la pausa del inicio y la del final dejan solo su mitad pegada a la voz. Los cortes se quitan enteros.
 */
export function proponerPartes(total, silencios, { minima = 0.3, deja = 0.24, cortes = [], parteMinima = 0.12 } = {}) {
  let partes = [[0, total]];
  const quitar = (a, b) => {
    partes = partes.flatMap(([x, y]) => {
      if (b <= x || a >= y) return [[x, y]];
      const quedan = [];
      if (a > x) quedan.push([x, a]);
      if (b < y) quedan.push([b, y]);
      return quedan;
    });
  };
  const mitad = deja / 2;
  for (const s of silencios) {
    if (s.fin - s.inicio < minima) continue;
    const a = s.inicio <= 0.05 ? 0 : s.inicio + mitad;
    const b = s.fin >= total - 0.05 ? total : s.fin - mitad;
    if (b - a > 0.02) quitar(a, b);
  }
  for (const [a, b] of cortes) quitar(a, b);
  return partes
    .filter(([a, b]) => b - a >= parteMinima)
    .map(([inicio, fin]) => ({ inicio: +inicio.toFixed(3), fin: +fin.toFixed(3) }));
}

/** Filtro de ffmpeg que une las partes, con microfundidos de audio, el grado de color y los cuadros por segundo. */
export function filtroToma(partes, { grado = '', fps = null } = {}) {
  if (!partes.length) throw new Error('no quedó ninguna parte para unir: revisa --cortes y --minima');
  const trozos = partes.map((p, i) => {
    const a = p.inicio.toFixed(3);
    const b = p.fin.toFixed(3);
    const salidaFundido = Math.max(0, p.fin - p.inicio - 0.015).toFixed(3);
    return (
      `[0:v]trim=start=${a}:end=${b},setpts=PTS-STARTPTS[v${i}];` +
      `[0:a]atrim=start=${a}:end=${b},asetpts=PTS-STARTPTS,afade=t=in:d=0.012,afade=t=out:st=${salidaFundido}:d=0.015[a${i}]`
    );
  });
  const union = `${partes.map((_, i) => `[v${i}][a${i}]`).join('')}concat=n=${partes.length}:v=1:a=1[vu][au]`;
  const video = [grado, fps ? `fps=${fps}` : '', 'format=yuv420p'].filter(Boolean).join(',');
  return `${trozos.join(';')};${union};[vu]${video}[v];[au]aresample=48000[a]`;
}

/**
 * Arma la toma limpia. Si el filtro es largo (muchos cortes), lo pasa en un archivo temporal
 * para no chocar con el límite de largo de la línea de comandos.
 */
export function armarToma(toma, salida, partes, { grado = '', fps = null, limiteEnLinea = 7000 } = {}) {
  const filtro = filtroToma(partes, { grado, fps });
  const despues = [
    '-map',
    '[v]',
    '-map',
    '[a]',
    ...codificadorVideo(),
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    salida,
  ];
  fs.mkdirSync(path.dirname(path.resolve(salida)), { recursive: true });
  if (filtro.length <= limiteEnLinea) {
    ffmpeg(['-y', '-loglevel', 'error', '-i', toma, '-filter_complex', filtro, ...despues]);
    return;
  }
  const temporal = carpetaTemporal();
  const archivo = path.join(temporal, 'filtro.txt');
  try {
    fs.writeFileSync(archivo, filtro, 'utf8');
    // ffmpeg 7 o más nuevo lee el filtro de un archivo con "-/filter_complex"; los viejos, con -filter_complex_script.
    const nuevo = ffmpeg(['-y', '-loglevel', 'error', '-i', toma, '-/filter_complex', archivo, ...despues], {
      permitirFallo: true,
    });
    if (nuevo.codigo !== 0)
      ffmpeg(['-y', '-loglevel', 'error', '-i', toma, '-filter_complex_script', archivo, ...despues]);
  } finally {
    fs.rmSync(temporal, { recursive: true, force: true });
  }
}

/** Propuesta completa para una toma. */
export function propuesta(toma, { umbral = -38, minima = 0.3, deja = 0.24, cortes = [] } = {}) {
  const total = duracion(toma);
  const silencios = detectarSilencios(toma, { umbral, minima });
  const partes = proponerPartes(total, silencios, { minima, deja, cortes });
  const queda = partes.reduce((n, p) => n + (p.fin - p.inicio), 0);
  return {
    toma,
    duracion: +total.toFixed(3),
    umbral,
    minima,
    deja,
    silencios,
    cortes: cortes.map(([inicio, fin]) => ({ inicio, fin })),
    partes,
    duracionFinal: +queda.toFixed(3),
  };
}

arrancar(import.meta.url, AYUDA, ({ banderas, posicionales }) => {
  const toma = posicionales[0];
  const opciones = {
    umbral: numero(banderas.umbral, 'umbral', -38),
    minima: numero(banderas.minima, 'minima', 0.3),
    deja: numero(banderas.deja, 'deja', 0.24),
    cortes: leerRangos(banderas.cortes),
  };
  const p = propuesta(toma, opciones);
  console.log(
    `Toma: ${seg(p.duracion)} s. Pausas de ${p.minima} s o más (umbral ${p.umbral} dB): ${p.silencios.length}`,
  );
  for (const s of p.silencios) console.log(`  ${seg(s.inicio)} a ${seg(s.fin)} (${seg(s.dura)} s)`);
  if (p.cortes.length)
    console.log(`Cortes pedidos: ${p.cortes.map((c) => `${seg(c.inicio)}-${seg(c.fin)}`).join(', ')}`);
  console.log(
    `Propuesta: dejar ${p.deja} s en cada pausa. Quedan ${p.partes.length} partes y ${seg(p.duracionFinal)} s (se quitan ${seg(p.duracion - p.duracionFinal)} s).`,
  );
  console.log(`  Partes: ${p.partes.map((x) => `${seg(x.inicio)}-${seg(x.fin)}`).join(', ')}`);
  if (banderas.json && banderas.json !== true) {
    fs.writeFileSync(banderas.json, `${JSON.stringify(p, null, 2)}\n`, 'utf8');
    console.log(`Propuesta guardada en ${banderas.json}`);
  }
  if (banderas.aplicar && banderas.aplicar !== true) {
    const grado = banderas.grado && banderas.grado !== true ? String(banderas.grado) : '';
    const fps = banderas.fps ? numero(banderas.fps, 'fps', null) : null;
    armarToma(toma, banderas.aplicar, p.partes, { grado, fps });
    console.log(`Toma limpia: ${seg(duracion(banderas.aplicar))} s en ${banderas.aplicar}`);
  } else {
    console.log('Para armar la toma limpia, repite el comando con --aplicar <salida.mp4>.');
  }
});
