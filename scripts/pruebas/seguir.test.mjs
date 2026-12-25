// Volver a preguntar si no contestan: node --test scripts/pruebas/seguir.test.mjs

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { comoSaludar } from '../lib/contactos.mjs';
import { hablarComo } from '../lib/idiomas.mjs';
import { otroMensaje, paraPreguntar } from '../lib/seguir.mjs';

const el = (dia) => new Date(`${dia}T09:00`);

test('se saluda por el nombre, y a un negocio o a "mi jefe" sin inventarle uno', () => {
  for (const [quien, saludo] of [
    ['Ana', 'Ana'],
    ['Ana Torres', 'Ana'],
    ['Don Luis Pérez', 'don Luis'],
    ['Señora Gladys', 'señora Gladys'],
    ['Dr. Gómez', 'Dr. Gómez'],
    ['Mr. Smith', 'Mr. Smith'],
    ['Panadería El Trigal', ''],
    ['Hotel Estelar', ''],
    ['mi jefe', ''],
    ['El papá de Juan', ''],
    ['300 123 4567', ''],
    ['', ''],
  ])
    assert.equal(comoSaludar(quien), saludo, quien);
});

test('lo que queda en la lista se lee como lo diría la persona, y de ahí sale el segundo mensaje', () => {
  hablarComo(false);
  const { linea, nota } = paraPreguntar(
    { a: 'el papá de Juan', orden: 'correo', texto: 'Cotización' },
    'sábado 26 de diciembre',
    '2026-12-23',
  );
  assert.deepEqual(
    [linea, nota],
    ['Preguntarle al papá de Juan si vio mi correo, el sábado 26 de diciembre', 'Enviado el 2026-12-23: Cotización'],
  );
  assert.deepEqual(otroMensaje(linea, [`   - ${nota}`], el('2026-12-26')), {
    a: 'papá de Juan',
    orden: 'correo',
    asunto: 'Cotización',
    texto: 'Hola:\n\nPaso a preguntar por el correo del miércoles. ¿Hay alguna novedad?\n\nQuedo pendiente.',
  });
  const cuando = (dia) =>
    /el mensaje (.+?)\./.exec(
      otroMensaje('Preguntarle a Ana si vio mi mensaje', ['- Enviado el 2026-12-23: Precios'], el(dia)).texto,
    )[1];
  assert.deepEqual(['2026-12-23', '2026-12-24', '2026-12-29', '2026-12-30', '2027-01-20'].map(cuando), [
    'de hoy',
    'de ayer',
    'del miércoles',
    'de hace una semana',
    'de hace unos días',
  ]);
  hablarComo(true);
  const mail = paraPreguntar({ a: 'Megan', orden: 'whatsapp', texto: 'Quote' }, 'Saturday, December 26', '2026-12-23');
  assert.equal(mail.linea, 'Check in with Megan about my message, Saturday, December 26');
  assert.equal(
    otroMensaje(mail.linea, [mail.nota], el('2026-12-26')).texto,
    'Hi Megan! Just checking in about my message from Wednesday. Any news? Happy to answer any questions.',
  );
  hablarComo(false);
});

test('también si lo escribió ella; y lo que no es para volver a preguntar, no', () => {
  assert.equal(
    otroMensaje('Preguntarle a don Luis por la factura, el viernes').texto,
    '¡Hola, don Luis! Paso a preguntar por la factura. ¿Hay alguna novedad? Quedo pendiente.',
  );
  assert.equal(
    otroMensaje('Ask Megan about the invoice on Friday').texto,
    'Hi Megan! Just checking in about the invoice. Any news? Happy to answer any questions.',
  );
  assert.match(otroMensaje('Preguntarle a Gladys si vio mi mensaje').texto, /por el mensaje que mandé\./);
  for (const no of [
    'Llamar a Ana',
    'Preguntarle a Ana si viene el sábado',
    'Preguntarle a Ana por WhatsApp si viene',
    'Preguntarle a Ana por qué no vino',
    'Ask Megan to dinner',
  ])
    assert.equal(otroMensaje(no), null, no);
});
