// Lo que comparten los que leen XML y páginas: Word, Excel, una factura electrónica, un correo. Todo sin dependencias: lo que viene
// mal escrito se salta, y nada de lo que trae se corre ni se busca en internet.

const ENTIDADES = {
  lt: '<',
  gt: '>',
  amp: '&',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  iexcl: '¡',
  iquest: '¿',
  euro: '€',
  pound: '£',
  cent: '¢',
  deg: '°',
  ordm: 'º',
  ordf: 'ª',
  middot: '·',
  bull: '•',
  hellip: '…',
  ndash: '–',
  mdash: '\u2014',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  copy: '©',
  reg: '®',
  trade: '™',
  times: '×',
  frac12: '½',
  frac14: '¼',
  plusmn: '±',
  szlig: 'ß',
  oslash: 'ø',
  Oslash: 'Ø',
  aelig: 'æ',
  ensp: ' ',
  emsp: ' ',
  thinsp: ' ',
  zwnj: '',
  shy: '',
};
const SOBRE_LA_LETRA = {
  acute: '\u0301',
  grave: '\u0300',
  circ: '\u0302',
  uml: '\u0308',
  tilde: '\u0303',
  cedil: '\u0327',
  ring: '\u030a',
  caron: '\u030c',
};
/** &lt; &#241; &ntilde; como se leen. */
export const sinEntidades = (t) =>
  t.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (todo, h, d, n) => {
    const codigo = h ? parseInt(h, 16) : d ? Number(d) : 0;
    if (codigo)
      return codigo <= 0x10ffff && !(codigo >= 0xd800 && codigo < 0xe000) ? String.fromCodePoint(codigo) : todo;
    const m = /^([a-z])(acute|grave|circ|uml|tilde|cedil|ring|caron)$/i.exec(n ?? '');
    return m
      ? `${m[1]}${SOBRE_LA_LETRA[m[2].toLowerCase()]}`.normalize('NFC')
      : ([n, n?.toLowerCase()].filter((x) => Object.hasOwn(ENTIDADES, x)).map((x) => ENTIDADES[x])[0] ?? todo);
  });
/** Lo que va entre dos marcas, cambiado por otra cosa. De una sola pasada: si a una le falta la que cierra, ahí se acaba la búsqueda. */
function entre(t, abre, cierra, poner = () => '') {
  let [sale, i] = ['', 0];
  for (;;) {
    const a = t.indexOf(abre, i);
    const b = a < 0 ? -1 : t.indexOf(cierra, a + abre.length);
    if (b < 0) return sale + t.slice(i);
    sale += t.slice(i, a) + poner(t.slice(a + abre.length, b));
    i = b + cierra.length;
  }
}

/** Recorre un XML: cada etiqueta como { abre, cierra, nombre, atributos, de(atributo) } y cada texto como { texto }. */
export function* recorrer(xml) {
  for (const m of xml.matchAll(
    /<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<[!?][^>]{0,1500}>|([^<]+)/g,
  )) {
    if (m[5] !== undefined) yield { texto: sinEntidades(m[5]) };
    else if (m[2])
      yield {
        nombre: m[2],
        abre: !m[1],
        cierra: !!m[1] || !!m[4],
        atributos: m[3],
        de: (a) => {
          const v = new RegExp(`(?:^|\\s)${a}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(m[3]);
          return v ? sinEntidades(v[1] ?? v[2]) : undefined;
        },
      };
  }
}

const sinPrefijo = (t) => t.replace(/^[\w.-]+:/, '');
/**
 * Un XML como árbol: { nombre, texto, atributos: { nombre: valor }, hijos: [...] }, con los nombres sin su prefijo. Si adentro de un
 * CDATA viene otro XML (así manda la DIAN la factura), sigue el árbol por ahí.
 */
export function arbolDe(xml, tope = 200_000) {
  const limpio = entre(entre(xml, '<!--', '-->'), '<![CDATA[', ']]>', (t) =>
    /^\s*<[?\w]/.test(t) ? t : t.replace(/&/g, '&amp;').replace(/</g, '&lt;'),
  );
  const raiz = { nombre: '', texto: '', atributos: {}, hijos: [] };
  const pila = [raiz];
  let van = 0;
  for (const x of recorrer(limpio)) {
    if (x.texto !== undefined) {
      pila.at(-1).texto += x.texto;
      continue;
    }
    const nombre = sinPrefijo(x.nombre);
    if (!x.abre) {
      const k = pila.findLastIndex((y) => y.nombre === nombre);
      if (k > 0) pila.length = k;
      continue;
    }
    if (++van > tope) break;
    const nodo = {
      nombre,
      texto: '',
      atributos: Object.fromEntries(
        [...x.atributos.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
          .filter((m) => !/^(?:xmlns|xsi:|xml:)/.test(m[1]))
          .map((m) => [sinPrefijo(m[1]), sinEntidades(m[2] ?? m[3])]),
      ),
      hijos: [],
    };
    pila.at(-1).hijos.push(nodo);
    if (!x.cierra && pila.length < 100) pila.push(nodo);
  }
  return raiz;
}

const ETIQUETA = /<(\/?)([a-z][\w:-]*)/iy;
const SIN_CIERRE = /^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/;
const DE_ADENTRO = /^(?:script|style|template|noscript|head)$/; // programas, estilos y lo demás que no es texto
const NO_SE_VE =
  /(?:^|\s)style\s*=\s*(?:"[^"]*|'[^']*)(?:display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?![.\d]*[1-9]))/i;
const ATRIBUTO = Object.fromEntries(
  ['href', 'colspan', 'rowspan'].map((x) => [
    x,
    new RegExp(`(?:^|\\s)${x}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i'),
  ]),
);
const atributo = (dentro, cual) => {
  const m = ATRIBUTO[cual].exec(dentro);
  return m?.[1] ?? m?.[2] ?? m?.[3] ?? '';
};
/**
 * Recorre una página como un navegador, de una sola pasada: { texto }, y cada etiqueta como { nombre, cierra, dentro }. Lo que la persona no
 * vería no sale: programas, comentarios y lo que la página esconde, que es donde alguien mete órdenes para una IA.
 */
function* pasear(t) {
  const sinPareja = new Set(); // las comillas y las etiquetas que ya se sabe que no cierran: no se buscan otra vez
  /** Dónde acaba la etiqueta: el primer > que no va entre comillas. -1 si no acaba. */
  const suFin = (i) => {
    const g = t.indexOf('>', i);
    if (g < 0 || !/["']/.test(t.slice(i, g))) return g; // casi siempre
    for (const r = /[>"']/g; ;) {
      r.lastIndex = i;
      const m = r.exec(t);
      if (!m || m[0] === '>') return m ? m.index : -1;
      const cierra =
        sinPareja.has(m[0]) || !/=\s{0,9}$/.test(t.slice(Math.max(0, m.index - 10), m.index))
          ? -1
          : t.indexOf(m[0], m.index + 1);
      if (cierra < 0 && /=\s{0,9}$/.test(t.slice(Math.max(0, m.index - 10), m.index))) sinPareja.add(m[0]);
      i = (cierra < 0 ? m.index : cierra) + 1;
    }
  };
  /** Después de la que cierra esta, contando las que se llaman igual y van adentro. -1 si no la tiene. */
  const trasCerrar = (nombre, i) => {
    if (sinPareja.has(nombre)) return -1;
    const r = new RegExp(`<(/?)${nombre}(?=[\\s/>])[^<>]*>`, 'gi');
    r.lastIndex = i;
    for (let [m, hondo] = [null, 1]; (m = r.exec(t));) {
      hondo += m[1] ? -1 : /^(?:script|style)$/.test(nombre) ? 0 : 1;
      if (hondo === 0) return r.lastIndex;
    }
    sinPareja.add(nombre);
    return -1;
  };
  for (let i = 0; i < t.length;) {
    const a = t.indexOf('<', i);
    if (a !== i) yield { texto: a < 0 ? t.slice(i) : t.slice(i, a) };
    if (a < 0) return;
    if (t.startsWith('<!--', a)) {
      const b = t.indexOf('-->', a + 4);
      if (b < 0) return;
      i = b + 3;
      continue;
    }
    ETIQUETA.lastIndex = a;
    const m = ETIQUETA.exec(t);
    if (!m && !/[!?/]/.test(t[a + 1] ?? '')) {
      yield { texto: '<' };
      i = a + 1;
      continue;
    } // «3 < 5»
    const fin = m ? suFin(a + m[0].length) : t.indexOf('>', a);
    if (fin < 0) {
      yield { texto: t.slice(a) };
      return;
    }
    i = fin + 1;
    if (!m) continue;
    const [nombre, cierra, dentro] = [m[2].toLowerCase(), Boolean(m[1]), t.slice(a + m[0].length, fin)];
    if (!cierra && !SIN_CIERRE.test(nombre) && !dentro.endsWith('/')) {
      const [mudo, oculto] = [
        DE_ADENTRO.test(nombre),
        /display|visibility|font-size/i.test(dentro) && NO_SE_VE.test(dentro),
      ];
      const sigue = mudo || oculto ? trasCerrar(nombre, i) : -1;
      if (sigue > 0) {
        i = sigue;
        continue;
      }
      if (/^(?:script|style|template)$/.test(nombre)) return; // sin cerrar: el navegador tampoco muestra lo que sigue
      if (oculto) {
        const b = t.indexOf('<', i);
        i = b < 0 ? t.length : b;
        continue;
      }
    }
    yield { nombre, cierra, dentro };
  }
}
const BAJA = /^(?:p|div|li|tr|h\d|table|ul|ol|blockquote)$/;
/** Una página como texto. Con deCorreo, las tablas son para acomodar y no se dibujan, y un enlace dice a dónde lleva. */
export function deHtml(t, { deCorreo = false } = {}) {
  const sale = [];
  let enlace = null; // el que va abierto, y lo que dice
  for (const { texto, nombre, cierra, dentro } of pasear(t)) {
    if (texto !== undefined) {
      const x = texto.replace(/[\r\n\t ]+/g, ' ');
      sale.push(x);
      if (enlace) enlace.dice += x;
      continue;
    }
    if (nombre === 'br' || nombre === 'hr' || (cierra && BAJA.test(nombre))) sale.push('\n');
    else if (nombre === 'li') sale.push('\n- ');
    else if (cierra && (nombre === 'td' || nombre === 'th')) sale.push(deCorreo ? ' ' : ' | ');
    else if (deCorreo && nombre === 'a') {
      if (cierra && enlace) {
        const [a, dice] = [sinEntidades(enlace.a), sinEntidades(enlace.dice).trim()];
        if (dice && a.length <= 150 && !dice.includes(a.replace(/^https?:\/\/|\/$/g, ''))) sale.push(` (${a})`);
      }
      const a = cierra ? '' : atributo(dentro, 'href').trim();
      enlace = /^https?:/i.test(a) ? { a, dice: '' } : null;
    }
  }
  return sinEntidades(sale.join(''))
    .replace(/[\u200b-\u200f\u2060\ufeff\u034f]/g, '')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n-\s*\n+/g, '\n- ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const NUMERO_DE = (t) => Math.min(Math.max(Number(t) || 1, 1), 1000);
/** Las tablas de una página en filas, una debajo de otra, como las pone Excel al abrirla. Una tabla dentro de otra también. */
export function filasDeHtml(html) {
  const filas = [];
  const baja = new Map(); // las celdas que ocupan varias filas dejan su puesto en las de abajo
  let [fila, celda] = [null, null];
  const cerrarCelda = () => {
    if (celda !== null && fila) {
      fila.push(
        sinEntidades(celda.t)
          .replace(/[ \t\u00a0]+/g, ' ')
          .replace(/ *\n */g, '\n')
          .trim(),
        ...Array(celda.ancho - 1).fill(''),
      );
    }
    celda = null;
  };
  const cerrarFila = () => {
    cerrarCelda();
    if (fila) filas.push(fila);
    fila = null;
  };
  const saltar = () => {
    while (baja.get(fila.length) > 0) {
      baja.set(fila.length, baja.get(fila.length) - 1);
      fila.push('');
    }
  };
  for (const { texto, nombre, cierra, dentro } of pasear(html)) {
    if (texto !== undefined) {
      if (celda) celda.t += texto.replace(/\s+/g, ' ');
      continue;
    }
    if (nombre === 'tr') {
      cerrarFila();
      if (!cierra) fila = [];
    } else if (nombre === 'td' || nombre === 'th') {
      cerrarCelda();
      if (cierra) continue;
      fila ??= [];
      saltar();
      const [ancho, alto] = [
        Math.min(NUMERO_DE(atributo(dentro, 'colspan')), 200),
        NUMERO_DE(atributo(dentro, 'rowspan')),
      ];
      if (alto > 1) for (let k = 0; k < ancho; k++) baja.set(fila.length + k, alto - 1);
      celda = { t: '', ancho };
    } else if (nombre === 'table') cerrarFila();
    else if (celda && (nombre === 'br' || (cierra && /^(?:p|div|li)$/.test(nombre)))) celda.t += '\n';
  }
  cerrarFila();
  return filas.filter((f) => f.some((c) => c !== ''));
}
