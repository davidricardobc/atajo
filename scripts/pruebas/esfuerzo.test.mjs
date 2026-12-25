// Pruebas de cuánto piensa Atajo: lo justo por defecto, más en lo que lo pide, y más cuando la persona lo dice.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { borrarKit, correr, crearKit, RAIZ_SCRIPTS } from './ayuda.mjs';
import { comoPiensa, lasQuePidenMas, pideMas, pideMenos } from '../esfuerzo.mjs';

const KIT = path.resolve(RAIZ_SCRIPTS, '..');
const delKit = (rel) => fs.readFileSync(path.join(KIT, rel), 'utf8');

test('se da cuenta de que le piden pensar más, y no se confunde con limpiar a fondo', () => {
  for (const t of [
    'Piénsalo bien: ¿me conviene el crédito?',
    'piensalo bien antes de contestar',
    'Revísalo a fondo por favor',
    'revisa el contrato con calma',
    'Analiza esto con cuidado',
    'mírame bien esa cuenta',
    'Pensalo bien',
    'fijate bien en las fechas',
    'Tómate tu tiempo',
    'tómese su tiempo',
    'piénselo dos veces',
    'Piensa siempre más',
    'de ahora en adelante siempre piénsalo más',
    'always think harder',
    'Think it through, please',
    'think hard about this',
    'Take your time.',
    'check it carefully',
    'Look at the contract in depth',
    'ultrathink: which one?',
  ])
    assert.ok(pideMas(t), t);
  for (const t of [
    'hay que limpiar a fondo la cocina',
    'Ana quedó bien',
    'dile que lo piense',
    'mi jefe piensa más en la plata',
    'está bien',
    'revisa la bandeja',
    'mira qué me llegó',
    'el pastel hay que hornearlo despacio',
    'I think so',
    'check my inbox',
    'she took her time',
    'think Luis paid?',
    '',
    undefined,
  ])
    assert.ok(!pideMas(t), String(t));
  for (const t of [
    'Ya no pienses tanto',
    'piensa menos',
    'contéstame más rápido',
    'Stop thinking so hard',
    'answer me faster',
    'think less',
  ])
    assert.ok(pideMenos(t), t);
  for (const t of ['no pienso ir', 'el bus sale más rápido', "don't forget the milk", undefined])
    assert.ok(!pideMenos(t), String(t));
});

test('el kit viene en lo justo, y lo que pesa pide más en los dos idiomas', () => {
  assert.equal(JSON.parse(delKit('.claude/settings.json')).effortLevel, 'low');
  const mas = lasQuePidenMas(KIT);
  for (const n of ['propuesta', 'diagnostico', 'seguridad']) assert.ok(mas.includes(n), n);
  for (const n of ['tablero', 'retomar', 'memoria']) assert.ok(!mas.includes(n), n);
  for (const [es, en] of Object.entries(JSON.parse(delKit('idiomas/en/mapa.json')).skills)) {
    const nivel = (rel) => /^effort: (.+?)\r?$/m.exec(delKit(rel).split('---')[1])?.[1];
    assert.equal(nivel(`idiomas/en/skills/${en}/SKILL.md`), nivel(`.claude/skills/${es}/SKILL.md`), es);
  }
});

test('la persona lo cambia para siempre, sin tocar lo demás que tenía, y vuelve a como venía', () => {
  const raiz = crearKit();
  const suyo = path.join(raiz, '.claude', 'settings.local.json');
  const pone = (...argumentos) => correr('esfuerzo.mjs', { raiz, argumentos: [...argumentos, '--raiz', raiz] });
  try {
    fs.mkdirSync(path.join(raiz, '.claude', 'skills', 'propuesta'), { recursive: true });
    fs.writeFileSync(
      path.join(raiz, '.claude', 'skills', 'propuesta', 'SKILL.md'),
      '---\nname: propuesta\ndescription: Prueba.\neffort: high\n---\n',
    );
    assert.match(
      pone().salida,
      /^Piensa lo justo, como viene\. Con más: \/propuesta, y el mensaje donde la persona lo pida/,
    );
    fs.writeFileSync(suyo, '{"permissions":{"allow":["Bash(ls)"]}}');
    assert.match(
      pone('mucho').salida,
      /^Piensa a fondo en todo\. Desde la próxima conversación\. Demora y gasta más\./,
    );
    assert.deepEqual(JSON.parse(fs.readFileSync(suyo, 'utf8')), {
      permissions: { allow: ['Bash(ls)'] },
      effortLevel: 'high',
    });
    pone('medium');
    assert.equal(comoPiensa(raiz), 'medio', 'también en inglés');
    pone('justo');
    assert.deepEqual(JSON.parse(fs.readFileSync(suyo, 'utf8')), { permissions: { allow: ['Bash(ls)'] } });
    const mal = pone('rapidisimo');
    assert.equal(mal.codigo, 1);
    assert.match(mal.error, /no conozco "rapidisimo"\. Hay: justo, medio y mucho/);
    fs.writeFileSync(suyo, '{ roto');
    assert.match(pone('mucho').error, /no entiendo \.claude\/settings\.local\.json/);
    assert.equal(fs.readFileSync(suyo, 'utf8'), '{ roto', 'no lo pisa');
  } finally {
    borrarKit(raiz);
  }
});

test('en la consola se lo recuerda, con cómo dejarlo así siempre; si no lo pide, no lo nombra', () => {
  const raiz = crearKit();
  const escribe = (prompt) =>
    correr('al-escribir.mjs', {
      raiz,
      entrada: { hook_event_name: 'UserPromptSubmit', session_id: 's1', cwd: raiz, prompt },
    }).salida;
  try {
    escribe('hola');
    assert.match(escribe('Piénsalo bien: ¿acepto?'), /Pide que lo pienses más[^"]*node scripts\/esfuerzo\.mjs mucho/);
    assert.doesNotMatch(escribe('¿acepto?'), /pienses más/);
    assert.doesNotMatch(escribe('contéstame más rápido'), /esfuerzo/, 'si ya viene en lo justo, no hay qué devolver');
    correr('esfuerzo.mjs', { raiz, argumentos: ['mucho', '--raiz', raiz] });
    assert.match(escribe('ya no pienses tanto, por favor'), /esfuerzo\.mjs justo/);
  } finally {
    borrarKit(raiz);
  }
});
