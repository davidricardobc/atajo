// Markdown mínimo y seguro para la página del revisor.
//
// Lo usan el navegador (el servidor lo entrega como /md.js) y las pruebas.
// Regla: todo texto del lote se escapa antes de darle formato. Solo salen etiquetas que arma este
// archivo (h1-h4, p, ul, ol, li, blockquote, pre, code, table, strong, em, a, mark, hr, br).
// Los enlaces solo aceptan http y https. Sin dependencias y sin APIs de Node.

const MARCAS = /[\u0001-\u0004]/g; // se reservan para resaltar; si vienen en el texto, se quitan
const ABRE_ALERTA = '\u0001';
const CIERRA_ALERTA = '\u0002';
const ABRE_PENDIENTE = '\u0003';
const CIERRA_PENDIENTE = '\u0004';
const PENDIENTE = /\[(?:por confirmar|confirmar|to confirm|tbc)[^\]\n]*\]/gi;

/** Escapa un texto para ponerlo dentro de HTML (contenido o atributo con comillas dobles). */
export function escapar(texto) {
  return String(texto ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}

/**
 * Escapa el texto y marca las alertas y los "[por confirmar]". Busca sobre el texto crudo,
 * así una alerta nunca cae dentro de una entidad (&amp;) ni de una etiqueta.
 */
function resaltar(crudo, alertas) {
  const tramos = [];
  const buscar = (regex, clase) => {
    for (const m of crudo.matchAll(regex))
      if (m[0]) tramos.push({ desde: m.index, hasta: m.index + m[0].length, clase });
  };
  buscar(PENDIENTE, 'pendiente');
  for (const alerta of alertas || []) {
    const limpia = String(alerta ?? '')
      .replace(MARCAS, '')
      .trim();
    if (!limpia) continue;
    buscar(new RegExp(limpia.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), 'alerta');
  }
  tramos.sort((a, b) => a.desde - b.desde || b.hasta - a.hasta);
  let salida = '';
  let cursor = 0;
  for (const t of tramos) {
    if (t.desde < cursor) continue; // se pisa con uno anterior
    const [abre, cierra] = t.clase === 'alerta' ? [ABRE_ALERTA, CIERRA_ALERTA] : [ABRE_PENDIENTE, CIERRA_PENDIENTE];
    salida += escapar(crudo.slice(cursor, t.desde)) + abre + escapar(crudo.slice(t.desde, t.hasta)) + cierra;
    cursor = t.hasta;
  }
  return salida + escapar(crudo.slice(cursor));
}

/** Negrita y cursiva sobre texto ya escapado. */
function formato(seguro) {
  return seguro
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*\n]*)\*/g, '$1<em>$2</em>');
}

function cerrarMarcas(html) {
  return html
    .replaceAll(ABRE_ALERTA, '<mark class="alerta">')
    .replaceAll(CIERRA_ALERTA, '</mark>')
    .replaceAll(ABRE_PENDIENTE, '<mark class="pendiente">')
    .replaceAll(CIERRA_PENDIENTE, '</mark>');
}

/** Una línea de Markdown a HTML seguro: código, enlaces http(s), negrita, cursiva y alertas. */
export function enLinea(texto, alertas = []) {
  const crudo = String(texto ?? '').replace(MARCAS, '');
  const fichas = /`([^`\n]+)`|\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)|<(https?:\/\/[^>\s]+)>/g;
  let salida = '';
  let cursor = 0;
  for (const m of crudo.matchAll(fichas)) {
    salida += formato(resaltar(crudo.slice(cursor, m.index), alertas));
    if (m[1] !== undefined) salida += `<code>${resaltar(m[1], alertas)}</code>`;
    else {
      const url = m[3] || m[4];
      const rotulo = m[2] !== undefined ? formato(resaltar(m[2], alertas)) : escapar(url);
      salida += `<a href="${escapar(url)}" target="_blank" rel="noopener noreferrer">${rotulo}</a>`;
    }
    cursor = m.index + m[0].length;
  }
  salida += formato(resaltar(crudo.slice(cursor), alertas));
  return cerrarMarcas(salida);
}

const celdas = (linea) =>
  linea
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());
const INICIO_BLOQUE = /^(#{1,4}\s|```|~~~|\s*\||\s*[-*+]\s+|\s*\d+[.)]\s+|>|\s*(?:-{3,}|\*{3,})\s*$)/;

/** Un texto Markdown completo a HTML seguro. */
export function aHtml(texto, alertas = []) {
  const L = String(texto ?? '')
    .replace(/\r/g, '')
    .split('\n');
  let h = '';
  let i = 0;
  while (i < L.length) {
    const l = L[i];
    if (/^(```|~~~)/.test(l)) {
      const cerca = l.slice(0, 3);
      const bloque = [];
      i++;
      while (i < L.length && !L[i].startsWith(cerca)) bloque.push(L[i++]);
      i++;
      h += `<pre><code>${escapar(bloque.join('\n').replace(MARCAS, ''))}</code></pre>`;
      continue;
    }
    const titulo = /^(#{1,4})\s+(.*)$/.exec(l);
    if (titulo) {
      const n = titulo[1].length;
      h += `<h${n}>${enLinea(titulo[2], alertas)}</h${n}>`;
      i++;
      continue;
    }
    if (/^\s*(?:-{3,}|\*{3,})\s*$/.test(l)) {
      h += '<hr>';
      i++;
      continue;
    }
    if (/^\s*\|/.test(l) && i + 1 < L.length && /^\s*\|?\s*:?-{3,}/.test(L[i + 1])) {
      h +=
        '<div class="tabla"><table><thead><tr>' +
        celdas(l)
          .map((c) => `<th>${enLinea(c, alertas)}</th>`)
          .join('') +
        '</tr></thead><tbody>';
      i += 2;
      while (i < L.length && /^\s*\|/.test(L[i])) {
        h +=
          '<tr>' +
          celdas(L[i])
            .map((c) => `<td>${enLinea(c, alertas)}</td>`)
            .join('') +
          '</tr>';
        i++;
      }
      h += '</tbody></table></div>';
      continue;
    }
    if (/^\s*[-*+]\s+/.test(l)) {
      h += '<ul>';
      while (i < L.length && /^\s*[-*+]\s+/.test(L[i]))
        h += `<li>${enLinea(L[i++].replace(/^\s*[-*+]\s+/, ''), alertas)}</li>`;
      h += '</ul>';
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(l)) {
      h += '<ol>';
      while (i < L.length && /^\s*\d+[.)]\s+/.test(L[i]))
        h += `<li>${enLinea(L[i++].replace(/^\s*\d+[.)]\s+/, ''), alertas)}</li>`;
      h += '</ol>';
      continue;
    }
    if (/^>\s?/.test(l)) {
      const bloque = [];
      while (i < L.length && /^>\s?/.test(L[i])) bloque.push(L[i++].replace(/^>\s?/, ''));
      h += `<blockquote>${aHtml(bloque.join('\n'), alertas)}</blockquote>`;
      continue;
    }
    if (!l.trim()) {
      i++;
      continue;
    }
    const parrafo = [];
    while (i < L.length && L[i].trim() && !INICIO_BLOQUE.test(L[i])) parrafo.push(L[i++]);
    if (!parrafo.length) parrafo.push(L[i++]);
    h += `<p>${parrafo.map((x) => enLinea(x, alertas)).join('<br>')}</p>`;
  }
  return h;
}
