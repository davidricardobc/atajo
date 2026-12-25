// Antes de la 1.0 los datos estaban sueltos en la raíz. Pasarlos no puede perder ni pisar un solo archivo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { abrirSesion, carpetaTemporal, borrarKit, correr, RAIZ_SCRIPTS } from './ayuda.mjs';
import { mudar, quedaAlgoSuelto } from '../mudanza.mjs';
import { lugar, orden, porDentro, rutaDe, CARPETAS_DATOS } from '../lib/lugares.mjs';
import { copiarCarpeta, crearDatosFaltantes, leerKit } from '../lib/comun.mjs';

const KIT = path.resolve(RAIZ_SCRIPTS, '..');
const poner = (raiz, rel, texto) => {
  const r = path.join(raiz, rel);
  fs.mkdirSync(path.dirname(r), { recursive: true });
  fs.writeFileSync(r, texto, 'utf8');
};
const lee = (raiz, rel) => fs.readFileSync(path.join(raiz, rel), 'utf8');
const hay = (raiz, rel) => fs.existsSync(path.join(raiz, rel));
/** Todo lo que hay en la carpeta, como { ruta: contenido }, sin la libreta de la mudanza. */
const foto = (raiz, d = raiz) =>
  Object.fromEntries(
    fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
      const r = path.join(d, e.name);
      if (e.isDirectory()) return Object.entries(foto(raiz, r));
      const rel = path.relative(raiz, r).split(path.sep).join('/');
      return rel === '.atajo/mudanza.json' ? [] : [[rel, fs.readFileSync(r, 'utf8')]];
    }),
  );

/** Un Atajo de antes con cosas de verdad, y las plantillas de esta versión. */
const VIEJO = {
  'perfil/manual.md': '# Manual de Ana\n\n## Reglas propias\n\n- (2026-11-01) Tres opciones siempre.\n',
  'perfil/quien-soy.md': '# Quién soy\n\nSoy Ana.\n',
  'bitacora/ahora.md': '# Ahora\n\n## Frentes abiertos\n\n- **Trigal**: en `proyectos/trigal/`.\n',
  'bitacora/pendientes.md': '# Pendientes\n\n## Cola\n\n1. Llamar.\n',
  'bitacora/diario/2026-12-01.md': '# Diario\n\n- 09:00 · Algo.\n',
  'clientes/panadería trigal/contrato firmado.txt': 'contrato\n',
  'clientes/LEEME.md': '# viejo\n',
  'conocimiento/precios.md': '# Precios\n',
  'proyectos/indice.md': '# Proyectos\n',
  'conexiones.md': '# Conexiones\n\nWhatsApp.\n',
  'kit.local.json': '{ "autonomia": "prudente" }\n',
  'red/red.json': '{}\n',
  'red/3d.html': '<p>vieja</p>\n',
  'red/modelos/cerebro.glb': 'glb\n',
};
const viejo = () => {
  const raiz = carpetaTemporal(true);
  poner(raiz, 'kit.json', '{ "nombre": "Atajo" }\n');
  copiarCarpeta(path.join(KIT, 'plantillas/datos'), path.join(raiz, 'plantillas/datos'));
  for (const [r, t] of Object.entries(VIEJO)) poner(raiz, r, t);
  return raiz;
};
const NUEVO = {
  ...Object.fromEntries(
    Object.entries(VIEJO)
      .filter(([r]) => !/^(red\/|kit\.local)/.test(r))
      .map(([r, t]) => [`mis-cosas/${r}`, t]),
  ),
  'mis-cosas/ajustes.json': VIEJO['kit.local.json'],
  'mis-cosas/modelos-3d/cerebro.glb': 'glb\n',
  '.atajo/red/red.json': '{}\n',
  '.atajo/red/3d.html': '<p>vieja</p>\n',
};
const suyo = (raiz) =>
  Object.fromEntries(Object.entries(foto(raiz)).filter(([r]) => !/^(plantillas\/|kit\.json$)/.test(r)));

test('cada nombre de adentro va y vuelve, en español y en inglés', () => {
  const rutas = [
    'perfil/manual.md',
    'perfil/quien-soy.md',
    'bitacora/diario/2026-12-01.md',
    'clientes/archivo/notas.md',
    'proyectos/perfil/quien-soy.md',
    'decisiones/registro.md',
    'ajustes.json',
    'bandeja/foto.jpg',
    'entregas/a.docx',
    ...CARPETAS_DATOS,
  ];
  for (const idioma of ['es', 'en'])
    for (const r of rutas) assert.equal(porDentro(lugar('', r, idioma)), r, `${idioma}: ${r}`);
  assert.equal(lugar('', 'perfil/quien-soy.md', 'en'), 'my-stuff/profile/about-me.md');
  assert.equal(
    lugar('', 'clientes/archivo/notas.md', 'en'),
    'my-stuff/clients/archivo/notas.md',
    'el nombre de un cliente no se traduce',
  );
  assert.equal(lugar('', 'scripts/red.mjs', 'en'), 'scripts/red.mjs', 'lo del kit se queda igual');
  assert.equal(porDentro('kit.local.json'), 'ajustes.json');
});

test('junta todo en mis-cosas/ sin perder un archivo, y la segunda vez no hace nada', () => {
  const raiz = viejo();
  try {
    assert.equal(orden(raiz), 'antes');
    assert.equal(
      rutaDe(raiz, 'perfil/manual.md'),
      path.join(raiz, 'perfil', 'manual.md'),
      'mientras no se mude, todo sigue funcionando donde estaba',
    );
    assert.equal(leerKit(raiz).autonomia, 'prudente');
    assert.ok(quedaAlgoSuelto(raiz));
    const r = mudar(raiz);
    assert.deepEqual([r.esperan, r.dobles], [[], []]);
    assert.deepEqual(suyo(raiz), NUEVO);
    assert.ok(!hay(raiz, 'perfil') && !hay(raiz, 'clientes') && !hay(raiz, 'red') && !hay(raiz, 'kit.local.json'));
    assert.equal(orden(raiz), 'es');
    assert.equal(leerKit(raiz).autonomia, 'prudente');
    assert.ok(!quedaAlgoSuelto(raiz));
    assert.deepEqual(mudar(raiz).pasaron, []);
    assert.deepEqual(suyo(raiz), NUEVO);
  } finally {
    borrarKit(raiz);
  }
});

test('una carpeta de la persona que se llama igual a una nueva no se toca', () => {
  const raiz = carpetaTemporal();
  fs.mkdirSync(path.join(raiz, 'perfil'), { recursive: true });
  fs.writeFileSync(path.join(raiz, 'perfil/manual.md'), '# Manual de Ana\n');
  fs.mkdirSync(path.join(raiz, 'mensajes'));
  fs.writeFileSync(path.join(raiz, 'mensajes/suyo.txt'), 'suyo');
  mudar(raiz);
  assert.equal(fs.readFileSync(path.join(raiz, 'mensajes/suyo.txt'), 'utf8'), 'suyo');
  assert.ok(fs.existsSync(path.join(raiz, 'mis-cosas/perfil/manual.md')));
  borrarKit(raiz);
});

test('lo que dejó una versión vieja al actualizar con el zip no vuelve a crear carpetas sueltas', () => {
  const raiz = viejo();
  try {
    poner(raiz, 'LEEME.md', '# viejo\n');
    poner(raiz, 'plantillas/datos/perfil/voz.md', '<!-- plantilla: sin llenar -->\n');
    poner(raiz, 'plantillas/datos/kit.local.json', '{}\n');
    poner(raiz, 'plantillas/mi-factura.md', 'mía\n');
    mudar(raiz);
    crearDatosFaltantes(raiz);
    for (const r of [
      'perfil',
      'kit.local.json',
      'LEEME.md',
      'plantillas/datos/perfil',
      'plantillas/datos/kit.local.json',
    ])
      assert.ok(!hay(raiz, r), r);
    assert.ok(hay(raiz, '.atajo/de-antes/plantillas/datos/perfil/voz.md') && hay(raiz, 'plantillas/mi-factura.md'));
    assert.ok(!quedaAlgoSuelto(raiz));
    // Con git, los quita git: aquí no se toca nada del kit.
    fs.mkdirSync(path.join(raiz, '.git'));
    poner(raiz, 'LEEME.md', '# otro\n');
    assert.ok(!quedaAlgoSuelto(raiz));
  } finally {
    borrarKit(raiz);
  }
});

test('--volver lo deja suelto otra vez, con lo que se agregó mientras tanto', () => {
  const raiz = viejo();
  try {
    mudar(raiz);
    poner(raiz, 'mis-cosas/clientes/nuevo/notas.md', 'nuevo\n');
    const r = correr('mudanza.mjs', { raiz, argumentos: ['--volver'] });
    assert.equal(r.codigo, 0, r.error);
    assert.match(r.salida, /Ya puedes poner la versión vieja/);
    for (const [ruta, texto] of Object.entries(VIEJO))
      if (!ruta.startsWith('red/')) assert.equal(lee(raiz, ruta), texto, ruta);
    assert.equal(lee(raiz, 'clientes/nuevo/notas.md'), 'nuevo\n');
    assert.equal(orden(raiz), 'es', 'mis-cosas/ sigue ahí, vacía');
  } finally {
    borrarKit(raiz);
  }
});

test('si ya hay algo en mis-cosas/, lo junta: la plantilla cede el puesto y dos versiones distintas se guardan las dos', () => {
  const raiz = viejo();
  try {
    crearDatosFaltantes(raiz); // con lo viejo suelto, no crea mis-cosas/ de una
    assert.ok(!hay(raiz, 'mis-cosas'), 'no arma otra carpeta con plantillas encima de lo de la persona');
    copiarCarpeta(path.join(KIT, 'plantillas/datos'), raiz); // como si algo la hubiera creado antes
    poner(raiz, 'mis-cosas/conocimiento/precios.md', '# Precios\n\nLos de hoy.\n');
    poner(raiz, 'mis-cosas/bitacora/diario/2026-12-01.md', VIEJO['bitacora/diario/2026-12-01.md']);
    poner(raiz, 'perfil/voz.md', '<!-- plantilla: sin llenar -->\n# Mi voz, de una versión vieja\n');
    poner(raiz, 'mis-cosas/perfil/voz.md', '# Mi voz\n\nCorta.\n');
    const r = mudar(raiz);
    assert.equal(
      lee(raiz, 'mis-cosas/perfil/manual.md'),
      VIEJO['perfil/manual.md'],
      'la plantilla sin tocar cede el puesto',
    );
    assert.equal(lee(raiz, 'mis-cosas/conexiones.md'), VIEJO['conexiones.md']);
    assert.equal(lee(raiz, 'mis-cosas/ajustes.json'), VIEJO['kit.local.json']);
    assert.equal(
      lee(raiz, 'mis-cosas/perfil/voz.md'),
      '# Mi voz\n\nCorta.\n',
      'una plantilla vieja no pisa lo que ya llenó',
    );
    assert.deepEqual(r.dobles, [['mis-cosas/conocimiento/precios.md', 'mis-cosas/conocimiento/precios-de-antes.md']]);
    assert.equal(lee(raiz, 'mis-cosas/conocimiento/precios.md'), '# Precios\n\nLos de hoy.\n');
    assert.equal(lee(raiz, 'mis-cosas/conocimiento/precios-de-antes.md'), VIEJO['conocimiento/precios.md']);
    assert.ok(!hay(raiz, 'mis-cosas/bitacora/diario/2026-12-01-de-antes.md'), 'una copia igual no se repite');
    assert.ok(!quedaAlgoSuelto(raiz));
    // Nada se borra: lo que sobró está aparte.
    const textos = new Set(Object.values(foto(raiz)));
    for (const [ruta, texto] of Object.entries(VIEJO)) assert.ok(textos.has(texto), `se perdió ${ruta}`);
    assert.ok(textos.has('<!-- plantilla: sin llenar -->\n# Mi voz, de una versión vieja\n'));
  } finally {
    borrarKit(raiz);
  }
});

test('un archivo que otro programa no suelta se copia, y el original se recoge a la siguiente', () => {
  const raiz = viejo();
  const mover = fs.renameSync;
  const abierto = path.join(raiz, 'clientes', 'panadería trigal', 'contrato firmado.txt');
  try {
    // Windows no deja mover ni el archivo abierto ni las carpetas que lo tienen adentro.
    fs.renameSync = (de, a) => {
      if (abierto === de || abierto.startsWith(de + path.sep))
        throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
      return mover(de, a);
    };
    const r = mudar(raiz);
    assert.deepEqual(r.esperan, ['clientes/panadería trigal/contrato firmado.txt']);
    assert.equal(lee(raiz, 'mis-cosas/clientes/panadería trigal/contrato firmado.txt'), 'contrato\n');
    assert.ok(fs.existsSync(abierto));
    assert.ok(!hay(raiz, 'clientes/LEEME.md'), 'lo demás sí pasó');
    fs.renameSync = mover;
    // La persona siguió trabajando en la copia nueva: la vieja no vuelve como si fuera otra versión.
    poner(raiz, 'mis-cosas/clientes/panadería trigal/contrato firmado.txt', 'contrato con cambios\n');
    const otra = mudar(raiz);
    assert.deepEqual([otra.esperan, otra.dobles], [[], []]);
    assert.equal(lee(raiz, 'mis-cosas/clientes/panadería trigal/contrato firmado.txt'), 'contrato con cambios\n');
    assert.ok(!hay(raiz, 'clientes'));
    assert.equal(lee(raiz, '.atajo/de-antes/clientes/panadería trigal/contrato firmado.txt'), 'contrato\n');
  } finally {
    fs.renameSync = mover;
    borrarKit(raiz);
  }
});

test('al abrir se pasa solo, lo cuenta una vez y trae el manual que CLAUDE.md no alcanzó a cargar', () => {
  const raiz = viejo();
  const abrir = () => abrirSesion(raiz);
  try {
    const r = abrir();
    assert.equal(r.codigo, 0, r.error);
    assert.match(r.salida, /quedó junto en `mis-cosas\/`.*No se borró nada\. Díselo en una línea/);
    assert.match(
      r.salida,
      /Este es su manual, `mis-cosas\/perfil\/manual\.md`:\n# Manual de Ana[\s\S]*Tres opciones siempre/,
    );
    assert.match(r.salida, /\*\*Trigal\*\*/, 'el punto de retorno sale igual');
    assert.ok(hay(raiz, 'mis-cosas/perfil/voz.md') && hay(raiz, 'bandeja/LEEME.txt'), 'y crea lo que faltaba');
    assert.doesNotMatch(abrir().salida, /quedó junto en|Este es su manual/);
  } finally {
    borrarKit(raiz);
  }
});

test('los dos instaladores nombran las mismas carpetas que lib/lugares.mjs', () => {
  const sh = fs.readFileSync(path.join(RAIZ_SCRIPTS, 'instalar.sh'), 'utf8');
  const ps = fs.readFileSync(path.join(RAIZ_SCRIPTS, 'instalar.ps1'), 'utf8').replaceAll('\\', '/');
  const crea = [
    /for sub in ([^;]+); do/.exec(sh)[1].split(' '),
    /foreach \(\$sub in @\(([^)]+)\)/
      .exec(ps)[1]
      .split(', ')
      .map((x) => x.slice(1, -1)),
  ];
  for (const lista of crea) {
    const con = (c) => lista.some((x) => x === c || x.startsWith(`${c}/`));
    for (const c of CARPETAS_DATOS.filter((x) => x !== 'perfil')) assert.ok(con(lugar('', c)), `falta ${lugar('', c)}`); // perfil/ llega con sus plantillas
  }
});
test(
  'en Mac y Linux, las otras cuentas del computador no entran a la carpeta',
  { skip: process.platform === 'win32' && 'en Windows la carpeta del usuario ya es solo suya' },
  () => {
    const raiz = carpetaTemporal();
    try {
      copiarCarpeta(path.join(RAIZ_SCRIPTS, '../plantillas/datos'), path.join(raiz, 'plantillas/datos'));
      fs.chmodSync(raiz, 0o755);
      const funcion = /^ {2}crear_datos\(\) \{[\s\S]*?^ {2}\}$/m.exec(
        fs.readFileSync(path.join(RAIZ_SCRIPTS, 'instalar.sh'), 'utf8'),
      )[0];
      const r = spawnSync('bash', ['-s', raiz], { input: `${funcion}\ncrear_datos "$1"\n`, encoding: 'utf8' });
      assert.ok(Number(r.stdout) > 0, r.stderr);
      assert.equal(fs.statSync(raiz).mode & 0o077, 0);
    } finally {
      borrarKit(raiz);
    }
  },
);

test(
  'el instalador de Mac y Linux también junta lo viejo',
  { skip: spawnSync('bash', ['-c', 'true']).status !== 0 && 'no hay bash' },
  () => {
    const raiz = viejo();
    try {
      const guion = fs.readFileSync(path.join(RAIZ_SCRIPTS, 'instalar.sh'), 'utf8').replace(/\r/g, '');
      const funcion = /^ {2}juntar_datos\(\) \{[\s\S]*?^ {2}\}$/m.exec(guion)[0];
      const r = spawnSync('bash', ['-s', raiz.split(path.sep).join('/')], {
        input: `ok() { echo "$*"; }\n${funcion}\njuntar_datos "$1"\njuntar_datos "$1"\n`,
        encoding: 'utf8',
      });
      assert.equal(r.status, 0, r.stderr);
      assert.equal(r.stdout.trim().split('\n').length, 1, 'la segunda vez no hace nada');
      for (const [ruta, texto] of Object.entries(NUEVO))
        if (!/modelos-3d|^\.atajo/.test(ruta)) assert.equal(lee(raiz, ruta), texto, ruta);
      mudar(raiz); // lo que queda lo termina Node
      assert.deepEqual(suyo(raiz), NUEVO);
    } finally {
      borrarKit(raiz);
    }
  },
);
