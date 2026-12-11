// Ayudas compartidas por los scripts de la skill /video.
// Sin dependencias: solo Node (18 o superior) y los programas ffmpeg y ffprobe.
// Funciona en Windows, Mac y Linux. No usa rutas fijas: busca ffmpeg en el PATH
// o en las variables ATAJO_FFMPEG y ATAJO_FFPROBE (ruta completa del ejecutable).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const VARIABLES = { ffmpeg: 'ATAJO_FFMPEG', ffprobe: 'ATAJO_FFPROBE' };
const encontradas = {};

/** Error que se lanza cuando falta ffmpeg o ffprobe. */
export class FaltaHerramienta extends Error {}

/** Texto claro para cuando falta una herramienta. */
export function mensajeFalta(nombre) {
  return `No encontré ${nombre} en el PATH. Instala ffmpeg (trae ffmpeg y ffprobe; descargas en https://ffmpeg.org/download.html), `
    + `cierra y abre la terminal y vuelve a intentar. Si ya lo tienes en otra carpeta, pon la ruta completa del ejecutable en la variable ${VARIABLES[nombre]}.`;
}

/** Comando con que se llama a ffmpeg o ffprobe, o null si no está. */
export function buscarHerramienta(nombre) {
  const candidato = process.env[VARIABLES[nombre]] || nombre;
  const r = spawnSync(candidato, ['-version'], { encoding: 'utf8', windowsHide: true });
  if (r.error || r.status !== 0) return null;
  return candidato;
}

/** Primera línea de "-version", o null si la herramienta no está. */
export function versionDe(nombre) {
  const comando = buscarHerramienta(nombre);
  if (!comando) return null;
  const r = spawnSync(comando, ['-version'], { encoding: 'utf8', windowsHide: true });
  return String(r.stdout || '').split(/\r?\n/)[0].trim();
}

/** Igual que buscarHerramienta, pero lanza FaltaHerramienta si no está. */
export function exigir(nombre) {
  if (encontradas[nombre]) return encontradas[nombre];
  const comando = buscarHerramienta(nombre);
  if (!comando) throw new FaltaHerramienta(mensajeFalta(nombre));
  encontradas[nombre] = comando;
  return comando;
}

function ultimasLineas(texto, n = 4) {
  return String(texto || '').trim().split(/\r?\n/).slice(-n).join(' | ');
}

/** Corre ffmpeg. Devuelve { codigo, salida, error }. Si falla, lanza con las últimas líneas del error. */
export function ffmpeg(args, { permitirFallo = false } = {}) {
  const r = spawnSync(exigir('ffmpeg'), ['-hide_banner', ...args], { encoding: 'utf8', maxBuffer: 1 << 28, windowsHide: true });
  if (r.error) throw r.error;
  if (r.status !== 0 && !permitirFallo) throw new Error(`ffmpeg falló (código ${r.status}): ${ultimasLineas(r.stderr)}`);
  return { codigo: r.status, salida: r.stdout || '', error: r.stderr || '' };
}

/** Lee un archivo de video, audio o imagen con ffprobe y devuelve su JSON (format y streams). */
export function sondear(ruta) {
  if (!ruta) throw new Error('falta la ruta del archivo. Usa --ayuda para ver cómo se llama.');
  if (!fs.existsSync(ruta)) throw new Error(`no existe el archivo ${ruta}`);
  const r = spawnSync(exigir('ffprobe'), ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', ruta], {
    encoding: 'utf8', maxBuffer: 1 << 26, windowsHide: true,
  });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`ffprobe no pudo leer ${ruta}: ${ultimasLineas(r.stderr)}`);
  return JSON.parse(r.stdout);
}

/** Duración en segundos según ffprobe. */
export function duracion(ruta) {
  const info = sondear(ruta);
  const valor = Number(info.format && info.format.duration);
  if (Number.isFinite(valor)) return valor;
  const conDuracion = (info.streams || []).map((s) => Number(s.duration)).filter(Number.isFinite);
  return conDuracion.length ? Math.max(...conDuracion) : 0;
}

/** Verdadero si el archivo tiene al menos una pista de audio. */
export function tieneAudio(info) {
  return (info.streams || []).some((s) => s.codec_type === 'audio');
}

/**
 * Silencios del audio con silencedetect. Devuelve [{ inicio, fin, dura }] en segundos.
 * umbral en dB (por debajo es silencio) y minima en segundos.
 */
export function detectarSilencios(ruta, { umbral = -38, minima = 0.3 } = {}) {
  const info = sondear(ruta);
  if (!tieneAudio(info)) throw new Error(`${ruta} no tiene audio`);
  const { error } = ffmpeg(['-nostats', '-i', ruta, '-vn', '-af', `highpass=f=80,silencedetect=noise=${umbral}dB:d=${minima}`, '-f', 'null', '-']);
  const lista = [];
  let inicio = null;
  for (const linea of error.split(/\r?\n/)) {
    const a = /silence_start:\s*(-?[\d.]+)/.exec(linea);
    if (a) inicio = Math.max(0, Number(a[1]));
    const b = /silence_end:\s*([\d.]+)/.exec(linea);
    if (b && inicio !== null) {
      lista.push({ inicio, fin: Number(b[1]) });
      inicio = null;
    }
  }
  // Si la toma termina en silencio, ffmpeg no imprime el final: se cierra con la duración.
  if (inicio !== null) lista.push({ inicio, fin: Number(info.format.duration) || inicio });
  return lista.map((s) => ({ inicio: +s.inicio.toFixed(3), fin: +s.fin.toFixed(3), dura: +(s.fin - s.inicio).toFixed(3) }));
}

/** Argumentos de video para codificar: H.264 si ffmpeg lo trae; si no, MPEG-4 con aviso. */
export function codificadorVideo({ crf = 17 } = {}) {
  const { salida } = ffmpeg(['-encoders'], { permitirFallo: true });
  if (/\slibx264\s/.test(salida)) return ['-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf), '-pix_fmt', 'yuv420p'];
  console.warn('Aviso: este ffmpeg no trae libx264; uso mpeg4. Para el video final instala una compilación con H.264.');
  return ['-c:v', 'mpeg4', '-q:v', '2', '-pix_fmt', 'yuv420p'];
}

/** Carpeta temporal propia en el directorio temporal del sistema. Bórrala al terminar. */
export function carpetaTemporal(prefijo = 'atajo-video-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefijo));
}

/** Argumentos simples: --clave valor, --bandera y posicionales. Acepta valores negativos (--umbral -40). */
export function leerArgumentos(argv = process.argv.slice(2)) {
  const banderas = {};
  const posicionales = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const siguiente = argv[i + 1];
      if (siguiente !== undefined && !siguiente.startsWith('--')) {
        banderas[a.slice(2)] = siguiente;
        i++;
      } else {
        banderas[a.slice(2)] = true;
      }
    } else {
      posicionales.push(a);
    }
  }
  return { banderas, posicionales };
}

/** Número de una bandera, con valor por defecto y error claro si no es número. */
export function numero(valor, nombre, porDefecto) {
  if (valor === undefined || valor === true) return porDefecto;
  const n = Number(valor);
  if (!Number.isFinite(n)) throw new Error(`--${nombre} debe ser un número y llegó "${valor}"`);
  return n;
}

/** Lee rangos "a-b,c-d" en segundos. Devuelve [[a, b], ...]. */
export function leerRangos(texto) {
  if (!texto || texto === true) return [];
  return String(texto).split(',').map((s) => s.trim()).filter(Boolean).map((tramo) => {
    const m = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(tramo);
    if (!m) throw new Error(`rango no válido "${tramo}": usa inicio-fin en segundos, por ejemplo 12.4-13.1`);
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (b <= a) throw new Error(`rango no válido "${tramo}": el fin debe ser mayor que el inicio`);
    return [a, b];
  });
}

/** Segundos con dos decimales, para mostrar. */
export function seg(n) {
  return Number(n).toFixed(2);
}

/** Verdadero si el módulo se ejecutó directamente con node (no importado por otro). */
export function esEjecucionDirecta(metaUrl) {
  if (!process.argv[1]) return false;
  const propia = pathToFileURL(path.resolve(process.argv[1])).href;
  if (process.platform === 'win32') return propia.toLowerCase() === String(metaUrl).toLowerCase();
  return propia === metaUrl;
}

/**
 * Arranque común: si el script se corrió directo, atiende --ayuda y corre la función principal.
 * Los errores salen en una línea por stderr con código 1.
 */
export function arrancar(metaUrl, ayuda, principal) {
  if (!esEjecucionDirecta(metaUrl)) return;
  const argv = process.argv.slice(2);
  if (argv.some((a) => a === '--ayuda' || a === '--help' || a === '-h')) {
    console.log(ayuda.trim());
    return;
  }
  Promise.resolve()
    .then(() => principal(leerArgumentos(argv)))
    .catch((error) => {
      console.error(`Atajo video: ${error.message}`);
      process.exitCode = 1;
    });
}
