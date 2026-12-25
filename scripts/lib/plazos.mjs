// Días hábiles: cuándo se vence un plazo, cuándo se vuelve de vacaciones y cuántos hay entre dos fechas. De memoria se salta un
// festivo o se cuenta un día de más. Los festivos de Colombia los sabe si el computador está allá; los de otro país, se los dicen.

import { deIso, enIso, festivo, masDias } from './fechas.mjs';
import { di } from './idiomas.mjs';
import { region } from './region.mjs';

const EN_COLOMBIA = () => Intl.DateTimeFormat().resolvedOptions().timeZone === 'America/Bogota';
const comoSeDice = (d, conAno) =>
  d
    .toLocaleDateString(region(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      ...(conAno && { year: 'numeric' }),
    })
    .replace(/^(\p{L}+), (?=\d)/u, '$1 ');
const el = (d, conAno) => di(`el ${comoSeDice(d, conAno)}`, comoSeDice(d, conAno));

/** "2027-01-12" o "hoy": ese día, o un error que lo explica. */
function elDia(t, ahora) {
  if (/^(?:hoy|today)$/i.test(t)) return new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const d = /^\d{4}-\d{2}-\d{2}$/.test(t) ? deIso(t) : null;
  if (!d || enIso(d) !== t)
    throw new Error(di(`una fecha va así: 2027-01-12, no "${t}"`, `a date goes like this: 2027-01-12, not "${t}"`));
  return d;
}

/**
 * Lo que se contesta: dias(['2027-01-12'], { habiles: '15' }) o dias(['2027-01-05', '2027-01-19']).
 * sabados: también cuentan. festivos: los que no sabe, '2027-01-06, 2027-04-02'.
 */
export function dias([desde, hasta], { habiles, sabados = false, festivos = '' } = {}, ahora = new Date()) {
  if (!desde || (!hasta && !habiles))
    throw new Error(
      di(
        'va así: dias 2027-01-12 --habiles 15, o dias 2027-01-05 2027-01-19',
        'it goes like this: dias 2027-01-12 --habiles 15, or dias 2027-01-05 2027-01-19',
      ),
    );
  const n = Number(habiles);
  if (habiles && (!Number.isInteger(n) || !n || Math.abs(n) > 1000))
    throw new Error(di(`--habiles es un número, no "${habiles}"`, `--habiles is a number, not "${habiles}"`));
  const suyos = new Set(
    festivos
      .split(/[,;\s]+/)
      .filter(Boolean)
      .map((x) => enIso(elDia(x, ahora))),
  );
  const [a, b] = [elDia(desde, ahora), hasta && elDia(hasta, ahora)];
  const saltados = [];
  const cuenta = (d) => {
    if (d.getDay() === 0 || (d.getDay() === 6 && !sabados)) return false;
    const cual = suyos.has(enIso(d)) ? di('festivo', 'holiday') : festivo(d);
    if (cual && !saltados.some((x) => enIso(x.d) === enIso(d))) saltados.push({ d, cual });
    return !cual;
  };
  const andar = (d, faltan) => {
    let x = d;
    for (let van = 0; van < Math.abs(faltan);) {
      x = masDias(x, Math.sign(faltan));
      if (cuenta(x)) van++;
    }
    return x;
  };
  const van = (k) => di(`${k} ${k === 1 ? 'día hábil' : 'días hábiles'}`, `${k} working day${k === 1 ? '' : 's'}`);
  const dice = [];
  if (hasta) {
    if (b < a)
      throw new Error(di('la segunda fecha va después de la primera', 'the second date comes after the first'));
    const corridos = Math.round((b - a) / 864e5);
    let entre = 0;
    for (let x = masDias(a, 1); x <= b; x = masDias(x, 1)) if (cuenta(x)) entre++;
    dice.push(
      di(
        `Del ${comoSeDice(a)} al ${comoSeDice(b, true)}: ${corridos} días corridos y ${entre} hábiles. Contando también el primero, ${corridos + 1} y ${entre + (cuenta(a) ? 1 : 0)}.`,
        `From ${comoSeDice(a)} to ${comoSeDice(b, true)}: ${corridos} calendar days and ${entre} working days. Counting the first one too, ${corridos + 1} and ${entre + (cuenta(a) ? 1 : 0)}.`,
      ),
    );
  } else if (n < 0)
    dice.push(
      di(
        `${van(-n)} antes del ${comoSeDice(a, true)}: ${el(andar(a, n), true)}.`,
        `${van(-n)} before ${comoSeDice(a, true)}: ${el(andar(a, n), true)}.`,
      ),
    );
  else {
    const luego = andar(a, n);
    if (cuenta(a)) {
      const ultimo = n === 1 ? a : andar(a, n - 1);
      dice.push(
        di(`${van(n)} desde ${el(a, true)}:`, `${van(n)} from ${el(a, true)}:`),
        di(
          `- si ese día ya cuenta (unas vacaciones): hasta ${el(ultimo)}, y se vuelve ${el(luego)}`,
          `- if that day counts (time off): until ${el(ultimo)}, back on ${el(luego)}`,
        ),
        di(
          `- si se cuenta desde el siguiente (un plazo, una respuesta): ${el(luego)}`,
          `- if counting starts the next day (a deadline, a reply): ${el(luego)}`,
        ),
      );
    } else
      dice.push(
        di(
          `${van(n)} después del ${comoSeDice(a, true)}: ${el(luego)}. Se vuelve ${el(andar(luego, 1))}.`,
          `${van(n)} after ${comoSeDice(a, true)}: ${el(luego)}. Back on ${el(andar(luego, 1))}.`,
        ),
      );
  }
  const fijos = saltados
    .sort((x, y) => x.d - y.d)
    .map((x) => `${el(x.d)}${x.cual === di('festivo', 'holiday') ? '' : ` (${x.cual})`}`);
  dice.push(
    di(
      `No cuentan ${sabados ? 'los domingos' : 'sábados ni domingos'}${fijos.length ? `, ni ${fijos.join(', ni ')}` : EN_COLOMBIA() || suyos.size ? ', y no hay festivos ahí' : ''}.`,
      `${sabados ? "Sundays don't" : "Saturdays and Sundays don't"} count${fijos.length ? `, and neither do${fijos.length === 1 ? 'es' : ''} ${fijos.join(' or ')}` : EN_COLOMBIA() || suyos.size ? ', and there are no holidays in between' : ''}.`,
    ),
  );
  if (!EN_COLOMBIA() && !suyos.size)
    dice.push(
      di(
        "Ojo: no sé los festivos de su país. Si hay alguno en esos días, repite con --festivos '2027-01-06, 2027-04-02'.",
        "Heads up: I don't know the holidays there. If there's one in those days, run it again with --festivos '2027-01-01, 2027-04-02'.",
      ),
    );
  return dice.join('\n');
}
