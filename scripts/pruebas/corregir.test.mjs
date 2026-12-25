// Corregir un dato donde la persona ya lo tiene: su CSV, su nota, su Word o su Excel, sin dañar nada más y con vuelta atrás.
// Uso: node --test "scripts/pruebas/*.test.mjs"

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { crearKit, borrarKit, excelDePrograma, RAIZ_SCRIPTS } from './ayuda.mjs';
import { cifrar, corregirTexto, enTexto, hallar } from '../lib/corregir.mjs';
import { leerDocumento } from '../lib/documento.mjs';
import { aDocx } from '../lib/docx.mjs';
import { descifrar, leerDoc, leerHojas } from '../lib/leer-doc.mjs';
import { abrirZip, crearZip } from '../lib/zip.mjs';

const conKit = (hacer) => {
  const raiz = crearKit({ conEspacio: true });
  const poner = (rel, t) => {
    const r = path.join(raiz, rel);
    fs.mkdirSync(path.dirname(r), { recursive: true });
    fs.writeFileSync(r, t);
    return r;
  };
  const bandeja = (...a) => {
    const r = spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'bandeja.mjs'), ...a], {
      cwd: raiz,
      encoding: 'utf8',
    });
    return r.status ? `NO: ${r.stderr}` : r.stdout;
  };
  try {
    return hacer({ raiz, poner, bandeja, leer: (rel) => fs.readFileSync(path.join(raiz, rel)) });
  } finally {
    borrarKit(raiz);
  }
};

const FIADOS =
  'cliente,concepto,fecha,valor,abono\r\nFerretería El Tornillo,almuerzos,2026-12-22,385000,0\r\nTaller Los Mejía,"almuerzos, jugos",2026-12-23,330000,50000\r\nDra. Lina Mejía,refrigerio,2026-12-11,216000,216000\r\nTOTAL,,,931000,\r\n';

test('en un CSV cambia solo la casilla pedida, y se puede devolver', () =>
  conKit(({ poner, bandeja, leer }) => {
    poner('bandeja/fiados.csv', FIADOS);
    const dice = bandeja('corregir', 'fiados', '--donde', 'cliente~tornillo', '--pon', 'abono=385000');
    assert.match(dice, /Ferretería El Tornillo · abono: 0 → 385000/);
    assert.match(dice, /«TOTAL» es un número escrito a mano/);
    assert.equal(leer('bandeja/fiados.csv').toString(), FIADOS.replace('385000,0', '385000,385000'));
    assert.match(bandeja('deshacer'), /quedó como estaba/);
    assert.equal(leer('bandeja/fiados.csv').toString(), FIADOS);
  }));

test('si varias filas cumplen, pregunta; si ninguna, dice cuáles hay', () =>
  conKit(({ poner, bandeja, leer }) => {
    poner('bandeja/fiados.csv', FIADOS);
    assert.match(
      bandeja('corregir', 'fiados', '--donde', 'cliente~mejia', '--pon', 'abono=1'),
      /NO: .*2 filas cumplen eso: Taller Los Mejía .*Dra\. Lina Mejía/,
    );
    assert.match(
      bandeja('corregir', 'fiados', '--donde', 'cliente=Rosa', '--pon', 'abono=1'),
      /NO: .*ninguna fila cumple cliente=Rosa\. Hay: Ferretería El Tornillo/,
    );
    assert.match(
      bandeja('corregir', 'fiados', '--donde', 'cliente~taller', '--pon', 'saldo=1'),
      /NO: .*no hay una columna "saldo"\. Hay: cliente/,
    );
    assert.equal(leer('bandeja/fiados.csv').toString(), FIADOS);
    bandeja('corregir', 'fiados', '--donde', 'cliente~mejia', '--pon', 'abono=1', '--todas');
    assert.equal(leer('bandeja/fiados.csv').toString().split(',1\r\n').length, 3);
  }));

test('una fila nueva entra antes del total, con las comas y comillas en su puesto', () =>
  conKit(({ poner, bandeja, leer }) => {
    poner('bandeja/fiados.csv', FIADOS);
    bandeja('corregir', 'fiados', '--nueva', '--pon', 'cliente=Café "La 5", centro', '--pon', 'valor=90000');
    assert.match(
      leer('bandeja/fiados.csv').toString(),
      /216000\r\n"Café ""La 5"", centro",,,90000,\r\nTOTAL,,,931000,\r\n$/,
    );
  }));

test('varias filas de una vez: se hacen todas o ninguna, y se devuelven de un golpe', () =>
  conKit(({ raiz, poner, bandeja, leer }) => {
    poner('bandeja/fiados.csv', FIADOS);
    const dice = bandeja(
      'corregir',
      'fiados',
      '--donde',
      'cliente~tornillo',
      '--pon',
      'abono=385000',
      '--donde',
      'cliente~taller',
      '--pon',
      'abono=330000',
      '--pon',
      'concepto=pagado',
      '--nueva',
      '--pon',
      'cliente=Rosa',
      '--pon',
      'valor=90000',
    );
    assert.match(
      dice,
      /Corregido en «fiados\.csv»:\n- Ferretería El Tornillo · abono: 0 → 385000\n- Taller Los Mejía · abono: 50000 → 330000, concepto: almuerzos, jugos → pagado\n- \(fila nueva\) cliente: Rosa, valor: 90000\n/,
    );
    assert.equal(
      leer('bandeja/fiados.csv').toString(),
      FIADOS.replace('385000,0', '385000,385000')
        .replace('"almuerzos, jugos",2026-12-23,330000,50000', 'pagado,2026-12-23,330000,330000')
        .replace('TOTAL', 'Rosa,,,90000,\r\nTOTAL'),
    );
    bandeja('deshacer');
    assert.equal(leer('bandeja/fiados.csv').toString(), FIADOS);
    assert.match(
      bandeja(
        'corregir',
        'fiados',
        '--donde',
        'cliente~tornillo',
        '--pon',
        'abono=385000',
        '--donde',
        'cliente=Rosa',
        '--pon',
        'abono=1',
      ),
      /NO: .*en el cambio 2 de 2, ninguna fila cumple cliente=Rosa.*No cambié ninguno/,
    );
    assert.equal(leer('bandeja/fiados.csv').toString(), FIADOS);
    assert.deepEqual(
      fs.readdirSync(path.join(raiz, '.atajo')).filter((x) => x.startsWith('prueba-')),
      [],
      'no deja copias a medias',
    );
    // En otro orden también se entiende, y una condición suelta al final es de la misma fila
    bandeja(
      'corregir',
      'fiados',
      '--pon',
      'abono=7',
      '--donde',
      'cliente~tornillo',
      '--pon',
      'abono=8',
      '--donde',
      'cliente~taller',
    );
    assert.match(leer('bandeja/fiados.csv').toString(), /385000,7\r\n.*330000,8\r\n/);
    bandeja('corregir', 'fiados', '--donde', 'cliente~mejia', '--pon', 'abono=9', '--donde', 'concepto=refrigerio');
    assert.match(leer('bandeja/fiados.csv').toString(), /330000,8\r\n.*216000,9\r\n/);
    assert.match(
      bandeja(
        'corregir',
        'fiados',
        '--nueva',
        '--pon',
        'cliente=Leo',
        '--pon',
        'valor=1',
        '--nueva',
        '--pon',
        'cliente=Ana',
        '--pon',
        'valor=2',
      ),
      /2 filas nuevas en «fiados\.csv»:\n- cliente: Leo, valor: 1\n- cliente: Ana, valor: 2\n/,
    );
    assert.match(leer('bandeja/fiados.csv').toString(), /\r\nLeo,,,1,\r\nAna,,,2,\r\nTOTAL/);
  }));

test('conserva la codificación de un CSV viejo, el punto y coma y la forma de escribir la plata', () =>
  conKit(({ poner, bandeja, leer }) => {
    const latin = Buffer.from('Cliente;Valor;Pagó\nPeña;$ 1.240.000;no\nMuñoz;$ 90.000;no\n', 'latin1');
    poner('bandeja/ventas.csv', latin);
    bandeja('corregir', 'ventas', '--donde', 'Cliente=muñoz', '--pon', 'Valor=1250000', '--pon', 'Pagó=sí');
    assert.equal(
      leer('bandeja/ventas.csv').toString('latin1'),
      'Cliente;Valor;Pagó\nPeña;$ 1.240.000;no\nMuñoz;$ 1.250.000;sí\n',
    );
    poner('bandeja/cuotas.csv', 'Finca;Cuota\n1.º A;1.326,70 €\n1.º B;326,70 €\n');
    bandeja('corregir', 'cuotas', '--donde', 'Finca=1.º B', '--pon', 'Cuota=2385');
    assert.equal(leer('bandeja/cuotas.csv').toString(), 'Finca;Cuota\n1.º A;1.326,70 €\n1.º B;2.385,00 €\n');
  }));

test('un texto se corrige entero: "15" no es un pedazo de "15.600", ni "Ana" de "Mariana"', () => {
  assert.deepEqual(hallar('kilo a 15.600 y 15 más', '15'), [16]);
  assert.deepEqual(hallar('Mariana y ANA', 'ana'), [10]);
  assert.deepEqual(hallar('Don Pollo, Muñoz', 'munoz'), [11]);
  assert.deepEqual(enTexto('pechuga: Don Pollo, 15.600\npapa: Don Pollo', 'don pollo', 'don Hernán').quedan, [
    'pechuga: don Hernán, 15.600',
    'papa: don Hernán',
  ]);
  for (const [bytes, t] of [
    [Buffer.from('\ufeffaño', 'utf8'), 'año'],
    [Buffer.from('\ufeffaño', 'utf16le'), 'año'],
    [Buffer.from('año', 'latin1'), 'año'],
    [Buffer.from('año', 'utf8'), 'año'],
  ]) {
    assert.equal(descifrar(bytes).replace('\ufeff', ''), t);
    assert.deepEqual(cifrar(descifrar(bytes), bytes), bytes, 'ida y vuelta, igual');
  }
  assert.equal(descifrar(cifrar('año 🎂', Buffer.from('año', 'latin1'))).replace('\ufeff', ''), 'año 🎂');
});

test('un apóstrofo curvo y uno recto son el mismo, y queda como los escribe ese archivo', () =>
  conKit(({ poner, bandeja, leer }) => {
    const [recto, curvo] = [
      "Priya's parent is Asha. Deliver to O'Brien.\n",
      'Priya’s parent is Asha. Deliver to O’Brien.\n',
    ];
    for (const [de, busca] of [
      [recto, 'Priya’s parent is Asha'],
      [curvo, "Priya's parent is Asha"],
    ]) {
      const como = de === curvo ? '’' : "'";
      assert.equal(
        enTexto(de, busca, "Priya's parent is Meera’s sister").texto,
        `Priya${como}s parent is Meera${como}s sister. Deliver to O${como}Brien.\n`,
      );
    }
    poner('bandeja/orders.csv', "Customer,Item,Paid\nO'Brien,Oak shelf,no\n");
    bandeja('corregir', 'orders.csv', '--donde', 'Customer=O’Brien', '--pon', 'Paid=yes');
    bandeja('corregir', 'orders.csv', '--nueva', '--pon', 'Customer=O’Brien', '--pon', 'Item=Bench');
    assert.equal(
      leer('bandeja/orders.csv').toString().replace(/\r/g, ''),
      "Customer,Item,Paid\nO'Brien,Oak shelf,yes\nO'Brien,Bench,\n",
      'para una suma sería otro cliente',
    );
  }));

test('varios cambios en un texto van juntos: si uno no está, no cambia ninguno', () =>
  conKit(({ poner, bandeja, leer }) => {
    const HORARIO = 'jueves 7   9am a 3pm\nsabado 9   9am a 6pm\n';
    poner('bandeja/horario.txt', HORARIO);
    assert.match(
      bandeja(
        'corregir',
        'horario',
        '--antes',
        'jueves 7   9am',
        '--ahora',
        'jueves 7   10:30am',
        '--antes',
        'domingo',
        '--ahora',
        'lunes',
      ),
      /NO: .*en el cambio 2 de 2, "horario\.txt" no dice "domingo"/,
    );
    assert.equal(leer('bandeja/horario.txt').toString(), HORARIO);
    assert.match(
      bandeja(
        'corregir',
        'horario',
        '--antes',
        'jueves 7   9am',
        '--ahora',
        'jueves 7   10:30am',
        '--antes',
        '9am a 6pm',
        '--ahora',
        '9am a 7:30pm',
      ),
      /Corregido en bandeja\/horario\.txt: «jueves 7   10:30am a 3pm» · «sabado 9   9am a 7:30pm»/,
    );
    assert.equal(leer('bandeja/horario.txt').toString(), 'jueves 7   10:30am a 3pm\nsabado 9   9am a 7:30pm\n');
    bandeja('deshacer');
    assert.equal(leer('bandeja/horario.txt').toString(), HORARIO);
  }));

test('sin decir el archivo, corrige en todas sus notas, y no toca la historia', () =>
  conKit(({ poner, bandeja, leer }) => {
    poner('bandeja/proveedores.txt', 'pechuga: Don Pollo\n');
    poner('mis-cosas/conocimiento/compras.md', '# Compras\n\n- Pechuga: Don Pollo\n');
    poner('mis-cosas/bitacora/diario/2027-01-04.md', '- Compré donde Don Pollo\n');
    const dice = bandeja('corregir', 'proveedores.txt', '--antes', 'Don Pollo', '--ahora', 'don Hernán');
    assert.match(dice, /También lo dice mis-cosas\/conocimiento\/compras\.md, renglón 3/);
    assert.match(
      bandeja('corregir', '--antes', 'Don Pollo', '--ahora', 'don Hernán'),
      /compras\.md: «- Pechuga: don Hernán»/,
    );
    assert.match(leer('mis-cosas/bitacora/diario/2027-01-04.md').toString(), /Don Pollo/);
    assert.match(
      bandeja('corregir', 'proveedores.txt', '--antes', 'pechuga de don Hernan', '--ahora', 'x'),
      /NO: .*Se parece: renglón 1: «pechuga: don Hernán»/,
    );
  }));

test('en un Word cambia el texto aunque venga partido, y cada pedazo conserva su letra', () =>
  conKit(({ raiz, poner, bandeja, leer }) => {
    const docx = aDocx(leerDocumento('# Lista\n\nLa pechuga es de **Don** Pollo & hijos.\n'));
    const ruta = poner('bandeja/lista.docx', docx);
    assert.match(
      bandeja('corregir', 'lista', '--antes', 'Don Pollo & hijos', '--ahora', 'don Hernán <El Roble>'),
      /La pechuga es de don Hernán <El Roble>\./,
    );
    assert.match(leerDoc(ruta).texto, /La pechuga es de don Hernán <El Roble>\./);
    assert.equal(corregirTexto(ruta, leer('bandeja/lista.docx'), 'no está', 'x').quedan.length, 0);
    const rutas = (r) => {
      const z = abrirZip(r);
      try {
        return z.nombres.map((x) => x.nombre);
      } finally {
        z.cerrar();
      }
    };
    fs.writeFileSync(path.join(raiz, 'o.docx'), docx);
    assert.deepEqual(rutas(ruta), rutas(path.join(raiz, 'o.docx')));
  }));

test('un PDF no se cambia por dentro: queda anotado y sale cada vez que se lee', () =>
  conKit(({ poner, bandeja, leer }) => {
    poner('bandeja/precios.pdf', '%PDF-1.4');
    assert.match(
      bandeja('corregir', 'precios.pdf', '--antes', 'torta 80.000', '--ahora', 'torta 95.000'),
      /no se cambia por dentro\. Quedó anotado/,
    );
    assert.match(
      leer('mis-cosas/conocimiento/cambios-en-archivos.md').toString(),
      /- «precios\.pdf»: torta 80\.000 → torta 95\.000 \(\d{4}-\d\d-\d\d\)/,
    );
    assert.match(bandeja('leer', 'precios.pdf'), /OJO, después de este archivo cambió: torta 80\.000 → torta 95\.000/);
  }));

// ---------- Excel ----------

const X = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
/** Un libro como los que guarda Excel: fórmulas arrastradas (compartidas), tabla con nombre, otra hoja que mira a esta y su lista de cálculo. */
function libro({ total = true, tabla = false } = {}) {
  const fila = (n, quien, fecha, valor, abono, f) =>
    `<row r="${n}" spans="1:5" ht="18" customHeight="1"><c r="A${n}" t="s"><v>${quien}</v></c><c r="B${n}" s="2"><v>${fecha}</v></c><c r="C${n}" s="1"><v>${valor}</v></c>${abono === null ? '' : `<c r="D${n}" s="1"><v>${abono}</v></c>`}<c r="E${n}" s="1">${f}<v>${valor - (abono ?? 0)}</v></c></row>`;
  return crearZip([
    {
      nombre: '[Content_Types].xml',
      datos: `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/calcChain.xml" ContentType="x"/></Types>`,
    },
    {
      nombre: 'xl/workbook.xml',
      datos: `<workbook ${X} xmlns:r="${R}"><sheets><sheet name="Fiados enero" sheetId="1" r:id="rId1"/><sheet name="Resumen" sheetId="2" r:id="rId2"/></sheets><calcPr calcId="191029"/></workbook>`,
    },
    {
      nombre: 'xl/_rels/workbook.xml.rels',
      datos: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId9" Type="${R}/calcChain" Target="calcChain.xml"/></Relationships>`,
    },
    {
      nombre: 'xl/sharedStrings.xml',
      datos: `<sst ${X}>${['Cliente', 'Fecha', 'Valor', 'Abono', 'Saldo', 'Ferretería El Tornillo', 'Taller Los Mejía', 'TOTAL'].map((x) => `<si><t>${x}</t></si>`).join('')}</sst>`,
    },
    {
      nombre: 'xl/styles.xml',
      datos: `<styleSheet ${X}><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot; #,##0"/></numFmts><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="14"/></cellXfs></styleSheet>`,
    },
    { nombre: 'xl/calcChain.xml', datos: `<calcChain ${X}><c r="E2" i="1"/><c r="E3" i="1"/></calcChain>` },
    {
      nombre: 'xl/worksheets/sheet1.xml',
      datos: `<worksheet ${X}><cols><col min="1" max="1" width="30"/></cols><sheetData><row r="1">${['A', 'B', 'C', 'D', 'E'].map((l, i) => `<c r="${l}1" t="s"><v>${i}</v></c>`).join('')}</row>${fila(2, 5, 46378, 385000, null, '<f t="shared" ref="E2:E3" si="0">C2-D2</f>')}${fila(3, 6, 46379, 330000, 50000, '<f t="shared" si="0"/>')}${total ? '<row r="4"><c r="A4" t="s"><v>7</v></c><c r="C4" s="1"><f>SUM(C2:C3)</f><v>715000</v></c><c r="E4" s="1"><f>SUM(E2:E3)</f><v>665000</v></c></row>' : ''}</sheetData><conditionalFormatting sqref="E2:E3"><cfRule type="cellIs" priority="1" operator="equal"><formula>0</formula></cfRule></conditionalFormatting>${tabla ? '<tableParts count="1"><tablePart r:id="rId1"/></tableParts>' : ''}</worksheet>`,
    },
    {
      nombre: 'xl/worksheets/sheet2.xml',
      datos: `<worksheet ${X}><sheetData><row r="1"><c r="A1"><f>SUM('Fiados enero'!E2:E3)</f><v>665000</v></c><c r="B1"><f>1+1</f><v>2</v></c></row></sheetData></worksheet>`,
    },
    ...(tabla
      ? [
          {
            nombre: 'xl/worksheets/_rels/sheet1.xml.rels',
            datos: `<Relationships><Relationship Id="rId1" Type="${R}/table" Target="../tables/table1.xml"/></Relationships>`,
          },
          { nombre: 'xl/tables/table1.xml', datos: `<table ${X} ref="A1:E3"><autoFilter ref="A1:E3"/></table>` },
        ]
      : []),
  ]);
}
const parte = (ruta, nombre) => {
  const z = abrirZip(ruta);
  try {
    return z.texto(nombre);
  } finally {
    z.cerrar();
  }
};

test('en un Excel cambia la casilla, conserva el formato y vuelve a calcular lo que depende de ella', () =>
  conKit(({ raiz, poner, bandeja }) => {
    const original = libro();
    const ruta = poner('bandeja/fiados.xlsx', original);
    const dice = bandeja('corregir', 'fiados', '--donde', 'Cliente~tornillo', '--pon', 'Abono=385000');
    assert.match(dice, /hoja Fiados enero:\n- Ferretería El Tornillo · Abono: \(vacío\) → 385000/);
    assert.match(dice, /3 fórmulas que dependían de eso ya quedaron calculadas\.\nPara devolverlo/);
    const [enero, resumen] = leerHojas(ruta, { numeros: true });
    assert.deepEqual(
      enero.filas.map((f) => f.slice(3)),
      [
        ['Abono', 'Saldo'],
        [385000, 0],
        [50000, 280000],
        ['', 280000],
      ],
    );
    assert.deepEqual(resumen.filas, [[280000, 2]], 'la otra hoja, que mira a esta, también queda al día');
    const hoja = parte(ruta, 'xl/worksheets/sheet1.xml');
    assert.match(
      hoja,
      /<c r="C2" s="1"><v>385000<\/v><\/c><c r="D2" s="1"><v>385000<\/v><\/c><c r="E2" s="1"><f t="shared" ref="E2:E3" si="0">C2-D2<\/f><v>0<\/v><\/c>/,
    );
    assert.match(hoja, /<row r="2" spans="1:5" ht="18" customHeight="1">/);
    assert.match(hoja, /<conditionalFormatting sqref="E2:E3">/);
    assert.match(parte(ruta, 'xl/workbook.xml'), /<calcPr calcId="191029" fullCalcOnLoad="1"\/>/);
    bandeja('deshacer');
    assert.ok(fs.readFileSync(ruta).equals(original));
    assert.equal(fs.readdirSync(path.join(raiz, '.atajo/antes')).length, 0);
  }));

test('una casilla sin formato no toma el de otra: un 5 no queda como fecha', () =>
  conKit(({ poner, bandeja }) => {
    const fila = (n, quien, dias) =>
      `<row r="${n}"><c r="A${n}" t="inlineStr"><is><t>${quien}</t></is></c>${dias}</row>`;
    const fecha = (n, v) => `<c r="B${n}" s="1"><v>${v}</v></c>`;
    const ruta = poner(
      'bandeja/plazos.xlsx',
      crearZip([
        {
          nombre: 'xl/workbook.xml',
          datos: `<workbook ${X} xmlns:r="${R}"><sheets><sheet name="Clave" sheetId="1" r:id="rId1"/></sheets></workbook>`,
        },
        {
          nombre: 'xl/_rels/workbook.xml.rels',
          datos: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
        },
        {
          nombre: 'xl/styles.xml',
          datos: `<styleSheet ${X}><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>`,
        },
        {
          nombre: 'xl/worksheets/sheet1.xml',
          datos: `<worksheet ${X}><sheetData>${fila(1, 'Prioridad', '<c r="B1" t="inlineStr"><is><t>Días</t></is></c>')}${fila(2, 'Urgente', '<c r="B2"><v>7</v></c>')}${fila(3, 'Normal', '<c r="B3"><v>20</v></c>')}${fila(4, 'Navidad', fecha(4, 46381))}${fila(5, 'Festivo', '')}${fila(6, 'Reyes', fecha(6, 46393))}</sheetData></worksheet>`,
        },
      ]),
    );
    bandeja('corregir', 'plazos', '--donde', 'Prioridad=Urgente', '--pon', 'Días=5');
    assert.match(parte(ruta, 'xl/worksheets/sheet1.xml'), /<c r="B2"><v>5<\/v><\/c>/);
    bandeja('corregir', 'plazos', '--donde', 'Prioridad=Festivo', '--pon', 'Días=2027-01-01');
    assert.match(
      parte(ruta, 'xl/worksheets/sheet1.xml'),
      /<c r="B5" s="1"><v>46388<\/v><\/c>/,
      'la que estaba vacía sí toma el de su vecina',
    );
  }));

test('varias filas de un Excel de una vez: las fórmulas quedan al día y se devuelve completo', () =>
  conKit(({ poner, bandeja }) => {
    const original = libro();
    const ruta = poner('bandeja/fiados.xlsx', original);
    const dice = bandeja(
      'corregir',
      'fiados',
      '--donde',
      'Cliente~tornillo',
      '--pon',
      'Abono=385000',
      '--donde',
      'Cliente~taller',
      '--pon',
      'Abono=100000',
      '--nueva',
      '--pon',
      'Cliente=Rosa',
      '--pon',
      'Valor=90000',
    );
    assert.match(
      dice,
      /hoja Fiados enero:\n- Ferretería El Tornillo · Abono: \(vacío\) → 385000\n- Taller Los Mejía · Abono: 50000 → 100000\n- \(fila nueva\) Cliente: Rosa, Valor: 90000\n/,
    );
    const [enero, resumen] = leerHojas(ruta, { numeros: true });
    assert.deepEqual(
      enero.filas.map((f) => [f[0], ...f.slice(3)]),
      [
        ['Cliente', 'Abono', 'Saldo'],
        ['Ferretería El Tornillo', 385000, 0],
        ['Taller Los Mejía', 100000, 230000],
        ['Rosa', '', 90000],
        ['TOTAL', '', 320000],
      ],
    );
    assert.equal(resumen.filas[0][0], 320000);
    assert.match(
      bandeja(
        'corregir',
        'fiados',
        '--donde',
        'Cliente=Rosa',
        '--pon',
        'Abono=1',
        '--donde',
        'Cliente=Rosa',
        '--pon',
        'Saldo=0',
      ),
      /NO: .*en el cambio 2 de 2, esa casilla se calcula sola/,
    );
    assert.equal(leerHojas(ruta, { numeros: true })[0].filas[3][3], '');
    bandeja('deshacer');
    assert.ok(fs.readFileSync(ruta).equals(original));
  }));

test('no cambia una casilla que se calcula sola', () =>
  conKit(({ poner, bandeja }) => {
    const original = libro();
    const ruta = poner('bandeja/fiados.xlsx', original);
    assert.match(
      bandeja('corregir', 'fiados', '--donde', 'Cliente~taller', '--pon', 'Saldo=0'),
      /NO: .*se calcula sola \(=C3-D3\)/,
    );
    assert.ok(fs.readFileSync(ruta).equals(original));
    // Con otra al lado sí: se cambia esa, y se dice cuánto da la que se calcula
    assert.match(
      bandeja('corregir', 'fiados', '--donde', 'Cliente~taller', '--pon', 'Abono=330000', '--pon', 'Saldo=0'),
      /Abono: 50000 → 330000\n«Saldo» se calcula sola, y ya da 0\.\n/,
    );
    assert.match(
      bandeja('corregir', 'fiados', '--donde', 'Cliente~taller', '--pon', 'Abono=100000', '--pon', 'Saldo=0'),
      /Abono: 330000 → 100000\nOjo: «Saldo» se calcula sola \(=C3-D3\) y da 230000, no 0\. Para que cambie, cambia «Valor» o «Abono»\.\n/,
    );
    assert.equal(leerHojas(ruta, { numeros: true })[0].filas[2][4], 230000);
  }));

test('una hora queda como hora, no como texto, y lo que sale de ella se vuelve a calcular', () =>
  conKit(({ poner, bandeja }) => {
    const t = (donde, x) => `<c r="${donde}" t="inlineStr"><is><t>${x}</t></is></c>`;
    const fila = (n, funcion, hora) =>
      `<row r="${n}"><c r="A${n}"><v>${funcion}</v></c><c r="B${n}" s="1"><v>${hora / 24}</v></c><c r="C${n}" s="1"><f>B${n}-TIME(0,35,0)</f><v>${hora / 24 - 35 / 1440}</v></c></row>`;
    const ruta = poner(
      'bandeja/funciones.xlsx',
      crearZip([
        {
          nombre: 'xl/workbook.xml',
          datos: `<workbook ${X} xmlns:r="${R}"><sheets><sheet name="Semana 5" sheetId="1" r:id="rId1"/></sheets></workbook>`,
        },
        {
          nombre: 'xl/_rels/workbook.xml.rels',
          datos: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
        },
        {
          nombre: 'xl/styles.xml',
          datos: `<styleSheet ${X}><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="20"/></cellXfs></styleSheet>`,
        },
        {
          nombre: 'xl/worksheets/sheet1.xml',
          datos: `<worksheet ${X}><sheetData><row r="1">${t('A1', 'Función')}${t('B1', 'Sube')}${t('C1', 'La media')}</row>${fila(2, 39, 14)}${fila(3, 40, 19)}</sheetData></worksheet>`,
        },
      ]),
    );
    assert.match(
      bandeja('corregir', 'funciones', '--donde', 'Función=40', '--pon', 'Sube=18:00', '--pon', 'La media=17:25'),
      /Sube: 19:00 → 18:00\n«La media» se calcula sola, y ya da 17:25\.\n/,
    );
    assert.match(parte(ruta, 'xl/worksheets/sheet1.xml'), /<c r="B3" s="1"><v>0\.75<\/v><\/c>/);
    assert.deepEqual(leerHojas(ruta, { numeros: true })[0].filas[2], [40, '18:00', '17:25']);
    assert.match(
      bandeja('corregir', 'funciones', '--donde', 'Función=40', '--pon', 'Sube=6:30 pm', '--pon', 'La media=17:25'),
      /Ojo: «La media» se calcula sola \(=B3-TIME\(0,35,0\)\) y da 17:55, no 17:25\. Para que cambie, cambia «Sube»\./,
    );
  }));

test('encuentra la fila aunque esté en otra hoja o solo se diga cómo empieza; un 2 no es un 20', () =>
  conKit(({ poner, bandeja, leer }) => {
    const ruta = poner(
      'bandeja/cuentas.xlsx',
      excelDePrograma({
        Tiene: [
          ['What', 'Today', 'Notes'],
          ['Truck', 9000, 'blue'],
        ],
        Pagos: [
          ['to', 'amount', 'note'],
          ['Tracadie Monument Works', 1000, 'deposit'],
        ],
      }),
    );
    assert.match(
      bandeja('corregir', 'cuentas', '--donde', 'to=Tracadie Monument Works', '--pon', 'note=my present'),
      /hoja Pagos:\n- Tracadie Monument Works · note: deposit → my present/,
    );
    assert.equal(leerHojas(ruta)[0].filas[1][2], 'blue');
    poner('bandeja/clave.csv', 'prioridad,dias\nUrgente,7\nRutina,20\nJueves santo,1\n');
    assert.match(bandeja('corregir', 'clave', '--donde', 'prioridad=U', '--pon', 'dias=5'), /Urgente · dias: 7 → 5/);
    assert.match(
      bandeja('corregir', 'clave', '--donde', 'dias=2', '--pon', 'dias=3'),
      /NO: .*ninguna fila cumple dias=2/,
    );
    assert.match(bandeja('leer', 'clave', '--donde', 'prioridad!~santo'), /2 de 3 filas cumplen/);
    poner('bandeja/abiertas.csv', 'folio,cliente\nC-122,Dental\nC-1220,Otro\n');
    assert.match(
      bandeja('corregir', 'abiertas', '--donde', 'folio=122', '--pon', 'cliente=Dental Sonrisas'),
      /Dental → Dental Sonrisas/,
    );
    poner('bandeja/citas.csv', 'quien,fecha\nRosa,2026-12-15\nLuis,2027-01-05\n');
    assert.match(
      bandeja('leer', 'citas', '--donde', 'fecha=2027'),
      /1 de 2 filas cumplen/,
      'el año también encuentra una fecha',
    );
    poner('bandeja/mom appointments january.txt', 'Thu Jan 14 3:15 pm Dr. Patek\n');
    bandeja('corregir', 'moms appointments january.txt', '--antes', '3:15 pm', '--ahora', '3:30 pm');
    assert.match(
      leer('bandeja/mom appointments january.txt').toString(),
      /3:30 pm/,
      'el nombre casi igual, si hay uno solo',
    );
  }));

test('una fila nueva en un Excel trae sus fórmulas y su formato, y la tabla con nombre se estira', () =>
  conKit(({ poner, bandeja }) => {
    const ruta = poner('bandeja/fiados.xlsx', libro({ total: false, tabla: true }));
    assert.match(
      bandeja(
        'corregir',
        'fiados',
        '--nueva',
        '--pon',
        'Cliente=Café & Té',
        '--pon',
        'Fecha=2027-01-05',
        '--pon',
        'Valor=90000',
        '--pon',
        'Abono=10000',
      ),
      /Fila nueva en «fiados\.xlsx»/,
    );
    assert.deepEqual(leerHojas(ruta, { numeros: true })[0].filas.at(-1), [
      'Café & Té',
      '2027-01-05',
      90000,
      10000,
      80000,
    ]);
    assert.match(
      parte(ruta, 'xl/worksheets/sheet1.xml'),
      /<row r="4"><c r="A4" t="inlineStr">.*<c r="B4" s="2"><v>46392<\/v><\/c>.*<c r="E4" s="1"><f>C4-D4<\/f><v>80000<\/v><\/c><\/row>/,
    );
    assert.match(parte(ruta, 'xl/tables/table1.xml'), /ref="A1:E4"><autoFilter ref="A1:E4"/);
    assert.doesNotMatch(parte(ruta, '[Content_Types].xml') + parte(ruta, 'xl/_rels/workbook.xml.rels'), /calcChain/);
  }));

test('con un total abajo, la fila entra antes y todo lo que mira ahí se corre o se estira', () =>
  conKit(({ poner, bandeja }) => {
    const ruta = poner('bandeja/fiados.xlsx', libro());
    bandeja('corregir', 'fiados', '--nueva', '--pon', 'Cliente=Rosa', '--pon', 'Valor=90000');
    const [enero, resumen] = leerHojas(ruta, { numeros: true });
    assert.deepEqual(enero.filas.slice(3), [
      ['Rosa', '', 90000, '', 90000],
      ['TOTAL', '', 805000, '', 755000],
    ]);
    assert.deepEqual(enero.renglones, [1, 2, 3, 4, 5]);
    assert.deepEqual(resumen.filas, [[755000, 2]]);
    const hoja = parte(ruta, 'xl/worksheets/sheet1.xml');
    assert.match(hoja, /<c r="C5" s="1"><f>SUM\(C2:C4\)<\/f><v>805000<\/v><\/c>/);
    assert.match(hoja, /<conditionalFormatting sqref="E2:E4">/);
    assert.match(parte(ruta, 'xl/worksheets/sheet2.xml'), /<f>SUM\('Fiados enero'!E2:E4\)<\/f><v>755000<\/v><\/c>/);
    bandeja('corregir', 'fiados', '--donde', 'Cliente=Rosa', '--pon', 'Abono=90000');
    assert.deepEqual(leerHojas(ruta, { numeros: true })[0].filas.slice(3), [
      ['Rosa', '', 90000, 90000, 0],
      ['TOTAL', '', 805000, '', 665000],
    ]);
  }));

test('sin total abajo, lo que miraba la lista completa cuenta también la fila nueva; "los últimos tres" siguen siendo tres', () =>
  conKit(({ poner, bandeja }) => {
    const gente = [
      ['Nombre', 'Viene', 'Regalo'],
      ['Ana', 'sí', 10],
      ['Leo', 'no', 20],
      ['Sol', 'sí', 30],
      ['Iván', 'sí', 40],
    ];
    const ruta = poner(
      'bandeja/invitados.xlsx',
      excelDePrograma({
        Lista: gente,
        Conteo: [
          ['Vienen', '=COUNTIF(Lista!$B$2:$B$5,"sí")'],
          ['Faltan', '=ROWS(Lista!B2:B5)-B1-COUNTIF(Lista!B2:B5,"no")'],
          ['Últimos tres', '=SUM(Lista!C3:C5)'],
          ['Todo', '=SUM(Lista!C:C)'],
        ],
      }),
    );
    const dice = bandeja(
      'corregir',
      'invitados',
      '--nueva',
      '--pon',
      'Nombre=Rosa',
      '--pon',
      'Viene=sí',
      '--pon',
      'Regalo=500',
    );
    assert.match(
      dice,
      /2 fórmulas que miraban hasta la fila de antes ahora cuentan también la nueva\.\n3 fórmulas que dependían de eso ya quedaron calculadas/,
    );
    assert.deepEqual(leerHojas(ruta, { numeros: true })[1].filas, [
      ['Vienen', 4],
      ['Faltan', 0],
      ['Últimos tres', 90],
      ['Todo', 600],
    ]);
    assert.match(
      parte(ruta, 'xl/worksheets/sheet2.xml'),
      /<f>COUNTIF\(Lista!\$B\$2:\$B\$6,"sí"\)<\/f><v>4<\/v>.*<f>SUM\(Lista!C3:C5\)<\/f><v>90<\/v>/,
    );
    bandeja('corregir', 'invitados', '--donde', 'Nombre=Leo', '--pon', 'Viene=sí');
    assert.deepEqual(leerHojas(ruta, { numeros: true })[1].filas.slice(0, 2), [
      ['Vienen', 5],
      ['Faltan', 0],
    ]);
  }));

test('corregir un Excel que venía sin resultados no cuenta como cero lo que faltaba calcular', () =>
  conKit(({ poner, bandeja }) => {
    const ruta = poner(
      'bandeja/gastos.xlsx',
      excelDePrograma({
        Gastos: [
          ['Qué', 'Cantidad', 'Precio', 'Total'],
          ['Pan', 3, 1200, '=B2*C2'],
          ['Leche', 2, 4500, '=B3*C3'],
          ['TOTAL', '', '', '=SUM(D2:D3)'],
        ],
      }),
    );
    assert.match(
      bandeja('corregir', 'gastos', '--donde', 'Qué=Pan', '--pon', 'Cantidad=5'),
      /2 fórmulas que dependían de eso ya quedaron calculadas/,
    );
    assert.match(
      parte(ruta, 'xl/worksheets/sheet1.xml'),
      /<f>B3\*C3<\/f><v>9000<\/v>.*<f>SUM\(D2:D3\)<\/f><v>15000<\/v>/,
      'y queda con todo a la vista, también en el celular',
    );
  }));

test('entiende las tablas y los nombres de Excel, el total de la tabla y los resultados que son texto', () =>
  conKit(({ poner, bandeja }) => {
    const t = (celda, x) => `<c r="${celda}" t="inlineStr"><is><t>${x}</t></is></c>`;
    const fila = (n, que, cuantos) =>
      `<row r="${n}">${t(`A${n}`, que)}<c r="B${n}"><v>${cuantos}</v></c><c r="C${n}"><f>Ventas[[#This Row],[Cantidad]]*Precio</f><v>${cuantos * 100}</v></c></row>`;
    const hoja = (filas) => `<worksheet ${X}><sheetData>${filas}</sheetData></worksheet>`;
    const ruta = poner(
      'bandeja/ventas.xlsx',
      crearZip([
        {
          nombre: '[Content_Types].xml',
          datos: '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
        },
        {
          nombre: 'xl/workbook.xml',
          datos: `<workbook ${X} xmlns:r="${R}"><sheets><sheet name="Mes d'enero" sheetId="1" r:id="rId1"/><sheet name="Resumen" sheetId="2" r:id="rId2"/></sheets><definedNames><definedName name="IVA">0.19</definedName><definedName name="Precio">Resumen!$B$1</definedName></definedNames></workbook>`,
        },
        {
          nombre: 'xl/_rels/workbook.xml.rels',
          datos: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/worksheet" Target="worksheets/sheet2.xml"/></Relationships>`,
        },
        {
          nombre: 'xl/worksheets/sheet1.xml',
          datos: hoja(
            `<row r="1">${t('A1', 'Producto')}${t('B1', 'Cantidad')}${t('C1', 'Total')}</row>${fila(2, 'Torta', 2)}${fila(3, 'Pan', 3)}<row r="4">${t('A4', 'Total')}<c r="C4"><f>SUBTOTAL(109,Ventas[Total])</f><v>500</v></c></row>`,
          ),
        },
        {
          nombre: 'xl/worksheets/sheet2.xml',
          datos: hoja(
            `<row r="1">${t('A1', 'Precio')}<c r="B1"><v>100</v></c></row><row r="2">${t('A2', 'Con IVA')}<c r="B2"><f>Ventas[[#Totals],[Total]]*(1+IVA)</f><v>595</v></c></row><row r="3">${t('A3', 'Vamos')}<c r="B3" t="str"><f>IF(SUM(Ventas[Total])&gt;=1000,"bien","falta")</f><v>falta</v></c></row><row r="4">${t('A4', 'Raro')}<c r="B4"><f>XIRR(Ventas[Total],Ventas[Cantidad])</f><v>7</v></c></row><row r="5">${t('A5', 'Aparte')}<c r="B5"><f>SUM(A1:A3)</f><v>0</v></c></row>`,
          ),
        },
        {
          nombre: 'xl/worksheets/_rels/sheet1.xml.rels',
          datos: `<Relationships><Relationship Id="rId1" Type="${R}/table" Target="../tables/table1.xml"/></Relationships>`,
        },
        {
          nombre: 'xl/tables/table1.xml',
          datos: `<table ${X} name="Ventas" displayName="Ventas" ref="A1:C4" totalsRowCount="1"><tableColumns count="3"><tableColumn id="1" name="Producto"/><tableColumn id="2" name="Cantidad"/><tableColumn id="3" name="Total"/></tableColumns></table>`,
        },
      ]),
    );
    const hay = () => leerHojas(ruta, { numeros: true }).map((h) => h.filas);
    assert.match(
      bandeja('corregir', 'ventas', '--donde', 'Producto=Torta', '--pon', 'Cantidad=8'),
      /4 fórmulas que dependían de eso ya quedaron calculadas\.\nUna fórmula se calcula cuando la persona lo abra en Excel/,
    );
    assert.deepEqual(hay(), [
      [
        ['Producto', 'Cantidad', 'Total'],
        ['Torta', 8, 800],
        ['Pan', 3, 300],
        ['Total', '', 1100],
      ],
      [['Precio', 100], ['Con IVA', 1309], ['Vamos', 'bien'], ['Raro'], ['Aparte', 0]],
    ]);
    bandeja('corregir', 'ventas', '--nueva', '--pon', 'Producto=Café', '--pon', 'Cantidad=1');
    assert.deepEqual(hay()[0].slice(3), [
      ['Café', 1, 100],
      ['Total', '', 1200],
    ]);
    assert.match(parte(ruta, 'xl/tables/table1.xml'), /ref="A1:C5" totalsRowCount="1"/);
    assert.deepEqual(hay()[1][1], ['Con IVA', 1428]);
  }));

test('deshacer no pisa lo que la persona cambió después', () =>
  conKit(({ poner, bandeja, leer }) => {
    poner('bandeja/fiados.csv', FIADOS);
    bandeja('corregir', 'fiados', '--donde', 'cliente~tornillo', '--pon', 'abono=1');
    poner('bandeja/fiados.csv', `${leer('bandeja/fiados.csv')}Rosa,torta,2027-01-05,80000,0\r\n`);
    assert.match(bandeja('deshacer'), /NO: .*cambió después de eso: no lo devuelvo.*\.atajo\/antes\//);
    assert.match(leer('bandeja/fiados.csv').toString(), /Rosa,torta/);
  }));

test('no corrige lo entregado, lo que está fuera ni un archivo de claves', () =>
  conKit(({ poner, bandeja }) => {
    poner('entregas/2027-01-04-x-v1.txt', 'valor 5');
    assert.match(
      bandeja('corregir', 'entregas/2027-01-04-x-v1.txt', '--antes', 'valor 5', '--ahora', 'valor 6'),
      /NO: .*solo corrijo lo que está en la bandeja y en sus notas/,
    );
    poner('bandeja/.env', 'CLAVE=1');
    assert.match(bandeja('corregir', '.env', '--antes', 'CLAVE=1', '--ahora', 'CLAVE=2'), /NO: .*guarda claves/);
  }));
