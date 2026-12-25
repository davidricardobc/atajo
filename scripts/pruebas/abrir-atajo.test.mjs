// Pruebas de volver a abrir Atajo: el ícono, el programa que lo abre y el saludo.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { crearKit, borrarKit, RAIZ_SCRIPTS } from './ayuda.mjs';
import { contenido, icono as ponerIcono, seguirLaCarpeta } from '../icono.mjs';
import { armarSaludo } from '../lib/saludo.mjs';
import { copiarCarpeta } from '../lib/comun.mjs';
import { trato } from '../lib/persona.mjs';

const KIT = path.resolve(RAIZ_SCRIPTS, '..');
const EN_WINDOWS = process.platform === 'win32';
const conKit = (hacer, opciones) => {
  const raiz = fs.realpathSync(crearKit({ conEspacio: true, ...opciones }));
  try {
    return hacer(raiz, (rel, t, modo) => {
      const r = path.join(raiz, rel);
      fs.mkdirSync(path.dirname(r), { recursive: true });
      fs.writeFileSync(r, t, { mode: modo });
      return r;
    });
  } finally {
    borrarKit(raiz);
  }
};
const MANUAL = (como) => `# Manual de Marta\n\n## Cómo hablarme\n\n- Idioma y trato: ${como}.\n\n## Prioridades\n`;
const MARTES = new Date(2026, 11, 22, 9);

test('el saludo dice el nombre, el día, lo que sigue y lo que llegó, en pocas líneas', () =>
  conKit((raiz, poner) => {
    poner(
      'mis-cosas/perfil/quien-soy.md',
      '# Quién soy\n\n- Nombre completo: Marta Lucía Rojas\n- Cómo me llama el agente: doña Marta\n',
    );
    poner('mis-cosas/perfil/manual.md', MANUAL('español, de usted'));
    poner(
      'mis-cosas/bitacora/pendientes.md',
      '# Pendientes\n\n## Cola\n\n1. **Llamar** al señor de la harina, `urgente` (P1, 2026-12-20).\n2. Otra\n\n## Del usuario\n\n- Cobrarle a la tienda de la esquina (2026-12-16).\n- Ir al banco\n',
    );
    poner('bandeja/pedidos.xlsx', 'x');
    const s = armarSaludo(raiz, { ahora: MARTES });
    assert.equal(
      s,
      '\nHola, doña Marta. Martes 22 de diciembre.\n\nSigue     Llamar al señor de la harina, urgente\nLe toca   Cobrarle a la tienda de la esquina (y 1 más)\nBandeja   pedidos.xlsx\n\nEscriba lo que necesite, con sus palabras.',
    );
    assert.ok(s.split('\n').every((l) => l.length <= 100));
    assert.doesNotMatch(
      armarSaludo(raiz, { ahora: MARTES, desde: Date.now() + 1000 }),
      /Bandeja/,
      'lo que ya había visto no se repite',
    );
    assert.equal(armarSaludo(raiz, { kit: { saludo: false } }), '');
    assert.match(armarSaludo(raiz, { ahora: MARTES, enIngles: true }), /^\nHi, doña Marta\. Tuesday, December 22\./);
    poner('mis-cosas/perfil/manual.md', MANUAL('español, de tú'));
    assert.match(armarSaludo(raiz, { ahora: MARTES }), /Te toca/);
    assert.deepEqual(trato(raiz), { nombre: 'doña Marta', usted: false, vos: false });
  }));

test('a quien apenas llega le dice cómo empezar, sin tutearlo', () =>
  conKit(
    (raiz) => {
      assert.equal(armarSaludo(raiz), '\nHola. Soy Atajo.\n\nPara empezar, basta con escribir: empecemos');
    },
    { perfilLleno: false },
  ));

test('quien nunca contestó las preguntas pero ya tiene algo anotado ve lo suyo, no la bienvenida', () =>
  conKit(
    (raiz, poner) => {
      poner('mis-cosas/bitacora/pendientes.md', '# Pendientes\n\n## Cola\n\n1. Llamar al doctor Patel (2027-01-05)\n');
      poner(
        'bandeja/citas.csv',
        'fecha,hora,quién\n2027-01-08,2:30 pm,Norma\n2027-01-08,9:00,Hugo\n2027-01-08,11:15,Silvina\n',
      );
      const dice = armarSaludo(raiz, { ahora: new Date(2027, 0, 8, 8) });
      assert.match(dice, /^\nHola\. Viernes 8 de enero\./);
      assert.match(
        dice,
        /\nSigue {5}Llamar al doctor Patel\nHoy {7}9:00 · Hugo \(y 2 más\)\n/,
        'lo de sus archivos, por hora: las 2:30 son de la tarde',
      );
    },
    { perfilLleno: false },
  ));

test('el hook manda el saludo a la persona y el contexto al modelo; a mano sale solo el texto', () =>
  conKit((raiz) => {
    const correr = (entrada) =>
      spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'sesion-inicio.mjs')], {
        cwd: raiz,
        input: entrada ? JSON.stringify({ hook_event_name: 'SessionStart', cwd: raiz, ...entrada }) : '',
        encoding: 'utf8',
      }).stdout;
    const uno = JSON.parse(correr({ source: 'startup' }));
    assert.match(uno.systemMessage, /^\nHola/);
    assert.equal(uno.hookSpecificOutput.hookEventName, 'SessionStart');
    assert.match(uno.hookSpecificOutput.additionalContext, /^# Atajo[\s\S]*## Cola/);
    for (const source of ['resume', 'compact'])
      assert.equal(JSON.parse(correr({ source })).systemMessage, undefined, source);
    assert.match(correr(), /^# Atajo/);
  }));

test('el paso al celular abre Remote Control una sola vez, y le avisa a Atajo que escribe desde allá', () =>
  conKit((raiz, poner) => {
    const guion = EN_WINDOWS ? 'Atajo.cmd' : 'scripts/iniciar.sh';
    poner(guion, fs.readFileSync(path.join(KIT, guion), 'utf8').replace(/\r?\n/g, EN_WINDOWS ? '\r\n' : '\n'), 0o755);
    const doble = path.dirname(
      EN_WINDOWS
        ? poner('doble/claude.cmd', '@echo off\r\n(echo %*\r\necho %ATAJO_CELULAR%)>> "%~dp0dicho.txt"\r\n')
        : poner(
            'doble/claude',
            '#!/bin/sh\nprintf \'%s\\n%s\\n\' "$*" "$ATAJO_CELULAR" >> "$(dirname "$0")/dicho.txt"\n',
            0o755,
          ),
    );
    const env = { ...process.env };
    const clave = Object.keys(env).find((k) => k.toUpperCase() === 'PATH');
    env[clave] = `${doble}${path.delimiter}${env[clave]}`;
    const abrir = () =>
      EN_WINDOWS
        ? spawnSync('cmd.exe', ['/d', '/s', '/c', `""${path.join(raiz, guion)}""`], {
            env,
            input: '',
            windowsVerbatimArguments: true,
            windowsHide: true,
            encoding: 'utf8',
          })
        : spawnSync('/bin/sh', [path.join(raiz, guion)], { env, input: '', encoding: 'utf8' });
    poner('.atajo/al-celular.txt', 'x');
    assert.match(abrir().stdout, /Code, y escoger Atajo/);
    const dicho = () =>
      fs
        .readFileSync(path.join(doble, 'dicho.txt'), 'utf8')
        .split(/\r?\n/)
        .map((l) => l.trim());
    assert.deepEqual(dicho().slice(0, 2), ['remote-control --name Atajo', '1']);
    abrir();
    assert.notEqual(dicho()[2], 'remote-control --name Atajo', 'la próxima vez abre lo de siempre');
  }));

test('iniciar abre Claude en la carpeta de Atajo, y a quien es nuevo le escribe la primera palabra', () => {
  for (const [opciones, espera] of [
    [{ perfilLleno: true }, ''],
    [{ perfilLleno: false }, 'empecemos'],
  ]) {
    conKit((raiz, poner) => {
      const guion = EN_WINDOWS ? 'Atajo.cmd' : 'scripts/iniciar.sh';
      poner(guion, fs.readFileSync(path.join(KIT, guion), 'utf8').replace(/\r?\n/g, EN_WINDOWS ? '\r\n' : '\n'), 0o755);
      // Un Claude de mentira que anota dónde está y qué le dijeron
      const doble = path.dirname(
        EN_WINDOWS
          ? poner('doble/claude.cmd', '@node "%~dp0claude.mjs" %*\r\n')
          : poner(
              'doble/claude',
              '#!/bin/sh\nprintf \'%s\\n%s\\n\' "$PWD" "$1" > "$(dirname "$0")/dicho.txt"\n',
              0o755,
            ),
      );
      poner(
        'doble/claude.mjs',
        "import fs from 'node:fs';\nfs.writeFileSync(new URL('dicho.txt', import.meta.url), `${process.cwd()}\\n${process.argv[2] ?? ''}`);\n",
      );
      const env = { ...process.env };
      const clave = Object.keys(env).find((k) => k.toUpperCase() === 'PATH');
      env[clave] = `${doble}${path.delimiter}${env[clave]}`;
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
      const [donde, dijo] = fs.readFileSync(path.join(doble, 'dicho.txt'), 'utf8').split(/\r?\n/);
      assert.equal(
        fs.realpathSync.native(donde.trim()).toLowerCase(),
        fs.realpathSync.native(raiz).toLowerCase(),
        r.stderr,
      );
      assert.equal(dijo.trim(), espera);
    }, opciones);
  }
});

test('el ícono se pone, se quita y no toca uno que sea de otra cosa', () =>
  conKit((raiz) => {
    const sitio = path.join(path.dirname(raiz), 'escritorio de prueba');
    fs.mkdirSync(sitio);
    const icono = (...a) => {
      const r = spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'icono.mjs'), '--en', sitio, ...a], {
        cwd: raiz,
        encoding: 'utf8',
      });
      assert.equal(r.status, 0, r.stderr);
      return r.stdout;
    };
    const hay = () => fs.readdirSync(sitio).sort();
    const ext = EN_WINDOWS ? '.lnk' : process.platform === 'darwin' ? '.command' : '.desktop';
    assert.match(icono(), /quedó el ícono «Atajo»/);
    icono();
    assert.deepEqual(hay(), [`Atajo${ext}`], 'repetirlo no deja dos');
    if (!EN_WINDOWS) {
      assert.ok(fs.statSync(path.join(sitio, `Atajo${ext}`)).mode & 0o100, 'se puede abrir');
      fs.writeFileSync(path.join(sitio, `Atajo${ext}`), 'algo de otra persona');
      assert.match(icono(), /«Atajo \(con espacio\)»/);
      assert.equal(fs.readFileSync(path.join(sitio, `Atajo${ext}`), 'utf8'), 'algo de otra persona');
      icono('--quitar');
      assert.deepEqual(hay(), [`Atajo${ext}`]);
      return;
    }
    const mira = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        '[Console]::OutputEncoding=[Text.Encoding]::UTF8; $l=(New-Object -ComObject WScript.Shell).CreateShortcut($env:LNK); $l.TargetPath; $l.WorkingDirectory; $l.IconLocation',
      ],
      { encoding: 'utf8', env: { ...process.env, LNK: path.join(sitio, 'Atajo.lnk') } },
    ).stdout.split(/\r?\n/);
    assert.match(mira[0], /con espacio\\Atajo\.cmd$/);
    assert.match(mira[1], /con espacio$/);
    assert.match(mira[2], /plantillas\\icono\\atajo\.ico/);
    assert.match(icono('--quitar'), /^Quitado/);
    assert.deepEqual(hay(), []);
  }));

/** Abre Atajo con su guion, en un computador donde no hay Claude Code. */
function abrirSinClaude(raiz, { entrada = '', mas = {} } = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(path|atajo_.*)$/i.test(k)));
  Object.assign(env, {
    HOME: raiz,
    USERPROFILE: raiz,
    APPDATA: raiz,
    TEMP: raiz,
    TMP: raiz,
    ATAJO_CLAUDE_DE: 'http://127.0.0.1:9/nada',
    ATAJO_VENTANA: 'n',
    ...mas,
  });
  if (!EN_WINDOWS)
    return spawnSync('/bin/sh', [path.join(raiz, 'scripts/iniciar.sh')], {
      cwd: raiz,
      env: { ...env, PATH: '/usr/bin:/bin' },
      input: entrada,
      encoding: 'utf8',
    });
  env.Path = `${process.env.SystemRoot}\\System32;${process.env.SystemRoot}\\System32\\WindowsPowerShell\\v1.0`;
  return spawnSync('cmd.exe', ['/d', '/s', '/c', `""${path.join(raiz, 'Atajo.cmd')}""`], {
    cwd: raiz,
    env,
    input: entrada,
    windowsVerbatimArguments: true,
    windowsHide: true,
    encoding: 'utf8',
  });
}
const CMD = () => fs.readFileSync(path.join(KIT, 'Atajo.cmd'), 'utf8').replace(/\r?\n/g, '\r\n');

test(
  'Windows: el doble clic desde adentro del zip, si no hay zip ni internet, dice qué hacer y no abre Claude',
  { skip: !EN_WINDOWS },
  () =>
    conKit((raiz, poner) => {
      const solo = path.dirname(poner('Temp1_atajo-main.zip/Atajo.cmd', CMD()));
      const r = abrirSinClaude(solo, { mas: { ATAJO_ZIP: path.join(raiz, 'no-esta.zip') } });
      assert.equal(r.status, 1);
      assert.match(r.stdout, /Extraer todo[\s\S]*Extract All/);
      assert.doesNotMatch(r.stdout, /Claude/);
    }),
);

test(
  'sin Claude Code, al abrir se ofrece instalarlo; con un no, o si no baja, dice cómo seguir',
  { skip: !EN_WINDOWS },
  () =>
    conKit((raiz, poner) => {
      poner('Atajo.cmd', CMD());
      const no = abrirSinClaude(raiz, { entrada: 'n\r\n' });
      assert.equal(no.status, 1);
      assert.match(no.stdout, /Lo instalo\?[\s\S]*no puede abrir/);
      assert.doesNotMatch(no.stdout, /No se pudo bajar/);
      assert.match(abrirSinClaude(raiz, { entrada: '\r\n' }).stdout, /No se pudo bajar[\s\S]*no puede abrir/);
      assert.doesNotMatch(abrirSinClaude(raiz, { mas: { ATAJO_SIN_PREGUNTAS: '1' } }).stdout, /Lo instalo/);
    }),
);

test('si la carpeta se mueve, el ícono la sigue; si es una copia o lo quitó, no', () =>
  conKit((raiz, poner) => {
    const guion = EN_WINDOWS ? 'Atajo.cmd' : 'scripts/iniciar.sh';
    poner(guion, 'x');
    const base = path.dirname(raiz);
    const sitio = path.join(base, 'escritorio');
    fs.mkdirSync(sitio);
    ponerIcono(raiz, { en: sitio });
    assert.equal(seguirLaCarpeta(raiz), false, 'no se ha movido');
    const copia = path.join(base, 'copia');
    copiarCarpeta(raiz, copia);
    assert.equal(seguirLaCarpeta(copia), false, 'la de siempre sigue ahí: el ícono es de esa');
    fs.rmSync(copia, { recursive: true });
    const nueva = path.join(base, 'mudada');
    fs.renameSync(raiz, nueva);
    try {
      assert.equal(seguirLaCarpeta(nueva), true);
      assert.equal(fs.readdirSync(sitio).length, 1, 'el que ya no abría se usa para esta, no queda otro');
      assert.equal(seguirLaCarpeta(nueva), false);
      assert.equal(ponerIcono(nueva, { en: sitio, quitar: true }).length, 1);
      assert.equal(fs.existsSync(path.join(nueva, '.atajo/icono-abre.json')), false, 'si lo quitó, no vuelve solo');
    } finally {
      fs.renameSync(nueva, raiz);
    }
  }));

test('el ícono de Mac y el de Linux aguantan una ruta rara', () => {
  assert.match(
    contenido('darwin', "/Users/ana/L'Atelier"),
    /exec \/bin\/sh '\/Users\/ana\/L'\\''Atelier\/scripts\/iniciar\.sh'/,
  );
  const l = contenido('linux', '/home/ana/100% $mío');
  assert.match(l, /Exec=\/bin\/sh "\/home\/ana\/100%% \\\\\$mío\/scripts\/iniciar\.sh"/);
  assert.match(l, /Terminal=true/);
});
