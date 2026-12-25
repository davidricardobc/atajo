#!/usr/bin/env node
// Paso 0 de la skill /video: revisa que estén Node, ffmpeg, ffprobe, whisper.cpp y el proyecto de Remotion.
// Uso: node requisitos.mjs [--proyecto <carpeta>] [--whisper <ejecutable>] [--modelo <ggml-*.bin>]

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { versionDe, mensajeFalta, arrancar } from './herramientas.mjs';

const AYUDA = `
Revisa lo que necesita la skill /video antes de empezar.

Uso:
  node requisitos.mjs [--proyecto <carpeta>] [--whisper <ejecutable>] [--modelo <ggml-*.bin>]

Siempre revisa Node (18 o superior), ffmpeg y ffprobe.
  --proyecto   carpeta del proyecto de Remotion: package.json con remotion, dependencias
               instaladas, src/ con el punto de entrada y public/.
  --whisper    ejecutable de whisper.cpp (o la variable WHISPER_CPP).
  --modelo     modelo de whisper (o la variable WHISPER_MODELO).
Lo que no se pasa queda como "sin revisar". Sale con código 1 si falta algo de lo revisado.
`;

/** Revisa el proyecto de Remotion. Devuelve la lista de faltantes (vacía si está bien) y la versión. */
export function revisarProyecto(carpeta) {
  const faltan = [];
  const paquete = path.join(carpeta, 'package.json');
  if (!fs.existsSync(carpeta)) return { faltan: [`no existe la carpeta ${carpeta}`], version: null };
  if (!fs.existsSync(paquete))
    return { faltan: ['no tiene package.json: no parece un proyecto de Remotion'], version: null };
  let datos = {};
  try {
    datos = JSON.parse(fs.readFileSync(paquete, 'utf8').replace(/^﻿/, ''));
  } catch {
    faltan.push('package.json no se puede leer');
  }
  const deps = { ...(datos.dependencies || {}), ...(datos.devDependencies || {}) };
  for (const nombre of ['remotion', '@remotion/cli']) if (!deps[nombre]) faltan.push(`package.json no tiene ${nombre}`);
  let version = null;
  const instalado = path.join(carpeta, 'node_modules', 'remotion', 'package.json');
  if (fs.existsSync(instalado)) version = JSON.parse(fs.readFileSync(instalado, 'utf8')).version || null;
  else faltan.push('faltan las dependencias: corre npm install dentro del proyecto');
  const entradas = ['index.ts', 'index.tsx', 'index.js', 'index.jsx'].map((f) => path.join(carpeta, 'src', f));
  if (!entradas.some((f) => fs.existsSync(f))) faltan.push('no tiene src/index.ts (el punto de entrada de Remotion)');
  if (!fs.existsSync(path.join(carpeta, 'public')))
    faltan.push('no tiene public/ (ahí van la toma limpia y la línea de tiempo)');
  return { faltan, version };
}

/** Revisa whisper.cpp y su modelo. Devuelve la lista de faltantes. */
export function revisarWhisper(ejecutable, modelo) {
  const faltan = [];
  if (!ejecutable || !fs.existsSync(ejecutable))
    faltan.push(`no encontré el ejecutable de whisper.cpp${ejecutable ? ` en ${ejecutable}` : ''}`);
  else {
    const r = spawnSync(ejecutable, ['--help'], { encoding: 'utf8', windowsHide: true, timeout: 20000 });
    if (r.error) faltan.push(`el ejecutable de whisper no arranca (${r.error.message})`);
  }
  if (!modelo || !fs.existsSync(modelo)) faltan.push(`no encontré el modelo${modelo ? ` en ${modelo}` : ''}`);
  else if (fs.statSync(modelo).size < 1024 * 1024)
    faltan.push('el modelo pesa menos de 1 MB: la descarga quedó incompleta');
  return faltan;
}

arrancar(import.meta.url, AYUDA, ({ banderas }) => {
  const lineas = [];
  let fallas = 0;
  const ok = (texto) => lineas.push(`[ok] ${texto}`);
  const falta = (texto) => {
    lineas.push(`[falta] ${texto}`);
    fallas++;
  };

  const mayor = Number(process.versions.node.split('.')[0]);
  if (mayor >= 18) ok(`Node ${process.versions.node}`);
  else falta(`Node ${process.versions.node}: hace falta 18 o superior (https://nodejs.org)`);

  for (const nombre of ['ffmpeg', 'ffprobe']) {
    const version = versionDe(nombre);
    if (version) ok(version);
    else falta(mensajeFalta(nombre));
  }

  const whisper = banderas.whisper && banderas.whisper !== true ? banderas.whisper : process.env.WHISPER_CPP;
  const modelo = banderas.modelo && banderas.modelo !== true ? banderas.modelo : process.env.WHISPER_MODELO;
  if (whisper || modelo) {
    const faltan = revisarWhisper(whisper, modelo);
    if (faltan.length) faltan.forEach((f) => falta(`whisper: ${f}`));
    else ok(`whisper.cpp en ${whisper} con el modelo ${path.basename(modelo)}`);
  } else {
    lineas.push('[sin revisar] whisper.cpp: pasa --whisper y --modelo (o las variables WHISPER_CPP y WHISPER_MODELO)');
  }

  if (banderas.proyecto && banderas.proyecto !== true) {
    const { faltan, version } = revisarProyecto(banderas.proyecto);
    if (faltan.length) faltan.forEach((f) => falta(`Remotion: ${f}`));
    else ok(`proyecto de Remotion ${version} en ${banderas.proyecto}`);
  } else {
    lineas.push('[sin revisar] proyecto de Remotion: pasa --proyecto <carpeta>');
  }

  console.log(lineas.join('\n'));
  console.log(
    fallas ? `\nFalta ${fallas} cosa(s). Mira el paso 0 de la skill /video.` : '\nTodo lo revisado está listo.',
  );
  process.exitCode = fallas ? 1 : 0;
});
