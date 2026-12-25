import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { cuentas } from '../lib/a-mano.mjs';
import { descuadres } from '../lib/cuadra.mjs';
import { cuantasHoras, noDanEscritas } from '../lib/escritas.mjs';
import { hablarComo } from '../lib/idiomas.mjs';
import { borrarKit, correr, crearKit } from './ayuda.mjs';

const dicen = (t) => noDanEscritas(t).map((x) => `${x.quien}: ${x.dice}`);
const tabla = (t) =>
  descuadres([
    {
      nombre: '',
      filas: t
        .trim()
        .split('\n')
        .map((l) => l.split(',')),
    },
  ]).map((x) => `${x.quien}: ${x.dice}`);

test('de una hora a la otra, como lo escribe la gente', () => {
  for (const [de, a, n] of [
    ['8', '12', 4],
    ['8', '1', 5],
    ['9', '5', 8],
    ['8', '1pm', 5],
    ['1', '4pm', 3],
    ['11', '7am', 8],
    ['12', '4', 4],
    ['8pm', '2', 6],
    ['20:00', '2:00', 6],
    ['8:30', '12', 3.5],
    ['7', '7', 12],
  ])
    assert.equal(cuantasHoras(de, a), n, `${de} a ${a}`);
  assert.equal(cuantasHoras('31', '4'), null);
});

test('las horas de una nota que no dan', () => {
  assert.deepEqual(dicen('Lucinda\nlun 28 dic 8 a 1 = 5\nmié 30 dic 8 a 1:30 = 5.5\nvie 1 ene 8 a 12 = 5\n'), [
    'vie 1 ene: de 8 a 12 son 4 horas, y dice 5',
  ]);
  assert.deepEqual(dicen('viernes de 2pm a 8pm: 7 horas'), ['viernes: de 2pm a 8pm son 6 horas, y dice 7']);
});

test('una multiplicación, una suma y el total de una lista', () => {
  assert.deepEqual(
    dicen('12 almuerzos x $18.000 = $206.000').map((x) => x.replace(/^.*?: /, '')),
    ['12 × 18.000 da 216.000, y dice 206.000'],
  );
  assert.deepEqual(dicen('Lo que me deben\n640.000 + 280.000 + 360.000 = 1.300.000'), [
    'Lo que me deben: 640.000 + 280.000 + 360.000 da 1.280.000, y dice 1.300.000',
  ]);
  assert.deepEqual(dicen('Notaría: $640.000\nTaller: $280.000\nOtún: $360.000\n\nTotal: $1.300.000'), [
    'Total: dice 1.300.000, y lo de arriba suma 1.280.000',
  ]);
});

test('ante la duda, callado', () => {
  for (const t of [
    '3 x 15 = 45.000',
    '3 x 20 min = 1 hora',
    '7 x 4.3 = 30',
    'aprox. 3 x 15.000 = 50.000',
    'dos frascos 2 x 30 ml = $79.800',
    '15 % de 200 x 26 = 780',
    'tubo 4x4x1,20 = 6',
    'compré 4 a 6 = 24',
    'lunes 8am-5pm = 8 h',
    'sábado 9am a 6pm (1 h de almuerzo)',
    'Clase de 7:00 a 10:00 a. m., presencial',
    '563 − 37 + 39 = 565',
    'de 11,0 → 3,6 s',
    '10-12-26, 09:14 - Neli: hola',
    'Almuerzos 500.000\nPasabocas 118.000\nAbono 200.000\nTotal 418.000',
    'Mesa 100.00\nSilla 50.00\nSubtotal 150.00\nTax 10.50\nTotal 160.50',
    'Lámina 396.000\nAcero 1.209.600\nMateriales 1.605.600\nMano de obra 172.800\nSubtotal 1.778.400',
    'Total 50.000\nahorro 30.000',
  ])
    assert.deepEqual(dicen(t), [], t);
});

test('en una tabla, «8-12» en una sola casilla o la hora sin los dos puntos', () => {
  assert.deepEqual(tabla('dia,turno,horas\nlunes,8 a 1,5\nmiércoles,8 a 2,6\nviernes,8 a 12,5'), [
    'viernes: de 8 a 12 son 4 horas, y «horas» dice 5',
  ]);
  assert.deepEqual(tabla('quien,entra,sale,horas\nAna,8,12,4\nLuz,8,1,5\nSara,9,12,3\nPaz,8,2,6\nEva,8,12,5'), [
    'Eva: de 8 a 12 son 4 horas, y «horas» dice 5',
  ]);
  assert.deepEqual(
    tabla('dia,turno,horas\nlunes,8-5,8\nmartes,8-5,8\nmiércoles,8-5,8\njueves,8-12,4\nviernes,8-1,5'),
    [],
    'la hora del almuerzo',
  );
  assert.deepEqual(tabla('mesa,turno,personas\n1,8-12,4\n2,8-1,2\n3,9-12,6'), [], 'personas no son horas');
});

test('sale en su página, al leer la nota y con «cuadra», y si así está bien no se repite', () => {
  const raiz = crearKit();
  try {
    fs.mkdirSync(path.join(raiz, 'bandeja'), { recursive: true });
    fs.writeFileSync(
      path.join(raiz, 'bandeja', 'horas lucinda.txt'),
      'lun 28 dic 8 a 1 = 5\nmié 30 dic 8 a 1:30 = 5.5\nvie 1 ene 8 a 12 = 5\n',
      'utf8',
    );
    assert.deepEqual(
      cuentas(raiz).map((x) => [x.quien, x.dice]),
      [['vie 1 ene', 'de 8 a 12 son 4 horas, y dice 5']],
    );
    assert.match(
      correr('bandeja.mjs', { raiz, argumentos: ['leer', 'horas lucinda'] }).salida,
      /Ojo, no cuadra:\n- vie 1 ene: de 8 a 12 son 4 horas, y dice 5/,
    );
    assert.match(
      correr('bandeja.mjs', { raiz, argumentos: ['cuadra', 'horas lucinda'] }).salida,
      /Revisé las cuentas escritas\.\n- vie 1 ene/,
    );
    assert.match(
      correr('bandeja.mjs', { raiz, argumentos: ['cuadra', '--bien', 'vie 1 ene'] }).salida,
      /no se le vuelve a decir/,
    );
    assert.deepEqual(cuentas(raiz), []);
  } finally {
    borrarKit(raiz);
  }
});

test('en inglés', () => {
  hablarComo(true);
  try {
    assert.deepEqual(dicen('Mon 8 to 1 = 5\nFri 8 to 12 = 5'), ['Fri: 8 to 12 is 4 hours, and it says 5']);
  } finally {
    hablarComo(false);
  }
});
