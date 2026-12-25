// Pruebas de lo que se le pide a una tabla sin tocarla: cuentas nuevas, orden, columnas, fórmulas y llevarla a un borrador.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { crearKit, borrarKit, excelDePrograma, RAIZ_SCRIPTS } from './ayuda.mjs';
import { conCalculadas } from '../lib/consulta.mjs';
import { aXlsx } from '../lib/xlsx.mjs';

const correr = (guion, raiz, argumentos, TZ = 'America/Bogota') => {
  const r = spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, guion), ...argumentos], {
    cwd: raiz,
    encoding: 'utf8',
    env: { ...process.env, ATAJO_ABRIR_SIMULAR: '1', TZ },
  });
  return { codigo: r.status, salida: r.stdout, error: r.stderr };
};
const conKit = (hacer) => {
  const raiz = crearKit({ conEspacio: true });
  try {
    return hacer(raiz, (rel, t) => {
      const r = path.join(raiz, rel);
      fs.mkdirSync(path.dirname(r), { recursive: true });
      fs.writeFileSync(r, t);
      return r;
    });
  } finally {
    borrarKit(raiz);
  }
};

const VENTAS =
  'Fecha;Cliente;Cantidad;Precio;Costo;Pagó\n12/01/2027;Ana Ruiz;2;45.000;28.500;sí\n13/01/2027;Beto Paz;1;60.000,50;31.000;\n14/01/2027;Ana Ruiz;12;3.500;1.200;no\nTotal;;;108.500,50;;\n';
const columna = (tabla, nombre, calculos, opciones) => {
  const { hojas, notas } = conCalculadas([{ nombre: 'h', filas: tabla }], calculos, opciones);
  const [titulos, ...filas] = hojas[0].filas;
  return { sale: filas.map((f) => f[titulos.indexOf(nombre)]), titulos, notas: notas.join(' ') };
};

test('una cuenta que no está en la tabla sale en cada fila, y sirve para sumar, filtrar y ordenar', () =>
  conKit((raiz, poner) => {
    const ruta = poner('bandeja/ventas.csv', VENTAS);
    const pide = (...a) => correr('bandeja.mjs', raiz, a);
    const suma = pide(
      'cuenta',
      'ventas.csv',
      '--calcula',
      'Ganancia=([Precio]-[Costo])*[Cantidad]',
      '--suma',
      'Ganancia',
      '--por',
      'Cliente',
    ).salida;
    assert.match(suma, /Suma de «Ganancia»: 89\.600,5/);
    assert.match(suma, /\| Ana Ruiz \| 2 \| 60\.600 \|/);
    assert.match(
      suma,
      /«Ganancia» se calculó así en cada fila: \(\[Precio\]-\[Costo\]\)\*\[Cantidad\]\. Su archivo no cambió\./,
    );
    assert.match(
      pide(
        'leer',
        'ventas.csv',
        '--calcula',
        'Grande=[Precio]>40000',
        '--donde',
        'Grande=TRUE',
        '--columnas',
        'Cliente',
      ).salida,
      /2 de 3 filas cumplen Grande=TRUE/,
      'TRUE es sí',
    );
    const vista = pide(
      'leer',
      'ventas.csv',
      '--calcula',
      'Ganancia=([Precio]-[Costo])*[Cantidad]',
      '--donde',
      'Ganancia>28000',
      '--orden',
      'Ganancia',
      '--al-reves',
      '--columnas',
      'Cliente, Ganancia',
    ).salida;
    assert.match(
      vista,
      /2 de 3 filas cumplen Ganancia>28000\.[\s\S]*\| Cliente \| Ganancia \|\n\|---\|---\|\n\| Ana Ruiz \| 33\.000,00 \|\n\| Beto Paz \| 29\.000,50 \|\n/,
      'la fila del total no entra, y lo calculado se escribe como el resto',
    );
    assert.equal(fs.readFileSync(ruta, 'utf8'), VENTAS, 'su archivo queda igual');
    assert.match(
      pide('leer', 'ventas.csv', '--calcula', 'X=[Presio]*2').error,
      /no hay una columna "Presio"\. Hay: Fecha, Cliente/,
    );
    assert.match(pide('leer', 'ventas.csv', '--calcula', 'X=2*3').error, /no nombra ninguna columna/);
    assert.match(pide('leer', 'ventas.csv', '--calcula', 'Ganancia').error, /--calcula va así/);
    assert.match(pide('leer', 'ventas.csv', '--calcula', 'X=[Cliente]*2').error, /no supe calcular "\[Cliente\]\*2"/);
  }));

test('se escribe como en Excel: en español o en inglés, la fila o la columna entera, y las comillas que se come la consola', () => {
  const t = [
    ['Cliente', 'Valor', 'Pagó'],
    ['Ana', 100, 'sí'],
    ['Beto', 300, ''],
    ['Ana', 100, ''],
  ];
  assert.deepEqual(columna(t, 'Iva', ['Iva=REDONDEAR([Valor]*19%;0)']).sale, [19, 57, 19]);
  assert.deepEqual(
    columna(t, 'Parte', ['Parte=[Valor]/SUM([Valor])']).sale,
    [0.2, 0.6, 0.2],
    'SUM([Valor]) es la columna entera',
  );
  assert.deepEqual(columna(t, 'Veces', ['Veces=CONTAR.SI([Cliente];[@Cliente])']).sale, [2, 1, 2]);
  assert.deepEqual(
    columna(t, 'Veces', ['Veces=COUNTIF([Cliente],[Cliente])']).sale,
    [2, 1, 2],
    'el criterio es el de la fila, aunque no lleve @',
  );
  assert.deepEqual(
    columna(t, 'Doble', ['Más=SUM([Valor],10)', 'Doble=[Más]*2']).sale,
    [220, 620, 220],
    'una se apoya en la otra, y con dos partes SUM es de la fila',
  );
  assert.deepEqual(columna(t, 'Estado', ['Estado=IF([Pagó]="","debe","al día")']).sale, ['al día', 'debe', 'debe']);
  assert.deepEqual(
    columna(t, 'Estado', ['Estado=IF([Pagó]=,debe,al día)']).sale,
    ['al día', 'debe', 'debe'],
    'así llega desde la consola de Windows',
  );
  assert.deepEqual(
    columna(t, 'Grande', ['Grande=[Valor]>=300']).sale,
    ['no', 'sí', 'no'],
    'sin comillas también se puede preguntar',
  );
  // un sí o un no se pregunta solo, lo haya calculado Atajo o lo haya escrito ella
  assert.deepEqual(columna(t, 'Va', ['Grande=[Valor]>=300', 'Va=IF(AND([Grande],NOT([Pagó])),"cobrar","")']).sale, [
    '',
    'cobrar',
    '',
  ]);
  assert.deepEqual(columna(t, 'Va', ['Va=IF([Pagó],"al día","debe")']).sale, ['al día', 'debe', 'debe']);
  const otra = columna(t, 'Valor', ['Valor=[Valor]*2']);
  assert.deepEqual(
    [otra.sale, otra.titulos.length],
    [[200, 600, 200], 3],
    'con el mismo nombre toma el puesto de la que estaba',
  );
  const mal = columna(
    [
      ['a', 'b'],
      ['x', 5],
      ['7', 0],
      ['8', 2],
    ],
    'c',
    ['c=[a]/[b]'],
  );
  assert.deepEqual(mal.sale, ['', '', 4]);
  assert.match(mal.notas, /2 filas sin «c»: la cuenta no da/);
});

test('la columna se entiende aunque venga sin corchetes, y una hora menos otra da una hora', () => {
  const tabla = [
    ['Prioridad', 'A tiempo?', 'Estado', 'Pagado', 'Entra', 'Sale'],
    ['U', 'Y', 'Pagado', 'x', '08:00', '16:30'],
    ['E', 'N', 'Debe', '', '09:15', '12:00'],
  ];
  for (const [nombre, cuenta, da] of [
    ['K', 'Prioridad&[A tiempo?]', ['UY', 'EN']],
    ['D', 'IF(Prioridad="E",1,WORKDAY(DATE(2027,1,4),5))', ['2027-01-11', 1]],
    ['T', 'IF(prioridad="U","A tiempo?",A tiempo?)', ['A tiempo?', 'N']],
    ['P', 'IF([Estado]=Pagado,1,0)', [1, 0]],
    ['N', '1', [1, 1]],
    ['Dura', '[Sale]-[Entra]', ['08:30', '02:45']],
    ['Horas', '(Sale-Entra)*24', [8.5, 2.75]],
    ['Media', 'Sale-TIME(0,35,0)', ['15:55', '11:25']],
    ['H', 'HOUR(Sale)', [16, 12]],
  ])
    assert.deepEqual(columna(tabla, nombre, [`${nombre}=${cuenta}`]).sale, da, cuenta);
});

test('las fechas: días hábiles con sus festivos, un vencimiento, y la que falta no es el año 1900', () =>
  conKit((raiz, poner) => {
    poner(
      'bandeja/pedidos.csv',
      'Pedido,Recibido,Listo\nA,2026-12-22,2026-12-28\nB,2026-12-22,2026-12-29\nC,2026-12-23,\n',
    );
    const pide = (zona, ...a) => correr('bandeja.mjs', raiz, a, zona).salida;
    const dias = pide(
      'Europe/Madrid',
      'leer',
      'pedidos.csv',
      '--calcula',
      'Días=DIAS.LAB([Recibido];[Listo])-1',
      '--columnas',
      'Pedido, Días',
    );
    assert.match(dias, /\| A \| 4 \|\n\| B \| 5 \|\n\| C \|\s+\|/);
    assert.match(dias, /1 fila sin «Días»: le falta una fecha\.\nOjo: no sé los festivos de su país/);
    assert.match(
      pide(
        'Europe/Madrid',
        'leer',
        'pedidos.csv',
        '--calcula',
        'Días=NETWORKDAYS([Recibido],[Listo])-1',
        '--columnas',
        'Pedido, Días',
        '--festivos',
        '2026-12-25',
      ),
      /\| A \| 3 \|\n\| B \| 4 \|/,
    );
    const enColombia = pide(
      'America/Bogota',
      'cuenta',
      'pedidos.csv',
      '--calcula',
      'A tiempo=[Listo]<=WORKDAY([Recibido],3)',
      '--por',
      'A tiempo',
    );
    assert.match(enColombia, /\| sí \| 1 \|\n\| no \| 1 \|/);
    assert.match(enColombia, /Tampoco cuentan los festivos de Colombia/);
    assert.match(
      pide(
        'America/Bogota',
        'leer',
        'pedidos.csv',
        '--calcula',
        'Vence=[Recibido]+30',
        '--columnas',
        'Pedido, Vence',
        '--orden',
        'Vence',
      ),
      /\| A \| 2027-01-21 \|\n\| B \| 2027-01-21 \|\n\| C \| 2027-01-22 \|/,
    );
    const seguidos = pide(
      'Europe/Madrid',
      'leer',
      'pedidos.csv',
      '--calcula',
      'Días=NETWORKDAYS([Recibido],[Listo],DATE(2026,12,24),DATE(2026,12,25))-1',
      '--columnas',
      'Pedido, Días',
    );
    assert.match(seguidos, /\| A \| 2 \|\n\| B \| 3 \|/, 'los festivos, uno tras otro, cuentan todos');
    assert.doesNotMatch(seguidos, /festivos de su país/);
    assert.match(
      correr('bandeja.mjs', raiz, [
        'leer',
        'pedidos.csv',
        '--calcula',
        'D=NETWORKDAYS([Recibido],[Listo])',
        '--festivos',
        'navidad',
      ]).error,
      /una fecha va así: 2027-01-12, no "navidad"/,
    );
  }));

test('si pide algo que en esa columna nadie escribió, se le dice qué hay; si sí está, nada', () =>
  conKit((raiz, poner) => {
    poner(
      'bandeja/arreglos.csv',
      `Orden,Estado,Costo\n${Array.from({ length: 12 }, (_, i) => `A${i},${i % 3 ? 'Listo' : 'Pendiente'},${i}000`).join('\n')}\n`,
    );
    const pide = (...a) => correr('bandeja.mjs', raiz, a).salida;
    const HAY = 'En «Estado» no hay «Completado». Hay: Listo, Pendiente.';
    assert.ok(
      pide('leer', 'arreglos.csv', '--donde', 'Estado!=Completado').includes(
        `12 de 12 filas cumplen Estado!=Completado. ${HAY}\n`,
      ),
    );
    assert.ok(
      pide('leer', 'arreglos.csv', '--donde', 'Estado=Completado').includes(
        `0 de 12 filas cumplen Estado=Completado. ${HAY}`,
      ),
    );
    assert.ok(pide('cuenta', 'arreglos.csv', '--donde', 'Estado~Completado', '--suma', 'Costo').includes(HAY));
    for (const a of [
      ['leer', 'arreglos.csv', '--donde', 'Estado=listo'],
      ['leer', 'arreglos.csv', '--donde', 'Estado~pend'],
      ['leer', 'arreglos.csv', '--donde', 'Orden=A99'],
      ['leer', 'arreglos.csv', '--donde', 'Costo>90000'],
    ])
      assert.doesNotMatch(pide(...a), /no hay «/, a.at(-1));
  }));

test('con --hoja, la cuenta se saca solo en esa hoja', () =>
  conKit((raiz, poner) => {
    poner(
      'bandeja/libro.xlsx',
      excelDePrograma({
        Resumen: [
          ['Qué', 'Vale'],
          ['caja', 1],
          ['banco', 2],
        ],
        Pagos: [
          ['A', 'Valor', 'Abono'],
          ['Ana', 100, 40],
          ['Luis', 80, 80],
        ],
      }),
    );
    const pide = (...a) =>
      correr('bandeja.mjs', raiz, [
        'cuenta',
        'libro.xlsx',
        '--calcula',
        'Debe=[Valor]-[Abono]',
        '--suma',
        'Debe',
        ...a,
      ]);
    assert.match(pide('--hoja', 'Pagos').salida, /Hoja «Pagos», 2 de 2 filas\.\nSuma de «Debe»: 60/);
    assert.match(pide('--hoja', 'Resumen').error, /no hay una columna "Valor"\. Hay: Qué, Vale/);
  }));

test('una lista larga pasa al borrador sin volverla a escribir, y si cambia se trae otra vez', () =>
  conKit((raiz, poner) => {
    const filas = [
      ['Nombre', 'Apellido', 'Viene', 'Mesa', 'Abono'],
      ['Zoe', 'Ávila', 'sí', 10, 1200000],
      ['Luis', 'Zapata', 'no', 2, 0],
      ['Ana', 'Ñáñez', 'sí', 2, 350000],
      ['Mar|ia', 'Avila', 'sí', 9, 80000],
    ];
    poner('bandeja/invitados.xlsx', excelDePrograma({ Lista: filas }));
    const pide = (...a) => correr('bandeja.mjs', raiz, ['leer', 'invitados.xlsx', ...a]);
    const lista = [
      '--donde',
      'Viene=sí',
      '--columnas',
      'Quién=Nombre+Apellido, Mesa, Abono',
      '--orden',
      'Apellido, Nombre',
    ];
    const { salida } = pide(...lista, '--en', 'proyectos/La Boda/lista de mesas.md');
    assert.match(
      salida,
      /^3 de 4 filas cumplen Viene=sí\. Quedó la tabla en mis-cosas\/proyectos\/la-boda\/lista-de-mesas\.md, por «Apellido, Nombre»\.\nPrimera: Mar\\\|ia Avila · 9 · 80\.000\. Última: Ana Ñáñez · 2 · 350\.000\./,
    );
    const borrador = path.join(raiz, 'mis-cosas/proyectos/la-boda/lista-de-mesas.md');
    const dice = () => fs.readFileSync(borrador, 'utf8');
    assert.equal(
      dice(),
      '# Lista de mesas\n\n<!-- tabla de invitados.xlsx, Viene=sí -->\n| Quién | Mesa | Abono |\n|---|---|---|\n| Mar\\|ia Avila | 9 | 80.000 |\n| Zoe Ávila | 10 | 1.200.000 |\n| Ana Ñáñez | 2 | 350.000 |\n',
    );
    fs.writeFileSync(
      borrador,
      `${dice().replace('# Lista de mesas', '# Dónde se sienta cada uno')}\nGracias por venir.\n`,
    );
    poner(
      'bandeja/invitados.xlsx',
      excelDePrograma({ Lista: filas.map((f) => (f[0] === 'Ana' ? [...f.slice(0, 3), 7, 350000] : f)) }),
    );
    assert.match(
      pide(...lista, '--en', 'proyectos/la-boda/lista-de-mesas.md').salida,
      /Cambié la tabla que ya estaba en/,
    );
    assert.match(
      dice(),
      /^# Dónde se sienta cada uno\n\n<!-- tabla de invitados\.xlsx, Viene=sí -->\n(?:\|.*\n){4}\| Ana Ñáñez \| 7 \| 350\.000 \|\n\nGracias por venir\.\n$/,
      'lo que ella escribió alrededor sigue ahí',
    );
    poner('mis-cosas/proyectos/la-boda/carta.md', '# Carta\n\nEstos son:\n\n{{tabla}}\n\nUn saludo.\n');
    assert.match(
      pide('--columnas', 'Nombre', '--en', 'proyectos/la-boda/carta.md').salida,
      /^4 filas\. Puse la tabla en /,
    );
    assert.match(
      fs.readFileSync(path.join(raiz, 'mis-cosas/proyectos/la-boda/carta.md'), 'utf8'),
      /Estos son:\n\n<!-- tabla de invitados\.xlsx -->\n\| Nombre \|\n[\s\S]*\n\nUn saludo\.\n$/,
    );
    for (const mal of ['../afuera.md', 'scripts/x.md', 'proyectos/x.md', 'proyectos/boda/x.txt', 'bandeja/x.md'])
      assert.equal(pide('--en', mal).codigo, 1, mal);
    assert.match(pide('--donde', 'Mesa=99', '--en', 'proyectos/la-boda/nada.md').error, /0 de 4 filas cumplen/);
    assert.ok(!fs.existsSync(path.join(raiz, 'mis-cosas/proyectos/la-boda/nada.md')));
  }));

test('dice con qué fórmula sale cada columna, y dónde alguien escribió la cifra a mano', () =>
  conKit((raiz, poner) => {
    const filas = [
      ['Producto', 'Cantidad', 'Precio', 'Total'],
      ...Array.from({ length: 6 }, (_, i) => [`P${i}`, i + 1, 100, i === 3 ? 999 : `=B${i + 2}*C${i + 2}`]),
      ['Total', '', '', '=SUM(D2:D7)'],
    ];
    poner('bandeja/cuentas.xlsx', excelDePrograma({ Hoja: filas }));
    poner(
      'bandeja/plano.xlsx',
      aXlsx([
        {
          nombre: 'x',
          filas: [
            ['a', 'b'],
            ['1', '2'],
          ],
        },
      ]),
    );
    poner('bandeja/lista.csv', 'a,b\n1,2\n');
    const { salida } = correr('bandeja.mjs', raiz, ['leer', 'cuentas.xlsx', '--formulas']);
    assert.match(
      salida,
      /- D2:D4, D6:D7 «Total»: =B2\*C2 → 100, 200, 300… \(ojo: escrita a mano, sin fórmula, en D5\)/,
    );
    assert.match(salida, /- D8 «Total»: =SUM\(D2:D7\) → 2699/);
    assert.match(correr('bandeja.mjs', raiz, ['leer', 'plano.xlsx', '--formulas']).salida, /No tiene fórmulas/);
    assert.match(correr('bandeja.mjs', raiz, ['leer', 'lista.csv', '--formulas']).salida, /se ven en un Excel/);
    poner(
      'mis-cosas/proyectos/x/tabla.md',
      '# Cuentas\n\n| Qué | Valor |\n|---|---|\n| A | 1.500 |\n| B | 2.500 |\n| Total | 4.000 |\n',
    );
    assert.match(
      correr('entregar.mjs', raiz, ['mis-cosas/proyectos/x/tabla.md', '--como', 'excel', '--sin-abrir']).salida,
      /Los totales quedaron con fórmula: B4 «Total, Valor»: =SUM\(B2:B3\) → 4000\./,
    );
  }));
