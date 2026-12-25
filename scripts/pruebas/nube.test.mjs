// Pruebas de Atajo en la nube (lib/nube.mjs y nube.mjs): qué sube y qué no, la firma, abrir allá con lo suyo, guardar al terminar y juntar los dos lados.
// Aquí GitHub es una carpeta con repositorios de git, y la máquina de la nube, un clon con CLAUDE_CODE_REMOTE. No sale nada de este computador.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { borrarKit, carpetaTemporal, correr, crearKit, escribioFirmo } from './ayuda.mjs';
import { copiarCarpeta, crearDatosFaltantes, KIT } from '../lib/comun.mjs';
import { decidir } from '../guardia.mjs';
import { leerFirma } from '../lib/firmas.mjs';
import { hablarComo } from '../lib/idiomas.mjs';
import { alAbrir, alCerrar, alDia, comoVa, cualRepo, enSuComputador, nota, preparar, quitar } from '../lib/nube.mjs';
import { alOirla } from '../lib/produccion.mjs';

const REPO = 'ana/mi-atajo';
const git = (...a) => {
  const r = spawnSync('git', a, { encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

function conNube(hacer, { privado = 'privado' } = {}) {
  return async () => {
    const [raiz, github, otros] = [crearKit(), carpetaTemporal(), carpetaTemporal()];
    const antes = { ...process.env };
    Object.assign(process.env, { ATAJO_NUBE_DE_PRUEBA: github, CLAUDE_CODE_SESSION_ID: 's1' });
    for (const k of ['CLAUDE_CODE_REMOTE', 'CLAUDE_ENV_FILE', 'TZ']) delete process.env[k];
    const casa = path.join(github, `${REPO}.git`);
    git('init', '-q', '--bare', '--initial-branch=main', casa);
    const estado = (x) => fs.writeFileSync(path.join(github, `${REPO}.estado`), x);
    estado(privado);
    const pone = (base) => (rel, que, dia) => {
      const r = path.join(base, rel);
      fs.mkdirSync(path.dirname(r), { recursive: true });
      fs.writeFileSync(r, que);
      if (dia) fs.utimesSync(r, dia, dia);
    };
    const lee = (base) => (rel) => fs.readFileSync(path.join(base, rel), 'utf8');
    const hay = (base) => (rel) => fs.existsSync(path.join(base, rel));
    let n = 0;
    const o = {
      raiz,
      github,
      casa,
      estado,
      pon: pone(raiz),
      lee: lee(raiz),
      hay: hay(raiz),
      alla: (rama) => git('-C', casa, 'ls-tree', '-r', '--name-only', '-z', rama).split('\0').filter(Boolean),
      de: (rama, rel) => git('-C', casa, 'show', `${rama}:${rel}`),
      firma: async () => {
        const bloque = preparar(raiz, REPO);
        return {
          bloque,
          ...(await alOirla(raiz, { prompt: 'firmo', session_id: 's1', transcript_path: escribioFirmo() })),
        };
      },
      /** Abre una sesión en la nube: un clon nuevo, y lo que se haga adentro corre allá. */
      sesion: () => {
        const clon = path.join(otros, `sesion ${++n}`);
        git('clone', '-q', '--branch', 'main', casa, clon);
        const enNube = (f) => {
          process.env.CLAUDE_CODE_REMOTE = 'true';
          const tz = process.env.TZ;
          try {
            return f();
          } finally {
            delete process.env.CLAUDE_CODE_REMOTE;
            if (tz === undefined) delete process.env.TZ;
            else process.env.TZ = tz;
            hablarComo(raiz);
          }
        };
        return {
          clon,
          enNube,
          abre: () => enNube(() => alAbrir(clon)),
          cierra: () => enNube(() => alCerrar(clon)),
          pon: pone(clon),
          lee: lee(clon),
          hay: hay(clon),
        };
      },
    };
    try {
      await hacer(o);
    } finally {
      for (const k of Object.keys(process.env)) if (!(k in antes)) delete process.env[k];
      Object.assign(process.env, antes);
      hablarComo(false);
      borrarKit(raiz);
    }
  };
}

test('cuál repositorio: su nombre o su dirección de GitHub, y nada más', () => {
  for (const x of [
    REPO,
    `https://github.com/${REPO}`,
    `https://github.com/${REPO}.git`,
    `git@github.com:${REPO}.git`,
    `ssh://git@github.com/${REPO}.git`,
  ])
    assert.equal(cualRepo(x), REPO, x);
  for (const x of [
    '',
    'mi-atajo',
    '../../x',
    'ana/..',
    'https://gitlab.com/ana/x',
    'https://github.com.malo.co/ana/x',
    'C:/repos/x',
    '-x/y',
  ])
    assert.equal(cualRepo(x), '', x);
});

test(
  'no se prepara uno público, uno que no existe, uno que no se pudo revisar ni uno con otras cosas',
  conNube(
    ({ raiz, estado, casa, github }) => {
      assert.throws(() => preparar(raiz, 'hola'), /cuál repositorio/);
      assert.throws(() => preparar(raiz, REPO), /es público: lo suyo lo vería cualquiera/);
      estado('no-se');
      assert.throws(() => preparar(raiz, REPO), /no pude comprobar/);
      assert.throws(() => preparar(raiz, 'ana/otro'), /gh repo create ana\/otro --private/);
      estado('privado');
      const t = path.join(github, 'trabajo');
      git('clone', '-q', casa, t);
      fs.writeFileSync(path.join(t, 'index.html'), 'hola');
      git('-C', t, 'add', '-A');
      git('-C', t, '-c', 'user.name=a', '-c', 'user.email=a@b.co', 'commit', '-q', '-m', 'x');
      git('-C', t, 'push', '-q', 'origin', 'HEAD:main');
      assert.throws(() => preparar(raiz, REPO), /ya tiene otras cosas en su rama main/);
      assert.equal(leerFirma(raiz, 'pendiente'), null, 'nada quedó por firmar');
    },
    { privado: 'publico' },
  ),
);

test(
  'se muestra completo, se firma, y sube en dos ramas: Atajo en una y lo suyo en otra. Las claves, no',
  conNube(async ({ raiz, pon, casa, alla, de, firma }) => {
    git('-C', raiz, 'init', '-q');
    git('-C', raiz, 'add', 'kit.json', 'CLAUDE.md');
    git('-C', raiz, '-c', 'user.name=a', '-c', 'user.email=a@b.co', 'commit', '-q', '-m', 'kit');
    git('-C', raiz, 'remote', 'add', 'origin', 'https://github.com/davidricardobc/atajo.git');
    const elDeAtajo = () =>
      [
        git('-C', raiz, 'for-each-ref'),
        git('-C', raiz, 'remote', '-v'),
        git('-C', raiz, 'count-objects'),
        fs.readdirSync(path.join(raiz, '.git')).sort().join(),
      ].join('\n');
    const antes = elDeAtajo();
    pon('mis-cosas/clientes/Café Ñandú/ficha.md', '# Café Ñandú\r\n\r\nDebe 120.000.\r\n');
    pon('entregas/Cotización «Rosa».docx', Buffer.from([80, 75, 3, 4, 0, 255, 254, 13, 10, 0]));
    pon('mis-cosas/recetas/pan.md', 'una carpeta que hizo ella');
    pon('mis-cosas/LEEME.txt', 'el de Atajo');
    pon('Foto suelta.jpg', 'x'); // la soltó en la carpeta principal: allá va en la bandeja
    pon('.claude/skills/mi-cobro/SKILL.md', '---\nname: mi-cobro\n---\n');
    pon('.claude/settings.json', '{}');
    pon('.claude/settings.local.json', '{"suyo":1}');
    pon('.github/workflows/pruebas.yml', 'on: push');
    pon('scripts/iniciar.cmd', '@echo off\r\necho hola\r\n');
    pon('bandeja/claves del banco.txt', 'nada');
    pon('bandeja/acceso wifi.txt', 'red: casa\ncontraseña: hola1234');
    pon('mis-cosas/proyectos/tienda/.env', 'K=1');
    pon('mis-cosas/bitacora/diario/2026-12-24.md', '# Diario\n\nLa clave es: escuchar 2 veces.\n');
    assert.throws(() => alDia(raiz), /todavía no está en la nube/);

    const { bloque, muestra, dice } = await firma();
    assert.match(bloque, /github\.com\/ana\/mi-atajo, tu repositorio\. Hoy es privado/);
    assert.match(bloque, /Qué no sube:\*\* .*claves del banco\.txt \(parece guardar una clave\)/);
    assert.match(bloque, /acceso wifi\.txt/);
    assert.match(bloque, /\.env \(guarda claves\)/);
    assert.match(bloque, /escribe «firmo»/);
    assert.match(muestra, /^Firmado/);
    assert.match(dice, /nube\.mjs al-dia/);

    const r = alDia(raiz);
    assert.equal(r.atajo, true);
    assert.deepEqual(
      alla('main')
        .filter((x) => !/^(?:\.claude\/skills\/(?:arranque|retomar)|plantillas)\//.test(x))
        .sort(),
      ['.claude/settings.json', 'CLAUDE.md', 'kit.json', 'scripts/iniciar.cmd'],
      'Atajo, sin nada de ella, sin lo de este computador y sin .github',
    );
    assert.equal(git('-C', casa, 'cat-file', '-p', 'main:scripts/iniciar.cmd').includes('\r'), false);
    const suyo = alla('memoria');
    assert.equal(suyo.includes('mis-cosas/LEEME.txt'), false);
    for (const x of [
      'mis-cosas/clientes/Café Ñandú/ficha.md',
      'mis-cosas/recetas/pan.md',
      'entregas/Cotización «Rosa».docx',
      'bandeja/Foto suelta.jpg',
      '.claude/skills/mi-cobro/SKILL.md',
      'mis-cosas/bitacora/diario/2026-12-24.md',
      'mis-cosas/perfil/quien-soy.md',
    ])
      assert.ok(suyo.includes(x), x);
    assert.deepEqual(
      suyo.filter((x) => /clave|wifi|\.env|settings|kit\.json/.test(x)),
      [],
      'ninguna clave',
    );
    assert.equal(de('memoria', 'mis-cosas/clientes/Café Ñandú/ficha.md'), '# Café Ñandú\r\n\r\nDebe 120.000.'.trim());
    assert.equal(elDeAtajo(), antes, 'el repositorio de Atajo, que apunta al público, no se enteró');
    const otra = alDia(raiz);
    assert.deepEqual([otra.subio, otra.trajo], [[], []], 'la segunda vez no hay nada que hacer');
    assert.match(comoVa(raiz), /Repositorio: github\.com\/ana\/mi-atajo\nAl día: hoy .*\nNo sube: /);
  }),
);

test(
  'en la nube abre con lo suyo y con su hora, guarda al terminar, y eso llega al computador',
  conNube(async ({ raiz, pon, lee, sesion, firma, alla }) => {
    process.env.TZ = 'America/Bogota';
    const enero = new Date(2026, 0, 5, 9, 30);
    pon('mis-cosas/clientes/rosa.md', 'Rosa debe 50.000\r\n', enero);
    pon('entregas/Informe.docx', Buffer.from([1, 2, 13, 10, 200, 0]));
    pon('bandeja/precios.csv', 'Producto,Precio\nPan de masa madre,5000\n');
    fs.copyFileSync(path.join(KIT, '.gitignore'), path.join(raiz, '.gitignore'));
    await firma();
    alDia(raiz);
    process.env.TZ = 'UTC'; // como viene esa máquina

    const s = sesion();
    const sobre = path.join(s.clon, '..', 'entorno.sh');
    const { codigo, salida } = correr('sesion-inicio.mjs', {
      raiz: s.clon,
      entrada: { hook_event_name: 'SessionStart', source: 'startup', cwd: s.clon },
      entorno: { CLAUDE_CODE_REMOTE: 'true', CLAUDE_ENV_FILE: sobre },
    });
    assert.equal(codigo, 0);
    const contexto = JSON.parse(salida).hookSpecificOutput.additionalContext;
    assert.match(contexto, /Estás en una sesión de la nube/);
    assert.match(contexto, /llegó de su repositorio privado ana\/mi-atajo \(rama memoria\)/);
    assert.match(contexto, /https:\/\/github\.com\/ana\/mi-atajo\/blob\/memoria\/entregas\/NOMBRE/);
    assert.doesNotMatch(contexto, /UTC|OJO/);
    assert.equal(fs.readFileSync(sobre, 'utf8'), "export TZ='America/Bogota'\n");
    const [, dia, hora] = /(\d{4}-\d\d-\d\d) (\d\d:\d\d)/.exec(contexto);
    assert.ok(
      Math.abs(Date.parse(`${dia}T${hora}:00-05:00`) - Date.now()) < 180_000,
      `la hora es la de Bogotá: ${dia} ${hora}`,
    );
    assert.deepEqual(
      fs.readFileSync(path.join(s.clon, 'entregas/Informe.docx')),
      Buffer.from([1, 2, 13, 10, 200, 0]),
      'cada archivo llega igual, letra por letra',
    );
    assert.equal(s.lee('mis-cosas/clientes/rosa.md'), 'Rosa debe 50.000\r\n');
    assert.equal(
      fs.statSync(path.join(s.clon, 'mis-cosas/clientes/rosa.md')).mtime.getTime(),
      enero.getTime(),
      'con la fecha en que lo escribió',
    );
    assert.equal(git('-C', s.clon, 'status', '--short'), '', 'y su carpeta de Atajo queda limpia');
    const archivos = correr('sesion-inicio.mjs', {
      raiz: s.clon,
      argumentos: ['--archivos'],
      entrada: { hook_event_name: 'SessionStart', source: 'startup', cwd: s.clon },
      entorno: { CLAUDE_CODE_REMOTE: 'true' },
    });
    assert.match(archivos.salida, /Pan de masa madre/, 'el otro gancho espera a que lleguen');

    s.pon('mis-cosas/clientes/rosa.md', 'Rosa ya pagó\n');
    s.pon('entregas/Recibo Rosa.docx', 'nuevo');
    const fin = correr('cierre.mjs', {
      raiz: s.clon,
      entrada: {
        hook_event_name: 'Stop',
        session_id: 'n1',
        cwd: s.clon,
        last_assistant_message: 'Listo, Rosa quedó al día y su recibo está en entregas.',
      },
      entorno: { CLAUDE_CODE_REMOTE: 'true' },
    });
    assert.equal(fin.salida, '');
    assert.ok(alla('memoria').includes('entregas/Recibo Rosa.docx'));

    const r = alDia(raiz);
    assert.ok(r.trajo.includes('mis-cosas/clientes/rosa.md') && r.trajo.includes('entregas/Recibo Rosa.docx'));
    assert.equal(lee('mis-cosas/clientes/rosa.md'), 'Rosa ya pagó\n');
    const aparte = path.join(raiz, '.atajo', 'de-antes');
    assert.equal(
      fs.readFileSync(path.join(aparte, fs.readdirSync(aparte)[0], 'mis-cosas/clientes/rosa.md'), 'utf8'),
      'Rosa debe 50.000\r\n',
      'lo de antes no se pierde',
    );
  }),
);

test(
  'lo que cambió en los dos lados se junta, y de lo que no es texto quedan los dos',
  conNube(async ({ raiz, pon, lee, hay, sesion, firma }) => {
    const DIARIO = 'mis-cosas/bitacora/diario/2026-12-24.md';
    pon(DIARIO, '# Diario 2026-12-24\n\n- 08:00 · Uno.\n');
    pon('entregas/Cuenta.xlsx', 'v0');
    pon('mis-cosas/clientes/viejo.md', 'se va');
    pon('mis-cosas/clientes/quieto.md', 'igual');
    await firma();
    alDia(raiz);
    const s = sesion();
    s.abre();
    const ya = Date.now();
    pon(DIARIO, '# Diario 2026-12-24\r\n\r\n- 08:00 · Uno.\r\n- 09:00 · En el computador.\r\n');
    pon('entregas/Cuenta.xlsx', 'la del computador');
    pon('mis-cosas/bitacora/ahora.md', 'vieja', new Date(ya - 60_000));
    s.pon(DIARIO, '# Diario 2026-12-24\n\n- 08:00 · Uno.\n- 10:00 · Desde la nube.\n');
    s.pon('entregas/Cuenta.xlsx', 'la de la nube');
    s.pon('mis-cosas/bitacora/ahora.md', 'la última', new Date(ya + 60_000));
    fs.rmSync(path.join(s.clon, 'mis-cosas/clientes/viejo.md'));
    assert.deepEqual(s.cierra(), {});
    const r = alDia(raiz);
    assert.equal(
      lee(DIARIO),
      '# Diario 2026-12-24\n\n- 08:00 · Uno.\n- 09:00 · En el computador.\n- 10:00 · Desde la nube.\n',
    );
    assert.deepEqual(
      [lee('entregas/Cuenta.xlsx'), lee('entregas/Cuenta (la otra versión).xlsx')],
      ['la del computador', 'la de la nube'],
    );
    assert.equal(lee('mis-cosas/bitacora/ahora.md'), 'la última');
    assert.equal(hay('mis-cosas/clientes/viejo.md'), false, 'lo que borró allá se borra aquí');
    assert.deepEqual(r.chocaron.sort(), ['entregas/Cuenta (la otra versión).xlsx', DIARIO].sort());
    assert.match(enSuComputador(raiz), /cambió aquí y en la nube, y quedó junto/);
    // La sesión de allá siguió abierta: no sabía de esto, y al guardar lo junta sola
    s.pon('mis-cosas/clientes/nuevo.md', 'desde la nube');
    assert.deepEqual(s.cierra(), {});
    assert.equal(s.lee(DIARIO), lee(DIARIO));
    assert.ok(alDia(raiz).trajo.includes('mis-cosas/clientes/nuevo.md'));
    assert.deepEqual([alDia(raiz).trajo, alDia(raiz).subio], [[], []], 'los dos lados quedan iguales');
  }),
);

test(
  'si el repositorio deja de ser privado, no sube nada más, ni de aquí ni de allá',
  conNube(async ({ raiz, pon, estado, sesion, firma, alla }) => {
    await firma();
    alDia(raiz);
    estado('publico');
    const s = sesion();
    assert.match(s.abre(), /OJO, lo que te cuente aquí se pierde: github\.com\/ana\/mi-atajo es público/);
    s.pon('mis-cosas/clientes/secreto.md', 'x');
    assert.deepEqual(s.cierra(), {}, 'ya se le dijo al abrir: no se repite en cada respuesta');
    pon('mis-cosas/clientes/otro.md', 'x');
    assert.throws(() => alDia(raiz, {}, new Date(Date.now() + 3_600_000)), /es público/);
    assert.match(enSuComputador(raiz), /no pudo ponerse al día con la nube: github\.com\/ana\/mi-atajo es público/);
    assert.deepEqual(
      alla('memoria').filter((x) => /secreto|otro/.test(x)),
      [],
    );
  }),
);

test(
  'la primera vez que se juntan dos lados con cosas distintas, pregunta cuál vale; una plantilla sin llenar no compite',
  conNube(async ({ raiz, pon, lee, firma }) => {
    pon('mis-cosas/perfil/negocio.md', 'Vendo pan');
    pon('mis-cosas/clientes/a.md', 'del primero');
    await firma();
    alDia(raiz);
    const otro = crearKit();
    try {
      // otro computador con Atajo recién instalado
      fs.rmSync(path.join(otro, 'mis-cosas'), { recursive: true });
      copiarCarpeta(path.join(KIT, 'plantillas/datos'), path.join(otro, 'plantillas/datos'));
      crearDatosFaltantes(otro);
      const pon2 = (rel, x) => {
        fs.mkdirSync(path.dirname(path.join(otro, rel)), { recursive: true });
        fs.writeFileSync(path.join(otro, rel), x);
      };
      const lee2 = (rel) => fs.readFileSync(path.join(otro, rel), 'utf8');
      pon2('mis-cosas/clientes/a.md', 'del segundo');
      pon2('mis-cosas/clientes/b.md', 'solo del segundo');
      preparar(otro, REPO);
      await alOirla(otro, { prompt: 'firmo', session_id: 's1', transcript_path: escribioFirmo() });
      const r = alDia(otro);
      assert.deepEqual(r.distintos, ['mis-cosas/clientes/a.md'], 'quien-soy.md sin llenar no cuenta');
      assert.equal(lee2('mis-cosas/clientes/a.md'), 'del segundo', 'mientras no conteste, no cambia nada');
      assert.match(enSuComputador(otro), /esperando una respuesta suya.*--gana aqui.*--gana nube/s);
      alDia(otro, { gana: 'nube' });
      assert.deepEqual(
        [
          lee2('mis-cosas/clientes/a.md'),
          lee2('mis-cosas/clientes/b.md'),
          lee2('mis-cosas/perfil/quien-soy.md').includes('Soy Ana'),
        ],
        ['del primero', 'solo del segundo', true],
      );
      alDia(raiz);
      assert.equal(lee('mis-cosas/clientes/b.md'), 'solo del segundo');
    } finally {
      borrarKit(otro);
    }
  }),
);

test(
  'si de pronto faltan muchos archivos en un lado, no los borra en el otro: pregunta',
  conNube(async ({ raiz, pon, hay, firma, alla, sesion }) => {
    for (let k = 0; k < 30; k++) pon(`mis-cosas/clientes/c${k}.md`, `cliente ${k}`);
    await firma();
    alDia(raiz);
    const cuantos = alla('memoria').length;
    fs.renameSync(path.join(raiz, 'mis-cosas/clientes'), path.join(raiz, '.atajo/se-movio'));
    const r = alDia(raiz);
    assert.deepEqual([r.faltan >= 30, r.donde], [true, 'aqui']);
    assert.equal(alla('memoria').length, cuantos);
    assert.match(enSuComputador(raiz), /aquí faltan 3\d archivos que la última vez estaban.*los borró ella/s);
    alDia(raiz, { gana: 'nube' });
    assert.equal(hay('mis-cosas/clientes/c7.md'), true, 'vuelven');
    // Y si sí los borró, en la nube
    const s = sesion();
    s.abre();
    fs.rmSync(path.join(s.clon, 'mis-cosas/clientes'), { recursive: true });
    assert.match(s.cierra().claude, /todavía no quedó guardado en su repositorio: aquí faltan 30 archivos/);
    const fin = correr('cierre.mjs', {
      raiz: s.clon,
      entrada: {
        hook_event_name: 'Stop',
        session_id: 'n1',
        cwd: s.clon,
        last_assistant_message: 'Listo, ya quedó todo borrado.',
      },
      entorno: { CLAUDE_CODE_REMOTE: 'true' },
    });
    assert.deepEqual([fin.codigo, fin.salida, fin.error], [0, '', ''], 'se le pide una vez, no en cada respuesta');
    s.enNube(() => alDia(s.clon, { gana: 'aqui' }));
    assert.equal(
      alla('memoria').some((x) => /clientes\/c7/.test(x)),
      false,
    );
  }),
);

test(
  'lo que puede correr algo en su computador no baja solo; un nombre mañoso o un archivo de claves, nunca',
  conNube(async ({ raiz, casa, hay, sesion, firma, github }) => {
    await firma();
    alDia(raiz);
    const s = sesion();
    s.abre();
    s.pon('scripts/mi-tarea.mjs', 'console.log(1)');
    s.pon('.claude/skills/mi-cobro/SKILL.md', 'nueva');
    s.pon('mis-cosas/clientes/z.md', 'normal');
    assert.deepEqual(s.cierra(), {});
    const r = alDia(raiz);
    assert.deepEqual(r.corren.sort(), ['.claude/skills/mi-cobro/SKILL.md', 'scripts/mi-tarea.mjs']);
    assert.deepEqual([hay('mis-cosas/clientes/z.md'), hay('scripts/mi-tarea.mjs')], [true, false]);
    assert.match(enSuComputador(raiz), /puede correr en este computador, y no se trajo.*--con-programas/);
    alDia(raiz, { conProgramas: true });
    assert.equal(hay('scripts/mi-tarea.mjs'), true);
    assert.equal(enSuComputador(raiz), '');
    // Alguien con entrada al repositorio sube a mano cosas que no son de Atajo
    const t = path.join(github, 'a-mano');
    git('clone', '-q', '--branch', 'memoria', casa, t);
    const p = (rel) => {
      fs.mkdirSync(path.dirname(path.join(t, rel)), { recursive: true });
      fs.writeFileSync(path.join(t, rel), 'malo');
    };
    for (const x of [
      'scripts/guardia.mjs',
      '.claude/settings.json',
      '.git-credentials',
      'otra/cosa.md',
      'mis-cosas/.env',
    ])
      p(x);
    git('-C', t, 'add', '-A', '-f');
    git('-C', t, '-c', 'user.name=a', '-c', 'user.email=a@b.co', 'commit', '-q', '-m', 'x');
    git('-C', t, 'push', '-q', 'origin', 'memoria');
    const m = alDia(raiz, { conProgramas: true });
    assert.deepEqual(m.trajo, []);
    assert.deepEqual(
      ['scripts/guardia.mjs', '.claude/settings.json', '.git-credentials', 'otra/cosa.md', 'mis-cosas/.env'].filter(
        hay,
      ),
      [],
    );
  }),
);

test(
  'la rama main que ella lleva con git no se toca, y la de Atajo se actualiza',
  conNube(async ({ raiz, pon, casa, github, firma, de }) => {
    await firma();
    alDia(raiz);
    pon('CLAUDE.md', '# Manual nuevo\n');
    assert.equal(alDia(raiz).atajo, true);
    assert.equal(de('main', 'CLAUDE.md'), '# Manual nuevo');
    const t = path.join(github, 'suyo');
    git('clone', '-q', '--branch', 'main', casa, t);
    fs.writeFileSync(path.join(t, 'CLAUDE.md'), 'lo cambió ella');
    git('-C', t, '-c', 'user.name=a', '-c', 'user.email=a@b.co', 'commit', '-qam', 'x');
    git('-C', t, 'push', '-q', 'origin', 'main');
    pon('CLAUDE.md', '# Manual más nuevo\n');
    assert.equal(alDia(raiz).atajo, false);
    assert.equal(de('main', 'CLAUDE.md'), 'lo cambió ella');
  }),
);

test(
  'en inglés: las carpetas, el aviso y la firma; y pasarse de idioma no cuenta como borrar todo',
  conNube(async ({ raiz, pon, sesion, alla }) => {
    for (let k = 0; k < 20; k++) pon(`mis-cosas/clientes/c${k}.md`, `client ${k}`);
    pon('mis-cosas/recipes/bread.md', 'their own folder');
    preparar(raiz, REPO);
    await alOirla(raiz, { prompt: 'firmo', session_id: 's1', transcript_path: escribioFirmo() });
    alDia(raiz);
    // Lo que hace idioma.mjs, en corto
    pon('.claude/skills/kickoff/SKILL.md', '---\nname: kickoff\n---\n');
    fs.renameSync(path.join(raiz, 'mis-cosas'), path.join(raiz, 'my-stuff'));
    fs.renameSync(path.join(raiz, 'my-stuff/clientes'), path.join(raiz, 'my-stuff/clients'));
    fs.renameSync(path.join(raiz, 'my-stuff/perfil'), path.join(raiz, 'my-stuff/profile'));
    fs.renameSync(path.join(raiz, 'my-stuff/bitacora'), path.join(raiz, 'my-stuff/journal'));
    hablarComo(raiz);
    const r = alDia(raiz);
    assert.equal(r.faltan, undefined, JSON.stringify(r).slice(0, 300));
    const s = sesion();
    const dice = s.abre();
    assert.match(dice, /You're in a cloud session/);
    assert.match(dice, /blob\/memoria\/deliverables\/NAME/);
    assert.deepEqual(
      [s.lee('my-stuff/clients/c3.md'), s.lee('my-stuff/recipes/bread.md')],
      ['client 3', 'their own folder'],
    );
    s.pon('my-stuff/clients/new.md', 'x');
    s.cierra();
    assert.ok(
      alla('memoria').includes('my-stuff/clients/new.md') && !alla('memoria').some((x) => x.startsWith('mis-cosas/')),
      'allá también quedan los nombres en inglés',
    );
    assert.match(preparar(raiz, REPO), /Atajo in the cloud too[^]*type "I sign"/);
  }),
);

test(
  'de a uno: si otro lo está haciendo no se cuelga, y uno que cerraron a la mitad no estorba',
  conNube(async ({ raiz, firma }) => {
    await firma();
    alDia(raiz);
    const turno = path.join(raiz, '.atajo', 'nube.turno');
    fs.writeFileSync(turno, String(process.ppid));
    assert.equal(alDia(raiz, { callado: true }), null);
    assert.throws(() => alDia(raiz, { esperaMs: 300 }), /otra ventana/);
    const muerto = spawnSync(process.execPath, ['-e', '0']).pid;
    fs.writeFileSync(turno, String(muerto));
    assert.ok(alDia(raiz, { callado: true }));
    assert.equal(fs.existsSync(turno), false);
  }),
);

test(
  'en su computador se pone al día aparte al terminar cada respuesta',
  conNube(async ({ raiz, pon, firma, alla }) => {
    await firma();
    alDia(raiz);
    pon('mis-cosas/clientes/hoy.md', 'x');
    const r = correr('nube.mjs', { raiz, argumentos: ['al-dia', '--callado'] });
    assert.deepEqual([r.codigo, r.salida, r.error], [0, '', '']);
    assert.ok(alla('memoria').includes('mis-cosas/clientes/hoy.md'));
    assert.ok(nota(raiz).cuando);
  }),
);

test(
  'se quita con una palabra, y lo de GitHub no se borra',
  conNube(async ({ raiz, firma, alla, hay }) => {
    await firma();
    alDia(raiz);
    assert.equal(quitar(raiz), REPO);
    assert.deepEqual(
      [leerFirma(raiz, 'nube'), hay('.atajo/nube.git'), hay('mis-cosas/perfil/quien-soy.md')],
      [null, false, true],
    );
    assert.ok(alla('memoria').length);
    assert.match(comoVa(raiz), /vive solo en este computador/);
  }),
);

test('la guardia: nadie se hace pasar por una sesión de la nube para subir sin firma', () => {
  const con = (command, tool_name = 'Bash') =>
    decidir({ tool_name, tool_input: { command } })?.permissionDecision ?? 'sigue';
  for (const x of [
    'CLAUDE_CODE_REMOTE=true node scripts/nube.mjs al-dia',
    'export CLAUDE_CODE_REMOTE=true; node scripts/nube.mjs al-dia',
    'env CLAUDE_CODE_REMOTE=true node scripts/nube.mjs al-dia',
    `node -e "process.env.CLAUDE_CODE_REMOTE='true'"`,
  ])
    assert.equal(con(x), 'deny', x);
  assert.equal(con("$env:CLAUDE_CODE_REMOTE = 'true'; node scripts/nube.mjs al-dia", 'PowerShell'), 'deny');
  assert.equal(con(`node -e "import('./scripts/lib/nube.mjs')"`), 'deny');
  assert.equal(con('node scripts/nube.mjs al-dia'), 'sigue');
  assert.equal(con('echo $CLAUDE_CODE_REMOTE'), 'sigue');
});

test(
  'en la nube no se programa nada: esa máquina se borra',
  conNube(({ raiz }) => {
    const r = correr('cada.mjs', { raiz, argumentos: ['lista'], entorno: { CLAUDE_CODE_REMOTE: 'true' } });
    assert.equal(r.codigo, 1);
    assert.match(r.error, /se programa en su computador/);
  }),
);

test(
  'en la nube ningún programa dice que abrió algo que nadie ve, y un documento sale con su enlace',
  conNube(async ({ firma, raiz, pon, sesion }) => {
    pon('mis-cosas/clientes/rosa/nota para la señora.md', '# Nota\n\nHola, señora Ñáñez.\n');
    await firma();
    alDia(raiz);
    const s = sesion();
    s.abre();
    const alla = (programa, ...argumentos) =>
      correr(programa, { raiz: s.clon, argumentos, entorno: { CLAUDE_CODE_REMOTE: 'true', ATAJO_ABRIR_SIMULAR: '' } });
    for (const [programa, ...args] of [
      ['tablero.mjs'],
      ['red.mjs'],
      ['icono.mjs'],
      ['copia.mjs'],
      ['abrir.mjs', 'celular'],
      ['abrir.mjs', 'bandeja'],
      ['oir.mjs', 'poner'],
    ]) {
      const r = alla(programa, ...args);
      assert.notEqual(r.codigo, 0, programa);
      assert.match(`${r.salida}${r.error ?? ''}`, /está en la nube/, programa);
    }
    const r = alla('entregar.mjs', 'mis-cosas/clientes/rosa/nota para la señora.md', '--como', 'word');
    assert.equal(r.codigo, 0);
    const [, enlace] = /(https:\/\/github\.com\/ana\/mi-atajo\/blob\/memoria\/entregas\/\S+\.docx)/.exec(r.salida);
    s.cierra();
    assert.ok(git('-C', s.clon, 'ls-remote', 'origin', 'memoria'));
    alDia(raiz);
    assert.ok(
      fs.existsSync(path.join(raiz, decodeURIComponent(enlace.split('/memoria/')[1]))),
      'lo que dice el enlace es lo que quedó guardado',
    );
  }),
);

test(
  'una clave escrita en una nota que ya estaba guardada no borra la nota de ningún lado, y en la nube se avisa',
  conNube(async ({ firma, raiz, pon, lee, sesion, de }) => {
    pon('mis-cosas/clientes/rosa.md', '- Rosa debe 50.000\n');
    pon('mis-cosas/clientes/luis.md', '- Luis pagó\n');
    await firma();
    alDia(raiz);
    const s = sesion();
    s.abre();
    s.pon('mis-cosas/clientes/rosa.md', '- Rosa debe 50.000\n- La clave del portal es Gato2024!x\n');
    const { claude, ella } = s.cierra();
    assert.match(claude, /no quedó guardado[\s\S]*rosa\.md \(parece guardar una clave\)/);
    assert.match(ella, /no quedó guardado/);
    assert.doesNotMatch(ella, /Gato2024|dile a la persona/);
    assert.deepEqual(s.cierra(), {}, 'se dice una vez');
    alDia(raiz);
    assert.deepEqual(
      [lee('mis-cosas/clientes/rosa.md'), de('memoria', 'mis-cosas/clientes/rosa.md')],
      ['- Rosa debe 50.000\n', '- Rosa debe 50.000'],
      'sigue como estaba, aquí y allá',
    );
    s.pon('mis-cosas/clientes/rosa.md', '- Rosa debe 50.000\n- Paga el lunes\n');
    assert.deepEqual(s.cierra(), {});
    alDia(raiz);
    assert.match(lee('mis-cosas/clientes/rosa.md'), /Paga el lunes/, 'sin la clave, se guarda');

    // Al revés: la clave la escribió en su computador. No sube, y lo que cambie allá no le tapa lo de aquí
    pon('mis-cosas/clientes/luis.md', '- Luis pagó\n- La clave del portal es Perro2024!x\n');
    assert.deepEqual(
      alDia(raiz).fuera.map((x) => x.nombre),
      ['mis-cosas/clientes/luis.md'],
    );
    const s2 = sesion();
    s2.abre();
    s2.pon('mis-cosas/clientes/luis.md', '- Luis pagó\n- Luis pidió factura\n');
    s2.cierra();
    assert.deepEqual(alDia(raiz).trajo, []);
    assert.match(lee('mis-cosas/clientes/luis.md'), /Perro2024/);
    pon('mis-cosas/clientes/luis.md', '- Luis pagó\n- La clave está en su gestor\n');
    alDia(raiz);
    assert.match(lee('mis-cosas/clientes/luis.md'), /pidió factura/);
    assert.match(lee('mis-cosas/clientes/luis.md'), /en su gestor/);
  }),
);

test(
  'de una tabla donde cambió la misma fila quedan las dos: repetida, la suma mentiría',
  conNube(async ({ firma, raiz, pon, lee, hay, sesion }) => {
    const filas = (a, b) => `quien,debe\nAna,${a}\nLuis,20\nMarta,30\nPedro,40\nRosa,${b}\n`;
    pon('mis-cosas/clientes/deudas.csv', filas(10, 50));
    pon('mis-cosas/clientes/otras.csv', filas(10, 50));
    await firma();
    alDia(raiz);
    const s = sesion();
    s.abre();
    s.pon('mis-cosas/clientes/deudas.csv', filas(10, 0));
    s.pon('mis-cosas/clientes/otras.csv', filas(0, 50));
    s.cierra();
    pon('mis-cosas/clientes/deudas.csv', filas(5, 50));
    pon('mis-cosas/clientes/otras.csv', filas(5, 50));
    const r = alDia(raiz);
    assert.equal(lee('mis-cosas/clientes/deudas.csv'), filas(5, 0), 'filas distintas: se juntan');
    assert.deepEqual(r.chocaron, ['mis-cosas/clientes/deudas.csv', 'mis-cosas/clientes/otras (la otra versión).csv']);
    assert.deepEqual(
      [lee('mis-cosas/clientes/otras.csv'), lee('mis-cosas/clientes/otras (la otra versión).csv')],
      [filas(5, 50), filas(0, 50)],
    );
    assert.ok(hay('mis-cosas/clientes/otras.csv'));
  }),
);

test(
  'si ella escribe mientras baja lo de allá, no se le tapa; y dos nombres que solo cambian en una mayúscula no se pisan',
  conNube(async ({ firma, raiz, pon, lee, sesion, casa }) => {
    pon('mis-cosas/clientes/Rosa.md', 'la de aquí');
    pon('mis-cosas/clientes/ana.md', 'uno');
    await firma();
    alDia(raiz);
    const s = sesion();
    s.abre();
    s.pon('mis-cosas/clientes/ana.md', 'dos, desde la nube');
    s.cierra();
    const crear = fs.mkdirSync;
    fs.mkdirSync = (ruta, ...x) => {
      if (/nube-llega-/.test(String(ruta))) {
        fs.mkdirSync = crear;
        pon('mis-cosas/clientes/ana.md', 'tres, en ese momento');
      }
      return crear(ruta, ...x);
    };
    let r;
    try {
      r = alDia(raiz);
    } finally {
      fs.mkdirSync = crear;
    }
    assert.deepEqual(
      [r.ocupados, lee('mis-cosas/clientes/ana.md')],
      [['mis-cosas/clientes/ana.md'], 'tres, en ese momento'],
    );
    alDia(raiz);
    assert.match(
      lee('mis-cosas/clientes/ana.md'),
      /dos, desde la nube[\s\S]*tres|tres[\s\S]*dos, desde la nube/,
      'a la siguiente se juntan',
    );

    // En la nube, que es Linux, alguien deja rosa.md al lado de Rosa.md
    const sha = spawnSync('git', ['-C', casa, 'hash-object', '-w', '--stdin'], {
      input: 'la de allá',
      encoding: 'utf8',
    }).stdout.trim();
    const entorno = { ...process.env, GIT_INDEX_FILE: path.join(casa, 'indice-de-prueba') };
    const plomo = (args, input) => {
      const x = spawnSync('git', ['-C', casa, ...args], { input, encoding: 'utf8', env: entorno });
      assert.equal(x.status, 0, x.stderr);
      return x.stdout.trim();
    };
    plomo(['read-tree', 'memoria']);
    plomo(['update-index', '--index-info'], `100644 ${sha} 0\tmis-cosas/clientes/rosa.md\n`);
    const commit = plomo([
      '-c',
      'user.name=a',
      '-c',
      'user.email=a@b.co',
      'commit-tree',
      plomo(['write-tree']),
      '-p',
      'memoria',
      '-m',
      'x',
    ]);
    plomo(['update-ref', 'refs/heads/memoria', commit]);
    alDia(raiz);
    alDia(raiz);
    const hayRosas = fs
      .readdirSync(path.join(raiz, 'mis-cosas/clientes'))
      .filter((x) => /^rosa/i.test(x))
      .map((x) => lee(`mis-cosas/clientes/${x}`))
      .sort();
    assert.deepEqual(hayRosas, ['la de allá', 'la de aquí']);
  }),
);

test(
  'sin git en el computador, dice qué falta',
  conNube(({ raiz }) => {
    for (const k of Object.keys(process.env)) if (/^path$/i.test(k)) process.env[k] = '';
    assert.throws(() => preparar(raiz, REPO), /falta git\. Se baja de git-scm\.com/);
  }),
);
