#!/usr/bin/env node
// Prende o apaga las skills de quien programa, y las de video y varios agentes. Vienen apagadas: a quien vende almuerzos no le
// sirven, y la descripción de cada una viaja en todas sus conversaciones. Apagada, una skill no sale en el menú ni la ve Claude; si
// la persona pide algo de eso, el manual le dice a Claude dónde leerla.
//
// Uso:
//   node scripts/taller.mjs       dice cómo están
//   node scripts/taller.mjs si    las prende, desde la próxima conversación
//   node scripts/taller.mjs no    las deja como vienen
//   Opción: --raiz <carpeta>
//
// El kit las apaga en .claude/settings.json (skillOverrides). Lo que ella escoge va en .claude/settings.local.json, que manda sobre
// el otro y no se toca al actualizar: de ese archivo solo se cambia esa parte.

import fs from 'node:fs';
import path from 'node:path';
import { cambiarLocal, encontrarRaiz, esEjecucionDirecta, leerArgumentos, leerTexto } from './lib/comun.mjs';
import { di } from './lib/idiomas.mjs';

const suyo = (raiz) => path.join(raiz, '.claude', 'settings.local.json');
const leer = (ruta) => {
  try {
    return JSON.parse(leerTexto(ruta));
  } catch {
    return {};
  }
};
const delKit = (raiz) => leer(path.join(raiz, '.claude', 'settings.json')).skillOverrides ?? {};
const estan = (raiz) => (nombre) => fs.existsSync(path.join(raiz, '.claude', 'skills', nombre, 'SKILL.md')); // las del otro idioma no están

/** Las que hoy están apagadas, por su nombre. */
export function apagadas(raiz) {
  return Object.entries({ ...delKit(raiz), ...leer(suyo(raiz)).skillOverrides })
    .filter(([, como]) => como === 'off')
    .map(([nombre]) => nombre)
    .filter(estan(raiz));
}

/** Prende las que el kit trae apagadas, o las deja como vienen. */
export function prenderTaller(raiz, si) {
  const delTaller = Object.keys(delKit(raiz));
  cambiarLocal(raiz, ({ skillOverrides: antes = {}, ...queda }) => {
    const otras = Object.fromEntries(Object.entries(antes).filter(([nombre]) => !delTaller.includes(nombre))); // las que ella apagó por su cuenta
    const suyas = { ...otras, ...(si ? Object.fromEntries(delTaller.map((nombre) => [nombre, 'on'])) : {}) };
    return Object.keys(suyas).length ? { ...queda, skillOverrides: suyas } : queda;
  });
}

function principal() {
  encontrarRaiz();
  const {
    banderas,
    posicionales: [orden = ''],
  } = leerArgumentos(process.argv.slice(2), {});
  const raiz = encontrarRaiz([banderas.raiz]);
  if (!raiz)
    throw new Error(di('no encontré kit.json hacia arriba', "I couldn't find kit.json in this folder or above it"));
  if (orden && !['si', 'sí', 'yes', 'no'].includes(orden))
    throw new Error(di(`no conozco "${orden}". Hay: si y no`, `there is no "${orden}". There's: si (yes) and no`));
  if (orden) prenderTaller(raiz, orden !== 'no');
  const [las, sin] = [Object.keys(delKit(raiz)).filter(estan(raiz)), apagadas(raiz)];
  const nombres = las.map((x) => `/${x}`).join(', ');
  console.log(
    las.some((x) => sin.includes(x))
      ? di(
          `Apagadas: ${nombres}. Si la persona pide algo de eso, lee .claude/skills/<nombre>/SKILL.md y síguela.`,
          `Off: ${nombres}. If the person asks for any of that, read .claude/skills/<name>/SKILL.md and follow it.`,
        )
      : di(
          `Prendidas: ${nombres}. ${orden ? 'Salen en el menú desde la próxima conversación; en esta, lee .claude/skills/<nombre>/SKILL.md.' : ''}`,
          `On: ${nombres}. ${orden ? "They're in the menu from the next conversation; in this one, read .claude/skills/<name>/SKILL.md." : ''}`,
        ).trim(),
  );
}

if (esEjecucionDirecta(import.meta.url)) {
  try {
    principal();
  } catch (error) {
    console.error(`Atajo: ${error.message}`);
    process.exitCode = 1;
  }
}
