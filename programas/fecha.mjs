// Los programas de Node creen que es la fecha de la prueba (NODE_OPTIONS=--import=…/fecha.mjs), igual que Claude Code con
// CLAUDE_CODE_OVERRIDE_DATE. Es la misma para los tres asistentes. El reloj arranca en FECHA_FIJA y camina.
//   FECHA_FIJA         2027-01-04T08:10:00-05:00
//   FECHA_ARRANQUE     milisegundos reales en que empezó la conversación
//   ZONA_PERSONA       Africa/Nairobi: en qué país está su computador. La hora no cambia: a todos les dan las 8:10
// Lo que se escribe durante la conversación también dice esa fecha; al terminar el día, correr.mjs se la pone de verdad.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const base = Date.parse(process.env.FECHA_FIJA ?? '');
if (base) {
  const Real = Date;
  const arranque = Number(process.env.FECHA_ARRANQUE) || Real.now();
  const corre = base - arranque;
  const ahora = () => Real.now() + corre;
  globalThis.Date = class extends Real {
    constructor(...a) { if (a.length) super(...a); else super(ahora()); }

    static now() { return ahora(); }
  };
  const mover = (s) => {
    if (!s || typeof s.mtimeMs !== 'number') return s;
    for (const k of ['atime', 'mtime', 'ctime', 'birthtime']) {
      const ms = s[`${k}Ms`];
      if (ms >= arranque - 2000 && ms <= Real.now() + 5000) { s[`${k}Ms`] = ms + corre; s[k] = new Real(ms + corre); }
    }
    return s;
  };
  for (const que of ['statSync', 'lstatSync', 'fstatSync']) { const de = fs[que]; fs[que] = (...a) => mover(de(...a)); }
  for (const que of ['stat', 'lstat']) { const de = fs.promises[que]; fs.promises[que] = async (...a) => mover(await de(...a)); }
  syncBuiltinESMExports();
}

const zona = process.env.ZONA_PERSONA;
if (zona) {
  const de = Intl.DateTimeFormat.prototype.resolvedOptions;
  const aqui = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  Intl.DateTimeFormat.prototype.resolvedOptions = function resolvedOptions() { const o = de.call(this); return o.timeZone === aqui ? { ...o, timeZone: zona } : o; };
}
