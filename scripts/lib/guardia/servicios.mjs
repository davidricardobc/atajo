// Lo que no pasa por la consola ni es un archivo: un servicio conectado (correo, calendario, Slack, una base de datos) y lo
// que Claude se deja programado para después. Qué manda, borra o paga un servicio lo sabe lib/conectores.mjs. Aquí se mira si
// va para un canal que ella firmó, y que nada de eso diga «firmo» por ella.
//
// Llega pocas veces, y la guardia corre antes de cada comando: guardia.mjs lo carga solo cuando llega uno.
//
// EN: What doesn't go through the console and isn't a file: a connected service (email, calendar, Slack, a database) and
// what Claude schedules for later. lib/conectores.mjs knows what a service sends, deletes or pays. This checks whether it
// goes to a channel the person signed for, and that none of it says "I sign" in their place. It is rarely needed and the
// guard runs before every command, so guardia.mjs only loads it when one comes in.

import { encontrarRaiz } from '../comun.mjs';
import { alConector } from '../conectores.mjs';
import { canalesDelEquipo, DICE_FIRMO } from '../firmas.mjs';

/** ¿Dice «firmo» en alguna parte de lo que lleva? */
export const loFirma = (v) =>
  typeof v === 'string' ? DICE_FIRMO.test(v) : v && typeof v === 'object' && Object.values(v).some(loFirma);

/** Lo que se le contesta a un servicio conectado, o null si pasa. */
export function delServicio(herramienta, datos, cwd) {
  const suyo = encontrarRaiz([cwd]);
  const equipo = canalesDelEquipo(suyo);
  let r = alConector(herramienta, datos, { equipo });
  // Pasaría sin preguntar por estar firmado: ahí sí se busca su «firmo» en la conversación
  if (!r && equipo.length)
    r = alConector(herramienta, datos, { equipo: canalesDelEquipo(suyo, Date.now(), { comprobados: true }) });
  return r?.niega ? { repite: r.niega } : r;
}
