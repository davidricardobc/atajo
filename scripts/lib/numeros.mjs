// Leer cifras y fechas como las escribe la gente ($ 1.200.000, 45 %, 22/12/2026) y revisar que las sumas de una tabla cuadren.
//
// "2.125" son dos mil o son dos y pico, y "11/10/2026" es octubre o es noviembre: una celda sola no lo dice. Lo dice su
// columna, o el resto de la tabla. Si tampoco, se lee como se acostumbra y queda en `dudas`, para preguntarle a la persona.

import { soloTexto } from './documento.mjs';
import { mesPrimeroAqui } from './fechas.mjs';
import { di } from './idiomas.mjs';
import { decimalDeAqui, region } from './region.mjs';

const MONEDA =
  /^(-)?\s*(?:(COP|USD|MXN|PEN|CLP|ARS|UYU|GTQ|CRC|BRL|EUR|GBP|US\$|R\$|S\/\.?|Q|₡|[$€£])\s*([$€£])?)?\s*(-)?\s*([\d.,\s]*\d)\s*(%|COP|USD|MXN|PEN|CLP|ARS|EUR|€)?$/i;
const GRUPOS = /^(?:\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d{1,3}(?:,\d{3})+(?:\.\d+)?)$/;
const UNA_COMA = /^(\d+)([.,])(\d+)$/;
const FECHA = /^(?:(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})|(\d{1,2})([-/.])(\d{1,2})\5(\d{4}))(?=$|[ T])/;
const mayor = (l, f) => l.reduce((m, x) => Math.max(m, f(x)), 0); // Math.max(...l) se cae con una tabla larga

/** "2.125" o "2,125": la única forma que no se entiende sola. "0.375" sí, porque nadie escribe los miles con un cero adelante. */
const dudosa = (s) => {
  const m = UNA_COMA.exec(s);
  return m && m[3].length === 3 && m[1].length <= 3 && m[1][0] !== '0' ? m[2] : '';
};

/** '1.234.567,5', '1,234,567.5' o '3,5' → { n, decimales, miles }. `decimal`: qué signo separa los decimales, si ya se sabe. */
function cifra(t, decimal) {
  const s = t.replace(/\s/g, '');
  const miles = GRUPOS.test(s) && !/^0[.,]/.test(s) && !(dudosa(s) && dudosa(s) === decimal);
  if (!miles && !/^\d+(?:[.,]\d+)?$/.test(s)) return null;
  const ultimo = miles
    ? s.includes('.') && s.includes(',')
      ? Math.max(s.lastIndexOf('.'), s.lastIndexOf(','))
      : -1
    : s.search(/[.,]/);
  const parte = ultimo === -1 ? '' : s.slice(ultimo + 1);
  return {
    n: Number(`${(ultimo === -1 ? s : s.slice(0, ultimo)).replace(/[.,]/g, '')}.${parte || 0}`),
    decimales: Math.min(4, parte.length),
    miles,
  };
}

/** Una fecha, sola o con su hora detrás: [año, mes, día], o null si no lo es o ese día no existe. */
export function leerFecha(texto, mesPrimero = false) {
  const m = FECHA.exec(String(texto).trim());
  if (!m) return null;
  const [a, mes, d] = (m[1] ? [m[1], m[2], m[3]] : [m[7], ...(mesPrimero ? [m[4], m[6]] : [m[6], m[4]])]).map(Number);
  const f = new Date(Date.UTC(a, mes - 1, d));
  return f.getUTCMonth() === mes - 1 && f.getUTCDate() === d ? [a, mes, d] : null;
}

/** Lee una celda: { v, tipo: 'numero'|'dinero'|'porcentaje'|'fecha', signo, detras: si lo escribe al final (1.250,00 €), decimales, miles } o null si es un texto. */
export function leerCifra(texto, { decimal, mesPrimero = false } = {}) {
  if (typeof texto === 'number')
    return {
      v: texto,
      tipo: 'numero',
      signo: '',
      decimales: Math.min(4, /\.(\d+)$/.exec(String(texto))?.[1].length ?? 0),
    };
  const t = String(texto)
    .trim()
    .replace(/^\((.+)\)$/, '-$1');
  const fecha = /^[\d/]+$|^\d{4}-\d{2}-\d{2}$/.test(t) && leerFecha(t, mesPrimero);
  if (fecha)
    return {
      v: Math.round(Date.UTC(fecha[0], fecha[1] - 1, fecha[2]) / 864e5) + 25569,
      tipo: 'fecha',
      signo: '',
      decimales: 0,
      mesPrimero,
    };
  if (!t || /^[+0]\d/.test(t)) return null; // 0057, +57 300…: es un código o un teléfono
  const m = MONEDA.exec(t);
  const [, menos1, antes, antes2, menos2, crudo, despues] = m ?? [];
  // Nadie cobra un impuesto del 8.125 mil por ciento
  const c = m && cifra(crudo, (despues === '%' && dudosa(crudo.trim())) || decimal);
  if (!c) return null;
  const v = menos1 || menos2 ? -c.n : c.n;
  const { decimales, miles } = c;
  if (despues === '%') return { v: Number((v / 100).toPrecision(15)), tipo: 'porcentaje', signo: '', decimales };
  const signo = antes ? `${antes}${antes2 ?? ''}` : (despues ?? '');
  if (!signo && crudo.replace(/\D/g, '').length > 11) return null; // una cuenta de banco, un NIT largo
  return { v, tipo: signo ? 'dinero' : 'numero', signo, detras: Boolean(signo && !antes), decimales, miles };
}

/** Lo que unas celdas dejan claro: { decimales y miles: los signos vistos en cada oficio, plata, dudosas, diaPrimero, mesPrimero, fechas }. */
function pistas(celdas) {
  const p = { decimales: new Set(), miles: new Set(), plata: new Map(), dudosas: [], fechas: [] };
  for (const celda of celdas) {
    if (typeof celda !== 'string' || !/\d[./,-]\d/.test(celda)) continue;
    const t = celda.trim();
    const f = FECHA.exec(t);
    if (f) {
      if (f[4]) {
        if (Number(f[4]) > 12) p.diaPrimero = true;
        else if (Number(f[6]) > 12) p.mesPrimero = true;
        else if (f[4] !== f[6]) p.fechas.push(t);
      }
      continue;
    }
    const m = MONEDA.exec(t.replace(/^\((.+)\)$/, '$1'));
    const s = m?.[5].replace(/\s/g, '');
    if (!s || !cifra(s) || /^0\d/.test(s)) continue;
    const duda = dudosa(s);
    // La plata no lleva tres decimales. En inglés sí, a veces (la gasolina a $3.459), y ahí el punto ya es decimal
    if (duda) {
      if (m[6] === '%') continue;
      if ((m[2] || m[6]) && (duda === ',' || !di(false, true) || s.endsWith('00'))) p.plata.set(duda, t);
      else p.dudosas.push(t);
      continue;
    }
    const signos = s.match(/[.,]/g) ?? [];
    if (!signos.length) continue;
    const ultimo = signos.at(-1);
    if (signos.length === 1 || !signos.every((x) => x === ultimo)) p.decimales.add(ultimo);
    if (signos.length > 1) p.miles.add(signos[0]);
  }
  return p;
}
const otro = (s) => (s === '.' ? ',' : '.');
/** El signo de los decimales según esas pistas. undefined si no lo dicen; null si se contradicen. */
function decimalDe({ decimales, miles }) {
  const dicen = new Set([...decimales, ...[...miles].map(otro)]);
  return dicen.size > 1 ? null : [...dicen][0];
}

/**
 * Cómo leer una tabla (filas sin los títulos). Devuelve leer(celda, columna), igual que leerCifra pero sabiendo cómo escribe
 * esa columna; con leer.fecha(celda, columna) y leer.dudas(columnas), lo que hay que preguntar.
 */
export function lector(filas, titulos = []) {
  const ingles = di(false, true);
  const conPunto = ingles || decimalDeAqui() === '.'; // en México o en Perú, 2,125 son dos mil
  const ancho = mayor(filas, (f) => f.length);
  const columnas = Array.from({ length: ancho }, (_, k) => pistas(filas.map((f) => f[k])));
  const todo = pistas([]);
  for (const c of columnas) {
    for (const k of ['decimales', 'miles']) for (const s of c[k]) todo[k].add(s);
    for (const [s, t] of c.plata) todo.plata.set(s, t);
    todo.diaPrimero ||= c.diaPrimero;
    todo.mesPrimero ||= c.mesPrimero;
  }
  const dePlata = ({ plata }) => (plata.size === 1 ? otro([...plata.keys()][0]) : undefined);
  const revuelto = decimalDe(todo) === null || todo.plata.has(decimalDe(todo));
  const deTodo = revuelto ? undefined : (decimalDe(todo) ?? dePlata(todo));
  const como = columnas.map((c) => {
    const suyo = decimalDe(c) === undefined ? dePlata(c) : decimalDe(c);
    const raras = [...c.dudosas, ...(c.plata.has(suyo) ? [c.plata.get(suyo)] : [])]; // "$ 1.5" al lado de "$ 2.125"
    const decimal = suyo ?? deTodo ?? (conPunto ? '.' : undefined);
    const orden = c.diaPrimero || c.mesPrimero ? c : todo;
    const claro = Boolean(orden.diaPrimero) !== Boolean(orden.mesPrimero);
    return {
      decimal,
      mesPrimero: claro ? Boolean(orden.mesPrimero) : mesPrimeroAqui(),
      rara: raras[0],
      sinCifra: raras.length > 0 && (suyo === null || decimal === undefined || (revuelto && !c.miles.size)),
      sinFecha: c.fechas.length > 0 && !claro && (ingles || Boolean(orden.mesPrimero)),
    };
  });
  const leer = (t, k) => leerCifra(t ?? '', como[k]);
  leer.fecha = (t, k) => {
    const f = leerFecha(t ?? '', como[k]?.mesPrimero);
    return f ? `${f[0]}-${String(f[1]).padStart(2, '0')}-${String(f[2]).padStart(2, '0')}` : '';
  };
  leer.decimal = (k) => como[k]?.decimal;
  leer.dudas = (cuales = como.keys()) =>
    [...new Set(cuales)].flatMap((k) => {
      if (!como[k]) return [];
      const en = titulos[k] ? di(` en «${titulos[k]}»`, ` in "${titulos[k]}"`) : '';
      const [x, f] = [como[k].rara, columnas[k].fechas[0]];
      const n = como[k].sinCifra ? Math.abs(leer(x, k).v) : 0;
      const comoMiles = Number.isInteger(n) && n > 999; // "lo leí como 2.125" diría lo mismo que la duda
      return [
        como[k].sinCifra &&
          di(
            `no es claro si "${x}"${en} lleva miles o decimales: lo leí ${comoMiles ? 'en miles' : 'con decimales'}. Pregúntale`,
            `it isn't clear if "${x}"${en} has thousands or decimals: I read it with ${comoMiles ? 'thousands' : 'decimals'}. Ask them`,
          ),
        como[k].sinFecha &&
          di(
            `no es claro si "${f}"${en} empieza por el día o por el mes: lo leí como ${leer.fecha(f, k)}. Pregúntale`,
            `it isn't clear if "${f}"${en} starts with the day or the month: I read it as ${leer.fecha(f, k)}. Ask them`,
          ),
      ].filter(Boolean);
    });
  return leer;
}

/** 112500 → "112.500". `decimal`: el signo que los separa en esa tabla; si no se sabe, como se escribe donde vive. */
export const conMiles = (n, decimales = 0, decimal) =>
  n.toLocaleString(decimal === '.' ? 'en-US' : decimal === ',' ? 'es-CO' : region(), {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  });

/** La cifra ya escrita, con su signo donde esa persona lo pone: "$ 1.250" o "1.250 €". */
export const conSigno = (cifra, { signo, detras } = {}) =>
  !signo ? cifra : detras ? `${cifra} ${signo}` : `${signo} ${cifra}`;

const decir = (n, decimales = 0) =>
  n.toLocaleString(region(), { minimumFractionDigits: decimales, maximumFractionDigits: Math.max(decimales, 4) });

const TOTAL = /^(?:gran\s+|grand\s+|sub\s*-?\s*)?total(?:es|s)?(?![\p{L}\d])/iu;
const SUBTOTAL = /^sub\s*-?\s*total/i;
const DE_TOTAL =
  /^(?:general|final|net[oa]?|brut[oa]|gross|due|amount|cost|price|sales|expenses|income|tax|iva|cop|usd|q[1-4]|enero|febrero|marzo|abril|mayo|junio|julio|agosto|sept?iembre|octubre|noviembre|diciembre|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?!\p{L})/iu;
/** ¿Esa fila es un total? "Total a pagar" sí; "Total Energies" es un cliente, salvo que le falten celdas que las demás traen. */
export function esTotal(fila, filas = []) {
  const nombre = String(fila.find((x) => String(x ?? '').trim()) ?? '').trim();
  const m = TOTAL.exec(nombre);
  if (!m) return false;
  const sigue = nombre.slice(m[0].length).trim();
  if (!/^\p{Lu}/u.test(sigue) || nombre === nombre.toUpperCase() || DE_TOTAL.test(sigue)) return true;
  const llenas = (f) => f.filter((x) => String(x ?? '').trim()).length;
  return filas.length > 1 && filas.filter((f) => f !== fila && llenas(f) > llenas(fila)).length > filas.length / 2;
}

const RESTA = /^(?:-\s*)?(?:descuento|menos|retenci[oó]n|discount|less|withholding)(?!\p{L})/iu;
const A_VECES_RESTA = /^(?:-\s*)?(?:anticipo|abono|deposit|down payment|advance|credit)(?!\p{L})/iu; // "Anticipo, Saldo, Total" se suman; "Total, Anticipo, Total a pagar" no

/**
 * Las filas de una tabla que dicen "Total" o "Subtotal" y no cuadran con lo que tienen encima.
 * filas: [[texto]], sin la de títulos. Devuelve { malas: [{ fila, columna, dice, da }], buenas: las que sí, con las filas que suman }.
 */
export function revisarSumas(filas, leer = lector(filas)) {
  const malas = [];
  const buenas = [];
  const resta = (i, anticipo) => {
    const de = String(filas[i][0]).trim();
    return RESTA.test(de) || (anticipo && A_VECES_RESTA.test(de));
  };
  const totales = filas.map((f, j) => (String(f[0] ?? '').trim() && esTotal(f, filas) ? j : -1)).filter((j) => j >= 0);
  for (let k = 1; k < mayor(filas, (f) => f.length); k++) {
    const cortes = []; // los totales de más arriba: { j, seccion }, si solo sumó lo suyo
    for (const j of totales) {
      const nombre = String(filas[j][0]).trim();
      const dicho = leer(filas[j][k], k);
      if (!dicho || dicho.tipo === 'fecha' || dicho.tipo === 'porcentaje') continue;
      const ultimo = cortes.at(-1)?.j ?? -1;
      const dentro = (desde, vale = () => true) => Array.from({ length: j - desde }, (_, i) => desde + i).filter(vale);
      const esCorte = (i) => cortes.some((c) => c.j === i);
      // Un total puede sumar solo su parte, seguir desde el de arriba, juntar los de cada parte o volver a sumarlo todo
      const parte = dentro(ultimo + 1);
      const seguido = ultimo === -1 ? parte : dentro(ultimo);
      const juntos =
        ultimo === -1
          ? parte
          : dentro(0, (i) => i > ultimo || (esCorte(i) && SUBTOTAL.test(String(filas[i][0]).trim())));
      const natural =
        SUBTOTAL.test(nombre) && parte.length > 1
          ? parte
          : !SUBTOTAL.test(nombre) && cortes.at(-1)?.seccion && cortes.length > 1
            ? juntos
            : seguido;
      const cuentas = [natural, seguido, parte, juntos, dentro(0, (i) => !esCorte(i))].flatMap((cuales) =>
        [true, false].map((anticipoResta) => {
          const sumandos = [];
          for (const i of cuales) {
            const x = leer(filas[i][k], k);
            if (x && x.tipo === dicho.tipo) sumandos.push([i, x.v > 0 && resta(i, anticipoResta) ? -x.v : x.v]);
            else if (String(filas[i][k] ?? '').trim() && !x) return null; // "por definir": no hay cómo sumar
          }
          return { cuales, sumandos, da: sumandos.reduce((s, [, v]) => s + v, 0) };
        }),
      );
      const bien = cuentas.find(
        (c) => c?.sumandos.length && Math.abs(c.da - dicho.v) < 0.5 * 10 ** -dicho.decimales + 1e-9,
      );
      if (bien) {
        if (bien.sumandos.length > 1) buenas.push({ fila: j, columna: k, sumandos: bien.sumandos });
      } else if (cuentas[0]?.sumandos.length > 1)
        malas.push({
          fila: j,
          columna: k,
          nombre,
          dice: conSigno(decir(dicho.v, dicho.decimales), dicho),
          da: conSigno(decir(cuentas[0].da, dicho.decimales), dicho),
        });
      cortes.push({ j, seccion: (bien?.cuales ?? natural) === parte });
    }
  }
  return { malas, buenas };
}

/** Los avisos de unas tablas (la primera fila, los títulos), listos para leer: { sumas: las que no cuadran, dudas }. */
export function revisarTablas(tablas) {
  const [sumas, dudas] = [[], []];
  for (const [titulos, ...filas] of tablas) {
    const leer = lector(filas, titulos);
    for (const m of revisarSumas(filas, leer).malas)
      sumas.push(
        di(
          `${m.nombre}${titulos[m.columna] ? ` de «${titulos[m.columna]}»` : ''} dice ${m.dice} y la suma da ${m.da}`,
          `${m.nombre}${titulos[m.columna] ? ` in "${titulos[m.columna]}"` : ''} says ${m.dice} but it adds up to ${m.da}`,
        ),
      );
    dudas.push(
      ...leer.dudas(
        [...titulos.keys()].filter(
          (k) =>
            !esCodigo(
              titulos[k],
              filas.map((f) => leer(f[k], k)),
            ),
        ),
      ),
    );
  }
  return { sumas, dudas: [...new Set(dudas)] };
}

/** Las tablas de un documento, cada una con sus títulos encima (o vacíos, si no trae). */
const tablasDe = (doc) =>
  doc.bloques
    .filter((b) => b.t === 'tabla' && !b.firmas)
    .map((b) => {
      const filas = b.filas.map((f) => f.map((en) => soloTexto(en)));
      return b.titulos ? filas : [(filas[0] ?? []).map(() => ''), ...filas];
    });
export const revisarDocumento = (doc) => revisarTablas(tablasDe(doc));

/**
 * Qué se puede buscar en una columna: sus valores, si son pocos y se repiten («Listo, Pendiente»), o de qué día a qué día va. Sin esto,
 * se adivina: «Estado!=Completado» en una hoja que dice «Listo» trae las 237 filas. '' si no sirve para escoger filas.
 */
export function queHay(cuerpo, k, leer, pocos = 8) {
  const l = cuerpo.map((f) => String(f[k] ?? '').trim()).filter(Boolean);
  if (l.length < 4) return '';
  const vacias = cuerpo.length - l.length;
  const con = (t) => `${t}${vacias ? di(`; ${vacias} sin llenar`, `; ${vacias} blank`) : ''}`;
  const muestra = l.filter((_, i) => i % Math.ceil(l.length / 30) === 0);
  if (muestra.filter((t) => leer.fecha(t, k)).length > muestra.length * 0.8) {
    const dias = l
      .map((t) => leer.fecha(t, k))
      .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x))
      .sort();
    return dias.length && dias[0] !== dias.at(-1)
      ? con(di(`${dias[0]} a ${dias.at(-1)}`, `${dias[0]} to ${dias.at(-1)}`))
      : '';
  }
  const veces = new Map();
  for (const t of l) {
    veces.set(t, (veces.get(t) ?? 0) + 1);
    if (veces.size > pocos) return '';
  }
  const son = [...veces].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  return (son.length < 2 && !vacias) ||
    son.length * 3 > l.length ||
    son.some((t) => t.length > 24) ||
    son.every((t) => /^[\d.,$ ]+$/.test(t))
    ? ''
    : con(son.join(', '));
}

// Un teléfono o una cédula no se suman ni llevan puntos: esas columnas quedan como texto.
const ES_CODIGO =
  /(?<!\p{L})(?:tel[eé]fonos?|cel(?:ular(?:es)?)?|whatsapp|m[oó]vil|nit|rut|rfc|dni|ruc|c[eé]dula|id|phone|mobile|zip)(?!\p{L})/iu;
// "Factura" puede ser el número o lo que vale. Lo dicen el resto del título y las celdas.
const TAL_VEZ = /(?<!\p{L})(?:documento|cuenta|c[oó]digo|factura|referencia|ref|account|code)(?!\p{L})/iu;
const DE_PLATA =
  /(?<!\p{L})(?:valor|total|monto|precio|costo|saldo|pago|importe|value|amount|price|cost|balance|due)(?!\p{L})/iu;
/** ¿Esa columna es de códigos? `cifras`: lo que se leyó en cada celda. Con un signo de plata adentro, no. */
export const esCodigo = (titulo, cifras) => {
  if (cifras.some((c) => c?.tipo === 'dinero' || c?.tipo === 'porcentaje')) return false;
  return (
    ES_CODIGO.test(titulo ?? '') ||
    (TAL_VEZ.test(titulo ?? '') && !DE_PLATA.test(titulo) && !cifras.some((c) => c?.miles || c?.decimales))
  );
};
