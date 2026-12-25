// Pruebas de scripts/lib/borradores.mjs: lo que Atajo le escribe a la persona para mandarle a alguien queda guardado solo.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { crearKit, borrarKit, correr } from './ayuda.mjs';
import {
  alGrano,
  guardarBorradores,
  leerBorradores,
  loUltimoEscrito,
  nombreDe,
  recadosDe,
} from '../lib/borradores.mjs';
import { estado } from '../lib/tablero.mjs';

const conKit = (hacer) => {
  const raiz = fs.realpathSync(crearKit({ conEspacio: true }));
  try {
    hacer(raiz);
  } finally {
    borrarKit(raiz);
  }
};
const archivo = (raiz) => path.join(raiz, 'mis-cosas', 'bitacora', 'borradores.md');
const LUNES = new Date(2026, 11, 21, 9, 5);
const mas = (minutos) => new Date(LUNES.getTime() + minutos * 60_000);
const MEGAN =
  'Aquí va el correo:\n\n> Para: Megan\n> Asunto: Tres bocetos para la portada\n>\n> Hola, Megan:\n>\n> Te mando tres caminos para la portada. ¿Cuál te gusta más?\n\n¿Lo dejo así?';

test('solo cuenta lo que es para otra persona, con su sobre aparte', () => {
  assert.deepEqual(recadosDe(MEGAN), [
    {
      para: 'Megan',
      asunto: 'Tres bocetos para la portada',
      texto: 'Hola, Megan:\n\nTe mando tres caminos para la portada. ¿Cuál te gusta más?',
    },
  ]);
  assert.deepEqual(recadosDe('Listo, quedó anotado.\n\n1. Una cosa\n2. Otra'), []);
  assert.deepEqual(recadosDe('Dice así:\n\n> corto y ya'), [], 'una frase suelta no es un mensaje');
  assert.deepEqual(
    recadosDe('```\nnode scripts/anotar.mjs "una cosa que se hizo hoy en la mañana"\n```'),
    [],
    'un comando tampoco',
  );
  assert.equal(recadosDe('```\n¡Hola, Luis! La torta queda lista el sábado a las ocho.\n```')[0].para, 'Luis');
  for (const [saluda, a] of [
    ['Hola, doña Rosa. Le cuento cómo vamos con el pedido', 'doña Rosa'],
    ['¡Buenos días, señora Gladys! Le escribo por el proceso de su casa', 'señora Gladys'],
    ['Hi Megan, here are the three options we talked about', 'Megan'],
    ['Hola, buenas tardes. Quería saber si todavía le interesa el horno', ''],
    ['Hola. Gracias por escribir, ya le confirmo el precio de hoy', ''],
  ])
    assert.equal(recadosDe(`> ${saluda}`)[0].para, a, saluda);
});

test('el que no dice para quién es se reconoce por lo que dice, no por el saludo', () => {
  for (const [texto, dice] of [
    [
      "Hi, this is Denise at Eastside Community Pantry. We don't give out information about anyone. Thank you for understanding.",
      "We don't give out information about anyone",
    ],
    [
      '¡Hola, buenos días! Soy Marleny. El domicilio cuesta 8.000 y llega en una hora.',
      'El domicilio cuesta 8.000 y llega en una hora',
    ],
    ['Hola, mañana no abrimos.', 'Mañana no abrimos'],
    ['Good morning! The shop opens at 10 tomorrow, not 9.', 'The shop opens at 10 tomorrow, not 9'],
    [
      'El curso arranca el lunes 11 a las 6 y dura cuatro semanas, con clases los lunes y los miércoles.',
      'El curso arranca el lunes 11 a las 6 y dura cuatro semanas…',
    ],
  ])
    assert.equal(alGrano(texto), dice);
  conKit((raiz) => {
    guardarBorradores(
      raiz,
      'Mándales esto:\n\n> Hola, buenas tardes. Este sábado no abrimos por el inventario. Volvemos el lunes a las 8.\n',
      LUNES,
    );
    const [uno] = estado(raiz, LUNES).escritos;
    assert.deepEqual([uno?.quien, uno?.asunto, uno?.dice].filter(Boolean), [
      'Este sábado no abrimos por el inventario',
    ]);
  });
});

test('queda en un archivo que ella puede leer, corregir y borrar, lo más nuevo primero', () =>
  conKit((raiz) => {
    assert.equal(guardarBorradores(raiz, MEGAN, { ahora: LUNES }), 1);
    assert.equal(
      fs.readFileSync(archivo(raiz), 'utf8'),
      '# Lo que Atajo te escribió para mandar\n\nSe guarda solo, lo más nuevo primero. Quedan los últimos 40. Puedes borrar lo que quieras.\n\n## 2026-12-21 09:05\n\nPara: Megan\nAsunto: Tres bocetos para la portada\n\nHola, Megan:\n\nTe mando tres caminos para la portada. ¿Cuál te gusta más?\n',
    );
    guardarBorradores(raiz, '> Hola, Luis. La torta queda lista el sábado a las ocho.', { ahora: mas(10) });
    assert.deepEqual(
      leerBorradores(raiz).map((x) => nombreDe(x)),
      ['Luis: Hola, Luis. La torta queda lista el sábado a las…', 'Megan: Tres bocetos para la portada'],
    );
    fs.writeFileSync(
      archivo(raiz),
      fs
        .readFileSync(archivo(raiz), 'utf8')
        .replace(/## 2026-12-21 09:15[\s\S]*?(?=## )/, '')
        .replaceAll('\n', '\r\n'),
    );
    assert.deepEqual(
      leerBorradores(raiz).map((x) => x.para),
      ['Megan'],
      'lo que ella borra se queda borrado, y el Bloc de notas no lo daña',
    );
  }));

test('la versión nueva reemplaza a la de antes; lo de otra persona, o lo de otro día, es otro', () =>
  conKit((raiz) => {
    guardarBorradores(raiz, MEGAN, { ahora: LUNES });
    guardarBorradores(raiz, MEGAN.replace('¿Cuál te gusta más?', '¿Cuál prefieres?'), { ahora: mas(5) });
    assert.deepEqual(
      leerBorradores(raiz).map((x) => /prefieres/.test(x.texto)),
      [true],
    );
    guardarBorradores(raiz, MEGAN.replaceAll('Megan', 'Laura'), { ahora: mas(6) });
    assert.deepEqual(
      leerBorradores(raiz).map((x) => x.para),
      ['Laura', 'Megan'],
    );
    guardarBorradores(raiz, MEGAN.replace('tres caminos', 'los tres caminos nuevos'), { ahora: mas(26 * 60) });
    assert.deepEqual(
      leerBorradores(raiz).map((x) => x.para),
      ['Megan', 'Laura', 'Megan'],
    );
    guardarBorradores(raiz, MEGAN, { ahora: mas(27 * 60) });
    assert.equal(leerBorradores(raiz).length, 3, 'el mismo, letra por letra, no se repite');
    for (let k = 0; k < 45; k += 1)
      guardarBorradores(raiz, `> Hola, cliente número ${k}: su pedido ${k * 7} ya está listo para recoger.`, {
        ahora: mas(3000 + k * 300),
      });
    assert.equal(leerBorradores(raiz).length, 40);
  }));

test('lo que ya tiene aprobado en sus mensajes no se repite aquí', () =>
  conKit((raiz) => {
    const precios = 'Hola, la torta de 20 porciones vale 95.000 y se aparta con la mitad.';
    assert.equal(guardarBorradores(raiz, `> ${precios}`, { aprobados: [precios] }), 0);
    assert.ok(!fs.existsSync(archivo(raiz)));
  }));

test('lo guarda el cierre sin gastar un turno, y al otro día sale en la página y se le dice a Claude', () =>
  conKit((raiz) => {
    const r = correr('cierre.mjs', {
      raiz,
      entrada: { hook_event_name: 'Stop', session_id: 's1', cwd: raiz, last_assistant_message: MEGAN },
    });
    assert.deepEqual([r.codigo, r.salida, r.error], [0, '', '']);
    const [uno] = estado(raiz).escritos;
    assert.deepEqual(
      [uno.para, uno.asunto, /tres caminos/.test(uno.texto)],
      ['Megan', 'Tres bocetos para la portada', true],
    );
    assert.match(
      correr('sesion-inicio.mjs', {
        raiz,
        entrada: { hook_event_name: 'SessionStart', source: 'startup', session_id: 's2', cwd: raiz },
      }).salida,
      /mis-cosas\/bitacora\/borradores\.md`: «Megan: Tres bocetos para la portada» \(hoy\)\. .*no lo escribas otra vez/,
    );
    assert.match(loUltimoEscrito(raiz, new Date(Date.now() + 86400000)), /\(ayer\)/);
    assert.equal(loUltimoEscrito(raiz, new Date(Date.now() + 8 * 86400000)), '', 'a la semana ya no se le recuerda');
  }));
