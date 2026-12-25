#!/usr/bin/env node
// Lo que Atajo sabe de la persona: verlo todo, encontrar si algo ya estaba dicho, guardar una regla y borrar.
//
// Uso (comillas simples: con dobles, la consola se come montos como $2.400.000):
//   node scripts/memoria.mjs                       abre la página, con botones para corregir, pausar o borrar
//        [--puerto 8790] [--sin-abrir] [--idioma es|en] [--aqui]   queda sola en segundo plano; con --aqui, no
//   node scripts/memoria.mjs lista                 todo en texto, con su id (--json para los datos)
//   node scripts/memoria.mjs buscar 'palabras'     lo que ya hay sobre eso, en el perfil, los chequeos, las skills
//                                                  propias, las notas y lo que Claude guardó por su cuenta
//   node scripts/memoria.mjs guardar 'Cuando X, haz Y, porque Z' [--en reglas|hablarme|nunca|instintos]
//        --refina <id o 'palabras de esa línea'>   cambia una que ya existe, en su lugar, y cuenta una vez más
//        --igual           la agrega aunque haya parecidas
//   node scripts/memoria.mjs guardar 'Pechuga: $16.800 la libra' --en datos [--hasta 2027-01-29]
//                                                  algo que hoy es así; reemplaza al que hable de lo mismo
//   node scripts/memoria.mjs conoce 'git, rama'    palabras técnicas que ya no hay que explicarle
//   node scripts/memoria.mjs corregir <id> 'texto nuevo'
//   node scripts/memoria.mjs borrar|pausar|reactivar <id o 'palabras de esa línea'>   si están en varias, las muestra y no toca nada
//   node scripts/memoria.mjs no-leer|si-leer 'gastos.csv'   un archivo suyo que no quiere que leas; sigue donde está (--todo: ninguno al empezar)
//   node scripts/memoria.mjs senales [--desde AAAA-MM-DD]   lo que se repite: para /leveling
//   node scripts/memoria.mjs llevar [--sin-abrir]           todo lo que sabe, en un texto para pegar en otro asistente
//
// Guardar y borrar piden antes el sí de la persona: eso lo cuidan las skills /regla y /memoria.

import fs from 'node:fs';
import path from 'node:path';
import {
  cambiarAjustes,
  deAUno,
  encontrarRaiz,
  leerArgumentos,
  leerTexto,
  listarArchivos,
  rutaRelativa,
  horaAhora,
  anotarEnDiario,
  perfilSinLlenar,
  plano,
  esEjecucionDirecta,
  yaContesto,
  aquiTermina,
} from './lib/comun.mjs';
import { di, rotuloPara } from './lib/idiomas.mjs';
import { lugar, rutaDe } from './lib/lugares.mjs';
import {
  leerMemoria,
  buscarParecidas,
  guardar,
  agregarConocidas,
  cambiar,
  encontrar,
  esLaMisma,
  MANUAL,
  MAX_REGLAS,
  GRUPOS,
  SECCIONES,
} from './lib/memoria.mjs';
import { DATOS } from './lib/datos.mjs';
import { parecido } from './lib/iguales.mjs';
import { crearServidor, huellaDeMemoria } from './lib/memoria-servidor.mjs';
import { olvidar } from './lib/olvido.mjs';
import { loQueLee } from './lib/a-mano.mjs';
import { apartar } from './lib/bandeja.mjs';
import { abrirYa } from './lib/abrir.mjs';
import { llevar } from './lib/llevar.mjs';
import { leerPuerto, servirAparte, servirAqui, yaAbierta } from './lib/pagina-local.mjs';
import { notasDeRevision } from './lib/revisor-lote.mjs';
import { abrirNavegador, idiomaDeLaPagina } from './revisor.mjs';

const PUERTO = 8790;
/** Una regla sobre cómo se le escribe a la gente no cambia sola los mensajes que ya tenía listos, y ella los sigue copiando. */
function mensajesPorRevisar(raiz, regla) {
  const deEmojis = /emoji|mu[ñn]equit|carit/i.test(regla);
  if (
    !deEmojis &&
    !/mensaje|client|salud[oa]|firm|despid|\busted\b|tute|message|customer|greet|sign[ -]?off/i.test(regla)
  )
    return '';
  const donde = rutaDe(raiz, 'mensajes');
  let l = [];
  try {
    l = fs
      .readdirSync(donde)
      .filter(
        (x) => x.endsWith('.md') && (!deEmojis || /\p{Extended_Pictographic}/u.test(leerTexto(path.join(donde, x)))),
      );
  } catch {
    /* no tiene */
  }
  const cuales = `${l
    .slice(0, 6)
    .map((x) => x.slice(0, -3))
    .join(', ')}${l.length > 6 ? '…' : ''}`;
  if (!l.length) return '';
  const carpeta = `${lugar(raiz, 'mensajes')}/`;
  return di(
    `En ${carpeta} ${deEmojis ? 'traen emojis' : 'hay mensajes listos que quizás no la cumplen'}: ${cuales}. No cambian solos: ${deEmojis ? '' : 'mira y '}ofrécele corregirlos.`,
    `In ${carpeta} ${deEmojis ? 'these have emojis' : 'there are ready messages that may not follow it'}: ${cuales}. They don't change by themselves: ${deEmojis ? '' : 'look, and '}offer to fix them.`,
  );
}

const TITULOS = {
  hablar: ['Cómo te habla', 'How it talks to you'],
  reglas: ['Reglas', 'Rules'],
  solas: ['Se revisan solas', 'Checked automatically'],
  persona: ['Quién es', 'Who they are'],
  datos: ['Lo que hoy es así', "What's true today"],
  gente: ['Contactos', 'Contacts'],
  skills: ['Skills propias', 'Their own skills'],
  claude: ['Lo que Claude guardó por su cuenta', 'What Claude saved on its own'],
  pausa: ['En pausa', 'Paused'],
};

const donde = (raiz, c) =>
  path.isAbsolute(c.archivo)
    ? `${di('memoria de Claude', "Claude's memory")} (${path.basename(c.archivo)})`
    : `${lugar(raiz, c.archivo)}${c.seccion ? `, "${c.seccion}"` : ''}`;
const renglon = (raiz, c) =>
  `[${c.id}] ${c.titulo ? `${c.titulo}: ` : ''}${c.texto.replace(/\s*\n\s*/g, ' · ').slice(0, 260)} · ${donde(raiz, c)}${c.fecha ? ` · ${c.fecha}` : ''}${c.veces > 1 ? di(` · pedida ${c.veces} veces`, ` · asked for ${c.veces} times`) : ''}`;

/** Las notas de conocimiento/ también pueden traer la regla: se buscan por título y primera línea. */
function notas(raiz) {
  return listarArchivos(rutaDe(raiz, 'conocimiento'), { extensiones: ['.md'] })
    .filter((a) => !/[\\/]ind(?:ice|ex)[^\\/]*\.md$/.test(a))
    .map((a) => {
      const texto = leerTexto(a).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
      const lineas = texto
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('<!--'));
      return {
        id: 'nota',
        archivo: rutaRelativa(raiz, a),
        titulo: (lineas[0] || '').replace(/^#+\s*/, ''),
        texto: (lineas[1] || '').slice(0, 200),
        fecha: '',
        veces: 1,
      };
    });
}

/** Lo que se repite, para que /leveling proponga con evidencia: reglas pedidas otra vez, chequeos que fallaron y notas de revisión. */
export function senales(raiz, desde = '') {
  const cosas = leerMemoria(raiz, { claude: false });
  const lineas = [];
  const parte = (titulo, l) => {
    if (l.length) lineas.push(`${titulo}:`, ...l.map((x) => `- ${x}`));
  };
  parte(
    di(
      'Reglas que hubo que pedir más de una vez (una frase no bastó: proponer un chequeo o una skill)',
      "Rules they had to ask for more than once (one line wasn't enough: suggest a check or a skill)",
    ),
    cosas
      .filter((c) => c.veces > 1)
      .sort((a, b) => b.veces - a.veces)
      .map((c) => renglon(raiz, c)),
  );
  parte(
    di('Reglas que se revisan solas y fallaron', 'Automatic checks that failed'),
    cosas.filter((c) => c.fallos > 0).map((c) => `${c.texto} · ${c.fallos} ${di('vez(es)', 'time(s)')}`),
  );
  parte(
    di(
      'Reglas que no alcanzan a revisarse solas (su patrón se demora: hazlo más simple)',
      'Checks that run out of time (their pattern is slow: make it simpler)',
    ),
    cosas.filter((c) => c.sinRevisar).map((c) => c.texto),
  );

  // Notas de Ajustar y Rehacer: las que se parecen van juntas.
  const sueltas = notasDeRevision(raiz, desde);
  const grupos = [];
  for (const n of sueltas) {
    const g = grupos.find((x) => x.some((m) => parecido(m.nota, n.nota) >= 0.5));
    if (g) g.push(n);
    else grupos.push([n]);
  }
  const cita = (n) => `"${n.nota.replace(/\s+/g, ' ').slice(0, 160)}" (${n.lote}, ${n.pieza})`;
  parte(
    di('Notas de revisión que se repiten (candidatas a regla)', 'Review notes that repeat (they could become rules)'),
    grupos
      .filter((g) => g.length > 1)
      .sort((a, b) => b.length - a.length)
      .map((g) => {
        const ya = buscarParecidas(cosas, g[0].nota, 0.6)[0];
        return `${g.length} ${di('veces', 'times')}: ${g.slice(0, 3).map(cita).join(' · ')}${ya ? ` · ${di('ya estaba dicho', 'already said')}: [${ya.id}] ${ya.texto.slice(0, 80)}` : ''}`;
      }),
  );
  const unicas = grupos.filter((g) => g.length === 1).map(([n]) => n);
  parte(di('Otras notas de revisión', 'Other review notes'), unicas.slice(0, 12).map(cita));
  if (unicas.length > 12)
    lineas.push(
      `- ${di(`y ${unicas.length - 12} más en`, `and ${unicas.length - 12} more in`)} ${lugar(raiz, 'revisiones/lotes')}/`,
    );
  return lineas.length
    ? lineas.join('\n')
    : di(
        `Nada se ha repetido${desde ? ` desde ${desde}` : ''}.`,
        `Nothing has repeated${desde ? ` since ${desde}` : ''}.`,
      );
}

/** Un dato que se guardó. Si reemplazó a otro, dice cuál: así se nota si se llevó uno que no era. */
const contarDato = (r) =>
  [
    `${di('Guardado: lo tendré en cuenta siempre', "Saved: I'll always keep it in mind")}. ${r.linea}${r.hasta ? ` (${di('hasta', 'until')} ${r.hasta})` : ''}`,
    ...r.decia.map((x) => `${di('Antes decía', 'It used to say')}: ${x}`),
    ...r.casi.map((x) =>
      di(
        `Este habla casi de lo mismo y sigue guardado: «${x.texto}». Si con el nuevo ya no es cierto: node scripts/memoria.mjs borrar ${x.id}`,
        `This one is about nearly the same thing and is still saved: "${x.texto}". If the new one makes it untrue: node scripts/memoria.mjs borrar ${x.id}`,
      ),
    ),
  ].join('\n');

function contarGuardado(raiz, r) {
  if (r.enSuArchivo === DATOS) return contarDato(r);
  const antes = r.perdido.join(' ');
  const salio =
    antes &&
    di(
      `\nAntes también decía: "${antes}" Si la persona no pidió quitarlo, devuélvelo: node scripts/memoria.mjs corregir ${r.id} 'la línea completa'`,
      `\nIt also used to say: "${antes}" If they didn't ask to remove that, put it back: node scripts/memoria.mjs corregir ${r.id} 'the whole line'`,
    );
  if (r.enSuArchivo)
    return `${di('Corregida en', 'Corrected in')} ${lugar(raiz, r.enSuArchivo)}: ${r.linea}${salio}${r.enSuArchivo === MANUAL ? '' : di('\nEse archivo no se lee en cada sesión. Si debe valer siempre, repite con --en reglas o --en hablarme.', "\nThat file isn't read in every session. If it should always apply, repeat with --en reglas or --en hablarme.")}`;
  const seccion = rotuloPara(leerTexto(rutaDe(raiz, MANUAL)), r.seccion);
  const dicho = [
    `${di(`Guardada en "${seccion}" de tu manual`, `Saved under "${seccion}" in their manual`)}: ${r.linea}${salio}`,
  ];
  if (r.estabaEnPausa) dicho.push(di('Estaba en pausa: ya se usa otra vez.', 'It was paused: it is in use again.'));
  if (r.sigue) {
    const cual = `${path.isAbsolute(r.sigue.archivo) ? di('la memoria de Claude', "Claude's memory") : lugar(raiz, r.sigue.archivo)} [${r.sigue.id}]`;
    dicho.push(
      di(
        `La de antes sigue en ${cual}: si sobra o ya no es verdad, propón corregirla o borrarla.`,
        `The earlier one is still in ${cual}: if it isn't needed or isn't true any more, suggest correcting or deleting it.`,
      ),
    );
  }
  if (r.veces > (esLaMisma(r.seccion, SECCIONES.hablarme) ? 2 : 1))
    dicho.push(
      di(
        `Es la vez ${r.veces} que lo pide: una frase no bastó. Si un programa lo puede revisar, propón un chequeo (node scripts/chequeos.mjs); si no, la skill donde se incumple.`,
        `They've asked for this ${r.veces} times: one line wasn't enough. If a program can check it, suggest a check (node scripts/chequeos.mjs); if not, the skill where it gets broken.`,
      ),
    );
  if (r.reglas > MAX_REGLAS)
    dicho.push(
      di(
        `Ya son ${r.reglas} reglas, y con tantas se cumplen menos: propón revisarlas con /memoria.`,
        `That makes ${r.reglas} rules, and with that many they get followed less: suggest going over them with /about-me.`,
      ),
    );
  return dicho.join('\n');
}

async function principal() {
  const contesto = yaContesto();
  const { banderas, posicionales } = leerArgumentos(process.argv.slice(2), {
    sinValor: ['json', 'igual', 'sin-abrir', 'aqui', 'todo'],
    conValor: ['en', 'refina', 'hasta', 'desde', 'puerto', 'idioma'],
  });
  const raiz = encontrarRaiz([banderas.raiz]);
  if (!raiz) throw new Error('no encontré kit.json hacia arriba');
  const [orden = 'abrir', objetivo, resto] = posicionales;
  const texto = (k) => (typeof banderas[k] === 'string' ? banderas[k] : undefined);

  if (orden === 'abrir') {
    if (perfilSinLlenar(raiz) && !leerMemoria(raiz, { claude: false }).length) {
      console.log(
        di(
          'Todavía no sabes nada de esta persona. Ofrécele empezar con las cuatro preguntas (skill arranque).',
          "You don't know anything about them yet. Offer to begin with the four questions (kickoff skill).",
        ),
      );
      return;
    }
    const idioma = idiomaDeLaPagina(raiz, banderas.idioma);
    const puerto = leerPuerto(banderas);
    let url;
    if (banderas.aqui) url = await servirAqui(raiz, 'memoria', crearServidor({ raiz, idioma }), puerto, PUERTO);
    else if (process.env.ATAJO_ABRIR_SIMULAR === '1')
      url = `http://127.0.0.1:${PUERTO}/#llave-simulada-1234567890`; // para medir: no deja nada corriendo
    else
      url =
        (await yaAbierta(raiz, 'memoria', huellaDeMemoria(raiz, idioma))) ||
        (await servirAparte(raiz, process.argv[1], [
          'abrir',
          '--idioma',
          idioma,
          ...(puerto === undefined ? [] : ['--puerto', String(puerto)]),
        ]));
    console.log(
      di(
        `Lo que Atajo sabe de ti: ${url}\nSi le das la dirección, va completa: lo que sigue al # es la llave, y sin ella no abre. Solo se ve en este computador. Se cierra sola tras una hora sin uso.`,
        `What Atajo knows about them: ${url}\nIf you give them the address, give all of it: what comes after the # is the key, and it won't open without it. It only works on this computer. It closes by itself after an hour without use.`,
      ),
    );
    if (!banderas['sin-abrir']) abrirNavegador(url);
    return;
  }
  if (orden === 'lista') {
    const cosas = leerMemoria(raiz);
    if (banderas.json) {
      console.log(JSON.stringify(cosas, null, 1));
      return;
    }
    console.log(
      GRUPOS.flatMap((g) => {
        const l = cosas.filter((c) => c.grupo === g);
        return l.length ? [`${di(...TITULOS[g])} (${l.length})`, ...l.map((c) => `  ${renglon(raiz, c)}`)] : [];
      }).join('\n') || di('Todavía no hay nada: primero /arranque.', 'Nothing yet: /kickoff first.'),
    );
    return;
  }
  if (orden === 'buscar') {
    if (!objetivo)
      throw new Error(
        di(
          "falta qué buscar. Ejemplo: node scripts/memoria.mjs buscar 'palabras técnicas sistemas'",
          "what should it look for? Example: node scripts/memoria.mjs buscar 'technical words'",
        ),
      );
    const todas = [...leerMemoria(raiz), ...notas(raiz)];
    const l = buscarParecidas(todas, posicionales.slice(1).join(' ')).slice(0, 6);
    console.log(
      l.length
        ? `${l.map((c) => renglon(raiz, c)).join('\n')}\n${di('Si esto es una corrección y ya estaba dicho, una frase no bastó: con /regla, propón que se revise sola (si es una palabra o un signo) o afínala.', "If this is a correction and it was already there, one line wasn't enough: with /rule, suggest checking it automatically (if it is a word or a sign) or sharpen it.")}`
        : di(
            `Nada parecido en ${todas.length} cosas guardadas. Compara palabras, no sinónimos: prueba con otra.`,
            `Nothing similar among ${todas.length} saved things. It compares words, not synonyms: try another one.`,
          ),
    );
    return;
  }
  if (orden === 'guardar') {
    try {
      const r = deAUno(raiz, () =>
        guardar(raiz, objetivo, {
          en: texto('en') || '',
          refina: texto('refina') || '',
          igual: !!banderas.igual,
          hasta: texto('hasta') || '',
        }),
      );
      const que =
        r.enSuArchivo === DATOS
          ? di('Dato', 'Fact')
          : r.enSuArchivo
            ? `${di('Corregido en', 'Corrected in')} ${lugar(raiz, r.enSuArchivo)}`
            : esLaMisma(r.seccion, SECCIONES.hablarme)
              ? di('Cómo hablarme', 'How to talk to me')
              : r.veces > 1
                ? di(`Regla pedida otra vez (${r.veces})`, `Rule asked for again (${r.veces})`)
                : di('Regla nueva', 'New rule');
      anotarEnDiario(raiz, `- ${horaAhora()} · ${que}: ${r.linea.replace(/^\([^)]*\)\s*/, '')}`);
      const doble = r.enSuArchivo === DATOS ? (await import('./lib/buscar.mjs')).avisoDeDosPartes(raiz, [r.linea]) : '';
      const [dice, falta] = [contarGuardado(raiz, r), doble || mensajesPorRevisar(raiz, objetivo)];
      console.log([dice, falta].filter(Boolean).join('\n'));
      if (contesto && !falta && !dice.includes('\n')) console.log(aquiTermina()); // un segundo renglón es algo que hay que proponerle
    } catch (e) {
      if (!e.parecidas?.length) throw e;
      const lista = e.parecidas
        .slice(0, 6)
        .map((c) => `  ${renglon(raiz, c)}`)
        .join('\n');
      if (banderas.refina)
        throw new Error(
          di(`no la guardé: ${e.message}. Usa el id.\n${lista}`, `not saved: ${e.message}. Use the id.\n${lista}`),
        );
      throw new Error(
        di(
          `no la guardé: ya hay algo parecido.\n${lista}\nSi es lo mismo, dile que ya te lo había pedido, con la fecha. Una frase no bastó: si es una palabra o un signo, ofrécele que un programa lo revise solo, y con su sí: node scripts/chequeos.mjs agregar 'Nunca digas branding' --palabras 'branding' --mal 'Hacemos branding' --bien 'Hacemos marcas'. Para dejarla más clara, --refina <id>: se queda en su lugar. Si otra de estas ya no es verdad, corrígela también: corregir <id> 'texto'. Si es algo distinto, repite con --igual.`,
          `not saved: there is something similar already.\n${lista}\nIf it is the same thing, tell them they had already asked, with the date. One line wasn't enough: if it's a word or a symbol, offer to have a program check it, and with their yes: node scripts/chequeos.mjs agregar 'Never say branding' --palabras 'branding' --mal 'We do branding' --bien 'We design brands'. To make it clearer, --refina <id>: it stays in its place. If one of these isn't true any more, correct it too: corregir <id> 'text'. If it is something else, repeat with --igual.`,
        ),
      );
    }
    return;
  }
  if (orden === 'conoce') {
    if (!objetivo)
      throw new Error(
        di(
          "falta la palabra. Ejemplo: node scripts/memoria.mjs conoce 'git, rama'",
          "which word? Example: node scripts/memoria.mjs conoce 'git, branch'",
        ),
      );
    const r = deAUno(raiz, () => agregarConocidas(raiz, posicionales.slice(1).join(', ')));
    console.log(
      `${r.nuevas.length ? `${di('Anotado', 'Noted')}: ${r.nuevas.join(', ')}` : di('Ya estaba', 'It was already there')}. ${r.linea}`,
    );
    return;
  }
  if (['corregir', 'borrar', 'pausar', 'reactivar'].includes(orden)) {
    if (!objetivo)
      throw new Error(
        di(
          'falta el id. Míralo con: node scripts/memoria.mjs lista',
          'the id is missing. See it with: node scripts/memoria.mjs lista',
        ),
      );
    let cosa;
    try {
      cosa = encontrar(
        leerMemoria(raiz).filter((c) => c.puede.includes(orden) || c.id === objetivo),
        orden === 'corregir' ? objetivo : posicionales.slice(1).join(' '),
      );
    } catch (e) {
      if (!e.parecidas?.length) throw e;
      throw new Error(
        di(
          `${e.message}: no toqué nada. Si todas son lo que pidió, una por una con su id; si no, pregúntale cuál.`,
          `${e.message}: nothing was changed. If they're all what they asked for, one at a time with its id; if not, ask which one.`,
        ) +
          `\n${e.parecidas
            .slice(0, 6)
            .map((c) => `  ${renglon(raiz, c)}`)
            .join('\n')}`,
      );
    }
    const hecho = deAUno(raiz, () => cambiar(raiz, cosa.id, orden, { texto: resto }));
    console.log(
      `${di(...{ corregir: ['Corregida', 'Corrected'], borrar: ['Borrada', 'Deleted'], pausar: ['En pausa', 'Paused'], reactivar: ['Otra vez en uso', 'In use again'] }[orden])}: ${hecho.que.slice(0, 200)}\n${di('Vale desde la próxima sesión; en esta, haz como si ya valiera.', 'It applies from the next session on; in this one, act as if it already did.')}`,
    );
    const queda = orden === 'borrar' ? await olvidar(raiz, hecho) : [];
    if (queda.length)
      console.log(
        di(
          `También está escrito en ${queda.join(', ')}. Eso es historia y no se borra solo: cuéntaselo, y quítalo de ahí si te lo pide.`,
          `It is also written in ${queda.join(', ')}. That is history and isn't deleted by itself: tell them, and take it out if they ask.`,
        ),
      );
    return;
  }
  if ((orden === 'no-leer' || orden === 'si-leer') && banderas.todo) {
    deAUno(raiz, () => cambiarAjustes(raiz, (a) => ({ ...a, inicio: { ...a.inicio, archivos: orden === 'si-leer' } })));
    console.log(
      orden === 'no-leer'
        ? di(
            'Listo: desde la próxima conversación no se lee ningún archivo suyo al empezar, solo cómo se llaman. Se abren cuando ella los nombra o los pide.',
            "Done: from the next conversation, none of their files are read at the start, only what they're called. They're opened when they name them or ask.",
          )
        : di('Listo: sus archivos se leen otra vez al empezar.', 'Done: their files are read again at the start.'),
    );
    return;
  }
  if (orden === 'no-leer' || orden === 'si-leer') {
    const pide = plano(posicionales.slice(1).join(' '));
    const hay = [
      ...new Set(
        loQueLee(raiz)
          .filter((x) => !x.claves)
          .map((x) => x.nombre),
      ),
    ];
    const igual = hay.filter((n) => plano(n) === pide);
    const son = igual.length ? igual : hay.filter((n) => pide && plano(n).includes(pide));
    if (son.length !== 1)
      throw new Error(
        son.length
          ? di(
              `hay varios: ${son.slice(0, 5).join(', ')}. Escribe el nombre completo`,
              `there are several: ${son.slice(0, 5).join(', ')}. Write the full name`,
            )
          : di(
              `no encuentro ese archivo. Están: ${hay.slice(0, 8).join(', ')}`,
              `I can't find that file. There's: ${hay.slice(0, 8).join(', ')}`,
            ),
      );
    deAUno(raiz, () => apartar(raiz, son[0], orden === 'no-leer'));
    console.log(
      orden === 'no-leer'
        ? di(
            `Listo: «${son[0]}» no se lee más, ni al empezar ni al buscar. El archivo sigue en su carpeta. En esta conversación, haz como si no lo hubieras visto.`,
            `Done: "${son[0]}" won't be read any more, at the start or when searching. The file is still in their folder. In this conversation, act as if you hadn't seen it.`,
          )
        : di(`Listo: «${son[0]}» se lee otra vez.`, `Done: "${son[0]}" is read again.`),
    );
    return;
  }
  if (orden === 'senales') {
    const desde = texto('desde') || '';
    if (desde && !/^\d{4}-\d{2}-\d{2}$/.test(desde))
      throw new Error(di('--desde lleva una fecha AAAA-MM-DD', '--desde takes a date, YYYY-MM-DD'));
    console.log(senales(raiz, desde));
    return;
  }
  if (orden === 'llevar') {
    const { ruta, cosas } = llevar(raiz);
    console.log(
      di(
        `Quedó en ${rutaRelativa(raiz, ruta)}: ${cosas} cosas, en un texto. Para pasarlo: copiarlo todo y pegarlo en el otro asistente. No lleva los datos de sus contactos ni lo que tiene en pausa.`,
        `It's in ${rutaRelativa(raiz, ruta)}: ${cosas} things, in one text. To move it: copy all of it and paste it into the other assistant. It leaves out their contacts' details and what is paused.`,
      ),
    );
    if (!banderas['sin-abrir']) await abrirYa(ruta);
    return;
  }
  throw new Error(
    di(
      `no conozco "${orden}". Hay: abrir, lista, buscar, guardar, conoce, corregir, borrar, pausar, reactivar, no-leer, si-leer, senales y llevar`,
      `there is no "${orden}". There's: abrir, lista, buscar, guardar, conoce, corregir, borrar, pausar, reactivar, no-leer, si-leer, senales and llevar`,
    ),
  );
}

if (esEjecucionDirecta(import.meta.url)) {
  principal().catch((error) => {
    console.error(`Atajo: ${error.message}`);
    process.exitCode = 1;
  });
}
