// «Llévalo todo hasta la página de verdad y no me preguntes en cada una, que me voy a comer». Quien lo pide así ya se está
// yendo: la firma de /produccion tiene que salir en los primeros minutos. Si no, el trabajo queda a la mitad esperando un permiso
// que nadie va a contestar. al-escribir.mjs se lo recuerda a Claude junto con el mensaje.
//
// EN: "Take it all live and don't ask me about each one, I'm off to lunch". Whoever says that is already leaving, so the
// /production signature has to come up in the first minutes, or the work stops halfway waiting for a yes nobody will give.

import { di } from './idiomas.mjs';

const AL_AIRE = new RegExp(
  [
    String.raw`producci[oó]n|en vivo|al aire|en l[ií]nea|(?:p[aá]gina|sitio|web|tienda|app|la|el) de verdad|despl(?:i[eé]g|eg)\p{L}*`,
    String.raw`publ[ií]qu\p{L}*|publi(?:ca|cá|que|car|cado)\p{L}*|s[uú]b(?:e|a|í|ir|an)(?:l[oae]s?|melo)?`,
    String.raw`(?:el|la|los) de (?:los|las) (?:client|pap[aá]|usuari|alumn|pacient)\p{L}*`,
    String.raw`(?:tak|put|push|get|gett|mak|go|bring|ship)(?:e|es|ing)?(?![\p{L}])[^.?!\n]{0,60} live|to live|production|prod|deploy\p{L}*|ship(?:ped)?|publish\p{L}*`,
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
  ]
    .map((x) => `(?<!\\p{L})(?:${x})(?!\\p{L})`)
    .join('|'),
  'iu',
);

/** ¿Pide que quede en vivo y que no le pregunten en cada paso? */
export const pideSubirSola = (texto) => {
  const t = String(texto ?? '').slice(0, 8000);
  return AL_AIRE.test(t) && SIN_PREGUNTAR.test(t);
};

export const avisoDeLaFirma = () =>
  di(
    'Si lo que pide es cambiar algo suyo que ya está en internet, va por la firma: lee `.claude/skills/produccion/SKILL.md` y ' +
      'síguelo. Se está yendo: antes de construir nada, y en los primeros minutos, muéstrale el bloque para que escriba «firmo».',
    "If they want to change something of theirs that's already online, it goes through the signature: read " +
      "`.claude/skills/production/SKILL.md` and follow it. They're on their way out: before building anything, and within the " +
      'first minutes, show them the block so they can type "I sign".',
  );
