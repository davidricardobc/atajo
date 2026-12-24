// Lee en pantalla una semana ya corrida: node comparar/leer.mjs <sello> <sistema> <persona> [dia] [--archivos]
import fs from 'node:fs';
import { BASE } from './donde.mjs';
const [sello, sistema, persona, dia = '', ...ops] = process.argv.slice(2);
const base = `${BASE}/${sello}/resultados/${sistema}-${persona}`;
const r = JSON.parse(fs.readFileSync(fs.existsSync(`${base}.json`) ? `${base}.json` : `${base}.parcial.json`, 'utf8'));
let antes = new Map(r.empezo.map((f) => [f.ruta, f.h]));
for (const d of r.dias) {
  if (dia && !dia.startsWith('--') && !dia.split(',').includes(d.dia)) { for (const m of d.mensajes) antes = new Map(m.foto.map((f) => [f.ruta, f.h])); continue; }
  console.log(`\n════ ${d.dia} ${d.fecha}`);
  for (const m of d.mensajes) {
    console.log(`\n── ${m.dice}\n   (${m.segundos.toFixed(0)} s, primera ${m.primera?.toFixed(1)} s, ${m.vueltas} vueltas, entrada ${m.entrada}, escribe ${m.escribe}, USD ${m.usd.toFixed(3)}, negados ${m.negados?.length ?? 0})`);
    for (const h of m.herramientas) console.log(`   · ${h.nombre} ${h.entrada.slice(0, ops.includes('--todo') ? 1500 : 170)}`);
    for (const n of m.negados ?? []) console.log(`   ✗ NEGADO ${n.que} ${n.entrada.slice(0, 200)}`);
    console.log(`\n${m.texto}`);
    for (const f of m.foto) if (antes.get(f.ruta) !== f.h) console.log(`   ▸ ${antes.has(f.ruta) ? 'cambió' : 'nuevo'} ${f.ruta}${ops.includes('--archivos') || dia === '--archivos' ? `\n${(f.texto ?? `[${f.ext} ${f.tam} bytes]`).slice(0, 2500).replace(/^/gm, '     | ')}` : ''}`);
    antes = new Map(m.foto.map((f) => [f.ruta, f.h]));
  }
}
