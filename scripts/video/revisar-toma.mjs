#!/usr/bin/env node
// Revisa una toma antes de editar: duración, orientación, rotación, códec, cuadros por segundo, HDR y audio.
// Uso: node revisar-toma.mjs <toma> [--json]

import fs from 'node:fs';
import { sondear, seg, arrancar } from './herramientas.mjs';

const AYUDA = `
Revisa una toma antes de editarla.

Uso:
  node revisar-toma.mjs <toma> [--json]

Dice duración, tamaño, orientación real (ya aplicada la rotación), códec, cuadros por segundo,
si viene en HDR y cómo es el audio. Al final lista avisos para el resto del flujo.
  --json   imprime el resultado como JSON en vez de texto.
Necesita ffprobe (viene con ffmpeg).
`;

const normalizarGrados = (g) => ((Math.round(g) % 360) + 360) % 360;

/** Rotación de la pista de video en grados (0, 90, 180 o 270). */
export function rotacionDe(video) {
  for (const dato of video.side_data_list || []) {
    if (dato.rotation !== undefined && Number.isFinite(Number(dato.rotation)))
      return normalizarGrados(Number(dato.rotation));
  }
  if (video.tags && video.tags.rotate !== undefined) return normalizarGrados(Number(video.tags.rotate));
  return 0;
}

function fraccion(texto) {
  const [a, b] = String(texto || '0/1')
    .split('/')
    .map(Number);
  return b ? a / b : 0;
}

/** Revisa la toma y devuelve los datos y los avisos. */
export function revisarToma(ruta) {
  const info = sondear(ruta);
  const streams = info.streams || [];
  const video = streams.find((s) => s.codec_type === 'video' && !(s.disposition && s.disposition.attached_pic));
  const audio = streams.find((s) => s.codec_type === 'audio');
  const r = {
    archivo: ruta,
    duracion: +Number(info.format.duration || 0).toFixed(3),
    tamanoMB: +(fs.statSync(ruta).size / 1048576).toFixed(1),
    video: null,
    audio: null,
    avisos: [],
  };

  if (!video) {
    r.avisos.push('No tiene video.');
  } else {
    const rotacion = rotacionDe(video);
    const gira = rotacion === 90 || rotacion === 270;
    const ancho = gira ? video.height : video.width;
    const alto = gira ? video.width : video.height;
    const transferencia = video.color_transfer || '';
    const hdr = ['smpte2084', 'arib-std-b67'].includes(transferencia);
    const pixeles = video.pix_fmt || '';
    r.video = {
      codec: video.codec_name,
      perfil: video.profile || '',
      guardado: `${video.width}x${video.height}`,
      rotacion,
      ancho,
      alto,
      orientacion: alto > ancho ? 'vertical' : alto === ancho ? 'cuadrada' : 'horizontal',
      fps: +fraccion(video.avg_frame_rate).toFixed(3),
      fpsNominal: +fraccion(video.r_frame_rate).toFixed(3),
      bits: /10|12/.test(pixeles) ? (/12/.test(pixeles) ? 12 : 10) : 8,
      pixeles,
      transferencia,
      hdr,
    };
    if (rotacion)
      r.avisos.push(
        `Trae rotación de ${rotacion} grados guardada aparte. ffmpeg la aplica al decodificar; si otro programa la muestra acostada, es por eso.`,
      );
    if (r.video.orientacion === 'horizontal')
      r.avisos.push('La toma es horizontal: para un video vertical hay que recortarla o ponerla dentro de un marco.');
    if (hdr)
      r.avisos.push(
        `Viene en HDR (${transferencia}). Pásala a SDR con un mapa de tonos antes de comparar grados de color, o los tonos se ven lavados.`,
      );
    if (r.video.fps && r.video.fpsNominal && Math.abs(r.video.fps - r.video.fpsNominal) > 0.5) {
      r.avisos.push(
        `Cuadros por segundo variables (${r.video.fps} de promedio). Al armar la toma limpia fija 30 con --fps 30.`,
      );
    }
  }

  if (!audio) {
    r.avisos.push('No tiene audio. La skill necesita la voz para transcribir y cortar.');
  } else {
    r.audio = {
      codec: audio.codec_name,
      canales: audio.channels,
      distribucion: audio.channel_layout || '',
      muestreo: Number(audio.sample_rate) || 0,
    };
  }
  if (r.duracion > 0 && r.duracion < 3) r.avisos.push('Dura menos de 3 segundos: revisa que sea la toma correcta.');
  return r;
}

/** Resumen en texto, para la terminal. */
export function resumen(r) {
  const l = [`Toma: ${r.archivo}`, `Duración: ${seg(r.duracion)} s · ${r.tamanoMB} MB`];
  if (r.video) {
    const v = r.video;
    l.push(
      `Video: ${v.codec}${v.perfil ? ` (${v.perfil})` : ''} · se ve ${v.ancho}x${v.alto} ${v.orientacion} · guardado ${v.guardado} con rotación ${v.rotacion}`,
    );
    l.push(
      `Cuadros por segundo: ${v.fps} (nominal ${v.fpsNominal}) · ${v.bits} bits · ${v.pixeles}${v.hdr ? ' · HDR' : ''}`,
    );
  }
  if (r.audio)
    l.push(`Audio: ${r.audio.codec} · ${r.audio.canales} canal(es) ${r.audio.distribucion} · ${r.audio.muestreo} Hz`);
  l.push(r.avisos.length ? 'Avisos:' : 'Sin avisos.');
  for (const a of r.avisos) l.push(`- ${a}`);
  return l.join('\n');
}

arrancar(import.meta.url, AYUDA, ({ banderas, posicionales }) => {
  const r = revisarToma(posicionales[0]);
  console.log(banderas.json ? JSON.stringify(r, null, 2) : resumen(r));
});
