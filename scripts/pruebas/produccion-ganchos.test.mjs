// Pruebas de los hooks con una lista firmada para llevar hasta producción: lo que hacen al-escribir.mjs, cierre.mjs y sesion-inicio.mjs
// cuando los llama Claude Code. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { borrarKit, correr, crearKit } from './ayuda.mjs';
import { guardarFirma, leerFirma, proponerFirma } from '../lib/firmas.mjs';

const conKit = (hacer) => {
  const raiz = crearKit({ conEspacio: true });
  try {
    hacer(raiz);
  } finally {
    borrarKit(raiz);
  }
};
const lista = (mas = {}) => ({
  proyecto: 'tienda',
  carpeta: 'C:/tienda',
  rama: 'main',
  remoto: 'origin',
  pruebas: 'npm test',
  desplegar: '',
  volver: '',
  tarda: 5,
  sana: [{ url: 'https://tienda.example/', dice: 'Carrito' }],
  hasta: Date.now() + 3600_000,
  tambien: [],
  equipo: [],
  lista: ['Poner el botón', 'Cambiar el título'].map((que, i) => ({ n: i + 1, que, estado: 'falta', intentos: [] })),
  ...mas,
});
const firmada = (raiz, mas = {}) =>
  guardarFirma(raiz, 'produccion', lista({ sesion: 's1', firmada: Date.now(), palabras: 'firmo', ...mas }));
const gancho = (raiz, programa, datos, entorno = {}) => {
  const r = correr(programa, {
    raiz,
    entrada: JSON.stringify({ session_id: 's1', cwd: raiz, ...datos }),
    entorno: { CLAUDE_CODE_ENTRYPOINT: 'cli', ...entorno },
  });
  return { ...r, json: r.salida.trim().startsWith('{') ? JSON.parse(r.salida) : null };
};
const escribe = (raiz, prompt, entorno) =>
  gancho(raiz, 'al-escribir.mjs', { hook_event_name: 'UserPromptSubmit', prompt }, entorno).json;

test('escribe «firmo»: queda firmado, ella ve qué firmó y Claude arranca', () =>
  conKit((raiz) => {
    assert.doesNotMatch(
      JSON.stringify(escribe(raiz, 'firmo') ?? ''),
      /firm/i,
      'sin nada propuesto, es una palabra cualquiera',
    );
    proponerFirma(raiz, 'produccion', lista(), { sesion: 's1' });
    assert.match(
      escribe(raiz, 'firmo', { CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' }).hookSpecificOutput.additionalContext,
      /no quedó nada firmado: aquí no hay una persona escribiendo/,
    );
    assert.equal(leerFirma(raiz, 'produccion'), null);
    proponerFirma(raiz, 'produccion', lista(), { sesion: 's1' });
    assert.match(
      gancho(raiz, 'al-escribir.mjs', {
        hook_event_name: 'UserPromptSubmit',
        prompt: 'firmo',
        permission_mode: 'default',
      }).json.systemMessage,
      /Shift\+Tab hasta que abajo diga «auto mode»\.$/,
      'si está en un modo que pregunta a cada paso, se lo dice',
    );
    proponerFirma(raiz, 'produccion', lista(), { sesion: 's1' });
    const r = escribe(raiz, 'Firmo.');
    assert.match(
      r.systemMessage,
      /^Firmado\. HASTA PRODUCCIÓN: tienda\n1\. Poner el botón\n2\. Cambiar el título\n[^]*Para detenerlo, escribe «para»\.$/,
    );
    assert.doesNotMatch(r.systemMessage, /Escribe «firmo»/);
    assert.match(
      r.hookSpecificOutput.additionalContext,
      /^Firmó la lista de tienda\. Arranca ya con el 1 .*produccion\.mjs empezar 1/,
    );
    assert.equal(leerFirma(raiz, 'produccion').palabras, 'Firmo.');
    proponerFirma(raiz, 'equipo', { canales: [{ donde: 'Slack', canal: 'dev' }] }, { sesion: 's1' });
    assert.match(
      escribe(raiz, 'sí, firmo').systemMessage,
      /^Firmado\. EQUIPO: #dev en Slack\n[^]*ya no le escribas al equipo»\.$/,
    );
  }));

test('al terminar una respuesta sigue con lo que falta, y «para» lo detiene', () =>
  conKit((raiz) => {
    firmada(raiz);
    const termina = (mas = {}) =>
      gancho(raiz, 'cierre.mjs', {
        hook_event_name: 'Stop',
        last_assistant_message: 'El cambio del botón ya está listo y probado, y lo dejé en su rama.',
        ...mas,
      });
    assert.equal(
      termina({ background_tasks: [{ id: 'a1', type: 'subagent', status: 'running', agent_type: 'guardian' }] }).codigo,
      0,
      'el guardián está trabajando: se espera',
    );
    for (const stop_hook_active of [false, true]) {
      const r = termina({ stop_hook_active });
      assert.equal(r.codigo, 2, 'aunque ya venga de otro empujón');
      assert.match(r.error, /faltan 2 de lo que firmó\. Sigue con el 1/);
    }
    assert.equal(termina({ session_id: 'otra' }).codigo, 0, 'otra conversación no tiene que ver');
    assert.match(escribe(raiz, 'para').hookSpecificOutput.additionalContext, /quedó en pausa/);
    assert.equal(termina().codigo, 0);
    assert.match(escribe(raiz, 'sigue').hookSpecificOutput.additionalContext, /ya no está en pausa/);
    assert.equal(termina().codigo, 2);
  }));

const conAvisos = (raiz, mas = {}) =>
  firmada(raiz, {
    lista: [
      {
        n: 1,
        que: 'Poner el cupón',
        estado: 'arriba',
        intentos: [],
        revisado: { pasa: true, avisos: ['el cupón no se vence: sigue sirviendo hasta que alguien lo quite'] },
      },
      { n: 2, que: 'Arreglar los teléfonos', estado: 'arriba', intentos: [], revisado: { pasa: true, avisos: [] } },
    ],
    ...mas,
  });
const TERMINO = 'Quedaron los dos en producción y la página está bien. El cupón ya se puede usar en la caja.';

test('lo que avisó el revisor le llega a la persona aunque Claude no se lo cuente, y una sola vez', () =>
  conKit((raiz) => {
    const termina = (last_assistant_message, mas, entorno) =>
      gancho(raiz, 'cierre.mjs', { hook_event_name: 'Stop', last_assistant_message, ...mas }, entorno);
    conAvisos(raiz);
    assert.equal(termina(TERMINO, { session_id: 'otra' }).codigo, 0, 'otra conversación no tiene que ver');
    const r = termina(TERMINO, { stop_hook_active: true });
    assert.equal(r.codigo, 2, 'aunque venga de otro empujón');
    assert.match(r.error, /en tu respuesta no está[^]*\n- Poner el cupón: el cupón no se vence/);
    assert.equal(termina('Listo.', { stop_hook_active: true }).codigo, 0, 'se pide una vez');

    conAvisos(raiz);
    const lo = `${TERMINO} Ojo: ese cupón no se vence, sigue sirviendo hasta que alguien lo quite.`;
    assert.equal(termina(lo).codigo, 0, 'ya se lo contó');
    assert.equal(termina(TERMINO).codigo, 0, 'y queda apuntado');

    conAvisos(raiz, {
      lista: [
        { n: 1, que: 'Poner el cupón', estado: 'arriba', intentos: [], revisado: { avisos: ['no se vence'] } },
        { n: 2, que: 'Arreglar los teléfonos', estado: 'falta', intentos: [] },
      ],
    });
    assert.match(termina(TERMINO).error, /Sigue con el 2/, 'mientras la lista sigue, no');
    assert.doesNotMatch(termina(TERMINO).error, /no se vence/);
  }));

test('en su página, lo que avisó el revisor va dentro de la respuesta', () =>
  conKit((raiz) => {
    conAvisos(raiz);
    const r = gancho(
      raiz,
      'cierre.mjs',
      { hook_event_name: 'Stop', last_assistant_message: TERMINO },
      { ATAJO_CHARLA: 'c1' },
    );
    assert.equal(r.codigo, 0, 'sin otra vuelta');
    const { texto, estado } = JSON.parse(
      fs.readFileSync(path.join(raiz, '.atajo', 'charla', 'respuesta.json'), 'utf8'),
    );
    assert.match(
      texto,
      /en la caja\.\n\nEl revisor aprobó los cambios y avisó esto:\n- Poner el cupón: el cupón no se/,
    );
    assert.equal(estado, 'lista');
  }));

test('si pregunta cómo va desde su página, le contesta y la lista sigue', () =>
  conKit((raiz) => {
    const conversacion = path.join(raiz, 'conversacion.jsonl');
    const dijo = 'Van cero de dos. El botón está en revisión y sale en unos minutos; después sigue el título.';
    const command = "node scripts/anotar.mjs 'Preguntó cómo va' --ya-conteste";
    const parte = (c) => JSON.stringify({ type: 'assistant', message: { id: 'm1', content: [c] } });
    fs.writeFileSync(
      conversacion,
      [
        JSON.stringify({ type: 'user', message: { content: '¿cómo va?' } }),
        parte({ type: 'text', text: dijo }),
        parte({ type: 'tool_use', id: 't1', name: 'Bash', input: { command } }),
      ].join('\n'),
    );
    const guarda = () => {
      const r = gancho(
        raiz,
        'cierre.mjs',
        {
          hook_event_name: 'PostToolUse',
          tool_name: 'Bash',
          tool_input: { command },
          tool_response: { stdout: 'Quedó guardado y ya le contestaste: aquí termina.' },
          tool_use_id: 't1',
          transcript_path: conversacion,
        },
        { ATAJO_CHARLA: 'c1' },
      );
      const pagina = JSON.parse(fs.readFileSync(path.join(raiz, '.atajo', 'charla', 'respuesta.json'), 'utf8'));
      return { json: r.json, pagina };
    };
    firmada(raiz);
    const { json, pagina } = guarda();
    assert.equal(json.continue, undefined, 'el turno no termina a mitad de la lista');
    assert.match(json.hookSpecificOutput.additionalContext, /ya la tiene en pantalla.* Sigue con la lista que firmó/);
    assert.deepEqual([pagina.texto, pagina.estado], [dijo, 'sigue'], 'y ella ya la lee');
    firmada(raiz, { pausa: Date.now() });
    assert.equal(guarda().json.continue, false, 'en pausa, sí termina ahí');
  }));

test('un permiso que nadie contesta se niega; sin una lista firmada, no se mete', () =>
  conKit((raiz) => {
    const pide = () =>
      gancho(
        raiz,
        'cierre.mjs',
        { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'npm install express' } },
        { ATAJO_PRODUCCION_RAPIDO: '1' },
      );
    assert.equal(pide().salida, '');
    firmada(raiz);
    const { decision } = pide().json.hookSpecificOutput;
    assert.equal(decision.behavior, 'deny');
    assert.match(decision.message, /quedó apuntado para cuando vuelva/);
    assert.equal(leerFirma(raiz, 'produccion').pidio[0].que, 'npm install express');
  }));

test('al guardián que no da su veredicto se le pide, una vez', () =>
  conKit((raiz) => {
    firmada(raiz, {
      lista: [
        { n: 1, que: 'Poner el botón', estado: 'falta', intentos: [], commit: 'a1b2c3d4e5', hoja: 'cambio-1.md' },
      ],
    });
    const termina = (last_assistant_message, mas = {}) =>
      gancho(raiz, 'cierre.mjs', {
        hook_event_name: 'SubagentStop',
        agent_type: 'guardian',
        last_assistant_message,
        ...mas,
      });
    const r = termina('Todo bien.');
    assert.equal(r.codigo, 2);
    assert.match(r.error, /Falta tu veredicto/);
    assert.match(termina('VEREDICTO a1b2c3d: pasa').error, /sin abrir la hoja/);
    assert.equal(termina('Todo bien.', { stop_hook_active: true }).codigo, 0);
    assert.equal(termina('Todo bien.', { agent_type: 'revisor' }).codigo, 0);
  }));

test('al abrir otra conversación, o al resumirse una larga, cuenta cómo va', () =>
  conKit((raiz) => {
    const abre = (mas = {}) =>
      gancho(raiz, 'sesion-inicio.mjs', { hook_event_name: 'SessionStart', source: 'startup', ...mas }).json
        .hookSpecificOutput.additionalContext;
    assert.doesNotMatch(abre(), /hasta producción/);
    firmada(raiz);
    assert.match(
      abre({ source: 'compact' }),
      /## Lo que firmó para llevar hasta producción\ntienda: 0 de 2 en producción\. Firmada hasta .*\n1\. Poner el botón · falta\n2\. Cambiar el título · falta\nSigue con el 1 sin preguntarle\./,
    );
    assert.match(abre({ session_id: 'otra' }), /La llevaba otra conversación\. Dile cómo va/);
  }));
