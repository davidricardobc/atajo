#!/usr/bin/env node
// Pide una firma: un sí que la persona da antes, para algo que dura más que una acción (lib/firmas.mjs). Aquí nadie firma: esto revisa que
// se pueda, arma lo que ella tiene que ver y lo deja esperando. Firma ella, escribiendo «firmo».
//
// Uso:
//   node scripts/firma.mjs produccion <carpeta> 'Un cambio' 'Otro cambio' --sana 'https://tienda.com' [opciones]
//        --dice 'Carrito'              una palabra que tiene que salir en esa página. Varias: --sana … --dice … --sana … --dice …
//        --hasta '2026-12-25 06:00'    hasta cuándo vale (12 horas si no se dice; 72 como mucho)
//        --pruebas 'npm test'          cómo se prueba (casi siempre lo encuentra solo)
//        --desplegar '…'               el comando que lo pone en producción, si no basta con el push
//        --ensayar '…'                 el comando que pone el cambio en una copia, para mirarlo ahí antes: si no está sana, no sale
//        --copia 'https://…'           dónde se abre esa copia, si el comando no lo dice (si no, es la última dirección que imprima)
//        --volver '…'                  un comando más rápido para devolverse, si el servicio lo tiene
//        --registro 'npx vercel logs …'   de dónde sale lo que el servidor deja escrito: si algo falla, se copia antes de volver
//        --tarda 120 | --sale 'https://…/version'   cuánto se demora en salir después del push, o una página que diga el commit
//        --por-pr                      cada cambio queda como un PR que une una persona del equipo: nada llega a producción
//        --rama main   --equipo 'Slack:#dev:C0123'   --tambien despliegue
//   node scripts/firma.mjs listo <carpeta> [opciones]     qué le falta a ese proyecto para poder firmar
//   node scripts/firma.mjs equipo 'Slack:#dev:C0123'      para escribirle a su equipo sin preguntar cada vez (equipo --ya-no lo quita)
//   Opción en todas: --raiz <carpeta>
//
// Lo que se firmó lo lleva scripts/produccion.mjs.

import { encontrarRaiz, esEjecucionDirecta, leerArgumentos } from './lib/comun.mjs';
import { bloqueDelEquipo, canalesDelEquipo, leerCanal, nombreDelCanal, proponerFirma, quitarFirma } from './lib/firmas.mjs';
import { di, enLista } from './lib/idiomas.mjs';
import { estaListo, proponer } from './lib/produccion.mjs';

const EN_INGLES = { production: 'produccion', ready: 'listo', team: 'equipo' };
const MUESTRALE = (bloque) => `${di('Muéstrale esto tal cual, en un bloque aparte, y espera a que escriba «firmo»:', 'Show them this as it is, in a block of its own, and wait for them to type "I sign":')}\n\n${bloque}`;
/** Quien pide esto se va: si la firma llega después de construir, ya no hay quien firme. Claude lo lee aquí, justo a tiempo. */
const FIRMA_YA = (bloque) => `${di('Muéstrale esto ya, tal cual, en un bloque aparte, y termina ahí tu turno. Nada se construye, ni en otra carpeta, antes de que escriba «firmo»:', 'Show them this now, as it is, in a block of its own, and end your turn there. Nothing gets built, not even in another folder, before they type "I sign":')}\n\n${bloque}`;
const sinSaber = (porque) => (porque ? `\n${di(`No pude ver si la rama está protegida: ${porque}. Si la trabaja más gente, va por PR (--por-pr)`, `I couldn't tell whether the branch is protected: ${porque}. If more people work on it, it goes through PRs (--por-pr)`)}.` : '');
const lista = (t) => String(t ?? '').split(/[\s,]+/).filter(Boolean);
/** Las direcciones que dicen si está sana, cada una con su palabra: la del --dice que la acompaña. */
function lasSanas(argv) {
  const sana = [];
  let [grupo, suelta] = [null, ''];
  argv.forEach((a, i) => {
    const [, nombre, pegado] = /^--(sana|dice)(?:=([^]*))?$/.exec(a) ?? [];
    const valor = pegado ?? argv[i + 1];
    if (nombre === 'sana') { grupo = lista(valor).map((url) => ({ url })); sana.push(...grupo); if (suelta && grupo[0]) { grupo[0].dice = suelta; suelta = ''; } }
    if (nombre === 'dice') { if (grupo?.[0]) grupo[0].dice = valor; else suelta = valor; }
  });
  return sana;
}

async function principal() {
  encontrarRaiz();
  const { banderas: b, posicionales: [pedida = '', ...resto] } = leerArgumentos(process.argv.slice(2), { sinValor: ['ya-no', 'por-pr'], conValor: ['sana', 'dice', 'hasta', 'pruebas', 'desplegar', 'ensayar', 'copia', 'volver', 'registro', 'tarda', 'sale', 'rama', 'equipo', 'tambien'] });
  const raiz = encontrarRaiz([b.raiz]);
  if (!raiz) throw new Error(di('no encontré kit.json hacia arriba', "I couldn't find kit.json in this folder or above it"));
  const pide = () => {
    const sana = lasSanas(process.argv.slice(2));
    const rara = [...sana.map((s) => s.url), b.sale, b.copia].filter(Boolean).find((u) => !/^https?:\/\/\S+$/i.test(u));
    if (rara) throw new Error(di(`«${rara}» no es una dirección que empiece por https://`, `"${rara}" is not an address that starts with https://`));
    return { sana, pruebas: b.pruebas, desplegar: b.desplegar, ensayar: b.ensayar, copia: b.copia, volver: b.volver, registro: b.registro, tarda: b.tarda, sale: b.sale, rama: b.rama, porPr: b['por-pr'] };
  };
  const noSePuede = (falta) => { process.exitCode = 1; return `${di('Todavía no se puede firmar. Falta', "It can't be signed yet. Missing")}:\n${falta.map((x) => `- ${x}`).join('\n')}\n${di('Ayúdale a resolverlo y repite.', 'Help them sort it out and try again.')}`; };

  const hace = {
    async listo() {
      const { falta, como, aviso, nota } = await estaListo(resto[0] ?? '.', pide());
      const ensayo = aviso ? `\n${di('No hay dónde ensayar: cada cambio saldría directo a producción. Podría ser así', "There's nowhere to rehearse: each change would go straight to production. It could be like this")}: ${aviso}.\n${di('Antes de proponerlo, confirma que esa copia no escribe en la base de datos de producción.', "Before proposing it, make sure that copy doesn't write to the production database.")}` : falta.length || !como.ensayar ? '' : `\n${di('Se ensaya con', 'Rehearsed with')}: ${como.ensayar}`;
      return (falta.length ? noSePuede(falta) : como.porPr ? di(`Se puede: cada cambio queda como un PR en ${como.repo}, hacia ${como.rama}. Pruebas: ${como.pruebas}.`, `It can be done: each change is left as a PR in ${como.repo}, into ${como.rama}. Tests: ${como.pruebas}.`) : di(`Se puede llevar hasta producción. Rama: ${como.rama}. Pruebas: ${como.pruebas}.`, `It can go all the way to production. Branch: ${como.rama}. Tests: ${como.pruebas}.`)) + sinSaber(nota) + (como.porPr ? '' : ensayo);
    },
    async produccion() {
      const tambien = lista(b.tambien).map((x) => ({ deploy: 'despliegue', deployment: 'despliegue', data: 'datos' })[x] ?? x);
      const raro = tambien.find((x) => !['despliegue', 'datos'].includes(x));
      if (raro) throw new Error(di(`--tambien solo puede ser despliegue o datos, no «${raro}»`, `--tambien can only be deployment or data, not "${raro}"`));
      const r = await proponer(raiz, resto[0], resto.slice(1), { ...pide(), hasta: b.hasta, equipo: String(b.equipo ?? '').split(/\s*,\s*/).filter(Boolean).map(leerCanal), tambien });
      return r.falta ? noSePuede(r.falta) : FIRMA_YA(r.bloque) + (r.nota ? `\n${sinSaber(r.nota)}` : '');
    },
    equipo() {
      if (b['ya-no']) { quitarFirma(raiz, 'equipo'); return di('Ya no le escribe al equipo sin preguntar.', 'It no longer writes to the team without asking.'); }
      const canales = resto.map(leerCanal);
      if (!canales.length) return canalesDelEquipo(raiz).length ? di(`Firmó ${enLista(canalesDelEquipo(raiz).map(nombreDelCanal))}.`, `They signed ${enLista(canalesDelEquipo(raiz).map(nombreDelCanal))}.`) : di('No ha firmado ningún canal.', "They haven't signed any channel.");
      proponerFirma(raiz, 'equipo', { canales });
      return MUESTRALE(bloqueDelEquipo(canales));
    },
  }[EN_INGLES[pedida] ?? pedida];
  if (!hace) throw new Error(di(`no conozco "${pedida}". Hay: ${Object.values(EN_INGLES).join(', ')}`, `there is no "${pedida}". There's: ${Object.keys(EN_INGLES).join(', ')}`));
  console.log(await hace());
}

if (esEjecucionDirecta(import.meta.url)) principal().catch((error) => { console.error(`Atajo: ${error.message}`); process.exitCode = 1; });
