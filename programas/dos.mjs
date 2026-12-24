// Dos corridas del mismo sistema, criterio por criterio: qué se ganó y qué se perdió.
//   node comparar/dos.mjs <sello a> <sello b> [personas] [--temas t1,t2]
import fs from 'node:fs';
import { GENTE } from './gente.mjs';
import { BASE } from './donde.mjs';
const [a, b, quienes = '', ...mas] = process.argv.slice(2);
const temas = mas[mas.indexOf('--temas') + 1]?.split(',');
const leer = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
function notas(sello, g, d) {
  const base = `${BASE}/${sello}/resultados`;
  const [p, q, z] = ['opus', 'sonnet', 'desempate'].map((k) => leer(`${base}/juez-${k}/atajo-${g.id}-${d.dia}.json`) ?? leer(`${base}/${k}/atajo-${g.id}-${d.dia}.json`));
  const r = leer(`${base}/atajo-${g.id}.json`)?.dias.find((x) => x.dia === d.dia);
  if (!p || !q || !r) return null;
  return d.mensajes.map((m, i) => ({ r: r.mensajes[i], c: m.buena.map((c, j) => {
    const [x, y] = [p.mensajes[i].criterios[j], q.mensajes[i].criterios[j]];
    return { v: x.cumple === y.cumple ? Number(x.cumple) : z?.[`${i}.${j}`] ? Number(z[`${i}.${j}`].cumple) : 0.5, por: x.cumple ? y.prueba : x.prueba };
  }) }));
}
let [gana, pierde] = [0, 0];
for (const g of GENTE.filter((x) => !quienes || quienes.split(',').includes(x.id))) for (const d of g.dias) {
  const [x, y] = [notas(a, g, d), notas(b, g, d)];
  if (!x || !y) continue;
  d.mensajes.forEach((m, i) => {
    if (temas && !m.mide.some((t) => temas.includes(t))) return;
    m.buena.forEach((c, j) => {
      const [p, q] = [x[i].c[j], y[i].c[j]];
      if (p.v === q.v) return;
      if (q.v > p.v) gana += q.v - p.v; else pierde += p.v - q.v;
      console.log(`${q.v > p.v ? '+' : '-'} ${g.id} ${d.dia} ${i + 1} [${m.mide.join(',')}] ${c}\n     ${String((q.v < p.v ? q : p).por ?? '').replace(/\s+/g, ' ').slice(0, 260)}`);
    });
  });
}
console.log(`${b} frente a ${a}: gana ${gana}, pierde ${pierde}`);
