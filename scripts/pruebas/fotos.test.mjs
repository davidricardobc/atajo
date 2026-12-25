// Lo que sale de un celular y de un escáner: fotos que Claude no ve así como vienen, y archivos que no dicen qué son.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { borrarKit, carpetaTemporal, correr, crearKit } from './ayuda.mjs';
import { buscarEnTodo } from '../lib/buscar.mjs';
import { aDocx } from '../lib/docx.mjs';
import { leerDocumento } from '../lib/documento.mjs';
import { paraVer, queImagen, seVeAsi } from '../lib/foto.mjs';
import { leerDoc } from '../lib/leer-doc.mjs';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const HEIC = Buffer.concat([
  Buffer.from('0000001866747970', 'hex'),
  Buffer.from('heic'),
  Buffer.alloc(4),
  Buffer.from('mif1heic'),
  Buffer.alloc(600, 7),
]);
/** Una foto de 40 por 30, como la guarda un escáner viejo. */
function bmp(w = 40, h = 30) {
  const fila = Math.ceil((w * 3) / 4) * 4;
  const b = Buffer.alloc(54 + fila * h, 200);
  b.fill(0, 0, 54);
  b.write('BM');
  b.writeUInt32LE(b.length, 2);
  b.writeUInt32LE(54, 10);
  b.writeUInt32LE(40, 14);
  b.writeInt32LE(w, 18);
  b.writeInt32LE(h, 22);
  b.writeUInt16LE(1, 26);
  b.writeUInt16LE(24, 28);
  return b;
}
const conCarpeta = (t) => {
  const casa = carpetaTemporal();
  t.after(() => borrarKit(casa));
  return (nombre, datos) => {
    const r = path.join(casa, nombre);
    fs.writeFileSync(r, datos);
    return r;
  };
};

test('qué imagen es de verdad, diga lo que diga su nombre', (t) => {
  const poner = conCarpeta(t);
  assert.deepEqual(
    [
      PNG,
      HEIC,
      bmp(),
      Buffer.from('ffd8ffe000104a464946', 'hex'),
      Buffer.from('49492a0008000000', 'hex'),
      Buffer.from('hola, soy un texto'),
    ].map((d, i) => queImagen(poner(`${i}.jpg`, d))),
    ['.png', '.heic', '.bmp', '.jpg', '.tif', ''],
  );
  assert.equal(seVeAsi(poner('a.png', PNG)), true);
  assert.equal(seVeAsi(poner('a.jpg', PNG)), false, 'con ese nombre, Read no la abre');
  assert.equal(seVeAsi(poner('IMG_1.jpg', HEIC)), false);
  assert.equal(seVeAsi(poner('nota.txt', 'hola')), false);
});

test('una con el nombre cambiado queda con el suyo, y la original no se toca', (t) => {
  const poner = conCarpeta(t);
  const foto = poner('pantallazo.jpg', PNG);
  const en = path.join(path.dirname(foto), 'copias');
  const [copia] = paraVer(foto, en);
  assert.equal(path.basename(copia), '01.png');
  assert.ok(fs.readFileSync(copia).equals(PNG) && fs.readFileSync(foto).equals(PNG));
  assert.throws(() => paraVer(poner('rota.jpg', 'no soy una foto'), en), /llegó dañada/);
});

test('Windows pasa a JPG lo que Claude no ve', { skip: process.platform !== 'win32' }, (t) => {
  const poner = conCarpeta(t);
  const foto = poner('escáner.bmp', bmp());
  const [copia, ...mas] = paraVer(foto, path.join(path.dirname(foto), 'copias'));
  assert.equal(mas.length, 0);
  assert.equal(queImagen(copia), '.jpg');
  assert.deepEqual(fs.readdirSync(path.dirname(copia)), ['01.jpg']);
});

test('la de un iPhone que no se puede abrir dice cómo mandarla para que sí', (t) => {
  const raiz = crearKit();
  t.after(() => borrarKit(raiz));
  fs.mkdirSync(path.join(raiz, 'bandeja'), { recursive: true });
  fs.writeFileSync(path.join(raiz, 'bandeja', 'IMG_2041.HEIC'), HEIC);
  const lee = correr('bandeja.mjs', { raiz, argumentos: ['leer', 'IMG_2041'] });
  assert.equal(lee.codigo, 1);
  assert.match(lee.error, /WhatsApp.*Formatos, «El más compatible»/s);
  assert.match(
    correr('sesion-inicio.mjs', { raiz, argumentos: ['--archivos'], entrada: {} }).salida,
    /IMG_2041\.HEIC · foto: ábrela con `leer`/,
  );
});

test('un archivo que no dice qué es se lee por lo que trae adentro', (t) => {
  const raiz = crearKit();
  t.after(() => borrarKit(raiz));
  const poner = (nombre, datos) => {
    const r = path.join(raiz, 'bandeja', nombre);
    fs.mkdirSync(path.dirname(r), { recursive: true });
    fs.writeFileSync(r, datos);
    return r;
  };
  const lee = (nombre) => correr('bandeja.mjs', { raiz, argumentos: ['leer', nombre] });
  poner('DOC-20261224-WA0009', aDocx(leerDocumento('# Circular\n\nEl lunes 11 empiezan las clases.')));
  assert.match(lee('WA0009').salida, /El lunes 11 empiezan las clases/);
  poner('precios.log', 'corte 20.000\ntinte 80.000\n');
  assert.match(lee('precios').salida, /tinte 80\.000/);
  poner('DOC-20261224-WA0003', '%PDF-1.4\n%%EOF');
  assert.match(lee('WA0003').salida, /Ábrelo con Read: \.atajo\/fotos\/doc-20261224-wa0003\/01\.pdf/);
  poner('IMG-20261224-WA0050', PNG);
  assert.match(lee('WA0050').salida, /Ábrelo con Read: .*\/01\.png/);
  poner(
    'gente.vcf',
    'BEGIN:VCARD\r\nFN:Camila Rojas\r\nTEL;TYPE=CELL:+57 300 555 0101\r\nEND:VCARD\r\nBEGIN:VCARD\r\nFN:Luis\r\nEMAIL:luis@example.com\r\nPHOTO;ENCODING=b:AAAA\r\nEND:VCARD\r\n',
  );
  assert.match(lee('gente').salida, /2 contactos\..*Camila Rojas · \+57 300 555 0101\nLuis · luis@example\.com\n/s);
});

test('de lo que no se abre, siempre sale qué hacer', (t) => {
  const poner = conCarpeta(t);
  const NADA = Buffer.from('00010203fffe0000', 'hex');
  for (const [nombre, datos, dice] of [
    ['casa.dwg', NADA, /plano de AutoCAD.*PDF/],
    ['casa.dxf', '  0\nSECTION\n', /plano de AutoCAD/],
    ['base.accdb', NADA, /Access.*Exportar, Excel/],
    ['logo.psd', NADA, /Photoshop.*JPG/],
    ['raro.xyz', NADA, /no sé leer archivos "\.xyz"\. Que la persona lo abra y lo guarde como PDF/],
    ['sin nombre', NADA, /sin extensión/],
    ['factura.crdownload', '%PDF-1.4', /no terminó de bajar/],
  ])
    assert.throws(() => leerDoc(poner(nombre, datos)), dice, nombre);
});

test('quinientas fotos del celular no tapan los documentos al buscar, y una foto se encuentra por su nombre', (t) => {
  const raiz = crearKit();
  t.after(() => borrarKit(raiz));
  const poner = (nombre, datos, cuando) => {
    const r = path.join(raiz, 'bandeja', nombre);
    fs.mkdirSync(path.dirname(r), { recursive: true });
    fs.writeFileSync(r, datos);
    fs.utimesSync(r, cuando, cuando);
  };
  poner('precios.csv', 'servicio,precio\nbarniz,85000\n', new Date(2026, 10, 1));
  for (let i = 0; i < 500; i++) poner(`celular/IMG_${1000 + i}.HEIC`, 'x', new Date(2026, 11, 20));
  poner('celular/mesa de la señora Pilar.HEIC', 'x', new Date(2026, 11, 21));
  assert.deepEqual(
    buscarEnTodo(raiz, 'barniz').hallados.map((x) => x.rel),
    ['bandeja/precios.csv'],
  );
  assert.deepEqual(
    buscarEnTodo(raiz, 'mesa pilar').hallados.map((x) => x.rel),
    ['bandeja/celular/mesa de la señora Pilar.HEIC'],
  );
});
