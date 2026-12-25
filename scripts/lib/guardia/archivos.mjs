// Qué archivos toca un programa, y en qué carpeta caen. Aquí no se decide si importan: eso lo saben cambiar.mjs (los de
// Atajo), borrar.mjs (los de la persona) y firmar.mjs. Una ruta se compara también sin enlaces, porque a una misma
// carpeta se llega por varios caminos.
//
// EN: Which files a program touches, and which folder they land in. Whether they matter isn't decided here: that's up to
// cambiar.mjs (Atajo's own), borrar.mjs (the person's) and firmar.mjs. Paths are compared without links too, because the
// same folder can be reached in more than one way.

import fs from 'node:fs';
import path from 'node:path';
import { aTiempo, CON_VALOR_PS, esDeRed, rutaReal } from '../consola.mjs';
import { comoRuta, queEscribe } from '../programas.mjs';

// ---------- Dónde cae una ruta ----------

const igual = (x) => (process.platform === 'linux' ? x : x.toLowerCase()); // en Windows y en Mac, SCRIPTS es scripts
const reales = new Map(); // lo que ya se le preguntó al disco en este comando
/** Cada comando mira el disco de nuevo: el anterior pudo cambiarlo. */
export const olvidarRutas = () => reales.clear();

/** La ruta sin enlaces ni nombres cortos. Si no existe, la de la carpeta más cercana que sí. */
export function sinEnlaces(x) {
  if (!reales.has(x)) {
    aTiempo();
    let r = x;
    if (!esDeRed(x))
      try {
        r = fs.realpathSync.native(x);
      } catch {
        if (path.dirname(x) !== x) r = path.join(sinEnlaces(path.dirname(x)), path.basename(x));
      }
    reales.set(x, r);
  }
  return reales.get(x);
}

/** Por dónde va una ruta dentro de otra: '' si es la misma, null si queda afuera o no se sabe. */
export function dentro(padre, hija) {
  if (!padre || !hija) return null;
  for (const real of [(x) => x, sinEnlaces]) {
    const rel = path.relative(igual(real(padre)), igual(real(hija)));
    if (!/^\.\.(?:[\\/]|$)/.test(rel) && !path.isAbsolute(rel)) return rel;
  }
  return null;
}
export const dentroDe = (carpetaDelKit, ruta, desde, raiz) =>
  dentro(path.join(raiz, carpetaDelKit), rutaReal(ruta, desde && sinEnlaces(desde)));

// ---------- Qué hace un programa con ellos ----------

// En el modo que acepta ediciones, estos corren sin preguntar.
export const BORRAN = /^(?:rm|unlink|shred|truncate|del|erase|remove-item|ri|clear-content|clc)$/;
export const ESCRIBEN = /^(?:tee|tee-object|touch|set-content|sc|add-content|ac|out-file|new-item|ni)$/;
export const MUEVEN = /^(?:mv|move|move-item|mi|ren|rename-item|rni)$/;
export const COPIAN = /^(?:cp|copy|copy-item|cpi|ln|install)$/;
/** Lo que se le da a un programa, sin sus opciones ni el texto que escribe en un archivo. */
export function argumentos(c) {
  const texto = new Set(c.ps && ESCRIBEN.test(c.programa) ? queEscribe(c).texto : []);
  return c.palabras.map(comoRuta).filter((w, j, todas) => {
    if (j <= c.desde || !w || texto.has(j) || (w.startsWith('-') && !c.citadas.has(j))) return false;
    let k = j;
    while (c.comas.has(k - 1)) k--; // -Exclude a, b: los dos son de -Exclude
    return !(c.ps && CON_VALOR_PS.test(todas[k - 1] ?? ''));
  });
}

// Los que corren un programa escrito ahí mismo: python -c '…', node -e '…'
export const CORRE_CODIGO = /^(?:python[\d.]*|py|node|deno|bun|perl|ruby|php)$/i;
export const entreComillas = (codigo) =>
  [...codigo.matchAll(/(['"`])([\p{L}\p{N} ._\-\\/:()&]{1,300})\1/gu)].map((m) => m[2]);

export const AQUI_MISMO = /^\.{1,2}[\\/]?$/;
