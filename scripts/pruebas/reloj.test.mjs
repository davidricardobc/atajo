// Pruebas del reloj que corta a un archivo que no termina de abrir. Correr con: node --test "scripts/pruebas/reloj.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conReloj, conRelojO } from '../lib/reloj.mjs';
import { citasDe } from '../lib/citas.mjs';

const sinFin = () => {
  for (;;);
};

test('corta lo que no termina, y lo demás sigue como si nada', () => {
  assert.equal(
    conReloj(1000, () => 7),
    7,
  );
  const antes = performance.now();
  assert.throws(
    () => conReloj(150, sinFin),
    (e) => e.pegado === true && /no termina de abrir|never finishes opening/.test(e.message),
  );
  assert.ok(performance.now() - antes < 1500);
  assert.throws(
    () => conReloj(150, () => /^(?:"[^"]*"|\\.|[^[\]])*\[h\]/.test('"\\""'.repeat(80))),
    (e) => e.pegado,
  ); // una búsqueda que se enreda, también
  assert.throws(
    () =>
      conReloj(1000, () => {
        throw new Error('el suyo');
      }),
    /el suyo/,
  );
  assert.equal(conRelojO(150, 'nada', sinFin), 'nada');
  assert.equal(
    conReloj(3000, () => `${conRelojO(150, 'adentro', sinFin)} y sigue`),
    'adentro y sigue',
  ); // uno dentro de otro
});

test('la agenda: el archivo que se pega no se lleva las citas de los otros', () => {
  const hoy = new Date(2027, 0, 12, 9);
  const bueno = {
    rel: 'bandeja/notas.txt',
    ext: '.txt',
    ruta: 'notas.txt',
    escrito: new Date(2027, 0, 10).getTime(),
    texto: '- 12 de enero, 3 p. m.: cita con la contadora',
  };
  const malo = {
    ...bueno,
    rel: 'bandeja/malo.xlsx',
    ext: '.xlsx',
    ruta: 'malo.xlsx',
    get hojas() {
      return sinFin();
    },
  };
  assert.deepEqual(
    citasDe([malo, bueno], hoy).map((x) => [x.de, x.hora]),
    [['notas.txt', '15:00']],
  );
});
