// Pruebas de que las cifras, las fechas y el papel salen como se usan donde vive la persona.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { borrarKit, correr, crearKit } from './ayuda.mjs';
import { citasDe } from '../lib/citas.mjs';
import { fechaDe } from '../lib/fechas.mjs';
import { hablarComo } from '../lib/idiomas.mjs';
import { dias } from '../lib/plazos.mjs';
import { hojaDeAqui, region } from '../lib/region.mjs';

const en = (zona, ingles, hacer) => {
  const era = process.env.TZ;
  process.env.TZ = zona;
  hablarComo(ingles);
  try {
    return hacer();
  } finally {
    if (era === undefined) delete process.env.TZ;
    else process.env.TZ = era;
    hablarComo(false);
  }
};

test('cada zona dice su país; de un lugar desconocido o con otro idioma, Colombia o Estados Unidos', () => {
  for (const [zona, es, en, hoja] of [
    ['America/Bogota', 'es-CO', 'en-US', 'carta'],
    ['America/Mexico_City', 'es-MX', 'en-US', 'carta'],
    ['America/Bahia_Banderas', 'es-MX', 'en-US', 'carta'],
    ['America/Argentina/Cordoba', 'es-AR', 'en-US', 'a4'],
    ['America/Lima', 'es-PE', 'en-US', 'a4'],
    ['Europe/Madrid', 'es-ES', 'en-US', 'a4'],
    ['America/New_York', 'es-US', 'en-US', 'carta'],
    ['America/Toronto', 'es-CO', 'en-CA', 'carta'],
    ['Europe/London', 'es-CO', 'en-GB', 'a4'],
    ['Australia/Perth', 'es-CO', 'en-AU', 'a4'],
    ['Pacific/Honolulu', 'es-US', 'en-US', 'carta'],
    ['UTC', 'es-CO', 'en-US', 'a4'],
    ['', 'es-CO', 'en-US', 'a4'],
    ['Africa/Nairobi', 'es-CO', 'en-GB', 'a4'],
    ['Africa/Lagos', 'es-CO', 'en-GB', 'a4'],
    ['Asia/Calcutta', 'es-CO', 'en-IN', 'a4'],
    ['Asia/Singapore', 'es-CO', 'en-GB', 'a4'],
    ['America/Jamaica', 'es-CO', 'en-GB', 'carta'],
    ['America/Costa_Rica', 'es-CO', 'en-US', 'carta'],
    ['America/Asuncion', 'es-PY', 'en-US', 'a4'],
  ])
    assert.deepEqual([region('es', zona), region('en', zona), hojaDeAqui(zona)], [es, en, hoja], zona);
});

test('en México los miles van con coma, y 2,125 son dos mil sin tener que preguntar; en Colombia van con punto', () => {
  const raiz = crearKit();
  try {
    fs.mkdirSync(path.join(raiz, 'bandeja'), { recursive: true });
    fs.writeFileSync(path.join(raiz, 'bandeja', 'ventas.csv'), 'cliente;valor\nAna;2,125\nLuis;10,300\n');
    const cuenta = (zona) =>
      correr('bandeja.mjs', { raiz, argumentos: ['cuenta', 'ventas.csv', '--suma', 'valor'], entorno: { TZ: zona } });
    const [mx, co] = [cuenta('America/Mexico_City'), cuenta('America/Bogota')];
    assert.equal(mx.codigo, 0, mx.error);
    assert.match(mx.salida, /12,425/);
    assert.doesNotMatch(mx.salida, /no es claro/);
    assert.match(co.salida, /12\.425/);
  } finally {
    borrarKit(raiz);
  }
});

test('los días hábiles los cuenta un programa: con los festivos de Colombia, o con los que le digan en otro país', () => {
  const HOY = new Date(2026, 11, 23, 9);
  const cuenta = (fechas, opciones) => dias(fechas, opciones, HOY);
  en('America/Bogota', false, () => {
    const vacaciones = cuenta(['2026-12-24'], { habiles: '10' });
    assert.match(vacaciones, /unas vacaciones\): hasta el viernes 8 de enero, y se vuelve el martes 12 de enero/);
    assert.match(vacaciones, /desde el siguiente \(un plazo, una respuesta\): el martes 12 de enero/);
    assert.match(
      vacaciones,
      /No cuentan sábados ni domingos, ni el viernes 25 de diciembre \(Navidad\), ni el viernes 1 de enero \(Año Nuevo\), ni el lunes 11 de enero \(Reyes Magos\)\./,
    );
    assert.match(
      cuenta(['2027-01-05', '2027-01-19']),
      /14 días corridos y 9 hábiles\. Contando también el primero, 15 y 10\./,
    );
    assert.match(
      cuenta(['2027-01-29'], { habiles: '-10' }),
      /^10 días hábiles antes del viernes 29 de enero de 2027: el viernes 15 de enero de 2027\./,
    );
    assert.match(
      cuenta(['2027-01-09'], { habiles: '3' }),
      /^3 días hábiles después del sábado 9 de enero de 2027: el jueves 14 de enero\. Se vuelve el viernes 15/,
    );
    assert.match(
      cuenta(['2027-01-05'], { habiles: '10', sabados: true }),
      /hasta el sábado 16 de enero, y se vuelve el lunes 18 .*\n.*\nNo cuentan los domingos, ni el lunes 11/,
    );
    assert.match(
      cuenta(['hoy'], { habiles: '1' }),
      /^1 día hábil desde el miércoles 23 de diciembre de 2026:\n- .* hasta el miércoles 23 de diciembre, y se vuelve el jueves 24/,
    );
    assert.throws(() => cuenta(['2027-02-30'], { habiles: '3' }), /una fecha va así: 2027-01-12, no "2027-02-30"/);
    assert.throws(() => cuenta(['2027-01-05'], { habiles: 'cinco' }), /es un número/);
    assert.throws(() => cuenta(['2027-01-05']), /va así: dias/);
  });
  en('Europe/London', true, () => {
    const solo = cuenta(['2026-12-24'], { habiles: '3' });
    assert.match(solo, /^3 working days from Thursday 24 December 2026:/);
    assert.match(solo, /Heads up: I don't know the holidays there/);
    const dichos = cuenta(['2026-12-24'], { habiles: '3', festivos: '2026-12-25, 2026-12-28, 2027-01-01' });
    assert.match(
      dichos,
      /back on Thursday 31 December\n- .*: Thursday 31 December\nSaturdays and Sundays don't count, and neither do Friday 25 December or Monday 28 December\.$/,
    );
  });
});

test('«1/8/2027» es el 8 de enero en Nueva York y el 1 de agosto en Londres y en Bogotá, en lo que ella escribe y en sus archivos', () => {
  const dia = (texto) => fechaDe(texto, new Date(2027, 0, 5, 9)).dia;
  const deSuNota = (texto) =>
    citasDe(
      [{ rel: 'bandeja/notes.txt', ext: '.txt', ruta: '', texto, escrito: +new Date(2027, 0, 2) }],
      new Date(2027, 0, 8, 8),
    ).map((x) => x.texto);
  const NOTA = 'Kitchen notes\n\nDentist 01/08/2027 3pm\n';
  en('America/New_York', true, () => {
    assert.deepEqual(
      [dia('Dentist 01/08/2027 3pm'), dia('pay the plumber on 1/8'), dia('Dentist 13/01/2027')],
      ['2027-01-08', '2027-01-08', '2027-01-13'],
    );
    assert.equal(deSuNota(NOTA).length, 1);
    assert.equal(
      deSuNota(`${NOTA}Paid 25/12/2026\n`).length,
      0,
      'otra fecha del mismo archivo dice que ella pone primero el día',
    );
  });
  en('Europe/London', true, () => {
    assert.deepEqual(
      [dia('Dentist 01/08/2027 3pm'), dia('pay the plumber on 8/1'), dia('party on 12/24')],
      ['2027-08-01', '2027-01-08', '2027-12-24'],
    );
    assert.equal(deSuNota(NOTA).length, 0);
    assert.equal(deSuNota(`${NOTA}Paid 12/25/2026\n`).length, 1);
  });
  en('America/Bogota', false, () =>
    assert.deepEqual([dia('Odontólogo 08/01/2027 3 pm'), dia('pagar el 8/1')], ['2027-01-08', '2027-01-08']),
  );
});
