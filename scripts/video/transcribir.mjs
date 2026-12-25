#!/usr/bin/env node
// Transcribe una toma con whisper.cpp y guarda cada palabra con su tiempo.
// Uso: node transcribir.mjs <toma> --salida palabras.json [--whisper <ejecutable>] [--modelo <ggml-*.bin>]
//                                   [--idioma es] [--hilos 4] [--vocabulario "nombres, términos"]

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ffmpeg, sondear, tieneAudio, carpetaTemporal, numero, seg, arrancar } from './herramientas.mjs';

const AYUDA = `
Transcribe una toma con whisper.cpp y guarda cada palabra con su tiempo de inicio y fin.

Uso:
  node transcribir.mjs <toma> --salida palabras.json [opciones]

Opciones:
  --whisper ruta        ejecutable de whisper.cpp (whisper-cli en versiones nuevas, main en las viejas).
                        Si no lo pasas, usa la variable WHISPER_CPP.
  --modelo ruta         modelo ggml, por ejemplo ggml-medium.bin. Si no lo pasas, usa WHISPER_MODELO.
  --idioma es           idioma de la voz (por defecto es).
  --hilos 4             hilos de CPU (por defecto 4).
  --vocabulario "..."   nombres y términos que se dicen en la toma, para que los escriba bien.

Salida: un JSON con [{ "texto", "inicio", "fin" }] en segundos. En la terminal imprime la
transcripción por frases con su segundo de inicio, para leerla completa antes de editar.
Necesita ffmpeg y whisper.cpp con un modelo descargado.
`;

const SOLO_PUNTUACION = /^[.,;:!?¡¿…"'»«)(\-]+$/;
const ETIQUETA = /^\[.*\]$|^\(.*\)$/;

/** Convierte la salida JSON de whisper.cpp (una palabra por tramo) en [{ texto, inicio, fin }]. */
export function palabrasDeWhisper(json) {
  const lista = [];
  for (const tramo of json.transcription || []) {
    const texto = String(tramo.text || '').trim();
    if (!texto || ETIQUETA.test(texto) || !tramo.offsets) continue;
    const inicio = Number(tramo.offsets.from) / 1000;
    const fin = Number(tramo.offsets.to) / 1000;
    const anterior = lista[lista.length - 1];
    // La puntuación que llega suelta se pega a la palabra anterior.
    if (SOLO_PUNTUACION.test(texto) && anterior) {
      anterior.texto += texto;
      anterior.fin = +Math.max(anterior.fin, fin).toFixed(3);
      continue;
    }
    lista.push({ texto, inicio: +inicio.toFixed(3), fin: +Math.max(fin, inicio).toFixed(3) });
  }
  return lista;
}

/** Frases legibles con su segundo de inicio. Corta en punto, signo final o a los 90 caracteres. */
export function frases(palabras) {
  const salida = [];
  let linea = '';
  let inicio = null;
  for (const p of palabras) {
    if (inicio === null) inicio = p.inicio;
    linea += `${p.texto} `;
    if (/[.?!…]$/.test(p.texto) || linea.length > 90) {
      salida.push({ inicio, texto: linea.trim() });
      linea = '';
      inicio = null;
    }
  }
  if (linea.trim()) salida.push({ inicio, texto: linea.trim() });
  return salida;
}

/** Transcribe la toma. Devuelve la lista de palabras. */
export function transcribir(toma, { whisper, modelo, idioma = 'es', hilos = 4, vocabulario = '' } = {}) {
  if (!whisper)
    throw new Error(
      'falta el ejecutable de whisper.cpp: pásalo con --whisper o en la variable WHISPER_CPP. Cómo instalarlo: mira la skill /video, paso 0.',
    );
  if (!modelo)
    throw new Error(
      'falta el modelo de whisper: pásalo con --modelo o en la variable WHISPER_MODELO (por ejemplo ggml-medium.bin).',
    );
  if (!fs.existsSync(whisper)) throw new Error(`no existe el ejecutable de whisper ${whisper}`);
  if (!fs.existsSync(modelo)) throw new Error(`no existe el modelo ${modelo}`);
  if (!tieneAudio(sondear(toma))) throw new Error(`${toma} no tiene audio`);
  const temporal = carpetaTemporal('atajo-whisper-');
  try {
    const wav = path.join(temporal, 'voz.wav');
    ffmpeg(['-y', '-loglevel', 'error', '-i', toma, '-vn', '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav]);
    const base = path.join(temporal, 'transcripcion');
    const args = [
      '-m',
      modelo,
      '-f',
      wav,
      '-l',
      idioma,
      '-t',
      String(hilos),
      '-ml',
      '1',
      '-sow',
      '-oj',
      '-of',
      base,
      '-np',
    ];
    if (vocabulario) args.push('--prompt', vocabulario);
    const r = spawnSync(whisper, args, { encoding: 'utf8', maxBuffer: 1 << 28, windowsHide: true });
    if (r.error) throw new Error(`no pude correr whisper (${r.error.message})`);
    if (r.status !== 0 || !fs.existsSync(`${base}.json`)) {
      throw new Error(
        `whisper falló (código ${r.status}): ${String(r.stderr || r.stdout)
          .trim()
          .split(/\r?\n/)
          .slice(-3)
          .join(' | ')}`,
      );
    }
    return palabrasDeWhisper(JSON.parse(fs.readFileSync(`${base}.json`, 'utf8')));
  } finally {
    fs.rmSync(temporal, { recursive: true, force: true });
  }
}

arrancar(import.meta.url, AYUDA, ({ banderas, posicionales }) => {
  const toma = posicionales[0];
  const salida = banderas.salida;
  if (!salida || salida === true) throw new Error('falta --salida palabras.json');
  const palabras = transcribir(toma, {
    whisper: banderas.whisper && banderas.whisper !== true ? banderas.whisper : process.env.WHISPER_CPP,
    modelo: banderas.modelo && banderas.modelo !== true ? banderas.modelo : process.env.WHISPER_MODELO,
    idioma: banderas.idioma && banderas.idioma !== true ? banderas.idioma : 'es',
    hilos: numero(banderas.hilos, 'hilos', 4),
    vocabulario: banderas.vocabulario && banderas.vocabulario !== true ? String(banderas.vocabulario) : '',
  });
  fs.mkdirSync(path.dirname(path.resolve(salida)), { recursive: true });
  fs.writeFileSync(salida, `${JSON.stringify(palabras, null, 1)}\n`, 'utf8');
  for (const f of frases(palabras)) console.log(`${seg(f.inicio).padStart(7)}  ${f.texto}`);
  console.log(`${palabras.length} palabras en ${salida}`);
});
