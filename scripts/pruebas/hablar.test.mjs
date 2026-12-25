// Pruebas de scripts/lib/hablar.mjs: lo que la persona escribe en el tablero llega a una conversación nueva tal cual, una sola
// vez y sin que nada de eso se ejecute. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { copiarCarpeta } from '../lib/comun.mjs';
import { crearKit, borrarKit, RAIZ_SCRIPTS } from './ayuda.mjs';
import { abrirVentana, cerrarVentana } from '../lib/charla.mjs';
import {
  borrarLoHablado,
  claudeConCuenta,
  claudeSinEstrenar,
  dondeClaude,
  hablar,
  limpiarMensaje,
  queQuepa,
  recoger,
} from '../lib/hablar.mjs';

const KIT = path.resolve(RAIZ_SCRIPTS, '..');
const EN_WINDOWS = process.platform === 'win32';
const MALO =
  'Cotízale a «Ana & Luis» | del > salio.txt %PATH% !x! ^ $(touch salio.txt) `touch salio.txt` "con comillas" \'y estas\'\ny una segunda línea; exit';
const poner = (raiz, rel, t, modo) => {
  const r = path.join(raiz, rel);
  fs.mkdirSync(path.dirname(r), { recursive: true });
  fs.writeFileSync(r, t, { mode: modo });
  return r;
};
const buzon = (raiz) => path.join(raiz, '.atajo', 'mensaje.txt');

test('el mensaje queda limpio: sin caracteres de control y sin guion al principio', () => {
  assert.equal(limpiarMensaje('  hola\r\nchao\u0000\u001b[31m '), 'hola\nchao  [31m');
  assert.equal(limpiarMensaje('--dangerously-skip-permissions'), 'dangerously-skip-permissions');
  assert.equal(limpiarMensaje('- — comprar pan'), 'comprar pan');
  assert.equal(
    limpiarMensaje('Ana\t300\nLuis\t200'),
    'Ana\t300\nLuis\t200',
    'lo que se pega de Excel conserva sus columnas',
  );
  assert.equal(limpiarMensaje(null), '');
});

test('algo muy largo no se corta: le llega entero en un archivo, con el principio y el final a la vista', () => {
  const raiz = crearKit();
  try {
    assert.equal(queQuepa(raiz, 'corto'), 'corto');
    assert.ok(!fs.existsSync(path.join(raiz, '.atajo/pegado')));
    const texto = `Resúmeme esto: ${'palabra '.repeat(7000)}¿Qué le contesto a Ana?`;
    const mensaje = queQuepa(raiz, texto);
    assert.match(
      mensaje,
      /^Esto es largo \(56\.038 letras\)[\s\S]*Resúmeme esto: palabra[\s\S]*¿Qué le contesto a Ana\?$/,
    );
    assert.ok(mensaje.length < 4000);
    assert.equal(fs.readFileSync(path.join(raiz, /\.atajo\/pegado\/\d+\.txt/.exec(mensaje)[0]), 'utf8'), `${texto}\n`);
    for (let k = 0; k < 12; k++) queQuepa(raiz, texto, new Date(Date.now() + 1000 * k));
    assert.equal(fs.readdirSync(path.join(raiz, '.atajo/pegado')).length, 10, 'los viejos se van');
  } finally {
    borrarKit(raiz);
  }
});

test('borrar lo hablado: lo de Atajo y lo que guarda Claude Code, con su propia orden; lo demás se queda', async () => {
  const raiz = crearKit();
  try {
    const falso = poner(
      raiz,
      'aparte/claude.mjs',
      `import fs from 'node:fs';
const orden = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(path.join(raiz, 'aparte/dijo.txt'))}, JSON.stringify({ orden, donde: process.cwd(), fijo: orden.includes(${JSON.stringify(raiz)}) }) + '\\n');
const como = fs.readFileSync(${JSON.stringify(path.join(raiz, 'aparte/como.txt'))}, 'utf8');
if (como === 'nada') { console.log('No Claude Code project data found for x under y.'); process.exit(1); }
if (como === 'falla' || (como === 'viejo' && orden[0] === 'purge')) { console.error("error: unknown option '--yes'"); process.exit(1); }
`,
    );
    const hablado = () => {
      poner(raiz, 'mis-cosas/bitacora/charlas/2027-01.md', '# Enero\n');
      poner(raiz, 'mis-cosas/bitacora/ahora.md', 'Sigue\n');
      poner(raiz, '.atajo/pegado/1.txt', 'largo');
      poner(raiz, '.atajo/sesion.json', '{}');
      poner(raiz, '.atajo/charla/respuesta.json', '{}');
    };
    const queda = () =>
      [
        'mis-cosas/bitacora/charlas',
        '.atajo/pegado',
        '.atajo/sesion.json',
        '.atajo/charla/respuesta.json',
        'mis-cosas/bitacora/ahora.md',
      ].filter((x) => fs.existsSync(path.join(raiz, x)));
    const pidio = () => {
      const f = path.join(raiz, 'aparte/dijo.txt');
      const l = fs
        .readFileSync(f, 'utf8')
        .trim()
        .split('\n')
        .map((x) => JSON.parse(x));
      fs.rmSync(f);
      return l;
    };
    for (const [como, ordenes] of [
      ['nuevo', [['purge', raiz, '--yes']]],
      [
        'viejo',
        [
          ['purge', raiz, '--yes'],
          ['project', 'purge', raiz, '--yes'],
        ],
      ],
      ['nada', [['purge', raiz, '--yes']]],
    ]) {
      hablado();
      poner(raiz, 'aparte/como.txt', como);
      assert.equal(await borrarLoHablado(raiz, [process.execPath, falso]), true);
      assert.deepEqual(
        pidio().map((x) => x.orden),
        ordenes,
        como,
      );
      assert.deepEqual(queda(), ['mis-cosas/bitacora/ahora.md'], `${como}: las notas se quedan`);
    }
    // Si Claude Code no puede, no se borra a medias; y con una conversación abierta, primero se termina
    hablado();
    poner(raiz, 'aparte/como.txt', 'falla');
    await assert.rejects(borrarLoHablado(raiz, [process.execPath, falso]), { codigo: 400, message: /no pudo borrar/ });
    pidio();
    abrirVentana(raiz, { charla: 'x', pregunta: 'hola' });
    await assert.rejects(borrarLoHablado(raiz, [process.execPath, falso]), { codigo: 400, message: /oprime Terminar/ });
    cerrarVentana(raiz);
    await assert.rejects(borrarLoHablado(raiz, null), { codigo: 400, message: /no encuentro Claude Code/ });
    assert.equal(queda().length, 5);
    assert.ok(!fs.existsSync(path.join(raiz, 'aparte/dijo.txt')), 'no se le pidió nada más');
  } finally {
    borrarKit(raiz);
  }
});

test('se recoge una sola vez, y el que ya pasó de tres minutos no se manda', async () => {
  const raiz = crearKit();
  try {
    assert.equal(recoger(raiz), '');
    poner(raiz, '.atajo/mensaje.txt', 'hazme una cotización');
    assert.equal(recoger(raiz), 'hazme una cotización');
    assert.equal(recoger(raiz), '', 'ya se usó');
    poner(raiz, '.atajo/mensaje.txt', 'de hace rato');
    assert.equal(recoger(raiz, Date.now() + 4 * 60_000), '');
    assert.ok(!fs.existsSync(buzon(raiz)), 'el viejo no queda esperando');
    await assert.rejects(hablar(raiz, '   '), /escribe primero/);
  } finally {
    borrarKit(raiz);
  }
});

test('encuentra Claude Code instalado de las dos formas, y sin él lo dice', () => {
  const raiz = crearKit();
  try {
    assert.equal(dondeClaude([path.join(raiz, 'nada')]), null);
    const js = poner(raiz, 'npm/node_modules/@anthropic-ai/claude-code/cli.js', '');
    poner(
      raiz,
      'npm/claude.cmd',
      '@ECHO off\r\nIF EXIST "%dp0%\\node.exe" (\r\n  SET "_prog=%dp0%\\node.exe"\r\n)\r\n"%_prog%"  "%dp0%\\node_modules\\@anthropic-ai\\claude-code\\cli.js" %*\r\n',
    );
    if (EN_WINDOWS) assert.deepEqual(dondeClaude(['', path.join(raiz, 'npm')]), [process.execPath, js]);
    const exe = poner(raiz, 'propio/claude.exe', '');
    assert.deepEqual(dondeClaude([path.join(raiz, 'propio'), path.join(raiz, 'npm')]), [exe]);
  } finally {
    borrarKit(raiz);
  }
});

/** Un Claude de mentira que anota qué le dijeron, y el programa que abre Atajo, corriendo como desde el ícono. */
function abrir(raiz, extra = {}) {
  const guion = EN_WINDOWS ? 'Atajo.cmd' : 'scripts/iniciar.sh';
  if (!fs.existsSync(path.join(raiz, 'scripts')))
    copiarCarpeta(path.join(KIT, 'scripts'), path.join(raiz, 'scripts'), {
      salvo: (de) => /(?:pruebas|medicion|vendor)$/.test(de),
    });
  poner(
    raiz,
    guion,
    fs.readFileSync(path.join(KIT, guion), 'utf8').replace(/\r?\n/g, EN_WINDOWS ? '\r\n' : '\n'),
    0o755,
  );
  const cli = poner(
    raiz,
    'doble/cli.js',
    "require('fs').writeFileSync(require('path').join(__dirname, 'dicho.json'), JSON.stringify({ donde: process.cwd(), dijo: process.argv.slice(2) }));\n",
  );
  if (EN_WINDOWS) poner(raiz, 'doble/claude.cmd', '@echo off\r\nset "dp0=%~dp0"\r\nnode "%dp0%\\cli.js" %*\r\n');
  else poner(raiz, 'doble/claude', `#!/bin/sh\nexec "${process.execPath}" "${cli}" "$@"\n`, 0o755);
  const env = { ...process.env, ATAJO_ABRIR_SIMULAR: '1', ...extra };
  const clave = Object.keys(env).find((k) => k.toUpperCase() === 'PATH');
  env[clave] = [path.join(raiz, 'doble'), path.dirname(process.execPath), env[clave]].join(path.delimiter);
  const r = EN_WINDOWS
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', `""${path.join(raiz, guion)}""`], {
        cwd: path.dirname(raiz),
        env,
        input: '',
        windowsVerbatimArguments: true,
        windowsHide: true,
        encoding: 'utf8',
      })
    : spawnSync('/bin/sh', [path.join(raiz, guion)], { cwd: path.dirname(raiz), env, input: '', encoding: 'utf8' });
  let dicho = null;
  try {
    dicho = JSON.parse(fs.readFileSync(path.join(raiz, 'doble', 'dicho.json'), 'utf8'));
  } catch {
    /* no se abrió la conversación */
  }
  fs.rmSync(path.join(raiz, 'doble', 'dicho.json'), { force: true });
  return { salida: `${r.stdout}${r.stderr}`, dijo: dicho && dicho.dijo };
}
const conEspacio = (hacer, opciones) => {
  const raiz = fs.realpathSync(crearKit({ conEspacio: true, ...opciones }));
  try {
    hacer(raiz);
  } finally {
    borrarKit(raiz);
  }
};

test('el programa que abre Atajo entrega el mensaje letra por letra, sin ejecutar nada de lo que dice', () =>
  conEspacio((raiz) => {
    poner(raiz, '.atajo/mensaje.txt', MALO);
    const claude = { CLAUDE_CONFIG_DIR: path.join(raiz, 'claude') };
    poner(raiz, 'claude/.claude.json', '{"hasCompletedOnboarding":true}');
    const r = abrir(raiz, claude);
    assert.deepEqual(r.dijo, [MALO], r.salida);
    assert.match(
      r.salida,
      /pregunta en inglés si los programas de esta carpeta son de confianza\.[\s\S]*la marca en «Yes»\. {3}2\. Enter\.\s+Sale una sola vez\./,
      'la primera vez explica la ventana en inglés que sigue',
    );
    poner(raiz, '.atajo/sesion.json', '{}');
    poner(raiz, '.atajo/mensaje.txt', 'otra cosa');
    assert.doesNotMatch(abrir(raiz, claude).salida, /de confianza|cuatro pantallas/, 'después ya no');
    poner(raiz, '.atajo/mensaje.txt', 'Piénsalo bien: ¿acepto?');
    assert.deepEqual(
      abrir(raiz, claude).dijo,
      ['--effort', 'high', 'Piénsalo bien: ¿acepto?'],
      'ese mensaje va con más',
    );
    assert.deepEqual(
      fs.readdirSync(raiz).filter((f) => /salio/.test(f)),
      [],
      'nada se ejecutó',
    );
    assert.ok(!fs.existsSync(buzon(raiz)));
  }));

test('si Claude Code es nuevo en este computador, se dicen sus cuatro pantallas; si ya se usaba, solo la de la carpeta', () =>
  conEspacio((raiz) => {
    const casa = path.join(raiz, 'claude');
    assert.equal(claudeSinEstrenar(casa), true, 'nunca se ha abierto');
    for (const [dice, nuevo] of [
      ['{}', true],
      ['{"hasCompletedOnboarding":true}', false],
      ['{"a medio', false],
    ]) {
      poner(raiz, 'claude/.claude.json', dice);
      assert.equal(claudeSinEstrenar(casa), nuevo, dice);
    }
    for (const [ingles, dice] of [
      [
        false,
        /son cuatro pantallas[\s\S]*A todo, Enter\. En la última, «Trust this folder\?», flecha hacia abajo hasta «Yes», y Enter\./,
      ],
      [
        true,
        /four screens[\s\S]*Press Enter on each one\. On the last, "Trust this folder\?", arrow down to "Yes", then Enter\./,
      ],
    ]) {
      fs.rmSync(path.join(raiz, 'claude', '.claude.json'), { force: true });
      if (ingles) poner(raiz, '.claude/skills/kickoff/SKILL.md', '# kickoff\n');
      poner(raiz, '.atajo/mensaje.txt', 'hola');
      const r = abrir(raiz, { CLAUDE_CONFIG_DIR: casa });
      assert.match(r.salida, dice);
      assert.doesNotMatch(r.salida, /los programas de esta carpeta|the programs in this folder/);
    }
    // quien ya entró a su cuenta con la ventana de instalar tiene una pantalla menos
    assert.equal(claudeConCuenta(casa), false);
    poner(raiz, 'claude/.claude.json', '{"oauthAccount":{}}');
    assert.equal(claudeConCuenta(casa), true);
    poner(raiz, '.atajo/mensaje.txt', 'hola');
    const r = abrir(raiz, { CLAUDE_CONFIG_DIR: casa });
    assert.match(r.salida, /three screens\.[\s\S]*Only this once\./);
    assert.doesNotMatch(r.salida, /browser/);
  }));

test('a quien apenas empieza también le llega lo que escribió; sin mensaje, empieza en la página o, si la prefiere, en la conversación', () =>
  conEspacio(
    (raiz) => {
      poner(raiz, '.atajo/mensaje.txt', 'hazme una carta');
      assert.deepEqual(abrir(raiz).dijo, ['hazme una carta']);
      const uno = abrir(raiz);
      assert.match(uno.salida, /Abriendo tu tablero/);
      assert.equal(uno.dijo, null, 'el primer día también es en la página');
      poner(raiz, 'mis-cosas/ajustes.json', '{ "abrir": "conversacion" }');
      assert.deepEqual(abrir(raiz).dijo, ['empecemos'], 'Atajo habla primero');
    },
    { perfilLleno: false },
  ));

test('sin mensaje se abre el tablero, y la conversación para quien la prefiera', () =>
  conEspacio((raiz) => {
    const uno = abrir(raiz);
    assert.match(uno.salida, /Abriendo tu tablero/);
    assert.match(uno.salida, /Abriría: http:\/\/127\.0\.0\.1:8780\//);
    assert.equal(uno.dijo, null);
    poner(raiz, 'mis-cosas/ajustes.json', '{ "abrir": "conversacion" }');
    assert.deepEqual(abrir(raiz).dijo, []);
  }));
