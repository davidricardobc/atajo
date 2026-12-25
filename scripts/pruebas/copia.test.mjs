// Pruebas de la copia de seguridad: que no falte nada, que se pueda traer a otro computador, que no pise y que una copia
// mañosa o dañada no haga nada. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { copiarCarpeta } from '../lib/comun.mjs';
import { carpetaTemporal, correr, RAIZ_SCRIPTS } from './ayuda.mjs';
import { hacerCopia, loSuyo, traerCopia, ultimaCopia } from '../lib/copia.mjs';
import { abrirZip, crearZip, escribirZip } from '../lib/zip.mjs';

const KIT = path.resolve(RAIZ_SCRIPTS, '..');
const VACIA = '<!-- plantilla: sin llenar -->\n# Quién soy\n';
const poner = (raiz, rel, t, fecha) => {
  const r = path.join(raiz, rel);
  fs.mkdirSync(path.dirname(r), { recursive: true });
  fs.writeFileSync(r, t);
  if (fecha) fs.utimesSync(r, fecha, fecha);
  return r;
};
const lee = (raiz, rel) => fs.readFileSync(path.join(raiz, rel), 'utf8');
const HACE = new Date(2026, 10, 3, 8, 30, 20);

/** Un Atajo recién instalado, con sus plantillas sin llenar. */
function nuevo(base, nombre, cajon = 'mis-cosas') {
  const raiz = path.join(base, nombre);
  poner(raiz, 'kit.json', '{"nombre":"Atajo"}');
  poner(raiz, 'CLAUDE.md', '# Atajo\n');
  copiarCarpeta(path.join(KIT, 'plantillas/datos'), path.join(raiz, 'plantillas/datos'));
  if (cajon === 'mis-cosas') poner(raiz, 'mis-cosas/perfil/quien-soy.md', VACIA);
  else poner(raiz, 'my-stuff/profile/about-me.md', VACIA);
  return raiz;
}
const SUYO = {
  'mis-cosas/perfil/quien-soy.md': '# Quién soy\n\n- Nombre completo: Camila Peña\n',
  'mis-cosas/perfil/manual.md': '# Manual de Camila\n\n## Cómo hablarme\n\n- De tú\n',
  'mis-cosas/ajustes.json': '{ "abrir": "tablero" }\n',
  'mis-cosas/bitacora/pendientes.md': '# Pendientes\n\n## Cola\n\n1. Cobrar\n',
  'mis-cosas/bitacora/diario/2026-11-03.md': '- 08:30 · Hola\n',
  'mis-cosas/clientes/panaderia-trigal/contrato señora Ñáñez (firmado).pdf': Buffer.from([0, 1, 2, 255, 254, 13, 10]),
  'mis-cosas/mensajes/precios.md': '# Precios\n\nHola\n',
  'entregas/2026-11-03-trigal-propuesta-v1.docx': crypto.randomBytes(5000),
  'bandeja/ventas 📈.csv': 'a,b\n1,2\n',
  '.claude/skills/mi-cotizar/SKILL.md': '---\nname: mi-cotizar\ndescription: x\n---\n',
  'scripts/mi-sumar.mjs': 'console.log(1)\n',
};
/** Corre con un computador de mentira: sus Documentos y su carpeta de Claude Code. */
function conComputador(hacer) {
  const base = fs.realpathSync.native(carpetaTemporal(true));
  const antes = [process.env.ATAJO_DOCUMENTOS, process.env.CLAUDE_CONFIG_DIR];
  process.env.ATAJO_DOCUMENTOS = path.join(base, 'Documentos');
  process.env.CLAUDE_CONFIG_DIR = path.join(base, 'claude');
  fs.mkdirSync(process.env.ATAJO_DOCUMENTOS);
  const deCamila = () => {
    const raiz = nuevo(base, 'viejo');
    for (const [rel, t] of Object.entries(SUYO)) poner(raiz, rel, t, HACE);
    poner(
      process.env.CLAUDE_CONFIG_DIR,
      `projects/${raiz.replace(/[^a-zA-Z0-9]/g, '-')}/memory/MEMORY.md`,
      '- Prefiere las mañanas\n',
    );
    return raiz;
  };
  try {
    return hacer(base, deCamila);
  } finally {
    fs.rmSync(path.dirname(base), { recursive: true, force: true });
    for (const [k, v] of [
      ['ATAJO_DOCUMENTOS', antes[0]],
      ['CLAUDE_CONFIG_DIR', antes[1]],
    ])
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  }
}

test('la copia lleva todo lo suyo y en un computador nuevo queda igual, byte por byte y con sus fechas', () =>
  conComputador((base, deCamila) => {
    const raiz = deCamila();
    // Lo que hizo ella por su cuenta dentro de mis-cosas/ también es suyo, aunque Atajo no conozca esa carpeta
    const PROPIO = { 'mis-cosas/recetas/pan de la abuela.md': 'harina', 'mis-cosas/ideas sueltas.txt': 'una idea' };
    for (const [rel, t] of Object.entries(PROPIO)) poner(raiz, rel, t, HACE);
    poner(raiz, 'mis-cosas/proyectos/web/.env', 'CLAVE=1');
    poner(raiz, 'mis-cosas/proyectos/web/node_modules/x/index.js', '1');
    poner(raiz, 'scripts/anotar.mjs', '// del kit');
    const c = hacerCopia(raiz, { ahora: new Date(2026, 11, 23, 9) });
    assert.equal(path.basename(c.ruta), 'Atajo de Camila 2026-12-23.zip');
    assert.deepEqual(c.fuera, [{ nombre: 'mis-cosas/proyectos/web/.env', porque: 'guarda claves' }]);
    assert.equal(ultimaCopia(raiz).archivos, c.archivos);
    const z = abrirZip(c.ruta);
    assert.match(z.texto('LEEME.txt'), /Lo de Camila al 2026-12-23[\s\S]*trae mi copia/);
    assert.ok(!z.nombres.some((x) => /node_modules|\.env|anotar\.mjs|kit\.json/.test(x.nombre)));
    z.cerrar();
    assert.equal(
      path.basename(hacerCopia(raiz, { ahora: new Date(2026, 11, 23, 10) }).ruta),
      'Atajo de Camila 2026-12-23 (2).zip',
      'no pisa la de la mañana',
    );

    const otro = nuevo(base, 'computador nuevo');
    const r = traerCopia(otro, c.ruta);
    assert.deepEqual(
      [r.hecho, r.distintos, r.fuera],
      [true, [], []],
      'lo que está sin llenar cede el puesto sin preguntar',
    );
    assert.deepEqual(
      [r.corren, fs.existsSync(path.join(otro, '.claude'))],
      [['.claude/skills/mi-cotizar/SKILL.md', 'scripts/mi-sumar.mjs'], false],
      'lo que corre algo espera a que ella diga que la copia es suya',
    );
    assert.deepEqual(traerCopia(otro, c.ruta, { conProgramas: true }).nuevos, r.corren);
    for (const [rel, t] of Object.entries({ ...SUYO, ...PROPIO })) {
      assert.ok(fs.readFileSync(path.join(otro, rel)).equals(Buffer.from(t)), rel);
      assert.equal(fs.statSync(path.join(otro, rel)).mtimeMs, HACE.getTime(), `la fecha de ${rel}`);
    }
    assert.equal(
      lee(process.env.CLAUDE_CONFIG_DIR, `projects/${otro.replace(/[^a-zA-Z0-9]/g, '-')}/memory/MEMORY.md`),
      '- Prefiere las mañanas\n',
    );
    assert.deepEqual(
      [
        traerCopia(otro, c.ruta).corren,
        traerCopia(otro, c.ruta).nuevos,
        fs.existsSync(path.join(otro, '.atajo/trayendo')),
      ],
      [[], [], false],
      'traerla dos veces no cambia nada',
    );
  }));

test('lo que estaba suelto en la carpeta principal también va, y si adentro hay una lista de claves se dice', () =>
  conComputador((base, deCamila) => {
    const raiz = deCamila();
    poner(raiz, 'Contrato arriendo.pdf', 'contrato', HACE);
    poner(raiz, 'ventas 📈.csv', 'otras', HACE); // se llama como una que ya está en la bandeja
    poner(raiz, 'Recibos/luz.txt', 'luz', HACE);
    poner(raiz, 'CLAUDE.local.md', 'Contesta corto', HACE);
    poner(raiz, 'bandeja/passwords.txt', 'banco 1234', HACE);
    poner(raiz, 'README.md', '# Atajo');
    const r = correr('copia.mjs', { raiz, argumentos: ['--sin-abrir'] });
    assert.match(
      r.salida,
      /También van 3 archivos que estaban sueltos en la carpeta principal\. En la copia quedan en la bandeja\./,
    );
    assert.match(r.salida, /Ojo: adentro va passwords\.txt, que parece guardar claves\. Quien abra la copia las ve\./);
    assert.deepEqual(ultimaCopia(raiz).claves, ['passwords.txt']);
    const otro = nuevo(base, 'otro');
    const t = traerCopia(otro, ultimaCopia(raiz).ruta);
    assert.deepEqual(
      [
        'bandeja/Contrato arriendo.pdf',
        'bandeja/Recibos/luz.txt',
        'bandeja/ventas 📈.csv',
        'bandeja/ventas 📈 (2).csv',
      ].map((x) => lee(otro, x)),
      ['contrato', 'luz', 'a,b\n1,2\n', 'otras'],
    );
    assert.ok(
      t.corren.includes('CLAUDE.local.md'),
      'le da órdenes a Claude: entra solo si ella dice que esa copia es suya',
    );
    assert.ok(!fs.existsSync(path.join(otro, 'README.md')));
    traerCopia(otro, ultimaCopia(raiz).ruta, { conProgramas: true });
    assert.equal(lee(otro, 'CLAUDE.local.md'), 'Contesta corto');
  }));

test('un perfil llenado a mano que conserva la marca de plantilla no se pisa ni se ignora sin preguntar', () =>
  conComputador((base, deCamila) => {
    const { ruta } = hacerCopia(deCamila());
    const otro = nuevo(base, 'otro');
    const plantilla = lee(otro, 'plantillas/datos/mis-cosas/perfil/quien-soy.md');
    const aMano = plantilla.replace('- Nombre completo:', '- Nombre completo: Camila Peña Ruiz');
    assert.notEqual(aMano, plantilla);
    poner(otro, 'mis-cosas/perfil/quien-soy.md', aMano);
    const r = traerCopia(otro, ruta);
    assert.deepEqual([r.hecho, r.distintos.map((d) => d.rel)], [false, ['mis-cosas/perfil/quien-soy.md']]);
    assert.equal(lee(otro, 'mis-cosas/perfil/quien-soy.md'), aMano);
    poner(
      otro,
      'mis-cosas/perfil/quien-soy.md',
      plantilla.replace(/\r?\n/g, '\r\n').replace('actualizado:', 'actualizado: 2026-12-23'),
    );
    assert.equal(traerCopia(otro, ruta).hecho, true, 'sin llenar de verdad: cede el puesto');
    // Al revés: la llenada a mano viene en la copia
    const viejo = nuevo(base, 'viejo dos');
    poner(viejo, 'mis-cosas/perfil/quien-soy.md', aMano);
    poner(viejo, 'mis-cosas/perfil/manual.md', '# Manual de Camila\n');
    assert.deepEqual(
      traerCopia(otro, hacerCopia(viejo).ruta)
        .distintos.map((d) => d.rel)
        .includes('mis-cosas/perfil/quien-soy.md'),
      true,
    );
  }));

test('lo que cambió en los dos lados no se toca sin preguntar, y lo que pierde queda aparte', () =>
  conComputador((base, deCamila) => {
    const { ruta } = hacerCopia(deCamila());
    const otro = nuevo(base, 'otro');
    poner(otro, 'mis-cosas/perfil/manual.md', '# Manual de Camila\n\n## Cómo hablarme\n\n- De usted\n');
    const mira = traerCopia(otro, ruta);
    assert.deepEqual([mira.hecho, mira.distintos.map((d) => d.rel)], [false, ['mis-cosas/perfil/manual.md']]);
    assert.ok(!fs.existsSync(path.join(otro, 'mis-cosas/mensajes')), 'mientras no conteste, nada llega');
    assert.equal(traerCopia(otro, ruta, { gana: 'aqui' }).hecho, true);
    assert.match(lee(otro, 'mis-cosas/perfil/manual.md'), /De usted/);
    assert.match(lee(otro, 'mis-cosas/mensajes/precios.md'), /Hola/);
    const r = traerCopia(otro, ruta, { gana: 'copia' });
    assert.match(lee(otro, 'mis-cosas/perfil/manual.md'), /De tú/);
    assert.match(lee(otro, `${r.aparte}/mis-cosas/perfil/manual.md`), /De usted/);
  }));

test('sirve una carpeta copiada a mano, la carpeta entera comprimida, una de antes de la 1.0 y otra en el otro idioma', () =>
  conComputador((base, deCamila) => {
    const raiz = deCamila();
    const usb = path.join(base, 'usb');
    for (const c of ['mis-cosas', 'entregas']) copiarCarpeta(path.join(raiz, c), path.join(usb, c));
    const a = nuevo(base, 'a');
    assert.equal(traerCopia(a, usb).hecho, true);
    assert.match(lee(a, 'mis-cosas/perfil/manual.md'), /De tú/);

    const entera = path.join(base, 'entera.zip');
    escribirZip(entera, [
      { nombre: 'atajo-main/plantillas/datos/mis-cosas/perfil/quien-soy.md', datos: VACIA },
      { nombre: 'atajo-main/scripts/guardia.mjs', datos: 'x' },
      { nombre: 'atajo-main/perfil/manual.md', datos: '# De antes\n' },
      { nombre: 'atajo-main/kit.local.json', datos: '{"saludo":false}' },
      { nombre: 'atajo-main/clientes/x/nota.md', datos: 'nota' },
    ]);
    const b = nuevo(base, 'b');
    traerCopia(b, entera);
    assert.deepEqual(
      [lee(b, 'mis-cosas/perfil/manual.md'), lee(b, 'mis-cosas/ajustes.json'), lee(b, 'mis-cosas/clientes/x/nota.md')],
      ['# De antes\n', '{"saludo":false}', 'nota'],
    );
    assert.ok(!fs.existsSync(path.join(b, 'scripts')), 'lo del programa no viene de una copia');

    const c = nuevo(base, 'c', 'my-stuff');
    poner(raiz, 'mis-cosas/recetas/pan.md', 'harina');
    traerCopia(c, hacerCopia(raiz).ruta);
    assert.equal(lee(c, 'my-stuff/recetas/pan.md'), 'harina', 'una carpeta que hizo ella conserva su nombre');
    assert.match(lee(c, 'my-stuff/profile/about-me.md'), /Camila/);
    assert.match(lee(c, 'my-stuff/clients/panaderia-trigal/contrato señora Ñáñez (firmado).pdf').slice(0, 1), /\u0000/);
    assert.throws(() => traerCopia(a, path.join(raiz, '.claude')), /no es una copia de Atajo/);
  }));

test('una copia mañosa no escribe fuera de lo suyo ni cambia el programa, y una dañada no cambia nada', () =>
  conComputador((base) => {
    const mala = path.join(base, 'mala.zip');
    const nombres = [
      'mis-cosas/../../fuera.txt',
      '../fuera.txt',
      '/fuera.txt',
      'C:/fuera.txt',
      'mis-cosas/perfil/../../../fuera.txt',
      'mis-cosas/clientes/CON.txt',
      'mis-cosas/clientes/x:oculto.txt',
      'mis-cosas/clientes/punto./x.txt',
      'mis-cosas/.env',
      '.claude/settings.json',
      'scripts/guardia.mjs',
      'scripts/mi-x/../guardia.mjs',
      'CLAUDE.md',
      '.git/hooks/pre-commit',
      'lo-que-guardo-claude/../../settings.json',
      'lo-que-guardo-claude/correr.ps1',
    ];
    fs.writeFileSync(
      mala,
      crearZip([
        { nombre: 'mis-cosas/clientes/bueno.md', datos: 'bien' },
        ...nombres.map((nombre) => ({ nombre, datos: 'MALO' })),
      ]),
    );
    const raiz = nuevo(base, 'casa');
    const todo = () =>
      fs
        .readdirSync(path.dirname(base), { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile() && !/mala\.zip$/.test(e.name))
        .map((e) => path.join(e.parentPath ?? e.path, e.name));
    const antes = new Set(todo());
    traerCopia(raiz, mala);
    assert.deepEqual(
      todo()
        .filter((r) => !antes.has(r))
        .map((r) => path.relative(raiz, r).replace(/\\/g, '/')),
      ['mis-cosas/clientes/bueno.md'],
    );
    assert.equal(lee(raiz, 'CLAUDE.md'), '# Atajo\n');

    const datos = fs.readFileSync(mala);
    const rota = path.join(base, 'rota.zip');
    fs.writeFileSync(
      rota,
      crearZip([
        { nombre: 'mis-cosas/clientes/uno.md', datos: 'uno' },
        { nombre: 'mis-cosas/clientes/dos.md', datos: crypto.randomBytes(300) },
      ]),
    );
    const b = fs.readFileSync(rota);
    b[b.length - 300] ^= 0xff;
    fs.writeFileSync(rota, b);
    assert.throws(() => traerCopia(raiz, rota), /dañado/);
    assert.ok(!fs.existsSync(path.join(raiz, 'mis-cosas/clientes/uno.md')));
    assert.ok(datos.length);
  }));

test('la copia de otra persona trae documentos y notas, y nada que corra algo o le dé órdenes a Claude', () =>
  conComputador((base) => {
    const corren = [
      '.claude/skills/mi-cuentas/SKILL.md',
      'scripts/mi-cuentas/datos.json',
      'scripts/mi-ver.mjs',
      'mis-cosas/proyectos/web/.git/config',
      'mis-cosas/proyectos/web/.vscode/tasks.json',
      'mis-cosas/proyectos/web/.mcp.json',
      'mis-cosas/proyectos/web/CLAUDE.md',
      'mis-cosas/clientes/claude.local.md',
      'bandeja/AGENTS.md',
      'plantillas/mi-carta/CLAUDE.md',
      'entregas/factura.pdf.lnk',
      'entregas/cuentas.xlsm',
      'bandeja/foto.jpg.scr',
    ];
    const datos = [
      'mis-cosas/clientes/ana/nota.md',
      'mis-cosas/proyectos/web/index.html',
      'mis-cosas/proyectos/.gitkeep',
      'plantillas/mi-carta/carta.md',
      'entregas/factura.pdf',
      'entregas/cuentas.xlsx',
    ];
    const ajena = path.join(base, 'Mi copia.zip');
    fs.writeFileSync(
      ajena,
      crearZip([
        { nombre: 'mis-cosas/perfil/quien-soy.md', datos: SUYO['mis-cosas/perfil/quien-soy.md'] },
        ...[...corren, ...datos].map((nombre) => ({ nombre, datos: 'x' })),
      ]),
    );
    const raiz = nuevo(base, 'casa');
    const traer = (...mas) => correr('copia.mjs', { raiz, argumentos: ['traer', ajena, ...mas] });
    const mira = traer('--ver');
    assert.match(
      mira.salida,
      /No traje lo que puede correr algo en este computador: mi-cuentas, mi-ver\.mjs, mis-cosas\/proyectos\/web, mis-cosas\/clientes, bandeja, mi-carta, entregas\. .*si esa copia la hizo ella/,
    );
    const una = traer();
    assert.match(
      una.salida,
      /Traído: 7 archivos.*Es lo de Camila Peña: si no es quien te escribe, díselo\.[\s\S]*traer '.*Mi copia\.zip' --con-programas/,
      una.error,
    );
    const hay = (l) => l.filter((x) => fs.existsSync(path.join(raiz, x)));
    assert.deepEqual([hay(datos), hay(corren)], [datos, []]);
    assert.match(traer('--con-programas').salida, /Traído: 13 archivos/);
    assert.deepEqual(hay(corren), corren);
  }));

test('un archivo enorme pasa por pedazos y sale igual; el zip lo abre el computador', () => {
  const base = carpetaTemporal();
  try {
    const video = crypto.randomBytes(33 * 1024 * 1024);
    const ruta = poner(base, 'video.mp4', video);
    const zip = path.join(base, 'x.zip');
    escribirZip(zip, [
      { nombre: 'entregas/video.mp4', ruta },
      { nombre: 'mis-cosas/año.txt', datos: 'ñandú'.repeat(500) },
    ]);
    const z = abrirZip(zip);
    z.sacar('entregas/video.mp4', path.join(base, 'salio.mp4'));
    assert.equal(z.texto('mis-cosas/año.txt'), 'ñandú'.repeat(500));
    z.cerrar();
    assert.ok(fs.readFileSync(path.join(base, 'salio.mp4')).equals(video));
    assert.throws(() => escribirZip(zip, []), /EEXIST/);
    const listar =
      process.platform === 'win32'
        ? spawnSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-tf', zip], { encoding: 'utf8' })
        : spawnSync('python3', ['-m', 'zipfile', '-t', zip], { encoding: 'utf8' });
    if (!listar.error) assert.equal(listar.status, 0, listar.stderr);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('la guardia pregunta antes de sacar la copia a otra parte, de traer una por su ruta y de abrir el paso al celular', () =>
  conComputador((base, deCamila) => {
    const raiz = deCamila();
    const dice = (command) => {
      const r = correr('guardia.mjs', {
        raiz,
        entrada: { hook_event_name: 'PreToolUse', tool_name: 'Bash', cwd: raiz, tool_input: { command } },
      }).salida;
      return r.trim() ? JSON.parse(r).hookSpecificOutput.permissionDecisionReason : '';
    };
    for (const libre of [
      'node scripts/copia.mjs',
      'node scripts/copia.mjs semanal',
      'node scripts/copia.mjs traer',
      "node scripts/copia.mjs traer 'E:/x.zip' --ver",
    ])
      assert.equal(dice(libre), '', libre);
    assert.match(
      dice("node scripts/copia.mjs --en '//otro/carpeta'"),
      /una copia de todo lo tuyo en \/\/otro\/carpeta/,
    );
    assert.match(dice('node scripts/copia.mjs --en=E:/'), /una copia de todo lo tuyo en E:\//);
    assert.match(
      dice("node scripts/copia.mjs traer 'bandeja/x.zip' --gana copia"),
      /traer a tu Atajo lo que hay en bandeja\/x\.zip/,
    );
    assert.match(dice('node scripts/abrir.mjs celular'), /desde tu celular, con tu cuenta de Claude/);
  }));

test('se puede llevar lo que Atajo sabe a otro asistente, sin contactos, sin claves y sin repetir', () =>
  conComputador((base, deCamila) => {
    const raiz = deCamila();
    poner(
      raiz,
      'mis-cosas/perfil/manual.md',
      '# Manual de Camila Peña\n\n## Quién es la persona\n\n- Camila Peña. Diseñadora de marcas.\n\n## Cómo hablarme\n\n- De tú\n\n## Nunca sin preguntar\n\n- Escribirle a un cliente\n\n## Reglas propias\n\n- (2026-12-01) Cotiza siempre con IVA\n- (2026-12-01) La clave es abc123\n',
    );
    poner(raiz, 'mis-cosas/contactos.md', '# Contactos\n\n- Luis · 300 123 4567\n');
    poner(
      raiz,
      'mis-cosas/perfil/prioridades.md',
      '# Prioridades\n\n## Prioridad 1: Conseguir 3 clientes\n\n- Señal de éxito: Va 1 de 3\n',
    );
    const r = correr('memoria.mjs', { raiz, argumentos: ['llevar'], entorno: { ATAJO_ABRIR_SIMULAR: '1' } });
    assert.match(r.salida, /Quedó en entregas\/Lo que Atajo sabe de mí, \d+ de \p{L}+ de \d{4}\.txt[\s\S]*Abriría/u);
    const t = lee(raiz, /entregas\/.+?\.txt/.exec(r.salida)[0]).replace(/\r\n/g, '\n');
    assert.match(
      t,
      /sabe de mí \(Camila Peña\)[\s\S]*CÓMO QUIERO QUE ME HABLES\n- De tú\n[\s\S]*- Cotiza siempre con IVA\n[\s\S]*SIN PREGUNTARME\n- Escribirle a un cliente\n[\s\S]*- Conseguir 3 clientes \(1\/3\)[\s\S]*- Cobrar\n[\s\S]*MIS CLIENTES\n- Panaderia trigal/,
    );
    assert.doesNotMatch(t, /abc123|300 123|Luis/);
    assert.equal(t.match(/Camila Peña/g).length, 2, 'su nombre va arriba y una vez abajo');
    assert.match(correr('memoria.mjs', { raiz, argumentos: ['llevar', '--sin-abrir'] }).salida, /de \d{4} \(2\)\.txt/);
  }));

test('la de cada semana se hace sola solo si la pidió, cuando toca, y guarda las últimas cuatro', () =>
  conComputador((base, deCamila) => {
    const raiz = deCamila();
    const correr = (...a) =>
      spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'copia.mjs'), ...a, '--raiz', raiz], {
        cwd: raiz,
        encoding: 'utf8',
        env: { ...process.env, ATAJO_ABRIR_SIMULAR: '1' },
      });
    const hay = () => {
      try {
        return fs.readdirSync(path.join(base, 'Documentos/Copias de Atajo')).length;
      } catch {
        return 0;
      }
    };
    assert.equal(correr('--si-toca').status, 0);
    assert.equal(hay(), 0, 'no la ha pedido');
    assert.match(correr('semanal').stdout, /se hace sola cada semana/);
    assert.equal(hay(), 1);
    correr('--si-toca');
    assert.equal(hay(), 1, 'todavía no toca');
    const nota = JSON.parse(lee(raiz, '.atajo/copia.json'));
    poner(raiz, '.atajo/copia.json', JSON.stringify({ ...nota, cuando: '2026-01-01T00:00:00.000Z' }));
    correr('--si-toca');
    assert.equal(hay(), 2);
    poner(path.join(base, 'Documentos/Copias de Atajo'), 'otra cosa mía.zip', 'x');
    for (let k = 0; k < 4; k++) hacerCopia(raiz, { sola: true });
    assert.equal(hay(), 5, 'cuatro de las suyas y la que no es suya');
    assert.match(correr('manual').stdout, /ya no se hace sola/);
    assert.doesNotMatch(lee(raiz, 'mis-cosas/ajustes.json'), /semanal/);
    const m = correr('--sin-abrir');
    assert.match(m.stdout, /Copia lista y revisada[\s\S]*una USB/);
    assert.equal(loSuyo(raiz).archivos.length, ultimaCopia(raiz).archivos);
  }));
