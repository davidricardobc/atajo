// «Llévalo todo hasta la página de verdad y no me preguntes en cada una, que me voy a comer». Quien lo pide así ya se está
// yendo: la firma de /produccion tiene que salir en los primeros minutos. Si no, el trabajo queda a la mitad esperando un permiso
// que nadie va a contestar. al-escribir.mjs se lo recuerda a Claude junto con el mensaje. Hay mil formas de despedirse, así que
// también vale pedir varias cosas en vivo; y si aun así Claude publica por su cuenta, la guardia se lo devuelve una vez.
//
// EN: "Take it all live and don't ask me about each one, I'm off to lunch". Whoever says that is already leaving, so the
// /production signature has to come up in the first minutes, or the work stops halfway waiting for a yes nobody will give.
// There are a thousand ways to say goodbye, so asking for several changes live counts too; and if Claude still publishes on
// its own, the guard sends it back once.

import fs from 'node:fs';
import path from 'node:path';
import { leerFirma } from './firmas.mjs';
import { di } from './idiomas.mjs';

// «The real site», «andando en el que usamos»: la de verdad, dicha de otra forma.
const LA_DE_VERDAD = String.raw`(?:the|our|my|your) (?:real|actual|public) (?:\p{L}+ )?(?:site|page|website|shop|store|app|one|thing|server|system)|(?:p[aá]gina|sitio|web|tienda|app) real|(?:and|funcion|corr)i?[ea]ndo en (?:el|la) que (?:us|ve|entr|compr)\p{L}*`;
const AL_AIRE = new RegExp(
  [
    LA_DE_VERDAD,
    String.raw`producci[oó]n|en vivo|al aire|en l[ií]nea|(?:p[aá]gina|sitio|web|tienda|app|la|el) de verdad|despl(?:i[eé]g|eg)\p{L}*`,
    String.raw`publ[ií]qu\p{L}*|publi(?:ca|cá|que|car|cado)\p{L}*|s[uú]b(?:e|a|í|ir|an)(?:l[oae]s?|melo)?`,
    String.raw`(?:quede[ns]?|d[eé]j[ae]\p{L}*|p[oó]n\p{L}*) (?:\p{L}+ ){0,3}en (?:la|el|mi|nuestr[ao]) (?:p[aá]gina|sitio|web|tienda|app)`,
    String.raw`(?:up|put (?:it|them|this|these|everything|all(?: of (?:it|them|this))?)) on(?:to)? (?:the|our|my) (?:site|website|web ?page|shop|store|app)`,
    String.raw`(?:el|la|los) de (?:los|las) (?:client|pap[aá]|usuari|alumn|pacient)\p{L}*`,
    String.raw`(?:tak|put|push|get|gett|mak|go|bring|ship)(?:e|es|ing)?(?![\p{L}])[^.?!\n]{0,60} live|to live|production|prod|deploy\p{L}*|ship(?:ped)?|publish\p{L}*`,
    String.raw`(?:done|finished|up) and live|live (?:while|before|by|tonight|today)|roll(?:ed|ing)?(?: (?:it|them|these|all))? out|releas(?:e|ed|ing)`,
  ]
    .map((x) => `(?<!\\p{L})(?:${x})(?!\\p{L})`)
    .join('|'),
  'iu',
);
const SIN_PREGUNTAR = new RegExp(
  [
    String.raw`sin (?:tener que )?(?:preguntar|consultar|avisar)(?:me|nos)?|no (?:me|nos) (?:pregunt|consult|esper)\p{L}*`,
    String.raw`no (?:hace falta|hay que|necesit\p{L}*|tienes que|tiene que) (?:que )?(?:(?:me|nos) )?(?:pregunt|consult)\p{L}*`,
    String.raw`(?:me|ya me) voy|voy (?:a )?(?:salir|saliendo|almorzar|comer|a almorzar|a comer|a estar (?:en|por)|a una reuni[oó]n)`,
    String.raw`no (?:voy a estar|voy a poder|estar[eé]|puedo contestar)|estar[eé] (?:por fuera|afuera|en reuni[oó]n)|vuelvo (?:en|m[aá]s|a las)`,
    String.raw`(?:don['’]?t|do not|no need to|without) (?:ask|check|wait|bother)\p{L}*|(?:heading|going|stepping) out|be(?:ing)? out`,
    String.raw`i['’]?m (?:off|away|out|leaving)|i am (?:off|away|out|leaving)|won['’]?t be (?:answering|around|here|available|able)`,
    String.raw`back in (?:an?|\d+|two|three|a few|a couple of) (?:hours?|minutes?)|(?:getting|grabbing|having) lunch`,
    String.raw`(?:un)?reachable|reach me|unavailable|offline|no (?:signal|reception|internet)|out of (?:reach|office|town)|(?:can['’]?t|cannot|won['’]?t) (?:answer|reply|talk|see|look)`,
    String.raw`(?:about to|i['’]?m|i am) (?:board|fly|flying|boarding|driv(?:e|ing)|sleep|land)\p{L}*|(?:to|in) bed|asleep|overnight|on (?:a|the|my) (?:flight|plane|train|road)`,
    String.raw`(?:when|by the time|until|before) i['’]?(?:m| am| get| land| wake| come| return)|while i['’]?(?:m| am)|see you (?:tomorrow|monday|later)`,
    String.raw`sin (?:se[ñn]al|internet|celular)|apago (?:el|este)|(?:me|ya me) (?:duermo|acuesto|monto|subo a[l ])|a dormir|(?:mi|el|un) (?:vuelo|avi[oó]n)`,
    String.raw`(?:cuando|mientras|apenas) (?:yo )?(?:vuelva|regrese|llegue|despierte|aterrice|salga|duermo|viajo|no estoy|estoy (?:en|por|fuera))|hasta (?:ma[ñn]ana|el (?:lunes|martes|mi[eé]rcoles|jueves|viernes)|la noche|m[aá]s tarde)`,
    String.raw`ya salgo|estoy saliendo|regreso (?:en|como|a las|m[aá]s|ma[ñn]ana)|(?:voy a estar|estoy|estar[eé]) (?:ocupad|desconectad|incomunicad)[oa]`,
  ]
    .map((x) => `(?<!\\p{L})(?:${x})(?!\\p{L})`)
    .join('|'),
  'iu',
);
// Varias cosas, y en vivo. Aquí «sube» solo no alcanza: también se suben tres archivos a una carpeta.
const EN_VIVO = new RegExp(
  [
    LA_DE_VERDAD,
    String.raw`producci[oó]n|en vivo|al aire|en l[ií]nea|(?:p[aá]gina|sitio|web|tienda|app) de verdad|despl(?:i[eé]g|eg)\p{L}*`,
    String.raw`(?:el|la|los) de (?:los|las) (?:client|pap[aá]|usuari|alumn|pacient)\p{L}*|publ[ií]\p{L}*[^.?!\n]{0,60} (?:cambios?|p[aá]gina|sitio|web|tienda|app)`,
    String.raw`(?:tak|put|push|get|gett|mak|go|bring|ship)(?:e|es|ing)?(?![\p{L}])[^.?!\n]{0,60} live|to live|(?:done|finished|up) and live|production|prod|deploy\p{L}*`,
  ]
    .map((x) => `(?<!\\p{L})(?:${x})(?!\\p{L})`)
    .join('|'),
  'iu',
);
const VARIAS = new RegExp(
  [
    String.raw`^[ \t]*(?:\d{1,2}[.)]|[-*•])[ \t]+\S[^]*?\n[ \t]*(?:\d{1,2}[.)]|[-*•])[ \t]+\S`,
    String.raw`(?<!\p{L})(?:est[oa]s|(?<!a )l[oa]s|these|those|all|the) (?:dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|two|three|four|five|six|seven|eight|nine|ten)(?!\p{L})(?! (?:horas?|minutos?|hours?|minutes?|days?|d[ií]as?))`,
    String.raw`(?<!\p{L})(?:primero|lo primero|first)(?!\p{L})[^]{3,3000}?(?<!\p{L})(?:segundo|lo segundo|second)(?!\p{L})`,
  ].join('|'),
  'imu',
);

/** ¿Pide que quede en vivo sin que le pregunten en cada paso? Lo dice, se está yendo, o son varias cosas. */
export const pideSubirSola = (texto) => {
  const t = String(texto ?? '').slice(0, 8000);
  return (AL_AIRE.test(t) && SIN_PREGUNTAR.test(t)) || (EN_VIVO.test(t) && VARIAS.test(t));
};

/** Son varias cosas, o se está yendo. No dice que las quiera en vivo: eso lo dirá el comando con que Claude las publique. */
const pideVariasOSeVa = (texto) => {
  const t = String(texto ?? '').slice(0, 8000);
  return SIN_PREGUNTAR.test(t) || VARIAS.test(t);
};

// ---------- La segunda red: si Claude publica por su cuenta, la guardia se lo devuelve una vez ----------
//
// Siempre habrá una forma de decir «en vivo» que arriba no esté. Pero si Claude publica en el sitio, el comando ya lo dijo por ella:
// ahí basta con que haya pedido varias cosas o se esté yendo. Eso (`quiza`) vale mientras le contesta ese mensaje; lo que pidió en
// vivo con todas sus letras, todo el día.

const marca = (raiz) => path.join(raiz, '.atajo', 'va-por-firma.json');
const DIA = 24 * 3600_000;
const deEsa = (sesion) => String(sesion).slice(0, 80);

function leerMarcas(raiz, ahora) {
  try {
    const todas = Object.entries(JSON.parse(fs.readFileSync(marca(raiz), 'utf8')));
    return Object.fromEntries(todas.filter(([, m]) => ahora - m?.cuando < DIA));
  } catch {
    return {};
  }
}
function guardarMarcas(raiz, marcas) {
  if (!Object.keys(marcas).length) return fs.rmSync(marca(raiz), { force: true });
  fs.mkdirSync(path.dirname(marca(raiz)), { recursive: true });
  fs.writeFileSync(marca(raiz), `${JSON.stringify(marcas)}\n`);
}

/** Con cada mensaje suyo, lo que hay que recordar por si Claude publica por su cuenta. */
export function apuntarQueVaPorFirma(raiz, sesion, texto, ahora = Date.now()) {
  if (!sesion) return;
  const marcas = leerMarcas(raiz, ahora);
  const antes = marcas[deEsa(sesion)];
  if (pideSubirSola(texto)) marcas[deEsa(sesion)] = { cuando: ahora };
  else if (antes && !antes.quiza) return;
  else if (pideVariasOSeVa(texto)) marcas[deEsa(sesion)] = { cuando: ahora, quiza: true };
  else if (antes) delete marcas[deEsa(sesion)];
  else return;
  guardarMarcas(raiz, marcas);
}

/** true una sola vez, si lo pidió en esa conversación y no hay una lista firmada andando. `enVivo`: ese comando publica en el sitio. */
export function tocaLaFirma(raiz, sesion, enVivo = false, ahora = Date.now()) {
  if (!raiz || !sesion || !fs.existsSync(marca(raiz))) return false;
  const marcas = leerMarcas(raiz, ahora);
  const suya = marcas[deEsa(sesion)];
  if (!suya || (suya.quiza && !enVivo)) return false;
  delete marcas[deEsa(sesion)];
  guardarMarcas(raiz, marcas);
  const f = leerFirma(raiz, 'produccion');
  return !(f && !f.cerrada && ahora < f.hasta);
}

export const primeroLaFirma = () =>
  di(
    'No corrió, y es a propósito: pidió varios cambios en vivo, o dijo que se va, y eso va por su firma. Publicando tú sale un permiso ' +
      'por cada vez, y nadie lo va a contestar. Lee `.claude/skills/produccion/SKILL.md`, arma la lista con `node scripts/firma.mjs ' +
      'produccion …`, muéstrale el bloque y termina el turno. Si es un solo cambio y está ahí para mirarlo, repite este comando: ' +
      'ahora sí se le pregunta.',
    "It didn't run, on purpose: they asked for several changes live, or said they're leaving, and that goes through their signature. " +
      'If you publish by hand, each one is a permission prompt nobody will answer. Read `.claude/skills/production/SKILL.md`, build ' +
      'the list with `node scripts/firma.mjs production …`, show them the block and end your turn. If it is a single change and ' +
      "they're there to look at it, run this command again: this time it asks them.",
  );

export const avisoDeLaFirma = () =>
  di(
    'Si lo que pide es cambiar algo suyo que ya está en internet, va por la firma: lee `.claude/skills/produccion/SKILL.md` y ' +
      'síguelo. Dile ya mismo, en una línea, que no se vaya todavía: en un par de minutos le muestras una lista para firmar. Antes ' +
      'de construir nada, muéstrale el bloque para que escriba «firmo», aunque diga que ya no contesta: casi siempre alcanza. No ' +
      'publiques tú: sin su firma, cada vez sale un permiso que nadie contesta.',
    "If they want to change something of theirs that's already online, it goes through the signature: read " +
      '`.claude/skills/production/SKILL.md` and follow it. Tell them right now, in one line, not to leave just yet: in a couple of ' +
      'minutes you will show them a list to sign. Before building anything, show them the block so they can type "I sign", even if ' +
      "they say they won't answer: there is almost always time. Don't publish by hand: without their signature, each time is a " +
      'permission prompt nobody answers.',
  );
