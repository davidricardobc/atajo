// Pruebas de los instaladores (scripts/instalar.ps1 en Windows, scripts/instalar.sh en los demás): de cero, encima de uno que ya
// está, uno que se cortó y una carpeta ajena. Sin internet y sin git: el paquete se arma aquí. Correr con: node --test "scripts/pruebas/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { borrarKit, carpetaTemporal, RAIZ_SCRIPTS } from './ayuda.mjs';
import { escribirZip } from '../lib/zip.mjs';
import { preguntarAGit, soloAvisa } from '../lib/git.mjs';

const WIN = process.platform === 'win32';
const PROGRAMA = {
  'kit.json': '{ "nombre": "Atajo", "version": "2.0.0" }\n',
  'CLAUDE.md': '# Atajo: manual operativo\n',
  'Atajo.cmd': '@echo off\r\n',
  '.claude/settings.json': '{}\n',
  '.claude/skills/arranque/SKILL.md': '# Arranque\n',
  'plantillas/sin-node.json': '{ "disableAllHooks": true }\n',
  'plantillas/datos/mis-cosas/perfil/quien-soy.md': '<!-- plantilla: sin llenar -->\n',
  'scripts/instalar.sh': '# x\n',
  'scripts/verificar.mjs': '// x\n',
  'scripts/nuevo.mjs': '// lo nuevo\n',
  'scripts/instalador.ps1': '# x\n',
};

function preparar() {
  const base = carpetaTemporal();
  const paquete = path.join(base, WIN ? 'atajo.zip' : 'atajo.tar.gz');
  if (WIN)
    escribirZip(
      paquete,
      Object.entries(PROGRAMA).map(([f, datos]) => ({ nombre: `atajo-main/${f}`, datos })),
    );
  else {
    for (const [f, t] of Object.entries(PROGRAMA)) {
      const r = path.join(base, 'de/atajo-main', f);
      fs.mkdirSync(path.dirname(r), { recursive: true });
      fs.writeFileSync(r, t);
    }
    assert.equal(spawnSync('tar', ['-czf', paquete, '-C', path.join(base, 'de'), 'atajo-main']).status, 0);
  }
  const destino = path.join(base, 'mi atajo');
  const poner = (rel, t) => {
    const r = path.join(destino, rel);
    fs.mkdirSync(path.dirname(r), { recursive: true });
    fs.writeFileSync(r, t);
  };
  return {
    base,
    paquete,
    destino,
    poner,
    lee: (rel) => fs.readFileSync(path.join(destino, rel), 'utf8'),
    tiene: (rel) => fs.existsSync(path.join(destino, rel)),
  };
}

/** Un computador sin git y sin Claude Code, con la casa en la carpeta temporal y nadie que responda. */
function computador({ base, paquete, destino }, mas = {}) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^(atajo_.*|path|claude_project_dir)$/i.test(k)),
  );
  Object.assign(env, {
    HOME: base,
    USERPROFILE: base,
    ATAJO_ZIP: paquete,
    ATAJO_DESTINO: destino,
    ATAJO_ACTUALIZAR: 's',
    ATAJO_SIN_PREGUNTAS: '1',
    ATAJO_ICONO: 'n',
    ATAJO_SIN_RUTA: '1',
    ATAJO_VENTANA: 'n',
    ...mas,
  });
  if (WIN)
    env.Path = [
      `${process.env.SystemRoot}\\System32`,
      `${process.env.SystemRoot}\\System32\\WindowsPowerShell\\v1.0`,
      path.dirname(process.execPath),
    ].join(';');
  else {
    const programas = path.join(base, 'programas');
    fs.mkdirSync(programas, { recursive: true });
    for (const p of [
      'bash',
      'sh',
      'env',
      'cat',
      'curl',
      'grep',
      'head',
      'tail',
      'sed',
      'mktemp',
      'find',
      'dirname',
      'basename',
      'uname',
      'tr',
      'ls',
      'mkdir',
      'cp',
      'chmod',
      'rm',
      'rmdir',
      'mv',
      'wc',
      'tar',
      'gzip',
      'date',
      'cmp',
      'sort',
      'cut',
      'df',
      'awk',
      'id',
      'readlink',
    ]) {
      const donde = ['/bin', '/usr/bin', '/sbin', '/usr/sbin']
        .map((d) => path.join(d, p))
        .find((x) => fs.existsSync(x));
      if (donde && !fs.existsSync(path.join(programas, p))) fs.symlinkSync(donde, path.join(programas, p));
    }
    if (!fs.existsSync(path.join(programas, 'node'))) fs.symlinkSync(process.execPath, path.join(programas, 'node'));
    env.PATH = programas;
  }
  return env;
}
function instalar(c, mas) {
  const [env, { base }] = [computador(c, mas), c];
  const guion = path.join(RAIZ_SCRIPTS, WIN ? 'instalar.ps1' : 'instalar.sh');
  const r = spawnSync(
    WIN ? 'powershell.exe' : '/bin/bash',
    WIN ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', guion] : [guion],
    {
      cwd: base,
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      detached: !WIN,
      timeout: 150_000,
    },
  );
  return { codigo: r.status, dice: `${r.stdout}${r.stderr}` };
}
const conCaso = (hacer) => {
  const c = preparar();
  try {
    hacer(c);
  } finally {
    borrarKit(c.base);
  }
};
const apartado = ({ destino }) => {
  const d = path.join(destino, '.atajo/de-antes');
  return fs.existsSync(d) ? fs.readdirSync(d) : [];
};

test('desde cero, sin git: queda completo, sin restos, y el último paso es Claude Code', () =>
  conCaso((c) => {
    const r = instalar(c);
    assert.equal(r.codigo, 0, r.dice);
    for (const f of Object.keys(PROGRAMA)) assert.ok(c.tiene(f), f);
    assert.equal(fs.existsSync(`${c.destino}.bajando-atajo`), false);
    assert.equal(c.tiene('.atajo/a-medias'), false);
    assert.match(r.dice, /Falta un paso: Claude Code/);
    assert.doesNotMatch(r.dice, /Para empezar/, 'sin Claude Code no manda a abrirlo');
  }));

test('al actualizar, lo que cambió del programa queda aparte y lo suyo no se toca', () =>
  conCaso((c) => {
    assert.equal(instalar(c).codigo, 0);
    c.poner('CLAUDE.md', '# Atajo: manual operativo\nmi regla\n');
    c.poner('mis-cosas/perfil/quien-soy.md', 'Soy Ana\n');
    c.poner('mi-nota.txt', 'mía');
    fs.rmSync(path.join(c.destino, 'scripts/nuevo.mjs'));
    const r = instalar(c);
    assert.equal(r.codigo, 0, r.dice);
    assert.equal(c.lee('CLAUDE.md'), PROGRAMA['CLAUDE.md']);
    assert.ok(c.tiene('scripts/nuevo.mjs'));
    assert.equal(c.lee('mi-nota.txt'), 'mía');
    assert.equal(c.lee('mis-cosas/perfil/quien-soy.md'), 'Soy Ana\n');
    const [uno, ...mas] = apartado(c);
    assert.equal(mas.length, 0);
    assert.match(c.lee(`.atajo/de-antes/${uno}/CLAUDE.md`), /mi regla/);
    assert.ok(r.dice.includes(uno), 'dice dónde quedó');
    c.poner('CLAUDE.md', 'otra vez\n');
    assert.equal(instalar(c).codigo, 0);
    assert.equal(apartado(c).length, 2, 'lo apartado antes no se pisa');
  }));

test('una instalación que se cortó se termina, no se rechaza', () =>
  conCaso((c) => {
    c.poner('.atajo/a-medias', '');
    c.poner('CLAUDE.md', PROGRAMA['CLAUDE.md']);
    fs.mkdirSync(`${c.destino}.bajando-atajo`);
    const r = instalar(c);
    assert.equal(r.codigo, 0, r.dice);
    assert.match(r.dice, /se cort/);
    for (const f of Object.keys(PROGRAMA)) assert.ok(c.tiene(f), f);
    assert.equal(c.tiene('.atajo/a-medias'), false);
  }));

test('si no baja, no deja nada y no dice que quedó instalado', () =>
  conCaso((c) => {
    const r = instalar({ ...c, paquete: path.join(c.base, 'no-existe.zip') });
    assert.equal(r.codigo, 1);
    assert.match(r.dice, /No pude bajar Atajo/);
    assert.doesNotMatch(r.dice, /\[ok\] Atajo/);
    assert.equal(fs.existsSync(c.destino) || fs.existsSync(`${c.destino}.bajando-atajo`), false);
  }));

test('una carpeta con otras cosas no se toca', () =>
  conCaso((c) => {
    c.poner('fotos.txt', 'mías');
    const r = instalar(c);
    assert.equal(r.codigo, 1);
    assert.match(r.dice, /otras cosas/);
    assert.deepEqual(fs.readdirSync(c.destino), ['fotos.txt']);
  }));

test('Windows: con un archivo abierto en otro programa no cambia nada, y lo dice', { skip: !WIN }, () =>
  conCaso((c) => {
    assert.equal(instalar(c).codigo, 0);
    c.poner('kit.json', '{ "nombre": "Atajo", "version": "1" }\n');
    c.poner('CLAUDE.md', 'cambiado\n');
    // El mismo proceso lo tiene abierto sin compartir y corre el instalador
    const guion = path.join(c.base, 'abierto.ps1');
    fs.writeFileSync(
      guion,
      `$f = [IO.File]::Open($env:ABIERTO, 'Open', 'ReadWrite', 'None')\r\ntry { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $env:GUION } finally { $f.Close() }\r\nexit $LASTEXITCODE\r\n`,
    );
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(atajo_.*|path)$/i.test(k)));
    Object.assign(env, {
      USERPROFILE: c.base,
      ATAJO_ZIP: c.paquete,
      ATAJO_DESTINO: c.destino,
      ATAJO_ACTUALIZAR: 's',
      ATAJO_SIN_PREGUNTAS: '1',
      ATAJO_ICONO: 'n',
      ATAJO_SIN_RUTA: '1',
      ABIERTO: path.join(c.destino, 'kit.json'),
      GUION: path.join(RAIZ_SCRIPTS, 'instalar.ps1'),
      Path: `${process.env.SystemRoot}\\System32;${process.env.SystemRoot}\\System32\\WindowsPowerShell\\v1.0;${path.dirname(process.execPath)}`,
    });
    const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', guion], {
      cwd: c.base,
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /abiertos en otro programa: kit\.json/);
    assert.equal(c.lee('CLAUDE.md'), 'cambiado\n');
    assert.deepEqual(apartado(c), []);
  }),
);

const aWindows = (f) => fs.readFileSync(path.join(RAIZ_SCRIPTS, '..', f), 'utf8').replace(/\r?\n/g, '\r\n');
test(
  'Windows: con doble clic adentro del zip, lo busca en Descargas, lo saca completo y lo instala; la copia de paso se borra',
  { skip: !WIN },
  () =>
    conCaso((c) => {
      // el zip más nuevo no es de Atajo: se sigue con el otro
      const bajadas = path.join(c.base, 'Downloads');
      fs.mkdirSync(bajadas);
      escribirZip(
        path.join(bajadas, 'atajo-main (1).zip'),
        Object.entries({ ...PROGRAMA, 'scripts/instalar.ps1': aWindows('scripts/instalar.ps1') }).map(([f, datos]) => ({
          nombre: `atajo-main/${f}`,
          datos,
        })),
      );
      escribirZip(path.join(bajadas, 'atajo-fotos.zip'), [{ nombre: 'fotos/uno.txt', datos: 'x' }]);
      const solo = path.join(c.base, 'temp', 'Temp1_atajo-main (1).zip', 'atajo-main', 'Atajo.cmd');
      fs.mkdirSync(path.dirname(solo), { recursive: true });
      fs.writeFileSync(solo, aWindows('Atajo.cmd'));
      const env = computador(c, {
        ATAJO_SIN_PREGUNTAS: '',
        TEMP: path.join(c.base, 'temp'),
        TMP: path.join(c.base, 'temp'),
        ATAJO_CLAUDE_DE: 'http://127.0.0.1:9/nada',
        APPDATA: c.base,
      });
      delete env.ATAJO_ZIP;
      const r = spawnSync('cmd.exe', ['/d', '/s', '/c', `""${solo}""`], {
        cwd: path.dirname(solo),
        env,
        input: 'n\r\n',
        encoding: 'utf8',
        windowsVerbatimArguments: true,
        windowsHide: true,
      });
      assert.match(r.stdout, /Preparando el instalador[\s\S]*Paso Atajo a [\s\S]*qued. instalado/);
      assert.doesNotMatch(r.stdout, /Descargas ya se puede borrar/);
      assert.ok(c.tiene('kit.json') && c.tiene('mis-cosas/perfil/quien-soy.md') && c.tiene('scripts/nuevo.mjs'));
      assert.ok(!fs.existsSync(path.join(c.base, 'temp', 'atajo-instalador')));
    }),
);

/** Lo que contesta el instalador cuando la ventana le pregunta qué hay en este computador. */
const mirar = (c, mas) =>
  Object.fromEntries(
    instalar(c, { ATAJO_MIRAR: '1', ...mas })
      .dice.split(/\r?\n/)
      .filter((l) => l.includes('='))
      .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
  );
test(
  'Windows: para la ventana, dice qué hay en el computador sin tocar nada, y va contando en qué va',
  { skip: !WIN },
  () =>
    conCaso((c) => {
      const de = path.join(c.base, 'sacado');
      for (const [f, t] of Object.entries(PROGRAMA)) {
        const r = path.join(de, f);
        fs.mkdirSync(path.dirname(r), { recursive: true });
        fs.writeFileSync(r, t);
      }
      assert.deepEqual(mirar(c, { ATAJO_DE: de }), {
        claude: '',
        donde: c.destino,
        version: '',
        esta: '2.0.0',
        suyo: '',
        ingles: '',
      });
      assert.ok(!fs.existsSync(c.destino));
      // donde iría hay otra cosa: va al lado
      c.poner('receta.txt', 'sal');
      assert.equal(mirar(c, { ATAJO_DE: de }).donde, `${c.destino}-2`);
      fs.rmSync(c.destino, { recursive: true });

      const pasos = path.join(c.base, 'pasos.txt');
      const van = () => {
        const t = fs.readFileSync(pasos, 'utf8').trim().split('\n');
        fs.rmSync(pasos);
        return t;
      };
      assert.equal(instalar(c, { ATAJO_DE: de, ATAJO_PASOS: pasos, ATAJO_CLAUDE: 'n', ATAJO_NODE: 'n' }).codigo, 0);
      assert.deepEqual(van(), ['claude', 'claude-no', 'atajo', 'node', 'icono', 'fin']);
      c.poner('mis-cosas/perfil/quien-soy.md', '- Nombre completo: Marta\n');
      assert.deepEqual([mirar(c).suyo, mirar(c).version], ['1', '2.0.0']);

      // un zip más viejo no le quita lo nuevo
      fs.writeFileSync(path.join(de, 'kit.json'), '{ "version": "0.4.0" }');
      c.poner('scripts/nuevo.mjs', '// el que tiene\n');
      assert.match(instalar(c, { ATAJO_DE: de, ATAJO_NODE: 'n' }).dice, /m.s nuevo que este[\s\S]*No cambi/);
      assert.equal(c.lee('scripts/nuevo.mjs'), '// el que tiene\n');

      // se queda en la carpeta donde lo sacaron: no se copia nada, y queda listo
      assert.equal(instalar(c, { ATAJO_DE: de, ATAJO_DESTINO: de, ATAJO_PASOS: pasos, ATAJO_NODE: 'n' }).codigo, 0);
      assert.equal(van().at(-1), 'fin');
      assert.ok(fs.existsSync(path.join(de, 'mis-cosas/perfil/quien-soy.md')));

      // la misma carpeta escrita de otra manera (por un enlace, o C:\Users\MARTAO~1) es la misma: no se copia dentro de sí misma
      const enlace = path.join(c.base, 'enlace');
      fs.symlinkSync(de, enlace, 'junction');
      assert.equal(instalar(c, { ATAJO_DE: enlace, ATAJO_DESTINO: de, ATAJO_PASOS: pasos, ATAJO_NODE: 'n' }).codigo, 0);
      assert.equal(van().at(-1), 'fin');
      fs.rmdirSync(enlace);
      // y adentro de ella no va
      const adentro = instalar(c, { ATAJO_DE: de, ATAJO_DESTINO: path.join(de, 'mi atajo'), ATAJO_NODE: 'n' });
      assert.deepEqual([adentro.codigo, fs.existsSync(path.join(de, 'mi atajo'))], [1, false]);
      assert.match(adentro.dice, /queda dentro de la carpeta que descomprimiste/);
      assert.deepEqual(
        fs.readdirSync(de).filter((x) => x.startsWith('atajo-')),
        [],
        'no deja sus marcas',
      );
    }),
);

test(
  'Windows: recién sacado del zip, en Descargas, se ofrece a pasarse; con un sí queda en su carpeta y el de allá abre ese',
  { skip: !WIN },
  () =>
    conCaso((c) => {
      const alla = path.join(c.base, 'Downloads', 'atajo-main (1)');
      const dejar = (f, t) => {
        const r = path.join(alla, f);
        fs.mkdirSync(path.dirname(r), { recursive: true });
        fs.writeFileSync(r, t);
      };
      for (const [f, t] of Object.entries(PROGRAMA)) dejar(f, t);
      for (const f of ['Atajo.cmd', 'scripts/instalar.ps1'])
        dejar(f, fs.readFileSync(path.join(RAIZ_SCRIPTS, '..', f), 'utf8').replace(/\r?\n/g, '\r\n'));
      const marca = (carpeta) => path.join(carpeta, 'Atajo.cmd:Zone.Identifier'); // así marca Windows lo que viene de internet
      fs.writeFileSync(marca(alla), '[ZoneTransfer]\r\nZoneId=3\r\n');
      const abrir = (contesta) =>
        spawnSync('cmd.exe', ['/d', '/s', '/c', `""${path.join(alla, 'Atajo.cmd')}""`], {
          cwd: alla,
          env: computador(c, {
            ATAJO_SIN_PREGUNTAS: '',
            ATAJO_CLAUDE_DE: 'http://127.0.0.1:9/nada',
            ATAJO_ZIP: 'http://127.0.0.1:9/nada',
            APPDATA: c.base,
          }),
          input: contesta,
          encoding: 'utf8',
          windowsVerbatimArguments: true,
          windowsHide: true,
        }).stdout;

      assert.match(
        abrir('n\r\nn\r\n'),
        /esta en Descargas[\s\S]*is in Downloads[\s\S]*no esta en este computador/,
        'con un no, sigue ahí',
      );
      assert.ok(!c.tiene('kit.json'));
      assert.doesNotMatch(abrir('n\r\n'), /Descargas/, 'y no lo vuelve a preguntar');

      fs.rmSync(path.join(alla, '.atajo'), { recursive: true });
      assert.match(abrir('\r\nn\r\n'), /Paso Atajo a [\s\S]*Ahora vive en [\s\S]*Falta un paso/);
      assert.ok(c.tiene('kit.json') && c.tiene('mis-cosas/perfil/quien-soy.md') && c.tiene('scripts/nuevo.mjs'));
      assert.deepEqual(
        [fs.existsSync(marca(alla)), fs.existsSync(marca(c.destino))],
        [true, false],
        'Windows no pregunta cada vez que lo abra',
      );
      // con otro zip más nuevo se actualiza el suyo, y lo suyo no se toca
      c.poner('mis-cosas/perfil/quien-soy.md', '- Nombre completo: Marta\n');
      fs.rmSync(path.join(alla, '.atajo'), { recursive: true });
      dejar('scripts/nuevo.mjs', '// lo más nuevo\n');
      assert.match(abrir('\r\nn\r\ns\r\n'), /ya est. instalado[\s\S]*actualizado[\s\S]*Ahora vive en/);
      assert.deepEqual(
        [c.lee('scripts/nuevo.mjs'), c.lee('mis-cosas/perfil/quien-soy.md')],
        ['// lo más nuevo\n', '- Nombre completo: Marta\n'],
      );
      fs.writeFileSync(path.join(c.destino, 'Atajo.cmd'), '@echo off\r\necho abre el de su carpeta\r\n');
      assert.match(abrir(''), /^abre el de su carpeta/, 'el ícono viejo no deja dos Atajos');
    }),
);

test('git solo se llama donde hay un repositorio, y nunca el de aviso de un Mac nuevo', () =>
  conCaso(({ base }) => {
    assert.equal(preguntarAGit(base, ['status']), null);
    assert.equal(soloAvisa('win32'), false);
    assert.equal(soloAvisa('linux', '/usr/bin'), false);
    assert.equal(soloAvisa('darwin', base), false, 'uno instalado aparte sí sirve');
  }));
