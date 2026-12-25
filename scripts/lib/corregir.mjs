// Corrige un dato en su puesto: en el Excel, el CSV, el Word o la nota donde la persona ya lo tiene. Si lo nuevo queda aparte, en
// otra nota, mañana alguien lee el viejo y da mal la cuenta.
//
// - Un texto o un CSV conserva su codificación, sus separadores y sus saltos de línea.
// - De un Excel cambian solo las casillas pedidas: las fórmulas, el formato, las gráficas y las otras hojas quedan igual. Lo que
//   depende de ellas se calcula otra vez, y Excel lo revisa al abrirlo.
// - Aquí no se escribe nada: cada función devuelve cómo quedaría. Guardar, comprobar y poder devolverlo es de scripts/bandeja.mjs.

import path from 'node:path';
import { plano } from './comun.mjs';
import { di } from './idiomas.mjs';
import { conTitulos, descifrar, leerHojas } from './leer-doc.mjs';
import { esTotal, leerCifra, lector, queHay } from './numeros.mjs';
import { celdasCsv } from './xlsx.mjs';
import { editarExcel } from './xlsx-editar.mjs';
import { deXml, paraXml, partesDe } from './xlsx-libro.mjs';
import { crearZip } from './zip.mjs';

// ---------- Escoger filas ----------

/** La columna que se llama así, o la que tiene ese pedazo en su nombre. */
export function columnaDe(titulos, nombre) {
  const n = plano(nombre);
  const k = [titulos.findIndex((t) => plano(t) === n), titulos.findIndex((t) => plano(t).includes(n))].find(
    (x) => x >= 0,
  );
  if (k === undefined)
    throw new Error(
      di(
        `no hay una columna "${nombre}". Hay: ${titulos.join(', ')}`,
        `there's no "${nombre}" column. It has: ${titulos.join(', ')}`,
      ),
    );
  return k;
}

const VERDAD = [/^(?:s[ií]|yes|true|verdadero)$/i, /^(?:no|false|falso)$/i];
/** «sí», «yes» y TRUE son lo mismo, y «no», «false» y FALSO también. */
const mismaVerdad = (a, b) => VERDAD.some((v) => v.test(a) && v.test(b));

/** Lo que piden los --donde: { filtros: [{ dice, op }], pasa(fila, flojo) }. Con flojo 'empieza', el = vale si empieza así; con true, si lo contiene. */
export function filtrar(titulos, leer, donde) {
  const filtros = donde.map((d) => {
    const m = /^(.+?)\s*(>=|<=|!=|!~|=|~|>|<)\s*(.*)$/.exec(d);
    if (!m)
      throw new Error(
        di(
          "--donde va así: 'Estado=pagado', 'Cliente~ana' (contiene), 'Fecha>=2026-11-01' o 'Valor>100000'",
          "--donde goes like this: 'Status=paid', 'Client~ana' (contains), 'Date>=2026-11-01', or 'Amount>100000'",
        ),
      );
    return { k: columnaDe(titulos, m[1]), op: m[2], valor: m[3].trim(), dice: d };
  });
  const pasa = (f, flojo) =>
    filtros.every(({ k, op, valor }) => {
      const t = String(f[k] ?? '').trim();
      // «folio=122» es la C-122; un precio de 15 no es uno de 150
      if (flojo && op === '=' && /^[\d.,]+$/.test(valor))
        return (
          /\p{L}|\d[-/]\d/u.test(t) && new RegExp(`(?<![\\d.,])${valor.replace(/[.]/g, '\\.')}(?![\\d.,]*\\d)`).test(t)
        );
      if (flojo === 'empieza' && op === '=') return plano(t).startsWith(plano(valor));
      if (/~/.test(op) || (flojo && op === '=')) return plano(t).includes(plano(valor)) === (op !== '!~');
      const [ft, fv] = [leer.fecha(t, k), leer.fecha(valor, k)];
      if (ft && /^\d{4}(?:-\d{2})?$/.test(valor) && /^!?=$/.test(op)) return ft.startsWith(valor) === (op === '='); // Fecha=2026-11
      const [a, b] = ft && fv ? [ft, fv] : [leer(f[k], k)?.v, leer(valor, k)?.v];
      if (a === undefined || b === undefined) {
        const igual = plano(t) === plano(valor) || mismaVerdad(t, valor);
        return op === '=' ? igual : op === '!=' ? !igual : false;
      }
      return { '=': a === b, '!=': a !== b, '>': a > b, '<': a < b, '>=': a >= b, '<=': a <= b }[op];
    });
  return { filtros, pasa };
}

const DE_JUSTO_A_FLOJO = [undefined, 'empieza', true];
/** Las filas que cumplen: las que dicen justo eso; si no hay, las que empiezan así («U» es «Urgent», no «Routine»); y si no, las que lo contienen. */
export function lasQueCumplen(filas, pasa) {
  for (const flojo of DE_JUSTO_A_FLOJO) {
    const l = filas.filter((f) => pasa(f, flojo));
    if (l.length) return l;
  }
  return [];
}

/** Filtró por algo que en esa columna nadie escribió («Estado=Completado», y la hoja dice «Listo»): se le dice qué hay, para que no adivine otra vez. '' si está. */
export function noHayEso(titulos, cuerpo, leer, donde) {
  return filtrar(titulos, leer, donde)
    .filtros.filter(({ op, dice }) => {
      if (!/^(?:!?=|~)$/.test(op)) return false;
      const { pasa } = filtrar(titulos, leer, [dice]);
      return op === '!=' ? cuerpo.every((f) => pasa(f)) : !cuerpo.some((f) => pasa(f, true));
    })
    .map(({ k, valor }) => {
      const hay = queHay(cuerpo, k, leer, 15);
      return (
        hay &&
        di(
          `En «${titulos[k]}» no hay «${valor}». Hay: ${hay}.`,
          `There's no «${valor}» in «${titulos[k]}». There's: ${hay}.`,
        )
      );
    })
    .filter(Boolean)
    .join(' ');
}

// ---------- Textos ----------

const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
/** Un texto en la misma codificación en que vino. Lo que esa no sabe escribir (un emoji en un CSV viejo) pasa todo a UTF-8. */
export function cifrar(texto, original) {
  if (original[0] === 0xff && original[1] === 0xfe)
    return Buffer.concat([original.subarray(0, 2), Buffer.from(texto, 'utf16le')]);
  if (original[0] === 0xfe && original[1] === 0xff)
    return Buffer.concat([original.subarray(0, 2), Buffer.from(texto, 'utf16le').swap16()]);
  const enUtf8 = Buffer.from(texto, 'utf8');
  if (original.subarray(0, 3).equals(BOM)) return Buffer.concat([BOM, enUtf8]);
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(original);
    return enUtf8;
  } catch {
    /* viene de un Windows viejo */
  }
  const letras = new Map(
    Array.from({ length: 256 }, (_, b) => [new TextDecoder('windows-1252').decode(Uint8Array.of(b)), b]),
  );
  const bytes = [...texto].map((c) => letras.get(c));
  return bytes.includes(undefined) ? Buffer.concat([BOM, enUtf8]) : Buffer.from(bytes);
}

const RECTAS = { '‘': "'", '’': "'", '“': '"', '”': '"' };
/** El apóstrofo, como va en ese archivo: Word los pone curvos y Excel, rectos. Para una suma, «O’Brien» y «O'Brien» son dos clientes. */
const conSuApostrofo = (valor, alla) =>
  /\p{L}’\p{L}/u.test(alla) && !/\p{L}'\p{L}/u.test(alla)
    ? valor.replace(/(?<=\p{L})'(?=\p{L})/gu, '’')
    : valor.replace(/’/g, "'");
const doblada = (t) =>
  Array.from(t, (c) => RECTAS[c] ?? (c.length > 1 ? c : (c.normalize('NFD')[0].toLowerCase()[0] ?? c))).join(''); // del mismo largo que t
/** Dónde está `que` en un texto: tal cual o, si no, sin mirar tildes, mayúsculas ni si las comillas son curvas. Entero: "15" no es un pedazo de "15.600". */
export function hallar(texto, que) {
  const entero = (i) => {
    const [antes, luego] = [texto.slice(Math.max(0, i - 2), i), texto.slice(i + que.length, i + que.length + 2)];
    return (
      !(/^[\p{L}\p{N}]/u.test(que) && (/[\p{L}\p{N}]$/u.test(antes) || (/^\d/.test(que) && /\d[.,]$/.test(antes)))) &&
      !(/[\p{L}\p{N}]$/u.test(que) && (/^[\p{L}\p{N}]/u.test(luego) || (/\d$/.test(que) && /^[.,]\d/.test(luego))))
    );
  };
  const en = (t, q) => {
    const l = [];
    for (let i = t.indexOf(q); i >= 0 && q; i = t.indexOf(q, i + q.length)) if (entero(i)) l.push(i);
    return l;
  };
  const tal = en(texto, que);
  return tal.length ? tal : en(doblada(texto), doblada(que));
}

/** Los renglones que más se parecen a lo que se buscó, para poder corregir el pedido. */
function parecidos(texto, que) {
  const palabras = plano(que)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((x) => x.length > 2);
  return texto
    .split(/\r?\n/)
    .map((l, i) => ({ l: l.trim(), i, n: palabras.filter((p) => plano(l).includes(p)).length }))
    .filter((x) => x.n)
    .sort((a, b) => b.n - a.n)
    .slice(0, 3)
    .map((x) => di(`renglón ${x.i + 1}: «${x.l.slice(0, 140)}»`, `line ${x.i + 1}: "${x.l.slice(0, 140)}"`));
}

/** Cambia `antes` por `ahora` en un texto: { texto, quedan: los renglones que cambiaron }. */
export function enTexto(texto, antes, ahora) {
  const donde = hallar(texto, antes);
  if (!donde.length) return { texto, quedan: [], parecidos: parecidos(texto, antes) };
  ahora = conSuApostrofo(ahora, texto);
  let nuevo = texto;
  for (const i of [...donde].reverse()) nuevo = nuevo.slice(0, i) + ahora + nuevo.slice(i + antes.length);
  const quedan = [
    ...new Set(
      donde.map((i, n) => {
        const en = i + n * (ahora.length - antes.length);
        return nuevo
          .slice(
            nuevo.lastIndexOf('\n', en - 1) + 1,
            (nuevo.indexOf('\n', en + ahora.length) + 1 || nuevo.length + 1) - 1,
          )
          .trim();
      }),
    ),
  ];
  return { texto: nuevo, quedan };
}

// ---------- Word ----------

/** Lo mismo dentro de un Word: un texto puede venir partido en varios pedazos, y cada uno conserva su letra. */
function enWord(xml, antes, ahora) {
  const quedan = [];
  ahora = conSuApostrofo(ahora, xml);
  const nuevo = xml.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (parrafo) => {
    const trozos = [...parrafo.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => ({
      desde: m.index,
      hasta: m.index + m[0].length,
      t: deXml(m[1]),
    }));
    const todo = trozos.map((x) => x.t).join('');
    const donde = hallar(todo, antes);
    if (!donde.length) return parrafo;
    let va = 0;
    for (const x of trozos) {
      x.en = va;
      va += x.t.length;
      x.queda = x.t;
    }
    for (const i of [...donde].reverse()) {
      let puesto = false;
      for (const x of trozos) {
        const [a, b] = [Math.max(i, x.en) - x.en, Math.min(i + antes.length, x.en + x.t.length) - x.en];
        if (a >= b) continue;
        x.queda = x.queda.slice(0, a) + (puesto ? '' : ahora) + x.queda.slice(b);
        puesto = true;
      }
    }
    quedan.push(
      trozos
        .map((x) => x.queda)
        .join('')
        .trim(),
    );
    let salida = parrafo;
    for (const x of [...trozos].reverse())
      if (x.queda !== x.t)
        salida = `${salida.slice(0, x.desde)}<w:t xml:space="preserve">${paraXml(x.queda)}</w:t>${salida.slice(x.hasta)}`;
    return salida;
  });
  return { xml: nuevo, quedan };
}

export const SE_CORRIGE = ['.txt', '.md', '.csv', '.tsv', '.html', '.htm', '.json', '.vcf', '.ics', '.docx', '.docm'];
/** Un archivo con ese texto cambiado: { datos, quedan }, o { quedan: [], parecidos } si no lo tiene. */
export function corregirTexto(ruta, original, antes, ahora) {
  const ext = path.extname(ruta).toLowerCase();
  if (!['.docx', '.docm'].includes(ext)) {
    const r = enTexto(descifrar(original), antes, ahora);
    return r.quedan.length ? { datos: cifrar(r.texto, original), quedan: r.quedan } : r;
  }
  const partes = partesDe(ruta);
  const quedan = [];
  for (const p of partes)
    if (/^word\/(?:document|header\d*|footer\d*)\.xml$/.test(p.nombre)) {
      const r = enWord(p.datos.toString('utf8'), antes, ahora);
      if (r.quedan.length) {
        p.datos = Buffer.from(r.xml, 'utf8');
        quedan.push(...r.quedan);
      }
    }
  return quedan.length ? { datos: crearZip(partes), quedan } : { quedan, parecidos: [] };
}

// ---------- Tablas ----------

/** Una cifra escrita como las demás de su columna: "385000" al lado de "$ 1.240.000" queda "$ 385.000", y "385" al lado de "326,70 €", "385,00 €". */
function comoLaColumna(valor, columna) {
  valor = conSuApostrofo(valor, columna.join('\n'));
  if (!/^-?\d+(?:\.\d+)?$/.test(valor)) return valor;
  const vecinas = columna
    .map((x) => String(x ?? '').trim())
    .map((t) => ({ t, c: leerCifra(t) }))
    .filter((x) => x.c?.miles || x.c?.signo);
  const vecina = vecinas.find((x) => x.c.miles) ?? vecinas[0];
  const m = vecina && /^([^\d-]*)-?([\d.,]+)(\D*)$/.exec(vecina.t);
  if (!m) return valor;
  const miles = vecina.c.miles ? m[2].match(/[.,]/)[0] : '';
  const decimal = vecina.c.decimales ? m[2].match(/[.,]/g).at(-1) : miles === '.' ? ',' : '.';
  const [entero, parte = ''] = valor.replace('-', '').split('.');
  const centavos = parte || (vecina.c.decimales === 2 && vecinas.every((x) => x.c.decimales === 2) ? '00' : '');
  return `${m[1]}${valor.startsWith('-') ? '-' : ''}${entero.replace(/\B(?=(?:\d{3})+$)/g, miles)}${centavos ? `${decimal}${centavos.padEnd(vecina.c.decimales === 2 ? 2 : 0, '0')}` : ''}${m[3]}`;
}

/** Lo que pide un --pon: { k, valor }. */
const loQuePone = (titulos, pon) =>
  pon.map((x) => {
    const m = /^(.+?)\s*=\s*([\s\S]*)$/.exec(x);
    if (!m)
      throw new Error(
        di("--pon va así: 'Estado=pagado' o 'Abono=385000'", "--pon goes like this: 'Status=paid' or 'Paid=385'"),
      );
    return { k: columnaDe(titulos, m[1]), valor: m[2].trim() };
  });

/**
 * Una tabla con unas casillas cambiadas, o con una fila nueva: { datos, cambios: [{ quien, titulo, antes, ahora }], hoja, ... }.
 * donde: qué filas (['Cliente~tornillo']); pon: qué queda (['Abono=385000']); nueva: agrega una fila; todas: si cumplen varias.
 */
export function corregirTabla(ruta, original, { hoja = '', donde = [], pon = [], nueva = false, todas = false }) {
  if (!pon.length)
    throw new Error(di("falta qué queda: --pon 'Estado=pagado'", "say what it should be: --pon 'Status=paid'"));
  if (!nueva && !donde.length)
    throw new Error(
      di(
        "falta cuál fila: --donde 'Cliente~ana', o --nueva para agregar una",
        "say which row: --donde 'Client~ana', or --nueva to add one",
      ),
    );
  const ext = path.extname(ruta).toLowerCase();
  const todasLasHojas = leerHojas(ruta, { numeros: true });
  const hojas = todasLasHojas.filter((h) => h.filas.length && (!hoja || plano(h.nombre).includes(plano(hoja))));
  if (!hojas.length)
    throw new Error(
      hoja
        ? di(`no hay una hoja que se llame "${hoja}"`, `there's no sheet called "${hoja}"`)
        : di('la tabla está vacía', 'the table is empty'),
    );
  const sirve = (h) => {
    try {
      const { titulos } = conTitulos(h.filas);
      loQuePone(titulos, pon);
      filtrar(titulos, lector([]), donde);
      return true;
    } catch {
      return false;
    }
  };
  // «to=Mármoles» está en la hoja de los pagos, aunque la primera también tenga una columna que se parezca
  const sirven = hojas.filter(sirve);
  const dondeEsta = (flojo) =>
    sirven.find((h) => {
      const { titulos, cuerpo } = conTitulos(h.filas);
      const { pasa } = filtrar(titulos, lector(cuerpo, titulos), donde);
      return cuerpo.some((f) => pasa(f, flojo));
    });
  const una =
    (nueva || sirven.length < 2 ? null : DE_JUSTO_A_FLOJO.reduce((h, flojo) => h ?? dondeEsta(flojo), undefined)) ??
    sirven[0] ??
    hojas[0];
  const { titulos, cuerpo } = conTitulos(una.filas);
  const cambia = loQuePone(titulos, pon);
  const leer = lector(cuerpo, titulos);
  const totales = cuerpo.filter((f) => esTotal(f, cuerpo));
  const datos = cuerpo.filter((f) => !totales.includes(f));
  let cuales = [];
  if (!nueva) {
    const { pasa } = filtrar(titulos, leer, donde);
    cuales = lasQueCumplen(datos, pasa);
    if (!cuales.length)
      throw new Error(
        di(
          `ninguna fila cumple ${donde.join(' y ')}. Hay: ${datos
            .slice(0, 8)
            .map((f) => String(f.find((x) => x !== '') ?? ''))
            .join(', ')}`,
          `no row matches ${donde.join(' and ')}. There's: ${datos
            .slice(0, 8)
            .map((f) => String(f.find((x) => x !== '') ?? ''))
            .join(', ')}`,
        ),
      );
    if (cuales.length > 1 && !todas)
      throw new Error(
        di(
          `${cuales.length} filas cumplen eso: ${cuales
            .slice(0, 5)
            .map((f) =>
              f
                .filter((x) => x !== '')
                .slice(0, 3)
                .join(' · '),
            )
            .join(' | ')}. Afina con otro --donde, o agrega --todas`,
          `${cuales.length} rows match that: ${cuales
            .slice(0, 5)
            .map((f) =>
              f
                .filter((x) => x !== '')
                .slice(0, 3)
                .join(' · '),
            )
            .join(' | ')}. Narrow it with another --donde, or add --todas`,
        ),
      );
  }
  const pide = { hojas: todasLasHojas, una, titulos, cuerpo, datos, totales, cuales, cambia, nueva };
  const r = ['.csv', '.tsv', '.txt'].includes(ext) ? enCsv(original, pide) : editarExcel(ruta, pide);
  const quien = (f) =>
    String(f.find((x, k) => /\p{L}{2}/u.test(x) && !cambia.some((c) => c.k === k)) ?? f.find((x) => x !== '') ?? '');
  const cambios = nueva
    ? cambia.map((c) => ({ fila: 0, quien: '', titulo: titulos[c.k], antes: '', ahora: c.valor }))
    : cuales.flatMap((f, fila) =>
        cambia.flatMap((c) =>
          r.resultados?.some((x) => x.fila === fila && x.k === c.k)
            ? []
            : [{ fila, quien: quien(f), titulo: titulos[c.k], antes: String(f[c.k] ?? ''), ahora: c.valor }],
        ),
      );
  // Pidió poner una que se calcula sola: cuánto quedó dando, como se ve en su hoja
  const comoSeVe = (k, v) => {
    const vecina = datos.map((f) => f[k]).find((x) => /^\d{2}:\d{2}$|^\d{4}-\d{2}-\d{2}/.test(x));
    return typeof v !== 'number' || !vecina
      ? String(v)
      : /^\d{2}:/.test(vecina)
        ? new Date(Math.round(v * 1440) * 60_000).toISOString().slice(11, 16)
        : new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  };
  const solas = (r.resultados ?? []).map((x) => ({
    ...x,
    titulo: titulos[x.k],
    quien: cuales.length > 1 ? quien(cuales[x.fila]) : '',
    pedia: cambia.find((c) => c.k === x.k).valor,
    da: x.da === null ? null : comoSeVe(x.k, x.da),
    con: [
      ...new Set(
        [...x.formula.matchAll(/(?<![!:A-Z$])\$?([A-Z]{1,3})\$?\d+(?![:(\d])/g)]
          .map((m) => titulos[[...m[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1])
          .filter(Boolean),
      ),
    ],
  }));
  // Un total escrito a mano no se entera de lo que cambió
  const aMano = totales
    .filter((f) => f.some((x, k) => leer(x, k) && !r.sola?.(f, k)))
    .map((f) => String(f.find((x) => x !== '') ?? ''));
  return { ...r, cambios, solas, en: una.nombre, hoja: hojas.length > 1 ? una.nombre : '', aMano };
}

function enCsv(original, { cuerpo, datos, totales, cuales, cambia, nueva, titulos, una }) {
  const texto = descifrar(original);
  const { separa, filas } = celdasCsv(texto);
  const enSuSitio = new Map(una.filas.map((f, i) => [f, filas[i]])); // las mismas filas, con el lugar de cada celda
  const citar = (v) => (v.includes(separa) || /["\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const escrito = ({ k, valor }) =>
    citar(
      comoLaColumna(
        valor,
        datos.map((f) => f[k]),
      ),
    );
  const cambios = [];
  if (nueva) {
    const va = Array.from({ length: titulos.length }, (_, k) => {
      const c = cambia.find((x) => x.k === k);
      return c ? escrito(c) : '';
    }).join(separa);
    const salto = /\r\n/.test(texto) ? '\r\n' : '\n';
    const primerTotal =
      totales.length && enSuSitio.get(totales.find((f) => cuerpo.indexOf(f) > cuerpo.indexOf(datos.at(-1))) ?? null);
    const ultima = enSuSitio.get(datos.at(-1) ?? una.filas.at(-1)).at(-1).hasta;
    cambios.push(
      primerTotal
        ? { desde: primerTotal[0].desde, hasta: primerTotal[0].desde, por: `${va}${salto}` }
        : { desde: ultima, hasta: ultima, por: `${salto}${va}` },
    );
  } else {
    for (const f of cuales)
      for (const c of cambia) {
        const lugar = enSuSitio.get(f);
        const celda = lugar[c.k];
        if (celda) cambios.push({ desde: celda.desde, hasta: celda.hasta, por: escrito(c) });
        else
          cambios.push({
            desde: lugar.at(-1).hasta,
            hasta: lugar.at(-1).hasta,
            por: `${separa.repeat(c.k - lugar.length + 1)}${escrito(c)}`,
          }); // esa fila venía corta
      }
  }
  let nuevo = texto;
  for (const c of cambios.sort((a, b) => b.desde - a.desde))
    nuevo = nuevo.slice(0, c.desde) + c.por + nuevo.slice(c.hasta);
  return { datos: cifrar(nuevo, original) };
}
