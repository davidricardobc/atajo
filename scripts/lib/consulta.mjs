// Lo que se le pide a la tabla de una persona sin tocarla: una columna que no está (los días, la ganancia, la comisión), en otro
// orden, con otras columnas, o puesta de una vez en el borrador de un documento.
//
// - --calcula 'Días=NETWORKDAYS([Recibido],[Listo])-1' se escribe como en Excel, con cada columna entre corchetes: [Listo] es la
//   casilla de esa fila; SUM([Valor]) o COUNTIF([Cliente],[@Cliente]), la columna entera.
// - Lo que sale sirve para filtrar, ordenar, sumar y agrupar. Una fecha que falta no es el año 1900: esa fila queda sin dato, y se dice.
// - Una lista de cien nombres no se vuelve a escribir: --en la deja en el borrador, y si se repite, la cambia por la nueva.

import fs from 'node:fs';
import path from 'node:path';
import { escribirSiCambio, leerParaEscribir, plano } from './comun.mjs';
import { columnaDe } from './corregir.mjs';
import { deIso, enIso, festivo, masDias } from './fechas.mjs';
import { calcular, parteDelDia } from './formulas.mjs';
import { di } from './idiomas.mjs';
import { conTitulos, leerHojas } from './leer-doc.mjs';
import { esCodigo, esTotal, lector } from './numeros.mjs';
import { region } from './region.mjs';
import { deQueSon } from './renglon.mjs';
import { cuentasDe, letras } from './xlsx-libro.mjs';
import { formula } from './xlsx.mjs';

const EL_1900 = 25569; // el 1 de enero de 1970, contado como lo cuenta Excel
const aNumero = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5 + EL_1900;
const deNumero = (n) => new Date(Math.round((n - EL_1900) * 864e5)).toISOString().slice(0, 10);

/** En qué puesto llevan el criterio las que miran una columna entera: ese es el de la fila. */
const CRITERIO = {
  COUNTIF: [1],
  SUMIF: [1],
  AVERAGEIF: [1],
  COUNTIFS: [1, 3, 5, 7],
  SUMIFS: [2, 4, 6, 8],
  AVERAGEIFS: [2, 4, 6, 8],
  MINIFS: [2, 4, 6, 8],
  MAXIFS: [2, 4, 6, 8],
  LARGE: [1],
  SMALL: [1],
  MATCH: [0],
  SUMPRODUCT: [],
  COUNTBLANK: [],
};
const ENTERA_SI_VA_SOLA = /^(?:SUM|AVERAGE|MAX|MIN|COUNT|COUNTA|MEDIAN|PRODUCT)$/;
const COLUMNA = /\[(@?)\[?([^[\]]+)\]?\]/g;
const LIBRE = 0xe000; // letras que nadie usa: guardan el puesto de cada [columna] mientras se traduce la fórmula

/** ¿Esa [columna] es la entera o la casilla de la fila? Lo dice la función en la que va, como en Excel. */
function esEntera(f, i) {
  const [antes, despues] = [f.slice(0, i).trimEnd(), f.slice(i + 1).trimStart()];
  if (!/[(,]$/.test(antes) || !/^[),]/.test(despues)) return false; // [A]+[B] dentro de un SUM es de la fila
  let [hondo, puesto] = [0, 0];
  for (let j = antes.length - 1; j >= 0; j--) {
    if (antes[j] === ')') hondo++;
    else if (antes[j] === ',' && !hondo) puesto++;
    else if (antes[j] === '(' && hondo-- === 0) {
      const cual = /[A-Z][A-Z0-9.]*$/.exec(antes.slice(0, j))?.[0] ?? '';
      return CRITERIO[cual]
        ? !CRITERIO[cual].includes(puesto)
        : ENTERA_SI_VA_SOLA.test(cual) && puesto === 0 && despues[0] === ')';
    }
  }
  return false;
}

/** La consola de Windows se come las comillas dobles: IF([Pagó]="","debe","al día") llega como IF([Pagó]=,debe,al día). Se le devuelven. */
const conComillas = (t) =>
  t.includes('"')
    ? t
    : t
        .replace(/(?<=[=<>]\s*)(?=[,;)])/g, '""')
        .replace(
          /(?<=[(,;=<>]\s*)(?!(?:TRUE|FALSE|VERDADERO|FALSO)\s*(?:[,;)]|$))\p{L}[\p{L}\p{N} .%/-]*?(?=\s*(?:[,;)]|$))/giu,
          '"$&"',
        );

/** ¿Esa [columna] va sola donde se pregunta si es verdad? IF([Pagó],"al día","debe"), AND([A],[B]), NOT([A]). */
function sePregunta(f, i) {
  const [antes, despues] = [f.slice(0, i).trimEnd(), f.slice(i + 1).trimStart()];
  if (!/^[),]/.test(despues)) return false;
  if (/\b(?:IF|NOT)\($/.test(antes)) return true;
  let hondo = 0;
  for (let j = antes.length - 1; j >= 0 && /[(,]$/.test(antes); j--) {
    if (antes[j] === ')') hondo++;
    else if (antes[j] === '(' && hondo-- === 0) return /\b(?:AND|OR)$/.test(antes.slice(0, j));
  }
  return false;
}

const AFUERA = /("(?:[^"]|"")*"|\[@?\[?[^[\]]+\]?\])/; // ni lo que va entre comillas ni lo que ya tiene sus corchetes
/** Le pone los corchetes a la columna que se nombró sin ellos: IF(Prioridad="E",1,[Días]). Sin comillas, lo que sigue a un = puede ser un texto: ese se queda. */
function conCorchetes(t, titulos) {
  const suyos = titulos
    .map(String)
    .filter((x) => x.trim().length > 1 && !/^[A-Z]{1,3}\d+$|^(?:TRUE|FALSE|VERDADERO|FALSO)$/i.test(x.trim()))
    .sort((a, b) => b.length - a.length)
    .map((x) => x.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!suyos.length) return t;
  const una = new RegExp(
    `${t.includes('"') ? '' : '(?<![=<>]\\s*)'}(?<![\\p{L}\\p{N}_.])(?:${suyos.join('|')})(?![\\p{L}\\p{N}_(.])`,
    'giu',
  );
  return t
    .split(AFUERA)
    .map((x, i) => (i % 2 ? x : x.replace(una, '[$&]')))
    .join('');
}

/** 'Días=[Listo]-[Recibido]' → { nombre, dice, f: la fórmula en inglés con un signo por columna, usa: [{ k, entera }] }. */
function entender(calculo, titulos) {
  const m = /^\s*([^=[\]]+?)\s*=\s*=?\s*([\s\S]+)$/.exec(calculo);
  if (!m)
    throw new Error(
      di(
        "--calcula va así: 'Ganancia=[Precio]-[Costo]', con cada columna entre corchetes",
        "--calcula goes like this: 'Profit=[Price]-[Cost]', with each column in brackets",
      ),
    );
  const usa = [];
  const f = formula(
    `=${conComillas(
      conCorchetes(m[2], titulos).replace(COLUMNA, (_, arroba, nombre) => {
        usa.push({ k: columnaDe(titulos, nombre.trim()), arroba: Boolean(arroba) });
        return String.fromCharCode(LIBRE + usa.length - 1);
      }),
    )}`,
  );
  if (!usa.length && !/^\s*\d+(?:[.,]\d+)?\s*$/.test(m[2]))
    throw new Error(
      di(
        `la cuenta no nombra ninguna columna. Van entre corchetes: ${titulos
          .slice(0, 6)
          .map((t) => `[${t}]`)
          .join(', ')}`,
        `the formula names no column. They go in brackets: ${titulos
          .slice(0, 6)
          .map((t) => `[${t}]`)
          .join(', ')}`,
      ),
    );
  for (const [i, c] of [...f].entries()) {
    const u = usa[c.charCodeAt(0) - LIBRE];
    if (u) {
      u.entera = !u.arroba && esEntera(f, i);
      u.pregunta = !u.entera && sePregunta(f, i);
    }
  }
  return { nombre: m[1].trim(), dice: m[2].trim(), f, usa };
}

/** Los festivos entre dos días, como los cuenta Excel: los que dijo la persona y, en Colombia, los de allá. */
function fiestasEntre(a, b, dichas) {
  const suyas = String(dichas ?? '')
    .split(/[,;\s]+/)
    .filter(Boolean)
    .map((t) => {
      const d = /^\d{4}-\d{2}-\d{2}$/.test(t) ? deIso(t) : null;
      if (!d || enIso(d) !== t)
        throw new Error(di(`una fecha va así: 2027-01-12, no "${t}"`, `a date goes like this: 2027-01-12, not "${t}"`));
      return aNumero(d);
    });
  const deAlla = [];
  if (festivo(new Date(2027, 0, 1)))
    for (let d = deIso(a); enIso(d) <= b && deAlla.length < 2000; d = masDias(d, 1))
      if (festivo(d)) deAlla.push(aNumero(d));
  return { fiestas: [...suyas, ...deAlla], deAlla: deAlla.length > 0, suyas: suyas.length > 0 };
}

/** Las filas que son datos: sin las de total, que darían una cuenta sin sentido. */
const sinTotales = (cuerpo) => {
  const hay = cuerpo.some((f) => /total/i.test(f.join(' ')));
  return cuerpo.map((f) => ({ f, total: hay && esTotal(f.map(String), cuerpo) }));
};

/**
 * Las mismas hojas con las columnas calculadas al final (o en el puesto de la que ya se llamaba así). Las hojas que no tienen esas
 * columnas no salen. Devuelve { hojas, notas: lo que hay que decir de la cuenta }. Los números de las hojas llegan como números.
 */
export function conCalculadas(hojas, calculos = [], { festivos } = {}) {
  if (!calculos.length) return { hojas, notas: [] };
  const notas = [];
  let porque;
  const salen = hojas.flatMap((h) => {
    const partes = conTitulos(h.filas);
    const titulos = [...partes.titulos];
    const filas = sinTotales(partes.cuerpo).map(({ f, total }) => ({ total, f: titulos.map((_, k) => f[k] ?? '') }));
    try {
      for (const c of calculos) agregar(entender(c, titulos), titulos, filas, festivos, notas);
    } catch (e) {
      porque ??= e;
      return [];
    }
    return [{ ...h, filas: [...partes.encima, titulos, ...filas.map((x) => x.f)] }];
  });
  if (!salen.length) throw porque;
  return { hojas: salen, notas: [...new Set(notas)] };
}

function agregar({ nombre, dice, f, usa }, titulos, filas, festivos, notas) {
  const datos = filas.filter((x) => !x.total).map((x) => x.f);
  const leer = lector(
    datos.map((x) => x.map(String)),
    titulos,
  );
  if (usa.some((u) => u.entera) && datos.length > 4000)
    throw new Error(
      di(
        'son muchas filas para mirar la columna entera en cada una: agrúpalas con cuenta --por',
        'too many rows to look at the whole column for each one: group them with cuenta --por',
      ),
    );
  const deFecha = new Map(usa.map(({ k }) => [k, datos.some((x) => leer.fecha(String(x[k]), k))]));
  const cuando = datos
    .flatMap((x) => usa.map(({ k }) => leer.fecha(String(x[k]), k)))
    .filter(Boolean)
    .sort();
  const deHabiles = /WORKDAY/.test(f); // NETWORKDAYS también lo lleva
  const { fiestas, deAlla, suyas } =
    deHabiles && cuando.length
      ? fiestasEntre(enIso(masDias(deIso(cuando[0]), -370)), enIso(masDias(deIso(cuando.at(-1)), 370)), festivos)
      : { fiestas: [], suyas: !deHabiles };
  let seMiraron = false; // si la fórmula ya trae sus festivos, los de aquí no cuentan ni se nombran
  const hoja = {
    corre: 0,
    get festivos() {
      seMiraron = true;
      return fiestas;
    },
    alto: () => datos.length + 1,
    valor: (k, j) => {
      const c = j ? datos[j - 1]?.[k] : titulos[k];
      return c === '' || c === undefined ? null : typeof c === 'string' ? (leer(c, k)?.v ?? c) : c;
    },
  };
  const daFecha =
    !/[*/]/.test(f.replace(/"[^"]*"/g, '')) &&
    (/\b(?:TODAY|WORKDAY|EDATE|EOMONTH|DATE)\b/.test(f) || usa.some((u) => !u.entera && deFecha.get(u.k)));
  const daHora =
    !daFecha &&
    !/[*/]/.test(f.replace(/"[^"]*"/g, '')) &&
    (/\bTIME\(/.test(f) ||
      usa.some(
        (u) => !u.entera && datos.some((x) => /:/.test(String(x[u.k])) && parteDelDia(String(x[u.k])) !== null),
      ));
  const sinHueco = /ISBLANK\(|""/.test(f); // ella ya dijo qué hacer con lo vacío
  for (const u of usa)
    u.pregunta &&= datos.every((x) =>
      ['', 'si', 'no', 'yes', 'x', 'true', 'false', 'verdadero', 'falso'].includes(plano(String(x[u.k] ?? '')).trim()),
    );
  let [sinDato, noDio, i] = [0, 0, 0];
  const sale = datos.map((x) => {
    i++;
    if (!sinHueco && usa.some((u) => !u.entera && deFecha.get(u.k) && String(x[u.k]).trim() === '')) {
      sinDato++;
      return '';
    }
    const v = calcular(
      f.replace(/[\uE000-\uF8FF]/g, (c) => {
        const u = usa[c.charCodeAt(0) - LIBRE];
        const aqui = `${letras(u.k)}${i + 1}`;
        return u.entera
          ? `${letras(u.k)}2:${letras(u.k)}${datos.length + 1}`
          : u.pregunta
            ? `OR(${['TRUE', '"sí"', '"si"', '"yes"', '"x"', '"true"', '"verdadero"'].map((t) => `${aqui}=${t}`).join(',')})`
            : aqui;
      }),
      hoja,
    );
    if (v === null) {
      noDio++;
      return '';
    }
    if (typeof v === 'boolean') return v ? di('sí', 'yes') : 'no';
    if (daHora && typeof v === 'number' && v >= 0 && v < 1)
      return new Date(Math.round(v * 1440) * 60_000).toISOString().slice(11, 16);
    return typeof v === 'number' && daFecha && v >= 36526 && v <= 73050 ? deNumero(v) : v;
  });
  if (noDio === datos.length && noDio)
    throw new Error(
      di(
        `no supe calcular "${dice}". Va como en Excel: + - * /, IF, ROUND, SUM, COUNTIF, TODAY, NETWORKDAYS…`,
        `I couldn't work out "${dice}". It goes like in Excel: + - * /, IF, ROUND, SUM, COUNTIF, TODAY, NETWORKDAYS…`,
      ),
    );
  const ya = titulos.findIndex((t) => plano(t) === plano(nombre));
  const k = ya < 0 ? titulos.push(nombre) - 1 : ya;
  let n = 0;
  for (const x of filas) x.f[k] = x.total ? '' : sale[n++];
  const cuantas = (c) => di(`${c} ${c === 1 ? 'fila' : 'filas'}`, `${c} row${c === 1 ? '' : 's'}`);
  notas.push(
    di(
      `«${nombre}» se calculó así en cada fila: ${dice}. Su archivo no cambió.`,
      `"${nombre}" was worked out like this on each row: ${dice}. Their file didn't change.`,
    ),
  );
  if (sinDato)
    notas.push(
      di(
        `${cuantas(sinDato)} sin «${nombre}»: ${sinDato === 1 ? 'le' : 'les'} falta una fecha.`,
        `${cuantas(sinDato)} without "${nombre}": a date is missing.`,
      ),
    );
  if (noDio)
    notas.push(
      di(
        `Ojo: ${cuantas(noDio)} sin «${nombre}»: la cuenta no da (un texto donde va una cifra, o dividir por cero).`,
        `Heads up: ${cuantas(noDio)} without "${nombre}": it can't be worked out (text where a number goes, or dividing by zero).`,
      ),
    );
  if (seMiraron && deAlla)
    notas.push(di('Tampoco cuentan los festivos de Colombia.', "Colombia's holidays don't count either."));
  if (seMiraron && !deAlla && !suyas)
    notas.push(
      di(
        "Ojo: no sé los festivos de su país, y conté esos días como hábiles. Si hubo, repite con --festivos '2026-12-25, 2027-01-01'.",
        "Heads up: I don't know the holidays there, so I counted them as working days. If there were any, run it again with --festivos '2026-12-25, 2027-01-01'.",
      ),
    );
}

/** 'Mesa, Apellido' → esas columnas. Un título que trae una coma vale entero. */
function partesDe(titulos, pide) {
  return titulos.some((t) => plano(t) === plano(pide))
    ? [pide]
    : pide
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
}

/** Las filas en el orden de una o varias columnas: las cifras y las fechas por lo que valen, y lo vacío al final. */
export function enOrden(filas, titulos, leer, pide, alReves = false) {
  const ks = partesDe(titulos, pide).map((x) => columnaDe(titulos, x));
  const peso = (f, k) => {
    const t = String(f[k] ?? '').trim();
    return t && (leer.fecha(t, k) || (leer(f[k], k)?.v ?? t));
  };
  const compara = (a, b) =>
    a === b
      ? 0
      : a === ''
        ? 1
        : b === ''
          ? -1
          : (alReves ? -1 : 1) *
            (typeof a === 'number' && typeof b === 'number'
              ? a - b
              : String(a).localeCompare(String(b), di('es', 'en'), { numeric: true, sensitivity: 'base' }));
  return filas
    .map((f) => ({ f, p: ks.map((k) => peso(f, k)) }))
    .sort((x, y) => x.p.reduce((r, a, i) => r || compara(a, y.p[i]), 0))
    .map((x) => x.f);
}

/** Qué columnas salen, y cómo: 'Mesa', o 'Nombre=First+Last' para juntar dos bajo otro título. → [{ titulo, ks }] */
export function enColumnas(titulos, pide) {
  if (!pide) return titulos.map((titulo, k) => ({ titulo, ks: [k] }));
  return partesDe(titulos, pide).map((x) => {
    const m = titulos.some((t) => plano(t) === plano(x)) ? null : /^([^=]+)=(.+)$/.exec(x);
    const ks = (m ? m[2].split('+') : [x]).map((c) => columnaDe(titulos, c.trim()));
    return { titulo: m ? m[1].trim() : titulos[ks[0]], ks };
  });
}

/** Cómo se escribe una casilla en un documento: la fecha y la plata como en su país, y un código como está. */
export function comoSeEscribe(titulos, datos, leer) {
  const son = deQueSon(titulos, datos, leer, -1);
  const conDecimales = titulos.map((_, k) => datos.some((f) => typeof f[k] === 'number' && !Number.isInteger(f[k])));
  return (c, k) => {
    const t = String(c ?? '').trim();
    const fecha = leer.fecha(t, k);
    if (fecha) return deIso(fecha).toLocaleDateString(region());
    const v = typeof c === 'number' ? c : /^-?\d+$/.test(t) ? Number(t) : null;
    if (v === null || son[k].tipo === 'codigo' || esCodigo(titulos[k], [])) return t;
    const plata = son[k].plata || Math.abs(v) >= 10_000;
    return v.toLocaleString(region(), {
      useGrouping: plata,
      minimumFractionDigits: plata && conDecimales[k] ? 2 : 0,
      maximumFractionDigits: plata ? 2 : 4,
    });
  };
}

/** La tabla en Markdown, con esas columnas y ya escrita como se lee. */
export function enTabla(titulos, cuerpo, van, leer, columnas) {
  const dice = comoSeEscribe(titulos, cuerpo, leer);
  const fila = (l) =>
    `| ${l
      .map((t) =>
        String(t)
          .replace(/\s*\n\s*/g, ' ')
          .replace(/\|/g, '\\|')
          .trim(),
      )
      .join(' | ')} |`;
  return [
    fila(columnas.map((c) => c.titulo)),
    `|${'---|'.repeat(columnas.length)}`,
    ...van.map((f) =>
      fila(
        columnas.map((c) =>
          c.ks
            .map((k) => dice(f[k], k))
            .filter(Boolean)
            .join(' '),
        ),
      ),
    ),
  ];
}

/**
 * Deja la tabla en un borrador: donde diga {{tabla}}, en el puesto de la misma tabla si ya estaba, o al final. Si no existe, lo crea.
 * Devuelve 'nuevo', 'cambio' o 'agrego'.
 */
export function enBorrador(ruta, tabla, de) {
  const marca = `<!-- ${di('tabla de', 'table from')} ${de.replace(/--+>?/g, '-')} -->`;
  const texto = `${marca}\n${tabla.join('\n')}`;
  if (!fs.existsSync(ruta)) {
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    const titulo = path.basename(ruta, '.md').replace(/[-_]+/g, ' ').trim();
    fs.writeFileSync(ruta, `# ${titulo.charAt(0).toUpperCase()}${titulo.slice(1)}\n\n${texto}\n`, {
      encoding: 'utf8',
      flag: 'wx',
    });
    return 'nuevo';
  }
  const antes = leerParaEscribir(ruta).replace(/\r\n/g, '\n');
  const lineas = antes.split('\n');
  const hueco = lineas.findIndex((l) => /^\s*\{\{\s*(?:tabla|table)\s*\}\}\s*$/i.test(l));
  const estaba = lineas.findIndex((l) => l.trim() === marca);
  const desde = hueco >= 0 ? hueco : estaba;
  if (desde < 0) {
    escribirSiCambio(ruta, `${antes.trimEnd()}\n\n${texto}\n`);
    return 'agrego';
  }
  let hasta = desde + 1;
  if (hueco < 0) while (/^\s*\|/.test(lineas[hasta] ?? '')) hasta++;
  escribirSiCambio(ruta, [...lineas.slice(0, desde), texto, ...lineas.slice(hasta)].join('\n'));
  return hueco >= 0 ? 'agrego' : 'cambio';
}

/** Con qué fórmula sale cada columna de un Excel, y cuánto da: lo que hay que ver antes de decir de dónde sale una cifra. */
export function comoCalcula(ruta, { hoja, soloTotales = false } = {}) {
  const hojas = leerHojas(ruta).filter((h) => h.filas.length && (!hoja || plano(h.nombre).includes(plano(hoja))));
  if (!/\.xls[xm]$/i.test(ruta))
    return soloTotales
      ? []
      : [
          di(
            'Las fórmulas se ven en un Excel de ahora (.xlsx). En uno de antes (.xls) leo lo que da cada una, no cómo se calcula.',
            'Formulas can be seen in a current Excel file (.xlsx). In an old one (.xls) I read what each one gives, not how it works it out.',
          ),
        ];
  const seguidas = (l) =>
    l.reduce((g, n) => {
      if (g.length && g.at(-1)[1] === n - 1) g.at(-1)[1] = n;
      else g.push([n, n]);
      return g;
    }, []);
  return hojas.flatMap((h) => {
    const { titulos, encima, cuerpo } = conTitulos(h.filas);
    const puesto = new Map(h.renglones.map((n, i) => [n, i]));
    const de = (n) => h.filas[puesto.get(n)] ?? [];
    const enTabla = (n) => puesto.get(n) > encima.length;
    const total = (n) => enTabla(n) && esTotal(de(n), cuerpo);
    const todas = cuentasDe(ruta, [h]);
    // Una cifra escrita donde las demás filas llevan la fórmula: ahí se esconden los errores. La que sigue a la última también cuenta
    const aMano = (g) => {
      if (g.filas.length < 4) return [];
      const con = new Set(todas.filter((x) => x.k === g.k).flatMap((x) => x.filas));
      let hasta = Math.max(...con);
      while (puesto.has(hasta + 1) && !total(hasta + 1) && de(hasta + 1)[g.k]) hasta++;
      return h.renglones.filter((n) => n > g.filas[0] && n <= hasta && !con.has(n) && de(n)[g.k]);
    };
    return todas
      .filter((g) => !soloTotales || g.filas.some(total))
      .map((g) => {
        const mano = aMano(g);
        const donde = seguidas(g.filas).map(([a, b]) => `${letras(g.k)}${a}${b > a ? `:${letras(g.k)}${b}` : ''}`);
        const lado = de(g.n)
          .slice(0, g.k)
          .find((t) => /\p{L}/u.test(String(t ?? '')));
        const que =
          g.filas.length > 1
            ? titulos[g.k]
            : [...new Set([lado, enTabla(g.n) && titulos[g.k]])].filter(Boolean).join(', ');
        const da = g.filas
          .slice(0, 3)
          .map((n) => de(n)[g.k] || di('vacío', 'empty'))
          .join(', ');
        return `${hojas.length > 1 ? `${h.nombre} ` : ''}${donde.slice(0, 4).join(', ')}${donde.length > 4 ? '…' : ''}${que ? ` «${que}»` : ''}: =${g.f} → ${da}${g.filas.length > 3 ? '…' : ''}${
          mano.length
            ? di(
                ` (ojo: escrita a mano, sin fórmula, en ${mano
                  .slice(0, 5)
                  .map((n) => `${letras(g.k)}${n}`)
                  .join(', ')})`,
                ` (heads up: typed by hand, no formula, in ${mano
                  .slice(0, 5)
                  .map((n) => `${letras(g.k)}${n}`)
                  .join(', ')})`,
              )
            : ''
        }`;
      });
  });
}
