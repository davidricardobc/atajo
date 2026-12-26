// @ts-check
// Los que van encima. Un cambio que ya está en vivo casi nunca es el último: otros se hicieron sobre él, y sacarlo
// solo puede chocar con ellos. Aquí se mira antes de tocar nada, y se busca a qué versión completa se podría volver.
//
// EN: The ones on top. A change that is live is rarely the last one: others were built over it, and taking it out
// alone can clash with them. This looks before touching anything, and finds the whole version to go back to.

/** @import { Cambio, Firma } from './tipos.mjs' */

import { fechaHoy } from '../comun.mjs';
import { di, enLista } from '../idiomas.mjs';
import { deGit, git, ramaDeAhora } from './comandos.mjs';

const renglones = (texto) => texto.split('\n').filter(Boolean);
/** @param {Firma} f */
const vaDespues = (f, viejo, nuevo) =>
  viejo !== nuevo && git(f.carpeta, 'merge-base', '--is-ancestor', viejo, nuevo).ok;

/**
 * Ensaya sacarlo y deja el proyecto como estaba. null si sale limpio; si no, los archivos que chocan.
 * @param {Firma} f
 * @param {Cambio} c
 */
function enQueChoca(f, c) {
  const { carpeta } = f;
  const abierta = ramaDeAhora(carpeta);
  const estaba = abierta ? [abierta] : ['--detach', deGit(carpeta, 'rev-parse', 'HEAD')];
  deGit(carpeta, 'switch', '--quiet', '--detach', f.rama);
  try {
    const salio = git(carpeta, 'revert', '--no-commit', c.subio).ok;
    if (salio && !git(carpeta, 'diff', '--cached', '--quiet').ok) return null;
    return renglones(git(carpeta, '-c', 'core.quotepath=off', 'diff', '--name-only', '--diff-filter=U').sale);
  } finally {
    git(carpeta, 'reset', '--merge', 'HEAD');
    deGit(carpeta, 'switch', '--quiet', ...estaba);
  }
}

/**
 * null si ese cambio se puede sacar solo; si no, los números de los que van encima (vacío si no son de la lista).
 * @param {Firma} f
 * @param {Cambio} c
 */
export function losDeEncima(f, c) {
  const archivos = enQueChoca(f, c);
  if (!archivos) return null;
  const despues = f.lista.filter((x) => x.estado === 'arriba' && vaDespues(f, c.subio, x.subio));
  const toca = (x) =>
    archivos.length &&
    git(f.carpeta, 'diff', '--name-only', `${x.subio}^`, x.subio, '--', ...archivos.map((a) => `:(top,literal)${a}`))
      .sale;
  const chocan = despues.filter(toca);
  return (chocan.length ? chocan : despues).map((x) => x.n);
}

/** @param {Firma} f */
export const conFirma = (f) => {
  const dia = fechaHoy(new Date(f.firmada));
  return di(`Subido por Atajo con la firma del ${dia}.`, `Shipped by Atajo with the signature of ${dia}.`);
};
/** Lo que lleva en el cuerpo todo commit que junta este programa, con el título que sea. */
export const DE_ATAJO = /^(?:Subido por Atajo con la firma|Shipped by Atajo with the signature) /m;

/**
 * ¿Todo lo que hay después de esa versión lo subió Atajo? Si hay algo de otra persona, no se le quita.
 * @param {Firma} f
 */
function todoEsDeAtajo(f, desde) {
  const suyos = new Set();
  return renglones(deGit(f.carpeta, 'rev-list', '--reverse', `${desde}..${f.rama}`)).every((commit) => {
    const dice = deGit(f.carpeta, 'log', '-1', '--format=%b', commit);
    const deshace = /^This reverts commit ([0-9a-f]{40})/m.exec(dice)?.[1];
    if (!DE_ATAJO.test(dice) && !suyos.has(deshace)) return false;
    suyos.add(commit);
    return true;
  });
}

/**
 * La versión completa que estaba en vivo, y sana, justo antes de ese cambio, y los de la lista que salen con ella.
 * null si no consta que estuviera sana, o si devolverse le quitaría algo a otra persona.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function versionDeAntes(f, c) {
  if (!c.antes || c.veniaMala || !todoEsDeAtajo(f, c.antes)) return null;
  // Todo lo que no estaba en esa versión: también los que salieron en la misma tanda y van debajo
  const { antes } = c;
  const salen = f.lista.filter((x) => x.n !== c.n && x.estado === 'arriba' && vaDespues(f, antes, x.subio));
  return { a: c.antes, salen: salen.map((x) => x.n) };
}

/** «el 3 y el 4» */
export const losNumeros = (cuales) => enLista(cuales.map((n) => di(`el ${n}`, `${n}`)));
