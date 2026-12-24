// Cuántos tokens lee cada asistente antes de que la persona diga nada, y qué pasa si se quita una pieza.
//   node comparar/abrir.mjs
import fs from 'node:fs';
import path from 'node:path';
import { conversacion, GENTE, memoriaDe, SISTEMAS } from './correr.mjs';
import { BASE } from './donde.mjs';

const g = GENTE.find((x) => x.id === (process.argv[2] || 'marleny'));
const casos = [
  ['solo', 'solo', () => {}],
  ['atajo', 'completo', () => {}],
  ['atajo', 'sin AGENTS.md', (c) => fs.rmSync(path.join(c, 'AGENTS.md'))],
  ['atajo', 'sin AGENTS.md ni .agents', (c) => { fs.rmSync(path.join(c, 'AGENTS.md')); fs.rmSync(path.join(c, '.agents'), { recursive: true }); }],
  ['atajo', 'sin CLAUDE.md ni AGENTS.md', (c) => { fs.rmSync(path.join(c, 'AGENTS.md')); fs.rmSync(path.join(c, 'CLAUDE.md')); }],
  ['atajo', 'sin skills', (c) => { fs.rmSync(path.join(c, '.claude/skills'), { recursive: true }); fs.rmSync(path.join(c, '.agents'), { recursive: true }); }],
  ['atajo', 'sin agentes', (c) => { fs.rmSync(path.join(c, '.claude/agents'), { recursive: true }); }],
  ['atajo', 'sin hooks', (c) => { const f = path.join(c, '.claude/settings.json'); const s = JSON.parse(fs.readFileSync(f)); delete s.hooks; fs.writeFileSync(f, JSON.stringify(s)); }],
];
let base = 0;
for (const [sistema, nombre, quitar] of casos) {
  const carpeta = path.join(`${BASE}/abrir`, nombre.replace(/[^a-z]+/gi, '-'));
  fs.rmSync(carpeta, { recursive: true, force: true });
  fs.mkdirSync(carpeta, { recursive: true });
  const s = { carpeta, idioma: g.idioma, memoria: memoriaDe(carpeta), env: {}, ...SISTEMAS[sistema](g, carpeta) };
  quitar(carpeta);
  const c = conversacion(s, '2027-01-04T08:10:00-05:00');
  const r = await c.decir(g.idioma === 'en' ? 'Reply only: ok' : 'Responde solo: ok');
  await c.cerrar();
  base ||= r.entrada;
  console.log(nombre.padEnd(30), String(r.entrada).padStart(6), `(+${r.entrada - base})`, r.vueltas, 'vuelta', r.segundos.toFixed(1), 's', JSON.stringify(r.texto.slice(0, 60)), r.fallo);
}
