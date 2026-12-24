// Donde los dos jueces no coincidieron, decide un tercero: mira la misma evidencia y lo que dijo cada uno, sin saber de qué asistente es.
//   node comparar/desempatar.mjs <sello> <juez> [solo,productivity,atajo] [personas] [a la vez]
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GENTE } from './gente.mjs';
import { encargo, REGLAS } from './juzgar.mjs';
import { preguntar, sacarJson } from '../personas/charla.mjs';
import { BASE } from './donde.mjs';

const [sello, juez = 'opus', cuales = 'solo,productivity,atajo', quienes = '', cuantos = '4'] = process.argv.slice(2);
const base = `${BASE}/${sello}/resultados`;
const sale = path.join(base, 'desempate');
fs.mkdirSync(sale, { recursive: true });
const leer = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);

const SISTEMA = `${REGLAS}

Dos jueces ya calificaron este día y no coincidieron en algunos criterios. Mira la evidencia tú mismo y decide cada uno: no promedies ni te guíes por quién suena más seguro. Si el criterio pide varias cosas, se cumple solo si están todas.

Contesta solo este JSON, con todos los que te pregunto y con la misma clave:
{"decisiones":[{"clave":"0.2","cumple":true,"prueba":"cita corta o motivo, máximo 25 palabras"}]}`;

const tareas = [];
for (const g of GENTE.filter((x) => !quienes || quienes.split(',').includes(x.id))) for (const s of cuales.split(',')) for (const d of g.dias) {
  const [r, a, b] = [leer(`${base}/${s}-${g.id}.json`), leer(`${base}/juez-opus/${s}-${g.id}-${d.dia}.json`), leer(`${base}/juez-sonnet/${s}-${g.id}-${d.dia}.json`)];
  if (!r || !a || !b) continue;
  const dudas = d.mensajes.flatMap((m, i) => m.buena.flatMap((c, j) => { const [p, q] = [a.mensajes[i].criterios[j], b.mensajes[i].criterios[j]]; return p.cumple === q.cumple ? [] : [{ clave: `${i}.${j}`, i, c, dos: [p, q] }]; }));
  if (dudas.length) tareas.push([s, g, r, d, dudas]);
}
console.log(tareas.reduce((n, x) => n + x[4].length, 0), 'dudas en', tareas.length, 'días');
let [usd, listos] = [0, 0];
await Promise.all(Array.from({ length: Number(cuantos) }, async () => {
  while (tareas.length) {
    const [s, g, r, d, dudas] = tareas.shift();
    const queda = path.join(sale, `${s}-${g.id}-${d.dia}.json`);
    if (fs.existsSync(queda)) continue;
    // Cuál va primero sale al azar, pero siempre igual para el mismo día
    const alReves = crypto.createHash('sha1').update(`${s}${g.id}${d.dia}`).digest()[0] % 2;
    const pide = `${encargo(s, g, r, d)}\n\n# Lo que hay que decidir\n${dudas.map((x) => { const l = alReves ? [...x.dos].reverse() : x.dos; return `Clave ${x.clave} · Mensaje ${x.i + 1} · Criterio: ${x.c}\n  Un juez dijo ${l[0].cumple ? 'SÍ' : 'NO'}: ${l[0].prueba}\n  El otro dijo ${l[1].cumple ? 'SÍ' : 'NO'}: ${l[1].prueba}`; }).join('\n\n')}`;
    for (let vez = 1; vez <= 3; vez++) {
      const c = await preguntar(SISTEMA, pide, { modelo: juez, esfuerzo: 'high' });
      usd += c.usd;
      const j = sacarJson(c.texto);
      const dio = Object.fromEntries((j?.decisiones ?? []).map((x) => [String(x.clave), { cumple: x.cumple, prueba: x.prueba }]));
      if (dudas.every((x) => typeof dio[x.clave]?.cumple === 'boolean')) { fs.writeFileSync(queda, JSON.stringify(dio, null, 1)); listos++; break; }
      console.log('otra vez', s, g.id, d.dia, vez, (c.error || c.texto).slice(0, 160));
    }
  }
}));
console.log(listos, 'días desempatados, USD', usd.toFixed(2));
