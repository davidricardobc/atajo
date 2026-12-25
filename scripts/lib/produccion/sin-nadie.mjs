// @ts-check
// Un permiso o una pregunta que nadie contesta. La persona firmó y se fue: la pregunta queda en su pantalla tres
// minutos, y si no la contesta, Claude sigue con lo demás y queda apuntado qué se quedó sin respuesta. Nunca se da un
// permiso por ella.
//
// EN: A permission or a question nobody answers. The person signed and left: the question stays on their screen for
// three minutes, and if they don't answer, Claude goes on with the rest and what went unanswered is written down. A
// permission is never granted for them.

/** @import { Firma } from './tipos.mjs' */

import fs from 'node:fs';
import path from 'node:path';
import { enUnaLinea } from '../comun.mjs';
import { finalDe, partes } from '../conversacion.mjs';
import { di } from '../idiomas.mjs';
import { segundos } from './comandos.mjs';
import { cambiar, firmada } from './lista.mjs';

/**
 * Lo que recibe el gancho.
 * @typedef {object} Permiso
 * @property {string} [session_id]
 * @property {string} [transcript_path]
 * @property {string} [agent_id]
 * @property {string} [tool_name]
 * @property {Record<string, any>} [tool_input]
 */

const NADIE_S = 180; // lo que espera un permiso en la pantalla antes de seguir sin él
const NADIE = () => di('Nadie contestó', 'Nobody answered');

/**
 * Esa acción en la conversación: en qué archivo está y con qué número. La de un agente queda en un archivo suyo.
 * @param {Permiso} permiso
 */
function laAccion({ transcript_path: ruta = '', agent_id: agente, tool_name: con, tool_input: datos }) {
  const donde = agente ? path.join(ruta.replace(/\.jsonl$/, ''), 'subagents', `agent-${agente}.jsonl`) : ruta;
  const todo = finalDe(donde).flatMap(partes);
  const suyas = todo.filter((c) => c.type === 'tool_use' && c.name === con);
  const laMisma = suyas.findLast((c) => JSON.stringify(c.input) === JSON.stringify(datos));
  const sinContestar = () => suyas.findLast((c) => !todo.some((r) => r.tool_use_id === c.id));
  const id = (laMisma ?? sinContestar())?.id;
  return id && { donde, id };
}

/**
 * Lo que se le contestó a esa acción, o undefined si todavía nada.
 * @param {{ donde?: string, id?: string }} accion
 * @param {number} [tope]
 */
function loContestado({ donde, id }, tope) {
  return finalDe(donde, tope)
    .flatMap(partes)
    .find((c) => c.type === 'tool_result' && c.tool_use_id === id);
}

/**
 * Lo que de verdad se quedó sin respuesta: si ella alcanzó a contestar mientras se esperaba, en la conversación quedó
 * otra cosa.
 * @param {Firma} f
 */
export function sinRespuesta(f) {
  return (f.pidio ?? []).filter((x) => {
    if (!x.id || !x.donde || !fs.existsSync(x.donde)) return true;
    return JSON.stringify(loContestado(x, Infinity) ?? '').includes(NADIE());
  });
}

const sinEsaPregunta = () =>
  [
    di(
      `Atajo: ${NADIE()} esa pregunta en tres minutos, y quedó apuntada para cuando vuelva.`,
      `Atajo: ${NADIE()} that question in three minutes, and it's written down for when they're back.`,
    ),
    di(
      'Si es de criterio y se puede devolver, escoge lo mejor, anótalo y sigue.',
      "If it's a judgement call that can be undone, pick the best one, note it and go on.",
    ),
    di(
      "Si solo la sabe ella, aparta ese cambio (`node scripts/produccion.mjs apartar N --porque '…'`) y pasa al " +
        'siguiente.',
      "If only they know, set that change aside (`node scripts/produccion.mjs skip N --porque '…'`) and move on.",
    ),
  ].join(' ');

const sinEsePermiso = () =>
  [
    di(
      `Atajo: ${NADIE()} ese permiso en tres minutos, y quedó apuntado para cuando vuelva. No lo intentes de ` +
        'otra forma.',
      `Atajo: ${NADIE()} that permission in three minutes, and it's written down for when they're back. Don't ` +
        'try it another way.',
    ),
    di(
      'Lo de la lista sube con `node scripts/produccion.mjs subir N`, que ya tiene su firma.',
      "What's on the list goes up with `node scripts/produccion.mjs ship N`, which already has their signature.",
    ),
    di(
      'Para lo demás, busca cómo seguir sin eso; si este cambio no puede, apártalo (`node scripts/produccion.mjs ' +
        "apartar N --porque '…'`) y pasa al siguiente.",
      "For anything else, find how to go on without it; if this change can't, set it aside (`node " +
        "scripts/produccion.mjs skip N --porque '…'`) and move on.",
    ),
  ].join(' ');

/**
 * Salió un permiso (o una pregunta) mientras se lleva una lista firmada. Queda en la pantalla y ella puede
 * contestarlo; esto espera a su lado. Devuelve lo que se le dice a Claude para que siga sin eso, o '' si ella
 * contestó o si esta conversación no lleva ninguna lista: ahí se pregunta como siempre.
 * @param {string} raiz
 * @param {Permiso} [entrada]
 */
export async function siNadieContesta(raiz, entrada = {}) {
  const { session_id: sesion, tool_name: con = '', tool_input: datos = {} } = entrada;
  const laLlevaEsta = () => {
    const f = firmada(raiz);
    return Boolean(f && !f.pausa && (f.trabaja ?? f.sesion) === sesion);
  };
  if (!laLlevaEsta()) return '';
  let accion;
  for (let s = 0; s < NADIE_S; s += 3) {
    await segundos(3);
    accion ??= laAccion(entrada);
    if (accion && loContestado(accion)) return '';
  }
  if (!laLlevaEsta()) return '';

  const pregunta = datos.questions?.[0]?.question;
  const que = enUnaLinea(pregunta ?? datos.command ?? datos.file_path ?? datos.url ?? con).slice(0, 160);
  cambiar(raiz, (f) => {
    const otras = (f.pidio ?? []).filter((x) => x.que !== que);
    f.pidio = [...otras, { que, cuando: Date.now(), ...accion }].slice(-20);
  });
  return pregunta ? sinEsaPregunta() : sinEsePermiso();
}
