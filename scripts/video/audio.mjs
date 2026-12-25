#!/usr/bin/env node
// Normaliza el audio a -14 LUFS en dos pasadas (medir y aplicar) y deja el video sin tocar.
// Uso: node audio.mjs <entrada> <salida> [--lufs -14] [--pico -1.5] [--rango 11] [--limpiar]
//      node audio.mjs <entrada> --medir

import fs from 'node:fs';
import path from 'node:path';
import { ffmpeg, sondear, tieneAudio, numero, arrancar } from './herramientas.mjs';

const AYUDA = `
Normaliza el volumen de la voz a -14 LUFS (el nivel que usan las redes) sin tocar el video.

Uso:
  node audio.mjs <entrada> <salida> [opciones]
  node audio.mjs <entrada> --medir

Opciones:
  --lufs -14     volumen integrado objetivo (por defecto -14).
  --pico -1.5    pico verdadero máximo en dBTP (por defecto -1.5).
  --rango 11     rango de volumen objetivo, LRA (por defecto 11).
  --limpiar      antes de normalizar quita graves de fondo, baja el ruido y comprime un poco la voz.
  --medir        solo mide y no escribe nada.

Hace dos pasadas: primero mide y después aplica con esas medidas, así el resultado queda cerca
del objetivo. Al final mide la salida y muestra el antes y el después. El video se copia tal cual.
Salida .wav queda en PCM; cualquier otra, en AAC. Necesita ffmpeg y ffprobe.
`;

// Cadena para limpiar la voz antes de normalizar: corta graves, baja ruido y comprime suave.
export const LIMPIEZA = 'highpass=f=70,afftdn=nf=-28,acompressor=threshold=-18dB:ratio=2.5:attack=10:release=200';

function leerMedida(texto) {
  const bloque = /\{[^{}]*"input_i"[^{}]*\}/.exec(texto);
  if (!bloque) throw new Error('ffmpeg no devolvió la medida de volumen (filtro loudnorm)');
  const d = JSON.parse(bloque[0]);
  const n = (v) => (/inf/.test(String(v)) ? -Infinity : Number(v));
  return {
    integrado: n(d.input_i),
    pico: n(d.input_tp),
    rango: n(d.input_lra),
    umbral: n(d.input_thresh),
    desfase: n(d.target_offset),
  };
}

/** Mide el volumen integrado, el pico verdadero y el rango de un archivo. */
export function medir(ruta, { lufs = -14, pico = -1.5, rango = 11, previo = '' } = {}) {
  const info = sondear(ruta);
  if (!tieneAudio(info)) throw new Error(`${ruta} no tiene audio`);
  const filtro = `${previo ? `${previo},` : ''}loudnorm=I=${lufs}:TP=${pico}:LRA=${rango}:print_format=json`;
  const { error } = ffmpeg(['-nostats', '-i', ruta, '-vn', '-af', filtro, '-f', 'null', '-']);
  return leerMedida(error);
}

/** Normaliza y devuelve { antes, despues }. */
export function normalizar(entrada, salida, { lufs = -14, pico = -1.5, rango = 11, limpiar = false } = {}) {
  if (path.resolve(entrada) === path.resolve(salida))
    throw new Error('la salida debe ser un archivo distinto de la entrada');
  const previo = limpiar ? LIMPIEZA : '';
  const antes = medir(entrada, { lufs, pico, rango, previo });
  if (antes.integrado === -Infinity) throw new Error('el audio está en silencio total: no hay nada que normalizar');
  const filtro =
    `${previo ? `${previo},` : ''}loudnorm=I=${lufs}:TP=${pico}:LRA=${rango}` +
    `:measured_I=${antes.integrado}:measured_TP=${antes.pico}:measured_LRA=${antes.rango}` +
    `:measured_thresh=${antes.umbral}:offset=${antes.desfase}:linear=true,aresample=48000`;
  const esWav = path.extname(salida).toLowerCase() === '.wav';
  const audio = esWav ? ['-c:a', 'pcm_s16le'] : ['-c:a', 'aac', '-b:a', '192k'];
  const video = esWav ? ['-vn'] : ['-map', '0:v?', '-c:v', 'copy'];
  fs.mkdirSync(path.dirname(path.resolve(salida)), { recursive: true });
  ffmpeg(['-y', '-loglevel', 'error', '-i', entrada, '-map', '0:a:0', ...video, '-af', filtro, ...audio, salida]);
  const despues = medir(salida, { lufs, pico, rango });
  return { antes, despues };
}

const texto = (m) => `${m.integrado.toFixed(1)} LUFS, pico ${m.pico.toFixed(1)} dBTP, rango ${m.rango.toFixed(1)} LU`;

arrancar(import.meta.url, AYUDA, ({ banderas, posicionales }) => {
  const [entrada, salida] = posicionales;
  const opciones = {
    lufs: numero(banderas.lufs, 'lufs', -14),
    pico: numero(banderas.pico, 'pico', -1.5),
    rango: numero(banderas.rango, 'rango', 11),
  };
  if (banderas.medir) {
    console.log(`Volumen: ${texto(medir(entrada, opciones))}`);
    return;
  }
  if (!salida) throw new Error('falta el archivo de salida. Ejemplo: node audio.mjs toma-limpia.mp4 toma-final.mp4');
  const r = normalizar(entrada, salida, { ...opciones, limpiar: Boolean(banderas.limpiar) });
  console.log(`Antes:   ${texto(r.antes)}`);
  console.log(`Después: ${texto(r.despues)}`);
  const fuera = Math.abs(r.despues.integrado - opciones.lufs) > 1;
  console.log(
    fuera
      ? `Aviso: quedó a más de 1 LU del objetivo (${opciones.lufs}). Suele pasar si el pico no deja subir más: revisa --pico o usa --limpiar.`
      : `Listo: ${salida}`,
  );
});
