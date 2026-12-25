// Un Excel por dentro: sus hojas, sus fórmulas, sus tablas con nombre, y cuánto da cada cuenta.
// Lo usan el que lee (un Excel que hizo un programa suele venir con las fórmulas y sin el resultado) y el que corrige.

import path from 'node:path';
import { calcular, sinComillas } from './formulas.mjs';
import { abrirZip } from './zip.mjs';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
export const paraXml = (t) =>
  String(t)
    .replace(/[&<>]/g, (c) => ESCAPES[c])
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
export const deXml = (t) =>
  t.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(lt|gt|quot|apos|amp));/gi, (_, h, d, n) =>
    n
      ? { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[n.toLowerCase()]
      : String.fromCodePoint(h ? parseInt(h, 16) : Number(d)),
  );
export const partesDe = (ruta, cuales = () => true) => {
  const z = abrirZip(ruta);
  try {
    return z.nombres.filter((x) => cuales(x.nombre)).map((x) => ({ nombre: x.nombre, datos: z.leer(x.nombre) }));
  } finally {
    z.cerrar();
  }
};
export const comoTexto = (p) => p.datos.toString('utf8');

export const letras = (k) => (k < 0 ? '' : letras(Math.floor(k / 26) - 1) + String.fromCharCode(65 + (k % 26)));
export const numeroDe = (l) => [...l].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const conComillas = (hoja) => `'${hoja.replace(/'/g, "''")}'`;
export const mismaHoja = (a, b) => a.toLowerCase() === b.toLowerCase();

// ---------- Fórmulas ----------

/** Aplica algo a una fórmula, menos a lo que va entre comillas o entre corchetes (los nombres de las columnas de una tabla). */
export const enFormula = (f, hacer) =>
  f
    .split(/("[^"]*"|\[[^\]]*\])/)
    .map((x, i) => (i % 2 ? x : hacer(x)))
    .join('');
/** Una fórmula corrida unas casillas, como hace Excel al arrastrarla. */
export const correr = (f, filas, columnas) =>
  enFormula(f, (x) =>
    x.replace(
      /(?<![\w.!'$])(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\w(!])/g,
      (_, a, c, b, n) => `${a}${a ? c : letras(numeroDe(c) + columnas)}${b}${b ? n : Number(n) + filas}`,
    ),
  );

const HOJA = "((?:'(?:[^']|'')+'|(?<![\\p{L}\\p{N}_.'])[\\p{L}_][\\p{L}\\p{N}_.]*)!)?";
export const REF = new RegExp(
  `${HOJA}(?<![\\w.$])(\\$?[A-Z]{1,3}\\$?)(\\d+)(?::(\\$?[A-Z]{1,3}\\$?)(\\d+))?(?![\\w(!])`,
  'gu',
);
const COLUMNAS = new RegExp(`${HOJA}(?<![\\w.$])\\$?([A-Z]{1,3}):\\$?([A-Z]{1,3})(?![\\w(!])`, 'gu');
/** Las zonas que mira una fórmula ya preparada: [{ hoja, desde: [fila, columna], hasta }], o null si mira algo que no se sabe. */
export function zonasDe(f, hoja) {
  const zonas = [];
  let resto = f.replace(/"[^"]*"/g, '""');
  if (/\[|\b(?:OFFSET|INDIRECT)\(/i.test(resto)) return null;
  const de = (h) => (h ? sinComillas(h.slice(0, -1)) : hoja);
  const c = (l) => numeroDe(l.replaceAll('$', ''));
  resto = resto.replace(REF, (_, h, a, n1, b, n2) => {
    zonas.push({ hoja: de(h), desde: [Number(n1), c(a)], hasta: [Number(n2 ?? n1), c(b ?? a)] });
    return ' ';
  });
  resto = resto.replace(COLUMNAS, (_, h, a, b) => {
    zonas.push({ hoja: de(h), desde: [1, c(a)], hasta: [Infinity, c(b)] });
    return ' ';
  });
  return /[\p{L}_]/u.test(resto.replace(/[A-Z][A-Z0-9.]*\(|\b(?:TRUE|FALSE)\b|\d+(?:\.\d+)?E[-+]?\d+/gi, ''))
    ? null
    : zonas;
}

// ---------- El libro ----------

/** Una hoja por dentro: { pre, antes, filas: [{ n, abre, celdas: [{ k, s, t, v, f, xml }], resto }], despues }. Se vuelve a escribir igual. */
export function desarmar(xml) {
  const m = /<((?:\w+:)?)sheetData\s*>([\s\S]*)<\/\1sheetData>/.exec(xml);
  if (!m) return { pre: '', antes: xml, filas: [], despues: '' };
  const pre = m[1];
  const de = (atributos, a) => new RegExp(`(?:^|\\s)${a}="([^"]*)"`).exec(atributos ?? '')?.[1];
  const [FILA, CELDA, FORMULA, VALOR, TEXTO] = [
    [`<${pre}row(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</${pre}row>)`, 'g'],
    [`<${pre}c(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</${pre}c>)`, 'g'],
    [`<${pre}f(\\s[^>]*?)?(?:/>|>([^<]*)</${pre}f>)`],
    [`<${pre}v(?:\\s[^>]*)?>([^<]*)</${pre}v>`],
    [`<${pre}t(?:\\s[^>]*)?>([^<]*)</${pre}t>`, 'g'],
  ].map((x) => new RegExp(...x));
  const filas = [];
  for (const f of m[2].matchAll(FILA)) {
    const n = Number(de(f[1], 'r') ?? (filas.at(-1)?.n ?? 0) + 1);
    const celdas = [];
    let hasta = 0;
    for (const c of (f[2] ?? '').matchAll(CELDA)) {
      const [r, t, dentro] = [de(c[1], 'r'), de(c[1], 't') ?? 'n', c[2] ?? ''];
      const formula = FORMULA.exec(dentro);
      celdas.push({
        k: r ? numeroDe(r.replace(/\d+/g, '')) : (celdas.at(-1)?.k ?? -1) + 1,
        s: de(c[1], 's'),
        t,
        xml: c[0],
        v: t === 'inlineStr' ? [...dentro.matchAll(TEXTO)].map((x) => deXml(x[1])).join('') : VALOR.exec(dentro)?.[1],
        f: formula && { texto: deXml(formula[2] ?? ''), comun: de(formula[1], 'si'), tipo: de(formula[1], 't') },
      });
      hasta = c.index + c[0].length;
    }
    filas.push({ n, abre: `<${pre}row${f[1] ?? ''}>`, celdas, resto: (f[2] ?? '').slice(hasta) });
  }
  return {
    pre,
    antes: `${xml.slice(0, m.index)}<${pre}sheetData>`,
    filas,
    despues: `</${pre}sheetData>${xml.slice(m.index + m[0].length)}`,
  };
}

/** Todas las fórmulas de una hoja, con las que se arrastraron ya escritas completas: 'fila,columna' → texto. */
export function formulasDe(h) {
  const maestras = new Map();
  for (const f of h.filas)
    for (const c of f.celdas)
      if (c.f?.tipo === 'shared' && c.f.texto) maestras.set(c.f.comun, { n: f.n, k: c.k, texto: c.f.texto });
  const l = new Map();
  for (const f of h.filas)
    for (const c of f.celdas)
      if (c.f) {
        const m = maestras.get(c.f.comun);
        l.set(`${f.n},${c.k}`, c.f.texto || (m ? correr(m.texto, f.n - m.n, c.k - m.k) : ''));
      }
  return l;
}

/** Qué calcula cada columna: [{ hoja, k, n: la primera fila, f, filas }]. Las fórmulas que son la misma arrastrada hacia abajo van juntas. */
export function cuentasDe(ruta, hojas) {
  return abrirLibro(ruta, hojas, (n) => /\.(?:xml|rels)$/.test(n)).todas.flatMap(({ nombre, formulas }) => {
    const columnas = new Map();
    for (const [c, f] of formulas) {
      const [n, k] = c.split(',').map(Number);
      if (!columnas.has(k)) columnas.set(k, []);
      columnas.get(k).push({ n, f });
    }
    return [...columnas]
      .sort((a, b) => a[0] - b[0])
      .flatMap(([k, lista]) => {
        const grupos = [];
        for (const { n, f } of lista.sort((a, b) => a.n - b.n)) {
          const cerca = grupos.length > 40 ? grupos.slice(-1) : grupos;
          const g = cerca.find((x) => correr(x.f, n - x.n, 0) === f);
          if (g) g.filas.push(n);
          else grupos.push({ hoja: nombre, k, n, f, filas: [n] });
        }
        return grupos;
      });
  });
}

export const vecinasDe = (partes, de) =>
  [
    ...(partes
      .find((p) => p.nombre === de.replace(/([^/]+)$/, '_rels/$1.rels'))
      ?.datos.toString('utf8')
      .matchAll(/Target="([^"]+)"/g) ?? []),
  ].map((m) => path.posix.normalize(m[1].startsWith('/') ? m[1].slice(1) : `${path.posix.dirname(de)}/${m[1]}`));

/** Las tablas con nombre: [{ nombre, hoja, desde: [fila, columna], hasta, columnas, titulos, totales }]. */
function tablasDe(partes, hojas) {
  return hojas.flatMap(({ nombre, donde }) =>
    vecinasDe(partes, donde)
      .filter((x) => x.startsWith('xl/tables/'))
      .flatMap((x) => {
        const t = partes.find((p) => p.nombre === x);
        const cabeza = t && /<(?:\w+:)?table\s[^>]*>/.exec(comoTexto(t))?.[0];
        const de = (a) => new RegExp(`\\s${a}="([^"]*)"`).exec(cabeza)?.[1];
        const m = cabeza && /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(de('ref') ?? '');
        if (!m) return [];
        return [
          {
            nombre: deXml(de('displayName') ?? de('name') ?? ''),
            hoja: nombre,
            desde: [Number(m[2]), numeroDe(m[1])],
            hasta: [Number(m[4]), numeroDe(m[3])],
            titulos: Number(de('headerRowCount') ?? 1),
            totales: Number(de('totalsRowCount') ?? 0),
            columnas: [...comoTexto(t).matchAll(/<(?:\w+:)?tableColumn\s[^>]*?\sname="([^"]*)"/g)].map((c) =>
              deXml(c[1]).replace(/_x000a_/gi, '\n'),
            ),
          },
        ];
      }),
  );
}

/** Los nombres que la persona le puso a una casilla o a un rango ("IVA"): nombre en minúsculas → a qué apunta. */
const nombresDe = (libro) =>
  new Map(
    [...libro.matchAll(/<(?:\w+:)?definedName\s([^>]*)>([^<]*)</g)]
      .filter((m) => !/\b(?:localSheetId|hidden)=/.test(m[1]))
      .map((m) => [deXml(/\bname="([^"]*)"/.exec(m[1])?.[1] ?? '').toLowerCase(), deXml(m[2])])
      .filter(([, a]) =>
        /^(?:(?:'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*)!)?\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?$|^-?\d+(?:\.\d+)?$/u.test(
          a,
        ),
      ),
  );

/** Una fórmula con las tablas y los nombres cambiados por sus casillas: Fiados[[#This Row],[Valor]] → 'Enero'!C5. */
function preparar(f, n, { tablas, nombres }) {
  const conTablas = f.replace(
    /("[^"]*")|(?<![\p{L}\p{N}_.'])([\p{L}_][\p{L}\p{N}_.]*)\[((?:[^[\]]|\[[^[\]]*\])*)\]/gu,
    (todo, texto, nombre, dentro) => {
      const t = !texto && tablas.find((x) => x.nombre.toLowerCase() === nombre.toLowerCase());
      if (!t) return todo;
      const partes = dentro.startsWith('[') ? [...dentro.matchAll(/\[([^[\]]*)\]/g)].map((m) => m[1]) : [dentro];
      const que = partes.filter((x) => x.startsWith('#')).join();
      const cuales = partes
        .filter((x) => !x.startsWith('#') && x)
        .map((x) => t.columnas.findIndex((c) => c.toLowerCase() === x.replace(/'(.)/g, '$1').toLowerCase()));
      if (cuales.includes(-1) || cuales.length > 2 || !['', '#Data', '#All', '#This Row', '#Totals'].includes(que))
        return todo;
      const [a, b] = [t.desde[1] + (cuales[0] ?? 0), cuales.length ? t.desde[1] + cuales.at(-1) : t.hasta[1]];
      const [arriba, abajo] =
        que === '#All'
          ? [t.desde[0], t.hasta[0]]
          : que === '#This Row'
            ? [n, n]
            : que === '#Totals'
              ? [t.hasta[0], t.hasta[0]]
              : [t.desde[0] + t.titulos, t.hasta[0] - t.totales];
      return `${conComillas(t.hoja)}!${letras(a)}${arriba}${a === b && arriba === abajo ? '' : `:${letras(b)}${abajo}`}`;
    },
  );
  return nombres.size
    ? conTablas.replace(
        /("[^"]*"|'(?:[^']|'')*'!?)|(?<![\p{L}\p{N}_.!$\\])([\p{L}_][\p{L}\p{N}_.]*)(?![\p{L}\p{N}_.(![\]])/gu,
        (todo, _t, nombre) => (nombre && nombres.get(nombre.toLowerCase())) ?? todo,
      )
    : conTablas;
}

// ---------- Cuánto da ----------

/** El libro abierto por dentro. hojas: las de leerHojas(). Cada una sale con sus casillas y sus fórmulas completas. */
export function abrirLibro(ruta, hojas, cuales) {
  const partes = partesDe(ruta, cuales);
  const parte = (n) => partes.find((p) => p.nombre === n);
  const libro = comoTexto(parte('xl/workbook.xml'));
  const todas = hojas.map(({ nombre, donde }) => {
    const h = desarmar(comoTexto(parte(donde)));
    return { nombre, donde, h, formulas: formulasDe(h) };
  });
  return {
    partes,
    parte,
    todas,
    corre: /date1904="(?:1|true)"/.test(libro) ? 1462 : 0,
    recalcula: recalculaAlAbrir(libro),
  };
}
export const recalculaAlAbrir = (libro) => /<(?:\w+:)?calcPr\s[^>]*fullCalcOnLoad="(?:1|true)"/.test(libro);

/** Una fórmula guardada sin su resultado, como la dejan muchos programas que exportan. Unos ponen un 0 y piden calcular al abrir. */
export const faltaElResultado = (tipo, valor, recalcula) =>
  (tipo ?? 'n') === 'n' && (!valor || (recalcula && Number(valor) === 0));

/** Cada fórmula del libro: [{ x: su hoja, c: 'fila,columna', cual: 'hoja|fila,columna', lista: lista para calcular, falta }]. */
export function fichasDe({ partes, todas, recalcula }) {
  const del = {
    tablas: tablasDe(partes, todas),
    nombres: nombresDe(comoTexto(partes.find((p) => p.nombre === 'xl/workbook.xml'))),
  };
  return todas.flatMap((x) => {
    const celdas = new Map(x.h.filas.flatMap((f) => f.celdas.map((c) => [`${f.n},${c.k}`, c])));
    return [...x.formulas].map(([c, f]) => ({
      x,
      c,
      cual: `${x.nombre}|${c}`,
      lista: preparar(f, Number(c.split(',')[0]), del),
      falta: faltaElResultado(celdas.get(c)?.t, celdas.get(c)?.v, recalcula),
    }));
  });
}

/**
 * Para preguntar cuánto da una casilla: (hoja, fila, columna) → su valor; falla si no se sabe. porCalcular: cual → su ficha; lo demás
 * se toma como Excel lo dejó.
 */
export function calculadora({ todas, corre }, porCalcular, textos) {
  const casillas = new Map(
    todas.flatMap((x) => x.h.filas.flatMap((f) => f.celdas.map((c) => [`${x.nombre.toLowerCase()}|${f.n},${c.k}`, c]))),
  );
  const [listas, vistas] = [new Map(), new Set()];
  const valorDe = (hoja, n, k) => {
    const cual = `${hoja.nombre}|${n},${k}`;
    const c = casillas.get(`${hoja.nombre.toLowerCase()}|${n},${k}`);
    if (!c) return null;
    const ficha = porCalcular.get(cual);
    if (!ficha) {
      if (c.v === undefined && !c.f) return null;
      if (c.t === 'e' || c.v === undefined) throw new Error('no se sabe');
      return c.t === 's'
        ? (textos[Number(c.v)] ?? '')
        : c.t === 'inlineStr' || c.t === 'str'
          ? c.t === 'str'
            ? deXml(c.v)
            : c.v
          : c.t === 'b'
            ? c.v === '1'
            : c.v === ''
              ? null
              : Number(c.v);
    }
    if (!listas.has(cual)) {
      if (vistas.has(cual)) throw new Error('una fórmula que depende de sí misma');
      vistas.add(cual);
      try {
        listas.set(cual, calcular(ficha.lista, enLaHoja(hoja)));
      } finally {
        vistas.delete(cual);
      }
    }
    const v = listas.get(cual);
    if (v === null) throw new Error('no se sabe');
    return v;
  };
  const enLaHoja = (hoja) => {
    const otra = (nombre) =>
      nombre === undefined
        ? hoja
        : (todas.find((x) => mismaHoja(x.nombre, nombre)) ??
          (() => {
            throw new Error('no está esa hoja');
          })());
    const salta = (k, j, nombre) => {
      if (otra(nombre).h.filas.some((f) => f.n === j + 1 && /\shidden="(?:1|true)"/.test(f.abre)))
        throw new Error('una fila escondida');
      return /\bSUBTOTAL\(/i.test(otra(nombre).formulas.get(`${j + 1},${k}`) ?? '');
    };
    return {
      corre,
      salta,
      valor: (k, j, nombre) => valorDe(otra(nombre), j + 1, k),
      alto: (nombre) => otra(nombre).h.filas.at(-1)?.n ?? 0,
    };
  };
  return valorDe;
}

/** Lo que venía sin resultado, ya calculado: 'hoja|fila,columna' → { valor, formula }. El valor es null si no se sabe. */
export function resultadosQueFaltan(ruta, hojas, textos) {
  const l = abrirLibro(ruta, hojas, (n) => /\.(?:xml|rels)$/.test(n));
  const faltan = new Map(
    fichasDe(l)
      .filter((f) => f.falta)
      .map((f) => [f.cual, f]),
  );
  const valorDe = calculadora(l, faltan, textos);
  return new Map(
    [...faltan].map(([cual, f]) => {
      let valor = null;
      try {
        valor = valorDe(f.x, ...f.c.split(',').map(Number));
      } catch {
        /* no se sabe: se dice cuál es */
      }
      return [cual, { valor, formula: f.x.formulas.get(f.c) }];
    }),
  );
}
