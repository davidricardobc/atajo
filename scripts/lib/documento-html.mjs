// El mismo documento de lib/documento.mjs como página para imprimir en PDF. Sin internet, sin scripts y con todo escapado.

import { VERDE, soloTexto, tituloEnDos, tonos } from './documento.mjs';
import { deTitulo, MARGEN, PARTES } from './cartel.mjs';

const esc = (t) =>
  String(t ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

/** Lo que cambia en normas APA: letra, doble espacio, sangrías, títulos por posición y el número arriba a la derecha. */
const APA = (hoja) => `
@page { size: ${hoja === 'a4' ? 'A4' : 'letter'}; margin: 2.54cm; @bottom-left { content: none; } @bottom-right { content: none; } @top-right { content: counter(page); font: 12pt "Times New Roman", Tinos, serif; } }
body { font: 12pt/2 "Times New Roman", Tinos, "Liberation Serif", serif; color: #000; } p, li, h1, h2, h3, h4 { margin: 0; color: #000; font-size: 12pt; line-height: 2; }
.rotulo { break-after: avoid; } h1, h2 { text-align: center; } h4 { font-style: italic; } body > p { text-indent: 1.27cm; } body > .referencia { text-indent: -1.27cm; padding-left: 1.27cm; overflow-wrap: anywhere; } .portada { text-align: center; padding-top: 72pt; }
ul, ol { margin: 0; } ol > li::marker { color: #000; font-weight: 400; } blockquote { margin: 0; padding: 0 0 0 1.27cm; background: none; color: #000; } table { font-size: 12pt; border-top: 1pt solid #000; border-bottom: 1pt solid #000; } th, td, .total td { border: 0; color: #000; font-size: 12pt; } th { border-bottom: .5pt solid #000; } .total td { border-top: .5pt solid #000; }
`;

/** Letra grande: lo mismo, crecido. */
const GRANDE = (n) => `
body { font-size: ${n(11)}pt; } h1 { font-size: ${n(24)}pt; } .antes { font-size: ${n(12)}pt; } h2 { font-size: ${n(14.5)}pt; margin: ${n(18)}pt 0 ${n(6)}pt; } h3 { font-size: ${n(12.5)}pt; } h4 { font-size: ${n(11)}pt; }
p, ul, ol { margin-bottom: ${n(7)}pt; } ul, ol { padding-left: ${n(18)}pt; } table { font-size: ${n(10.5)}pt; } pre, code { font-size: ${n(9.5)}pt; }
`;
/** Un cartel: una sola hoja, sin número de página, en la mitad del papel y con la letra que calculó cartel.mjs. */
const CARTEL = ({ base, centrado }, alto) => {
  const n = (v) => Math.round(v * base * 10) / 10;
  const [t1, t2, t3, texto, punto, celda] = ['t1', 't2', 't3', 'texto', 'punto', 'celda'].map((x) => PARTES[x]);
  return `
@page { margin: ${MARGEN}pt; @bottom-right { content: none; } }
body { display: flex; flex-direction: column; justify-content: center; height: ${alto - 2 * MARGEN - 4}pt; font-size: ${n(1)}pt; line-height: 1.18; ${centrado ? 'text-align: center; ' : ''}}
h1 { margin-bottom: ${n(t1[2])}pt; } .antes { font-size: ${n(t3[0])}pt; } h2 { font-size: ${n(t2[0])}pt; margin: ${n(t2[1])}pt 0 ${n(t2[2])}pt; } h3, h4 { font-size: ${n(t3[0])}pt; margin: ${n(t3[1])}pt 0 ${n(t3[2])}pt; }
p { margin-bottom: ${n(texto[2])}pt; } ul, ol { margin: 0; padding-left: ${n(1.1)}pt; } li { margin-bottom: ${n(punto[2])}pt; } table { margin: ${n(0.2)}pt 0; font-size: ${n(celda[0])}pt; } th, td { padding: ${n(celda[1])}pt ${n(0.3)}pt; }
`;
};

const LETRA_MINIMA = 7;
/**
 * Cómo caben sus tablas en la hoja: { acostada, letras: tamaño por tabla, apretada }. Lo que se sale por la derecha no se imprime
 * y nadie avisa, así que primero se achica la letra, después se acuesta la hoja y al final se parten las palabras.
 */
export function comoCabe(doc, hoja, apa = false, normal = apa ? 12 : 10.5) {
  const [parada, acostada] = [
    [612, 792],
    [595, 842],
  ][hoja === 'a4' ? 1 : 0].map((x) => x - (apa ? 144 : 131));
  const cabe = (b, ancho) => {
    const palabras = b.filas[0].map((_, k) =>
      b.filas.reduce(
        (m, f) =>
          Math.max(
            m,
            ...soloTexto(f[k] ?? [])
              .split(/\s+/)
              .map((p) => Math.min(p.length, 28)),
          ),
        1,
      ),
    );
    return Math.min(normal, (ancho - 12 * palabras.length) / (palabras.reduce((s, x) => s + x, 0) * 0.56));
  };
  const tablas = doc.bloques.filter((b) => b.t === 'tabla' && !b.firmas);
  const acostar = tablas.some((b) => cabe(b, parada) < 8.5);
  const letras = new Map(tablas.map((b) => [b, cabe(b, acostar ? acostada : parada)]));
  return { acostada: acostar, letras, normal, apretada: [...letras.values()].some((x) => x < LETRA_MINIMA) };
}

/** imagen(ruta) → { datos, tipo } o null. */
export function aPagina(
  doc,
  {
    hoja = 'carta',
    color = VERDE,
    pie = '',
    logo = null,
    idioma = 'es-CO',
    dice = { pagina: 'Página', de: 'de' },
    imagen = () => null,
    apa = false,
    cartel = null,
    escala = 1,
  } = {},
) {
  const incrustada = (img, alt, clase = '') =>
    img
      ? `<img${clase} alt="${esc(alt)}" src="data:image/${img.tipo};base64,${img.datos.toString('base64')}">`
      : esc(alt ? `[${alt}]` : '');
  const { acostada, letras, normal } = comoCabe(doc, hoja, apa, apa ? 12 : 10.5 * escala);
  const { fuerte, claro } = tonos(color);
  const linea = (en) =>
    en
      .map((x) => {
        if (x.salto) return '<br>';
        if (x.imagen) return incrustada(imagen(x.imagen), x.alt);
        if (x.raya) return '<span class="raya"></span>';
        let t = esc(x.texto);
        if (x.c) t = `<code>${t}</code>`;
        if (x.b) t = `<strong>${t}</strong>`;
        if (x.i) t = `<em>${t}</em>`;
        if (x.t) t = `<s>${t}</s>`;
        if (x.falta) t = `<mark>${t}</mark>`;
        return x.url ? `<a href="${esc(x.url)}">${t}</a>` : t;
      })
      .join('');
  const bloque = (b) => {
    if (b.t === 'titulo') {
      const { antes, en } = b.nivel === 1 && !apa ? tituloEnDos(b.en) : b;
      return `<h${Math.min(b.nivel, 4)}${cartel && b.nivel === 1 ? ` style="font-size: ${deTitulo(en, cartel.base, cartel.cabe).toFixed(1)}pt"` : ''}>${antes ? `<span class="antes">${esc(antes)}</span> ` : ''}${linea(en)}</h${Math.min(b.nivel, 4)}>`;
    }
    if (b.t === 'parrafo') return `<p>${linea(b.en)}</p>`;
    if (b.t === 'lista') {
      const e = b.orden ? 'ol' : 'ul';
      return `<${e}${b.orden && b.desde !== 1 ? ` start="${b.desde}"` : ''}>${b.items.map((it) => `<li${it.hecha === null ? '' : ' class="caja"'}>${it.hecha === null ? '' : it.hecha ? '☒ ' : '☐ '}${linea(it.en)}${it.bloques.map(bloque).join('')}</li>`).join('')}</${e}>`;
    }
    if (b.t === 'tabla') {
      const fila = (f, j) => {
        const c = b.titulos && j === 0 ? 'th' : 'td';
        const total =
          c === 'td' && !b.firmas && j === b.filas.length - 1 && /^(?:sub)?total\b/i.test(soloTexto(f[0]).trim());
        return `<tr${total ? ' class="total"' : ''}>${f.map((en, k) => `<${c} class="${b.lados[k]}">${linea(en)}</${c}>`).join('')}</tr>`;
      };
      const filas = b.filas.map(fila);
      const letra = cartel ? normal : (letras.get(b) ?? normal);
      const larga = letra < LETRA_MINIMA || b.filas.some((f) => f.some((en) => /\S{29}/.test(soloTexto(en))));
      const estilo = `${letra < normal ? `font-size: ${Math.max(LETRA_MINIMA, Math.floor(letra * 10) / 10)}pt;` : ''}${larga ? ' overflow-wrap: anywhere;' : ''}`;
      return `<table${b.firmas ? ' class="firmas"' : ''}${estilo ? ` style="${estilo.trim()}"` : ''}>${b.titulos ? `<thead>${filas.shift()}</thead>` : ''}<tbody>${filas.join('')}</tbody></table>`;
    }
    if (b.t === 'cita') return `<blockquote>${b.bloques.map(bloque).join('')}</blockquote>`;
    if (b.t === 'codigo') return `<pre>${esc(b.texto)}</pre>`;
    if (b.t === 'imagen') return `<p class="foto">${incrustada(imagen(b.ruta), b.alt)}</p>`;
    if (b.t === 'linea') return '<hr>';
    if (b.t === 'hoja') return '<div class="hoja"></div>';
    if (b.t === 'rotulo') return `<div class="rotulo">${linea(b.en)}</div>`;
    if (b.t === 'referencia') return `<p class="referencia">${linea(b.en)}</p>`;
    if (b.t === 'portada')
      return `<div class="portada"><p><strong>${linea(b.titulo)}</strong></p><p><br></p>${b.renglones.map((en) => `<p>${linea(en)}</p>`).join('')}</div><div class="hoja"></div>`;
    return '';
  };
  const enCss = (t) => `"${String(t).replace(/[\\"\n\r<>]/g, ' ')}"`;
  return `<!doctype html><html lang="${esc(idioma)}"><head><meta charset="utf-8"><title>${esc(doc.titulo)}</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<style>
@page { size: ${hoja === 'a4' ? 'A4' : 'letter'}; margin: 2.3cm 2.3cm 2.2cm;
  @bottom-left { content: ${enCss(pie)}; font: 9pt Calibri, Carlito, "Segoe UI", sans-serif; color: #6b7280; }
  @bottom-right { content: ${enCss(`${dice.pagina} `)} counter(page) ${enCss(` ${dice.de} `)} counter(pages); font: 9pt Calibri, Carlito, "Segoe UI", sans-serif; color: #6b7280; } }
* { box-sizing: border-box; }
body { margin: 0; color: #16181a; font: 11pt/1.38 Calibri, Carlito, "Segoe UI", "Helvetica Neue", Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1, h2, h3, h4 { color: #${fuerte}; line-height: 1.18; break-after: avoid; margin: 0; }
h1 { color: #14171d; font-size: 24pt; line-height: 1.1; letter-spacing: -.01em; margin-bottom: 13pt; text-wrap: balance; } .antes { display: block; margin-bottom: 4pt; color: #${fuerte}; font-size: 12pt; line-height: 1.2; letter-spacing: 0; } h2 { font-size: 14.5pt; margin: 18pt 0 6pt; } h3 { font-size: 12.5pt; margin: 13pt 0 4pt; } h4 { font-size: 11pt; margin: 10pt 0 3pt; }
p { margin: 0 0 7pt; orphans: 2; widows: 2; } ul, ol { margin: 0 0 7pt; padding-left: 18pt; } li { margin-bottom: 3pt; } li > ul, li > ol { margin: 3pt 0 0; } li.caja { list-style: none; margin-left: -14pt; } ol > li::marker { color: #${fuerte}; font-weight: 700; }
table { width: 100%; border-collapse: collapse; margin: 3pt 0 12pt; font-size: 10.5pt; } tr { break-inside: avoid; } thead { display: table-header-group; }
th, td { padding: 5pt 6pt; text-align: left; vertical-align: top; border-bottom: .5pt solid #dcdfe0; } th { border-bottom: 1pt solid #${fuerte}; color: #565a63; font-size: .92em; font-weight: 600; vertical-align: bottom; } .derecha { text-align: right; } .centro { text-align: center; }
.total td { padding-top: 7pt; border-top: 1.5pt solid #${fuerte}; border-bottom: 0; color: #${fuerte}; font-size: 1.2em; font-weight: 700; }
.firmas { margin-top: 34pt; table-layout: fixed; break-inside: avoid; } p:has(+ .firmas), p:has(+ p + .firmas) { break-after: avoid; } .firmas td { border: 0; padding: 2pt 26pt 0 0; } .raya { display: inline-block; width: 100%; max-width: 260pt; height: 26pt; border-bottom: .8pt solid #4b5563; }
blockquote { margin: 6pt 0 11pt; padding: 8pt 12pt; border-radius: 5pt; background: #${claro}; color: #2b3036; break-inside: avoid; } blockquote > :last-child { margin-bottom: 0; } hr { border: 0; border-top: .5pt solid #d1d5db; margin: 10pt 0 14pt; }
pre { background: #f3f4f6; padding: 6pt 8pt; white-space: pre-wrap; } pre, code { font: 9.5pt/1.4 Consolas, "Cascadia Mono", monospace; } a { color: #1d4ed8; } mark { background: #fff27a; color: inherit; }
img { max-width: 100%; max-height: 16cm; } .foto { margin: 6pt 0 9pt; } .logo { display: block; max-width: 6cm; max-height: 1.9cm; margin: 0 0 14pt; } .hoja { break-after: page; }
${apa ? APA(hoja) : cartel ? CARTEL(cartel, hoja === 'a4' ? 842 : 792) : escala !== 1 ? GRANDE((v) => Math.round(v * escala * 10) / 10) : ''}${acostada && !cartel ? `@page { size: ${hoja === 'a4' ? 'A4' : 'letter'} landscape; }` : ''}</style></head><body>
${logo && !apa ? incrustada(logo, 'Logo', ' class="logo"') : ''}${doc.bloques.map(bloque).join('\n')}
</body></html>
`;
}
