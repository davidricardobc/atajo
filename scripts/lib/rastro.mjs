// El rastro: lo que hizo un programa queda en el diario sin que Claude lo escriba. Un documento que quedó listo, un dato que se
// corrigió, un archivo que se guardó con un cliente. Sale más rápido, no gasta tokens y no depende de que alguien se acuerde.
//
// - Solo agrega al diario. Lo que sigue y lo que se cierra no lo sabe un programa: eso es de anotar.mjs.
// - cierre.mjs mira aquí: lo que ya dejó rastro no hay que volver a pedirlo.

import fs from 'node:fs';
import path from 'node:path';
import { anotarEnDiario, enUnaLinea, fechaHoy, horaAhora, leerTexto, plano } from './comun.mjs';
import { rutaDe } from './lugares.mjs';

const LARGO = 260;
const archivo = (raiz) => path.join(raiz, '.atajo', 'rastro.json');

/** Cuándo quedó el último, y cuántas veces seguidas lo dejó el cierre sin que Claude anotara nada. */
export function ultimoRastro(raiz) {
  try {
    const r = JSON.parse(leerTexto(archivo(raiz)));
    return { cuando: Number(r.cuando) || 0, seguidos: Number(r.seguidos) || 0 };
  } catch {
    return { cuando: 0, seguidos: 0 };
  }
}

/** Una línea en el diario de hoy, si no está ya. */
export function dejarRastro(raiz, que, { ahora = new Date(), seguidos = 0 } = {}) {
  const todo = enUnaLinea(que).trim();
  const linea = todo.length > LARGO ? `${todo.slice(0, LARGO - 1)}…` : todo;
  if (!linea) return;
  let ya = '';
  try {
    ya = leerTexto(rutaDe(raiz, `bitacora/diario/${fechaHoy(ahora)}.md`));
  } catch {
    /* el primero de hoy */
  }
  if (!ya.includes(linea)) anotarEnDiario(raiz, `- ${horaAhora(ahora)} · ${linea}`, ahora);
  fs.mkdirSync(path.dirname(archivo(raiz)), { recursive: true });
  fs.writeFileSync(archivo(raiz), `${JSON.stringify({ cuando: ahora.getTime(), seguidos })}\n`, 'utf8');
}

/** Los días con diario hasta hoy, del más viejo al más nuevo, y lo que dice cada uno. */
const diasEscritos = (raiz, hoy) => {
  try {
    return fs
      .readdirSync(rutaDe(raiz, 'bitacora/diario'))
      .filter((x) => /^\d{4}-\d{2}-\d{2}\.md$/.test(x) && x.slice(0, 10) <= hoy)
      .sort();
  } catch {
    return [];
  }
};
const lineasDe = (raiz, x) =>
  leerTexto(rutaDe(raiz, `bitacora/diario/${x}`))
    .split(/\r?\n/)
    .filter((l) => /^- \d{2}:\d{2} · \S/.test(l))
    .map((l) => l.slice(10));

/** Las últimas líneas del diario, de la más vieja a la más nueva: { dia, lineas }, o null si no hay. */
export function loUltimo(raiz, cuantas = 3, hoy = fechaHoy()) {
  for (const x of diasEscritos(raiz, hoy).slice(-3).reverse()) {
    const lineas = lineasDe(raiz, x);
    if (lineas.length) return { dia: x.slice(0, 10), lineas: lineas.slice(-cuantas) };
  }
  return null;
}

const COMO_SE_DICE =
  /^(?:familia|pareja|grupo|senor(?:es|as?|itas?)?|dona|cliente|empresa|family|couple|group|party|guests?|client|company|miss|with|para|desde|hasta|total)$/;
const YA_SE_VE =
  /^(?:Corregido en|Fixed in|Fila nueva en|New row in|Cómo hablarme|How to talk to me)(?!\p{L})|^[«"].+[»"] (?:quedó en|is now) /u; // eso ya está en la tabla o en su manual
/**
 * Lo que el diario dice de unas personas o cosas de una tabla: «respételes el precio que tenían», dicho el lunes, tiene que estar a
 * la vista el jueves, al volver a leer esa fila. `todos`: los demás nombres de esa columna, para saber qué palabra señala a uno solo.
 */
export function loAnotadoDe(raiz, quienes, todos = quienes, { ahora = new Date(), dias = 60, cuantas = 6 } = {}) {
  const palabras = (t) =>
    new Set(
      plano(t)
        .match(/[a-z]{4,}/g)
        ?.filter((p) => !COMO_SE_DICE.test(p)) ?? [],
    );
  const veces = new Map();
  for (const t of new Set(todos)) for (const p of palabras(t)) veces.set(p, (veces.get(p) ?? 0) + 1);
  const suyas = [...new Set(quienes.flatMap((t) => [...palabras(t)]))].filter((p) => (veces.get(p) ?? 1) < 3);
  if (!suyas.length) return [];
  const es = new RegExp(`\\b(?:${suyas.join('|')})\\b`);
  const desde = fechaHoy(new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - dias));
  return diasEscritos(raiz, fechaHoy(ahora))
    .filter((x) => x >= desde)
    .flatMap((x) =>
      lineasDe(raiz, x)
        .filter((l) => !YA_SE_VE.test(l) && es.test(plano(l)))
        .map((l) => `(${x.slice(0, 10)}) ${l.length > 200 ? `${l.slice(0, 199)}…` : l}`),
    )
    .slice(-cuantas);
}
