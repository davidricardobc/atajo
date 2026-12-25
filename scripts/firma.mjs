#!/usr/bin/env node
// Pide una firma: un sí que la persona da antes, para algo que dura más que una acción (lib/firmas.mjs). Aquí nadie
// firma: esto revisa que se pueda, arma lo que ella tiene que ver y lo deja esperando. Firma ella, escribiendo
// «firmo».
//
// EN: Asks for a signature: a yes the person gives in advance, for something that lasts longer than one action
// (lib/firmas.mjs). Nobody signs here: this checks that it can be done, builds what they have to see and leaves it
// waiting. They sign, by typing "I sign".
//
// Uso: node scripts/firma.mjs …
//   produccion <carpeta> 'Un cambio' 'Otro cambio' --sana 'https://tienda.com' [opciones]
//     --dice 'Carrito'             una palabra que tiene que salir en esa página. Varias: --sana … --dice … --sana
//     --hasta '2026-12-25 06:00'   hasta cuándo vale (12 horas si no se dice; 72 como mucho)
//     --pruebas 'npm test'         cómo se prueba (casi siempre lo encuentra solo)
//     --desplegar '…'              el comando que lo pone en producción, si no basta con el push
//     --ensayar '…'                el comando que pone el cambio en una copia, para mirarlo ahí antes de que salga
//     --copia 'https://…'          dónde se abre esa copia, si no es la última dirección que imprime ese comando
//     --volver '…'                 un comando más rápido para devolverse, si el servicio lo tiene
//     --registro '…'               de dónde sale lo que el servidor deja escrito: si falla, se copia antes de volver
//     --tarda 120                  cuántos segundos se demora en salir después del push
//     --sale 'https://…/version'   o una página que diga el commit
//     --por-pr                     cada cambio queda como un PR que une una persona: nada llega a producción
//     --rama main   --equipo 'Slack:#dev:C0123'   --tambien despliegue
//   listo <carpeta> [opciones]     qué le falta a ese proyecto para poder firmar
//   equipo 'Slack:#dev:C0123'      para escribirle a su equipo sin preguntar cada vez (equipo --ya-no lo quita)
//   Opción en todas: --raiz <carpeta>
//
// Lo que se firmó lo lleva scripts/produccion.mjs.

import { argumentos, encontrarRaiz, esEjecucionDirecta, leerArgumentos } from './lib/comun.mjs';
import {
  bloqueDelEquipo,
  canalesDelEquipo,
  leerCanal,
  nombreDelCanal,
  proponerFirma,
  quitarFirma,
} from './lib/firmas.mjs';
import { di, enLista } from './lib/idiomas.mjs';
import { estaListo, proponer } from './lib/produccion.mjs';

const EN_INGLES = { production: 'produccion', ready: 'listo', team: 'equipo' };
const OPCIONES = [
  'sana',
  'dice',
  'hasta',
  'pruebas',
  'desplegar',
  'ensayar',
  'copia',
  'volver',
  'registro',
  'tarda',
  'sale',
  'rama',
  'equipo',
  'tambien',
];
const TAMBIEN = {
  deploy: 'despliegue',
  deployment: 'despliegue',
  despliegue: 'despliegue',
  data: 'datos',
  datos: 'datos',
};

// ---------- Lo que se le dice a Claude ----------

const MUESTRALE = (bloque) =>
  di(
    'Muéstrale esto tal cual, en un bloque aparte, y espera a que escriba «firmo»:',
    'Show them this as it is, in a block of its own, and wait for them to type "I sign":',
  ) + `\n\n${bloque}`;

/**
 * Quien pide esto se va: si la firma llega después de construir, ya no hay quien firme. Claude lo lee aquí, justo a
 * tiempo.
 */
const FIRMA_YA = (bloque) =>
  di(
    'Muéstrale esto ya, tal cual, en un bloque aparte, y termina ahí tu turno. Nada se construye, ni en otra ' +
      'carpeta, antes de que escriba «firmo»:',
    'Show them this now, as it is, in a block of its own, and end your turn there. Nothing gets built, not even in ' +
      'another folder, before they type "I sign":',
  ) + `\n\n${bloque}`;

function sinSaber(porque) {
  if (!porque) return '';
  return di(
    `\nNo pude ver si la rama está protegida: ${porque}. Si la trabaja más gente, va por PR (--por-pr).`,
    `\nI couldn't tell whether the branch is protected: ${porque}. If more people work on it, it goes through ` +
      'PRs (--por-pr).',
  );
}

function noSePuede(falta) {
  process.exitCode = 1;
  return [
    `${di('Todavía no se puede firmar. Falta', "It can't be signed yet. Missing")}:`,
    ...falta.map((x) => `- ${x}`),
    di('Ayúdale a resolverlo y repite.', 'Help them sort it out and try again.'),
  ].join('\n');
}

/** Dónde se va a ensayar o, si no hay dónde, cómo se podría. */
function sobreElEnsayo({ falta, como, aviso }) {
  if (aviso) {
    return [
      `\n` +
        (di(
          'No hay dónde ensayar: cada cambio saldría directo a producción. Podría ser así',
          "There's nowhere to rehearse: each change would go straight to production. It could be like this",
        ) +
          ': ') +
        `${aviso}.`,
      di(
        'Antes de proponerlo, confirma que esa copia no escribe en la base de datos de producción.',
        "Before proposing it, make sure that copy doesn't write to the production database.",
      ),
    ].join('\n');
  }
  return falta.length || !como.ensayar ? '' : `\n${di('Se ensaya con', 'Rehearsed with')}: ${como.ensayar}`;
}

function siSePuede(como) {
  if (como.porPr) {
    return di(
      `Se puede: cada cambio queda como un PR en ${como.repo}, hacia ${como.rama}. Pruebas: ${como.pruebas}.`,
      `It can be done: each change is left as a PR in ${como.repo}, into ${como.rama}. Tests: ${como.pruebas}.`,
    );
  }
  return di(
    `Se puede llevar hasta producción. Rama: ${como.rama}. Pruebas: ${como.pruebas}.`,
    `It can go all the way to production. Branch: ${como.rama}. Tests: ${como.pruebas}.`,
  );
}

// ---------- Lo que se pidió ----------

const lista = (t) =>
  String(t ?? '')
    .split(/[\s,]+/)
    .filter(Boolean);

/**
 * Las direcciones que dicen si está sana, cada una con su palabra: la del --dice que la acompaña, venga antes o
 * después.
 */
function lasSanas(argv) {
  const sana = [];
  let primera = null; // la del último --sana: a esa le toca el --dice
  let suelta = '';
  argv.forEach((a, i) => {
    const [, nombre, pegado] = /^--(sana|dice)(?:=([^]*))?$/.exec(a) ?? [];
    const valor = pegado ?? argv[i + 1];
    if (nombre === 'sana') {
      const grupo = lista(valor).map((url) => ({ url }));
      sana.push(...grupo);
      primera = grupo[0] ?? null;
      if (primera && suelta) {
        primera.dice = suelta;
        suelta = '';
      }
    } else if (nombre === 'dice') {
      if (primera) {
        primera.dice = valor;
      } else {
        suelta = valor;
      }
    }
  });
  return sana;
}

function loQuePide(b) {
  const sana = lasSanas(argumentos());
  const rara = [...sana.map((s) => s.url), b.sale, b.copia].filter(Boolean).find((u) => !/^https?:\/\/\S+$/i.test(u));
  if (rara) {
    throw new Error(
      di(
        `«${rara}» no es una dirección que empiece por https://`,
        `"${rara}" is not an address that starts with https://`,
      ),
    );
  }
  const { pruebas, desplegar, ensayar, copia, volver, registro, tarda, sale, rama } = b;
  return { sana, pruebas, desplegar, ensayar, copia, volver, registro, tarda, sale, rama, porPr: b['por-pr'] };
}

// ---------- Las órdenes ----------

const HACE = {
  async listo(raiz, [carpeta = '.'], b) {
    const r = await estaListo(carpeta, loQuePide(b));
    const dice = r.falta.length ? noSePuede(r.falta) : siSePuede(r.como);
    return dice + sinSaber(r.nota) + (r.como.porPr ? '' : sobreElEnsayo(r));
  },

  async produccion(raiz, [carpeta, ...cambios], b) {
    const raro = lista(b.tambien).find((x) => !Object.hasOwn(TAMBIEN, x));
    if (raro) {
      throw new Error(
        di(
          `--tambien solo puede ser despliegue o datos, no «${raro}»`,
          `--tambien can only be deployment or data, not "${raro}"`,
        ),
      );
    }
    const equipo = String(b.equipo ?? '')
      .split(/\s*,\s*/)
      .filter(Boolean)
      .map(leerCanal);
    const r = await proponer(raiz, carpeta, cambios, {
      ...loQuePide(b),
      hasta: b.hasta,
      equipo,
      tambien: lista(b.tambien).map((x) => TAMBIEN[x]),
    });
    if (r.falta) return noSePuede(r.falta);
    return FIRMA_YA(r.bloque) + (r.nota ? `\n${sinSaber(r.nota)}` : '');
  },

  equipo(raiz, pedidos, b) {
    if (b['ya-no']) {
      quitarFirma(raiz, 'equipo');
      return di('Ya no le escribe al equipo sin preguntar.', 'It no longer writes to the team without asking.');
    }
    const canales = pedidos.map(leerCanal);
    if (canales.length) {
      proponerFirma(raiz, 'equipo', { canales });
      return MUESTRALE(bloqueDelEquipo(canales));
    }
    const firmados = enLista(canalesDelEquipo(raiz).map(nombreDelCanal));
    if (!firmados) return di('No ha firmado ningún canal.', "They haven't signed any channel.");
    return di(`Firmó ${firmados}.`, `They signed ${firmados}.`);
  },
};

async function principal() {
  encontrarRaiz();
  const {
    banderas,
    posicionales: [pedida = '', ...resto],
  } = leerArgumentos(process.argv.slice(2), { sinValor: ['ya-no', 'por-pr'], conValor: OPCIONES });
  const raiz = encontrarRaiz([banderas.raiz]);
  if (!raiz) {
    throw new Error(di('no encontré kit.json hacia arriba', "I couldn't find kit.json in this folder or above it"));
  }
  const que = EN_INGLES[pedida] ?? pedida;
  if (!Object.hasOwn(HACE, que)) {
    throw new Error(
      di(
        `no conozco "${pedida}". Hay: ${Object.values(EN_INGLES).join(', ')}`,
        `there is no "${pedida}". There's: ${Object.keys(EN_INGLES).join(', ')}`,
      ),
    );
  }
  console.log(await HACE[que](raiz, resto, banderas));
}

if (esEjecucionDirecta(import.meta.url)) {
  principal().catch((error) => {
    console.error(`Atajo: ${error.message}`);
    process.exitCode = 1;
  });
}
