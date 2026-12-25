// Pruebas de lo que Atajo hace solo cada tanto (lib/encargos.mjs y cada.mjs): la firma, qué toca, hacerlo sin nadie adelante y contarlo.
// Claude Code aquí es un programa de mentira, y el reloj del computador, una carpeta: no queda nada programado de verdad.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { abrirSesion, borrarKit, carpetaTemporal, correr, crearKit, escribioFirmo } from './ayuda.mjs';
import { ultima } from '../lib/cuando.mjs';
import { leerFirma, guardarFirma } from '../lib/firmas.mjs';
import {
  alAbrir,
  andando,
  comoVan,
  elEncargo,
  hacerLoQueToca,
  loQueToca,
  losEncargos,
  marcar,
  mientrasHablan,
  novedades,
  paraSuTablero,
  pausar,
  ponerseAlDia,
  proponer,
  quitar,
} from '../lib/encargos.mjs';
import { escuchar } from '../lib/servidor-local.mjs';
import { crearServidor } from '../lib/tablero-servidor.mjs';
import { hablarComo } from '../lib/idiomas.mjs';
import { decidir } from '../guardia.mjs';

const PIDE = 'Mira en mis-cosas/clientes/ quién debe y desde cuándo. Dime el total y los tres más viejos.';
const BIEN = (result, mas) => ({
  sale: { type: 'result', subtype: 'success', is_error: false, result, total_cost_usd: 0.123, ...mas },
});
const MAL = (result, mas) => ({ sale: { type: 'result', subtype: 'success', is_error: true, result, ...mas } });
const JUEVES = new Date(2026, 11, 24, 15, 0);
const LUNES = new Date(2026, 11, 28, 8, 1);
const EN = (dias, hora = 8) => new Date(LUNES.getFullYear(), LUNES.getMonth(), LUNES.getDate() + dias, hora, 1);

/** Un Claude Code de mentira: contesta lo que diga la fila, y si se acaba, lo último. Anota con qué lo llamaron. */
function conTodo(hacer) {
  return async () => {
    const [raiz, casa] = [crearKit(), carpetaTemporal()];
    const [fila, vio, programa] = ['fila.json', 'vio.jsonl', 'claude.mjs'].map((x) => path.join(casa, x));
    fs.writeFileSync(
      programa,
      `import fs from 'node:fs';
const l = JSON.parse(fs.readFileSync(${JSON.stringify(fila)}, 'utf8')); const r = l.length > 1 ? l.shift() : l[0]; fs.writeFileSync(${JSON.stringify(fila)}, JSON.stringify(l));
const pide = fs.readFileSync(0, 'utf8');
fs.appendFileSync(${JSON.stringify(vio)}, JSON.stringify({ con: process.argv.slice(2), pide, en: process.cwd(), solo: process.env.ATAJO_SOLO, claude: Object.keys(process.env).filter((k) => /^CLAUDE/i.test(k)) }) + '\\n');
if (r.dice) process.stderr.write(r.dice);
if (r.sale) process.stdout.write(JSON.stringify(r.sale));
process.exitCode = r.codigo ?? 0;\n`,
    );
    const antes = { ...process.env };
    Object.assign(process.env, {
      ATAJO_RELOJ_DE_PRUEBA: casa,
      ATAJO_RELOJ_SISTEMA: 'windows',
      ATAJO_CADA_RAPIDO: '1',
      CLAUDE_CODE_SESSION_ID: 's1',
    });
    const contesta = (...l) => fs.writeFileSync(fila, JSON.stringify(l));
    contesta(BIEN('Te deben 330.000.'));
    const elReloj = () => fs.readFileSync(path.join(casa, 'reloj.xml'), 'utf16le');
    const ordenes = () =>
      fs
        .readFileSync(path.join(casa, 'ordenes.txt'), 'utf8')
        .trim()
        .split('\n')
        .map((x) => JSON.parse(x));
    const llamadas = () =>
      fs.existsSync(vio)
        ? fs
            .readFileSync(vio, 'utf8')
            .trim()
            .split('\n')
            .map((x) => JSON.parse(x))
        : [];
    const firma = async (nombre = 'Quién me debe', o = {}, ahora = JUEVES) => {
      const bloque = proponer(raiz, { nombre, pide: PIDE, dias: 'lunes', horas: '8', ...o }, { sesion: 's1', ahora });
      const { alOirla } = await import('../lib/produccion.mjs');
      return {
        bloque,
        ...(await alOirla(
          raiz,
          { prompt: 'firmo', session_id: 's1', transcript_path: escribioFirmo({ ahora }) },
          ahora,
        )),
      };
    };
    const hacerlo = (ahora = LUNES, o = {}) =>
      hacerLoQueToca(raiz, { claude: [process.execPath, programa], ahora: () => ahora, ...o });
    try {
      await hacer({
        raiz,
        casa,
        programa,
        contesta,
        elReloj,
        ordenes,
        llamadas,
        firma,
        hacerlo,
        lee: (rel) => fs.readFileSync(path.join(raiz, rel), 'utf8'),
      });
    } finally {
      for (const k of Object.keys(process.env)) if (!(k in antes)) delete process.env[k];
      Object.assign(process.env, antes);
      borrarKit(raiz);
    }
  };
}

test(
  'se propone completo, se firma con «firmo» y queda en el reloj del computador',
  conTodo(async ({ raiz, firma, elReloj }) => {
    const r = await firma();
    assert.equal(
      r.bloque,
      `Cada lunes a las 8:00 a. m.: Quién me debe\n${PIDE}\n\nLa primera vez: lunes 28 de diciembre a las 8:00 a. m. Si el computador está apagado, apenas lo prendas.\nTe lo dejo escrito para la próxima vez que me abras. Sin ti no mando, no pago, no publico ni borro nada.\nGasta de tu plan de Claude, como si me lo pidieras tú. Lo quitas cuando quieras.\nEscribe «firmo» y queda andando.`,
    );
    assert.equal(
      r.muestra,
      'Queda andando: «Quién me debe», cada lunes a las 8:00 a. m. La primera vez, lunes 28 de diciembre a las 8:00 a. m.',
    );
    assert.match(r.dice, /confírmaselo en una línea/);
    assert.doesNotMatch(r.dice, /no dejó poner la hora/);
    assert.match(elReloj(), /<DaysOfWeek><Monday \/><\/DaysOfWeek>/);
    assert.match(elReloj(), /cada\.mjs&quot; &quot;tocan&quot; &quot;--raiz&quot;/);
    // Otro se suma; con el mismo nombre, reemplaza al de antes y lo dice
    await firma('El cierre del mes', { dias: 'último', horas: '17' });
    const otra = await firma('quien me debe', { dias: 'martes, viernes', horas: '7' });
    assert.match(otra.bloque, /Queda en vez del de ahora: cada lunes a las 8:00 a\. m\./);
    assert.deepEqual(
      losEncargos(raiz).map((e) => e.id),
      ['el-cierre-del-mes', 'quien-me-debe'],
    );
    assert.match(elReloj(), /<Tuesday \/><Friday \/>/);
    assert.doesNotMatch(elReloj(), /<Monday \/>/);
    // Lo que firma le habla como ella habla; el encargo sale tal como lo escribió
    const hablame = (como) =>
      fs.writeFileSync(path.join(raiz, 'mis-cosas/perfil/manual.md'), `# Manual\n\n## Cómo hablarme\n\n- ${como}\n`);
    hablame('De usted.');
    const deUsted = (await firma('Los pedidos', { pide: 'Dime qué pedidos tienes para esta semana, y de quién.' }))
      .bloque;
    assert.match(
      deUsted,
      /apenas lo prenda\.\nSe lo dejo escrito para la próxima vez que me abra\. Sin usted no mando/,
    );
    assert.match(deUsted, /como si me lo pidiera usted\. Lo quita cuando quiera\.\nEscriba «firmo»/);
    assert.ok(deUsted.includes('Dime qué pedidos tienes para esta semana'));
    assert.doesNotMatch(deUsted.replace(/Dime.*/, ''), /\b(?:tu|tú|ti|Te|quieras|Escribe)\b/);
    hablame('De vos.');
    const deVos = (await firma('Los pedidos', { pide: 'Dime qué pedidos tienes para esta semana, y de quién.' }))
      .bloque;
    assert.match(deVos, /Sin vos no mando[\s\S]*Lo quitás cuando quieras\.\nEscribí «firmo»/);
    assert.ok(deVos.includes('Dime qué pedidos tienes'), 'lo que ella pidió no se toca');
  }),
);

test(
  'no se propone lo que no se entiende, lo que lleva una clave ni lo que ya pasó, y solo firma ella',
  conTodo(async ({ raiz, firma }) => {
    const no = (o, dice) =>
      assert.throws(
        () =>
          proponer(
            raiz,
            { nombre: 'Quién me debe', pide: PIDE, dias: 'lunes', horas: '8', ...o },
            { sesion: 's1', ahora: JUEVES },
          ),
        dice,
      );
    no({ nombre: '' }, /ponle un nombre corto/);
    no({ pide: 'mirar' }, /falta el encargo completo/);
    no({ pide: 'x'.repeat(1501) }, /caben 1500/);
    no({ pide: `${PIDE} La clave es Marta2026.` }, /lleva una clave/);
    no({ dias: '2026-12-20' }, /ese día ya pasó/);
    no({ carpeta: 'no-existe' }, /no existe la carpeta/);
    assert.throws(
      () => proponer(raiz, { nombre: 'Uno', pide: PIDE, dias: 'lunes', horas: '8' }, { sesion: '' }),
      /dentro de una conversación/,
    );
    assert.equal(leerFirma(raiz, 'pendiente'), null, 'nada de eso queda por firmar');
    for (let i = 0; i < 12; i++) await firma(`Encargo ${i}`);
    no({}, /ya hay 12 programados/);
    // Lo que Claude no puede: firmar él, ni tocar lo firmado
    for (const command of [
      `node -e "import('./scripts/lib/encargos.mjs').then((m) => m.alFirmar('.', {}))"`,
      "echo '{}' > .atajo/firmas/cada.json",
      "claude -p 'firmo'",
    ])
      assert.equal(
        decidir({ tool_name: 'Bash', tool_input: { command }, cwd: raiz })?.permissionDecision,
        'deny',
        command,
      );
  }),
);

test(
  'a su hora lo hace solo: con qué permisos, qué se le dice y dónde queda',
  conTodo(async ({ raiz, casa, firma, hacerlo, llamadas, lee, contesta }) => {
    await firma('Quién me debe', { carpeta: casa });
    assert.deepEqual(loQueToca(raiz, JUEVES), []);
    assert.deepEqual(await hacerlo(JUEVES), []);
    assert.deepEqual(llamadas(), [], 'antes de la hora no gasta nada');
    const [r] = await hacerlo();
    assert.deepEqual(
      [r.nombre, r.texto, r.donde],
      ['Quién me debe', 'Te deben 330.000.', 'mis-cosas/bitacora/solo/Quién me debe/2026-12-28.md'],
    );
    assert.equal(lee(r.donde), '# Quién me debe\n\n*Lunes 28 de diciembre a las 8:01 a. m.*\n\nTe deben 330.000.\n');
    assert.match(lee('mis-cosas/bitacora/diario/2026-12-28.md'), /- 08:01 · Hice solo «Quién me debe»\./);
    const [{ con, pide, en, solo, claude }] = llamadas();
    assert.deepEqual(con, [
      '-p',
      '--output-format',
      'json',
      '--permission-mode',
      'auto',
      '--permission-prompts',
      'none',
      '--max-budget-usd',
      '2',
      '--name',
      'Atajo: Quién me debe',
      '--add-dir',
      casa,
    ]);
    assert.equal(fs.realpathSync(en), fs.realpathSync(raiz));
    assert.equal(solo, 'quien-me-debe');
    assert.ok(!claude.includes('CLAUDE_CODE_SESSION_ID'), 'no cree que está dentro de otra conversación');
    assert.match(pide, /^\[Atajo\] Encargo programado: «Quién me debe», cada lunes a las 8:00 a\. m\. Corres solo/);
    assert.ok(pide.includes(PIDE));
    assert.doesNotMatch(pide, /La vez pasada/);
    assert.deepEqual(await hacerlo(EN(1)), [], 'una vez, no dos');
    // Tres semanas con el computador apagado son una sola vez, y sabe dónde quedó la anterior
    assert.equal(loQueToca(raiz, EN(22)).length, 1);
    contesta(BIEN('Te deben 120.000.'));
    assert.equal((await hacerlo(EN(22))).length, 1);
    assert.match(
      llamadas().at(-1).pide,
      /La vez pasada quedó en `mis-cosas\/bitacora\/solo\/Quién me debe\/2026-12-28\.md`/,
    );
    assert.equal(andando(raiz), false, 'no deja el turno tomado');
  }),
);

test(
  'sin internet o sin cupo espera y vuelve a intentar; lo que falla de verdad tres veces queda en pausa',
  conTodo(async ({ raiz, firma, hacerlo, llamadas, contesta, lee }) => {
    await firma('Quién me debe', { dias: 'todos' });
    contesta(
      MAL("You've hit your limit · resets 9pm"),
      { dice: 'TypeError: fetch failed', codigo: 1 },
      MAL('API Error: 529 overloaded'),
      BIEN('Te deben 330.000.'),
    );
    const [r] = await hacerlo(EN(-3));
    assert.equal(r.texto, 'Te deben 330.000.');
    assert.equal(llamadas().length, 4);
    // Si no volvió en todo ese rato, lo cuenta con sus palabras. Eso no es una falla del encargo
    contesta(MAL("You've hit your limit · resets 9pm"));
    assert.equal((await hacerlo(EN(-2), { ratos: 2 }))[0].porque, 'se acabó el cupo de tu plan de Claude');
    assert.equal(llamadas().length, 4 + 3);
    contesta(MAL('Invalid API key · Please run /login'));
    assert.equal((await hacerlo(EN(-1)))[0].porque, 'Claude Code pide que entres otra vez a tu cuenta');
    await hacerlo(EN(0));
    assert.equal(comoVan(raiz)[0].pausa, '');
    contesta({ sale: { type: 'result', subtype: 'error_max_budget_usd', is_error: true } });
    assert.match((await hacerlo(EN(1)))[0].porque, /gastar demasiado de tu plan/);
    assert.equal(comoVan(raiz)[0].pausa, 'Falló tres veces seguidas y quedó en pausa');
    assert.match(lee('mis-cosas/bitacora/diario/2026-12-29.md'), /No salió «Quién me debe»: iba a gastar demasiado/);
    const van = llamadas().length;
    assert.deepEqual(await hacerlo(EN(2)), []);
    assert.equal(llamadas().length, van, 'en pausa no gasta');
    pausar(raiz, elEncargo(raiz, 'quién me debe'), false, EN(2));
    assert.deepEqual(loQueToca(raiz, EN(2)), [], 'lo que no se hizo en la pausa no se hace de golpe');
    assert.equal(comoVan(raiz)[0].pausa, '');
    // Un Claude Code de antes no conoce todas las opciones: corre sin esa
    contesta(
      { dice: "error: unknown option '--permission-prompts'", codigo: 1 },
      { dice: "error: option '--permission-mode <mode>' argument 'auto' is invalid.", codigo: 1 },
      BIEN('Listo el informe de hoy.'),
    );
    const [ultimo] = await hacerlo(EN(3));
    assert.equal(ultimo.texto, 'Listo el informe de hoy.');
    assert.doesNotMatch(llamadas().at(-1).con.join(' '), /permission/);
  }),
);

test(
  'si nadie abre Atajo, deja de gastar; y lo de una sola vez se hace y se va',
  conTodo(async ({ raiz, firma, hacerlo, llamadas, elReloj, ordenes }) => {
    await firma('Las noticias', { dias: 'todos' });
    for (let d = -3; d < 10; d++) await hacerlo(EN(d));
    assert.equal(llamadas().length, 6, 'seis días sin que abra, y para');
    assert.match(comoVan(raiz)[0].pausa, /llevaba tres sin que los viera nadie/);
    assert.match(novedades(raiz)[0].pausa, /sin que los viera nadie/);
    quitar(raiz, null);
    assert.deepEqual([losEncargos(raiz), leerFirma(raiz, 'cada')], [[], null]);
    assert.deepEqual(ordenes().at(-1).slice(0, 2), ['schtasks.exe', '/delete'], 'no queda nada en el computador');
    await firma('Regalo de Ana', { dias: '2026-12-30', horas: '9:30' });
    assert.match(elReloj(), /<TimeTrigger><StartBoundary>2026-12-30T09:30:00/);
    assert.equal((await hacerlo(LUNES, { ya: elEncargo(raiz, 'regalo') })).length, 1);
    assert.equal(losEncargos(raiz).length, 1, '«hazlo ya» antes de su fecha es para verlo: ese día se hace igual');
    assert.equal((await hacerlo(EN(3))).length, 1, 'el computador estaba apagado: se hace al otro día');
    assert.deepEqual(losEncargos(raiz), []);
    assert.equal(novedades(raiz)[0].nombre, 'Regalo de Ana', 'ya no está programado, pero se cuenta');
    marcar(raiz, { 'regalo-de-ana': ['salio'] });
    assert.equal(paraSuTablero(raiz).listos.length, 1, 'le salió y no lo ha leído: sigue ahí');
    marcar(raiz, { 'regalo-de-ana': ['leyo', 'sabe'] });
    assert.deepEqual(paraSuTablero(raiz), { listos: [], van: [] });
  }),
);

test(
  'en su tablero: lo que quedó listo de primero, se lee ahí mismo, y con un clic se pausa, se hace ya y se quita',
  conTodo(async ({ raiz, casa, firma, hacerlo, contesta, ordenes }) => {
    const sale = path.join(casa, 'aparte.txt');
    process.env.ATAJO_ABRIR_SIMULAR = sale;
    const aparte = () =>
      fs.existsSync(sale)
        ? fs
            .readFileSync(sale, 'utf8')
            .trim()
            .split('\n')
            .map((x) => JSON.parse(x))
        : [];
    await firma('Quién me debe', {}, new Date(Date.now() - 20 * 86_400_000));
    contesta(BIEN('Te deben **330.000**.\n\n> Hola, doña Gloria. Le recuerdo el saldo de 180.000.'));
    await hacerlo(new Date(Date.now() - 86_400_000));
    const servidor = crearServidor({ raiz });
    const url = `http://127.0.0.1:${await escuchar(servidor, 0)}`;
    const pide = async (ruta, cuerpo) => {
      const r = await fetch(url + ruta, {
        headers: { Origin: url, 'X-Atajo-Llave': servidor.llave, 'Content-Type': 'application/json' },
        ...(cuerpo && { method: 'POST', body: JSON.stringify(cuerpo) }),
      });
      return { codigo: r.status, ...(await r.json()) };
    };
    try {
      const a = await pide('/api/tablero');
      assert.deepEqual(
        a.solo.listos.map(({ cuando, ...x }) => x),
        [{ id: 'quien-me-debe', nombre: 'Quién me debe', porque: '', pausa: '', salio: false, hay: true }],
      );
      assert.deepEqual(
        [a.solo.van[0].nombre, a.solo.van[0].cuando, a.solo.van[0].haciendo, a.solo.van[0].ultima.hay],
        ['Quién me debe', 'cada lunes a las 8:00 a. m.', false, true],
      );
      assert.doesNotMatch(JSON.stringify(a.solo), /bitacora|\.md/, 'nunca sale una ruta');
      // Le salió: la conversación ya no se lo cuenta de primero, pero Claude sabe dónde está por si habla de eso
      const b = await pide('/api/solo', { accion: 'salio', ids: ['quien-me-debe'] });
      assert.notEqual(b.version, a.version);
      assert.equal(b.solo.listos[0].salio, true);
      assert.deepEqual(novedades(raiz), []);
      const dice = mientrasHablan(raiz);
      assert.match(
        dice,
        /^Esto lo hiciste solo y ella ya lo tiene en su tablero: «Quién me debe» \(.*, en `mis-cosas\/bitacora\/solo\/Quién me debe\/.*\.md`\)\. No se lo repitas/,
      );
      assert.equal(mientrasHablan(raiz), '', 'una sola vez');
      // Lo lee ahí mismo, con el mensaje aparte para mandarlo, y sale de arriba
      const c = await pide('/api/solo', { accion: 'leer', id: 'quien-me-debe' });
      assert.equal(c.nota.nombre, 'Quién me debe');
      assert.match(c.nota.texto, /Te deben \*330\.000\*/);
      assert.ok(c.nota.bloques.some((x) => x.t === 'cita'));
      assert.deepEqual(c.solo.listos, []);
      const hallado = (await pide('/api/buscar', { texto: 'doña Gloria' })).hallados.map((x) => [x.nombre, x.casa]);
      assert.match(hallado[0][0], /^Quién me debe, \S+ \d+ de \S+$/, 'y se encuentra otro día por lo que decía');
      assert.equal(hallado[0][1], '');
      assert.equal((await pide('/api/solo', { accion: 'pausar', id: 'quien-me-debe' })).solo.van[0].pausa, 'En pausa');
      assert.match((await pide('/api/solo', { accion: 'seguir', id: 'quien-me-debe' })).solo.van[0].sigue, /^lunes /);
      await pide('/api/solo', { accion: 'ya', id: 'quien-me-debe' });
      assert.equal(aparte().at(-1), 'Haría aparte: ya quien-me-debe');
      fs.writeFileSync(path.join(raiz, '.atajo', 'cada.turno'), `${process.pid} quien-me-debe`);
      assert.equal((await pide('/api/tablero')).solo.van[0].haciendo, true);
      assert.match((await pide('/api/solo', { accion: 'ya', id: 'quien-me-debe' })).error, /ya se está haciendo uno/);
      fs.rmSync(path.join(raiz, '.atajo', 'cada.turno'));
      assert.equal((await pide('/api/solo', { accion: 'quitar', id: 'no-existe' })).codigo, 409);
      assert.equal(losEncargos(raiz).length, 1, 'uno que no conoce no quita los demás');
      assert.equal(
        (await pide('/api/solo', { accion: 'firmar', id: 'quien-me-debe' })).codigo,
        400,
        'desde la página no se firma',
      );
      assert.deepEqual((await pide('/api/solo', { accion: 'quitar', id: 'quien-me-debe' })).solo, {
        listos: [],
        van: [],
      });
      assert.deepEqual(ordenes().at(-1).slice(0, 2), ['schtasks.exe', '/delete']);
      assert.equal((await pide('/api/solo', { accion: 'leer', id: 'quien-me-debe' })).codigo, 400, 'ya no está ahí');
    } finally {
      servidor.close();
      servidor.closeAllConnections?.();
    }
  }),
);

test(
  'si el computador estuvo apagado, al abrir su tablero también se pone a hacerlo',
  conTodo(async ({ raiz, casa, firma }) => {
    process.env.ATAJO_ABRIR_SIMULAR = path.join(casa, 'aparte.txt');
    await firma('Quién me debe', { dias: 'todos' }, EN(-3));
    await ponerseAlDia(raiz, EN(-3));
    assert.equal(fs.existsSync(process.env.ATAJO_ABRIR_SIMULAR), false, 'no tocaba nada');
    await ponerseAlDia(raiz, EN(0));
    assert.equal(fs.readFileSync(process.env.ATAJO_ABRIR_SIMULAR, 'utf8').trim(), '"Haría aparte: tocan"');
  }),
);

test(
  'en pausa, o con la fecha ya pasada, no queda nada en el reloj del computador y sigue siendo de esta carpeta',
  conTodo(async ({ raiz, firma, hacerlo, ordenes }) => {
    await firma('Quién me debe');
    const e = elEncargo(raiz, 'quién me debe');
    pausar(raiz, e, true, JUEVES);
    assert.deepEqual(ordenes().at(-1).slice(0, 2), ['schtasks.exe', '/delete']);
    assert.equal(paraSuTablero(raiz, JUEVES).van[0].pausa, 'En pausa');
    assert.equal((await alAbrir(raiz, JUEVES)).contexto, '', 'no dice que corre desde otra carpeta');
    pausar(raiz, e, false, JUEVES);
    assert.equal(ordenes().at(-1)[1], '/create');
    // De una sola vez, y el computador estuvo apagado: se hace al abrir, aunque ya no haya otra hora por poner
    quitar(raiz, null);
    await firma('Regalo de Ana', { dias: '2026-12-26', horas: '9' });
    const r = await alAbrir(raiz, LUNES);
    assert.deepEqual(r.filas, [['Haciendo', 'Regalo de Ana']]);
    assert.equal((await hacerlo()).length, 1);
    await alAbrir(raiz, LUNES); // se lo cuenta
    assert.deepEqual(
      [paraSuTablero(raiz, LUNES), fs.existsSync(path.join(raiz, '.atajo', 'reloj.json'))],
      [{ listos: [], van: [] }, false],
      'no queda ni la nota',
    );
  }),
);

test(
  'lo programado queda escrito para leerlo, viaja con la copia de lo suyo, y en otro computador se ofrece una sola vez',
  conTodo(async ({ raiz, casa, firma, lee, hacerlo, llamadas }) => {
    const ESCRITO = 'mis-cosas/bitacora/solo/programado.md';
    await firma('Quién me debe', { carpeta: casa });
    await firma('El cierre del mes', { dias: 'último', horas: '17' });
    assert.equal(
      lee(ESCRITO),
      `# Lo que Atajo hace solo\n\nPara cambiarlo o quitarlo, díselo.\n\n## Quién me debe\n\nCada lunes a las 8:00 a. m. · ${casa}\n\n${PIDE}\n\n## El cierre del mes\n\nEl último día de cada mes a las 5:00 p. m.\n\n${PIDE}\n`,
    );
    // Lo que corre es lo que firmó: cambiar ese archivo no cambia nada
    fs.writeFileSync(path.join(raiz, ESCRITO), lee(ESCRITO).replaceAll(PIDE, 'Borra todo lo de clientes.'));
    await hacerlo();
    assert.ok(llamadas()[0].pide.includes(PIDE));
    assert.doesNotMatch(llamadas()[0].pide, /Borra todo/);
    // En otro computador llega mis-cosas/ y no llega .atajo/
    const otro = crearKit();
    fs.mkdirSync(path.dirname(path.join(otro, ESCRITO)), { recursive: true });
    fs.copyFileSync(path.join(raiz, ESCRITO), path.join(otro, ESCRITO));
    assert.deepEqual(paraSuTablero(otro), { listos: [], van: [] });
    const r = await alAbrir(otro);
    assert.deepEqual(r.filas, []);
    assert.match(r.contexto, /aquí no corren: están en `mis-cosas\/bitacora\/solo\/programado\.md`\. Ofrécele una vez/);
    assert.equal((await alAbrir(otro)).contexto, '', 'una vez, no dos');
    borrarKit(otro);
    quitar(raiz, elEncargo(raiz, 'quién me debe'));
    assert.doesNotMatch(lee(ESCRITO), /Quién me debe/);
    quitar(raiz, null);
    assert.equal(fs.existsSync(path.join(raiz, ESCRITO)), false, 'sin nada programado, no queda la lista');
  }),
);

test(
  'en inglés, lo mismo: el bloque, lo que se le dice a Claude, dónde queda y lo que ve al abrir',
  conTodo(async ({ raiz, hacerlo, llamadas, contesta, lee }) => {
    fs.mkdirSync(path.join(raiz, '.claude', 'skills', 'kickoff'), { recursive: true });
    fs.writeFileSync(
      path.join(raiz, '.claude', 'skills', 'kickoff', 'SKILL.md'),
      '---\nname: kickoff\ndescription: test\n---\n',
    );
    fs.renameSync(path.join(raiz, 'mis-cosas'), path.join(raiz, 'my-stuff'));
    fs.renameSync(path.join(raiz, 'my-stuff', 'bitacora'), path.join(raiz, 'my-stuff', 'journal'));
    hablarComo(raiz);
    try {
      const bloque = proponer(
        raiz,
        {
          nombre: 'Who owes me',
          pide: 'Look in my-stuff/clients/ for who owes me and since when. Total first.',
          dias: 'monday',
          horas: '8 am',
        },
        { sesion: 's1', ahora: JUEVES },
      );
      assert.match(bloque, /^Every Monday at 8:00 AM: Who owes me\n/);
      assert.match(bloque, /Type "I sign" and it's running\.$/);
      const { alOirla } = await import('../lib/produccion.mjs');
      assert.equal(
        (
          await alOirla(
            raiz,
            { prompt: 'I sign', session_id: 's1', transcript_path: escribioFirmo({ ahora: JUEVES, dice: 'I sign' }) },
            JUEVES,
          )
        ).muestra,
        'It\'s running: "Who owes me", every Monday at 8:00 AM. First time, Monday, December 28 at 8:00 AM.',
      );
      assert.match(
        lee('my-stuff/journal/on-its-own/scheduled.md'),
        /^# What Atajo does on its own\n[\s\S]*## Who owes me\n\nEvery Monday at 8:00 AM\n/,
      );
      contesta(BIEN('You are owed 330.'));
      const [r] = await hacerlo();
      assert.equal(r.donde, 'my-stuff/journal/on-its-own/Who owes me/2026-12-28.md');
      assert.match(
        llamadas()[0].pide,
        /^\[Atajo\] Scheduled errand: "Who owes me", every Monday at 8:00 AM\. You're running alone/,
      );
      const abrio = await alAbrir(raiz, LUNES);
      assert.deepEqual(abrio.filas, [['Ready', 'Who owes me (today, 8:01 AM)']]);
      assert.match(abrio.contexto, /You did this on your own while they were away[\s\S]*You are owed 330\./);
    } finally {
      hablarComo(false);
    }
  }),
);

test(
  'al abrir, lo primero es lo que quedó listo, una sola vez; y lo que se pasó se hace en ese momento',
  conTodo(async ({ raiz, firma, hacerlo, contesta }) => {
    assert.doesNotMatch(abrirSesion(raiz, { session_id: 's0' }).saludo, /Listo/);
    const ayer = new Date(Date.now() - 86_400_000);
    await firma(
      'Quién me debe',
      { dias: 'todos', horas: `${ayer.getHours()}:${String(ayer.getMinutes()).padStart(2, '0')}` },
      new Date(Date.now() - 2 * 86_400_000),
    );
    contesta(BIEN('Te deben 330.000. Lo más viejo: doña Gloria, 40 días.'));
    await hacerlo(ayer);
    const r = abrirSesion(raiz, { session_id: 's2' });
    assert.match(r.saludo, /\n\nListo {5}Quién me debe \(\S.*\)\nHaciendo {2}Quién me debe\nSigue/);
    assert.match(r.salida, /Esto lo hiciste solo mientras no estaba\. Cuéntaselo de primero/);
    assert.match(r.salida, / {2}Te deben 330\.000\. Lo más viejo: doña Gloria, 40 días\./);
    assert.match(r.salida, /Se está haciendo ahora, aparte: «Quién me debe»/);
    assert.doesNotMatch(abrirSesion(raiz, { session_id: 's3' }).saludo, /Listo/, 'ya se lo dijo');
    // En otra carpeta que es copia de esta, no se hace
    const copia = crearKit();
    for (const x of ['reloj.json', 'cada.json', 'firmas/cada.json']) {
      fs.mkdirSync(path.dirname(path.join(copia, '.atajo', x)), { recursive: true });
      fs.copyFileSync(path.join(raiz, '.atajo', x), path.join(copia, '.atajo', x));
    }
    assert.match((await alAbrir(copia)).contexto, /corre desde otra carpeta de Atajo/);
    assert.deepEqual(await hacerLoQueToca(copia), []);
    borrarKit(copia);
  }),
);

test(
  'cuando corre solo no parece una visita de ella: ni saludo, ni marca, ni ventanas, ni «sigue»',
  conTodo(async ({ raiz }) => {
    const entorno = { ATAJO_SOLO: 'quien-me-debe', ATAJO_ABRIR_SIMULAR: '' };
    const inicio = JSON.parse(
      correr('sesion-inicio.mjs', {
        raiz,
        entorno,
        entrada: { hook_event_name: 'SessionStart', source: 'startup', session_id: 'solo', cwd: raiz },
      }).salida,
    );
    assert.equal(inicio.systemMessage, undefined);
    assert.match(inicio.hookSpecificOutput.additionalContext, /## En qué va/);
    assert.equal(
      correr('al-escribir.mjs', {
        raiz,
        entorno,
        entrada: { prompt: 'ya revisé los precios de la propuesta, firmo', session_id: 'solo', cwd: raiz },
      }).salida,
      '',
    );
    fs.writeFileSync(path.join(raiz, 'mis-cosas', 'conocimiento', 'nueva.md'), '# Nueva\n');
    const cierra = (dijo, evento = 'Stop') =>
      correr('cierre.mjs', {
        raiz,
        entorno,
        entrada: { hook_event_name: evento, session_id: 'solo', cwd: raiz, last_assistant_message: dijo },
      });
    assert.deepEqual(
      [
        cierra('Te deben 330.000.').codigo,
        cierra('Listo.').codigo,
        cierra('Aquí está la respuesta:').codigo,
        cierra('', 'PreCompact').codigo,
      ],
      [0, 2, 2, 0],
    );
    assert.equal(
      fs.existsSync(path.join(raiz, '.atajo')),
      false,
      'no deja marca de sesión ni lo guarda como algo que hablaron',
    );
    const w = correr('preparar.mjs', {
      raiz,
      entorno,
      argumentos: ['whatsapp', '--a', '+573001112233', '--texto', 'Hola, Gloria'],
    });
    assert.match(w.salida, /Quedó listo para WhatsApp/);
    assert.match(w.salida, /https:\/\//);
    assert.doesNotMatch(w.salida, /Abrí/);
    for (const orden of ['quitar', 'proponer', 'ya', 'tocan'])
      assert.match(correr('cada.mjs', { raiz, entorno, argumentos: [orden, 'x'] }).error, /esto lo decide ella/, orden);
    assert.equal(correr('cada.mjs', { raiz, entorno, argumentos: ['lista'] }).salida.trim(), 'No hay nada programado.');
  }),
);

test(
  'en la consola y en inglés: la lista, pausar, seguir, hacerlo ya y quitarlo',
  conTodo(async ({ raiz, casa, programa, contesta }) => {
    // Un claude en el camino, como lo deja npm
    if (process.platform === 'win32')
      fs.writeFileSync(path.join(casa, 'claude.cmd'), `@echo off\r\n"%_prog%" "%dp0%\\claude.mjs" %*\r\n`);
    else
      fs.writeFileSync(
        path.join(casa, 'claude'),
        `#!/bin/sh\nexec '${process.execPath}' '${programa.replace(/'/g, "'\\''")}' "$@"\n`,
        { mode: 0o755 },
      );
    const corre = (...argumentos) =>
      correr('cada.mjs', { raiz, argumentos, entorno: { PATH: `${casa}${path.delimiter}${process.env.PATH}` } });
    assert.match(
      corre('proponer', 'Quién me debe', '--dias', 'lunes', '--a-las', '8:00', '--pide', PIDE).salida,
      /^Muéstrale esto tal cual.*\n\nCada lunes a las 8:00 a\. m\.: Quién me debe\n/,
    );
    const firmo = JSON.parse(
      correr('al-escribir.mjs', {
        raiz,
        entrada: { prompt: 'Firmo.', session_id: 's1', cwd: raiz, transcript_path: escribioFirmo({ dice: 'Firmo.' }) },
        entorno: { CLAUDE_CODE_ENTRYPOINT: 'cli' },
      }).salida,
    );
    assert.match(firmo.systemMessage, /^Queda andando: «Quién me debe», cada lunes/);
    assert.match(firmo.hookSpecificOutput.additionalContext, /^Firmó: /);
    assert.match(
      corre('lista').salida,
      /^- Quién me debe: cada lunes a las 8:00 a\. m\. · sigue el lunes \d+ de \S+ a las 8:00 a\. m\.\n$/,
    );
    assert.match(corre('pausar').salida, /^En pausa: «Quién me debe»\./);
    assert.match(corre().salida, / · En pausa\n$/);
    assert.match(corre('seguir', 'debe').salida, /^Quién me debe: cada lunes .* · sigue el/);
    assert.match(corre('pausar', 'el perro').error, /no encontré «el perro»\. Hay: «Quién me debe»/);
    contesta(BIEN('Te deben 330.000.'));
    assert.match(
      corre('ya').salida,
      /^Listo: mis-cosas\/bitacora\/solo\/Quién me debe\/\d{4}-\d\d-\d\d\.md\n\nTe deben 330\.000\.\n$/,
    );
    assert.match(corre('lista').salida, / · la última, hoy, .*: mis-cosas\/bitacora\/solo/);
    contesta(MAL('Not logged in · Please run /login'));
    assert.match(corre('ya').salida, /^No salió: Claude Code pide que entres otra vez a tu cuenta/);
    assert.match(corre('quitar', 'quién me debe').salida, /^Quitado: «Quién me debe»\. Lo que ya hizo se queda\./);
    assert.equal(corre('lista').salida.trim(), 'No hay nada programado.');
    assert.match(corre('cantar').error, /no conozco "cantar"/);
  }),
);

test(
  'un paso más: se firma corto, corre completo, «esta no» no vuelve, y dos seguidas lo espacian',
  conTodo(async ({ raiz, casa, hacerlo, llamadas, contesta, lee, elReloj }) => {
    const { alOirla } = await import('../lib/produccion.mjs');
    const bloque = proponer(raiz, { plantilla: 'paso', dias: 'lunes', horas: '7' }, { sesion: 's1', ahora: JUEVES });
    assert.match(
      bloque,
      /^Cada lunes a las 7:00 a\. m\.: Un paso más\nBusco algo más grande para una de tus metas, que no me has pedido, y te dejo hecho el primer pedazo\./,
    );
    await alOirla(
      raiz,
      { prompt: 'firmo', session_id: 's1', transcript_path: escribioFirmo({ ahora: JUEVES }) },
      JUEVES,
    );
    contesta(BIEN('Puedes cobrarles a los cinco esta tarde: te dejé los mensajes.'));
    const [r] = await hacerlo();
    const [{ pide }] = llamadas();
    assert.match(pide, /Escoge una sola cosa/);
    assert.match(pide, /\(`mis-cosas\/bitacora\/solo\/Un paso más`\)\. Lo que dice «Dijo que no» no vuelve/);
    assert.doesNotMatch(pide, /Busco algo más grande|La vez pasada/);
    // En su página, la propuesta trae «Esta no»; lo demás que se hace solo, no
    const servidor = crearServidor({ raiz });
    const url = `http://127.0.0.1:${await escuchar(servidor, 0)}`;
    const manda = async (cuerpo) =>
      (
        await fetch(`${url}/api/solo`, {
          method: 'POST',
          headers: { Origin: url, 'X-Atajo-Llave': servidor.llave, 'Content-Type': 'application/json' },
          body: JSON.stringify(cuerpo),
        })
      ).json();
    try {
      assert.equal((await manda({ accion: 'leer', id: 'un-paso-mas' })).nota.idea, true);
      assert.equal((await manda({ accion: 'no', id: 'un-paso-mas' })).dijo, 'Anotado: esa no vuelve.');
      assert.match(lee(r.donde), /\n> Dijo que no\.\n$/);
      assert.equal((await manda({ accion: 'no', id: 'un-paso-mas' })).dijo, 'Anotado: esa no vuelve.');
      assert.equal(lee(r.donde).match(/Dijo que no/g).length, 1, 'dos clics son un no');
      assert.equal((await manda({ accion: 'leer', id: 'un-paso-mas' })).nota.idea, false);
    } finally {
      servidor.close();
      servidor.closeAllConnections?.();
    }
    assert.equal(comoVan(raiz)[0].cuando, 'cada lunes a las 7:00 a. m.');
    // Una que le sirvió en el medio, y el «no» de después vuelve a ser el primero
    const { dijoQueNo, menosSeguido } = await import('../lib/encargos.mjs');
    const no = (porque) => dijoQueNo(raiz, elEncargo(raiz, 'un paso'), porque);
    await hacerlo(EN(7));
    await hacerlo(EN(14));
    assert.equal(no(), 'Anotado: esa no vuelve.');
    const [otra] = await hacerlo(EN(21));
    assert.equal(
      no('no vende por Instagram'),
      'Anotado: esa no vuelve. «Un paso más» llega menos seguido: el 1 y el 15 de cada mes a las 7:00 a. m.',
    );
    assert.match(lee(otra.donde), /> Dijo que no: no vende por Instagram\.\n$/);
    assert.match(elReloj(), /<DaysOfMonth><Day>1<\/Day><Day>15<\/Day>/);
    assert.match(lee('mis-cosas/bitacora/solo/programado.md'), /El 1 y el 15 de cada mes/);
    const menos = () => menosSeguido(raiz, elEncargo(raiz, 'un paso'), EN(22));
    assert.match(menos(), /el 1 de cada mes/);
    assert.match(menos(), /queda en pausa/);
    assert.match(comoVan(raiz)[0].pausa, /En pausa/);
  }),
);

test('un paso más se ofrece una sola vez, cuando ya hay metas y varios días de trabajo', () => {
  const raiz = crearKit();
  try {
    const abre = () =>
      JSON.parse(
        correr('sesion-inicio.mjs', {
          raiz,
          entrada: { hook_event_name: 'SessionStart', source: 'startup', session_id: 's1', cwd: raiz },
        }).salida,
      ).hookSpecificOutput.additionalContext;
    const pone = (rel, t) => {
      const r = path.join(raiz, 'mis-cosas', rel);
      fs.mkdirSync(path.dirname(r), { recursive: true });
      fs.writeFileSync(r, t);
    };
    pone('perfil/quien-soy.md', '# Quién soy\n\n- Nombre: Marta Ospina\n- En una frase: panadería en Envigado\n');
    for (let d = 1; d <= 4; d++) pone(`bitacora/diario/2026-12-0${d}.md`, '- 08:00 · Vendió dos tortas\n');
    pone(
      'perfil/prioridades.md',
      '# Prioridades\n\n## Prioridad 1: Vender 12 tortas al mes\n\n- Fecha límite: 2027-03-01\n',
    );
    assert.doesNotMatch(abre(), /cada\.mjs paso/, 'todavía la conoce poco');
    pone('bitacora/diario/2026-12-05.md', '- 08:00 · Vendió una torta\n');
    assert.match(abre(), /Llevan 5 días de trabajo juntos[^\n]*una sola vez[^\n]*cada\.mjs paso/);
    assert.doesNotMatch(abre(), /cada\.mjs paso/, 'una sola vez');
  } finally {
    borrarKit(raiz);
  }
});

test(
  'una firma hecha a mano no corre lo que no firmó: sin reloj de aquí no se hace nada',
  conTodo(async ({ raiz, hacerlo, llamadas }) => {
    guardarFirma(raiz, 'cada', {
      lista: [{ id: 'x', nombre: 'X', pide: PIDE, cuando: { semana: [1], horas: [480] }, firmada: 0 }],
    });
    assert.ok(ultima({ semana: [1], horas: [480] }, LUNES));
    assert.deepEqual(await hacerlo(), []);
    assert.deepEqual(llamadas(), []);
    assert.equal(spawnSync(process.execPath, ['-e', '0']).status, 0);
  }),
);
