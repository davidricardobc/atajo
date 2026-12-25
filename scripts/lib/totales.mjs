// Las tablas de un borrador, con sus cuentas hechas.
//
// - La fila «Total» que quedó vacía se suma sola: una planilla con el total en blanco no sirve, y sumarla a ojo es como salen mal.
// - En un Word o un PDF no hay fórmulas: donde el borrador dice =B2*C2 va la cifra, escrita como las demás de esa tabla.
// - No se suma lo que no se puede: el precio de una sola cosa, un porcentaje, una fecha, un código.

import { PARECE_NUMERO, soloTexto } from './documento.mjs';
import { calcular, deTextos } from './formulas.mjs';
import { di } from './idiomas.mjs';
import { conMiles, esCodigo, esTotal, lector } from './numeros.mjs';
import { region } from './region.mjs';
import { deQueSon } from './renglon.mjs';
import { esFormula, formula, letra, muestraDe } from './xlsx.mjs';

const columna = (l) => [...l].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const sinTextos = (t) => formula(t).replace(/"[^"]*"/g, '');

// Lo que vale una sola, y lo que nadie suma aunque sea un número
const DE_UNA =
  /(?<!\p{L})(?:unit\p{L}*|c\/u|cada|each|tarifas?|rates?|por|per|edad|age|a[ñn]o|year|mesa|table|piso|floor|nota|grade|promedio|average)(?!\p{L})/iu;
const POR = /\$?([A-Z]{1,2})\$?\d+\s*\*\s*\$?([A-Z]{1,2})\$?\d+/g;

/** Las columnas que traen lo que vale una sola: en 8 × $34.000 = $272.000 se suma el total, no los $34.000. */
function deUnaSola(titulos, datos, leer) {
  const son = deQueSon(titulos, datos, leer, -1);
  const pares = datos.flatMap((f) =>
    f.flatMap((c) =>
      esFormula(String(c ?? ''))
        ? [...formula(String(c)).matchAll(POR)].map((m) => [columna(m[1]), columna(m[2])])
        : [],
    ),
  );
  const n = datos.map((f) => titulos.map((_, k) => leer(f[k], k)?.v ?? null));
  const cifras = [...son.keys()].filter((k) => son[k].tipo === 'numero').slice(0, 10);
  for (const a of cifras)
    for (const b of cifras)
      for (const c of cifras) {
        if (a >= b || c === a || c === b) continue;
        const casos = n.filter((f) => f[a] !== null && f[b] !== null && f[c] !== null);
        if (
          casos.length > 1 &&
          casos.every((f) => Math.abs(f[a] * f[b] - f[c]) < 0.011) &&
          casos.some((f) => f[a] !== 1 && f[b] !== 1)
        )
          pares.push([a, b]);
      }
  const plata = (k) => son[k]?.plata || datos.some((f) => leer(f[k], k)?.signo);
  return new Set(pares.map(([a, b]) => (plata(a) && !plata(b) ? a : b)));
}

/** La fila «Total» vacía, mandada a sumar: { filas, vacia: su nombre si no se pudo }. Si ya trae algo, no se toca. */
export function conTotales(filas) {
  const [titulos = [], ...cuerpo] = filas;
  const totales = cuerpo.filter((f) =>
    esTotal(
      f.map((c) => String(c ?? '')),
      cuerpo,
    ),
  );
  const fila = totales[0];
  const nombre = fila?.findIndex((c) => String(c ?? '').trim()) ?? -1;
  if (
    totales.length !== 1 ||
    fila !== cuerpo.at(-1) ||
    cuerpo.length < 3 ||
    fila.some((c, k) => k !== nombre && String(c ?? '').trim())
  )
    return { filas };
  const datos = cuerpo.slice(0, -1);
  const leer = lector(datos, titulos);
  const hoja = deTextos(filas, formula, leer);
  const deUna = deUnaSola(titulos, datos, leer);
  const suma = titulos.map((titulo, k) => {
    if (k <= nombre || deUna.has(k) || DE_UNA.test(titulo ?? '')) return '';
    const van = datos.map((f, i) => ({ t: String(f[k] ?? '').trim(), j: i + 1 })).filter((x) => x.t);
    if (
      van.length < 2 ||
      esCodigo(
        titulo,
        van.map((x) => leer(x.t, k)),
      )
    )
      return '';
    const seSuma = ({ t, j }) =>
      esFormula(t)
        ? typeof calcular(formula(t), hoja) === 'number' &&
          !['fecha', 'porcentaje'].includes(muestraDe(t, filas, leer)?.c.tipo) &&
          !/\/\s*\$?[A-Z]/.test(sinTextos(t))
        : ['dinero', 'numero'].includes(leer(t, k)?.tipo);
    return van.every(seSuma) ? `=SUM(${letra(k)}2:${letra(k)}${datos.length + 1})` : '';
  });
  if (!suma.some(Boolean)) return { filas, vacia: String(fila[nombre]).trim() };
  return { filas: [titulos, ...datos, titulos.map((_, k) => (k === nombre ? fila[k] : suma[k]))] };
}

/** Un valor escrito como esa muestra: con su signo donde ella lo pone, sus miles y sus decimales. */
function comoLaMuestra(v, muestra, leer, k) {
  if (typeof v === 'boolean') return v ? di('Sí', 'Yes') : 'No';
  if (typeof v !== 'number') return String(v);
  const { t = '', c, k: suya = k } = muestra ?? {};
  if (c?.tipo === 'fecha') {
    const f = new Date(Math.round((v - 25569) * 864e5));
    return /^\d{4}-/.test(t)
      ? f.toISOString().slice(0, 10)
      : f.toLocaleDateString(region(), { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' });
  }
  const decimal = leer.decimal(suya);
  if (c?.tipo === 'porcentaje') {
    const p = Math.round(v * 1000) / 10;
    return `${conMiles(p, Number.isInteger(p) ? c.decimales : Math.max(1, c.decimales), decimal)}${/\s%$/.test(t) ? ' %' : '%'}`;
  }
  const [, antes = '', detras = ''] = c?.signo
    ? (/^\(?-?\s*([^\d-]*?)-?\s*\d[\d.,\s]*?((?:\s?[^\d.,\s)]+)?)\)?$/.exec(t) ?? [])
    : [];
  const x = Math.round(v * 100) / 100;
  const decimales = Number.isInteger(x) ? (c?.decimales ?? 0) : Math.max(2, c?.decimales ?? 0);
  const dicho =
    c?.signo || c?.miles || Math.abs(x) >= 10_000
      ? conMiles(Math.abs(x), decimales, decimal)
      : Math.abs(x).toLocaleString(decimal === '.' ? 'en-US' : decimal === ',' ? 'es-CO' : region(), {
          useGrouping: false,
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
        });
  return `${x < 0 ? '-' : ''}${antes}${dicho}${detras}`;
}

/** La tabla sin fórmulas: cada una es ya su cifra. { filas, totales: la fila de total que se sumó aquí, malas: las que no se pudieron }. */
export function resuelta(filas) {
  const { filas: con, vacia } = conTotales(filas);
  if (!con.some((f) => f.some((t) => esFormula(String(t ?? ''))))) return { filas, vacia, malas: [] };
  const [titulos, ...cuerpo] = con;
  const leer = lector(cuerpo, titulos);
  const hoja = deTextos(con, formula, leer);
  const malas = [];
  const enSuColumna = titulos.map((_, k) => {
    for (const f of cuerpo) {
      const t = String(f[k] ?? '').trim();
      const c = t && !esFormula(t) ? leer(t, k) : null;
      if (c) return { t, k, c };
    }
    return null;
  });
  const listas = con.map((f, j) =>
    f.map((x, k) => {
      const t = String(x ?? '').trim();
      if (!j || !esFormula(t)) return x;
      const v = calcular(formula(t), hoja);
      if (v === null) {
        malas.push(t);
        return x;
      }
      return comoLaMuestra(v, enSuColumna[k] ?? muestraDe(t, con, leer, { titulo: titulos[k] }), leer, k);
    }),
  );
  const suma =
    con !== filas
      ? listas
          .at(-1)
          .map((t, k) => (t && con.at(-1)[k] !== t ? `${titulos[k]} ${t}` : ''))
          .filter(Boolean)
      : [];
  return { filas: listas, vacia, malas, suma };
}

/** Las tablas de un documento, resueltas ahí mismo, para Word y PDF. Devuelve lo que hay que decir: { vacias, sueltas }; en un Excel, solo lo primero. */
export function resolverTablas(doc) {
  const [vacias, sueltas] = [[], []];
  for (const b of doc.bloques.filter((x) => x.t === 'tabla' && !x.firmas)) {
    const antes = b.filas.map((f) => f.map((en) => soloTexto(en).trim()));
    const { filas, vacia, malas, suma = [] } = resuelta(antes);
    if (vacia)
      vacias.push(
        di(
          `Ojo: la fila «${vacia}» quedó vacía. Escribe la cifra, o una fórmula como =SUM(B2:B9).`,
          `Heads up: the "${vacia}" row is empty. Write the figure, or a formula such as =SUM(B2:B9).`,
        ),
      );
    if (malas.length)
      sueltas.push(
        di(
          `Ojo: no pude resolver ${[...new Set(malas)].slice(0, 3).join(', ')}: ahí va la cifra.`,
          `Heads up: I couldn't work out ${[...new Set(malas)].slice(0, 3).join(', ')}: put the figure there.`,
        ),
      );
    if (suma.length)
      sueltas.push(
        di(
          `La fila «${filas.at(-1).find(Boolean)}» se sumó sola: ${suma.join(' · ')}.`,
          `The "${filas.at(-1).find(Boolean)}" row added itself up: ${suma.join(' · ')}.`,
        ),
      );
    b.filas = b.filas.map((f, j) =>
      f.map((en, k) => {
        if (filas[j][k] === antes[j][k]) return en;
        if (b.lados[k] === 'izquierda' && PARECE_NUMERO.test(filas[j][k])) b.lados[k] = 'derecha';
        return [{ ...(en[0] ?? {}), texto: filas[j][k] }];
      }),
    );
  }
  return { vacias, sueltas };
}
