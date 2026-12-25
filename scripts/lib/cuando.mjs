// Cada cuánto se repite algo: qué días y a qué horas. Llega en dos opciones cortas (--dias 'lunes, jueves' --a-las '8:00'), se dice como
// se habla («cada lunes a las 8:00 a. m.») y de ahí salen la última vez que tocaba y la próxima. La hora es la del computador.

import { plano } from './comun.mjs';
import { deIso, enIso, festivo, masDias } from './fechas.mjs';
import { di, enLista } from './idiomas.mjs';
import { region } from './region.mjs';

const DIAS = [
  ['dom', 'sun'],
  ['lun', 'mon'],
  ['mar', 'tue'],
  ['mie', 'wed'],
  ['jue', 'thu'],
  ['vie', 'fri'],
  ['sab', 'sat'],
];
const cualDia = (t) => DIAS.findIndex((l) => l.some((x) => t.startsWith(x)));
const TODOS = [0, 1, 2, 3, 4, 5, 6];
const DE_LUNES_A_VIERNES = [1, 2, 3, 4, 5];
const ULTIMO = 31; // un mes de 30 días no tiene 31: vale su último día
const ENTRE_VARIOS = /\s*(?:[,;&]|\b(?:y|and)\b)\s*/;
const DE_MAS = /\b(?:cada|todos|todas|los|las|el|la|del?|dias?|mes|each|every|on|the|of|days?|months?)\b/g;

function leerDias(texto) {
  const t = plano(texto).trim();
  if (/^20\d\d-\d\d-\d\d$/.test(t) && deIso(t) && enIso(deIso(t)) === t) return { fecha: t };
  if (/^(?:tod[oa]s(?: los dias)?|cada dia|diari[oa]|a diario|every ?day|daily|all)$/.test(t)) return { semana: TODOS };
  if (/^(?:(?:los )?dias )?(?:habiles|laborales)$|^(?:working|business) ?days$|^workdays$/.test(t))
    return { semana: DE_LUNES_A_VIERNES, habiles: true };
  if (/^(?:entre semana|weekdays)$/.test(t)) return { semana: DE_LUNES_A_VIERNES };
  if (/^(?:fin(?:es)? de semana|weekends?)$/.test(t)) return { semana: [0, 6] };
  const [semana, mes] = [new Set(), new Set()];
  for (const x of t
    .split(ENTRE_VARIOS)
    .map((p) => p.replace(DE_MAS, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)) {
    const [, de, hasta] = /^(\p{L}{3,})\s*(?:-|\ba\b|\bal\b|\bto\b|\bthrough\b)\s*(\p{L}{3,})$/u.exec(x) ?? [];
    const n = Number(/^(\d{1,2})(?:st|nd|rd|th|ro|º|°)?$/.exec(x)?.[1]);
    if (de && cualDia(de) >= 0 && cualDia(hasta) >= 0)
      for (let d = cualDia(de); ; d = (d + 1) % 7) {
        semana.add(d);
        if (d === cualDia(hasta)) break;
      }
    else if (cualDia(x) >= 0) semana.add(cualDia(x));
    else if (n >= 1 && n <= 31) mes.add(n);
    else if (/^(?:ultimo|last)$/.test(x)) mes.add(ULTIMO);
    else
      throw new Error(
        di(
          `no entendí el día «${x}». Sirve: todos, hábiles, 'lunes, jueves', 'lunes a sábado', '1, 15', último o 2027-01-03`,
          `I didn't get the day "${x}". Use: everyday, workdays, 'monday, thursday', 'monday to saturday', '1, 15', last or 2027-01-03`,
        ),
      );
  }
  if (!semana.size === !mes.size)
    throw new Error(
      di('di qué días: de la semana o del mes, no los dos', 'say which days: of the week or of the month, not both'),
    );
  const enOrden = (s) => [...s].sort((a, b) => a - b);
  return semana.size ? { semana: enOrden(semana) } : { mes: enOrden(mes) };
}

/** '8', '8:30', '8 am', '2:00 p. m.', '14:00', 'mediodía' → minutos desde las doce de la noche. */
function leerHora(texto) {
  const t = plano(texto)
    .replace(/\b(?:a|las?|at)\b(?!\s*\.?\s*m)/g, ' ')
    .trim();
  if (/^(?:mediodia|noon)$/.test(t)) return 720;
  if (/^(?:medianoche|midnight)$/.test(t)) return 0;
  const [, h, m = '0', medio] = /^(\d{1,2})(?:[:.h](\d{2})?)?\s*(?:([ap])\.?\s*m\.?)?$/.exec(t) ?? [];
  const hora = medio ? (Number(h) % 12) + (medio === 'p' ? 12 : 0) : Number(h);
  if (h === undefined || hora > 23 || Number(m) > 59 || (medio && (Number(h) > 12 || Number(h) < 1)))
    throw new Error(
      di(
        `no entendí la hora «${texto}». Va así: 8:00 o 14:30`,
        `I didn't get the time "${texto}". It goes like this: 8:00 or 14:30`,
      ),
    );
  return hora * 60 + Number(m);
}

/** { semana: [1], habiles } | { mes: [1, 15] } | { fecha: '2027-01-03' }, con sus horas en minutos. Lanza un error que dice cómo se escribe. */
export function leerCuando({ dias = '', horas = '' }) {
  if (!String(dias).trim() || !String(horas).trim())
    throw new Error(
      di("falta cuándo: --dias 'lunes' --a-las '8:00'", "it's missing when: --dias 'monday' --a-las '8:00'"),
    );
  const las = [
    ...new Set(
      String(horas)
        .split(/\s*(?:[,;]|\b(?:y|and)\b)\s*/i)
        .filter(Boolean)
        .map(leerHora),
    ),
  ].sort((a, b) => a - b);
  if (las.length > 6)
    throw new Error(
      di(
        'son más de seis veces al día: eso es vigilar, no un encargo',
        "that's more than six times a day: that's monitoring, not an errand",
      ),
    );
  return { ...leerDias(dias), horas: las };
}

const tocaEseDia = (c, d) =>
  c.fecha
    ? enIso(d) === c.fecha
    : c.mes
      ? c.mes.some((n) => Math.min(n, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()) === d.getDate())
      : c.semana.includes(d.getDay()) && !(c.habiles && festivo(d));
const aLas = (d, minutos) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(minutos / 60), minutos % 60);

/** Busca día por día, hacia adelante (1) o hacia atrás (-1), la primera vez que sirva. Más de un año sin tocar es que ya no toca. */
function buscar(c, ahora, paso) {
  const horas = paso > 0 ? c.horas : [...c.horas].reverse();
  for (let i = 0; i < 400; i++) {
    const d = masDias(ahora, i * paso);
    if (!tocaEseDia(c, d)) continue;
    const vez = horas.map((h) => aLas(d, h)).find((x) => (paso > 0 ? x > ahora : x <= ahora));
    if (vez) return vez;
  }
  return null;
}
export const proxima = (c, ahora = new Date()) => buscar(c, ahora, 1);
export const ultima = (c, ahora = new Date()) => buscar(c, ahora, -1);

const sinRaros = (t) => t.replace(/[\u00a0\u202f]/g, ' ');
export const decirHora = (d) => sinRaros(d.toLocaleTimeString(region(), { hour: 'numeric', minute: '2-digit' }));
export const decirDia = (d) => {
  const t = sinRaros(d.toLocaleDateString(region(), { weekday: 'long', day: 'numeric', month: 'long' }));
  return di(t.replace(',', ''), t);
};
const nombreDelDia = (n) => new Date(2027, 1, n || 7).toLocaleDateString(di('es', 'en'), { weekday: 'long' }); // el 1 de febrero de 2027 es lunes
/** «los lunes y jueves», «de lunes a sábado», «los sábados y domingos». */
function decirDias(dias) {
  const l = [...dias].sort((a, b) => (a || 7) - (b || 7));
  const [de, a] = [nombreDelDia(l[0]), nombreDelDia(l.at(-1))];
  if (l.length === 1) return di(`cada ${de}`, `every ${de}`);
  if (l.length > 2 && l.every((d, i) => !i || (d || 7) === (l[i - 1] || 7) + 1))
    return di(`de ${de} a ${a}`, `${de} to ${a}`);
  return di(
    `los ${enLista(l.map((d) => nombreDelDia(d).replace(/o$/, 'os')))}`,
    `every ${enLista(l.map(nombreDelDia))}`,
  );
}
const enOrdinal = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th')}`;

/** «cada lunes a las 8:00 a. m.», «de lunes a viernes a las 7:00 a. m. y 2:00 p. m.», «el 1 y el 15 de cada mes a la 1:00 p. m.» */
export function decirCuando(c) {
  const horas = c.horas.map((h) => decirHora(aLas(new Date(), h)));
  const hora = di(
    `${Math.floor(c.horas[0] / 60) % 12 === 1 ? 'a la' : 'a las'} ${enLista(horas)}`,
    `at ${enLista(horas)}`,
  );
  const s = c.semana ?? [];
  const dias = c.fecha
    ? di(`el ${decirDia(deIso(c.fecha))}`, `on ${decirDia(deIso(c.fecha))}`)
    : c.mes
      ? di(
          `${enLista(c.mes.map((n) => (n === ULTIMO ? 'el último día' : `el ${n}`)))} de cada mes`,
          `on ${enLista(c.mes.map((n) => (n === ULTIMO ? 'the last day' : `the ${enOrdinal(n)}`)))} of each month`,
        )
      : c.habiles
        ? di('los días hábiles', 'every working day')
        : s.length === 7
          ? di('todos los días', 'every day')
          : decirDias(s);
  return `${dias} ${hora}`;
}

/**
 * Lo que entiende el reloj de un computador: [{ hora, minuto, semana | mes | fecha }]. Es un despertador y nada más: si suena de sobra (el
 * 28 por si era el último día, un festivo), quien decide si tocaba es ultima().
 */
export const alReloj = (c) =>
  c.horas.map((h) => ({
    hora: Math.floor(h / 60),
    minuto: h % 60,
    ...(c.fecha
      ? { fecha: c.fecha }
      : c.mes
        ? { mes: [...new Set(c.mes.flatMap((n) => (n > 28 ? [28, 29, 30, 31] : [n])))] }
        : { semana: c.semana }),
  }));
