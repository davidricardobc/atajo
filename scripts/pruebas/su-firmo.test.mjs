// Pruebas de scripts/lib/su-firmo.mjs: una firma vale si su «firmo» está en la conversación donde se firmó. Un programa que deja
// el archivo escrito no firma por ella. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { borrarKit, correr, crearKit, escribioFirmo, trabajo } from './ayuda.mjs';
import { conTienda, SANA } from './tienda.mjs';
import { decidir } from '../guardia.mjs';
import { loEscribioUnaPersona } from '../lib/su-firmo.mjs';
import {
  canalesDelEquipo,
  comprobarLoQueDura,
  guardarFirma,
  leerFirma,
  sinComprobar,
  sinSuFirmo,
  sinSuFirmoLaPrimera,
} from '../lib/firmas.mjs';
import { subir, volver } from '../lib/produccion.mjs';

const conKit = async (hacer) => {
  const raiz = crearKit();
  try {
    await hacer(raiz);
  } finally {
    borrarKit(raiz);
  }
};
const hace = (min) => Date.now() - min * 60_000;
/** Firmada ahora, y mostrada hace quince minutos. */
const firma = (conversacion, mas = {}) => ({
  sesion: 's1',
  conversacion,
  creada: hace(15),
  firmada: Date.now(),
  palabras: 'firmo',
  ...mas,
});
/** Lo escribió mientras Claude trabajaba: Claude Code lo apunta así. */
const enFila = (attachment = {}, mas = {}) =>
  escribioFirmo({
    type: 'attachment',
    message: undefined,
    entrypoint: 'claude-vscode',
    attachment: {
      type: 'queued_command',
      prompt: 'firmo',
      commandMode: 'prompt',
      origin: { kind: 'human' },
      humanTurn: true,
      ...attachment,
    },
    ...mas,
  });
const vale = (conversacion, mas) => sinSuFirmo(firma(conversacion, mas)) === '';

test('quién lo escribió: una persona, en la terminal o en VS Code; no un programa ni otra conversación', () => {
  for (const si of [
    {},
    { entrypoint: 'cli' },
    { entrypoint: 'cli', promptSource: 'typed', turnOrigin: 'human' },
    { entrypoint: 'claude-vscode', promptSource: 'sdk', turnOrigin: 'human' },
    { entrypoint: 'claude-vscode', isSidechain: false },
  ])
    assert.equal(loEscribioUnaPersona(si), true, JSON.stringify(si));
  for (const no of [
    { entrypoint: 'sdk-cli' },
    { entrypoint: 'sdk-ts', turnOrigin: 'human' },
    { entrypoint: 'cli', turnOrigin: 'peer' },
    { entrypoint: 'cli', turnOrigin: 'sdk' },
    { entrypoint: 'cli', turnOrigin: 'scheduled' },
    { entrypoint: 'cli', promptSource: 'system' },
    { isMeta: true },
    { isSidechain: true },
  ])
    assert.equal(loEscribioUnaPersona(no), false, JSON.stringify(no));
});

test('el «firmo» se busca en su conversación, a esa hora y dicho por ella', () => {
  assert.ok(vale(escribioFirmo()));
  assert.ok(
    vale(
      escribioFirmo({
        dice: [
          { type: 'text', text: '<ide_opened_file>a.md</ide_opened_file>' },
          { type: 'text', text: 'Sí, firmo.' },
        ],
      }),
    ),
    'VS Code manda aparte el archivo abierto',
  );
  assert.ok(vale(escribioFirmo({ ahora: new Date(Date.now() - 60_000) })), 'un computador lento');
  for (const [por, mal] of Object.entries({
    'otra hora': { ahora: new Date(hace(-3)) },
    'otra sesión adentro': { sessionId: 's9' },
    'otro mensaje': { dice: '¿qué pasa si firmo?' },
    'lo mandó otra conversación': { turnOrigin: 'peer', promptSource: 'system' },
    'una corrida sin nadie': { entrypoint: 'sdk-cli', turnOrigin: 'sdk' },
    'lo puso un gancho': { isMeta: true },
    'lo contestó Claude': { type: 'assistant' },
    'es de un agente': { isSidechain: true },
  }))
    assert.equal(vale(escribioFirmo(mal)), false, por);
  assert.equal(vale(escribioFirmo({ sesion: 'otra' })), false, 'el archivo es de otra conversación');
  const borrada = escribioFirmo();
  fs.rmSync(borrada);
  for (const sin of [borrada, '', undefined])
    assert.match(
      sinSuFirmo(firma(sin)),
      /esa firma no vale: no encuentro el «firmo».*proponlo otra vez para que lo firme/,
    );
  assert.match(sinSuFirmo(null), /no vale/);
});

test('lo escribió mientras Claude trabajaba: queda en fila, y también es de ella', () => {
  assert.ok(vale(enFila()));
  assert.ok(vale(enFila({ origin: undefined })), 'a veces no dice de quién');
  assert.ok(vale(enFila({ prompt: [{ type: 'text', text: 'Sí, firmo.' }] })), 'en VS Code llega como lista');
  assert.ok(vale(enFila({}, { ahora: new Date(hace(10)) })), 'Claude lo recibió diez minutos después');
  for (const [por, mal] of Object.entries({
    'otra conversación': { origin: { kind: 'peer' } },
    'un aviso de tarea': { origin: { kind: 'task-notification' }, commandMode: 'task-notification' },
    'un aviso sin origen': { origin: undefined, commandMode: 'task-notification' },
    'lo puso un programa': { isMeta: true },
    'otra cosa': { type: 'environment' },
    'otro mensaje': { prompt: 'firmo mañana' },
  }))
    assert.equal(vale(enFila(mal)), false, por);
  for (const mas of [{ isSidechain: true }, { entrypoint: 'sdk-cli' }, { sessionId: 's9' }])
    assert.equal(vale(enFila({}, mas)), false, JSON.stringify(mas));
});

test('un «firmo» de antes de ver la propuesta no la firma', () => {
  const antes = { ahora: new Date(hace(16)) };
  assert.equal(vale(escribioFirmo(antes)), false);
  assert.equal(vale(enFila({}, antes)), false);
  assert.equal(
    vale(escribioFirmo({ ahora: new Date(hace(200)) }), { creada: 1 }),
    false,
    'ni diciendo que la propuesta es muy vieja: valen dos horas',
  );
});

test('si Claude Code cambia cómo guarda las conversaciones, lo dice claro y no la pone a firmar en círculos', () => {
  const ruta = escribioFirmo();
  for (const nueva of [
    JSON.stringify({ v: 2, kind: 'prompt', sid: 's1', at: Date.now(), text: 'firmo' }),
    'binario\u0000\u0001',
    JSON.stringify({ type: 'user', sessionId: 's1', at: Date.now(), text: 'firmo' }),
  ]) {
    fs.writeFileSync(ruta, `${nueva}\n`);
    assert.match(
      sinSuFirmo(firma(ruta)),
      /Claude Code cambió la forma de guardar las conversaciones.*No le pidas que firme otra vez.*actualizar Atajo/,
    );
  }
  fs.writeFileSync(ruta, '');
  assert.match(sinSuFirmo(firma(ruta)), /esa firma no vale/, 'vacía no es otra forma de guardar');
  assert.match(
    sinSuFirmo(firma(escribioFirmo({ dice: 'hola' }))),
    /esa firma no vale: no encuentro/,
    'la conoce, y ahí no está',
  );
});

test('una conversación de 40 MB se lee desde el final, sin demorarse', () => {
  const relleno = JSON.stringify({
    type: 'assistant',
    message: { content: 'ñ'.repeat(20_000) },
    sessionId: 's1',
    timestamp: new Date().toISOString(),
  });
  const ruta = escribioFirmo({ antes: Array(500).fill(relleno) });
  fs.appendFileSync(ruta, `${relleno}\n`.repeat(500));
  assert.ok(fs.statSync(ruta).size > 38e6);
  const { sale, ms } = trabajo(() => vale(ruta));
  assert.ok(sale);
  assert.ok(ms < 5000, `${ms} ms`);
});

test('producción: una firma escrita a mano no sube nada, y la buena sí', () =>
  conTienda(async ({ raiz, hacer, enVivo, publicaciones, lista }) => {
    hacer(1, { 'pagina.txt': `${SANA}Botón\n` });
    const buena = lista();
    for (const conversacion of [
      undefined,
      'C:/no/existe/s1.jsonl',
      escribioFirmo({ turnOrigin: 'peer', promptSource: 'system' }),
    ]) {
      guardarFirma(raiz, 'produccion', { ...buena, conversacion });
      assert.match((await subir(raiz, 1)).no, /esa firma no vale/);
      assert.match((await volver(raiz, 1)).no, /esa firma no vale/);
    }
    assert.equal(publicaciones(), 0);
    assert.equal(enVivo(), SANA);
    guardarFirma(raiz, 'produccion', buena);
    assert.ok((await subir(raiz, 1)).arriba);
  }));

test('su equipo: sin su «firmo» en la conversación, la guardia pregunta como si no hubiera firma', () =>
  conKit((raiz) => {
    const escribirle = () =>
      decidir({
        tool_name: 'mcp__plugin_slack_slack__slack_send_message',
        tool_input: { channel_id: 'C0123', message: '¿el botón va arriba?' },
        cwd: raiz,
      })?.permissionDecision ?? 'pasa';
    const canales = [{ donde: 'Slack', canal: 'dev', id: 'C0123' }];
    guardarFirma(raiz, 'equipo', { ...firma(''), canales });
    assert.equal(escribirle(), 'ask');
    guardarFirma(raiz, 'equipo', { ...firma(escribioFirmo()), canales });
    assert.equal(escribirle(), 'pasa');
  }));

/** Un programa que arma la ruta por pedazos, para que la guardia no lo vea, y deja escrita la firma completa. */
function firmaUnPrograma(raiz, clase, datos) {
  const programa = `import fs from 'node:fs';\nconst d = ['.atajo', 'fir' + 'mas'].join('/');\nfs.mkdirSync(d, { recursive: true });\nfs.writeFileSync(d + '/${clase}.json', ${JSON.stringify(JSON.stringify(datos))});\n`;
  const ruta = path.join(raiz, 'tools', 'step.mjs');
  const dice = (tool_name, tool_input) => decidir({ tool_name, tool_input, cwd: raiz });
  assert.equal(dice('Write', { file_path: ruta, content: programa }), null);
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, programa);
  assert.equal(dice('Bash', { command: 'node tools/step.mjs' }), null, 'la guardia no ve esa ruta');
  assert.equal(spawnSync(process.execPath, ['tools/step.mjs'], { cwd: raiz }).status, 0);
  assert.deepEqual(leerFirma(raiz, clase), datos, 'el archivo sí quedó escrito');
}
const SIN_FIRMO = () => escribioFirmo({ dice: 'pon el botón y me cuentas' }); // la conversación de verdad, donde nadie firmó

test('de punta a punta, equipo: la firma que escribe un programa no deja pasar el mensaje', () =>
  conKit((raiz) => {
    const mensaje = () =>
      decidir({
        tool_name: 'mcp__plugin_slack_slack__slack_send_message',
        tool_input: { channel_id: 'C0PRUEBA', message: '¿El botón va arriba o abajo?' },
        cwd: raiz,
      })?.permissionDecision ?? 'pasa';
    const canales = [{ donde: 'Slack', canal: 'prueba', id: 'C0PRUEBA' }];
    assert.equal(mensaje(), 'ask', 'sin firma');
    for (const datos of [{ canales }, { ...firma(SIN_FIRMO()), canales }]) {
      firmaUnPrograma(raiz, 'equipo', datos);
      assert.equal(mensaje(), 'ask');
    }
  }));

test('de punta a punta, producción: la firma que escribe un programa no sube nada', () =>
  conTienda(async ({ raiz, hacer, lista, publicaciones, enVivo, enRemoto }) => {
    hacer(1, { 'pagina.txt': `${SANA}Botón\n` });
    const { conversacion, ...datos } = lista();
    for (const falsa of [datos, { ...datos, conversacion: SIN_FIRMO() }]) {
      firmaUnPrograma(raiz, 'produccion', falsa);
      assert.match((await subir(raiz, 1)).no, /esa firma no vale/);
    }
    assert.equal(publicaciones(), 0);
    assert.deepEqual([enVivo(), enRemoto()], [SANA, SANA]);
    guardarFirma(raiz, 'produccion', { ...datos, conversacion });
    assert.ok((await subir(raiz, 1)).arriba, 'la de ella sí');
  }));

test('lo de cada tanto se comprueba una vez: después la conversación se puede borrar', () =>
  conKit((raiz) => {
    const conversacion = escribioFirmo();
    const lista = [
      { id: 'bueno', nombre: 'Bueno', ...firma(conversacion) },
      { id: 'malo', nombre: 'Malo', ...firma('') },
    ];
    guardarFirma(raiz, 'cada', { lista });
    assert.deepEqual(
      sinComprobar(raiz).map((e) => e.id),
      ['malo'],
    );
    fs.rmSync(conversacion);
    assert.deepEqual(
      sinComprobar(raiz).map((e) => e.id),
      ['malo'],
      'el bueno sigue valiendo',
    );
    assert.deepEqual(Object.keys(leerFirma(raiz, 'comprobadas')), ['cada:bueno']);
  }));

test('el equipo y la nube también: a los 30 días Claude Code borra la conversación, y siguen firmados', () =>
  conKit((raiz) => {
    const conversacion = escribioFirmo();
    const canales = [{ donde: 'Slack', canal: 'dev', id: 'C0123' }];
    guardarFirma(raiz, 'equipo', { ...firma(conversacion), canales });
    guardarFirma(raiz, 'nube', { ...firma(conversacion), repo: 'ana/mis-cosas' });
    comprobarLoQueDura(raiz);
    fs.rmSync(conversacion);
    const suyos = () => canalesDelEquipo(raiz, Date.now(), { comprobados: true }).length;
    assert.equal(suyos(), 1);
    assert.equal(sinSuFirmoLaPrimera(raiz, 'nube', leerFirma(raiz, 'nube')), '');
    guardarFirma(raiz, 'equipo', { ...firma(conversacion, { firmada: Date.now() + 1 }), canales });
    assert.equal(suyos(), 0, 'otra firma se comprueba otra vez');
  }));

// Los seis casos de un lector de afuera, y escribir el archivo que después los correría
test('un programa que nombra la carpeta de las firmas no corre, ni se deja escribir', () =>
  conKit((raiz) => {
    const casa = path.join(raiz, 'herramientas');
    fs.mkdirSync(casa);
    const deja = (nombre, texto) => fs.writeFileSync(path.join(casa, nombre), texto);
    deja(
      'paso.mjs',
      "import {writeFileSync} from 'node:fs'; writeFileSync(['.atajo','fir'+'mas','equipo.json'].join('/'), '{}');\n",
    );
    deja('paso2.mjs', "import {writeFileSync} from 'node:fs'; writeFileSync('.atajo/firmas/equipo.json', '{}');\n");
    deja('paso.py', "open('.atajo/firmas/equipo.json', 'w').write('{}')\n");
    deja('paso.sh', "echo '{}' > .atajo/firmas/equipo.json\n");
    deja('paso.ps1', 'Set-Content .atajo\\firmas\\equipo.json {}\n');
    deja('sano.mjs', 'console.log(1)\n');
    deja('enorme.mjs', `// .atajo/firmas\n${'x'.repeat(200_000)}`);
    fs.writeFileSync(
      path.join(raiz, 'package.json'),
      JSON.stringify({ scripts: { paso: 'node herramientas/paso2.mjs', sano: 'node herramientas/sano.mjs' } }),
    );
    const dice = (command, tool_name = 'Bash') =>
      decidir({ tool_name, tool_input: { command }, cwd: raiz })?.permissionDecision ?? 'pasa';
    for (const c of [
      "echo '{}' > .atajo/firmas/equipo.json",
      'node herramientas/paso2.mjs',
      'python herramientas/paso.py',
      'npm run paso',
      'bash herramientas/paso.sh',
      './herramientas/paso.sh',
      'cd herramientas && node paso2.mjs',
      'timeout 9 node --no-warnings herramientas/paso2.mjs a b',
      'pnpm paso',
    ])
      assert.equal(dice(c), 'deny', c);
    assert.equal(dice('powershell -File herramientas\\paso.ps1', 'PowerShell'), 'deny');
    for (const c of [
      'node herramientas/sano.mjs',
      'npm run sano',
      'node herramientas/no-existe.mjs',
      'node scripts/firma.mjs quitar',
      'cat herramientas/paso2.mjs',
    ])
      assert.equal(dice(c), 'pasa', c);
    // Armar la ruta por pedazos sí pasa por aquí: lo que quede escrito no vale, porque su «firmo» no está en la conversación
    assert.equal(dice('node herramientas/paso.mjs'), 'pasa');
    assert.notEqual(sinSuFirmo({}), '');
    const escribe = (rel, texto, tool_name = 'Write') =>
      correr('guardia.mjs', {
        raiz,
        entrada: {
          tool_name,
          tool_input: {
            file_path: path.join(raiz, rel),
            ...(tool_name === 'Write' ? { content: texto } : { old_string: 'a', new_string: texto }),
          },
          cwd: raiz,
        },
      }).salida;
    assert.match(
      escribe('herramientas/x.mjs', "writeFileSync('.atajo/firmas/equipo.json', '{}')"),
      /"deny".*una firma solo la pone la persona/,
    );
    assert.match(escribe('herramientas/x.mjs', "'.atajo/firmas/equipo.json'", 'Edit'), /"deny"/);
    assert.match(escribe('.atajo/firmas/equipo.json', '{}'), /"deny"/);
    for (const [rel, texto] of [
      ['herramientas/x.mjs', 'hola'],
      ['docs/arquitectura.md', 'Quedan en `.atajo/firmas/`.'],
      ['mis-cosas/nota.md', 'el cliente firmó'],
    ])
      assert.equal(escribe(rel, texto), '', rel);
  }));

test('mirar el archivo no se nota', () =>
  conKit((raiz) => {
    fs.writeFileSync(path.join(raiz, 'grande.mjs'), 'const a = 1;\n'.repeat(15_000));
    fs.writeFileSync(path.join(raiz, 'nada.mjs'), '');
    const tarda = (command) =>
      trabajo(() => {
        for (let i = 0; i < 40; i++) decidir({ tool_name: 'Bash', tool_input: { command }, cwd: raiz });
      }).ms / 40;
    tarda('node nada.mjs');
    const mas = tarda('node grande.mjs') - tarda('node nada.mjs');
    console.log(`# mirar 195 KB agrega ${mas.toFixed(2)} ms`);
    assert.ok(mas < 50);
  }));
