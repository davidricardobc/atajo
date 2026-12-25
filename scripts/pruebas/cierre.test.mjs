import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { crearKit, borrarKit, correr, tocar, marcarSesion, envejecer, trabajo } from './ayuda.mjs';
import { cambiosDespuesDelRetorno, faltaElTexto } from '../cierre.mjs';
import { fechaHoy, terminaEnPregunta } from '../lib/comun.mjs';
import { loUltimo, ultimoRastro } from '../lib/rastro.mjs';

const hace = (minutos) => new Date(Date.now() - minutos * 60_000);
const stop = (extra = {}) => ({ hook_event_name: 'Stop', stop_hook_active: false, ...extra });

test('Stop deja cerrar cuando ahora.md es lo más reciente', () => {
  const raiz = crearKit();
  try {
    marcarSesion(raiz, 60);
    for (const rel of ['mis-cosas/perfil/negocio.md', 'mis-cosas/perfil/prioridades.md', 'CLAUDE.md'])
      tocar(path.join(raiz, rel), hace(30));
    tocar(path.join(raiz, 'mis-cosas', 'bitacora', 'ahora.md'), new Date());
    const r = correr('cierre.mjs', { raiz, entrada: stop({ cwd: raiz }) });
    assert.equal(r.codigo, 0);
    assert.equal(r.error, '');
  } finally {
    borrarKit(raiz);
  }
});

/** Como si hubieran pasado unos minutos desde el último rastro, sin que nadie anotara. */
const haceRato = (raiz, seguidos, minutos = 20) => {
  fs.mkdirSync(path.join(raiz, '.atajo'), { recursive: true });
  fs.writeFileSync(
    path.join(raiz, '.atajo', 'rastro.json'),
    JSON.stringify({ cuando: hace(minutos).getTime(), seguidos }),
  );
};

test('lo que Claude guardó y no anotó queda en el diario solo: nadie espera otra vuelta por eso', () => {
  const raiz = crearKit();
  try {
    envejecer(raiz, 90);
    marcarSesion(raiz, 60);
    tocar(path.join(raiz, 'mis-cosas', 'bitacora', 'ahora.md'), hace(30));
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas', 'conocimiento', 'nota-nueva.md'),
      '# Nota\n\nEscrita en la sesión.\n',
    );
    const r = correr('cierre.mjs', { raiz, entrada: stop() });
    assert.equal(r.codigo, 0, r.error);
    const { dia, lineas } = loUltimo(raiz);
    assert.equal(dia, fechaHoy());
    assert.deepEqual(lineas, ['Se guardó: mis-cosas/conocimiento/nota-nueva.md']);
    assert.equal(correr('cierre.mjs', { raiz, entrada: stop() }).codigo, 0);
    assert.equal(loUltimo(raiz).lineas.length, 1, 'no lo repite si no cambió nada más');
    haceRato(raiz, 1);
    assert.equal(correr('cierre.mjs', { raiz, entrada: stop() }).codigo, 0, 'la segunda tampoco');
    assert.equal(ultimoRastro(raiz).seguidos, 2);
    haceRato(raiz, 2);
    tocar(path.join(raiz, 'mis-cosas', 'bitacora', 'ahora.md'), hace(10));
    assert.equal(
      correr('cierre.mjs', { raiz, entrada: stop() }).codigo,
      0,
      'si Claude anotó hace poco, la cuenta empieza otra vez',
    );
    assert.equal(ultimoRastro(raiz).seguidos, 1);
  } finally {
    borrarKit(raiz);
  }
});

test('Stop exige el punto de retorno con código 2 si ya van tres respuestas con cambios y sin anotar', () => {
  const raiz = crearKit();
  try {
    marcarSesion(raiz, 60);
    tocar(path.join(raiz, 'mis-cosas', 'bitacora', 'ahora.md'), hace(30));
    haceRato(raiz, 2);
    fs.writeFileSync(path.join(raiz, 'CLAUDE.md'), '# Manual\n\nCambió.\n');
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas', 'conocimiento', 'nota-nueva.md'),
      '# Nota\n\nEscrita en la sesión.\n',
    );
    const r = correr('cierre.mjs', { raiz, entrada: stop() });
    assert.equal(r.codigo, 2);
    assert.equal(correr('cierre.mjs', { raiz, entrada: stop() }).codigo, 0, 'lo pide una vez, no en cada respuesta');
    assert.match(
      r.error,
      /anótalo: `node scripts\/anotar\.mjs 'qué pasó'[^`]*`.*Actualiza de una vez el diario, el punto de retorno y la Cola/,
    );
    assert.match(r.error, /CLAUDE\.md/);
    assert.match(r.error, /conocimiento\/nota-nueva\.md/);
    assert.match(r.error, /Hora real: \d{4}-\d{2}-\d{2} \d{2}:\d{2}/, 'el mensaje trae la hora real');
    assert.match(r.error, /anotar\.mjs/, 'pide anotar el diario con el script');
    assert.match(r.error, /vuelve a mostrar la pregunta pendiente/);
  } finally {
    borrarKit(raiz);
  }
});

test('Stop ignora cambios anteriores al inicio de la sesión (sesión nueva sobre un kit viejo)', () => {
  const raiz = crearKit();
  try {
    // Kit viejo: todo de hace un día, CLAUDE.md editado "ayer" por fuera de Claude; la sesión empezó hace 5 minutos.
    envejecer(raiz, 24 * 60);
    tocar(path.join(raiz, 'CLAUDE.md'), hace(12 * 60));
    marcarSesion(raiz, 5);
    const r = correr('cierre.mjs', { raiz, entrada: stop() });
    assert.equal(r.codigo, 0, r.error);
    // Un cambio dentro de la sesión sí cuenta.
    fs.writeFileSync(path.join(raiz, 'CLAUDE.md'), '# Manual\n\nCambió en la sesión.\n');
    haceRato(raiz, 2);
    const r2 = correr('cierre.mjs', { raiz, entrada: stop() });
    assert.equal(r2.codigo, 2);
  } finally {
    borrarKit(raiz);
  }
});

test('Stop no bloquea sin marca de sesión (no hay evidencia de cambios propios)', () => {
  const raiz = crearKit();
  try {
    tocar(path.join(raiz, 'mis-cosas', 'bitacora', 'ahora.md'), hace(30));
    fs.writeFileSync(path.join(raiz, 'CLAUDE.md'), '# Manual\n\nCambió.\n');
    const r = correr('cierre.mjs', { raiz, entrada: stop() });
    assert.equal(r.codigo, 0, r.error);
  } finally {
    borrarKit(raiz);
  }
});

test('Stop no bloquea si el último mensaje termina en pregunta', () => {
  const raiz = crearKit();
  try {
    marcarSesion(raiz, 60);
    tocar(path.join(raiz, 'mis-cosas', 'bitacora', 'ahora.md'), hace(30));
    haceRato(raiz, 2);
    fs.writeFileSync(path.join(raiz, 'CLAUDE.md'), '# Manual\n\nCambió.\n');
    const r = correr('cierre.mjs', {
      raiz,
      entrada: stop({
        last_assistant_message:
          'Pregunta: ¿cuántos pedidos recibes a la semana?\nMi suposición: unos 200.\n\n¿Voy bien?',
      }),
    });
    assert.equal(r.codigo, 0, r.error);
    const r2 = correr('cierre.mjs', { raiz, entrada: stop({ last_assistant_message: 'Listo, actualicé el perfil.' }) });
    assert.equal(r2.codigo, 2);
  } finally {
    borrarKit(raiz);
  }
  assert.equal(terminaEnPregunta('¿Voy bien?'), true);
  assert.equal(terminaEnPregunta('¿Voy bien?**'), true);
  assert.equal(terminaEnPregunta('¿Voy bien? '), true);
  const { sale, ms } = trabajo(() => terminaEnPregunta(`Una tabla${' '.repeat(200_000)}ancha. ¿Sigo?`));
  assert.equal(sale, true);
  assert.ok(ms < 1000, 'miles de espacios no hacen esperar');
  assert.equal(terminaEnPregunta('Listo.'), false);
  assert.equal(terminaEnPregunta(undefined), false);
});

test('Stop no entra en bucle: con stop_hook_active true deja cerrar', () => {
  const raiz = crearKit();
  try {
    marcarSesion(raiz, 60);
    tocar(path.join(raiz, 'mis-cosas', 'bitacora', 'ahora.md'), hace(30));
    fs.writeFileSync(path.join(raiz, 'CLAUDE.md'), '# Manual\n\nCambió otra vez.\n');
    const r = correr('cierre.mjs', { raiz, entrada: { hook_event_name: 'Stop', stop_hook_active: true } });
    assert.equal(r.codigo, 0);
  } finally {
    borrarKit(raiz);
  }
});

test('Stop no molesta en un kit recién instalado (perfil sin llenar)', () => {
  const raiz = crearKit({ perfilLleno: false });
  try {
    marcarSesion(raiz, 60);
    tocar(path.join(raiz, 'mis-cosas', 'bitacora', 'ahora.md'), hace(30));
    fs.writeFileSync(path.join(raiz, 'CLAUDE.md'), '# Manual\n\nCambió.\n');
    const r = correr('cierre.mjs', { raiz, entrada: stop() });
    assert.equal(r.codigo, 0);
  } finally {
    borrarKit(raiz);
  }
});

test('no cuentan: bitácora, perfil, decisiones, entrevistas, clientes, archivo, índice, secretos ni settings.local.json', () => {
  const raiz = crearKit();
  try {
    envejecer(raiz, 30);
    marcarSesion(raiz, 60);
    tocar(path.join(raiz, 'mis-cosas', 'bitacora', 'ahora.md'), hace(10));
    const escribir = (rel, txt = 'cambio\n') => {
      const ruta = path.join(raiz, rel);
      fs.mkdirSync(path.dirname(ruta), { recursive: true });
      fs.writeFileSync(ruta, txt);
    };
    escribir('mis-cosas/bitacora/pendientes.md', '# Pendientes\n\n## Cola\n\n1. Nueva.\n');
    escribir('mis-cosas/conocimiento/indice.md', '# Índice\n');
    escribir('mis-cosas/conocimiento/indice-perfil.md', '# Índice perfil\n');
    escribir('mis-cosas/perfil/negocio.md');
    escribir('mis-cosas/perfil/manual.md');
    escribir('mis-cosas/decisiones/registro.md');
    escribir('mis-cosas/entrevistas/2026-10-06-tema.md');
    escribir('mis-cosas/clientes/x/diagnostico.md');
    escribir('mis-cosas/archivo/viejo.md');
    escribir('.env', 'CLAVE=no-leer\n');
    escribir('.env.local', 'CLAVE=no-leer\n');
    escribir('llave.pem', 'x\n');
    escribir('.claude/settings.local.json', '{}\n');
    escribir('mis-cosas/ajustes.json', '{}\n');
    escribir('.atajo/sesion.json', fs.readFileSync(path.join(raiz, '.atajo', 'sesion.json'), 'utf8'));
    const r = correr('cierre.mjs', { raiz, entrada: stop() });
    assert.equal(r.codigo, 0, r.error);
  } finally {
    borrarKit(raiz);
  }
});

test('los archivos ignorados por git fuera de las carpetas de datos no cuentan; los de datos sí', () => {
  const raiz = crearKit();
  try {
    envejecer(raiz, 30);
    marcarSesion(raiz, 60);
    tocar(path.join(raiz, 'mis-cosas', 'bitacora', 'ahora.md'), hace(10));
    fs.writeFileSync(path.join(raiz, 'salida.log'), 'ruido\n');
    fs.writeFileSync(path.join(raiz, 'mis-cosas', 'conocimiento', 'nota.md'), '# Nota\n');
    const ignorados = new Set(['salida.log', 'mis-cosas/conocimiento/nota.md']);
    const { cambios } = cambiosDespuesDelRetorno(raiz, { inicioSesionMs: Date.now() - 3_600_000, ignorados });
    const rutas = cambios.map((c) => c.ruta);
    assert.ok(!rutas.includes('salida.log'), 'ignorado por git y fuera de datos: no cuenta');
    assert.ok(rutas.includes('mis-cosas/conocimiento/nota.md'), 'ignorado por git pero es dato de la sesión: cuenta');
  } finally {
    borrarKit(raiz);
  }
});

test('funciona en una ruta con espacios', () => {
  const raiz = crearKit({ conEspacio: true });
  try {
    assert.match(raiz, / /);
    marcarSesion(raiz, 60);
    tocar(path.join(raiz, 'mis-cosas', 'bitacora', 'ahora.md'), hace(30));
    haceRato(raiz, 2);
    fs.writeFileSync(path.join(raiz, 'CLAUDE.md'), '# Manual\n\nCambió.\n');
    const r = correr('cierre.mjs', { raiz, entrada: stop({ cwd: raiz }) });
    assert.equal(r.codigo, 2, r.error);
    assert.match(r.error, /CLAUDE\.md/);
  } finally {
    borrarKit(raiz);
  }
});

test('si habla de un mensaje «de arriba» que no está en la respuesta, lo nota', () => {
  const carta = '> Hola, Gail. Nos faltan 5 cajas de verduras para el sábado 9. ¿Las suma al camión?';
  for (const a of [
    'No los he enviado: te dejé listos los dos mensajes de arriba, para que los mandes tú.',
    'Copia el texto que está arriba y mándaselo hoy.',
    "Gail's message is above, ready for you; it hasn't been sent.",
    'The above draft still holds.',
  ])
    assert.equal(faltaElTexto(a), true, a);
  for (const a of [
    `${carta}\n\nEl mensaje de arriba no se ha enviado.`,
    'Le escribí «Hola, Gail. Nos faltan 5 cajas de verduras para el sábado 9». El mensaje de arriba no se ha enviado.',
    'La fila de arriba suma 14 cajas.',
    'Te dejé el mensaje en la carpeta entregas. Arriba de la página está el botón.',
    'The letter is in your deliverables folder. Everything above 80 dollars needs a receipt.',
  ])
    assert.equal(faltaElTexto(a), false, a);
});

test('si anunció la respuesta y no la escribió, se la pide; una vez', () => {
  const raiz = crearKit();
  const cerrar = (dijo, mas = {}) =>
    correr('cierre.mjs', { raiz, entrada: stop({ last_assistant_message: dijo, ...mas }) });
  try {
    for (const a of [
      'Que no se los lleve hoy. Revisé la ley, y aquí está la respuesta.',
      "Don't let him take them. I checked the rules, and here is the answer.",
      'Esto fue lo que encontré:',
    ]) {
      const r = cerrar(a);
      assert.equal(r.codigo, 2, a);
      assert.match(r.error, /anunciaste la respuesta y no la escribiste/);
      assert.equal(cerrar(a, { stop_hook_active: true }).codigo, 0);
    }
    for (const a of [
      'Aquí está la respuesta: son 14 cajas.',
      'Tu cotización quedó en Word y la abrí.',
      'Here is the answer: 14 boxes, and she pays Friday.',
    ])
      assert.equal(cerrar(a).codigo, 0, a);
  } finally {
    borrarKit(raiz);
  }
});

test('PreCompact anota la compactación en el diario del día y no bloquea', () => {
  const raiz = crearKit();
  try {
    const r = correr('cierre.mjs', {
      raiz,
      entrada: { hook_event_name: 'PreCompact', trigger: 'auto', session_id: 'abc123def', cwd: raiz },
    });
    assert.equal(r.codigo, 0);
    const diario = fs.readdirSync(path.join(raiz, 'mis-cosas', 'bitacora', 'diario'));
    assert.equal(diario.length, 1);
    const texto = fs.readFileSync(path.join(raiz, 'mis-cosas', 'bitacora', 'diario', diario[0]), 'utf8');
    assert.match(texto, /^# Diario \d{4}-\d{2}-\d{2}/);
    assert.match(texto, /compactación automática del contexto · sesión abc123/);
  } finally {
    borrarKit(raiz);
  }
});
