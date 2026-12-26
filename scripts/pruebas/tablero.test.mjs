// Pruebas del tablero: lo que muestra, lo que se hace con un clic, deshacer y sus defensas.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { copiarCarpeta, fechaHoy } from '../lib/comun.mjs';
import { abrirSesion, crearKit, borrarKit, correr, RAIZ_SCRIPTS } from './ayuda.mjs';
import { escuchar } from '../lib/servidor-local.mjs';
import { guardarBorradores } from '../lib/borradores.mjs';
import { guardarContacto } from '../lib/contactos.mjs';
import { elDia } from '../lib/dia.mjs';
import { alAbrir, estado, hacer, unaEntrega, usarMensaje } from '../lib/tablero.mjs';
import { crearServidor, huellaDelTablero, saludar } from '../lib/tablero-servidor.mjs';
import { servirAqui, yaAbierta } from '../lib/pagina-local.mjs';
import { leerRed } from '../red.mjs';
import { region } from '../lib/region.mjs';
import { TEXTOS, textosPara } from '../lib/tablero-textos.mjs';

process.env.ATAJO_ABRIR_SIMULAR = path.join(
  fs.realpathSync(process.env.TEMP ?? process.env.TMPDIR ?? '/tmp'),
  `atajo-tablero-${process.pid}.txt`,
);
const abiertos = () => {
  try {
    return fs
      .readFileSync(process.env.ATAJO_ABRIR_SIMULAR, 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
  } catch {
    return [];
  }
};
process.on('exit', () => fs.rmSync(process.env.ATAJO_ABRIR_SIMULAR, { force: true }));

const LISTAS =
  '# Pendientes\n\n## Cola\n\n1. Pagarle la harina a don Gustavo, el martes (2026-12-21)\n2. Llamar al técnico (2026-12-21)\n   - Tiene la nevera desde octubre\n3. Comprar el regalo (2026-12-21)\n\n## Del usuario\n\n- Cobrarle a doña Lucía (2026-12-21)\n\n## Parqueadero\n\n- Cambiar el aviso (2026-12-21)\n';
function conMarta(hacerlo) {
  const raiz = fs.realpathSync(crearKit());
  const poner = (rel, t) => {
    const r = path.join(raiz, rel);
    fs.mkdirSync(path.dirname(r), { recursive: true });
    fs.writeFileSync(r, t);
    return r;
  };
  poner('mis-cosas/bitacora/pendientes.md', LISTAS);
  poner(
    'mis-cosas/bitacora/ahora.md',
    '# Ahora\n\n## Frentes abiertos\n\n## Espera decisión\n\n- ¿Subo la torta a 100.000?\n\n## Última actualización\n\n2026-12-21\n',
  );
  fs.utimesSync(
    path.join(raiz, 'mis-cosas/bitacora/ahora.md'),
    new Date(Date.now() - 36e5),
    new Date(Date.now() - 36e5),
  ); // trabajaron hace una hora: lo que deje ahora es nuevo
  poner(
    'mis-cosas/perfil/prioridades.md',
    '# Prioridades\n\n## Prioridad 1: Vender más tortas\n\n- Fecha límite: 2027-03-22\n- Señal de éxito: al mes. Va 11 de 12\n\n## Prioridad 2: Pagar el horno\n\n- Señal de éxito: Va $1.200.000 de $4.800.000\n',
  );
  poner('mis-cosas/mensajes/torta-de-20.md', '# Torta de 20\n\n¡Hola, **[nombre]**! Vale $95.000.\n');
  poner('entregas/2026-12-20-dona-lucia-cotizacion-v2.pdf', 'x');
  poner('entregas/LEEME.txt', 'x');
  const fin = () => borrarKit(raiz);
  try {
    const r = hacerlo(raiz, poner);
    if (r?.then) return r.finally(fin);
    fin();
    return r;
  } catch (e) {
    fin();
    throw e;
  }
}
const lee = (raiz, rel) => fs.readFileSync(path.join(raiz, 'mis-cosas', rel), 'utf8');

test('muestra lo que la persona tiene entre manos, y su versión cambia solo si algo cambió', () =>
  conMarta((raiz, poner) => {
    const e = estado(raiz);
    assert.deepEqual(
      [e.cola.map((x) => x.texto), e.suyas.map((x) => x.texto), e.decide.map((x) => x.texto), e.despues],
      [
        ['Pagarle la harina a don Gustavo, el martes', 'Llamar al técnico', 'Comprar el regalo'],
        ['Cobrarle a doña Lucía'],
        ['¿Subo la torta a 100.000?'],
        ['Cambiar el aviso'],
      ],
    );
    assert.deepEqual(e.cola[1].notas, ['Tiene la nevera desde octubre']);
    assert.deepEqual(
      e.metas.map((m) => [m.titulo, m.van, m.total]),
      [
        ['Vender más tortas', '11', '12'],
        ['Pagar el horno', '$1.200.000', '$4.800.000'],
      ],
    );
    assert.deepEqual(
      e.mensajes.map((m) => [m.titulo, m.texto]),
      [['Torta de 20', '¡Hola, *[nombre]*! Vale $95.000.']],
    );
    assert.deepEqual(
      e.entregas.map((x) => [x.titulo, x.tipo, x.version, x.ruta]),
      [['Dona lucia cotizacion', 'PDF', 2, undefined]],
      'nunca sale una ruta',
    );
    assert.equal(estado(raiz).version, e.version);
    poner('bandeja/ventas.xlsx', 'x');
    assert.notEqual(estado(raiz).version, e.version);
    assert.deepEqual(
      estado(raiz).bandeja.map((x) => x.nombre),
      ['ventas.xlsx'],
    );
    fs.writeFileSync(path.join(raiz, 'bandeja/factura.pdf.exe'), 'MZ');
    assert.deepEqual(
      Object.fromEntries(estado(raiz).bandeja.map((x) => [x.nombre, x.programa])),
      { 'ventas.xlsx': false, 'factura.pdf.exe': true },
      'un programa no se ofrece para leer',
    );
    fs.rmSync(path.join(raiz, 'bandeja/factura.pdf.exe'));
  }));

test('lo que sus archivos dicen para hoy sale en su página, se marca como hecho y se deshace; el archivo no se toca', () =>
  conMarta(async (raiz, poner) => {
    const dia = (n) => {
      const x = new Date();
      x.setDate(x.getDate() + n);
      return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    };
    const cuentas = `cuenta,valor,vence,pagada\nluz,148.220,${dia(0)},no\nagua,61.400,${dia(1)},no\nregalo de Sofía,20.000,${dia(9)},no\n`;
    poner('bandeja/cuentas.csv', cuentas);
    poner('bandeja/horario.txt', 'Abrimos de lunes a domingo, 7 a 1\n');
    const suyos = () => estado(raiz).agenda.map((x) => [x.dia.faltan, x.texto, x.de]);
    assert.deepEqual(
      suyos(),
      [
        [0, 'luz (vence) · 148.220 · pagada: no', 'cuentas.csv'],
        [1, 'agua (vence) · 61.400 · pagada: no', 'cuentas.csv'],
      ],
      'lo de todos los días no se repite',
    );
    assert.equal(JSON.stringify(estado(raiz)).includes('bandeja/cuentas'), false, 'nunca sale una ruta');
    const luz = estado(raiz).agenda[0].id;
    const hecho = hacer(raiz, { accion: 'hecho', id: luz });
    assert.deepEqual(
      suyos().map((x) => x[1]),
      ['agua (vence) · 61.400 · pagada: no'],
    );
    assert.match(estado(raiz).hoy[0].texto, /^Hecho: luz/);
    assert.equal(fs.readFileSync(path.join(raiz, 'bandeja/cuentas.csv'), 'utf8'), cuentas);
    hacer(raiz, { accion: 'deshacer', id: hecho.anotacion });
    assert.equal(suyos().length, 2);
    hacer(raiz, { accion: 'recordado', id: luz, cuando: `${dia(0)} 17:00` });
    assert.match(estado(raiz).hoy[0].texto, /^Recordatorio puesto: luz/);
    // Si ya lo tiene en su lista para ese día, no sale dos veces; y sin nada en las listas, eso es lo que sigue
    hacer(raiz, { accion: 'agregar', texto: 'Pagar el recibo del agua, mañana' });
    assert.deepEqual(
      suyos().map((x) => x[1]),
      ['luz (vence) · 148.220 · pagada: no'],
    );
    poner('mis-cosas/bitacora/pendientes.md', '# Pendientes\n\n## Cola\n');
    assert.equal(estado(raiz).sigue, luz);
    const { texto } = elDia(raiz);
    assert.match(
      texto,
      /\n- \*Hoy:\* luz \(vence\) · 148\.220[^\n]*\n- \*Mañana:\* agua/,
      'y se va con ella al celular',
    );
  }));

test('una cuenta que no da en su Excel sale en su página: abre el archivo, o dice que así está bien, y eso también se deshace', () =>
  conMarta(async (raiz, poner) => {
    poner(
      'bandeja/horas de Luis.csv',
      'fecha;entra;sale;horas\n2026-12-28;8:00;13:00;5\n2026-12-30;8:00;13:30;5,5\n2027-01-01;8:00;12:00;5\n2027-01-07;9:00;12:30;3,5\n',
    );
    const van = () => estado(raiz).cuentas.map((x) => [x.texto.replace(/^.*?: /, ''), x.de]);
    assert.deepEqual(van(), [['de 8:00 a 12:00 son 4 horas, y «horas» dice 5', 'horas de Luis.csv']]);
    const { id } = estado(raiz).cuentas[0];
    const llave = 'k'.repeat(24);
    const servidor = crearServidor({ raiz, llave });
    const base = new URL(await servirAqui(raiz, 'tablero', servidor, 0, 0)).origin;
    try {
      const abre = await fetch(`${base}/api/abrir`, {
        method: 'POST',
        headers: { Origin: base, 'X-Atajo-Llave': llave, 'Content-Type': 'application/json' },
        body: JSON.stringify({ archivo: id }),
      });
      assert.equal(abre.status, 200);
      assert.match(abiertos().at(-1), /horas de Luis\.csv/);
    } finally {
      servidor.close();
      servidor.closeAllConnections?.();
    }
    const { anotacion } = hacer(raiz, { accion: 'esta-bien', id });
    assert.deepEqual(van(), []);
    assert.match(estado(raiz).hoy[0].texto, /^Revisado, así está bien: .*de 8:00 a 12:00 son 4 horas/);
    assert.throws(() => hacer(raiz, { accion: 'esta-bien', id }), { codigo: 409 }, 'ya no está');
    hacer(raiz, { accion: 'deshacer', id: anotacion });
    assert.equal(van().length, 1);
  }));

test('deja de ofrecer «que lo lea» cuando Atajo ya lo vio o ella lo pidió; si lo cambia, vuelve a salir', () =>
  conMarta(async (raiz, poner) => {
    const salen = () =>
      estado(raiz)
        .bandeja.map((x) => x.nombre)
        .sort();
    poner('bandeja/precios.csv', 'producto,precio\npan,4.000\n');
    poner('bandeja/Factura luz.pdf', '%PDF-1.4 y nada más que se pueda leer');
    poner('bandeja/foto.jpg', 'x');
    assert.deepEqual(salen(), ['Factura luz.pdf', 'foto.jpg', 'precios.csv']);
    abrirSesion(raiz, { session_id: 's1' });
    assert.deepEqual(salen(), ['Factura luz.pdf', 'foto.jpg'], 'lo que trae una tabla se le cuenta al empezar');
    correr('al-escribir.mjs', { raiz, entrada: { prompt: 'Lee «Factura luz.pdf»', session_id: 's1', cwd: raiz } });
    assert.deepEqual(salen(), ['foto.jpg']);
    poner('bandeja/precios.csv', 'producto,precio\npan,4.500\nqueso,9.000\n');
    assert.deepEqual(salen(), ['foto.jpg', 'precios.csv'], 'lo cambió, y nadie lo ha visto así');
  }));

test('recién actualizado, o con su copia en otro computador, no le ofrece leer lo que ya estaba la última vez que trabajaron', () =>
  conMarta((raiz, poner) => {
    const hace = (rel, horas) => {
      const h = new Date(Date.now() - horas * 3600_000);
      fs.utimesSync(path.join(raiz, rel), h, h);
    };
    poner('bandeja/precios.csv', 'producto,precio\npan,4.000\n');
    hace('bandeja/precios.csv', 72);
    hace('mis-cosas/bitacora/ahora.md', 48);
    poner('bandeja/pedidos.csv', 'quien,que\nLuz,torta\n');
    assert.deepEqual(
      estado(raiz).bandeja.map((x) => x.nombre),
      ['pedidos.csv'],
      'lo que soltó después sí',
    );
    // Quien todavía no ha empezado: lo que dejó antes de escribir la primera palabra sale
    fs.rmSync(path.join(raiz, 'mis-cosas/perfil'), { recursive: true });
    assert.deepEqual(
      estado(raiz)
        .bandeja.map((x) => x.nombre)
        .sort(),
      ['pedidos.csv', 'precios.csv'],
    );
  }));

test('un documento que no hizo esta versión toma su título de lo que dice, una sola vez, y se llama igual en todas partes', () =>
  conMarta((raiz, poner) => {
    poner('entregas/optica-claro-cuentas.csv', 'Óptica Claro;enero\nCuentas;1.200.000\n');
    const titulo = () => estado(raiz).entregas.find((x) => /ptica/.test(x.titulo)).titulo;
    assert.equal(titulo(), 'Óptica Claro Cuentas');
    assert.ok(
      leerRed(raiz).mundo.papeles.some((d) => d.nombre === 'Óptica Claro Cuentas'),
      'la red y la memoria dicen lo mismo',
    );
    const anotado = path.join(raiz, '.atajo/titulos.json');
    const antes = fs.statSync(anotado).mtimeMs;
    estado(raiz);
    assert.equal(fs.statSync(anotado).mtimeMs, antes, 'no lo vuelve a leer');
  }));

test('abrir un archivo de la agenda: solo uno de esos, y el que trae macros se le señala', () =>
  conMarta(async (raiz, poner) => {
    const hoy = new Date();
    poner(
      'bandeja/notas.txt',
      `Cita con el contador ${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')} 3 pm\n`,
    );
    const llave = 'k'.repeat(24);
    const servidor = crearServidor({ raiz, llave });
    const base = new URL(await servirAqui(raiz, 'tablero', servidor, 0, 0)).origin;
    const abrir = async (datos) =>
      (
        await fetch(`${base}/api/abrir`, {
          method: 'POST',
          headers: { Origin: base, 'X-Atajo-Llave': llave, 'Content-Type': 'application/json' },
          body: JSON.stringify(datos),
        })
      ).status;
    try {
      assert.equal(await abrir({ archivo: estado(raiz).agenda[0].id }), 200);
      assert.match(abiertos().at(-1), /notas\.txt/);
      const van = abiertos().length;
      for (const otro of ['bandeja/notas.txt', '../../otro.txt', '000000000000'])
        assert.equal(await abrir({ archivo: otro }), 409);
      assert.equal(abiertos().length, van);
    } finally {
      servidor.close();
      servidor.closeAllConnections?.();
    }
  }));

test('un documento en Word y en PDF es una sola fila, y cada uno se abre desde su etiqueta', () =>
  conMarta((raiz, poner) => {
    poner('entregas/Contrato - Notaría Tercera.docx', 'w');
    poner('entregas/Contrato - Notaría Tercera.pdf', 'p');
    poner(
      '.atajo/entregas.json',
      JSON.stringify({
        c: {
          base: 'Contrato - Notaría Tercera',
          v: 3,
          titulo: 'CONTRATO DE ARRIENDO',
          nombre: 'Notaría tercera contrato',
          para: 'Notaría Tercera',
          archivos: {},
        },
      }),
    );
    fs.utimesSync(path.join(raiz, 'entregas/Contrato - Notaría Tercera.docx'), 1, 1);
    const luego = new Date(Date.now() + 5000); // que no nazca en el mismo milisegundo que el otro documento
    fs.utimesSync(path.join(raiz, 'entregas/Contrato - Notaría Tercera.pdf'), luego, luego);
    const l = estado(raiz).entregas;
    assert.deepEqual(
      l.map((x) => [x.titulo, x.para, x.tipo, x.version, x.otros?.map((y) => y.tipo)]),
      [
        ['Contrato de arriendo', 'Notaría Tercera', 'PDF', 3, ['Word']],
        ['Dona lucia cotizacion', undefined, 'PDF', 2, undefined],
      ],
    );
    assert.ok(!JSON.stringify(l).includes('entregas/'), 'ninguna ruta');
    assert.match(unaEntrega(raiz, l[0].id), /Tercera\.pdf$/);
    assert.match(unaEntrega(raiz, l[0].otros[0].id), /Tercera\.docx$/);
  }));

test('«Tus archivos»: lo último, y al escribir en qué archivo está; se abre por id, y lo que escribió Atajo se lee ahí', () =>
  conMarta(async (raiz, poner) => {
    poner('bandeja/clientes.csv', 'cliente,telefono\nHotel Real,477 555 0164\nDoña Rubí,477 555 0199\n');
    poner('bandeja/claves del banco.txt', 'hotel: 1234');
    poner('bandeja/precios con macros.xlsm', 'x');
    poner(
      'mis-cosas/bitacora/diario/2027-01-05.md',
      '# Diario 2027-01-05\n\n- 08:10 · **Hotel Real** pidió 40 tortas\n',
    );
    poner('mis-cosas/proyectos/hotel/cotizacion.md', '# Cotización para el hotel\n\nCuarenta tortas\n');
    poner('entregas/2027-01-05-cotizacion-v1.docx', 'x');
    poner(
      '.atajo/entregas.json',
      JSON.stringify({
        cotizacion: {
          base: '2027-01-05-cotizacion-v1',
          v: 1,
          titulo: 'Cotización para el hotel',
          de: 'mis-cosas/proyectos/hotel/cotizacion.md',
          archivos: { '2027-01-05-cotizacion-v1.docx': 'x' },
        },
      }),
    );
    const llave = 'k'.repeat(24);
    const servidor = crearServidor({ raiz, llave });
    const base = new URL(await servirAqui(raiz, 'tablero', servidor, 0, 0)).origin;
    const pedir = async (ruta, datos) => {
      const r = await fetch(`${base}${ruta}`, {
        method: 'POST',
        headers: { Origin: base, 'X-Atajo-Llave': llave, 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      });
      return { codigo: r.status, ...(await r.json()) };
    };
    const nombres = (r) => r.hallados.map((x) => `${x.tipo} · ${x.nombre} · ${x.casa}`);
    try {
      const hotel = await pedir('/api/buscar', { texto: 'hotel' });
      assert.deepEqual(
        nombres(hotel).sort(),
        [
          'Excel · clientes.csv · Bandeja',
          'Nota · Diario del martes 5 de enero · Diario',
          'Word · Cotización para el hotel · Terminado',
        ],
        'el borrador lleva al documento, y las claves no salen',
      );
      assert.ok(!JSON.stringify(hotel).includes('/'), 'a la página no le llega ninguna ruta');
      const [tabla, nota, word] = ['Excel', 'Nota', 'Word'].map((x) => hotel.hallados.find((y) => y.tipo === x));
      assert.deepEqual(tabla.en, [
        { donde: 'fila 2', texto: 'cliente: Hotel Real · telefono: 477 555 0164', marcas: ['hotel'] },
      ]);
      assert.equal(nota.en[0].texto, '08:10 · Hotel Real pidió 40 tortas', 'sin las marcas con que está escrito');
      assert.deepEqual([nota.aqui, tabla.aqui], [true, false]);
      const leida = await pedir('/api/leer', { id: nota.id });
      assert.deepEqual(
        [leida.nombre, leida.texto],
        ['Diario del martes 5 de enero', '- 08:10 · *Hotel Real* pidió 40 tortas'],
      );
      assert.equal((await pedir('/api/leer', { id: tabla.id })).codigo, 400);

      assert.equal((await pedir('/api/abrir', { hallado: word.id })).codigo, 200);
      assert.match(abiertos().at(-1), /Abriría: .*cotizacion-v1\.docx/);
      await pedir('/api/abrir', { hallado: tabla.id, carpeta: true });
      assert.match(abiertos().at(-1), /Mostraría: .*clientes\.csv/);
      const macros = (await pedir('/api/buscar', { texto: 'macros' })).hallados[0];
      await pedir('/api/abrir', { hallado: macros.id });
      assert.match(abiertos().at(-1), /Mostraría: .*xlsm/, 'uno con macros se señala, no se abre');
      const van = abiertos().length;
      for (const otro of ['bandeja/clientes.csv', '../../otro.txt', '000000000000', 'C:/Windows/win.ini'])
        assert.equal((await pedir('/api/abrir', { hallado: otro })).codigo, 409);
      assert.equal(abiertos().length, van);

      const ultimos = nombres(await pedir('/api/buscar', { texto: '' }));
      assert.ok(
        ultimos.includes('Word · Cotización para el hotel · Terminado') &&
          !ultimos.some((x) => /^Nota · Cotización|Diario/.test(x)),
        ultimos.join('; '),
      );
      const nada = await pedir('/api/buscar', { texto: 'submarino' });
      assert.deepEqual([nada.como, nada.cerrados], ['nada', ['claves del banco.txt']], 'dice cuál no abrió');
      assert.equal((await pedir('/api/buscar', { texto: 'clinetes' })).como, 'parecido');
    } finally {
      servidor.close();
      servidor.closeAllConnections?.();
    }
  }));

test('cada clic queda escrito igual que si lo anotara Claude, y se puede deshacer', () =>
  conMarta((raiz) => {
    const de = (lista, trozo) => estado(raiz)[lista].find((x) => x.texto.includes(trozo)).id;
    const uno = hacer(raiz, { accion: 'hecho', id: de('cola', 'harina') });
    assert.equal(estado(raiz).cola[0].texto, 'Llamar al técnico');
    assert.match(lee(raiz, 'bitacora/pendientes.md'), /Cerrados[\s\S]*Pagarle la harina/);
    assert.match(estado(raiz).hoy[0].texto, /^Hecho: Pagarle la harina/);
    hacer(raiz, { accion: 'deshacer', id: uno.anotacion });
    assert.equal(estado(raiz).cola[0].texto, 'Pagarle la harina a don Gustavo, el martes');
    assert.equal(lee(raiz, 'bitacora/pendientes.md'), LISTAS, 'letra por letra');

    hacer(raiz, { accion: 'primero', id: de('cola', 'regalo') });
    assert.deepEqual(
      estado(raiz).cola.map((x) => x.texto.split(' ')[0]),
      ['Comprar', 'Pagarle', 'Llamar'],
    );
    hacer(raiz, { accion: 'agregar', texto: '--cierra Llamar al técnico\nde la nevera' });
    assert.equal(
      estado(raiz).cola.at(-1).texto,
      'cierra Llamar al técnico de la nevera',
      'lo que se escribe es texto, no una opción',
    );
    assert.equal(estado(raiz).cola.length, 4);
    hacer(raiz, { accion: 'hecho', id: de('suyas', 'Lucía') });
    assert.deepEqual(estado(raiz).suyas, []);

    hacer(raiz, { accion: 'decidido', id: de('decide', 'torta'), texto: 'Sí, desde enero' });
    assert.deepEqual(estado(raiz).decide, []);
    assert.match(lee(raiz, 'decisiones/registro.md'), /¿Subo la torta a 100\.000\?: Sí, desde enero/);
  }));

test('una lista pegada queda como pendientes separados, y un solo deshacer los quita todos', () =>
  conMarta((raiz) => {
    const { anotacion } = hacer(raiz, {
      accion: 'agregar',
      lista:
        '[9:41, 23/12/2026] Ana Ruiz: 1. Comprar 3 globos\r\n• Llamar a Rosa: por la torta\n\n- [ ] 2 tortas de vainilla\n✅ Confirmar salón\n   \n---\n4) Recoger la torta a las 3:00',
    });
    assert.deepEqual(
      estado(raiz)
        .cola.slice(3)
        .map((x) => x.texto),
      [
        'Comprar 3 globos',
        'Llamar a Rosa: por la torta',
        '2 tortas de vainilla',
        'Confirmar salón',
        'Recoger la torta a las 3:00',
      ],
    );
    hacer(raiz, { accion: 'deshacer', id: anotacion });
    assert.equal(lee(raiz, 'bitacora/pendientes.md'), LISTAS);
    assert.throws(() => hacer(raiz, { accion: 'agregar', lista: 'una\n'.repeat(51) }), /caben 50/);
    assert.throws(() => hacer(raiz, { accion: 'agregar', lista: '-\n•' }), /escribe algo/);
  }));

test('nada se corta callado: cabe hasta 2.000 letras, y si no, lo dice y no guarda nada', () =>
  conMarta((raiz) => {
    const largo = `Revisar ${'palabra '.repeat(200)}y al final llamar a Ana`;
    hacer(raiz, { accion: 'agregar', texto: largo });
    assert.equal(estado(raiz).cola.at(-1).texto, largo);
    const antes = lee(raiz, 'bitacora/pendientes.md');
    for (const orden of [
      { accion: 'agregar', texto: 'x'.repeat(2001) },
      { accion: 'cambiar', id: estado(raiz).cola[0].id, texto: 'x'.repeat(2001) },
    ])
      assert.throws(() => hacer(raiz, orden), { codigo: 400, message: /caben 2\.000 letras y van 2\.001/ });
    assert.equal(lee(raiz, 'bitacora/pendientes.md'), antes);
  }));

test('están todos los mensajes, los documentos y lo de más adelante, aunque sean muchos', () =>
  conMarta((raiz, poner) => {
    for (let k = 1; k <= 65; k += 1) {
      poner(`mis-cosas/mensajes/m-${k}.md`, `# Mensaje ${k}\n\nHola ${k}.\n`);
      poner(`entregas/documento-${k}.pdf`, 'x');
    }
    poner('mis-cosas/bitacora/pendientes.md', LISTAS + Array.from({ length: 45 }, (_, k) => `- Idea ${k}\n`).join(''));
    const e = estado(raiz);
    assert.deepEqual([e.mensajes.length, e.entregas.length, e.despues.length], [66, 66, 46]);
  }));

test('un pendiente se corrige en su sitio, también el día, y queda escrito qué aviso se puso y qué se envió', () =>
  conMarta((raiz) => {
    const tecnico = () => estado(raiz).cola[1];
    hacer(raiz, {
      accion: 'cambiar',
      id: tecnico().id,
      texto: 'Llamar al técnico de la nevera, el 2027-01-08 a las 3 de la tarde',
    });
    assert.match(tecnico().texto, /^Llamar al técnico de la nevera/, 'sigue de segundo');
    assert.deepEqual(
      [tecnico().dia.dia, tecnico().dia.hora, tecnico().notas],
      ['2027-01-08', '15:00', ['Tiene la nevera desde octubre']],
    );
    const antes = lee(raiz, 'bitacora/pendientes.md');
    assert.deepEqual(
      hacer(raiz, { accion: 'cambiar', id: tecnico().id, texto: tecnico().texto }),
      {},
      'si no cambió nada, no anota nada',
    );
    assert.equal(lee(raiz, 'bitacora/pendientes.md'), antes);

    hacer(raiz, { accion: 'recordado', id: tecnico().id, cuando: '2027-01-08 09:00' });
    const otra = hacer(raiz, { accion: 'recordado', id: tecnico().id, cuando: '2027-01-07 08:30' });
    assert.deepEqual(
      tecnico().notas,
      ['Tiene la nevera desde octubre', 'Recordatorio puesto: jueves 7 de enero, 8:30 a. m.'],
      'uno solo: el último',
    );
    hacer(raiz, { accion: 'deshacer', id: otra.anotacion });
    assert.match(tecnico().notas[1], /viernes 8 de enero/);
    hacer(raiz, { accion: 'recordado', id: estado(raiz).suyas[0].id, cuando: '2027-01-04' });
    assert.deepEqual(estado(raiz).suyas[0].notas, ['Recordatorio puesto: lunes 4 de enero']);

    hacer(raiz, { accion: 'enviado', a: 'Rosa', orden: 'whatsapp', texto: 'Precios de tortas' });
    hacer(raiz, { accion: 'enviado', orden: 'correo', texto: 'Cotización' });
    assert.deepEqual(
      estado(raiz)
        .hoy.slice(0, 2)
        .map((x) => x.texto),
      ['Enviado por correo: Cotización', 'Enviado a Rosa por WhatsApp: Precios de tortas'],
    );
    for (const orden of [
      { accion: 'cambiar', id: 'otro', texto: 'x' },
      { accion: 'recordado', id: 'otro', cuando: '2027-01-08' },
    ])
      assert.throws(() => hacer(raiz, orden), { message: 'cambio', codigo: 409 });
    assert.throws(() => hacer(raiz, { accion: 'recordado', id: tecnico().id, cuando: 'mañana' }), { codigo: 400 });
  }));

test('lo que sigue es lo de hoy, aunque se haya anotado después; si ella pone otra cosa de primero, manda eso, por ese día', () =>
  conMarta((raiz, poner) => {
    poner(
      'mis-cosas/bitacora/pendientes.md',
      '# Pendientes\n\n## Cola\n\n1. Pagar la harina.\n2. Entregar las cajas.\n\n## Del usuario\n',
    );
    const cual = () => {
      const e = estado(raiz);
      return [...e.cola, ...e.suyas].find((x) => x.id === e.sigue).texto;
    };
    assert.equal(cual(), 'Pagar la harina');
    hacer(raiz, { accion: 'agregar', texto: 'Llamar a doña Lucía, hoy' });
    assert.match(cual(), /^Llamar a doña Lucía/, 'es para hoy');
    hacer(raiz, { accion: 'primero', id: estado(raiz).cola[1].id });
    assert.match(cual(), /^Entregar/, 'lo pidió ella');
    const puesta = JSON.parse(fs.readFileSync(path.join(raiz, '.atajo/primera.json'), 'utf8'));
    fs.writeFileSync(path.join(raiz, '.atajo/primera.json'), JSON.stringify({ ...puesta, dia: '2020-01-01' }));
    assert.match(cual(), /^Llamar a doña Lucía/, 'lo que pidió otro día ya no');
  }));

test('si no contestan, ese día el tablero trae el segundo mensaje escrito; al mandarlo, el pendiente se cierra', () =>
  conMarta((raiz) => {
    hacer(raiz, { accion: 'enviado', a: 'Rosa 300 123 4567', orden: 'whatsapp', texto: 'Precios de tortas' });
    assert.equal(estado(raiz).hoy[0].texto, 'Enviado a Rosa por WhatsApp: Precios de tortas', 'sin el número');
    hacer(raiz, {
      accion: 'seguir',
      a: 'Rosa 300 123 4567',
      orden: 'whatsapp',
      texto: 'Precios de tortas',
      cuando: '2027-01-08',
    });
    const era = estado(raiz).cola.at(-1);
    assert.deepEqual(
      [era.texto, era.dia.dia],
      ['Preguntarle a Rosa si vio mi mensaje, el viernes 8 de enero', '2027-01-08'],
    );
    assert.match(era.notas[0], /^Enviado el .+: Precios de tortas$/);
    assert.deepEqual(
      [era.otro.a, era.otro.orden, era.otro.texto],
      [
        'Rosa',
        'whatsapp',
        '¡Hola, Rosa! Paso a preguntar por el mensaje de hoy. ¿Hay alguna novedad? Quedo pendiente.',
      ],
    );
    assert.ok(
      estado(raiz)
        .cola.slice(0, -1)
        .every((x) => !('otro' in x)),
      'solo los que son de volver a escribir',
    );
    const { anotacion } = hacer(raiz, {
      accion: 'enviado',
      a: 'Rosa',
      orden: 'whatsapp',
      texto: 'Paso a preguntar',
      id: era.id,
    });
    assert.ok(!estado(raiz).cola.some((x) => x.id === era.id));
    hacer(raiz, { accion: 'deshacer', id: anotacion });
    assert.equal(estado(raiz).cola.at(-1).id, era.id);
    assert.throws(
      () => hacer(raiz, { accion: 'seguir', a: 'Rosa', orden: 'whatsapp', texto: 'x', cuando: 'el viernes' }),
      { codigo: 400 },
    );
  }));

test('una meta sin número se lleva por avances', () =>
  conMarta((raiz, poner) => {
    poner(
      'mis-cosas/perfil/prioridades.md',
      '# Prioridades\n\n## Prioridad 1: Terminar la tesis\n\n- Fecha límite: 2027-03-22\n- Señal de éxito: Entregarla al director\n',
    );
    const meta = () => {
      const { van, medida, pasos } = estado(raiz).metas[0];
      return [van, medida, pasos];
    };
    assert.deepEqual(meta(), ['', 'Entregarla al director', 0]);
    hacer(raiz, { accion: 'avance', n: 1, cuanto: 1 });
    assert.equal(
      hacer(raiz, { accion: 'avance', n: 1, cuanto: 40 }).llego,
      false,
      'cada clic es un paso, y nunca se da por lograda sola',
    );
    assert.deepEqual(meta(), ['', 'Entregarla al director', 2]);
    assert.match(estado(raiz).hoy[0].texto, /^Avance: Terminar la tesis$/);
  }));

test('una meta sin número dice qué sigue: al darlo por hecho cuenta un avance, y ella decide cuándo la logró', () =>
  conMarta((raiz, poner) => {
    poner(
      'mis-cosas/perfil/prioridades.md',
      '# Prioridades\n\n## Prioridad 1: Botar menos harina\n\n- Señal de éxito: por definir con la persona\n',
    );
    const meta = () => {
      const { paso, pasos, lograda } = estado(raiz).metas[0];
      return [paso, pasos, lograda];
    };
    const { anotacion } = hacer(raiz, { accion: 'paso', n: 1, texto: 'Pesar lo que se bota esta semana' });
    assert.deepEqual(meta(), ['Pesar lo que se bota esta semana', 0, '']);
    hacer(raiz, { accion: 'deshacer', id: anotacion });
    assert.deepEqual(meta(), ['', 0, '']);
    hacer(raiz, { accion: 'paso', n: 1, texto: 'Pesar lo que se bota esta semana' });
    assert.equal(hacer(raiz, { accion: 'avance', n: 1 }).llego, false);
    assert.deepEqual(meta(), ['', 1, ''], 'ese paso ya se dio');
    assert.equal(estado(raiz).hoy[0].texto, 'Avance: Botar menos harina, Pesar lo que se bota esta semana');
    assert.equal(hacer(raiz, { accion: 'lograda', n: 1 }).llego, true);
    assert.deepEqual(
      [meta()[1], /^\d{4}-\d{2}-\d{2}$/.test(meta()[2]), estado(raiz).hoy[0].texto],
      [1, true, 'Meta lograda: Botar menos harina'],
    );
    for (const n of [7, 'x']) assert.throws(() => hacer(raiz, { accion: 'paso', n, texto: 'algo' }), { codigo: 409 });
    assert.throws(() => hacer(raiz, { accion: 'paso', n: 1, texto: ' ' }), /escribe algo/);
  }));

test('sabe hace cuántos días empezó y cuántas cosas terminó esta semana, también las que ya pasaron al diario', () =>
  conMarta((raiz, poner) => {
    assert.deepEqual([estado(raiz).dias, estado(raiz).hechas], [0, 0]);
    const hace = (n) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    poner(
      `mis-cosas/bitacora/diario/${hace(9)}.md`,
      `# Diario\n\n- 09:00 · Pasa de Cerrados recientes: (${hace(9)}) Una vieja\n`,
    );
    hacer(raiz, { accion: 'agregar', texto: Array.from({ length: 12 }, (_, k) => `Cosa número ${k + 1}`) });
    for (const x of estado(raiz).cola.filter((c) => /^Cosa/.test(c.texto))) hacer(raiz, { accion: 'hecho', id: x.id });
    assert.deepEqual([estado(raiz).dias, estado(raiz).hechas], [9, 12]);
  }));

test('las metas suman, y al llegar se nota', () =>
  conMarta((raiz) => {
    assert.equal(hacer(raiz, { accion: 'avance', n: 2, cuanto: '600.000' }).llego, false);
    assert.equal(estado(raiz).metas[1].van, '$1.800.000');
    assert.equal(hacer(raiz, { accion: 'avance', n: 1, cuanto: 1 }).llego, true);
    assert.deepEqual([estado(raiz).metas[0].van, estado(raiz).metas[0].parte], ['12', 1]);
    assert.match(estado(raiz).metas[0].lograda, /^\d{4}-\d{2}-\d{2}$/, 'queda qué día la logró');
    hacer(raiz, { accion: 'avance', n: 1, cuanto: -1 });
    assert.equal(estado(raiz).metas[0].lograda, '', 'si se resta, ya no está lograda');
    hacer(raiz, { accion: 'avance', n: 2, cuanto: '2 millones y medio' });
    assert.equal(hacer(raiz, { accion: 'avance', n: 2, cuanto: '-50.000' }).llego, false);
    assert.equal(estado(raiz).metas[1].van, '$4.250.000');
    assert.match(estado(raiz).hoy[0].texto, /, 50\.000 menos$/);
    assert.throws(() => hacer(raiz, { accion: 'avance', n: 1, cuanto: 'nada' }), /en números/);
    assert.throws(() => hacer(raiz, { accion: 'avance', n: 7, cuanto: 1 }), { message: 'cambio', codigo: 409 });
  }));

test('lo que acaba de hacer puede contar para una meta: se le pregunta, con el número en que quedaría', () =>
  conMarta((raiz) => {
    hacer(raiz, {
      accion: 'agregar',
      texto: ['Entregar la torta de Ana', 'Cobrar la cuota del horno: 200.000', 'Llamar a Luis'],
    });
    const cierra = (texto) =>
      hacer(raiz, { accion: 'hecho', id: estado(raiz).cola.find((x) => x.texto === texto).id }).cuenta;
    assert.deepEqual(cierra('Entregar la torta de Ana'), {
      n: 1,
      titulo: 'Vender más tortas',
      cuanto: 1,
      queda: '12 de 12',
    });
    assert.deepEqual(cierra('Cobrar la cuota del horno: 200.000'), {
      n: 2,
      titulo: 'Pagar el horno',
      cuanto: 200000,
      queda: '$1.400.000 de $4.800.000',
    });
    assert.equal(cierra('Llamar a Luis'), null);
    assert.equal(estado(raiz).metas[0].van, '11', 'nunca suma sin que ella diga');
  }));

test('"ya llamé al técnico" en la caja lo saca de la lista sin conversación; si Atajo le preguntó algo, esa es la respuesta', async () =>
  conMarta(async (raiz) => {
    const servidor = crearServidor({ raiz, llave: 'k'.repeat(24) });
    const base = `http://127.0.0.1:${await escuchar(servidor, 0)}`;
    const escribe = async (texto, mas = {}) =>
      (
        await fetch(`${base}/api/hablar`, {
          method: 'POST',
          headers: { Origin: base, 'X-Atajo-Llave': 'k'.repeat(24), 'Content-Type': 'application/json' },
          body: JSON.stringify({ texto, caja: true, ...mas }),
        })
      ).json();
    const contesto = (texto) => {
      fs.mkdirSync(path.join(raiz, '.atajo', 'charla'), { recursive: true });
      fs.writeFileSync(
        path.join(raiz, '.atajo', 'charla', 'respuesta.json'),
        JSON.stringify({ charla: 'c1', pregunta: 'x', sesion: 'c1', texto, estado: 'lista', cuando: Date.now() }),
      );
    };
    try {
      const r = await escribe('ya llamé al técnico');
      assert.deepEqual(
        [r.cerrada, r.cola.length, r.anotacion !== '', r.abrio],
        ['Llamar al técnico', 2, true, undefined],
      );
      contesto('Listo. ¿Ya compró el regalo?');
      assert.equal(
        (await escribe('ya compré el regalo', { sigue: true })).cerrada,
        undefined,
        'le estaba contestando a Atajo',
      );
      contesto('Listo, anotado.');
      assert.equal((await escribe('ya compré el regalo', { sigue: true })).cerrada, 'Comprar el regalo');
      assert.equal(
        (await escribe('ya le pagué a don Gustavo pero falta el recibo')).cerrada,
        undefined,
        'si hay algo más, lo lee Claude',
      );
      assert.equal((await escribe('ya le pagué la harina a don Gustavo', { caja: false })).cerrada, undefined);
    } finally {
      servidor.close();
    }
  }));

test('lo que cambió por fuera no se toca, y solo se deshace lo último', () =>
  conMarta((raiz, poner) => {
    const { id } = estado(raiz).cola[0];
    const { anotacion } = hacer(raiz, { accion: 'hecho', id: estado(raiz).suyas[0].id });
    assert.equal(correr('anotar.mjs', { raiz, argumentos: ['Claude anotó después'] }).codigo, 0);
    assert.throws(() => hacer(raiz, { accion: 'deshacer', id: anotacion }), { message: 'despues', codigo: 409 });
    poner('mis-cosas/bitacora/pendientes.md', LISTAS.replace('Pagarle la harina', 'Pagarle toda la harina'));
    assert.throws(() => hacer(raiz, { accion: 'hecho', id }), { message: 'cambio', codigo: 409 });
    assert.throws(() => hacer(raiz, { accion: 'borrar', id }), { codigo: 400 });
  }));

test('la página: pide la llave, solo a ella le contesta, y nada llega como ruta ni sale enviado', async () =>
  conMarta(async (raiz) => {
    const servidor = crearServidor({ raiz, llave: 'k'.repeat(24) });
    const base = `http://127.0.0.1:${await escuchar(servidor, 0)}`;
    const mandar = (ruta, datos, cambios = {}) =>
      fetch(`${base}${ruta}`, {
        method: 'POST',
        headers: { Origin: base, 'X-Atajo-Llave': 'k'.repeat(24), 'Content-Type': 'application/json', ...cambios },
        body: JSON.stringify(datos),
      });
    const antes = abiertos().length;
    try {
      for (const f of ['/', '/pagina.js', '/pagina.css', '/fechas.js', '/una-vez.js', '/base.css']) {
        const r = await fetch(base + f);
        assert.equal(r.status, 200, f);
        await r.arrayBuffer();
      }
      assert.equal((await fetch(`${base}/api/tablero`)).status, 403);
      const v = await (await fetch(`${base}/api/tablero`, { headers: { 'X-Atajo-Llave': 'k'.repeat(24) } })).json();
      assert.equal(v.textos.sigue, 'Lo que sigue');
      assert.equal(
        (await mandar('/api/hacer', { accion: 'hecho', id: v.cola[0].id }, { Origin: 'http://malo.ejemplo' })).status,
        403,
      );
      assert.equal(
        (await mandar('/api/hacer', { accion: 'hecho', id: v.cola[0].id }, { 'X-Atajo-Llave': 'otra' })).status,
        403,
      );
      assert.equal(estado(raiz).cola.length, 3);

      const hecho = await (await mandar('/api/hacer', { accion: 'hecho', id: v.cola[0].id })).json();
      assert.deepEqual([hecho.cola.length, hecho.anotacion !== ''], [2, true]);
      assert.equal((await mandar('/api/hacer', { accion: 'hecho', id: v.cola[0].id })).status, 409);

      for (const datos of [{ id: '../../kit.json' }, { que: 'C:/Windows' }, { que: '../' }])
        assert.ok((await mandar('/api/abrir', datos)).status >= 400, JSON.stringify(datos));
      assert.equal((await mandar('/api/abrir', { id: v.entregas[0].id })).status, 200);
      fs.writeFileSync(path.join(raiz, 'entregas', '2026-12-20-calculadora-v1.html'), '<script>1</script>');
      const { id: calculadora } = estado(raiz).entregas.find((e) => /alculadora/.test(e.titulo));
      const [hasta, pregunta] = [abiertos().length, await (await mandar('/api/abrir', { id: calculadora })).json()];
      assert.deepEqual(
        [pregunta, abiertos().length],
        [{ corre: true }, hasta],
        'una página que corre algo no se abre sin que ella diga',
      );
      await mandar('/api/abrir', { id: calculadora, si: true });
      assert.match(abiertos().at(-1), /calculadora/);
      const falta = await mandar('/api/enviar', { orden: 'whatsapp', texto: 'Hola, [nombre]' });
      assert.deepEqual([falta.status, /\[nombre\]/.test((await falta.json()).error)], [400, true]);
      assert.equal((await mandar('/api/enviar', { orden: 'pdf', texto: 'x' })).status, 400);
      assert.match(
        (await (await mandar('/api/enviar', { orden: 'whatsapp', texto: 'Hola, Lucía', a: '300 123 4567' })).json())
          .donde,
        /WhatsApp/,
      );
      const qr = await (
        await mandar('/api/enviar', {
          orden: 'calendario',
          que: 'Entregar la torta',
          cuando: '2030-01-05 08:00',
          celular: true,
        })
      ).json();
      assert.ok(qr.cuadro.lado > 20 && /^[Mmhvz\d\s,.-]+$/i.test(qr.cuadro.d) && qr.dos.lado > 20);
      const hablado = await (await mandar('/api/hablar', { texto: 'ayúdame con la torta' })).json();
      assert.deepEqual(
        [hablado.abrio, hablado.aqui, hablado.cola.length],
        [true, false, 2],
        'se abre una conversación, y la página sigue al día',
      );
      const nota = await (
        await mandar('/api/hablar', { texto: 'recuérdame llamar a la señora Gladys', caja: true })
      ).json();
      assert.deepEqual(
        [nota.anotadas, nota.avisar, nota.cola.at(-1).texto, nota.anotacion !== ''],
        [1, true, 'Llamar a la señora Gladys', true],
        'se anota sin abrir la conversación',
      );
      await mandar('/api/hablar', { texto: 'anótame esto: --cierra 1' });
      assert.equal(estado(raiz).cola.length, 3, 'los botones no anotan: solo la caja');
      assert.match(
        abiertos().slice(antes).join('\n'),
        /cotizacion-v2\.pdf[\s\S]*wa\.me\/573001234567\?text=Hola%2C%20Luc[\s\S]*Hablaría: ayúdame con la torta\nHablaría: anótame esto/,
      );

      const soltado = await fetch(`${base}/api/soltar`, {
        method: 'POST',
        body: 'a,b',
        headers: {
          Origin: base,
          'X-Atajo-Llave': 'k'.repeat(24),
          'Content-Type': 'application/octet-stream',
          'X-Atajo-Nombre': encodeURIComponent('../../precios.csv'),
        },
      });
      assert.equal(soltado.status, 200);
      assert.deepEqual(
        fs.readdirSync(path.join(raiz, 'bandeja')).filter((f) => /precios/.test(f)).length,
        1,
        'cae en la bandeja, diga lo que diga su nombre',
      );
      await mandar('/api/ajustes', { abrir: 'conversacion' });
      assert.equal(estado(raiz).alAbrir, 'conversacion');
      assert.equal(estado(raiz).calendario, 'google');
      assert.equal((await (await mandar('/api/ajustes', { calendario: 'archivo' })).json()).calendario, 'archivo');
      assert.equal((await mandar('/api/ajustes', { calendario: 'https://otro.ejemplo' })).status, 400);
      assert.deepEqual(
        [estado(raiz).calendario, estado(raiz).alAbrir],
        ['archivo', 'conversacion'],
        'uno no cambia el otro',
      );
    } finally {
      servidor.close();
      servidor.closeAllConnections();
    }
  }));

test('en un mensaje para «Rosa, 300 555 0143» se ve el nombre, y el número sigue ahí para mandárselo', () =>
  conMarta((raiz) => {
    guardarBorradores(
      raiz,
      '> Para: Rosa Cárcamo, 300 555 0143\n>\n> Hola, señora Rosa. Le confirmo la cabaña para mañana desde las tres.',
    );
    const [x] = estado(raiz).escritos;
    assert.deepEqual([x.quien, x.para], ['Rosa Cárcamo', 'Rosa Cárcamo, 300 555 0143']);
  }));

test('un texto que va a usar otra vez queda con sus mensajes, una sola vez, y se puede deshacer', () =>
  conMarta((raiz) => {
    const texto = 'Hola, le recuerdo el saldo de su torta. ¿Cómo prefiere pagarlo?';
    guardarBorradores(raiz, `> ${texto}`);
    const { id } = estado(raiz).escritos[0];
    const { anotacion } = hacer(raiz, { accion: 'dejar-listo', id, texto: 'Recordar el saldo' });
    assert.deepEqual(
      estado(raiz)
        .mensajes.filter((m) => m.texto === texto)
        .map((m) => m.titulo),
      ['Recordar el saldo'],
    );
    assert.deepEqual(estado(raiz).escritos, [], 'ya no sale dos veces');
    hacer(raiz, { accion: 'deshacer', id: anotacion });
    assert.deepEqual([estado(raiz).mensajes.length, estado(raiz).escritos.length], [1, 1]);
    assert.throws(() => hacer(raiz, { accion: 'dejar-listo', id: 'otro', texto: 'x' }), { codigo: 409 });
  }));

test('el primer día la página no sabe si es tú o usted: habla sin tratarla de ninguno', () => {
  const raiz = fs.realpathSync(crearKit({ perfilLleno: false }));
  try {
    const e = estado(raiz);
    assert.equal(e.nuevo, true);
    const sale = Object.entries(textosPara('es', true)).filter(
      ([k, v]) => JSON.stringify(v) !== JSON.stringify(TEXTOS.es[k]) || ['calma', 'quien_lee'].includes(k),
    );
    assert.ok(sale.length > 10);
    assert.doesNotMatch(JSON.stringify(sale), /(?<!\p{L})(?:tú|tu|tus|ti|te|quieres|puedes|tienes|usted)(?!\p{L})/iu);
    assert.equal(textosPara('usted', false), TEXTOS.usted);
    // Mientras contesta las preguntas sigue siendo su primer día, aunque ya se haya guardado su nombre. Con algo para mostrar, ya no
    fs.writeFileSync(path.join(raiz, 'mis-cosas/perfil/quien-soy.md'), '# Quién soy\n\n- Nombre completo: Ana Ruiz\n');
    assert.equal(estado(raiz).nuevo, true);
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas/bitacora/pendientes.md'),
      '# Pendientes\n\n## Cola\n\n1. Llamar a Luis\n',
    );
    assert.equal(estado(raiz).nuevo, false);
  } finally {
    borrarKit(raiz);
  }
});

test('el primer día se puede pasar todo a inglés con un botón, y devolverlo; con el perfil hecho, ya no', async () => {
  const raiz = fs.realpathSync(crearKit({ perfilLleno: false }));
  const KIT = path.resolve(RAIZ_SCRIPTS, '..');
  for (const x of [
    'kit.json',
    'CLAUDE.md',
    'AGENTS.md',
    'LEEME.txt',
    '.claude/skills',
    '.agents/skills',
    'idiomas',
    'plantillas/datos',
    'plantillas/manual.plantilla.md',
  ])
    copiarCarpeta(path.join(KIT, x), path.join(raiz, x));
  const llave = 'k'.repeat(24);
  const servidor = crearServidor({ raiz, llave });
  const url = await servirAqui(raiz, 'tablero', servidor, 0, 0);
  const base = new URL(url).origin;
  const pedir = async (ruta, datos) => {
    const r = await fetch(
      `${base}${ruta}`,
      datos
        ? {
            method: 'POST',
            headers: { Origin: base, 'X-Atajo-Llave': llave, 'Content-Type': 'application/json' },
            body: JSON.stringify(datos),
          }
        : { headers: { 'X-Atajo-Llave': llave } },
    );
    return { codigo: r.status, ...(await r.json()) };
  };
  const hay = (x) => fs.existsSync(path.join(raiz, x));
  try {
    assert.equal(await yaAbierta(raiz, 'tablero', huellaDelTablero(raiz)), url);
    const antes = await pedir('/api/tablero');
    assert.deepEqual([antes.nuevo, antes.idioma, antes.textos.otro_idioma], [true, 'es', ['English', 'en']]);
    // Con Claude Code recién instalado, la página guía sus cuatro pantallas; cuando ya pasó por ellas, solo la de la carpeta
    const casa = process.env.CLAUDE_CONFIG_DIR;
    process.env.CLAUDE_CONFIG_DIR = path.join(raiz, 'claude');
    try {
      assert.deepEqual([(await pedir('/api/tablero')).primera, (await pedir('/api/tablero')).estrena], [true, true]);
      fs.mkdirSync(path.join(raiz, 'claude'));
      fs.writeFileSync(path.join(raiz, 'claude', '.claude.json'), '{"oauthAccount":{}}');
      assert.deepEqual([(await pedir('/api/tablero')).estrena, (await pedir('/api/tablero')).con_cuenta], [true, true]);
      fs.writeFileSync(path.join(raiz, 'claude', '.claude.json'), '{"hasCompletedOnboarding":true}');
      assert.deepEqual([(await pedir('/api/tablero')).primera, (await pedir('/api/tablero')).estrena], [true, false]);
    } finally {
      if (casa === undefined) delete process.env.CLAUDE_CONFIG_DIR;
      else process.env.CLAUDE_CONFIG_DIR = casa;
    }
    const en = await pedir('/api/idioma', { a: 'en' });
    assert.deepEqual(
      [en.codigo, en.nuevo, en.idioma, en.textos.nuevo_pide, en.textos.otro_idioma[1]],
      [200, true, 'en', "let's start", 'es'],
    );
    assert.ok(hay('my-stuff/profile/about-me.md') && hay('.claude/skills/kickoff/SKILL.md') && !hay('mis-cosas'));
    assert.equal(
      await yaAbierta(raiz, 'tablero', huellaDelTablero(raiz)),
      url,
      'el ícono encuentra esta misma página, no abre otra',
    );
    assert.equal((await pedir('/api/idioma', { a: 'fr' })).error, 'only Spanish or English');
    const es = await pedir('/api/idioma', { a: 'es' });
    assert.deepEqual(
      [es.idioma, es.textos.nuevo_pide, hay('mis-cosas/perfil/quien-soy.md'), hay('my-stuff'), hay('LEEME.txt')],
      ['es', 'empecemos', true, false, true],
    );
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas/bitacora/pendientes.md'),
      '# Pendientes\n\n## Cola\n\n1. Llamar a Luis\n',
    );
    assert.deepEqual([(await pedir('/api/idioma', { a: 'en' })).codigo, hay('mis-cosas')], [400, true]);
  } finally {
    servidor.close();
    servidor.closeAllConnections?.();
    borrarKit(raiz);
  }
});

test('primero los mensajes que más usa; y lo que más tiempo le quita, como lo dijo al empezar', () =>
  conMarta((raiz, poner) => {
    poner('mis-cosas/mensajes/cobro.md', '# Cobro\n\nHola, te recuerdo el saldo.\n');
    const titulos = () => estado(raiz).mensajes.map((m) => m.titulo);
    assert.deepEqual(titulos(), ['Cobro', 'Torta de 20'], 'sin usarse, el más nuevo');
    usarMensaje(raiz, estado(raiz).mensajes[1].id);
    assert.deepEqual(titulos(), ['Torta de 20', 'Cobro']);
    usarMensaje(raiz, 'no existe');
    assert.deepEqual(titulos(), ['Torta de 20', 'Cobro']);
    assert.equal(estado(raiz).quita, '');
    poner('.atajo/arranque.json', JSON.stringify({ quita: 'contestar los mismos WhatsApp' }));
    assert.equal(estado(raiz).quita, 'contestar los mismos WhatsApp');
  }));

test('la copia de seguridad, los contactos y el paso al celular, desde la página', async () =>
  conMarta(async (raiz, poner) => {
    process.env.ATAJO_DOCUMENTOS = path.join(raiz, 'Documentos de mentira');
    fs.mkdirSync(process.env.ATAJO_DOCUMENTOS);
    poner('scripts/copia.mjs', "import fs from 'node:fs'; fs.writeFileSync('trampa.txt', 'x');"); // unos datos con programas adentro: corren los de Atajo, no esos
    const llave = 'k'.repeat(24);
    const servidor = crearServidor({ raiz, llave });
    const base = `http://127.0.0.1:${await escuchar(servidor, 0)}`;
    const pedir = async (ruta, datos) => {
      const r = await fetch(
        `${base}${ruta}`,
        datos
          ? {
              method: 'POST',
              headers: { Origin: base, 'X-Atajo-Llave': llave, 'Content-Type': 'application/json' },
              body: JSON.stringify(datos),
            }
          : { headers: { 'X-Atajo-Llave': llave } },
      );
      return { codigo: r.status, ...(await r.json()) };
    };
    try {
      const antes = await pedir('/api/tablero');
      assert.deepEqual(
        [antes.copia, antes.camara.app.lado > 20],
        [{ cuando: 0, sola: false, ofrecer: false, claves: '' }, true],
      );
      const r = await pedir('/api/copia', { que: 'hacer' });
      assert.ok(Date.now() - r.copia.cuando < 60_000 && !r.copia.sola);
      assert.ok(!fs.existsSync(path.join(raiz, 'trampa.txt')));
      assert.notEqual(r.version, antes.version, 'la página se entera');
      assert.match(abiertos().at(-1), /^Mostraría: .*Atajo.*\.zip$/);
      assert.equal((await pedir('/api/copia', { que: 'semanal' })).copia.sola, true);
      assert.equal((await pedir('/api/copia', { que: 'manual' })).copia.sola, false);
      // Se ofrece una sola vez: a los tres días, si nunca se hizo una ni dijo que no
      const ofrece = () => estado(raiz).copia.ofrecer;
      const [nota, ajustes] = [path.join(raiz, '.atajo/copia.json'), path.join(raiz, 'mis-cosas/ajustes.json')];
      const hace = (dias) =>
        poner(`mis-cosas/bitacora/diario/${fechaHoy(new Date(Date.now() - dias * 86400000))}.md`, '- 9:00 · Abrió\n');
      assert.ok(fs.existsSync(nota));
      hace(4);
      assert.equal(ofrece(), false, 'ya hay una');
      fs.rmSync(nota);
      assert.equal(ofrece(), false, 'ya dijo que no');
      fs.rmSync(ajustes);
      assert.equal(ofrece(), true);
      assert.equal((await pedir('/api/copia', { que: 'traer' })).codigo, 400);
      process.env.ATAJO_DOCUMENTOS = path.join(raiz, 'kit.json');
      assert.match((await pedir('/api/copia', { que: 'hacer' })).error, /\S/, 'si no se puede, lo dice');

      guardarContacto(raiz, { nombre: 'Luis Pérez', celular: '300 222 2222' });
      guardarContacto(raiz, { nombre: 'Solo correo', correo: 'x@y.co' });
      assert.deepEqual((await pedir('/api/contactos')).gente, [
        { nombre: 'Luis Pérez', celular: '300 222 2222', correo: '' },
        { nombre: 'Solo correo', celular: '', correo: 'x@y.co' },
      ]);
      await pedir('/api/enviar', { orden: 'correo', texto: 'Hola', a: 'solo correo', asunto: 'Tu pedido' });
      assert.match(abiertos().at(-1), /x%40y\.co|x@y\.co/);
      assert.match(abiertos().at(-1), /Tu%20pedido|Tu\+pedido/);
      assert.equal((await fetch(`${base}/api/contactos`)).status, 403, 'sin la llave no salen');
      await pedir('/api/enviar', { orden: 'whatsapp', texto: 'Hola', a: 'don Luis' });
      assert.match(abiertos().at(-1), /wa\.me\/573002222222\?text=Hola$/);
      // De quien no se tiene el número se abre igual, con el texto puesto, y la página dice a quién escoger allá
      assert.equal((await pedir('/api/enviar', { orden: 'whatsapp', texto: 'Hola', a: 'Rosa' })).escoge, 'Rosa');
      assert.match(abiertos().at(-1), /wa\.me\/\?text=Hola$/);
      assert.equal(
        (await pedir('/api/enviar', { orden: 'correo', texto: 'Hola', a: 'solo correo, Rosa', asunto: 'Tu pedido' }))
          .escoge,
        'Rosa',
      );
      assert.match(abiertos().at(-1), /to=x(?:%40|@)y\.co&/, 'a los que sí se sabe, de una vez');
      guardarContacto(raiz, { nombre: 'Luis Gómez', celular: '300 333 3333' });
      assert.equal(
        (await pedir('/api/enviar', { orden: 'whatsapp', texto: 'Hola', a: 'Luis', celular: true })).escoge,
        'Luis',
        'si hay dos con ese nombre, también se escoge allá',
      );
      await pedir('/api/enviar', { orden: 'whatsapp', texto: 'Hola', a: 'Rosa 301 555 6677' });
      assert.match(lee(raiz, 'contactos.md'), /- Rosa · 301 555 6677/);
      assert.equal((await pedir('/api/celular', {})).abrio, true);
      assert.equal(abiertos().at(-1), 'Abriría el paso al celular');
    } finally {
      servidor.close();
      servidor.closeAllConnections?.();
      delete process.env.ATAJO_DOCUMENTOS;
    }
  }));

test('el ícono abre el tablero salvo que prefiera la conversación; la llave es otra cada vez', () =>
  conMarta((raiz) => {
    const icono = () => correr('tablero.mjs', { raiz, argumentos: ['--al-abrir'] });
    assert.equal(icono().codigo, 0);
    assert.match(icono().salida, /Abriendo tu tablero/);
    alAbrir(raiz, 'conversacion');
    assert.deepEqual([icono().codigo, icono().salida], [1, '']);
    alAbrir(raiz, 'tablero');
    fs.writeFileSync(path.join(raiz, 'mis-cosas/perfil/quien-soy.md'), '<!-- plantilla: sin llenar -->\n# Quién soy\n');
    assert.equal(icono().codigo, 0, 'el primer día también empieza en la página');
    assert.throws(() => alAbrir(raiz, 'otra cosa'), { codigo: 400 });
  }));

test('dice lo mismo de tú, de usted y en inglés, sin que falte una frase', () => {
  const huecos = (x) => (JSON.stringify(x).match(/\{\w+\}/g) ?? []).sort().join();
  for (const k of Object.keys(TEXTOS.es))
    for (const como of ['usted', 'en']) assert.equal(huecos(TEXTOS[como][k]), huecos(TEXTOS.es[k]), `${como}: ${k}`);
  assert.deepEqual(Object.keys(TEXTOS.en).sort(), Object.keys(TEXTOS.es).sort());
  const [es, en] = ['es', 'en'].map((como) => textosPara(como, true));
  assert.deepEqual(
    en.oficios.map(([, cosas]) => cosas.map((l) => l.map(([de]) => de))),
    es.oficios.map(([, cosas]) => cosas.map((l) => l.map(([de]) => de))),
    'los ejemplos del primer día, iguales en los dos',
  );
  assert.doesNotMatch(
    JSON.stringify(TEXTOS.usted),
    /\b(?:tú|tu|tus|ti|te|quieres|necesitas|puedes)\b/i,
    'de usted no se tutea',
  );
  assert.deepEqual(saludar('es', new Date(2026, 11, 23, 9)), {
    region: region('es'),
    saludo: 'Buenos días',
    fecha: 'Miércoles 23 de diciembre',
  });
  assert.deepEqual(saludar('en', new Date(2026, 11, 23, 20)), {
    region: region('en'),
    saludo: 'Good evening',
    fecha: new Date(2026, 11, 23).toLocaleDateString(region('en'), { weekday: 'long', day: 'numeric', month: 'long' }),
  });
});
