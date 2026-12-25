// Arma un documento de Word a partir de lib/documento.mjs. Sin dependencias: un .docx es un zip con textos adentro.

import { crearZip } from './zip.mjs';
import { VERDE, soloTexto, tituloEnDos, tonos } from './documento.mjs';
import { deTitulo, MARGEN as DE_CARTEL, PARTES } from './cartel.mjs';

const esc = (t) =>
  String(t)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const CABEZA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const DIBUJO =
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

// Medidas en "twips": 1440 son una pulgada, 567 un centímetro.
export const HOJAS = { carta: [12240, 15840], a4: [11906, 16838] };
const EMU = 635; // de twip a la medida de las imágenes

/** El tamaño de una imagen PNG, JPG o GIF en píxeles, o null. */
export function medida(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length > 10 && b.toString('latin1', 0, 3) === 'GIF') return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (b.length > 4 && b.readUInt16BE(0) === 0xffd8) {
    for (let p = 2; p + 9 < b.length;) {
      if (b[p] !== 0xff) {
        p++;
        continue;
      }
      const m = b[p + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m))
        return [b.readUInt16BE(p + 7), b.readUInt16BE(p + 5)];
      p += m === 0xff ? 1 : m >= 0xd0 && m <= 0xd9 ? 2 : 2 + b.readUInt16BE(p + 2);
    }
  }
  return null;
}

/** imagen(ruta) → { datos, tipo: 'png'|'jpeg'|'gif' } o null. Los textos de `dice` van en el idioma de la persona. */
export function aDocx(
  doc,
  {
    hoja = 'carta',
    color = VERDE,
    pie = '',
    logo = null,
    autor = '',
    idioma = 'es-CO',
    dice = { pagina: 'Página', de: 'de' },
    imagen = () => null,
    fecha = new Date(),
    apa = false,
    cartel = null,
    escala = 1,
  } = {},
) {
  const MARGEN = apa ? 1440 : cartel ? DE_CARTEL * 20 : 1304; // 2,54 cm o 2,3 cm
  const [ancho, alto] = HOJAS[hoja] ?? HOJAS.carta;
  const util = ancho - 2 * MARGEN;
  const { fuerte, claro } = tonos(color);
  const enlaces = []; // rId de cada dirección
  const imagenes = []; // { datos, tipo, id }
  const numeradas = []; // cada lista con números empieza de nuevo
  let cuantas = 0;
  const k = cartel ? cartel.base / 11 : escala;
  const crece = (n) => Math.round(n * k); // con letra más grande crecen también los espacios
  const SANGRIA = cartel ? Math.round(cartel.base * 22) : crece(360);
  const [T1, T2, T3] = ['t1', 't2', 't3'].map((t) => cartel && Math.round(cartel.base * PARTES[t][0] * 2));

  const enlace = (url) => {
    let i = enlaces.indexOf(url);
    if (i === -1) i = enlaces.push(url) - 1;
    return `rIdU${i + 1}`;
  };

  const letra = (x) =>
    [
      x.b ? '<w:b/>' : '',
      x.i ? '<w:i/>' : '',
      x.t ? '<w:strike/>' : '',
      x.url ? '<w:color w:val="1D4ED8"/>' : x.tono ? `<w:color w:val="${x.tono}"/>` : '',
      x.tam ? `<w:sz w:val="${x.tam}"/><w:szCs w:val="${x.tam}"/>` : '',
      x.falta ? '<w:highlight w:val="yellow"/>' : '',
      x.url ? '<w:u w:val="single"/>' : '',
    ].join('');
  const corrida = (x) => {
    if (x.salto) return '<w:r><w:br/></w:r>';
    if (x.imagen) return dibujo(x.imagen, x.alt);
    if (x.raya) return '';
    const estilo = (x.c ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' : '') + letra(x);
    const r = `<w:r>${estilo ? `<w:rPr>${estilo}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(x.texto)}</w:t></w:r>`;
    return x.url ? `<w:hyperlink r:id="${enlace(x.url)}" w:history="1">${r}</w:hyperlink>` : r;
  };
  const parrafo = (en, propiedades = '', mas = {}) =>
    `<w:p>${propiedades ? `<w:pPr>${propiedades}</w:pPr>` : ''}${en.map((x) => corrida({ ...mas, ...x })).join('')}</w:p>`;
  const raya = '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="4B5563"/></w:pBdr>';

  /** Una imagen dentro del texto, nunca más ancha que la hoja. */
  function dibujo(ruta, alt = '', tope = [util, 9000]) {
    const img = typeof ruta === 'string' ? imagen(ruta) : ruta;
    const px = img && medida(img.datos);
    if (!px) return `<w:r><w:t xml:space="preserve">${esc(alt ? `[${alt}]` : '')}</w:t></w:r>`;
    let ya = imagenes.find((x) => x.datos === img.datos);
    if (!ya) {
      ya = {
        ...img,
        id: `rIdI${imagenes.length + 1}`,
        archivo: `imagen${imagenes.length + 1}.${img.tipo === 'jpeg' ? 'jpg' : img.tipo}`,
      };
      imagenes.push(ya);
    }
    const [w, h] = [px[0] * 15, px[1] * 15]; // a 96 puntos por pulgada, un píxel son 15 twips
    const k = Math.min(1, tope[0] / w, tope[1] / h);
    const [cx, cy] = [Math.round(w * k * EMU), Math.round(h * k * EMU)];
    const n = ++cuantas;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Imagen ${n}" descr="${esc(alt)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="${esc(ya.archivo)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${ya.id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }

  /** El último punto de una lista se separa de lo que sigue. */
  const conAire = (xml) => {
    if (apa) return xml;
    const i = xml.lastIndexOf('<w:pStyle w:val="Lista"/>');
    return i < 0
      ? xml
      : xml.slice(0, i) + xml.slice(i).replace(/<w:ind |<\/w:pPr>/, (x) => `<w:spacing w:after="160"/>${x}`);
  };
  function lista(l, nivel) {
    let num = 1;
    if (l.orden) {
      numeradas.push(l.desde);
      num = numeradas.length + 1;
    }
    return l.items
      .map((it) => {
        const cabeza =
          it.hecha === null
            ? parrafo(
                it.en,
                `<w:pStyle w:val="Lista"/><w:numPr><w:ilvl w:val="${nivel}"/><w:numId w:val="${num}"/></w:numPr>`,
              )
            : parrafo(
                [{ texto: it.hecha ? '☒  ' : '☐  ' }, ...it.en],
                `<w:pStyle w:val="Lista"/><w:ind w:left="${SANGRIA * (nivel + 1)}" w:hanging="${SANGRIA}"/>`,
              );
        return (
          cabeza +
          it.bloques.map((b) => (b.t === 'lista' ? lista(b, Math.min(nivel + 1, 3)) : bloque(b, nivel + 1))).join('')
        );
      })
      .join('');
  }

  const tieneTotal = (b) => !b.firmas && /^(?:sub)?total\b/i.test(soloTexto(b.filas.at(-1)[0]).trim());
  function tabla(b) {
    const n = b.lados.length;
    // El ancho de cada columna, según lo que tiene: una de precios no necesita lo mismo que una de textos
    const largo = b.lados.map((_, k) =>
      Math.min(
        60,
        Math.max(
          6,
          ...b.filas.map((f) => {
            const t = soloTexto(f[k]);
            return Math.max(t.length / 2.2, ...t.split(/\s+/).map((p) => p.length));
          }),
        ),
      ),
    );
    const suma = largo.reduce((s, x) => s + x, 0);
    const anchos = b.firmas ? largo.map(() => Math.floor(util / n)) : largo.map((x) => Math.floor((util * x) / suma));
    const LADO = { derecha: 'right', centro: 'center' };
    const fila = (f, j) => {
      const titulo = b.titulos && j === 0;
      const total = !titulo && j === b.filas.length - 1 && tieneTotal(b);
      const celda = (en, k) => {
        const firma = en.some((x) => x.raya);
        const p = parrafo(
          en,
          `<w:pStyle w:val="Celda"/>${titulo ? '<w:keepNext/>' : ''}${firma ? raya : ''}${b.firmas && firma ? '<w:spacing w:before="720" w:after="40"/>' : ''}${b.firmas ? '<w:ind w:right="480"/>' : ''}${LADO[b.lados[k]] ? `<w:jc w:val="${LADO[b.lados[k]]}"/>` : ''}`,
          titulo
            ? { b: true, ...(!apa && { tono: '565A63', tam: crece(19) }) }
            : total
              ? { b: true, ...(!apa && { tono: fuerte, tam: crece(25) }) }
              : {},
        );
        return `<w:tc><w:tcPr><w:tcW w:w="${anchos[k]}" w:type="dxa"/>${total ? '<w:tcBorders><w:top w:val="single" w:sz="12" w:space="0" w:color="' + (apa ? '000000' : fuerte) + '"/></w:tcBorders>' + (apa ? '' : '<w:tcMar><w:top w:w="120" w:type="dxa"/></w:tcMar>') : ''}${titulo ? (apa ? '<w:tcBorders><w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/></w:tcBorders>' : `<w:tcBorders><w:bottom w:val="single" w:sz="8" w:space="0" w:color="${fuerte}"/></w:tcBorders><w:vAlign w:val="bottom"/>`) : ''}</w:tcPr>${p}</w:tc>`;
      };
      return `<w:tr><w:trPr><w:cantSplit/>${titulo ? '<w:tblHeader/>' : ''}</w:trPr>${f.map(celda).join('')}</w:tr>`;
    };
    const bordes = b.firmas
      ? ''
      : apa
        ? '<w:tblBorders><w:top w:val="single" w:sz="8" w:space="0" w:color="000000"/><w:bottom w:val="single" w:sz="8" w:space="0" w:color="000000"/></w:tblBorders>'
        : `<w:tblBorders>${[...(tieneTotal(b) ? [] : ['bottom']), 'insideH'].map((x) => `<w:${x} w:val="single" w:sz="4" w:space="0" w:color="DCDFE0"/>`).join('')}</w:tblBorders>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="${anchos.reduce((s, x) => s + x, 0)}" w:type="dxa"/>${bordes}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${anchos.map((x) => `<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid>${b.filas.map(fila).join('')}</w:tbl>${parrafo([], '<w:spacing w:after="80" w:line="200" w:lineRule="exact"/>')}`;
  }

  function bloque(b, nivel = 0) {
    const sangria = nivel ? `<w:ind w:left="${SANGRIA * nivel}"/>` : '';
    if (b.t === 'titulo' && b.nivel === 1 && !apa) {
      const { antes, en } = tituloEnDos(b.en);
      return (
        (antes ? parrafo([{ texto: antes }], '<w:pStyle w:val="Antetitulo"/>') : '') +
        parrafo(
          en,
          '<w:pStyle w:val="Ttulo"/>',
          cartel ? { tam: Math.round(deTitulo(en, cartel.base, cartel.cabe) * 2) } : {},
        )
      );
    }
    if (b.t === 'titulo')
      return parrafo(b.en, `<w:pStyle w:val="${b.nivel === 1 ? 'Ttulo' : `Ttulo${Math.min(b.nivel, 4) - 1}`}"/>`);
    if (b.t === 'parrafo')
      return b.en.length === 1 && b.en[0].raya
        ? parrafo([], `${raya}<w:spacing w:before="720" w:after="40"/><w:ind w:right="${Math.round(util / 2)}"/>`)
        : parrafo(b.en, apa && !nivel ? '<w:pStyle w:val="Cuerpo"/>' : sangria);
    if (b.t === 'rotulo') return parrafo(b.en, '<w:keepNext/>');
    if (b.t === 'referencia') return parrafo(b.en, '<w:pStyle w:val="Referencia"/>');
    if (b.t === 'portada')
      return (
        parrafo([], '<w:pStyle w:val="Portada"/>').repeat(3) +
        parrafo(b.titulo, '<w:pStyle w:val="Portada"/>', { b: true }) +
        [[], ...b.renglones].map((en) => parrafo(en, '<w:pStyle w:val="Portada"/>')).join('') +
        bloque({ t: 'hoja' })
      );
    if (b.t === 'lista') return conAire(lista(b, Math.min(nivel, 3)));
    if (b.t === 'tabla') return tabla(b);
    if (b.t === 'cita')
      return b.bloques
        .map((x) => (x.t === 'parrafo' ? parrafo(x.en, '<w:pStyle w:val="Cita"/>') : bloque(x, nivel + 1)))
        .join('');
    if (b.t === 'codigo')
      return b.texto
        .split('\n')
        .map((l) => parrafo([{ texto: l || ' ' }], '<w:pStyle w:val="Cdigo"/>'))
        .join('');
    if (b.t === 'imagen')
      return `<w:p><w:pPr><w:spacing w:before="120" w:after="160"/></w:pPr>${dibujo(b.ruta, b.alt)}</w:p>`;
    if (b.t === 'linea')
      return parrafo(
        [],
        '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="D1D5DB"/></w:pBdr><w:spacing w:before="120" w:after="200"/>',
      );
    if (b.t === 'hoja') return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    return '';
  }

  const membrete =
    logo && !apa ? `<w:p><w:pPr><w:spacing w:after="240"/></w:pPr>${dibujo(logo, 'Logo', [3400, 1100])}</w:p>` : '';
  // Una hoja con solo las firmas no sirve: los dos últimos párrafos se van con ellas
  const conFirmas = (k) =>
    doc.bloques[k].t === 'parrafo' &&
    [1, 2].some((n) => doc.bloques[k + n]?.firmas && doc.bloques.slice(k + 1, k + n).every((x) => x.t === 'parrafo'));
  const cuerpo =
    membrete +
    doc.bloques
      .map((b, k) =>
        conFirmas(k)
          ? bloque(b).replace(/^<w:p>(?:<w:pPr>)?/, (x) =>
              x.endsWith('Pr>') ? `${x}<w:keepNext/>` : `${x}<w:pPr><w:keepNext/></w:pPr>`,
            )
          : bloque(b),
      )
      .join('');
  const documento = `${CABEZA}<w:document ${W} ${DIBUJO}><w:body>${cuerpo}<w:sectPr>${apa ? '<w:headerReference w:type="default" r:id="rIdPie"/>' : '<w:footerReference w:type="default" r:id="rIdPie"/>'}<w:pgSz w:w="${ancho}" w:h="${alto}"/><w:pgMar w:top="${MARGEN}" w:right="${MARGEN}" w:bottom="${MARGEN}" w:left="${MARGEN}" w:header="600" w:footer="600" w:gutter="0"/>${cartel ? '<w:vAlign w:val="center"/>' : ''}</w:sectPr></w:body></w:document>`;

  const campo = (que) =>
    `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${que} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const texto = (t) => `<w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
  const abajo = apa
    ? `${CABEZA}<w:hdr ${W}><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="right"/></w:pPr>${campo('PAGE')}</w:p></w:hdr>`
    : `${CABEZA}<w:ftr ${W}><w:p><w:pPr><w:pStyle w:val="Pie"/><w:tabs><w:tab w:val="right" w:pos="${util}"/></w:tabs></w:pPr>${pie ? texto(pie) : ''}${cartel ? '' : `<w:r><w:tab/></w:r>${texto(`${dice.pagina} `)}${campo('PAGE')}${texto(` ${dice.de} `)}${campo('NUMPAGES')}`}</w:p></w:ftr>`;

  const estilo = (id, nombre, parrafoP, letraP, mas = '') =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${nombre}"/><w:basedOn w:val="Normal"/>${mas}<w:qFormat/><w:pPr>${parrafoP}</w:pPr><w:rPr>${letraP}</w:rPr></w:style>`;
  const titulo = (id, nombre, n, tam, antes, despues, tinta = fuerte) =>
    estilo(
      id,
      nombre,
      `<w:keepNext/><w:keepLines/><w:spacing w:before="${antes}" w:after="${despues}" w:line="240" w:lineRule="auto"/>${n < 0 ? '' : `<w:outlineLvl w:val="${n}"/>`}`,
      `<w:b/><w:color w:val="${tinta}"/><w:sz w:val="${tam}"/><w:szCs w:val="${tam}"/>`,
      '<w:next w:val="Normal"/>',
    );
  // APA: todo en Times New Roman 12, a doble espacio y en negro. Los títulos se distinguen por la posición, la negrita y la cursiva.
  const LETRA = apa ? 'Times New Roman' : 'Calibri';
  const tituloApa = (id, nombre, n, lado, letraP) =>
    estilo(
      id,
      nombre,
      `<w:keepNext/>${lado ? `<w:jc w:val="${lado}"/>` : ''}<w:outlineLvl w:val="${n}"/>`,
      letraP,
      '<w:next w:val="Cuerpo"/>',
    );
  const deApa = !apa
    ? ''
    : tituloApa('Ttulo', 'Title', 0, 'center', '<w:b/>') +
      tituloApa('Ttulo1', 'heading 1', 0, 'center', '<w:b/>') +
      tituloApa('Ttulo2', 'heading 2', 1, '', '<w:b/>') +
      tituloApa('Ttulo3', 'heading 3', 2, '', '<w:b/><w:i/>') +
      estilo('Cuerpo', 'Body Text', '<w:ind w:firstLine="720"/>', '') +
      estilo('Referencia', 'Bibliography', '<w:ind w:left="720" w:hanging="720"/>', '') +
      estilo('Portada', 'Portada', '<w:jc w:val="center"/>', '') +
      estilo('Lista', 'List Paragraph', '<w:contextualSpacing w:val="0"/>', '') +
      estilo('Cita', 'Quote', '<w:ind w:left="720"/>', '');
  const estilos =
    `${CABEZA}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${LETRA}" w:hAnsi="${LETRA}" w:eastAsia="${LETRA}" w:cs="${LETRA}"/><w:sz w:val="${apa ? 24 : crece(22)}"/><w:szCs w:val="${apa ? 24 : crece(22)}"/><w:lang w:val="${idioma}" w:eastAsia="${idioma}" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="${apa ? 0 : crece(140)}" w:line="${apa ? 480 : cartel ? 252 : 276}" w:lineRule="auto"/>${cartel?.centrado ? '<w:jc w:val="center"/>' : ''}</w:pPr></w:pPrDefault></w:docDefaults>` +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    (deApa ||
      titulo('Antetitulo', 'Subtitle', -1, T3 ?? crece(24), 0, crece(60)) +
        titulo('Ttulo', 'Title', 0, T1 ?? crece(48), 0, crece(cartel ? 160 : 260), '14171D') +
        titulo('Ttulo1', 'heading 1', 0, T2 ?? crece(29), crece(cartel ? 180 : 360), crece(cartel ? 50 : 120)) +
        titulo('Ttulo2', 'heading 2', 1, T3 ?? crece(25), crece(cartel ? 140 : 260), crece(cartel ? 40 : 80)) +
        titulo('Ttulo3', 'heading 3', 2, crece(22), crece(200), crece(60)) +
        estilo('Lista', 'List Paragraph', `<w:spacing w:after="${crece(70)}"/><w:contextualSpacing w:val="0"/>`, '') +
        estilo(
          'Cita',
          'Quote',
          `<w:pBdr>${['top', 'left', 'bottom', 'right'].map((x) => `<w:${x} w:val="single" w:sz="4" w:space="${/t$/.test(x) ? 10 : 6}" w:color="${claro}"/>`).join('')}</w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="${claro}"/><w:spacing w:before="160" w:after="260"/><w:ind w:left="210" w:right="210"/>`,
          '<w:color w:val="2B3036"/>',
        )) +
    estilo(
      'Celda',
      'Celda',
      '<w:spacing w:after="0" w:line="252" w:lineRule="auto"/>',
      apa ? '' : `<w:sz w:val="${crece(21)}"/><w:szCs w:val="${crece(21)}"/>`,
    ) +
    estilo(
      'Cdigo',
      'Código',
      '<w:shd w:val="clear" w:color="auto" w:fill="F3F4F6"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/>',
      '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="19"/><w:szCs w:val="19"/>',
    ) +
    estilo(
      'Pie',
      'footer',
      '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>',
      '<w:color w:val="6B7280"/><w:sz w:val="18"/><w:szCs w:val="18"/>',
    ) +
    '</w:styles>';

  const niveles = (hacer, letraP = '') =>
    [0, 1, 2, 3]
      .map(
        (n) =>
          `<w:lvl w:ilvl="${n}"><w:start w:val="1"/>${hacer(n)}<w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${SANGRIA * (n + 1)}" w:hanging="${SANGRIA}"/></w:pPr>${letraP && `<w:rPr>${letraP}</w:rPr>`}</w:lvl>`,
      )
      .join('');
  const numeracion = `${CABEZA}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${niveles((n) => `<w:numFmt w:val="bullet"/><w:lvlText w:val="${['•', '–', '•', '–'][n]}"/>`)}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${niveles((n) => `<w:numFmt w:val="${['decimal', 'lowerLetter', 'lowerRoman', 'decimal'][n]}"/><w:lvlText w:val="%${n + 1}."/>`, apa ? '' : `<w:b/><w:color w:val="${fuerte}"/>`)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${numeradas.map((desde, i) => `<w:num w:numId="${i + 2}"><w:abstractNumId w:val="1"/>${[0, 1, 2, 3].map((n) => `<w:lvlOverride w:ilvl="${n}"><w:startOverride w:val="${desde}"/></w:lvlOverride>`).join('')}</w:num>`).join('')}</w:numbering>`;

  const relaciones = (l) =>
    `${CABEZA}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${l.map(([id, tipo, a, afuera]) => `<Relationship Id="${id}" Type="${tipo}" Target="${esc(a)}"${afuera ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
  const orilla = apa ? 'header1' : 'footer1';
  const cuando = fecha.toISOString().replace(/\.\d+Z$/, 'Z');
  const partes = [
    [
      '[Content_Types].xml',
      `${CABEZA}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/>${[
        ['document', 'document.main'],
        ['styles', 'styles'],
        ['numbering', 'numbering'],
        ['settings', 'settings'],
        [orilla, apa ? 'header' : 'footer'],
      ]
        .map(
          ([p, t]) =>
            `<Override PartName="/word/${p}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${t}+xml"/>`,
        )
        .join(
          '',
        )}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    ],
    [
      '_rels/.rels',
      relaciones([
        ['rId1', `${REL}/officeDocument`, 'word/document.xml'],
        [
          'rId2',
          'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties',
          'docProps/core.xml',
        ],
      ]),
    ],
    [
      'docProps/core.xml',
      `${CABEZA}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(doc.titulo)}</dc:title><dc:creator>${esc(autor)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${cuando}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${cuando}</dcterms:modified></cp:coreProperties>`,
    ],
    ['word/document.xml', documento],
    ['word/styles.xml', estilos],
    ['word/numbering.xml', numeracion],
    [
      'word/settings.xml',
      `${CABEZA}<w:settings ${W}><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
    ],
    [`word/${orilla}.xml`, abajo],
    [
      'word/_rels/document.xml.rels',
      relaciones([
        ['rIdE', `${REL}/styles`, 'styles.xml'],
        ['rIdN', `${REL}/numbering`, 'numbering.xml'],
        ['rIdA', `${REL}/settings`, 'settings.xml'],
        ['rIdPie', `${REL}/${apa ? 'header' : 'footer'}`, `${orilla}.xml`],
        ...enlaces.map((u, i) => [`rIdU${i + 1}`, `${REL}/hyperlink`, u, true]),
        ...imagenes.map((x) => [x.id, `${REL}/image`, `media/${x.archivo}`]),
      ]),
    ],
    ...imagenes.map((x) => [`word/media/${x.archivo}`, x.datos]),
  ];
  return crearZip(
    partes.map(([nombre, datos]) => ({ nombre, datos })),
    fecha,
  );
}
