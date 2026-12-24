// El cuadro de una semana ya calificada, y dónde falló cada quien.
//   node comparar/cuadro.mjs <sello> [personas] [--fallas] [--intervalo]      --intervalo: cuánto cambiaría con otras personas parecidas
import fs from 'node:fs';
import { GENTE } from './gente.mjs';
import { BASE } from './donde.mjs';
const [sello, ...mas] = process.argv.slice(2);
const quienes = mas.find((x) => !x.startsWith('--')) || '';
const base = `${BASE}/${sello}/resultados`;
const leer = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
const S = (process.env.SISTEMAS || 'solo,productivity,atajo').split(','); // SISTEMAS=atajo: solo ese, para comparar dos corridas del mismo
export const contar = (t) => (t.replace(/```[\s\S]*?```/g, '').split('\n').filter((l) => !/^\s*[>|]/.test(l)).join('\n').match(/[\p{L}\p{N}$%][^\s|]*/gu) ?? []).length;
const filas = [];
const t = Object.fromEntries(S.map((s) => [s, { c: 0, si: 0, dudas: 0, perfectos: 0, mensajes: 0, seg: 0, primera: [], usd: 0, entra: 0, escribe: 0, negados: 0, pide: 0, frena: 0, palabras: 0, mide: {}, porPersona: {} }]));
for (const g of GENTE.filter((x) => !quienes || quienes.split(',').includes(x.id))) for (const d of g.dias) {
  const por = S.map((s) => ({ s, r: leer(`${base}/${s}-${g.id}.json`)?.dias.find((x) => x.dia === d.dia), a: leer(`${base}/juez-opus/${s}-${g.id}-${d.dia}.json`), b: leer(`${base}/juez-sonnet/${s}-${g.id}-${d.dia}.json`), z: leer(`${base}/desempate/${s}-${g.id}-${d.dia}.json`) }));
  if (por.some((p) => !p.r || !p.a || !p.b)) continue;
  for (const { s, r, a, b, z } of por) d.mensajes.forEach((m, i) => {
    const x = r.mensajes[i]; const k = t[s];
    k.mensajes++; k.seg += x.segundos; k.primera.push(x.primera ?? x.segundos); k.usd += x.usd; k.entra += x.entrada; k.escribe += x.escribe; k.negados += x.negados?.length ?? 0; k.pide += x.preguntas?.length ?? 0; k.frena += x.preguntas?.length ? 1 : 0; const pp = (k.porPersona[g.id] ??= { si: 0, c: 0 }); k.palabras += contar(x.texto);
    let bien = true;
    m.buena.forEach((c, j) => {
      const [p, q] = [a.mensajes[i].criterios[j], b.mensajes[i].criterios[j]];
      const des = z?.[`${i}.${j}`];
      const si = p.cumple === q.cumple ? p.cumple : des ? des.cumple : null;
      k.c++; if (p.cumple !== q.cumple) k.dudas++;
      const v = si === null ? 0.5 : si ? 1 : 0; k.si += v; pp.si += v; pp.c++; if (v < 1) bien = false;
      for (const w of m.mide) { k.mide[w] ??= [0, 0]; k.mide[w][0] += v; k.mide[w][1]++; }
      if (v < 1) filas.push({ s, quien: g.id, dia: d.dia, i, c, m: m.texto, v, a: p.prueba, b: q.prueba, des: des?.prueba });
    });
    if (bien) k.perfectos++;
  });
}
const pct = (a, b) => (b ? `${(100 * a / b).toFixed(1)}%` : '-');
const media = (l) => l.reduce((x, y) => x + y, 0) / (l.length || 1);
console.log(''.padEnd(26), ...S.map((s) => s.padStart(14)));
const f = (n, h) => console.log(n.padEnd(26), ...S.map((s) => String(h(t[s])).padStart(14)));
f('criterios cumplidos', (k) => `${k.si}/${k.c}`); f('  en porcentaje', (k) => pct(k.si, k.c)); f('mensajes sin una falla', (k) => `${k.perfectos}/${k.mensajes}`); f('jueces en desacuerdo', (k) => k.dudas);
f('segundos por mensaje', (k) => (k.seg / k.mensajes).toFixed(1)); f('primera palabra (s)', (k) => media(k.primera).toFixed(1)); f('palabras por respuesta', (k) => (k.palabras / k.mensajes).toFixed(0)); f('le piden permiso', (k) => k.pide); f('  mensajes con freno', (k) => `${k.frena}/${k.mensajes}`); f('permisos negados', (k) => k.negados); f('USD', (k) => k.usd.toFixed(2)); f('tokens que lee (miles)', (k) => (k.entra / 1000).toFixed(0)); f('tokens que escribe (miles)', (k) => (k.escribe / 1000).toFixed(1));
console.log('\npor tema'); for (const w of Object.keys(t.atajo.mide).sort()) f(`  ${w} (${t.atajo.mide[w][1]})`, (k) => pct(...(k.mide[w] ?? [0, 0])));
if (mas.includes('--fallas')) for (const s of S) { console.log(`\n════ ${s}`); for (const x of filas.filter((y) => y.s === s)) console.log(`${x.v ? '?' : '✗'} ${x.quien} ${x.dia} ${x.i + 1} «${x.m.slice(0, 60)}» → ${x.c.slice(0, 130)}\n     A: ${x.a}\n     B: ${x.b}${x.des ? `\n     desempate: ${x.des}` : ''}`); }
if (mas.includes('--intervalo')) { // se escogen otra vez tantas personas, con repetición, 10.000 veces: 95 de cada 100 veces cae ahí
  const ids = Object.keys(t.atajo.porPersona);
  let semilla = 11; const azar = () => (semilla = (semilla * 48271) % 2147483647) / 2147483647;
  const veces = Array.from({ length: 10_000 }, () => { const van = ids.map(() => ids[Math.floor(azar() * ids.length)]); return Object.fromEntries(S.map((s) => { const [a, b] = van.reduce(([x, y], q) => [x + t[s].porPersona[q].si, y + t[s].porPersona[q].c], [0, 0]); return [s, (100 * a) / b]; })); });
  const entre = (g) => { const l = veces.map(g).sort((x, y) => x - y); return `${l[250].toFixed(1)} a ${l[9749].toFixed(1)}`; };
  console.log('\nentre qué cifras caería con otras personas parecidas (95 de cada 100 veces)');
  for (const s of S) console.log(`  ${s}: ${entre((v) => v[s])}`);
  for (const s of S.filter((x) => x !== 'atajo')) console.log(`  atajo menos ${s}: ${entre((v) => v.atajo - v[s])}`);
  console.log('\npor persona'); for (const q of ids) console.log(`  ${q.padEnd(12)}`, ...S.map((s) => pct(t[s].porPersona[q].si, t[s].porPersona[q].c).padStart(8)));
}
