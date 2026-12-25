// "Anótame llamar a la señora Gladys mañana": eso el tablero lo anota solo, sin abrir la conversación ni gastar tokens.
//
// Solo cuando no hay duda: una cosa por hacer, dicha en una frase. Una pregunta, un dato ("anota que ya pagó"), una venta
// o dos encargos en uno los entiende Claude. Si se equivoca, la persona tiene Deshacer al lado.

// La cortesía va delante, en la mitad o al final: "hágame el favor y me anota…", "anóteme por favor que…", "…, que no se me olvide"
const PORFA =
  '(?:por ?fa(?:vor)?(?:cito)?|porfis|please|(?:me\\s+)?(?:h[aá]game|hazme|haces|hace)\\s+(?:el|un)\\s+favor(?:\\s+(?:y|de))?)(?!\\p{L})';
const CORTESIA = new RegExp(
  `^(?:(?:(?:hola|oye|oiga|hey|hi|ok|listo|bueno|atajo|(?:necesito|quiero)\\s+(?:que|q)|(?:can|could)\\s+you)(?!\\p{L})|${PORFA})[\\s,.!:]*)+`,
  'iu',
);
const AL_FINAL = [
  new RegExp(`[\\s,]*(?:${PORFA}|gracias|thanks)[\\s.!]*$`, 'iu'),
  /[\s,.]*(?:(?:pa(?:ra)?|y)\s+)?(?:que|q)\s+no\s+se\s+me\s+(?:olvide|pase|vaya\s+a\s+(?:olvidar|pasar))[\s.!]*$/i,
  /[\s,.]*(?:so\s+(?:that\s+)?i\s+don['’]?t\s+forget|don['’]?t\s+let\s+me\s+forget)(?:\s+it)?[\s.!]*$/i,
];
const RECUERDA =
  /^(?:(?:recu[eé]rd|acu[eé]rd)(?:a|e)me|(?:re|a)cordarme|me (?:(?:puedes?|podr[ií]as?) )?(?:(?:recu[eé]rd|acu[eé]rd)(?:a|e|as|es)|(?:re|a)cordar)|no me dejes? olvidar|que no se me (?:olvide|pase)|(?:p[oó]n(?:ga)?|h[aá]z|h[aá]ga|cr[eé](?:a|e)|d[eé]ja)(?:me)? (?:un recordatorio|una alarma)(?!\s+de\s+(?:pago|cobro|cita)\b)(?:\s+(?:para|de|que))?|remind me|don['’]?t let me forget|(?:set|create|make|add|put) (?:me )?(?:a reminder|an alarm)(?:\s+(?:to|for|about|that))?)(?!\p{L})[\s,:]*/iu;
const ANOTA =
  /^(?:(?:me )?(?:(?:puedes?|podr[ií]as?) )?(?:an[oó]t|ap[uú]nt)(?:a|e|as|es|ar)(?:me)?|(?:agr[eé]g(?:a|ue)(?:me)? a|p[oó]n(?:ga)?(?:me)? en) (?:mi|la) lista|(?:note|jot|write) down|note|add to (?:my|the) list)\b[\s,:]*/i;
// "Agrega comprar tinta a mi lista", "Add buy ink to my to-do list for this week"
const EN_LA_LISTA =
  /^(?:agr[eé]g(?:a|ue)(?:me)?|p[oó]n(?:ga)?(?:me)?|an[oó]t(?:a|e)(?:me)?|ap[uú]nt(?:a|e)(?:me)?|s[uú]m(?:a|e)(?:me)?|add|put)\s+(.+?)\s+(?:a|en|entre|to|on)\s+(?:mis?|las?|los|my|the)\s+(?:lista|pendientes|tareas|(?:to-?do\s+)?list|to-?dos?|tasks)(?:\s+(?:de|para|for)\s+(?:(?:la|esta|this)\s+)?(?:semana|week))?[\s.!]*$/iu;
// Lo que se dice antes de la cosa: "en mis pendientes de esta semana: …", "que esta semana tengo que …"
const DE_RELLENO = [
  new RegExp(`^${PORFA}[\\s,:]*`, 'iu'),
  /^(?:esto|lo siguiente|this)\b[\s,:]*/i,
  /^(?:en|entre|a|para|on|to|in|for)\s+(?:(?:mis?|las?|los|my|the)\s+)?(?:lista|pendientes|tareas|list|to-?dos?|tasks)\b(?:\s+(?:de|para|for)\s+(?:(?:la|esta|this)\s+)?(?:semana|week)\b)?[\s,:]*/i,
  /^(?:(?:que|q|that)\s+)?(?:(?:pa(?:ra)?|for)\s+)?(?:esta semana|this week)\b[\s,:]*/i,
  /^(?:(?:que|q)\s+)?(?:no se me (?:olvide|pase)|(?:yo\s+)?(?:debo|tengo (?:que|q)|hay (?:que|q)|me toca|toca))\s+/i,
  /^(?:that\s+)?i (?:need to|have to|must|should)\s+/i,
  /^(?:de|to|about)\s+(?!(?:la|los?|las)\b)/i,
];
// "Que mañana tengo cita" se anota; "que Marta prefiere el rojo" o "que quedó pendiente" es para conversar
const QUE_CON_DIA =
  /^(?:que|q|that)\s+(?=(?:(?:el|para el|este|on)\s+)?(?:hoy|mañana|pasado mañana|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|\d{1,2}\b|today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday))/i;
// "Para el martes a las 9: llamar a Gustavo" se guarda como "Llamar a Gustavo el martes a las 9". Solo el día o la hora no es algo por hacer.
const HORA = '(?:a\\s+las?|at)\\s+\\d{1,2}(?::\\d{2})?(?:\\s*[ap]\\.?\\s?m\\b\\.?)?';
const DIA = `(?:(?:el|este|on|this)\\s+)?(?:pasado\\s+mañana|hoy|mañana|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)(?:\\s+\\d{1,2}(?!\\d|:))?`;
const CUANDO = `(?:${DIA}(?:,?\\s+${HORA})?|${HORA}(?:,?\\s+${DIA})?)`;
const VERBO = '[a-záéíóúñ]*[aei]r(?:le|les|lo|la|los|las|me|nos|se)?';
const CUANDO_ANTES = new RegExp(
  `^(?:(?:pa(?:ra)?|for)\\s+)?(${CUANDO})(?:\\s*[:,]\\s*|\\s+(?:de|para|to)\\s+|\\s+(?=${VERBO}\\s))(?=\\p{L}{3})(.+)$`,
  'iu',
);
const SOLO_CUANDO = new RegExp(`^(?:(?:pa(?:ra)?|for)\\s+)?${CUANDO}$`, 'iu');
const PREGUNTA =
  /[?¿]|^(?:que|qué|c[oó]mo|cu[aá]ndo|cu[aá]nt[oa]s?|cu[aá]l(?:es)?|qui[eé]n(?:es)?|d[oó]nde|por qu[eé]|(?:en|de|a|con|para) (?:qu[eé]|qui[eé]n|cu[aá]l)|si|what|how|when|who|where|which|why|if|that)(?!\p{L})/iu;
const YA_PASO =
  /\b(?:vend[ií]|vendimos|pagó|pagu[eé]|pagaron|gast[eé]|cobr[eé]|abon[oó]|me (?:debe|qued[oó])n?|ya (?!no\b)\p{L}+|prefiere|le gusta|sold|paid|spent|owes?|already|prefers?)(?!\p{L})|\b(?:ventas?|gastos?|abonos?|sales?|expenses?)\b.*\d|\d.*\b(?:ventas?|gastos?|abonos?|sales?|expenses?)\b/iu;
const OTRO_ENCARGO =
  /(?<!\b(?:[ap]|[ap]\.\s?m|srt?a?|dra?|ing|lic|av|cra|cll?|no|etc|mrs?|ms))[.;!]\s+\S|\n|\b(?:y|and|then|luego|después)\s+(?:(?:luego|después|también|me|le|then|also)\s+)*(?:haz|hág|hag|escr[ií]b|m[aá]nd[ae]|prep[aá]r[ae]|[aá]rm[ae]|env[ií][ae]|b[uú]sc[ae]|busque|dime|d[ií]g|rev[ií]s[ae]|av[ií]s[ae]|expl[ií]c|write|make|send|draft|tell|check|find|email)/i;
// "Comprar harina, llamar a Gladys y pagar la luz" son tres: cada parte empieza con algo por hacer
const VARIAS = new RegExp(`(?:,\\s*(?:y\\s+)?|\\s+y\\s+)(?=${VERBO}\\s)`, 'i');
const POR_HACER = new RegExp(`^${VERBO}\\s`, 'i');

/** { cosas: ['Llamar a la señora Gladys mañana'], avisar } si es solo para anotar; null si es para conversar. */
export function notaSuelta(texto) {
  const dicho = String(texto ?? '').trim();
  const pregunta = /^(?:¿.*|(?:can|could) you .*)\?$/i.test(dicho); // "¿Me anotas comprar tinta?" es un encargo; "¿me recuerdas el número de Ana?", no
  const t = [...AL_FINAL, ...AL_FINAL]
    .reduce((x, r) => x.replace(r, ''), (pregunta ? dicho.replace(/^¿\s*|\?$/g, '') : dicho).replace(CORTESIA, ''))
    .replace(EN_LA_LISTA, (_, cosa) => `anota ${cosa.replace(/^["“«'](.+)["”»']$/, '$1')}`);
  const forma = [RECUERDA, ANOTA].find((r) => r.test(t));
  if (!forma || t.length > 240 || OTRO_ENCARGO.test(t)) return null;
  let que = DE_RELLENO.reduce((x, r) => x.replace(r, ''), t.replace(forma, ''))
    .replace(QUE_CON_DIA, '')
    .replace(/[\s.!]+$/, '')
    .trim();
  if ((pregunta || /^me /i.test(t)) && !POR_HACER.test(que) && !/^(?:remind me|(?:note|jot|write) down) to\b/i.test(t))
    return null;
  if (que.length < 4 || !/\s/.test(que) || SOLO_CUANDO.test(que) || PREGUNTA.test(que) || YA_PASO.test(que))
    return null;
  que = que.replace(
    CUANDO_ANTES,
    (_, cuando, cosa) =>
      `${cosa} ${/^\p{Lu}/u.test(cuando) && !/day$/i.test(cuando.split(' ')[0]) ? `${cuando[0].toLowerCase()}${cuando.slice(1)}` : cuando}`,
  );
  const avisar = forma === RECUERDA;
  const partes = que.split(VARIAS);
  const cosas = !avisar && partes.length > 1 && partes.every((p) => POR_HACER.test(p)) ? partes : [que];
  return { cosas: cosas.map((x) => `${x[0].toUpperCase()}${x.slice(1)}`), avisar };
}
