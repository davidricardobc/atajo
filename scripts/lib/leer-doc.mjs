// Saca el texto de lo que la gente manda: Word, Excel y PowerPoint (los de ahora y los de antes), OpenDocument, PDF, correos, facturas
// electrónicas, un chat de WhatsApp, un .zip, CSV, páginas y textos en cualquier codificación. Solo lee; no corre nada de lo que
// traen (fórmulas, macros, enlaces). Las imágenes, y un PDF que es una foto, los mira Claude directo.
//
// Se mira lo que el archivo es por dentro, no cómo se llama: el .xls de un banco suele ser una página, y mucho .doc es un .rtf.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fechaHoy } from './comun.mjs';
import { mesPrimeroAqui } from './fechas.mjs';
import { queImagen } from './foto.mjs';
import { di } from './idiomas.mjs';
import {
  comoCita,
  correoComoTexto,
  correoDeEml,
  deIcs,
  enLetras,
  eventosDe,
  loNuevoDe,
  pedazosDe,
} from './leer-correo.mjs';
import { deXmlSuelto } from './leer-factura.mjs';
import { leerPdf } from './leer-pdf.mjs';
import {
  abrirCaja,
  correoDeOutlook,
  fotosDeCaja,
  hojasDe2003,
  hojasDeWeb,
  laminasDePpt,
  libroViejo,
  textoDeDoc,
  textoDeRtf,
} from './leer-viejos.mjs';
import { nombreLimpio } from './nombres.mjs';
import { lector } from './numeros.mjs';
import { nombreDeClaves, nombreEsSecreto } from './secretos.mjs';
import { leerCsv } from './xlsx.mjs';
import { deTarjetas } from './tarjetas.mjs';
import { faltaElResultado, letras, recalculaAlAbrir, resultadosQueFaltan } from './xlsx-libro.mjs';
import { conReloj } from './reloj.mjs';
import { deHtml, recorrer, sinEntidades } from './xml.mjs';
import { abrirZip } from './zip.mjs';

/** Qué es por dentro, sin creerle al nombre: 'zip' (un Office de ahora), 'caja' (uno de antes, o con clave), 'rtf', 'web', 'excel-xml', 'correo', 'texto' u 'otro'. */
function queEs(ruta) {
  const b = Buffer.alloc(8192);
  const f = fs.openSync(ruta, 'r');
  let n;
  try {
    n = fs.readSync(f, b, 0, b.length, 0);
  } finally {
    fs.closeSync(f);
  }
  if (n > 7 && (b.readUInt32BE(0) === 0xd0cf11e0 || (b[0] === 9 && [0, 2, 4].includes(b[1]) && b[2] < 9 && !b[3])))
    return 'caja'; // lo segundo, un Excel de 1990
  if (n > 3 && [0x504b0304, 0x504b0506].includes(b.readUInt32BE(0))) return 'zip';
  if (b.subarray(0, 1024).includes('%PDF-')) return 'pdf';
  const t = descifrar(b.subarray(0, n)).replace(/^[\s\ufeff]+/, '');
  if (t.startsWith('{\\rtf')) return 'rtf';
  if (
    /^(?:MIME-Version|Content-Type|Message-ID|From|Date|Subject|Received|Return-Path|Delivered-To|X-[\w-]+): \S/i.test(
      t,
    ) &&
    /^(?:MIME-Version|Content-Type|Received|Message-ID):/im.test(t)
  )
    return 'correo';
  if (/<(?:\w+:)?Workbook\b[^>]*office:spreadsheet/.test(t)) return 'excel-xml';
  if (/<(?:!doctype html|html|table|head|meta|body)\b/i.test(t)) return 'web';
  return t.includes('\0') ? 'otro' : 'texto';
}

/** Un texto en la codificación en que venga. Los CSV de Excel en Windows casi nunca vienen en UTF-8. */
export function descifrar(datos) {
  if (datos[0] === 0xff && datos[1] === 0xfe) return datos.toString('utf16le', 2);
  if (datos[0] === 0xfe && datos[1] === 0xff) return Buffer.from(datos.subarray(2)).swap16().toString('utf16le');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(datos);
  } catch {
    return new TextDecoder('windows-1252').decode(datos);
  }
}

const enFila = (celdas) =>
  `| ${celdas
    .map((c) =>
      String(c)
        .replace(/\s*\n\s*/g, ' / ')
        .replace(/\|/g, '\\|')
        .trim(),
    )
    .join(' | ')} |`;

const ES_FOTO = /^(?!docProps\/|Thumbnails\/).*\.(?:png|jpe?g|gif|webp)$/i; // la miniatura del archivo no es una imagen suya
/** Las imágenes que trae adentro un Word, una presentación, un correo o un chat: [{ nombre, datos }]. */
export function fotosDe(ruta, tope = 20) {
  const suyas = ES_CORREO.test(ruta)
    ? elCorreo(ruta).adjuntos
    : queEs(ruta) === 'caja'
      ? fotosDeCaja(fs.readFileSync(ruta))
      : null;
  if (suyas) {
    const l = suyas.filter((x) => ES_FOTO.test(x.nombre));
    return { total: l.length, fotos: l.filter((x) => x.datos.length > 2000).slice(-tope) };
  }
  const z = abrirZip(ruta);
  try {
    return {
      total: z.nombres.filter((x) => ES_FOTO.test(x.nombre)).length,
      fotos: z.nombres
        .filter((x) => ES_FOTO.test(x.nombre) && x.tamano > 2000)
        .slice(-tope)
        .map((x) => ({ nombre: x.nombre, datos: z.leer(x.nombre) })),
    };
  } finally {
    z.cerrar();
  }
}
const susFotos = (n) =>
  n ? di(`Trae ${n === 1 ? 'una imagen' : `${n} imágenes`}.`, `It has ${n === 1 ? 'one image' : `${n} images`}.`) : '';

// ---------- Word ----------

/** El texto de una parte de Word, con sus títulos, listas y tablas. */
function textoDeWord(xml) {
  const lineas = [];
  const parrafos = []; // los que están abiertos: una caja de texto lleva párrafos dentro de otro
  const tablas = [];
  let [borrado, mudo, dentroDeTexto] = [0, 0, false];
  const cerrarParrafo = () => {
    const p = parrafos.pop();
    if (!p) return;
    const t = p.texto.replace(/[ \t]+$/g, '');
    const donde = tablas.at(-1)?.celda;
    if (donde) {
      if (t) donde.push(t);
      return;
    }
    const titulo = /^(?:heading|t[ií]?tulo|titre|title|encabezado)\s?(\d?)$/i.exec(p.estilo);
    lineas.push(
      t && titulo
        ? `${'#'.repeat(titulo[1] ? Math.min(Number(titulo[1]) + 1, 6) : 1)} ${t}`
        : t && p.punto !== null
          ? `${'  '.repeat(p.punto)}- ${t}`
          : t,
    );
  };
  for (const x of recorrer(xml)) {
    if (x.texto !== undefined) {
      if (dentroDeTexto && !borrado && !mudo && parrafos.length) parrafos.at(-1).texto += x.texto;
      continue;
    }
    const p = parrafos.at(-1);
    switch (x.nombre) {
      case 'w:p':
        if (x.abre) {
          parrafos.push({ texto: '', estilo: '', punto: null });
        }
        if (x.cierra) cerrarParrafo();
        break;
      case 'w:pStyle':
        if (p) p.estilo = x.de('w:val') ?? '';
        break;
      case 'w:numPr':
        if (p && x.abre) p.punto ??= 0;
        break;
      case 'w:ilvl':
        if (p) p.punto = Math.min(Number(x.de('w:val')) || 0, 6);
        break;
      case 'w:t':
        dentroDeTexto = x.abre && !x.cierra;
        break;
      case 'w:tab':
        if (p && x.abre && !x.de('w:pos') && !mudo) p.texto += '\t';
        break;
      case 'w:br':
      case 'w:cr':
        if (p && x.abre) p.texto += '\n';
        break;
      case 'w:noBreakHyphen':
        if (p && x.abre) p.texto += '-';
        break;
      case 'w:del':
      case 'w:moveFrom':
        borrado += x.abre && !x.cierra ? 1 : !x.abre ? -1 : 0;
        break;
      case 'mc:Fallback':
        mudo += x.abre && !x.cierra ? 1 : !x.abre ? -1 : 0;
        break;
      case 'w:tbl':
        if (x.abre) tablas.push({ filas: [], fila: null, celda: null });
        else {
          const t = tablas.pop();
          const hecha = t.filas.flatMap((f, i) => (i === 0 ? [enFila(f), `|${'---|'.repeat(f.length)}`] : [enFila(f)]));
          if (tablas.at(-1)?.celda) tablas.at(-1).celda.push(t.filas.map((f) => f.join(', ')).join(' / '));
          else lineas.push('', ...hecha, '');
        }
        break;
      case 'w:tr':
        if (tablas.length) {
          const t = tablas.at(-1);
          if (x.abre) t.fila = [];
          else if (t.fila) {
            t.filas.push(t.fila);
            t.fila = null;
          }
        }
        break;
      case 'w:tc':
        if (tablas.length) {
          const t = tablas.at(-1);
          if (x.abre) [t.celda, t.ancho] = [[], 1];
          else if (t.celda) {
            t.fila?.push(t.celda.join(' / '), ...Array(t.ancho - 1).fill(''));
            t.celda = null;
          }
        }
        break;
      case 'w:gridSpan':
        if (tablas.at(-1)?.celda) tablas.at(-1).ancho = Math.min(Math.max(Number(x.de('w:val')) || 1, 1), 60);
        break; // celdas unidas: lo que sigue queda en su columna
      default:
    }
  }
  return lineas
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function leerWord(ruta) {
  const z = abrirZip(ruta);
  try {
    // Casi siempre es word/document.xml, pero quien manda es esta lista
    const donde =
      [...recorrer(z.texto('_rels/.rels'))]
        .find((x) => x.nombre === 'Relationship' && /\/officeDocument$/.test(x.de('Type') ?? ''))
        ?.de('Target')
        ?.replace(/^\//, '') ?? 'word/document.xml';
    if (!z.tiene(donde)) throw new Error(di('no parece un documento de Word', "it doesn't look like a Word document"));
    const xml = z.texto(donde);
    const extra = [];
    if (z.tiene('word/comments.xml')) {
      const notas = z
        .texto('word/comments.xml')
        .split('</w:comment>')
        .map((c) => [/w:author="([^"]*)"/.exec(c)?.[1], textoDeWord(c).replace(/\s+/g, ' ')])
        .filter(([, t]) => t);
      if (notas.length)
        extra.push(
          `${di('Comentarios en el documento:', 'Comments in the document:')}\n${notas.map(([quien, t]) => `- ${sinEntidades(quien || di('Alguien', 'Someone'))}: ${t}`).join('\n')}`,
        );
    }
    const partes = (cual) =>
      [
        ...new Set(
          z.nombres
            .filter((x) => cual.test(x.nombre))
            .map((x) => textoDeWord(z.texto(x.nombre)))
            .filter((t) => /\p{L}/u.test(t)),
        ),
      ].join('\n');
    for (const [titulo, t] of [
      [di('Notas al pie:', 'Footnotes:'), partes(/^word\/footnotes\.xml$/)],
      [di('Notas al final:', 'Endnotes:'), partes(/^word\/endnotes\.xml$/)],
      [di('Encabezado y pie de página:', 'Page header and footer:'), partes(/^word\/(?:header|footer)\d*\.xml$/)],
    ])
      if (t) extra.push(`${titulo}\n${t}`);
    const cambios = /<w:(?:ins|del)\s/.test(xml);
    const fotos = z.nombres.filter((x) => ES_FOTO.test(x.nombre)).length;
    return {
      tipo: 'Word',
      texto: [textoDeWord(xml), ...extra].join('\n\n').trim(),
      nota: [
        cambios
          ? di(
              'Tiene cambios marcados: se muestra como quedaría al aceptarlos.',
              "It has tracked changes: this is how it'd look with them accepted.",
            )
          : '',
        susFotos(fotos),
      ]
        .filter(Boolean)
        .join(' '),
    };
  } finally {
    z.cerrar();
  }
}

/** El de LibreOffice (.odt): los mismos títulos, listas y tablas. */
function leerOdt(ruta) {
  const z = abrirZip(ruta);
  try {
    if (!z.tiene('content.xml'))
      throw new Error(di('no parece un documento de LibreOffice', "it doesn't look like a LibreOffice document"));
    const [lineas, tablas, parrafos, aparte] = [[], [], [], []];
    let [lista, mudo] = [0, 0];
    const abre = (x) => (x.abre && !x.cierra ? 1 : x.abre ? 0 : -1);
    for (const x of recorrer(z.texto('content.xml'))) {
      const p = parrafos.at(-1);
      if (x.texto !== undefined) {
        if (p && !mudo) p.texto += x.texto.replace(/\s+/g, ' ');
        continue;
      }
      const t = tablas.at(-1);
      switch (x.nombre) {
        case 'text:p':
        case 'text:h':
          if (x.abre)
            parrafos.push({ texto: '', titulo: x.nombre === 'text:h' ? Number(x.de('text:outline-level')) || 1 : 0 });
          if (x.cierra) {
            const { texto, titulo } = parrafos.pop() ?? { texto: '' };
            const dice = texto.replace(/[ \t]+$/, '');
            if (aparte.length) {
              if (dice) aparte.at(-1).push(dice);
            } else if (t?.celda) {
              if (dice) t.celda.push(dice);
            } else
              lineas.push(
                dice && titulo
                  ? `${'#'.repeat(Math.min(titulo + 1, 6))} ${dice}`
                  : dice && lista
                    ? `${'  '.repeat(Math.min(lista - 1, 6))}- ${dice}`
                    : dice,
              );
          }
          break;
        case 'text:list':
          lista = Math.max(0, lista + abre(x));
          break;
        case 'text:tab':
          if (p && x.abre) p.texto += '\t';
          break;
        case 'text:line-break':
          if (p && x.abre) p.texto += '\n';
          break;
        case 'text:s':
          if (p && x.abre) p.texto += ' '.repeat(Math.min(Number(x.de('text:c')) || 1, 80));
          break;
        case 'text:tracked-changes':
        case 'text:note-citation':
        case 'dc:date':
        case 'dc:creator':
        case 'meta:creator-initials':
          mudo = Math.max(0, mudo + abre(x));
          break;
        case 'text:note':
        case 'office:annotation':
          if (abre(x) > 0) aparte.push([]);
          else if (!x.abre && aparte.length) {
            const dice = aparte.pop().join(' ');
            if (dice) lineas.aparte = [...(lineas.aparte ?? []), dice];
          }
          break;
        case 'table:table':
          if (abre(x) > 0) tablas.push({ filas: [], fila: null, celda: null });
          else if (!x.abre && t) {
            tablas.pop();
            const filas = t.filas.filter((f) => f.some(Boolean));
            if (tablas.at(-1)?.celda) tablas.at(-1).celda.push(filas.map((f) => f.join(', ')).join(' / '));
            else
              lineas.push(
                '',
                ...filas.flatMap((f, i) => (i ? [enFila(f)] : [enFila(f), `|${'---|'.repeat(f.length)}`])),
                '',
              );
          }
          break;
        case 'table:table-row':
          if (t) {
            if (x.abre) t.fila = [];
            if (x.cierra && t.fila) {
              t.filas.push(t.fila);
              t.fila = null;
            }
          }
          break;
        case 'table:table-cell':
        case 'table:covered-table-cell':
          if (t?.fila) {
            if (x.abre) t.celda = [];
            if (x.cierra && t.celda) {
              t.fila.push(t.celda.join(' / '));
              t.celda = null;
            }
          }
          break;
        default:
      }
    }
    const notas = lineas.aparte ?? [];
    return {
      tipo: di('documento', 'document'),
      nota: susFotos(z.nombres.filter((x) => /^Pictures\//.test(x.nombre) && ES_FOTO.test(x.nombre)).length),
      texto: `${lineas
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()}${notas.length ? `\n\n${di('Notas y comentarios:', 'Notes and comments:')}\n${notas.map((x) => `- ${x}`).join('\n')}` : ''}`.trim(),
    };
  } finally {
    z.cerrar();
  }
}

const pagina = (texto) => ({ tipo: di('página', 'page'), nota: '', texto: deHtml(texto) });
/** Un documento, según lo que es por dentro: hay .doc que son un .rtf, una página o un Word de ahora. */
function leerEscrito(ruta, ext) {
  const es = queEs(ruta);
  if (es === 'zip' || (es === 'otro' && /^\.doc[xm]$/.test(ext))) return leerWord(ruta);
  const datos = fs.readFileSync(ruta);
  if (es === 'caja') return { tipo: 'Word', nota: susFotos(fotosDeCaja(datos).length), texto: textoDeDoc(datos) };
  if (es === 'rtf') return { tipo: di('texto con formato', 'formatted text'), nota: '', texto: textoDeRtf(datos) };
  if (es === 'web') return pagina(descifrar(datos));
  if (es === 'correo') return leerPaginaGuardada(datos);
  if (es === 'otro' || /^\.doc[xm]$/.test(ext))
    throw new Error(
      di(
        'está dañado, o no es un documento de Word: que lo manden otra vez, o en PDF',
        "it's damaged, or it isn't a Word document: ask for it again, or as a PDF",
      ),
    );
  return { tipo: di('texto', 'text'), nota: '', texto: descifrar(datos).replace(/\r\n?/g, '\n').trim() };
}

// ---------- Excel ----------

const columna = (r) => [...r.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
/** El número de una fecha de Excel, como la escribe la gente: 2026-12-22, o con la hora si la trae. */
function fechaDeExcel(n, desde1904) {
  const d = new Date(Math.round((n + (desde1904 ? 1462 : 0) - 25569) * 86400) * 1000);
  if (Number.isNaN(d.getTime())) return String(n);
  const iso = d.toISOString();
  return n < 1 ? iso.slice(11, 16) : Number.isInteger(n) ? iso.slice(0, 10) : iso.slice(0, 16).replace('T', ' ');
}

// [h]:mm es cuánto duró: treinta y seis horas son 36:00, no el mediodía del 31 de diciembre de 1899
const sinLetreros = (f = '') => f.replace(/"[^"]*"|\\./g, ''); // hay formatos con cientos de comillas: se quitan de una sola pasada
const DE_DURACION = (n, formatos) => n === 46 || /\[(?:h+|m+|s+)\]/i.test(sinLetreros(formatos.get(n)));
const queDura = (n) => {
  const min = Math.round(Math.abs(n) * 1440);
  return `${n < 0 ? '-' : ''}${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
};
const DE_FECHA = (n, formatos) =>
  (n >= 14 && n <= 22) ||
  (n >= 45 && n <= 47) ||
  /[ymdhs]/i.test(sinLetreros(formatos.get(n)).replace(/\[[^\]]*\]/g, ''));
/** 9012.399999999994 es 9012.4: ese resto lo deja el computador al sumar, y Excel no lo muestra. Un número largo se queda como es. */
const sinPolvo = (n) => {
  const [corto, largo] = [Number(n.toPrecision(12)), Number(n.toPrecision(15))];
  return Math.abs(corto - n) <= Math.abs(n) * 1e-13 && String(corto).length + 3 < String(largo).length ? corto : largo;
};
/** Lo que se ve en una casilla { t, s, v }, igual en un Excel de ahora y en uno de antes. estilos: el número de formato de cada uno. */
function comoSeVe({ formatos, estilos, desde1904, textos = [], numeros }) {
  const [esFecha, dura] = [estilos.map((n) => DE_FECHA(n, formatos)), estilos.map((n) => DE_DURACION(n, formatos))];
  return ({ t, s, v }) =>
    t === 's'
      ? (textos[Number(v)] ?? '')
      : t === 'b'
        ? v === '1'
          ? di('sí', 'yes')
          : 'no'
        : t === 'n' && v !== '' && dura[s]
          ? queDura(Number(v))
          : t === 'n' && v !== '' && esFecha[s]
            ? fechaDeExcel(Number(v), desde1904)
            : t === 'n' && v !== ''
              ? (numeros ? Number : String)(sinPolvo(Number(v)))
              : v;
}
/** Una hoja con huecos, sin sus filas vacías. */
function sinHuecos({ filas, ...h }) {
  const llenas = Array.from(filas, (f, j) => ({ n: j + 1, f: Array.from(f ?? [], (c) => c ?? '') })).filter((x) =>
    x.f.some((c) => c !== ''),
  );
  return { ...h, renglones: llenas.map((x) => x.n), filas: llenas.map((x) => x.f) };
}

/** Los textos de un Excel van aparte, en una lista: cada casilla solo dice cuál es el suyo. */
export const textosCompartidos = (xml) =>
  xml
    .split(/<\/(?:\w+:)?si>/)
    .slice(0, -1)
    .map((si) =>
      [...si.replace(/<(\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)</g)]
        .map((m) => sinEntidades(m[1]))
        .join(''),
    );

/**
 * Las hojas de un Excel: [{ nombre, filas: [[texto]], renglones: el número de cada fila en la hoja }]. Las cifras salen sin puntos de miles y con punto decimal.
 * Con numeros, lo que en Excel es un número llega como número: para hacer cuentas, "2.125" escrito ya no dice cuál era.
 * Un Excel que hizo un programa puede traer las fórmulas sin su resultado: se calculan aquí, y `sinSaber` dice cuáles no se supo.
 */
export const leerHojas = (ruta, pide) => conReloj(ABRIR, () => abrirHojas(ruta, pide));
const ABRIR = 25_000; // milésimas: el libro más pesado que se probó tarda menos de tres segundos
function abrirHojas(ruta, { numeros = false } = {}) {
  const ext = path.extname(ruta).toLowerCase();
  const [es, nombre] = [queEs(ruta), path.basename(ruta, path.extname(ruta))];
  if (es === 'caja') return hojasDeAntes(fs.readFileSync(ruta), numeros);
  const deTexto = ['.csv', '.tsv', '.txt'].includes(ext);
  if (es !== 'zip' && (deTexto || ext === '.xls' || es === 'excel-xml')) {
    const texto = descifrar(fs.readFileSync(ruta));
    if (es === 'excel-xml')
      return hojasDe2003(texto).map(({ filas, ...h }) =>
        sinHuecos({
          ...h,
          filas: filas.map((f) => f.map((c) => (typeof c === 'number' ? (numeros ? Number : String)(sinPolvo(c)) : c))),
        }),
      );
    if (es === 'correo' && !deTexto)
      return pedazosDe(fs.readFileSync(ruta))
        .pedazos.filter((x) => x.tipo === 'text/html')
        .flatMap((x) => hojasDeWeb(enLetras(x.datos, x.como), nombre))
        .filter((h) => h.filas.length);
    if (es === 'web' && /<table\b/i.test(texto) && ext !== '.txt') return hojasDeWeb(texto, nombre);
    if (es === 'web' && !deTexto) return hojasDeWeb(texto, nombre);
    if (es === 'otro' && !deTexto)
      throw new Error(
        di(
          'está dañado, o no es un Excel: que lo manden otra vez',
          "it's damaged, or it isn't an Excel file: ask for it again",
        ),
      );
    return [{ nombre, filas: leerCsv(texto) }];
  }
  const z = abrirZip(ruta);
  try {
    if (z.tiene('content.xml')) return hojasDeOds(z.texto('content.xml'), numeros);
    if (!z.tiene('xl/workbook.xml'))
      throw new Error(
        z.tiene('xl/workbook.bin')
          ? di(
              'es un Excel binario (.xlsb). Que la persona lo abra y lo guarde como .xlsx',
              "it's a binary Excel file (.xlsb). Have the person open it and save it as .xlsx",
            )
          : di('no parece un Excel', "it doesn't look like an Excel file"),
      );
    const libro = z.texto('xl/workbook.xml');
    const desde1904 = /date1904="(?:1|true)"/.test(libro);
    const destinos = new Map(
      [...recorrer(z.texto('xl/_rels/workbook.xml.rels'))]
        .filter((x) => x.nombre === 'Relationship')
        .map((x) => [x.de('Id'), x.de('Target').replace(/^\/?(?:xl\/)?/, 'xl/')]),
    );
    const textos = z.tiene('xl/sharedStrings.xml') ? textosCompartidos(z.texto('xl/sharedStrings.xml')) : [];
    const estilos = z.texto('xl/styles.xml');
    const formatos = new Map(
      [...estilos.matchAll(/<(?:\w+:)?numFmt\s[^>]*?numFmtId="(\d+)"[^>]*?formatCode="([^"]*)"/g)].map((m) => [
        Number(m[1]),
        sinEntidades(m[2]),
      ]),
    );
    const suyos = [
      ...(/<(?:\w+:)?cellXfs[\s\S]*?<\/(?:\w+:)?cellXfs>/.exec(estilos)?.[0] ?? '').matchAll(
        /<(?:\w+:)?xf\s[^>]*?numFmtId="(\d+)"/g,
      ),
    ].map((m) => Number(m[1]));
    const mostrar = comoSeVe({ formatos, estilos: suyos, desde1904, textos, numeros });
    const recalcula = recalculaAlAbrir(libro);
    const hojas = [];
    for (const h of recorrer(libro)) {
      if (!/^(?:\w+:)?sheet$/.test(h.nombre ?? '') || !h.abre) continue;
      const donde = destinos.get(h.de('r:id') ?? h.de('\\w+:id'));
      if (!donde || !z.tiene(donde)) continue;
      const [filas, faltan] = [[], []];
      let [celda, enValor] = [null, false];
      for (const x of recorrer(z.texto(donde))) {
        if (x.texto !== undefined) {
          if (enValor && celda) celda.v += x.texto;
          continue;
        }
        const nombre = x.nombre.replace(/^\w+:/, '');
        if (nombre === 'c') {
          if (x.abre) celda = { r: x.de('r') ?? '', t: x.de('t') ?? 'n', s: Number(x.de('s') ?? 0), v: '' };
          if (x.cierra && celda) {
            const j = Number(/\d+/.exec(celda.r)?.[0] ?? filas.length + 1) - 1;
            const v = mostrar(celda);
            if (celda.f && celda.r && faltaElResultado(celda.t, celda.v, recalcula))
              faltan.push({ j, k: columna(celda.r), s: celda.s });
            if (v !== '' && j < 1_048_576) {
              filas[j] ??= [];
              filas[j][columna(celda.r) >= 0 ? columna(celda.r) : filas[j].length] = v;
            }
            celda = null;
          }
        } else if (nombre === 'v' || nombre === 't') enValor = x.abre && !x.cierra;
        else if (nombre === 'f') {
          enValor = false;
          if (celda) celda.f = true;
        }
      }
      hojas.push({
        nombre: h.de('name') ?? '',
        oculta: !!h.de('state') && h.de('state') !== 'visible',
        donde,
        filas,
        faltan,
      });
    }
    const hallados = hojas.some((h) => h.faltan.length) ? resultadosQueFaltan(ruta, hojas, textos) : new Map();
    return hojas.map(({ filas, faltan, ...h }) => {
      const sinSaber = [];
      for (const { j, k, s } of faltan) {
        const { valor, formula } = hallados.get(`${h.nombre}|${j + 1},${k}`) ?? { valor: null, formula: '' };
        if (valor === null)
          sinSaber.push(`${letras(k)}${j + 1} (=${formula.length > 60 ? `${formula.slice(0, 60)}…` : formula})`);
        else if (valor !== '') {
          filas[j] ??= [];
          filas[j][k] = mostrar({
            t: typeof valor === 'number' ? 'n' : typeof valor === 'boolean' ? 'b' : 'str',
            s,
            v: typeof valor === 'boolean' ? String(Number(valor)) : String(valor),
          });
        }
      }
      return sinHuecos({ ...h, filas, sinSaber });
    });
  } finally {
    z.cerrar();
  }
}

/** Las hojas de un Excel de antes (.xls), de 1993 en adelante. */
function hojasDeAntes(datos, numeros) {
  const { hojas, ...libro } = libroViejo(datos);
  const mostrar = comoSeVe({ ...libro, numeros });
  return hojas.map(({ en, casillas, sinCuenta, ...h }) => {
    const filas = [];
    for (const { j, k, ...c } of casillas) {
      const v = mostrar(c);
      if (v !== '') (filas[j] ??= [])[k] = v;
    }
    return sinHuecos({ ...h, filas, sinSaber: sinCuenta.map(({ j, k }) => `${letras(k)}${j + 1}`) });
  });
}

function hojasDeOds(xml, numeros) {
  return xml
    .split(/<table:table\s/)
    .slice(1)
    .map((t) => ({
      nombre: sinEntidades(/table:name="([^"]*)"/.exec(t)?.[1] ?? ''),
      filas: t
        .split(/<table:table-row\b/)
        .slice(1)
        .map((f) =>
          f
            .split(/<table:(?:covered-)?table-cell\b/)
            .slice(1)
            .flatMap((c) => {
              const valor =
                numeros && /office:value-type="(?:float|currency|percentage)"/.test(c)
                  ? /office:value="([^"]+)"/.exec(c)?.[1]
                  : undefined;
              const texto =
                valor !== undefined
                  ? Number(valor)
                  : [...c.matchAll(/<text:p[^>]*>([\s\S]*?)<\/text:p>/g)]
                      .map((m) => sinEntidades(m[1].replace(/<[^>]+>/g, '')))
                      .join(' / ');
              return Array(
                texto !== ''
                  ? Math.min(Number(/table:number-columns-repeated="(\d+)"/.exec(c)?.[1] ?? 1), 100)
                  : Math.min(Number(/table:number-columns-repeated="(\d+)"/.exec(c)?.[1] ?? 1), 30),
              ).fill(texto);
            }),
        )
        .filter((f) => f.some(lleno)),
    }));
}

const lleno = (c) => c !== '' && c !== undefined; // un 0 también es un dato
/** La fila de los títulos: la primera que tiene al menos la mitad de las columnas llenas. Encima suele ir un encabezado suelto. */
export function conTitulos(filas) {
  const ancho = filas.reduce((m, f) => Math.max(m, f.length), 0);
  const i = Math.max(
    0,
    filas.slice(0, 12).findIndex((f) => f.filter(lleno).length >= Math.max(2, ancho / 2)),
  );
  return {
    encima: filas.slice(0, i),
    titulos: Array.from(
      { length: ancho },
      (_, k) => String(filas[i]?.[k] ?? '') || di(`columna ${k + 1}`, `column ${k + 1}`),
    ),
    cuerpo: filas.slice(i + 1),
  };
}

// ---------- WhatsApp ----------

const MENSAJE =
  /^[\u200e\u200f]*(\[?)(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4}),?\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*(?:([ap])(\.?)\s*(?:m\.?)?)?(\]?\s*(?:-\s*)?)(.*)$/i;
const derecho = (texto) =>
  texto
    .replace(/\r\n?/g, '\n')
    .replace(/[\u202f\u00a0]/g, ' ')
    .split('\n');
/** Dónde empieza cada mensaje. Un mensaje puede traer renglones con fecha: solo cuenta lo que se escribe como el primero. */
function cabezasDe(lineas) {
  let primera;
  return lineas.map((l) => {
    const m = MENSAJE.exec(l);
    if (!m || m[2].length === 3 || m[4].length === 3 || (m[2].length === 4 && m[4].length > 2)) return null;
    const forma = `${m[1]}${m[9].trim()}${m[2].length > 2 ? 'a' : ''}`;
    return forma === (primera ??= forma) ? m : null;
  });
}
export const esChat = (texto) => cabezasDe(derecho(texto.slice(0, 20_000)).slice(0, 12)).filter(Boolean).length >= 2;

const dos = (n) => String(n).padStart(2, '0');
const diaDe = (m, mesPrimero) => {
  const [a, mes, d] = m[2].length > 2 ? [m[2], m[3], m[4]] : mesPrimero ? [m[4], m[2], m[3]] : [m[4], m[3], m[2]];
  return `${a.length === 2 ? `20${a}` : a}-${dos(mes)}-${dos(d)}`;
};
/**
 * ¿El mes va primero? Lo dice un número mayor que 12; si no hay, que las fechas vayan en orden y no pasen de hoy; después,
 * cómo escribe la hora: "p. m." y las 15:45 son de quien pone el día primero. Con "3:45 PM" puede ser cualquiera: { duda }.
 */
function ordenDe(cabezas) {
  const hay = cabezas.filter(Boolean);
  if (!hay.length || hay[0][2].length > 2) return {};
  if (hay.some((m) => Number(m[2]) > 12)) return {};
  if (hay.some((m) => Number(m[3]) > 12)) return { mesPrimero: true };
  const manana = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const [asi, alReves] = [false, true].map((mes) => {
    const dias = hay.map((m) => diaDe(m, mes));
    return {
      bien: dias.at(-1) <= manana && dias.every((x, i) => !i || x >= dias[i - 1]),
      dura: Date.parse(dias.at(-1)) - Date.parse(dias[0]),
    };
  });
  if (asi.bien !== alReves.bien) return { mesPrimero: alReves.bien };
  if (hay.some((m) => !m[7] || m[8])) return {};
  const mesPrimero = asi.dura === alReves.dura ? mesPrimeroAqui() : alReves.dura < asi.dura; // lo más junto es lo más probable
  return { mesPrimero, duda: hay.find((m) => m[2] !== m[3]) };
}

/** Un chat exportado: [{ dia, hora, quien, texto }]. Quien queda vacío en los avisos de WhatsApp. Con duda si no es claro el orden de las fechas. */
export function leerChat(texto) {
  const lineas = derecho(texto);
  const cabezas = cabezasDe(lineas);
  const { mesPrimero, duda } = ordenDe(cabezas);
  const mensajes = [];
  lineas.forEach((l, i) => {
    const m = cabezas[i];
    if (!m) {
      if (mensajes.length && l.trim()) mensajes.at(-1).texto += `\n${l.trim()}`;
      return;
    }
    const tarde = m[7]?.toLowerCase() === 'p';
    const h = m[7] ? (Number(m[5]) % 12) + (tarde ? 12 : 0) : Number(m[5]);
    const [, quien = '', dice = m[10]] = /^([^:]{1,60}?):\s([\s\S]*)$/.exec(m[10]) ?? [];
    mensajes.push({
      dia: diaDe(m, mesPrimero),
      hora: `${dos(h)}:${m[6]}`,
      quien: quien.replace(/^[\u200e~\s]+/, ''),
      texto: dice.replace(/\u200e/g, '').trim(),
    });
  });
  if (duda)
    mensajes.duda = di(
      `Ojo: no es claro si "${duda.slice(2, 5).join('/')}" empieza por el día o por el mes: lo leí como ${diaDe(duda, mesPrimero)}. Pregúntale.`,
      `Heads up: it isn't clear if "${duda.slice(2, 5).join('/')}" starts with the day or the month: I read it as ${diaDe(duda, mesPrimero)}. Ask them.`,
    );
  return mensajes;
}

const chatDe = (z) =>
  z.nombres
    .map((x) => x.nombre)
    .find((n) => /(?:^|\/)_chat\.txt$|(?:^|\/)(?:chat de whatsapp|whatsapp chat)[^/]*\.txt$/i.test(n)) ??
  z.nombres.map((x) => x.nombre).find((n) => /\.txt$/i.test(n) && esChat(z.texto(n)));

function contarChat(texto, { desde = '' } = {}) {
  const todos = leerChat(texto);
  const cuantos = new Map();
  for (const m of todos) if (m.quien) cuantos.set(m.quien, (cuantos.get(m.quien) ?? 0) + 1);
  const quienes = [...cuantos].sort((a, b) => b[1] - a[1]);
  const muestra = desde ? todos.filter((m) => m.dia >= desde) : todos.slice(-150);
  let dia = '';
  const lineas = muestra.flatMap((m) => [
    ...(m.dia === dia ? [] : [`\n${(dia = m.dia)}`]),
    `- ${m.hora} ${m.quien ? `${m.quien}: ` : ''}${m.texto.replace(/\n/g, '\n  ')}`,
  ]);
  const nombres = quienes
    .slice(0, 8)
    .map(([q, n]) => `${q} (${n})`)
    .join(', ');
  const [primero, ultimo] = [todos[0]?.dia, todos.at(-1)?.dia];
  return {
    tipo: di('chat de WhatsApp', 'WhatsApp chat'),
    chat: true,
    texto: lineas.join('\n').trim(),
    nota:
      di(
        `${todos.length} mensajes, del ${primero} al ${ultimo}. Escriben: ${nombres}${quienes.length > 8 ? ` y ${quienes.length - 8} más` : ''}.${muestra.length < todos.length ? ` Aquí van ${desde ? `los ${muestra.length} desde el ${desde}` : 'los últimos 150'}; para más atrás, --desde AAAA-MM-DD.` : ''}`,
        `${todos.length} messages, from ${primero} to ${ultimo}. Writing: ${nombres}${quienes.length > 8 ? ` and ${quienes.length - 8} more` : ''}.${muestra.length < todos.length ? ` Here are ${desde ? `the ${muestra.length} since ${desde}` : 'the last 150'}; to go further back, --desde YYYY-MM-DD.` : ''}`,
      ) + (todos.duda ? ` ${todos.duda}` : ''),
  };
}

// ---------- Lo demás ----------

const ES_FILA = /^\| .* \|$/;
/** Los párrafos de una lámina, con cada fila de sus tablas en un renglón: sueltas, las celdas parecían puntos aparte. */
function conTablas(xml, { tabla, fila, celda }, parrafos) {
  const filas = (t) =>
    t
      .split(fila)
      .slice(0, -1)
      .map((f) =>
        enFila(
          f
            .split(celda)
            .slice(0, -1)
            .map((c) => parrafos(c).join('\n')),
        ),
      );
  return xml.split(tabla).flatMap((t, i) => (i % 2 ? filas(t).filter((f) => /[^|\s]/.test(f)) : parrafos(t)));
}
const EN_PPTX = { tabla: /(<a:tbl>[\s\S]*?<\/a:tbl>)/, fila: '</a:tr>', celda: '</a:tc>' };
const EN_ODP = {
  tabla: /(<table:table[\s>][\s\S]*?<\/table:table>)/,
  fila: '</table:table-row>',
  celda: '</table:table-cell>',
};
const CAJA_DE_LAMINA = /<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/g;
const ES_NUMERO_DE_LAMINA = /<p:ph\b[^>]*\btype="sldNum"/;
const ES_TITULO_DE_LAMINA = /<p:ph\b[^>]*\btype="(?:title|ctrTitle)"/;

/** Las láminas como texto: [{ textos: [título, ...], notas: [] }]. */
const enLaminas = (laminas, fotos = 0) => ({
  tipo: 'PowerPoint',
  nota: [
    di(
      `${laminas.length === 1 ? 'Una lámina' : `${laminas.length} láminas`}.`,
      `${laminas.length === 1 ? 'One slide' : `${laminas.length} slides`}.`,
    ),
    susFotos(fotos),
  ]
    .filter(Boolean)
    .join(' '),
  texto: laminas
    .map(({ textos: [titulo = '', ...resto], notas = [] }, i) =>
      [
        `## ${i + 1}. ${titulo}`,
        ...resto.map((t) => (ES_FILA.test(t) ? t : `- ${t}`)),
        ...(notas.length ? [di(`Notas: ${notas.join(' ')}`, `Notes: ${notas.join(' ')}`)] : []),
      ].join('\n'),
    )
    .join('\n\n'),
});
function leerPresentacion(ruta) {
  const es = queEs(ruta);
  if (es === 'caja') {
    const datos = fs.readFileSync(ruta);
    return enLaminas(laminasDePpt(datos), fotosDeCaja(datos).length);
  }
  const z = abrirZip(ruta);
  try {
    if (z.tiene('content.xml')) {
      // la de LibreOffice
      const parrafos = (xml) =>
        xml
          .split(/<\/text:(?:p|h)>/)
          .map((p) =>
            sinEntidades(p.replace(/<text:s\b[^>]*>/g, ' ').replace(/<[^>]*>/g, ''))
              .replace(/\s+/g, ' ')
              .trim(),
          )
          .filter(Boolean);
      return enLaminas(
        z
          .texto('content.xml')
          .split(/<draw:page\s/)
          .slice(1)
          .map((l) => {
            const [lamina, notas = ''] = l.slice(l.indexOf('>') + 1).split(/<presentation:notes\b/);
            return {
              textos: conTablas(lamina, EN_ODP, parrafos),
              notas: parrafos(notas.slice(notas.indexOf('>') + 1)),
            };
          }),
      );
    }
    const enlaces = (de) =>
      new Map(
        z.tiene(de)
          ? [...recorrer(z.texto(de))]
              .filter((x) => x.nombre === 'Relationship')
              .map((x) => [
                x.de('Id'),
                {
                  tipo: x.de('Type') ?? '',
                  a: path.posix
                    .normalize(
                      path.posix.join(
                        '/ppt',
                        (x.de('Target') ?? '').startsWith('/')
                          ? `../${x.de('Target')}`
                          : `${/slides\//.test(de) ? 'slides/' : ''}${x.de('Target') ?? ''}`,
                      ),
                    )
                    .slice(1),
                },
              ])
          : [],
      );
    // El orden lo dice la presentación, no el número del archivo: al mover una lámina, el número se queda
    const suyas = enlaces('ppt/_rels/presentation.xml.rels');
    const enOrden = [...z.texto('ppt/presentation.xml').matchAll(/<p:sldId\s[^>]*?r:id="([^"]+)"/g)]
      .map((m) => suyas.get(m[1])?.a)
      .filter((x) => x && z.tiene(x));
    const laminas = enOrden.length
      ? enOrden
      : z.nombres
          .map((x) => /^ppt\/slides\/slide(\d+)\.xml$/.exec(x.nombre))
          .filter(Boolean)
          .sort((a, b) => a[1] - b[1])
          .map((m) => m[0]);
    if (!laminas.length)
      throw new Error(di('no parece una presentación de PowerPoint', "it doesn't look like a PowerPoint presentation"));
    const parrafos = (xml) =>
      xml
        .replace(/<a:br\b[^>]*>/g, '<a:t> </a:t>')
        .split('</a:p>')
        .map((p) =>
          [...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)]
            .map((m) => sinEntidades(m[1]))
            .join('')
            .trim(),
        )
        .filter(Boolean);
    // El número de cada lámina no dice nada: sale el que está marcado como tal, y el escrito a mano si más de la mitad lo trae
    const cajas = laminas.map((l) => (z.texto(l).match(CAJA_DE_LAMINA) ?? []).map((x) => parrafos(x).join(' ')));
    const numeradas = cajas.filter((c, i) => c.includes(String(i + 1))).length;
    const sobra = (x, i) =>
      ES_NUMERO_DE_LAMINA.test(x) ||
      (numeradas > 2 && numeradas > laminas.length / 2 && parrafos(x).join(' ') === String(i + 1));
    return enLaminas(
      laminas.map((l, i) => {
        let titulo = '';
        const resto = z.texto(l).replace(CAJA_DE_LAMINA, (x) => {
          if (sobra(x, i)) return '';
          if (titulo || !ES_TITULO_DE_LAMINA.test(x)) return x;
          titulo = parrafos(x).join(' ');
          return titulo ? '' : x;
        });
        const cuerpo = conTablas(resto, EN_PPTX, parrafos);
        const notas = [...enlaces(l.replace('slides/', 'slides/_rels/').concat('.rels')).values()].find((x) =>
          /\/notesSlide$/.test(x.tipo),
        )?.a;
        return {
          textos: titulo ? [titulo, ...cuerpo] : ES_FILA.test(cuerpo[0] ?? '') ? ['', ...cuerpo] : cuerpo,
          notas: notas && z.tiene(notas) ? parrafos(z.texto(notas)).filter((t) => !/^\d+$/.test(t)) : [],
        };
      }),
      z.nombres.filter((x) => /^ppt\/media\//.test(x.nombre) && ES_FOTO.test(x.nombre)).length,
    );
  } finally {
    z.cerrar();
  }
}

/** Un libro (.epub): sus capítulos en orden. */
function leerLibro(ruta) {
  const z = abrirZip(ruta);
  try {
    const opf =
      [...recorrer(z.texto('META-INF/container.xml'))].find((x) => x.nombre === 'rootfile')?.de('full-path') ?? '';
    const partes = [...recorrer(z.texto(opf))];
    const piezas = new Map(
      partes
        .filter((x) => /(?:^|:)item$/.test(x.nombre ?? '') && x.abre)
        .map((x) => [x.de('id'), decodeURIComponent(x.de('href') ?? '')]),
    );
    const capitulos = partes
      .filter((x) => /(?:^|:)itemref$/.test(x.nombre ?? ''))
      .map((x) => path.posix.join(path.posix.dirname(opf), piezas.get(x.de('idref')) ?? ''))
      .filter((x) => z.tiene(x));
    if (!capitulos.length) throw new Error(di('no parece un libro .epub', "it doesn't look like an .epub book"));
    const titulo = sinEntidades(/<dc:title[^>]*>([^<]*)</.exec(z.texto(opf))?.[1] ?? '').trim();
    return {
      tipo: di('libro', 'book'),
      nota: [titulo && `«${titulo}».`, di(`${capitulos.length} partes.`, `${capitulos.length} parts.`)]
        .filter(Boolean)
        .join(' '),
      texto: capitulos
        .map((c) => deHtml(z.texto(c)))
        .filter(Boolean)
        .join('\n\n'),
    };
  } finally {
    z.cerrar();
  }
}

// ---------- Un archivo que trae otros: un correo, un .zip ----------

const ES_CORREO = /\.(?:eml|msg)$/i;
const elCorreo = (ruta) => {
  const datos = fs.readFileSync(ruta);
  return queEs(ruta) === 'caja' ? correoDeOutlook(datos) : correoDeEml(datos);
};
/** Un correo guardado como página, o una página guardada en un solo archivo (.mht). */
function leerPaginaGuardada(datos) {
  const { cabeza, pedazos } = pedazosDe(datos);
  const paginas = pedazos.filter((x) => x.tipo === 'text/html').map((x) => deHtml(enLetras(x.datos, x.como)));
  const textos = pedazos.filter((x) => x.tipo === 'text/plain').map((x) => enLetras(x.datos, x.como));
  return {
    tipo: di('página guardada', 'saved page'),
    nota: enLetras(Buffer.from(cabeza['x-title'] ?? '', 'latin1')),
    texto: (paginas.length ? paginas : textos).join('\n\n').trim(),
  };
}

// Lo que un correo no debería traer: abrirlo es como entran casi todos los virus
export const DE_TRAMPA =
  /\.(?:exe|com|scr|pif|bat|cmd|ps1|vb[se]?|jse?|ws[fh]|hta|msix?|appx|lnk|jar|reg|iso|img|vhdx?|cpl|dll|chm|url|scf|one)$/i;
const [CUANTOS_DENTRO, LETRAS_DENTRO, PESO_DENTRO] = [6, 6000, 15 * 1024 * 1024];
/** Lo que trae adentro un correo o un .zip: [{ nombre, pesa, datos() }]. null si no es de esos. */
export function abrirLoDeAdentro(ruta) {
  const ext = path.extname(ruta).toLowerCase();
  if (ES_CORREO.test(ruta)) {
    const l = elCorreo(ruta).adjuntos.filter((x) => !x.enElTexto);
    return {
      lista: l.map((x) => ({ nombre: x.nombre, pesa: x.datos.length, datos: () => x.datos })),
      cerrar: () => {},
    };
  }
  if (ext !== '.zip') return null;
  const z = abrirZip(ruta);
  return {
    lista: z.nombres
      .filter((x) => !/\/$|^__MACOSX\/|(?:^|\/)\.DS_Store$/.test(x.nombre))
      .map((x) => ({ nombre: x.nombre, pesa: x.tamano, datos: () => z.leer(x.nombre) })),
    cerrar: z.cerrar,
  };
}
/** Lee los primeros que se pueden leer: [{ nombre, tipo, nota, texto, titulo }] o { nombre, falla }. */
function leerLosDeAdentro(lista, hondo) {
  const sirven =
    hondo > 1
      ? []
      : lista.filter(
          (x) =>
            LEIBLES.includes(path.extname(x.nombre).toLowerCase()) &&
            !nombreEsSecreto(x.nombre) &&
            !nombreDeClaves(x.nombre) &&
            x.pesa &&
            x.pesa <= PESO_DENTRO,
        );
  if (!sirven.length || sirven.length > CUANTOS_DENTRO * 2) return []; // una carpeta entera no se abre de una vez
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'atajo-'));
  try {
    return sirven.slice(0, CUANTOS_DENTRO).map((x, i) => {
      try {
        const r = path.join(carpeta, String(i), nombreLimpio(x.nombre) || `a${path.extname(x.nombre)}`);
        fs.mkdirSync(path.dirname(r));
        fs.writeFileSync(r, x.datos());
        return { nombre: nombreLimpio(x.nombre), ...leerDoc(r, { hondo: hondo + 1 }) };
      } catch (e) {
        return {
          nombre: nombreLimpio(x.nombre),
          falla: e.pideClave
            ? di(
                'pide una clave: sácalo con `sacar` y ábrelo con `abrir`',
                'it needs a password: take it out with `sacar` and open it with `abrir`',
              )
            : e.seVe
              ? di(
                  'es una foto o un escaneo: sácalo con `sacar` y míralo con Read',
                  "it's a photo or a scan: take it out with `sacar` and look at it with Read",
                )
              : e.message,
        };
      }
    });
  } finally {
    fs.rmSync(carpeta, { recursive: true, force: true });
  }
}
const comoVienen = (l) =>
  l
    .map((x) =>
      x.falla
        ? `[«${x.nombre}»] ${x.falla}`
        : `[«${x.nombre}» · ${x.tipo}${x.nota ? ` · ${x.nota}` : ''}]\n${x.texto.length > LETRAS_DENTRO ? `${x.texto.slice(0, x.texto.lastIndexOf('\n', LETRAS_DENTRO) > 0 ? x.texto.lastIndexOf('\n', LETRAS_DENTRO) : LETRAS_DENTRO)}\n${di('(sigue: para verlo completo, sácalo con `sacar`)', '(there is more: to see it all, take it out with `sacar`)')}` : x.texto}`,
    )
    .join('\n\n');
const avisoDeTrampa = (l) => {
  const x = l.map((y) => nombreLimpio(y.nombre)).find((n) => DE_TRAMPA.test(n));
  return x
    ? di(
        `Ojo: trae «${x}», que es un programa. Nadie serio manda eso: que no lo abra sin confirmarlo por otro lado.`,
        `Careful: it carries "${x}", which is a program. Nobody legitimate sends that: they shouldn't open it without checking another way.`,
      )
    : '';
};
/** Los papeles que trae, para sacar de ellos lo que se vence: la factura en .xml y la misma en PDF cuentan una vez. */
const papelesDe = (l) =>
  l.flatMap(
    (x) =>
      x.papeles ?? (x.texto && !x.chat && !x.hojas ? [{ titulo: x.titulo, texto: x.texto, fechado: x.fechado }] : []),
  );

const comoSacar = (ruta, lista) =>
  lista.length
    ? di(
        `Para dejar en la bandeja lo que trae: node scripts/bandeja.mjs sacar '${path.basename(ruta)}'`,
        `To leave what it carries in the inbox: node scripts/bandeja.mjs sacar '${path.basename(ruta)}'`,
      )
    : '';
function leerCorreo(ruta, hondo) {
  const correo = elCorreo(ruta);
  const lista = correo.adjuntos.filter((x) => !x.enElTexto);
  const [dentro, enElTexto] = [
    leerLosDeAdentro(
      lista.map((x) => ({ nombre: x.nombre, pesa: x.datos.length, datos: () => x.datos })),
      hondo,
    ),
    correo.adjuntos.length - lista.length,
  ];
  const suyo = correoComoTexto(correo);
  const nota = [
    avisoDeTrampa(lista),
    lista.length
      ? `${di(lista.length === 1 ? 'Un adjunto' : `${lista.length} adjuntos`, lista.length === 1 ? 'One attachment' : `${lista.length} attachments`)}: ${lista
          .slice(0, 12)
          .map((x) => nombreLimpio(x.nombre))
          .join(', ')}.`
      : '',
    enElTexto
      ? di(
          `${enElTexto === 1 ? 'Una imagen' : `${enElTexto} imágenes`} en el texto.`,
          `${enElTexto === 1 ? 'One image' : `${enElTexto} images`} in the text.`,
        )
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  return {
    tipo: di('correo', 'email'),
    nota,
    despues: comoSacar(ruta, lista),
    titulo: correo.asunto,
    fechado: correo.fecha?.getTime(),
    texto: [suyo, correo.cita && comoCita(correo.cita), comoVienen(dentro)].filter(Boolean).join('\n\n'),
    papeles: [
      ...(correo.cita ? [{ texto: '', eventos: [correo.cita] }] : []),
      { titulo: correo.asunto, texto: loNuevoDe(suyo), fechado: correo.fecha?.getTime() },
      ...papelesDe(dentro),
    ],
  };
}

function leerComprimido(ruta, { desde, hondo }) {
  const z = abrirZip(ruta);
  try {
    const chat = chatDe(z);
    if (chat) {
      const c = contarChat(z.texto(chat), { desde });
      const mas = z.nombres.length - 1;
      return {
        ...c,
        nota: `${c.nota}${mas > 0 ? di(` Trae además ${mas === 1 ? 'un archivo' : `${mas} archivos`} (fotos, audios).`, ` It also has ${mas === 1 ? 'one file' : `${mas} files`} (photos, audio).`) : ''}`,
      };
    }
  } finally {
    z.cerrar();
  }
  const { lista, cerrar } = abrirLoDeAdentro(ruta);
  try {
    const dentro = leerLosDeAdentro(
      [...lista].sort((a, b) => /\.xml$/i.test(b.nombre) - /\.xml$/i.test(a.nombre)),
      hondo,
    );
    const nombres = lista
      .slice(0, 200)
      .map((x) => `- ${x.nombre.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '')}`)
      .join('\n');
    return {
      tipo: di('carpeta comprimida', 'zipped folder'),
      despues: comoSacar(ruta, lista),
      titulo: dentro.find((x) => x.titulo)?.titulo,
      nota: [
        avisoDeTrampa(lista),
        di(
          `${lista.length === 1 ? 'Un archivo' : `${lista.length} archivos`} adentro.`,
          `${lista.length === 1 ? 'One file' : `${lista.length} files`} inside.`,
        ),
      ]
        .filter(Boolean)
        .join(' '),
      texto: [nombres, comoVienen(dentro)].filter(Boolean).join('\n\n'),
      papeles: papelesDe(dentro),
    };
  } finally {
    cerrar();
  }
}

const DE_TABLA = new Set(['.xlsx', '.xlsm', '.xls', '.ods', '.csv', '.tsv']);
export const esTabla = (ruta) => DE_TABLA.has(path.extname(ruta).toLowerCase());
export const LEIBLES = [
  '.docx',
  '.docm',
  '.doc',
  '.odt',
  '.xlsx',
  '.xlsm',
  '.xls',
  '.ods',
  '.csv',
  '.tsv',
  '.pptx',
  '.ppsx',
  '.ppt',
  '.pps',
  '.odp',
  '.pdf',
  '.zip',
  '.eml',
  '.msg',
  '.xml',
  '.txt',
  '.md',
  '.html',
  '.htm',
  '.mht',
  '.mhtml',
  '.rtf',
  '.epub',
  '.json',
  '.vcf',
  '.ics',
  '.srt',
  '.vtt',
];
/** Los que Claude ve con Read. Las demás fotos se le pasan antes: lib/foto.mjs. */
export const DE_CLAUDE = ['.pdf', '.png', '.jpg', '.jpeg', '.gif', '.webp'];

const DE_UNA = 60; // filas
/** Las filas de una hoja como texto, con sus títulos. filas: [desde, hasta], contando sin los títulos. */
export function hojaComoTexto({ nombre, filas }, [desde, hasta] = [1, DE_UNA]) {
  const { encima, titulos, cuerpo } = conTitulos(filas);
  const parte = cuerpo.slice(desde - 1, hasta);
  return [
    di(
      `## ${nombre} · ${cuerpo.length} filas, ${titulos.length} columnas`,
      `## ${nombre} · ${cuerpo.length} rows, ${titulos.length} columns`,
    ),
    ...encima.map((f) => f.filter(Boolean).join(' · ')).filter(Boolean),
    enFila(titulos),
    `|${'---|'.repeat(titulos.length)}`,
    ...parte.map((f) => enFila(titulos.map((_, k) => f[k] ?? ''))),
    ...(parte.length < cuerpo.length
      ? [
          di(
            `(van de la ${desde} a la ${Math.min(hasta, cuerpo.length)} de ${cuerpo.length}. ${comoVerMas(titulos, cuerpo, hasta)})`,
            `(rows ${desde} to ${Math.min(hasta, cuerpo.length)} of ${cuerpo.length}. ${comoVerMas(titulos, cuerpo, hasta)})`,
          ),
        ]
      : []),
  ].join('\n');
}

/** La columna que dice de qué día es cada fila, si la hoja va en ese orden: { k, dias }. */
function porFecha(titulos, cuerpo) {
  const leer = lector(cuerpo, titulos);
  for (const k of titulos.keys()) {
    const dias = cuerpo.map((f) => leer.fecha(String(f[k] ?? ''), k));
    const con = dias.filter(Boolean);
    if (con.length > cuerpo.length * 0.8 && con.filter((d, i) => i && d < con[i - 1]).length < con.length * 0.1)
      return { k, dias };
  }
  return null;
}
/** Qué filas de una hoja larga se muestran si nadie dijo cuáles. Si va por fechas, desde hace una semana: lo que ella pregunta casi nunca está arriba. */
function cualesFilas({ filas }, hoy = new Date()) {
  const { titulos, cuerpo } = conTitulos(filas);
  const va = cuerpo.length > DE_UNA ? porFecha(titulos, cuerpo) : null;
  if (!va) return [1, DE_UNA];
  const desde = va.dias.findIndex((d) => d && d >= fechaHoy(new Date(hoy.getTime() - 7 * 864e5)));
  const en = Math.min(desde < 0 ? Infinity : desde, cuerpo.length - DE_UNA) + 1;
  return [en, en + DE_UNA - 1];
}
/** Cómo pedir las que faltan, ya escrito: si no, hay que adivinar las opciones. */
function comoVerMas(titulos, cuerpo, hasta) {
  const va = porFecha(titulos, cuerpo);
  const nombre = titulos.find((t, k) => cuerpo.some((f) => /\p{L}{3}/u.test(String(f[k] ?? '')))) ?? titulos[0];
  const [otras, sirven] = [
    hasta < cuerpo.length ? `${hasta + 1}-${Math.min(hasta + DE_UNA, cuerpo.length)}` : `1-${DE_UNA}`,
    va ? `${titulos[va.k]}>=${fechaHoy()}` : `${nombre}~ana`,
  ];
  return di(
    `Otras: --filas ${otras}. Solo las que sirven: --donde '${sirven}'`,
    `Others: --filas ${otras}. Only the ones you need: --donde '${sirven}'`,
  );
}

/** Lo que no se puede leer aquí, y cómo pasarlo a algo que sí. */
const exportar = (programa, a) =>
  di(
    `es de ${programa}. Que la persona lo abra y escoja Archivo, Exportar a, ${a}`,
    `it's a ${programa} file. Have the person open it and choose File, Export To, ${a}`,
  );
const deGoogle = (a) =>
  di(
    `es solo un enlace a Google. Que la persona lo abra y escoja Archivo, Descargar, ${a}`,
    `it's only a link to Google. Have the person open it and choose File, Download, ${a}`,
  );
const apretado = () =>
  di(
    'es un archivo comprimido que no sé abrir. Que la persona lo abra en su computador y deje en la bandeja lo que trae adentro',
    "it's a compressed file I can't open. Have the person open it on their computer and drop what's inside in the inbox",
  );
const guardarComo = (que, a) =>
  di(
    `es ${que}. Que la persona lo abra y lo guarde como ${a}, o como PDF`,
    `it's ${que}. Have the person open it and save it as ${a}, or as a PDF`,
  );
const plano = (de) => () =>
  di(
    `es un plano de ${de}. Que se lo pidan en PDF a quien lo mandó`,
    `it's a ${de} drawing. Have them ask whoever sent it for a PDF`,
  );
const diseno = (de) => () =>
  di(
    `es un diseño de ${de}. Que se lo pidan en PDF o en JPG a quien lo mandó`,
    `it's a ${de} design. Have them ask whoever sent it for a PDF or a JPG`,
  );
const deAccess = () =>
  di(
    'es una base de datos de Access. Que la persona la abra y pase la tabla que necesita: Datos externos, Exportar, Excel',
    "it's an Access database. Have the person open it and pass along the table they need: External Data, Export, Excel",
  );
const COMO_PASARLO = {
  '.pages': () => exportar('Pages', 'Word'),
  '.numbers': () => exportar('Numbers', 'Excel'),
  '.key': () => exportar('Keynote', 'PowerPoint'),
  '.gdoc': () => deGoogle('Word'),
  '.gsheet': () => deGoogle('Excel'),
  '.gslides': () => deGoogle('PowerPoint'),
  '.rar': apretado,
  '.7z': apretado,
  '.tar': apretado,
  '.gz': apretado,
  '.xlsb': () => guardarComo(di('un Excel binario', 'a binary Excel file'), '.xlsx'),
  '.wps': () => guardarComo(di('de Microsoft Works', 'a Microsoft Works file'), '.docx'),
  '.wpd': () => guardarComo(di('de WordPerfect', 'a WordPerfect file'), '.docx'),
  '.pub': () => guardarComo(di('de Publisher', 'a Publisher file'), 'PDF').replace(/, o como PDF|, or as a PDF/, ''),
  '.accdb': deAccess,
  '.mdb': deAccess,
  '.dwg': plano('AutoCAD'),
  '.dxf': plano('AutoCAD'),
  '.dwf': plano('AutoCAD'),
  '.skp': plano('SketchUp'),
  '.rvt': plano('Revit'),
  '.ai': diseno('Illustrator'),
  '.eps': diseno('Illustrator'),
  '.psd': diseno('Photoshop'),
  '.indd': diseno('InDesign'),
  '.cdr': diseno('CorelDRAW'),
  '.fig': diseno('Figma'),
  '.url': () =>
    di(
      'es solo un enlace a una página. Que la persona la abra y la guarde como PDF',
      "it's only a link to a page. Have the person open it and save it as a PDF",
    ),
  '.webloc': () => COMO_PASARLO['.url'](),
  '.crdownload': aMedias,
  '.part': aMedias,
  '.download': aMedias,
};
function aMedias() {
  return di(
    'no terminó de bajar. Que la persona lo baje otra vez',
    "it didn't finish downloading. Have the person download it again",
  );
}
/** Lo que es por dentro uno que no lo dice en el nombre, o que dice algo que no conozco: la extensión que debería tener. '' si no se sabe. */
function deVerdad(ruta) {
  const es = queEs(ruta);
  if (es === 'caja') {
    try {
      const caja = abrirCaja(fs.readFileSync(ruta));
      return (
        [
          ['WordDocument', '.doc'],
          ['Workbook', '.xls'],
          ['Book', '.xls'],
          ['PowerPoint Document', '.ppt'],
          ['__properties_version1.0', '.msg'],
        ].find(([x]) => caja.tiene(x))?.[1] ?? ''
      );
    } catch {
      return '';
    }
  }
  if (es !== 'zip')
    return { pdf: '.pdf', rtf: '.rtf', correo: '.eml', 'excel-xml': '.xml', web: '.html', texto: '.txt' }[es] ?? '';
  try {
    const z = abrirZip(ruta);
    try {
      return (
        [
          ['word/document.xml', '.docx'],
          ['xl/workbook.xml', '.xlsx'],
          ['ppt/presentation.xml', '.pptx'],
          ['META-INF/container.xml', '.epub'],
        ].find(([x]) => z.tiene(x))?.[1] ??
        { text: '.odt', spreadsheet: '.ods', presentation: '.odp' }[
          /opendocument\.(\w+)/.exec(z.texto('mimetype'))?.[1]
        ] ??
        (z.tiene('Index.zip') || z.nombres.some((x) => /\.iwa$/.test(x.nombre)) ? '' : '.zip')
      );
    } finally {
      z.cerrar();
    }
  } catch {
    return '';
  }
}

/** Las hojas de un Excel o un CSV como texto. filas: [desde, hasta], o nada para que escoja qué mostrar de una hoja larga. */
function leerTabla(ruta, { filas, hoja }) {
  const hojas = abrirHojas(ruta).filter(
    (h) => h.filas.length && (!hoja || h.nombre.toLowerCase().includes(hoja.toLowerCase())),
  );
  if (!hojas.length)
    throw new Error(
      hoja
        ? di(`no hay una hoja que se llame "${hoja}"`, `there's no sheet called "${hoja}"`)
        : di('está vacío', "it's empty"),
    );
  const nombres = hojas.map((h) => `${h.nombre}${h.oculta ? di(' (oculta)', ' (hidden)') : ''}`).join(', '); // una hoja oculta puede ser algo que no quería mandar
  const sinSaber = hojas.flatMap((h) => (h.sinSaber ?? []).map((c) => `${h.nombre} ${c}`));
  const cuales = `${sinSaber.slice(0, 5).join(', ')}${sinSaber.length > 5 ? '…' : ''}`;
  const nota = [
    hojas.length > 1 || hojas[0].oculta
      ? di(
          `${hojas.length === 1 ? 'Una hoja' : `${hojas.length} hojas`}: ${nombres}.`,
          `${hojas.length === 1 ? 'One sheet' : `${hojas.length} sheets`}: ${nombres}.`,
        )
      : '',
    sinSaber.length
      ? di(
          `Ojo: ${sinSaber.length === 1 ? 'una fórmula vino sin su resultado y no la sé' : `${sinSaber.length} fórmulas vinieron sin su resultado y no las sé`} calcular: ${cuales}. No es un cero: la persona lo ve al abrirlo en Excel.`,
          `Heads up: ${sinSaber.length === 1 ? "one formula came without its result and I can't work it out" : `${sinSaber.length} formulas came without their results and I can't work them out`}: ${cuales}. That isn't a zero: they'll see it when they open it in Excel.`,
        )
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  const llegan = filas ? hojas.filter((h) => conTitulos(h.filas).cuerpo.length >= filas[0]) : hojas; // pedir de la 195 en adelante no es para la hoja de seis filas
  return {
    tipo: ['.csv', '.tsv'].includes(path.extname(ruta).toLowerCase()) ? di('tabla', 'table') : 'Excel',
    nota,
    texto: (llegan.length ? llegan : hojas).map((h) => hojaComoTexto(h, filas ?? cualesFilas(h))).join('\n\n'),
  };
}

/** Uno que se llama de una forma y por dentro es otra cosa: se lee como lo que es. */
function comoLoQueEs(ruta, es, pide) {
  const en = fs.mkdtempSync(path.join(os.tmpdir(), 'atajo-')); // WhatsApp manda documentos que se llaman «DOC-20261224-WA0003.»
  try {
    const copia = path.join(en, `${path.basename(ruta, path.extname(ruta)).replace(/\.+$/, '') || 'archivo'}${es}`);
    fs.copyFileSync(ruta, copia);
    return abrirDoc(copia, pide);
  } finally {
    fs.rmSync(en, { recursive: true, force: true });
  }
}

/** El texto de un PDF, página por página. Si es una foto o un escaneo no hay texto que sacar: lanza con `seVe`, y Claude lo mira con Read. */
function leerElPdf(ruta, pide) {
  const { paginas, total, clave, foto, otro } = leerPdf(fs.readFileSync(ruta), pide.clave);
  if (clave)
    throw Object.assign(new Error(di('pide una clave para abrirse', 'it needs a password to open')), {
      pideClave: true,
    });
  if (otro && !queImagen(ruta)) {
    const es = deVerdad(ruta);
    if (!es)
      throw new Error(
        di('está dañado, o no es un PDF: que lo manden otra vez', "it's damaged, or it isn't a PDF: ask for it again"),
      );
    const d = comoLoQueEs(ruta, es, pide); // el «PDF» que da el banco cuando la sesión se venció es una página
    const ojo = di(
      'Por dentro no es un PDF: si lo que dice es un aviso o un error, que lo bajen otra vez.',
      "It isn't a PDF inside: if what it says is a notice or an error, have them download it again.",
    );
    return { ...d, ojo, nota: [ojo, d.nota].filter(Boolean).join(' ') };
  }
  if (foto || !paginas.length)
    throw Object.assign(
      new Error(
        di(
          'es una foto o un escaneo, y no trae letras que se puedan sacar. Míralo con Read',
          "it's a photo or a scan, with no text to take out. Look at it with Read",
        ),
      ),
      { seVe: true },
    );
  const nota =
    total < 2
      ? ''
      : paginas.length < total
        ? di(
            `${total} páginas; aquí van las primeras ${paginas.length}.`,
            `${total} pages; here are the first ${paginas.length}.`,
          )
        : di(`${total} páginas.`, `${total} pages.`);
  return { tipo: 'PDF', nota, texto: paginas.map((p, k) => (k ? `${dePagina(k + 1)}\n${p}` : p)).join('\n\n') };
}
export const dePagina = (n) => di(`[pág. ${n}]`, `[page ${n}]`);

/**
 * Lee cualquier archivo conocido: { tipo, texto, nota }. De un correo, una factura o un .zip, además `titulo` (cómo llamarlo), `fechado`
 * (cuándo se escribió) y `papeles` [{ titulo, texto, fechado }]: cada cosa que trae, aparte.
 */
export const leerDoc = (ruta, pide) => conReloj(ABRIR, () => abrirDoc(ruta, pide));
function abrirDoc(ruta, { filas = null, hoja = '', desde = '', hondo = 0, clave = '' } = {}) {
  if (!fs.statSync(ruta).size)
    throw new Error(di('el archivo está vacío: no trae nada adentro', "the file is empty: there's nothing in it"));
  const ext = path.extname(ruta).toLowerCase();
  if (esTabla(ruta)) return { ...leerTabla(ruta, { filas, hoja }), hojas: true };
  if (['.docx', '.docm', '.doc', '.rtf'].includes(ext)) return leerEscrito(ruta, ext);
  if (['.pptx', '.ppsx', '.ppt', '.pps', '.odp'].includes(ext)) return leerPresentacion(ruta);
  if (ext === '.pdf') return leerElPdf(ruta, { filas, hoja, desde, hondo, clave });
  if (ext === '.odt') return leerOdt(ruta);
  if (ext === '.epub') return leerLibro(ruta);
  if (ES_CORREO.test(ext)) return leerCorreo(ruta, hondo);
  if (ext === '.zip') return leerComprimido(ruta, { desde, hondo });
  if (ext === '.xml' && queEs(ruta) === 'excel-xml') return { ...leerTabla(ruta, { filas, hoja }), hojas: true };
  if (!LEIBLES.includes(ext)) {
    const es = DE_TRAMPA.test(ruta) || COMO_PASARLO[ext] === aMedias ? '' : deVerdad(ruta);
    if (!es || (es === '.txt' && COMO_PASARLO[ext]))
      throw new Error(
        COMO_PASARLO[ext]?.() ??
          di(
            `no sé leer archivos ${ext ? `"${ext}"` : 'sin extensión'}. Que la persona lo abra y lo guarde como PDF, o que le tome un pantallazo`,
            `I can't read ${ext ? `"${ext}"` : 'extensionless'} files. Have the person open it and save it as a PDF, or take a screenshot of it`,
          ),
      );
    return comoLoQueEs(ruta, es, { filas, hoja, desde, hondo });
  }
  const datos = fs.readFileSync(ruta);
  if (ext === '.mht' || ext === '.mhtml') return leerPaginaGuardada(datos);
  const texto = descifrar(datos);
  if (ext === '.xml') {
    const x = deXmlSuelto(texto);
    return { papeles: [{ titulo: x.titulo, texto: x.texto }], ...x, nota: '' };
  }
  if (ext === '.ics') {
    const l = eventosDe(texto);
    return {
      tipo: di('calendario', 'calendar'),
      nota: l.length > 1 ? di(`${l.length} eventos.`, `${l.length} events.`) : '',
      texto: deIcs(texto) || texto.trim(),
      papeles: [{ texto: '', eventos: l }],
    };
  }
  if (ext === '.vcf') return deTarjetas(texto);
  if (ext === '.txt' && esChat(texto)) return contarChat(texto, { desde });
  if (ext === '.html' || ext === '.htm') return pagina(texto);
  return { tipo: di('texto', 'text'), nota: '', texto: texto.replace(/\r\n?/g, '\n').trim() };
}
