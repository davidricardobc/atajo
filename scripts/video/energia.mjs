#!/usr/bin/env node
// Energía del audio alrededor de un punto, en ventanas cortas, para cortar exacto.
// Uso: node energia.mjs <toma> <segundo> [--ventana 1] [--paso 0.04]

import { ffmpeg, sondear, tieneAudio, numero, seg, arrancar } from './herramientas.mjs';

const AYUDA = `
Muestra la energía del audio alrededor de un segundo de la toma, para cortar en el punto exacto.

Uso:
  node energia.mjs <toma> <segundo> [--ventana 1] [--paso 0.04]

  --ventana 1    segundos que mira antes y después del punto (por defecto 1).
  --paso 0.04    largo de cada medida en segundos (por defecto 0.04, o sea 40 ms).

Los tiempos de una transcripción se adelantan después de una pausa: antes de cortar en el tiempo
de una palabra, mira aquí dónde baja de verdad la voz. Al final sugiere el punto más silencioso
cerca del segundo pedido. Necesita ffmpeg.
`;

/** Mide el nivel RMS (dB) en ventanas de "paso" segundos alrededor de "centro". */
export function medirEnergia(ruta, centro, { ventana = 1, paso = 0.04 } = {}) {
  const info = sondear(ruta);
  if (!tieneAudio(info)) throw new Error(`${ruta} no tiene audio`);
  const total = Number(info.format.duration) || 0;
  const desde = Math.max(0, centro - ventana);
  const hasta = total ? Math.min(total, centro + ventana) : centro + ventana;
  if (hasta <= desde) throw new Error(`el segundo ${centro} queda fuera de la toma (dura ${seg(total)} s)`);
  const muestras = Math.max(16, Math.round(16000 * paso));
  const { error } = ffmpeg([
    '-nostats',
    '-ss',
    desde.toFixed(3),
    '-t',
    (hasta - desde).toFixed(3),
    '-i',
    ruta,
    '-vn',
    '-af',
    `aresample=16000,asetnsamples=n=${muestras}:p=0,astats=metadata=1:reset=1,ametadata=mode=print:key=lavfi.astats.Overall.RMS_level`,
    '-f',
    'null',
    '-',
  ]);
  const medidas = [];
  let tiempo = null;
  for (const linea of error.split(/\r?\n/)) {
    const t = /pts_time:\s*(-?[\d.]+)/.exec(linea);
    if (t) tiempo = Number(t[1]);
    const n = /RMS_level=(-?inf|-?[\d.]+)/.exec(linea);
    if (n && tiempo !== null) {
      const db = /inf/.test(n[1]) ? -Infinity : Number(n[1]);
      medidas.push({ t: +(desde + tiempo).toFixed(3), db });
      tiempo = null;
    }
  }
  return medidas;
}

/** Punto más silencioso cerca del centro: entre las medidas a 3 dB o menos del mínimo, la más cercana. */
export function puntoDeCorte(medidas, centro) {
  if (!medidas.length) return null;
  const minimo = Math.min(...medidas.map((m) => m.db));
  const cercanas = medidas.filter((m) => m.db <= (minimo === -Infinity ? -Infinity : minimo + 3));
  cercanas.sort((a, b) => Math.abs(a.t - centro) - Math.abs(b.t - centro));
  return cercanas[0];
}

function barra(db) {
  if (db === -Infinity) return '';
  const largo = Math.max(0, Math.min(40, Math.round(((db + 60) / 60) * 40)));
  return '#'.repeat(largo);
}

arrancar(import.meta.url, AYUDA, ({ banderas, posicionales }) => {
  const [toma, punto] = posicionales;
  if (punto === undefined) throw new Error('falta el segundo. Ejemplo: node energia.mjs toma.mp4 12.5');
  const centro = numero(punto, 'segundo', 0);
  const medidas = medirEnergia(toma, centro, {
    ventana: numero(banderas.ventana, 'ventana', 1),
    paso: numero(banderas.paso, 'paso', 0.04),
  });
  for (const m of medidas) {
    const nivel = m.db === -Infinity ? '  silencio' : `${m.db.toFixed(1).padStart(6)} dB`;
    console.log(`${seg(m.t).padStart(8)} s ${nivel}  ${barra(m.db)}`);
  }
  const corte = puntoDeCorte(medidas, centro);
  if (corte)
    console.log(
      `Punto más silencioso cerca de ${seg(centro)} s: ${seg(corte.t)} s (${corte.db === -Infinity ? 'silencio total' : `${corte.db.toFixed(1)} dB`}).`,
    );
});
