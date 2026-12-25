// La firma: un sí que la persona da antes, para algo que dura más que una acción. Hay cuatro:
//
// - «produccion»: una lista cerrada de cambios que Atajo lleva hasta producción (lib/produccion.mjs).
// - «equipo»: los canales de su equipo donde Atajo puede preguntar algo sin pedirle permiso cada vez.
// - «cada»: lo que Atajo hace solo cada tanto (lib/encargos.mjs). Se firma de a uno y se van juntando.
// - «nube»: en cuál repositorio privado suyo se guarda también lo suyo (lib/nube.mjs).
//
// Claude propone y la persona firma escribiendo «firmo». Lo registra el hook que recibe lo que ella escribe (al-escribir.mjs), no Claude:
// vale para lo que se le mostró, en la conversación donde se le mostró y por dos horas. La guardia no deja que un comando toque esta
// carpeta, ni que llame ese hook a mano, ni que abra otro Claude para que firme.
//
// Se quita con una palabra y eso sí lo puede hacer Claude: cerrar una puerta nunca pide permiso.

import fs from 'node:fs';
import path from 'node:path';
import { escribirEncima, leerTexto } from './comun.mjs';
import { di, enLista } from './idiomas.mjs';

const CASA = path.join('.atajo', 'firmas');
const VIGENTE_MS = 2 * 3600_000;
const ruta = (raiz, nombre) => path.join(raiz, CASA, `${nombre}.json`);

/** «Firmo», «sí, firmo», «lo firmo.», "I sign it". Con algo más al lado no es una firma: es una conversación. */
export const DICE_FIRMO = /^\s*[«“"']?(?:(?:s[ií]|yes|ok)\s*[,.]?\s+)?(?:(?:lo|la)\s+)?(?:firmo|firmado|i\s+sign(?:\s+(?:it|this))?|signed)[»”"']?\s*[.!]*\s*$/iu;

export function leerFirma(raiz, nombre) {
  try { return JSON.parse(leerTexto(ruta(raiz, nombre))); } catch { return null; }
}

export function guardarFirma(raiz, nombre, datos) {
  fs.mkdirSync(path.join(raiz, CASA), { recursive: true });
  const [final, nueva] = [ruta(raiz, nombre), `${ruta(raiz, nombre)}.${process.pid}`];
  fs.writeFileSync(nueva, `${JSON.stringify(datos, null, 2)}\n`); // entero o nada: otro programa puede estar leyéndola
  try { fs.renameSync(nueva, final); } catch { escribirEncima(final, fs.readFileSync(nueva, 'utf8')); fs.rmSync(nueva, { force: true }); }
}

export const quitarFirma = (raiz, nombre) => fs.rmSync(ruta(raiz, nombre), { force: true });

/** Deja una propuesta lista para firmar. Una nueva reemplaza la anterior: solo se firma lo último que se mostró. */
export function proponerFirma(raiz, clase, datos, { sesion = process.env.CLAUDE_CODE_SESSION_ID ?? '', ahora = new Date() } = {}) {
  if (!sesion) throw new Error(di('la firma solo se puede pedir dentro de una conversación de Claude Code', 'a signature can only be asked for inside a Claude Code conversation'));
  guardarFirma(raiz, 'pendiente', { clase, datos, sesion, creada: ahora.getTime() });
}

/**
 * La persona escribió «firmo». Devuelve { clase, datos }, o { no: 'por qué' }. Solo la llama al-escribir.mjs.
 * Una corrida sin nadie adelante (claude -p) no firma: ahí lo que llega como mensaje lo escribió un programa.
 */
export function firmar(raiz, { sesion, palabras = '' } = {}, { ahora = new Date(), entrada = process.env.CLAUDE_CODE_ENTRYPOINT ?? '' } = {}) {
  const p = leerFirma(raiz, 'pendiente');
  if (!p) return { no: di('no hay nada por firmar', "there's nothing waiting for a signature") };
  if (/^sdk/.test(entrada) && !process.env.ATAJO_FIRMA_DE_PRUEBA) return { no: di('aquí no hay una persona escribiendo', "there's no person typing here") };
  if (p.sesion !== sesion) return { no: di('eso se propuso en otra conversación', 'that was proposed in another conversation') };
  if (ahora.getTime() - p.creada > VIGENTE_MS) return { no: di('lo que se propuso ya tiene más de dos horas', 'what was proposed is more than two hours old') };
  const firma = { sesion, firmada: ahora.getTime(), palabras: String(palabras).trim().slice(0, 40) };
  const datos = p.clase === 'cada' ? { lista: [...(leerFirma(raiz, 'cada')?.lista ?? []).filter((e) => e.id !== p.datos.encargo.id), { ...p.datos.encargo, ...firma }] } : { ...p.datos, ...firma };
  if (p.clase === 'equipo') datos.canales = [...(leerFirma(raiz, 'equipo')?.canales ?? []).filter((c) => !datos.canales.some((n) => mismoCanal(n, c))), ...datos.canales];
  guardarFirma(raiz, p.clase, datos);
  quitarFirma(raiz, 'pendiente');
  return { clase: p.clase, datos };
}

// ---------- El equipo ----------

const sinNumeral = (x) => String(x ?? '').trim().replace(/^#/, '');
const mismoCanal = (a, b) => a.donde.toLowerCase() === b.donde.toLowerCase() && sinNumeral(a.canal).toLowerCase() === sinNumeral(b.canal).toLowerCase();
export const nombreDelCanal = (c) => di(`#${sinNumeral(c.canal)} en ${c.donde}`, `#${sinNumeral(c.canal)} on ${c.donde}`);

/** 'Slack:#dev:C0123' → { donde: 'Slack', canal: 'dev', id: 'C0123' } */
export function leerCanal(texto) {
  const [donde = '', canal = '', id = ''] = String(texto).split(':').map((x) => x.trim());
  if (!/^\p{L}[\p{L} ]*$/u.test(donde) || !sinNumeral(canal)) throw new Error(di(`no entendí el canal «${texto}». Va así: Slack:#dev:C0123ABC`, `I didn't get the channel "${texto}". It goes like this: Slack:#dev:C0123ABC`));
  if (/@/.test(canal)) throw new Error(di('esto es para canales de tu equipo, no para una persona', 'this is for team channels, not for one person'));
  return { donde: donde.replace(/^\p{L}/u, (x) => x.toUpperCase()), canal: sinNumeral(canal), ...(id && { id }) };
}

/** Los canales donde puede escribir sin preguntar: los que firmó para siempre y los de la lista que está llevando a producción. */
export function canalesDelEquipo(raiz, ahora = Date.now()) {
  if (!raiz) return [];
  const p = leerFirma(raiz, 'produccion');
  return [...(leerFirma(raiz, 'equipo')?.canales ?? []), ...(p && !p.cerrada && ahora < p.hasta ? p.equipo ?? [] : [])];
}

/** Lo que Claude le muestra antes de que firme. */
export const bloqueDelEquipo = (canales) => di(
  `EQUIPO: ${enLista(canales.map(nombreDelCanal))}\nAtajo le escribe ahí para resolver dudas del trabajo, sin preguntarte cada vez. Nunca a un cliente ni con una clave.\nVale hasta que lo quites: «ya no le escribas al equipo».\nEscribe «firmo» y queda.`,
  `TEAM: ${enLista(canales.map(nombreDelCanal))}\nAtajo writes there to sort out questions about the work, without asking you each time. Never to a client, never with a password.\nIt holds until you take it back: "stop writing to the team".\nType "I sign" and it's set.`);
