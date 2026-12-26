// @ts-check
// El veredicto del guardián. Lo apunta el gancho que corre cuando ese agente termina, no quien hizo el cambio, y vale
// para un commit exacto: si después cambia una letra, hay que revisarlo otra vez.
//
// EN: The guardian's verdict. It is written down by the hook that runs when that agent finishes, not by whoever made
// the change, and it counts for one exact commit: if a single letter changes afterwards, it has to be reviewed again.

/** @import { Cambio } from './tipos.mjs' */

import path from 'node:path';
import { leerTexto } from '../comun.mjs';
import { di } from '../idiomas.mjs';
import { MINUTO } from './comandos.mjs';
import { cambiar, firmada } from './lista.mjs';

const VEREDICTO =
  /(?:VEREDICTO|VERDICT)\s+`?([0-9a-f]{7,40})`?\s*:\s*\**\s*(no\s+pasa|pasa|fails?|pass(?:es)?)(?!\p{L})/iu;

// Lo que no frena el cambio, pero ella debe saber: el guardián lo escribe así, y si solo se quedara en su respuesta
// nadie se lo contaría.
const AVISO = /^[\s>*•-]*(?:Aviso|Heads-?up)\**\s*:\**\s*/i;
const losAvisos = (dijo) =>
  String(dijo)
    .split('\n')
    .filter((l) => AVISO.test(l))
    .map((l) => l.replace(AVISO, '').trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, 3);

/** Lo que frenó va de primero: los renglones enteros que quepan. */
function elComienzo(texto, tope = 900) {
  if (texto.length <= tope) return texto;
  const hasta = texto.lastIndexOf('\n', tope);
  return `${texto.slice(0, hasta > 0 ? hasta : tope).trimEnd()}\n…`;
}

/**
 * ¿Leyó la hoja con la herramienta, o contestó de memoria?
 * @param {Cambio} c
 */
function abrioLaHoja(conversacion, c) {
  try {
    const hoja = path.basename(c.hoja ?? ' ');
    return leerTexto(conversacion)
      .split('\n')
      .some((l) => l.includes('"tool_use"') && l.includes(hoja));
  } catch {
    return false; // sin su conversación no se sabe
  }
}

const van = (revisor, id) => (revisor?.id === id ? revisor.van : 0);

// Lo que el guardián ya leyó sale casi gratis durante cinco minutos: después, retomarlo cuesta lo mismo que abrir otro
const FRESCO = 5 * MINUTO;
const HASTA = 8; // cambios seguidos: con más, la conversación se le hace larga

/**
 * El guardián que ya conoce este proyecto y puede con el que sigue, o ''.
 * @param {import('./tipos.mjs').Firma} f
 */
export function elMismoRevisor(f, sesion = process.env.CLAUDE_CODE_SESSION_ID, ahora = Date.now()) {
  const r = f.revisor;
  return r && sesion && r.sesion === sesion && r.van < HASTA && ahora - r.cuando < FRESCO ? r.id : '';
}

/**
 * Lo llama el hook SubagentStop cuando termina el guardián. Solo cuenta si de verdad abrió la hoja de ese commit.
 * Devuelve el veredicto, { falta } con lo que le faltó decir, o null si no era eso.
 */
export function apuntarVeredicto(
  raiz,
  {
    agent_type: tipo = '',
    agent_id: id = '',
    session_id: sesion = '',
    last_assistant_message: dijo = '',
    agent_transcript_path: conversacion = '',
  } = {},
  ahora = new Date(),
) {
  if (!/(?:^|:)guardian$/i.test(tipo)) return null;
  const f = firmada(raiz);
  if (!f?.lista.some((x) => x.commit && x.estado === 'falta')) return null; // lo llamaron para otra cosa

  const ultimo = [...String(dijo).matchAll(new RegExp(VEREDICTO, 'giu'))].at(-1);
  const [, sha, como] = ultimo ?? [];
  const c = sha && f.lista.find((x) => x.commit?.startsWith(sha));
  if (!c) {
    return {
      falta: di(
        'Falta tu veredicto. Lee la hoja completa y termina con una línea así, con el commit que dice la hoja: ' +
          'VEREDICTO 1a2b3c4: pasa (o: no pasa)',
        'Your verdict is missing. Read the whole sheet and end with a line like this, with the commit the sheet ' +
          'names: VERDICT 1a2b3c4: pass (or: fail)',
      ),
    };
  }
  if (!c.hoja) return null; // ese ya falló en el ensayo mientras él lo leía: se corrige y se revisa otra vez
  if (!abrioLaHoja(conversacion, c)) {
    return {
      falta: di(
        `Diste el veredicto sin abrir la hoja. Léela completa y repítelo: ${c.hoja}`,
        `You gave the verdict without opening the sheet. Read all of it and say it again: ${c.hoja}`,
      ),
    };
  }

  const sinVeredicto = String(dijo)
    .split('\n')
    .filter((l) => !VEREDICTO.test(l))
    .join('\n')
    .trim();
  const revisado = {
    commit: c.commit,
    pasa: !/^(?:no|fail)/i.test(como),
    cuando: ahora.getTime(),
    dijo: sinVeredicto.slice(0, 1500),
    avisos: losAvisos(dijo),
  };
  cambiar(raiz, (hoy) => {
    hoy.empujones = 0;
    if (id) hoy.revisor = { id, sesion, cuando: revisado.cuando, van: van(hoy.revisor, id) + 1 };
    const suyo = hoy.lista.find((x) => x.n === c.n);
    if (!suyo) return; // mientras tanto firmó otra lista más corta, y ya no está
    suyo.revisado = revisado;
    if (revisado.pasa) return;
    const esta = { commit: c.commit, dijo: elComienzo(sinVeredicto) };
    suyo.devueltas = [...(suyo.devueltas ?? []), esta].slice(-3); // el PR las cuenta
  });
  return revisado;
}
