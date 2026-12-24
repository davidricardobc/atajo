// En qué se va el tiempo: vueltas y herramientas por mensaje. node comparar/vueltas.mjs <sello> [personas]
import fs from 'node:fs';
import { BASE } from './donde.mjs';
const [sello, quienes = ''] = process.argv.slice(2);
const base = `${BASE}/${sello}/resultados`;
for (const s of ['solo', 'productivity', 'atajo']) {
  const m = []; const h = {};
  for (const f of fs.readdirSync(base).filter((x) => x.startsWith(`${s}-`) && x.endsWith('.json') && !x.includes('.parcial') && (!quienes || quienes.split(',').some((q) => x.includes(q))))) for (const d of JSON.parse(fs.readFileSync(`${base}/${f}`)).dias) if (d.dia !== 'antes') for (const x of d.mensajes) { m.push(x); for (const y of x.herramientas) { const e = JSON.parse(y.entrada.length < 1500 ? y.entrada : '{}'); const k = y.nombre === 'Bash' ? `Bash ${(e.command ?? '').match(/scripts\/([a-z-]+)\.mjs/)?.[1] ?? (e.command ?? '').trim().split(/\s+/)[0]}` : y.nombre; h[k] = (h[k] || 0) + 1; } }
  const pide = m.filter((x) => x.preguntas?.length).length; const media = (k) => (m.reduce((n, x) => n + (typeof k === 'function' ? k(x) : x[k] || 0), 0) / m.length);
  console.log(`\n${s}: ${m.length} mensajes, ${media('segundos').toFixed(1)} s, ${media('vueltas').toFixed(2)} vueltas, ${media((x) => x.herramientas.length).toFixed(2)} herramientas, ${(media('segundos') / media('vueltas')).toFixed(1)} s por vuelta, escribe ${media('escribe').toFixed(0)}, lee ${(media('entrada') / media('vueltas') / 1000).toFixed(1)}k por vuelta, le pide permiso en ${pide} mensajes`);
  console.log('   ', Object.entries(h).sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, n]) => `${k} ${n}`).join(' · '));
}
