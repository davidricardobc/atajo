// Pruebas del lector de PDF: lo que sale de una factura, un formulario, una hoja acostada, uno con clave, una foto y uno dañado.
// Los PDF se arman aquí mismo; los protegidos vienen hechos, al final. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { borrarKit, correr, crearKit } from './ayuda.mjs';
import { agenda, aMano, suyosAbiertos } from '../lib/a-mano.mjs';
import { leerPdf } from '../lib/leer-pdf.mjs';
import { sinVer } from '../lib/vista.mjs';

const latin = (t) => Buffer.from(t, 'latin1');
/** Un PDF con esos objetos, del 1 en adelante: texto, o { dic, datos } si lleva contenido. El 1 es la raíz. */
function pdf(objetos, cola = '') {
  const uno = (o, k) => {
    const { dic, datos } = typeof o === 'string' ? { dic: o } : o;
    return Buffer.concat([
      latin(`${k + 1} 0 obj\n`),
      datos === undefined
        ? latin(dic)
        : Buffer.concat([
            latin(`<<${dic} /Length ${datos.length}>>\nstream\n`),
            Buffer.from(datos),
            latin('\nendstream'),
          ]),
      latin('\nendobj\n'),
    ]);
  };
  return Buffer.concat([latin('%PDF-1.7\n'), ...objetos.map(uno), latin(`trailer\n<</Root 1 0 R ${cola}>>\n%%EOF`)]);
}
const LETRA = '<</Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding>>';
const escrito = (t) => t.replace(/[\\()]/g, '\\$&');
const puesto = (textos) => textos.map(([x, y, t]) => `1 0 0 1 ${x} ${y} Tm (${escrito(t)}) Tj`).join(' ');
/** Una hoja con textos en su sitio: [[x, y, texto]]. `mas`: lo que lleva la página; `otros`: objetos del 6 en adelante. */
const hoja = (textos, { mas = '', otros = [], antes = '' } = {}) =>
  pdf([
    '<</Type /Catalog /Pages 2 0 R>>',
    '<</Type /Pages /Kids [3 0 R] /Count 1>>',
    `<</Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ${mas} /Resources <</Font <</F1 4 0 R>>>> /Contents 5 0 R>>`,
    LETRA,
    { dic: '', datos: latin(`${antes} BT /F1 10 Tf ${puesto(textos)} ET`) },
    ...otros,
  ]);
const lee = (datos) => leerPdf(datos).paginas.join('\n=\n');

test('una factura sale como se ve en la hoja: los renglones en su orden y un hueco donde hay una columna', () => {
  const r = leerPdf(
    hoja([
      [50, 640, 'Total a pagar'],
      [300, 640, '$ 243.180'],
      [50, 700, 'Energía del Valle'],
      [50, 660, 'Pague hasta'],
      [300, 660.4, '28/12/2026'], // en desorden, y uno apenas más arriba
      [50, 600, 'Señora Peña: gracias (de verdad)'],
      [50, 600, 'Señora Peña: gracias (de verdad)'], // dos veces encima: negrilla de mentiras
    ]),
  );
  assert.equal(
    r.paginas[0],
    'Energía del Valle\nPague hasta   28/12/2026\nTotal a pagar   $ 243.180\nSeñora Peña: gracias (de verdad)',
  );
  assert.deepEqual([r.total, r.clave, r.foto], [1, false, false]);
});

test('una letra puesta aparte, pegada a la anterior, es de la misma palabra', () => {
  const l = [...'Banco'].map((c, k) => [50 + [0, 6.7, 12.3, 17.9, 22.9][k], 700, c]);
  assert.equal(lee(hoja([...l, [90, 700, 'del Sur']])), 'Banco del Sur');
});

test('lo que viene apretado se abre: objetos juntos, contenido comprimido y una fuente con su propio mapa de letras', () => {
  const mapa =
    'begincmap 1 begincodespacerange <0000> <ffff> endcodespacerange 1 beginbfrange <0003> <001c> <0061> endbfrange 2 beginbfchar <0100> <00F1> <0101> <00660069> endbfchar endcmap';
  const codigo = (t) =>
    [...t]
      .map((c) => (c === 'ñ' ? '0100' : c === 'ﬁ' ? '0101' : (c.charCodeAt(0) - 97 + 3).toString(16).padStart(4, '0')))
      .join('');
  const adentro = [
    '<</Type /Catalog /Pages 2 0 R>>',
    '<</Type /Pages /Kids [3 0 R] /Count 1>>',
    '<</Type /Page /Parent 2 0 R /Resources <</Font <</F1 4 0 R>>>> /Contents 5 0 R>>',
    '<</Type /Font /Subtype /Type0 /BaseFont /X /Encoding /Identity-H /DescendantFonts [<</Type /Font /Subtype /CIDFontType2 /DW 600>>] /ToUnicode 6 0 R>>',
  ];
  let [cabeza, cuerpo] = ['', ''];
  for (const [k, o] of adentro.entries()) {
    cabeza += `${k + 1} ${cuerpo.length} `;
    cuerpo += `${o} `;
  }
  const apretado = zlib.deflateSync(latin(cabeza + cuerpo));
  const contenido = zlib.deflateSync(
    latin(`BT /F1 12 Tf 50 700 Td <${codigo('mañana')}> Tj 0 -20 Td [<${codigo('o')}> -10 <${codigo('ﬁcina')}>] TJ ET`),
  );
  const objetos = [
    [5, '/Filter /FlateDecode', contenido],
    [6, '/Filter /FlateDecode', zlib.deflateSync(latin(mapa))],
    [7, `/Type /ObjStm /N ${adentro.length} /First ${cabeza.length} /Filter /FlateDecode`, apretado],
    [8, '/Type /XRef /Root 1 0 R', Buffer.alloc(4)],
  ];
  const datos = Buffer.concat([
    latin('%PDF-1.7\n'),
    ...objetos.flatMap(([n, dic, d]) => [
      latin(`${n} 0 obj\n<<${dic} /Length ${d.length}>>\nstream\r\n`),
      d,
      latin('\nendstream\nendobj\n'),
    ]),
  ]);
  assert.equal(lee(datos), 'mañana\noficina');
});

test('una tabla acostada en una hoja parada se lee derecha, con giro o sin él', () => {
  const acostada = (mas) =>
    pdf([
      '<</Type /Catalog /Pages 2 0 R>>',
      '<</Type /Pages /Kids [3 0 R] /Count 1>>',
      `<</Type /Page /Parent 2 0 R ${mas} /Resources <</Font <</F1 4 0 R>>>> /Contents 5 0 R>>`,
      LETRA,
      {
        dic: '',
        datos: latin(
          'BT /F1 10 Tf 0 1 -1 0 100 50 Tm (Producto) Tj 0 1 -1 0 100 250 Tm (Precio) Tj 0 1 -1 0 120 50 Tm (Panela) Tj 0 1 -1 0 120 250 Tm (4.800) Tj ET',
        ),
      },
    ]);
  for (const mas of ['/Rotate 90', '']) assert.equal(lee(acostada(mas)), 'Producto   Precio\nPanela   4.800');
});

test('dos columnas de texto se leen una y después la otra; una tabla se lee por filas', () => {
  const [izq, der] = [
    'La primera columna habla del horario del almacén',
    'La segunda cuenta cómo se hacen los cambios',
  ];
  const dos = lee(
    hoja([
      [50, 740, 'Para tener en cuenta'],
      ...Array.from({ length: 7 }, (_, k) => [
        [50, 700 - k * 14, `${izq} ${k}`],
        [330, 700 - k * 14 - 3, `${der} ${k}`],
      ]).flat(),
    ]),
  );
  assert.match(
    dos,
    new RegExp(`^Para tener en cuenta\\n\\n${izq} 0\\n${izq} 1\\n[\\s\\S]*${izq} 6\\n\\n${der} 0\\n${der} 1`),
  );
  const tabla = lee(
    hoja(
      Array.from({ length: 7 }, (_, k) => [
        [50, 700 - k * 14, `Cambio de llave del lavaplatos número ${k}`],
        [330, 700 - k * 14, `${k + 1}`],
        [400, 700 - k * 14, `${k}5.000`],
      ]).flat(),
    ),
  );
  assert.match(
    tabla,
    /^Cambio de llave del lavaplatos número 0 {3}1 {3}05\.000\nCambio de llave del lavaplatos número 1 {3}2 {3}15\.000\n/,
  );
});

test('lo que alguien llenó o escribió encima también sale: campos, casillas y comentarios; una contraseña, no', () => {
  const t = lee(
    hoja(
      [
        [50, 700, 'Nombre:'],
        [50, 680, 'Acepto'],
        [50, 660, 'Clave:'],
      ],
      {
        mas: '/Annots [6 0 R 7 0 R 8 0 R 9 0 R 10 0 R]',
        otros: [
          '<</Type /Annot /Subtype /Widget /FT /Tx /V (Rosa Peña) /Rect [120 695 300 710]>>',
          '<</Type /Annot /Subtype /Widget /FT /Btn /AS /Si /Rect [120 676 132 688]>>',
          '<</Type /Annot /Subtype /Widget /FT /Tx /Ff 8192 /V (secreta) /Rect [120 655 300 670]>>',
          `<</Type /Annot /Subtype /Text /T (Abogada) /Contents <feff${Buffer.from('Falta la firma aquí', 'utf16le').swap16().toString('hex')}> /Rect [400 700 420 720]>>`,
          '<</Type /Annot /Subtype /FreeText /F 2 /Contents (escondido) /Rect [400 600 420 620]>>',
        ],
      },
    ),
  );
  assert.equal(t, 'Nombre:   Rosa Peña\nAcepto   X\nClave:\n[Abogada: Falta la firma aquí]');
});

test('los que solo traen permisos se leen; el que pide clave y el que es una foto se dicen', () => {
  for (const k of ['rc4-128', 'aes-128', 'aes-256'])
    assert.equal(
      lee(Buffer.from(PROTEGIDOS[k], 'base64')),
      'Factura 1204\nPague hasta: 28/12/2026\nTotal a pagar $ 243.180',
      k,
    );
  assert.deepEqual(leerPdf(Buffer.from(PROTEGIDOS['con-clave'], 'base64')), {
    paginas: [],
    total: 0,
    clave: true,
    foto: false,
  });
  const foto = leerPdf(hoja([], { antes: 'q 612 0 0 792 0 0 cm BI /W 1 /H 1 /BPC 8 /CS /G ID x(EI) \nEI Q' }));
  assert.deepEqual([foto.foto, foto.clave, foto.paginas], [true, false, []]);
});

test('una fuente que dice una letra por otra no se entrega como si fuera el texto', () => {
  const frase =
    'El arrendatario paga los primeros cinco días de cada mes en la cuenta de ahorros del propietario y guarda siempre el comprobante que entrega el banco para cualquier reclamo posterior sobre valores pagados';
  const partes = frase.match(/.{1,60}(?:\s|$)/g).map((t, k) => [50, 700 - k * 14, t.trim()]);
  assert.equal(leerPdf(hoja(partes)).foto, false);
  const cambiada = partes.map(([x, y, t]) => [
    x,
    y,
    t.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 97 + 3) % 26) + 97)),
  ]);
  assert.deepEqual([leerPdf(hoja(cambiada)).foto, leerPdf(hoja(cambiada)).paginas], [true, []]);
});

test('uno dañado, recortado o con trampas no lo tumba ni lo deja dando vueltas', () => {
  const bueno = hoja([
    [50, 700, 'Hola'],
    [50, 680, 'Mundo'],
  ]);
  assert.equal(lee(Buffer.concat([latin('basura\n'), bueno])), 'Hola\nMundo');
  for (const corte of [20, 120, 300, bueno.length - 60]) assert.doesNotThrow(() => leerPdf(bueno.subarray(0, corte)));
  assert.deepEqual([leerPdf(latin('no es un pdf')).foto, leerPdf(latin('no es un pdf')).otro], [false, true]);
  const antes = Date.now();
  const vueltas = pdf([
    '<</Type /Catalog /Pages 2 0 R>>',
    '<</Type /Pages /Kids [2 0 R 3 0 R 3 0 R] /Count 3>>',
    '<</Type /Page /Parent 2 0 R /Resources <</Font <</F1 4 0 R /F2 6 0 R>> /XObject <</A 7 0 R>>>> /Contents 5 0 R>>',
    LETRA,
    { dic: '', datos: latin('BT /F1 10 Tf 50 700 Td (Sigue leyendo) Tj /F2 10 Tf <0001> Tj ET /A Do') },
    '<</Type /Font /Subtype /Type0 /Encoding /Identity-H /DescendantFonts [<</Subtype /CIDFontType2 /W [9007199254740992 9007199254740992 500 0 9007199254740991 1]>>]>>',
    { dic: '/Type /XObject /Subtype /Form /Resources <</XObject <</A 7 0 R>>>>', datos: latin('/A Do /A Do /A Do') },
  ]);
  assert.match(lee(vueltas), /^Sigue/);
  assert.ok(Date.now() - antes < 3000, `${Date.now() - antes} ms`);
});

// ---------- En el kit ----------

const LUZ = () =>
  hoja([
    [50, 700, 'Energía del Valle'],
    [50, 680, 'Fecha de lectura'],
    [300, 680, '08/01/2027'],
    [50, 660, 'Pague hasta'],
    [300, 660, '09/01/2027'],
    [50, 640, 'Total a pagar'],
    [300, 640, '$ 243.180'],
  ]);
function conPdf(archivos, hacer) {
  const raiz = crearKit();
  try {
    fs.mkdirSync(path.join(raiz, 'bandeja'), { recursive: true });
    for (const [n, d] of Object.entries(archivos)) {
      fs.writeFileSync(path.join(raiz, 'bandeja', n), d);
      fs.utimesSync(path.join(raiz, 'bandeja', n), new Date(2027, 0, 2), new Date(2027, 0, 2));
    }
    return hacer(raiz, (...a) => {
      const r = correr('bandeja.mjs', { raiz, argumentos: a });
      return r.salida + r.error;
    });
  } finally {
    borrarKit(raiz);
  }
}

test('la factura en PDF: se lee, se busca por dentro, sale en la agenda con lo que cobra y Claude la tiene desde que empieza', () =>
  conPdf({ 'recibo de la luz.pdf': LUZ(), 'foto.pdf': hoja([]) }, (raiz, bandeja) => {
    const VIERNES = new Date(2027, 0, 8, 8);
    assert.match(
      bandeja('leer', 'recibo de la luz.pdf'),
      /«recibo de la luz\.pdf» · PDF\n[\s\S]*Pague hasta {3}09\/01\/2027/,
    );
    assert.match(bandeja('buscar', '243180'), /recibo de la luz\.pdf.*\n\s+pág\. 1: Total a pagar {3}\$ 243\.180/);
    assert.match(bandeja('leer', 'foto.pdf'), /^Ese lo lees directo con Read: bandeja\/foto\.pdf/);
    assert.deepEqual(
      agenda(raiz, VIERNES).map((x) => [x.faltan, x.texto]),
      [[1, 'recibo de la luz: Pague hasta: 09/01/2027 · a pagar $ 243.180']],
      'la fecha de la lectura no es para hacer nada',
    );
    const { archivos } = aMano(raiz, VIERNES);
    assert.match(archivos, /<archivo nombre="bandeja\/recibo de la luz\.pdf">\nEnergía del Valle\n/);
    assert.match(archivos, /- bandeja\/foto\.pdf · se abre con Read/);
    // Su página ofrece leer solo el que es una foto: del otro Claude ya sabe qué dice
    const fotos = new Set(
      suyosAbiertos(raiz, VIERNES)
        .filter((x) => x.ext === '.pdf' && !x.texto)
        .map((x) => x.ruta),
    );
    assert.deepEqual(
      [...fotos].map((r) => path.basename(r)),
      ['foto.pdf'],
    );
    assert.deepEqual(
      sinVer(raiz, Date.now(), fotos)
        .map((x) => x.nombre)
        .includes('foto.pdf'),
      true,
    );
  }));

test('lo que cambió después en un PDF va delante de lo que dice, también al empezar', () =>
  conPdf({ 'precios.pdf': hoja([[50, 700, 'Torta   80.000']]) }, (raiz, bandeja) => {
    assert.doesNotMatch(
      bandeja('corregir', 'precios.pdf', '--antes', '80.000', '--ahora', '95.000'),
      /También lo dice/,
    );
    assert.match(
      bandeja('leer', 'precios.pdf'),
      /^OJO, después de este archivo cambió: 80\.000 → 95\.000 \(\d{4}-\d\d-\d\d\)\n«precios\.pdf»/,
    );
    assert.match(
      aMano(raiz, new Date(2027, 0, 8)).archivos,
      /<archivo nombre="bandeja\/precios\.pdf">\nOJO, después de este archivo cambió: 80\.000 → 95\.000 .*\nTorta/,
    );
  }));

// Hechos con otro programa (PyMuPDF): los cuatro dicen lo mismo, cada uno con su candado
const PROTEGIDOS = {
  'rc4-128':
    'JVBERi0xLjcKJcK1wrYKJSBXcml0dGVuIGJ5IE11UERGIDEuMjguNwoKMSAwIG9iago8PC9UeXBlL0NhdGFsb2cvUGFnZXMgMiAwIFIvSW5mbzw8L1Byb2R1Y2VyPDQ1MzlEREQxOUE2NTE0RjE0MDk4MkI2MT4+Pj4+CmVuZG9iagoKMiAwIG9iago8PC9UeXBlL1BhZ2VzL0NvdW50IDEvS2lkc1s0IDAgUl0+PgplbmRvYmoKCjMgMCBvYmoKPDwvRm9udDw8L2hlbHYgNSAwIFI+Pj4+CmVuZG9iagoKNCAwIG9iago8PC9UeXBlL1BhZ2UvTWVkaWFCb3hbMCAwIDMwMCAyMDBdL1JvdGF0ZSAwL1Jlc291cmNlcyAzIDAgUi9QYXJlbnQgMiAwIFIvQ29udGVudHNbNiAwIFIgNyAwIFIgOCAwIFJdPj4KZW5kb2JqCgo1IDAgb2JqCjw8L1R5cGUvRm9udC9TdWJ0eXBlL1R5cGUxL0Jhc2VGb250L0hlbHZldGljYS9FbmNvZGluZy9XaW5BbnNpRW5jb2Rpbmc+PgplbmRvYmoKCjYgMCBvYmoKPDwvTGVuZ3RoIDc3L0ZpbHRlci9GbGF0ZURlY29kZT4+CnN0cmVhbQo86UPb62JyHWXpD5EwTJxDcAf2CUfXA/J6ATrKt+Mt3yVHe5g5BtuaNR+7drjtsKbYpHY4ooRANvOU9Pd35lhOFGxI44C07OcGHUNCzgplbmRzdHJlYW0KZW5kb2JqCgo3IDAgb2JqCjw8L0xlbmd0aCA5My9GaWx0ZXIvRmxhdGVEZWNvZGU+PgpzdHJlYW0KCOyZFEZD+w0MzpSdhPHf121uldu4D/KiFbcKA0GQ6n404Wq1+WlqfhCdvIDnTgAB60LlLqV4rD6XPZB9DQ2/6N+Vbtk0Jdhw21OCrsF1HQI/VTteo8zlCtixRNsZCmVuZHN0cmVhbQplbmRvYmoKCjggMCBvYmoKPDwvTGVuZ3RoIDkyL0ZpbHRlci9GbGF0ZURlY29kZT4+CnN0cmVhbQqJowa1YZHQzACABXXfV2KOMMJD+h+tWMVRW5juErbf5cyyUpIb1+O3AySATxH7X6kjk3+88rKskMhif+biPkA6klvvqB2ups435YOozvHHYBgXzGQG1ujmIZeE3gplbmRzdHJlYW0KZW5kb2JqCgp4cmVmCjAgOQowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwNDIgMDAwMDAgbiAKMDAwMDAwMDEzMiAwMDAwMCBuIAowMDAwMDAwMTg0IDAwMDAwIG4gCjAwMDAwMDAyMjUgMDAwMDAgbiAKMDAwMDAwMDM0NCAwMDAwMCBuIAowMDAwMDAwNDMzIDAwMDAwIG4gCjAwMDAwMDA1NzggMDAwMDAgbiAKMDAwMDAwMDczOSAwMDAwMCBuIAoKdHJhaWxlcgo8PC9TaXplIDkvUm9vdCAxIDAgUi9JRFs8MTM2MTdBNEEyQjM1QzI4MzBFQzM5OTc0QzJCRjVBQzM+PEU5OThENjZCRjU0RjhDMUNDNDMwQzk2M0REQzhCQ0QwPl0vRW5jcnlwdDw8L0ZpbHRlci9TdGFuZGFyZC9SIDMvViAyL0xlbmd0aCAxMjgvUCAtMzkwMC9FbmNyeXB0TWV0YWRhdGEgdHJ1ZS9PPDQ2OTVBQUI5Qjk4QjczODg4OTQ1NDY3REY1NzdBNjY0OTMwRUFFRkVBNjk0OEFBOTIwMDJDMDk5OTI4NUU5QzE+L1U8M0VBMEVFOUM4NEZFMzE0MTk5NzI2QkY0RDdFRkM3QTgyOEJGNEU1RTRFNzU4QTQxNjQwMDRFNTZGRkZBMDEwOD4+Pj4+CnN0YXJ0eHJlZgo4OTkKJSVFT0YK',
  'aes-128':
    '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',
  'aes-256':
    'JVBERi0xLjcKJcK1wrYKJSBXcml0dGVuIGJ5IE11UERGIDEuMjguNwoKMSAwIG9iago8PC9UeXBlL0NhdGFsb2cvUGFnZXMgMiAwIFIvSW5mbzw8L1Byb2R1Y2VyPEMxODg5RkI5NjBDQzZEQTc0MDQwMDk4MDZFQ0E3REExQTdERjkwMDg1QzMyN0VCRjNCQkFBN0I4RTRBRDRCOUE+Pj4+PgplbmRvYmoKCjIgMCBvYmoKPDwvVHlwZS9QYWdlcy9Db3VudCAxL0tpZHNbNCAwIFJdPj4KZW5kb2JqCgozIDAgb2JqCjw8L0ZvbnQ8PC9oZWx2IDUgMCBSPj4+PgplbmRvYmoKCjQgMCBvYmoKPDwvVHlwZS9QYWdlL01lZGlhQm94WzAgMCAzMDAgMjAwXS9Sb3RhdGUgMC9SZXNvdXJjZXMgMyAwIFIvUGFyZW50IDIgMCBSL0NvbnRlbnRzWzYgMCBSIDcgMCBSIDggMCBSXT4+CmVuZG9iagoKNSAwIG9iago8PC9UeXBlL0ZvbnQvU3VidHlwZS9UeXBlMS9CYXNlRm9udC9IZWx2ZXRpY2EvRW5jb2RpbmcvV2luQW5zaUVuY29kaW5nPj4KZW5kb2JqCgo2IDAgb2JqCjw8L0xlbmd0aCA5Ni9GaWx0ZXIvRmxhdGVEZWNvZGU+PgpzdHJlYW0Kolg1m793JHER/OShT9nD3VqsGDDQQB8DLcSQjtFUpZnkCOVOGRyuRBx0PTCj9Sg2pSVlI6RNs45LOwjktDxOuAeqCZLbAmGKGaDPxtFdwwiUn+TtAS6N+e1PyDqS+JB7CmVuZHN0cmVhbQplbmRvYmoKCjcgMCBvYmoKPDwvTGVuZ3RoIDExMi9GaWx0ZXIvRmxhdGVEZWNvZGU+PgpzdHJlYW0K74mR/w7kfamjh/HjR1G6klI76mIYG7FVltQLKRpFQS5X3qkyCsKBzXBfb3JxJsv7e0Diw1m136cjuV2NceW/Itr6cd0yNnrcDWNbtaCYtAmKbkBe6H1P8dS6bCpYCjayardnFo3ROpq5kT+p77NgugplbmRzdHJlYW0KZW5kb2JqCgo4IDAgb2JqCjw8L0xlbmd0aCAxMTIvRmlsdGVyL0ZsYXRlRGVjb2RlPj4Kc3RyZWFtCrqG6kZzfg5ryOwkD3eIYAGZfmWSKgfxVBPwPKgVk5yEHQYAlfP3DO1xm3ne91sZT00hhOUso6Gn8xZh3ONYX7U7vwaC4i4yK98ZKDh7wuJlrE09XfibSsTvypErbAdDBdTinYNbxAzQvU0LaAA4mh8KZW5kc3RyZWFtCmVuZG9iagoKeHJlZgowIDkKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwMDQyIDAwMDAwIG4gCjAwMDAwMDAxNzIgMDAwMDAgbiAKMDAwMDAwMDIyNCAwMDAwMCBuIAowMDAwMDAwMjY1IDAwMDAwIG4gCjAwMDAwMDAzODQgMDAwMDAgbiAKMDAwMDAwMDQ3MyAwMDAwMCBuIAowMDAwMDAwNjM3IDAwMDAwIG4gCjAwMDAwMDA4MTggMDAwMDAgbiAKCnRyYWlsZXIKPDwvU2l6ZSA5L1Jvb3QgMSAwIFIvSURbPDM3QzNBODIwNjlDMzlCQzJCMzMyNzFDMjg0NTFDM0JFPjwwRkYzMjgzMkE0MjE2RkNBRjM1NzgwMDRCRTE0RTQ2MD5dL0VuY3J5cHQ8PC9GaWx0ZXIvU3RhbmRhcmQvUiA2L1YgNS9MZW5ndGggMjU2L1AgLTM5MDAvRW5jcnlwdE1ldGFkYXRhIHRydWUvU3RtRi9TdGRDRi9TdHJGL1N0ZENGL0NGPDwvU3RkQ0Y8PC9BdXRoRXZlbnQvRG9jT3Blbi9DRk0vQUVTVjMvTGVuZ3RoIDMyPj4+Pi9PPEQ5RjhGQ0VEODBEMkFFMkZBMjA1MzZFNTI5QzI5OEY4NUM5MEIwQzcyQjk2MDlCNEQ3OEJCN0Y1OUNBNzFDNjlENTA0ODlFOTBCODk0ODQ4QUExNzkyOTI4OTZFMTA4OD4vVTw4QjVENThFODA4NjJENjNFM0U3MEFFRTQ1Qzk1NUQ0NTA0QzIwQjU0MjhBOEUyMjY3MjJENkMyNUIyMTYyOTI0MzlDQTREOTIwRUZFNzZFODlDOTkwQ0RFRUQ5NDI2Mjk+L09FPDg3ODlFODMzNTAyMkUxNzA0REQ4NEJDNEM4RTA5NjBEQjI5REJDMTI2NEJDMjY3M0ZGMzMyMEY5OEZCRUE5MzU+L1VFPDZGNzZEOTEzRjMxNEI3NTMyNEYzOTE2MzFDMDREOUUyNDNENDhGOEY2QjUzNzlBQzc0MjhFRjdBMjFCRDM0RUQ+L1Blcm1zPEJBMUQzRkFBQkVGQTk2NEMxNUFBMzI5QUI5MzQ2QkVCPj4+Pj4Kc3RhcnR4cmVmCjk5OQolJUVPRgo=',
  'con-clave':
    'JVBERi0xLjcKJcK1wrYKJSBXcml0dGVuIGJ5IE11UERGIDEuMjguNwoKMSAwIG9iago8PC9UeXBlL0NhdGFsb2cvUGFnZXMgMiAwIFIvSW5mbzw8L1Byb2R1Y2VyPDZGNDY1NkY2MTk1OTcwRTU0QUJCQzk4MEFFRjg4MDI2NTBGOTNBRTJBODAwOERCRkYzOTA1NTY1REI3ODFGNzc+Pj4+PgplbmRvYmoKCjIgMCBvYmoKPDwvVHlwZS9QYWdlcy9Db3VudCAxL0tpZHNbNCAwIFJdPj4KZW5kb2JqCgozIDAgb2JqCjw8L0ZvbnQ8PC9oZWx2IDUgMCBSPj4+PgplbmRvYmoKCjQgMCBvYmoKPDwvVHlwZS9QYWdlL01lZGlhQm94WzAgMCAzMDAgMjAwXS9Sb3RhdGUgMC9SZXNvdXJjZXMgMyAwIFIvUGFyZW50IDIgMCBSL0NvbnRlbnRzWzYgMCBSIDcgMCBSIDggMCBSXT4+CmVuZG9iagoKNSAwIG9iago8PC9UeXBlL0ZvbnQvU3VidHlwZS9UeXBlMS9CYXNlRm9udC9IZWx2ZXRpY2EvRW5jb2RpbmcvV2luQW5zaUVuY29kaW5nPj4KZW5kb2JqCgo2IDAgb2JqCjw8L0xlbmd0aCA5Ni9GaWx0ZXIvRmxhdGVEZWNvZGU+PgpzdHJlYW0KlUvFpFxb8MiKS3+R6RXY+x/JEM+TTnQFlCNOORvmaF+l3DhD1Iqvp2ky/jTu28/isR9dcj+eXRCV/z1lwp98QMrRukrSjZTXvDt004fQeoBMOCn55HYE56CoSWXllX3DCmVuZHN0cmVhbQplbmRvYmoKCjcgMCBvYmoKPDwvTGVuZ3RoIDExMi9GaWx0ZXIvRmxhdGVEZWNvZGU+PgpzdHJlYW0KCv8Z1jRMbKGXbEUc+v6oP+cFgAREYWZTqX1FdCXy/hAvnOCK+XwioURqp+62ix4NCU2WHE3M5bRTqzluvWbdl9cn3Ql4Wo2WiwmHFQF+QzvjGHbPdUU7AiWOtGbR1LVZ1AeuuW+VMuwP4Wh5Yu+BWwplbmRzdHJlYW0KZW5kb2JqCgo4IDAgb2JqCjw8L0xlbmd0aCAxMTIvRmlsdGVyL0ZsYXRlRGVjb2RlPj4Kc3RyZWFtCvW2NASjDk4v94Qt4jE9FLQ1YiUVw4Ya28gWu0PmpVvqmxAqC4ZKmbE1BHm96QO2D7ocq8jepvvl+gqJSR/FjwD0yQK95CRCfIZEaVhMCpLij26MJLHjhD/yHvpPVhadmI5I7dS4C1K9wUZHBbLTLVAKZW5kc3RyZWFtCmVuZG9iagoKeHJlZgowIDkKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwMDQyIDAwMDAwIG4gCjAwMDAwMDAxNzIgMDAwMDAgbiAKMDAwMDAwMDIyNCAwMDAwMCBuIAowMDAwMDAwMjY1IDAwMDAwIG4gCjAwMDAwMDAzODQgMDAwMDAgbiAKMDAwMDAwMDQ3MyAwMDAwMCBuIAowMDAwMDAwNjM3IDAwMDAwIG4gCjAwMDAwMDA4MTggMDAwMDAgbiAKCnRyYWlsZXIKPDwvU2l6ZSA5L1Jvb3QgMSAwIFIvSURbPDYwNDZDMzkxQzI4MkMyOUJDM0EwMzFDMjg5NEFDM0IwPjwyNUEzNkVGRTQwNDcxQTYzOEU2ODZGMDQ1QzcxQkRBQz5dL0VuY3J5cHQ8PC9GaWx0ZXIvU3RhbmRhcmQvUiA2L1YgNS9MZW5ndGggMjU2L1AgLTQvRW5jcnlwdE1ldGFkYXRhIHRydWUvU3RtRi9TdGRDRi9TdHJGL1N0ZENGL0NGPDwvU3RkQ0Y8PC9BdXRoRXZlbnQvRG9jT3Blbi9DRk0vQUVTVjMvTGVuZ3RoIDMyPj4+Pi9PPDVDRDE1QTFGQjgyM0VBMTM3NkQ2ODk0NjdCMzI4NjBDNkYzODczN0RBOTg1NjdEM0Y2NjgwMDA0MzQ4OTQzRTZENjlERjUxRDZCNEJFNzA5Qzk3RTE4QzhFMzIzOEFGRD4vVTwzRTI0RTIwNUM1NjY0OEE5RjE5RDEzRDgxM0I2RjVEQzY3NDYxOUY2MUYxQjFCMTZCMjI3N0Y1QTQ1QTNGRDM1NTk0MkMzMTVCQzI0QkFEQTk1MjBCOTFEOTY0MEM2Qzc+L09FPEQ4MjBDRkE4QTFFOUIxRjBDRDZGN0EwRjYyMDZGNEVCRDU3RDRBMkFFMTM2NkMzRDk5RjA0RDE1MTgyNDE4RUE+L1VFPDkzODAxQ0U3MzRDQThBNzQ2N0ExRkYyNUU1NzVGM0NEMTUyOUE0N0ZEN0U3NkRDMkNCQzI0QTAxRTlERjZGQjE+L1Blcm1zPDVBNzY1MERGQjhGQUE1Nzk4NDNGRDM2MTkyNDEyMTJDPj4+Pj4Kc3RhcnR4cmVmCjk5OQolJUVPRgo=',
};
