#!/usr/bin/env node
// Las notas de voz: oírlas en el computador y dejarlas escritas, sin que el sonido salga de ahí. La primera vez hay que bajar con qué.
//
// Uso:
//   node scripts/oir.mjs                  en qué va: si ya sabe oír, o cuánto le falta a la descarga
//   node scripts/oir.mjs poner            aprende: baja 365 MB una sola vez, aparte, y después escribe lo que haya en la bandeja. Con el sí de la persona
//   node scripts/oir.mjs quitar           lo borra
//   node scripts/bandeja.mjs leer 'PTT-20261224-WA0007.opus'      lo que dice una nota
//   Opción: --raiz <carpeta>

import path from 'node:path';
import { encontrarRaiz, esEjecucionDirecta, leerArgumentos } from './lib/comun.mjs';
import { di } from './lib/idiomas.mjs';
import {
  aparte,
  descarga,
  oir,
  oirAparte,
  PESA,
  poner,
  porQueNo,
  quitar,
  sabeOir,
  sinEscribir,
  yaEscrita,
} from './lib/oir.mjs';

function comoVa() {
  if (sabeOir())
    return di(
      'Ya sé oír notas de voz. Se leen como cualquier archivo: node scripts/bandeja.mjs leer',
      'I can listen to voice notes. They read like any other file: node scripts/bandeja.mjs leer',
    );
  const va = descarga();
  if (va)
    return va.error
      ? di(
          `No terminé de aprender: ${va.error}. Para seguir donde iba: node scripts/oir.mjs poner`,
          `I didn't finish learning: ${va.error}. To pick up where it was: node scripts/oir.mjs poner`,
        )
      : di(`Estoy aprendiendo a oír: va en ${va.va}%.`, `I'm learning to listen: ${va.va}% done.`);
  return (
    porQueNo() ||
    di(
      `Todavía no sé oír. Con el sí de la persona: node scripts/oir.mjs poner (${PESA} MB, una sola vez)`,
      `I can't listen yet. If the person says yes: node scripts/oir.mjs poner (${PESA} MB, once)`,
    )
  );
}
/** Las que esperaban, una por una. Una que falla no para a las demás. */
function lasQueHay(raiz) {
  for (const x of sinEscribir(raiz).slice(0, 12))
    try {
      if (!yaEscrita(x.ruta)) oir(x.ruta);
    } catch {
      /* al leerla dice por qué */
    }
}

if (esEjecucionDirecta(import.meta.url)) {
  try {
    const {
      posicionales: [que = '', cual = ''],
      banderas,
    } = leerArgumentos(process.argv.slice(2), {});
    const raiz = encontrarRaiz([banderas.raiz]);
    if (!raiz)
      throw new Error(di('no encontré kit.json hacia arriba', "I couldn't find kit.json in this folder or above it"));
    if (que === 'poner') {
      const va = descarga();
      if (sabeOir() || (va && !va.error)) console.log(comoVa());
      else if (porQueNo()) throw new Error(porQueNo());
      else {
        aparte(raiz, 'bajar');
        console.log(
          di(
            `Ya empecé a bajarlo: ${PESA} MB, unos minutos según su internet. Apenas termine escribo las notas que haya en la bandeja. Dile eso, y sigan con lo demás.`,
            `The download has started: ${PESA} MB, a few minutes depending on their internet. As soon as it's done I'll write down the notes in the inbox. Tell them, and carry on.`,
          ),
        );
      }
    } else if (que === 'bajar') {
      await poner();
      lasQueHay(raiz);
    } else if (que === 'escribe') {
      const nota = path.resolve(raiz, cual);
      const rel = path.relative(raiz, nota);
      if (rel.startsWith('..') || path.isAbsolute(rel))
        throw new Error(di('esa nota está fuera de la carpeta de Atajo', 'that note is outside the Atajo folder'));
      oirAparte(nota);
    } else if (que === 'quitar')
      console.log(
        quitar()
          ? di(
              'Listo: borré el programa y ya no ocupa espacio. Lo que ya estaba escrito se queda.',
              'Done: I removed the program and it no longer takes up space. What was already written down stays.',
            )
          : di('No había nada que quitar.', 'There was nothing to remove.'),
      );
    else if (que)
      throw new Error(di(`no conozco «${que}». Son: poner, quitar`, `I don't know "${que}". They are: poner, quitar`));
    else console.log(comoVa());
  } catch (error) {
    console.error(`${di('No pude', "I couldn't")}: ${error.message}`);
    process.exitCode = 1;
  }
}
