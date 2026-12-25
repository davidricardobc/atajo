// Calcula las fórmulas que la gente usa en su Excel (sumas, porcentajes, SI, CONTAR.SI, SUMAR.SI, BUSCARV, otras hojas), para que un
// Excel recién hecho o recién corregido muestre el resultado también en el celular o en la vista previa de WhatsApp, que no calculan
// nada. Lo que no conoce no lo inventa: devuelve null, y lo calcula Excel al abrir.

/** Lo que en Excel sale como #¡DIV/0! o #¡VALOR!: eso sí lo atrapa un SI.ERROR; lo que aquí no se conoce, no. */
class DeExcel extends Error {}
const mal = (por) => {
  throw new DeExcel(por);
};
const noSe = (por) => {
  throw new Error(por);
};

const DIA = 864e5;
const PIEZA = new RegExp(
  [
    '\\s*(?:(?<numero>\\d+(?:\\.\\d*)?(?:E[-+]?\\d+)?)',
    '"(?<texto>(?:[^"]|"")*)"',
    "(?:(?<hoja>'(?:[^']|'')+'|[\\p{L}_][\\p{L}\\p{N}_.]*)!)?(?:\\$?(?<c1>[A-Z]{1,3})\\$?(?<f1>\\d+)(?::\\$?(?<c2>[A-Z]{1,3})\\$?(?<f2>\\d+))?|\\$?(?<e1>[A-Z]{1,3}):\\$?(?<e2>[A-Z]{1,3}))(?![\\p{L}\\p{N}_(.!])",
    '(?<logico>TRUE|FALSE)(?:\\(\\))?(?![\\p{L}\\p{N}_(.!])',
    '(?<funcion>[A-Z][A-Z0-9.]*)\\(',
    '(?<signo><>|<=|>=|[-+*/^(),=<>&%]))',
  ].join('|'),
  'uy',
);
const columna = (l) => [...l].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const sinComillas = (hoja) => (hoja.startsWith("'") ? hoja.slice(1, -1).replace(/''/g, "'") : hoja);

// Un valor es un número, un texto, verdadero o falso, o null si la casilla está vacía. Un rango es { v: [valores], ancho }
const uno = (x) => (x && typeof x === 'object' ? (x.v.length === 1 ? x.v[0] : noSe('un rango suelto')) : x);
/** «18:00» o «6:00 pm», como la guarda Excel: una parte del día. null si no es una hora. */
export function parteDelDia(t) {
  const [, h, min = '00', s = '00', marca] =
    /^\s*(\d{1,2})(?::([0-5]\d)(?::([0-5]\d))?)?\s*(?:([ap])\.?\s?m\.?)?\s*$/i.exec(t) ?? [];
  if (h === undefined || (!marca && !/:/.test(t)) || Number(h) > (marca ? 12 : 23)) return null;
  return (
    (((marca ? Number(h) % 12 : Number(h)) + (/p/i.test(marca ?? '') ? 12 : 0)) * 3600 + Number(min) * 60 + Number(s)) /
    86400
  );
}
const cifra = (x) => {
  const v = uno(x);
  return typeof v === 'number'
    ? v
    : v === null
      ? 0
      : typeof v === 'boolean'
        ? Number(v)
        : v.trim() && Number.isFinite(Number(v))
          ? Number(v)
          : (parteDelDia(v) ?? mal('un texto no se suma'));
};
const segundos = (x) => ((Math.round(cifra(x) * 86400) % 86400) + 86400) % 86400;
const cierto = (x) => {
  const v = uno(x);
  return typeof v === 'string' ? mal('un texto no es sí ni no') : !!v;
};
const letrero = (x) => {
  const v = uno(x);
  return v === null ? '' : v === true ? 'TRUE' : v === false ? 'FALSE' : String(v);
};
/** Las cifras de los argumentos: de un rango salta los textos y lo vacío; lo que va suelto tiene que ser cifra. */
const cifras = (a) =>
  a.flatMap((x) => (x && typeof x === 'object' ? x.v.filter((v) => typeof v === 'number') : [cifra(x)]));
const orden = (v) => ({ number: 0, string: 1, boolean: 2 })[typeof v];
function comparar(x, y) {
  let [a, b] = [uno(x), uno(y)];
  a ??= b === null || typeof b === 'number' ? 0 : typeof b === 'string' ? '' : false;
  b ??= typeof a === 'number' ? 0 : typeof a === 'string' ? '' : false;
  if (orden(a) !== orden(b)) return orden(a) - orden(b);
  if (typeof a === 'string') [a, b] = [a.toLowerCase(), b.toLowerCase()];
  return a < b ? -1 : a > b ? 1 : 0;
}
const COMPARA = {
  '=': (n) => n === 0,
  '<>': (n) => n !== 0,
  '<': (n) => n < 0,
  '>': (n) => n > 0,
  '<=': (n) => n <= 0,
  '>=': (n) => n >= 0,
};
/** El criterio de un CONTAR.SI: "debe", ">100", "<>pagado", "ana*". */
function cumple(x) {
  const c = uno(x);
  const [, op = '=', resto] = typeof c === 'string' ? /^(<>|<=|>=|=|<|>)?([\s\S]*)$/.exec(c) : [null, '=', c];
  const busca = typeof resto === 'string' && resto.trim() && Number.isFinite(Number(resto)) ? Number(resto) : resto;
  if (typeof busca === 'string' && /^(?:=|<>)$/.test(op)) {
    const patron = new RegExp(
      `^${busca.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/~([*?~])|([*?])/g, (_, literal, comodin) => (literal ? `\\${literal}` : comodin === '*' ? '[\\s\\S]*' : '[\\s\\S]'))}$`,
      'iu',
    );
    const si = (v) => (busca === '' ? v === null || v === '' : typeof v === 'string' && patron.test(v));
    return op === '=' ? si : (v) => !si(v);
  }
  return (v) => (typeof v === typeof busca ? COMPARA[op](comparar(v, busca)) : op === '<>');
}
/** Las posiciones que cumplen todos los pares (rango, criterio). */
function cuales(pares) {
  const pruebas = [];
  for (let i = 0; i < pares.length; i += 2) pruebas.push([pares[i].v ?? noSe('no es un rango'), cumple(pares[i + 1])]);
  return pruebas[0][0].map((_, i) => i).filter((i) => pruebas.every(([v, pasa]) => pasa(v[i] ?? null)));
}
const sumar = (l) => l.reduce((s, x) => s + x, 0);
const promedio = (l) => (l.length ? sumar(l) / l.length : mal('sin nada que promediar'));
/** Redondea como Excel: 1,005 sube a 1,01, aunque en binario sea un pelo menos. */
const redondear =
  (como) =>
  ([x, n = 0]) => {
    const [v, p] = [cifra(x), 10 ** cifra(n)];
    return (Math.sign(v) * como(Number((Math.abs(v) * p).toPrecision(15)))) / p;
  };
/** ¿Es justo lo que se busca? Un texto con comodines (ana*) se lo deja a Excel. */
function igualA(x) {
  const busca = uno(x);
  if (typeof busca === 'string' && /[*?~]/.test(busca)) noSe('un comodín');
  return (v) => v !== null && comparar(v, busca) === 0;
}
const rango = (x) => (x && typeof x === 'object' ? x : noSe('no es un rango'));
const deLinea = (x) => (rango(x).ancho === 1 || x.v.length === x.ancho ? x.v : noSe('tiene más de una columna'));
const lasQueCumplen = ([s, ...a]) =>
  cuales(a)
    .map((i) => s.v[i])
    .filter((v) => typeof v === 'number');
/** El k de menor a mayor; o de mayor a menor, con el orden al revés. */
const elNumero =
  (alReves) =>
  ([r, k]) =>
    cifras([r]).sort((x, y) => (alReves ? y - x : x - y))[cifra(k) - 1] ?? mal('no hay tantos');
/** El mismo día, meses antes o después. El 31 de enero más un mes es el último de febrero. */
function mesesDespues(x, n, hoja, alFinal) {
  const d = new Date(Math.round((Math.floor(cifra(x)) - 25569 + hoja.corre) * DIA));
  const [a, m] = [d.getUTCFullYear(), d.getUTCMonth() + Math.trunc(cifra(n))];
  const ultimo = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
  return Date.UTC(a, m, alFinal ? ultimo : Math.min(d.getUTCDate(), ultimo)) / DIA + 25569 - hoja.corre;
}
const deFecha =
  (que) =>
  ([x], hoja) =>
    new Date(Math.round((cifra(x) - 25569 + hoja.corre) * DIA))[que]();

// Días hábiles. Un día es 0 si es domingo y 6 si es sábado
const queDiaEs = (n, hoja) => (((n + hoja.corre + 6) % 7) + 7) % 7;
/** Los días que se descansa: sábado y domingo, o los del código de Excel: 11 es solo el domingo, "0000011" va desde el lunes. */
function descanso(x) {
  const v = x === undefined ? 1 : (uno(x) ?? 1);
  if (typeof v === 'string' && /^[01]{7}$/.test(v))
    return new Set([...v].flatMap((s, i) => (s === '1' ? [(i + 1) % 7] : [])));
  if (v >= 1 && v <= 7) return new Set([(Math.trunc(v) + 5) % 7, (Math.trunc(v) + 6) % 7]);
  return v >= 11 && v <= 17 ? new Set([Math.trunc(v) - 11]) : mal('no es un fin de semana');
}
/** Los festivos que trae la fórmula. Si no trae, los que diga la hoja: los de su país no están en el Excel. */
/** Los festivos: un rango o, como los escribe cualquiera aunque Excel no lo acepte, una fecha tras otra. */
const libres = (l, hoja) => [
  ...new Set((l.length ? cifras(l.filter((x) => x !== null)) : (hoja.festivos ?? [])).map(Math.trunc)),
];
/** Los días hábiles entre dos fechas, contando las dos. Al revés, da negativo. */
function habiles(desde, hasta, no, fiestas, hoja) {
  const [a, b] = [Math.trunc(cifra(desde)), Math.trunc(cifra(hasta))];
  const [x, y] = a <= b ? [a, b] : [b, a];
  const semanas = Math.floor((y - x + 1) / 7);
  let n = semanas * (7 - no.size) - fiestas.filter((f) => f >= x && f <= y && !no.has(queDiaEs(f, hoja))).length;
  for (let d = x + semanas * 7; d <= y; d++) if (!no.has(queDiaEs(d, hoja))) n++;
  return a <= b ? n : -n;
}
/** El día en que se cumplen tantos hábiles, sin contar el primero. */
function trasHabiles(desde, cuantos, no, fiestas, hoja) {
  let [d, faltan] = [Math.trunc(cifra(desde)), Math.trunc(cifra(cuantos))];
  if (Math.abs(faltan) > 20_000) noSe('tantos días');
  if (no.size === 7) mal('sin días hábiles');
  const [paso, no2] = [Math.sign(faltan), new Set(fiestas)];
  while (faltan) {
    d += paso;
    if (!no.has(queDiaEs(d, hoja)) && !no2.has(d)) faltan -= paso;
  }
  return d < 0 ? mal('antes de 1900') : d;
}
/** Años, meses o días cumplidos entre dos fechas: la edad, la antigüedad. */
function cumplidos([desde, hasta, como], hoja) {
  const [a, b] = [Math.trunc(cifra(desde)), Math.trunc(cifra(hasta))];
  if (a > b) mal('al revés');
  const [p, q] = [a, b].map((n) => new Date((n - 25569 + hoja.corre) * DIA));
  const meses =
    (q.getUTCFullYear() - p.getUTCFullYear()) * 12 +
    q.getUTCMonth() -
    p.getUTCMonth() -
    (q.getUTCDate() < p.getUTCDate() ? 1 : 0);
  return (
    { d: b - a, m: meses, y: Math.floor(meses / 12), ym: meses % 12 }[letrero(como).toLowerCase()] ??
    noSe('otra forma de contar')
  );
}

const FUNCIONES = {
  SUM: (a) => sumar(cifras(a)),
  AVERAGE: (a) => promedio(cifras(a)),
  COUNT: (a) =>
    cifras(a.filter((x) => x && typeof x === 'object')).length + a.filter((x) => typeof x === 'number').length,
  COUNTA: (a) => a.flatMap((x) => (x && typeof x === 'object' ? x.v : [x])).filter((v) => v !== null).length,
  COUNTBLANK: ([x]) => x.v.filter((v) => v === null || v === '').length,
  MIN: (a) => cifras(a).reduce((m, x) => (m === null || x < m ? x : m), null) ?? 0,
  MAX: (a) => cifras(a).reduce((m, x) => (m === null || x > m ? x : m), null) ?? 0,
  ABS: ([x]) => Math.abs(cifra(x)),
  INT: ([x]) => Math.floor(cifra(x)),
  MOD: ([x, y]) => (cifra(y) ? cifra(x) - cifra(y) * Math.floor(cifra(x) / cifra(y)) : mal('entre cero')),
  ROUND: redondear(Math.round),
  ROUNDUP: redondear(Math.ceil),
  ROUNDDOWN: redondear(Math.floor),
  PRODUCT: (a) => cifras(a).reduce((s, x) => s * x, 1),
  AND: (a) => a.every(cierto),
  OR: (a) => a.some(cierto),
  NOT: ([x]) => !cierto(x),
  ISBLANK: ([x]) => uno(x) === null,
  SUMIF: ([r, c, s = r]) =>
    sumar(
      cuales([r, c])
        .map((i) => s.v[i])
        .filter((v) => typeof v === 'number'),
    ),
  COUNTIF: (a) => cuales(a).length,
  COUNTIFS: (a) => cuales(a).length,
  AVERAGEIF: ([r, c, s = r]) =>
    promedio(
      cuales([r, c])
        .map((i) => s.v[i])
        .filter((v) => typeof v === 'number'),
    ),
  SUMIFS: ([s, ...a]) =>
    sumar(
      cuales(a)
        .map((i) => s.v[i])
        .filter((v) => typeof v === 'number'),
    ),
  SUMPRODUCT: (a) => sumar(a[0].v.map((_, i) => a.reduce((p, x) => p * (typeof x.v[i] === 'number' ? x.v[i] : 0), 1))),
  VLOOKUP: ([que, tabla, cual, cerca = true]) => {
    if (cierto(cerca)) noSe('buscar el más cercano');
    const es = igualA(que);
    for (let i = 0; i < tabla.v.length; i += tabla.ancho)
      if (es(tabla.v[i])) return tabla.v[i + cifra(cual) - 1] ?? null;
    return mal('no está');
  },
  MATCH: ([que, r, como = 1]) =>
    cifra(como) === 0 ? deLinea(r).findIndex(igualA(que)) + 1 || mal('no está') : noSe('buscar el más cercano'),
  INDEX: ([r, f, c]) => {
    const alto = rango(r).v.length / r.ancho;
    const [j, k] = c === undefined && alto === 1 ? [1, cifra(f)] : [cifra(f), c === undefined ? 1 : cifra(c)];
    if (!j || !k || (c === undefined && alto > 1 && r.ancho > 1)) noSe('una fila o una columna completa');
    return j < 0 || k < 0 || j > alto || k > r.ancho ? mal('se sale') : r.v[(j - 1) * r.ancho + k - 1];
  },
  XLOOKUP: ([que, donde, sale, siNo, como = 0, sentido = 1]) => {
    if (cifra(como) !== 0 || cifra(sentido) !== 1) noSe('buscar de otra forma');
    const i = deLinea(donde).findIndex((v) => (uno(que) === null ? v === null : v !== null && comparar(v, que) === 0));
    return i < 0 ? (siNo ?? mal('no está')) : deLinea(sale)[i];
  },
  MINIFS: (a) => lasQueCumplen(a).reduce((m, x) => (m === null || x < m ? x : m), null) ?? 0,
  MAXIFS: (a) => lasQueCumplen(a).reduce((m, x) => (m === null || x > m ? x : m), null) ?? 0,
  AVERAGEIFS: (a) => promedio(lasQueCumplen(a)),
  LARGE: elNumero(true),
  SMALL: elNumero(false),
  MEDIAN: (a) => {
    const l = cifras(a).sort((x, y) => x - y);
    const m = l.length >> 1;
    return !l.length ? mal('sin cifras') : l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2;
  },
  ROWS: ([r]) => (rango(r).entera ? noSe('la columna completa') : r.v.length / r.ancho),
  COLUMNS: ([r]) => rango(r).ancho,
  // La cuota de un préstamo: tasa de cada mes, cuántos meses, cuánto prestaron
  PMT: ([tasa, n, debe, queda = 0, alInicio = 0]) => {
    const [r, m, d, q] = [cifra(tasa), cifra(n), cifra(debe), cifra(queda)];
    if (!m) mal('sin cuotas');
    const crece = (1 + r) ** m;
    return r ? (-(d * crece + q) * r) / ((crece - 1) * (cifra(alInicio) ? 1 + r : 1)) : -(d + q) / m;
  },
  CONCATENATE: (a) => a.map(letrero).join(''),
  CONCAT: (a) =>
    a
      .flatMap((x) => (x && typeof x === 'object' ? x.v : [x]))
      .map(letrero)
      .join(''),
  TRIM: ([x]) => letrero(x).trim().replace(/ +/g, ' '),
  UPPER: ([x]) => letrero(x).toUpperCase(),
  LOWER: ([x]) => letrero(x).toLowerCase(),
  LEN: ([x]) => letrero(x).length,
  LEFT: ([x, n = 1]) => letrero(x).slice(0, cifra(n)),
  RIGHT: ([x, n = 1]) => (cifra(n) ? letrero(x).slice(-cifra(n)) : ''),
  MID: ([x, en, n]) =>
    cifra(en) < 1 || cifra(n) < 0 ? mal('desde dónde') : letrero(x).slice(cifra(en) - 1, cifra(en) - 1 + cifra(n)),
  DATE: ([a, m, d], hoja) => Date.UTC(cifra(a), cifra(m) - 1, cifra(d)) / DIA + 25569 - hoja.corre,
  YEAR: deFecha('getUTCFullYear'),
  DAY: deFecha('getUTCDate'),
  MONTH: (a, hoja) => deFecha('getUTCMonth')(a, hoja) + 1,
  DAYS: ([hasta, desde]) => Math.trunc(cifra(hasta)) - Math.trunc(cifra(desde)),
  EDATE: ([x, n], hoja) => mesesDespues(x, n, hoja, false),
  EOMONTH: ([x, n], hoja) => mesesDespues(x, n, hoja, true),
  WEEKDAY: ([x, como = 1], hoja) => {
    const d = (Math.floor(cifra(x)) + hoja.corre + 6) % 7;
    return { 1: d + 1, 2: ((d + 6) % 7) + 1, 3: (d + 6) % 7 }[cifra(como)] ?? noSe('otra forma de contar los días');
  },
  // El total que pone Excel al final de una tabla. No suma otros subtotales; con filas escondidas por un filtro, que lo diga Excel
  SUBTOTAL: ([cual, ...rangos], hoja) =>
    (
      FUNCIONES[[0, 'AVERAGE', 'COUNT', 'COUNTA', 'MAX', 'MIN', 'PRODUCT', 0, 0, 'SUM'][cifra(cual) % 100]] ??
      noSe('no la conozco')
    )(
      rangos.map((r) => ({
        ...r,
        v: r.v.filter((_, i) => !hoja.salta?.(r.k + (i % r.ancho), r.j + Math.floor(i / r.ancho), r.otra)),
      })),
      hoja,
    ),
  NETWORKDAYS: ([a, b, ...f], hoja) => habiles(a, b, descanso(), libres(f, hoja), hoja),
  WORKDAY: ([a, n, ...f], hoja) => trasHabiles(a, n, descanso(), libres(f, hoja), hoja),
  'NETWORKDAYS.INTL': ([a, b, no, ...f], hoja) => habiles(a, b, descanso(no), libres(f, hoja), hoja),
  'WORKDAY.INTL': ([a, n, no, ...f], hoja) => trasHabiles(a, n, descanso(no), libres(f, hoja), hoja),
  DATEDIF: cumplidos,
  TIME: ([h, m = 0, s = 0]) => {
    const t = Math.trunc(cifra(h)) * 3600 + Math.trunc(cifra(m)) * 60 + Math.trunc(cifra(s));
    return t < 0 ? mal('antes de medianoche') : (t % 86400) / 86400;
  },
  HOUR: ([x]) => Math.floor(segundos(x) / 3600),
  MINUTE: ([x]) => Math.floor(segundos(x) / 60) % 60,
  SECOND: ([x]) => segundos(x) % 60,
  TODAY: (_, hoja) => {
    const h = new Date();
    return Date.UTC(h.getFullYear(), h.getMonth(), h.getDate()) / DIA + 25569 - hoja.corre;
  },
};
/** Las que no miran todo lo que traen: =SI(B2=0;"";C2/B2) no divide entre cero. */
const PEREZOSAS = {
  IF: ([si, a = () => true, b = () => false]) => (cierto(si()) ? a() : b()),
  IFERROR: ([a, b]) => {
    try {
      const v = a();
      return typeof v === 'number' && !Number.isFinite(v) ? b() : v;
    } catch (e) {
      if (e instanceof DeExcel) return b();
      throw e;
    }
  },
  IFS: (a) => {
    for (let i = 0; i + 1 < a.length; i += 2) if (cierto(a[i]())) return a[i + 1]();
    return mal('ninguna');
  },
};

/**
 * El valor de una fórmula ya en inglés (IF(B2>0,B2*1.19,"")): un número, un texto, true o false; o null si trae algo que no se conoce.
 * hoja: { valor(columna, fila, otraHoja), alto(otraHoja), salta(columna, fila, otraHoja), corre }. valor devuelve null si está vacía y
 * falla si no se sabe; salta dice qué no cuenta un SUBTOTAL; `corre`, los días que se corren las fechas de un libro de Mac viejo.
 */
export function calcular(formula, hoja) {
  const lugar = hoja.corre === undefined ? { corre: 0, ...hoja } : hoja;
  const piezas = [];
  PIEZA.lastIndex = 0;
  const f = formula.trim();
  while (PIEZA.lastIndex < f.length) {
    const m = PIEZA.exec(f);
    if (!m) return null;
    piezas.push(m.groups);
  }
  let i = 0;
  const signo = () => piezas[i]?.signo;
  const pide = (s) => {
    if (signo() !== s) noSe('incompleta');
    i++;
  };
  const rango = (p) => () => {
    const otra = p.hoja && sinComillas(p.hoja);
    const [a, b] = p.e1 ? [0, lugar.alto(otra) - 1] : [p.f1 - 1, (p.f2 ?? p.f1) - 1];
    const [x, y] = p.e1 ? [columna(p.e1), columna(p.e2)] : [columna(p.c1), columna(p.c2 ?? p.c1)];
    const v = [];
    for (let j = a; j <= b; j++) for (let k = x; k <= y; k++) v.push(lugar.valor(k, j, otra));
    return p.c2 || p.e1 ? { v, ancho: y - x + 1, k: x, j: a, otra, entera: !!p.e1 } : v[0];
  };
  // Primero se entiende completa y después se calcula: así un SI no pasa por el lado que no toca
  const factor = () => {
    const p = piezas[i++];
    if (!p) return noSe('incompleta');
    let v;
    if (p.numero !== undefined) v = () => Number(p.numero);
    else if (p.texto !== undefined) v = () => p.texto.replace(/""/g, '"');
    else if (p.logico) v = () => p.logico === 'TRUE';
    else if (p.c1 || p.e1) v = rango(p);
    else if (p.funcion) {
      const nombre = p.funcion.replace(/^_XLFN\./, '');
      const [hacer, a] = [PEREZOSAS[nombre], []];
      if (!hacer && !FUNCIONES[nombre]) noSe('no la conozco');
      while (signo() !== ')') {
        a.push(signo() === ',' ? () => null : todo());
        if (signo() === ',') {
          i++;
          if (signo() === ')') a.push(() => null);
        } else if (signo() !== ')') noSe('incompleta');
      }
      i++;
      v = hacer
        ? () => hacer(a)
        : () =>
            FUNCIONES[nombre](
              a.map((x) => x()),
              lugar,
            );
    } else if (p.signo === '-') {
      const x = factor();
      return () => -cifra(x());
    } else if (p.signo === '+') return factor();
    else if (p.signo === '(') {
      v = todo();
      pide(')');
    } else noSe('no entiendo');
    while (signo() === '%') {
      i++;
      const x = v;
      v = () => cifra(x()) / 100;
    }
    return v;
  };
  const escalon = (abajo, cuales2, hacer) => () => {
    let v = abajo();
    while (cuales2.includes(signo())) {
      const s = piezas[i++].signo;
      const [a, b] = [v, abajo()];
      v = () => hacer[s](a(), b());
    }
    return v;
  };
  const potencia = escalon(factor, ['^'], { '^': (a, b) => cifra(a) ** cifra(b) });
  const producto = escalon(potencia, ['*', '/'], {
    '*': (a, b) => cifra(a) * cifra(b),
    '/': (a, b) => (cifra(b) ? cifra(a) / cifra(b) : mal('entre cero')),
  });
  const suma = escalon(producto, ['+', '-'], {
    '+': (a, b) => cifra(a) + cifra(b),
    '-': (a, b) => cifra(a) - cifra(b),
  });
  const union = escalon(suma, ['&'], { '&': (a, b) => letrero(a) + letrero(b) });
  const todo = escalon(
    union,
    Object.keys(COMPARA),
    Object.fromEntries(Object.entries(COMPARA).map(([s, pasa]) => [s, (a, b) => pasa(comparar(a, b))])),
  );
  try {
    const v = todo();
    if (i !== piezas.length) return null;
    const x = uno(v()) ?? 0; // =B2 con B2 vacía da cero, como en Excel
    return typeof x !== 'number' ? x : Number.isFinite(x) ? Number(x.toPrecision(15)) : null;
  } catch {
    return null;
  }
}

/** Una hoja de textos, como la escribe el kit, para calcular() encima: leer(texto, columna) → { v } si es una cifra; enIngles(texto) → su fórmula. */
export function deTextos(filas, enIngles, leer) {
  const vistas = new Set();
  const listas = new Map();
  const hoja = {
    alto: () => filas.length,
    salta: (k, j) => /^=.*SUBTOTAL/i.test(String(filas[j]?.[k] ?? '')),
    valor(k, j, otra) {
      if (otra !== undefined) noSe('otra hoja');
      const t = String(filas[j]?.[k] ?? '');
      if (!t) return null;
      if (!t.startsWith('=')) return leer(t, k)?.v ?? t;
      const aqui = `${k},${j}`;
      if (!listas.has(aqui)) {
        if (vistas.has(aqui)) noSe('una fórmula que depende de sí misma');
        vistas.add(aqui);
        listas.set(aqui, calcular(enIngles(t), hoja));
        vistas.delete(aqui);
      }
      return listas.get(aqui) ?? noSe('no sé');
    },
  };
  return hoja;
}
