// Pruebas de los contactos y de escribirle a Atajo desde el celular.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { borrarKit, correr, crearKit } from './ayuda.mjs';
import {
  aQuien,
  buscarContacto,
  deTabla,
  guardarContacto,
  leerContactos,
  separar,
  traerContactos,
} from '../lib/contactos.mjs';
import { deVcf } from '../lib/tarjetas.mjs';
import { numero } from '../lib/telefono.mjs';

const conKit = (hacer) => {
  const raiz = fs.realpathSync(crearKit());
  fs.mkdirSync(path.join(raiz, 'bandeja'));
  try {
    hacer(raiz);
  } finally {
    borrarKit(raiz);
  }
};
const SIMULA = { ATAJO_ABRIR_SIMULAR: '1', ATAJO_CELULAR: '', CLAUDE_CODE_BRIDGE_SESSION_ID: '' };
const preparar = (raiz, argumentos, entorno = {}) =>
  correr('preparar.mjs', { raiz, argumentos, entorno: { ...SIMULA, ...entorno } });
const libreta = (raiz) => fs.readFileSync(path.join(raiz, 'mis-cosas/contactos.md'), 'utf8');

test('separa el nombre del teléfono o del correo, escrito como lo escribe la gente', () => {
  for (const [dice, ...sale] of [
    ['Luis Pérez 300 123 4567', 'Luis Pérez', '300 123 4567', ''],
    ['300-123-4567 (Luis)', 'Luis', '300-123-4567', ''],
    ['don Hernán (300 555 0143)', 'don Hernán', '300 555 0143', ''],
    ['+1 (512) 555-0134', '', '+1 (512) 555-0134', ''],
    ['Megan <megan@bluebonnetbooks.com>', 'Megan', '', 'megan@bluebonnetbooks.com'],
    ['Ana, ana@x.co', 'Ana', '', 'ana@x.co'],
    ['don Gustavo', 'don Gustavo', '', ''],
    ['Local 15 300 123 4567', 'Local 15', '300 123 4567', ''],
    ['Casa 101 +57 300 123\u20114567', 'Casa 101', '+57 300 123-4567', ''],
    ['Apto 301 torre 2', 'Apto 301 torre 2', '', ''],
  ])
    assert.deepEqual(Object.values(separar(dice, '57')), sale, dice);
});

test('un número que no cuadra se pregunta: nunca le llega a otra persona', () => {
  for (const [pais, dice, sale] of [
    ['52', '044 55 1234 5678', '525512345678'],
    ['52', '01 55 1234 5678', '525512345678'],
    ['52', '+52 1 55 1234 5678', '525512345678'],
    ['55', '11 91234-5678', '5511912345678'],
    ['55', '0 15 11 91234-5678', '5511912345678'],
    ['549', '011 15 1234-5678', '5491112345678'],
    ['549', '0351 15 123 4567', '5493511234567'],
    ['549', '+54 11 1234 5678', '5491112345678'],
    ['61', '0412 345 678', '61412345678'],
    ['64', '021 123 4567', '64211234567'],
    ['91', '098765 43210', '919876543210'],
    ['234', '0803 123 4567', '2348031234567'],
    ['254', '0712 345 678', '254712345678'],
    ['27', '082 123 4567', '27821234567'],
    ['1', '011 57 300 123 4567', '573001234567'],
    ['1', '1 (512) 555-0134', '15125550134'],
    ['58', '0414-1234567', '584141234567'],
    ['593', '0991234567', '593991234567'],
    ['598', '099 123 456', '59899123456'],
    ['506', '8765 4321', '50687654321'],
    ['44', '07700 900123', '447700900123'],
    ['49', '0151 23456789', '4915123456789'],
  ])
    assert.equal(numero(dice, pais), sale, `${pais}: ${dice}`);
  for (const [pais, dice] of [
    ['57', '15 300 123 4567'],
    ['57', '300 123 4567 310 555 1234'],
    ['57', '+57 300 123'],
    ['57', '300 123 45678'],
    ['52', '1 55 1234 5678'],
    ['1', '555 0134'],
  ])
    assert.throws(() => numero(dice, pais), /no parece un celular completo: aquí son 10 cifras/, `${pais}: ${dice}`);
});

test('lo que se da con nombre no se vuelve a pedir: queda guardado y después basta el nombre', () =>
  conKit((raiz) => {
    const uno = preparar(raiz, [
      'correo',
      '--a',
      'Megan <megan@bluebonnetbooks.com>',
      '--asunto',
      'Sketches',
      '--texto',
      'Hi Megan',
    ]);
    assert.match(uno.salida, /para Megan \(megan@bluebonnetbooks\.com\)[\s\S]*Quedó guardado en sus contactos: Megan/);
    const dos = preparar(raiz, ['correo', '--a', 'megan', '--texto', 'Hi again']);
    assert.match(dos.salida, /to=megan%40bluebonnetbooks\.com[\s\S]*para Megan/);
    assert.doesNotMatch(dos.salida, /Quedó guardado/);
    assert.match(
      preparar(raiz, ['whatsapp', '--a', 'Megan', '--texto', 'Hi']).error,
      /de Megan no tengo el celular\. Pídeselo/,
    );
    assert.match(
      preparar(raiz, ['whatsapp', '--a', 'Luis', '--texto', 'Hola']).error,
      /no tengo a Luis en sus contactos/,
    );
    preparar(raiz, ['whatsapp', '--a', 'Megan 300 123 4567', '--texto', 'Hi']);
    assert.match(
      libreta(raiz),
      /^- Megan · 300 123 4567 · megan@bluebonnetbooks\.com$/m,
      'los dos datos en el mismo renglón',
    );
    // Un número suelto, sin nombre, no llena la libreta
    preparar(raiz, ['whatsapp', '--a', '310 555 1234', '--texto', 'Hola']);
    assert.equal(leerContactos(raiz).length, 1);
  }));

test('encuentra a la persona aunque la nombren distinto, y si hay varias pregunta cuál', () =>
  conKit((raiz) => {
    for (const [nombre, celular] of [
      ['Gustavo Ríos', '300 111 1111'],
      ['Luis Pérez', '300 222 2222'],
      ['Luis Gómez', '300 333 3333'],
      ['Ana', '300 444 4444'],
      ['Ana María Ruiz', '300 555 5555'],
    ])
      guardarContacto(raiz, { nombre, celular });
    assert.equal(aQuien(raiz, 'don gustavo', 'celular').valor, '300 111 1111');
    assert.equal(aQuien(raiz, 'Luis Go', 'celular').nombre, 'Luis Gómez');
    assert.equal(
      aQuien(raiz, 'Ana', 'celular').valor,
      '300 444 4444',
      'la que se llama igual le gana a las que se parecen',
    );
    assert.throws(() => aQuien(raiz, 'Luis', 'celular'), /hay 2 que se llaman así: Luis Gómez, Luis Pérez/);
    assert.deepEqual(buscarContacto(leerContactos(raiz), '¿?'), []);
    const hay = [
      { nombre: 'Colegio San José', celular: '1', nota: '' },
      { nombre: 'Rosa Díaz', celular: '2', nota: 'jefe de Ana' },
      { nombre: 'La Tienda', celular: '3', nota: '' },
    ];
    assert.deepEqual(
      ['el colegio', 'al colegio', 'la tienda', 'el jefe', 'la', 'jefe de Ana'].map((x) =>
        buscarContacto(hay, x).map((c) => c.nombre),
      ),
      [['Colegio San José'], ['Colegio San José'], ['La Tienda'], [], ['La Tienda'], ['Rosa Díaz']],
    );
  }));

test('lo que la persona escribió a mano en el archivo se respeta, y el celular nuevo le gana al viejo', () =>
  conKit((raiz) => {
    const ruta = path.join(raiz, 'mis-cosas/contactos.md');
    fs.writeFileSync(
      ruta,
      '# Mi gente\r\n\r\nLos de la panadería.\r\n\r\n- Zoila · 300 999 9999 · la de los huevos, cumple el 3 de mayo\r\n- Beto · beto@x.co\r\n\r\nNo llamar los domingos.\r\n',
    );
    guardarContacto(raiz, { nombre: 'zoila', celular: '301 888 8888' });
    guardarContacto(raiz, { nombre: 'Carla · <b>', correo: 'c@x.co' });
    assert.equal(
      libreta(raiz),
      '# Mi gente\n\nLos de la panadería.\n\n- Beto · beto@x.co\n- Carla b · c@x.co\n- Zoila · 301 888 8888 · antes 300 999 9999 · la de los huevos, cumple el 3 de mayo\n\nNo llamar los domingos.\n',
    );
    assert.equal(guardarContacto(raiz, { nombre: 'Beto', correo: 'BETO@x.co' }).iguales, 1);
    assert.equal(
      guardarContacto(raiz, { nombre: 'Zoila', celular: '+57 301 888 8888' }).iguales,
      1,
      'el mismo número con indicativo',
    );
  }));

test('el número que se cambia no se pierde, y dos personas con el mismo nombre no se vuelven una', () =>
  conKit((raiz) => {
    preparar(raiz, ['whatsapp', '--a', 'Carlos +57 300 111 1111', '--texto', 'Hola']);
    assert.match(
      preparar(raiz, ['whatsapp', '--a', 'Carlos +57 320 999 9999', '--texto', 'Hola']).salida,
      /Quedó guardado en sus contactos: Carlos\. Carlos tenía \+57 300 111 1111: quedó anotado al lado/,
    );
    assert.match(libreta(raiz), /^- Carlos · \+57 320 999 9999 · antes \+57 300 111 1111$/m);

    const tarjeta = (nombre, ...datos) =>
      ['BEGIN:VCARD', 'VERSION:3.0', `FN:${nombre}`, ...datos, 'END:VCARD'].join('\r\n');
    const ruta = path.join(raiz, 'bandeja/gente.vcf');
    const todos = [
      tarjeta('Carlos', 'TEL;TYPE=CELL:310 222 2222'),
      tarjeta('José Ruiz', 'TEL;TYPE=CELL:300 444 4444'),
      tarjeta('José Ruiz', 'EMAIL:jose@x.co'),
      tarjeta('María', 'TEL;TYPE=CELL:300 555 5555'),
      tarjeta('Maria', 'EMAIL:otra@x.co'),
    ].join('\r\n');
    fs.writeFileSync(ruta, Buffer.from(todos, 'latin1')); // como lo guarda un programa viejo de Windows
    assert.match(
      preparar(raiz, ['contactos', '--trae', 'bandeja/gente.vcf']).salida,
      /Con el mismo nombre y otro dato quedaron aparte: Carlos, Maria\./,
    );
    assert.match(
      libreta(raiz),
      /^- José Ruiz · 300 444 4444 · jose@x\.co$/m,
      'con nombre y apellido, sus dos tarjetas son una',
    );
    const { iguales, nuevos, tocayos } = traerContactos(raiz, ruta);
    assert.deepEqual([iguales, nuevos.length, tocayos.length], [5, 0, 0], 'traer dos veces no repite a nadie');
    assert.throws(() => aQuien(raiz, 'Carlos', 'celular'), /hay 2 que se llaman así: Carlos \(9999\), Carlos \(2222\)/);
    assert.equal(aQuien(raiz, 'Carlos 2222', 'celular').valor, '310 222 2222');
  }));

test('pasa los contactos que exportó del celular, de Google o de Outlook, sin tocar los que ya tenía', () =>
  conKit((raiz) => {
    const vcf = [
      'BEGIN:VCARD',
      'VERSION:2.1',
      'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:P=C3=A9rez;Do=C3=B1a Luc=',
      '=C3=ADa;;;',
      'TEL;HOME:6012345678',
      'TEL;CELL:300-123-4567',
      'PHOTO;ENCODING=BASE64;JPEG:AAAA=',
      '',
      'END:VCARD',
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:Andrés\\, el del gas',
      'item1.TEL;type=CELL;type=VOICE;type=pref:+57 301 222 3344',
      'EMAIL;type=INTERNET:andres@gas.co',
      'NOTE:una línea',
      '  que sigue',
      'END:VCARD',
      'BEGIN:VCARD',
      'VERSION:4.0',
      'FN:Sin datos',
      'END:VCARD',
      'BEGIN:VCARD',
      'VERSION:4.0',
      'FN:Uri',
      'TEL;VALUE=uri;TYPE="voice,cell":tel:+57-302-555-6677',
      'END:VCARD',
      '',
    ].join('\r\n');
    assert.deepEqual(
      deVcf(vcf).map((c) => [c.nombre, c.celular, c.correo]),
      [
        ['Doña Lucía Pérez', '300-123-4567', ''],
        ['Andrés, el del gas', '+57 301 222 3344', 'andres@gas.co'],
        ['Sin datos', '', ''],
        ['Uri', '+57-302-555-6677', ''],
      ],
    );
    assert.deepEqual(
      deTabla([
        ['First Name', 'Last Name', 'E-mail 1 - Label', 'E-mail 1 - Value', 'Phone 1 - Label', 'Phone 1 - Value'],
        ['Juan', 'Rojas', 'Work', 'j@x.co', 'Mobile', '+57 300 1112233 ::: 6015555555'],
        ['', '', '', '', '', ''],
      ]).map(Object.values),
      [
        ['Juan Rojas', '+57 300 1112233', 'j@x.co'],
        ['', '', ''],
      ],
    );
    assert.deepEqual(
      deTabla([
        ['Nombre', 'Apellidos', 'Dirección de correo electrónico', 'Teléfono del trabajo', 'Teléfono móvil'],
        ['Ana', 'Ruiz', 'ana@x.co', '6011111111', '3005556677'],
      ]).map(Object.values),
      [['Ana Ruiz', '3005556677', 'ana@x.co']],
    );
    assert.deepEqual(
      deTabla([
        ['First Name', 'Phone 1 - Label', 'Phone 1 - Value', 'Phone 2 - Label', 'Phone 2 - Value'],
        ['Ana', 'Home', '6011111111', '* Mobile', '3005556677'],
      ]).map(Object.values),
      [['Ana', '3005556677', '']],
      'el celular, no el de la casa',
    );
    assert.deepEqual(
      deTabla([
        ['Cliente', 'Celular'],
        ['Panadería Trigal', '3009990000'],
      ]).map(Object.values),
      [['Panadería Trigal', '3009990000', '']],
    );
    assert.throws(
      () =>
        deTabla([
          ['Fecha', 'Valor'],
          ['1', '2'],
        ]),
      /no tiene una columna con el nombre/,
    );

    guardarContacto(raiz, { nombre: 'Uri', celular: '300 000 0000' });
    const ruta = path.join(raiz, 'bandeja/contactos.vcf');
    fs.writeFileSync(ruta, vcf);
    assert.match(
      preparar(raiz, ['contactos', '--trae', 'bandeja/contactos.vcf']).salida,
      /Pasé 2 contactos a mis-cosas\/contactos\.md/,
    );
    assert.throws(
      () => aQuien(raiz, 'Uri', 'celular'),
      /Uri \(0000\), Uri \(6677\)/,
      'lo que ella ya había puesto no se cambia, y el otro queda aparte',
    );
    assert.match(preparar(raiz, ['contactos', 'lucia']).salida, /^Doña Lucía Pérez · 300-123-4567$/m);
    fs.writeFileSync(path.join(raiz, 'bandeja/ventas.csv'), 'Fecha,Valor\n2026-12-01,5\n');
    assert.throws(
      () => traerContactos(raiz, path.join(raiz, 'bandeja/ventas.csv')),
      /no tiene una columna con el nombre/,
    );
  }));

test('el mismo mensaje para varias personas se escribe una vez', () =>
  conKit((raiz) => {
    guardarContacto(raiz, { nombre: 'Luis', celular: '300 222 2222' });
    const r = preparar(raiz, [
      'whatsapp',
      '--a',
      'Luis',
      '--a',
      'Ana 300 333 3333',
      '--texto',
      'Mañana a las 3',
      '--sin-abrir',
    ]);
    assert.match(
      r.salida,
      /Quedaron 2 listas: Luis \(\+573002222222\); Ana \(\+573003333333\)[\s\S]*wa\.me\/573002222222\?text=Ma%C3%B1ana[\s\S]*wa\.me\/573003333333\?text=Ma/,
    );
    assert.equal(leerContactos(raiz).length, 2);
  }));

test('desde el celular nada se abre en el computador: sale el enlace para tocar', () =>
  conKit((raiz) => {
    for (const alla of [{ ATAJO_CELULAR: '1' }, { CLAUDE_CODE_BRIDGE_SESSION_ID: 'abc' }]) {
      const r = preparar(raiz, ['whatsapp', '--a', 'Ana 300 333 3333', '--texto', 'Hola'], alla);
      assert.match(r.salida, /dale este enlace para que lo toque:\nhttps:\/\/wa\.me\/573003333333\?text=Hola/);
      assert.doesNotMatch(r.salida, /Abriría/);
      const inicio = correr('sesion-inicio.mjs', {
        raiz,
        entorno: { ...SIMULA, ...alla },
        entrada: { hook_event_name: 'SessionStart', source: 'startup' },
      });
      assert.match(JSON.parse(inicio.salida).hookSpecificOutput.additionalContext, /Te escribe desde el celular/);
    }
    assert.match(
      preparar(raiz, ['copiar', '--texto', 'Hola'], { ATAJO_CELULAR: '1' }).error,
      /muéstrale el texto en un bloque/,
    );
    const aqui = correr('sesion-inicio.mjs', {
      raiz,
      entorno: SIMULA,
      entrada: { hook_event_name: 'SessionStart', source: 'startup' },
    });
    assert.doesNotMatch(aqui.salida, /Te escribe desde el celular/);
    assert.match(
      correr('abrir.mjs', { raiz, argumentos: ['celular'], entorno: SIMULA }).salida,
      /Abriría el paso al celular[\s\S]*Code, y escoger Atajo/,
    );
  }));
