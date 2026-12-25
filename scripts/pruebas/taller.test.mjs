// Pruebas de las skills que vienen apagadas: cuáles son, prenderlas y que nada más cambie.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { borrarKit, correr, crearKit, RAIZ_SCRIPTS } from './ayuda.mjs';
import { apagadas, prenderTaller } from '../taller.mjs';
import { leerSkills } from '../red.mjs';

const KIT = path.resolve(RAIZ_SCRIPTS, '..');
const delKit = (rel) => fs.readFileSync(path.join(KIT, rel), 'utf8');
const { skillOverrides } = JSON.parse(delKit('.claude/settings.json'));
const mapa = JSON.parse(delKit('idiomas/en/mapa.json')).skills;

function conTaller(hacer) {
  const raiz = crearKit();
  const poner = (rel, texto) => {
    const r = path.join(raiz, rel);
    fs.mkdirSync(path.dirname(r), { recursive: true });
    fs.writeFileSync(r, texto);
    return r;
  };
  try {
    poner(
      '.claude/settings.json',
      JSON.stringify({ skillOverrides: { implementar: 'off', implement: 'off', video: 'off' } }),
    );
    for (const n of ['implementar', 'video'])
      poner(`.claude/skills/${n}/SKILL.md`, `---\nname: ${n}\ndescription: Prueba.\n---\n`);
    return hacer({ raiz, poner, suyo: path.join(raiz, '.claude/settings.local.json') });
  } finally {
    borrarKit(raiz);
  }
}

test('las apagadas son las mismas en los dos idiomas, y el manual dice cómo usarlas sin prenderlas', () => {
  const pares = Object.entries(mapa).filter(([es, en]) => skillOverrides[es] || skillOverrides[en]);
  assert.ok(pares.length > 5);
  assert.deepEqual(Object.keys(skillOverrides).sort(), [...new Set(pares.flat())].sort());
  assert.ok(Object.values(skillOverrides).every((x) => x === 'off'));
  const [manual, ingles] = ['CLAUDE.md', 'idiomas/en/CLAUDE.md'].map((r) =>
    delKit(r)
      .split('\n')
      .find((l) => l.includes('taller.mjs')),
  );
  for (const [es, en] of pares) assert.ok(manual.includes(`\`${es}\``) && ingles.includes(`\`${en}\``), es);
  // Son las del plugin del taller, y en la guía salen juntas
  const taller = JSON.parse(delKit('.claude-plugin/marketplace.json'))
    .plugins.find((p) => p.name === 'taller')
    .skills.map((s) => path.basename(s));
  assert.deepEqual(taller.sort(), pares.map(([es]) => es).sort());
  const parte = /\n## Para quien programa[\s\S]*?(?=\n## )/.exec(delKit('docs/skills.md'))[0];
  for (const [es] of pares) assert.ok(parte.includes(`\`/${es}\``), es);
});

test('se prenden y se apagan sin tocar nada más de sus ajustes', () =>
  conTaller(({ raiz, poner, suyo }) => {
    assert.deepEqual(apagadas(raiz), ['implementar', 'video'], 'solo las que están en su idioma');
    assert.deepEqual(
      leerSkills(raiz).map((s) => s.nombre),
      ['arranque', 'retomar'],
      'en la red tampoco salen',
    );
    const si = correr('taller.mjs', { raiz, argumentos: ['si'] });
    assert.match(si.salida, /^Prendidas: \/implementar, \/video\./, si.error);
    assert.deepEqual([apagadas(raiz), leerSkills(raiz).length], [[], 4]);
    assert.match(correr('taller.mjs', { raiz, argumentos: ['no'] }).salida, /^Apagadas: \/implementar, \/video\./);
    assert.equal(fs.existsSync(suyo), false, 'queda como vino');

    // Lo que ya tenía ahí se queda: sus permisos, y la skill que apagó por su cuenta
    const suyos = { permissions: { allow: ['Bash(git push)'] }, skillOverrides: { retomar: 'off' } };
    poner('.claude/settings.local.json', JSON.stringify(suyos));
    prenderTaller(raiz, true);
    assert.deepEqual(JSON.parse(fs.readFileSync(suyo, 'utf8')), {
      ...suyos,
      skillOverrides: { retomar: 'off', implementar: 'on', implement: 'on', video: 'on' },
    });
    assert.deepEqual(apagadas(raiz), ['retomar']);
    prenderTaller(raiz, false);
    assert.deepEqual(JSON.parse(fs.readFileSync(suyo, 'utf8')), suyos);
  }));

test('si sus ajustes no se entienden, avisa y no les escribe encima', () =>
  conTaller(({ raiz, poner, suyo }) => {
    poner('.claude/settings.local.json', '{ "permissions": { ');
    const r = correr('taller.mjs', { raiz, argumentos: ['si'] });
    assert.deepEqual(
      [r.codigo, /no entiendo \.claude\/settings\.local\.json/.test(r.error), fs.readFileSync(suyo, 'utf8')],
      [1, true, '{ "permissions": { '],
    );
    assert.match(correr('taller.mjs', { raiz, argumentos: ['quizas'] }).error, /no conozco "quizas"\. Hay: si y no/);
  }));
