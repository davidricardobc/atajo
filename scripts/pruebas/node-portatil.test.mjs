// Pruebas del Node que baja Atajo cuando el computador no lo tiene (scripts/node-portatil.ps1 y .sh). No salen a internet:
// el paquete se arma aquí y se toma de una carpeta. Correr con: node --test "scripts/pruebas/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { borrarKit, carpetaTemporal, RAIZ_SCRIPTS } from './ayuda.mjs';
import { escribirZip } from '../lib/zip.mjs';

const enWindows = process.platform === 'win32';
const EXE = enWindows ? '.atajo/node/node.exe' : '.atajo/node/bin/node';
const chip = process.arch === 'arm64' ? 'arm64' : 'x64';
const sistema = enWindows ? 'win' : process.platform;
const huella = (ruta) => createHash('sha256').update(fs.readFileSync(ruta)).digest('hex');

/** Un kit con el guion, y al lado el paquete que «bajaría»: el Node con que corren las pruebas en Windows, uno de mentira en los demás. */
function preparar() {
  const raiz = path.join(carpetaTemporal(), 'mi atajo');
  const de = path.join(path.dirname(raiz), 'de');
  for (const c of [path.join(raiz, 'scripts'), path.join(raiz, '.claude'), de]) fs.mkdirSync(c, { recursive: true });
  for (const f of [
    'node-portatil.ps1',
    'node-portatil.sh',
    'lib/prender.mjs',
    'lib/comun.mjs',
    'lib/idiomas.mjs',
    'lib/fechas.mjs',
    'lib/lugares.mjs',
  ]) {
    fs.mkdirSync(path.dirname(path.join(raiz, 'scripts', f)), { recursive: true });
    fs.copyFileSync(path.join(RAIZ_SCRIPTS, f), path.join(raiz, 'scripts', f));
  }
  fs.mkdirSync(path.join(raiz, 'plantillas'));
  fs.copyFileSync(path.join(RAIZ_SCRIPTS, '../plantillas/sin-node.json'), path.join(raiz, 'plantillas/sin-node.json'));
  const version = enWindows ? process.version : 'v24.24.0';
  const nombre = `node-${version}-${sistema}-${chip}`;
  const paquete = path.join(de, `${nombre}.${enWindows ? 'zip' : 'tar.gz'}`);
  if (enWindows)
    escribirZip(paquete, [
      { nombre: `${nombre}/node.exe`, ruta: process.execPath },
      { nombre: `${nombre}/LICENSE`, datos: 'MIT' },
      { nombre: `${nombre}/node_modules/npm/LICENSE`, datos: 'otra' },
      { nombre: `${nombre}/npm.cmd`, datos: 'x' },
    ]);
  else {
    fs.mkdirSync(path.join(de, nombre, 'bin'), { recursive: true });
    fs.writeFileSync(
      path.join(de, nombre, 'bin', 'node'),
      `#!/bin/sh\n[ "$1" = --version ] || exec '${process.execPath}' "$@"\necho ${version}\n`,
      { mode: 0o755 },
    );
    for (const f of ['LICENSE', 'README.md']) fs.writeFileSync(path.join(de, nombre, f), 'x');
    assert.equal(spawnSync('tar', ['-czf', paquete, '-C', de, nombre]).status, 0);
  }
  fs.writeFileSync(
    path.join(raiz, 'scripts', 'node-portatil.txt'),
    `# prueba\n${huella(paquete)}  ${path.basename(paquete)}\n`,
  );
  return { raiz, de, paquete, tiene: (rel) => fs.existsSync(path.join(raiz, rel)) };
}

/** Corre el guion en un computador donde no hay Node (o donde sí, con `conNode`). Nunca toca la ruta de quien corre las pruebas. */
function correr({ raiz, de }, argumentos = [], { conNode = false, mas = {} } = {}) {
  const sinNode = path.join(path.dirname(raiz), 'programas');
  const env = {
    ...process.env,
    ATAJO_NODE_DE: de,
    ATAJO_SIN_RUTA: '1',
    ATAJO_IDIOMA: '',
    HOME: path.dirname(raiz),
    ...mas,
  };
  if (enWindows) {
    for (const k of Object.keys(env)) if (k.toLowerCase() === 'path') delete env[k];
    env.Path = [
      `${process.env.SystemRoot}\\System32`,
      `${process.env.SystemRoot}\\System32\\WindowsPowerShell\\v1.0`,
      ...(conNode ? [path.dirname(process.execPath)] : []),
    ].join(';');
  } else {
    fs.mkdirSync(sinNode, { recursive: true });
    for (const p of [
      'sh',
      'dirname',
      'uname',
      'sysctl',
      'grep',
      'head',
      'tr',
      'mkdir',
      'rm',
      'cp',
      'mv',
      'ln',
      'cat',
      'shasum',
      'sha256sum',
      'perl',
      'tar',
      'gzip',
      'env',
    ]) {
      const donde = ['/bin', '/usr/bin', '/sbin', '/usr/sbin']
        .map((d) => path.join(d, p))
        .find((x) => fs.existsSync(x));
      if (donde && !fs.existsSync(path.join(sinNode, p))) fs.symlinkSync(donde, path.join(sinNode, p));
    }
    env.PATH = [sinNode, ...(conNode ? [path.dirname(process.execPath)] : [])].join(':');
  }
  const [programa, args] = enWindows
    ? [
        'powershell.exe',
        [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          path.join(raiz, 'scripts', 'node-portatil.ps1'),
          ...argumentos.map((a) => ({ '--si': '-Si', '--sin-ruta': '-SinRuta' })[a]),
        ],
      ]
    : ['/bin/sh', [path.join(raiz, 'scripts', 'node-portatil.sh'), ...argumentos]];
  const r = spawnSync(programa, args, {
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    detached: !enWindows,
  });
  return { codigo: r.status, dice: `${r.stdout}${r.stderr}` };
}

test('sin Node, queda uno dentro de la carpeta de Atajo: solo el programa y su licencia', () => {
  const kit = preparar();
  try {
    fs.writeFileSync(path.join(kit.raiz, '.claude/settings.local.json'), '{\n  "disableAllHooks": true\n}\n');
    const r = correr(kit, ['--si']);
    assert.equal(r.codigo, 0, r.dice);
    assert.match(r.dice, /\[ok\] Node/);
    assert.match(spawnSync(path.join(kit.raiz, EXE), ['--version'], { encoding: 'utf8' }).stdout, /^v\d+/);
    const adentro = fs.readdirSync(path.join(kit.raiz, '.atajo/node')).sort();
    assert.deepEqual(adentro, enWindows ? ['LICENSE', 'node.exe'] : ['LICENSE', 'bin']);
    assert.equal(kit.tiene('.atajo/node-bajando'), false, 'no deja nada a medias');
    assert.equal(kit.tiene('.claude/settings.local.json'), false, 'lo automático vuelve a quedar prendido');
    const otra = correr({ ...kit, de: 'no-existe' }, ['--si']);
    assert.equal(otra.codigo, 0, 'la segunda vez no baja nada');
  } finally {
    borrarKit(path.dirname(kit.raiz));
  }
});

test('si lo que baja no es el original, no se usa y no queda nada', () => {
  const kit = preparar();
  try {
    fs.appendFileSync(kit.paquete, 'algo de más');
    const r = correr(kit, ['--si']);
    assert.equal(r.codigo, 1);
    assert.match(r.dice, /no es el Node original/);
    assert.equal(kit.tiene('.atajo/node'), false);
    assert.equal(kit.tiene('.atajo/node-bajando'), false);
    fs.rmSync(kit.paquete);
    const sinRed = correr(kit, ['--si']);
    assert.equal(sinRed.codigo, 1);
    assert.match(sinRed.dice, /No pude bajar Node/);
    assert.equal(kit.tiene('.claude/settings.local.json'), true, 'sin Node, lo automático queda apagado');
    assert.match(correr(kit, ['--si'], { mas: { ATAJO_IDIOMA: 'en' } }).dice, /I could not download Node/);
  } finally {
    borrarKit(path.dirname(kit.raiz));
  }
});

test('sin nadie que responda no baja nada, y con un Node que sirve solo vuelve a prender lo automático', () => {
  const kit = preparar();
  try {
    assert.equal(correr(kit).codigo, 1);
    assert.equal(kit.tiene('.atajo'), false);
    const ajustes = path.join(kit.raiz, '.claude/settings.local.json');
    const queda = (antes) => {
      fs.writeFileSync(ajustes, typeof antes === 'string' ? antes : JSON.stringify(antes));
      assert.equal(correr(kit, ['--si'], { conNode: true }).codigo, 0);
      try {
        return JSON.parse(fs.readFileSync(ajustes, 'utf8'));
      } catch {
        return null;
      }
    };
    const apagado = JSON.parse(fs.readFileSync(path.join(RAIZ_SCRIPTS, '../plantillas/sin-node.json'), 'utf8'));
    assert.deepEqual(
      [apagado.disableAllHooks, apagado.permissions.ask],
      [true, ['Bash(node *)', 'PowerShell(node *)']],
      'sin la guardia, nada de Node corre solo',
    );
    assert.equal(queda(apagado), null, 'puso Node por su cuenta: la guardia vuelve');
    assert.equal(queda('{\n  "disableAllHooks": true\n}\n'), null, 'así lo dejaba la 0.5.1');
    assert.deepEqual(queda({ ...apagado, permissions: { ...apagado.permissions, allow: ['Bash(npm test)'] } }), {
      permissions: { allow: ['Bash(npm test)'] },
    });
    assert.deepEqual(
      queda({ disableAllHooks: true, model: 'opus' }),
      { disableAllHooks: true, model: 'opus' },
      'si los apagó ella, no se toca',
    );
    assert.equal(kit.tiene('.atajo'), false);
  } finally {
    borrarKit(path.dirname(kit.raiz));
  }
});
