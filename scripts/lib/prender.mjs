#!/usr/bin/env node
// Vuelve a prender lo automático (la guardia, el saludo, el cierre). El instalador lo apaga cuando no hay Node, porque solo
// mostraría errores. Si esto corre, ya hay: lo llaman el ícono, los instaladores y node-portatil.
//
// Mientras está apagado, plantillas/sin-node.json hace que cualquier `node …` pida permiso: sin la guardia, nada corre solo.
// Aquí se quita lo que puso Atajo y nada más. Si la persona apagó los hooks a propósito, se queda como lo dejó.

import fs from 'node:fs';
import path from 'node:path';
import { esEjecucionDirecta, KIT, leerTexto } from './comun.mjs';

export function prender(raiz) {
  const ruta = path.join(raiz, '.claude', 'settings.local.json');
  let hay;
  try {
    hay = JSON.parse(leerTexto(ruta));
  } catch {
    return false;
  }
  if (JSON.stringify(hay) !== '{"disableAllHooks":true}' && !hay?.env?.ATAJO_SIN_NODE) return false; // lo primero, hasta la 0.5.1
  const {
    disableAllHooks: _,
    env: { ATAJO_SIN_NODE: __, ...env } = {},
    permissions: { ask = [], ...permisos } = {},
    ...queda
  } = hay;
  const preguntan = ask.filter((x) => !/^(?:Bash|PowerShell)\(node \*\)$/.test(x));
  if (preguntan.length) permisos.ask = preguntan;
  if (Object.keys(env).length) queda.env = env;
  if (Object.keys(permisos).length) queda.permissions = permisos; // lo que Claude Code anotó con un «no vuelvas a preguntar»
  if (Object.keys(queda).length) fs.writeFileSync(ruta, `${JSON.stringify(queda, null, 2)}\n`);
  else fs.rmSync(ruta);
  return true;
}

if (esEjecucionDirecta(import.meta.url)) prender(KIT);
