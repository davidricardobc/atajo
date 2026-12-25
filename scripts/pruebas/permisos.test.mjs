// La guardia solo mira comandos. Las claves en archivos (leer, buscar, editar) las protegen los permisos
// de .claude/settings.json, así que esa lista no puede quedarse corta. Se probó con Claude Code real el
// 22-dic-2026: 44 intentos con claves falsas, dentro y fuera de la carpeta, y ninguno pasó.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ_SCRIPTS } from './ayuda.mjs';
import { nombreDeClaves, nombreEsSecreto } from '../lib/secretos.mjs';
import { decidir } from '../guardia.mjs';

const KIT = path.resolve(RAIZ_SCRIPTS, '..');
const ajustes = JSON.parse(fs.readFileSync(path.join(KIT, '.claude/settings.json'), 'utf8'));
const lineas = (f) =>
  fs
    .readFileSync(path.join(KIT, f), 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim());

const CLAVES = [
  '.env',
  '.env.local',
  '.env.production',
  'produccion.env',
  '.envrc',
  'llave.pem',
  'servidor.key',
  'cert.p12',
  'cert.pfx',
  'llave.p8',
  'llave.ppk',
  'app.jks',
  'app.keystore',
  'claves.kdbx',
  'id_rsa',
  'id_rsa.bak',
  'id_dsa',
  'id_ecdsa',
  'id_ed25519',
  'credentials',
  'credentials.json',
  '.credentials.json',
  '.git-credentials',
  '.netrc',
  '_netrc',
  '.pgpass',
  '.codex/auth.json',
  'secret.json',
  'secrets.json',
  'secrets.yaml',
  'secrets.yml',
  'secret.toml',
  'secrets.toml',
];
const comoRegex = (p) =>
  new RegExp(
    `^${p
      .replace(/^\*\*\//, '')
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replaceAll('*', '.*')}$`,
    'i',
  );

test('leer y editar claves está negado en cualquier carpeta del equipo', () => {
  for (const herramienta of ['Read', 'Edit']) {
    const nombres = ajustes.permissions.deny
      .map((r) => /^(\w+)\(\/\/\*\*\/(.+)\)$/.exec(r))
      .filter((m) => m?.[1] === herramienta)
      .map((m) => comoRegex(m[2]));
    for (const c of CLAVES)
      assert.ok(
        nombres.some((n) => n.test(c)),
        `${herramienta}: falta negar ${c}`,
      );
  }
});

test('si la guardia no arranca o se demora, el comando y el servicio conectado no pasan', () => {
  const guardias = ajustes.hooks.PreToolUse.flatMap((e) => e.hooks.map((h) => ({ matcher: e.matcher, ...h }))).filter(
    (h) => h.args.some((a) => a.endsWith('/guardia.mjs')),
  );
  for (const que of ['Bash', 'PowerShell', 'mcp__.*']) {
    const suyas = guardias.filter((g) => g.matcher.split('|').includes(que));
    assert.equal(suyas.length, 1, `${que}: una sola vez por la guardia`);
    assert.equal(suyas[0].onFailure, 'block', que);
    assert.ok(suyas[0].timeout > 3, 'la guardia contesta sola a los 3 segundos: el tope de afuera va después');
  }
});

test('abrir una lista de claves con nombre corriente se pregunta, con la herramienta de leer y por la consola', () => {
  const pide = ajustes.permissions.ask
    .map((r) => /^Read\(\/\/\*\*\/(.+)\)$/.exec(r)?.[1])
    .filter(Boolean)
    .map(comoRegex);
  for (const n of [
    'claves del banco.txt',
    'Mis claves.xlsx',
    'contraseñas.txt',
    'Contrasenas de todo.docx',
    'contraseñas.txt'.normalize('NFD'),
    'passwords.txt',
    'My passwords.xlsx',
  ]) {
    assert.ok(
      pide.some((r) => r.test(n)),
      `Read: ${n}`,
    );
    assert.ok(nombreDeClaves(n), n);
  }
  for (const n of [
    'palabras clave.xlsx',
    'Puntos clave de la reunión.docx',
    'Las claves del éxito.pdf',
    'claves para vender más.docx',
    'login.html',
    'reset-password.tsx',
    'fechas clave 2027.csv',
    'keynote.pdf',
    'enclaves.txt',
  ])
    assert.ok(!nombreDeClaves(n), n);
});

test('por donde entra lo que la persona escribe en su tablero no escribe nadie más', () => {
  for (const r of [
    'Edit(/.atajo/charla/**)',
    'Edit(/.atajo/firmas/**)',
    'Edit(/.atajo/mensaje.txt)',
    'Edit(/.atajo/pagina-*.json)',
    'Read(/.atajo/pagina-*.json)',
  ])
    assert.ok(ajustes.permissions.deny.includes(r), r);
});

test('la guardia, git y el buscador conocen las mismas claves', () => {
  for (const c of CLAVES) {
    assert.ok(nombreEsSecreto(c), `lib/secretos.mjs no reconoce ${c}`);
    for (const f of ['.gitignore', '.ignore'])
      assert.ok(
        lineas(f).some((l) => l && !/^[#!/]/.test(l) && comoRegex(l).test(c)),
        `${f} no deja fuera ${c}`,
      );
  }
});

test('lo que corre sin preguntar está nombrado: cada script de Atajo por su nombre, en Bash y en PowerShell', () => {
  const de = (consola) =>
    ajustes.permissions.allow
      .map((r) => /^(\w+)\((.+)\)$/.exec(r))
      .filter((m) => m?.[1] === consola)
      .map((m) => m[2]);
  const scripts = (reglas) =>
    reglas
      .map((r) => /^node scripts\/([\w-]+)\.mjs(?: (?:equipo |team )?\*)?$/.exec(r)?.[1])
      .filter(Boolean)
      .sort();
  for (const consola of ['Bash', 'PowerShell']) {
    for (const r of de(consola)) {
      // Con "git diff*" también corría git difftool, que abre el programa que uno quiera. Con el espacio, no.
      assert.ok(!r.includes('*') || / \*$/.test(r), `${consola}(${r}): el * va después de un espacio`);
      if (r.startsWith('node '))
        assert.match(
          r,
          /^node (?:--version|scripts\/(?!firma)[\w-]+\.mjs \*|scripts\/icono\.mjs|scripts\/firma\.mjs (?:equipo|team) \*)$/,
          `${consola}(${r}) deja correr más que un script de Atajo`,
        );
      assert.doesNotMatch(r, /push|reset|clean|vercel|netlify|wrangler|az |gh |npm|npx|rm /);
    }
    for (const n of scripts(de(consola)))
      assert.ok(fs.existsSync(path.join(KIT, 'scripts', `${n}.mjs`)), `no existe scripts/${n}.mjs`);
  }
  assert.deepEqual(scripts(de('Bash')), scripts(de('PowerShell')));
  assert.ok(
    !de('Bash').includes('node scripts/firma.mjs *'),
    'pedir la firma de producción corre las pruebas del proyecto, con el comando que le digan: eso sí pregunta',
  );
  // Los que piden las skills y las guías corren sin preguntar.
  const textos = [
    'CLAUDE.md',
    ...fs.readdirSync(path.join(KIT, 'guias')).map((f) => `guias/${f}`),
    ...fs
      .readdirSync(path.join(KIT, '.claude/skills'))
      .filter((n) => !n.startsWith('mi-'))
      .map((n) => `.claude/skills/${n}/SKILL.md`),
  ];
  const pedidos = new Set(
    textos.flatMap((f) =>
      [...fs.readFileSync(path.join(KIT, f), 'utf8').matchAll(/`node scripts\/([\w-]+)\.mjs/g)].map((m) => m[1]),
    ),
  );
  assert.ok(pedidos.size > 8);
  for (const n of pedidos)
    assert.ok(scripts(de('Bash')).includes(n), `una skill pide scripts/${n}.mjs y no está en los permisos`);
  // Y como corren sin preguntar, cambiarlos sí pregunta: al editar y por la consola. Lo mismo con las plantillas que traen código.
  const conCodigo = fs
    .readdirSync(path.join(KIT, 'plantillas'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => `plantillas/${d.name}`)
    .filter((d) => fs.readdirSync(path.join(KIT, d)).some((f) => /\.m?js$/.test(f)));
  assert.deepEqual(
    ajustes.permissions.ask.filter((r) => r.startsWith('Edit(') && !r.includes('guardian')),
    ['scripts', ...conCodigo].map((c) => `Edit(/${c}/**)`),
  );
  for (const c of ['scripts', ...conCodigo])
    assert.equal(
      decidir({ tool_name: 'Bash', tool_input: { command: `cp x ${c}/x.mjs` }, cwd: KIT })?.permissionDecision,
      'ask',
      c,
    );
});

test('de internet, sin preguntar: buscar y leer sitios oficiales. Cualquier otra página pregunta', () => {
  const deRed = ajustes.permissions.allow.filter((r) => /^Web/.test(r));
  const sitios = deRed.flatMap((r) => /^WebFetch\(domain:([^()\s]+)\)$/.exec(r)?.[1] ?? []);
  assert.deepEqual(
    deRed.filter((r) => !sitios.some((s) => r.endsWith(`:${s})`))),
    ['WebSearch'],
    'ninguno abre internet entero',
  );
  // Los gobiernos no le dan estos finales a nadie más. Los que no terminan así se nombran uno por uno
  const deGobierno = /^(?:\*\.)?(?:gov|(?:gov|gob|go|gub|govt|gc|gouv\.qc|gov\.bc)\.[a-z]{2})$/;
  const nombrados = [
    'sii.cl',
    'bcn.cl',
    'impo.com.uy',
    'boe.es',
    'seg-social.es',
    'europa.eu',
    'nhs.uk',
    'revenue.ie',
    'citizensinformation.ie',
    'canada.ca',
    'rcmp.ca',
    'ontario.ca',
    'quebec.ca',
    'alberta.ca',
    'novascotia.ca',
    'who.int',
    'paho.org',
  ];
  for (const s of sitios) assert.ok(deGobierno.test(s) || nombrados.includes(s.replace(/^\*\./, '')), s);
  const pasa = (host) => sitios.some((s) => (s.startsWith('*.') ? host.endsWith(s.slice(1)) : host === s)); // como lo lee Claude Code: probado con él el 24-dic-2026
  for (const h of [
    'www.irs.gov',
    'www.dian.gov.co',
    'www.sat.gob.mx',
    'sede.agenciatributaria.gob.es',
    'www.immigration.govt.nz',
    'rcmp.ca',
    'www.gov.uk',
    'medlineplus.gov',
  ])
    assert.ok(pasa(h), h);
  for (const h of [
    'irs.gov.ejemplo.com',
    'notgov.com',
    'xrcmp.ca',
    'gov.co.ejemplo.net',
    'ejemplo.com',
    'canada.ca.ejemplo.org',
  ])
    assert.ok(!pasa(h), h);
});

test('los ganchos corren sin pasar por la consola y apuntan a programas que existen', () => {
  const vistos = [];
  for (const [evento, grupos] of Object.entries(ajustes.hooks)) {
    for (const grupo of grupos) {
      for (const h of grupo.hooks) {
        assert.equal(h.command, 'node', `${evento}: usa command "node" con args`);
        assert.ok(h.args.slice(1).every((a) => a === '--archivos'));
        const relativa = h.args[0].replace('${CLAUDE_PROJECT_DIR}/', '');
        assert.ok(fs.existsSync(path.join(KIT, relativa)), `${evento}: no existe ${relativa}`);
        vistos.push([evento, relativa, ...h.args.slice(1), h.async && '(sin frenar)', h.if].filter(Boolean).join(' '));
      }
    }
  }
  assert.deepEqual(vistos, [
    'SessionStart scripts/sesion-inicio.mjs',
    'SessionStart scripts/sesion-inicio.mjs --archivos',
    'UserPromptSubmit scripts/al-escribir.mjs',
    'Stop scripts/cierre.mjs',
    'StopFailure scripts/cierre.mjs',
    'SubagentStop scripts/cierre.mjs',
    'PermissionRequest scripts/cierre.mjs',
    'Notification scripts/cierre.mjs',
    'PreCompact scripts/cierre.mjs',
    'PostToolUse scripts/indice.mjs (sin frenar)',
    'PostToolUse scripts/cierre.mjs Bash(*--ya-conteste*)',
    'PostToolUse scripts/cierre.mjs PowerShell(*--ya-conteste*)',
    'PreToolUse scripts/guardia.mjs',
    'PreToolUse scripts/guardia.mjs',
    'PreToolUse scripts/guardia.mjs',
  ]);
  assert.deepEqual(
    ajustes.hooks.PreToolUse.map((h) => h.matcher),
    ['Bash|PowerShell', 'Read|Grep|Write|Edit|MultiEdit|WebSearch|WebFetch|CronCreate|ScheduleWakeup', 'mcp__.*'],
    'los comandos; lo que lee, escribe o busca y los recordatorios; los conectores',
  );
  for (const [tool_name, tool_input] of [
    ['WebSearch', { query: 'claves del éxito .env' }],
    ['WebFetch', { url: 'https://ejemplo.org/.env', prompt: 'x' }],
  ])
    assert.equal(decidir({ tool_name, tool_input, cwd: KIT }), null, 'la guardia solo mira que está buscando');
});
