// Pruebas de la plata que entró y se devolvió: dos renglones de un extracto que son un solo pago.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { crearKit, borrarKit, correr } from './ayuda.mjs';
import { comoVolvio, devueltos } from '../lib/devueltos.mjs';
import { cuenta } from '../bandeja.mjs';
import { lector } from '../lib/numeros.mjs';
import { hablarComo } from '../lib/idiomas.mjs';

const tabla = (t) => {
  const [titulos, ...cuerpo] = t
    .trim()
    .split('\n')
    .map((l) => l.split('|').map((c) => c.trim()));
  return { titulos, cuerpo };
};
const relleno = (n, desde = 1) =>
  Array.from(
    { length: n },
    (_, i) => `2026-01-${String(desde + i).padStart(2, '0')}|MERCADO ${i}|${10_000 + i * 137}||`,
  ).join('\n');
const pares = (t) => {
  const x = tabla(t);
  return devueltos(x).map((d) => `${d.fila[1]} ${d.v} ← ${d.vuelta[1]}`);
};

const DOS = `Fecha|Descripción|Salidas|Entradas|Saldo
${relleno(6)}
2026-02-10|TRANSFERENCIA DE ANA RUIZ||100000|600000
2026-02-16|TRANSFERENCIA DE ANA RUIZ||50000|650000
2026-02-17|TRANSFERENCIA DE ANA PEREZ||50000|700000
2026-02-18|TRANSFERENCIA RECHAZADA ANA RUIZ|50000||650000`;

test('junta la devolución con el pago que devuelve, por valor, por fecha y por nombre', () => {
  assert.deepEqual(
    pares(DOS),
    ['TRANSFERENCIA DE ANA RUIZ 50000 ← TRANSFERENCIA RECHAZADA ANA RUIZ'],
    'ni el de 100.000 ni el de Ana Pérez',
  );
  // una sola columna con signo, y otra donde el sentido lo dice una letra
  assert.deepEqual(
    pares(
      `Fecha|Detalle|Valor\n2026-01-02|A|5\n2026-01-03|B|7\n2026-02-01|COMPRA EXITO|-80000\n2026-02-09|REVERSO EXITO|80000`,
    ),
    ['COMPRA EXITO -80000 ← REVERSO EXITO'],
  );
  assert.deepEqual(
    pares(
      `Fecha|Detalle|Valor|Tipo\n2026-01-02|A|5|C\n2026-01-03|B|7|D\n2026-02-01|NEQUI JUAN MORA|80000|C\n2026-02-09|DEVOLUCION JUAN MORA|80000|D`,
    ),
    ['NEQUI JUAN MORA 80000 ← DEVOLUCION JUAN MORA'],
  );
});

test('ante la duda, callado', () => {
  const con = (l) => pares(`Fecha|Descripción|Salidas|Entradas|Saldo\n${relleno(6)}\n${l}`);
  assert.deepEqual(
    con('2026-02-16|TRANSFERENCIA DE ANA PEREZ||50000|1\n2026-02-18|TRANSFERENCIA RECHAZADA ANA RUIZ|50000||1'),
    [],
    'es de otra Ana',
  );
  assert.deepEqual(
    con('2026-02-16|CHEQUE 0123 MORA||50000|1\n2026-02-18|CHEQUE DEVUELTO 0124 MORA|50000||1'),
    [],
    'es otro cheque',
  );
  assert.deepEqual(
    con('2026-02-18|TRANSFERENCIA RECHAZADA ANA RUIZ|50000||1\n2026-02-20|TRANSFERENCIA DE ANA RUIZ||50000|1'),
    [],
    'pagó después: esa sí quedó',
  );
  assert.deepEqual(
    con('2026-02-16|TRANSFERENCIA DE ANA RUIZ||50000|1\n2026-02-18|TRANSFERENCIA A ANA RUIZ|50000||1'),
    [],
    'una plata que ella le mandó no es una devolución',
  );
  assert.deepEqual(
    con('2026-02-16|DEPOSITO||50000|1\n2026-02-18|RETURNED ITEM|50000||1'),
    ['DEPOSITO 50000 ← RETURNED ITEM'],
    'sin nombres, solo si no hay otro',
  );
  assert.deepEqual(
    con('2026-02-15|DEPOSITO||50000|1\n2026-02-16|DEPOSITO||50000|1\n2026-02-18|RETURNED ITEM|50000||1'),
    [],
  );
  // «REVERTIDO» en su casilla es el estado de ese mismo pago, no la devolución de otro
  assert.deepEqual(
    pares(
      'Fecha|Quién|Valor|Nota|Estado\n2026-01-02|Elías|1200|cuota|ABONADO\n2026-01-03|Wendy|1200|cuota|REVERTIDO\n2026-01-04|Teresa|1200|cuota|ABONADO',
    ),
    [],
  );
});

test('la cuenta dice cuánto queda sin la plata que se devolvió, en los dos idiomas', () => {
  const t = tabla(DOS);
  const hoja = [{ nombre: 'H', filas: [t.titulos, ...t.cuerpo] }];
  assert.match(
    cuenta(hoja, { suma: 'Entradas', donde: ['Descripción~ruiz'] }),
    /Suma de «Entradas»: 150\.000[^]*Ojo, se devolvió: «TRANSFERENCIA DE ANA RUIZ», 50000 del 16 de febrero(?: de 2026)?: se devolvió el 18 de febrero[^]* Sin esa plata, la suma es 100\.000\./,
  );
  assert.doesNotMatch(cuenta(hoja, { suma: 'Entradas', donde: ['Descripción~perez'] }), /devolvió/);
  // con signo, si las dos filas están en la cuenta ya se restó sola
  const uno = [
    {
      nombre: 'H',
      filas: [
        ['Fecha', 'Detalle', 'Valor'],
        ['2026-01-02', 'A', '5'],
        ['2026-01-03', 'B', '7'],
        ['2026-02-01', 'NEQUI MORA', '80000'],
        ['2026-02-09', 'DEVOLUCION MORA', '-80000'],
      ],
    },
  ];
  assert.doesNotMatch(cuenta(uno, { suma: 'Valor' }), /se devolvió/);
  assert.match(cuenta(uno, { suma: 'Valor', donde: ['Detalle~nequi'] }), /Sin esa plata, la suma es 0\./);
  hablarComo(true);
  try {
    const x = tabla(
      'Date|Description|Withdrawals|Deposits|Balance\n01/03/2026|POWER BILL|152.59||1\n01/20/2026|GROCERY|98.14||1\n02/16/2026|E-TRANSFER FROM E KENNEDY||500.00|1\n02/18/2026|RETURNED ITEM E KENNEDY|500.00||1',
    );
    assert.match(
      comoVolvio(devueltos(x)[0], x, lector(x.cuerpo, x.titulos), new Date(2027, 0, 5)),
      /^"E-TRANSFER FROM E KENNEDY", 500\.00 on February 16, 2026: it was returned on February 18, 2026 \("RETURNED ITEM E KENNEDY"\)$/,
      'con el mes primero',
    );
  } finally {
    hablarComo(false);
  }
});

test('leer lo avisa: todo el extracto, y también si solo se piden las entradas', () => {
  const raiz = crearKit();
  try {
    const t = tabla(DOS);
    fs.mkdirSync(path.join(raiz, 'bandeja'), { recursive: true });
    fs.writeFileSync(
      path.join(raiz, 'bandeja', 'extracto.csv'),
      [t.titulos, ...t.cuerpo].map((f) => f.join(';')).join('\n'),
    );
    const lee = (...a) => correr('bandeja.mjs', { raiz, argumentos: ['leer', 'extracto.csv', ...a] }).salida;
    for (const dice of [lee(), lee('--donde', 'Entradas>0')])
      assert.match(
        dice,
        /Ojo, se devolvió:\n- «TRANSFERENCIA DE ANA RUIZ», 50000[^]*Esa plata no quedó: no la cuentes\./,
      );
    assert.doesNotMatch(lee('--donde', 'Entradas=100000'), /se devolvió/);
  } finally {
    borrarKit(raiz);
  }
});
