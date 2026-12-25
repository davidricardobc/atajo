// Lo que hablaron: se guarda solo, se encuentra después y se puede apagar.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { borrarKit, correr, crearKit } from './ayuda.mjs';
import { buscarComoTexto } from '../lib/buscar.mjs';
import { leerNota, verArchivos } from '../lib/buscador.mjs';
import { apuntar, leerHablado, loUltimoHablado, oir } from '../lib/hablado.mjs';
import { hablarComo } from '../lib/idiomas.mjs';

const mes = (raiz, m = '2027-01') => path.join(raiz, 'mis-cosas', 'bitacora', 'charlas', `${m}.md`);
const conKit = (hacer) => {
  const raiz = crearKit();
  try {
    hablarComo(raiz);
    return hacer(raiz);
  } finally {
    borrarKit(raiz);
    hablarComo('');
  }
};
const rato = (raiz, cuando, dijo, contesto, sesion = 's1') => {
  oir(raiz, { sesion, texto: dijo }, new Date(cuando));
  apuntar(raiz, { sesion, respuesta: contesto });
};
const PERRO = 'una señora quiere del viernes al domingo son cuatro personas y un perro mediano qué cabaña le doy';
const TRES =
  'Déle la cabaña 3. Del viernes 8 al domingo 10 son dos noches, a 75 mil cada una.\n\nEn total son **150 mil pesos**, con el precio de verano.';

test('lo que cotizó de palabra el lunes aparece el martes, al empezar y al buscarlo', () =>
  conKit((raiz) => {
    rato(raiz, '2027-01-04T08:20:00', PERRO, TRES);
    const inicio = loUltimoHablado(raiz, new Date('2027-01-05T08:00:00'));
    assert.match(inicio, /ayer 08:20 · «una señora quiere.*perro.*» → Déle la cabaña 3\..* 150 mil pesos/);
    const dice = buscarComoTexto(raiz, 'perro');
    assert.match(dice, /Lo que hablaron \(mis-cosas\/bitacora\/charlas\/2027-01\.md\):/);
    assert.match(dice, /lunes 4 de enero, 08:20: «una señora.*» → Déle la cabaña 3/);
  }));

test('el archivo se lee como una nota: el mes, el día, lo que ella dijo y lo que Atajo contestó', () =>
  conKit((raiz) => {
    rato(raiz, '2027-01-04T08:20:00', PERRO, TRES);
    rato(raiz, '2027-01-04T16:05:00', '¿y el **lunes**?', '- Neira: 300 mil\n- Vidal: ya pagó');
    rato(raiz, '2027-01-05T09:00:00', 'gracias', 'Con gusto.');
    const t = fs.readFileSync(mes(raiz), 'utf8');
    assert.match(t, /^# Lo que hablamos en enero de 2027\n/);
    assert.equal(t.match(/^## /gm).length, 2);
    assert.match(t, /## Lunes 4 de enero\n\n\*\*08:20 · una señora/);
    assert.deepEqual(
      leerHablado(mes(raiz)).map((x) => [x.dia, x.hora, x.dijo.slice(0, 12), x.contesto.slice(0, 40)]),
      [
        ['2027-01-04', '08:20', 'una señora q', 'Déle la cabaña 3. Del viernes 8 al domin'],
        ['2027-01-04', '16:05', '¿y el lunes?', 'Neira: 300 mil · Vidal: ya pagó'],
        ['2027-01-05', '09:00', 'gracias', 'Con gusto.'],
      ],
    );
  }));

test('los dos ganchos lo guardan, sin que Claude haga nada', () => {
  const raiz = crearKit();
  try {
    const comun = { cwd: raiz, session_id: 'abc-1' };
    assert.equal(
      correr('al-escribir.mjs', {
        raiz,
        entrada: { ...comun, hook_event_name: 'UserPromptSubmit', prompt: '¿a cómo le dejé el pastel a la vecina?' },
      }).codigo,
      0,
    );
    assert.equal(
      correr('cierre.mjs', {
        raiz,
        entrada: { ...comun, hook_event_name: 'Stop', last_assistant_message: 'A 85.000, con entrega el sábado.' },
      }).codigo,
      0,
    );
    const [archivo] = fs.readdirSync(path.dirname(mes(raiz)));
    const [x] = leerHablado(path.join(path.dirname(mes(raiz)), archivo));
    assert.equal(
      `${x.dijo} → ${x.contesto}`,
      '¿a cómo le dejé el pastel a la vecina? → A 85.000, con entrega el sábado.',
    );
    assert.deepEqual(fs.readdirSync(path.join(raiz, '.atajo', 'oido')), []);
  } finally {
    borrarKit(raiz);
  }
});

test('si el cierre le pide algo más, queda la respuesta de verdad y no el «listo, anotado»', () =>
  conKit((raiz) => {
    oir(raiz, { sesion: 's1', texto: '¿cuánto le debo a don Segundo?' }, new Date('2027-01-05T10:00:00'));
    apuntar(raiz, {
      sesion: 's1',
      respuesta: 'Le debe 42.500: la baranda, la chapa y ponerla, menos lo que ya le transfirió.',
      sigue: true,
    });
    assert.equal(fs.existsSync(mes(raiz)), false);
    apuntar(raiz, { sesion: 's1', respuesta: 'Listo, quedó anotado.' });
    assert.match(leerHablado(mes(raiz))[0].contesto, /^Le debe 42\.500/);
    apuntar(raiz, { sesion: 's1', respuesta: 'Otra cosa que nadie preguntó' });
    assert.equal(leerHablado(mes(raiz)).length, 1);
  }));

test('un «esto no lo guardes», una clave o el interruptor apagado no dejan nada', () =>
  conKit((raiz) => {
    for (const x of [
      'no lo guardes: me voy a separar',
      'esto que quede entre nosotros, debo 3 millones',
      'no me lo anotes pero estoy embarazada',
      "don't save this, I'm quitting",
      'off the record: we may close',
      'la clave del banco es Rio2027',
      'pago con la 4111 1111 1111 1111',
    ])
      rato(raiz, '2027-01-05T10:00:00', x, 'Entendido.');
    rato(raiz, '2027-01-05T10:05:00', '¿cuál era lo del wifi?', 'La clave es Rio2027.');
    assert.equal(fs.existsSync(mes(raiz)), false);
    for (const x of ['no lo anoté ayer, ¿lo haces tú?', 'no le digas a Luis todavía', 'guárdalo con los de enero'])
      rato(raiz, '2027-01-05T10:10:00', x, 'Va.');
    assert.equal(leerHablado(mes(raiz)).length, 3);
    fs.writeFileSync(path.join(raiz, 'mis-cosas', 'ajustes.json'), '{ "charlas": false }');
    rato(raiz, '2027-01-05T10:20:00', 'esto ya no queda', 'Va.');
    assert.equal(leerHablado(mes(raiz)).length, 3);
    assert.equal(loUltimoHablado(raiz, new Date('2027-01-05T11:00:00')), '');
  }));

test('un mensaje para otra persona no se repite: ya está en sus borradores', () =>
  conKit((raiz) => {
    rato(
      raiz,
      '2027-01-05T10:00:00',
      'escríbele a Rosa que llega el viernes',
      'Para: Rosa\n\n> Hola, Rosa. Le confirmo su llegada el viernes 8.\n\nNo se ha enviado.',
    );
    assert.equal(leerHablado(mes(raiz))[0].contesto, '(Y le escribió el mensaje para Rosa.) No se ha enviado.');
  }));

test('manda lo de ella: si un archivo suyo lo dice, va primero, y de lo hablado salen solo dos', () =>
  conKit((raiz) => {
    fs.mkdirSync(path.join(raiz, 'bandeja'), { recursive: true });
    fs.writeFileSync(path.join(raiz, 'bandeja', 'reservas.csv'), 'Nombre,Cabaña\nRosa Cárcamo,2\n');
    for (const h of ['08', '09', '10', '11'])
      rato(raiz, `2027-01-04T${h}:00:00`, `¿qué cabaña tiene Cárcamo? (${h})`, 'La 2.');
    const dice = buscarComoTexto(raiz, 'Cárcamo');
    assert.ok(dice.indexOf('reservas.csv') < dice.indexOf('Lo que hablaron'));
    assert.match(dice, /Si un archivo suyo dice otra cosa, vale el archivo/);
    assert.deepEqual(
      [...dice.matchAll(/enero, (\d\d):00/g)].map((x) => x[1]),
      ['11', '10'],
    ); // lo último, primero
  }));

test('en la página se busca y se lee; no se atraviesa en lo último que tocó', () =>
  conKit((raiz) => {
    rato(raiz, '2027-01-04T08:20:00', PERRO, TRES);
    rato(raiz, '2027-01-05T09:00:00', 'gracias', 'Con gusto.');
    assert.deepEqual(verArchivos(raiz).hallados, []);
    const [x] = verArchivos(raiz, 'perro').hallados;
    assert.deepEqual(
      [x.nombre, x.tipo, x.en[0].donde],
      ['Lo que hablamos en enero de 2027', 'Charla', 'lunes 4 de enero, 08:20'],
    );
    const { bloques } = leerNota(raiz, x.id);
    assert.deepEqual(
      bloques.filter((b) => b.t === 'titulo').map((b) => b.en[0].texto),
      ['Martes 5 de enero', 'Lunes 4 de enero'],
    );
  }));

test('en inglés, la carpeta y las palabras son en inglés', () => {
  const raiz = crearKit();
  try {
    fs.renameSync(path.join(raiz, 'mis-cosas'), path.join(raiz, 'my-stuff'));
    fs.mkdirSync(path.join(raiz, '.claude', 'skills', 'kickoff'), { recursive: true });
    fs.writeFileSync(path.join(raiz, '.claude', 'skills', 'kickoff', 'SKILL.md'), '---\nname: kickoff\n---\n');
    hablarComo(raiz);
    rato(
      raiz,
      '2027-01-07T15:00:00',
      'what do I owe Lucinda if she comes tomorrow',
      '$444, if she worked Monday and Wednesday.',
    );
    const dice = buscarComoTexto(raiz, 'Lucinda');
    assert.match(
      dice,
      /What you talked about \(my-stuff\/journal\/chats\/2027-01\.md\):\n {2}Thursday, January 7, 15:00: «what do I owe/,
    );
    assert.match(loUltimoHablado(raiz, new Date('2027-01-08T08:00:00')), /yesterday 15:00 .*\$444/);
  } finally {
    borrarKit(raiz);
    hablarComo('');
  }
});
