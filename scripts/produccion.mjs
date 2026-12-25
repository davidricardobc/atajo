#!/usr/bin/env node
// Lleva hasta producción una lista de cambios que la persona firmó, de a uno y con producción siempre sana. La skill /produccion dice
// cómo se trabaja; las reglas están en lib/produccion.mjs y la firma se pide con scripts/firma.mjs.
//
// Uso:
//   node scripts/produccion.mjs empezar N                        abre la rama de ese cambio
//   node scripts/produccion.mjs revisar N [--guardar 'qué cambió']   lo deja listo para el guardián
//   node scripts/produccion.mjs subir N                          lo ensaya en la copia firmada, lo sube y mira que quede sana; si no, se devuelve
//   node scripts/produccion.mjs volver N [--corregir]            quita uno que ya estaba arriba; con --corregir, para arreglarlo y volverlo a subir
//   node scripts/produccion.mjs apartar N --porque '…'           no va a salir: se sigue con los demás
//   node scripts/produccion.mjs espera N --porque '…'            depende de alguien
//   node scripts/produccion.mjs mirar [--minutos 15]             si producción está sana, ahora o cada minuto por un rato
//   node scripts/produccion.mjs como-va | pausar | cerrar
//   Opción en todas: --raiz <carpeta>

import { encontrarRaiz, esEjecucionDirecta, leerArgumentos } from './lib/comun.mjs';
import { di } from './lib/idiomas.mjs';
import { leerFirma } from './lib/firmas.mjs';
import { apartar, cerrar, comoVa, empezar, pausar, revisar, subir, vigilar, volver } from './lib/produccion.mjs';

const EN_INGLES = { start: 'empezar', review: 'revisar', ship: 'subir', rollback: 'volver', skip: 'apartar', wait: 'espera', watch: 'mirar', status: 'como-va', pause: 'pausar', close: 'cerrar' };
const orden = (es, en, n) => `node scripts/produccion.mjs ${di(es, en)}${n ? ` ${n}` : ''}`;
const loQueSigue = (c) => (c ? di(`Sigue el ${c.n}: «${c.que}». ${orden('empezar', 'start', c.n)}`, `Next is ${c.n}: "${c.que}". ${orden('empezar', 'start', c.n)}`)
  : di('No queda ninguno por hacer. Cuéntale qué salió, qué se apartó y qué espera su sí.', "There's none left to do. Tell them what went live, what was set aside and what's waiting for their yes."));

function contar(n, r) {
  if (r.arriba) return di(`El ${n} quedó en producción y sana (${r.arriba}). ${loQueSigue(r.sigue)}`, `${n} is live and healthy (${r.arriba}). ${loQueSigue(r.sigue)}`);
  if (r.pr) return di(`El ${n} quedó en revisión: ${r.pr}. No está en producción: lo une una persona del equipo. ${loQueSigue(r.sigue)}`, `${n} is in review: ${r.pr}. It isn't in production: a person on the team merges it. ${loQueSigue(r.sigue)}`);
  if (r.espera) return di(`El ${n} no sube sin el sí de la persona: ${r.espera}. Quedó esperando. Sigue con los demás.`, `${n} doesn't go up without the person's yes: ${r.espera}. It's waiting. Go on with the others.`);
  if (r.ensayo) {
    const [corto, igual] = [r.mal, r.suPagina ? `${r.suPagina}.` : di('Tu página sigue igual.', 'Your page is the same as before.')];
    return r.apartada ? di(`El ${n} no pasó el ensayo y ya van ${r.van} intentos: quedó apartado. ${igual} Lo último: ${corto}`, `${n} didn't pass the rehearsal, and that makes ${r.van} attempts: it's set aside. ${igual} The last thing: ${corto}`)
      : di(`El ${n} no pasó el ensayo: ${corto}\n${igual} Corrígelo en su rama, agrégale una prueba que lo habría visto, pásalo otra vez por el guardián y súbelo (intento ${r.van + 1}${r.van < 3 ? ' de 3' : ''}).`,
        `${n} didn't pass the rehearsal: ${corto}\n${igual} Fix it on its branch, add a test that would have caught it, get it past the guardian again and ship it (attempt ${r.van + 1}${r.van < 3 ? ' of 3' : ''}).`);
  }
  if (r.sigueMal) return di(`OJO: el ${n} dañó producción (${r.mal}) y al devolverlo sigue mal: ${r.sigueMal}. Nada más sube hasta recuperarla. Mira qué pasa, corrige en su rama, pásalo por el guardián y sube el ${n}.`,
    `CAREFUL: ${n} broke production (${r.mal}) and it's still bad after going back: ${r.sigueMal}. Nothing else goes up until it recovers. Find out what's wrong, fix it on its branch, get it past the guardian and ship ${n}.`);
  if (r.apartada && r.ensayos) return di(`El ${n} dañó producción y ya volvió a la versión sana. Con los ensayos van ${r.van} intentos: quedó apartado. Lo último: ${r.mal}`, `${n} broke production and it's already back on the healthy version. With the rehearsals that makes ${r.van} attempts: it's set aside. The last thing: ${r.mal}`);
  if (r.apartada) return di(`El ${n} dañó producción ${r.van} veces y volvió a la versión sana cada vez. Quedó apartado. Lo último: ${r.mal}`, `${n} broke production ${r.van} times and it went back to the healthy version each time. It's set aside. The last thing: ${r.mal}`);
  if (r.mal) return di(`El ${n} dañó producción y ya volvió a la versión sana. Qué pasó: ${r.mal}\nCorrígelo en su rama, agrégale una prueba que lo habría visto, pásalo otra vez por el guardián y súbelo (intento ${r.van + 1} de 3).`,
    `${n} broke production and it's already back on the healthy version. What happened: ${r.mal}\nFix it on its branch, add a test that would have caught it, get it past the guardian again and ship it (attempt ${r.van + 1} of 3).`);
  return di(`El ${n} no subió: ${r.no}`, `${n} didn't go up: ${r.no}`);
}

async function principal() {
  encontrarRaiz();
  const { banderas: b, posicionales: [pedida = 'como-va', ...resto] } = leerArgumentos(process.argv.slice(2), { sinValor: ['corregir'], conValor: ['minutos', 'rama', 'guardar', 'porque'] });
  const raiz = encontrarRaiz([b.raiz]);
  if (!raiz) throw new Error(di('no encontré kit.json hacia arriba', "I couldn't find kit.json in this folder or above it"));
  const que = EN_INGLES[pedida] ?? pedida;
  const [n] = resto;

  const hace = {
    empezar() { const c = empezar(raiz, n); return di(`Rama ${c.rama} abierta. Haz «${c.que}» ahí, con una prueba que lo cubra, y después: ${orden('revisar', 'review', c.n)} --guardar 'qué cambiaste'`, `Branch ${c.rama} is open. Do "${c.que}" there, with a test that covers it, and then: ${orden('revisar', 'review', c.n)} --guardar 'what you changed'`); },
    revisar() {
      const r = revisar(raiz, n, { rama: b.rama, guardar: b.guardar });
      if (r.espera) return contar(n, r);
      const corto = r.commit.slice(0, 7);
      return di(`Mándalo al agente \`guardian\` con este encargo, tal cual:\n\nLee ${r.hoja} y decide si el commit ${corto} puede ir a producción.\n\nSi pasa: ${orden('subir', 'ship', n)} (se demora unos minutos: córrelo en segundo plano y espera el aviso).`,
        `Send it to the \`guardian\` agent with this assignment, as it is:\n\nRead ${r.hoja} and decide whether commit ${corto} can go to production.\n\nIf it passes: ${orden('subir', 'ship', n)} (it takes a few minutes: run it in the background and wait to be told).`);
    },
    async subir() { const r = await subir(raiz, n, { rama: b.rama }); if (!r.arriba && !r.pr) process.exitCode = 1; return contar(n, r); },
    async volver() {
      const r = await volver(raiz, n, { corregir: b.corregir });
      if (r.no || r.sigueMal) process.exitCode = 1;
      return r.no || r.sigueMal ? contar(n, r) : b.corregir ? di(`Producción volvió a la versión de antes y quedó sana. Corrige el ${n} en su rama, pásalo por el guardián y súbelo otra vez.`, `Production is back on the version from before, and healthy. Fix ${n} on its branch, get it past the guardian and ship it again.`) : di(`El ${n} ya no está en producción, y quedó sana.`, `${n} is no longer in production, and it's healthy.`);
    },
    async mirar() {
      if (leerFirma(raiz, 'produccion')?.porPr) return di('Nada de esta lista llegó a producción: cada cambio espera en su PR.', 'Nothing on this list reached production: each change is waiting in its PR.');
      const mal = await vigilar(raiz, Math.min(Number(b.minutos) || 0, 60));
      if (mal) process.exitCode = 1;
      return mal ? di(`Producción está mala: ${mal}. Si fue el último que subió: ${orden('volver', 'rollback', 'N --corregir')}\n${comoVa(raiz)}`, `Production is broken: ${mal}. If it was the last one shipped: ${orden('volver', 'rollback', 'N --corregir')}\n${comoVa(raiz)}`) : di('Producción está sana.', 'Production is healthy.');
    },
    apartar() { return `${di(`El ${n} quedó apartado.`, `${n} is set aside.`)} ${loQueSigue(apartar(raiz, n, b.porque))}`; },
    espera() { return `${di(`El ${n} quedó esperando.`, `${n} is waiting.`)} ${loQueSigue(apartar(raiz, n, b.porque, { espera: true }))}`; },
    'como-va': () => comoVa(raiz),
    pausar() { pausar(raiz); return di('En pausa. Continúa cuando la persona escriba «sigue».', 'Paused. It continues when the person types "go on".'); },
    cerrar() { cerrar(raiz, b.porque); return `${di('Cerrada: no sube nada más con esa firma.', 'Closed: nothing else goes up with that signature.')}\n${comoVa(raiz)}`; },
  }[que];
  if (!hace) throw new Error(di(`no conozco "${pedida}". Hay: ${Object.values(EN_INGLES).join(', ')}`, `there is no "${pedida}". There's: ${Object.keys(EN_INGLES).join(', ')}`));
  if (['empezar', 'revisar', 'subir', 'volver', 'apartar', 'espera'].includes(que) && !/^\d+$/.test(n ?? '')) throw new Error(di(`dile cuál de la lista: ${orden(que, pedida)} 1`, `say which one on the list: ${orden(que, pedida)} 1`));
  console.log(await hace());
}

if (esEjecucionDirecta(import.meta.url)) principal().catch((error) => { console.error(`Atajo: ${error.message}`); process.exitCode = 1; });
