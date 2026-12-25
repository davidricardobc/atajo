// Pruebas de "lo que hoy es así", de guardar cosas de la persona sin haber pasado por /arranque y de buscar en todo lo suyo.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { abrirSesion, borrarKit, correr, crearKit, RAIZ_SCRIPTS } from './ayuda.mjs';
import { loQueVale, ponerDato } from '../lib/datos.mjs';
import { avisoDeDosPartes, buscarEnTodo, casi } from '../lib/buscar.mjs';
import { calcular } from '../anotar.mjs';
import { perfilSinLlenar } from '../lib/comun.mjs';

const VIERNES = new Date(2027, 0, 8, 8, 10); // viernes 8 de enero de 2027
/** Un kit con el perfil sin llenar y las plantillas de verdad. */
function conKit(hacer, { nuevo = true } = {}) {
  const raiz = crearKit({ perfilLleno: !nuevo });
  const kit = path.resolve(RAIZ_SCRIPTS, '..');
  fs.copyFileSync(path.join(kit, 'plantillas/manual.plantilla.md'), path.join(raiz, 'plantillas/manual.plantilla.md'));
  if (nuevo)
    for (const f of ['quien-soy.md', 'manual.md', 'prioridades.md'])
      fs.copyFileSync(path.join(kit, 'plantillas/datos/mis-cosas/perfil', f), path.join(raiz, 'mis-cosas/perfil', f));
  const leer = (rel) => fs.readFileSync(path.join(raiz, 'mis-cosas', rel), 'utf8');
  const poner = (rel, texto) => {
    fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
    fs.writeFileSync(path.join(raiz, rel), texto);
  };
  const corre = (script, ...argumentos) => {
    const r = correr(`${script}.mjs`, { raiz, argumentos });
    assert.equal(r.codigo, 0, r.error);
    return r.salida;
  };
  try {
    hacer({ raiz, leer, poner, corre });
  } finally {
    borrarKit(raiz);
  }
}

test('un dato nuevo reemplaza al que hablaba de lo mismo, y el que se vence deja de salir', () => {
  const pon = (antes, dicho, o = {}) => ponerDato(antes, dicho, { ahora: VIERNES, ...o });
  let r = pon('', 'pechuga: $15.600 el kilo');
  assert.match(r.contenido, /^# Lo que hoy es así\n[\s\S]+\n\n- \(2027-01-08\) Pechuga: \$15\.600 el kilo\n$/);
  r = pon(r.contenido, 'Pechuga: $16.800 el kilo.');
  assert.deepEqual([r.antes, r.contenido.match(/echuga/g).length], [['Pechuga: $15.600 el kilo'], 1]);
  r = pon(r.contenido, 'Muslo: $9.000');
  r = pon(r.contenido, 'Vacaciones: del 18 al 29 de enero');
  assert.equal(r.hasta, '2027-01-29');
  assert.match(r.contenido, /- \(2027-01-08, hasta 2027-01-29\) Vacaciones: del 18 al 29 de enero\n$/);
  r = pon(r.contenido, 'Cerrado mañana');
  assert.match(r.contenido, /Cerrado el sábado 9/, '«mañana» queda con su día');
  r = pon(r.contenido, 'El horno está dañado', { hasta: '2027-01-10' });
  assert.throws(() => pon(r.contenido, 'x', { refina: 'submarino' }), /no hay un dato/);
  assert.match(pon(r.contenido, 'El horno ya sirve', { refina: 'horno' }).contenido, /ya sirve/);
  for (const malo of ['', '  - ', 'x'.repeat(301)]) assert.throws(() => pon('', malo));
  conKit(({ raiz, poner }) => {
    poner(
      'mis-cosas/conocimiento/datos.md',
      r.contenido.replace('\n- (2027-01-08) Muslo', '\n- Abre a las 6\n- (2027-01-08) Muslo'),
    );
    assert.equal(loQueVale(raiz, VIERNES).split('\n').length, 6);
    assert.match(loQueVale(raiz, VIERNES), /^- Abre a las 6$/m, 'uno que ella escribió a su manera también vale');
    const enFebrero = loQueVale(raiz, new Date(2027, 1, 1));
    assert.doesNotMatch(enFebrero, /Vacaciones|horno/);
    assert.match(enFebrero, /Pechuga: \$16\.800 el kilo \(2027-01-08\)/);
  });
});

test('anotar --dato lo guarda en el mismo paso, dice qué decía antes, y se deshace', () =>
  conKit(({ raiz, leer, poner, corre }) => {
    poner('bandeja/proveedores.txt', 'pechuga: Don Pollo, 15.600 el kilo\narroz: 4.000\n');
    corre('anotar', 'Don Hernán bajó la pechuga', '--dato', 'Pechuga: $15.200 el kilo');
    const dijo = corre(
      'anotar',
      '--dato',
      'Pechuga: $14.800 el kilo',
      '--dato',
      'Feria: el sábado',
      '--hasta',
      '2027-01-09',
    );
    assert.match(
      dijo,
      /Lo tendré en cuenta siempre: Pechuga: \$14\.800 el kilo \(antes decía «Pechuga: \$15\.200 el kilo»\) \| Feria/,
    );
    assert.match(
      dijo,
      /Un archivo suyo ya habla de eso: bandeja\/proveedores\.txt, renglón 1: «pechuga: Don Pollo, 15\.600 el kilo»\. Si es lo mismo, corrígelo allá ya/,
    );
    assert.match(leer('conocimiento/datos.md'), /hasta 2027-01-09\) Feria/);
    assert.match(abrirSesion(raiz).salida, /## Lo que hoy es así\n- Pechuga: \$14\.800 el kilo/);
    corre('anotar', '--deshacer');
    assert.match(leer('conocimiento/datos.md'), /Pechuga: \$15\.200/);
    const { textos } = calcular(
      {
        pendientes: '',
        ahora: '',
        diario: '',
        prioridades: '',
        manual: '',
        registro: '',
        datos: '- (2027-01-01) Arriendo: 900',
      },
      { que: [], frentes: [], datos: [{ texto: 'Arriendo: 950' }] },
      VIERNES,
    );
    assert.match(
      textos.diario,
      /Cambió: Arriendo: 950\n.*Ya no es así: Arriendo: 900/,
      'lo de antes queda en el diario',
    );
  }));

test('avisa que un archivo suyo dice otra cifra, y no si ya dicen lo mismo o hablan de otra cosa', () =>
  conKit(({ raiz, poner }) => {
    poner(
      'bandeja/cotizaciones.csv',
      'folio,cliente,telefono,monto,vence\nC-118,Arq. Daniela Montes,477 555 0119,61200,2027-01-07\n',
    );
    poner('bandeja/herencia.csv', 'What,Today,Note\nLoan to Ewan,3500,"repaid 2,500 (June 12, and 500 cash)"\n');
    poner('bandeja/inventario.csv', 'item,cases,units_per_case\npeanut butter,8,12\ncanned vegetables,9,24\n');
    poner(
      'bandeja/obra.csv',
      'job,trade,contractor,net\n1,Plumbing,Dobbs & Son,120\n2,Roofing,Dobbs & Son,340\n3,Plumbing,Dobbs & Son,95\n',
    );
    poner(
      'bandeja/banco.csv',
      'Date,Description,Withdrawals,Balance\n2026-09-14,CHEQUE 118 D RANKIN MOTOR,900.00,10953.23\n',
    );
    poner(
      'bandeja/correo ingeniero.txt',
      'De: Ing. Paz\nAsunto: fumigación\n\nLas colmenas tienen que estar retiradas 72 horas.\n',
    );
    poner('bandeja/comisiones.txt', '1. La comisión se calcula sobre la venta sin IVA (16%).\n');
    poner('bandeja/abiertas.csv', 'folio,cliente,monto\nC-125,Constructora Bajío Norte,96000\n');
    poner(
      'bandeja/Chat de WhatsApp con Don Segundo.txt',
      '28-12-26, 09:05 - Neli: el calefont se apaga solo\n28-12-26, 09:12 - Don Segundo: le cobro 25.000 por el calefont\n',
    );
    const avisa = (dato) => avisoDeDosPartes(raiz, [dato]);
    for (const otraCosa of [
      'Arq. Daniela Montes: no llamarle, solo WhatsApp y después de las 6 pm',
      'Arq. Daniela Montes: vence el jueves 7 de enero de 2027',
      'Arq. Daniela Montes: contesta en el 477 555 0119',
      'Arq. Daniela Montes: vence 2027-01-15',
      'Peanut butter: Priya brings it at 9.30, 2 cases',
      'Peanut butter: 126 jars for January 9',
      'Ewan loan unpaid: $3,500 ($6,000 less $2,500 repaid)',
      'Dobbs invoice agreed: £3,501.30 inc VAT (£2,917.75 net)',
      'Calefont cabaña 2: arreglado, 30.000',
      'Rankin claim: $1,800, unproven',
      'Colmenas vivas: 127',
      'Comisión de diciembre: faltan 4,100',
      'C-118 con 10% por corte: 67,564.80 sin IVA',
      'Saturday 9 January: truck out by midnight, $450',
    ])
      assert.equal(avisa(otraCosa), '', otraCosa);
    for (const [dato, donde] of [
      ['Arq. Daniela Montes: ahora son 67.564 sin IVA', 'cotizaciones.csv'],
      ['Loan to Ewan: $3,000', 'herencia.csv'],
      ['Daniela, celular nuevo: 477 555 0120', 'cotizaciones.csv'],
    ])
      assert.match(avisa(dato), new RegExp(`ya habla de eso: bandeja/${donde}, fila 2: `), dato);
  }));

test('una regla o un dato se guardan desde el primer minuto, sin pasar por /arranque', () =>
  conKit(({ raiz, leer, corre }) => {
    assert.match(
      corre('memoria', 'guardar', 'Los mensajes a clientes van sin emojis', '--en', 'hablarme'),
      /Guardada en "Cómo hablarme"/,
    );
    assert.match(
      corre('memoria', 'guardar', 'Dirección nueva: calle 10 # 4-20', '--en', 'datos'),
      /^Guardado: lo tendré en cuenta siempre\. Dirección nueva/,
    );
    assert.match(
      corre('memoria', 'guardar', 'Dirección nueva: carrera 7 # 12-08', '--en', 'datos'),
      /Antes decía: Dirección nueva: calle 10/,
    );
    // Si queda otro que habla casi de lo mismo, lo dice con su orden para borrarlo; uno que no tiene que ver, no
    corre(
      'memoria',
      'guardar',
      'Entrega del sábado, faltan cajas (cuenta del lunes): 5 de verduras, 2 de maní',
      '--en',
      'datos',
    );
    const otra = corre(
      'memoria',
      'guardar',
      'Entrega del sábado: Gail manda las verduras; faltan 2 de maní',
      '--en',
      'datos',
    );
    assert.match(otra, /habla casi de lo mismo y sigue guardado: «Entrega del sábado[^,]*, faltan cajas/);
    assert.match(corre('memoria', 'borrar', /borrar (\S+)$/m.exec(otra)[1]), /faltan cajas/);
    assert.doesNotMatch(corre('memoria', 'guardar', 'Torta de 40: $170.000', '--en', 'datos'), /casi de lo mismo/);
    corre('memoria', 'borrar', 'Gail manda');
    corre('memoria', 'borrar', 'Torta de 40');
    assert.match(corre('memoria', 'conoce', 'IVA'), /Ya sabe qué es: IVA\./);
    const manual = leer('perfil/manual.md');
    assert.doesNotMatch(manual, /sin llenar|\{\{/);
    assert.match(manual, /^# Manual$/m, 'sin nombre, no inventa uno');
    assert.match(manual, /sin emojis/);
    assert.equal(perfilSinLlenar(raiz), true, 'quién es sigue sin saberse');
    assert.match(corre('memoria', 'lista'), /Lo que hoy es así \(1\)\n.*carrera 7/);
    const id = /\[(\w+)\] Dirección/.exec(corre('memoria', 'lista'))[1];
    corre('memoria', 'pausar', id);
    assert.doesNotMatch(leer('conocimiento/datos.md'), /carrera 7/);
    corre('memoria', 'reactivar', /\[(\w+)\] Dirección/.exec(corre('memoria', 'lista'))[1]);
    assert.match(
      leer('conocimiento/datos.md'),
      /\) Dirección nueva: carrera 7 # 12-08\n$/,
      'vuelve sin una sección inventada',
    );
  }));

test('el perfil se llena por partes, con lo que va contando', () =>
  conKit(({ raiz, leer, corre }) => {
    corre('memoria', 'guardar', 'Los mensajes van cortos', '--en', 'hablarme');
    corre('perfil', '--oficio', 'almuerzos por encargo en Pereira');
    assert.match(leer('perfil/manual.md'), /^- Almuerzos por encargo en Pereira\.$/m);
    assert.equal(perfilSinLlenar(raiz), false);
    assert.match(abrirSesion(raiz).salida, /No ha dicho qué quiere lograr/);
    corre('perfil', '--nombre', 'Marleny Cano', '--trato', 'usted');
    const manual = leer('perfil/manual.md');
    assert.match(manual, /^# Manual de Marleny Cano$/m);
    assert.match(manual, /^- Marleny Cano \(Marleny\)\. Almuerzos por encargo en Pereira\.$/m);
    assert.match(manual, /de usted\./);
    assert.match(manual, /Los mensajes van cortos/, 'lo que ya había dicho se queda');
  }));

test('buscar encuentra en todo lo suyo, por el nombre y por lo que dice, también con una letra mal', () =>
  conKit(({ raiz, poner, corre }) => {
    poner('bandeja/citas.txt', 'Mar 5 ene Dr. Patel, medicina general\nJue 14 ene Dr. Patek, podología\n');
    poner(
      'mis-cosas/clientes/hotel/cotizacion.csv',
      'folio,cliente,monto\nC-1,Hotel Real,1000\nC-2,Lorena Padilla,2000\n',
    );
    poner('mis-cosas/bitacora/diario/2027-01-05.md', '# Diario\n\n- 08:10 · Lorena Padilla pidió rebaja\n');
    poner('bandeja/claves.key', 'Padilla: 1234');
    const en = (que) => buscarEnTodo(raiz, que).hallados.map((x) => x.rel);
    assert.deepEqual(
      en('padilla'),
      ['mis-cosas/clientes/hotel/cotizacion.csv', 'mis-cosas/bitacora/diario/2027-01-05.md'],
      'primero lo de ella, después las notas; las claves, nunca',
    );
    assert.deepEqual(en('¿cuánto es lo de Lorena?'), en('lorena'));
    assert.match(
      corre('bandeja', 'buscar', 'padilla'),
      /cotizacion\.csv.*\n {2}fila 3: folio: C-2 · cliente: Lorena Padilla · monto: 2000/,
    );
    assert.match(
      corre('bandeja', 'buscar', 'cotización hotel'),
      /cotizacion\.csv/,
      'el nombre del archivo también cuenta',
    );
    assert.match(
      corre('bandeja', 'buscar', 'podólogo', 'patek'),
      /Dr\. Patek[\s\S]*también sale «Patel», que se escribe casi igual/,
    );
    assert.match(corre('bandeja', 'buscar', 'padila'), /^Nadie lo escribió así\. Esto se le parece/);
    assert.match(corre('bandeja', 'buscar', 'submarino'), /^Nada dice eso en \d+ archivos/);
    assert.equal(correr('bandeja.mjs', { raiz, argumentos: ['buscar'] }).codigo, 1);
    assert.deepEqual(
      [
        ['patek', 'patel'],
        ['lorena', 'lorenzo'],
        ['casa', 'caso'],
        ['pan', 'pin'],
        ['4821', '4822'],
      ].map(([a, b]) => casi(a, b)),
      [true, false, true, false, false],
    );
  }));

test('buscar una cifra o un celular escritos de otra forma, y sin confundir lo de fábrica con lo suyo', () =>
  conKit(({ raiz, poner }) => {
    poner(
      'bandeja/ventas.csv',
      'folio,cliente,monto,telefono\nC-1,Hotel Real,"67,564.80",477 555 0164\nC-2,Lorena,67564,4775550199\n',
    );
    const en = (que, como) => buscarEnTodo(raiz, que, como).hallados.flatMap((x) => x.en.map((y) => y.donde));
    assert.deepEqual(
      [en('67,564'), en('67564'), en('67.564')],
      [
        ['fila 2', 'fila 3'],
        ['fila 2', 'fila 3'],
        ['fila 2', 'fila 3'],
      ],
    );
    assert.deepEqual([en('4775550164'), en('477 555 0164'), en('477 555 0199')], [['fila 2'], ['fila 2'], ['fila 3']]);
    assert.deepEqual(buscarEnTodo(raiz, '67564').hallados[0].en[0].marcas, ['67564'], 'dice qué resaltar');
    // Mientras escribe, la última palabra puede ir a medias
    assert.deepEqual(
      [en('lo'), en('lo', { escribiendo: true }), en('hotel re', { escribiendo: true })],
      [[], ['fila 3'], ['fila 2']],
    );
    // «Parqueadero» está en la plantilla de sus pendientes: ella no lo ha dicho
    assert.match(fs.readFileSync(path.join(raiz, 'mis-cosas/bitacora/pendientes.md'), 'utf8'), /Parqueadero/);
    assert.deepEqual(en('parqueadero'), []);
    poner(
      'mis-cosas/bitacora/pendientes.md',
      `${fs.readFileSync(path.join(raiz, 'mis-cosas/bitacora/pendientes.md'), 'utf8')}\n- Pagar el parqueadero del centro\n`,
    );
    assert.equal(en('parqueadero').length, 1, 'y si el archivo cambia, se vuelve a leer');
  }));

test('buscar no saca una clave: el archivo que las guarda no se abre, y un renglón con una se tapa', () =>
  conKit(({ raiz, poner, corre }) => {
    poner('bandeja/claves del banco.txt', 'Bancolombia usuario marta 9921');
    poner('bandeja/notas.txt', 'Reunión con Bancolombia el lunes\nLa clave de Bancolombia es marta9921\n');
    const dice = corre('bandeja', 'buscar', 'bancolombia');
    assert.match(dice, /Reunión con Bancolombia[\s\S]*no se muestra/);
    assert.doesNotMatch(dice, /9921/);
    assert.match(corre('bandeja', 'buscar', 'usuario'), /Sin abrir, porque guarda claves: «claves del banco\.txt»/);
    assert.match(
      corre('bandeja', 'buscar', 'claves banco'),
      /claves del banco\.txt .*por el nombre/,
      'que está, sí lo dice',
    );
  }));
