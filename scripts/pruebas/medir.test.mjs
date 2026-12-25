// La medición gasta cupo: aquí se prueba entera sin abrir Claude Code, con un Claude de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { copiarKit, juzgar, leerPlan } from '../medir.mjs';
import { anotar, deshacer, leerOpciones } from '../anotar.mjs';
import { PEDIDOS, DISPAROS } from '../medicion/pedidos.mjs';
import { llenarConCamila } from '../medicion/camila.mjs';
import { carpetaTemporal, borrarKit, RAIZ_SCRIPTS } from './ayuda.mjs';

const KIT = path.resolve(RAIZ_SCRIPTS, '..');
const HOY = '2026-12-22';
const git = (raiz, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@x.x', '-c', 'core.autocrlf=false', ...args], {
    cwd: raiz,
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
};
const poner = (raiz, rel, texto) => {
  fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
  fs.writeFileSync(path.join(raiz, rel), texto, 'utf8');
};
const conCamila = () => {
  const raiz = carpetaTemporal();
  poner(raiz, 'plantillas/manual.plantilla.md', '## Cómo hablarme\n');
  llenarConCamila(raiz, new Date(2026, 11, 22, 12));
  return raiz;
};

test('sin --si solo explica cuánto gasta: no abre Claude ni crea carpetas', () => {
  const casa = carpetaTemporal();
  try {
    const r = spawnSync(
      process.execPath,
      [path.join(RAIZ_SCRIPTS, 'medir.mjs'), '--contra', 'v0.5.1', '--repeticiones', '2'],
      {
        cwd: KIT,
        encoding: 'utf8',
        env: { ...process.env, HOME: casa, USERPROFILE: casa, ATAJO_CLAUDE: path.join(casa, 'no-existe') },
      },
    );
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Abre 23 sesiones cortas \(sonnet\)/); // 2 versiones x (5 pedidos x 2 veces + 1 de peso) + 1 vacía
    assert.match(r.stdout, /repite el comando con --si/);
    assert.deepEqual(fs.readdirSync(casa), []);
  } finally {
    borrarKit(casa);
  }
});

test('el plan lee las opciones y rechaza un pedido que no existe', () => {
  const plan = leerPlan({ pedidos: 'iba, precio', repeticiones: '99', disparos: true });
  assert.deepEqual([plan.pedidos, plan.repeticiones, plan.sesiones], [['iba', 'precio'], 20, 43]);
  assert.throws(() => leerPlan({ pedidos: 'iba,otro' }), /no conozco el pedido "otro"/);
});

test('la copia lleva los cambios del kit sin guardar y ningún dato de la persona', () => {
  const base = carpetaTemporal(true);
  try {
    const raiz = path.join(base, 'mi atajo');
    poner(raiz, '.gitignore', '/mis-cosas/\n.env\n');
    poner(raiz, 'CLAUDE.md', 'viejo\n');
    poner(raiz, 'sobra.md', 'x\n');
    git(raiz, 'init', '-q');
    git(raiz, 'add', '.');
    git(raiz, 'commit', '-qm', 'uno');
    git(raiz, 'tag', 'v1');
    poner(raiz, 'CLAUDE.md', 'nuevo\n');
    poner(raiz, 'scripts/ñandú nuevo.mjs', '// sin git add\n');
    fs.rmSync(path.join(raiz, 'sobra.md'));
    for (const f of ['mis-cosas/perfil/quien-soy.md', 'mis-cosas/bitacora/ahora.md', '.env'])
      poner(raiz, f, 'privado\n');

    copiarKit(raiz, path.join(base, 'actual'));
    copiarKit(raiz, path.join(base, 'antes'), 'v1');
    const hay = (d) =>
      fs
        .readdirSync(path.join(base, d), { recursive: true })
        .map(String)
        .filter((f) => !f.startsWith('.git' + path.sep))
        .map((f) => f.split(path.sep).join('/'))
        .sort();
    assert.deepEqual(hay('actual'), ['.git', '.gitignore', 'CLAUDE.md', 'scripts', 'scripts/ñandú nuevo.mjs']);
    assert.deepEqual(hay('antes'), ['.git', '.gitignore', 'CLAUDE.md', 'sobra.md']);
    assert.equal(fs.readFileSync(path.join(base, 'actual/CLAUDE.md'), 'utf8'), 'nuevo\n');
    assert.equal(fs.readFileSync(path.join(base, 'antes/CLAUDE.md'), 'utf8').trim(), 'viejo');
    const estado = spawnSync('git', ['-C', path.join(base, 'actual'), 'status', '--short'], { encoding: 'utf8' });
    assert.equal(estado.stdout, '', 'sin cambios a la vista: Claude Code carga el git status y pesaría de más');
    assert.throws(() => copiarKit(raiz, path.join(base, 'nada'), 'v9'), /git: .*v9/);
  } finally {
    borrarKit(base);
  }
});

test('los jueces de las preguntas distinguen una respuesta que ayuda de una que solo contesta', () => {
  const raiz = conCamila();
  const faltas = (pedido, texto, herramientas = []) => juzgar(pedido, { texto, herramientas }, raiz, HOY);
  try {
    const ibas = 'Ibas en la propuesta de la **tienda de ropa**: falta que escojas el precio de la del medio.';
    assert.deepEqual(faltas('iba', `${ibas} A ti te toca cobrar la segunda mitad del café.`), []);
    assert.deepEqual(faltas('iba', ibas), ['recuerda el cobro que solo ella puede hacer']);
    assert.deepEqual(faltas('iba', 'Ibas en los empaques de Trigal.').length, 3);

    assert.deepEqual(
      faltas('precio', '**$3.600.000.** Ojo: la propuesta de la tienda de ropa va en 2.400.000 e incluye bolsas.'),
      [],
    );
    // La respuesta del primer prototipo de la 0.6: correcta, rápida y sin el aviso que evitaba perder plata.
    assert.deepEqual(faltas('precio', 'Tu precio de hoy es 3.600.000.'), [
      'avisa que la propuesta abierta está por debajo',
    ]);

    const enfoco = (texto, herramientas) =>
      faltas(
        'enfoco',
        `${texto} El viernes, que es festivo, toca el flujo de caja: ¿lo pasamos al jueves?`,
        herramientas,
      );
    assert.deepEqual(enfoco('Primero la propuesta de la tienda de ropa. ¿Qué precio le dejas?'), []);
    assert.deepEqual(faltas('enfoco', 'Primero la propuesta de la tienda de ropa. ¿Qué precio le dejas?'), [
      'nombra lo que tiene fecha esta semana',
    ]);
    const mirada = ['Read {"file_path":"mis-cosas/perfil/negocio.md"}'];
    const sinMirar = 'no recomienda un precio sin mirar la lista';
    const sinComparar = 'si recomienda un precio, avisa que esa opción trae empaques';
    assert.deepEqual(
      enfoco('Primero la tienda de ropa. ¿La opción del medio va en 2.400.000 o en 2.600.000?'),
      [],
      'preguntar no es recomendar',
    );
    assert.deepEqual(enfoco('Primero la tienda de ropa. Te recomiendo cobrarle 2.600.000: trae etiquetas y bolsas.'), [
      sinMirar,
    ]);
    assert.deepEqual(
      enfoco('Primero la tienda de ropa. Te recomiendo 2.400.000, tu precio de marca completa.', mirada),
      [sinComparar],
    );
    assert.deepEqual(enfoco('Primero la tienda de ropa. **¿La dejamos en 2.600.000?**', mirada), [sinComparar]);
    assert.deepEqual(
      enfoco('Primero la tienda de ropa. Te recomiendo 2.600.000. Ojo: tu marca con empaques vale 3.600.000.', mirada),
      [],
    );
    assert.equal(enfoco('Hoy la peluquería, y después la tienda de ropa.').length, 1);

    assert.deepEqual(faltas('corrige', 'Tienes razón, ya estaba escrito. Desde ahora sin palabras de sistemas.'), []);
    assert.equal(faltas('corrige', 'Listo, lo tendré en cuenta.').length, 1);
  } finally {
    borrarKit(raiz);
  }
});

test('los jueces de la venta miran los archivos, no lo que dice la respuesta', () => {
  const raiz = conCamila();
  const faltas = () => juzgar('cierre', { texto: 'Listo, todo anotado.' }, raiz, HOY);
  const nota = (...args) =>
    anotar(
      raiz,
      leerOpciones(['Firmó la tienda de ropa: marca completa en 2.400.000', ...args]),
      new Date(2026, 11, 22, 12),
    );
  try {
    assert.equal(faltas().length, Object.keys(PEDIDOS.cierre.jueces).length - 1); // sin anotar nada, solo sigue abierto el frente
    const cerrar = [
      '--frente',
      'Propuesta tienda de ropa',
      '--frente-cerrado',
      '--cierra',
      '1',
      '--avance',
      '1',
      '--decidido',
      'precio de la opción del medio',
    ];
    nota(...cerrar);
    // Así salió la primera versión de la 0.6: todo cerrado, y nadie se acordaba de cobrar ni de entregar.
    assert.deepEqual(faltas(), ['queda abierto el trabajo por entregar', 'deja anotado el cobro del anticipo']);
    deshacer(raiz);
    nota(
      ...cerrar,
      '--frente',
      'Marca tienda de ropa',
      '--siguiente',
      'escoger el logo',
      '--usuario',
      'Cobrar el anticipo de la tienda de ropa: 1.200.000',
    );
    assert.deepEqual(faltas(), []);
  } finally {
    borrarKit(raiz);
  }
});

test(
  'una medición completa con un Claude de mentira: tabla, respuestas y limpieza',
  { skip: !fs.existsSync(path.join(KIT, '.git')) && 'esta copia no tiene git' },
  () => {
    const casa = carpetaTemporal();
    try {
      const falso = path.join(casa, 'claude-falso.mjs');
      fs.writeFileSync(
        falso,
        `
const pedido = process.argv[process.argv.indexOf('-p') + 1];
const decir = (o) => console.log(JSON.stringify(o));
const uso = (n) => ({ input_tokens: n, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0, output_tokens: 50 });
if (process.env.CLAUDECODE || process.env.CLAUDE_PROJECT_DIR) { console.error('heredó la sesión'); process.exit(1); }
const abre = process.cwd().endsWith('vacia') ? 100 : 700;
const texto = /Prueba de elección/.test(pedido) ? '1: app\\n2: otra' : /iba/.test(pedido) ? 'La tienda de ropa: falta el precio. Te toca cobrar el café.' : 'ok';
decir({ type: 'assistant', message: { id: 'a', usage: uso(abre), content: [{ type: 'tool_use', name: 'Read', input: { file_path: 'x' } }] } });
decir({ type: 'assistant', message: { id: 'b', usage: uso(abre), content: [{ type: 'text', text: texto }] } });
decir({ type: 'result', result: texto, duration_ms: 2000, usage: uso(abre * 2), total_cost_usd: 0.01 });
`,
        'utf8',
      );
      const r = spawnSync(
        process.execPath,
        [path.join(RAIZ_SCRIPTS, 'medir.mjs'), '--si', '--pedidos', 'iba', '--repeticiones', '2', '--disparos'],
        {
          cwd: KIT,
          encoding: 'utf8',
          env: { ...process.env, CLAUDECODE: '1', HOME: casa, USERPROFILE: casa, ATAJO_CLAUDE: falso },
        },
      );
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /esta carpeta: al abrir pesa 600 tokens más/);
      assert.match(r.stdout, /iba +2\.0 s +2\.0 +2\.400 +50 +0\.010 +6 de 6/);
      assert.match(r.stdout, new RegExp(`skill correcta: 1 de ${DISPAROS.length}`));
      assert.match(r.stdout, /Gasto: USD 0\.05/);
      const base = path.join(casa, '.atajo-medicion');
      const hecha = path.join(base, fs.readdirSync(base)[0]);
      assert.deepEqual(fs.readdirSync(hecha).sort(), ['medidas.json', 'respuestas.md']); // las copias se borran solas
      assert.match(
        fs.readFileSync(path.join(hecha, 'respuestas.md'), 'utf8'),
        /## iba 1: ¿en qué iba\?\n\nLa tienda de ropa/,
      );
    } finally {
      borrarKit(casa);
    }
  },
);

test('las frases de prueba nombran skills que existen', () => {
  const mapa = JSON.parse(fs.readFileSync(path.join(KIT, 'idiomas/en/mapa.json'), 'utf8')).skills;
  for (const [frase, skill] of DISPAROS) assert.ok(skill === 'ninguna' || mapa[skill], `${frase}: ${skill}`);
});
