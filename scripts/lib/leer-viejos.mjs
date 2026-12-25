// Lee el Word, el Excel y el PowerPoint de antes (.doc, .xls, .ppt), que todavía mandan bancos, colegios y entidades, y el correo de
// Outlook (.msg). Los cuatro son la misma caja: un archivo con carpetas y archivos adentro (Compound File Binary de Microsoft).
// También lo que se hace pasar por ellos: la página con una tabla que un banco llama .xls, y el .rtf que alguien guardó como .doc.
// Solo saca lo escrito: no corre macros, no calcula fórmulas ni sigue enlaces. Lo que viene dañado se salta; nunca da vueltas sin fin.

import { di } from './idiomas.mjs';
import { correoComoTexto, enLetras, unaCita } from './leer-correo.mjs';
import { arbolDe, filasDeHtml, sinEntidades } from './xml.mjs';

const NADIE = 0xfffffffa; // de aquí para arriba no es un pedazo: es «aquí acaba» o «vacío»
const danado = () =>
  new Error(di('está dañado o incompleto: que lo manden otra vez', "it's damaged or incomplete: ask for it again"));
export const conClave = () =>
  new Error(
    di(
      'tiene contraseña. Que la persona lo abra, le quite la contraseña y lo guarde de nuevo',
      'it has a password. Have the person open it, remove the password, and save it again',
    ),
  );
const w1252 = new TextDecoder('windows-1252');
const u16 = (b, i) => (i >= 0 && i + 2 <= b.length ? b.readUInt16LE(i) : 0);
const u32 = (b, i) => (i >= 0 && i + 4 <= b.length ? b.readUInt32LE(i) : 0);

/** Abre la caja: { tiene(ruta), leer(ruta), nombres }. Las rutas van con «/»: "Workbook", "__attach_version1.0_#00000000/__substg1.0_3707001F". */
export function abrirCaja(d) {
  if (d.length > 8 && d[0] === 9 && [0, 2, 4].includes(d[1]) && d[2] < 9) throw DE_ANTES(); // un Excel de 1990, antes de la caja
  if (d.length < 512 || d.readUInt32BE(0) !== 0xd0cf11e0) throw danado();
  const [grande, chico, corte] = [1 << Math.min(u16(d, 30), 16), 1 << Math.min(u16(d, 32), 12), u32(d, 56)];
  if (grande < 128 || chico < 8) throw danado();
  const cuantos = Math.ceil(d.length / grande);
  const pedazo = (n) => d.subarray((n + 1) * grande, (n + 2) * grande);
  const cadena = (n, tabla, tope) => {
    const l = [];
    for (; n < NADIE && l.length <= tope; n = n * 4 + 4 <= tabla.length ? tabla.readUInt32LE(n * 4) : NADIE) l.push(n);
    return l;
  };
  // Qué pedazo sigue a cuál: la lista empieza en la cabeza del archivo y, si es muy grande, sigue en otra parte
  const donde = [];
  for (let i = 0; i < 109; i++) donde.push(u32(d, 76 + i * 4));
  for (let s = u32(d, 68), v = 0; s < NADIE && v < cuantos; v++) {
    const p = pedazo(s);
    for (let i = 0; i + 8 <= p.length; i += 4) donde.push(u32(p, i));
    s = p.length === grande ? u32(p, grande - 4) : NADIE;
  }
  const sigue = Buffer.concat(
    donde
      .filter((n) => n < cuantos)
      .slice(0, cuantos)
      .map(pedazo),
  );
  const todo = (n) => Buffer.concat(cadena(n, sigue, cuantos).map(pedazo));
  const lista = todo(u32(d, 48));
  const ficha = (k) => {
    const o = k * 128;
    return {
      nombre: lista.toString('utf16le', o, o + Math.min(Math.max(u16(lista, o + 64) - 2, 0), 62)),
      tipo: lista[o + 66],
      izq: u32(lista, o + 68),
      der: u32(lista, o + 72),
      hijo: u32(lista, o + 76),
      desde: u32(lista, o + 116),
      pesa: u32(lista, o + 120),
    };
  };
  const [fichas, raiz] = [Math.floor(lista.length / 128), lista.length >= 128 ? ficha(0) : null];
  if (!raiz) throw danado();
  const [menudos, sigueMenudo] = [todo(raiz.desde).subarray(0, raiz.pesa), todo(u32(d, 60))];
  const adentro = new Map();
  const visto = new Set([0]);
  const andar = [[raiz.hijo, '']];
  while (andar.length) {
    const [k, base] = andar.pop();
    if (k >= fichas || visto.has(k)) continue;
    visto.add(k);
    const f = ficha(k);
    andar.push([f.izq, base], [f.der, base]);
    if (f.tipo === 1) andar.push([f.hijo, `${base}${f.nombre}/`]);
    else if (f.tipo === 2) adentro.set(`${base}${f.nombre}`.toLowerCase(), { ...f, como: `${base}${f.nombre}` }); // «WORDDOCUMENT» es el mismo
  }
  const leer = (ruta) => {
    const f = adentro.get(ruta.toLowerCase());
    if (!f) return Buffer.alloc(0);
    if (f.pesa >= corte) return todo(f.desde).subarray(0, f.pesa);
    return Buffer.concat(
      cadena(f.desde, sigueMenudo, Math.ceil(menudos.length / chico)).map((n) =>
        menudos.subarray(n * chico, (n + 1) * chico),
      ),
    ).subarray(0, f.pesa);
  };
  return { nombres: [...adentro.values()].map((f) => f.como), tiene: (ruta) => adentro.has(ruta.toLowerCase()), leer };
}
/** Por qué no se pudo: tiene clave, o le pusieron el nombre de otro programa. */
function noEs(caja, propio, dice) {
  if (caja.tiene('EncryptedPackage')) return conClave();
  const es = [
    ['Workbook', 'Excel (.xls)'],
    ['Book', 'Excel (.xls)'],
    ['WordDocument', 'Word (.doc)'],
    ['PowerPoint Document', 'PowerPoint (.ppt)'],
  ].find(([x]) => x !== propio && caja.tiene(x))?.[1];
  return new Error(
    es
      ? di(
          `por dentro es un ${es}: con ese final en el nombre sí se lee`,
          `it's really ${es}: with that ending in its name it can be read`,
        )
      : dice,
  );
}
const DE_ANTES = () =>
  new Error(
    di(
      'es de un programa de antes de 1997, que casi nadie abre ya: que lo manden otra vez en PDF',
      "it's from a program older than 1997: ask for it again as a PDF",
    ),
  );

// ---------- Excel ----------

const TOPE_TEXTOS = 2_000_000;
const UNO_SOLO = Buffer.from([0, 0, 0, 0, 1, 0, 0, 0]); // la cabeza de una lista con un solo texto

/** Los textos del libro van en una sola lista que puede pasar de un renglón a otro, y ahí vuelve a decir si cada letra ocupa uno o dos. */
function textosDelLibro(partes) {
  let [k, i] = [0, 8];
  const hay = () => {
    while (k < partes.length && i >= partes[k].length) {
      k++;
      i = 0;
    }
    return k < partes.length;
  };
  const numero = (n) => {
    if (!hay()) return 0;
    const v = n === 1 ? partes[k][i] : n === 2 ? u16(partes[k], i) : u32(partes[k], i);
    i += n;
    return v;
  };
  const total = Math.min(u32(partes[0], 4), TOPE_TEXTOS);
  const l = [];
  while (l.length < total && hay()) {
    let [faltan, forma] = [numero(2), numero(1)];
    const [estilos, extra] = [forma & 8 ? numero(2) : 0, forma & 4 ? numero(4) : 0];
    let t = '';
    while (faltan > 0) {
      if (i >= partes[k]?.length) {
        if (++k >= partes.length) break;
        i = 1;
        forma = partes[k][0] ?? 0;
      }
      const ancho = forma & 1 ? 2 : 1;
      const caben = Math.min(faltan, Math.floor((partes[k].length - i) / ancho));
      if (!caben) {
        i = partes[k].length;
        continue;
      }
      t += partes[k].toString(ancho === 2 ? 'utf16le' : 'latin1', i, i + caben * ancho);
      i += caben * ancho;
      faltan -= caben;
    }
    l.push(t);
    for (let sobra = estilos * 4 + extra; sobra > 0 && hay();) {
      const n = Math.min(sobra, partes[k].length - i);
      i += n;
      sobra -= n;
    }
  }
  return l;
}

/** Un número guardado en cuatro bytes: entero o con decimales, y a veces por cien. */
function deRk(n) {
  const b = Buffer.alloc(8);
  b.writeUInt32LE((n & 0xfffffffc) >>> 0, 4);
  const v = n & 2 ? (n | 0) >> 2 : b.readDoubleLE(0);
  return n & 1 ? v / 100 : v;
}

const FALLAS = { 0: '#NULL!', 7: '#DIV/0!', 15: '#VALUE!', 23: '#REF!', 29: '#NAME?', 36: '#NUM!', 42: '#N/A' };
/**
 * Un Excel de antes: { desde1904, formatos: Map(número → código), estilos: [número de formato], hojas: [{ nombre, oculta, casillas: [{ j, k, s, t, v }] }] }.
 * t es 'n', 'b' o 'str', como en un Excel de ahora; s, su estilo. `sinCuenta`: las que tienen fórmula y vinieron sin su resultado.
 */
export function libroViejo(d) {
  const caja = abrirCaja(d);
  const nombre = ['Workbook', 'WORKBOOK', 'Book', 'BOOK'].find((x) => caja.tiene(x));
  if (!nombre) throw noEs(caja, '', di('no parece un Excel', "it doesn't look like an Excel file"));
  const b = caja.leer(nombre);
  const deAntes = u16(b, 4) < 0x0600; // Excel 5 y 95: las letras van de a un byte
  const texto = (p, i, deUno = false) => {
    // con su largo delante
    const n = deUno ? (p[i] ?? 0) : u16(p, i);
    const o = i + (deUno ? 1 : 2);
    if (deAntes) return w1252.decode(p.subarray(o, o + n));
    const [forma, desde] = [p[o] ?? 0, o + 1 + ((p[o] ?? 0) & 8 ? 2 : 0) + ((p[o] ?? 0) & 4 ? 4 : 0)];
    return forma & 1 ? p.toString('utf16le', desde, desde + n * 2) : p.toString('latin1', desde, desde + n);
  };
  function* renglones(i) {
    while (i >= 0 && i + 4 <= b.length) {
      const largo = u16(b, i + 2);
      yield { tipo: u16(b, i), p: b.subarray(i + 4, i + 4 + largo) };
      i += 4 + largo;
    }
  }
  const [formatos, estilos, hojas] = [new Map(), [], []];
  let [desde1904, sst, pestanas] = [false, null, 0];
  let textos = [];
  for (const { tipo, p } of renglones(0)) {
    if (tipo === 0x3c && sst) {
      sst.push(p);
      continue;
    }
    if (sst) {
      textos = textosDelLibro(sst);
      sst = null;
    }
    if (tipo === 0x2f) throw conClave();
    if (tipo === 0x85) pestanas++;
    if (tipo === 0x22) desde1904 = u16(p, 0) === 1;
    else if (tipo === 0x41e) formatos.set(u16(p, 0), texto(p, 2, deAntes));
    else if (tipo === 0xe0) estilos.push(u16(p, 2));
    else if (tipo === 0x85 && (p[5] ?? 0) === 0)
      hojas.push({ en: u32(p, 0), nombre: texto(p, 6, true), oculta: ((p[4] ?? 0) & 3) > 0, casillas: [], vacias: [] });
    else if (tipo === 0xfc) sst = [p];
    else if (tipo === 0x0a) break;
  }
  if (sst) textos = textosDelLibro(sst);
  if (!pestanas) throw danado(); // hasta el más vacío trae una hoja
  let calculadas = 0;
  for (const h of hojas) {
    let [hondo, espera, largo] = [0, null, null]; // una gráfica dentro de la hoja trae la suya: no es de la tabla
    const pon = (p, t, v) => {
      if (v !== '' && v !== undefined) h.casillas.push({ j: u16(p, 0), k: u16(p, 2) & 0xff, s: u16(p, 4), t, v });
    };
    for (const { tipo, p } of renglones(h.en)) {
      if (largo && tipo === 0x3c) {
        largo.push(p);
        continue;
      }
      if (largo) {
        pon(
          espera,
          'str',
          deAntes
            ? texto(Buffer.concat(largo), 0)
            : textosDelLibro([Buffer.concat([UNO_SOLO, largo[0]]), ...largo.slice(1)])[0],
        );
        [espera, largo] = [null, null];
      }
      if (tipo === 0x809) {
        hondo++;
        continue;
      }
      if (tipo === 0x0a) {
        if (--hondo <= 0) break;
        continue;
      }
      if (hondo > 1) continue;
      if (tipo === 0xfd) pon(p, 'str', textos[u32(p, 6)]);
      else if (tipo === 0x204 || tipo === 0xd6) pon(p, 'str', texto(p, 6));
      else if (tipo === 0x203) {
        if (p.length >= 14) pon(p, 'n', p.readDoubleLE(6));
      } else if (tipo === 0x27e) pon(p, 'n', deRk(u32(p, 6)));
      else if (tipo === 0xbd) {
        for (let i = 4, k = u16(p, 2); i + 8 <= p.length; i += 6, k++)
          h.casillas.push({ j: u16(p, 0), k: k & 0xff, s: u16(p, i), t: 'n', v: deRk(u32(p, i + 2)) });
      } else if (tipo === 0x205) pon(p, p[7] ? 'str' : 'b', p[7] ? FALLAS[p[6]] : p[6] ? '1' : '0');
      else if ((tipo === 0x06 || tipo === 0x206 || tipo === 0x406) && p.length >= 14) {
        espera = null;
        if (u16(p, 12) !== 0xffff || p[6] < 3) calculadas++;
        if (u16(p, 12) !== 0xffff) pon(p, 'n', p.readDoubleLE(6));
        else if (p[6] === 0) espera = p;
        else if (p[6] === 1) pon(p, 'b', p[8] ? '1' : '0');
        else if (p[6] === 2) pon(p, 'str', FALLAS[p[8]]);
        else if (p[6] === 3) h.vacias.push({ j: u16(p, 0), k: u16(p, 2) & 0xff });
      } else if (tipo === 0x207 && espera) largo = [p]; // lo que da una fórmula, si es un texto; uno largo sigue en el renglón de abajo
    }
  }
  // Un programa que arma el .xls no hace las cuentas, y las deja todas vacías. Si hay alguna hecha, la vacía sí es un vacío
  return {
    desde1904,
    formatos,
    estilos,
    hojas: hojas.map(({ vacias, ...h }) => ({ ...h, sinCuenta: calculadas ? [] : vacias })),
  };
}

// ---------- Word ----------

const enFila = (celdas) =>
  `| ${celdas
    .map((c) =>
      c
        .replace(/\s*\n\s*/g, ' / ')
        .replace(/\|/g, '\\|')
        .trim(),
    )
    .join(' | ')} |`;

/** Cómo es cada párrafo (título, lista, fin de una fila), según dónde acaba en el archivo. */
function parrafosDe(w, tabla) {
  const plc = tabla.subarray(u32(w, 0x102), u32(w, 0x102) + u32(w, 0x106));
  const n = Math.max(0, Math.floor((plc.length - 4) / 8));
  const l = [];
  for (let k = 0; k < n; k++) {
    const o = (u32(plc, (n + 1) * 4 + k * 4) & 0x3fffff) * 512;
    if (o + 512 > w.length) continue;
    const hoja = w.subarray(o, o + 512);
    const cuantos = hoja[511];
    for (let i = 0; i < cuantos && (cuantos + 1) * 4 + i * 13 < 511; i++) {
      const x = hoja[(cuantos + 1) * 4 + i * 13] * 2;
      const p = {
        desde: u32(hoja, i * 4),
        hasta: u32(hoja, i * 4 + 4),
        titulo: 0,
        finDeFila: false,
        enTabla: false,
        lista: -1,
      };
      l.push(p);
      if (!x) continue;
      const [en, fin] = hoja[x] ? [x + 1, x + hoja[x] * 2] : [x + 2, x + 2 + (hoja[x + 1] ?? 0) * 2];
      const estilo = u16(hoja, en);
      if (estilo >= 1 && estilo <= 9) p.titulo = estilo;
      let nivel = 0;
      for (let q = en + 2; q + 3 <= Math.min(fin, 511);) {
        const cual = u16(hoja, q);
        q += 2;
        const largo = [1, 1, 2, 4, 2, 2, cual === 0xd608 ? u16(hoja, q) + 1 : (hoja[q] ?? 0) + 1, 3][cual >> 13];
        if (cual === 0x2416) p.enTabla = hoja[q] === 1;
        else if (cual === 0x2417) p.finDeFila = hoja[q] === 1;
        else if (cual === 0x260a) nivel = hoja[q];
        else if (cual === 0x460b) p.lista = u16(hoja, q) ? 0 : -1;
        q += largo;
      }
      if (p.lista === 0) p.lista = Math.min(nivel, 6);
    }
  }
  l.sort((a, b) => a.desde - b.desde);
  return (fc) => {
    let [a, b] = [0, l.length - 1];
    while (a <= b) {
      const m = (a + b) >> 1;
      if (fc < l[m].desde) b = m - 1;
      else if (fc >= l[m].hasta) a = m + 1;
      else return l[m];
    }
    return null;
  };
}

/** Lo escrito en un Word de antes, con sus títulos, listas y tablas. */
export function textoDeDoc(d) {
  const caja = abrirCaja(d);
  const w = caja.leer('WordDocument');
  if (w.length < 0x60)
    throw noEs(caja, 'WordDocument', di('no parece un documento de Word', "it doesn't look like a Word document"));
  const senas = u16(w, 0x0a);
  if (senas & 0x0100) throw conClave();
  let letras = '';
  const tramos = []; // desde qué letra, en qué parte del archivo, y cuánto ocupa cada una
  let [como, tabla] = [() => null, Buffer.alloc(0)];
  const del95 = u16(w, 2) < 0xc1; // Word 6 y 95: una letra por byte, y todo seguido si no se guardó «rápido»
  const letra = del95 && (w[0x12] === 1 || w[0x13] & 1) ? new TextDecoder('macintosh') : w1252; // hecho en un Mac
  if (del95 && !(senas & 4)) letras = letra.decode(w.subarray(u32(w, 0x18), Math.min(u32(w, 0x1c), w.length)));
  else {
    tabla = del95 ? w : caja.leer(senas & 0x0200 ? '1Table' : '0Table');
    if (!del95) como = parrafosDe(w, tabla);
    const lista = del95 ? 0x160 : 0x1a2; // lo escrito va por trozos, y aquí dice en qué orden
    let p = u32(w, lista);
    const fin = Math.min(p + u32(w, lista + 4), tabla.length);
    while (p < fin && tabla[p] === 1) p += 3 + u16(tabla, p + 1);
    if (tabla[p] !== 2) throw danado();
    const plc = tabla.subarray(p + 5, Math.min(p + 5 + u32(tabla, p + 1), tabla.length));
    const n = Math.floor((plc.length - 4) / 12);
    for (let k = 0; k < n && letras.length < 5_000_000; k++) {
      const [cuantas, fc] = [u32(plc, k * 4 + 4) - u32(plc, k * 4), u32(plc, (n + 1) * 4 + k * 8 + 2)];
      if (cuantas <= 0 || cuantas > w.length) continue;
      const deUno = del95 || Boolean(fc & 0x40000000);
      const desde = del95 ? fc : deUno ? (fc & 0x3fffffff) >>> 1 : fc & 0x3fffffff;
      tramos.push({ va: letras.length, desde, ancho: deUno ? 1 : 2 });
      letras += deUno
        ? letra.decode(w.subarray(desde, desde + cuantas))
        : w.toString('utf16le', desde, desde + cuantas * 2);
    }
  }
  const partes = [0, 4, 8, 12, 16, 20, 24].map((o) => u32(w, (del95 ? 0x34 : 0x4c) + o)); // texto, notas al pie, encabezados, (macros), comentarios, notas al final, cuadros
  const parrafo = (i) => {
    let [a, b] = [0, tramos.length - 1];
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (tramos[m].va <= i) a = m;
      else b = m - 1;
    }
    const x = tramos[a];
    return x ? como(x.desde + (i - x.va) * x.ancho) : null;
  };
  const limites = partes.reduce((l, n) => [...l, l.at(-1) + n], [0]);
  const armar = (k, [desde, hasta] = [limites[k], limites[k + 1]]) => {
    const [salida, campos] = [[], []]; // campos: la orden de un índice o de un enlace no es texto; su resultado, sí
    let [linea, celda, fila, filas] = ['', [], [], []];
    const cerrarTabla = () => {
      if (filas.length)
        salida.push('', ...filas.flatMap((f, i) => (i ? [enFila(f)] : [enFila(f), `|${'---|'.repeat(f.length)}`])), '');
      filas = [];
    };
    for (let i = desde; i < Math.min(hasta, letras.length); i++) {
      const c = letras[i];
      if (c === '\x13') {
        campos.push(false);
        continue;
      }
      if (c === '\x14') {
        if (campos.length) campos[campos.length - 1] = true;
        continue;
      }
      if (c === '\x15') {
        campos.pop();
        continue;
      }
      if (campos.includes(false) && c !== '\r' && c !== '\x07') continue;
      if (c === '\x07') {
        const p = parrafo(i);
        if (p?.finDeFila || (!p && !linea && !celda.length && fila.length)) {
          if (fila.length) filas.push(fila);
          fila = [];
        } else fila.push([...celda, linea.trim()].filter(Boolean).join(' / '));
        [linea, celda] = ['', []];
      } else if (c === '\r' || c === '\x0c') {
        const p = parrafo(i);
        if (p?.enTabla) {
          if (linea.trim()) celda.push(linea.trim());
          linea = '';
          continue;
        }
        cerrarTabla();
        const t = linea.replace(/[ \t]+$/, '');
        salida.push(
          t && p?.titulo
            ? `${'#'.repeat(Math.min(p.titulo + 1, 6))} ${t}`
            : t && p?.lista >= 0
              ? `${'  '.repeat(p.lista)}- ${t}`
              : t,
        );
        linea = '';
      } else if (c === '\x0b' || c === '\x0e') linea += '\n';
      else if (c === '\x1e') linea += '-';
      else if (c === '\t' || c >= ' ') linea += c;
    }
    cerrarTabla();
    if (linea.trim()) salida.push(linea.trim());
    return salida
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  };
  /** Los comentarios, con quién los hizo: el nombre va en una lista aparte. */
  const comentarios = () => {
    if (del95) return '';
    const [refs, cortes, nombres] = [
      [0xba, 0xbe],
      [0xc2, 0xc6],
      [0x1ba, 0x1be],
    ].map(([a, b]) => tabla.subarray(u32(w, a), u32(w, a) + u32(w, b)));
    const quienes = [];
    for (let i = 0; i + 2 <= nombres.length && quienes.length < 1000;) {
      const n = u16(nombres, i);
      quienes.push(nombres.toString('utf16le', i + 2, i + 2 + n * 2));
      i += 2 + n * 2;
    }
    const n = Math.max(0, Math.floor((refs.length - 4) / 34));
    return Array.from({ length: Math.min(n, 2000) }, (_, i) => {
      const t = armar(4, [limites[4] + u32(cortes, i * 4), limites[4] + u32(cortes, i * 4 + 4)]).replace(/\s+/g, ' ');
      return t && `- ${quienes[u16(refs, (n + 1) * 4 + i * 30 + 20)] || di('Alguien', 'Someone')}: ${t}`;
    })
      .filter(Boolean)
      .join('\n');
  };
  const sinRepetir = (k) =>
    [
      ...new Set(
        armar(k)
          .split('\n')
          .map((x) => x.trim())
          .filter((x) => /\p{L}/u.test(x)),
      ),
    ].join('\n');
  const extra = [
    [di('Comentarios en el documento:', 'Comments in the document:'), partes[4] ? comentarios() || sinRepetir(4) : ''],
    [di('Notas al pie:', 'Footnotes:'), sinRepetir(1)],
    [di('Notas al final:', 'Endnotes:'), sinRepetir(5)],
    [di('Encabezado y pie de página:', 'Page header and footer:'), sinRepetir(2)],
    [di('En cuadros de texto:', 'In text boxes:'), sinRepetir(6)],
  ]
    .filter(([, t]) => t)
    .map(([titulo, t]) => `${titulo}\n${t}`);
  return [del95 && !partes[0] ? armar(0, [0, letras.length]) : armar(0), ...extra].join('\n\n').trim();
}

// ---------- PowerPoint ----------

/** Lo escrito en cada lámina de una presentación de antes, en su orden: [{ textos, notas }]. */
export function laminasDePpt(d) {
  const caja = abrirCaja(d);
  const base = caja.tiene('PP97_DUALSTORAGE/PowerPoint Document') ? 'PP97_DUALSTORAGE/' : ''; // guardada para dos versiones a la vez
  const b = caja.leer(`${base}PowerPoint Document`);
  if (!b.length)
    throw caja.tiene('PP40')
      ? DE_ANTES()
      : noEs(
          caja,
          'PowerPoint Document',
          di('no parece una presentación de PowerPoint', "it doesn't look like a PowerPoint presentation"),
        );
  const quien = caja.leer(`${base}Current User`);
  if (u32(quien, 12) === 0xf3d1c4df) throw conClave();
  function* piezas(i, fin) {
    while (i + 8 <= fin) {
      const largo = u32(b, i + 4);
      yield {
        tipo: u16(b, i + 2),
        caja: (u16(b, i) & 15) === 15,
        cual: u16(b, i) >> 4,
        en: i + 8,
        fin: Math.min(i + 8 + largo, fin),
      };
      i += 8 + largo;
    }
  }
  const letrasDe = (x) =>
    x.tipo === 0xfa0
      ? b.toString('utf16le', x.en, x.fin)
      : x.tipo === 0xfa8
        ? w1252.decode(b.subarray(x.en, x.fin))
        : '';
  const sueltas = (x, hondo = 0) =>
    hondo > 12
      ? []
      : [...piezas(x.en, x.fin)].flatMap((y) =>
          y.caja || y.tipo === 0xf00d ? sueltas(y, hondo + 1) : letrasDe(y) || [],
        );
  // Dónde quedó cada lámina la última vez que se guardó: el archivo conserva también las versiones de antes
  const donde = new Map();
  for (let e = u32(quien, 16), v = 0; e && e + 28 <= b.length && u16(b, e + 2) === 0xff5 && v < 1000; v++) {
    for (let i = u32(b, e + 20) + 8, fin = Math.min(i + u32(b, i - 4), b.length); i + 4 <= fin;) {
      const x = u32(b, i);
      i += 4;
      for (let k = 0; k < x >>> 20 && i + 4 <= fin; k++, i += 4)
        if (!donde.has((x & 0xfffff) + k)) donde.set((x & 0xfffff) + k, u32(b, i));
    }
    const antes = u32(b, e + 16);
    e = antes < e ? antes : 0;
  }
  const [laminas, notas] = [[], new Map()];
  const enSuSitio = (id, tipo) => {
    const o = donde.get(id);
    return o !== undefined && u16(b, o + 2) === tipo
      ? { en: o + 8, fin: Math.min(o + 8 + u32(b, o + 4), b.length) }
      : null;
  };
  let documento = null;
  for (const x of piezas(0, b.length)) if (x.tipo === 0x3e8) documento = x;
  for (const x of documento ? piezas(documento.en, documento.fin) : []) {
    if (x.tipo !== 0xff0 || (x.cual !== 0 && x.cual !== 2)) continue; // 0 son las láminas; 2, lo que el que presenta anota debajo
    for (const y of piezas(x.en, x.fin)) {
      if (y.tipo === 0x3f3 && x.cual === 2) {
        const hoja = enSuSitio(u32(b, y.en), 0x3f0);
        const de = hoja && [...piezas(hoja.en, hoja.fin)].find((z) => z.tipo === 0x3f1);
        if (de) notas.set(u32(b, de.en), sueltas(hoja));
      } else if (y.tipo === 0x3f3) laminas.push({ id: u32(b, y.en), suya: u32(b, y.en + 12), l: [] });
      else if (x.cual === 0 && laminas.length && letrasDe(y)) laminas.at(-1).l.push(letrasDe(y));
    }
  }
  for (const x of laminas) {
    const hoja = enSuSitio(x.id, 0x3ee);
    if (hoja) x.l.push(...sueltas(hoja));
  }
  const l = laminas.length
    ? laminas
    : [...piezas(0, b.length)].filter((x) => x.tipo === 0x3ee).map((x) => ({ l: sueltas(x) }));
  if (!l.length && !documento) throw DE_ANTES();
  const limpio = (x = []) => [
    ...new Set(
      x
        .flatMap((t) => t.split(/[\r\x0b\n]+/))
        .map((t) => t.replace(/[\u0000-\u0008\u000e-\u001f]/g, '').trim())
        .filter((t) => t && t !== '*'),
    ),
  ];
  return l.map((x) => ({ textos: limpio(x.l), notas: limpio(notas.get(x.suya)).filter((t) => !/^\d+$/.test(t)) }));
}

// ---------- El correo de Outlook ----------

/** Cómo se llama aquí una página de códigos de Windows: 1251 es la del ruso; 950, la de Taiwán. */
const dePagina = (n) =>
  n === 65001
    ? 'utf-8'
    : ({ 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5' }[n] ??
      (n >= 1250 && n <= 1258 ? `windows-${n}` : ''));
/** Un .msg: { asunto, de, correo, para, copia, fecha, texto, html (texto o bytes), cita, adjuntos: [{ nombre, datos }] }. */
export function correoDeOutlook(d) {
  const caja = abrirCaja(d);
  if (!caja.tiene('__properties_version1.0'))
    throw new Error(di('no parece un correo de Outlook', "it doesn't look like an Outlook email"));
  const conNombre = caja.leer('__nameid_version1.0/__substg1.0_00030102');
  /** Unos datos (la hora de una cita) no tienen número fijo: el archivo trae la lista de cuál les tocó. */
  const elDe = (id) => {
    for (let i = 0; i + 8 <= conNombre.length; i += 8)
      if (u32(conNombre, i) === id && !(u16(conNombre, i + 4) & 1)) return 0x8000 + u16(conNombre, i + 6);
    return 0;
  };
  const uno = (base, cabeza, hondo) => {
    const p = caja.leer(`${base}__properties_version1.0`);
    const suyos = new Map();
    for (let i = cabeza; i + 16 <= p.length; i += 16) suyos.set(u16(p, i + 2), i + 8);
    const cuando = (id) => {
      const en = suyos.get(id);
      const n = en ? Number(p.readBigUInt64LE(en) / 10000n) - 11644473600000 : 0;
      return n > 0 && n < 4e12 ? new Date(n) : null;
    };
    const pagina = dePagina(u32(p, suyos.get(0x3ffd) ?? -1)) || dePagina(u32(p, suyos.get(0x3fde) ?? -1));
    const dato = (id, en = base) => {
      const [a, b] = [`${en}__substg1.0_${id}001F`, `${en}__substg1.0_${id}001E`];
      return (caja.tiene(a) ? caja.leer(a).toString('utf16le') : caja.tiene(b) ? enLetras(caja.leer(b), pagina) : '')
        .replace(/\0+$/, '')
        .trim();
    };
    const bytes = caja.leer(`${base}__substg1.0_10130102`);
    const asunto = dato('0037');
    const adjuntos = [
      ...new Set(
        caja.nombres
          .filter((x) => x.startsWith(base))
          .map((x) => /^__attach_version1\.0_#[^/]+\//i.exec(x.slice(base.length))?.[0])
          .filter(Boolean),
      ),
    ]
      .sort()
      .map((x) => {
        const [suyo, metido] = [`${base}${x}`, `${base}${x}__substg1.0_3701000D/`]; // un correo que trae otro correo adentro
        if (hondo < 3 && caja.tiene(`${metido}__properties_version1.0`)) {
          const c = uno(metido, 24, hondo + 1);
          return {
            nombre: `${c.asunto.slice(0, 60) || di('correo', 'email')}.txt`,
            datos: Buffer.from(correoComoTexto(c)),
          };
        }
        return {
          nombre: dato('3707', suyo) || dato('3704', suyo) || dato('3001', suyo),
          datos: caja.leer(`${suyo}__substg1.0_37010102`),
        };
      })
      .filter((x) => x.nombre);
    const empieza = /^IPM\.(?:Appointment|Schedule\.Meeting\.Request)/i.test(dato('001A')) && cuando(elDe(0x820d));
    return {
      asunto,
      de: dato('0C1A'),
      correo: dato('5D01') || dato('0C1F').replace(/^\/o=.*/i, ''),
      para: dato('0E04'),
      copia: dato('0E03'),
      fecha: cuando(0x0039) ?? cuando(0x0e06),
      texto: dato('1000'),
      html: !bytes.length
        ? dato('1013')
        : pagina && !/charset\s*=/i.test(bytes.toString('latin1', 0, 2000))
          ? enLetras(bytes, pagina)
          : bytes,
      adjuntos,
      cita: empieza
        ? unaCita({
            que: asunto,
            desde: empieza,
            hasta: cuando(elDe(0x820e)),
            donde: dato(elDe(0x8208).toString(16).toUpperCase()),
          })
        : null,
    };
  };
  return uno('', 32, 0);
}

// ---------- Las imágenes de un Word o un PowerPoint de antes ----------

/** Las fotos que trae: van con su tamaño delante, así que se sacan enteras. */
export function fotosDeCaja(d) {
  const caja = abrirCaja(d);
  const l = [];
  for (const nombre of caja.nombres.filter((x) => /^(?:Pictures|Data|WordDocument)$/i.test(x))) {
    const b = caja.leer(nombre);
    for (let i = 0; i + 60 < b.length && l.length < 500; i++) {
      if (b[i + 3] !== 0xf0 || (b[i + 2] !== 0x1d && b[i + 2] !== 0x1e)) continue; // 0xF01D es JPG; 0xF01E, PNG
      const en = [25, 41].find((k) => (b[i + 2] === 0x1d ? u16(b, i + k) === 0xd8ff : u32(b, i + k) === 0x474e5089));
      const pesa = u32(b, i + 4) - (en ?? 0) + 8;
      if (!en || pesa <= 0 || i + en + pesa > b.length) continue;
      const datos = b.subarray(i + en, i + en + pesa);
      if (!l.some((x) => x.datos.equals(datos)))
        l.push({ nombre: `${di('imagen', 'image')}-${l.length + 1}.${b[i + 2] === 0x1d ? 'jpg' : 'png'}`, datos });
      i += en + pesa - 1;
    }
  }
  return l;
}

// ---------- Un .xls que por dentro es otra cosa ----------

/** El Excel que muchos bancos y programas mandan: una página con una tabla, o el XML de Excel 2003. Las cifras van como están escritas. */
export function hojasDeWeb(texto, nombre) {
  const suyo = /<x:Name>([^<]{1,80})<\/x:Name>/i.exec(texto)?.[1];
  const filas = filasDeHtml(texto);
  if (!filas.length && /Excel Workbook Frameset|id="?shLink/i.test(texto))
    throw new Error(
      di(
        'es una página guardada desde Excel, y los datos quedaron en otra carpeta. Que la persona abra el Excel y lo guarde como .xlsx',
        "it's a page saved from Excel, and the data stayed in another folder. Have the person open the Excel file and save it as .xlsx",
      ),
    );
  return [{ nombre: suyo ? sinEntidades(suyo) : nombre, filas }];
}
export function hojasDe2003(xml) {
  const libro = arbolDe(xml).hijos.find((x) => x.nombre === 'Workbook');
  return (libro?.hijos ?? [])
    .filter((x) => x.nombre === 'Worksheet')
    .map((h) => {
      const filas = [];
      let j = -1;
      for (const f of h.hijos.find((x) => x.nombre === 'Table')?.hijos ?? []) {
        if (f.nombre !== 'Row') continue;
        j = Number(f.atributos.Index) > j + 1 ? Number(f.atributos.Index) - 1 : j + 1;
        if (j > 1_048_576) break;
        const fila = [];
        for (const c of f.hijos) {
          if (c.nombre !== 'Cell') continue;
          if (Number(c.atributos.Index) - 1 > fila.length && Number(c.atributos.Index) <= 16_384)
            while (fila.length < Number(c.atributos.Index) - 1) fila.push('');
          const x = c.hijos.find((y) => y.nombre === 'Data');
          const todo = (n) => n.texto + n.hijos.map(todo).join('');
          const [t, v] = [x?.atributos.Type, x ? todo(x).trim() : ''];
          fila.push(
            t === 'Boolean'
              ? v === '1'
                ? di('sí', 'yes')
                : 'no'
              : t === 'DateTime'
                ? /^1899-12-3[01]T/.test(v)
                  ? v.slice(11, 16)
                  : v.replace(/T00:00:00(?:\.0+)?$/, '').replace(/^(\d{4}-\d\d-\d\d)T(\d\d:\d\d).*$/, '$1 $2')
                : t === 'Number' && v !== ''
                  ? Number(Number(v).toPrecision(15))
                  : v,
            ...Array(Math.min(Number(c.atributos.MergeAcross) || 0, 200)).fill(''),
          );
        }
        filas[j] = fila;
      }
      return {
        nombre: h.atributos.Name ?? '',
        oculta: h.hijos.some((x) => x.nombre === 'WorksheetOptions' && x.hijos.some((y) => y.nombre === 'Visible')),
        filas,
      };
    });
}

// ---------- RTF ----------

const DE_OTRO_LADO =
  /^(?:fonttbl|colortbl|stylesheet|info|pict|object|themedata|colorschememapping|latentstyles|datastore|listtable|listoverridetable|rsidtbl|generator|xmlnstbl|fldinst|bkmkstart|bkmkend|filetbl|revtbl|mmathPr|wgrffmtfilter|atnid|atnref|atndate|atnauthor|atntime|atnparent|sp|sn|sv|shppict|nonshppict|do|xe|tc|tcn|ftnsep|ftnsepc|aftnsep|aftnsepc|pgptbl)$/i;
const APARTE = {
  footnote: 1,
  header: 2,
  headerl: 2,
  headerr: 2,
  headerf: 2,
  footer: 2,
  footerl: 2,
  footerr: 2,
  footerf: 2,
  annotation: 3,
};
const SIGNOS = {
  tab: '\t',
  emdash: '\u2014',
  endash: '–',
  bullet: '•',
  lquote: '‘',
  rquote: '’',
  ldblquote: '“',
  rdblquote: '”',
  emspace: ' ',
  enspace: ' ',
  '~': ' ',
  _: '-',
  '-': '',
};
/** Un texto con formato (.rtf, y mucho .doc que en realidad lo es), con sus títulos, listas y tablas. */
export function textoDeRtf(datos) {
  const t = datos.toString('latin1');
  const pagina = Number(/\\ansicpg(\d+)/.exec(t.slice(0, 2000))?.[1] ?? 1252);
  let letras = w1252;
  try {
    letras = new TextDecoder(dePagina(pagina) || `windows-${pagina}`);
  } catch {
    /* se lee como la de siempre */
  }
  const lados = [0, 1, 2, 3].map(() => ({ salida: [], linea: '', fila: [], filas: [] }));
  let g = { mudo: false, lado: 0, salta: 1 }; // el grupo en que va
  const pila = [];
  let [titulo, punto, enTabla, bytes, faltan] = [0, -1, false, [], 0];
  const de = () => lados[g.lado];
  const pon = (x) => {
    if (!g.mudo) de().linea += x;
  };
  const soltar = () => {
    if (bytes.length) {
      const b = Buffer.from(bytes);
      bytes = [];
      pon(letras.decode(b));
    }
  };
  const cerrarTabla = (l) => {
    if (l.filas.length)
      l.salida.push(
        '',
        ...l.filas.flatMap((f, i) => (i ? [enFila(f)] : [enFila(f), `|${'---|'.repeat(f.length)}`])),
        '',
      );
    l.filas = [];
  };
  const parrafo = () => {
    const l = de();
    const x = l.linea.replace(/[ \t]+$/, '');
    if (enTabla && !g.lado) {
      l.linea = x ? `${x}\n` : '';
      return;
    }
    cerrarTabla(l);
    l.salida.push(
      x && titulo && !g.lado
        ? `${'#'.repeat(Math.min(titulo + 1, 6))} ${x}`
        : x && punto >= 0
          ? `${'  '.repeat(punto)}- ${x.trimStart()}`
          : x,
    );
    l.linea = '';
  };
  const RE = /\\'([0-9a-f]{2})|\\([a-z]+)(-?\d+)? ?|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi;
  for (let m; (m = RE.exec(t));) {
    const [, h, palabra, n, signo, llave, suelto] = m;
    if (h !== undefined) {
      if (faltan > 0) faltan--;
      else if (!g.mudo) bytes.push(parseInt(h, 16));
      continue;
    }
    if (suelto !== undefined) {
      const x = faltan > 0 ? suelto.slice(faltan) : suelto;
      faltan = Math.max(0, faltan - suelto.length);
      if (/[\u0080-\u00ff]/.test(x)) {
        if (!g.mudo) for (const c of x) bytes.push(c.charCodeAt(0));
      } else {
        soltar();
        pon(x);
      }
      continue;
    }
    if (llave === '{') {
      soltar();
      pila.push({ ...g });
      faltan = 0;
      if (pila.length > 5000) break;
      continue;
    }
    if (llave === '}') {
      soltar();
      faltan = 0;
      if (g.lado && g.lado !== pila.at(-1)?.lado) parrafo();
      g = pila.pop() ?? g;
      continue;
    }
    if (signo !== undefined) {
      soltar();
      if (signo === '*') {
        const sigue = /^\s*\\([a-z]+)/i.exec(t.slice(RE.lastIndex, RE.lastIndex + 40))?.[1];
        if (!Object.hasOwn(APARTE, sigue ?? '')) g.mudo = true;
      } else if (signo === '\n' || signo === '\r') parrafo();
      else if (faltan > 0) faltan--;
      else pon(SIGNOS[signo] ?? signo);
      continue;
    }
    if (palabra === undefined) continue;
    soltar();
    if (palabra === 'bin') {
      RE.lastIndex += Math.max(0, Number(n) || 0);
      continue;
    }
    if (palabra === 'u') {
      pon(String.fromCharCode((Number(n) + 65536) % 65536));
      faltan = g.salta;
      continue;
    }
    if (palabra === 'uc') {
      g.salta = Math.max(0, Number(n) || 0);
      continue;
    }
    if (DE_OTRO_LADO.test(palabra)) {
      g.mudo = true;
      continue;
    }
    if (Object.hasOwn(APARTE, palabra)) {
      [g.lado, g.mudo] = [APARTE[palabra], false];
      continue;
    }
    if (palabra === 'listtext' || palabra === 'pntext') {
      g.mudo = true;
      punto = Math.max(punto, 0);
      continue;
    }
    if (g.mudo) continue;
    if (palabra === 'par' || palabra === 'sect' || palabra === 'page') parrafo();
    else if (palabra === 'line') pon('\n');
    else if (palabra === 'pard') {
      titulo = 0;
      punto = -1;
      enTabla = false;
    } else if (palabra === 'intbl') enTabla = true;
    else if (palabra === 'outlinelevel') titulo = Number(n) < 9 ? Number(n) + 1 : 0;
    else if (palabra === 'ls') punto = Number(n) > 0 ? Math.max(punto, 0) : -1;
    else if (palabra === 'ilvl') punto = Math.min(Number(n) || 0, 6);
    else if (palabra === 'cell' || palabra === 'nestcell') {
      const l = de();
      l.fila.push(l.linea.trim());
      l.linea = '';
    } else if (palabra === 'row') {
      const l = de();
      if (l.fila.length) l.filas.push(l.fila);
      l.fila = [];
    } else if (Object.hasOwn(SIGNOS, palabra)) pon(SIGNOS[palabra]);
  }
  soltar();
  const armado = lados.map((l) => {
    if (l.linea.trim() || l.fila.length) {
      enTabla = false;
      if (l.fila.length) {
        l.filas.push(l.fila);
        l.fila = [];
      }
      cerrarTabla(l);
      if (l.linea.trim()) l.salida.push(l.linea.trim());
    } else cerrarTabla(l);
    return l.salida
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  });
  const extra = [
    [di('Notas al pie:', 'Footnotes:'), 1],
    [di('Encabezado y pie de página:', 'Page header and footer:'), 2],
    [di('Comentarios en el documento:', 'Comments in the document:'), 3],
  ]
    .map(([como, k]) => [
      como,
      [
        ...new Set(
          armado[k]
            .split('\n')
            .map((x) => x.trim())
            .filter((x) => /\p{L}/u.test(x)),
        ),
      ].join('\n'),
    ])
    .filter(([, x]) => x)
    .map(([como, x]) => `${como}\n${x}`);
  return [armado[0], ...extra].join('\n\n').trim();
}
