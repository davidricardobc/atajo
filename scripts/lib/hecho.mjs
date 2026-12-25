// "Ya entregué el informe": lo que la persona da por hecho. De ahí sale qué pendiente se cierra y si cuenta para una meta.
// Se cierra sin Claude y sin gastar tokens: en el tablero, cuando lo escribe en la caja, y en la conversación, antes de que
// Claude lea el mensaje (al-escribir.mjs). anotar.mjs lo usa para preguntar por la meta.
//
// Solo cuando no hay duda de cuál es. "Ya lo mandé", solo, es lo que se acaba de conversar: eso lo entiende Claude.

import { plano } from './comun.mjs';

const VACIAS = new Set(
  (
    'a al algo con cosa cosas de del desde el ella en es esa ese eso esta este esto ha han he hoy ayer la las le les lo los mas me mi mis muy nos o para por que se si sin su sus tu tus un una unas uno unos y ya listo lista bueno ' +
    'atajo bro parce parcero oe hola oye oiga quita quitalo quitala quitame saca sacalo sacala sacame tacha tachalo tachala borralo borrala gracias porfa favor anoche manana tarde noche ' +
    'an and at for from had has have her him his i in it its just my of off ok on or our so that the their them this to today was we with yesterday you your already done remove cross check thanks please'
  ).split(' '),
);
const IRREGULARES = {
  hice: 'hac',
  hizo: 'hac',
  hecho: 'hac',
  fui: 'ir',
  puse: 'pon',
  traje: 'tra',
  dije: 'dec',
  envie: 'mand',
  enviar: 'mand',
  envio: 'mand',
  pase: 'mand',
  pasar: 'mand', // mandar, enviar y pasar son lo mismo
  sent: 'send',
  paid: 'pay',
  bought: 'buy',
  did: 'do',
  wrote: 'writ',
  made: 'mak',
  took: 'tak',
  sold: 'sell',
  gave: 'giv',
  met: 'meet',
  picked: 'pick',
  signed: 'sign',
};
/** La raíz de una palabra: "entregué" y "Entregarle", o "tortas" y "torta", son la misma. */
function raizDe(palabra) {
  const p = palabra.replace(/^(.{2,}[aei]r)(?:(?:se)?l[eoa]s?|me|te|se|nos)$/, '$1');
  if (IRREGULARES[p]) return IRREGULARES[p];
  if (p.length < 4) return p;
  return p
    .replace(/(?:ar|er|ir|ed|es|os|as|s|e|i|o|a)$/, '')
    .replace(/qu$/, 'c')
    .replace(/gu$/, 'g')
    .replace(/z$/, 'c');
}
const raices = (texto) => [
  ...new Set(
    plano(texto)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((p) => p && !VACIAS.has(p) && !/^\d+$/.test(p))
      .map(raizDe),
  ),
];

// "Ya entregué…", "listo lo de…", "me pagó Gloria", "I sent…", "finished the…"
const YA =
  /^(?:(?:ok|listo|bueno|hola|oye|oiga|atajo|hey|hi)[\s,.!]+)*(?:(?:\p{L}+\s+){0,7}?ya\s+(?:(?:me|te|le|les|se|lo|la|los|las)\s+)*(?:\p{L}{2,}[eéií]|hizo|qued[oó]|est[aá]|pag[oó])(?!\p{L})|(?:hice|fui|puse|traje)\s|(?:listo|lista)\s+(?:el|la|los|las|lo)\s|me\s+(?:ya\s+)?(?:pag|consign|abon)[oó](?!\p{L})|i(?:['’]ve|\s+have)?\s+(?:already\s+|just\s+)?(?:\p{L}+ed|sent|paid|did|bought|wrote|made|took|sold|gave|met)\s|(?:done|finished)\s+(?:with\s+)?)/iu;
// Lo que cambia el sentido: una pregunta, una condición, un "no", lo que dijo otro, o algo más que hacer
const OTRA_COSA =
  /[?¿;:\n"“«]|\b(?:no|not|pero|but|ahora|now|entonces|then|si|if|que|cuando|when|until|hasta|antes|before|casi|almost|todavia|aun|yet)\b|\b(?:y|and)\s+(?:me|le|les|se|ya|luego|he|she|they|i)\b/i;
const ME_PAGO = /\bme (?:ya )?(?:pag|consign|abon)o\b/;

/** El pendiente que esa frase da por hecho, o null si no es claro. pendientes: [{ texto }]. */
export function yaEsta(texto, pendientes) {
  const dicho = String(texto ?? '').trim();
  if (dicho.length > 140 || !YA.test(`${dicho} `) || OTRA_COSA.test(plano(dicho))) return null;
  // "Me pagó Gloria" cierra "Cobrarle a Gloria"
  const suyas = raices(dicho).map((r) => (ME_PAGO.test(plano(dicho)) && /^(?:pag|consign|abon)$/.test(r) ? 'cobr' : r));
  const notas = pendientes.map((x) => {
    const de = raices(x.texto);
    return suyas.filter((r) => de.includes(r)).length;
  });
  const mas = Math.max(0, ...notas);
  const cuales = pendientes.filter((_, k) => notas[k] === mas);
  return mas >= 2 && mas / suyas.length >= 0.6 && cuales.length === 1 ? cuales[0] : null;
}

const SE_DEVUELVE = /^\s*(?:y\s+)?(?:pero|aunque|solo que|sólo que|falta|menos|but|though|except|only)(?!\p{L})/iu;
/** Lo mismo dentro de un mensaje que trae algo más: "ya entregué el informe, ahora ayúdame con la exposición". Hasta tres. Lo pegado de otra parte no cuenta: ahí habla otro. */
export function losQueYaEstan(mensaje, pendientes) {
  const dicho = String(mensaje ?? '').trim();
  if (dicho.length > 400 || /[\n"“«]/.test(dicho)) return [];
  const pedazos = dicho
    .split(/(?:[.,!;]+\s+|\s+(?=(?:y\s+)?(?:ahora|entonces|and now|now)\s))/i)
    .filter((x) => x.trim());
  const hechos = [];
  for (const [k, pedazo] of pedazos.entries()) {
    const cual = SE_DEVUELVE.test(pedazos[k + 1] ?? '')
      ? null
      : yaEsta(
          pedazo.replace(/^\s*(?:y|and)\s+/i, ''),
          pendientes.filter((x) => !hechos.includes(x)),
        );
    if (cual) hechos.push(cual);
  }
  return hechos.slice(0, 3);
}

/** ¿Está diciendo que algo ya está, aunque no se sepa qué? Lo que se acaba de conversar no trae el nombre: "ya lo mandé", "ok done!". */
export function diceQueYa(mensaje) {
  const dicho = String(mensaje ?? '').trim();
  return (
    dicho.length <= 160 &&
    !/[?¿\n]/.test(dicho) &&
    /(?<!\p{L})(?:ya\s+(?:(?:me|te|le|les|se|lo|la|los|las)\s+)*(?:\p{L}{2,}[éí]|qued[oó]|est[aá]n?|hice|hizo|pag[oó]|envie|mande|entregue|pague|llame|firme|termine)|(?:ya\s+)?me\s+(?:pag|consign|abon)[oó]|hecho|(?:it['’]?s|all|ok(?:ay)?)\s+done|done\s*[.!]*$|(?:i|i['’]ve|we)\s+(?:already\s+|just\s+)?(?:sent|paid|finished|did|called|delivered|submitted))(?!\p{L})/iu.test(
      dicho,
    )
  );
}

const LOGRO = new Set(
  'vend cerr entreg pag cobr firm aprob consign abon acept confirm public lanc termin gan sell clos deliver pay sign approv publish launch finish win won'.split(
    ' ',
  ),
);
const DE_VENTA = new Set('vend vent cerr pag cobr consign abon sell sale clos pay'.split(' '));
const NADA_DICEN = new Set([
  ...LOGRO,
  ...'hac ten logr lleg quer mas cad dia sem seman mes ano nuev mejor prim get mak hav new week month year mor'.split(
    ' ',
  ),
  ...'sin iva con del mil tax vat enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre january february march april may june july august september october november december'
    .split(' ')
    .map(raizDe),
]);
// Así lo anota Claude: «cerrada la venta», «entregado el logo». «Pagada» no entra: casi siempre es plata que salió.
const YA_HECHO = /^(vend|cerr|entreg|cobr|firm|aprob|acept|confirm|public|lanz|termin|gan)[ai]d$/;
const enPasado = (r) => YA_HECHO.exec(r)?.[1].replace(/z$/, 'c') ?? r;
// Un cliente más, aunque no se diga «cliente»: «cerré con la tienda de ropa en 2.400.000», «ya firmó la peluquería». «Cerré el local a las 6» y «firmé el permiso» no.
const DE_CLIENTES = /(?<!\p{L})(?:clientes?|contratos?|clients?|contracts?|deals?)(?!\p{L})/iu;
const CIERRE = new Set('cerr firm clos sign contrat contract deal'.split(' '));
const FIRMO_OTRO =
  /(?<!\p{L})firm(?:ó|aron)(?!\p{L})|(?<!(?<!\p{L})(?:i|we|i['’]ve|we['’]ve|just|already)\s)(?<!\p{L})signed(?!\p{L})/iu;
const NO_PASO =
  /(?<!\p{L})(?:no|nunca|not|never|didn['’]t)\s+(?:\p{L}{1,3}\s+)?(?:firm|cerr|acept|compr|vend|sign|clos|accept|buy|sell)/iu;
/** Firmó otro, o cerró con una cifra, o cerró un contrato. «Firmé el contrato», sin más, puede ser el del arriendo. */
function unClienteMas(texto, suyas, monto) {
  const cierres = suyas.filter((r) => CIERRE.has(r));
  return (
    FIRMO_OTRO.test(texto) ||
    (Boolean(monto) && cierres.length > 0) ||
    (cierres.length > 1 && cierres.some((r) => r === 'cerr' || r === 'clos'))
  );
}
/** La meta a la que puede sumarle eso que pasó, y cuánto: { meta, cuanto }, o null. metas: las de leerPrioridades. Se pregunta: nunca se suma solo. */
export function cuentaPara(texto, metas) {
  const suyas = raices(texto).map(enPasado);
  if (!suyas.some((r) => LOGRO.has(r)) || NO_PASO.test(texto)) return null;
  const escrito = (/\$\s?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+)(?![.,]?\d)/.exec(texto) ??
    /(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?)(?![.,]?\d)/.exec(texto))?.[1];
  const monto =
    escrito &&
    Number(
      escrito
        .replace(/[.,](\d{1,2})$/, '#$1')
        .replace(/[.,]/g, '')
        .replace('#', '.'),
    );
  for (const meta of metas) {
    if (/\b(?:van?|so far)\s+[\d.,]+\s?%/i.test(meta.senal ?? '')) continue; // cuánto por ciento avanzó, solo ella lo sabe
    const enPlata = /\b(?:van?|so far)\s+(?:\$|[\d.,]+\s+(?:de|of)\s+(?:\$|\d{1,3}[.,]\d{3}))/i.test(meta.senal ?? ''); // «Va 0 de 400.000» también es plata
    if (enPlata) {
      if (monto && suyas.some((r) => DE_VENTA.has(r))) return { meta, cuanto: monto };
      continue;
    }
    if (raices(`${meta.titulo} ${meta.que ?? ''}`).some((r) => !NADA_DICEN.has(r) && r.length > 2 && suyas.includes(r)))
      return { meta, cuanto: 1 };
    if (DE_CLIENTES.test(`${meta.titulo} ${meta.senal ?? ''}`) && unClienteMas(texto, suyas, monto))
      return { meta, cuanto: 1 };
  }
  return null;
}
