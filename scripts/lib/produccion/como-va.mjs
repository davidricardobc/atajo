// @ts-check
// Cómo va la lista, en palabras de la persona: lo que ve si pregunta, lo que lee Claude al abrir una conversación y
// los PR que siguen esperando a alguien del equipo después de terminar.
//
// EN: How the list is going, in the person's words: what they see when they ask, what Claude reads when a
// conversation opens, and the PRs still waiting for someone on the team after the list is done.

/** @import { Cambio, Firma } from './tipos.mjs' */

import { leerFirma } from '../firmas.mjs';
import { comoVanLosPr } from '../github.mjs';
import { di, enLista } from '../idiomas.mjs';
import { DIA } from './comandos.mjs';
import { firmada, ocupado, seRetoma, siguiente } from './lista.mjs';
import { sinRespuesta } from './sin-nadie.mjs';
import { antesFallo, cuando, enPalabras } from './textos.mjs';

const EN_QUE_VA_EL_PR = {
  aprobado: ['aprobado', 'approved'],
  cambios: ['con cambios pedidos', 'changes requested'],
  espera: ['espera revisión', 'waiting for review'],
  unido: ['ya lo unieron', 'merged'],
  cerrado: ['lo cerraron sin unirlo', 'closed without merging'],
};

/**
 * El que está en camino todavía no llega a producción: se está probando o ensayando.
 * @param {Firma} f
 */
export const enEnsayo = (f, n) =>
  Boolean(n && (f.ensayar || f.porPr) && f.lista.find((x) => x.n === n)?.estado === 'falta');

/** @param {Firma} f */
function hastaCuando(f) {
  if (f.cerrada) return di('Lista cerrada', 'List closed');
  if (Date.now() >= f.hasta) return di('La firma se venció', 'The signature ran out');
  if (f.pausa) return di('En pausa: escribe «sigue» y continúa', 'Paused: type "go on" and it continues');
  return di(`Firmada hasta ${cuando(f.hasta)}`, `Signed until ${cuando(f.hasta)}`);
}

/**
 * Lo que avisó quien revisó, sin frenar el cambio. Se cuenta cuando ya salió: antes todavía puede cambiar.
 * @param {Cambio} c
 */
const susAvisos = (c) =>
  ['arriba', 'revision'].includes(c.estado)
    ? (c.revisado?.avisos ?? []).map((a) => `\n   ${di('Aviso del revisor', 'The reviewer says')}: ${a}`).join('')
    : '';

/** @param {Cambio} c */
function renglon(c, van) {
  const pr = c.estado === 'revision' && van?.has(c.pr) ? ` (${di(...EN_QUE_VA_EL_PR[van.get(c.pr)])})` : '';
  return `${c.n}. ${c.que} · ${enPalabras(c)}${pr}${c.estado === 'apartada' ? '' : antesFallo(c)}${susAvisos(c)}`;
}

/** @param {Firma} f */
function loQueNadieContesto(f) {
  const pidio = sinRespuesta(f).map((x) => x.que);
  if (!pidio.length) return '';
  return di(
    `Nadie contestó, y siguió sin eso: ${enLista(pidio.map((que) => `«${que}»`))}.`,
    `Nobody answered, and it went on without it: ${enLista(pidio.map((que) => `"${que}"`))}.`,
  );
}

export function comoVa(raiz) {
  const f = leerFirma(raiz, 'produccion');
  if (!f) return di('No hay una lista firmada.', "There's no signed list.");
  const cuantos = (estado) => f.lista.filter((c) => c.estado === estado).length;
  const enVivo = f.lista.filter((c) => c.estado === 'arriba' || c.enVivo).length;
  const [arriba, enPr, todos] = [enVivo, cuantos('revision'), f.lista.length];
  const van = enPr ? comoVanLosPr(f.carpeta, f.repo) : null;
  const total = f.porPr
    ? di(`${enPr} de ${todos} en revisión, como PR`, `${enPr} of ${todos} in review, as PRs`)
    : di(`${arriba} de ${todos} en producción`, `${arriba} of ${todos} in production`);
  const hayApartado = f.lista.some((c) => c.estado === 'apartada' && seRetoma(f, c));
  const hayConCambios = f.lista.some((c) => van?.get(c.pr) === 'cambios' && seRetoma(f, c));
  return [
    `${f.proyecto}: ${total}. ${hastaCuando(f).replace(/\.?$/, '.')}`,
    f.emergencia &&
      di(
        `OJO: producción quedó mala con el ${f.emergencia}. Primero se recupera.`,
        `CAREFUL: production was left broken by ${f.emergencia}. That comes first.`,
      ),
    ...f.lista.map((c) => renglon(c, van)),
    loQueNadieContesto(f),
    hayApartado &&
      di(
        'Lo apartado se retoma con esta misma firma apenas esté lo que falta: node scripts/produccion.mjs empezar N',
        'What was set aside is picked up again with this same signature as soon as the missing piece is there: ' +
          'node scripts/produccion.mjs start N',
      ),
    hayConCambios &&
      di(
        'Un PR con cambios pedidos se corrige en su misma rama: node scripts/produccion.mjs empezar N',
        'A PR with changes requested is fixed on its same branch: node scripts/produccion.mjs start N',
      ),
    arriba &&
      di('Quitar uno: node scripts/produccion.mjs volver N', 'Take one out: node scripts/produccion.mjs rollback N'),
  ]
    .filter(Boolean)
    .join('\n');
}

const DIAS_CON_PR = 7;
/** La lista ya terminó, pero sus PR siguen esperando a alguien: por unos días se cuenta en qué van. */
function losPrQueEsperan(raiz) {
  const f = leerFirma(raiz, 'produccion');
  if (!f?.porPr || !f.lista.some((c) => c.estado === 'revision')) return '';
  const termino = f.cerrada?.cuando ?? f.hasta;
  if (Date.now() - termino > DIAS_CON_PR * DIA) return '';
  return `${di('## Los PR que quedaron en revisión', '## The PRs left in review')}\n${comoVa(raiz)}`;
}

/** @param {Firma} f */
function enCamino(f) {
  const n = ocupado(f);
  if (!n) return '';
  if (enEnsayo(f, n)) {
    return di(
      `El ${n} se está probando en este momento: todavía no ha salido.`,
      `${n} is being tested right now: it hasn't gone out yet.`,
    );
  }
  return di(`El ${n} está subiendo en este momento.`, `${n} is going up right now.`);
}

/** @param {Firma} f */
function quienSigue(f, sesion) {
  const c = siguiente(f);
  if (!c || f.pausa) return '';
  if ((f.trabaja ?? f.sesion) === sesion) {
    return di(`Sigue con el ${c.n} sin preguntarle.`, `Go on with ${c.n} without asking.`);
  }
  return di(
    `La llevaba otra conversación. Dile cómo va; si quiere que siga aquí: \`node scripts/produccion.mjs empezar ` +
      `${c.n}\`.`,
    `Another conversation had it. Tell them where it stands; if they want it to go on here: \`node ` +
      `scripts/produccion.mjs start ${c.n}\`.`,
  );
}

/** Al abrir una conversación, o al resumirse una larga: cómo va lo que firmó. '' si no hay nada abierto. */
export function alEmpezar(raiz, sesion) {
  const f = firmada(raiz);
  if (!f) return losPrQueEsperan(raiz);
  return [
    di('## Lo que firmó para llevar hasta producción', '## What they signed to take all the way to production'),
    comoVa(raiz),
    enCamino(f),
    quienSigue(f, sesion),
    di('Cómo se trabaja: .claude/skills/produccion/SKILL.md', "How it's done: .claude/skills/production/SKILL.md"),
  ]
    .filter(Boolean)
    .join('\n');
}
