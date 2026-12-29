// Pruebas de las fechas dichas con palabras, de lo que vence y de lo que se anota sin abrir la conversación.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { crearKit, borrarKit, correr } from './ayuda.mjs';
import { sinPuntoFinal } from '../lib/comun.mjs';
import { diaDe, fechaDe, festivo, fijarDia, sinIso, sinElDia } from '../lib/fechas.mjs';
import { notaSuelta } from '../lib/nota-suelta.mjs';
import { armarSaludo } from '../lib/saludo.mjs';
import { leerListas, loQueVence } from '../lib/semana.mjs';
import { armarInicio } from '../lib/inicio.mjs';

const MIERCOLES = new Date(2026, 11, 23, 10, 20);

test('propone la fecha que dice el pendiente, y si no dice ninguna, mañana a las nueve', () => {
  for (const [texto, dia, hora] of [
    ['Entregar 60 empanadas y dos tortas, el sábado a las 8', '2026-12-26', '08:00'],
    ['Pagarle la harina, el martes', '2026-12-29', '09:00'],
    ['Cita, el viernes 8 a las 3', '2027-01-08', '15:00'],
    ['Entregar el 26 de diciembre a las 4:30 p. m.', '2026-12-26', '16:30'],
    ['Pagar el 5 de enero', '2027-01-05', '09:00'],
    ['Reunión mañana a las 10:15', '2026-12-24', '10:15'],
    ['Llamar pasado mañana en la mañana', '2026-12-25', '09:00'],
    ['Llamarla hoy a las 6 de la tarde', '2026-12-23', '18:00'],
    ['Ir al banco el 30', '2026-12-30', '09:00'],
    ['Clase de la mañana', '2026-12-24', '09:00'],
    ['Subir 12 fotos', '2026-12-24', '09:00'],
    ['Call the bank on Friday at 3pm', '2026-12-25', '15:00'],
    ['Send the quote on January 5', '2027-01-05', '09:00'],
    ['Dinner tomorrow at 19:30', '2026-12-24', '19:30'],
    ['Algo hoy', '2026-12-23', '11:00'],
    ['Pagar el 31 de febrero', '2026-12-24', '09:00'],
    ['Entregar los planos, el miércoles', '2026-12-30', '09:00'],
    ['Finish it by Wednesday', '2026-12-30', '09:00'],
    ['Entregar hoy, miércoles', '2026-12-23', '11:00'],
    ['Pagar el 5 de enero de 2028', '2028-01-05', '09:00'],
    ['Pay it on January 5, 2028', '2028-01-05', '09:00'],
    ['Ship it Wed, Dec 30 at 3pm', '2026-12-30', '15:00'],
    ['Llamar a Ana a las 3', '2026-12-23', '15:00'],
    ['Llamar a Ana a las 9', '2026-12-24', '09:00'],
    ['Llamar a Ana en media hora', '2026-12-23', '10:50'],
    ['Sacar el pan en 40 minutos', '2026-12-23', '11:00'],
    ['Call him in two hours', '2026-12-23', '12:20'],
    ['Cenar esta noche a las 8', '2026-12-23', '20:00'],
    ['Reunión mañana por la noche a las 8 y media', '2026-12-24', '20:30'],
    ['Dinner Friday night at 8', '2026-12-25', '20:00'],
    ['Almorzar hoy al mediodía', '2026-12-23', '12:00'],
    ['Domicilio con entrega en 2 horas', '2026-12-24', '09:00'],
    ['Plantilla que salga en cinco minutos', '2026-12-24', '09:00'],
    ['Decirle a Ana que salga en cinco minutos', '2026-12-23', '10:25'],
    ['Make it so the page loads in three minutes', '2026-12-24', '09:00'],
    ['Cobrar de hoy en ocho', '2026-12-30', '09:00'],
    ['Cobrar del viernes en ocho días', '2027-01-01', '09:00'],
    ['Pay rent on 12/31', '2026-12-31', '09:00'],
    ['Send it by 1/15/2027', '2027-01-15', '09:00'],
    ['Ship it on 31/12', '2026-12-31', '09:00'],
    ['Cut it by 1/2 inch', '2026-12-24', '09:00'],
    ['Pagar el 5/02', '2027-02-05', '09:00'],
    ['Ver a Luis el viernes de la otra semana', '2027-01-01', '09:00'],
    ['Call him next Friday', '2027-01-01', '09:00'],
    ['Llamarla en ocho días', '2026-12-30', '09:00'],
    ['Pagar en 3 días', '2026-12-26', '09:00'],
    ['Ir al mar 3 días', '2026-12-24', '09:00'],
  ])
    assert.deepEqual([fechaDe(texto, MIERCOLES).dia, fechaDe(texto, MIERCOLES).hora], [dia, hora], texto);
  assert.deepEqual([fechaDe('Subir 12 fotos', MIERCOLES).dicho, fechaDe('el martes', MIERCOLES).dicho], [false, true]);
});

test('«el primer viernes de febrero» y «el último jueves del mes» se cuentan en su mes, no desde hoy', () => {
  for (const [dice, dia, queda] of [
    ['Reunión el primer viernes de febrero', '2027-02-05', 'Reunión el viernes 5 de febrero'],
    ['Junta el segundo lunes de enero a las 3', '2027-01-11', 'Junta el lunes 11 de enero a las 3'],
    ['Pagar el arriendo el último miércoles del mes', '2026-12-30', 'Pagar el arriendo el miércoles 30'],
    ['Cita el primer martes del mes que viene', '2027-01-05', 'Cita el martes 5 de enero'],
    [
      'El acta de la reunión del primer viernes de febrero',
      '2027-02-05',
      'El acta de la reunión del viernes 5 de febrero',
    ],
    ['Board meeting on the first Monday of February', '2027-02-01', 'Board meeting on Monday, Feb 1'],
    ['Book club, last Thursday of the month', '2026-12-31', 'Book club, Thursday, Dec 31'],
    ['Rent review the third Friday of March 2027', '2027-03-19', 'Rent review Friday, Mar 19'],
    ['Junta el segundo viernes de cada mes', '2027-01-08', 'Junta el segundo viernes de cada mes'],
    ['Inventario cada primer lunes', '2027-01-04', 'Inventario cada primer lunes'],
    ['Bins out every last Friday', '2026-12-25', 'Bins out every last Friday'],
    ['El viernes, la primera reunión', '2026-12-25', 'El viernes 25, la primera reunión'],
  ]) {
    assert.equal(fechaDe(dice, MIERCOLES).dia, dia, dice);
    assert.equal(fijarDia(dice, MIERCOLES), queda);
    assert.equal(fijarDia(queda, MIERCOLES), queda, 'guardarlo dos veces no lo cambia');
  }
  assert.equal(
    sinElDia('Reunión el primer viernes de febrero'),
    'Reunión el primer viernes de febrero',
    'no se queda en «reunión el primer»',
  );
});

test('"mañana" y "el martes" se guardan con su día; lo que no es una fecha queda igual', () => {
  for (const [dice, queda] of [
    ['Llevar el Excel a la contadora mañana a las 8', 'Llevar el Excel a la contadora el jueves 24 a las 8'],
    ['Mañana a las 8 llevar el Excel', 'El jueves 24 a las 8 llevar el Excel'],
    ['Llamar pasado mañana en la mañana', 'Llamar el viernes 25 en la mañana'],
    ['Cobrar antes de mañana', 'Cobrar antes del jueves 24'],
    ['Entregar hoy mismo', 'Entregar el miércoles 23'],
    ['Entregar hoy miércoles 23', 'Entregar el miércoles 23'],
    ['Ir mañana, jueves', 'Ir el jueves 24'],
    ['Pagar mañana jueves 24 de diciembre', 'Pagar el jueves 24 de diciembre'],
    ['Call the printer tomorrow at 3', 'Call the printer Thursday, Dec 24 at 3'],
    ['Send it today, Wednesday Dec 23', 'Send it Wednesday Dec 23'],
    ['Ship the day after tomorrow', 'Ship Friday, Dec 25'],
    ['We need the report by Wednesday', 'We need the report by Wednesday, Dec 30'],
    ['Ir el martes y el jueves', 'Ir el martes 29 y el jueves 24'],
    ['Tuesday and Thursday off', 'Tuesday, Dec 29 and Thursday, Dec 24 off'],
    ['Comprar el regalo, el martes', 'Comprar el regalo, el martes 29'],
    ['Entregar los planos, el miércoles', 'Entregar los planos, el miércoles 30'],
    ['Audiencia, martes 9 a. m.', 'Audiencia, martes 29, 9 a. m.'],
    ['Entregar dos tortas, el sábado a las 8', 'Entregar dos tortas, el sábado 26 a las 8'],
    ['Llamar a Ana en media hora', 'Llamar a Ana el miércoles 23 a las 10:50 a. m.'],
    ['En 3 horas sacar la torta', 'El miércoles 23 a la 1:20 p. m. sacar la torta'],
    ['Call Ana in an hour', 'Call Ana Wednesday, Dec 23 at 11:20 am'],
    ['Cobrar de hoy en ocho', 'Cobrar el miércoles 30'],
    ['Vernos del viernes en quince', 'Vernos el viernes 8 de enero'],
    ['Ver a Luis el viernes de la otra semana', 'Ver a Luis el viernes 1 de enero'],
    ['Lo que le llevaré el lunes a Ana', 'Lo que le llevaré el lunes 28 a Ana'],
    ['Llamar a Ana en ocho días', 'Llamar a Ana el miércoles 30'],
    ['En 3 días llamar a Ana', 'El sábado 26 llamar a Ana'],
    ['Entrega: viernes', 'Entrega: viernes 25'],
    ...[
      'Descanso: miércoles',
      'Cierra: lunes',
      'Mi día libre: martes',
      'Day off: Wednesday',
      'Closed: Monday',
      'Clase de la mañana',
      'Cada mañana regar',
      'Ir mañana viernes',
      "Today's orders",
      'Comprar el regalo, el martes 29',
      'Llamar el lunes 2026-12-28',
      'Entregar el jueves, 24 de diciembre',
      'Clase los lunes',
      'Atender de lunes a viernes',
      'Regar cada viernes',
      'Norma, lunes, miércoles y viernes a las 9',
      'Natación martes y jueves',
      'Lucinda comes Mon, Wed, Fri',
      'Comprar para el Viernes Santo',
      'Campaña de Black Friday',
      'Contestar lo que mandó Ana el lunes',
      'Revisar el correo que llegó el viernes pasado',
      'Reply to the email she sent on Monday',
      'Propuesta con entrega en 15 días',
      'Plantilla de cotizaciones: que salga en cinco minutos',
    ].map((x) => [x, x]),
  ]) {
    assert.equal(fijarDia(dice, MIERCOLES), queda);
    assert.equal(fijarDia(queda, MIERCOLES), queda, 'guardarlo dos veces no lo cambia');
  }
});

test('las fechas se dicen como las diría una persona, en su idioma; las de los nombres de archivo no se tocan', () => {
  for (const [dice, queda, idioma] of [
    ['Llamar el lunes 2026-12-28 al señor', 'Llamar el lunes 28 de diciembre al señor'],
    ['Pagar el 2027-01-15.', 'Pagar el 15 de enero de 2027.'],
    ['Call on 2026-12-28', 'Call on December 28', 'en'],
    ['Ship by 2027-01-05', 'Ship by January 5, 2027', 'en'],
    ['Pagar el gas (vence 2026-12-28)', 'Pagar el gas (vence 28 de diciembre)'],
    ...[
      'Revisar 2026-12-20-acta-v2.docx',
      'Está en entregas/2026-12-20',
      'Llamar a Ana (2026-12-21)',
      'Cobrar la mitad (2026-12-17).',
      '(2026-12-18) Firmar',
      'Expediente 11001-2026-12-28',
      'Código 2026-13-40',
    ].map((x) => [x, x]),
  ])
    assert.equal(sinIso(dice, idioma ?? 'es', MIERCOLES), queda);
  assert.deepEqual(
    [
      diaDe('Llamar el lunes 2026-12-28', '2026-12-23', MIERCOLES).dia,
      diaDe('Pagar el 2027-01-15', '2026-12-23', MIERCOLES).faltan,
      diaDe('Cobrar la mitad (2026-12-17).', '', MIERCOLES),
    ],
    ['2026-12-28', 23, null],
  );
  assert.deepEqual(
    [
      diaDe('Cobrar 640.000 (cifra al 2026-12-21): martes 2026-12-22', '2026-12-21', MIERCOLES).dia,
      diaDe('Pagar la luz (vence el 2026-12-28)', '2026-12-21', MIERCOLES).dia,
    ],
    ['2026-12-22', '2026-12-28'],
    'manda lo que está fuera del paréntesis',
  );
  assert.deepEqual(
    [diaDe('Cotizar en cinco minutos', '2026-12-11', MIERCOLES), diaDe('Llamar a Ana en media hora', '', MIERCOLES)],
    [null, null],
    'en una nota, «en cinco minutos» no es hoy',
  );
});

test('sabe qué días son festivos en Colombia, y en otro país no opina', () => {
  const del = (a) =>
    Array.from({ length: 365 }, (_, k) => new Date(a, 0, 1 + k))
      .filter((d) => festivo(d, 'America/Bogota'))
      .map((d) => `${d.getDate()}/${d.getMonth() + 1}`)
      .join(' ');
  assert.equal(
    del(2027),
    '1/1 11/1 22/3 25/3 26/3 1/5 10/5 31/5 7/6 5/7 12/7 20/7 7/8 16/8 18/10 1/11 15/11 8/12 25/12',
  );
  assert.equal(del(2026), '1/1 12/1 23/3 2/4 3/4 1/5 18/5 8/6 15/6 29/6 20/7 7/8 17/8 12/10 2/11 16/11 8/12 25/12');
  assert.deepEqual(
    [
      festivo(new Date(2026, 11, 25), 'America/Bogota'),
      festivo(new Date(2026, 11, 25), 'Europe/Madrid'),
      festivo(new Date(2026, 11, 24), 'America/Bogota'),
    ],
    ['Navidad', '', ''],
  );
});

test('sabe cuánto falta, contando desde el día en que se escribió', () => {
  const faltan = (texto, escrito) => diaDe(texto, escrito, MIERCOLES)?.faltan;
  assert.deepEqual(
    [
      faltan('Presentar el memorial, jueves', '2026-12-23'),
      faltan('Pagar, el martes', '2026-12-21'),
      faltan('Algo hoy', '2026-12-23'),
      faltan('Pagar, el martes', ''),
      faltan('Pasar las facturas de octubre', '2026-12-23'),
    ],
    [1, -1, 0, 6, undefined],
  );
  assert.deepEqual(
    [
      faltan('Entregar, el miércoles', '2026-12-23'),
      faltan('Entregar, el miércoles', '2026-12-16'),
      faltan('Entregar, el miércoles', '2026-12-21'),
      faltan('Entregar, el miércoles', ''),
    ],
    [7, 0, 0, 0],
    'dicho un miércoles es el próximo; si no se sabe cuándo se dijo, puede ser hoy',
  );
  assert.deepEqual(
    [
      diaDe('Audiencia, martes 9 a. m.', '2026-12-23', MIERCOLES).hora,
      diaDe('Audiencia el martes', '2026-12-23', MIERCOLES).hora,
    ],
    ['09:00', ''],
  );
  assert.deepEqual(
    ['a las 9 a. m.', 'a las 9 a. m', 'Contrato con Aceros S.A.S.', 'Llamar.', 'harina, etc.'].map(sinPuntoFinal),
    ['a las 9 a. m.', 'a las 9 a. m.', 'Contrato con Aceros S.A.S.', 'Llamar', 'harina, etc.'],
  );
});

test('lo que vence sale en el saludo y Claude lo sabe desde que abre, aunque no sea lo primero de la lista', () => {
  const raiz = crearKit();
  try {
    const poner = (rel, texto) => {
      const r = path.join(raiz, 'mis-cosas', rel);
      fs.mkdirSync(path.dirname(r), { recursive: true });
      fs.writeFileSync(r, texto);
    };
    poner('perfil/quien-soy.md', '# Quién soy\n\n- Nombre: Carlos\n');
    poner(
      'bitacora/pendientes.md',
      '# Pendientes\n\n## Cola\n\n1. Pagar el gas (vence 2026-12-28)\n2. Cobrar la mitad (2026-12-17).\n',
    );
    assert.deepEqual(
      leerListas(raiz, MIERCOLES).cola.map((x) => [x.texto, x.dia?.faltan]),
      [
        ['Pagar el gas (vence 28 de diciembre)', 5],
        ['Cobrar la mitad', undefined],
      ],
    );
    poner(
      'bitacora/pendientes.md',
      '# Pendientes\n\n## Cola\n\n1. Audiencia, martes 9 a. m. (2026-12-23)\n2. Presentar el memorial, jueves (2026-12-23)\n3. Comprar papel (2026-12-23)\n\n## Del usuario\n\n- Cobrar los honorarios el martes (2026-12-21)\n- Firmar (2026-12-21)\n\n## Parqueadero\n\n- Pintar la oficina hoy (2026-12-23)\n',
    );
    assert.deepEqual(
      loQueVence(leerListas(raiz, MIERCOLES)).map((x) => x.texto),
      ['Cobrar los honorarios el martes', 'Presentar el memorial, jueves'],
    );
    const saludo = armarSaludo(raiz, { ahora: MIERCOLES });
    assert.match(
      saludo,
      /Sigue\s+Presentar el memorial, jueves \(mañana\)\nTe toca\s+Cobrar los honorarios el martes \(se pasó\) \(y 1 más\)/,
    );
    assert.match(
      armarInicio(raiz, { ahora: MIERCOLES }),
      /Con la fecha encima: «Cobrar los honorarios el martes» era antes de hoy \(2026-12-22\); «Presentar el memorial, jueves» es mañana \(2026-12-24\)/,
    );
    assert.doesNotMatch(
      armarInicio(raiz, { ahora: new Date(2027, 2, 1) }),
      /fecha encima/,
      'lo de hace meses no se repite cada vez',
    );
    assert.equal(
      correr('anotar.mjs', {
        raiz,
        argumentos: [
          'Plan',
          '--cola',
          'Llamar al perito mañana a las 9 a. m.',
          '--cola',
          'Entregar el 2031-02-03',
          '--usuario',
          'Pagar hoy.',
        ],
      }).codigo,
      0,
    );
    const pendientes = fs.readFileSync(path.join(raiz, 'mis-cosas', 'bitacora', 'pendientes.md'), 'utf8');
    assert.match(pendientes, /4\. Llamar al perito el \p{L}+ \d{1,2} a las 9 a\. m\. \(\d{4}/u);
    assert.match(pendientes, /5\. Entregar el 3 de febrero de 2031 \(\d{4}/);
    assert.match(pendientes, /- Pagar el \p{L}+ \d{1,2} \(\d{4}/u);
  } finally {
    borrarKit(raiz);
  }
});

test('"anótame…" y "recuérdame…" se anotan solos; una pregunta, un dato o dos encargos en uno van a la conversación', () => {
  for (const [dice, cosas, avisar = false] of [
    ['Oye, anótame llamar a la señora Gladys mañana, por favor', ['Llamar a la señora Gladys mañana']],
    ['Anóteme el pago del arriendo, el 28', ['El pago del arriendo, el 28']],
    ['anota que tengo que pagar el gas', ['Pagar el gas']],
    ['apunta comprar harina, llamar a Gladys y pagar la luz', ['Comprar harina', 'Llamar a Gladys', 'Pagar la luz']],
    ['anota esto: comprar harina, queso y aceite', ['Comprar harina, queso y aceite']],
    ['recuérdame llevar el Excel el martes a las 9 a. m.', ['Llevar el Excel el martes a las 9 a. m'], true],
    ['Recuérdeme que debo llamar a la Dra. Gómez', ['Llamar a la Dra. Gómez'], true],
    ['recuerdame que mañana tengo cita', ['Mañana tengo cita'], true],
    ['remind me to call the printer tomorrow at 3', ['Call the printer tomorrow at 3'], true],
    ['note down: order more paper', ['Order more paper']],
    ["don't let me forget to water the plants", ['Water the plants'], true],
    ['póngame un recordatorio para el martes: llamar a don Gustavo', ['Llamar a don Gustavo el martes'], true],
    ['ponme un recordatorio para mañana a las 9 de llamar a Luis', ['Llamar a Luis mañana a las 9'], true],
    ['set a reminder for Friday at 3 pm: ship the candles', ['Ship the candles Friday at 3 pm'], true],
    ['ponme un recordatorio de pagar la luz el viernes', ['Pagar la luz el viernes'], true],
    ['set a reminder to call Megan on Friday', ['Call Megan on Friday'], true],
    ['anota q esta semana tengo q comprar tinta para la impresora', ['Comprar tinta para la impresora'], false],
    [
      'Por favor, anote en mis pendientes de esta semana: comprar tinta para la impresora.',
      ['Comprar tinta para la impresora'],
      false,
    ],
    ['Note down that this week I need to buy printer ink', ['Buy printer ink'], false],
    ['Add "buy printer ink" to my to-do list for this week.', ['Buy printer ink'], false],
    [
      'Por favor, anote entre mis pendientes de esta semana: comprar tinta para la impresora.',
      ['Comprar tinta para la impresora'],
      false,
    ],
    ['agrega comprar tinta a mi lista, por favor', ['Comprar tinta'], false],
    // Como lo dice la gente: con cortesía en la mitad y el "que no se me olvide" al final
    [
      'anoteme por favor que esta semana tengo que comprar tinta pa la impresora, que no se me olvide',
      ['Comprar tinta pa la impresora'],
    ],
    [
      'anótame para esta semana comprar tinta para la impresora que no se me olvide',
      ['Comprar tinta para la impresora'],
    ],
    ['Hágame el favor y me anota comprar tinta', ['Comprar tinta']],
    ['me hace el favor y me recuerda pagar el gas el viernes', ['Pagar el gas el viernes'], true],
    ['¿Me puedes anotar comprar tinta?', ['Comprar tinta']],
    ['necesito que me anotes comprar tinta, porfis', ['Comprar tinta']],
    ['acuérdeme de pagarle al señor de la harina el martes', ['Pagarle al señor de la harina el martes'], true],
    ['anótame mañana llamar a Luis', ['Llamar a Luis mañana']],
    ['anota pa mañana recoger el uniforme', ['Recoger el uniforme mañana']],
    ['Can you remind me to call Ana tomorrow?', ['Call Ana tomorrow'], true],
    ["Add buy printer ink to my list so I don't forget", ['Buy printer ink']],
  ])
    assert.deepEqual(notaSuelta(dice), { cosas, avisar }, dice);
  for (const dice of [
    '¿Qué quedó pendiente con Ana?',
    'recuérdame qué quedó pendiente con Ana',
    'recuerdame que quedo pendiente con ana',
    'recuérdame cómo se llama el cliente',
    'anota que Marta prefiere el rojo',
    'anota que ya pagué el arriendo',
    'anótame una venta de 35.000',
    'anótame Marta pagó 50 mil',
    'anótame llamar a Ana y escríbele un mensaje',
    'recuérdame llamar a Luis. También hazme la carta',
    'recuérdale a Ana el pago',
    'agrega una línea a la cotización',
    'anótalo',
    'recuérdame',
    'ponme una alarma a las 7',
    'recuérdame mañana a las 9',
    'hazme un recordatorio de pago para Luis',
    'hazme un aviso para la panadería',
    'ponme un recordatorio',
    'remind me what we said',
    'note that she prefers blue',
    'Hazme una cotización para Ana',
    '',
    '¿me recuerdas el número de Ana?',
    'necesito que me recuerdes el precio de la torta',
    'Can you remind me of the price?',
    'recuerda que mi esposa se llama Ana',
    'que no se me olvide',
    'hágame el favor y me escribe un mensaje para Rosa',
    'me acordé de pagar la luz',
  ])
    assert.equal(notaSuelta(dice), null, dice);
});

test('el día que ya se ve en la etiqueta no se repite en el texto, y lo que dice otra cosa se queda', () => {
  for (const [dice, queda] of [
    ['Mostrar el apartamento, el miércoles 23', 'Mostrar el apartamento'],
    ['Terminar el caso de la panadería, el jueves', 'Terminar el caso de la panadería'],
    ['Pagar el arriendo mañana', 'Pagar el arriendo'],
    ['Entregar los pasteles el sábado 26 de diciembre', 'Entregar los pasteles'],
    ['Audiencia, martes 29 a las 9 a. m.', 'Audiencia, a las 9 a. m.'],
    ['Ship the candles, Thursday, Dec 24', 'Ship the candles'],
    ['Send the invoice on Friday', 'Send the invoice'],
    ['Audiencia, martes 9:00 a. m.', 'Audiencia, 9:00 a. m.'],
    ['Cita, viernes 26, 3 p. m.', 'Cita, 3 p. m.'],
    ['Revisar que paguen 165.000 (jueves 24)', 'Revisar que paguen 165.000'],
    ['Pagar cuota del congelador, 480.000: viernes 8 de enero', 'Pagar cuota del congelador, 480.000'],
    ['Pay the rent: due Friday', 'Pay the rent'],
    ['Comprar cintas: lunes 21 de diciembre de 2026', 'Comprar cintas'], // en enero, con su año
    ['Buy ribbon: Monday, December 21, 2026', 'Buy ribbon'],
    ['Entregar el lunes 21 de diciembre del 2026 a las 8', 'Entregar, a las 8'],
  ])
    assert.equal(sinElDia(dice), queda);
  for (const dice of [
    'Entregar antes del viernes 26',
    'Ir a la reunión de los jueves',
    'Estudiar para el parcial del jueves 24',
    'Preparar la semana de lunes a viernes',
    'Revisar lunes y martes',
    'Leer el capítulo 24',
    'Llamar a Domingo',
    'Mañana',
    'Llamar el jueves 24 a Ana',
    'Entregar (ver el jueves 24)',
    'Cita médica el lunes 28 por la mañana',
    'Salir el próximo lunes',
    'Send the report by Friday',
    'Rent due Monday',
  ])
    assert.equal(sinElDia(dice), dice);
});
