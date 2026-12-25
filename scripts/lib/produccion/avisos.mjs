// @ts-check
// Lo que el revisor avisó sin frenar el cambio: a la persona le llega siempre. Claude lo cuenta al terminar, pero se le
// puede olvidar o parecerle poca cosa; por eso lo cuida un programa. Cuando la lista termina, lo que no aparezca en su
// respuesta se agrega (en su página) o se le devuelve a Claude para que lo diga (en la consola). Una sola vez.
//
// EN: What the reviewer noted without holding the change back always reaches the person. Claude tells them at the end,
// but it can forget, or decide it's too small; so a program looks after it. When the list ends, whatever isn't in the
// answer gets added to it (on their page) or handed back to Claude to say (in the terminal). Once.

/** @import { Cambio, Firma } from './tipos.mjs' */

import { plano } from '../comun.mjs';
import { leerFirma } from '../firmas.mjs';
import { di } from '../idiomas.mjs';
import { cambiar, FINAL } from './lista.mjs';

const CASI_TODO = 0.6; // con esta parte de sus palabras en la respuesta, ya se lo contó

/**
 * ¿Lo que dijo ya trae ese aviso, aunque sea con otras palabras alrededor?
 * @param {string} aviso
 * @param {string} dijo
 */
function yaLoConto(aviso, dijo) {
  const suyas = [...new Set(plano(aviso).match(/[\p{L}\d]{5,}/gu))];
  return suyas.length > 0 && suyas.filter((p) => dijo.includes(p)).length >= suyas.length * CASI_TODO;
}

/**
 * ¿Claude ya no tiene más que hacer? Lo que espera su sí no lo mueve nadie más que ella.
 * @param {Firma} f
 */
const yaNoSigue = (f) =>
  Boolean(f.cerrada || f.pausa || Date.now() >= f.hasta) ||
  f.lista.every((c) => FINAL.has(c.estado) || c.estado === 'espera');

/**
 * Lo que avisó el revisor y no está en lo que Claude acaba de decir. '' si no falta nada, si la lista sigue o si la
 * lleva otra conversación. Queda apuntado como contado: no se repite.
 * @param {string} raiz
 * @param {string} sesion
 * @param {string} [dijo]
 */
export function avisosSinContar(raiz, sesion, dijo) {
  const f = leerFirma(raiz, 'produccion');
  if (!f || (f.trabaja ?? f.sesion) !== sesion || !yaNoSigue(f)) return '';
  /** @param {Cambio} c */
  const salio = (c) => ['arriba', 'revision'].includes(c.estado) && c.revisado?.avisos?.length && !c.revisado.contado;
  const nuevos = f.lista.filter(salio);
  if (!nuevos.length) return '';
  cambiar(raiz, (/** @type {Firma} */ hoy) => {
    for (const c of hoy.lista) if (c.revisado && nuevos.some((x) => x.n === c.n)) c.revisado.contado = true;
  });
  const respuesta = plano(dijo ?? '');
  return nuevos
    .flatMap((c) => (c.revisado?.avisos ?? []).filter((a) => !yaLoConto(a, respuesta)).map((a) => `- ${c.que}: ${a}`))
    .join('\n');
}

/**
 * Para agregar a la respuesta, en su página.
 * @param {string} avisos
 */
export const comoSeLee = (avisos) =>
  `${di('El revisor aprobó los cambios y avisó esto:', 'The reviewer approved the changes and noted this:')}\n${avisos}`;

/**
 * Para que lo diga Claude, en la consola.
 * @param {string} avisos
 */
export const queLoCuente = (avisos) =>
  [
    di(
      'Atajo: el revisor avisó esto y en tu respuesta no está. Cuéntaselo ahora, en una o dos líneas, con palabras de la persona y sin repetir lo demás. Si ya se lo dijiste, contesta «Listo» y nada más.',
      'Atajo: the reviewer noted this and it is not in your answer. Tell them now, in a line or two, in their own words and without repeating the rest. If you already told them, answer "Done" and nothing else.',
    ),
    avisos,
  ].join('\n');
