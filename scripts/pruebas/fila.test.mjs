// El mismo mensaje para varias personas, uno por uno: node --test scripts/pruebas/fila.test.mjs

import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { aSuNombre, guardarContacto, leerContactos } from '../lib/contactos.mjs';
import { aLaVista, armarFila, corregirFila, leerFilas, pasar, quitarFila, resumenDe, verFila } from '../lib/fila.mjs';
import { escuchar } from '../lib/servidor-local.mjs';
import { crearServidor } from '../lib/tablero-servidor.mjs';
import { estado, hacer } from '../lib/tablero.mjs';
import { borrarKit, correr, crearKit } from './ayuda.mjs';

const LISTAS =
  '# Pendientes\n\n## Cola\n\n1. Avisarles a los clientes que cierro el 31 (2026-12-21)\n2. Llamar al técnico (2026-12-21)\n\n## Del usuario\n\n## Parqueadero\n';
async function conGente(hacerlo) {
  const raiz = fs.realpathSync(crearKit());
  fs.mkdirSync(path.join(raiz, 'mis-cosas/bitacora'), { recursive: true });
  fs.writeFileSync(path.join(raiz, 'mis-cosas/bitacora/pendientes.md'), LISTAS);
  for (const [nombre, celular, correo = ''] of [
    ['Ana Torres', '300 123 4501', 'ana@ejemplo.com'],
    ['Colegio San José', '300 123 4503'],
    ['Don Luis Romero', '300 123 4507'],
    ['Carlos Ruiz', '300 123 4502'],
    ['Carlos Gil', '300 123 4509'],
    ['Rosa', '', 'rosa@ejemplo.com'],
  ])
    guardarContacto(raiz, { nombre, celular, correo });
  try {
    return await hacerlo(raiz);
  } finally {
    borrarKit(raiz);
  }
}
const diario = (raiz) => {
  const c = path.join(raiz, 'mis-cosas/bitacora/diario');
  return fs.existsSync(c)
    ? fs
        .readdirSync(c)
        .map((f) => fs.readFileSync(path.join(c, f), 'utf8'))
        .join('\n')
    : '';
};
const A = (...quienes) => quienes.map((a) => ({ a }));

test('donde dice [nombre] sale el de cada uno; a un negocio, o si no se sabe, se le saluda sin nombre', () => {
  for (const [texto, nombre, sale] of [
    ['¡Hola, [nombre]! Vale $95.000.', 'Ana Torres', '¡Hola, Ana! Vale $95.000.'],
    ['¡Hola, [nombre]! Vale $95.000.', 'Panadería El Trigal', '¡Hola! Vale $95.000.'],
    ['¡Hola [su nombre]! Vale $95.000.', '', '¡Hola! Vale $95.000.'],
    ['Buenos días, [Nombre]:', 'Don Luis Pérez', 'Buenos días, don Luis:'],
    ['Hi [name], the order for [first name] is ready.', 'Megan Ross', 'Hi Megan, the order for Megan is ready.'],
    ['[nombre], ya está su pedido.', 'Tienda Lola', 'Ya está su pedido.'],
    ['Hola, [valor] y [nombre del producto]', 'Ana', 'Hola, [valor] y [nombre del producto]'],
  ])
    assert.equal(aSuNombre(texto, nombre), sale);
});

test('cada quien recibe el suyo, y dos veces la misma persona es una', () =>
  conGente((raiz) => {
    const { fila, guardar, faltan } = armarFila(raiz, {
      titulo: 'Cierre',
      texto: '¡Hola, [nombre]! Cierro el 31.',
      gente: A('Ana', 'el colegio', 'don Luis', 'Ana Torres 300 123 4501', 'Pedro Gil 300 555 1234', 'Marcela'),
    });
    assert.deepEqual(
      fila.gente.map((x) => [x.nombre, x.a, x.texto.slice(0, 16)]),
      [
        ['Ana Torres', '573001234501', '¡Hola, Ana! Cier'],
        ['Colegio San José', '573001234503', '¡Hola! Cierro el'],
        ['Don Luis Romero', '573001234507', '¡Hola, don Luis!'],
        ['Pedro Gil', '573005551234', '¡Hola, Pedro! Ci'],
        ['Marcela', '', '¡Hola, Marcela! '],
      ],
    );
    assert.deepEqual(
      [guardar.map((x) => x.nombre), faltan],
      [['Pedro Gil'], ['Marcela']],
      'el número nuevo se guarda; de quien no se sabe, se dice',
    );
    assert.deepEqual(
      aLaVista(fila).gente.map((x) => x.saludo),
      ['Ana', '', 'don Luis', 'Pedro', 'Marcela'],
    );
    assert.deepEqual(
      aLaVista(armarFila(raiz, { texto: 'x', gente: A('Carlos Ruiz', 'Carlos Gil') }).fila).gente.map((x) => x.saludo),
      ['', ''],
      'dos Carlos: en los botones sale el nombre completo',
    );
    assert.deepEqual(
      resumenDe(fila),
      { id: fila.id, titulo: 'Cierre', orden: 'whatsapp', creada: fila.creada, van: 0, son: 5 },
      'al tablero no viajan los mensajes',
    );
  }));

test('si algo no cuadra se pregunta, y no queda nada a medias', () =>
  conGente((raiz) => {
    for (const [pide, dice] of [
      [{ texto: 'x', gente: A('Ana', 'Carlos') }, /hay 2 que se llaman así: Carlos (?:Gil|Ruiz), Carlos/],
      [{ texto: 'x', gente: A('  ', '') }, /escoge al menos a una persona/],
      [{ texto: ' ', gente: A('Ana') }, /falta el mensaje/],
      [{ texto: 'x', orden: 'telegram', gente: A('Ana') }, /solo por WhatsApp o por correo/],
      [
        {
          texto: 'x',
          gente: A(
            ...Array.from(
              { length: 51 },
              (_, k) => `Cliente ${String.fromCharCode(65 + (k % 26))}${k} 300 200 ${1000 + k}`,
            ),
          ),
        },
        /van 51 personas, y de una vez caben 50/,
      ],
    ])
      assert.throws(() => armarFila(raiz, pide), dice);
    assert.deepEqual(leerFilas(raiz), []);
  }));

test('sin título, se sabe cuál es por lo primero que dice después del saludo', () =>
  conGente((raiz) => {
    const titulo = (texto) => armarFila(raiz, { texto, gente: A('Ana') }).fila.titulo;
    assert.deepEqual(
      [
        titulo('¡Hola, [nombre]! Cierro el 31 y vuelvo el 4.'),
        titulo('Buenas tardes. Ya llegó el pedido de la semana pasada, el que me encargó'),
        titulo('¡Hola!'),
      ],
      ['Cierro el 31 y vuelvo el 4.', 'Ya llegó el pedido de la semana pasada, el que…', '¡Hola!'],
    );
  }));

test('lo que corrige en uno queda en ese; o en todos los que faltan, con el nombre de cada uno', () =>
  conGente((raiz) => {
    const { id } = armarFila(raiz, {
      texto: '¡Hola, [nombre]! Cierro el 31.',
      gente: A('Ana', 'Rosa 300 123 4599', 'don Luis'),
    }).fila;
    corregirFila(raiz, { id, k: 0, texto: '¡Hola, Ana! Cierro el 30.' });
    assert.deepEqual(
      verFila(raiz, id).gente.map((x) => x.texto),
      ['¡Hola, Ana! Cierro el 30.', '¡Hola, Rosa! Cierro el 31.', '¡Hola, don Luis! Cierro el 31.'],
    );
    pasar(raiz, { id, k: 0, va: 'enviado' });
    corregirFila(raiz, { id, k: 1, texto: '¡Hola, Rosa! Cierro el 29.', todos: true });
    assert.deepEqual(
      verFila(raiz, id).gente.map((x) => x.texto),
      ['¡Hola, Ana! Cierro el 30.', '¡Hola, Rosa! Cierro el 29.', '¡Hola, don Luis! Cierro el 29.'],
      'al que ya se le envió no se le toca',
    );
    assert.throws(() => corregirFila(raiz, { id, k: 9, texto: 'x' }), /cambio/);
  }));

test('se puede dejar a medias y seguir otro día; y si ya no quiere, se quita y dice a quiénes sí les mandó', () =>
  conGente((raiz) => {
    const { id } = armarFila(raiz, { texto: 'Cierro el 31.', gente: A('Ana', 'don Luis', 'el colegio') }).fila;
    assert.equal(pasar(raiz, { id, k: 0, va: 'enviado' }).termino, false);
    assert.equal(pasar(raiz, { id, k: 1, va: 'saltado' }).termino, false);
    assert.deepEqual(
      [
        estado(raiz).filas[0].van,
        leerFilas(raiz, Date.now() + 29 * 86400000).length,
        leerFilas(raiz, Date.now() + 31 * 86400000).length,
      ],
      [2, 1, 0],
      'un mes después ya no sale',
    );
    assert.deepEqual([quitarFila(raiz, id).quienes, leerFilas(raiz)], [['Ana Torres'], []]);
    assert.throws(() => pasar(raiz, { id, k: 2, va: 'enviado' }), /cambio/);
  }));

test('desde la página: al terminar queda anotado a quiénes les mandó, se cierra el pendiente y se puede deshacer', () =>
  conGente(async (raiz) => {
    const servidor = crearServidor({ raiz, llave: 'k'.repeat(24) });
    const base = `http://127.0.0.1:${await escuchar(servidor, 0)}`;
    const pide = async (ruta, datos) => {
      const r = await fetch(`${base}${ruta}`, {
        method: 'POST',
        headers: { Origin: base, 'X-Atajo-Llave': 'k'.repeat(24), 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      });
      return [r.status, await r.json()];
    };
    const fila = async (datos) => {
      const [cual, r] = await pide('/api/fila', datos);
      assert.equal(cual, 200, r.error);
      return r;
    };
    try {
      const cierra = estado(raiz).cola[0].id;
      const { fila: f, filas } = await fila({
        accion: 'armar',
        orden: 'whatsapp',
        titulo: 'Cierre de fin de año',
        texto: '¡Hola, [nombre]! Cierro el 31.',
        cierra,
        gente: ['Ana', 'don Luis', 'Pedro Gil 300 555 1234'],
      });
      assert.deepEqual(
        [f.gente.length, filas.length, leerContactos(raiz).some((c) => c.nombre === 'Pedro Gil')],
        [3, 1, true],
      );
      assert.equal((await fila({ accion: 'ver', id: f.id })).fila.gente[1].saludo, 'don Luis');
      assert.equal((await fila({ accion: 'pasar', id: f.id, k: 0, va: 'enviado' })).fila.gente[0].va, 'enviado');
      assert.doesNotMatch(diario(raiz), /Enviado/, 'mientras falte alguien no se anota');
      await fila({ accion: 'pasar', id: f.id, k: 1, va: 'saltado' });
      const fin = await fila({ accion: 'pasar', id: f.id, k: 2, va: 'enviado' });
      assert.deepEqual(
        [fin.quienes, fin.filas, fin.cola.map((x) => x.texto)],
        [['Ana Torres', 'Pedro Gil'], [], ['Llamar al técnico']],
      );
      assert.match(diario(raiz), /Enviado a Ana Torres y Pedro Gil por WhatsApp: Cierre de fin de año/);
      assert.doesNotMatch(diario(raiz), /Luis/);
      hacer(raiz, { accion: 'deshacer', id: fin.anotacion });
      assert.equal(estado(raiz).cola.length, 2);
      for (const [datos, codigo] of [
        [{ accion: 'ver', id: f.id }, 409],
        [{ accion: 'armar', orden: 'whatsapp', texto: 'x', gente: ['Carlos'] }, 400],
        [{ accion: 'otra', id: f.id }, 400],
      ])
        assert.equal((await pide('/api/fila', datos))[0], codigo, JSON.stringify(datos));
    } finally {
      servidor.close();
      servidor.closeAllConnections();
    }
  }));

test('si no contestan, ese día el tablero trae el mensaje para todos ellos', () =>
  conGente((raiz) => {
    hacer(raiz, {
      accion: 'seguir',
      a: ['Ana Torres', 'Don Luis Romero', 'Pedro Gil', 'Rosa', 'Marcela'],
      orden: 'whatsapp',
      texto: 'Cierre',
      cuando: '2030-01-05',
    });
    const x = estado(raiz).cola.at(-1);
    assert.match(x.texto, /^Preguntarles a Ana Torres, Don Luis Romero, Pedro Gil y 2 más si vieron mi mensaje/);
    assert.deepEqual(x.otro.varios, ['Ana Torres', 'Don Luis Romero', 'Pedro Gil', 'Rosa', 'Marcela']);
    assert.match(x.otro.texto, /^¡Hola, \[nombre\]!/);
  }));

test('en la conversación: con --a repetido quedan en fila en el tablero, y Claude sabe que todavía no se ha enviado nada', () =>
  conGente((raiz) => {
    const preparar = (...argumentos) =>
      correr('preparar.mjs', {
        raiz,
        argumentos,
        entorno: { ATAJO_ABRIR_SIMULAR: '1', ATAJO_CELULAR: '', CLAUDE_CODE_BRIDGE_SESSION_ID: '' },
      });
    const r = preparar(
      'whatsapp',
      '--a',
      'Ana',
      '--a',
      'don Luis',
      '--texto',
      '¡Hola, [nombre]! Cierro el 31.',
      '--titulo',
      'Cierre',
      '--cierra',
      '1',
    );
    assert.equal(r.codigo, 0, r.error);
    assert.match(r.salida, /«Cierre»: Ana Torres y Don Luis Romero\..*Todavía no se ha enviado nada/s);
    const [f] = leerFilas(raiz);
    assert.deepEqual(
      [f.gente.map((x) => x.texto), f.cierra, f.distintos],
      [['¡Hola, Ana! Cierro el 31.', '¡Hola, don Luis! Cierro el 31.'], estado(raiz).cola[0].id, undefined],
    );
    preparar(
      'correo',
      '--a',
      'Ana',
      '--asunto',
      'Cierre',
      '--texto',
      'Hola, Ana.',
      '--a',
      'Rosa',
      '--texto',
      'Rosa, cierro el 31.',
    );
    assert.deepEqual(
      [
        leerFilas(raiz)
          .at(-1)
          .gente.map((x) => [x.a, x.texto]),
        leerFilas(raiz).at(-1).distintos,
      ],
      [
        [
          ['ana@ejemplo.com', 'Hola, Ana.'],
          ['rosa@ejemplo.com', 'Rosa, cierro el 31.'],
        ],
        true,
      ],
      'a cada quien el suyo',
    );
    const mal = preparar('whatsapp', '--a', 'Ana', '--a', 'don Luis', '--texto', 'Vale [precio]');
    assert.deepEqual([mal.codigo, /\[precio\]/.test(mal.error)], [1, true]);
    assert.match(preparar('whatsapp', '--a', 'Ana', '--texto', '¡Hola, [nombre]! Ya está.').salida, /Hola%2C%20Ana!/);
  }));
