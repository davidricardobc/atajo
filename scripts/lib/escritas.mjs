// Las cuentas que ella escribió en una nota: «viernes 8 a 12 = 5», «3 x 15.000 = 48.000», una lista de lo que le deben con su total.
// Nadie las vuelve a sumar, y con ellas se cobra y se paga.
//
// - Solo mira cuentas dichas del todo, con su resultado al lado. En una lista, las que terminan en plata y cierran con «Total».
// - Ante la duda, callado: un redondeo, la hora del almuerzo, un «aprox.», o 15 que quiere decir 15 mil, no son un error.
// - Solo avisa. Cuál de los dos datos es el bueno lo sabe ella.

import { createHash } from 'node:crypto';
import { plano } from './comun.mjs';
import { di } from './idiomas.mjs';
import { region } from './region.mjs';
import { corto } from './renglon.mjs';

const N = String.raw`\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d+)?`;
const SIGNO = String.raw`(?:(?:US|COP|MXN|S\/)?\s?[$€£]?\s?)`;
const HORA = String.raw`\d{1,2}(?::[0-5]\d)?\s?(?:[ap]\.?\s?m\.?)?`;
const DA = String.raw`\s*(?:=|(?<!\p{L})(?:son|da|dan|is|makes)(?!\p{L}))\s*`; // una flecha no: «de 4,7 → 1,0» es lo que cambió
const HORAS = new RegExp(
  String.raw`(?<![\d:.,/-])(${HORA})\s*(?:-|–|—|a|to|hasta(?: las)?|until)\s*(${HORA})(?:${DA}|\s*[:(,]\s*|\s+)(${N})\s*(h(?:s|rs?)?|horas?|hours?)?(?![\p{L}\d%:/-]|[.,]\d)`,
  'giu',
);
const CON_IGUAL = new RegExp(String.raw`${DA}(?:${N})\s*(?:h(?:s|rs?)?|horas?|hours?)?$`, 'iu');
const VECES = new RegExp(
  String.raw`(?<![\d.,x×*/+=%−–-]\s?)${SIGNO}(${N})\s*(?:[\p{L}][\p{L} ]{0,28}?\s)?\s*[x×*]\s*${SIGNO}(${N})\s*(?:(?:\/|[\p{L}])[\p{L}/ ]{0,24}?)?${DA}${SIGNO}(${N})(?![\d%]|[.,]\d|\s*[x×*/+])`,
  'giu',
);
const SUMA = new RegExp(
  String.raw`(?<![\d.,x×*/+=%−–-]\s?)${SIGNO}((?:${N})(?:\s*\+\s*${SIGNO}(?:${N}))+)${DA}${SIGNO}(${N})(?![\d%]|[.,]\d|\s*[x×*/+])`,
  'giu',
);
const PAUSA = /(?<!\p{L})(?:almuerzo|descanso|comida|colaci[oó]n|lunch|break)(?!\p{L})/iu;
const MAS_O_MENOS =
  /(?<!\p{L})(?:aprox\p{L}*|como|casi|unos|unas|m[aá]s o menos|about|approx\p{L}*|roughly|around|nearly)(?!\p{L})|[~≈]/iu;
const AL_FINAL = new RegExp(
  String.raw`^(.*?[\p{L})].*?)[\s:.=…-]*?(?<![\d.,/])(-?${SIGNO}(${N}))\s*(?:pesos|soles|euros|d[oó]lares|dollars|COP|USD|MXN|EUR|GBP|€)?\s*$`,
  'iu',
);
const TOTAL = /^\s*(?:[-*•]\s*)?(?:\**\s*)?(?:gran\s+|en\s+|grand\s+|sub)?(?:total|suma|sum)(?!\p{L})/iu;
const RESTA =
  /(?<!\p{L})(?:abon\p{L}*|anticipos?|descuentos?|menos|pag(?:o|os|ó|ad\p{L}+)|rebajas?|devoluci\p{L}*|discounts?|less|minus|paid|deposits?|refunds?|credits?)(?!\p{L})/iu;

/** Lo que puede querer decir un número escrito a mano: "1.500" son mil quinientos o uno y medio. */
function valores(t) {
  const miles = Number(t.replace(/[.,](?=\d{3}(?!\d))/g, '').replace(',', '.'));
  const directo = /^\d+[.,]\d+$/.test(t) ? Number(t.replace(',', '.')) : miles;
  return [...new Set([miles, directo])].filter(Number.isFinite);
}
/** Lo que se le perdona a un resultado: medio punto de la última cifra que escribió, o uno entre mil. */
const holgura = (t, v) =>
  Math.max(/[.,]\d{1,2}$/.test(t) ? 0.5 / 10 ** /[.,](\d{1,2})$/.exec(t)[1].length : 0.5, Math.abs(v) * 0.001) + 1e-9;
/** 3 x 15 = 45.000: el 15 quiere decir 15 mil. 3 x 20 min = 1 hora. No es un error, es otra unidad. */
const OTRA_UNIDAD = [100, 1000, 1e6, 60, 12, 24, 7, 30];
const combinar = (listas) => listas.reduce((r, l) => r.flatMap((x) => l.map((v) => [...x, v])), [[]]);

/** null si la cuenta da, o lo que da de verdad. */
function loQueDa(partes, dicho, hacer) {
  const casos = combinar([...partes.map(valores), valores(dicho)]).map((l) => ({
    da: hacer(l.slice(0, -1)),
    dice: l.at(-1),
  }));
  if (casos[0].dice / casos[0].da > 4 || casos[0].dice / casos[0].da < 1 / 4) return null; // «2 x 30 ml = 79.800»: habla de otra cosa
  if (
    casos.some(
      ({ da, dice }) =>
        Math.abs(da - dice) <= holgura(dicho, dice) ||
        OTRA_UNIDAD.some(
          (u) => Math.abs(da * u - dice) <= holgura(dicho, dice) || Math.abs(da / u - dice) <= holgura(dicho, dice),
        ),
    )
  )
    return null;
  return casos[0].da;
}

/** "8:30 am" → { h: 8.5, m: 'a' } */
const hora = (t) => {
  const [, h, min = '0', m = ''] = /^(\d{1,2})(?::(\d{2}))?\s?(?:([ap])\.?\s?m\.?)?$/i.exec(t.trim()) ?? [];
  return !h || Number(h) > 24 ? null : { h: Number(h) + Number(min) / 60, m: m.toLowerCase() };
};
/** Cuánto va de una hora a la otra. "8-1" son cinco: sin a. m. ni p. m., la menor que sirva. */
export function cuantasHoras(de, a) {
  const [x, y] = [hora(de), hora(a)];
  if (!x || !y) return null;
  const lee = ({ h, m }) => (m ? [(h % 12) + (m === 'p' ? 12 : 0)] : h <= 12 ? [h % 12, (h % 12) + 12] : [h]);
  const van = lee(x)
    .flatMap((p) => lee(y).map((q) => (q > p ? q - p : q + 24 - p)))
    .filter((n) => n > 0 && n <= 16);
  return van.length ? Math.min(...van) : null;
}

const decir = (n) =>
  (Math.round(n * 100) / 100).toLocaleString(region(), { maximumFractionDigits: 2, useGrouping: Math.abs(n) >= 1000 });
const idDe = (...partes) =>
  createHash('sha1')
    .update(plano(partes.join('|')))
    .digest('hex')
    .slice(0, 12);

/** Las listas que cierran con «Total»: lo de encima, hasta un renglón vacío o uno que no termina en plata. */
function totales(renglones) {
  const malas = [];
  for (const [i, l] of renglones.entries()) {
    if (!TOTAL.test(l) || MAS_O_MENOS.test(l)) continue;
    const [, , , dicho] = AL_FINAL.exec(l) ?? [];
    if (!dicho) continue;
    const van = [];
    let k = i - 1;
    if (!renglones[k]?.trim()) k -= 1; // un renglón en blanco antes del total
    for (; k >= 0; k -= 1) {
      const [, que, escrito, n] = AL_FINAL.exec(renglones[k]) ?? [];
      if (!n || (valores(n)[0] < 100 && !/[$€£]|[.,]\d{2}$/.test(escrito))) break;
      van.unshift({ v: valores(n)[0] * (escrito.startsWith('-') || RESTA.test(que) ? -1 : 1), sub: TOTAL.test(que) });
      if (TOTAL.test(que)) break; // de un subtotal para arriba ya está sumado
    }
    if (van.length < (van[0]?.sub ? 2 : 3)) continue;
    const sumar = (deUno) =>
      van.reduce((s, x, n) => (n > 1 && Math.abs(deUno(x) - s) <= holgura('', s) ? s : s + deUno(x)), 0); // «Materiales», en medio de la lista, ya es lo de encima
    const [suma, sinSigno, dice] = [sumar((x) => x.v), sumar((x) => Math.abs(x.v)), valores(dicho)[0]];
    if (
      [suma, sinSigno].some((s) => Math.abs(s - dice) <= holgura(dicho, dice)) ||
      suma <= 0 ||
      dice / suma > 3 ||
      dice / suma < 1 / 3
    )
      continue;
    if (van.some((x) => Math.abs(suma - x.v - dice) <= holgura(dicho, dice) && x.sub)) continue;
    malas.push({
      quien:
        corto(l.replace(/[*#]/g, '').replace(/[\s:.=…-]*(?:US|COP|MXN)?\s?[$€£]?\s?[\d.,]+\s*\p{L}*\s*$/u, ''), 50) ||
        di('Total', 'Total'),
      dice: di(
        `dice ${dicho}, y lo de arriba suma ${decir(suma)}`,
        `says ${dicho}, and what's above adds up to ${decir(suma)}`,
      ),
      clave: [l, suma],
    });
  }
  return malas;
}

/** Las cuentas escritas que no dan: [{ id, pago, quien, dice }], con la misma forma que las de una tabla. */
export function noDanEscritas(texto) {
  if (!texto || texto.length > 400_000) return [];
  const renglones = texto
    .split(/\r?\n/)
    .slice(0, 5000)
    .map((l) => (l.length > 400 ? '' : l)); // una cuenta a mano no mide eso, y buscarla ahí toma segundos
  const malas = [];
  let titulo = ''; // el último renglón sin números: de qué es la lista
  const poner = (l, hallado, dice) => {
    const antes = l
      .slice(0, l.indexOf(hallado))
      .replace(/[*#>|]/g, ' ')
      .replace(/^[\s\-•\d.)]*(?=\p{L})/u, '')
      .replace(/(?:[\s:,;(=-]|(?<!\p{L})(?:de|from))+$/iu, '');
    malas.push({
      quien: corto(
        /\p{L}/u.test(antes)
          ? antes
          : /\p{L}{3}[\p{L} ]*/u.exec(hallado)?.[0].trim() || titulo || di('Una cuenta', 'One sum'),
        50,
      ),
      dice,
      clave: [l],
    });
  };
  /** «8 a 12 = 5» puede ser cuatro cosas a seis pesos: sin los dos puntos ni «horas», hace falta otro renglón igual que sí dé. */
  let hayOtra;
  const deHoras = () =>
    (hayOtra ??= renglones.some((l) =>
      [...l.matchAll(HORAS)].some(
        ([, de, a, dicho]) =>
          !/[:apm]/i.test(de + a) && Math.abs((cuantasHoras(de, a) ?? 99) - valores(dicho).at(-1)) <= 0.26,
      ),
    ));
  for (const l of renglones) {
    if (l.trim() && !/\d/.test(l))
      titulo = l
        .replace(/[*#>|]/g, ' ')
        .replace(/[\s:]+$/, '')
        .trim();
    if (malas.length >= 50) break;
    if (!/\d/.test(l) || MAS_O_MENOS.test(l)) continue;
    for (const [hallado, de, a, dicho, unidad] of l.matchAll(HORAS)) {
      const conIgual = CON_IGUAL.test(hallado);
      const seSabe = /[:apm]/i.test(de + a);
      if (conIgual ? !unidad && !seSabe && !deHoras() : !unidad || !seSabe) continue;
      const van = cuantasHoras(de, a);
      const falta = van === null ? 0 : van - valores(dicho).at(-1);
      if (
        van === null ||
        valores(dicho).some((n) => Math.abs(n - van) <= 0.26) ||
        (falta > 0 && falta <= 1.5 && van >= 5) ||
        valores(dicho).at(-1) > van * 2 ||
        valores(dicho).at(-1) < van / 2 ||
        PAUSA.test(l)
      )
        continue;
      poner(
        l,
        hallado,
        di(
          `de ${de.trim()} a ${a.trim()} son ${decir(van)} horas, y dice ${dicho}`,
          `${de.trim()} to ${a.trim()} is ${decir(van)} hours, and it says ${dicho}`,
        ),
      );
    }
    for (const [hallado, a, b, dicho] of /%/.test(l) ? [] : l.matchAll(VECES)) {
      // «15 % de 200 x 26 = 780»
      const da = loQueDa([a, b], dicho, ([x, y]) => x * y);
      if (da !== null)
        poner(
          l,
          hallado,
          di(`${a} × ${b} da ${decir(da)}, y dice ${dicho}`, `${a} × ${b} is ${decir(da)}, and it says ${dicho}`),
        );
    }
    for (const [hallado, partes, dicho] of l.matchAll(SUMA)) {
      const cifras = partes.match(new RegExp(N, 'gu'));
      const da = cifras.length > 8 ? null : loQueDa(cifras, dicho, (x) => x.reduce((s, n) => s + n, 0));
      if (da !== null)
        poner(
          l,
          hallado,
          di(
            `${cifras.join(' + ')} da ${decir(da)}, y dice ${dicho}`,
            `${cifras.join(' + ')} is ${decir(da)}, and it says ${dicho}`,
          ),
        );
    }
  }
  return [...malas, ...totales(renglones)].map(({ quien, dice, clave }) => ({
    id: idDe('escrita', ...clave, dice),
    pago: false,
    quien,
    dice,
  }));
}
