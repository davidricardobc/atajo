// Qué día y a qué hora dice un pendiente: "Entregar 60 empanadas, el sábado a las 8" → el próximo sábado, 08:00.
// Lo usan el tablero (también dentro de la página, como /fechas.js), el saludo y el inicio de la conversación. Solo JavaScript
// de siempre: corre igual en el navegador y en Node.

const MESES = [
  'enero january',
  'febrero february',
  'marzo march',
  'abril april',
  'mayo may',
  'junio june',
  'julio july',
  'agosto august',
  'septiembre setiembre september',
  'octubre october',
  'noviembre november',
  'diciembre december',
].map((m) => m.split(' '));
const DIAS = [
  'domingo sunday',
  'lunes monday',
  'martes tuesday',
  'miercoles wednesday',
  'jueves thursday',
  'viernes friday',
  'sabado saturday',
].map((d) => d.split(' '));
const CORTOS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const CORTOS_ES = 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ');
const DIAS_CORTOS = {
  lun: 'lunes',
  mie: 'miércoles',
  jue: 'jueves',
  vie: 'viernes',
  sab: 'sábado',
  dom: 'domingo',
  mon: 'monday',
  tue: 'tuesday',
  tues: 'tuesday',
  wed: 'wednesday',
  thu: 'thursday',
  thur: 'thursday',
  thurs: 'thursday',
  fri: 'friday',
  sat: 'saturday',
  sun: 'sunday',
};
const plano = (t) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase(); // si viene en NFC, cada letra queda en su mismo puesto
const dos = (n) => String(n).padStart(2, '0');
const cual = (lista, palabra) => lista.findIndex((l) => l.includes(palabra));

let mesAntes;
/** Desde aquí, "1/8/2027" es el 8 de enero para quien habla inglés y vive en América, y el 1 de agosto para los demás. Lo llaman hablarComo() y la página. */
export const fechasEn = (ingles) => {
  mesAntes =
    Boolean(ingles) &&
    /^(?:America|US|Pacific\/Honolulu)\b/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || '');
};
export const mesPrimeroAqui = () => Boolean(mesAntes);

const DE_NOCHE = new RegExp(
  `\\b(?:esta|por la|en la)\\s+(?:tarde|noche)\\b|\\btonight\\b|\\bat night\\b|\\b(?:this|in the|tomorrow|${DIAS.map((d) => d.at(-1)).join('|')})\\s+(?:afternoon|evening|night)\\b`,
);
function laHora(dicho, en24 = false) {
  const t = dicho.replace(/\b(a las? \d{1,2}) y (media|cuarto)\b/, (_, h, y) => `${h}:${y === 'media' ? 30 : 15}`);
  const deCuandoACuando = RANGO.exec(FECHAS.reduce((x, r) => x.replace(r, (y) => '#'.repeat(y.length)), t));
  const conMarca =
    /\b(\d{1,2})(?:[:.](\d{2}))?\s*(a|p)\.?\s?m\b/.exec(t) ??
    /\b(\d{1,2})(?:[:.](\d{2}))?\s+de la (m)anana\b/.exec(t) ??
    /\b(\d{1,2})(?:[:.](\d{2}))?\s+de la (?:tarde|noche)\b/.exec(t);
  if (deCuandoACuando && !(conMarca?.index < deCuandoACuando.index)) {
    // "8:30 a 9:30 a. m." empieza a las 8:30; "11 a 1 p. m.", en la mañana
    const [, h, min, hasta, marca, medio] = deCuandoACuando;
    const [desde, fin] = [Number(h) % 12, medio ? 12 : Number(hasta) % 12];
    if (Number(h) >= 1 && Number(h) <= 12 && (medio || Number(hasta) <= 12))
      return [desde + ((marca === 'p') === desde <= fin && !medio ? 12 : 0), Number(min ?? 0)];
  }
  if (conMarca) {
    const h = Number(conMarca[1]);
    const tarde = conMarca[3] ? conMarca[3] === 'p' : true;
    return h >= 1 && h <= 12 ? [(h % 12) + (tarde ? 12 : 0), Number(conMarca[2] ?? 0)] : null;
  }
  const suelta = /\b(?:a las?|at|@)\s+(\d{1,2})(?::(\d{2}))?\b/.exec(t) ?? /\b(\d{1,2}):(\d{2})\b/.exec(t);
  if (!suelta) return /\b(?:al mediodia|(?:at|by|before|12)\s+noon)\b/.test(t) ? [12, 0] : null;
  const h = Number(suelta[1]);
  if (en24 && suelta[2] && h < 24) return [h, Number(suelta[2])]; // quien escribió "18:22" en otro renglón, con "6:00" dice de la mañana
  // "A las 3" casi nunca es de madrugada, y "esta noche a las 8" es a las 20
  return h < 24 && Number(suelta[2] ?? 0) < 60
    ? [h >= 1 && h < (DE_NOCHE.test(t) ? 12 : 7) && !/^0/.test(suelta[1]) ? h + 12 : h, Number(suelta[2] ?? 0)]
    : null;
}

/** El próximo día del mes con ese número, desde hoy. */
function proximo(numero, hoy) {
  for (let m = 0; m < 3; m++) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() + m, numero);
    if (d.getDate() === numero && d >= hoy) return d;
  }
  return null;
}

export const masDias = (hoy, n) => new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + n);
const M = MESES.flat().join('|');
const S = DIAS.flat().join('|');
const HORA = '\\s*(?::\\d|(?:(?:a|to)\\s+\\d{1,2}(?::\\d{2})?\\s*)?[ap]\\.?\\s?m\\b)'; // "lunes 8 a 5 pm": ese 8 es la hora, no el día
const MC = [...new Set([...CORTOS, ...CORTOS_ES])].join('|');
const DIA_Y_MES = new RegExp(
  `(?<![\\d:])\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+(?:de\\s+|of\\s+)?|[-/])(${M}|${MC})\\b(?:\\.?,?(?:\\s+(?:del?\\s+)?|[-/])(20\\d\\d)\\b)?`,
);
const MES_Y_DIA = new RegExp(
  `\\b(${M}|(?:${MC})(?=\\b))(?:(?<=\\b[a-z]{3})\\.)?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!${HORA})(?:,?\\s+(20\\d\\d)\\b)?`,
);
/** "el 24/12" o, en inglés, "on 12/24", y en Londres "on 24/12". Ni "1/2 cup" ni "by 1/2 inch" son fechas. */
const EN_CIFRAS =
  /\b(?:(el|al|del|dia)|on|by|due|until|before)\s+(\d{1,2})\/(\d{1,2})(?:\/(20\d\d))?\b(?!\s*(?:"|(?:cups?|inch(?:es)?|in|lbs?|pounds?|oz|tsp|tbsp|of|off|hours?|miles?)\b))/;
const EN_NUMEROS = /(?<![\d/.-])(\d{1,2})([/.-])(\d{1,2})\2(20\d\d)(?![\d/-])/;
const ABREVIADO =
  /(?<![\p{L}\d])(lun|mi[eé]|jue|vie|s[aá]b|dom|mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)\.?(?=,?\s+\d{1,2}(?!\d)|\s*:)/giu;
/** "vie 8" → "viernes 8". "Mar 5" es martes si ese día cae martes. */
const sinAbreviar = (texto, hoy) =>
  texto
    .replace(ABREVIADO, (x, d) => DIAS_CORTOS[plano(d)])
    .replace(/(?<![\p{L}\d])mar\.?(?=\s+(\d{1,2})(?!\d))/iu, (x, n) =>
      proximo(Number(n), hoy)?.getDay() === 2 ? 'martes' : x,
    );
const FECHAS = [
  DIA_Y_MES.source,
  MES_Y_DIA.source,
  `\\b(?:${S}|${Object.keys(DIAS_CORTOS).join('|')}|mar)\\.?,?\\s+\\d{1,2}\\b(?!${HORA}|[:.]\\d)`,
].map((r) => new RegExp(r, 'g'));
/** "de 8:30 a 9:30 a. m.", "11 a 1 pm", "9 to noon": de cuándo a cuándo. */
const RANGO =
  /(?<![\d:.,$/-])(\d{1,2})(?:[:.](\d{2}))?\s*(?:-|–|—|a|to|till|until|hasta)\s*(?:las?\s+)?(?:(\d{1,2})(?:[:.]\d{2})?\s*([ap])\.?\s?m\b|(noon|mediodia)\b)/;

/** "5 de enero", "8 ene", "January 5, 2027", "08/01/2027" o "el 24/12". Sin año, el que viene. null si no lo dice; false si ese día no existe. */
function conMes(t, hoy, mesPrimero = mesAntes) {
  const [, n, mes, a] =
    DIA_Y_MES.exec(t) ??
    (() => {
      const m = MES_Y_DIA.exec(t);
      return m && !(m[1] === 'mar' && !/day,?\s+$/.test(t.slice(0, m.index))) ? [m[0], m[2], m[1], m[3]] : null;
    })() ??
    (() => {
      const m = EN_CIFRAS.exec(t);
      if (!m) return null;
      const [n, mes] =
        m[1] || Number(m[2]) > 12 || (mesPrimero === false && Number(m[3]) <= 12) ? [m[2], m[3]] : [m[3], m[2]];
      return Number(mes) <= 12 ? [m[0], n, Number(mes) - 1, m[4]] : null;
    })() ??
    (() => {
      const m = EN_NUMEROS.exec(t);
      if (!m) return null;
      const [n, mes] = Number(m[3]) > 12 || (mesPrimero && Number(m[1]) <= 12) ? [m[3], m[1]] : [m[1], m[3]];
      return Number(mes) <= 12 ? [m[0], n, Number(mes) - 1, m[4]] : null;
    })() ??
    [];
  if (n === undefined) return null;
  const m = typeof mes === 'number' ? mes : Math.max(cual(MESES, mes), CORTOS.indexOf(mes), CORTOS_ES.indexOf(mes));
  const d = new Date(a ? Number(a) : hoy.getFullYear(), m, Number(n));
  if (!a && d < hoy) d.setFullYear(d.getFullYear() + 1);
  return d.getDate() === Number(n) ? d : false;
}

// "El primer viernes de febrero", "el último jueves del mes", "cada primer lunes": ese día se cuenta en su mes, no desde hoy
const CUANTO = {
  primer: 1,
  primero: 1,
  first: 1,
  '1st': 1,
  segundo: 2,
  second: 2,
  '2nd': 2,
  tercer: 3,
  tercero: 3,
  third: 3,
  '3rd': 3,
  cuarto: 4,
  fourth: 4,
  '4th': 4,
  ultimo: -1,
  last: -1,
};
const EN_EL_MES = new RegExp(
  `\\b(?:(?:el|the)\\s+)?(?:(?:cada|each|every)\\s+)?(${Object.keys(CUANTO).join('|')})\\s+(${S})\\s+(?:del?|of|in)\\s+(?:(?:cada|el|este|the|each|every|this)\\s+)?(?:(?:(?:(proximo|next)\\s+)?(?:mes|month)\\b(\\s+(?:que\\s+(?:viene|entra)|entrante|proximo|siguiente))?)|(${M})\\b(?:,?\\s+(?:del?\\s+)?(20\\d\\d)\\b)?)`,
);
const CADA_MES = new RegExp(`\\b(?:cada|each|every)\\s+(primer|ultimo|first|last)\\s+(${S})\\b`);
/** El primero, el segundo o el último (n = -1) de los viernes (k = 5) de ese mes. */
function elDelMes(a, m, n, k) {
  const punta = n > 0 ? new Date(a, m, 1) : new Date(a, m + 1, 0);
  return masDias(punta, n > 0 ? ((k - punta.getDay() + 7) % 7) + 7 * (n - 1) : -((punta.getDay() - k + 7) % 7));
}
/** { desde, hasta, d, siempre, suelto } si el renglón dice cuál de los viernes del mes es; null si no. `siempre`: dice que es cada mes. `suelto`: "del mes", sin decir cuál. */
export function enElMes(texto, ahora) {
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const t = plano(texto);
  const x = EN_EL_MES.exec(t) ?? CADA_MES.exec(t);
  if (!x) return null;
  const [todo, n, dia, antes, viene, mes, ano] = x;
  const que = (a, m) => elDelMes(a, m, CUANTO[n], cual(DIAS, dia));
  const [a, m] = [
    ano ? Number(ano) : hoy.getFullYear(),
    mes ? cual(MESES, mes) : hoy.getMonth() + (antes || viene ? 1 : 0),
  ];
  const d = que(a, m);
  return {
    desde: x.index,
    hasta: x.index + todo.length,
    d: d >= hoy || ano ? d : mes ? que(a + 1, m) : que(a, m + 1),
    siempre: /\b(?:cada|each|every)\b/.test(todo),
    suelto: !mes && !antes && !viene,
    idioma: DIAS.some((l) => l.indexOf(dia) === l.length - 1) ? 'en' : 'es',
  };
}

const OTRA_SEMANA =
  '(?:de\\s+)?la\\s+(?:otra|proxima|siguiente)\\s+semana|(?:de\\s+)?la\\s+semana\\s+(?:entrante|siguiente|proxima|que\\s+(?:viene|entra|sigue))|(?:of\\s+)?next\\s+week';
const UN_DIA = new RegExp(`\\b(${S})\\b(?:\\s+(\\d{1,2})\\b(?!${HORA}))?(?:,?\\s+(${OTRA_SEMANA})\\b)?`, 'g');
// No dicen cuándo es: "los jueves", "de lunes a viernes", "el viernes pasado", "Viernes Santo"
const ANTES_NO = new RegExp(
  `\\b(?:los|cada|todos|every|each|el pasado|last|black|good|cyber|casual|ash|easter|palm|(?:${S})\\s+(?:al?|to|through))\\s+$`,
);
const DESPUES_NO = new RegExp(
  `^\\s+(?:pasado|santo|negro|de\\s+(?:ramos|ceniza|pascua|resurreccion)|(?:al?|to|through)\\s+(?:${S}))\\b`,
);
// "Descanso: miércoles" o "Day off: Wednesday" es de todas las semanas
const SIEMPRE_ASI =
  /(?:^|[.;(]\s*)(?:(?:mis?|sus?|my|their|dias?|days?|the|el|de)\s+)*(?:descans\w*|libres?|francos?|cierr\w*|cerrad\w*|abr\w*|abiert\w*|atiend\w*|atencion|off|clos(?:ed|es)|open|rest)(?:\s+(?:days?|dias?))?\s*:\s*$/;
// "Contestar lo que mandó Ana el lunes": ese lunes ya pasó
const YA_FUE =
  /(?:\b(?:que|quien|cuando|donde)\s+(?:[^\s,.;]+\s+){0,3}?(?:[^\s,.;]*(?:ó|aron|ieron|aste|iste|amos|imos|(?<![aei]r)é|í|aba|aban)|dijo|dije|hizo|hice|trajo|vino|puso|fue|dio)|\b(?:that|who|which|she|he|they|we|you|i)\s+(?:[^\s,.;]+\s+){0,2}?(?:(?!need|feed)[^\s,.;]+ed|sent|said|got|gave|made|bought|paid|came|told|wrote|left|was|were|did|saw|took|brought))(?:\s+[^\s,.;]+){0,4}\s+(?:(?:el|on|del?)\s+)?$/iu;

// "Atiendo lunes, miércoles y viernes": eso es de todas las semanas. "El martes y el jueves", o "Tuesday and Thursday", sí son esos
const VARIOS = new RegExp(
  `(?<!\\b(?:el|al|del|este|proximo|hoy|manana|this|next|today|tomorrow|${S})[\\s,/]+(?:(?:y|and)\\s+)?)\\b(?:${S})(?:(?:\\s*[,/]\\s*(?:(?:y|and)\\s+)?|\\s+(?:y|and|&)\\s+)(?:${S})){1,6}\\b(?!\\s+\\d{1,2}\\b(?!\\s*(?:[:-]|a\\b|to\\b|am\\b|pm\\b)))`,
  'g',
);
const deSiempre = (t) =>
  [...t.matchAll(VARIOS)].flatMap(([l], k, todos) =>
    l.match(UN_DIA).length > 2 || DIAS.some(([es]) => l.startsWith(es))
      ? [[todos[k].index, todos[k].index + l.length]]
      : [],
  );

/** Los días de la semana que dicen cuándo: { desde, hasta, palabra, d, conNumero }. */
function diasDichos(texto, hoy, deHoy) {
  const t = plano(texto);
  const delMes_ = enElMes(texto, hoy);
  const siempre = [...deSiempre(t), ...(delMes_ ? [[delMes_.desde, delMes_.hasta]] : [])];
  return [...t.matchAll(UN_DIA)].flatMap((m) => {
    const [todo, palabra, numero, otra] = m;
    const [antes, sigue] = [t.slice(0, m.index), t.slice(m.index + todo.length)];
    if (
      siempre.some(([a, b]) => m.index >= a && m.index < b) ||
      ANTES_NO.test(antes) ||
      SIEMPRE_ASI.test(antes) ||
      DESPUES_NO.test(sigue) ||
      YA_FUE.test(texto.slice(0, m.index))
    )
      return [];
    const k = cual(DIAS, palabra);
    const delMes = numero ? proximo(Number(numero), hoy) : null;
    const esHoy = deHoy || /\b(?:hoy|today|este|this)[\s,]+$/.test(antes); // dicho un miércoles, "el miércoles" es el próximo: para hoy se dice hoy
    const faltan =
      otra || /\bnext\s+$/.test(antes)
        ? 8 - (hoy.getDay() || 7) + ((k + 6) % 7)
        : (k - hoy.getDay() + 7) % 7 || (esHoy ? 0 : 7);
    return [
      {
        desde: m.index,
        hasta: m.index + todo.length,
        palabra: texto.slice(m.index, m.index + palabra.length),
        d: delMes ?? masDias(hoy, faltan),
        conNumero:
          Boolean(delMes) ||
          new RegExp(
            `^,?\\s+(?:(?:el\\s+)?\\d{1,2}\\s+(?:de\\s+)?(?:${M})\\b|(?:${M}|${CORTOS.join('|')})\\.?\\s+\\d|\\d{4}-\\d|\\d{1,2}/\\d)`,
          ).test(sigue),
      },
    ];
  });
}

const EN_LETRAS = {
  un: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  diez: 10,
  quince: 15,
  veinte: 20,
  treinta: 30,
  cuarenta: 40,
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  ten: 10,
};
const EN_UNOS = new RegExp(
  `\\b(?:en|dentro\\s+de|in|within)\\s+(\\d{1,2}|${Object.keys(EN_LETRAS).join('|')})\\s+(dias?|semanas?|days?|weeks?)\\b(?!\\s+(?:habiles|calendario))`,
);
const ES_PLAZO =
  /\b(?:entregas?|plazos?|garantia|dura|duracion|list[oa]s?|delivery|turnaround|ready|deadline)\b[^,;.]*$/;
const EN_UN_RATO = new RegExp(
  `\\b(?:(en|dentro\\s+de)|in)\\s+(?:(media\\s+hora|half\\s+an?\\s+hour)|(\\d{1,3}|${Object.keys(EN_LETRAS).join('|')})\\s+(min(?:uto|ute)?s?|h(?:ora|our)s?))\\b`,
);
// "Una plantilla que salga en cinco minutos" dice cuánto dura, no a qué hora es. "Decirle a Ana que salga en cinco minutos", sí
const DURA = /\b(?:que|so|that)\b/;
const LE_DICE = /^\W*(?:dec|dil|dig|avis|record|recuerd|ped|pid|tell|remind|ask|let)/;
/** "Llamar en media hora", "en 20 minutos" o "in an hour": a qué hora es, contando desde ahora. */
function enUnRato(t, ahora) {
  const m = EN_UN_RATO.exec(t);
  const antes = m ? t.slice(0, m.index) : '';
  if (!m || ES_PLAZO.test(antes) || (DURA.test(antes) && !LE_DICE.test(antes))) return null;
  const minutos = m[2] ? 30 : (Number(m[3]) || EN_LETRAS[m[3]]) * (m[4].startsWith('h') ? 60 : 1);
  return {
    desde: m.index,
    hasta: m.index + m[0].length,
    idioma: m[1] ? 'es' : 'en',
    d: new Date(ahora.getTime() + minutos * 60_000),
  };
}
const EN_OCHO = new RegExp(
  `\\b(?:de\\s+|del\\s+)?(hoy|manana|${DIAS.map((d) => d[0]).join('|')})\\s+en\\s+(ocho|quince)(?:\\s+dias)?\\b`,
);
/** "De hoy en ocho" o "el viernes en quince": ese día, una o dos semanas después. */
function enOcho(t, hoy) {
  const m = EN_OCHO.exec(t);
  if (!m) return null;
  const base = { hoy: 0, manana: 1 }[m[1]] ?? ((cual(DIAS, m[1]) - hoy.getDay() + 7) % 7 || 7);
  return { desde: m.index, hasta: m.index + m[0].length, d: masDias(hoy, base + (m[2] === 'ocho' ? 7 : 14)) };
}
/** "Llamar en ocho días" (una semana) o "en 3 días", solo al principio o al final: "entrega en 15 días" es un plazo. */
function enUnosDias(t, hoy) {
  const m = EN_UNOS.exec(t);
  if (
    !m ||
    (t.slice(0, m.index).trim() && t.slice(m.index + m[0].length).replace(/[\s.!]+|a las? .*|at \d.*/g, '')) ||
    ES_PLAZO.test(t.slice(0, m.index))
  )
    return null;
  const n = Number(m[1]) || EN_LETRAS[m[1]];
  const enEspanol = /^(?:en|dentro)/.test(m[0]);
  return {
    desde: m.index,
    hasta: m.index + m[0].length,
    idioma: enEspanol ? 'es' : 'en',
    d: masDias(hoy, /^(?:sem|week)/.test(m[2]) ? n * 7 : enEspanol && (n === 8 || n === 15) ? n - 1 : n),
  };
}

function elDia(dicho, hoy, deHoy, mesPrimero) {
  const texto = sinAbreviar(dicho, hoy);
  const t = plano(texto);
  const [enNumeros] = t.match(ISO) ?? [];
  if (enNumeros) return deIso(enNumeros);
  const cualDelMes = enElMes(texto, hoy);
  if (cualDelMes) return cualDelMes.d;
  const delMes = conMes(t, hoy, mesPrimero);
  if (delMes !== null) return delMes || null;
  const semanas = enOcho(t, hoy);
  if (semanas) return semanas.d;
  const [semana] = diasDichos(texto, hoy, deHoy);
  if (semana) return semana.d;
  if (/\bpasado manana\b/.test(t)) return masDias(hoy, 2);
  if (/\btomorrow\b/.test(t) || /(?<!\b(?:la|esta|cada)\s)\bmanana\b/.test(t)) return masDias(hoy, 1);
  if (/\b(?:hoy|today|tonight|esta (?:tarde|noche|manana))\b/.test(t)) return masDias(hoy, 0);
  const luego = enUnosDias(t, hoy);
  if (luego) return luego.d;
  const suelto = /\b(?:el|the)\s+(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*(?:%|:))/.exec(t);
  return suelto ? proximo(Number(suelto[1]), hoy) : null;
}

export const enIso = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const deIso = (t) => {
  const [a, m, d] = String(t).split('-').map(Number);
  return d ? new Date(a, m - 1, d) : null;
};

// Ni la del nombre de un archivo ni la de entrada, que va sola entre paréntesis: (2026-12-23)
const ISO = /(?<![\w/\\.-])(?!(?<=\()[\d-]{10}\))\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])(?![\w/\\-]|\.\w)/g;
/** "Llamar el lunes 2026-12-28" → "Llamar el lunes 28 de diciembre": así lo diría una persona. */
export const sinIso = (texto, idioma = 'es', ahora = new Date()) =>
  texto.replace(ISO, (x) =>
    deIso(x).toLocaleDateString(idioma === 'en' ? 'en-US' : 'es-CO', {
      day: 'numeric',
      month: 'long',
      ...(Number(x.slice(0, 4)) === ahora.getFullYear() ? {} : { year: 'numeric' }),
    }),
  );

/**
 * Para proponer un recordatorio: { dia: 'AAAA-MM-DD', hora: 'HH:MM', dicho, conHora }.
 * dicho es false si el texto no trae fecha, y se propone mañana a las 9; si trae la hora, hoy, o mañana si ya pasó. deHoy: no se sabe cuándo se escribió, así que
 * "el miércoles", leído un miércoles, puede ser hoy. deAntes: es una nota, y "en media hora" ya no dice nada.
 */
export function fechaDe(texto, ahora = new Date(), deHoy = false, deAntes = false) {
  const o = String(texto).normalize('NFC');
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const rato = deAntes ? null : enUnRato(plano(o), ahora);
  if (rato)
    return {
      dia: enIso(rato.d),
      hora: `${dos(rato.d.getHours())}:${dos(rato.d.getMinutes())}`,
      dicho: true,
      conHora: true,
    };
  const hora = laHora(plano(o));
  const [h, m] = hora ?? [9, 0];
  const afuera = o.replace(/\([^()]*\)/g, ' '); // «Cobrar 640.000 (cifra al lunes): martes 22» es para el martes
  const dia = (afuera !== o && elDia(afuera, hoy, deHoy)) || elDia(o, hoy, deHoy);
  const d =
    dia ?? masDias(hoy, hora && new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), h, m) > ahora ? 0 : 1);
  let cuando = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
  if (cuando <= ahora) cuando = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), ahora.getHours() + 1); // ya pasó: en la próxima hora
  return {
    dia: enIso(cuando),
    hora: `${dos(cuando.getHours())}:${dos(cuando.getMinutes())}`,
    dicho: Boolean(dia),
    conHora: Boolean(hora),
  };
}

/** Cuánto falta para lo que dice, contado desde el día en que se escribió: { faltan, dia, hora } o null si no trae fecha. */
export function diaDe(texto, escrito = '', ahora = new Date()) {
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const { dia, hora, dicho, conHora } = fechaDe(texto, deIso(escrito) ?? hoy, !escrito, true);
  return dicho ? { faltan: Math.round((deIso(dia) - hoy) / 86400000), dia, hora: conHora ? hora : '' } : null;
}

const DEL_AL = new RegExp(
  `(?<![\\d:])(\\d{1,2})\\s*(?:-|–|al|a|to|hasta(?:\\s+el)?)\\s*\\d{1,2}(\\s+(?:de\\s+|of\\s+)?(?:${M}|${MC})(?!\\p{L}))`,
  'iu',
);
/**
 * El día que dice un renglón de un archivo, aunque ya haya pasado: { faltan, dia, hora } o null. "El viernes" y "mañana" se
 * cuentan desde que se escribió: en una nota de hace un mes, ese viernes ya fue.
 */
export function diaEscrito(texto, ahora = new Date(), escrito = ahora, { mesPrimero, en24 } = {}) {
  const o = String(texto).normalize('NFC').replace(DEL_AL, '$1$2'); // "feria del 8 al 10 de enero" empieza el 8
  const elDe = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const hoy = elDe(ahora);
  const d = elDia(o, elDe(escrito < ahora ? escrito : ahora), true, mesPrimero);
  const [h, m] = laHora(plano(o), en24) ?? [];
  return d
    ? { faltan: Math.round((d - hoy) / 86400000), dia: enIso(d), hora: h === undefined ? '' : `${dos(h)}:${dos(m)}` }
    : null;
}

const DE_CUANDO = new RegExp(
  `(?<!\\p{L})(?:${M}|${MC}|${S}|${Object.keys(DIAS_CORTOS).join('|')}|hoy|manana|today|tomorrow|tonight|noon|mediodia|[ap]\\.?\\s?m|del?|al?|el|las?|los|on|at|of|the|para|for|by|to|and|y|st|nd|rd|th)(?!\\p{L})|[^\\p{L}]+`,
  'gu',
);
/** Lo que queda de un renglón sin las palabras que dicen cuándo es: de "viernes 8, 2pm a 8pm" no queda nada. */
export const sinCuando = (texto) => plano(texto.normalize('NFC')).replace(DE_CUANDO, ' ').trim();
const DIA_DELANTE = new RegExp(
  `^(?:(?:el|on)\\s+)?(?:(?:${S}|${Object.keys(DIAS_CORTOS).join('|')}|mar)\\b\\.?(?:,?\\s+|\\s*(?=[:,])))?(?:${DIA_Y_MES.source}|${MES_Y_DIA.source}|\\d{1,2}\\b(?!${HORA}|[:.,/]\\d|\\s*(?:-|–|a|to)\\s*\\d))?[\\s,:;·.–-]*`,
);
/** "Vie 8 de enero 3 pm podólogo" → "3 pm podólogo": para mostrarlo al lado del día. */
export const sinDiaDelante = (texto) => {
  const o = texto.normalize('NFC');
  const n = DIA_DELANTE.exec(plano(o))?.[0].length ?? 0;
  return n && /\p{L}/u.test(o.slice(0, n)) ? o.slice(n).trim() : o;
};

const SEMANA = {
  es: 'lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo',
  en: 'monday|tuesday|wednesday|thursday|friday|saturday|sunday',
};
const RELATIVOS = [
  [
    new RegExp(
      `(?<!\\b(?:la|esta|cada|una|buena)\\s)\\b(de\\s+)?(pasado\\s+mañana|mañana|hoy(?:\\s+mismo)?)\\b(?:,?\\s+(?:el\\s+)?(${SEMANA.es})\\b(\\s+\\d{1,2}\\b)?)?`,
      'gi',
    ),
    'es',
  ],
  [
    new RegExp(
      `\\b()((?:the\\s+)?day\\s+after\\s+tomorrow|tomorrow|today)\\b(?!'s|’s)(?:,?\\s+(${SEMANA.en})\\b(\\s+(?:\\d{1,2}|${MESES.map((m) => m.at(-1).slice(0, 3)).join('|')})[a-z]*\\b)?)?`,
      'gi',
    ),
    'en',
  ],
];
/** "jueves 24", "viernes 1 de enero" si es de otro mes, o "Thursday, Dec 24". */
const nombrar = (d, hoy, idioma, palabra = d.toLocaleDateString(idioma, { weekday: 'long' })) =>
  idioma === 'en'
    ? `${palabra}, ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
    : `${palabra} ${d.getDate()}${d.getMonth() === hoy.getMonth() ? '' : ` de ${d.toLocaleDateString('es', { month: 'long' })}`}`;

/**
 * "Llevar el Excel mañana", leído el jueves, ya no es mañana; y "el miércoles" puede ser este o el otro. Se guarda con su día:
 * "Llevar el Excel el jueves 24". Así la persona lo ve y lo corrige si no era.
 */
export function fijarDia(texto, ahora = new Date()) {
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const conDia = (t, x, idioma, hora = '') =>
    `${t.slice(0, x.desde)}${idioma === 'es' ? (x.desde ? 'el ' : 'El ') : ''}${nombrar(x.d, hoy, idioma)}${hora}${t.slice(x.hasta)}`;
  let dicho = texto.normalize('NFC');
  const rato = enUnRato(plano(dicho), ahora);
  if (rato) {
    const [h, m] = [rato.d.getHours(), dos(rato.d.getMinutes())];
    dicho = conDia(
      dicho,
      rato,
      rato.idioma,
      rato.idioma === 'es'
        ? ` a la${h % 12 === 1 ? '' : 's'} ${h % 12 || 12}:${m} ${h < 12 ? 'a' : 'p'}. m.`
        : ` at ${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`,
    ).replace(/ m\.\.$/, ' m.');
  }
  const semanas = enOcho(plano(dicho), hoy);
  if (semanas) dicho = conDia(dicho, semanas, 'es');
  const delMes = enElMes(dicho, hoy);
  if (delMes && !delMes.siempre) {
    // "la reunión del primer viernes de febrero" → "la reunión del viernes 5 de febrero"
    const antes = dicho.slice(0, delMes.desde);
    dicho =
      delMes.idioma === 'es' && /(?:^|\s)(?:del|al)\s+$/i.test(antes)
        ? `${antes}${nombrar(delMes.d, hoy, 'es')}${dicho.slice(delMes.hasta)}`
        : conDia(dicho, delMes, delMes.idioma);
  }
  let n = RELATIVOS.reduce(
    (t, [forma, idioma]) =>
      t.replace(forma, (todo, de, que, semana, sigue, donde) => {
        const d = masDias(hoy, /^pasado|after/i.test(que) ? 2 : /^hoy|today/i.test(que) ? 0 : 1);
        if (semana && plano(semana) !== plano(d.toLocaleDateString(idioma, { weekday: 'long' }))) return todo; // "mañana viernes", y mañana es jueves: no se adivina
        const dia = sigue ? `${semana}${sigue}` : nombrar(d, hoy, idioma);
        if (idioma === 'en') return dia;
        return de ? `del ${dia}` : `${donde === 0 && /^[A-ZÁÉÍÓÚ]/.test(todo) ? 'El' : 'el'} ${dia}`;
      }),
    dicho,
  );
  const luego = conMes(plano(n), hoy) === null && !diasDichos(n, hoy).length && enUnosDias(plano(n), hoy);
  if (luego) n = conDia(n, luego, luego.idioma);
  for (const { desde, hasta, palabra, d, conNumero } of diasDichos(n, hoy).reverse()) {
    if (conNumero || /\b(?:hoy|mañana|today|tomorrow)[\s,]+$/i.test(n.slice(0, desde))) continue;
    const sigue = n.slice(hasta);
    n = `${n.slice(0, desde)}${nombrar(d, hoy, DIAS.some((x) => x.indexOf(plano(palabra)) === x.length - 1) ? 'en' : 'es', palabra)}${/^\s+\d/.test(sigue) ? ',' : ''}${sigue}`;
  }
  return n;
}

const AL_FINAL = new RegExp(
  `,?\\s+\\(?(?:(?:para|on)\\s+)?(?:(?:el|este|this)\\s+)?(?:(?:hoy|mañana|today|tomorrow)(?:,?\\s+(?:el\\s+)?(?:${SEMANA.es}|${SEMANA.en}))?|${SEMANA.es}|${SEMANA.en})(?:,?\\s+(?:(?:${CORTOS.join('|')})[a-z]*\\.?\\s+)?\\d{1,2}(?!\\d|${HORA})(?:,\\s+20\\d{2}(?!\\d))?)?(?:\\s+de\\s+(?:${MESES.map((m) => m[0]).join('|')})(?:\\s+del?\\s+20\\d{2}(?!\\d))?)?(,?\\s+(?:(?:a\\s+las?|at)\\s+[\\d:]+(?:\\s*[ap]\\.?\\s?m\\.?)?|\\d{1,2}(?::\\d{2})?\\s*[ap]\\.?\\s?m\\.?|\\d{1,2}:\\d{2}))?\\)?[.\\s]*$`,
  'iu',
);
/** "Llevar el Excel, el jueves 24" → "Llevar el Excel", para mostrar el día aparte. Solo si el día va al final y dice cuándo es. */
export function sinElDia(texto) {
  const m = AL_FINAL.exec(texto);
  const antes =
    m &&
    texto
      .slice(0, m.index)
      .replace(/[,;:]\s*(?:(?:que|se)\s+)*(?:vence|due)$/iu, '')
      .replace(/\s*[:,;–—-]+$/, ''); // "…, vence el viernes 15": sin el día, esa palabra queda colgando
  if (
    !m ||
    !m.index ||
    /(?<!\p{L})(?:antes|before|desde|hasta|since|until|del?|cada|los|las?|esta|est[ea]|pr[oó]xim[oa]|siguiente|por|every|last|next|coming|by|due|from|pasado|y|e|o|and|or|al?|to|primero?|segundo|tercero?|cuarto|[uú]ltimo|first|second|third|fourth|other|dos)$/iu.test(
      antes,
    )
  )
    return texto;
  if (m[0].includes('(') !== m[0].includes(')')) return texto;
  return `${antes}${m[1] ? `,${m[1].replace(/^,/, '')}` : ''}`;
}

const FIJOS = {
  '1-1': 'Año Nuevo',
  '5-1': 'Día del Trabajo',
  '7-20': 'Independencia',
  '8-7': 'Batalla de Boyacá',
  '12-8': 'Inmaculada Concepción',
  '12-25': 'Navidad',
};
const AL_LUNES = [
  [1, 6, 'Reyes Magos'],
  [3, 19, 'San José'],
  [6, 29, 'San Pedro y San Pablo'],
  [7, 9, 'Virgen de Chiquinquirá', 2027],
  [8, 15, 'Asunción de la Virgen'],
  [10, 12, 'Día de la Diversidad'],
  [11, 1, 'Todos los Santos'],
  [11, 11, 'Independencia de Cartagena'],
];
const DE_PASCUA = [
  [-3, 'Jueves Santo'],
  [-2, 'Viernes Santo'],
  [43, 'Ascensión'],
  [64, 'Corpus Christi'],
  [71, 'Sagrado Corazón'],
];
/** El nombre del festivo de Colombia que cae ese día, o ''. Solo si el computador está allá. */
export function festivo(d, zona = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  if (zona !== 'America/Bogota') return '';
  const a = d.getFullYear();
  const es = (x) => enIso(x) === enIso(d);
  const g = a % 19; // la Pascua, con la cuenta de Gauss para el calendario de hoy (vale de 1900 a 2099)
  const luna = (19 * g + 24) % 30;
  const dom = (2 * (a % 4) + 4 * (a % 7) + 6 * luna + 5) % 7;
  const pascua = new Date(
    a,
    2,
    22 + luna + dom - ((luna === 29 && dom === 6) || (luna === 28 && dom === 6 && g > 10) ? 7 : 0),
  );
  return (
    FIJOS[`${d.getMonth() + 1}-${d.getDate()}`] ??
    AL_LUNES.find(([m, n, , desde = 0]) => {
      const x = new Date(a, m - 1, n);
      return a >= desde && es(masDias(x, (8 - x.getDay()) % 7));
    })?.[2] ??
    DE_PASCUA.find(([n]) => es(masDias(pascua, n)))?.[1] ??
    ''
  );
}
