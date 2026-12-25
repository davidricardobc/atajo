// "¿Y si no me contesta?": lo que se mandó y hay que volver a preguntar otro día, sin tener que acordarse ni gastar tokens.
//
// - Queda en la lista como lo diría la persona: «Preguntarle a Ana si vio mi mensaje, el sábado 26», con una nota de qué se
//   mandó y cuándo. Si lo escribe ella misma, o Claude, sirve igual.
// - Ese día el segundo mensaje ya está escrito. No trata a Ana de tú ni de usted, porque eso no se sabe, y se ve antes de mandarlo.

import { comoSaludar } from './contactos.mjs';
import { diaDe, sinElDia } from './fechas.mjs';
import { di, enLista } from './idiomas.mjs';

const PREGUNTARLE =
  /^preguntarles?\s+al?\s+(.+?)\s+(?:si\s+vi(?:o|eron)\s+mi\s+(mensaje|correo)|por\s+(?!(?:qu[eé]|whatsapp|correo|mensaje|tel[eé]fono|chat)(?!\p{L}))(.+))$/iu;
const CHECK_IN = /^(?:check\s+in\s+with|follow\s+up\s+with|ask)\s+(.+?)\s+about\s+(?:my\s+(message|email)|(.+))$/iu;
const ENVIADO = /(?:enviado\s+el|sent\s+on)\s+(\d{4}-\d{2}-\d{2})(?:\s+(?:a|to)\s+([^:]+))?:\s*(.+)$/iu;

/** Lo que se agrega a la lista: { linea, nota }. `a`, uno o varios; `dia`, en palabras; `hoy`, AAAA-MM-DD. Si son varios, la nota dice quiénes. */
export function paraPreguntar({ a, orden, texto }, dia, hoy) {
  const correo = orden === 'correo';
  const varios = Array.isArray(a) && a.length > 1;
  const quien = Array.isArray(a) ? variosNombres(a) : a;
  const cuales = varios ? di(` a ${a.map(sinPunto).join('; ')}`, ` to ${a.map(sinPunto).join('; ')}`) : '';
  return {
    linea: di(
      `Preguntarle${varios ? 's' : ''} a ${quien} si ${varios ? 'vieron' : 'vio'} mi ${correo ? 'correo' : 'mensaje'}, el ${dia}`.replace(
        /^(\S+ a) el /,
        '$1l ',
      ),
      `Check in with ${quien} about my ${correo ? 'email' : 'message'}, ${dia}`,
    ),
    nota: di(`Enviado el ${hoy}${cuales}: ${texto}`, `Sent on ${hoy}${cuales}: ${texto}`),
  };
}
const sinPunto = (nombre) => String(nombre).replace(/[;:]/g, ' ').trim();
/** "Luis, Ana y 5 más". */
export const variosNombres = (nombres, tope = 3) =>
  nombres.length <= tope + 1
    ? enLista(nombres)
    : enLista([...nombres.slice(0, tope), di(`${nombres.length - tope} más`, `${nombres.length - tope} more`)]);

/** De un pendiente de esos, el mensaje para volver a escribirle: { a, orden, asunto, texto }, y `varios` si eran más de uno. null si es otra cosa. */
export function otroMensaje(pendiente, notas = [], ahora = new Date()) {
  const dicho = sinElDia(pendiente).replace(/[\s,.]+$/, '');
  const enEspanol = PREGUNTARLE.exec(dicho);
  const [, a, mio, lo] = enEspanol ?? CHECK_IN.exec(dicho) ?? [];
  if (!a) return null;
  const [, dia = '', quienes = '', de = ''] = notas.map((n) => ENVIADO.exec(n)).find(Boolean) ?? [];
  const varios = quienes
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean);
  const hace = dia ? -diaDe(dia, dia, ahora).faltan : -1;
  const semana = dia && new Date(`${dia}T12:00`).toLocaleDateString(enEspanol ? 'es' : 'en', { weekday: 'long' });
  const correo = /^(?:correo|email)$/i.test(mio ?? '');
  const nombre = varios.length > 1 ? (enEspanol ? '[nombre]' : '[name]') : comoSaludar(a);
  let texto;
  if (enEspanol) {
    const cual =
      lo ||
      `el ${mio.toLowerCase()} ${hace < 0 ? 'que mandé' : hace === 0 ? 'de hoy' : hace === 1 ? 'de ayer' : hace < 7 ? `del ${semana}` : hace < 14 ? 'de hace una semana' : 'de hace unos días'}`;
    texto = correo
      ? `Hola${nombre && `, ${nombre}`}:\n\nPaso a preguntar por ${cual}. ¿Hay alguna novedad?\n\nQuedo pendiente.`
      : `¡Hola${nombre && `, ${nombre}`}! Paso a preguntar por ${cual}. ¿Hay alguna novedad? Quedo pendiente.`;
  } else {
    const cual =
      lo ||
      `my ${hace < 0 ? 'last ' : ''}${mio.toLowerCase()}${hace < 0 ? '' : hace === 0 ? ' from earlier today' : hace === 1 ? ' from yesterday' : hace < 7 ? ` from ${semana}` : hace < 14 ? ' from last week' : ' from the other day'}`;
    texto = correo
      ? `Hi${nombre && ` ${nombre}`},\n\nJust checking in about ${cual}. Any news?\n\nHappy to answer any questions.`
      : `Hi${nombre && ` ${nombre}`}! Just checking in about ${cual}. Any news? Happy to answer any questions.`;
  }
  return {
    a,
    orden: mio ? (correo ? 'correo' : 'whatsapp') : '',
    asunto: correo ? de || (enEspanol ? 'Seguimiento' : 'Following up') : '',
    texto,
    ...(varios.length > 1 && { varios }),
  };
}
