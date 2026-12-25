// Los conectores: el correo, el calendario, el Slack o la base de datos que la persona conectó a Claude. Entran solos a Claude Code
// como herramientas (mcp__claude_ai_Gmail__create_draft), y por ahí se puede mandar algo sin pasar por la consola. La guardia los mira aquí.
//
// - Leer, buscar y dejar un borrador: pasa.
// - Mandar, publicar, invitar, compartir, borrar o pagar: pregunta, y la pregunta dice a quién y qué.
// - Escribirle a su equipo, en un canal que la persona firmó (lib/firmas.mjs): pasa.
// - Una llave de programa (sk-…, ghp_…) dentro de lo que sale: no pasa, ni al equipo ni en un borrador.
//
// Se sabe por el nombre de la herramienta y por lo que lleva. Si un conector le pone un nombre raro a «enviar», se le escapa: es una red.
// El navegador tampoco lo ve: ahí no se sabe qué botón oprime.

import { di } from './idiomas.mjs';
import { pareceClave, pareceLlave } from './secretos.mjs';

/** «slack_send_message», «CreateIssue» o «notion-create-pages», en palabras. */
const enPalabras = (n) =>
  n
    .replace(/([a-z\d])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z\d]+/)
    .filter(Boolean);
const tiene = (palabras, lista) => palabras.some((p) => lista.has(p));
const conPlural = (t) => new Set(t.split(' ').flatMap((x) => [x, `${x}s`]));

const LEE = conPlural(
  'get list search read find query fetch view show describe lookup retrieve check count browse download summarize suggest analyze whoami preview validate extract aggregate diff compare capture',
);
const BORRA = conPlural('delete remove trash purge destroy empty wipe erase uninstall');
const PAGA = conPlural(
  'pay payment charge refund transfer payout purchase buy checkout subscribe subscription withdraw deposit topup',
);
const MANDAR = conPlural(
  'send reply forward post publish comment invite respond share notify tweet broadcast submit react upload push merge',
);
const MANDA = new Set([...MANDAR, ...conPlural('message email mail sms call reaction')]); // «email» y «message» también nombran lo que se lee
const LO_VEN_OTROS = conPlural(
  'issue release pr pull campaign ad story reel invitation announcement deployment deploy permission collaborator member repository repo',
);
const CORRE = conPlural('execute run apply sql migration');
const HACE = new Set([
  ...BORRA,
  ...PAGA,
  ...MANDAR,
  ...CORRE,
  ...conPlural(
    'create update edit add set insert write save make move copy archive rename replace schedule cancel approve accept decline sign book reserve order trigger start stop deploy finalize',
  ),
]);
const BORRADOR = conPlural('draft');
/** Lo que borra datos de una base y no se devuelve: una tabla entera, una columna, un DELETE sin WHERE. */
export const BORRA_DATOS =
  /\bdrop\s+(?:table|database|schema|column|collection)\b|\btruncate\s+(?:table\s+)?["`\w]|\bdelete\s+from\s+["`\w.]+["`]?\s*(?:;|["'`)]|$)|\b(?:dropDatabase|dropCollection|dropTable|drop_table|dropColumn|remove_column)\s*\(|\.deleteMany\s*\(\s*(?:\{\s*\}\s*)?\)|\bflush(?:all|db)\b|\bmigrate(?::|\s+)reset\b/i;
const CAMBIA_DATOS =
  /\b(?:delete\s+from|drop\s+\w|truncate\b|alter\s+\w|update\s+["`\w.]+\s+set|insert\s+into|grant\s|revoke\s)/i;

/** A quién le llega: con solo traerlo, otra persona se entera (los invitados de una cita). */
const LE_LLEGA = /^(?:to|cc|bcc|recipient\w*|attendee\w*|guest\w*|invitee\w*|share_?(?:with|to))$/i;
/** Dónde o a quién, cuando ya se sabe que manda algo. */
const DESTINO =
  /^(?:to|cc|bcc|recipient\w*|attendee\w*|guest\w*|invitee\w*|share_?(?:with|to)|e?mails?(?:_?address(?:es)?)?|channel(?:_?(?:id|name))?|chat_?id|conversation_?id|users?(?:_?ids?)?|phone(?:_?number)?|number)$/i;
const TEXTO = /^(?:body|text|message|content|comment|subject|title|summary|description|caption|html|markdown)$/i;

const aplanar = (v) =>
  Array.isArray(v)
    ? v.flatMap(aplanar)
    : v && typeof v === 'object'
      ? Object.values(v).flatMap(aplanar)
      : v === undefined || v === null || v === '' || typeof v === 'boolean'
        ? []
        : [String(v)];
/** Los valores de las llaves que se llaman así, también adentro de otras. */
function buscar(datos, patron, hondo = 0) {
  if (!datos || typeof datos !== 'object' || hondo > 4) return [];
  return Object.entries(datos).flatMap(([k, v]) =>
    !Array.isArray(datos) && patron.test(k) ? aplanar(v) : buscar(v, patron, hondo + 1),
  );
}
const corto = (t, n) => {
  const x = t.replace(/\s+/g, ' ').trim();
  return x.length > n ? `${x.slice(0, n).trimEnd()}…` : x;
};
const citado = (t, n) => di(`«${corto(t, n)}»`, `"${corto(t, n)}"`);

/** mcp__claude_ai_Google_Calendar__create_event → { servicio: 'Google Calendar', palabras: ['create', 'event'] } */
export function partesDe(herramienta) {
  const [, servidor = '', accion = ''] = /^mcp__(.+?)__(.+)$/.exec(herramienta) ?? [];
  const limpio = servidor
    .replace(/^claude_ai_/, '')
    .replace(/^plugin_[^_]+_/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  return { servicio: limpio.replace(/^\p{L}/u, (x) => x.toUpperCase()), palabras: enPalabras(accion), accion };
}

/** outlook_email_search lee; slack_create_list no: manda el primer verbo. Con un «and» en la mitad, el que hace algo. */
function soloLee(palabras) {
  const verbo = palabras.find((p) => LEE.has(p) || HACE.has(p));
  return LEE.has(verbo) && !(palabras.includes('and') && tiene(palabras, HACE));
}

/** ¿Va para un canal de su equipo, de los que firmó? equipo: [{ donde: 'slack', canal: 'dev', id: 'C0123' }] */
export function esDelEquipo(servicio, datos, equipo = []) {
  const limpio = (x) => String(x).replace(/^#/, '').toLowerCase();
  const van = buscar(datos, DESTINO).map(limpio);
  const suyos = equipo
    .filter((e) => e.donde && servicio.toLowerCase().includes(limpio(e.donde)))
    .flatMap((e) => [e.canal, e.id])
    .filter(Boolean)
    .map(limpio);
  return van.length > 0 && van.every((x) => suyos.includes(x));
}

/**
 * Lo que la guardia le contesta a un conector: null si pasa, { niega } si lleva una llave, o { motivo } si hay que preguntar.
 * `equipo` son los canales que la persona firmó.
 */
export function alConector(herramienta, datos = {}, { equipo = [] } = {}) {
  const { servicio, palabras, accion } = partesDe(herramienta);
  if (!palabras.length) return null;
  const lee = soloLee(palabras);
  const consulta = buscar(datos, /^(?:query|sql|statement|command)$/i).join(' ');
  if ((tiene(palabras, CORRE) || lee) && CAMBIA_DATOS.test(consulta))
    return {
      motivo: di(
        `va a cambiar datos en ${servicio}: ${citado(consulta, 160)}`,
        `it will change data in ${servicio}: ${citado(consulta, 160)}`,
      ),
    };
  if (lee) return null;
  const borrador = tiene(palabras, BORRADOR) && !/send_?drafts?$/i.test(accion); // slack_send_message_draft deja un borrador; send_draft lo manda
  const sale =
    !borrador && (tiene(palabras, MANDA) || tiene(palabras, LO_VEN_OTROS) || buscar(datos, LE_LLEGA).length > 0);
  const todo = sale || borrador ? aplanar(datos).join('\n') : '';
  if (pareceLlave(todo))
    return {
      niega: di(
        `Atajo no dejó salir ese texto por ${servicio}: lleva una llave de acceso. Quítala y repite.`,
        `Atajo didn't let that text go out through ${servicio}: it has an access key in it. Take it out and try again.`,
      ),
    };
  const quienes = corto([...new Set(buscar(datos, DESTINO))].join(', '), 120);
  const [paraQuien, dice] = [quienes && di(` a ${quienes}`, ` to ${quienes}`), buscar(datos, TEXTO).join(' · ')];
  const muestra = dice && `: ${citado(dice, 240)}`;
  if (tiene(palabras, BORRA))
    return {
      motivo: di(
        `va a borrar algo en ${servicio}${muestra}. Puede que no se devuelva`,
        `it will delete something in ${servicio}${muestra}. There may be no way back`,
      ),
    };
  if (tiene(palabras, PAGA))
    return {
      motivo: di(
        `va a mover plata por ${servicio}${paraQuien}${muestra}`,
        `it will move money through ${servicio}${paraQuien}${muestra}`,
      ),
    };
  if (!sale) return null;
  const conClave = pareceClave(todo);
  if (!conClave && esDelEquipo(servicio, datos, equipo)) return null;
  const ojo = conClave ? di('. Ojo: parece llevar una contraseña', '. Careful: it seems to have a password in it') : '';
  return {
    motivo: di(
      `va a salir con tu nombre por ${servicio}${paraQuien}${muestra}${ojo}`,
      `it will go out in your name through ${servicio}${paraQuien}${muestra}${ojo}`,
    ),
  };
}
