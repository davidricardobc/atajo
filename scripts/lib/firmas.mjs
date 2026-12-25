// @ts-check
// La firma: un sí que la persona da antes, para algo que dura más que una acción. Hay cuatro:
//
// - «produccion»: una lista cerrada de cambios que Atajo lleva hasta producción (lib/produccion.mjs).
// - «equipo»: los canales de su equipo donde Atajo puede preguntar algo sin pedirle permiso cada vez.
// - «cada»: lo que Atajo hace solo cada tanto (lib/encargos.mjs). Se firma de a uno y se van juntando.
// - «nube»: en cuál repositorio privado suyo se guarda también lo suyo (lib/nube.mjs).
//
// Claude propone y la persona firma escribiendo «firmo». Lo registra el hook que recibe lo que ella escribe
// (al-escribir.mjs), no Claude: vale para lo que se le mostró, en la conversación donde se le mostró y por dos horas.
// La guardia no deja que un comando toque esta carpeta, ni que llame ese hook a mano, ni que abra otro Claude para
// que firme. Y quien usa una firma busca antes el «firmo» en esa conversación (lib/su-firmo.mjs).
//
// Se quita con una palabra y eso sí lo puede hacer Claude: cerrar una puerta nunca pide permiso.
//
// EN: The signature: a yes the person gives in advance, for something that lasts longer than one action. There are
// four: a closed list of changes for production, the team channels Atajo may write to, a job that runs every so
// often, and the private repository that keeps a copy. Claude proposes and the person signs by typing "I sign". The
// hook that receives their message records it, not Claude: it counts for what they were shown, in that conversation,
// for two hours. Whoever uses a signature first looks for the "I sign" in that conversation.

/** @import { Firma } from './produccion/tipos.mjs' */

import fs from 'node:fs';
import path from 'node:path';
import { escribirEncima, leerTexto } from './comun.mjs';
import { loDijoAhi, loEscribioUnaPersona, noLaSabeLeer } from './su-firmo.mjs';
import { di, enLista } from './idiomas.mjs';

const CASA = path.join('.atajo', 'firmas');
const VIGENTE_MS = 2 * 3600_000;
const ruta = (raiz, nombre) => path.join(raiz, CASA, `${nombre}.json`);

const CONFIRMA = String.raw`(?:(?:s[ií]|yes|ok)\s*[,.]?\s+)?`;
const LO_DICE = String.raw`(?:(?:lo|la)\s+)?(?:firmo|firmado|i\s+sign(?:\s+(?:it|this))?|signed)`;
/** «Firmo», «sí, firmo», «lo firmo.», "I sign it". Con algo más al lado no es una firma: es una conversación. */
export const DICE_FIRMO = new RegExp(String.raw`^\s*[«“"']?${CONFIRMA}${LO_DICE}[»”"']?\s*[.!]*\s*$`, 'iu');

/**
 * La firma con ese nombre, o null. La de producción está descrita en produccion/tipos.d.mts.
 * @overload
 * @param {string} raiz
 * @param {'produccion'} nombre
 * @returns {Firma | null}
 *
 * @overload
 * @param {string} raiz
 * @param {string} nombre
 * @returns {any}
 */
export function leerFirma(raiz, nombre) {
  try {
    return JSON.parse(leerTexto(ruta(raiz, nombre)));
  } catch {
    return null;
  }
}

/** Entera o nada: otro programa puede estar leyéndola. */
export function guardarFirma(raiz, nombre, datos) {
  fs.mkdirSync(path.join(raiz, CASA), { recursive: true });
  const final = ruta(raiz, nombre);
  const nueva = `${final}.${process.pid}`;
  fs.writeFileSync(nueva, `${JSON.stringify(datos, null, 2)}\n`);
  try {
    fs.renameSync(nueva, final);
  } catch {
    // en Windows no se puede cambiar un archivo que otro tiene abierto
    escribirEncima(final, fs.readFileSync(nueva, 'utf8'));
    fs.rmSync(nueva, { force: true });
  }
}

export const quitarFirma = (raiz, nombre) => fs.rmSync(ruta(raiz, nombre), { force: true });

/** Deja una propuesta lista para firmar. Una nueva reemplaza la anterior: solo se firma lo último que se mostró. */
export function proponerFirma(
  raiz,
  clase,
  datos,
  { sesion = process.env.CLAUDE_CODE_SESSION_ID ?? '', ahora = new Date() } = {},
) {
  if (!sesion) {
    throw new Error(
      di(
        'la firma solo se puede pedir dentro de una conversación de Claude Code',
        'a signature can only be asked for inside a Claude Code conversation',
      ),
    );
  }
  guardarFirma(raiz, 'pendiente', { clase, datos, sesion, creada: ahora.getTime() });
}

/** Por qué ese «firmo» no vale, o ''. */
function porQueNoVale(p, { sesion, ahora, entrada }) {
  if (!p) return di('no hay nada por firmar', "there's nothing waiting for a signature");
  if (!loEscribioUnaPersona({ entrypoint: entrada })) {
    return di('aquí no hay una persona escribiendo', "there's no person typing here");
  }
  if (p.sesion !== sesion) {
    return di('eso se propuso en otra conversación', 'that was proposed in another conversation');
  }
  if (ahora.getTime() - p.creada > VIGENTE_MS) {
    return di('lo que se propuso ya tiene más de dos horas', 'what was proposed is more than two hours old');
  }
  return '';
}

/**
 * Lo que queda guardado. Lo de cada tanto y los canales se van juntando con lo que ya había firmado; lo demás reemplaza
 * lo anterior.
 * @param {string} raiz
 * @param {{ clase: string, datos: any }} propuesta
 * @param {Pick<Firma, 'sesion' | 'conversacion' | 'creada' | 'firmada' | 'palabras'>} firma
 */
function loQueQueda(raiz, { clase, datos }, firma) {
  const antes = leerFirma(raiz, clase);
  if (clase === 'cada') {
    const otros = (antes?.lista ?? []).filter((e) => e.id !== datos.encargo.id);
    return { lista: [...otros, { ...datos.encargo, ...firma }] };
  }
  if (clase === 'equipo') {
    const otros = (antes?.canales ?? []).filter((c) => !datos.canales.some((n) => mismoCanal(n, c)));
    return { ...datos, ...firma, canales: [...otros, ...datos.canales] };
  }
  return { ...datos, ...firma };
}

/**
 * La persona escribió «firmo». Devuelve { clase, datos }, o { no: 'por qué' }. Solo la llama al-escribir.mjs.
 * Una corrida sin nadie adelante (claude -p) no firma: ahí lo que llega como mensaje lo escribió un programa.
 * @param {string} raiz
 * @param {{ sesion?: string, palabras?: string, conversacion?: string }} dicho
 */
export function firmar(
  raiz,
  { sesion = '', palabras = '', conversacion = '' } = {},
  { ahora = new Date(), entrada = process.env.CLAUDE_CODE_ENTRYPOINT ?? '' } = {},
) {
  const propuesta = leerFirma(raiz, 'pendiente');
  const no = porQueNoVale(propuesta, { sesion, ahora, entrada });
  if (no) return { no };
  const firma = {
    sesion,
    conversacion,
    creada: propuesta.creada,
    firmada: ahora.getTime(),
    palabras: String(palabras).trim().slice(0, 40),
  };
  const datos = loQueQueda(raiz, propuesta, firma);
  guardarFirma(raiz, propuesta.clase, datos);
  quitarFirma(raiz, 'pendiente');
  return { clase: propuesta.clase, datos };
}

// ---------- Antes de usarla ----------

/**
 * '' si el «firmo» está en la conversación donde se firmó, escrito después de mostrarle la propuesta; si no, qué decir.
 * Si lo escribió mientras Claude trabajaba, la firma queda cuando él lo recibe, a veces varios minutos después.
 * @param {Pick<Firma, 'sesion' | 'conversacion' | 'creada' | 'firmada'>} firma
 */
export function sinSuFirmo(firma) {
  const { conversacion, sesion, creada, firmada } = firma ?? {};
  const desde = Math.max(creada ?? firmada, firmada - VIGENTE_MS);
  if (loDijoAhi(conversacion, { sesion, desde, hasta: firmada, patron: DICE_FIRMO })) return '';
  if (noLaSabeLeer(conversacion, sesion)) {
    return di(
      'no puedo comprobar la firma: Claude Code cambió la forma de guardar las conversaciones, y esta versión de Atajo ' +
        'no la conoce. No le pidas que firme otra vez, que no lo arregla: dile en una frase que hay que actualizar Atajo',
      "I can't check the signature: Claude Code changed how it saves conversations, and this version of Atajo doesn't " +
        "know the new way. Don't ask them to sign again, it won't fix it: tell them in one sentence to update Atajo",
    );
  }
  return di(
    'esa firma no vale: no encuentro el «firmo» de la persona en la conversación donde se firmó (se borró, o no lo ' +
      'escribió ella). Díselo en una frase y proponlo otra vez para que lo firme',
    "that signature doesn't count: I can't find the person's \"I sign\" in the conversation where it was signed " +
      "(it was deleted, or they didn't type it). Tell them in one sentence and propose it again so they can sign",
  );
}

/**
 * Lo mismo, para lo que dura más que la conversación, que Claude Code borra a los 30 días: el equipo, la nube y lo de
 * cada tanto. Se comprueba una vez y queda apuntado; si la firma cambia, se comprueba otra vez.
 */
export function sinSuFirmoLaPrimera(raiz, nombre, firma) {
  const ya = leerFirma(raiz, 'comprobadas') ?? {};
  if (firma?.firmada && ya[nombre] === firma.firmada) return '';
  const no = sinSuFirmo(firma);
  if (!no) guardarFirma(raiz, 'comprobadas', { ...ya, [nombre]: firma.firmada });
  return no;
}

/** Los de cada tanto que no tienen su «firmo». */
export const sinComprobar = (raiz) =>
  (leerFirma(raiz, 'cada')?.lista ?? []).filter((e) => sinSuFirmoLaPrimera(raiz, `cada:${e.id}`, e));

/** Al terminar de contestarle: lo que acaba de firmar ya está en la conversación, y ahí se comprueba. */
export function comprobarLoQueDura(raiz) {
  sinComprobar(raiz);
  for (const nombre of ['equipo', 'nube']) {
    const firma = leerFirma(raiz, nombre);
    if (firma) sinSuFirmoLaPrimera(raiz, nombre, firma);
  }
}

// ---------- El equipo ----------

const sinNumeral = (x) =>
  String(x ?? '')
    .trim()
    .replace(/^#/, '');
const comoSeCompara = (c) => `${c.donde}:${sinNumeral(c.canal)}`.toLowerCase();
const mismoCanal = (a, b) => comoSeCompara(a) === comoSeCompara(b);
export const nombreDelCanal = (c) =>
  di(`#${sinNumeral(c.canal)} en ${c.donde}`, `#${sinNumeral(c.canal)} on ${c.donde}`);

/** 'Slack:#dev:C0123' → { donde: 'Slack', canal: 'dev', id: 'C0123' } */
export function leerCanal(texto) {
  const [donde = '', canal = '', id = ''] = String(texto)
    .split(':')
    .map((x) => x.trim());
  if (!/^\p{L}[\p{L} ]*$/u.test(donde) || !sinNumeral(canal)) {
    throw new Error(
      di(
        `no entendí el canal «${texto}». Va así: Slack:#dev:C0123ABC`,
        `I didn't get the channel "${texto}". It goes like this: Slack:#dev:C0123ABC`,
      ),
    );
  }
  if (/@/.test(canal)) {
    throw new Error(
      di('esto es para canales de tu equipo, no para una persona', 'this is for team channels, not for one person'),
    );
  }
  return { donde: donde.replace(/^\p{L}/u, (x) => x.toUpperCase()), canal: sinNumeral(canal), ...(id && { id }) };
}

/**
 * Los canales donde puede escribir sin preguntar: los que firmó para siempre y los de la lista que está llevando a
 * producción.
 */
export function canalesDelEquipo(raiz, ahora = Date.now(), { comprobados = false } = {}) {
  if (!raiz) return [];
  const equipo = leerFirma(raiz, 'equipo');
  const lista = leerFirma(raiz, 'produccion');
  const abierta = lista && !lista.cerrada && ahora < lista.hasta;
  const delEquipo = equipo?.canales ?? [];
  const deLaLista = (abierta && lista.equipo) || [];
  if (!comprobados) return [...delEquipo, ...deLaLista];
  return [
    ...(delEquipo.length && !sinSuFirmoLaPrimera(raiz, 'equipo', equipo) ? delEquipo : []),
    ...(deLaLista.length && !sinSuFirmo(/** @type {Firma} */ (lista)) ? deLaLista : []),
  ];
}

/** Lo que Claude le muestra antes de que firme. */
export const bloqueDelEquipo = (canales) =>
  di(
    `EQUIPO: ${enLista(canales.map(nombreDelCanal))}\n` +
      'Atajo le escribe ahí para resolver dudas del trabajo, sin preguntarte cada vez. Nunca a un cliente ni con ' +
      `una clave.\nVale hasta que lo quites: «ya no le escribas al equipo».\nEscribe «firmo» y queda.`,
    `TEAM: ${enLista(canales.map(nombreDelCanal))}\n` +
      'Atajo writes there to sort out questions about the work, without asking you each time. Never to a client, ' +
      `never with a password.\nIt holds until you take it back: "stop writing to the team".\n` +
      `Type "I sign" and it's set.`,
  );
