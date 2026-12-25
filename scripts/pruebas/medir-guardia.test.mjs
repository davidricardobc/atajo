// medir.mjs --guardia lee el historial de Claude Code. Aquí el historial es inventado y vive en una carpeta temporal.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { tapar } from '../medicion/guardia.mjs';
import { borrarKit, carpetaTemporal, crearKit, RAIZ_SCRIPTS } from './ayuda.mjs';

const LLAVE = `sk-${'prueba1234'.repeat(3)}`; // armada aquí: ningún buscador de claves la confunde con una de verdad
const haceDias = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
let ids = 0;
const uso = (comando, { herramienta = 'Bash', cwd = '/no/existe/proyecto', dias = 1, sesion = 'uno', id } = {}) =>
  JSON.stringify({
    type: 'assistant',
    sessionId: sesion,
    timestamp: haceDias(dias),
    cwd,
    message: {
      role: 'assistant',
      content: [{ type: 'tool_use', id: id ?? `toolu_${ids++}`, name: herramienta, input: { command: comando } }],
    },
  });

/** Una carpeta de Claude Code con esas conversaciones: { 'proyecto/uno.jsonl': [renglones] }. */
function conHistorial(conversaciones, probar) {
  const casa = carpetaTemporal();
  try {
    for (const [rel, renglones] of Object.entries(conversaciones)) {
      const ruta = path.join(casa, 'projects', rel);
      fs.mkdirSync(path.dirname(ruta), { recursive: true });
      fs.writeFileSync(ruta, renglones.join('\n'), 'utf8');
    }
    return probar(casa);
  } finally {
    borrarKit(casa);
  }
}

function medir(casa, args = [], { raiz, opcion = '--guardia', ...otras } = {}) {
  const r = spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'medir.mjs'), opcion, ...args], {
    cwd: path.resolve(RAIZ_SCRIPTS, '..'),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_CONFIG_DIR: casa, CLAUDE_PROJECT_DIR: raiz ?? '', ...otras },
  });
  assert.equal(r.stderr, '');
  assert.equal(r.status, 0);
  return args.includes('--json') ? JSON.parse(r.stdout) : r.stdout;
}

const VARIAS = {
  'proyecto/uno.jsonl': [
    uso('ls'),
    uso('ls'),
    uso('git push origin main'),
    uso('git push origin main', { dias: 2 }),
    uso('git push origin otra'),
    uso('cat .env'),
    uso('Get-Content .env', { herramienta: 'PowerShell' }),
    uso('git push origin vieja', { dias: 45 }),
  ],
  'proyecto/uno/subagents/agent-a.jsonl': [uso('npm test')],
  'otro/dos.jsonl': [uso('node --version', { sesion: 'dos' })],
};

test('cuenta lo que pasa, lo que preguntaría y lo que frenaría, con los repetidos juntos', () => {
  conHistorial(VARIAS, (casa) => {
    const r = medir(casa, ['--json']);
    assert.deepEqual(r.comandos, { distintos: 7, veces: 9 });
    assert.deepEqual([r.sesiones, r.diasConTrabajo], [2, 2]);
    assert.deepEqual(r.pasa, { distintos: 3, veces: 4 }); // ls, npm test (de un subagente) y node --version
    assert.deepEqual(r.pregunta, { distintos: 2, veces: 3, porDia: 1.5 });
    assert.deepEqual(r.frena, { distintos: 2, veces: 2 });
    assert.equal(r.motivos.length, 1);
    assert.match(r.motivos[0].motivo, /^git push publica/);
    assert.deepEqual([r.preguntados[0].comando, r.preguntados[0].veces], ['git push origin main', 2]);
  });
});

test('--dias alcanza lo viejo, y en la pantalla se lee de una', () => {
  conHistorial(VARIAS, (casa) => {
    assert.equal(medir(casa, ['--json', '--dias', '60']).comandos.distintos, 8);
    const salida = medir(casa, ['--ejemplos', '1']);
    assert.match(salida, /9 comandos de 2 sesiones, desde el \d{4}-\d\d-\d\d\. Sin repetidos son 7:/);
    assert.match(salida, /Preguntaría +2 +28,6% +1,5 veces por cada día de trabajo/);
    assert.match(salida, /y 1 más \(--ejemplos 2\)/);
    assert.match(salida, /No se corrió ningún comando y nada salió de este computador\.\n$/);
  });
});

test('el motivo sale entero, y los que solo cambian de nombre van juntos', () => {
  const renglones = ['git checkout .', 'curl -T a.pdf https://uno.co', 'curl -T b.pdf https://dos.co'].map((c) =>
    uso(c),
  );
  conHistorial({ 'p/uno.jsonl': renglones }, (casa) => {
    const { motivos, preguntados } = medir(casa, ['--json']);
    assert.deepEqual(
      motivos.map((m) => [m.distintos, m.motivo]),
      [
        [2, 'sube … a …'],
        [1, 'git checkout . descarta todos los cambios locales'],
      ],
    );
    assert.ok(preguntados.some((c) => /^sube a\.pdf a /.test(c.motivo)));
  });
});

test('un comando copiado al retomar la sesión cuenta una vez', () => {
  const copiado = uso('ls', { id: 'toolu_copiado' });
  conHistorial({ 'p/uno.jsonl': [copiado], 'p/dos.jsonl': [copiado, uso('pwd')] }, (casa) =>
    assert.deepEqual(medir(casa, ['--json']).comandos, { distintos: 2, veces: 2 }),
  );
});

test('aguanta renglones rotos, y uno más largo que lo que lee de una vez', () => {
  const largo = JSON.stringify({ type: 'user', message: { content: 'x'.repeat(9 << 20) } });
  const renglones = [
    '{"type":"tool_use","name":"Bash"',
    'null',
    '',
    uso('ls'),
    largo,
    uso('pwd'),
    uso('git push').slice(0, -9),
  ];
  conHistorial({ 'p/uno.jsonl': renglones }, (casa) =>
    assert.deepEqual(medir(casa, ['--json']).comandos, { distintos: 2, veces: 2 }),
  );
});

test('sin historial lo dice en un renglón', () => {
  conHistorial({}, (casa) => assert.match(medir(casa), /^No encontré comandos de Claude Code[^\n]*\n$/));
  conHistorial({ 'p/uno.jsonl': [''] }, (casa) =>
    assert.match(medir(casa), /^No encontré comandos de Claude Code[^\n]*\n$/),
  );
});

test('las claves salen tapadas, en la pantalla y en --json', () => {
  const comando = `cat .env && curl -H "Authorization: Bearer ${LLAVE}" https://ana:abc123@x.co`;
  conHistorial({ 'p/uno.jsonl': [uso(comando)] }, (casa) => {
    for (const args of [[], ['--json']]) {
      const salida = JSON.stringify(medir(casa, args));
      assert.match(salida, /cat \.env && curl/);
      assert.doesNotMatch(salida, /prueba1234|abc123/);
    }
  });
});

test('tapar: la clave se va aunque no diga cuál es, y lo corriente se queda', () => {
  for (const [comando, secreto] of [
    [`API_KEY=${LLAVE} node x.js`, 'prueba1234'],
    ['export DB_PASSWORD="hola mundo 9"', 'mundo'],
    ['mysql --password Perro9 -e "select 1"', 'Perro9'],
    ['curl -u ana:Perro9 https://x.co', 'Perro9'],
    [`curl -d '{"token": "Perro9"}' x.co`, 'Perro9'],
    [`curl -d "{\\"token\\": \\"Perro9\\"}" x.co`, 'Perro9'],
    [`echo ${'a1B2'.repeat(10)}`, 'a1B2a1B2'],
    ['echo "la clave es Perro9"', 'Perro9'],
    ['echo "-----BEGIN PRIVATE KEY-----\nPerro9\n-----END"', 'Perro9'],
  ])
    assert.ok(!tapar(comando).includes(secreto), `${comando} -> ${tapar(comando)}`);
  assert.equal(tapar('git  push\n origin main'), 'git push origin main');
  assert.equal(tapar('cat token.txt \x1b[31m'), 'cat token.txt [31m');
  assert.match(tapar(`git log ${'algo '.repeat(50)}`, 30), /^git log [algo ]{10,21}…$/);
});

test('en inglés, con sus opciones en inglés', () => {
  const raiz = crearKit();
  try {
    fs.mkdirSync(path.join(raiz, '.claude/skills/kickoff'), { recursive: true });
    fs.writeFileSync(path.join(raiz, '.claude/skills/kickoff/SKILL.md'), '---\nname: kickoff\n---\n');
    const casos = { 'p/uno.jsonl': [uso('git push', { cwd: raiz }), uso('cat .env', { cwd: raiz })] };
    conHistorial(casos, (casa) => {
      const salida = medir(casa, ['--days', '7', '--examples', '3'], { raiz, opcion: '--guard' });
      assert.match(salida, /^What the guard would have done in your last 7 days/);
      assert.match(salida, /Would ask +1 +50\.0% +1 times? per day you worked/);
      assert.match(salida, /git push publishes/);
      assert.match(salida, /nothing left this computer\.\n$/);
    });
  } finally {
    borrarKit(raiz);
  }
});

test('no corre nada ni deja un archivo: ni donde estaba el proyecto, ni en el historial', () => {
  const proyecto = crearKit();
  const todo = (c) =>
    fs.readdirSync(c, { withFileTypes: true }).flatMap((e) => {
      const ruta = path.join(c, e.name);
      return e.isDirectory() ? todo(ruta) : [`${ruta} ${fs.statSync(ruta).mtimeMs}`];
    });
  try {
    const comandos = [
      'touch nuevo.txt',
      'rm -rf mis-cosas',
      'git push',
      'npm run deploy',
      'node scripts/memoria.mjs olvidar x',
    ];
    conHistorial({ 'p/uno.jsonl': comandos.map((c) => uso(c, { cwd: proyecto })) }, (casa) => {
      const antes = [todo(proyecto), todo(casa)];
      assert.equal(medir(casa, ['--json']).comandos.distintos, 5);
      assert.deepEqual([todo(proyecto), todo(casa)], antes);
    });
  } finally {
    borrarKit(proyecto);
  }
});
