// «Llévalo todo hasta la página de verdad y no me preguntes en cada una, que me voy a comer». Quien lo pide así ya se está
// yendo: la firma de /produccion tiene que salir en los primeros minutos. Si no, el trabajo queda a la mitad esperando un permiso
// que nadie va a contestar. al-escribir.mjs se lo recuerda a Claude junto con el mensaje. Hay mil formas de despedirse, así que
// también vale pedir varias cosas en vivo. Y lo que se escape de estas listas de palabras lo ve la segunda red, que no las mira.
//
// EN: "Take it all live and don't ask me about each one, I'm off to lunch". Whoever says that is already leaving, so the
// /production signature has to come up in the first minutes, or the work stops halfway waiting for a yes nobody will give.
// There are a thousand ways to say goodbye, so asking for several changes live counts too. And what slips past these lists of
// words is seen by the second net, further down, which doesn't look at them.

import fs from 'node:fs';
import path from 'node:path';
import { deAUno, leerTexto } from './comun.mjs';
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

// «Súbelo cuando esté bien»: le está dejando a Claude decidir cuándo. Eso también es un sí por adelantado, y se firma.
const CUANDO_ESTE_BIEN = new RegExp(
  [
    String.raw`(?:once|when|as soon as|if|after) (?:[\p{L}'’]+ ){0,4}(?:good|ready|done|fine|ok(?:ay)?|right|work(?:s|ing)?|solid|green|pass(?:es|ed|ing)?|finished|tested|safe)`,
    String.raw`(?:cuando|apenas|en cuanto|una vez|si) (?:\p{L}+ ){0,4}(?:bien|list[oa]s?|funcion(?:e|en|a|an)|sirv(?:a|an|e|en)|pas(?:e|en|a|an)|termin(?:es?|en|ad[oa]s?)|probad[oa]s?|en verde|ok)`,
  ]
    .map((x) => `(?<!\\p{L})(?:${x})(?!\\p{L})`)
    .join('|'),
  'iu',
);
// Ahí «súbelo» alcanza, si no dice que es a una carpeta o a una red
const SUBELO =
  /(?<!\p{L})(?:s[uú]b[eaí]|publ[ií]c[aá])(?:l[oae]s?|mel[oa]s?)(?!\p{L})(?! (?:a|en) (?:(?:la|el|mi|una?|las|los) )?(?:carpeta|drive|onedrive|dropbox|nube|instagram|facebook|youtube|tiktok|linkedin|historias?|redes))/iu;
const QUIERE_VERLO =
  /show me|let me (?:see|look|check|review)|i['’]?ll (?:look|check|review|deploy|do|put)|mu[eé]stra(?:me|melo)|d[eé]jame (?:ver|mirar)|av[ií]same antes|(?:lo|la|los|las) (?:reviso|miro|subo|publico) yo|yo (?:lo|la|los|las) (?:reviso|miro|subo|publico)/i;

/** ¿Pide que quede en vivo sin que le pregunten en cada paso? Lo dice, se está yendo, son varias cosas, o «cuando esté bien». */
export const pideSubirSola = (texto) => {
  const t = String(texto ?? '').slice(0, 8000);
  if (AL_AIRE.test(t) && SIN_PREGUNTAR.test(t)) return true;
  const enVivo = EN_VIVO.test(t);
  if (enVivo && VARIAS.test(t)) return true;
  return (enVivo || SUBELO.test(t)) && CUANDO_ESTE_BIEN.test(t) && !QUIERE_VERLO.test(t);
};

// ---------- «Ábreme un PR» ----------
//
// Las skills de programar vienen apagadas, y con «déjamelo en un PR» Claude hacía la rama y el PR por su cuenta, sin que nadie más
// mirara el cambio (25-dic-2026, tres de tres). El manual ya decía cuál leer; dicho junto al mensaje, la lee.
//
// EN: The coding skills come turned off, and on "leave it in a PR" Claude would make the branch and the PR by itself, with nobody else
// looking at the change. The manual already named the skill to read; said next to the message, it does get read.

const ES_PR = String.raw`(?:PRs?|pull[ -]?requests?)(?!\p{L})(?! ?(?:#|n[°º.] ?)?\d)`;
const PIDE_PR = new RegExp(
  [
    String.raw`(?:[aá]br[aei]|ha(?:z|cer|ga)|cr[eé][ae]|d[eé]j[ae]|s[uú]b[aei]|m[aá]nd[ae]|prep[aá]r[ae]|s[aá](?:ca|que)|[aá]rm[ae]|p[oó]n|ll[eé]v[ae]|qued[ae])\p{L}*[^.?!\n]{0,80}?(?<!\p{L})(?:un|en|como|su|nuevo) (?:(?:un|nuevo|solo|propio) )*${ES_PR}`,
    String.raw`(?:open|creat|mak|put|rais|submit|send|draft|fil|leav|turn|ship|push)(?:e|es|ing)?(?!\p{L})[^.?!\n]{0,80}?(?<!\p{L})(?:(?:an?|as|one|own|new|separate) (?:(?:an?|new|draft|single|separate) )*|(?=PRs|pull requests))${ES_PR}(?! (?:statement|agency|firm|team|person|campaign|plan|release|strategy|kit|stunt|email|pitch|push)(?!\p{L}))`,
  ]
    .map((x) => `(?<!\\p{L})(?:${x})`)
    .join('|'),
  'iu',
);

/** ¿Pide que un cambio le quede en un PR? Revisar uno que ya existe es otra cosa. */
export const pideUnPr = (texto) => PIDE_PR.test(String(texto ?? '').slice(0, 8000));

export const avisoDelPr = () =>
  di(
    'Si quiere un PR de código: antes de tocar nada, lee `.claude/skills/implementar/SKILL.md` y síguela. Rama propia, pruebas, y ' +
      'otro agente que lo revisa sin saber cómo te fue; el PR lleva esa evidencia. Si son dos cambios o más, o no va a estar para ' +
      'contestar, va con la lista que firma una vez: `.claude/skills/produccion/SKILL.md`, con `--por-pr`.',
    'If they want a pull request for code: before touching anything, read `.claude/skills/implement/SKILL.md` and follow it. Its own ' +
      "branch, tests, and another agent that reviews it without hearing how it went; the PR carries that evidence. If it's two " +
      "changes or more, or they won't be around to answer, use the list they sign once: `.claude/skills/production/SKILL.md`, with " +
      '`--por-pr`.',
  );

// ---------- La segunda red: si Claude publica por su cuenta, la guardia se lo devuelve una vez ----------
//
// Siempre habrá una forma de pedirlo que arriba no esté. Por eso aquí no cuentan las palabras: si lleva más de un minuto trabajando en
// lo que le pidieron y publica en el sitio sin nada firmado, ese comando vuelve una vez, con el camino. Si era un solo cambio y la
// persona está ahí, Claude lo repite y se le pregunta a ella. A un «publícalo» que sale enseguida no le estorba.
//
// EN: The second net. There will always be a way of asking that isn't on the lists above, so words don't count here: if Claude has been
// working for over a minute on what was asked and then publishes to the site with nothing signed, that command goes back once, with the
// way to sign. If it was a single change and the person is there, Claude runs it again and they get asked.

const marca = (raiz) => path.join(raiz, '.atajo', 'va-por-firma.json');
const DIA = 24 * 3600_000;
const YA_LLEVA_RATO = 60_000;
const deEsa = (sesion) => String(sesion).slice(0, 80);

function leerMarcas(raiz, ahora) {
  try {
    const todas = Object.entries(JSON.parse(fs.readFileSync(marca(raiz), 'utf8')));
    return Object.fromEntries(todas.filter(([, m]) => ahora - m?.hablo < DIA));
  } catch {
    return {};
  }
}
function marcar(raiz, sesion, como, ahora) {
  deAUno(raiz, () => {
    fs.mkdirSync(path.dirname(marca(raiz)), { recursive: true });
    fs.writeFileSync(marca(raiz), `${JSON.stringify({ ...leerMarcas(raiz, ahora), [deEsa(sesion)]: como })}\n`);
  });
}

/** Con cada mensaje suyo: a qué hora habló y si en esta conversación ya lo pidió en vivo con todas sus letras. */
export function apuntarQueVaPorFirma(raiz, sesion, texto, ahora = Date.now()) {
  if (!sesion) return;
  const pidio = leerMarcas(raiz, ahora)[deEsa(sesion)]?.pidio || pideSubirSola(texto);
  marcar(raiz, sesion, { hablo: ahora, ...(pidio && { pidio }) }, ahora);
}

/** true una sola vez por mensaje, si nada firmado está andando. `enVivo`: ese comando publica en el sitio, y no en una rama. */
export function tocaLaFirma(raiz, sesion, enVivo = false, ahora = Date.now()) {
  if (!raiz || !sesion) return false;
  const suya = leerMarcas(raiz, ahora)[deEsa(sesion)];
  const llevaRato = !suya || ahora - suya.hablo > YA_LLEVA_RATO;
  if (suya?.devuelto || !(suya?.pidio || (enVivo && llevaRato))) return false;
  const f = leerFirma(raiz, 'produccion');
  if (f && !f.cerrada && ahora < f.hasta) return false;
  marcar(raiz, sesion, { hablo: ahora, devuelto: true }, ahora);
  return true;
}

const RAMA_DE_PRODUCCION = /^(?:main|master|prod(?:uction)?|producci[oó]n)$/i;
const SALEN_SOLOS = ['vercel.json', '.vercel', 'netlify.toml', '.netlify', 'render.yaml'];

/** ¿Ese `git push` va a la rama de producción de un proyecto que sale solo con cada push? */
export function saleConElPush({ palabras = [], carpeta }) {
  const push = palabras.indexOf('push');
  const C = palabras.indexOf('-C');
  let repo = C > 0 && C < push ? path.resolve(carpeta ?? '', palabras[C + 1]) : carpeta;
  while (repo && !fs.existsSync(path.join(repo, '.git'))) repo = path.dirname(repo) === repo ? '' : path.dirname(repo);
  if (!repo) return false;
  const abierta = /refs\/heads\/(\S+)/.exec(leerTexto(path.join(repo, '.git', 'HEAD')))?.[1];
  const [, a = abierta] = palabras.slice(push + 1).filter((x) => !x.startsWith('-'));
  if (!RAMA_DE_PRODUCCION.test(String(a).replace(/^.*:/, ''))) return false;
  if (SALEN_SOLOS.some((x) => fs.existsSync(path.join(repo, x)))) return true;
  try {
    const acciones = path.join(repo, '.github', 'workflows');
    return fs.readdirSync(acciones).some((x) => /\bdeploy|pages/i.test(leerTexto(path.join(acciones, x))));
  } catch {
    return false; // no tiene acciones
  }
}

export const primeroLaFirma = () =>
  di(
    'No corrió, y es a propósito: esto publica y no hay nada firmado. Cuenta primero lo que pidió: dos cosas son dos cambios, aunque ' +
      'las hayas dejado en un solo commit. Si son dos o más, o ya se fue, va por su firma: firma una vez, otro agente revisa cada ' +
      'cambio, y nadie tiene que estar ahí para contestar un permiso. Lee `.claude/skills/produccion/SKILL.md`, arma la lista con ' +
      '`node scripts/firma.mjs produccion …`, muéstrale el bloque y termina el turno. Solo si pidió una cosa y está ahí para ' +
      'mirarla, repite este comando: ahora sí se le pregunta.',
    "It didn't run, on purpose: this publishes and nothing is signed. First count what they asked for: two things are two changes, even " +
      'if you left them in one commit. If there are two or more, or they have already left, it goes through their signature: they sign ' +
      'once, another agent reviews each change, and nobody has to be there to answer a prompt. Read ' +
      '`.claude/skills/production/SKILL.md`, build the list with `node scripts/firma.mjs production …`, show them the block and end ' +
      "your turn. Only if they asked for one thing and they're there to look at it, run this command again: this time it asks them.",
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
