// @ts-check
// Cómo se dice en qué va un cambio. Está aparte para que la receta de subir (lib/produccion.mjs) se lea sin frases en
// la mitad, y para que una misma cosa se diga igual en la lista, en el error y en las aprobaciones.
//
// EN: How the state of a change is put into words. Kept apart so the shipping recipe (lib/produccion.mjs) reads
// without sentences in the middle, and so the same thing is said the same way in the list, in errors and in the
// approvals log.

/** @import { Cambio } from './tipos.mjs' */

import { enUnaLinea } from '../comun.mjs';
import { di } from '../idiomas.mjs';
import { corta } from './comandos.mjs';

export function cuando(ms) {
  const d = new Date(ms);
  const dia = d.toLocaleDateString(di('es', 'en'), { weekday: 'long', day: 'numeric', month: 'long' });
  const hora = d.toLocaleTimeString(di('es-CO', 'en-US'), { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' ');
  return `${dia}, ${hora}`;
}

/**
 * El repo no aceptó un commit. Cómo se escriben lo manda el repo: se cuenta con sus palabras y se dice por dónde sí.
 * `comoSi` es la orden que recibe otro mensaje.
 */
export const noLoAcepto = (error, comoSi) =>
  di(
    `el repo no aceptó el commit: «${error || 'no dijo por qué'}». Esa regla se cumple, no se salta. Si pide otro ` +
      `mensaje: node scripts/produccion.mjs ${comoSi} 'feat: …'. Si es por un archivo, corrígelo en su rama y repite ` +
      'la revisión',
    `the repo didn't take the commit: "${error || "it didn't say why"}". That rule is met, not skipped. If it wants ` +
      `another message: node scripts/produccion.mjs ${comoSi} 'feat: …'. If it's about a file, fix it on its branch ` +
      'and get it reviewed again',
  );

/** Lo que había cambiado encima y no cupo en su rama (volverALaRama), o ''. */
export const loQueQuedo = (copia) =>
  copia &&
  di(
    `. Quedaron archivos cambiados que no cabían en su rama: están en git stash list, como «${copia}»`,
    `. Some changed files didn't fit on its branch: they are in git stash list, as "${copia}"`,
  );

const veces = (n) => di(n === 1 ? 'una vez' : `${n} veces`, n === 1 ? 'once' : `${n} times`);

/** @param {Cambio} c */
export const enElEnsayo = (c) => c.intentos.filter((i) => i.ensayo).length;

export const loQueFallo = (i) => (i.ensayo ? di('en el ensayo, ', 'in the rehearsal, ') : '') + enUnaLinea(i.detalle);

/**
 * Por qué queda apartado uno que no salió bien: dañar producción y no pasar el ensayo no son lo mismo.
 * @param {Cambio} c
 */
export function porqueNoSalio(c) {
  const van = c.intentos.length;
  const ensayos = enElEnsayo(c);
  const ultima = enUnaLinea(c.intentos[van - 1].detalle).slice(0, 200);
  if (!ensayos) {
    return di(
      `dañó producción ${van} veces; la última: ${ultima}`,
      `it broke production ${van} times; the last one: ${ultima}`,
    );
  }
  if (ensayos === van) {
    return di(
      `no pasó el ensayo ${van} veces; la última: ${ultima}`,
      `it didn't pass the rehearsal ${van} times; the last one: ${ultima}`,
    );
  }
  return di(
    `no pasó el ensayo ${veces(ensayos)} y dañó producción ${veces(van - ensayos)}; lo último: ${ultima}`,
    `it didn't pass the rehearsal ${veces(ensayos)} and broke production ${veces(van - ensayos)}; the last ` +
      `thing: ${ultima}`,
  );
}

/**
 * « · no pasó el ensayo una vez · la dañó una vez y volvió», o ''.
 * @param {Cambio} c
 */
export function antesFallo(c) {
  const ensayos = enElEnsayo(c);
  const danos = c.intentos.length - ensayos;
  return [
    ensayos ? di(` · no pasó el ensayo ${veces(ensayos)}`, ` · didn't pass the rehearsal ${veces(ensayos)}`) : '',
    danos ? di(` · la dañó ${veces(danos)} y volvió`, ` · broke it ${veces(danos)} and went back`) : '',
  ].join('');
}

/** @param {Cambio} c */
function subiendo(c) {
  if (c.volviendo) return di('volviendo a la versión de antes', 'going back to the version from before');
  if (c.paso === 'desplegar') {
    return di(
      'a medias: está en la rama de producción y falta desplegarlo',
      'halfway: it is on the production branch and still has to be deployed',
    );
  }
  return di('subiendo', 'going up');
}

/**
 * En qué va un cambio, en palabras. Si se está mejorando uno que ya había salido, su versión de antes sigue en vivo.
 * @param {Cambio} c
 */
export function enPalabras(c) {
  const sigueArriba = c.enVivo && c.estado !== 'arriba';
  return (
    enQueVa(c) +
    (sigueArriba
      ? di(
          ` · su versión de antes sigue arriba (${corta(c.enVivo)})`,
          ` · its earlier version is live (${corta(c.enVivo)})`,
        )
      : '')
  );
}

/** @param {Cambio} c */
function enQueVa(c) {
  switch (c.estado) {
    case 'falta':
      return di('falta', 'to do');
    case 'subiendo':
      return subiendo(c);
    case 'arriba':
      return di(`arriba y sana (${corta(c.subio)})`, `live and healthy (${corta(c.subio)})`);
    case 'apartada':
      return di(`apartada: ${c.porque}`, `set aside: ${c.porque}`);
    case 'espera':
      return di(`espera: ${c.porque}`, `waiting: ${c.porque}`);
    case 'revision':
      return di(`en revisión: ${c.pr}`, `in review: ${c.pr}`);
    default:
      return undefined;
  }
}

/** @param {Cambio} c */
export const yaEsta = (c) => di(`el ${c.n} ya está: ${enPalabras(c)}`, `${c.n} is already done: ${enPalabras(c)}`);
