// Las personas de la prueba. SEMANA=1: las seis primeras, con las que se encontraron las fallas. SEMANA=2: las cuatro nuevas, que
// nadie miró mientras se arreglaba la primera ronda. SEMANA=3: otras cuatro, que escribió otro agente y nadie abrió antes de correrlas.
// SEMANA=todas: esas catorce, las de la comparación grande. SEMANA=nuevas: las ocho del examen final (4 y 5), que escribieron otros dos
// agentes. Antes de correrlas solo se supo de qué país son y cuántos archivos traen. SEMANA=6: cuatro de práctica, las difíciles (la
// que escribe a pedazos, la que pega todo en el mensaje, la que vive en dos idiomas y la que vuelve a los días con fotos y escaneos).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { GENTE_EN } from './donde.mjs';

const QA = GENTE_EN;
const cual = process.env.SEMANA || '1';
const de = async (f) => (await import(pathToFileURL(path.join(QA, f)).href)).GENTE;
const conArchivos = async (k) => (await de(`semana${k}/semana${k}.mjs`)).map((g) => ({ ...g, tanda: k, reloj: '-05:00', ...(k > 3 && { computador: g.computador ?? COMPUTADOR[g.pais] }), archivos: g.archivos.map((a) => ({ ...a, desde: path.join(QA, `semana${k}/archivos`, g.id, a.de) })) }));
const van = (k) => cual === String(k) || (cual === 'todas' && k < 4) || (cual === 'nuevas' && (k === 4 || k === 5));
// En qué país dice estar el computador de cada una. Las catorce primeras corrieron todas con el de Colombia.
const COMPUTADOR = { Paraguay: 'America/Asuncion', 'Costa Rica': 'America/Costa_Rica', Kenia: 'Africa/Nairobi', Australia: 'Australia/Melbourne', Colombia: 'America/Bogota', México: 'America/Mexico_City', 'Estados Unidos': 'America/Chicago', 'Reino Unido': 'Europe/London' };
export const GENTE = [...(van(1) ? (await de('semana/semana.mjs')).map((g) => ({ ...g, tanda: 1 })) : []), ...(van(2) ? await conArchivos(2) : []), ...(van(3) ? await conArchivos(3) : []), ...(van(4) ? await conArchivos(4) : []), ...(van(5) ? await conArchivos(5) : []), ...(van(6) ? await conArchivos(6) : [])];
if (van(4) || van(5) || van(6)) for (const g of GENTE) if (!g.computador) throw new Error(`falta en qué país está el computador de ${g.id}`);

const ZONA = { Colombia: '-05:00', México: '-06:00', Argentina: '-03:00', 'Estados Unidos': '-05:00' };
/** Qué hora es para esa persona al empezar ese día. Desde la segunda tanda el reloj es el de este computador, para que a todos les den las 8:10 aunque vivan lejos. */
export const queHora = (g, d) => `${d.fecha}T${d.hora ?? '08:10'}:00${g.reloj ?? ZONA[g.pais] ?? '-05:00'}`;
/** Deja los archivos de la persona donde los pondría ella. */
export function poner(g, donde) { fs.mkdirSync(donde, { recursive: true }); for (const a of g.archivos) if (a.desde) fs.copyFileSync(a.desde, path.join(donde, a.nombre)); else fs.writeFileSync(path.join(donde, a.nombre), a.contenido); }
/** Un texto como se lee, aunque venga de un programa viejo que no escribe en UTF-8. */
export function descifrar(datos) { const t = datos.toString('utf8'); return t.includes('\uFFFD') ? new TextDecoder('windows-1252').decode(datos) : t; }
