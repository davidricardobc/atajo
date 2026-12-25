// ¿Hay un git que sirva en esta carpeta? Es la única parte que lo decide: los demás programas le preguntan a esta.
//
// Un Mac nuevo trae /usr/bin/git, pero es un aviso: al llamarlo sale una ventana que pide instalar las herramientas de Apple.
// Por eso, antes se pregunta si están (xcode-select -p no abre nada). Y sin una carpeta .git no se llama: no hay qué mirar.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/** ¿Es el git de aviso de un Mac sin las herramientas? */
export function soloAvisa(sistema = process.platform, ruta = process.env.PATH ?? '') {
  if (sistema !== 'darwin') return false;
  const cual = ruta
    .split(':')
    .map((d) => path.posix.join(d || '.', 'git'))
    .find((x) => fs.existsSync(x));
  if (cual !== '/usr/bin/git') return false;
  const r = spawnSync('/usr/bin/xcode-select', ['-p'], { stdio: 'ignore', timeout: 4000 });
  return r.status !== 0;
}

/** Lo que contesta git en esa carpeta, o null si no hay git, no es un repositorio o algo falló. */
export function preguntarAGit(raiz, argumentos) {
  let d = path.resolve(raiz);
  while (!fs.existsSync(path.join(d, '.git'))) {
    if (path.dirname(d) === d) return null;
    d = path.dirname(d);
  }
  if (soloAvisa()) return null;
  const r = spawnSync('git', ['-C', raiz, ...argumentos], {
    encoding: 'utf8',
    timeout: 4000,
    windowsHide: true,
    maxBuffer: 64e6,
  });
  return r.status === 0 ? r.stdout : null;
}
