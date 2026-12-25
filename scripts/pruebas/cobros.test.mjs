import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { loUltimoEscrito } from '../lib/borradores.mjs';
import { anotadoDespues, yaCambio } from '../lib/cobros.mjs';
import { hablarComo } from '../lib/idiomas.mjs';
import { estado } from '../lib/tablero.mjs';
import { borrarKit, crearKit } from './ayuda.mjs';

const LUNES = Date.now() - 3 * 86400000;
const HOY = new Date();

/** Un kit con esas tablas, escritas hoy, para preguntarle por un cobro que se escribió hace tres días. */
function conTablas(tablas, hacer) {
  const raiz = crearKit();
  try {
    for (const [nombre, texto] of Object.entries(tablas)) {
      fs.mkdirSync(path.join(raiz, 'bandeja'), { recursive: true });
      fs.writeFileSync(path.join(raiz, 'bandeja', nombre), texto, 'utf8');
    }
    return hacer(raiz);
  } finally {
    borrarKit(raiz);
  }
}
const pide = (para, texto, cuando = LUNES) => ({ para, texto, cuando });

const FIADOS =
  'cliente,concepto,fecha,valor,abono\nNotaria Tercera,almuerzos,2026-12-18,1240000,600000\nFerreteria El Tornillo,almuerzos,2026-12-22,385000,385000\nTaller Los Mejia,almuerzos,2026-12-23,330000,50000\nInmobiliaria Otun,pasabocas,2026-12-30,720000,360000\nTOTAL,,,2675000,1395000\n';

test('un cobro a quien ya pagó se reconoce, con tildes o sin ellas', () =>
  conTablas({ 'fiados.csv': FIADOS }, (raiz) => {
    assert.deepEqual(
      yaCambio(
        raiz,
        pide('Ferretería El Tornillo', 'Les recuerdo que está pendiente el pago de los almuerzos, por $385.000.'),
      ),
      { debe: 0, de: 'fiados' },
    );
    assert.deepEqual(
      yaCambio(raiz, pide('Doña Rosa, de la Ferretería El Tornillo, 300 555 0143', 'Quedó un saldo de $385.000.')),
      { debe: 0, de: 'fiados' },
    );
  }));

test('a quien todavía debe se le sigue cobrando, y si abonó después se dice cuánto queda', () =>
  conTablas({ 'fiados.csv': FIADOS }, (raiz) => {
    assert.equal(
      yaCambio(
        raiz,
        pide(
          'Taller Los Mejía',
          'Les recuerdo el saldo de los almuerzos: $280.000 (eran $330.000 y abonaron $50.000).',
        ),
      ),
      null,
    );
    assert.deepEqual(yaCambio(raiz, pide('Taller Los Mejía', 'Les recuerdo que deben $330.000 de los almuerzos.')), {
      debe: 280000,
      de: 'fiados',
    });
  }));

test('lo que no es un cobro, lo de otra persona o una tabla de antes no cambian nada', () =>
  conTablas({ 'fiados.csv': FIADOS }, (raiz) => {
    assert.equal(yaCambio(raiz, pide('Ferretería El Tornillo', 'Muchas gracias por su compra. Feliz año.')), null);
    assert.equal(
      yaCambio(raiz, pide('Ferretería El Tornillo', 'No se preocupen por la cancelación, esta vez no se la cobro.')),
      null,
    );
    assert.equal(yaCambio(raiz, pide('Panadería La Espiga', 'Queda pendiente el pago de $90.000.')), null);
    assert.equal(
      yaCambio(raiz, pide('Ferretería El Tornillo', 'Está pendiente el pago de $385.000.', Date.now() + 60000)),
      null,
    );
    assert.equal(yaCambio(raiz, pide('', 'Está pendiente el pago de $385.000.')), null);
  }));

test('sirve con la columna del saldo, con el estado y en inglés', () => {
  conTablas(
    { 'rent.csv': 'Tenant,Unit,Rent,Balance\nPriya Raman,2B,1450,0\nTom Brandt,1A,1300,1300\nGail Moss,3C,1200,600\n' },
    (raiz) => {
      assert.deepEqual(yaCambio(raiz, pide('Priya Raman 937-555-0173', 'Hi Priya, your rent of $1,450 is past due.')), {
        debe: 0,
        de: 'rent',
      });
      assert.equal(yaCambio(raiz, pide('Tom Brandt', 'Hi Tom, you still owe $1,300.')), null);
      assert.equal(yaCambio(raiz, pide('Gail', 'Hi Gail, the balance is $600.')), null);
    },
  );
  conTablas(
    {
      'clases.csv':
        'Alumna,Clase,Valor,Pagado\nCamila Ruiz,piano,180000,sí\nSara Peña,canto,180000,no\nLuz Mora,piano,150000,\n',
    },
    (raiz) => {
      assert.deepEqual(yaCambio(raiz, pide('Camila Ruiz', 'Hola, te recuerdo el pago pendiente de $180.000.')), {
        debe: 0,
        de: 'clases',
      });
      assert.equal(yaCambio(raiz, pide('Sara Peña', 'Hola, te recuerdo el pago pendiente de $180.000.')), null);
      assert.equal(yaCambio(raiz, pide('Luz Mora', 'Hola, te recuerdo el pago pendiente de $150.000.')), null);
    },
  );
});

test('con dos cuentas de la misma persona, vale la del mensaje', () =>
  conTablas(
    {
      'cobros.csv':
        'Cliente,Factura,Total,Pagado\nCafé Nube,F-101,500000,500000\nCafé Nube,F-118,320000,0\nHotel Sol,F-119,900000,0\n',
    },
    (raiz) => {
      assert.deepEqual(yaCambio(raiz, pide('Café Nube', 'Queda pendiente el pago de la factura F-101 por $500.000.')), {
        debe: 0,
        de: 'cobros',
      });
      assert.equal(
        yaCambio(raiz, pide('Café Nube', 'Queda pendiente el pago de la factura F-118 por $320.000.')),
        null,
      );
      assert.equal(
        yaCambio(raiz, pide('Café Nube', 'Queda pendiente un pago. ¿Me ayudan?')),
        null,
        'algo debe todavía',
      );
    },
  ));

test('si después se anotó otra cifra del mismo asunto, se dice cuál', () =>
  conTablas({}, (raiz) => {
    const anotar = (rel, texto) => {
      fs.mkdirSync(path.join(raiz, 'mis-cosas', 'bitacora'), { recursive: true });
      fs.writeFileSync(path.join(raiz, 'mis-cosas', 'bitacora', rel), texto, 'utf8');
    };
    anotar(
      'pendientes.md',
      '# Pendientes\n\n## Cola\n\n1. Cobrar a la Notaría Tercera 640.000 (2027-01-06)\n2. Mandar a Inmobiliaria Otún la cotización corregida (45 almuerzos, 1.091.000) y confirmar la hora (2027-01-08)\n',
    );
    anotar(
      'ahora.md',
      '# Ahora\n\n## Última actualización\n\n- 2027-01-08 09:30 · Priya Raman: new quote for the porch, $2,150\n',
    );
    const miercoles = new Date(2027, 0, 6, 8, 10).getTime();
    const cotizacion = 'Les envío la cotización: 30 almuerzos y 2 bandejas. Total: $806.000.';
    assert.match(
      anotadoDespues(raiz, pide('Inmobiliaria Otún', cotizacion, miercoles)),
      /corregida \(45 almuerzos, 1\.091\.000\)/,
    );
    assert.match(
      anotadoDespues(raiz, pide('Priya Raman', 'Here is the quote for your porch: $1,980.', miercoles)),
      /\$2,150/,
    );
    assert.equal(
      anotadoDespues(raiz, pide('Inmobiliaria Otún', cotizacion.replace('806.000', '1.091.000'), miercoles)),
      '',
      'la misma cifra',
    );
    assert.equal(
      anotadoDespues(raiz, pide('Inmobiliaria Otún', cotizacion, new Date(2027, 0, 8, 8, 10).getTime())),
      '',
      'el mensaje es del mismo día o de después',
    );
    assert.equal(
      anotadoDespues(raiz, pide('Inmobiliaria Otún', 'Les confirmo la hora de entrega: 11:30.', miercoles)),
      '',
      'sin plata no hay qué comparar',
    );
    assert.equal(
      anotadoDespues(raiz, pide('Notaría Tercera', 'La bandeja de pasabocas x 50 les queda en $95.000.', miercoles)),
      '',
      'es otro asunto',
    );
  }));

test('la página lo pone de último y lo dice, y Claude lo sabe al empezar', () =>
  conTablas({ 'fiados.csv': FIADOS }, (raiz) => {
    const dia = (n) => {
      const f = new Date(HOY.getTime() - n * 86400000);
      return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')} 08:10`;
    };
    fs.mkdirSync(path.join(raiz, 'mis-cosas', 'bitacora'), { recursive: true });
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas', 'bitacora', 'borradores.md'),
      `# Lo que Atajo te escribió para mandar\n\n## ${dia(1)}\n\nPara: Ferretería El Tornillo\n\nBuenos días. Les recuerdo que está pendiente el pago de los almuerzos de diciembre, por $385.000. Muchas gracias.\n\n## ${dia(2)}\n\nPara: Taller Los Mejía\n\nBuenos días. Les recuerdo el saldo de los almuerzos de diciembre: $280.000. ¿Qué día me lo pueden pagar?\n`,
      'utf8',
    );
    const { escritos } = estado(raiz);
    assert.deepEqual(
      escritos.map((x) => [x.quien, x.ojo]),
      [
        ['Taller Los Mejía', ''],
        ['Ferretería El Tornillo', 'Ya pagó, según «fiados».'],
      ],
    );
    assert.match(loUltimoEscrito(raiz), /Ferretería El Tornillo[^)]*OJO: Ya pagó, según «fiados»\)/);
    hablarComo(true);
    try {
      assert.match(loUltimoEscrito(raiz), /HEADS UP: Already paid, per "fiados"\)/);
    } finally {
      hablarComo(false);
    }
  }));
