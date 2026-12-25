// El buscador de Claude Code y de Codex (ripgrep) se salta lo que .gitignore deja fuera. Los datos
// de la persona van fuera de git, así que .ignore los devuelve a la búsqueda sin mostrar secretos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { RAIZ_SCRIPTS, carpetaTemporal, borrarKit } from './ayuda.mjs';
import { EN_LA_RAIZ, EN_LA_RAIZ_ANTES } from '../lib/lugares.mjs';

const KIT = path.resolve(RAIZ_SCRIPTS, '..');
const lineas = (archivo) =>
  fs
    .readFileSync(path.join(KIT, archivo), 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
const git = lineas('.gitignore');
const busqueda = lineas('.ignore');

// Lo que no hace falta encontrar: páginas generadas, estado de la sesión y ajustes por máquina.
const FUERA_A_PROPOSITO =
  /^\/\.atajo\/|^\/?\.claude\/settings\.local\.json|^\/\.agents\/skills\/mi-|node_modules|\.DS_Store|Thumbs\.db/;
const ES_DATO = new RegExp(`^/(${EN_LA_RAIZ.join('|')})/$|^/CLAUDE\\.local\\.md$|/mi-`);

test('todo dato de la persona que git ignora vuelve a la búsqueda', () => {
  const datos = git.filter((l) => !l.startsWith('!') && ES_DATO.test(l) && !FUERA_A_PROPOSITO.test(l));
  for (const d of EN_LA_RAIZ)
    assert.ok(git.includes(`/${d}/`), `falta /${d}/ en .gitignore: los datos de la persona se podrían subir`);
  // Donde estaban antes de la 1.0, por si todavía no se han mudado: tampoco se suben.
  for (const d of Object.keys(EN_LA_RAIZ_ANTES).filter((x) => x !== 'modelos-3d'))
    assert.ok(git.includes(`/${d}${d.includes('.') ? '' : '/'}`), `falta /${d} en .gitignore`);
  assert.ok(datos.length >= 10, `se esperaban los datos de la persona en .gitignore y hay ${datos.length}`);
  for (const d of datos)
    assert.ok(busqueda.includes(`!${d}`), `falta "!${d}" en .ignore: Claude no encontraría esos archivos`);
});

test('los secretos siguen fuera de la búsqueda, y al final para que manden', () => {
  const secretos = git
    .slice(
      0,
      git.findIndex((l) => l === '/mis-cosas/'),
    )
    .filter((l) => !l.startsWith('!'));
  assert.ok(secretos.includes('.env') && secretos.includes('credentials*'));
  const ultimaVuelta = busqueda.findLastIndex((l) => l.startsWith('!/'));
  for (const s of secretos) assert.ok(busqueda.lastIndexOf(s) > ultimaVuelta, `"${s}" debe ir al final de .ignore`);
});

test('con ripgrep instalado: encuentra las notas y no las claves', (t) => {
  const rg = process.env.ATAJO_RG || 'rg';
  if (spawnSync(rg, ['--version']).status !== 0) return t.skip('no hay ripgrep en este equipo');
  const raiz = carpetaTemporal();
  try {
    fs.mkdirSync(path.join(raiz, '.git'));
    for (const f of ['.gitignore', '.ignore']) fs.copyFileSync(path.join(KIT, f), path.join(raiz, f));
    const poner = (r) => {
      fs.mkdirSync(path.dirname(path.join(raiz, r)), { recursive: true });
      fs.writeFileSync(path.join(raiz, r), 'marca-7731\n');
    };
    const notas = [
      'mis-cosas/perfil/quien-soy.md',
      'mis-cosas/bitacora/diario/2026-01-01.md',
      'mis-cosas/clientes/acme/diagnostico.md',
      'mis-cosas/clientes/nota.md',
      'mis-cosas/conocimiento/leccion.md',
      'mis-cosas/proyectos/web/notas.md',
      '.claude/skills/mi-saludo/SKILL.md',
      'mis-cosas/conexiones.md',
    ];
    const claves = [
      '.env',
      'mis-cosas/perfil/id_rsa',
      'mis-cosas/clientes/credentials.json',
      'mis-cosas/clientes/acme/.env',
      'mis-cosas/clientes/acme.pem',
      'mis-cosas/conocimiento/secrets.json',
      'mis-cosas/proyectos/web/.env.local',
    ];
    for (const r of [...notas, ...claves]) poner(r);
    const r = spawnSync(rg, ['-l', '--hidden', 'marca-7731', '.'], { cwd: raiz, encoding: 'utf8' });
    const vistos = r.stdout
      .trim()
      .split(/\r?\n/)
      .map((x) => x.replaceAll('\\', '/').replace(/^\.\//, ''))
      .sort();
    assert.deepEqual(vistos, [...notas].sort());
  } finally {
    borrarKit(raiz);
  }
});
