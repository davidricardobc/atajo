// Lee una semana con un solo juez (para pruebas rápidas, sin desempate): cuántos criterios cumple cada persona y cuáles no, con la cita.
//   SEMANA=todas node comparar/unjuez.mjs <sello> <juez: opus|sonnet> [solo,productivity,atajo] [personas]
import fs from 'node:fs';
import { GENTE } from './gente.mjs';
import { BASE } from './donde.mjs';

const [sello, juez = 'opus', cuales = 'atajo', quienes = ''] = process.argv.slice(2);
const base = `${BASE}/${sello}/resultados`;
const lee = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
for (const s of cuales.split(',')) {
  let [bien, todos] = [0, 0];
  const porPersona = [];
  const fallas = [];
  for (const g of GENTE) {
    if (quienes && !quienes.split(',').includes(g.id)) continue;
    let [b, t] = [0, 0];
    for (const d of g.dias) {
      const j = lee(`${base}/juez-${juez}/${s}-${g.id}-${d.dia}.json`);
      if (!j) continue;
      for (const m of j.mensajes) for (const c of m.criterios) {
        t++;
        if (c.cumple) b++;
        else { const suyo = d.mensajes[m.m - 1]; fallas.push(`${g.id} ${d.dia} m${m.m} c${c.c}: ${suyo?.criterios?.[c.c - 1] ?? suyo?.espera?.[c.c - 1] ?? ''}\n     → ${c.prueba}`); }
      }
    }
    if (t) porPersona.push(`${g.id} ${b}/${t}`);
    bien += b; todos += t;
  }
  console.log(`\n${s}: ${bien} de ${todos} (${((100 * bien) / todos).toFixed(1)}%) · ${porPersona.join(' · ')}`);
  for (const f of fallas) console.log(`  ✗ ${f}`);
}
