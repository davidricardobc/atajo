// Lo que la persona tiene entre manos, leído de sus archivos: la semana, lo que le toca y lo que quiere lograr.
// Lo usan el saludo, el plan de /arranque y el tablero, para que los tres digan siempre lo mismo.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { esLineaDeEjemplo, extraerSeccion, fechaHoy, leerTexto, perfilSinLlenar, sinPuntoFinal } from './comun.mjs';
import { diaDe, sinIso } from './fechas.mjs';
import { di } from './idiomas.mjs';
import { rutaDe } from './lugares.mjs';
import { comoLeHablo, leerPrioridades, limpiar } from './persona.mjs';
import { otroMensaje } from './seguir.mjs';

const leer = (raiz, rel) => {
  const r = rutaDe(raiz, rel);
  return fs.existsSync(r) ? leerTexto(r) : '';
};
const VINETA = /^\s*(?:[-*]|\d+[.)])\s+(?=\S)/;

/** Una línea como se le diría a alguien: sin viñeta, sin marcas y sin la fecha en que entró. */
const ENTRO =
  /\s*\((?![^()]*\b(?:vence|para|antes|hasta|l[ií]mite|entrega|due|by|until)\b)[^()]*?(\d{4}-\d{2}-\d{2})[^()]*\)\.?(?:\s+(?:prioridad|priority)\s+\d\.?)?$/i; // "(vence 2026-12-28)" es para cuándo, no cuándo entró
/** Lo que dejó escrito la 0.5 y hoy no le dice nada a nadie: la prioridad («…, P1»), la ruta de un archivo y las dos tareas que ella misma se ponía. */
const comoHoy = (t) =>
  t
    .replace(/,\s*P[1-3]$/, '')
    .replace(/\s*\((?:[\w-]+\/)+[\w.-]+\.md\)/g, '')
    .replace(/^(?:Terminar|Finish) \/(?:arranque|kickoff) (?:parte|part) 2\b.*$/i, () =>
      di(
        'Contarle a Atajo cómo escribo, con un mensaje mío de ejemplo',
        'Show Atajo how I write, with a real message of mine',
      ),
    )
    .replace(/^(?:Candidat[ao]?|Candidate) (?:para|for) \/level\w*:\s*/i, () =>
      di('Dejar de hacer a mano: ', 'Stop doing by hand: '),
    );
export const comoSeDice = (l) =>
  sinPuntoFinal(
    comoHoy(
      limpiar(l.replace(VINETA, '').replace(/^\[[ xX]\]\s*/, ''))
        .replace(/\s+/g, ' ')
        .replace(ENTRO, ''),
    ),
  );

/**
 * Parte la Cola en bloques: { numero, punto, notas } por cada tarea (las notas son sus líneas con sangría)
 * y { suelta } por lo demás (subtítulos, comentarios), que se queda siempre en su lugar.
 */
export function partirCola(cuerpo) {
  const bloques = [];
  for (const l of cuerpo) {
    const m = /^(?:(\d+)[.)]|[-*])\s+(.*)$/.exec(l);
    if (m) bloques.push({ numero: m[1], punto: m[2], notas: [] });
    else if (/^\s/.test(l) && bloques.at(-1)?.punto) bloques.at(-1).notas.push(l);
    else bloques.push({ suelta: l });
  }
  // Se cierra por el número que la persona ve. Si están repetidos (1. 1. 1.) o alguno no tiene, por la posición.
  const puntos = bloques.filter((b) => b.punto);
  if (puntos.some((b) => !b.numero) || new Set(puntos.map((b) => b.numero)).size !== puntos.length)
    puntos.forEach((b, k) => {
      b.numero = String(k + 1);
    });
  return bloques;
}

/** Los puntos de una sección: { id, texto, escrito, notas, numero, dia, otro }. El id sale del texto: si cambió por fuera, ya no es ese. */
function puntos(texto, seccion, ahora, idioma) {
  const vistos = new Map();
  return partirCola((extraerSeccion(texto, seccion) ?? []).filter((l) => l.trim() && !esLineaDeEjemplo(l)))
    .filter((b) => b.punto)
    .map(({ numero, punto, notas }) => {
      const van = (vistos.get(punto) ?? 0) + 1;
      vistos.set(punto, van);
      const dicho = comoSeDice(punto);
      return {
        id: crypto.createHash('sha1').update(`${seccion}|${punto}|${van}`).digest('hex').slice(0, 12),
        texto: sinIso(dicho, idioma, ahora),
        escrito: punto,
        notas: notas.map((n) => sinIso(comoSeDice(n), idioma, ahora)).filter(Boolean),
        numero,
        dia: diaDe(dicho, ENTRO.exec(punto)?.[1], ahora),
        otro: otroMensaje(dicho, notas, ahora),
      };
    });
}

/** Las listas de la persona, en el orden en que las puso, con lo que hace falta para cambiarlas. */
export function leerListas(raiz, ahora = new Date()) {
  const pendientes = leer(raiz, 'bitacora/pendientes.md');
  const idioma = comoLeHablo(raiz);
  return {
    cola: puntos(pendientes, 'Cola', ahora, idioma),
    suyas: puntos(pendientes, 'Del usuario', ahora, idioma),
    despues: puntos(pendientes, 'Parqueadero', ahora, idioma),
    decide: puntos(leer(raiz, 'bitacora/ahora.md'), 'Espera decisión', ahora, idioma),
  };
}

/**
 * ¿Todavía no hay nada suyo para mostrar? Ahí va la bienvenida, con las cuatro preguntas. Quien empezó pidiendo cosas y nunca las
 * contestó ve su página de siempre: esconderle sus tareas detrás de una bienvenida es peor que no saludarla. Y mientras las contesta,
 * sigue siendo su primer día aunque ya se haya guardado su nombre.
 */
export function sinEmpezar(raiz) {
  const { cola, suyas, decide } = leerListas(raiz);
  const hay = (rel) => {
    try {
      return fs
        .readdirSync(rutaDe(raiz, rel), { withFileTypes: true })
        .some((e) => e.isFile() && !/^(?:\.|~\$|leeme\.|readme\.|desktop\.ini|thumbs\.db)/i.test(e.name));
    } catch {
      return false;
    }
  };
  if (
    cola.length ||
    suyas.length ||
    decide.length ||
    leerPrioridades(raiz).length ||
    hay('entregas') ||
    hay('mensajes')
  )
    return false;
  if (perfilSinLlenar(raiz)) return true;
  const diario = (() => {
    try {
      return fs.readdirSync(rutaDe(raiz, 'bitacora/diario'));
    } catch {
      return [];
    }
  })();
  return (
    !fs.existsSync(path.join(raiz, '.atajo', 'arranque.json')) &&
    !diario.some((x) => /^\d{4}-/.test(x) && x.slice(0, 10) !== fechaHoy())
  );
}

/** Lo que es para hoy, para mañana o se pasó hace poco: lo más viejo primero. */
export const loQueVence = ({ cola, suyas }) =>
  [...cola, ...suyas]
    .filter((x) => x.dia && x.dia.faltan <= 1 && x.dia.faltan >= -14)
    .sort((a, b) => a.dia.faltan - b.dia.faltan);

/**
 * De una lista, lo que sigue: lo primero que es para hoy y, si no hay, lo primero. Si eso primero es para el martes y más abajo hay algo
 * para el sábado, va el sábado: entre dos con fecha manda la más cercana. Lo que ella misma puso hoy de primero manda sobre todo.
 */
export function loPrimero(lista, puesta = '') {
  const [uno] = lista;
  if (!uno || uno.escrito === puesta) return uno;
  const cuando = (x) => (x.dia?.faltan >= 0 ? x.dia.faltan : Infinity);
  const tope = Number.isFinite(cuando(uno)) ? cuando(uno) : 1; // sin fecha, o con una que ya pasó, solo le gana lo de hoy
  return lista.reduce((a, b) => (cuando(b) < Math.min(tope, cuando(a)) ? b : a), uno);
}
const rutaPuesta = (raiz) => path.join(raiz, '.atajo', 'primera.json');
/** Lo que pidió dejar de primero hoy, como está escrito en su lista; '' si no pidió nada. */
export function puestaHoy(raiz, ahora = new Date()) {
  try {
    const p = JSON.parse(leerTexto(rutaPuesta(raiz)));
    return p.dia === fechaHoy(ahora) ? String(p.escrito) : '';
  } catch {
    return '';
  }
}
export function ponerPrimera(raiz, escrito, ahora = new Date()) {
  fs.mkdirSync(path.dirname(rutaPuesta(raiz)), { recursive: true });
  fs.writeFileSync(rutaPuesta(raiz), `${JSON.stringify({ dia: fechaHoy(ahora), escrito })}\n`, 'utf8');
}

/** "$1.200.000" → 1200000; "2,5" → 2.5: con tres cifras detrás separa miles, y si no, decimales. */
export const aNumero = (t) =>
  Number(
    t
      .replace(/[.,](?=\d{3}(?!\d))/g, '')
      .replace(',', '.')
      .replace(/[^\d.]/g, ''),
  );

const PALABRAS = {
  un: 1,
  una: 1,
  uno: 1,
  a: 1,
  an: 1,
  one: 1,
  dos: 2,
  two: 2,
  tres: 3,
  three: 3,
  cuatro: 4,
  four: 4,
  cinco: 5,
  five: 5,
  seis: 6,
  six: 6,
  siete: 7,
  seven: 7,
  ocho: 8,
  eight: 8,
  nueve: 9,
  nine: 9,
  diez: 10,
  ten: 10,
  medio: 0.5,
  media: 0.5,
  half: 0.5,
};
const POR = [
  [/^(?:mil|k|thousand)$/, 1000],
  [/^(?:millon|millones|m|million|millions)$/, 1e6],
];
const UNA_CIFRA = /^(?:\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)$/;
/** Cuánto suma, como lo diría una persona: "450.000", "2,5", "2 millones y medio", "200 mil"; con un menos, resta. null si no se entiende. */
export function leerCuanto(texto) {
  const dicho = String(texto ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();
  const resta = /^\$?\s*(?:[-−–]|menos\b|minus\b)/.test(dicho);
  const piezas = dicho
    .replace(/^(\$?)\s*(?:[-−–+]|menos\b|minus\b|mas\b)/, '$1')
    .replace(/[$%]/g, ' ')
    .replace(/(\d) (?=\d{3}(?!\d))/g, '$1')
    .replace(/\ba half\b/, 'half')
    .replace(/(\d)(?=[a-z])/g, '$1 ')
    .split(/\s+/)
    .filter((x) => x && !/^(?:cop|usd|pesos?|dolares|dollars?|mas|more|de|of)$/.test(x));
  let [total, van, dijo] = [0, null, false]; // lo ya sumado, y la cifra que va leyendo
  for (let k = 0; k < piezas.length; k += 1) {
    const x = piezas[k];
    const por = POR.find(([r]) => r.test(x))?.[1];
    if (x === 'y' || x === 'and') {
      if (!dijo || k === piezas.length - 1) return null;
      continue;
    }
    if (por) {
      van = (van ?? 1) * por;
      dijo = true;
      continue;
    }
    const n = UNA_CIFRA.test(x) ? aNumero(x) : PALABRAS[x];
    if (n === undefined || (van !== null && van < 1000 && n !== 0.5 && !(van === 0.5 && n === 1))) return null; // "3 4" no dice cuánto
    if (van === 0.5 && n === 1) continue; // half a million
    if (n === 0.5 && van !== null) {
      van += 0.5 * (POR.find(([r]) => r.test(piezas[k - 2] ?? ''))?.[1] ?? 1);
      continue;
    } // y medio
    total += van ?? 0;
    [van, dijo] = [n, true];
  }
  const son = Math.round((total + (van ?? 0)) * 100) / 100;
  return dijo && son > 0 && son < 1e12 ? (resta ? -son : son) : null;
}

/** "Entregarla al director. Avances: 3": una meta sin número cuenta los pasos que se han dado. */
export const PASOS = /\.?\s*(?<!\p{L})(?:avances|steps so far):\s*(\d+)\.?\s*$/iu;

/** "de 6 a 12 al mes. Va 7 de 12" → { medida: 'de 6 a 12 al mes', van: '7', total: '12', lleva: 7, son: 12, parte: 0.58, pasos: 0 }: `lleva` y `son`, ya leídos. Sin conteo, van es '' y manda pasos. */
export function leerSenal(escrita) {
  const pasos = Number(PASOS.exec(escrita)?.[1] ?? 0);
  const senal = escrita.replace(PASOS, '');
  const [, van = '', total = ''] =
    /\b(?:van?|so far)\s+(\$?\s?[\d.,]*\d(?:\s?%)?)\s+(?:de|of)\s+(\$?\s?[\d.,]*\d(?:\s?%)?)/i.exec(senal) ?? [];
  const medida = senal.replace(/\.?\s*\b(?:van?|so far)\s+\$?\s?\d[^·]*$/i, '').trim();
  const [lleva, son] = [aNumero(van), aNumero(total)];
  return {
    medida: /^(?:por definir|to be agreed)/i.test(medida) ? '' : medida,
    van,
    total,
    lleva,
    son,
    parte: van && son ? Math.min(1, lleva / son) : 0,
    pasos,
  };
}

/** Lo que quiere lograr: [{ n, titulo, hasta, paso, lograda, medida, van, total, lleva, son, parte, pasos }]. */
export const leerMetas = (raiz) =>
  leerPrioridades(raiz).map((m, i) => ({
    n: i + 1,
    titulo: `${m.titulo[0].toUpperCase()}${m.titulo.slice(1)}`,
    hasta: m.fecha,
    paso: m.paso,
    lograda: m.lograda,
    ...leerSenal(sinIso(m.senal, comoLeHablo(raiz))),
  }));

/** { cola, suyas, despues, decide, metas }: solo los textos, listos para mostrar. */
export function leerSemana(raiz) {
  return {
    ...Object.fromEntries(Object.entries(leerListas(raiz)).map(([k, l]) => [k, l.map((x) => x.texto)])),
    metas: leerMetas(raiz),
  };
}
