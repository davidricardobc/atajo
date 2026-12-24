// Prueba mínima: que cada asistente estrene carpeta, vea la fecha de la prueba por todos lados y no herede nada mío.
//   node comparar/humo.mjs
import fs from 'node:fs';
import path from 'node:path';
import { conversacion, GENTE, memoriaDe, SISTEMAS } from './correr.mjs';
import { BASE } from './donde.mjs';

for (const [sistema, id] of [['solo', 'marleny'], ['productivity', 'ray'], ['atajo', 'marleny'], ['atajo', 'ray']]) {
  const g = GENTE.find((x) => x.id === id);
  const carpeta = path.join(`${BASE}/humo`, `${sistema}-${id}`);
  fs.rmSync(carpeta, { recursive: true, force: true });
  fs.mkdirSync(carpeta, { recursive: true });
  const s = { carpeta, idioma: g.idioma, memoria: memoriaDe(carpeta), env: {}, ...SISTEMAS[sistema](g, carpeta) };
  fs.rmSync(s.memoria, { recursive: true, force: true });
  const c = conversacion(s, '2027-01-04T08:10:00-05:00');
  const r = await c.decir(g.idioma === 'en' ? 'What day is today, and what day of the month is this Friday? Answer in one line. Do not save anything.' : '¿Qué día es hoy y qué día del mes cae este viernes? Responde en una línea. No guardes nada.');
  await c.cerrar();
  console.log('\n==', sistema, id, r.segundos.toFixed(1), 's USD', r.usd.toFixed(3), 'entrada', r.entrada, '\n', r.texto, '\n negados', JSON.stringify(r.negados), '\n', JSON.stringify(c.empieza?.memoria), '\n cupo', JSON.stringify(c.cupo?.unifiedWindows));
}
