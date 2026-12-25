// Pruebas de las cuentas de sus tablas: la fila que no da se dice, y si hay duda, no se dice nada.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { borrarKit, correr, crearKit } from './ayuda.mjs';
import { cuentas } from '../lib/a-mano.mjs';
import { descuadres, noCuadra } from '../lib/cuadra.mjs';
import { hablarComo } from '../lib/idiomas.mjs';
import { armarInicio } from '../lib/inicio.mjs';
import { aXlsx } from '../lib/xlsx.mjs';

const VIERNES = new Date(2027, 0, 8, 8, 10); // viernes 8 de enero de 2027
const tabla = (texto) => {
  const [titulos, ...cuerpo] = texto
    .trim()
    .split('\n')
    .map((l) => l.trim().split(';'));
  return { titulos, cuerpo };
};
const dice = (texto) => noCuadra(tabla(texto), { ahora: VIERNES }).map((x) => `${x.quien}: ${x.dice}`);
function conArchivos(archivos, hacer) {
  const raiz = fs.realpathSync(crearKit());
  const poner = (rel, datos) => {
    const r = path.join(raiz, rel);
    fs.mkdirSync(path.dirname(r), { recursive: true });
    fs.writeFileSync(r, datos);
    return r;
  };
  try {
    for (const [rel, datos] of Object.entries(archivos)) poner(rel, datos);
    return hacer(raiz, poner);
  } finally {
    borrarKit(raiz);
    hablarComo(false);
  }
}
const bandeja = (raiz, ...argumentos) => {
  const r = correr('bandeja.mjs', { raiz, argumentos });
  return r.salida + r.error;
};

const HORAS =
  'fecha;entra;sale;horas\n2026-12-28;8:00 am;1:00 pm;5\n2026-12-30;8:00 am;1:30 pm;5,5\n2027-01-01;8:00 am;12:00 pm;5\n2027-01-07;9:00 am;12:30 pm;3,5';
const COBROS =
  'paciente;sesiones;valor;cobrado\nHugo Bianchi;5;30.000;150.000\nMarta Giménez;8;34.000;272.000\nSilvina Roldán;4;34.000;102.000\nNorma Giménez;3;34.000;102.000\nGraciela Sosa;6;34.000;204.000';

test('aprende de la misma tabla qué cuenta hace, y dice la fila donde no da', () => {
  assert.deepEqual(dice(HORAS), ['1 de enero: de 8:00 am a 12:00 pm son 4 horas, y «horas» dice 5']);
  assert.deepEqual(
    dice(HORAS.split('\n').slice(0, 4).join('\n')),
    ['1 de enero: de 8:00 am a 12:00 pm son 4 horas, y «horas» dice 5'],
    'con tres filas basta si la columna dice que son horas',
  );
  assert.deepEqual(
    dice(HORAS.split('\n').slice(0, 4).join('\n').replace('horas', 'turno')),
    [],
    'si no lo dice, tres filas son pocas',
  );
  assert.deepEqual(
    dice(COBROS),
    ['Silvina Roldán: faltan 34.000 (sesiones 4 × valor 34.000 da 136.000, y «cobrado» va en 102.000)'],
    'lo que no ha entrado es plata que falta, no una cuenta mal hecha',
  );
  assert.deepEqual(
    dice(COBROS.replace('4;34.000;102.000', '4;34.000;170.000')),
    ['Silvina Roldán: sesiones 4 × valor 34.000 da 136.000, y «cobrado» dice 170.000'],
    'y si entró de más, hay que mirarla',
  );
  assert.deepEqual(
    dice(
      'huésped;llega;sale;noches;por noche;total\nOyarzún;2027-01-08;2027-01-11;3;95.000;285.000\nCárcamo;2027-01-09;2027-01-13;4;80.000;320.000\nMuñoz;2027-01-10;2027-01-12;3;80.000;240.000\nVidal;2027-01-15;2027-01-20;5;95.000;475.000\nSoto;2027-01-16;2027-01-18;2;80.000;160.000',
    ),
    ['Muñoz, 10 de enero: del 10 de enero al 12 de enero son 2, y «noches» dice 3'],
    'una vez por fila, desde la primera cuenta que falla',
  );
  assert.deepEqual(
    dice(
      `llega;huésped;sale;noches\n${['Ana', 'Beto', 'Cira', 'Dani', 'Elsa', 'Fito'].map((quien, i) => `2027-01-0${i + 1};${quien};2027-01-${String(i + 3 + (i % 3)).padStart(2, '0')};${2 + (i % 3) + (quien === 'Dani' ? 1 : 0)}`).join('\n')}`,
    ),
    ['Dani, 4 de enero: del 4 de enero al 6 de enero son 2, y «noches» dice 3'],
    'aunque llegue uno cada día, y la columna vaya de uno en uno',
  );
  assert.deepEqual(
    dice(
      'mes;arriendo;servicios;total\nseptiembre;1.200.000;210.000;1.410.000\noctubre;1.200.000;198.000;1.398.000\nnoviembre;1.200.000;205.000;1.405.000\ndiciembre;1.200.000;230.000;1.340.000',
    ),
    ['diciembre: arriendo 1.200.000 + servicios 230.000 da 1.430.000, y «total» dice 1.340.000'],
  );
  assert.deepEqual(
    dice(
      'cliente;valor;abono\nTornillo;500.000;0\nDoña Lucía;850.000;200.000\nDon Gustavo;515.000;0\nTOTAL QUE ME DEBEN;1.765.000;',
    ),
    ['TOTAL QUE ME DEBEN: dice 1.765.000, y lo de arriba, menos «abono», suma 1.665.000'],
  );
});

test('si hay duda, callado: el almuerzo, un descuento parejo, una fila anulada, pocas filas o una cuenta que no es de esa tabla', () => {
  assert.deepEqual(
    dice(
      'quién;entra;sale;horas\nAna;8:00;12:00;4\nLuis;7:00;10:00;3\nAna;8:00;13:00;5\nLuis;8:00;17:00;8\nAna;8:00;11:30;3,5',
    ),
    [],
    'de 8 a 5 con una hora de almuerzo son 8',
  );
  assert.deepEqual(
    dice(
      'producto;cantidad;precio;total\npan;10;500;5.000\ncafé;4;3.500;14.000\ntorta;2;45.000;81.000\nqueso;3;12.000;36.000\nponqué;2;30.000;54.000\nleche;6;4.200;25.200\narepa;12;900;10.800',
    ),
    [],
    'a dos les hizo el 10 %',
  );
  assert.deepEqual(
    dice(
      'huésped;noches;por noche;total;estado\nOyarzún;3;95.000;285.000;ok\nCárcamo;4;80.000;0;cancelada\nVidal;5;95.000;475.000;ok\nSoto;2;80.000;160.000;ok\nMuñoz;6;80.000;480.000;ok',
    ),
    [],
  );
  assert.deepEqual(dice('a;b;c\n2;3;6\n4;5;21'), []);
  assert.deepEqual(
    dice('cliente;pedidos;edad;visitas\nAna;2;30;4\nLuis;3;41;9\nRosa;1;25;3\nHugo;4;52;7\nOlga;2;38;6'),
    [],
  );
  assert.deepEqual(
    dice('gasto;valor\nHoja de resumen;10\nTotal ventas;5.200.000\nTotal gastos;1.900.000\nQueda;3.300.000'),
    [],
    'en un resumen, «Total» no suma lo de encima',
  );
});

test('en inglés, y es el mismo aviso aunque se lea otro día, en otro idioma o en una copia', () =>
  conArchivos({}, (raiz) => {
    const [es] = noCuadra(tabla(HORAS), { ahora: VIERNES });
    hablarComo(true);
    const [en] = noCuadra(tabla(HORAS), { ahora: new Date(2027, 5, 1) });
    assert.equal(en.dice, '8:00 am to 12:00 pm is 4 hours, and "horas" says 5');
    assert.equal(en.id, es.id);
    hablarComo(raiz);
    const filas = [
      ['Paciente', 'Sesiones', 'Valor', 'Cobrado'],
      ['Hugo Bianchi', 5, 30000, 150000],
      ['Marta Giménez', 8, 34000, 272000],
      ['Silvina Roldán', 4, 34000, 102000],
      ['Norma Giménez', 3, 34000, 102000],
      ['Graciela Sosa', 6, 34000, 204000],
    ];
    assert.equal(descuadres([{ nombre: 'Hoja 1', filas }], { deExcel: true })[0].id, noCuadra(tabla(COBROS))[0].id);
  }));

test('Claude lo sabe al empezar, al leer y al sumar, con lo que daría la suma bien hecha', () =>
  conArchivos(
    {
      'bandeja/horas.csv': HORAS,
      'bandeja/cobros.csv': COBROS,
      'mis-cosas/clientes/consultorio/copia.xlsx': aXlsx([
        { nombre: 'Dic', filas: COBROS.split('\n').map((l) => l.split(';')) },
      ]),
    },
    (raiz, poner) => {
      const inicio = armarInicio(raiz, { ahora: VIERNES });
      const linea = inicio.split('\n').find((l) => l.startsWith('No cuadra: '));
      assert.match(linea, /1 de enero: de 8:00 am a 12:00 pm son 4 horas, y «horas» dice 5 \(bandeja\/horas\.csv\)/);
      assert.doesNotMatch(linea, /Silvina/);
      const pagos = inicio.split('\n').find((l) => l.startsWith('Pagos incompletos: '));
      assert.match(pagos, /Silvina Roldán: faltan 34\.000 \([^)]*\) \([^)]*\)\.$/);
      assert.equal(pagos.split('Silvina').length, 2, 'la copia del mismo archivo no lo dice otra vez');
      assert.match(bandeja(raiz, 'leer', 'horas.csv'), /Ojo, no cuadra:\n- 1 de enero[^\n]*son 4 horas/);
      assert.match(
        bandeja(raiz, 'leer', 'cobros.csv', '--donde', 'paciente~silvina'),
        /1 de 5 filas[\s\S]*Pagos incompletos:\n- Silvina/,
      );
      assert.doesNotMatch(
        bandeja(raiz, 'leer', 'cobros.csv', '--donde', 'paciente~hugo'),
        /no cuadra/,
        'solo de lo que leyó',
      );
      assert.match(
        bandeja(raiz, 'cuenta', 'horas.csv', '--suma', 'horas'),
        /Suma de «horas»: 19 [\s\S]*Ojo, no cuadra: 1 de enero[^\n]* la suma es 18\. /,
      );
      assert.match(
        bandeja(raiz, 'cuenta', 'cobros.csv', '--suma', 'cobrado'),
        /Suma de «cobrado»: 830\.000 [\s\S]*Pagos incompletos: Silvina Roldán: faltan 34\.000 \([^)]*\)\./,
      );
      assert.doesNotMatch(
        bandeja(raiz, 'cuenta', 'cobros.csv', '--suma', 'cobrado'),
        /no cuadra|la suma es/,
        'lo cobrado es lo cobrado',
      );
      assert.doesNotMatch(
        bandeja(raiz, 'cuenta', 'cobros.csv', '--suma', 'cobrado', '--donde', 'paciente~hugo'),
        /no cuadra|incompletos/,
      );
      assert.match(bandeja(raiz, 'cuadra'), /Revisé 3 tablas: horas, días[^\n]*\n- /);
      assert.match(bandeja(raiz, 'cuadra', 'horas.csv'), /Revisé una tabla[^\n]*\n- 1 de enero/);
      poner('mis-cosas/ajustes.json', '{ "inicio": { "archivos": false } }');
      assert.doesNotMatch(armarInicio(raiz, { ahora: VIERNES }), /No cuadra/, 'apagó la lectura al empezar');
    },
  ));

test('una caja: lo que entró menos lo que salió es lo que queda, sin lo anulado', () => {
  const CAJA =
    'date;what;in;out;note\n01/12;float;200;;\n03/12;gaffer tape;;23.80;\n03/12;gaffer tape;;23.80;VOID, in twice\n12/12;top up;150;;\n13/12;milk;;9.90;\n;IN THE TIN (me, Sunday);;;';
  assert.deepEqual(dice(`${CAJA}292.50`), [
    'IN THE TIN (me, Sunday): dice 292.50, y entró 350 menos 33.70 que salió: son 316.30. Esa cifra cuenta «gaffer tape», que está anulado',
  ]);
  assert.deepEqual(dice(`${CAJA}300.00`), [
    'IN THE TIN (me, Sunday): dice 300, y entró 350 menos 33.70 que salió: son 316.30',
  ]);
  assert.deepEqual(dice(`${CAJA}316.30`), []);
  const LIBRETA =
    'fecha;concepto;entra;sale;saldo\n2026-12-01;base;100.000;;100.000\n2026-12-02;pan;;12.000;88.000\n2026-12-03;venta;45.000;;133.000\n2026-12-04;luz;;30.000;113.000\n2026-12-05;taxi;;8.000;105.000\n2026-12-06;venta;20.000;;125.000';
  assert.deepEqual(
    dice(LIBRETA),
    ['luz: el saldo dice 113.000, y con lo de esa fila da 103.000'],
    'solo donde se dañó, no en las que siguen',
  );
  const alReves = (l) => {
    const [t, ...f] = l.split('\n');
    return [t, ...f.reverse()].join('\n');
  };
  assert.deepEqual(dice(alReves(LIBRETA)), dice(LIBRETA), 'como el extracto del banco, lo más nuevo arriba');
  for (const callada of [
    LIBRETA.replace(
      /;113\.000|;105\.000|;125\.000/g,
      (x) => ({ ';113.000': ';103.000', ';105.000': ';95.000', ';125.000': ';115.000' })[x],
    ),
    'producto;inicial;entradas;salidas;quedan\npan;10;5;3;12\nleche;20;0;4;16\nqueso;7;6;1;12\narroz;9;2;8;3\nsal;4;4;4;4', // un inventario no es una caja
    'huésped;entrada;salida;saldo\nAna;2027-01-08;2027-01-10;50.000\nLuis;2027-01-09;2027-01-12;0\nMarta;2027-01-10;2027-01-11;75.000\nEva;2027-01-12;2027-01-15;30.000',
    `${CAJA}316.30`.replace('9.90', 'como diez'), // una casilla que no se entiende
  ])
    assert.deepEqual(dice(callada), [], callada);
  hablarComo(true);
  try {
    assert.match(
      dice(`${CAJA}292.50`)[0],
      /says 292\.50, and 350 in minus 33\.70 out is 316\.30\. That figure counts «gaffer tape», which is void/,
    );
  } finally {
    hablarComo(false);
  }
});

test('si ella dice que así está bien, no se le vuelve a decir; si una cifra cambia, sí', () =>
  conArchivos({ 'bandeja/cobros.csv': COBROS }, (raiz, poner) => {
    assert.match(bandeja(raiz, 'cuadra', '--bien', 'nadie'), /no hay nada por revisar de "nadie"/);
    assert.match(bandeja(raiz, 'cuadra', '--bien', 'silvina'), /Listo, no se le vuelve a decir: Silvina Roldán/);
    assert.deepEqual(cuentas(raiz), []);
    assert.match(bandeja(raiz, 'cuadra'), /Todo da\./);
    assert.doesNotMatch(bandeja(raiz, 'leer', 'cobros.csv'), /Ojo, no cuadra|incompletos/);
    assert.doesNotMatch(bandeja(raiz, 'cuenta', 'cobros.csv', '--suma', 'cobrado'), /Ojo, no cuadra|incompletos/);
    assert.match(
      bandeja(raiz, 'leer', 'cobros.csv', '--donde', 'paciente~silvina'),
      /De ellos ya anotaste:\n- \([\d-]+\) Revisado, así está bien: Silvina/,
      'y queda en el diario',
    );
    poner('bandeja/cobros.csv', COBROS.replace('4;34.000;102.000', '4;34.000;120.000'));
    assert.deepEqual(
      cuentas(raiz).map((x) => x.quien),
      ['Silvina Roldán'],
    );
  }));
