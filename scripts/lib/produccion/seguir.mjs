// @ts-check
// Que Claude siga hasta terminar. Cada vez que se detiene, un gancho pregunta aquí si todavía queda algo de la lista
// firmada. Si lleva varias vueltas sin mover nada, ese cambio se aparta: así una lista no se queda pegada en uno
// solo.
//
// EN: Keeps Claude going until the list is done. Each time it stops, a hook asks here whether anything signed is
// left. If several rounds go by with nothing moving, that change is set aside, so a whole list never gets stuck on
// one item.

/** @import { Cambio, Firma } from './tipos.mjs' */

import crypto from 'node:crypto';
import { di } from '../idiomas.mjs';
import { git } from './comandos.mjs';
import { cambiar, FINAL, firmada, ocupado, siguiente } from './lista.mjs';
import { loQueFallo } from './textos.mjs';

const ATASCADO = 3; // tantas veces seguidas empujado sin que nada cambie en el proyecto, ese se aparta

/**
 * Cómo está el proyecto en este momento. Si es otra que en el empujón anterior, Claude va avanzando.
 * @param {Firma} f
 */
function huella({ carpeta }) {
  const estado = [
    ['rev-parse', 'HEAD'],
    ['status', '--porcelain'],
    ['diff', 'HEAD'],
  ].map((pide) => git(carpeta, ...pide).sale);
  return crypto.createHash('sha1').update(estado.join('\n')).digest('hex');
}

// Lo que se deja prendido mientras se trabaja: eso no termina, así que no se espera
const SERVIDOR = new RegExp(
  String.raw`(?<![\w-])(?:dev|serve|server|start|preview|watch|runserver|http\.server|nodemon|ngrok` +
    String.raw`|storybook|vite|flask run|php -S)(?![\w-])|--watch|docker[ -]compose|\btail -f`,
  'i',
);

/**
 * ¿Hay algo suyo corriendo en segundo plano (el guardián, unas pruebas)? Cuando termine, Claude Code lo vuelve a
 * llamar.
 */
function esperando(tareas) {
  const esServidor = (t) => t.type === 'shell' && SERVIDOR.test(t.command ?? '');
  return (tareas ?? []).some((t) => t.status === 'running' && !esServidor(t));
}

/**
 * Apunta el empujón y devuelve el que sigue. Si ya no queda nada por hacer, cierra la lista.
 * @param {Firma} f
 */
function empujar(f, va) {
  if (f.huella !== va) Object.assign(f, { huella: va, empujones: 0 });
  let c = siguiente(f);
  if (c && (f.empujones ?? 0) >= ATASCADO && !f.emergencia) {
    Object.assign(c, {
      estado: 'apartada',
      porque: di('se intentó varias veces y no avanzó', 'it was tried several times and got nowhere'),
    });
    f.empujones = 0;
    c = siguiente(f);
  }
  if (c) {
    f.empujones = (f.empujones ?? 0) + 1;
  } else if (f.lista.every((x) => FINAL.has(x.estado))) f.cerrada = { cuando: Date.now(), porque: '', sola: true };
  return c;
}

const siPideParar = () =>
  di(
    'Si te acaba de pedir que pares: `node scripts/produccion.mjs pausar`.',
    'If they just asked you to stop: `node scripts/produccion.mjs pause`.',
  );

function recupera(n) {
  return (
    di(
      `Atajo: producción sigue mala desde el ${n}. No pares: mira qué contesta, corrige en su rama, pásalo por el ` +
        'guardián y súbelo.',
      `Atajo: production has been broken since ${n}. Don't stop: see what it answers, fix it on its branch, get it ` +
        'past the guardian and ship it.',
    ) +
    ' ' +
    `${siPideParar()}`
  );
}

/**
 * @param {Firma} f
 * @param {Cambio} c
 */
function sigueCon(f, c) {
  const n = f.lista.filter((x) => x.estado === 'falta' || x.estado === 'subiendo').length;
  const fallo = c.intentos.length ? loQueFallo(c.intentos.at(-1)).slice(0, 200) : '';
  const [antes, before] = fallo
    ? [`, que antes falló así: ${fallo}`, `, which failed like this before: ${fallo}`]
    : ['', ''];
  return [
    di(
      `Atajo: ${n === 1 ? 'falta uno' : `faltan ${n}`} de lo que firmó.`,
      `Atajo: ${n === 1 ? 'one is left' : `${n} are left`} from what they signed.`,
    ),
    di(`Sigue con el ${c.n}: «${c.que}»${antes}.`, `Go on with ${c.n}: "${c.que}"${before}.`),
    di(
      `Si depende de una decisión suya, apártalo con el porqué (\`node scripts/produccion.mjs apartar ${c.n} ` +
        `--porque '…'\`) y pasa al siguiente.`,
      `If it depends on a decision of theirs, set it aside with the reason (\`node scripts/produccion.mjs skip ` +
        `${c.n} --porque '…'\`) and move on.`,
    ),
    siPideParar(),
  ].join(' ');
}

/** ¿Todavía le toca hacer algo de lo que firmó en esta conversación? Solo mira: no cuenta como empujón. */
export function quedaAlgo(raiz, sesion) {
  const f = firmada(raiz);
  return Boolean(f && !f.pausa && (f.trabaja ?? f.sesion) === sesion && siguiente(f));
}

/** Claude se detuvo. Devuelve cuál sigue, o '' si en esta conversación no hay una lista firmada con algo por hacer. */
export function queSigue(raiz, sesion, tareas) {
  const suya = firmada(raiz);
  if (!suya || suya.pausa || (suya.trabaja ?? suya.sesion) !== sesion) return '';
  if (ocupado(suya) || esperando(tareas)) return '';
  const va = huella(suya);
  let c;
  const f = cambiar(raiz, (hoy) => {
    c = empujar(hoy, va);
  });
  if (!c) return '';
  return f.emergencia ? recupera(f.emergencia) : sigueCon(f, c);
}
