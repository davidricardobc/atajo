// El buscador de Claude Code y de Codex (ripgrep) se salta lo que .gitignore deja fuera. Los datos
// de la persona van fuera de git, así que .ignore los devuelve a la búsqueda sin mostrar secretos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { RAIZ_SCRIPTS, carpetaTemporal, borrarKit } from './ayuda.mjs';

const KIT = path.resolve(RAIZ_SCRIPTS, '..');
const lineas = (archivo) => fs.readFileSync(path.join(KIT, archivo), 'utf8')
  .split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
const git = lineas('.gitignore');
const busqueda = lineas('.ignore');

// Lo que no hace falta encontrar: páginas generadas, estado de la sesión y ajustes por máquina.
const FUERA_A_PROPOSITO = /^\/(red|\.atajo)\/|^\/?\.claude\/settings\.local\.json|^\/\.agents\/skills\/mi-|node_modules|\.DS_Store|Thumbs\.db/;
const ES_DATO = /^\/(perfil|bitacora|decisiones|entrevistas|revisiones|proyectos|archivo|conocimiento|clientes)\/|^\/(conexiones\.md|kit\.local\.json|CLAUDE\.local\.md)$|\/mi-/;

test('todo dato de la persona que git ignora vuelve a la búsqueda', () => {
  const datos = git.filter((l) => !l.startsWith('!') && ES_DATO.test(l) && !FUERA_A_PROPOSITO.test(l));
  assert.ok(datos.length >= 11, `se esperaban los datos de la persona en .gitignore y hay ${datos.length}`);
  for (const d of datos) assert.ok(busqueda.includes(`!${d}`), `falta "!${d}" en .ignore: Claude no encontraría esos archivos`);
});

test('los secretos siguen fuera de la búsqueda, y al final para que manden', () => {
  const secretos = git.slice(0, git.findIndex((l) => l === '/perfil/')).filter((l) => !l.startsWith('!'));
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
    const notas = ['perfil/quien-soy.md', 'bitacora/diario/2026-01-01.md', 'clientes/acme/diagnostico.md', 'clientes/nota.md', 'conocimiento/leccion.md', 'proyectos/web/notas.md', '.claude/skills/mi-saludo/SKILL.md', 'conexiones.md'];
    const claves = ['.env', 'perfil/id_rsa', 'clientes/credentials.json', 'clientes/acme/.env', 'clientes/acme.pem', 'conocimiento/secrets.json', 'proyectos/web/.env.local'];
    for (const r of [...notas, ...claves]) poner(r);
    const r = spawnSync(rg, ['-l', '--hidden', 'marca-7731', '.'], { cwd: raiz, encoding: 'utf8' });
    const vistos = r.stdout.trim().split(/\r?\n/).map((x) => x.replaceAll('\\', '/').replace(/^\.\//, '')).sort();
    assert.deepEqual(vistos, [...notas].sort());
  } finally {
    borrarKit(raiz);
  }
});
