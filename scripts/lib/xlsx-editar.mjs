// Cambia casillas de un Excel por dentro. Lo demás queda como estaba: fórmulas, formato, gráficas, comentarios y las otras hojas.
// Lo que depende de lo que cambió se calcula aquí mismo, para que la próxima lectura ya diga la verdad; Excel lo revisa al abrir.
// Lo que no se sabe calcular queda en blanco hasta que Excel lo abra: mejor vacío que con la cifra de antes.

import { parteDelDia, sinComillas } from './formulas.mjs';
import { di } from './idiomas.mjs';
import { textosCompartidos } from './leer-doc.mjs';
import { leerCifra } from './numeros.mjs';
import {
  abrirLibro,
  calculadora,
  comoTexto,
  correr,
  desarmar,
  deXml,
  enFormula,
  fichasDe,
  formulasDe,
  letras,
  mismaHoja,
  paraXml,
  REF,
  vecinasDe,
  zonasDe,
} from './xlsx-libro.mjs';
import { crearZip } from './zip.mjs';

const guardar = (p, t) => {
  p.datos = Buffer.from(t, 'utf8');
};
const CRUDO = /^-?\d+(?:\.\d+)?(?:e[-+]?\d+)?$/i;

// ---------- Meter una fila ----------

/**
 * Lo que dice una referencia después de meter una fila en `en`: lo de abajo baja uno, y un rango que terminaba en la última fila
 * de datos se estira hasta la nueva, para que el total la cuente. `suelta`: ¿una sin nombre de hoja es de esta?
 * `alFinal`: la fila va después de todo y nada baja; ahí solo se estira el que miraba la lista completa, no "los últimos siete".
 */
const empujar = (f, { en, desde, nombre, alFinal = false }, suelta = true) =>
  enFormula(f, (x) =>
    x.replace(REF, (todo, h, a, n1, b, n2) => {
      if (h ? !mismaHoja(sinComillas(h.slice(0, -1)), nombre) : !suelta) return todo;
      const [uno, dos] = [Number(n1), Number(n2)];
      const baja = (n) => (n >= en && !alFinal ? n + 1 : n);
      const seEstira = dos === en - 1 && uno < dos && (alFinal ? uno <= desde : uno >= desde - 1);
      return `${h ?? ''}${a}${baja(uno)}${b ? `:${b}${seEstira ? en : baja(dos)}` : ''}`;
    }),
  );
const REFS = /(\s(?:ref|sqref)=")([^"]*)(")|(<((?:\w+:)?(?:formula[12]?|f|sqref))(?:\s[^>]*)?>)([^<]*)(<\/\5>)/g;
const empujarTodo = (xml, como, suelta) =>
  xml.replace(REFS, (_, a, ref, b, abre, _n, f, cierra) =>
    a ? `${a}${empujar(ref, como, suelta)}${b}` : `${abre}${paraXml(empujar(deXml(f), como, suelta))}${cierra}`,
  );

const armar = ({ pre, antes, filas, despues }) => {
  const usadas = filas.flatMap((f) => f.celdas.map((c) => [f.n, c.k]));
  const hasta = usadas.length
    ? `A1:${letras(usadas.reduce((m, [, k]) => Math.max(m, k), 0))}${usadas.reduce((m, [n]) => Math.max(m, n), 1)}`
    : 'A1';
  return `${antes.replace(/(<(?:\w+:)?dimension\s+ref=")[^"]*"/, `$1${hasta}"`)}${filas.map((f) => `${f.abre}${f.celdas.map((c) => c.xml).join('')}${f.resto}</${pre}row>`).join('')}${despues}`;
};

/** Todo lo que mira a esa hoja desde afuera, después de meterle una fila: otras hojas, gráficas, nombres, tablas, comentarios y dibujos. */
function empujarElLibro(partes, donde, como) {
  const vecinas = new Set(vecinasDe(partes, donde));
  for (const p of partes) {
    const n = p.nombre;
    if (
      n === donde ||
      !/\.(?:xml|vml)$/.test(n) ||
      !/^xl\/(?:worksheets\/|charts\/|workbook\.xml|pivotCache\/|tables\/|comments|threadedComments|drawings\/)/.test(n)
    )
      continue;
    const t = comoTexto(p);
    let q = t;
    if (/^xl\/(?:worksheets|charts)\//.test(n))
      q = t.replace(REFS, (todo, a, _r, _b, abre, _n, f, cierra) =>
        a ? todo : `${abre}${paraXml(empujar(deXml(f), como, false))}${cierra}`,
      );
    else if (n === 'xl/workbook.xml')
      q = t.replace(
        /(<(?:\w+:)?definedName\s[^>]*>)([^<]*)/g,
        (_, a, f) => `${a}${paraXml(empujar(deXml(f), como, false))}`,
      );
    else if (n.startsWith('xl/pivotCache/'))
      q = t.replace(/<(?:\w+:)?worksheetSource\s[^>]*>/g, (x) =>
        mismaHoja(deXml(/\ssheet="([^"]*)"/.exec(x)?.[1] ?? ''), como.nombre) ? empujarTodo(x, como, true) : x,
      );
    else if (!vecinas.has(n) || (como.alFinal && n.startsWith('xl/drawings/'))) continue;
    else if (n.startsWith('xl/drawings/')) {
      const baja = (f) => (Number(f) >= como.en - 1 ? Number(f) + 1 : f);
      q = t
        .replace(/(<((?:\w+:)?row)>)(\d+)(<\/\2>)/gi, (_, a, _n, f, b) => `${a}${baja(f)}${b}`)
        .replace(
          /(<x:Anchor>)([^<]*)/gi,
          (_, a, l) =>
            `${a}${l
              .split(',')
              .map((x, i) => (i === 2 || i === 6 ? ` ${baja(x.trim())}` : x))
              .join(',')}`,
        );
    } else q = empujarTodo(t, como, true);
    if (q !== t) guardar(p, q);
  }
}

/** Una tabla con nombre que terminaba en la fila de encima se estira hasta la nueva. */
function crecerTablas(partes, donde, fila) {
  for (const x of vecinasDe(partes, donde)) {
    const t = x.startsWith('xl/tables/') && partes.find((p) => p.nombre === x);
    if (t)
      guardar(
        t,
        comoTexto(t).replace(/(\sref="[A-Z]+\d+:[A-Z]+)(\d+)"/g, (todo, a, n) =>
          Number(n) === fila - 1 ? `${a}${fila}"` : todo,
        ),
      );
  }
}

/**
 * Cambia unas casillas, o agrega una fila. hojas: todas las del libro (leerHojas); una: la que se toca, con sus filas partidas en
 * datos y totales; cuales: las filas que cambian; cambia: [{ k, valor }].
 * Si una de las que cambian se calcula sola, la fórmula se queda y `resultados` dice cuánto da: [{ fila, k, da, igual, formula }].
 * Devuelve { datos, sola(fila, columna), baja, casillas, calculadas, sinCalcular, estiradas, resultados }.
 */
export function editarExcel(ruta, { hojas, una, datos, cuerpo, totales, cuales, cambia, nueva }) {
  if (!/\.xls[xm]$/i.test(ruta))
    throw new Error(
      di(
        'ese Excel se lee, pero no se cambia por dentro: solo un .xlsx. Que la persona lo abra y lo guarde como .xlsx, o pásale la tabla a uno nuevo: leer con --columnas y --en, y entregar con --como excel',
        'I can read that Excel file, but I can only change an .xlsx one. Have the person open it and save it as .xlsx, or put the table in a new one: leer with --columnas and --en, then entregar with --como excel',
      ),
    );
  const abierto = abrirLibro(ruta, hojas);
  const { partes, parte, todas, corre } = abierto;
  const libro = parte('xl/workbook.xml');
  const textos = parte('xl/sharedStrings.xml') ? textosCompartidos(comoTexto(parte('xl/sharedStrings.xml'))) : [];
  const esta = todas.find((x) => x.donde === una.donde);
  const { h, formulas } = esta;
  const renglon = (f) => una.renglones[una.filas.indexOf(f)];
  const solas = new Set(formulas.keys()); // antes de mover nada

  const filaDe = (n) => {
    let f = h.filas.find((x) => x.n === n);
    if (!f) {
      f = { n, abre: `<${h.pre}row r="${n}">`, celdas: [], resto: '' };
      const i = h.filas.findIndex((x) => x.n > n);
      h.filas.splice(i < 0 ? h.filas.length : i, 0, f);
    }
    return f;
  };
  const conAlgo = (c) => (c?.v ?? '') !== '';
  const poner = (n, k, valor, comoEsta) => {
    const f = filaDe(n);
    const i = f.celdas.findIndex((c) => c.k === k);
    const s = conAlgo(f.celdas[i]) ? f.celdas[i].s : (f.celdas[i]?.s ?? comoEsta); // la que ya decía algo conserva el suyo, también si no tenía ninguno
    const [cabeza, p, esCifra] = [
      `<${h.pre}c r="${letras(k)}${n}"${s === undefined ? '' : ` s="${s}"`}`,
      h.pre,
      typeof valor === 'number',
    ];
    const celda = {
      k,
      s,
      t: esCifra ? 'n' : 'inlineStr',
      v: String(valor),
      xml:
        valor === ''
          ? `${cabeza}/>`
          : esCifra
            ? `${cabeza}><${p}v>${valor}</${p}v></${p}c>`
            : `${cabeza} t="inlineStr"><${p}is><${p}t xml:space="preserve">${paraXml(valor)}</${p}t></${p}is></${p}c>`,
    };
    if (i >= 0) f.celdas[i] = celda;
    else {
      const j = f.celdas.findIndex((c) => c.k > k);
      f.celdas.splice(j < 0 ? f.celdas.length : j, 0, celda);
    }
    return celda;
  };
  /** El valor como lo guardaría Excel en esa columna: una cifra como número; una fecha o una hora, como su número. */
  const paraExcel = (k, valor) => {
    const vecinas = datos.map((f) => f[k]).filter((x) => x !== '' && x !== undefined);
    const hora = /^(?:(\d{4}-\d{2}-\d{2})[ T])?(\d{1,2}(?::.*|\s*[ap].*))$/i.exec(valor.trim());
    const deHora =
      hora &&
      vecinas.some((x) => (hora[1] ? /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/ : /^\d{2}:\d{2}$/).test(x)) &&
      h.filas.some((f) => f.celdas.some((c) => c.k === k && c.t === 'n' && c.v && !Number.isInteger(Number(c.v))));
    const parte = deHora ? parteDelDia(hora[2]) : null;
    if (parte !== null) return (hora[1] ? leerCifra(hora[1]).v - corre : 0) + parte;
    const c = leerCifra(valor);
    if (c?.tipo === 'fecha')
      return !vecinas.length || vecinas.some((x) => /^\d{4}-\d{2}-\d{2}/.test(x)) ? c.v - corre : valor;
    return c && (!vecinas.length || vecinas.some((x) => typeof x === 'number'))
      ? CRUDO.test(valor)
        ? Number(valor)
        : c.v
      : valor;
  };
  /** Una casilla que estaba vacía toma el formato de la más cercana de su columna, entre las filas de datos. */
  const deDatos = new Set(datos.map(renglon));
  const estiloCerca = (n, k) => {
    const l = h.filas
      .filter((x) => deDatos.has(x.n))
      .flatMap((x) => x.celdas.filter((y) => y.k === k).map((y) => ({ y, lejos: Math.abs(x.n - n) })))
      .sort((a, b) => a.lejos - b.lejos);
    return (l.find(({ y }) => conAlgo(y)) ?? l.find(({ y }) => y.s !== undefined))?.y.s;
  };

  const FORMULA = new RegExp(`<${h.pre}f(?:\\s[^>]*?)?(?:/>|>[^<]*</${h.pre}f>)`);
  const deMatriz = h.filas.some((f) => f.celdas.some((c) => c.f?.tipo === 'array' || c.f?.tipo === 'dataTable'));
  /** Las fórmulas de esta hoja, cada una completa en su casilla: las que se arrastraron dependen de la primera, y ya no son iguales. */
  const escribirFormulas = () => {
    for (const f of h.filas)
      for (const c of f.celdas)
        if (c.f)
          c.xml = c.xml.replace(FORMULA, () => `<${h.pre}f>${paraXml(formulas.get(`${f.n},${c.k}`))}</${h.pre}f>`);
  };
  const releerLasOtras = () => {
    for (const x of todas)
      if (x !== esta) {
        x.h = desarmar(comoTexto(parte(x.donde)));
        x.formulas = formulasDe(x.h);
      }
  };

  const [tocadas, solitas] = [[], []];
  let [nuevaEn, bajo, estiradas] = [0, false, 0];
  if (nueva) {
    const ultima = renglon(datos.at(-1) ?? una.filas.at(-1));
    nuevaEn = ultima + 1;
    bajo = totales.some((f) => cuerpo.indexOf(f) > cuerpo.indexOf(datos.at(-1)));
    if (bajo) {
      // Hay un total: se mete una fila, como en Excel. Lo de abajo baja uno y las sumas se estiran
      if (deMatriz)
        throw new Error(
          di(
            'esa hoja tiene fórmulas de matriz: no le meto filas. Que la persona inserte la fila en su Excel, y tú la llenas con --donde',
            "that sheet has array formulas: I won't insert rows. Have the person insert the row in Excel, and you fill it with --donde",
          ),
        );
      const como = { en: nuevaEn, desde: renglon(datos[0]), nombre: una.nombre };
      const eran = [...formulas];
      formulas.clear();
      for (const [c, f] of eran) {
        const [i, k] = c.split(',').map(Number);
        formulas.set(`${i >= nuevaEn ? i + 1 : i},${k}`, empujar(f, como));
      }
      for (const f of h.filas) {
        if (f.n >= nuevaEn) {
          f.n++;
          f.abre = f.abre.replace(/\sr="\d+"/, ` r="${f.n}"`);
        }
        for (const c of f.celdas) c.xml = c.xml.replace(/^(<(?:\w+:)?c\s(?:[^>]*?\s)?r="[A-Z]+)\d+"/, `$1${f.n}"`);
      }
      escribirFormulas();
      h.despues = empujarTodo(h.despues, como, true);
      empujarElLibro(partes, una.donde, como);
      releerLasOtras();
    } else {
      if (h.filas.some((f) => f.n === nuevaEn && f.celdas.some((c) => c.v !== undefined || c.f)))
        throw new Error(
          di(
            'justo debajo de esa tabla hay otra cosa escrita',
            "there's something else written right below that table",
          ),
        );
      crecerTablas(partes, una.donde, nuevaEn);
      // Un conteo en otra hoja o un resumen al lado que miraba hasta la última fila ahora cuenta también la nueva
      const como = { en: nuevaEn, desde: renglon(datos[0] ?? una.filas.at(-1)), nombre: una.nombre, alFinal: true };
      const eran = todas.map((x) => new Map(x.formulas));
      if (!deMatriz) {
        for (const [c, f] of formulas) formulas.set(c, empujar(f, como));
        if ([...formulas].some(([c, f]) => f !== eran[todas.indexOf(esta)].get(c))) escribirFormulas();
        h.despues = empujarTodo(h.despues, como, true); // listas para escoger, colores según el valor, filtros
      }
      empujarElLibro(partes, una.donde, como);
      releerLasOtras();
      estiradas = todas.reduce((n, x, i) => n + [...x.formulas].filter(([c, f]) => f !== eran[i].get(c)).length, 0);
    }
    const modelo = h.filas.find((f) => f.n === ultima)?.celdas ?? [];
    for (const c of cambia) {
      poner(nuevaEn, c.k, paraExcel(c.k, c.valor), modelo.find((x) => x.k === c.k)?.s);
      tocadas.push([nuevaEn, c.k]);
    }
    // Una columna que se calcula se sigue calculando: la fórmula baja una fila, igual que al arrastrarla
    for (const x of modelo)
      if (x.f && !cambia.some((c) => c.k === x.k) && formulas.get(`${ultima},${x.k}`)) {
        const texto = correr(formulas.get(`${ultima},${x.k}`), 1, 0);
        const celda = poner(nuevaEn, x.k, 0, x.s);
        celda.f = { texto };
        celda.xml = celda.xml.replace(`<${h.pre}v>`, () => `<${h.pre}f>${paraXml(texto)}</${h.pre}f><${h.pre}v>`);
        formulas.set(`${nuevaEn},${x.k}`, texto);
        tocadas.push([nuevaEn, x.k]);
      }
  } else {
    // La que se calcula sola se queda con su fórmula: se cambian las demás y se mira cuánto da
    for (const [fila, f] of cuales.entries())
      for (const c of cambia) {
        const [n, cual] = [renglon(f), `${renglon(f)},${c.k}`];
        if (formulas.has(cual)) {
          if (cambia.every((x) => formulas.has(`${n},${x.k}`)))
            throw new Error(
              di(
                `esa casilla se calcula sola (=${formulas.get(cual)}): cambia lo que la alimenta`,
                `that cell works itself out (=${formulas.get(cual)}): change what feeds it`,
              ),
            );
          solitas.push({ fila, n, k: c.k, pedia: paraExcel(c.k, c.valor), formula: formulas.get(cual) });
          continue;
        }
        poner(n, c.k, paraExcel(c.k, c.valor), estiloCerca(n, c.k));
        tocadas.push([n, c.k]);
      }
  }

  // Qué depende de lo que cambió, en cualquier hoja, y qué depende de eso
  const fichas = fichasDe(abierto).map((f) => ({ ...f, zonas: zonasDe(f.lista, f.x.nombre) }));
  const porCalcular = new Map(
    fichas.filter((f) => f.x === esta && nueva && f.c.startsWith(`${nuevaEn},`)).map((f) => [f.cual, f]),
  );
  for (let frente = tocadas.map(([n, k]) => ({ hoja: una.nombre, n, k })); frente.length;) {
    const mira = (z) =>
      frente.some(
        (t) =>
          mismaHoja(z.hoja, t.hoja) && t.n >= z.desde[0] && t.n <= z.hasta[0] && t.k >= z.desde[1] && t.k <= z.hasta[1],
      );
    const nuevas = fichas.filter((f) => !porCalcular.has(f.cual) && (!f.zonas || f.zonas.some(mira)));
    for (const f of nuevas) porCalcular.set(f.cual, f);
    frente = nuevas.map((f) => {
      const [n, k] = f.c.split(',').map(Number);
      return { hoja: f.x.nombre, n, k };
    });
  }

  // Y lo que venía sin resultado: contarlo como cero daría un total que no es
  const deAntes = new Set();
  for (const f of fichas)
    if (f.falta && !porCalcular.has(f.cual)) {
      porCalcular.set(f.cual, f);
      deAntes.add(f.cual);
    }

  // Cuánto da ahora. Lo que no cambió se toma como Excel lo dejó
  const valorDe = calculadora(abierto, porCalcular, textos);
  const resultados = solitas.map(({ n, pedia, ...x }) => {
    let da = null;
    try {
      da = valorDe(esta, n, x.k);
    } catch {
      /* la calcula Excel al abrir */
    }
    return {
      ...x,
      da,
      igual:
        typeof da === 'number' && typeof pedia === 'number'
          ? Math.abs(da - pedia) < 1e-6
          : String(da ?? '')
              .trim()
              .toLowerCase() === String(pedia).trim().toLowerCase(),
    };
  });
  let [calculadas, sinCalcular] = [0, 0];
  for (const x of todas) {
    if (x !== esta && ![...porCalcular.values()].some((f) => f.x === x)) continue;
    const p = x.h.pre;
    const [VALOR, TRAS] = [
      new RegExp(`<${p}v(?:\\s[^>]*)?>[^<]*</${p}v>|<${p}v/>`),
      new RegExp(`</${p}f>|<${p}f\\s[^>]*?/>`),
    ];
    for (const f of x.h.filas)
      for (const c of f.celdas) {
        const cual = `${x.nombre}|${f.n},${c.k}`;
        if (!porCalcular.has(cual)) continue;
        let v = null;
        try {
          v = valorDe(x, f.n, c.k);
        } catch {
          /* la calcula Excel al abrir */
        }
        if (deAntes.has(cual)) {
          if (v === null) continue;
        } else if (v === null) sinCalcular++;
        else calculadas++;
        const tipo = typeof v === 'string' ? ' t="str"' : typeof v === 'boolean' ? ' t="b"' : '';
        c.xml = c.xml
          .replace(VALOR, '')
          .replace(/^(<(?:\w+:)?c\s[^>]*?)\s+t="[^"]*"/, '$1')
          .replace(/^(<(?:\w+:)?c\s[^>]*)>/, (_, a) => `${a}${tipo}>`)
          .replace(TRAS, (todo) =>
            v === null ? todo : `${todo}<${p}v>${paraXml(typeof v === 'boolean' ? Number(v) : v)}</${p}v>`,
          );
      }
    guardar(parte(x.donde), armar(x.h));
  }
  if (fichas.length) {
    const l = comoTexto(libro);
    guardar(
      libro,
      /<(?:\w+:)?calcPr\b/.test(l)
        ? l.replace(/(<(?:\w+:)?calcPr\b)((?:(?!fullCalcOnLoad)[^>])*?)(\s*\/?>)/, '$1$2 fullCalcOnLoad="1"$3')
        : l.replace(
            /([\s\S]*)(<\/((?:\w+:)?)(?:sheets|externalReferences|definedNames)>)/,
            (_, a, b, p) => `${a}${b}<${p}calcPr fullCalcOnLoad="1"/>`,
          ),
    );
    if (nueva) {
      // la lista de fórmulas del libro ya no está completa, y Excel la vuelve a hacer
      for (const p of partes)
        if (/^\[Content_Types\]\.xml$|^xl\/_rels\/workbook\.xml\.rels$/.test(p.nombre))
          guardar(p, comoTexto(p).replace(/<(?:Override|Relationship)\s[^>]*calcChain[^>]*\/>/g, ''));
      const i = partes.findIndex((p) => p.nombre === 'xl/calcChain.xml');
      if (i >= 0) partes.splice(i, 1);
    }
  }
  return {
    datos: crearZip(partes),
    sola: (f, k) => solas.has(`${renglon(f)},${k}`),
    baja: bajo ? nuevaEn : Infinity,
    casillas: new Set([...tocadas.map((t) => `${una.nombre}|${t}`), ...porCalcular.keys()]),
    calculadas,
    sinCalcular,
    estiradas,
    resultados,
  };
}

/** ¿Quedó solo lo que se pidió? Compara dos lecturas del mismo Excel, casilla por casilla. `baja`: desde qué fila se corrió todo uno. */
export function soloCambio(antes, despues, nombre, { casillas, baja }) {
  const todas = (hojas, corrida = Infinity) =>
    new Map(
      hojas.flatMap((h) =>
        h.filas.flatMap((f, i) => {
          const n = h.renglones[i] + (h.nombre === nombre && h.renglones[i] >= corrida ? 1 : 0);
          return f.flatMap((v, k) => (v === '' ? [] : [[`${h.nombre}|${n},${k}`, String(v)]]));
        }),
      ),
    );
  const [a, d] = [todas(antes, baja), todas(despues)];
  return [...new Set([...a.keys(), ...d.keys()])].every((c) => a.get(c) === d.get(c) || casillas.has(c));
}
