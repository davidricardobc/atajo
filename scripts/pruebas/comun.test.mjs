import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { crearKit, borrarKit, carpetaTemporal, correr, RAIZ_SCRIPTS } from './ayuda.mjs';
import { spawnSync } from 'node:child_process';
import {
  argumentos,
  copiarCarpeta,
  encontrarRaiz,
  enSeccion,
  enUnaLinea,
  extraerSeccion,
  leerArgumentos,
  leerKit,
  listarArchivos,
  rutaRelativa,
  anotarEnDiario,
  fechaHoy,
} from '../lib/comun.mjs';

test('encuentra la raíz hacia arriba desde una subcarpeta', () => {
  const raiz = crearKit();
  const guardado = process.env.CLAUDE_PROJECT_DIR;
  delete process.env.CLAUDE_PROJECT_DIR;
  try {
    assert.equal(encontrarRaiz([path.join(raiz, 'mis-cosas', 'perfil')]), raiz);
    // Con una pista inútil cae al cwd del proceso: nunca devuelve el kit temporal.
    assert.notEqual(encontrarRaiz([path.join(raiz, '..', 'no-existe-atajo-xyz')]), raiz);
  } finally {
    if (guardado) process.env.CLAUDE_PROJECT_DIR = guardado;
    borrarKit(raiz);
  }
});

test('copia una carpeta entera aunque la ruta lleve tildes, y ningún script usa fs.cpSync, que ahí se cae', () => {
  const base = carpetaTemporal();
  try {
    fs.mkdirSync(path.join(base, 'a/dentro'), { recursive: true });
    for (const f of ['uno.md', 'dentro/dos.md', 'dentro/no.log']) fs.writeFileSync(path.join(base, 'a', f), f);
    copiarCarpeta(path.join(base, 'a'), path.join(base, 'b'), { salvo: (de) => de.endsWith('.log') });
    assert.deepEqual(
      listarArchivos(path.join(base, 'b'))
        .map((x) => rutaRelativa(path.join(base, 'b'), x))
        .sort(),
      ['dentro/dos.md', 'uno.md'],
    );
    copiarCarpeta(path.join(base, 'a/uno.md'), path.join(base, 'c/uno.md'));
    assert.equal(fs.readFileSync(path.join(base, 'c/uno.md'), 'utf8'), 'uno.md');
  } finally {
    borrarKit(base);
  }
  for (const archivo of listarArchivos(RAIZ_SCRIPTS, { extensiones: ['.mjs'] }))
    assert.doesNotMatch(
      fs.readFileSync(archivo, 'utf8').replace(/\/\*\*[\s\S]*?\*\//g, ''),
      /\bfs\.cpSync\(|\bcpSync\b[^;]*\bfrom '(?:node:)?fs'/,
      `${path.basename(archivo)}: usa copiarCarpeta`,
    );
});

test('extrae una sección por título y lee argumentos', () => {
  const cuerpo = extraerSeccion('# P\n\n## Cola\n\n1. a\n2. b\n\n## Del usuario\n\n- c\n', 'Cola');
  assert.deepEqual(cuerpo.filter(Boolean), ['1. a', '2. b']);
  assert.equal(extraerSeccion('# P\n', 'Cola'), null);
  // El título es un texto, no un patrón; puede seguir algo más, pero no a mitad de palabra.
  assert.deepEqual(extraerSeccion('## ¿Qué (de verdad)? *\nx\n## Colas\ny\n## Cola de hoy\nz', '¿Qué (de verdad)?'), [
    'x',
  ]);
  assert.deepEqual(extraerSeccion('## Colas\ny\n## Cola de hoy\nz', 'Cola'), ['z']);
  assert.equal(
    enSeccion('## Colas\n- y\n', 'Co(la', (l) => [...l, '- z']),
    '## Colas\n- y\n\n## Co(la\n\n- z\n',
  );
  assert.equal(enUnaLinea(' uno\r\n\n  dos\u2028tres\u0085cuatro\vcinco\n'), 'uno dos tres cuatro cinco');
  const hay = { sinValor: ['verificar', 'igual', 'ejemplo'], conValor: ['refina', 'vacio'] };
  const { banderas, posicionales } = leerArgumentos(['--raiz', 'C:\\x', 'algo', '--verificar'], hay);
  assert.equal(banderas.raiz, 'C:\\x');
  assert.equal(banderas.verificar, true);
  assert.deepEqual(posicionales, ['algo']);
  assert.deepEqual(leerArgumentos(['--refina=a=b', '--igual', 'texto', '--vacio='], hay), {
    banderas: { refina: 'a=b', igual: true, vacio: '' },
    posicionales: ['texto'],
  });
  // Una opción mal escrita se dice: --ejemplos no puede abrir los datos de verdad.
  assert.throws(() => leerArgumentos(['--ejemplos'], hay), /no conozco la opción --ejemplos\. ¿Querías --ejemplo\?/);
  assert.throws(() => leerArgumentos(['--otra'], hay), /no conozco la opción --otra\. Hay: --verificar, .*--raiz/);
  assert.throws(() => leerArgumentos(['--refina', '--igual'], hay), /--refina necesita un texto/);
});

test('kit.json con valores por defecto, mis-cosas/ajustes.json encima, y lista de archivos con exclusiones', () => {
  const raiz = crearKit();
  try {
    let kit = leerKit(raiz);
    assert.equal(kit.indice.max_lineas, 200);
    assert.deepEqual(kit.indice.excluir, ['archivo', 'plantillas']);
    assert.equal(kit.autonomia, 'equilibrado');
    assert.equal(kit.codex.nivel_por_defecto, 'medium');
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas/ajustes.json'),
      JSON.stringify({
        autonomia: 'prudente',
        firma_en_salidas: false,
        leveling_dia: 'lunes',
        codex: { modelo: 'gpt-x' },
      }),
    );
    kit = leerKit(raiz);
    assert.equal(kit.autonomia, 'prudente', 'lo local manda');
    assert.equal(kit.firma_en_salidas, false);
    assert.equal(kit.leveling_dia, 'lunes');
    assert.equal(kit.codex.modelo, 'gpt-x');
    assert.equal(kit.codex.nivel_por_defecto, 'medium', 'lo anidado se mezcla, no se reemplaza');
    assert.equal(kit.nombre, 'Atajo');
    fs.writeFileSync(path.join(raiz, 'mis-cosas/ajustes.json'), '{ roto');
    assert.equal(leerKit(raiz).autonomia, 'equilibrado', 'mis-cosas/ajustes.json roto no tumba nada');
    const md = listarArchivos(raiz, { extensiones: ['.md'], excluir: ['mis-cosas/archivo'] }).map((a) =>
      rutaRelativa(raiz, a),
    );
    assert.ok(md.includes('mis-cosas/perfil/negocio.md'));
    assert.ok(!md.some((r) => r.startsWith('mis-cosas/archivo/') || r.startsWith('.claude/')));
  } finally {
    borrarKit(raiz);
  }
});

test('anota en el diario creando el encabezado una sola vez', () => {
  const raiz = crearKit();
  try {
    const ruta = anotarEnDiario(raiz, '- 10:00 · primera');
    anotarEnDiario(raiz, '- 10:05 · segunda');
    const texto = fs.readFileSync(ruta, 'utf8');
    assert.equal(texto, `# Diario ${fechaHoy()}\n\n- 10:00 · primera\n- 10:05 · segunda\n`);
  } finally {
    borrarKit(raiz);
  }
});

test('si a la carpeta de Atajo se llega por un enlace, sus programas corren igual: la guardia también', () => {
  const base = carpetaTemporal();
  const [deVerdad, enlace] = ['de verdad', 'enlace'].map((x) => path.join(base, x));
  try {
    copiarCarpeta(path.join(RAIZ_SCRIPTS, 'lib'), path.join(deVerdad, 'scripts', 'lib'));
    fs.copyFileSync(path.join(RAIZ_SCRIPTS, 'guardia.mjs'), path.join(deVerdad, 'scripts', 'guardia.mjs'));
    fs.symlinkSync(deVerdad, enlace, 'junction');
    for (const por of [deVerdad, enlace]) {
      const r = spawnSync(process.execPath, [path.join(por, 'scripts', 'guardia.mjs')], {
        input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git push' }, cwd: base }),
        encoding: 'utf8',
      });
      assert.match(r.stdout, /"permissionDecision":"ask"/, por);
    }
  } finally {
    try {
      fs.unlinkSync(enlace);
    } catch {
      /* no se alcanzó a crear */
    }
    borrarKit(base);
  }
});

test('--help en cualquier comando explica cómo se usa y no hace nada más', () => {
  const raiz = crearKit();
  const foto = () => fs.readdirSync(raiz, { recursive: true }).sort().join('\n');
  try {
    const antes = foto();
    for (const script of [
      'abrir',
      'anotar',
      'chequeos',
      'diario',
      'idioma',
      'indice',
      'medir',
      'memoria',
      'red',
      'revisor',
      'sesion-inicio',
      'sincronizar-skills',
    ]) {
      const r = correr(`${script}.mjs`, { raiz, argumentos: ['--help'] });
      assert.equal(r.codigo, 0, `${script}: ${r.error}`);
      assert.match(r.salida, /^\S.{20,}\n/, script);
      assert.match(r.salida, new RegExp(`scripts/${script}\\.mjs`), `${script} dice cómo se corre`);
      assert.doesNotMatch(r.salida, /^(?:\/\/|import )/m, script);
    }
    assert.equal(foto(), antes);
  } finally {
    borrarKit(raiz);
  }
});

test('con el computador ahogado, lo que ya le había llegado a un hook no se pierde', () => {
  // El proceso pide la entrada con 200 ms de espera y se queda sin turno 500 ms: el reloj suena antes de mirar lo que ya estaba ahí.
  const programa = `const { leerStdinJson } = await import(${JSON.stringify(pathToFileURL(path.join(RAIZ_SCRIPTS, 'lib/comun.mjs')).href)});
    const llega = leerStdinJson({ esperaMs: 200 });
    for (const fin = Date.now() + 500; Date.now() < fin;);
    console.log(JSON.stringify(await llega));`;
  const corre = (input) =>
    spawnSync(process.execPath, ['--input-type=module', '-e', programa], { input, encoding: 'utf8' }).stdout.trim();
  assert.equal(corre('{"prompt":"firmo"}'), '{"prompt":"firmo"}');
  assert.equal(corre(''), '{}', 'y sin nada que leer, sigue sin quedarse esperando');
});

test('un texto que empieza con «/» llega como se escribió, aunque Git Bash lo tome por una ruta suya', (t) => {
  const git = { MSYSTEM: 'MINGW64', EXEPATH: 'C:\\Program Files\\Git\\bin' };
  const llega = [
    'C:/Program Files/Git/health dice la versión',
    '--guardar=C:/Program Files/Git/precios',
    'C:/Users/x',
    'a /b',
  ];
  const escrito = ['/health dice la versión', '--guardar=/precios', 'C:/Users/x', 'a /b'];
  assert.deepEqual(argumentos(llega, git), escrito);
  assert.deepEqual(argumentos(llega, { ...git, EXEPATH: 'C:\\Program Files\\Git' }), escrito);
  assert.deepEqual(argumentos(llega, {}), llega, 'fuera de Git Bash no se toca nada');

  const bash = path.join(process.env.ProgramFiles ?? '', 'Git', 'bin', 'bash.exe');
  if (process.platform !== 'win32' || !fs.existsSync(bash)) return t.diagnostic('aquí no hay Git Bash');
  const base = carpetaTemporal();
  try {
    const comun = pathToFileURL(path.join(RAIZ_SCRIPTS, 'lib', 'comun.mjs')).href;
    fs.writeFileSync(
      path.join(base, 'dice.mjs'),
      `import { leerArgumentos } from '${comun}';\nconsole.log(JSON.stringify(leerArgumentos(undefined, { conValor: ['guardar'] })));\n`,
    );
    const r = spawnSync(bash, ['-c', "node dice.mjs '/health dice la versión' --guardar '/precios, con tabla'"], {
      cwd: base,
      encoding: 'utf8',
      windowsHide: true,
    });
    assert.deepEqual(JSON.parse(r.stdout), {
      banderas: { guardar: '/precios, con tabla' },
      posicionales: ['/health dice la versión'],
    });
  } finally {
    borrarKit(base);
  }
});
