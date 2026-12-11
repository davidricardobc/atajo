import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { crearKit, borrarKit, correr, RAIZ_SCRIPTS } from './ayuda.mjs';

import { idiomaActivo, leerMapa } from '../idioma.mjs';

const MARCA = "Reply in the user's language.";

function escribir(raiz, rel, contenido) {
  const ruta = path.join(raiz, ...rel.split('/'));
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, contenido, 'utf8');
}

function leer(raiz, rel) {
  return fs.readFileSync(path.join(raiz, ...rel.split('/')), 'utf8');
}

function existe(raiz, rel) {
  return fs.existsSync(path.join(raiz, ...rel.split('/')));
}

/** Kit de prueba con dos pares (uno con el mismo nombre en los dos idiomas), uno sin traducir y una skill propia. */
function kitConIdiomas() {
  const raiz = crearKit();
  escribir(raiz, 'idiomas/en/mapa.json', JSON.stringify({
    idioma: 'en',
    marca: MARCA,
    skills: { retomar: 'pickup', codex: 'codex', arranque: 'kickoff' },
    guias: {},
  }));
  escribir(raiz, '.claude/skills/codex/SKILL.md', '---\nname: codex\ndescription: prueba\n---\n# Codex en español\n');
  escribir(raiz, 'idiomas/en/skills/pickup/SKILL.md', `---\nname: pickup\ndescription: test\n---\n# Pickup\n\n${MARCA}\n`);
  escribir(raiz, 'idiomas/en/skills/pickup/apoyo.md', '# Support file\n');
  escribir(raiz, 'idiomas/en/skills/codex/SKILL.md', `---\nname: codex\ndescription: test\n---\n# Codex in English\n\n${MARCA}\n`);
  escribir(raiz, '.claude/skills/mi-propia/SKILL.md', '---\nname: mi-propia\ndescription: mía\n---\n# Mía\n');
  escribir(raiz, '.agents/skills/mi-propia/SKILL.md', '---\nname: mi-propia\ndescription: mía\n---\n# Mía\n');
  escribir(raiz, 'perfil/manual.md', '# Mi manual\n');
  // La copia para Codex arranca al día, como en un kit real.
  for (const s of ['retomar', 'codex', 'arranque']) {
    fs.cpSync(path.join(raiz, '.claude', 'skills', s), path.join(raiz, '.agents', 'skills', s), { recursive: true });
  }
  return raiz;
}

function foto(raiz) {
  const salida = {};
  const recorrer = (carpeta) => {
    if (!fs.existsSync(carpeta)) return;
    for (const e of fs.readdirSync(carpeta, { withFileTypes: true })) {
      const completa = path.join(carpeta, e.name);
      if (e.isDirectory()) recorrer(completa);
      else salida[path.relative(raiz, completa).split(path.sep).join('/')] = fs.readFileSync(completa, 'utf8');
    }
  };
  for (const c of ['.claude', '.agents', '.atajo/idioma-es', 'perfil']) recorrer(path.join(raiz, c));
  return salida;
}

test('ida al inglés: pone las skills en inglés, guarda las de español y deja la que no tiene traducción', () => {
  const raiz = kitConIdiomas();
  try {
    const r = correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.equal(r.codigo, 0, r.error);
    assert.match(r.salida, /English skills active \(2 switched, 0 already were\)/);
    assert.match(r.salida, /Still in Spanish \(no English version yet\): arranque/);
    assert.equal(r.salida.trim().split('\n').length, 2);
    for (const base of ['.claude/skills', '.agents/skills']) {
      assert.ok(existe(raiz, `${base}/pickup/SKILL.md`));
      assert.ok(existe(raiz, `${base}/pickup/apoyo.md`), 'los archivos de apoyo viajan con la skill');
      assert.ok(!existe(raiz, `${base}/retomar`), 'la de español sale de la carpeta activa');
      assert.match(leer(raiz, `${base}/codex/SKILL.md`), /Codex in English/);
      assert.ok(existe(raiz, `${base}/arranque/SKILL.md`), 'sin traducción, sigue en español');
    }
    assert.match(leer(raiz, '.atajo/idioma-es/retomar/SKILL.md'), /# Retomar/);
    assert.match(leer(raiz, '.atajo/idioma-es/codex/SKILL.md'), /Codex en español/);
    assert.equal(idiomaActivo(raiz), 'mixto');
  } finally {
    borrarKit(raiz);
  }
});

test('es idempotente: correr dos veces en inglés no cambia nada más', () => {
  const raiz = kitConIdiomas();
  try {
    correr('idioma.mjs', { raiz, argumentos: ['en'] });
    const antes = foto(raiz);
    const r = correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.equal(r.codigo, 0, r.error);
    assert.match(r.salida, /\(0 switched, 2 already were\)/);
    assert.deepEqual(foto(raiz), antes);
  } finally {
    borrarKit(raiz);
  }
});

test('vuelta al español: deja todo como estaba y es idempotente', () => {
  const raiz = kitConIdiomas();
  try {
    const original = foto(raiz);
    correr('idioma.mjs', { raiz, argumentos: ['en'] });
    const r = correr('idioma.mjs', { raiz, argumentos: ['es'] });
    assert.equal(r.codigo, 0, r.error);
    assert.match(r.salida, /skills en español activas \(2 cambiadas, 1 ya estaban\)/);
    assert.deepEqual(foto(raiz), original);
    assert.ok(!existe(raiz, '.atajo/idioma-es'), 'sin nada guardado, la carpeta se va');
    assert.equal(idiomaActivo(raiz), 'es');
    const otra = correr('idioma.mjs', { raiz, argumentos: ['es'] });
    assert.match(otra.salida, /\(0 cambiadas, 3 ya estaban\)/);
    assert.deepEqual(foto(raiz), original);
  } finally {
    borrarKit(raiz);
  }
});

test('nunca toca las skills mi- ni los datos de la persona', () => {
  const raiz = kitConIdiomas();
  try {
    const propia = leer(raiz, '.claude/skills/mi-propia/SKILL.md');
    const manual = leer(raiz, 'perfil/manual.md');
    correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.equal(leer(raiz, '.claude/skills/mi-propia/SKILL.md'), propia);
    assert.equal(leer(raiz, '.agents/skills/mi-propia/SKILL.md'), propia);
    correr('idioma.mjs', { raiz, argumentos: ['es'] });
    assert.equal(leer(raiz, '.claude/skills/mi-propia/SKILL.md'), propia);
    assert.equal(leer(raiz, 'perfil/manual.md'), manual);
    assert.ok(!existe(raiz, '.atajo/idioma-es/mi-propia'));
  } finally {
    borrarKit(raiz);
  }
});

test('no pisa una carpeta con el nombre en inglés que no es del kit', () => {
  const raiz = kitConIdiomas();
  try {
    escribir(raiz, '.claude/skills/pickup/SKILL.md', '---\nname: pickup\ndescription: hecha a mano\n---\n# Mía\n');
    const r = correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.match(r.salida, /Not touched .*: pickup/);
    assert.match(leer(raiz, '.claude/skills/pickup/SKILL.md'), /hecha a mano/);
    assert.ok(existe(raiz, '.claude/skills/retomar/SKILL.md'), 'su par en español se queda');
  } finally {
    borrarKit(raiz);
  }
});

test('tras una actualización que trae el español de nuevo, volver a inglés guarda la versión nueva', () => {
  const raiz = kitConIdiomas();
  try {
    correr('idioma.mjs', { raiz, argumentos: ['en'] });
    // Simula una actualización desde el zip: el kit vuelve a traer retomar en español, más nueva.
    escribir(raiz, '.claude/skills/retomar/SKILL.md', '---\nname: retomar\ndescription: prueba\n---\n# Retomar v2\n');
    correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.ok(!existe(raiz, '.claude/skills/retomar'));
    assert.match(leer(raiz, '.atajo/idioma-es/retomar/SKILL.md'), /Retomar v2/);
    correr('idioma.mjs', { raiz, argumentos: ['es'] });
    assert.match(leer(raiz, '.claude/skills/retomar/SKILL.md'), /Retomar v2/);
    assert.match(leer(raiz, '.agents/skills/retomar/SKILL.md'), /Retomar v2/);
  } finally {
    borrarKit(raiz);
  }
});

test('sin argumento dice el idioma activo y con uno desconocido falla', () => {
  const raiz = kitConIdiomas();
  try {
    assert.match(correr('idioma.mjs', { raiz }).salida, /skills en español/);
    const malo = correr('idioma.mjs', { raiz, argumentos: ['fr'] });
    assert.equal(malo.codigo, 1);
    assert.match(malo.error, /no existe/);
  } finally {
    borrarKit(raiz);
  }
});

test('el mapa real del kit es válido y cada skill en español tiene su par', () => {
  const raiz = path.resolve(RAIZ_SCRIPTS, '..');
  const mapa = leerMapa(raiz, 'en');
  const espanol = fs.readdirSync(path.join(raiz, '.claude', 'skills'), { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('mi-'))
    .map((e) => e.name)
    .filter((n) => !fs.readFileSync(path.join(raiz, '.claude', 'skills', n, 'SKILL.md'), 'utf8').includes(mapa.marca));
  for (const nombre of espanol) assert.ok(mapa.skills[nombre], `${nombre} no está en idiomas/en/mapa.json`);
  assert.equal(new Set(Object.values(mapa.skills)).size, Object.keys(mapa.skills).length, 'dos skills con el mismo nombre en inglés');
});
