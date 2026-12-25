// La misma persona, dos veces en una lista: «Emely Santana» y «Emily Santana», con el mismo celular. Se suma doble y nadie lo nota.
//
// - Hace falta que las dos filas compartan algo que es de una sola persona (el celular, el correo, la cédula) y que el nombre sea casi el mismo.
// - Los hermanos comparten el celular de la mamá: Ashley y Adrián no se parecen, y Daniel y Daniela son dos.
// - En una lista de ventas o de citas alguien sale muchas veces y está bien: con otra fecha, o si lo demás no coincide, callado.

import { casi } from './buscar.mjs';
import { plano } from './comun.mjs';
import { di } from './idiomas.mjs';

const DE_UNO =
  /(?<!\p{L})(?:tel(?:[eé]fonos?|s)?|cel(?:ular(?:es)?|s)?|m[oó]vil(?:es)?|whats\s?app|wsp|phones?|mobiles?|cell(?:phone)?s?|e-?mails?|mail|correos?|c[eé]dulas?|cc|dni|curp|rut|rfc|nit|cuit|cuil|nif|nie|documentos?|identificaci[oó]n|pasaportes?|passports?|ssn)(?!\p{L})/iu;
const NOMBRE = /^(?:nombres?|first(?: ?names?)?|given names?)$/;
const APELLIDO = /^(?:apellidos?|last(?: ?names?)?|surnames?|family names?)$/;

/** Las palabras de un nombre, sin lo que va entre paréntesis: «Adrián Reyes (hno.)» es adrian reyes. */
const palabras = (t) => plano(String(t ?? '').replace(/\([^)]*\)/g, ' ')).match(/\p{L}{2,}/gu) ?? [];
/** Daniel y Daniela, Mario y María: se parecen, y son dos. */
function otroGenero(a, b) {
  const [x, y] = a.length <= b.length ? [a, b] : [b, a];
  return (
    `${x}a` === y ||
    (x.length === y.length && x.slice(0, -1) === y.slice(0, -1) && [x, y].every((p) => /[aeo]$/.test(p)))
  );
}
export function casiElMismo(a, b) {
  const [x, y] = [palabras(a), palabras(b)].sort((p, q) => p.length - q.length);
  if (x.join('').length < 4) return false;
  const faltan = x.filter((p) => !y.includes(p));
  if (!faltan.length) return x.length > 1 || x[0] === y[0]; // «Emely» y «Emely Santana»
  const [p] = faltan;
  return (
    faltan.length === 1 &&
    (x.length > 1 || p.length > 4) &&
    y.some((q) => !x.includes(q) && casi(p, q) && !otroGenero(p, q))
  );
}

/** Lo que es de una sola persona, sin puntos ni espacios: las ocho últimas cifras de un celular, con indicativo o sin él. */
const llave = (t) => {
  const correo = /[^\s@<>"',;()]+@[^\s@<>"',;()]+/.exec(t)?.[0];
  const cifras = t.replace(/\D/g, '');
  return correo
    ? plano(correo)
    : cifras.length > 6 && cifras.length < 16 && !/^(\d)\1+$/.test(cifras)
      ? cifras.slice(-8)
      : '';
};

/** Las dos filas de cada una que está repetida: [{ una, otra, quienes, j, dato }], con la columna y el dato que comparten. `son`: qué trae cada columna. */
export function repetidas(titulos, datos, son, leer) {
  if (datos.length < 4 || datos.length > 5000) return [];
  const celda = (f, j) => String(f[j] ?? '').trim();
  const limpio = titulos.map((t) => plano(t).trim());
  const deUno = titulos.flatMap((t, j) => {
    const llenas = datos.map((f) => celda(f, j)).filter(Boolean);
    const vale = (x) =>
      DE_UNO.test(t) ? llave(x) : /@|^\+?\(?\d[\d()]*[\s-][\d\s()-]+$/.test(x) && !leer.fecha(x, j) && llave(x); // sin título que lo diga, tiene que verse como un celular o un correo
    return llenas.length > 2 && llenas.filter(vale).length * 5 >= llenas.length * 3 ? [j] : [];
  });
  if (!deUno.length) return [];
  // De quién es cada fila: la primera columna de nombres que casi no se repiten. En una de ventas se repiten
  const deNombres = (nombre) => {
    const l = datos.map(nombre).filter((x) => x.length);
    return l.length * 5 >= datos.length * 4 && new Set(l.map((x) => x.join(' '))).size * 5 >= l.length * 4;
  };
  const conApellido = (j) => {
    const k = NOMBRE.test(limpio[j])
      ? limpio.findIndex((t) => APELLIDO.test(t))
      : APELLIDO.test(limpio[j])
        ? limpio.findIndex((t) => NOMBRE.test(t))
        : -1;
    return k < 0 ? [j] : [j, k].sort((a, b) => a - b);
  };
  const suyo = titulos
    .map((_, j) => conApellido(j))
    .find(
      (l) =>
        !deUno.includes(l[0]) &&
        l.every((j) => son[j]?.tipo === 'texto') &&
        deNombres((f) => palabras(l.map((j) => celda(f, j)).join(' '))),
    );
  if (!suyo) return [];
  const quien = (f) =>
    suyo
      .map((j) => celda(f, j))
      .filter(Boolean)
      .join(' ');
  const igual = (a, b, j) => {
    const [x, y] = [plano(a), plano(b)];
    const [m, n] = [leer(a, j), leer(b, j)];
    return x === y || (m && n ? m.v === n.v : Math.min(x.length, y.length) > 2 && (x.includes(y) || y.includes(x)));
  };
  const hay = new Map();
  for (const j of deUno) {
    const juntas = new Map();
    datos.forEach((f, i) => {
      const k = llave(celda(f, j));
      if (k) juntas.set(k, [...(juntas.get(k) ?? []), i]);
    });
    for (const l of juntas.values()) {
      if (l.length < 2 || l.length > 5) continue; // el teléfono de la oficina, en todas
      for (const [n, a] of l.entries())
        for (const b of l.slice(n + 1)) {
          const [una, otra] = [datos[a], datos[b]];
          if (hay.has(`${a}-${b}`) || !casiElMismo(quien(una), quien(otra))) continue;
          const otras = titulos.flatMap((_, k) =>
            !suyo.includes(k) && !deUno.includes(k) && celda(una, k) && celda(otra, k) ? [k] : [],
          );
          if (otras.some((k) => son[k].tipo === 'fecha' && !igual(celda(una, k), celda(otra, k), k))) continue;
          if (otras.filter((k) => igual(celda(una, k), celda(otra, k), k)).length * 2 < otras.length) continue;
          hay.set(`${a}-${b}`, { una, otra, quienes: [quien(una), quien(otra)], j, dato: celda(otra, j) });
        }
    }
  }
  return [...hay.values()];
}

/** Cómo se le cuenta: qué comparten y, si la tabla trae su total, cuánto da con una sola. */
export const comoSeRepite = ({ titulo, dato, total, nombreTotal, sinUna, columna }) =>
  [
    di(
      `tienen el mismo «${titulo}» (${dato}): parece la misma persona, anotada dos veces`,
      `they share the same "${titulo}" (${dato}): it looks like the same person, written down twice`,
    ),
    total
      ? di(
          `«${nombreTotal}» dice ${total} con las dos; con una sola son ${sinUna}`,
          `"${nombreTotal}" says ${total} with both; with only one it's ${sinUna}`,
        )
      : columna
        ? di(`al sumar «${columna}» cuenta dos veces`, `when adding up "${columna}" it counts twice`)
        : '',
  ]
    .filter(Boolean)
    .join('. ');
