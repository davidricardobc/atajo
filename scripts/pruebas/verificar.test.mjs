// Pruebas de scripts/verificar.mjs. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { carpetaTemporal, RAIZ_SCRIPTS } from './ayuda.mjs';
import {
  leerFrontmatter,
  revisarSkills,
  revisarEnlaces,
  revisarJsonYVersiones,
  revisarIdiomas,
} from '../verificar.mjs';

const escribir = (raiz, rel, contenido) => {
  const ruta = path.join(raiz, rel);
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, contenido, 'utf8');
};

test('lee el frontmatter simple de una skill', () => {
  assert.deepEqual(leerFrontmatter('---\nname: x\ndescription: Hace algo.\n---\n# X\n'), {
    name: 'x',
    description: 'Hace algo.',
  });
  assert.equal(leerFrontmatter('# Sin frontmatter\n'), null);
});

test('detecta skills sin frontmatter, con name distinto o sin description', () => {
  const raiz = carpetaTemporal();
  try {
    escribir(raiz, '.claude/skills/buena/SKILL.md', '---\nname: buena\ndescription: Sirve.\n---\n');
    escribir(raiz, '.claude/skills/otra/SKILL.md', '---\nname: distinta\ndescription: Sirve.\n---\n');
    escribir(raiz, '.claude/skills/muda/SKILL.md', '---\nname: muda\n---\n');
    escribir(raiz, '.claude/skills/pelada/SKILL.md', '# Nada\n');
    const p = revisarSkills(raiz).join('\n');
    assert.doesNotMatch(p, /buena/);
    assert.match(p, /otra: name es "distinta"/);
    assert.match(p, /muda: falta description/);
    assert.match(p, /pelada: SKILL.md sin frontmatter/);
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('encuentra enlaces rotos e ignora URLs, anclas, código y datos de la persona', () => {
  const raiz = carpetaTemporal();
  try {
    escribir(raiz, 'docs/existe.md', '# Existe\n');
    escribir(
      raiz,
      'README.md',
      '[ok](docs/existe.md) [ancla](#arriba) [web](https://x.y) [roto](docs/no.md)\n`[codigo](no.md)`\n',
    );
    escribir(raiz, 'mis-cosas/perfil/quien-soy.md', '[dato](no-existe.md)\n');
    const p = revisarEnlaces(raiz);
    assert.deepEqual(p, ['README.md: enlace roto a docs/no.md']);
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('avisa si las versiones de kit.json, marketplace y CHANGELOG no coinciden', () => {
  const raiz = carpetaTemporal();
  try {
    escribir(raiz, 'kit.json', '{"version":"0.2.0"}');
    escribir(raiz, '.claude/settings.json', '{}');
    escribir(raiz, 'plantillas/datos/mis-cosas/ajustes.json', '{}');
    escribir(
      raiz,
      '.claude-plugin/marketplace.json',
      '{"version":"0.1.0","plugins":[{"name":"n","version":"0.2.0","skills":["./.claude/skills/falta"],"agents":["./.claude/agents/fantasma.md"]}]}',
    );
    escribir(raiz, 'CHANGELOG.md', '# Cambios\n\n## 0.2.0 · hoy\n');
    const p = revisarJsonYVersiones(raiz).join('\n');
    assert.match(p, /marketplace.json dice 0.1.0/);
    assert.match(p, /no existe .\/.claude\/skills\/falta\/SKILL.md/);
    assert.match(p, /no existe .\/.claude\/agents\/fantasma.md/);
    assert.doesNotMatch(p, /CHANGELOG/);
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('revisa que cada skill y guía en español tenga su par en el paquete de idioma', () => {
  const raiz = carpetaTemporal();
  const marca = "Reply in the user's language.";
  try {
    escribir(raiz, '.claude/skills/retomar/SKILL.md', '---\nname: retomar\ndescription: Sirve.\n---\n');
    escribir(raiz, '.claude/skills/huerfana/SKILL.md', '---\nname: huerfana\ndescription: Sirve.\n---\n');
    escribir(raiz, '.claude/skills/mi-propia/SKILL.md', '---\nname: mi-propia\ndescription: Mía.\n---\n');
    escribir(
      raiz,
      '.claude/skills/codex/SKILL.md',
      `---\nname: codex\ndescription: Activa en inglés.\n---\n${marca}\n`,
    );
    escribir(raiz, 'guias/precios.md', '# Precios\n');
    escribir(raiz, 'guias/sola.md', '# Sola\n');
    escribir(raiz, 'plantillas/datos/mis-cosas/perfil/quien-soy.md', '# Quién soy\n');
    escribir(raiz, 'plantillas/datos/bandeja/LEEME.txt', 'BANDEJA\n');
    escribir(raiz, 'idiomas/en/datos/inbox/README.txt', 'INBOX\n');
    escribir(
      raiz,
      'idiomas/en/mapa.json',
      JSON.stringify({
        marca,
        skills: { retomar: 'pickup', codex: 'codex', publicar: 'publish' },
        guias: { 'precios.md': 'pricing.md' },
      }),
    );
    escribir(raiz, 'idiomas/en/skills/pickup/SKILL.md', `---\nname: pickup\ndescription: Works.\n---\n${marca}\n`);
    escribir(raiz, 'idiomas/en/skills/codex/SKILL.md', '---\nname: codex\ndescription: Works.\n---\nSin marca\n');
    escribir(raiz, 'idiomas/en/skills/suelta/SKILL.md', `---\nname: suelta\ndescription: Works.\n---\n${marca}\n`);
    const p = revisarIdiomas(raiz).join('\n');
    assert.match(p, /falta el par de la skill huerfana/);
    assert.doesNotMatch(p, /mi-propia/);
    assert.doesNotMatch(p, /falta el par de la skill (retomar|codex)/);
    assert.match(p, /falta skills\/publish\/SKILL.md/);
    assert.match(p, /skills\/codex: falta la línea/);
    assert.match(p, /skills\/suelta: no está en mapa.json/);
    assert.match(p, /falta guias\/pricing.md/);
    assert.match(p, /falta el par de guias\/sola.md/);
    assert.match(p, /falta datos\/my-stuff\/profile\/about-me\.md/);
    assert.match(p, /falta CLAUDE\.md[\s\S]*falta Start here\.txt/);
    assert.doesNotMatch(p, /inbox/);
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('el kit real pasa la verificación completa', () => {
  const r = spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'verificar.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Todo en verde/);
});
