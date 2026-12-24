// Dónde está cada cosa en este computador. Se cambia con un donde.local.json al lado, { "base": "…", "gente": "…", "kit": "…" }, o con
// las variables SEMANA_BASE (lo que queda de cada corrida), SEMANA_GENTE (las personas y sus archivos) y KIT (la carpeta de Atajo, con su git).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
let mio = {};
try { mio = JSON.parse(fs.readFileSync(path.join(aqui, 'donde.local.json'), 'utf8')); } catch { /* las de siempre */ }
const una = (variable, clave, siempre) => (process.env[variable] || mio[clave] || path.join(aqui, '..', siempre)).replace(/\\/g, '/');
export const BASE = una('SEMANA_BASE', 'base', 'semana');
export const GENTE_EN = una('SEMANA_GENTE', 'gente', 'gente');
export const KIT = una('KIT', 'kit', 'atajo');
