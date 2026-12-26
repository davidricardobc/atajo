#!/usr/bin/env node
// @ts-check
// Lleva hasta producción una lista de cambios que la persona firmó, con producción siempre sana. Aquí solo
// están las órdenes y lo que se le cuenta a Claude después de cada una: las reglas están en lib/produccion.mjs, la
// firma se pide con scripts/firma.mjs y la skill /produccion dice cómo se trabaja.
//
// EN: Takes a list of changes the person signed all the way to production, with production always
// healthy. This file has only the commands and what Claude gets told after each one: the rules are in
// lib/produccion.mjs, the signature is requested with scripts/firma.mjs, and the /production skill says how the work
// is done.
//
// Uso: node scripts/produccion.mjs …
//   empezar N                          abre la rama de ese cambio
//   revisar N [--guardar 'qué cambió'] lo deja listo para el guardián
//   subir N [--mensaje 'feat: …']      con los que tenga debajo: los ensaya, los sube y mira que quede sana; si no, se
//                                      devuelven. El mensaje es el del commit, si el repo no acepta lo que se firmó
//   volver N [--corregir]              quita uno que estaba arriba; con --corregir, para subirlo otra vez
//   apartar N --porque '…'             no va a salir: se sigue con los demás
//   espera N --porque '…'              depende de alguien
//   mirar [--minutos 15]               si producción está sana, ahora o cada minuto por un rato
//   como-va | pausar | cerrar
//   Opción en todas: --raiz <carpeta>

/** @import { Cambio, Resultado } from './lib/produccion/tipos.mjs' */

import { encontrarRaiz, esEjecucionDirecta, leerArgumentos } from './lib/comun.mjs';
import { di } from './lib/idiomas.mjs';
import { leerFirma } from './lib/firmas.mjs';
import { apartar, cerrar, comoVa, empezar, pausar, revisar, subir, vigilar, volver } from './lib/produccion.mjs';
import { losNumeros } from './lib/produccion/encima.mjs';

const EN_INGLES = {
  start: 'empezar',
  review: 'revisar',
  ship: 'subir',
  rollback: 'volver',
  skip: 'apartar',
  wait: 'espera',
  watch: 'mirar',
  status: 'como-va',
  pause: 'pausar',
  close: 'cerrar',
};

const CON_NUMERO = ['empezar', 'revisar', 'subir', 'volver', 'apartar', 'espera'];
const orden = (es, en, n) => `node scripts/produccion.mjs ${di(es, en)}${n ? ` ${n}` : ''}`;

// ---------- Lo que se le cuenta a Claude ----------

/** @param {Cambio | null} [c] */
function loQueSigue(c) {
  if (!c) {
    return di(
      'No queda ninguno por hacer. Cuéntale ya qué salió, qué se apartó y qué espera su sí, y en ese mismo mensaje deja ' +
        `vigilando en segundo plano: ${orden('mirar', 'watch')} --minutos 15`,
      "There's none left to do. Tell them now what went live, what was set aside and what's waiting for their yes, and " +
        `in that same message leave the watch in the background: ${orden('mirar', 'watch')} --minutos 15`,
    );
  }
  const como = orden('empezar', 'start', c.n);
  return di(`Sigue el ${c.n}: «${c.que}». ${como}`, `Next is ${c.n}: "${c.que}". ${como}`);
}

/**
 * Cómo se corrige uno que no salió bien: lo mismo si falló en la copia o en producción.
 * @param {Resultado} r
 */
function corrigelo({ van = 0 }) {
  const [de, of] = van < 3 ? [' de 3', ' of 3'] : ['', ''];
  return di(
    'Corrígelo en su rama, agrégale una prueba que lo habría visto, pásalo otra vez por el guardián y súbelo ' +
      `(intento ${van + 1}${de}).`,
    'Fix it on its branch, add a test that would have caught it, get it past the guardian again and ship it ' +
      `(attempt ${van + 1}${of}).`,
  );
}

/**
 * @param {string} n
 * @param {Resultado} r
 */
function noPasoElEnsayo(n, r) {
  const suPagina = r.suPagina ? `${r.suPagina}.` : di('Tu página sigue igual.', 'Your page is the same as before.');
  if (r.apartada) {
    return di(
      `El ${n} no pasó el ensayo y ya van ${r.van} intentos: quedó apartado. ${suPagina} Lo último: ${r.mal}`,
      `${n} didn't pass the rehearsal, and that makes ${r.van} attempts: it's set aside. ${suPagina} The last ` +
        `thing: ${r.mal}`,
    );
  }
  return (
    `${di(`El ${n} no pasó el ensayo: ${r.mal}`, `${n} didn't pass the rehearsal: ${r.mal}`)}\n` +
    `${suPagina} ${corrigelo(r)}`
  );
}

/**
 * Los que iban encima y salieron con él, o ''.
 * @param {Resultado} r
 */
const conEl = ({ salen }) =>
  salen?.length
    ? di(
        ` Se volvió a la versión completa de antes: también salieron ${losNumeros(salen)}, que iban encima. Quedaron ` +
          'por subir otra vez.',
        ` It went back to the whole version from before: ${losNumeros(salen)} came out too, being on top. They are ` +
          'waiting to be shipped again.',
      )
    : '';

/**
 * Salió de producción sin que fuera un daño: la persona lo pidió, o es para mejorarlo.
 * @param {string} n
 * @param {Resultado} r
 */
function salioDeProduccion(n, r) {
  if (r.salio === 'quitar') {
    return (
      di(`El ${n} ya no está en producción, y quedó sana.`, `${n} is no longer in production, and it's healthy.`) +
      conEl(r)
    );
  }
  return di(
    `El ${n} salió para mejorarlo. Producción está sana y lo demás sigue arriba. Mejóralo en su rama, pásalo por el ` +
      'guardián y súbelo otra vez.',
    `${n} came out to be improved. Production is healthy and the rest is still live. Improve it on its branch, get ` +
      'it past the guardian and ship it again.',
  );
}

/**
 * @param {string} n
 * @param {Resultado} r
 */
function danoProduccion(n, r) {
  if (r.sigueMal && r.sana) {
    return di(
      `OJO: el ${n} salió y sin él producción quedó mal: ${r.sigueMal}. Nada más sube hasta recuperarla. Mira qué ` +
        `pasa, corrige en su rama, pásalo por el guardián y sube el ${n}.`,
      `CAREFUL: ${n} came out and production went bad without it: ${r.sigueMal}. Nothing else goes up until it ` +
        `recovers. Find out what's wrong, fix it on its branch, get it past the guardian and ship ${n}.`,
    );
  }
  if (r.sigueMal) {
    return di(
      `OJO: el ${n} dañó producción (${r.mal}) y al devolverlo sigue mal: ${r.sigueMal}. Nada más sube hasta ` +
        `recuperarla. Mira qué pasa, corrige en su rama, pásalo por el guardián y sube el ${n}.`,
      `CAREFUL: ${n} broke production (${r.mal}) and it's still bad after going back: ${r.sigueMal}. Nothing ` +
        "else goes up until it recovers. Find out what's wrong, fix it on its branch, get it past the guardian and " +
        `ship ${n}.`,
    );
  }
  if (r.apartada && r.ensayos) {
    return di(
      `El ${n} dañó producción y ya volvió a la versión sana. Con los ensayos van ${r.van} intentos: quedó ` +
        `apartado. Lo último: ${r.mal}`,
      `${n} broke production and it's already back on the healthy version. With the rehearsals that makes ` +
        `${r.van} attempts: it's set aside. The last thing: ${r.mal}`,
    );
  }
  if (r.apartada) {
    return di(
      `El ${n} dañó producción ${r.van} veces y volvió a la versión sana cada vez. Quedó apartado. Lo último: ${r.mal}`,
      `${n} broke production ${r.van} times and it went back to the healthy version each time. It's set aside. ` +
        `The last thing: ${r.mal}`,
    );
  }
  return (
    di(
      `El ${n} dañó producción y ya volvió a la versión sana. Qué pasó: ${r.mal}`,
      `${n} broke production and it's already back on the healthy version. What happened: ${r.mal}`,
    ) +
    '\n' +
    `${corrigelo(r)}`
  );
}

/**
 * Varios salieron juntos y dañaron producción: todavía no se sabe cuál fue.
 * @param {number[]} juntos
 * @param {Resultado} r
 */
function danaronJuntos(juntos, r) {
  const mal = r.sigueMal
    ? di(
        `OJO: al devolverlos sigue mal: ${r.sigueMal}. Nada más sube hasta recuperarla.`,
        `CAREFUL: it's still bad after taking them back: ${r.sigueMal}. Nothing else goes up until it recovers.`,
      )
    : di('Ya volvió a la versión sana.', "It's already back on the healthy version.");
  return di(
    `Salieron juntos ${losNumeros(juntos)} y dañaron producción: ${r.mal}\n${mal} Busca cuál fue, corrígelo en su ` +
      `rama con una prueba que lo habría visto, y desde aquí van de a uno: revisar y subir el ${juntos[0]}, y después ` +
      'el que sigue.',
    `${losNumeros(juntos)} went out together and broke production: ${r.mal}\n${mal} Find out which one it was, fix it ` +
      `on its branch with a test that would have caught it, and from here on they go one by one: review and ship ` +
      `${juntos[0]}, and then the next one.`,
  );
}

/**
 * Lo que ya quedó arriba en la misma orden, antes de contar el que no.
 * @param {string} n
 * @param {Resultado} r
 */
function contar(n, r) {
  const cual = String(r.n ?? n);
  if (r.arriba && r.salieron?.length) {
    const todos = losNumeros([...r.salieron, Number(cual)]);
    return (
      di(
        `${todos} quedaron en producción y sana (${r.arriba}), cada uno en su commit.`,
        `${todos} are live and healthy (${r.arriba}), each in its own commit.`,
      ) + ` ${loQueSigue(r.sigue)}`
    );
  }
  if (r.juntos) return danaronJuntos(r.juntos, r);
  const ya = r.salieron?.length
    ? di(`En vivo y sana: ${losNumeros(r.salieron)}.\n`, `Live and healthy: ${losNumeros(r.salieron)}.\n`)
    : '';
  return ya + contarUno(cual, r);
}

/**
 * @param {string} n
 * @param {Resultado} r
 */
function contarUno(n, r) {
  if (r.arriba) {
    return (
      `${di(`El ${n} quedó en producción y sana (${r.arriba}).`, `${n} is live and healthy (${r.arriba}).`)} ` +
      `${loQueSigue(r.sigue)}`
    );
  }
  if (r.pr) {
    return (
      di(
        `El ${n} quedó en revisión: ${r.pr}. No está en producción: lo une una persona del equipo.`,
        `${n} is in review: ${r.pr}. It isn't in production: a person on the team merges it.`,
      ) +
      ' ' +
      `${loQueSigue(r.sigue)}`
    );
  }
  if (r.espera) {
    return [
      di(
        `El ${n} no sube sin el sí de la persona: ${r.espera}. Quedó esperando.`,
        `${n} doesn't go up without the person's yes: ${r.espera}. It's waiting.`,
      ),
      r.salida,
      di('Sigue con los demás.', 'Go on with the others.'),
    ]
      .filter(Boolean)
      .join(' ');
  }
  if (r.ensayo) return noPasoElEnsayo(n, r);
  if (r.salio) return salioDeProduccion(n, r);
  if (r.mal) return danoProduccion(n, r) + conEl(r);
  return di(`El ${n} no subió: ${r.no}`, `${n} didn't go up: ${r.no}`);
}

/** Lo que se le manda al guardián, tal cual. @param {{ n: number, hoja: string, commit: string }[]} porLeer */
function elEncargo(porLeer) {
  const [{ hoja, commit }] = porLeer;
  if (porLeer.length === 1) {
    return di(
      `Lee ${hoja} y decide si el commit ${commit.slice(0, 7)} puede ir a producción.`,
      `Read ${hoja} and decide whether commit ${commit.slice(0, 7)} can go to production.`,
    );
  }
  const hojas = porLeer.map((x) => x.hoja).join('\n');
  return di(
    `Lee estas ${porLeer.length} hojas y decide, una por una, si su commit puede ir a producción. Van uno encima del ` +
      `otro y salen juntos; el proyecto ya los tiene todos.\n${hojas}`,
    `Read these ${porLeer.length} sheets and decide, one by one, whether each commit can go to production. They go one ` +
      `on top of the other and ship together; the project already has all of them.\n${hojas}`,
  );
}

// ---------- Las órdenes ----------

const salioMal = () => {
  process.exitCode = 1;
};

/** Cada orden recibe la carpeta de Atajo, el número del cambio y las opciones, y devuelve lo que se imprime. */
const HACE = {
  empezar(raiz, n) {
    const c = empezar(raiz, n);
    const despues = orden('revisar', 'review', c.n);
    if (c.choca.length) {
      return di(
        `Rama ${c.rama} abierta, encima de lo corregido, y choca en ${c.choca.join(', ')}: ahí quedaron las marcas. ` +
          `Arréglalas con las dos cosas adentro, corre las pruebas y después: ${despues} --guardar 'qué cambiaste'`,
        `Branch ${c.rama} is open, on top of the fixed version, and it clashes in ${c.choca.join(', ')}: the markers are ` +
          `there. Solve them keeping both things, run the tests and then: ${despues} --guardar 'what you changed'`,
      );
    }
    return di(
      `Rama ${c.rama} abierta. Haz «${c.que}» ahí, con una prueba que lo cubra, y después: ${despues} --guardar ` +
        "'qué cambiaste'",
      `Branch ${c.rama} is open. Do "${c.que}" there, with a test that covers it, and then: ${despues} --guardar ` +
        "'what you changed'",
    );
  },

  revisar(raiz, n, b) {
    const r = revisar(raiz, n, { rama: b.rama, guardar: b.guardar });
    if ('espera' in r) return contar(n, r);
    const releelo =
      r.dif &&
      [
        di(
          'Solo cambia unas palabras, así que no hace falta otro agente. Reléelo tú: ¿dice lo que pidió, está bien ' +
            'escrito y no queda la frase vieja en otra página?',
          "It only changes a few words, so there's no need for another agent. Read it again yourself: does it say what " +
            'they asked, is it well written, and is the old wording gone from the other pages?',
        ),
        r.dif,
      ].join('\n\n');
    if (r.choca) {
      return di(
        `Guardado, pero el ${r.choca} iba encima y ya no cabe. No mandes nada todavía: ${orden('empezar', 'start', r.choca)} lo ` +
          'pone sobre esta versión y te deja el choque para arreglarlo. Después van juntos.',
        `Saved, but ${r.choca} was on top and doesn't fit any more. Don't send anything yet: ${orden('empezar', 'start', r.choca)} ` +
          'puts it on this version and leaves the clash for you to solve. Then they go together.',
      );
    }
    const sube = orden('subir', 'ship', r.hasta);
    const antes = r.otro
      ? di(
          `Guardado. Sigue de una con ${orden('empezar', 'start', r.otro)}, que se hace encima de este: se revisan, se ` +
            'ensayan y salen juntos, y esperas una sola vez. Si por ahora no vas a hacer más, manda lo que hay:',
          `Saved. Go straight on with ${orden('empezar', 'start', r.otro)}, which is built on top of this one: they are ` +
            "reviewed, rehearsed and shipped together, and you wait only once. If you're not doing more for now, send " +
            'what there is:',
        )
      : '';
    if (!r.porLeer.length) {
      return [
        releelo,
        antes,
        di(
          `${r.dif ? 'Si está bien: ' : 'Ya está revisado: '}${sube}, en segundo plano. Se prueba y se ensaya igual que los demás.`,
          `${r.dif ? "If it's right: " : "It's already reviewed: "}${sube}, in the background. It's tested and rehearsed like the others.`,
        ),
      ]
        .filter(Boolean)
        .join('\n\n');
    }
    return [
      releelo,
      antes,
      r.revisor
        ? di(
            `Mándaselo al mismo guardián de antes, que ya conoce el proyecto, con este encargo tal cual (SendMessage a ` +
              `\`${r.revisor}\`; si no se puede, un agente \`guardian\` nuevo, en segundo plano):`,
            `Send it to the same guardian as before, who already knows the project, with this assignment as it is ` +
              `(SendMessage to \`${r.revisor}\`; if that's not possible, a new \`guardian\` agent, in the background):`,
          )
        : di(
            'Mándalo al agente `guardian`, en segundo plano, con este encargo tal cual:',
            'Send it to the `guardian` agent, in the background, with this assignment as it is:',
          ),
      elEncargo(r.porLeer),
      di(
        `Y sin esperarlo, en el mismo mensaje: ${sube}, también en segundo plano. Mientras él ` +
          'lee, corre las pruebas y lo ensaya; a producción solo llega con su «pasa». Espera el aviso de que terminó.',
        `And without waiting for it, in the same message: ${sube}, in the background too. While ` +
          'it reads, that runs the tests and the rehearsal; it only reaches production with its "pass". Wait to be ' +
          "told it's done.",
      ),
    ]
      .filter(Boolean)
      .join('\n\n');
  },

  async subir(raiz, n, b) {
    const r = await subir(raiz, n, { rama: b.rama, mensaje: b.mensaje });
    if (!r.arriba && !r.pr) salioMal();
    return contar(n, r);
  },

  async volver(raiz, n, b) {
    const r = await volver(raiz, n, { corregir: b.corregir });
    if (r.no || r.sigueMal) salioMal();
    return r.no ? di(`El ${n} no se sacó: ${r.no}.`, `${n} was not taken out: ${r.no}.`) : contar(n, r);
  },

  async mirar(raiz, _, b) {
    if (leerFirma(raiz, 'produccion')?.porPr) {
      return di(
        'Nada de esta lista llegó a producción: cada cambio espera en su PR.',
        'Nothing on this list reached production: each change is waiting in its PR.',
      );
    }
    const mal = await vigilar(raiz, Math.min(Number(b.minutos) || 0, 60));
    if (!mal) return di('Producción está sana.', 'Production is healthy.');
    salioMal();
    const quitarlo = orden('volver', 'rollback', 'N --corregir');
    return (
      di(
        `Producción está mala: ${mal}. Si fue el último que subió: ${quitarlo}`,
        `Production is broken: ${mal}. If it was the last one shipped: ${quitarlo}`,
      ) +
      '\n' +
      `${comoVa(raiz)}`
    );
  },

  apartar(raiz, n, b) {
    const sigue = apartar(raiz, n, b.porque);
    return `${di(`El ${n} quedó apartado.`, `${n} is set aside.`)} ${loQueSigue(sigue)}`;
  },

  espera(raiz, n, b) {
    const sigue = apartar(raiz, n, b.porque, { espera: true });
    return `${di(`El ${n} quedó esperando.`, `${n} is waiting.`)} ${loQueSigue(sigue)}`;
  },

  'como-va': (raiz) => comoVa(raiz),

  pausar(raiz) {
    pausar(raiz);
    return di(
      'En pausa. Continúa cuando la persona escriba «sigue».',
      'Paused. It continues when the person types "go on".',
    );
  },

  cerrar(raiz, _, b) {
    cerrar(raiz, b.porque);
    return (
      `${di('Cerrada: no sube nada más con esa firma.', 'Closed: nothing else goes up with that signature.')}\n` +
      `${comoVa(raiz)}`
    );
  },
};

async function principal() {
  encontrarRaiz();
  const {
    banderas,
    posicionales: [pedida = 'como-va', n],
  } = leerArgumentos(process.argv.slice(2), {
    sinValor: ['corregir'],
    conValor: ['minutos', 'rama', 'guardar', 'mensaje', 'porque'],
  });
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
  if (CON_NUMERO.includes(que) && !/^\d+$/.test(n ?? '')) {
    throw new Error(
      di(`dile cuál de la lista: ${orden(que, pedida)} 1`, `say which one on the list: ${orden(que, pedida)} 1`),
    );
  }
  console.log(await HACE[que](raiz, n, banderas));
}

if (esEjecucionDirecta(import.meta.url)) {
  principal().catch((error) => {
    console.error(`Atajo: ${error.message}`);
    process.exitCode = 1;
  });
}
