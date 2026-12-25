// Pruebas de lo que sale en Word, PDF y Excel. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { crearKit, borrarKit, RAIZ_SCRIPTS } from './ayuda.mjs';
import { comoTexto, leerDocumento, soloTexto, tituloEnDos, tonos } from '../lib/documento.mjs';
import { aDocx } from '../lib/docx.mjs';
import { aPagina, comoCabe } from '../lib/documento-html.mjs';
import { aLaMedida } from '../lib/cartel.mjs';
import { aXlsx, formulasDudosas, leerCsv } from '../lib/xlsx.mjs';
import { calcular, deTextos } from '../lib/formulas.mjs';
import { esTotal, lector, leerCifra, revisarDocumento, revisarSumas, revisarTablas } from '../lib/numeros.mjs';
import { hablarComo } from '../lib/idiomas.mjs';
import { crearZip, abrirZip } from '../lib/zip.mjs';
import { leerDoc, leerHojas } from '../lib/leer-doc.mjs';
import { navegador } from '../lib/imprimir.mjs';
import { comoTitulo } from '../lib/nombres.mjs';
import { estado } from '../lib/tablero.mjs';
import { entregar } from '../entregar.mjs';

const correr = (raiz, argumentos, env = {}) => {
  const r = spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'entregar.mjs'), ...argumentos], {
    cwd: raiz,
    encoding: 'utf8',
    env: { ...process.env, ATAJO_ABRIR_SIMULAR: '1', ...env },
  });
  return { codigo: r.status, salida: r.stdout, error: r.stderr };
};
const conKit = async (hacer) => {
  const raiz = crearKit({ conEspacio: true });
  try {
    await hacer(raiz, (rel, t) => {
      const r = path.join(raiz, rel);
      fs.mkdirSync(path.dirname(r), { recursive: true });
      fs.writeFileSync(r, t);
      return rel;
    });
  } finally {
    borrarKit(raiz);
  }
};
const ultima = (raiz) => {
  const de = (x) => fs.statSync(path.join(raiz, 'entregas', x)).mtimeMs;
  return entregas(raiz)
    .sort((a, b) => de(a) - de(b))
    .at(-1);
};
const entregas = (raiz) =>
  fs.existsSync(path.join(raiz, 'entregas'))
    ? fs
        .readdirSync(path.join(raiz, 'entregas'))
        .filter((x) => path.extname(x) && x !== 'LEEME.txt')
        .sort()
    : [];
const textoDe = (bloques) =>
  bloques
    .map((b) =>
      b.en
        ? soloTexto(b.en)
        : b.filas
          ? b.filas.map((f) => f.map(soloTexto).join('|')).join('/')
          : b.items
            ? b.items.map((i) => soloTexto(i.en)).join('/')
            : b.t,
    )
    .join('\n');

const COTIZACION = `# Cotización para Óptica Claro

Señores
Óptica Claro
Bogotá

Van las fotos de **doce** productos, como quedamos el [fecha].

| Qué | Cantidad | Valor |
|---|---|---|
| Sesión de fotos | 1 | $ 900.000 |
| Retoque | 12 | $ 300.000 |
| Total | | $ 1.200.000 |

- Incluye transporte
- Se entrega en *cinco* días

| ____ | ____ |
|---|---|
| Camila Rojas | Óptica Claro |

<!-- solo para ti -->

Mi costo real es de $ 400.000.
`;

test('lo de "solo para ti" no se lee, los datos que faltan se avisan y una carta conserva sus renglones', () => {
  const d = leerDocumento(COTIZACION);
  assert.equal(d.titulo, 'Cotización para Óptica Claro');
  assert.deepEqual(d.faltan, ['[fecha]']);
  const t = textoDe(d.bloques);
  assert.doesNotMatch(t, /costo real/);
  assert.equal(d.bloques[1].en.filter((x) => x.salto).length, 2, 'tres renglones');
  assert.deepEqual(d.bloques.find((b) => b.t === 'tabla').lados, ['izquierda', 'derecha', 'derecha']);
  assert.equal(d.bloques.filter((b) => b.firmas).length, 1);
  for (const marca of ['<!-- for you only: notes -->', '<!-- Solo para ti: de aquí para abajo no sale -->'])
    assert.doesNotMatch(textoDe(leerDocumento(`Hola\n\n${marca}\n\nsecreto`).bloques), /secreto/);
});

test('la marca de las notas corta aunque se escriba de otra forma, y se dice; las otras notas no cortan', () =>
  conKit((raiz, poner) => {
    const de = (marca) => {
      const d = leerDocumento(`Hola\n\n${marca}\n\nsecreto`);
      return [/secreto/.test(textoDe(d.bloques)), d.corte];
    };
    for (const m of ['<!-- sólo para ti -->', '<!-- SOLO PARA TI: costos -->', '<!--for you only-->'])
      assert.deepEqual(de(m), [false, ''], m);
    for (const m of [
      'Solo para mí',
      'solo para usted: costos',
      'Only for me',
      'just for you',
      'for your eyes only',
      'notas internas',
      'Privado',
      'internal: margin',
      'mis notas',
      'no sale',
    ])
      assert.deepEqual(de(`<!-- ${m} -->`), [false, m], m);
    for (const m of [
      'Borrador v2: falta que Ana lo revise. No enviar.',
      "Draft v1. Don't send.",
      'Parte A: lo que verá el cliente',
      'solo para el cliente',
      'plantilla: sin llenar',
      'borrador: no se ha enviado',
      'internacional',
    ])
      assert.deepEqual(de(`<!-- ${m} -->`), [true, ''], m);
    const md = poner(
      'mis-cosas/proyectos/carta/carta.md',
      '# Hola\n\nTexto\n\n<!-- Notas internas -->\n\nMi margen es de 40 %.\n',
    );
    assert.match(correr(raiz, [md, '--sin-abrir']).salida, /Lo que sigue a «Notas internas» no salió/);
    assert.doesNotMatch(leerDoc(path.join(raiz, 'entregas', entregas(raiz)[0])).texto, /margen/);
  }));

test('"+ 19 % IVA" conserva su signo y su renglón', () => {
  assert.equal(
    comoTexto(leerDocumento('Valor: $ 1.000.000\n+ 19 % IVA\n+ domicilio $ 8.000').bloques),
    'Valor: $ 1.000.000\n+ 19 % IVA\n+ domicilio $ 8.000',
  );
});

test('una columna de cifras va a la derecha aunque diga «Gratis» en una casilla o traiga la unidad; una de textos, no', () => {
  const lados = (md) =>
    leerDocumento(md)
      .bloques[0].lados.map((x) => x[0])
      .join('');
  assert.equal(
    lados(
      '| Qué | Cantidad | Valor |\n|---|---|---|\n| Almuerzo | 45 | $ 19.000 |\n| Piso | 152 m2 | $ 118.000 |\n| Domicilio | 1 | Gratis |',
    ),
    'idd',
  );
  assert.equal(
    lados('| Día | Qué |\n|---|---|\n| 6 enero | Taller |\n| Lunes | 3 |'),
    'ii',
    'una fecha no es una cifra',
  );
  assert.equal(lados('| Nota | Detalle |\n|---|---|\n| 3 | Se entregó tarde y sin portada |\n| 4 | 12 |'), 'di');
});

test('una tabla ancha cabe en la hoja: letra más chica, hoja acostada y, si ni así, se dice', () => {
  const tabla = (n) =>
    leerDocumento(
      `| Producto |${' Valor |'.repeat(n)}\n|---|${'---|'.repeat(n)}\n| Torta |${' $ 1.200.000 |'.repeat(n)}\n`,
    );
  const como = (n) => {
    const c = comoCabe(tabla(n), 'carta');
    return [c.acostada, c.apretada];
  };
  assert.deepEqual(
    [como(3), como(11), como(20)],
    [
      [false, false],
      [true, false],
      [true, true],
    ],
  );
  assert.doesNotMatch(aPagina(tabla(3)), /landscape|<table style/);
  assert.match(aPagina(tabla(11)), /size: letter landscape[\s\S]*<table style="font-size: [78][.\d]*pt;">/);
  assert.match(
    aPagina(leerDocumento('| Enlace |\n|---|\n| https://ejemplo.com/una/direccion/muy/larga/que/no/cabe |\n')),
    /overflow-wrap: anywhere/,
  );
});

test('un borrador o un CSV guardado por Excel en Windows conserva sus tildes', () =>
  conKit((raiz, poner) => {
    const md = poner('mis-cosas/proyectos/carta/carta.md', Buffer.from('# Cotización\n\nAño y ñandú.\n', 'latin1'));
    const csv = poner('mis-cosas/proyectos/lista/lista.csv', Buffer.from('Nombre;Año\nNúñez;2026\n', 'latin1'));
    for (const x of [md, csv]) assert.equal(correr(raiz, [x, '--sin-abrir']).codigo, 0);
    const leido = entregas(raiz)
      .map((x) => leerDoc(path.join(raiz, 'entregas', x)).texto)
      .join('\n');
    for (const x of ['Cotización', 'Año y ñandú.', '| Núñez | 2026 |']) assert.ok(leido.includes(x), `${x}\n${leido}`);
  }));

test('las cifras se leen como las escribe la gente', () => {
  for (const [t, v] of [
    ['$ 1.200.000', 1200000],
    ['1,234.50', 1234.5],
    ['45 %', 0.45],
    ['(300)', -300],
    ['COP 90.000', 90000],
    ['3,5', 3.5],
    ['22/12/2026', 46378],
  ])
    assert.equal(leerCifra(t)?.v, v, t);
  for (const t of ['300 123 4567 ext', '0045', '+57 300', 'por definir', '31/02/2026', ''])
    assert.equal(leerCifra(t), null, t);
  const { malas, buenas } = revisarSumas([
    ['A', '100'],
    ['B', '200'],
    ['Subtotal', '300'],
    ['IVA', '57'],
    ['Descuento', '50'],
    ['Total', '307'],
  ]);
  assert.deepEqual([malas.length, buenas.length], [0, 2]);
  assert.match(
    revisarDocumento(leerDocumento('| Qué | Valor |\n|---|---|\n| A | $ 100 |\n| B | $ 200 |\n| Total | $ 350 |'))
      .sumas[0],
    /Total de «Valor» dice \$ 350 y la suma da \$ 300/,
  );
});

/** Lo que se lee de una columna, y lo que quedaría por preguntar. */
const columna = (celdas, titulo = 'Kilos') => {
  const leer = lector(
    celdas.map((x) => [x]),
    [titulo],
  );
  return { v: celdas.map((x) => leer(x, 0)?.v), dia: celdas.map((x) => leer.fecha(x, 0)), dudas: leer.dudas() };
};
const enIngles = (hacer) => {
  const zona = process.env.TZ;
  process.env.TZ = 'America/New_York';
  hablarComo(true);
  try {
    return hacer();
  } finally {
    hablarComo(false);
    if (zona === undefined) delete process.env.TZ;
    else process.env.TZ = zona;
  }
};

test('miles o decimales lo dice la columna; si no lo dice nadie, se pregunta', () => {
  assert.equal(leerCifra('0.375').v, 0.375, 'nadie escribe los miles con un cero adelante');
  assert.equal(leerCifra(2.125).v, 2.125, 'un número ya es un número');
  assert.deepEqual([columna(['2.125', '1.5']).v, columna(['2.125', '1.5']).dudas], [[2.125, 1.5], []]);
  assert.deepEqual([columna(['1.200', '1.200.000']).v, columna(['1.200', '1.200.000']).dudas], [[1200, 1200000], []]);
  assert.deepEqual(columna(['$ 1.200', '$ 300.000'], 'Valor'), { v: [1200, 300000], dia: ['', ''], dudas: [] });
  const sola = columna(['2.125', '3.250']);
  assert.deepEqual(sola.v, [2125, 3250]);
  assert.match(
    sola.dudas[0],
    /no es claro si "2\.125" en «Kilos» lleva miles o decimales: lo leí en miles\. Pregúntale/,
  );
  // Lo que valen los pesos no lo decide la columna de al lado
  const leer = lector(
    [
      ['$ 2.125', '1.5'],
      ['$ 300', '1.250'],
    ],
    ['Valor', 'Kilos'],
  );
  assert.deepEqual([leer('$ 2.125', 0).v, leer('1.250', 1).v], [2125, 1.25]);
});

test('día o mes primero lo dice la columna; en inglés, si nadie lo dice, se pregunta', () => {
  assert.deepEqual(columna(['12/3/2026', '12/25/2026']).dia, ['2026-12-03', '2026-12-25']);
  assert.deepEqual(columna(['11/10/2026']), { v: [leerCifra('2026-10-11').v], dia: ['2026-10-11'], dudas: [] });
  enIngles(() => {
    assert.deepEqual(columna(['05/12/2026', '15/12/2026']).dia, ['2026-12-05', '2026-12-15']);
    const sola = columna(['11/10/2026'], 'Date');
    assert.deepEqual(sola.dia, ['2026-11-10']);
    assert.match(
      sola.dudas[0],
      /isn't clear if "11\/10\/2026" in "Date" starts with the day or the month: I read it as 2026-11-10/,
    );
  });
});

test('un total por partes, un descuento en inglés o un cliente que se llama Total no son sumas malas', () => {
  const da = (filas) => revisarSumas(filas).malas.map((m) => `${m.nombre}: ${m.da}`);
  const partes = (transporte, total) => [
    ['Pan', '100'],
    ['Queso', '200'],
    ['Subtotal comida', '300'],
    ['Bus', '50'],
    ['Taxi', '70'],
    ['Subtotal transporte', transporte],
    ['Total', total],
  ];
  assert.deepEqual(da(partes('120', '420')), []);
  assert.deepEqual(da(partes('130', '430')), ['Subtotal transporte: 120']);
  assert.deepEqual(
    da([
      ['Work', '100'],
      ['Discount', '20'],
      ['Total', '80'],
    ]),
    [],
  );
  assert.deepEqual(
    da([
      ['A', '100'],
      ['B', '200'],
      ['Total', '300'],
      ['Anticipo', '50'],
      ['Total a pagar', '250'],
    ]),
    [],
  );
  assert.deepEqual(
    da([
      ['Anticipo', '100'],
      ['Saldo', '200'],
      ['Total', '300'],
    ]),
    [],
  );
  const energia = [
    ['Total Energies', '100'],
    ['Ana', '200'],
    ['Total', '300'],
    ['Total enero', '300'],
  ];
  assert.deepEqual(
    energia.map((f) => esTotal(f, energia)),
    [false, false, true, true],
  );
  enIngles(() =>
    assert.match(
      revisarTablas([
        [
          ['Item', 'Price'],
          ['A', '$100'],
          ['B', '$200'],
          ['Total', '$350'],
        ],
      ]).sumas[0],
      /^Total in "Price" says \$ 350 but it adds up to \$ 300$/,
    ),
  );
});

test('las fórmulas se calculan como en Excel, y las que no se conocen se dejan quietas', () => {
  const filas = [
    ['a', 'v'],
    ['x', '1.500'],
    ['y', '2.500'],
    ['z', '=SUM(B2:B3)'],
    ['w', '=B5+1'],
  ];
  const hoja = deTextos(filas, (x) => x.slice(1), leerCifra);
  const f = (t) => calcular(t, hoja);
  assert.deepEqual(
    [
      f('SUM(B2:B3)'),
      f('B4*2'),
      f('AVERAGE(B2:B3)'),
      f('(B2+B3)/4-50%'),
      f('IF(B2>1,1,2)'),
      f('B5'),
      f('SUM(B2:'),
      f('OFFSET(B2,1,0)'),
    ],
    [4000, 8000, 2000, 999.5, 1, null, null, null],
  );
  assert.deepEqual([f('ROUND(1.005,2)'), f('A2+B2')], [1.01, null], 'como redondea Excel, y sin sumar un texto');
  assert.deepEqual(
    [
      f('IF(B9=0,"",B2/B9)'),
      f('IFERROR(B2/B9,"-")'),
      f('COUNTIF(A2:A4,"x")'),
      f('SUMIF(B2:B3,">2000")'),
      f('SUMIFS(B2:B3,A2:A3,"<>y")'),
      f('VLOOKUP("Y",A2:B4,2,FALSE)'),
      f('A2&" y "&A3'),
      f('SUM(B:B)'),
    ],
    ['', '-', 1, 2500, 1500, 2500, 'x y y', null],
    'un SI no pasa por el lado que no toca',
  );
  // Comparadas con Excel de verdad el 23-dic-2026: 70 de 70
  const datos = [
    ['Ana', 31, 'Cali', 46388],
    ['Beto', 25, 'Bogotá', 46393],
    ['Carla', 42, 'cali', 46053],
  ];
  const en = (t) => calcular(t, { alto: () => 3, corre: 0, valor: (k, j) => datos[j]?.[k] ?? null });
  assert.deepEqual(
    [
      'ROWS(B1:B3)-1',
      'COLUMNS(A1:D3)',
      'MEDIAN(B1:B3)',
      'LARGE(B1:B3,2)',
      'SMALL(B1:B3,1)',
      'MAXIFS(B1:B3,C1:C3,"Cali")',
      'MINIFS(B1:B3,C1:C3,"Pasto")',
      'AVERAGEIFS(B1:B3,C1:C3,"Cali")',
    ].map(en),
    [2, 4, 31, 31, 25, 42, 0, 36.5],
  );
  assert.deepEqual(
    [
      'INDEX(B1:B3,MATCH("carla",A1:A3,0))',
      'INDEX(A1:D3,2,3)',
      'IFERROR(INDEX(B1:B3,MATCH("Zoe",A1:A3,0)),"no está")',
      'XLOOKUP("Beto",A1:A3,B1:B3)',
      'XLOOKUP("Zoe",A1:A3,B1:B3,"nadie")',
      'MATCH("Ana",A1:A3)',
      'MATCH("a*",A1:A3,0)',
    ].map(en),
    [42, 'Bogotá', 'no está', 25, 'nadie', null, null],
    'lo que no se sabe hacer igual, se deja quieto',
  );
  // Días hábiles y antigüedad, contra Excel de verdad el 23-dic-2026: 155 de 155, y las 10 que se le dejan a él son DATEDIF con "MD" y "YD"
  assert.deepEqual(
    [
      'NETWORKDAYS(46388,46400)',
      'NETWORKDAYS(46400,46388)',
      'NETWORKDAYS(46388,46400,46393)',
      'NETWORKDAYS.INTL(46388,46400,11)',
      'NETWORKDAYS.INTL(46388,46400,"0000011")',
      'NETWORKDAYS(46390,46391)',
      'WORKDAY(46388,5)',
      'WORKDAY(46391,-1)',
      'WORKDAY(46390,0)',
      'WORKDAY.INTL(46388,5,11)',
      'WORKDAY.INTL(46388,4,"1111111")',
    ].map(en),
    [9, -9, 8, 11, 9, 1, 46395, 46388, 46390, 46394, null],
  );
  assert.deepEqual(
    [
      'DATEDIF(44620,46446,"Y")',
      'DATEDIF(46053,46081,"m")',
      'DATEDIF(46022,46388,"YM")',
      'DATEDIF(46022,46388,"D")',
      'DATEDIF(46388,46000,"Y")',
      'DATEDIF(46022,46388,"MD")',
    ].map(en),
    [5, 0, 0, 366, null, null],
  );
  assert.deepEqual(
    [
      'EDATE(46053,1)',
      'EOMONTH(D1,0)',
      'WEEKDAY(D1,2)',
      'WEEKDAY(D2)',
      'DAYS(D2,D1)',
      'RIGHT("Cabaña 12",2)',
      'MID("Cabaña",3,2)',
      'ROUND(PMT(0.02,12,1000000),0)',
    ].map(en),
    [46081, 46418, 5, 4, 5, '12', 'ba', -94560],
  );
});

test('un zip se arma y se lee igual, con tildes, y no se cree lo que dice que pesa', () =>
  conKit((raiz) => {
    const ruta = path.join(raiz, 'x.zip');
    fs.writeFileSync(
      ruta,
      crearZip([
        { nombre: 'canción.txt', datos: 'ñandú '.repeat(200) },
        { nombre: 'b', datos: Buffer.from([1, 2, 3]) },
      ]),
    );
    const z = abrirZip(ruta);
    assert.deepEqual(
      z.nombres.map((x) => x.nombre),
      ['canción.txt', 'b'],
    );
    assert.equal(z.texto('canción.txt'), 'ñandú '.repeat(200));
    assert.deepEqual([...z.leer('b')], [1, 2, 3]);
    assert.equal(z.leer('no'), null);
    z.cerrar();
    const corto = abrirZip(ruta, { tope: 100 });
    assert.throws(() => corto.leer('canción.txt'), /demasiado grande/);
    corto.cerrar();
    fs.writeFileSync(ruta, 'no soy un zip');
    assert.throws(() => abrirZip(ruta), /no es un archivo comprimido/);
  }));

test('Word: lo que se escribe es lo que se vuelve a leer', () =>
  conKit((raiz) => {
    const ruta = path.join(raiz, 'x.docx');
    const doc = leerDocumento(`${COTIZACION.split('<!--')[0]}\n1. Uno & <dos>\n2. Dos\n\n> Una cita\n\n- [x] Hecho\n`);
    fs.writeFileSync(ruta, aDocx(doc, { hoja: 'carta', color: '0e7c5b', pie: 'Camila & Cía.' }));
    const { tipo, texto } = leerDoc(ruta);
    assert.equal(tipo, 'Word');
    for (const parte of [
      'Cotización para Óptica Claro',
      'Van las fotos de doce productos',
      '| Sesión de fotos | 1 | $ 900.000 |',
      '- Incluye transporte',
      'Uno & <dos>',
      'Una cita',
      'Hecho',
    ])
      assert.ok(texto.includes(parte), `falta: ${parte}\n${texto}`);
    // Cada parte del Word es un XML bien cerrado
    const z = abrirZip(ruta);
    for (const { nombre } of z.nombres.filter((x) => /\.(?:xml|rels)$/.test(x.nombre))) {
      const abiertas = [];
      for (const [, cierra, etiqueta, sola] of z.texto(nombre).matchAll(/<(\/?)([\w:]+)(?:\s[^>]*?)?(\/?)>/g)) {
        if (cierra) assert.equal(abiertas.pop(), etiqueta, nombre);
        else if (!sola) abiertas.push(etiqueta);
      }
      assert.deepEqual(abiertas, [], nombre);
    }
    z.cerrar();
  }));

test('Excel: cifras que se suman, códigos como texto y ninguna fórmula de afuera', () =>
  conKit((raiz) => {
    const ruta = path.join(raiz, 'x.xlsx');
    fs.writeFileSync(
      ruta,
      aXlsx([
        {
          nombre: 'Ventas',
          filas: [
            ['Cliente', 'Teléfono', 'Fecha', 'Valor'],
            ['Óptica', '3001234567', '2026-12-01', '$ 900.000'],
            ['=HYPERLINK("https://malo.example/?"&D2,"ver")', '0045', '15/12/2026', '$ 300.000'],
            ["=cmd|' /c calc'!A1", '1', '2026-12-16', '=SUMA(D2:D3)'],
            ['=WEBSERVICE("https://malo.example")', '2', '', '$ 0'],
            ['Total', '', '', '$ 1.200.000'],
          ],
        },
      ]),
    );
    const z = abrirZip(ruta);
    const hoja = z.texto('xl/worksheets/sheet1.xml');
    z.cerrar();
    assert.deepEqual(
      [...hoja.matchAll(/<f>([^<]*)<\/f>/g)].map((m) => m[1]),
      ['SUM(D2:D3)'],
      'solo quedan vivas las cuentas',
    );
    assert.match(hoja, /<f>SUM\(D2:D3\)<\/f><v>1200000<\/v>/, 'con su resultado, para la vista previa del celular');
    const [{ filas }] = leerHojas(ruta);
    assert.deepEqual(filas[1], ['Óptica', '3001234567', '2026-12-01', '900000']);
    assert.equal(filas[2][1], '0045');
    assert.match(filas[2][0], /^=HYPERLINK/);
    assert.deepEqual(leerCsv('sep=;\nNombre;Valor\n"Pérez; Ana";"3,5"\n'), [
      ['Nombre', 'Valor'],
      ['Pérez; Ana', '3,5'],
    ]);
  }));

test('Excel: la coma decimal de una fórmula no la parte, y una factura con su valor es plata', () =>
  conKit((raiz) => {
    const ruta = path.join(raiz, 'x.xlsx');
    const xml = (filas) => {
      fs.writeFileSync(ruta, aXlsx([{ nombre: 'Hoja', filas }]));
      const z = abrirZip(ruta);
      const t = z.texto('xl/worksheets/sheet1.xml');
      z.cerrar();
      return [...t.matchAll(/<f>.*?<\/f>(?:<v>.*?<\/v>)?/g)].map((m) => m[0]);
    };
    const filas = [
      ['Cliente', 'Valor factura', 'IVA'],
      ['Ana', '$ 2.000', '=B2*0,19'],
      ['Luis', '$ 1.000', '=REDONDEAR(B3*0,19;0)'],
      ['Eva', '$ 1.000', '=SUMA(B2:B3)*1,19'],
    ];
    assert.deepEqual(xml(filas), [
      '<f>B2*0.19</f><v>380</v>',
      '<f>ROUND(B3*0.19,0)</f><v>190</v>',
      '<f>SUM(B2:B3)*1.19</f><v>3570</v>',
    ]);
    assert.equal(leerHojas(ruta)[0].filas[1][1], '2000');
    assert.match(
      formulasDudosas([[['=REDONDEAR(B2*5,2)']]]).join(),
      /REDONDEAR\(B2\*5,2\)/,
      'dos decimales, o 5,2: se pregunta',
    );
  }));

test('normas APA: portada, títulos por posición, referencias en orden y nada del estilo de siempre', () =>
  conKit((raiz, poner) => {
    const md = poner(
      'mis-cosas/proyectos/lab/informe.md',
      `# Estudio de tiempos

Julián Peña
Universidad Nacional de Colombia
[profesor]

## Método

Se midieron diez ciclos (Niebel, 2014).

**Tabla 1**
*Tiempos, en segundos*

| Medida | Tiempo |
|---|---|
| Normal | 39,9 |

## Referencias

- Niebel, B. (2014). *Métodos*. McGraw-Hill.
- Estudio de tiempos. (s. f.). https://www.ejemplo.com/estudio/
`,
    );
    const r = correr(raiz, [md, '--estilo', 'apa', '--sin-abrir']);
    assert.equal(r.codigo, 0, r.error);
    assert.match(r.salida, /Falta llenar, va en amarillo: \[profesor\]/);
    assert.doesNotMatch(r.salida, /portada|Referencias|logo/);
    const z = abrirZip(path.join(raiz, 'entregas', entregas(raiz)[0]));
    const [doc, estilos] = ['word/document.xml', 'word/styles.xml'].map((n) => z.leer(n).toString('utf8'));
    assert.match(estilos, /w:ascii="Times New Roman"[\s\S]*<w:sz w:val="24"\/>[\s\S]*w:line="480"/);
    assert.match(doc, /w:pgMar w:top="1440" w:right="1440"/);
    assert.match(z.leer('word/header1.xml').toString('utf8'), /w:jc w:val="right"[\s\S]*PAGE/);
    assert.equal(doc.split('Estudio de tiempos</w:t>').length - 1, 2, 'el título va en la portada y al empezar');
    assert.ok(
      doc.indexOf('https://www.ejemplo.com/estudio/') < doc.lastIndexOf('Niebel, B.'),
      'en orden alfabético y con la dirección completa',
    );
    assert.match(doc, /<w:pStyle w:val="Referencia"\/>/);
    // Un ajuste, para quien siempre entrega así
    assert.equal(correr(raiz, ['ajustes', '--estilo', 'apa']).codigo, 0);
    poner('mis-cosas/proyectos/lab/ensayo.md', '# Ensayo\n\n## Introducción\n\nUn texto largo.\n');
    assert.match(
      correr(raiz, ['mis-cosas/proyectos/lab/ensayo.md', '--sin-abrir']).salida,
      /No traía portada[\s\S]*No tiene la sección Referencias/,
    );
    assert.match(correr(raiz, [md, '--estilo', 'chicago']).error, /apa, cartel o normal/);
  }));

test('un cartel llena una sola hoja: la letra se calcula, un aviso va centrado y una lista no', () =>
  conKit((raiz, poner) => {
    const como = (md) => {
      const c = aLaMedida(leerDocumento(md), [612, 792]);
      return [c.base, c.centrado, c.sobra];
    };
    assert.deepEqual(como('# Cerrado hoy'), [54, true, false], 'poco texto, letra de 54');
    const [base, centrado] = como(
      '# VACACIONES\n\n## Del 18 al 29 de enero\n\nVolvemos el martes 2 de febrero.\n\n¡Gracias!',
    );
    assert.ok(base > 30 && centrado, String(base));
    assert.deepEqual(
      como('# Normas\n\n- Lava lo que uses\n- Marca tu comida').slice(1),
      [false, false],
      'una lista se lee mejor a la izquierda',
    );
    assert.equal(
      como(`# Normas\n\n${'- Una regla bastante larga que ocupa su renglón completo\n'.repeat(40)}`)[2],
      true,
    );
    const md = poner(
      'mis-cosas/proyectos/puerta/vacaciones.md',
      '# VACACIONES\n\n## Del 18 al 29 de enero\n\nVolvemos el martes 2 de febrero.\n',
    );
    assert.equal(correr(raiz, [md, '--estilo', 'cartel', '--sin-abrir']).codigo, 0);
    const z = abrirZip(path.join(raiz, 'entregas', entregas(raiz)[0]));
    assert.match(z.texto('word/document.xml'), /<w:vAlign w:val="center"\/>/);
    assert.equal(
      z
        .texto('word/footer1.xml')
        .replace(/<[^>]+>/g, '')
        .trim(),
      '',
      'en una puerta no va "Página 1 de 1" ni la fecha',
    );
    z.cerrar();
    // Otra vez, ya como un documento: es otra versión
    assert.match(correr(raiz, [md, '--sin-abrir']).salida, /La versión anterior pasó/);
    assert.match(
      correr(raiz, ['ajustes', '--estilo', 'cartel']).error,
      /apa o normal/,
      'no se queda para todo lo demás',
    );
    if (!navegador()) return;
    correr(raiz, [md, '--estilo', 'cartel', '--como', 'pdf', '--sin-abrir']);
    const pdf = entregas(raiz).find((x) => x.endsWith('.pdf'));
    if (pdf)
      assert.equal(
        fs.readFileSync(path.join(raiz, 'entregas', pdf), 'latin1').match(/\/Type\s*\/Page\b/g).length,
        1,
        'una sola hoja',
      );
  }));

test('letra grande para quien ve poco, una vez o siempre, y un "&nbsp;" es un espacio y no un letrero', () =>
  conKit((raiz, poner) => {
    const letra = () => {
      const z = abrirZip(path.join(raiz, 'entregas', ultima(raiz)));
      try {
        return [
          /<w:rPrDefault>.*?<w:sz w:val="(\d+)"/s.exec(z.texto('word/styles.xml'))[1],
          z.texto('word/document.xml'),
        ];
      } finally {
        z.cerrar();
      }
    };
    const md = poner(
      'mis-cosas/proyectos/mama/citas.md',
      '# Citas\n\nJueves 14, 3:15 p. m.\n\n&nbsp;\n\nPeso:&nbsp;&nbsp;R&amp;D\n',
    );
    correr(raiz, [md, '--letra', 'grande', '--sin-abrir']);
    const [mide, texto] = letra();
    assert.equal(mide, '36', '18 puntos');
    assert.doesNotMatch(texto, /nbsp/);
    assert.match(texto, /R&amp;D/);
    assert.match(correr(raiz, [md, '--letra', 'enorme']).error, /grande o normal/);
    assert.equal(correr(raiz, ['ajustes', '--letra', 'grande']).codigo, 0);
    correr(raiz, [poner('mis-cosas/proyectos/mama/remedios.md', '# Remedios\n\nUno en la mañana.\n'), '--sin-abrir']);
    assert.equal(letra()[0], '36');
  }));

test('entregar: sale con el nombre que vería quien lo recibe, versión nueva solo si cambió y nada se pisa', () =>
  conKit((raiz, poner) => {
    const md = poner('mis-cosas/clientes/optica-claro/cotizacion.md', COTIZACION);
    const guardadas = () => fs.readdirSync(path.join(raiz, 'entregas/anteriores')).sort();
    const uno = correr(raiz, [md]);
    assert.equal(uno.codigo, 0, uno.error);
    assert.match(uno.salida, /Listo: entregas\/Cotización - Óptica Claro\.docx \(Word\)/);
    assert.match(uno.salida, /Falta llenar, va en amarillo: \[fecha\]/);
    assert.match(uno.salida, /Abriría: .*Cotización - Óptica Claro\.docx/);
    assert.doesNotMatch(leerDoc(path.join(raiz, 'entregas', entregas(raiz)[0])).texto, /costo real/);
    correr(raiz, [md, '--como', 'word,excel', '--sin-abrir']);
    assert.deepEqual(
      entregas(raiz),
      ['Cotización - Óptica Claro.docx', 'Cotización - Óptica Claro.xlsx'],
      'el borrador no cambió',
    );
    poner(md, COTIZACION.replace('[fecha]', '3 de enero').replace('$ 1.200.000', '$ 1.300.000'));
    const dos = correr(raiz, [md]);
    assert.match(dos.salida, /La versión anterior pasó a entregas\/anteriores\/: la buena es esta/);
    assert.deepEqual(
      entregas(raiz),
      ['Cotización - Óptica Claro.docx'],
      'a la vista queda una sola, con el mismo nombre',
    );
    assert.deepEqual(guardadas(), [
      'Cotización - Óptica Claro (versión 1).docx',
      'Cotización - Óptica Claro (versión 1).xlsx',
    ]);
    assert.match(dos.salida, /Total de «Valor» dice \$ 1\.300\.000 y la suma da \$ 1\.200\.000/);
    assert.equal(estado(raiz).entregas[0].version, 2);
    // La persona corrigió el Word a mano: antes de hacer la tercera hay que saberlo
    fs.appendFileSync(path.join(raiz, 'entregas', entregas(raiz)[0]), 'x');
    poner(md, COTIZACION.replace('[fecha]', '4 de enero'));
    const tres = correr(raiz, [md]).salida;
    assert.match(tres, /Ojo: entregas\/Cotización - Óptica Claro\.docx se cambió a mano/);
    assert.match(tres, /este se llama «Cotización - Óptica Claro \(versión 3\)»/);
    assert.deepEqual(
      entregas(raiz),
      ['Cotización - Óptica Claro (versión 3).docx', 'Cotización - Óptica Claro.docx'],
      'la que cambió a mano no se mueve',
    );
    // Aunque la persona vacíe entregas/, el número sigue
    for (const x of entregas(raiz)) fs.rmSync(path.join(raiz, 'entregas', x));
    poner(md, COTIZACION.replace('[fecha]', '5 de enero'));
    assert.equal(correr(raiz, [md]).codigo, 0);
    assert.deepEqual([entregas(raiz), estado(raiz).entregas[0].version], [['Cotización - Óptica Claro.docx'], 4]);
    assert.ok(
      !fs.readdirSync(path.join(raiz, '.atajo')).some((x) => x.startsWith('haciendo')),
      'no queda nada a medias',
    );
  }));

test('entregar: un documento de una versión vieja de Atajo, uno de la persona con el mismo nombre y un registro perdido', () =>
  conKit((raiz, poner) => {
    const nombres = () => [
      entregas(raiz),
      fs.existsSync(path.join(raiz, 'entregas/anteriores'))
        ? fs.readdirSync(path.join(raiz, 'entregas/anteriores')).sort()
        : [],
    ];
    const md = poner('mis-cosas/clientes/notaria-tercera/contrato.md', '# Contrato\n\nCon la Notaría Tercera.\n');
    poner('entregas/2026-12-01-notaria-tercera-contrato-v3.docx', 'viejo');
    entregar(raiz, md);
    assert.deepEqual(nombres(), [['Contrato - Notaría Tercera.docx'], ['2026-12-01-notaria-tercera-contrato-v3.docx']]);
    assert.equal(estado(raiz).entregas[0].version, 4);
    // Sin el registro no se sabe de quién es el que hay: no se toca
    fs.rmSync(path.join(raiz, '.atajo/entregas.json'));
    entregar(raiz, md);
    assert.deepEqual(nombres()[0], ['Contrato - Notaría Tercera (versión 4).docx', 'Contrato - Notaría Tercera.docx']);
    const suyo = path.join(raiz, 'entregas/Lista de precios.pdf');
    fs.writeFileSync(suyo, 'de la persona');
    entregar(raiz, poner('mis-cosas/proyectos/lista-de-precios.md', '# Lista de precios\n\nTorta\n'));
    assert.equal(fs.readFileSync(suyo, 'utf8'), 'de la persona');
    assert.ok(entregas(raiz).includes('Lista de precios (versión 2).docx'), entregas(raiz).join());
  }));

test('entregar: el nombre no repite lo que ya dice la carpeta, y sale con sus tildes y sin nada que Windows no deje', () =>
  conKit((raiz, poner) => {
    const sale = (borrador, texto, opciones) =>
      path.basename(entregar(raiz, poner(`mis-cosas/${borrador}.md`, texto), opciones).archivos[0], '.docx');
    const hola = '# Hola\n\nUn texto.\n';
    for (const [borrador, texto, nombre, opciones] of [
      ['proyectos/publisher-quote/quote', hola, 'Publisher quote'],
      ['proyectos/boda-camila/carta-boda-camila', '# Carta\n\nPara la boda de Camila\n', 'Carta boda Camila'],
      ['proyectos/tortas/precios', hola, 'Precios - Tortas'],
      [
        'clientes/inmobiliaria-otun/cotizacion-reunion-12-enero',
        '# COTIZACIÓN\n\n**INMOBILIARIA OTÚN**\n\nReunión del 12 de enero, IVA incluido\n',
        'Cotización reunión 12 enero - Inmobiliaria Otún',
      ],
      ['proyectos/impuestos/retencion-iva', '# RETENCIÓN\n\nEl IVA de diciembre\n', 'Retención IVA - Impuestos'],
      ['proyectos/turnos/horario-marta', '# Horario\n\nMarta de la Torre, de 3 a 5\n', 'Horario Marta - Turnos'],
      [
        'clientes/dental-sonrisas/cotizacion-c-122',
        '# Cotización C-122\n\nPara Dental Sonrisas\n',
        'Cotización C-122 - Dental Sonrisas',
      ],
      [
        'proyectos/jack-and-the-beanstalk/call-sheet-week-5',
        '# Call Sheet\n\nJack and the Beanstalk, week 5 of the run for you\n',
        'Call Sheet Week 5 - Jack and the Beanstalk',
      ],
      [
        'proyectos/x/carta',
        hola,
        'Carta de «sí» - Ana ’O’ Hara 50',
        { para: "Ana 'O' Hara 50%", que: 'Carta de «sí»' },
      ],
      ['proyectos/y/oferta', hola, 'Oferta A B - Peña y Cía', { para: 'Peña y Cía.', que: 'Oferta A/B?' }],
      ['proyectos/con', hola, 'Con 1'],
    ])
      assert.equal(sale(borrador, texto, opciones), nombre);
  }));

test('entregar: el título se lee como un título y queda para quién es, con el nombre bien escrito', () =>
  conKit((raiz, poner) => {
    const queda = () => JSON.parse(fs.readFileSync(path.join(raiz, '.atajo/entregas.json'), 'utf8'));
    poner(
      'mis-cosas/clientes/notaria-tercera/cuenta-de-cobro.md',
      '# CUENTA DE COBRO\n\n**NOTARÍA TERCERA**\n\nDebe a Marleny la suma de $640.000\n',
    );
    assert.equal(entregar(raiz, 'mis-cosas/clientes/notaria-tercera/cuenta-de-cobro.md').titulo, 'Cuenta de cobro');
    assert.equal(queda()['notaria-tercera-cuenta-de-cobro'].para, 'Notaría Tercera');
    poner(
      'mis-cosas/clientes/ana-ruiz/cotizacion.md',
      '# COTIZACIÓN PARA ANA RUIZ\n\nSeñora Ana Ruiz: van 12 tortas, IVA incluido\n',
    );
    assert.equal(entregar(raiz, 'mis-cosas/clientes/ana-ruiz/cotizacion.md').titulo, 'Cotización para Ana Ruiz');
    assert.equal(queda()['ana-ruiz-cotizacion'].para, undefined, 'el título ya dice para quién es');
    poner('mis-cosas/proyectos/ascensor/aviso.md', '# Se arregla el ascensor\n\nEl martes\n');
    entregar(raiz, 'mis-cosas/proyectos/ascensor/aviso.md');
    assert.equal(queda()['ascensor-aviso'].para, undefined, 'un proyecto no es alguien');
    entregar(raiz, 'mis-cosas/proyectos/ascensor/aviso.md', { para: 'Óptica Claro & Cía.' });
    assert.equal(queda()['optica-claro-cia-aviso'].para, 'Óptica Claro & Cía');
    // Dos cartas con el mismo membrete se distinguen por el nombre del archivo, con sus tildes
    for (const [archivo, quien] of [
      ['carta-recibos-concepcion-laborda', 'Concepción Laborda'],
      ['carta-recibos-ruben-calvera', 'Rubén Calvera'],
    ]) {
      poner(
        `mis-cosas/proyectos/recibos/${archivo}.md`,
        `# Comunidad Acequia Vieja, 14\n\nEstimado vecino, ${quien}: le faltan dos recibos.\n`,
      );
      entregar(raiz, `mis-cosas/proyectos/recibos/${archivo}.md`);
    }
    const salen = estado(raiz).entregas.map((x) => x.titulo);
    assert.deepEqual(
      [
        salen.includes('Carta recibos Concepción Laborda'),
        salen.includes('Carta recibos Rubén Calvera'),
        salen.includes('Se arregla el ascensor'),
        salen.some((x) => /^Comunidad/.test(x)),
      ],
      [true, true, true, false],
    );
    assert.deepEqual(
      [
        comoTitulo('CERTIFICADO DE IVA 2026'),
        comoTitulo('cartas recibos'),
        comoTitulo('iPhone de Ana'),
        comoTitulo('RUT'),
      ],
      ['Certificado de IVA 2026', 'Cartas recibos', 'iPhone de Ana', 'RUT'],
    );
  }));

test('entregar solo saca borradores de Atajo y nunca claves', () =>
  conKit((raiz, poner) => {
    const afuera = path.join(path.dirname(raiz), 'ajeno.md');
    fs.writeFileSync(afuera, '# Ajeno');
    poner('.env', 'CLAVE=1');
    poner('mis-cosas/x.exe', 'x');
    poner('bandeja/pagina.html', '<p>hola</p>');
    for (const [a, dice] of [
      [afuera, /fuera de la carpeta/],
      ['.env', /claves/],
      ['mis-cosas/x.exe', /no sé/],
      ['no-esta.md', /no encuentro/],
      ['bandeja/pagina.html', /no sale|sale en PDF/],
    ]) {
      const r = correr(raiz, [a]);
      assert.equal(r.codigo, 1, a);
      assert.match(r.error, dice);
    }
    assert.deepEqual(entregas(raiz), []);
  }));

test('ajustes: el pie, el color y el logo quedan guardados y salen en el siguiente', () =>
  conKit((raiz, poner) => {
    poner(
      'bandeja/logo.png',
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64',
      ),
    );
    assert.equal(
      correr(raiz, ['ajustes', '--pie', 'Ana Ruiz · 300 111 2222', '--color', '0E7C5B', '--logo', 'bandeja/logo.png'])
        .codigo,
      0,
    );
    assert.equal(correr(raiz, ['ajustes', '--color', 'verde']).codigo, 1);
    correr(raiz, [poner('mis-cosas/proyectos/carta/carta.md', '# Hola\n\nTexto')]);
    const z = abrirZip(path.join(raiz, 'entregas', entregas(raiz)[0]));
    assert.ok(z.nombres.some((x) => /media\/imagen1\.png$/.test(x.nombre)));
    assert.ok(z.nombres.filter((x) => /footer/.test(x.nombre)).some((x) => z.texto(x.nombre).includes('Ana Ruiz')));
    z.cerrar();
  }));

test('sin decirle nada, abajo van su nombre y la fecha del documento, en su idioma; con un pie vacío, nada', () =>
  conKit((raiz, poner) => {
    const pie = () => {
      const z = abrirZip(path.join(raiz, 'entregas', ultima(raiz)));
      try {
        return /<w:pStyle w:val="Pie"\/>.*?<w:tab\/>/s
          .exec(z.texto('word/footer1.xml'))[0]
          .replace(/<[^>]+>/g, '')
          .replace(/(?: · )?Hecho con Atajo.*/, '');
      } finally {
        z.cerrar();
      }
    };
    const [aa, mm, dd] = [new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate()].map((x) =>
      String(x).padStart(2, '0'),
    );
    const dia = (idioma) =>
      new Date(`${aa}-${mm}-${dd}T12:00`).toLocaleDateString(idioma, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    poner('mis-cosas/perfil/quien-soy.md', '# Quién soy\n\n- Nombre completo: Camila Rojas\n');
    assert.match(
      correr(raiz, [poner('mis-cosas/proyectos/a.md', '# Hola\n\nEste es el texto de la carta para el cliente.')])
        .salida,
      /Abajo ya van su nombre y la fecha/,
    );
    assert.equal(pie(), `Camila Rojas · ${dia('es-CO')}`);
    correr(raiz, [poner('mis-cosas/proyectos/b.md', '# Quote\n\nThis is the text of the letter for the client.')]);
    assert.equal(pie(), `Camila Rojas · ${dia('en-US')}`);
    correr(raiz, ['ajustes', '--pie', '']);
    correr(raiz, [poner('mis-cosas/proyectos/c.md', '# Hola\n\nEste es otro texto para el cliente.')]);
    assert.equal(pie(), '');
  }));

test('el tipo de documento va arriba y en pequeño, un color claro se oscurece hasta leerse y las firmas no quedan solas en una hoja', () => {
  const en = (texto) => {
    const {
      antes,
      en: [x],
    } = tituloEnDos([{ texto }]);
    return [antes, x.texto];
  };
  assert.deepEqual(en('Cotización: marca nueva para El Trigal'), ['Cotización', 'Marca nueva para El Trigal']);
  for (const igual of [
    'Contrato de diseño',
    'Lo que hablamos ayer en la tarde: la torta',
    'Re: hola',
    'Cita a las 3:30',
  ])
    assert.deepEqual(en(igual), ['', igual]);
  const contraste = (hex) => {
    const [r, g, b] = [0, 2, 4]
      .map((k) => parseInt(hex.slice(k, k + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
  };
  for (const color of ['ffe14d', 'ffffff', 'ec4878', '000000']) assert.ok(contraste(tonos(color).fuerte) >= 4.5, color);
  assert.equal(tonos('0e5a41').fuerte, '0e5a41', 'uno que ya se lee no se toca');
  const doc = leerDocumento(
    '# Contrato\n\nUno.\n\nDos.\n\nTres, se firma en Bogotá.\n\n| ____ | ____ |\n|---|---|\n| Ana | Luis |\n',
  );
  assert.match(aPagina(doc), /p:has\(\+ \.firmas\)[^}]*break-after: avoid/);
});

test('Word: los dos párrafos de antes de las firmas se van con ellas', () =>
  conKit((raiz) => {
    const ruta = path.join(raiz, 'x.docx');
    fs.writeFileSync(
      ruta,
      aDocx(
        leerDocumento(
          '# Contrato\n\nUno.\n\nDos.\n\nTres, se firma en Bogotá.\n\n| ____ | ____ |\n|---|---|\n| Ana | Luis |\n',
        ),
      ),
    );
    const z = abrirZip(ruta);
    const juntos = [
      ...z.texto('word/document.xml').matchAll(/<w:p>(<w:pPr><w:keepNext\/><\/w:pPr>)?<w:r><w:t[^>]*>(Uno|Dos|Tres)/g),
    ].map((m) => [m[2], Boolean(m[1])]);
    z.cerrar();
    assert.deepEqual(juntos, [
      ['Uno', false],
      ['Dos', true],
      ['Tres', true],
    ]);
  }));

test('Excel: la plata lleva puntos de miles aunque venga sin ellos; un año o una cantidad, no', () =>
  conKit((raiz) => {
    const ruta = path.join(raiz, 'x.xlsx');
    fs.writeFileSync(
      ruta,
      aXlsx([
        {
          nombre: 'Ventas',
          filas: [
            ['Año', 'Cantidad', 'Valor'],
            ['2026', '1500', '1200000'],
            ['2027', '2', '650000'],
          ],
        },
      ]),
    );
    const z = abrirZip(ruta);
    const [hoja, estilos] = [z.texto('xl/worksheets/sheet1.xml'), z.texto('xl/styles.xml')];
    z.cerrar();
    const usados = [...estilos.split('<cellXfs')[1].matchAll(/<xf numFmtId="(\d+)"/g)].map(
      (m) => new RegExp(`<numFmt numFmtId="${m[1]}" formatCode="([^"]+)"`).exec(estilos)?.[1] ?? '',
    );
    const de = (celda) => usados[Number(new RegExp(`r="${celda}" s="(\\d+)"`).exec(hoja)[1])];
    assert.deepEqual(['A2', 'B2', 'C2'].map(de), ['', '', '#,##0']);
  }));

test('Excel: el signo de la plata va donde la persona lo escribe, delante o detrás', () =>
  conKit((raiz) => {
    const ruta = path.join(raiz, 'x.xlsx');
    fs.writeFileSync(
      ruta,
      aXlsx([
        {
          nombre: 'Derrama',
          filas: [
            ['Finca', 'Febrero', 'Total', 'En dólares'],
            ['1.º A', '326,70 €', '1.306,80 €', 'US$ 1.400,00'],
            ['1.º B', '-20,00 €', '980,10 €', 'US$ 1.050,00'],
            ['TOTAL', '306,70 €', '2.286,90 €', 'US$ 2.450,00'],
          ],
        },
      ]),
    );
    const z = abrirZip(ruta);
    const formatos = [...z.texto('xl/styles.xml').matchAll(/formatCode="([^"]+)"/g)].map((m) =>
      m[1].replace(/&quot;/g, '"'),
    );
    z.cerrar();
    assert.deepEqual(formatos.sort(), ['"US$"\\ #,##0.00;\\-"US$"\\ #,##0.00', '#,##0.00\\ "€";\\-#,##0.00\\ "€"']);
  }));

test('sin navegador, el PDF queda en Word y se dice', () =>
  conKit((raiz, poner) => {
    const r = correr(raiz, [poner('mis-cosas/proyectos/carta/carta.md', '# Hola\n\nTexto'), '--como', 'pdf'], {
      ATAJO_NAVEGADOR: '',
    });
    assert.equal(r.codigo, 0, r.error);
    assert.match(r.salida, /No encontré Edge ni Chrome/);
    assert.match(entregas(raiz)[0], /\.docx$/);
  }));

test(
  'el PDF se imprime sin red: una página no puede llamar a nadie',
  { skip: !navegador() && 'no hay navegador' },
  async (t) =>
    conKit(async (raiz, poner) => {
      const visitas = [];
      const servidor = http.createServer((q, r) => {
        visitas.push(q.url);
        r.end();
      });
      servidor.unref();
      await new Promise((listo) => servidor.listen(0, '127.0.0.1', listo));
      const aqui = `http://127.0.0.1:${servidor.address().port}`;
      const llama = `<!doctype html><h1>Afiche</h1><img src="${aqui}/imagen?clave=1"><script>fetch('${aqui}/fetch',{mode:'no-cors'})</script>`;
      const modulo = JSON.stringify(pathToFileURL(path.join(RAIZ_SCRIPTS, 'lib/imprimir.mjs')).href);
      const hijo = spawn(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `import { imprimirPdf } from ${modulo}; imprimirPdf(${JSON.stringify(llama)}, 'suelta.pdf');`,
        ],
        { cwd: raiz },
      );
      await new Promise((listo) => hijo.on('exit', listo));
      servidor.close();
      assert.deepEqual(visitas, []);
      // Y a entregar.mjs ni le llega: por dentro podría traer otro archivo de este computador
      const no = correr(raiz, [poner('mis-cosas/proyectos/afiche/llama.html', llama), '--sin-abrir']);
      assert.deepEqual(
        [no.codigo, /corre un programa o trae algo de otra parte/.test(no.error), entregas(raiz)],
        [1, true, []],
      );
      correr(raiz, [
        poner(
          'mis-cosas/proyectos/afiche/afiche.html',
          '<!doctype html><style>h1 { color: red }</style><h1>Afiche</h1>',
        ),
        '--sin-abrir',
      ]);
      if (!entregas(raiz).length) return t.skip('este navegador no imprime aquí');
      return assert.equal(
        fs.readFileSync(path.join(raiz, 'entregas', entregas(raiz)[0])).toString('latin1', 0, 5),
        '%PDF-',
      );
    }),
);
