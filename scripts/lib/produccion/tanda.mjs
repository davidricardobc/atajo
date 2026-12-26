// @ts-check
// Varios cambios en una sola tanda. Cada uno se hace encima del anterior, en su rama; el guardián los lee juntos, se
// ensayan juntos y salen juntos, cada uno en su commit para poder quitarlo solo. Así se espera una vez y no una por
// cambio. Si la tanda no pasa las pruebas o el ensayo, va de a uno: ahí se sabe cuál fue, y producción no se tocó.
//
// EN: Several changes in one batch. Each is built on top of the previous one, on its own branch; the guardian reads them
// together, they are rehearsed together and they ship together, each in its own commit so it can be taken out alone.
// That way the waiting happens once and not once per change. If the batch fails the tests or the rehearsal, they go one
// by one: that shows which one it was, and production wasn't touched.

/** @import { Cambio, Firma, Resultado } from './tipos.mjs' */

import { di } from '../idiomas.mjs';
import { corta, deGit, git } from './comandos.mjs';
import { losNumeros } from './encima.mjs';

export const JUNTOS = 5; // con más, el guardián lee demasiado de una

/** @param {Firma} f */
const yaTiene = (f, viejo, nuevo) => git(f.carpeta, 'merge-base', '--is-ancestor', viejo, nuevo).ok;

/**
 * Desde qué commit empieza lo suyo, y si va encima de otro de la lista. Si ya trajo a su rama lo nuevo de producción, o
 * la movió, vuelve a contar desde producción.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function laBase(f, c, rama) {
  const comun = deGit(f.carpeta, 'merge-base', f.rama, rama);
  const encima = Boolean(c.base && c.base !== comun && yaTiene(f, c.base, rama) && yaTiene(f, comun, c.base));
  return { base: encima && c.base ? c.base : comun, encima };
}

/**
 * El cambio sobre el que se hizo este, si todavía no ha salido; o null.
 * @param {Firma} f
 * @param {Cambio} c
 */
function elDeAbajo(f, c) {
  const x = c.sobre && f.lista.find((y) => y.n === c.sobre);
  return x && c.rama && x.estado !== 'arriba' && laBase(f, c, c.rama).encima ? x : null;
}

/**
 * Los que van debajo y todavía no han salido, desde el primero.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function losDeAbajo(f, c) {
  /** @type {Cambio[]} */
  const abajo = [];
  for (let x = elDeAbajo(f, c); x; x = elDeAbajo(f, x)) abajo.unshift(x);
  return abajo;
}

/** @param {Cambio} x */
const vaASalir = (x) => x.estado === 'falta' && Boolean(x.rama && x.hoja) && x.revisado?.pasa !== false;

/**
 * El último de los que ya están hechos y no han salido: encima de ese se hace el próximo. null si no hay.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function dondeVaEncima(f, c) {
  if (f.porPr || f.emergencia || f.deAUno) return null; // un PR va solo; y si algo dañó producción, de a uno
  // Uno que ya se intentó subir y no pudo no se lleva al que sigue
  const hechos = f.lista.filter((x) => x.n !== c.n && vaASalir(x) && !x.antes && !losDeAbajo(f, x).includes(c));
  return hechos.findLast((x) => !hechos.some((y) => elDeAbajo(f, y) === x)) ?? null;
}

/**
 * El más alto de los que van encima de este y ya están hechos: subir ese los sube a todos.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function elDeArriba(f, c) {
  const encima = f.lista.filter((x) => x.n !== c.n && vaASalir(x) && losDeAbajo(f, x).includes(c));
  return encima.reduce((alto, x) => (losDeAbajo(f, x).length > losDeAbajo(f, alto).length ? x : alto), c);
}

/**
 * Pone lo de ese cambio, y nada de lo que tenía debajo, encima de lo que haya abierto. Queda en el índice, sin guardar.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function ponerLoSuyo(f, c, { base, commit }) {
  const suelto = deGit(f.carpeta, 'commit-tree', `${commit}^{tree}`, '-p', base, '-m', c.que);
  return git(f.carpeta, 'cherry-pick', '--no-commit', suelto);
}

/**
 * Lo que tenía debajo ya no es lo que hay: lo corrigieron, salió distinto o no va a salir. Devuelve sobre qué va ahora
 * ({ abajo }, null si va directo sobre producción), o null si sigue igual.
 * @param {Firma} f
 * @param {Cambio} c
 */
function seMovioLoDeAbajo(f, c) {
  const viejo = f.lista.find((y) => y.n === c.sobre);
  if (!viejo || !c.rama || !laBase(f, c, c.rama).encima) return null;
  if (viejo.estado === 'falta') return viejo.commit === c.base ? null : { abajo: viejo };
  if (viejo.estado === 'arriba')
    return git(f.carpeta, 'diff', '--quiet', c.base ?? '', f.rama).ok ? null : { abajo: null };
  return viejo.estado === 'subiendo' ? null : { abajo: dondeVaEncima(f, c) };
}

/**
 * Pone ese cambio, en su misma rama, encima de lo que hay ahora debajo. Lo de antes sigue en el reflog. Devuelve null si
 * no hacía falta, o los archivos donde choca: ahí quedan las marcas para arreglarlo.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function ponerAlDia(f, c) {
  const ahora = seMovioLoDeAbajo(f, c);
  if (!ahora || !c.rama) return null;
  const { carpeta } = f;
  const { abajo } = ahora;
  const suyo = { base: laBase(f, c, c.rama).base, commit: deGit(carpeta, 'rev-parse', c.rama) };
  const dijo = deGit(carpeta, 'log', '-1', '--format=%B', suyo.commit);
  deGit(carpeta, 'switch', '--quiet', '-C', c.rama, abajo?.commit ?? f.rama);
  irEncima(c, abajo);
  for (const x of /** @type {const} */ (['hoja', 'revisado', 'commit'])) delete c[x];
  if (ponerLoSuyo(f, c, suyo).ok) {
    git(carpeta, 'commit', '--quiet', '-m', dijo); // si un gancho no lo deja, queda por guardar
    return [];
  }
  return git(carpeta, '-c', 'core.quotepath=off', 'diff', '--name-only', '--diff-filter=U').sale.split('\n');
}

/**
 * Corrigieron este, y otros van encima. El primero de ellos que ya no cabe, o null si todos caben. Deja el proyecto como
 * estaba.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function elQueChoca(f, c) {
  const alto = elDeArriba(f, c);
  if (alto === c || !c.rama || !c.commit) return null;
  const { carpeta } = f;
  const encima = [...losDeAbajo(f, alto), alto];
  deGit(carpeta, 'switch', '--quiet', '--detach', c.commit);
  try {
    return (
      encima.slice(encima.indexOf(c) + 1).find((x) => {
        const suyo = { base: laBase(f, x, x.rama).base, commit: x.commit };
        return (
          !ponerLoSuyo(f, x, suyo).ok ||
          !git(carpeta, 'commit', '--quiet', '--no-verify', '--allow-empty', '-m', x.que).ok
        );
      }) ?? null
    );
  } finally {
    git(carpeta, 'reset', '--merge', 'HEAD');
    deGit(carpeta, 'switch', '--quiet', c.rama);
  }
}

/**
 * Si unieron a mano la rama de otro de la lista que no ha salido, va encima de ese: así cada uno queda en su commit.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function reconocerElDeAbajo(f, c, rama) {
  if (f.porPr) return;
  const { base } = laBase(f, c, rama);
  const trae = f.lista.filter(
    (y) =>
      y.n !== c.n &&
      y.estado === 'falta' &&
      y.hoja &&
      y.commit &&
      yaTiene(f, y.commit, rama) &&
      !yaTiene(f, y.commit, base),
  );
  const alto = trae.find((y) => trae.every((x) => yaTiene(f, x.commit, y.commit)));
  if (alto && alto.commit !== deGit(f.carpeta, 'rev-parse', rama)) irEncima(c, alto);
}

/**
 * @param {Cambio} c
 * @param {Cambio | null} abajo
 */
export function irEncima(c, abajo) {
  delete c.sobre;
  delete c.base;
  if (abajo) Object.assign(c, { sobre: abajo.n, base: abajo.commit });
}

/**
 * Por qué esta tanda no puede salir junta, o ''.
 * @param {Firma} f
 * @param {Cambio} c
 * @param {Cambio[]} abajo
 */
export function noVanJuntos(f, c, abajo) {
  const muerto = abajo.find((x) => x.estado !== 'falta');
  if (muerto) {
    return di(
      `se hizo encima del ${muerto.n}, que no va a salir por ahora: node scripts/produccion.mjs empezar ${c.n} lo pasa ` +
        'a lo que sí, y se revisa otra vez',
      `it was built on top of ${muerto.n}, which isn't going out for now: node scripts/produccion.mjs start ${c.n} ` +
        'moves it onto what is, and it gets reviewed again',
    );
  }
  if (!abajo.length || !(f.deAUno || f.emergencia)) return '';
  return di(
    `producción se dañó, y desde ahí van de a uno: sube primero el ${abajo[0].n}`,
    `production broke, and from then on they go one by one: ship ${abajo[0].n} first`,
  );
}

/**
 * Uno de la tanda no puede salir: lo que va debajo de él, sí.
 * @param {Cambio[]} tanda desde el primero
 * @param {Cambio} x
 * @param {{ no: string }} r
 * @returns {{ no: string, n?: number, separa?: number[] }}
 */
export function loFrena(tanda, x, r) {
  if (tanda.length < 2) return r;
  const debajo = tanda[tanda.indexOf(x) - 1];
  return { ...r, n: x.n, separa: debajo ? [debajo.n] : [] };
}

/**
 * La tanda junta no pasó, y no se sabe cuál fue: de a uno se sabe.
 * @param {Cambio} c
 * @param {string} mal
 * @returns {Resultado}
 */
export const deAUno = (c, mal) => ({ no: mal, separa: [...(c.con ?? []).map((x) => x.n), c.n], deAUno: true });

/** «el 1, el 2 y el 3» y con qué commit, para el mensaje de la hoja */
export const enOrden = (cambios) =>
  `${losNumeros(cambios.map((x) => x.n))} (${cambios.map((x) => corta(x.commit)).join(', ')})`;
