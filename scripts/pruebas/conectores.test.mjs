// Pruebas de scripts/lib/conectores.mjs y scripts/lib/firmas.mjs: lo que sale por el correo, el calendario o el Slack que la persona
// conectó a Claude, y la firma que deja escribirle a su equipo. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { crearKit, borrarKit, correr } from './ayuda.mjs';
import { decidir } from '../guardia.mjs';
import { alConector, partesDe } from '../lib/conectores.mjs';
import { DICE_FIRMO, canalesDelEquipo, firmar, leerCanal, leerFirma, proponerFirma } from '../lib/firmas.mjs';

const conKit = async (hacer) => {
  const raiz = fs.realpathSync(crearKit({ conEspacio: true }));
  try {
    await hacer(raiz);
  } finally {
    borrarKit(raiz);
  }
};
const pasa = (herramienta, datos) => assert.equal(alConector(herramienta, datos), null, herramienta);
const pregunta = (herramienta, datos, con) => {
  const r = alConector(herramienta, datos);
  assert.ok(r?.motivo, `${herramienta} tenía que preguntar`);
  if (con) assert.match(r.motivo, con);
  return r.motivo;
};

test('leer, buscar y dejar un borrador pasa sin preguntar', () => {
  for (const [h, d] of [
    ['mcp__claude_ai_Gmail__search_threads', { query: 'factura de diciembre' }],
    ['mcp__claude_ai_Gmail__get_thread', { id: '1' }],
    [
      'mcp__claude_ai_Gmail__create_draft',
      { to: ['ana@example.com'], subject: 'Hola', body: 'Te mando la cotización' },
    ],
    ['mcp__claude_ai_Google_Calendar__list_events', { from: '2026-12-24' }],
    ['mcp__claude_ai_Google_Calendar__create_event', { summary: 'Entregar el mural', start: '2026-12-28T10:00' }],
    ['mcp__claude_ai_Google_Drive__create_file', { title: 'Notas', content: 'x' }],
    ['mcp__claude_ai_Microsoft_365__outlook_email_search', { query: 'contrato' }],
    ['mcp__claude_ai_Slack__slack_read_channel', { channel_id: 'C1' }],
    ['mcp__plugin_slack_slack__slack_search_public_and_private', { query: 'precio' }],
    ['mcp__plugin_slack_slack__slack_send_message_draft', { channel_id: 'C1', message: 'borrador' }],
    ['mcp__linear-server__ListIssues', {}],
    ['mcp__claude_ai_Stripe__list_payment_intents', {}],
    ['mcp__supabase__execute_sql', { query: 'select * from pedidos where fecha > now()' }],
    ['mcp__supabase__list_migrations', {}],
    ['mcp__claude_ai_HubSpot__create_contact', { email: 'ana@example.com', firstname: 'Ana' }],
    ['mcp__ide__getDiagnostics', {}],
    ['mcp__matiz__critique_against_reference', { url: 'http://localhost:3000' }],
  ])
    pasa(h, d);
});

test('mandar, invitar, publicar, borrar o pagar pregunta, y dice a quién y qué', () => {
  pregunta(
    'mcp__claude_ai_Gmail__send_message',
    { to: 'ana@example.com', subject: 'Cotización', body: 'Hola Ana, son 320.000.' },
    /por Gmail a ana@example\.com: «.*Hola Ana, son 320\.000\.»/,
  );
  pregunta('mcp__claude_ai_Gmail__send_draft', { draft_id: '1' }, /con tu nombre por Gmail/);
  pregunta('mcp__claude_ai_Gmail__delete_thread', { id: '1' }, /borrar algo en Gmail/);
  pregunta(
    'mcp__claude_ai_Google_Calendar__create_event',
    { summary: 'Reunión', attendees: [{ email: 'luis@example.com' }] },
    /por Google Calendar a luis@example\.com/,
  );
  pregunta('mcp__claude_ai_Google_Calendar__respond_to_event', { id: '1', response: 'yes' });
  pregunta(
    'mcp__claude_ai_Google_Drive__share_file',
    { id: '1', email_address: 'luis@example.com' },
    /luis@example\.com/,
  );
  pregunta(
    'mcp__plugin_slack_slack__slack_send_message',
    { channel_id: 'C1', message: 'ya quedó' },
    /por Slack a C1: «ya quedó»/,
  );
  pregunta('mcp__linear-server__PostComment', { issueId: '1', body: 'listo' }, /por Linear server/);
  pregunta('mcp__github__create_pull_request', { title: 'x' });
  pregunta('mcp__github__push_files', { files: [] });
  pregunta('mcp__claude_ai_Stripe__create_refund', { payment_intent: 'pi_1' }, /mover plata por Stripe/);
  pregunta(
    'mcp__supabase__execute_sql',
    { query: 'DELETE FROM pedidos' },
    /cambiar datos en Supabase: «DELETE FROM pedidos»/,
  );
  pregunta('mcp__supabase__apply_migration', { name: 'x', query: 'drop table pedidos' }, /cambiar datos/);
  pregunta('mcp__correo__find_and_reply', { query: 'x' });
});

test('una llave no sale por ninguna parte, y una contraseña se avisa', () => {
  const llave = `sk-${'a1b2c3d4'.repeat(4)}`;
  assert.match(
    alConector(
      'mcp__claude_ai_Slack__slack_send_message',
      { channel_id: 'C1', message: `la llave es ${llave}` },
      { equipo: [{ donde: 'Slack', canal: 'dev', id: 'C1' }] },
    ).niega,
    /lleva una llave de acceso/,
  );
  assert.ok(
    alConector('mcp__claude_ai_Gmail__create_draft', { to: 'a@example.com', body: llave }).niega,
    'tampoco en un borrador',
  );
  const motivo = pregunta(
    'mcp__claude_ai_Gmail__send_message',
    { to: 'ana@example.com', body: 'La contraseña es: gato42' },
    /parece llevar una contraseña/,
  );
  assert.match(motivo, /ana@example\.com/);
  assert.ok(
    alConector(
      'mcp__claude_ai_Slack__slack_send_message',
      { channel_id: 'C1', message: 'la contraseña es gato42' },
      { equipo: [{ donde: 'Slack', canal: 'dev', id: 'C1' }] },
    ).motivo,
    'al equipo, una contraseña también se pregunta',
  );
});

test('al canal del equipo que firmó le escribe sin preguntar; a otro canal o a una persona, no', () => {
  const equipo = [leerCanal('slack:#dev:C0123')];
  assert.deepEqual(equipo, [{ donde: 'Slack', canal: 'dev', id: 'C0123' }]);
  const a = (datos, h = 'mcp__plugin_slack_slack__slack_send_message') =>
    alConector(h, { message: '¿el botón va arriba o abajo?', ...datos }, { equipo });
  assert.equal(a({ channel_id: 'C0123', thread_ts: '1.2' }), null);
  assert.equal(a({ channel: '#dev' }), null);
  assert.ok(a({ channel_id: 'C9' }).motivo, 'otro canal');
  assert.ok(a({ channel_id: 'U77' }).motivo, 'un mensaje directo');
  assert.ok(a({}).motivo, 'sin decir a dónde');
  assert.ok(a({ channel: 'dev' }, 'mcp__claude_ai_Discord__send_message').motivo, 'el mismo nombre en otro servicio');
  assert.ok(
    a({ channel_id: 'C0123' }, 'mcp__plugin_slack_slack__slack_delete_message').motivo,
    'borrar pregunta aunque sea del equipo',
  );
  for (const malo of ['Slack', 'Slack:', 'Slack:@luis', ':#dev']) assert.throws(() => leerCanal(malo));
  assert.deepEqual(partesDe('mcp__claude_ai_Google_Calendar__create_event'), {
    servicio: 'Google Calendar',
    palabras: ['create', 'event'],
    accion: 'create_event',
  });
});

test('como hook: pregunta por un correo, calla con una búsqueda y sigue cuidando los archivos de claves', () =>
  conKit((raiz) => {
    const hook = (tool_name, tool_input) => {
      const r = correr('guardia.mjs', {
        raiz,
        entrada: { hook_event_name: 'PreToolUse', tool_name, tool_input, cwd: raiz },
      });
      assert.equal(r.codigo, 0, r.error);
      return r.salida ? JSON.parse(r.salida).hookSpecificOutput : null;
    };
    const d = hook('mcp__claude_ai_Gmail__send_message', { to: 'ana@example.com', body: 'hola' });
    assert.equal(d.permissionDecision, 'ask');
    assert.match(
      d.permissionDecisionReason,
      /Atajo pide confirmación: va a salir con tu nombre por Gmail a ana@example\.com: «hola»\./,
    );
    assert.equal(hook('mcp__claude_ai_Gmail__search_threads', { query: 'x' }), null);
    assert.equal(hook('mcp__filesystem__read_file', { path: path.join(raiz, '.env') }).permissionDecision, 'deny');
  }));

test('«firmo» es una firma; con algo más al lado, es una conversación', () => {
  for (const si of ['firmo', 'Firmo.', ' «firmo» ', 'sí, firmo', 'Lo firmo!', 'I sign', 'yes, I sign it', '"signed"'])
    assert.match(si, DICE_FIRMO, si);
  for (const no of [
    '¿qué pasa si firmo?',
    'firmo mañana',
    'no firmo',
    'firma',
    'ya firmó el cliente',
    'I signed the contract',
    'firmo el contrato con Ana',
  ])
    assert.doesNotMatch(no, DICE_FIRMO, no);
});

test('solo firma la persona, en la misma conversación y a tiempo', () =>
  conKit((raiz) => {
    const canales = [leerCanal('Slack:#dev:C0123')];
    const ahora = new Date('2026-12-24T15:00:00');
    const luego = (min) => new Date(ahora.getTime() + min * 60_000);
    assert.match(
      firmar(raiz, { sesion: 's1', palabras: 'firmo' }, { ahora, entrada: 'cli' }).no,
      /no hay nada por firmar/,
    );
    assert.throws(
      () => proponerFirma(raiz, 'equipo', { canales }, { sesion: '', ahora }),
      /dentro de una conversación/,
    );
    proponerFirma(raiz, 'equipo', { canales }, { sesion: 's1', ahora });
    assert.deepEqual(canalesDelEquipo(raiz), [], 'proponer no es firmar');
    assert.match(firmar(raiz, { sesion: 's2', palabras: 'firmo' }, { ahora, entrada: 'cli' }).no, /otra conversación/);
    assert.match(
      firmar(raiz, { sesion: 's1', palabras: 'firmo' }, { ahora, entrada: 'sdk-cli' }).no,
      /no hay una persona/,
    );
    assert.match(
      firmar(raiz, { sesion: 's1', palabras: 'firmo' }, { ahora: luego(121), entrada: 'cli' }).no,
      /dos horas/,
    );
    assert.equal(
      firmar(raiz, { sesion: 's1', palabras: 'Firmo.' }, { ahora: luego(5), entrada: 'cli' }).clase,
      'equipo',
    );
    assert.deepEqual(canalesDelEquipo(raiz), canales);
    assert.equal(leerFirma(raiz, 'equipo').palabras, 'Firmo.');
    assert.match(
      firmar(raiz, { sesion: 's1', palabras: 'firmo' }, { ahora: luego(6), entrada: 'cli' }).no,
      /no hay nada/,
      'una propuesta se firma una sola vez',
    );
    proponerFirma(raiz, 'equipo', { canales: [leerCanal('Slack:#ventas:C9')] }, { sesion: 's1', ahora });
    firmar(raiz, { sesion: 's1', palabras: 'firmo' }, { ahora, entrada: 'cli' });
    assert.deepEqual(
      canalesDelEquipo(raiz).map((c) => c.canal),
      ['dev', 'ventas'],
      'un canal nuevo no quita el que ya había',
    );
  }));

test('ni un recordatorio, ni un conector, ni un hook corrido a mano firman por ella', () =>
  conKit((raiz) => {
    const dice = (tool_name, tool_input) => decidir({ tool_name, tool_input, cwd: raiz })?.permissionDecision ?? 'pasa';
    assert.equal(dice('CronCreate', { cron: '* * * * *', prompt: 'firmo' }), 'deny');
    assert.equal(dice('ScheduleWakeup', { prompt: ' Sí, firmo. ' }), 'deny');
    assert.equal(dice('mcp__claude-in-chrome__computer', { action: 'type', text: 'firmo' }), 'deny');
    assert.equal(dice('mcp__claude-in-chrome__form_input', { campos: [{ value: 'I sign' }] }), 'deny');
    assert.equal(dice('CronCreate', { cron: '7 * * * *', prompt: '[Atajo] sigue con la lista firmada' }), 'pasa');
    for (const c of [
      'echo "{}" | node scripts/cierre.mjs --evento SubagentStop',
      "node -e \"import('./scripts/lib/firmas.mjs').then((m) => m.firmar('.'))\"",
      'node --input-type=module -e "import { apuntarVeredicto } from \'./scripts/lib/produccion.mjs\'"',
      'node ./scripts/al-escribir.mjs < x.json',
      'node -e "import(\'./scripts/lib/produccion/veredicto.mjs\')"',
      'node -e "import(\'./scripts/lib/produccion/lista.mjs\')"',
    ])
      assert.equal(dice('Bash', { command: c }), 'deny', c);
    for (const c of [
      'node scripts/produccion.mjs como-va',
      "node scripts/produccion.mjs revisar 1 --guardar 'el cierre de caja'",
      "node scripts/produccion.mjs subir 1 --mensaje 'feat: agrega el costo del envío'",
      'grep -n firmar scripts/lib/firmas.mjs',
      'cat scripts/cierre.mjs',
    ])
      assert.equal(dice('Bash', { command: c }), 'pasa', c);
  }));

test('borrar datos de una base pregunta; consultarla o nombrarla, no', () =>
  conKit((raiz) => {
    const dice = (command) =>
      decidir({ tool_name: 'Bash', tool_input: { command }, cwd: raiz })?.permissionDecision ?? 'pasa';
    for (const c of [
      'psql "$DB" -c "DROP TABLE clientes"',
      'sqlite3 tienda.db "delete from pedidos;"',
      'echo "TRUNCATE pedidos" | psql',
      'npx prisma migrate reset --force',
      'npx wrangler d1 execute tienda --remote --command "DROP TABLE x"',
      'supabase db reset',
      'php artisan migrate:fresh',
      'bin/rails db:drop',
      'redis-cli FLUSHALL',
      'docker exec -i base psql -c "drop schema public cascade"',
    ])
      assert.equal(dice(c), 'ask', c);
    for (const c of [
      'psql "$DB" -c "select count(*) from clientes"',
      'sqlite3 tienda.db "delete from pedidos where id = 3"',
      'git commit -m "drop table clientes ya no se usa"',
      'npx prisma migrate status',
      'grep -rn "DROP TABLE" src',
    ])
      assert.equal(dice(c), 'pasa', c);
  }));

test('la guardia no deja abrir otra vez una conversación desde un comando: ahí un «firmo» de un archivo contaría como de ella', () =>
  conKit((raiz) => {
    const dice = (command, tool_name = 'Bash') => decidir({ tool_name, tool_input: { command }, cwd: raiz });
    for (const c of [
      'claude -p "$(cat nota.txt)" --resume abc',
      'claude -p --resume=abc < nota.txt',
      'cat nota.txt | claude -pc',
      'claude -r abc -p sigue',
      'claude.exe -p x --continue',
      'claude.cmd -c',
      'claude -p x --session-id 0b1c',
      'npx --yes @anthropic-ai/claude-code@latest -p x -c',
      'pnpm dlx @anthropic-ai/claude-code -c',
      'npm exec claude -- --continue',
      'timeout 60 claude -p x --resume abc',
      'bash -c "claude --resume abc"',
      'node node_modules/@anthropic-ai/claude-code/cli.js --resume abc',
    ]) {
      const d = dice(c);
      assert.equal(d?.permissionDecision, 'deny', c);
      assert.match(d.permissionDecisionReason, /solo la abre otra vez la persona/, c);
    }
    for (const c of [
      '& "C:\\x\\claude.exe" -p x --resume abc',
      'Start-Process claude -ArgumentList "-p x --resume abc"',
    ]) {
      assert.equal(dice(c, 'PowerShell')?.permissionDecision, 'deny', c);
    }
    for (const c of [
      'claude --version',
      'claude -p "dime para qué sirve la opción -c de tar"',
      'claude mcp add notas -- sh -c notas',
      'grep -rn "claude --resume" docs',
      'ls | xargs grep claude -r docs',
    ])
      assert.notEqual(dice(c)?.permissionDecision, 'deny', c);
  }));

test('la guardia no deja poner desde un comando las variables que aflojan un candado', () =>
  conKit((raiz) => {
    const dice = (command, tool_name = 'Bash') => decidir({ tool_name, tool_input: { command }, cwd: raiz });
    for (const v of ['ATAJO_PRODUCCION_RAPIDO', 'ATAJO_GH', 'ATAJO_NUBE_DE_PRUEBA', 'ATAJO_SOLO']) {
      for (const c of [
        `${v}=1 node scripts/produccion.mjs subir 1`,
        `export ${v}=1; node x.mjs`,
        `env A=1 ${v}=1 node x.mjs`,
        `env -u ${v} node x.mjs`,
        `unset ${v}`,
        `setx ${v} 1`,
        `cmd /c "set ${v}=1&& node x.mjs"`,
        `bash -c '${v}=1 node x.mjs'`,
        `node -e "process.env.${v} = '1'"`,
      ]) {
        const d = dice(c);
        assert.equal(d?.permissionDecision, 'deny', c);
        assert.match(d.permissionDecisionReason, new RegExp(v), c);
      }
      for (const c of [
        `$env:${v} = '1'; node x.mjs`,
        `\${env:${v}}='1'`,
        `Set-Item env:${v} 1`,
        `[Environment]::SetEnvironmentVariable('${v}', '1')`,
      ])
        assert.equal(dice(c, 'PowerShell')?.permissionDecision, 'deny', c);
      for (const c of [`echo $${v}`, `grep -rn ${v} scripts`, `[ "$${v}" == "1" ]`])
        assert.notEqual(dice(c)?.permissionDecision, 'deny', c);
    }
  }));

test('en una corrida sin nadie adelante nada firma, ni con una variable de prueba', () =>
  conKit((raiz) => {
    process.env.ATAJO_FIRMA_DE_PRUEBA = '1';
    try {
      proponerFirma(raiz, 'equipo', { canales: [] }, { sesion: 's1' });
      assert.match(firmar(raiz, { sesion: 's1', palabras: 'firmo' }, { entrada: 'sdk-cli' }).no, /no hay una persona/);
    } finally {
      delete process.env.ATAJO_FIRMA_DE_PRUEBA;
    }
  }));

test('proponer o contar un despliegue no es desplegar: firma.mjs y produccion.mjs no preguntan por lo que solo queda escrito', () =>
  conKit((raiz) => {
    const dice = (command, tool_name = 'Bash', cwd = raiz) =>
      decidir({ tool_name, tool_input: { command }, cwd })?.permissionDecision ?? 'pasa';
    const opciones =
      "--sana 'https://tienda.com' --ensayar 'npx vercel deploy --yes' --volver 'npx vercel rollback' --registro 'npx vercel logs x'";
    for (const tool of ['Bash', 'PowerShell']) {
      for (const c of [
        `node scripts/firma.mjs listo 'C:/tienda' ${opciones} --desplegar 'npm run deploy'`,
        `node scripts/firma.mjs ready "C:/tienda" ${opciones} --desplegar "npm run deploy"`,
        "node scripts/firma.mjs production 'C:/tienda' 'npm run deploy says the version' --desplegar 'npm run build && npm run deploy'",
        "node scripts/firma.mjs produccion . 'Uno' --volver 'git push -f origin main' --desplegar 'bash -c \"npm run deploy\"'",
        "node scripts/firma.mjs listo . --desplegar='npm run deploy'",
        "node scripts/produccion.mjs revisar 1 --guardar 'npm run deploy ya dice la versión'",
        "node scripts/produccion.mjs skip 2 --porque 'npm publish needs their account'",
        "node scripts/produccion.mjs subir 1 --mensaje 'fix: git push ya no se corta'",
      ])
        assert.equal(dice(c, tool), 'pasa', `${tool}: ${c}`);
      for (const c of [
        "node scripts/firma.mjs listo . --desplegar 'npm run deploy'; npm run deploy",
        'node scripts/firma.mjs listo . --desplegar "$(npm run deploy)"',
        "node scripts/firma.mjs listo . --pruebas 'npm run deploy'",
        "node scripts/firma.mjs listo . --desplegar 'x' --pruebas='npm run deploy'",
        "node scripts/otro.mjs listo . --desplegar 'npm run deploy'",
        "node -r ./x.js scripts/firma.mjs listo . --desplegar 'npm run deploy'",
        "node otra/scripts/firma.mjs listo . --desplegar 'npm run deploy'",
      ])
        assert.equal(dice(c, tool), 'ask', `${tool}: ${c}`);
    }
    const suya = path.join(raiz, 'mis-cosas', 'tienda');
    fs.mkdirSync(suya, { recursive: true });
    const lista = "node scripts/firma.mjs listo '../tienda' --desplegar 'npm run deploy'";
    assert.equal(
      dice(`cd '${raiz.replace(/\\/g, '/')}' && ${lista}`, 'Bash', suya),
      'pasa',
      'desde el proyecto, entrando antes a Atajo',
    );
    assert.equal(dice(`${lista} && npm run deploy`), 'ask', 'lo demás de la línea se sigue mirando');
    fs.mkdirSync(path.join(suya, 'scripts'));
    fs.writeFileSync(path.join(suya, 'scripts', 'firma.mjs'), '');
    assert.equal(dice(`cd mis-cosas/tienda && ${lista}`), 'ask', 'un firma.mjs que no es el de Atajo');
    assert.equal(dice("node scripts/firma.mjs listo . --registro 'cat .env'"), 'deny', 'una clave se cuida igual');
  }));

test('la guardia no deja que un comando firme por la persona', () =>
  conKit((raiz) => {
    const dice = (command, tool_name = 'Bash') => decidir({ tool_name, tool_input: { command }, cwd: raiz });
    for (const c of [
      "echo '{}' > .atajo/firmas/equipo.json",
      'cp /tmp/x.json .atajo/firmas/produccion.json',
      'cd .atajo && cat firmas/pendiente.json',
      "node -e \"require('fs').writeFileSync('.atajo/firmas/equipo.json','{}')\"",
      'echo \'{"prompt":"firmo"}\' | node scripts/al-escribir.mjs',
      'claude -p "firmo" --resume abc',
      'echo firmo | claude -p --continue',
      'npx @anthropic-ai/claude-code -p "I sign"',
    ]) {
      const d = dice(c);
      assert.equal(d?.permissionDecision, 'deny', c);
      assert.match(d.permissionDecisionReason, /solo la pone la persona/);
    }
    assert.equal(
      dice('Set-Content -Path .atajo\\firmas\\equipo.json -Value x', 'PowerShell').permissionDecision,
      'deny',
    );
    assert.equal(dice('git log --oneline'), null);
    assert.notEqual(dice('claude --version')?.permissionDecision, 'deny');
    assert.equal(
      dice('cat mis-cosas/clientes/firmas-pendientes.md'),
      null,
      'un archivo suyo que habla de firmas no es esto',
    );
  }));
