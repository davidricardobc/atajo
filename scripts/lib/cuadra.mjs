// ¿Las cuentas de una tabla cuadran, fila por fila? De 8 a 12 son 4 horas, y la hoja dice 5: a ojo no se ve, y se paga de más.
//
// Nadie le dice qué cuentas hace esa tabla: las aprende de ella. Si en casi todas las filas noches × precio da el total, esa es la
// cuenta, y la fila donde no da es la que hay que mirar. Sirve con cualquier nombre de columna y en los dos idiomas.
//
// - Cuatro cuentas: una hora menos otra, una fecha menos otra, A × B y A + B (o A − B). Y las filas que dicen «Total».
// - Una caja: lo que entró menos lo que salió, contra lo que dice que queda, al final o renglón por renglón. Lo anulado no cuenta.
// - Ante la duda, callado: pocas filas, una cuenta que falla en muchas, o la hora del almuerzo, no son un error.
// - Lo cobrado que no llega a lo que vale no es una cuenta mal hecha: es plata que falta, y así se dice.
// - Solo avisa. Cuál de los dos datos es el bueno lo sabe ella; y si dice que así está bien, no se le vuelve a decir.

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { leerTexto, plano } from './comun.mjs';
import { cuantasHoras } from './escritas.mjs';
import { sinIso } from './fechas.mjs';
import { di } from './idiomas.mjs';
import { conTitulos } from './leer-doc.mjs';
import { conMiles, esTotal, lector, revisarSumas } from './numeros.mjs';
import { region } from './region.mjs';
import { corto, deQueSon, LA_HORA, LAS_HORAS, renglones, seAnulo, SEMANA } from './renglon.mjs';
import { comoSeRepite, repetidas } from './repetidas.mjs';

const YA_ENTRO =
  /(?<!\p{L})(?:cobrad\p{L}+|pagad\p{L}+|abonad\p{L}+|abonos?|anticipos?|recibid\p{L}+|paid|collected|received|deposits?)(?!\p{L})/iu;
/** Si la columna dice qué trae, hacen falta menos filas para creerle: entrada, salida y «horas»; llegada, salida y «noches». */
const LO_DICE = {
  horas: /(?<!\p{L})(?:horas?|hours?|hrs?)(?!\p{L})/iu,
  dias: /(?<!\p{L})(?:noches?|nights?|d[ií]as?|days?)(?!\p{L})/iu,
};
const PARA_APRENDER = 60; // filas con que se busca la cuenta; después se revisan todas
const DIA = 864e5;

/** "8:30 am" → 8.5; "17:00" → 17. */
function enHoras(t) {
  const [, h, min = '0', m] = /^(\d{1,2})(?:[:.](\d{2}))?\s*(?:([ap])\.?\s?m\.?)?$/i.exec(String(t ?? '').trim()) ?? [];
  if (!h || Number(h) > 24) return null;
  return (m ? (Number(h) % 12) + (/p/i.test(m) ? 12 : 0) : Number(h)) + Number(min) / 60;
}

/** Las cuentas que esa tabla cumple en casi todas sus filas: [{ de: [a, b], da, cual }]. */
function susCuentas(filas, columnas, titulos) {
  const muestra =
    filas.length <= PARA_APRENDER
      ? filas
      : Array.from({ length: PARA_APRENDER }, (_, i) => filas[Math.floor((i * filas.length) / PARA_APRENDER)]);
  const hay = [];
  /** Se cumple si da en tres filas de cada cuatro. Con números chiquitos, 2 + 3 = 5 sale por casualidad: ahí se piden más filas. */
  const cumple = (cual, a, b, c, hacer) => {
    const casos = muestra.map((f) => [f[a.j], f[b.j], f[c.j]]).filter((x) => x.every((v) => v !== null));
    const bien = casos.filter(([x, y, z]) => da(hacer(x, y), z));
    const cuentan = ([x, y, z]) =>
      cual === '×'
        ? x && y && x !== 1 && y !== 1
        : ['horas', 'dias'].includes(cual)
          ? z
          : x && y && z && !da(x, z) && !da(y, z); // 3 + 142.500 no es 142.500
    const dicen = [...new Map(bien.filter(cuentan).map((x) => [String(x), x])).values()];
    const bastan = ['horas', 'dias'].includes(cual)
      ? 2
      : dicen.filter(([, , z]) => Math.abs(z) >= 100).length > 1
        ? 3
        : 6;
    const alcanza =
      bien.length * 4 >= casos.length * 3 || (LO_DICE[cual]?.test(titulos[c.j]) && bien.length * 3 >= casos.length * 2);
    if (dicen.length >= bastan && alcanza)
      hay.push({ de: [a, b], da: c, cual, hacer, dan: bien.length / casos.length });
  };
  const de = (tipo) => columnas.filter((x) => x.tipo === tipo);
  const numeros = de('numero');
  for (const [tipo, cual] of [
    ['hora', 'horas'],
    ['fecha', 'dias'],
  ]) {
    for (const [i, a] of de(tipo).entries())
      for (const b of de(tipo).slice(i + 1))
        for (const c of numeros)
          cumple(cual, a, b, c, tipo === 'hora' ? (x, y) => (y >= x ? y - x : y + 24 - x) : (x, y) => y - x);
  }
  const delDia = numeros.filter((x) => muestra.every((f) => f[x.j] === null || (f[x.j] >= 0 && f[x.j] <= 24))); // entrada 8, salida 1: sin los dos puntos también son horas
  for (const [i, a] of delDia.entries())
    for (const b of delDia.slice(i + 1))
      for (const c of delDia)
        if (c.j > b.j && LO_DICE.horas.test(titulos[c.j]))
          cumple('horas', a, b, c, (x, y) => (y > x ? y - x : y + 12 - x));
  for (const [i, a] of numeros.entries())
    for (const b of numeros.slice(i + 1))
      for (const c of numeros) {
        if (c === a || c === b) continue;
        cumple('×', a, b, c, (x, y) => x * y);
        if (c.j > b.j) cumple('+', a, b, c, (x, y) => x + y);
        if (c.j > b.j) cumple('−', a, b, c, (x, y) => x - y);
        if (c.j > b.j) cumple('−', b, a, c, (x, y) => x - y);
      }
  // Noches × precio da el total, y también el saldo de quien no ha abonado: vale la que se cumple en más filas
  return hay.filter(
    (x) => !hay.some((y) => y !== x && y.cual === x.cual && y.dan > x.dan && y.de.every((c, k) => c === x.de[k])),
  );
}

const redondo = (n) => Math.round(n * 1e6) / 1e6;
/** ¿Dan lo mismo? Un centavo o un peso de redondeo no es un error. */
const da = (cuenta, dice) => Math.abs(cuenta - dice) <= Math.max(0.011, Math.abs(dice) * 0.001);

/** Sale de los datos y no de cómo se dicen: el mismo error en una copia, o leído otro día, es el mismo. */
const idDe = (...partes) =>
  createHash('sha1')
    .update(plano(partes.join('|')))
    .digest('hex')
    .slice(0, 12);

/**
 * Las filas de una tabla que no cuadran: [{ id, fila, sale, falta, columnas, pago, quien, dice }], con `dice` listo para leer; `sale` es
 * la columna del resultado; `falta`, lo que hay que sumarle para que dé, y `pago`, que es plata que no ha entrado completa. `tabla`: { titulos, cuerpo }. `deExcel`: sus números vienen con punto.
 */
export function noCuadra({ titulos, cuerpo }, { deExcel = false, ahora = new Date() } = {}) {
  if (cuerpo.length < 3 || cuerpo.length > 20_000) return [];
  const leer = lector(cuerpo, titulos);
  const datos = cuerpo.filter((f) => !esTotal(f, cuerpo) && !seAnulo(f));
  const son = deQueSon(titulos, datos, leer, -1);
  const columnas = son
    .flatMap(({ tipo }, j) => (['numero', 'hora', 'fecha'].includes(tipo) ? [{ j, tipo }] : []))
    .slice(0, 16);
  const celda = (f, j) => String(f[j] ?? '').trim();
  const enCifra = (x, { j, tipo }) =>
    tipo === 'hora'
      ? LA_HORA.test(x)
        ? enHoras(x)
        : null
      : tipo === 'fecha'
        ? leer.fecha(x, j)
          ? Date.parse(`${leer.fecha(x, j)}T00:00Z`) / DIA
          : null
        : (leer(x, j)?.v ?? null);
  const cifras = datos.map((f) => {
    const l = [];
    for (const c of columnas) l[c.j] = celda(f, c.j) ? enCifra(celda(f, c.j), c) : null;
    return l;
  });
  const titulo = (j) => corto(titulos[j].replace(/_/g, ' '), 30);
  let decir;
  const nombreDe = (f) => (decir ??= renglones(titulos, datos, leer, -1, { deExcel, ahora }))(f).quien;
  const suDia = (f) => {
    const j = son.findIndex((x, k) => x.tipo === 'fecha' && leer.fecha(celda(f, k), k));
    return j < 0 ? '' : leer.fecha(celda(f, j), j);
  };
  const suSemana = (f) =>
    f.map((c) => String(c ?? '').trim()).find((c) => c.length > 2 && SEMANA.some((d) => d.includes(plano(c)))) ?? '';
  const deQuien = (f) =>
    [
      LAS_HORAS.test(nombreDe(f)) ? corto(suSemana(f), 50) : corto(nombreDe(f), 50),
      suDia(f) && sinIso(suDia(f), di('es', 'en'), ahora),
    ]
      .filter(Boolean)
      .join(', ') || corto(f.find((c) => String(c ?? '').trim()) ?? '', 50); // el nombre y, si trae, el día
  const enTexto = (n, j) => {
    // la plata, con sus miles; tres noches, sin nada
    const v = redondo(n);
    const conPuntos = son[j].plata || Math.abs(v) >= 10_000;
    return conPuntos && Number.isInteger(v)
      ? conMiles(v, 0, deExcel ? undefined : leer.decimal(j))
      : v.toLocaleString(region(), { maximumFractionDigits: 2, useGrouping: conPuntos });
  };
  const malas = new Map();
  for (const {
    de: [a, b],
    da: c,
    cual,
    hacer,
  } of susCuentas(cifras, columnas, titulos)) {
    const no = cifras.flatMap((x, i) => {
      const [p, q, r] = [x[a.j], x[b.j], x[c.j]];
      return [p, q, r].every((v) => v !== null) && !da(hacer(p, q), r)
        ? [{ i, falta: redondo(hacer(p, q) - r), cuanto: hacer(p, q) }]
        : [];
    });
    const van = no.filter(
      ({ falta, cuanto }) =>
        cual !== 'horas' || (Math.abs(falta) > 0.26 && !(falta > 0 && falta <= 1.5 && cuanto >= 5)),
    ); // redondeó al cuarto de hora; o de 8 a 5 son 9 y pone 8: es el almuerzo
    if (!van.length || van.length > Math.min(5, Math.max(2, datos.length * 0.05))) continue; // si falla en muchas, no era una cuenta de esa tabla
    if (
      cual === '×' &&
      van.length > 1 &&
      van.every(({ falta, cuanto }) => falta > 0 && Math.abs(falta / cuanto - van[0].falta / van[0].cuanto) < 0.002)
    )
      continue; // el mismo descuento
    for (const { i, falta, cuanto } of van) {
      const f = datos[i];
      const visto = ({ j, tipo }) =>
        tipo === 'fecha'
          ? sinIso(leer.fecha(celda(f, j), j), di('es', 'en'), ahora)
          : tipo === 'hora'
            ? celda(f, j)
            : enTexto(cifras[i][j], j);
      const [x, y, z, queda] = [visto(a), visto(b), visto(c), enTexto(cuanto, c.j)];
      const pago = !['horas', 'dias'].includes(cual) && falta > 0 && YA_ENTRO.test(titulo(c.j));
      if (!malas.has(i)) malas.set(i, []);
      malas.get(i).push({
        id: idDe(nombreDe(f), suDia(f), cifras[i][a.j], cual, cifras[i][b.j], cifras[i][c.j]),
        sale: c.j,
        falta,
        columnas: [a.j, b.j, c.j],
        pago,
        dice: pago
          ? di(
              `faltan ${enTexto(falta, c.j)} (${titulo(a.j)} ${x} ${cual} ${titulo(b.j)} ${y} da ${queda}, y «${titulo(c.j)}» va en ${z})`,
              `${enTexto(falta, c.j)} is still missing (${titulo(a.j)} ${x} ${cual} ${titulo(b.j)} ${y} is ${queda}, and "${titulo(c.j)}" is at ${z})`,
            )
          : cual === 'horas'
            ? di(
                `de ${x} a ${y} son ${queda} horas, y «${titulo(c.j)}» dice ${z}`,
                `${x} to ${y} is ${queda} hours, and "${titulo(c.j)}" says ${z}`,
              )
            : cual === 'dias'
              ? di(
                  `del ${x} al ${y} son ${queda}, y «${titulo(c.j)}» dice ${z}`,
                  `${x} to ${y} is ${queda}, and "${titulo(c.j)}" says ${z}`,
                )
              : di(
                  `${titulo(a.j)} ${x} ${cual} ${titulo(b.j)} ${y} da ${queda}, y «${titulo(c.j)}» dice ${z}`,
                  `${titulo(a.j)} ${x} ${cual} ${titulo(b.j)} ${y} is ${queda}, and "${titulo(c.j)}" says ${z}`,
                ),
      });
    }
  }
  // «8-12» en una sola casilla, y al lado cuántas horas: la entrada y la salida van juntas
  const horas = columnas.find((x) => x.tipo === 'numero' && LO_DICE.horas.test(titulos[x.j]));
  for (const j of horas ? titulos.keys() : []) {
    const casos = datos.flatMap((f, i) => {
      const [de, a] = (LAS_HORAS.exec(celda(f, j)) ?? []).slice(1).map((x) => x.trim());
      const van = de ? cuantasHoras(de, a) : null;
      return van !== null && cifras[i][horas.j] !== null ? [{ i, de, a, van, z: cifras[i][horas.j] }] : [];
    });
    const no = casos.filter(({ van, z }) => Math.abs(van - z) > 0.26 && !(van > z && van - z <= 1.5 && van >= 5));
    if (
      j === horas.j ||
      casos.length - no.length < 2 ||
      (casos.length - no.length) * 3 < casos.length * 2 ||
      no.length > Math.max(2, datos.length * 0.05)
    )
      continue;
    for (const { i, de, a, van, z } of no)
      if (!malas.has(i))
        malas.set(i, [
          {
            id: idDe(nombreDe(datos[i]), suDia(datos[i]), celda(datos[i], j), z),
            sale: horas.j,
            falta: redondo(van - z),
            columnas: [j, horas.j],
            pago: false,
            dice: di(
              `de ${de} a ${a} son ${enTexto(van, horas.j)} horas, y «${titulo(horas.j)}» dice ${enTexto(z, horas.j)}`,
              `${de} to ${a} is ${enTexto(van, horas.j)} hours, and "${titulo(horas.j)}" says ${enTexto(z, horas.j)}`,
            ),
          },
        ]);
  }
  // Un total mal hecho descuadra también el saldo: se dice una vez, desde la primera cuenta que falla
  const porFila = [...malas]
    .sort(([i], [k]) => i - k)
    .map(([i, l]) => ({ ...l.sort((p, q) => p.sale - q.sale)[0], fila: datos[i], quien: deQuien(datos[i]) }));
  return [
    ...porFila,
    ...cajaQueNo({ titulos, cuerpo }, leer, son),
    ...totalesQueNo({ titulos, cuerpo }, leer, son, titulo),
    ...dosVeces({ titulos, cuerpo, datos }, leer, son, titulo, enTexto),
  ];
}

/** La misma persona anotada dos veces, y cuánto cambia el total: { fila, otra, quita(columna) } es la fila que sobra y lo que hay que restar. */
function dosVeces({ titulos, cuerpo, datos }, leer, son, titulo, enTexto) {
  const valor = (f, j) => leer(String(f[j] ?? '').trim(), j)?.v ?? 0;
  return repetidas(titulos, datos, son, leer).map(({ una, otra, quienes, j, dato }) => {
    const suman = titulos.flatMap((_, k) =>
      son[k].tipo === 'numero' && valor(una, k) && valor(una, k) === valor(otra, k) ? [k] : [],
    );
    const total = cuerpo.findLast((f) => esTotal(f, cuerpo));
    const conTotal =
      total &&
      suman.find((k) =>
        da(
          datos.reduce((s, f) => s + valor(f, k), 0),
          valor(total, k),
        ),
      );
    const columna = suman.find((k) => son[k].plata);
    return {
      id: idDe('dos veces', ...[...quienes].sort(), dato),
      fila: otra,
      otra: una,
      sale: -1,
      falta: 0,
      columnas: suman,
      pago: false,
      quita: (k) => valor(otra, k),
      quien: di(
        `${corto(quienes[0], 40)} y ${corto(quienes[1], 40)}`,
        `${corto(quienes[0], 40)} and ${corto(quienes[1], 40)}`,
      ),
      dice: comoSeRepite({
        titulo: titulo(j),
        dato,
        columna: columna === undefined ? '' : titulo(columna),
        ...(conTotal !== undefined && total
          ? {
              total: enTexto(valor(total, conTotal), conTotal),
              sinUna: enTexto(valor(total, conTotal) - valor(otra, conTotal), conTotal),
              nombreTotal: corto(total.find((c) => /\p{L}/u.test(String(c ?? ''))) ?? 'Total', 30),
            }
          : {}),
      }),
    };
  });
}

const ENTRA =
  /^(?:in|entra(?:n|das?)?|entro|ingres(?:os?|an?)|deposit(?:o?s)?|money in|cash in|paid in|income|recibid[oa]s?|received)$/;
const SALE =
  /^(?:out|salen?|salidas?|salio|egresos?|gastos?|retiros?|withdrawals?|money out|cash out|paid out|expenses?|spent)$/;
const NO_CUENTA = /^[([]?\s*(?:anulad[oa]s?|void(?:ed)?|cancell?ed|no cuenta|repetid[oa])(?!\p{L})/iu; // «cancelado» no: en una cuenta quiere decir pagado
const anulada = (fila) => fila.some((c) => NO_CUENTA.test(String(c ?? '').trim()));
const QUEDA =
  /(?<!\p{L})(?:saldos?|quedan?|en (?:la )?caja|hay en|balance|cash on hand|in the (?:tin|till|box|drawer)|left|remaining)(?!\p{L})/iu;
/** Una caja que no da: lo que entró menos lo que salió no es lo que dice que queda. Con dos columnas que entren, o una casilla que no se entiende, callado. */
function cajaQueNo({ titulos, cuerpo }, leer, son) {
  const cual = (es) => {
    const l = titulos.flatMap((t, j) => (es.test(plano(t).trim()) ? [j] : []));
    return l.length === 1 ? l[0] : -1;
  };
  const [entra, sale] = [cual(ENTRA), cual(SALE)];
  if (entra < 0 || sale < 0) return [];
  const plata = (f, j) => {
    const t = String(f[j] ?? '').trim();
    return t && t !== '-' ? Math.abs(leer(t, j)?.v ?? NaN) : 0;
  };
  const cifra = (n) =>
    conMiles(redondo(n), Number.isInteger(redondo(n)) ? 0 : 2, leer.decimal(sale) ?? leer.decimal(entra));
  const llamada = (f) =>
    corto(
      f.find(
        (c, j) => ![entra, sale].includes(j) && /\p{L}{3}/u.test(String(c ?? '')) && !leer.fecha(String(c).trim(), j),
      ) ?? '',
      50,
    );
  const mueve = (f) => (anulada(f) ? 0 : plata(f, entra) - plata(f, sale));
  // Renglón por renglón: el saldo de cada fila es el de antes más lo que entró menos lo que salió. En el extracto del banco lo más nuevo va arriba
  const saldo = titulos.findIndex((t, j) => ![entra, sale].includes(j) && son[j].tipo === 'numero' && QUEDA.test(t));
  const filas = cuerpo.filter((f) => !esTotal(f, cuerpo));
  if (saldo >= 0) {
    const con = filas.filter((f) => String(f[saldo] ?? '').trim() && leer(f[saldo], saldo));
    const pasos = [con, [...con].reverse()].map((l) =>
      l
        .slice(1)
        .map((f, i) => ({ f, dice: leer(f[saldo], saldo).v, da: leer(l[i][saldo], saldo).v + mueve(f) }))
        .filter((x) => !Number.isNaN(x.da)),
    );
    const malos = pasos.map((l) => l.filter((x) => !da(x.da, x.dice)));
    const k = malos[1].length < malos[0].length ? 1 : 0;
    if (pasos[k].length < 4 || malos[k].length > Math.max(1, pasos[k].length * 0.05)) return [];
    return malos[k].map(({ f, dice, da: van }) => ({
      id: idDe('saldo', llamada(f), dice, van),
      fila: f,
      sale: saldo,
      falta: 0,
      columnas: [entra, sale, saldo],
      pago: false,
      quien: llamada(f),
      dice: di(
        `el saldo dice ${cifra(dice)}, y con lo de esa fila da ${cifra(van)}`,
        `the balance says ${cifra(dice)}, and with that row it comes to ${cifra(van)}`,
      ),
    }));
  }
  // Una sola cifra al final: «En caja: 149,81»
  const ultima = cuerpo.findLast((f) => f.some((c) => String(c ?? '').trim()));
  const numeros = ultima.flatMap((c, j) => {
    const n = String(c ?? '').trim() && !leer.fecha(String(c).trim(), j) ? leer(String(c).trim(), j) : null;
    return n ? [n.v] : [];
  });
  if (numeros.length !== 1 || !ultima.some((c) => QUEDA.test(String(c ?? '')))) return [];
  const antes = filas.filter((f) => f !== ultima);
  const [suma, conTodo] = [
    antes.reduce((s, f) => s + mueve(f), 0),
    antes.reduce((s, f) => s + plata(f, entra) - plata(f, sale), 0),
  ];
  const [dice] = numeros;
  if (antes.length < 3 || [suma, conTodo].some(Number.isNaN) || da(suma, dice)) return [];
  const de = (j) => cifra(antes.reduce((s, f) => s + (anulada(f) ? 0 : plata(f, j)), 0));
  const anuladas = da(conTodo, dice)
    ? antes
        .filter(anulada)
        .map((f) => `«${llamada(f)}»`)
        .slice(0, 3)
        .join(', ')
    : '';
  return [
    {
      id: idDe('caja', dice, suma),
      fila: ultima,
      sale: titulos.length - 1,
      falta: 0,
      columnas: [entra, sale],
      pago: false,
      quien: llamada(ultima),
      dice: `${di(`dice ${cifra(dice)}, y entró ${de(entra)} menos ${de(sale)} que salió: son ${cifra(suma)}`, `says ${cifra(dice)}, and ${de(entra)} in minus ${de(sale)} out is ${cifra(suma)}`)}${anuladas ? di(`. Esa cifra cuenta ${anuladas}, que está anulado`, `. That figure counts ${anuladas}, which is void`) : ''}`,
    },
  ];
}

const LO_QUE_FALTA =
  /(?<!\p{L})(?:deben?|saldos?|falta|pendientes?|por cobrar|owe[ds]?|due|left|outstanding|balance)(?!\p{L})/iu;
const LO_QUE_PAGO =
  /(?<!\p{L})(?:abon\p{L}+|pag(?:o|os|ó|ad\p{L}+)|anticipos?|recibid\p{L}+|paid|deposits?|received|payments?)(?!\p{L})/iu;
/** Las filas que dicen «Total» y no dan. «Total que me deben» es lo que valen menos lo abonado, y en una hoja de resumen «Total spend» no suma lo de encima. */
function totalesQueNo({ titulos, cuerpo }, leer, son, titulo) {
  return revisarSumas(cuerpo, leer).malas.flatMap(({ fila, columna, nombre, dice, da: suman }) => {
    const van = cuerpo.slice(0, fila).filter((f) => !esTotal(f, cuerpo));
    const de = (j) => van.reduce((s, f) => s + (leer(f[j], j)?.v ?? 0), 0);
    const dicho = leer(cuerpo[fila][columna], columna).v;
    const suma = de(columna);
    const otras = titulos.flatMap((_, j) => (j !== columna && son[j].tipo === 'numero' ? [j] : []));
    if (
      !suma ||
      dicho / suma > 3 ||
      dicho / suma < 1 / 3 ||
      otras.some((j) => da(suma - de(j), dicho) || da(suma + de(j), dicho))
    )
      return [];
    const pagado = LO_QUE_FALTA.test(nombre) ? otras.find((j) => LO_QUE_PAGO.test(titulos[j])) : undefined;
    const [debe, resta] =
      pagado === undefined
        ? [suman, '']
        : [
            conMiles(suma - de(pagado), Number.isInteger(suma - de(pagado)) ? 0 : 2, leer.decimal(columna)),
            di(`, menos «${titulo(pagado)}»,`, `, minus "${titulo(pagado)}",`),
          ];
    return [
      {
        id: idDe(nombre, dice, debe),
        fila: cuerpo[fila],
        sale: columna,
        falta: 0,
        columnas: [columna],
        quien: corto(nombre, 50),
        dice: di(
          `dice ${dice}, y lo de arriba${resta} suma ${debe}`,
          `says ${dice}, and what's above${resta} adds up to ${debe}`,
        ),
      },
    ];
  });
}

export const sinRepetir = (l) => l.filter((x, i) => l.findIndex((y) => y.id === x.id) === i);
/** Lo de un archivo entero: [{ id, hoja, pago, quien, dice }]. `hojas`: [{ nombre, filas }]. */
export const descuadres = (hojas, como = {}) =>
  sinRepetir(
    hojas.flatMap((h) => {
      try {
        return noCuadra(conTitulos(h.filas), como).map(({ id, pago, otra, quien, dice }) => ({
          id,
          hoja: hojas.length > 1 ? h.nombre : '',
          pago,
          ...(otra && { doble: true }),
          quien,
          dice,
        }));
      } catch {
        return [];
      }
    }),
  );

// ---------- «Así está bien»: le hizo un descuento, le pagó la hora completa ----------

const rutaBuenas = (raiz) => path.join(raiz, '.atajo', 'cuadra.json');
const leerBuenas = (raiz) => {
  try {
    return JSON.parse(leerTexto(rutaBuenas(raiz))) ?? {};
  } catch {
    return {};
  }
};
const guardarBuenas = (raiz, ya) => {
  fs.mkdirSync(path.dirname(rutaBuenas(raiz)), { recursive: true });
  fs.writeFileSync(rutaBuenas(raiz), `${JSON.stringify(ya)}\n`, 'utf8');
};
/** Sin las que ella ya dijo que están bien. Si una de sus cifras cambia, vuelve a salir. */
export const porRevisar = (raiz, l) => {
  const ya = l.length ? leerBuenas(raiz) : {};
  return l.filter((x) => !(x.id in ya));
};
/** Cómo queda anotado que ella ya lo revisó. */
export const yaRevisado = (x) =>
  x.doble
    ? `${di('Son dos personas, no la misma', "They're two people, not the same one")}: ${x.quien}`
    : `${di('Revisado, así está bien', "Checked, it's fine as it is")}: ${x.quien}: ${x.dice}`;
export const darPorBuenas = (raiz, l, anotacion = '') =>
  guardarBuenas(raiz, { ...leerBuenas(raiz), ...Object.fromEntries(l.map((x) => [x.id, anotacion])) });
/** Deshizo eso en su tablero: vuelven a salir. */
export function yaNoSonBuenas(raiz, anotacion) {
  const ya = leerBuenas(raiz);
  if (Object.values(ya).includes(anotacion))
    guardarBuenas(raiz, Object.fromEntries(Object.entries(ya).filter(([, a]) => a !== anotacion)));
}
