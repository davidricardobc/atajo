// Un texto en Markdown sencillo, leído como partes (títulos, listas, tablas...), para volverlo Word, PDF o Excel.
// No es un Markdown completo: es el que se usa para escribirle a una persona, con tres cosas propias:
//
//   <!-- solo para ti -->   de ahí para abajo no sale en el documento (cálculos, notas, pendientes). Escrita de otra forma
//                           ("sólo para mí", "notas internas") también corta, y se avisa: peor es que le llegue al cliente
//   <!-- nueva hoja -->     salto de página
//   | ____ | ____ |         una tabla que empieza con rayas es el espacio para firmar
//
// Lo que quede entre corchetes, como [fecha] o [por confirmar], se marca en amarillo: es un dato que falta.

const TROZO = new RegExp(
  [
    String.raw`\\([\\${'`'}*_{}[\]()#+.!|~>-])`, // 1 escapado
    '`([^`]+)`', // 2 código
    String.raw`!\[([^\]]*)\]\(\s*<?([^)>]+?)>?\s*\)`, // 3 y 4 imagen
    String.raw`\[((?:[^[\]]|\[[^\]]*\])+)\]\(\s*<?([^)\s>]+)>?[^)]*\)`, // 5 y 6 enlace
    String.raw`\[\[([^\]|]+)(?:\|([^\]]+))?\]\]`, // 7 y 8 enlace a una nota
    String.raw`\*\*(?=\S)([\s\S]*?\S)\*\*(?!\*)`, // 9 negrita
    String.raw`(?<!\w)__(?=[^\s_])([\s\S]*?[^\s_])__(?!\w)`, // 10 negrita
    String.raw`(?<![\w*])\*(?=[^\s*])([^*]*[^\s*])\*(?![\w*])`, // 11 cursiva (2*3*4 no lo es)
    String.raw`(?<!\w)_(?=[^\s_])([^_]*[^\s_])_(?!\w)`, // 12 cursiva
    String.raw`~~(?=\S)([\s\S]*?\S)~~`, // 13 tachado
    String.raw`(<br\s*\/?>)`, // 14 cambio de línea
    String.raw`(https?:\/\/[^\s<>()\]]*[^\s<>()\].,;:!?])`, // 15 una dirección suelta
    String.raw`(\[(?![\sxX]?\])(?!sic\]|\.{3}\]|…\])[^[\]]*\p{L}[^[\]]*\])`, // 16 un dato que falta
  ].join('|'),
  'gu',
);

const SOLO_DE_ELLA =
  /<!--\s*(?:(s[oó]lo para ti|for you only)|(?:esto (?:es|va) )?s[oó]lo para (?!(?:el|la|los|las) (?:client|lector))|(?:only|just) for (?!the (?:client|customer|reader))|for (?:your|my) eyes only|for (?:me|internal use) only|(?:notas? )?(?:privad|intern)[oa]s?(?!\p{L})|(?:private|internal)(?!\p{L})|mis notas(?!\p{L})|notas? (?:para m[ií]|m[ií]as?)(?!\p{L})|my notes|notes? to self|no (?:sale|mostrar|incluir)(?!\p{L})|(?:do not|don't) (?:show|include)(?!\p{L}))[\s\S]*$/iu;
const HOJA = /^<!--\s*(?:nueva hoja|salto de p[aá]gina|new page)\s*-->$/i;

/** Lo que a veces se cuela de una página web: "&nbsp;" es un espacio y "&amp;" una y. Lo que no se conoce queda como está. */
const DE_PAGINA = {
  nbsp: '\u00a0',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  middot: '·',
  bull: '•',
  deg: '°',
  euro: '€',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  ensp: ' ',
  emsp: ' ',
};
const sinEntidades = (t) =>
  t.replace(/&(?:#(\d{2,6})|#x([\da-f]{2,6})|([a-z]{2,6}));/gi, (todo, n, x, nombre) => {
    const c = n ? Number(n) : parseInt(x, 16);
    return nombre
      ? (DE_PAGINA[nombre.toLowerCase()] ?? todo)
      : (c >= 32 && c < 0xd800) || (c > 0xdfff && c <= 0x10ffff)
        ? String.fromCodePoint(c)
        : todo;
  });

/** Parte una línea en trozos con su estilo: { texto, b, i, t, c, url, falta }, { salto } o { imagen, alt }. */
export function trozos(texto, estilo = {}) {
  const salida = [];
  const suelto = (t) => {
    if (t) salida.push({ ...estilo, texto: sinEntidades(t) });
  };
  let desde = 0;
  for (const m of String(texto).matchAll(TROZO)) {
    if (m.index < desde) continue;
    suelto(texto.slice(desde, m.index));
    desde = m.index + m[0].length;
    const [
      ,
      escapado,
      codigo,
      alt,
      imagen,
      dice,
      url,
      nota,
      comoNota,
      n1,
      n2,
      c1,
      c2,
      tachado,
      salto,
      direccion,
      falta,
    ] = m;
    if (escapado) suelto(escapado);
    else if (codigo) salida.push({ ...estilo, c: true, texto: codigo });
    else if (imagen) salida.push({ imagen, alt });
    else if (dice) salida.push(...trozos(dice, /^(?:https?:|mailto:|tel:)/i.test(url) ? { ...estilo, url } : estilo));
    else if (nota) suelto(comoNota ?? nota.split('/').pop().replace(/-/g, ' '));
    else if (n1 ?? n2) salida.push(...trozos(n1 ?? n2, { ...estilo, b: true }));
    else if (c1 ?? c2) salida.push(...trozos(c1 ?? c2, { ...estilo, i: true }));
    else if (tachado) salida.push(...trozos(tachado, { ...estilo, t: true }));
    else if (salto) salida.push({ salto: true });
    else if (direccion)
      salida.push({
        ...estilo,
        url: direccion,
        texto: direccion.replace(/^https?:\/\/(?:www\.)?/, '').replace(/\/$/, ''),
      });
    else if (falta) salida.push({ ...estilo, falta: true, texto: falta });
  }
  suelto(texto.slice(desde));
  return salida;
}

/** Solo el texto, sin estilo. */
export const soloTexto = (en) => en.map((x) => x.texto ?? (x.salto ? ' ' : '')).join('');

/** "Cotización: marca nueva para El Trigal" → arriba, en pequeño, "Cotización"; y de título, "Marca nueva para El Trigal". */
export function tituloEnDos(en) {
  const [x, ...resto] = en;
  const m = /^(\p{L}[\p{L}\d ]{2,27}):\s+(\S.*)$/u.exec(x?.texto ?? '');
  if (!m || x.url || x.c || m[1].split(' ').length > 3) return { antes: '', en };
  return { antes: m[1], en: [{ ...x, texto: m[2][0].toUpperCase() + m[2].slice(1) }, ...resto] };
}

/** De su color: el que se lee sobre el papel y el que va de fondo. Un amarillo se oscurece hasta que se pueda leer. */
export function tonos(color) {
  const rgb = [0, 2, 4].map((k) => parseInt(color.slice(k, k + 2), 16));
  const luz = (c) =>
    c
      .map((v) => v / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((s, v, k) => s + v * [0.2126, 0.7152, 0.0722][k], 0);
  let fuerte = rgb;
  while (1.05 / (luz(fuerte) + 0.05) < 4.5) fuerte = fuerte.map((v) => Math.floor(v * 0.94));
  const hex = (c) => c.map((v) => v.toString(16).padStart(2, '0')).join('');
  return { fuerte: hex(fuerte), claro: hex(rgb.map((v) => Math.round(255 - (255 - v) * 0.07))) };
}
/** El color de los documentos mientras la persona no escoja el suyo: el verde del tablero. */
export const VERDE = '0e5a41';

/** Las partes como texto para un mensaje, sin marcas de Markdown. Con `deWhatsapp`, la negrita y la cursiva van como las entiende WhatsApp. */
export function comoTexto(bloques, { deWhatsapp = false } = {}) {
  const linea = (en) =>
    en
      .map((x) => {
        if (x.salto) return '\n';
        if (!x.texto) return '';
        if (/^https?:/.test(x.url ?? ''))
          return x.url.replace(/\/$/, '').endsWith(x.texto) ? x.url : `${x.texto} (${x.url})`;
        return deWhatsapp && x.b ? `*${x.texto}*` : deWhatsapp && x.i ? `_${x.texto}_` : x.texto;
      })
      .join('')
      .trim();
  const lista = (l, sangria) =>
    l.items
      .map((it, i) =>
        [
          `${sangria}${l.orden ? `${l.desde + i}.` : '-'} ${linea(it.en)}`,
          ...it.bloques.map((b) => (b.t === 'lista' ? lista(b, `${sangria}  `) : comoTexto([b], { deWhatsapp }))),
        ].join('\n'),
      )
      .join('\n');
  return bloques
    .map((b) => {
      if (b.t === 'titulo') return linea(b.en.map((x) => ({ ...x, b: true })));
      if (b.t === 'parrafo') return linea(b.en);
      if (b.t === 'lista') return lista(b, '');
      if (b.t === 'tabla')
        return b.filas
          .slice(b.titulos ? 1 : 0)
          .map((f) => `- ${f.map(linea).filter(Boolean).join(' · ')}`)
          .join('\n');
      if (b.t === 'cita') return comoTexto(b.bloques, { deWhatsapp });
      return b.t === 'codigo' ? b.texto : '';
    })
    .filter(Boolean)
    .join('\n\n');
}

/** Divide una línea de tabla en celdas. \| es una raya de verdad. */
const celdas = (l) =>
  l
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map((x) => x.trim().replace(/\\\|/g, '|'));
const DIVISION = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;
// Sin el +: en "+ domicilio 8.000" es una suma
const VINETA = /^(\s*)(?:[-*•]|(\d{1,3})[.)])\s+(.*)$/;
const FIRMA = /^_{4,}$/;
export const PARECE_NUMERO =
  /^[-+(]?\s*(?:(?:COP|USD|MXN|PEN|CLP|ARS|EUR|US|S\/)\.?\s*)?[$€£]?\s*[-+]?\d[\d.,\s]*\s*(?:%|COP|USD|MXN|PEN|CLP|ARS|EUR|€|h|horas|d[ií]as|unidades)?\)?$/i;

function tabla(lineas, i) {
  const alinea = celdas(lineas[i + 1]).map((c) =>
    /^:-+:$/.test(c) ? 'centro' : /-:$/.test(c) ? 'derecha' : c.startsWith(':') ? 'izquierda' : '',
  );
  const crudas = [celdas(lineas[i])];
  let j = i + 2;
  for (; j < lineas.length && lineas[j].includes('|') && lineas[j].trim(); j++) crudas.push(celdas(lineas[j]));
  const ancho = Math.max(alinea.length, ...crudas.map((f) => f.length));
  const firmas = crudas[0].some((c) => FIRMA.test(c));
  const sinTitulos = crudas[0].every((c) => !c);
  const filas = (sinTitulos ? crudas.slice(1) : crudas).map((f) =>
    Array.from({ length: ancho }, (_, k) => (firmas && FIRMA.test(f[k] ?? '') ? [{ raya: true }] : trozos(f[k] ?? ''))),
  );
  // Una columna de números va a la derecha, aunque nadie lo haya dicho y aunque una casilla diga «Gratis» o «152 m2»
  const cuerpo = filas.slice(sinTitulos || firmas ? 0 : 1);
  const lados = Array.from({ length: ancho }, (_, k) => {
    if (alinea[k]) return alinea[k];
    const dichos = cuerpo.map((f) => soloTexto(f[k]).trim()).filter(Boolean);
    const titulo = sinTitulos ? '' : soloTexto(filas[0][k]).trim();
    const numeros = dichos.filter(
      (d) => PARECE_NUMERO.test(d) || (/^(?:cant|qty|quantity)/i.test(titulo) && /^\d/.test(d) && d.length < 15),
    ).length;
    return !firmas && numeros > dichos.length / 2 && dichos.every((d) => PARECE_NUMERO.test(d) || d.length < 15)
      ? 'derecha'
      : 'izquierda';
  });
  return [{ t: 'tabla', filas, lados, titulos: !sinTitulos && !firmas, firmas }, j];
}

function lista(lineas, i) {
  const [, sangria, numero] = VINETA.exec(lineas[i]);
  const l = { t: 'lista', orden: numero !== undefined, desde: Number(numero ?? 1), items: [] };
  while (i < lineas.length) {
    const m = VINETA.exec(lineas[i]);
    const hueco = /^\s*/.exec(lineas[i])[0].length;
    if (m && m[1].length <= sangria.length + 1 && m[1].length >= sangria.length) {
      if ((m[2] !== undefined) !== l.orden) break;
      const caja = /^\[([ xX])\]\s+(.*)$/.exec(m[3]);
      l.items.push({ en: trozos(caja ? caja[2] : m[3]), hecha: caja ? caja[1] !== ' ' : null, bloques: [] });
      i++;
    } else if (m && m[1].length > sangria.length + 1) {
      const [adentro, j] = lista(lineas, i);
      l.items.at(-1).bloques.push(adentro);
      i = j;
    } else if (lineas[i].trim() && hueco > sangria.length) {
      // sigue el mismo punto en otra línea
      const punto = l.items.at(-1);
      if (punto.bloques.length || !lineas[i - 1].trim())
        punto.bloques.push({ t: 'parrafo', en: trozos(lineas[i].trim()) });
      else punto.en.push(...trozos(` ${lineas[i].trim()}`));
      i++;
    } else if (!lineas[i].trim()) {
      const sigue = VINETA.exec(lineas[i + 1] ?? '');
      if (!sigue && !/^\s{2,}\S/.test(lineas[i + 1] ?? '')) break;
      if (sigue && sigue[1].length < sangria.length) break;
      i++;
    } else break;
  }
  return [l, i];
}

const ESPECIAL = (l, sig) =>
  !l.trim() ||
  /^#{1,6}\s/.test(l) ||
  /^\s*>/.test(l) ||
  /^```/.test(l) ||
  VINETA.test(l) ||
  HOJA.test(l.trim()) ||
  (l.includes('|') && DIVISION.test(sig ?? '')) ||
  /^\s*(?:-{3,}|\*{3,}|_{3,9})\s*$/.test(l);

function bloquesDe(lineas) {
  const salida = [];
  let i = 0;
  while (i < lineas.length) {
    const l = lineas[i];
    if (!l.trim()) {
      i++;
      continue;
    }
    const titulo = /^(#{1,6})\s+(.*?)\s*#*$/.exec(l);
    if (titulo) {
      salida.push({ t: 'titulo', nivel: titulo[1].length, en: trozos(titulo[2]) });
      i++;
      continue;
    }
    if (HOJA.test(l.trim())) {
      salida.push({ t: 'hoja' });
      i++;
      continue;
    }
    if (/^```/.test(l)) {
      const hasta = lineas.findIndex((x, j) => j > i && /^```\s*$/.test(x));
      const fin = hasta === -1 ? lineas.length : hasta;
      salida.push({ t: 'codigo', texto: lineas.slice(i + 1, fin).join('\n') });
      i = fin + 1;
      continue;
    }
    if (l.includes('|') && DIVISION.test(lineas[i + 1] ?? '')) {
      const [b, j] = tabla(lineas, i);
      salida.push(b);
      i = j;
      continue;
    }
    if (VINETA.test(l)) {
      const [b, j] = lista(lineas, i);
      salida.push(b);
      i = j;
      continue;
    }
    if (/^\s*>/.test(l)) {
      const adentro = [];
      while (i < lineas.length && /^\s*>/.test(lineas[i])) adentro.push(lineas[i++].replace(/^\s*>\s?/, ''));
      salida.push({ t: 'cita', bloques: bloquesDe(adentro) });
      continue;
    }
    if (/^\s*(?:-{3,}|\*{3,}|_{3,9})\s*$/.test(l)) {
      salida.push({ t: 'linea' });
      i++;
      continue;
    }
    // Un párrafo. "Señores / Óptica Claro / Ciudad" son tres líneas; un texto que se partió por largo es una sola.
    const en = [];
    for (let antes = null; i < lineas.length && (antes === null || !ESPECIAL(lineas[i], lineas[i + 1])); i++) {
      const esta = lineas[i].trim();
      if (antes !== null) {
        const parte =
          /(?: {2}|\\)$/.test(antes) || (antes.trim().length <= 70 && !/^[\p{Ll}(]/u.test(esta)) || /^\+\s/.test(esta);
        en.push(parte ? { salto: true } : { texto: ' ' });
      }
      en.push(...(FIRMA.test(esta) ? [{ raya: true }] : trozos(esta.replace(/\\$/, ''))));
      antes = lineas[i];
    }
    if (en.length === 1 && en[0].imagen) salida.push({ t: 'imagen', ruta: en[0].imagen, alt: en[0].alt });
    else salida.push({ t: 'parrafo', en });
  }
  return salida;
}

/** Lee el Markdown. Devuelve { titulo, bloques, faltan, corte }: el primer título, las partes, los datos que quedaron entre corchetes y la marca donde cortó, si no era la de siempre. */
export function leerDocumento(md) {
  const crudo = String(md)
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/^---\n[\s\S]*?\n---\n/, '');
  const suya = SOLO_DE_ELLA.exec(crudo);
  const texto = crudo
    .replace(SOLO_DE_ELLA, '')
    .replace(/<!--(?!\s*(?:nueva hoja|salto de p[aá]gina|new page)\s*-->)[\s\S]*?-->/gi, '');
  const bloques = bloquesDe(texto.split('\n'));
  const faltan = [];
  const mirar = (x) => {
    if (Array.isArray(x)) x.forEach(mirar);
    else if (x && typeof x === 'object') {
      if (x.falta) faltan.push(x.texto);
      else Object.values(x).forEach(mirar);
    }
  };
  mirar(bloques);
  const primero = bloques.find((b) => b.t === 'titulo');
  return {
    titulo: primero ? soloTexto(primero.en).trim() : '',
    bloques,
    faltan: [...new Set(faltan)],
    corte:
      suya && !suya[1]
        ? suya[0]
            .replace(/-->[\s\S]*$/, '')
            .replace(/^<!--/, '')
            .trim()
            .slice(0, 60)
        : '',
  };
}
