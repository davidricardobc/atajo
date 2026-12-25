// Pruebas de scripts/lib/charla.mjs y de la ventana que sigue (hablar.mjs): lo que Atajo contesta sale en el tablero, y lo que
// la persona escribe después sigue en la misma ventana. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { copiarCarpeta } from '../lib/comun.mjs';
import { crearKit, borrarKit, correr, marcarSesion, RAIZ_SCRIPTS } from './ayuda.mjs';
import { respuestaEntera } from '../cierre.mjs';
import {
  SIN_ARRANCAR,
  abandonada,
  abrirVentana,
  cerrarVentana,
  guardarRespuesta,
  hayQueVerla,
  leerCharla,
  marcarArranque,
  marcarQueHace,
  nombreDeSesion,
  olvidarCharla,
  pedir,
  pedirVerla,
  quiereVerla,
  seCerro,
  sesionParaSeguir,
  tomarPedido,
  ventana,
} from '../lib/charla.mjs';
import { guardarContacto } from '../lib/contactos.mjs';
import { hablar, terminar } from '../lib/hablar.mjs';

const EN_WINDOWS = process.platform === 'win32';
const conKit = async (hacer) => {
  const raiz = fs.realpathSync(crearKit({ conEspacio: true }));
  try {
    await hacer(raiz);
  } finally {
    borrarKit(raiz);
  }
};
const dice = (c) => c.bloques.map((b) => (b.en ?? [{ texto: b.texto }]).map((x) => x.texto).join('')).join(' / ');
const LARGA = `Esto es lo que encontré: ${'una cosa útil, '.repeat(20)}y ya.`;

test('si la respuesta no cabe entera en la página, lo dice', () =>
  conKit((raiz) => {
    abrirVentana(raiz, { charla: 'c1', pregunta: 'resúmeme el libro' });
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: LARGA });
    assert.equal(leerCharla(raiz).larga, false);
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: 'palabra '.repeat(9000) });
    assert.equal(leerCharla(raiz).larga, true);
  }));

test('la página sabe si Atajo piensa, contestó, pide permiso o no pudo', () =>
  conKit((raiz) => {
    assert.equal(leerCharla(raiz), null, 'sin conversación no hay nada que mostrar');
    abrirVentana(raiz, { charla: 'c1', pregunta: 'hazme un mensaje' });
    assert.deepEqual(
      [leerCharla(raiz).estado, leerCharla(raiz).viva, leerCharla(raiz).pregunta],
      ['pensando', true, 'hazme un mensaje'],
    );
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: '', estado: 'permiso' });
    assert.equal(leerCharla(raiz).estado, 'permiso');
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: '**Listo:** aquí va' });
    assert.deepEqual(
      [leerCharla(raiz).estado, dice(leerCharla(raiz)), leerCharla(raiz).deAntes],
      ['lista', 'Listo: aquí va', false],
    );
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: '', estado: 'fallo' });
    assert.equal(leerCharla(raiz).estado, 'fallo');
  }));

test('si el cierre le pide anotar, se queda la respuesta de verdad y no el «listo, anotado»', () =>
  conKit((raiz) => {
    abrirVentana(raiz, { charla: 'c1', pregunta: 'x' });
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: LARGA, sigue: true });
    assert.equal(leerCharla(raiz).estado, 'pensando', 'todavía le falta anotar');
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: 'Quedó anotado.' });
    assert.deepEqual([leerCharla(raiz).estado, dice(leerCharla(raiz))], ['lista', LARGA]);
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: 'Otra respuesta corta' });
    assert.equal(dice(leerCharla(raiz)), 'Otra respuesta corta', 'la siguiente vuelta sí la reemplaza');
  }));

test('cerrada la ventana, la respuesta sigue diciendo a qué contestó; y el sobre de un mensaje sale una sola vez', () =>
  conKit((raiz) => {
    abrirVentana(raiz, { charla: 'c', pregunta: 'felicita a Rosa' });
    guardarRespuesta(raiz, {
      charla: 'c',
      sesion: 's',
      texto: 'Quedó así:\n\nPara: Rosa\nAsunto: Tu cumpleaños\n\n> ¡Feliz cumpleaños! Que pases un día muy bonito.',
    });
    cerrarVentana(raiz);
    const { pregunta, bloques } = leerCharla(raiz);
    assert.equal(pregunta, 'felicita a Rosa');
    assert.deepEqual(
      bloques.map((b) => [b.t, b.para, b.asunto]),
      [
        ['parrafo', undefined, undefined],
        ['cita', 'Rosa', 'Tu cumpleaños'],
      ],
    );
  }));

test('al seguir se ve lo de antes; con otra cosa, no. Cerrada la ventana, queda un rato', () =>
  conKit((raiz) => {
    abrirVentana(raiz, { charla: 'c1', pregunta: 'uno' });
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: 'la primera' });
    abrirVentana(raiz, { charla: 'c2', pregunta: 'dos', sigue: true });
    assert.deepEqual(
      [leerCharla(raiz).estado, dice(leerCharla(raiz)), leerCharla(raiz).deAntes],
      ['pensando', 'la primera', true],
    );
    abrirVentana(raiz, { charla: 'c3', pregunta: 'tres' });
    assert.deepEqual([leerCharla(raiz).estado, dice(leerCharla(raiz))], ['pensando', '']);
    cerrarVentana(raiz);
    assert.deepEqual(
      [leerCharla(raiz).viva, leerCharla(raiz).estado, dice(leerCharla(raiz))],
      [false, 'lista', 'la primera'],
    );
    assert.equal(leerCharla(raiz, Date.now() + 3 * 3600_000), null, 'mañana ya no');
    olvidarCharla(raiz);
    assert.equal(leerCharla(raiz), null);
  }));

test('si la ventana se cierra sin contestar, la página lo dice y se puede abrir otra vez', () =>
  conKit((raiz) => {
    abrirVentana(raiz, { charla: 'c1', pregunta: 'empecemos' });
    seCerro(raiz);
    cerrarVentana(raiz);
    assert.deepEqual(
      [leerCharla(raiz).estado, leerCharla(raiz).viva, leerCharla(raiz).pregunta],
      ['cerro', false, 'empecemos'],
      'escogió «No, exit»',
    );
    assert.equal(leerCharla(raiz, Date.now() + 11 * 60_000), null, 'más tarde ya no se dice');
    olvidarCharla(raiz);
    abrirVentana(raiz, { charla: 'c2', pregunta: 'hazme una carta' });
    marcarArranque(raiz, 'c2');
    assert.deepEqual(
      [leerCharla(raiz, Date.now() + 9000).estado, leerCharla(raiz, Date.now() + 9000).pregunta],
      ['cerro', 'hazme una carta'],
      'la cerró con la X mientras pensaba',
    );
    guardarRespuesta(raiz, { charla: 'c2', sesion: 's1', texto: 'aquí va' });
    seCerro(raiz);
    assert.deepEqual(
      [leerCharla(raiz, Date.now() + 9000).estado, dice(leerCharla(raiz, Date.now() + 9000))],
      ['lista', 'aquí va'],
      'si ya contestó, lo que vale es la respuesta',
    );
  }));

test('mientras contesta, dice en qué va: lo cuenta la guardia, y solo de esta conversación', () =>
  conKit((raiz) => {
    abrirVentana(raiz, { charla: 'c1', pregunta: 'x' });
    assert.equal(leerCharla(raiz).hace, '');
    const guardia = (tool_name, tool_input, charla = 'c1') =>
      correr('guardia.mjs', {
        raiz,
        entrada: { hook_event_name: 'PreToolUse', tool_name, tool_input, cwd: raiz },
        entorno: { ATAJO_CHARLA: charla },
      }).salida;
    assert.equal(guardia('WebSearch', { query: 'precio de la harina' }), '', 'buscar no pide nada');
    assert.equal(leerCharla(raiz).hace, 'busca');
    for (const [command, hace] of [
      ["node scripts/bandeja.mjs leer 'x.docx'", 'lee'],
      ['node scripts/entregar.mjs a.md --como word', 'documento'],
      ["node scripts/anotar.mjs 'x'", 'anota'],
      ["node scripts/preparar.mjs whatsapp --texto 'x'", 'prepara'],
      ['git status', 'prepara'],
    ]) {
      marcarQueHace(raiz, 'c1', { tool_name: 'Bash', tool_input: { command } });
      assert.equal(leerCharla(raiz).hace, hace, command);
    }
    guardia('WebFetch', { url: 'https://ejemplo.org' }, 'otra');
    assert.equal(leerCharla(raiz).hace, '', 'lo de otra conversación no se muestra');
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: 'ya' });
    assert.equal(leerCharla(raiz).hace, '', 'ya contestó');
  }));

test('un texto para otra persona sale con su sobre aparte, y si se sabe quién es, con cómo mandárselo', () =>
  conKit((raiz) => {
    guardarContacto(raiz, { nombre: 'Luis Romero', celular: '3001234567' });
    guardarContacto(raiz, { nombre: 'Megan Hill', correo: 'megan@editorial.example' });
    for (const n of ['Ana Ruiz', 'Ana Vega']) guardarContacto(raiz, { nombre: n, celular: '3110000000' });
    const carta = (texto) => {
      guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto });
      return leerCharla(raiz).bloques.find((b) => b.t === 'cita' || b.t === 'codigo');
    };
    let c = carta('Aquí va:\n\n> Para: Luis\n> Hola, Luis. La torta vale **$95.000**.\n\n¿Así?');
    assert.deepEqual(
      [c.para, c.texto, c.a],
      ['Luis', 'Hola, Luis. La torta vale *$95.000*.', { nombre: 'Luis Romero', por: 'whatsapp' }],
    );
    c = carta('> **To:** Megan\n> **Subject:** Three sketches\n>\n> Hi Megan,\n>\n> Here they are.');
    assert.deepEqual(
      [c.para, c.asunto, c.a, /Subject|To:/.test(c.texto)],
      ['Megan', 'Three sketches', { nombre: 'Megan Hill', por: 'correo' }, false],
    );
    assert.equal(carta('> Hola, Ana. ¿Cómo vas con lo de la entrega?').a, undefined, 'hay dos Anas: no se adivina');
    assert.equal(carta('> ¡Hola! Le saluda Marta, de la panadería.').para, '');
  }));

test('lo que escribe después espera a que termine, salvo que diga que ya o que cierre', () =>
  conKit((raiz) => {
    const luego = Date.now() + 1500;
    abrirVentana(raiz, { charla: 'c1', pregunta: 'uno' });
    pedir(raiz, { texto: 'dos', sigue: true });
    assert.equal(tomarPedido(raiz, luego), null, 'todavía está pensando');
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: '', estado: 'permiso' });
    assert.equal(tomarPedido(raiz, luego), null, 'está esperando un permiso');
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: 'ya' });
    assert.equal(tomarPedido(raiz, luego).texto, 'dos');
    assert.equal(tomarPedido(raiz, luego), null, 'se usa una sola vez');
    abrirVentana(raiz, { charla: 'c2', pregunta: 'dos', sigue: true });
    pedir(raiz, { texto: 'tres', ya: true });
    assert.equal(tomarPedido(raiz).texto, 'tres');
    pedir(raiz, { cerrar: true });
    assert.equal(tomarPedido(raiz).cerrar, true);
    pedir(raiz, { texto: 'viejo', ya: true });
    assert.equal(tomarPedido(raiz, Date.now() + 11 * 60_000), null, 'lo de hace rato ya no vale');
  }));

test('si escribe dos veces antes de que termine, van las dos juntas', () =>
  conKit((raiz) => {
    abrirVentana(raiz, { charla: 'c1', pregunta: 'uno' });
    pedir(raiz, { texto: 'dos', sigue: true });
    pedir(raiz, { texto: 'y tres', sigue: true });
    pedir(raiz, { texto: 'y tres', sigue: true, ya: true });
    assert.equal(tomarPedido(raiz).texto, 'y tres', 'con «ya» va solo lo que dijo');
    pedir(raiz, { texto: 'dos', sigue: true });
    pedir(raiz, { texto: 'y tres', sigue: true });
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: 'ya' });
    assert.equal(tomarPedido(raiz, Date.now() + 1500).texto, 'dos\n\ny tres');
  }));

test('la ventana sube si Atajo pide permiso, si Claude Code pregunta algo antes de abrir o si la persona la quiere ver', () =>
  conKit((raiz) => {
    assert.equal(hayQueVerla(raiz), false);
    pedirVerla(raiz);
    assert.equal(quiereVerla(raiz), false, 'sin ventana no hay qué ver');
    abrirVentana(raiz, { charla: 'c1', pregunta: 'uno' });
    assert.deepEqual([hayQueVerla(raiz), leerCharla(raiz).arranco], [false, false]);
    assert.equal(hayQueVerla(raiz, Date.now() + SIN_ARRANCAR + 500), true, 'no ha abierto: está preguntando algo');
    marcarArranque(raiz, 'c1');
    assert.deepEqual([hayQueVerla(raiz, Date.now() + SIN_ARRANCAR + 500), leerCharla(raiz).arranco], [false, true]);
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: '', estado: 'permiso' });
    assert.equal(hayQueVerla(raiz), true);
    guardarRespuesta(raiz, { charla: 'c1', sesion: 's1', texto: 'ya' });
    assert.deepEqual(
      [hayQueVerla(raiz), abandonada(raiz), abandonada(raiz, Date.now() + 4 * 3600_000)],
      [false, false, true],
    );
    pedirVerla(raiz);
    assert.deepEqual([quiereVerla(raiz), quiereVerla(raiz)], [true, false]);
  }));

test('el hook de inicio le dice al tablero que ya abrió, y al seguir una conversación no repite nada', () =>
  conKit((raiz) => {
    const inicio = (source, entorno) =>
      correr('sesion-inicio.mjs', {
        raiz,
        entrada: { hook_event_name: 'SessionStart', source, session_id: 's1', cwd: raiz },
        entorno,
      });
    abrirVentana(raiz, { charla: 'c1', pregunta: 'x' });
    assert.match(
      inicio('startup', { ATAJO_CHARLA: 'c1' }).salida,
      /en su tablero, una página, no en esta consola[\s\S]*Revisar precios/,
    );
    assert.doesNotMatch(inicio('startup', { ATAJO_CHARLA: '' }).salida, /no en esta consola/);
    assert.equal(leerCharla(raiz).arranco, true);
    assert.equal(inicio('resume', { ATAJO_CHARLA: 'c2', ATAJO_SIGUE: '1' }).salida, '');
    assert.match(
      inicio('resume', { ATAJO_CHARLA: '', ATAJO_SIGUE: '' }).salida,
      /Revisar precios/,
      'si la abre ella con --resume, sí',
    );
  }));

test('a quien está leyendo en la página no se le abre otra, y el plan que ya le salió ahí no se repite', () =>
  conKit((raiz) => {
    copiarCarpeta(path.resolve(RAIZ_SCRIPTS, '..', 'plantillas'), path.join(raiz, 'plantillas'));
    const en = (script, argumentos, charla) =>
      correr(script, { raiz, argumentos, entorno: { ATAJO_CHARLA: charla } }).salida;
    assert.match(en('tablero.mjs', [], 'c1'), /Ya lo tiene abierto/);
    assert.match(en('tablero.mjs', [], ''), /Su tablero: http/);
    assert.match(en('perfil.mjs', ['--nombre', 'Ana', '--semana', 'Pagar'], 'c1'), /ya le salió en su página/);
    assert.doesNotMatch(en('perfil.mjs', ['--semana', 'Pagar el gas'], ''), /ya le salió en su página/);
    assert.doesNotMatch(
      en('perfil.mjs', ['--otra-meta', 'Juntar la matrícula'], 'c1'),
      /ya le salió en su página/,
      'una meta dicha de paso no es armar la semana',
    );
  }));

test('el cierre solo le cuenta al tablero lo de las conversaciones que se abrieron desde él', () =>
  conKit((raiz) => {
    const cierre = (entrada, entorno) =>
      correr('cierre.mjs', { raiz, entrada: { session_id: 's9', cwd: raiz, ...entrada }, entorno });
    cierre({ hook_event_name: 'Stop', last_assistant_message: 'hola' }, { ATAJO_CHARLA: '' });
    assert.equal(leerCharla(raiz), null);
    cierre({ hook_event_name: 'Stop', last_assistant_message: '¿Para quién es?' }, { ATAJO_CHARLA: 'c1' });
    assert.deepEqual(
      [dice(leerCharla(raiz)), sesionParaSeguir(raiz)],
      ['¿Para quién es?', 's9'],
      'también si termina en pregunta',
    );
    assert.deepEqual(
      ['-p', '--dangerously-skip-permissions', '', null, 'a b'].map(nombreDeSesion),
      ['', '', '', '', ''],
      'un nombre no puede pasar por opción',
    );
    abrirVentana(raiz, { charla: 'c1', pregunta: 'x' });
    cierre(
      { hook_event_name: 'Notification', notification_type: 'permission_prompt', message: 'x' },
      { ATAJO_CHARLA: 'c1' },
    );
    assert.equal(leerCharla(raiz).estado, 'permiso');
    cierre({ hook_event_name: 'StopFailure', error: 'rate_limit' }, { ATAJO_CHARLA: 'c1' });
    assert.equal(leerCharla(raiz).estado, 'fallo');
  }));

test('en su página contesta y guarda en un solo mensaje, y el turno termina ahí', () =>
  conKit((raiz) => {
    marcarSesion(raiz, 5);
    const de = path.join(raiz, 'conversacion.jsonl');
    const parte = (id, c) => JSON.stringify({ type: 'assistant', message: { id, content: [c] } });
    const orden = (id, command) => ({ type: 'tool_use', id, name: 'Bash', input: { command } });
    const queda = (id, mal = false) =>
      JSON.stringify({
        type: 'user',
        message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'x', is_error: mal }] },
      });
    const ella = JSON.stringify({ type: 'user', message: { content: 'ya entregué las cortinas' } });
    const anotar = "node scripts/anotar.mjs 'Entregó las cortinas' --ya-conteste";
    const bien = correr('anotar.mjs', { raiz, argumentos: ['Entregó las cortinas', '--ya-conteste'] }).salida;
    assert.match(bien, /aquí termina\.\s*$/);
    assert.doesNotMatch(
      correr('anotar.mjs', { raiz, argumentos: ['Vendió dos', '--avance', '9', '--ya-conteste'] }).salida,
      /aquí termina/,
      'con un aviso, todavía hay algo que hacer',
    );
    assert.doesNotMatch(correr('anotar.mjs', { raiz, argumentos: ['Vendió dos'] }).salida, /aquí termina/);

    const cerrar = (lineas, { charla = 'c1', stdout = bien } = {}) => {
      fs.writeFileSync(de, `${lineas.join('\n')}\n`);
      const r = correr('cierre.mjs', {
        raiz,
        entorno: { ATAJO_CHARLA: charla },
        entrada: {
          hook_event_name: 'PostToolUse',
          tool_name: 'Bash',
          tool_input: { command: anotar },
          tool_response: { stdout },
          tool_use_id: 't2',
          transcript_path: de,
          session_id: 's1',
        },
      });
      assert.equal(r.codigo, 0, r.error);
      return r.salida ? JSON.parse(r.salida) : null;
    };
    abrirVentana(raiz, { charla: 'c1', pregunta: 'ya entregué las cortinas' });
    const dijo = 'Qué bien. Ahora cóbrele a la señora Gómez los 350.000 que quedaron, que vencen el viernes.';
    assert.equal(
      cerrar([ella, parte('m1', { type: 'text', text: dijo }), parte('m1', orden('t2', anotar))]).continue,
      false,
    );
    assert.deepEqual([leerCharla(raiz).estado, dice(leerCharla(raiz))], ['lista', dijo], 'la página ya la tiene');

    const sigue = (r, por, dice = /todavía no le has contestado/) => {
      assert.equal(r?.continue, undefined, por);
      assert.match(r.hookSpecificOutput.additionalContext, dice, por);
    };
    sigue(cerrar([ella, parte('m1', orden('t2', anotar))]), 'no dijo nada');
    sigue(
      cerrar([
        ella,
        parte('m1', { type: 'text', text: 'Voy a anotar que entregó las cortinas.' }),
        parte('m1', orden('t2', anotar)),
      ]),
      'solo lo anuncia',
    );
    sigue(
      cerrar([
        ella,
        parte('m1', orden('t1', 'node scripts/entregar.mjs x.md --como word')),
        queda('t1'),
        parte('m2', { type: 'text', text: 'Listo, ya quedó anotado todo eso.' }),
        parte('m2', orden('t2', anotar)),
      ]),
      'hizo un documento y no lo contó',
    );
    sigue(
      cerrar([
        ella,
        parte('m1', { type: 'text', text: dijo }),
        parte('m1', orden('t1', 'node scripts/bandeja.mjs corregir x')),
        queda('t1', true),
        parte('m1', orden('t2', anotar)),
      ]),
      'algo de ese mensaje falló',
      /ya la tiene en pantalla: no la repitas/,
    );
    assert.equal(
      cerrar([ella, parte('m1', { type: 'text', text: dijo }), parte('m1', orden('t2', anotar))], { charla: '' }),
      null,
      'en la consola, como siempre',
    );
    const conAviso = { stdout: 'Anotado. Ojo: …' };
    sigue(
      cerrar([ella, parte('m1', { type: 'text', text: dijo }), parte('m1', orden('t2', anotar))], conAviso),
      'el programa dejó un aviso',
      /ya la tiene en pantalla: no la repitas/,
    );
    sigue(cerrar([ella, parte('m1', orden('t2', anotar))], conAviso), 'un aviso, y no ha dicho nada');

    // Dice que el mensaje está arriba, y no lo escribió: en su página no hay nada arriba
    const sinEl = 'No los he enviado: te dejé listos los dos mensajes de arriba, para que los mandes tú.';
    const soloHabla = [ella, parte('m1', { type: 'text', text: sinEl }), parte('m1', orden('t2', anotar))];
    fs.writeFileSync(de, `${soloHabla.join('\n')}\n`);
    const r = correr('cierre.mjs', {
      raiz,
      entorno: { ATAJO_CHARLA: 'c1' },
      entrada: {
        hook_event_name: 'PostToolUse',
        tool_name: 'Bash',
        tool_input: { command: anotar },
        tool_response: { stdout: bien },
        tool_use_id: 't2',
        transcript_path: de,
        session_id: 's1',
      },
    });
    assert.equal(r.codigo, 2);
    assert.match(r.error, /hablas de un texto «de arriba» y en tu respuesta no está/);
    assert.equal(r.salida, '', 'el turno no termina ahí');

    // Sin la opción, y al final solo "listo": en la página se queda la respuesta de verdad
    fs.writeFileSync(
      de,
      `${[ella, parte('m1', { type: 'text', text: dijo }), parte('m1', orden('t2', 'node scripts/anotar.mjs x')), queda('t2'), parte('m2', { type: 'text', text: 'Listo, anotado.' })].join('\n')}\n`,
    );
    const entera = (last_assistant_message) => respuestaEntera({ transcript_path: de, last_assistant_message });
    assert.equal(entera('Listo, anotado.'), dijo);
    assert.equal(
      entera('Además, le recuerdo que mañana es festivo y no hay banco.'),
      `${dijo}\n\nAdemás, le recuerdo que mañana es festivo y no hay banco.`,
    );
    assert.equal(entera(`Ahora sí: ${dijo}`), `Ahora sí: ${dijo}`, 'la volvió a decir entera');
    assert.equal(
      respuestaEntera({ transcript_path: path.join(raiz, 'no-hay.jsonl'), last_assistant_message: 'Hola' }),
      'Hola',
    );

    // Escribió la carta, guardar falló, lo repitió sin decir nada y al final habla de «la carta de arriba»: en la página tiene que estar arriba
    const carta =
      '> Para: Gail\n>\n> Hola, Gail. Nos faltan 5 cajas de verduras para el sábado 9. ¿Las suma al camión?\n\nTodavía no se ha enviado.';
    const guarda = 'node scripts/memoria.mjs guardar x --en reglas';
    const intentos = (primera) => {
      fs.writeFileSync(
        de,
        `${[ella, parte('m1', { type: 'text', text: primera }), parte('m1', orden('t1', guarda)), queda('t1', true), parte('m2', orden('t2', `${guarda} --igual`)), queda('t2'), parte('m3', { type: 'text', text: 'x' })].join('\n')}\n`,
      );
    };
    intentos(carta);
    assert.equal(
      entera('La carta para Gail está arriba, lista para mandar. Guardé la regla.'),
      `${carta}\n\nLa carta para Gail está arriba, lista para mandar. Guardé la regla.`,
    );
    const mira = (texto, command) => {
      fs.writeFileSync(
        de,
        `${[ella, parte('m1', { type: 'text', text: texto }), parte('m1', orden('t1', command)), queda('t1'), parte('m2', { type: 'text', text: 'x' })].join('\n')}\n`,
      );
    };
    mira(
      'Voy a mirar la planilla de las colmenas y el cuaderno para saber cuántas quedaron vivas.',
      'node scripts/bandeja.mjs leer x',
    );
    assert.equal(
      entera('Son 127 colmenas vivas.'),
      'Son 127 colmenas vivas.',
      'lo que iba haciendo no es la respuesta',
    );
    mira(carta, 'node scripts/entregar.mjs x.md --como word');
    assert.match(
      entera('También quedó en Word, en entregas.'),
      /^> Para: Gail[\s\S]*También quedó en Word/,
      'lo que escribió para otra persona no se pierde',
    );
  }));

test('no termina con un «Listo.» si la persona no ha visto nada más', () =>
  conKit((raiz) => {
    marcarSesion(raiz, 5);
    const de = path.join(raiz, 'conversacion.jsonl');
    const linea = (type, id, content) => JSON.stringify({ type, message: { id, content } });
    const termina = (antes, final, { charla = 'c1', activo = false } = {}) => {
      fs.writeFileSync(de, `${[linea('user', 'u1', 'escríbele a Lorena'), ...antes].join('\n')}\n`);
      return correr('cierre.mjs', {
        raiz,
        entorno: { ATAJO_CHARLA: charla },
        entrada: {
          hook_event_name: 'Stop',
          stop_hook_active: activo,
          last_assistant_message: final,
          transcript_path: de,
          session_id: 's1',
        },
      });
    };
    const guardo = linea('assistant', 'm1', [
      { type: 'tool_use', id: 't1', name: 'Bash', input: { command: "node scripts/anotar.mjs 'x' --ya-conteste" } },
    ]);
    const dijo = linea('assistant', 'm1', [
      {
        type: 'text',
        text: 'Para: Lorena\n\n> Hola, Lorena. Su mueble queda para el sábado 23 de enero, como le prometí.',
      },
    ]);
    for (const final of ['Listo.', 'Saved.', 'Anotado', 'Quedó guardado.', 'Done!']) {
      const r = termina([guardo], final);
      assert.equal(r.codigo, 2, final);
      assert.match(r.error, /solo le dijiste «.+»\. Dale ahora la respuesta completa/);
    }
    assert.equal(termina([guardo], 'Listo.', { activo: true }).codigo, 0, 'se le pide una sola vez');
    for (const final of ['Listo: Lorena, el sábado 23.', '¡Con gusto!', 'Sí.'])
      assert.equal(termina([guardo], final).codigo, 0, final);
    assert.equal(termina([dijo, guardo], 'Listo.').codigo, 0, 'en la página se queda la respuesta de verdad');
    assert.equal(termina([dijo, guardo], 'Listo.', { charla: '' }).codigo, 0, 'y en la consola ya la vio');
    assert.equal(termina([guardo], 'Listo.', { charla: '' }).codigo, 2, 'en la consola tampoco se queda en blanco');
  }));

test('una sola ventana: sigue la conversación, empieza otra o se cierra, según lo que diga el tablero', () =>
  conKit(async (raiz) => {
    // Un Claude de mentira: anota qué le dijeron, contesta por el mismo hook que el de verdad y se queda abierto
    const doble = path.join(raiz, 'doble');
    fs.mkdirSync(doble);
    const cli = path.join(doble, 'cli.js');
    fs.writeFileSync(
      cli,
      `const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const dijo = process.argv.slice(2);
fs.appendFileSync(path.join(__dirname, 'dichos.jsonl'), JSON.stringify({ dijo, sigue: process.env.ATAJO_SIGUE || '' }) + '\\n');
if (dijo.includes('no-existe')) process.exit(1);
if (dijo.includes('sin confiar')) { setTimeout(() => process.exit(1), 1700); return; }
spawnSync(process.execPath, [${JSON.stringify(path.join(RAIZ_SCRIPTS, 'cierre.mjs'))}], { input: JSON.stringify({ hook_event_name: 'Stop', session_id: 'sesion-1', cwd: process.cwd(), last_assistant_message: 'Sobre ' + dijo.at(-1) }), env: { ...process.env, CLAUDE_PROJECT_DIR: process.cwd() } });
if (dijo.at(-1) !== 'chao') setInterval(() => {}, 1000);
`,
    );
    if (EN_WINDOWS)
      fs.writeFileSync(path.join(doble, 'claude.cmd'), '@echo off\r\nset "dp0=%~dp0"\r\nnode "%dp0%\\cli.js" %*\r\n');
    else
      fs.writeFileSync(path.join(doble, 'claude'), `#!/bin/sh\nexec "${process.execPath}" "${cli}" "$@"\n`, {
        mode: 0o755,
      });
    const env = { ...process.env };
    const clave = Object.keys(env).find((k) => k.toUpperCase() === 'PATH');
    env[clave] = [doble, env[clave]].join(path.delimiter);
    const dichos = () => {
      try {
        return fs
          .readFileSync(path.join(doble, 'dichos.jsonl'), 'utf8')
          .trim()
          .split('\n')
          .map((l) => JSON.parse(l));
      } catch {
        return [];
      }
    };
    const hasta = async (listo, que) => {
      const t = Date.now();
      while (!listo()) {
        if (Date.now() - t > 15_000) throw new Error(`no llegó: ${que}. ${JSON.stringify(dichos())}`);
        await new Promise((r) => {
          setTimeout(r, 60);
        });
      }
    };
    const contesto = (texto) =>
      hasta(() => {
        const c = leerCharla(raiz);
        return c?.estado === 'lista' && !c.deAntes && dice(c) === `Sobre ${texto}`;
      }, texto);
    const abrir = (mensaje) => {
      fs.mkdirSync(path.join(raiz, '.atajo'), { recursive: true });
      fs.writeFileSync(path.join(raiz, '.atajo', 'mensaje.txt'), mensaje);
      const hijo = spawn(process.execPath, [path.join(RAIZ_SCRIPTS, 'lib', 'hablar.mjs')], {
        cwd: raiz,
        env,
        stdio: 'ignore',
        windowsHide: true,
      });
      return Object.assign(hijo, {
        fin: new Promise((r) => {
          hijo.on('exit', r);
        }),
      });
    };

    let hijo = abrir('hazme una carta');
    try {
      await contesto('hazme una carta');
      assert.deepEqual(await hablar(raiz, '--más corta', { sigue: true }), { abrio: true, aqui: true });
      await contesto('más corta');
      await hablar(raiz, 'otra cosa');
      await contesto('otra cosa');
      assert.deepEqual(dichos(), [
        { dijo: ['hazme una carta'], sigue: '' },
        { dijo: ['--resume', 'sesion-1', 'más corta'], sigue: '1' },
        { dijo: ['otra cosa'], sigue: '' },
      ]);
      terminar(raiz);
      assert.equal(await hijo.fin, 0);
      assert.equal(leerCharla(raiz), null, 'al terminar no queda nada a la vista');
      assert.equal(ventana(raiz), null);

      // Si la persona cierra la ventana, lo último que contestó se queda en la página
      hijo = abrir('chao');
      assert.equal(await hijo.fin, 0);
      assert.deepEqual([leerCharla(raiz).viva, dice(leerCharla(raiz))], [false, 'Sobre chao']);

      // Y si la conversación que iba a seguir ya no está, empieza otra con lo mismo
      fs.writeFileSync(path.join(raiz, '.atajo', 'charla', 'retomar.txt'), 'no-existe');
      hijo = abrir('sigamos');
      await contesto('sigamos');
      assert.deepEqual(
        dichos()
          .slice(-2)
          .map((x) => x.dijo),
        [['--resume', 'no-existe', 'sigamos'], ['sigamos']],
      );
      terminar(raiz);
      assert.equal(await hijo.fin, 0);

      // La primera vez, si dice que no confía en la carpeta, la ventana se cierra sin más y la página lo explica
      hijo = abrir('sin confiar');
      assert.equal(await hijo.fin, 0);
      assert.deepEqual([leerCharla(raiz).estado, leerCharla(raiz).pregunta], ['cerro', 'sin confiar']);
      fs.writeFileSync(path.join(raiz, '.atajo', 'sesion.json'), '{}');
      hijo = abrir('sin confiar');
      assert.equal(await hijo.fin, 1, 'si ya había abierto antes, algo se dañó: la ventana se queda para que se lea');
    } finally {
      hijo.kill();
    }
  }));
