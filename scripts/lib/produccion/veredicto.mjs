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
import { corta, MINUTO } from './comandos.mjs';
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

  const dichos = porCambio(f, String(dijo));
  if (!dichos.length) {
    return {
      falta: di(
        'Falta tu veredicto. Lee la hoja completa y termina con una línea así, con el commit que dice la hoja: ' +
          'VEREDICTO 1a2b3c4: pasa (o: no pasa)',
        'Your verdict is missing. Read the whole sheet and end with a line like this, with the commit the sheet ' +
          'names: VERDICT 1a2b3c4: pass (or: fail)',
      ),
    };
  }
  // Sin hoja, ese ya falló en el ensayo mientras él lo leía: se corrige y se revisa otra vez
  const suyos = dichos.filter(({ c }) => c.hoja);
  if (!suyos.length) return null;
  const sinAbrir = suyos.find(({ c }) => !abrioLaHoja(conversacion, c));
  if (sinAbrir) {
    return {
      falta: di(
        `Diste el veredicto sin abrir la hoja. Léela completa y repítelo: ${sinAbrir.c.hoja}`,
        `You gave the verdict without opening the sheet. Read all of it and say it again: ${sinAbrir.c.hoja}`,
      ),
    };
  }

  const revisados = suyos.map(({ c, como, texto }) => ({
    n: c.n,
    revisado: {
      commit: c.commit ?? '',
      pasa: !/^(?:no|fail)/i.test(como),
      cuando: ahora.getTime(),
      dijo: texto.slice(0, 1500),
      avisos: losAvisos(texto),
    },
    devuelta: { commit: c.commit ?? '', dijo: elComienzo(texto) },
  }));
  cambiar(raiz, (hoy) => {
    hoy.empujones = 0;
    if (id) hoy.revisor = { id, sesion, cuando: ahora.getTime(), van: van(hoy.revisor, id) + revisados.length };
    for (const { n, revisado, devuelta } of revisados) {
      const suyo = hoy.lista.find((x) => x.n === n);
      if (!suyo) continue; // mientras tanto firmó otra lista más corta, y ya no está
      suyo.revisado = revisado;
      if (!revisado.pasa) suyo.devueltas = [...(suyo.devueltas ?? []), devuelta].slice(-3); // el PR las cuenta
    }
  });
  const callados = f.lista.filter((x) => sinDecir(x, dichos) && abrioLaHoja(conversacion, x)).map((x) => x.commit);
  if (callados.length) {
    return {
      falta: di(
        `Los demás quedaron apuntados. Te falta el veredicto de ${corta(callados[0])}: su hoja la abriste y no ` +
          'dijiste si pasa',
        `The others are written down. The verdict for ${corta(callados[0])} is missing: you opened its sheet and ` +
          "didn't say whether it passes",
      ),
    };
  }
  return { ...revisados[revisados.length - 1].revisado, pasa: revisados.every((x) => x.revisado.pasa) };
}

/** @param {Cambio} x */
const sinDecir = (x, dichos) =>
  x.hoja && x.estado === 'falta' && x.revisado?.commit !== x.commit && !dichos.some(({ c }) => c.n === x.n);

/**
 * Lo que dijo de cada cambio: lo escrito desde el veredicto anterior hasta el suyo. Si repite uno, vale el último.
 * @param {import('./tipos.mjs').Firma} f
 * @param {string} dijo
 * @returns {{ c: Cambio, como: string, texto: string }[]}
 */
function porCambio(f, dijo) {
  /** @type {{ c: Cambio, como: string, texto: string }[]} */
  const dichos = [];
  let antes = '';
  for (const renglon of dijo.split('\n')) {
    const [, sha, como] = VEREDICTO.exec(renglon) ?? [];
    if (!sha) {
      antes += `${renglon}\n`;
      continue;
    }
    const c = f.lista.find((x) => x.commit?.startsWith(sha));
    if (!c) continue;
    const ya = dichos.find((x) => x.c === c);
    if (ya) Object.assign(ya, { como, texto: `${ya.texto}\n${antes}`.trim() });
    else dichos.push({ c, como, texto: antes.trim() });
    antes = '';
  }
  const ultimo = dichos.at(-1);
  if (ultimo) ultimo.texto = `${ultimo.texto}\n${antes}`.trim(); // lo que haya escrito después
  return dichos;
}
