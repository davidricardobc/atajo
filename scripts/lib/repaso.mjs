// Cuándo vuelve cada pregunta. Cajas, como las de Leitner, con un tope por la fecha del examen: entre más cerca, más seguido.
//
// - Lo que se supo vuelve a 1, 3, 7 y 14 días, y nunca después de 4 décimas partes de lo que falta para el examen.
// - Cuenta la primera respuesta del día. Repetir lo que falló, o practicar de más, no cambia nada.
// - Un día saltado no se cobra: lo vencido entra hoy y las nuevas se reparten otra vez en lo que queda.
// - El día antes salen las que ya vio, las más flojas primero, y ninguna nueva.
//
// Lo de cada pregunta: { caja (0 a 4), prox, vez (el último día que contó), primera, fue ('si' | 'medias' | 'no', ese día), ultima (si la repitió),
// vueltas, si: [días] }.
// Los topes (20 nuevas, 60 de repaso, 3 vueltas) son criterio, no ciencia: están aquí para cambiarlos en un solo sitio.

import { deIso, enIso, masDias } from './fechas.mjs';

export const TOPES = { nuevas: 20, repaso: 60, vueltas: 3, sinFecha: 10 };
const BASE = [0, 1, 3, 7, 14];
const SEGUNDOS = 45; // leer, pensar, ver y marcar
export const COMO = ['si', 'medias', 'no'];

export const sumarDias = (dia, n) => enIso(masDias(deIso(dia), n));
/** Días que faltan para el examen, contados en el calendario. null si no hay fecha. */
export const faltan = (hoy, examen) => (examen ? Math.round((deIso(examen) - deIso(hoy)) / 864e5) : null);
const intervalo = (caja, D) => Math.max(1, D === null ? BASE[caja] : Math.min(BASE[caja], Math.ceil((2 * D) / 5)));
export const minutos = (n) => Math.max(1, Math.round((n * SEGUNDOS) / 60));
/** Firme: la última caja, o la supo en tres días distintos. No es una promesa de nota. */
export const firme = (e) => Boolean(e) && (e.caja >= 4 || (e.si?.length ?? 0) >= 3);
export const pideOtra = (e, hoy) => e?.vez === hoy && e.ultima === 'no' && (e.vueltas ?? 0) < TOPES.vueltas;

/** Cómo queda una pregunta después de contestarla. `toca`: estaba en lo de hoy; si no, es práctica de más y se queda igual. */
export function trasContestar(e, como, { hoy, D, toca = true }) {
  if (e?.vez === hoy) return pideOtra(e, hoy) ? { ...e, ultima: como, vueltas: (e.vueltas ?? 0) + 1 } : e;
  if (!toca || (D !== null && D <= 0)) return e;
  const antes = e?.caja ?? 0;
  const caja = como === 'si' ? Math.min(4, antes + 1) : como === 'medias' ? Math.max(1, antes) : 1;
  const dias =
    como === 'si' ? intervalo(caja, D) : como === 'medias' ? Math.max(1, Math.floor(intervalo(caja, D) / 2)) : 1;
  return {
    caja,
    prox: sumarDias(hoy, dias),
    vez: hoy,
    primera: e?.primera ?? hoy,
    fue: como,
    ultima: como,
    vueltas: 0,
    si: como === 'si' ? [...(e?.si ?? []), hoy].slice(-3) : (e?.si ?? []),
  };
}

/** Dos del mismo tema no van seguidas, si se puede: cambiar de tema obliga a pensar cuál es cuál. */
function intercalar(lista, antes = '') {
  const [quedan, van] = [[...lista], []];
  let tema = antes;
  while (quedan.length) {
    const k = Math.max(
      0,
      quedan.findIndex((q) => !q.tema || q.tema !== tema),
    );
    const [q] = quedan.splice(k, 1);
    van.push(q);
    tema = q.tema;
  }
  return van;
}

/**
 * Lo de hoy, en orden: { repaso, nuevas, otraVez, sinVer, sigue }. `preguntas`: [{ n, tema, e }].
 * `otraVez`: las que falló hoy y vuelven al final. `sinVer`: cuántas no alcanzaría a ver antes del examen. `sigue`: el próximo día con algo.
 */
export function loDeHoy(preguntas, { hoy, D }) {
  const vistas = preguntas.filter((q) => q.e?.primera);
  if (D !== null && D <= 0) return { repaso: [], nuevas: [], otraVez: [], sinVer: 0, sigue: '' };
  const deHoy = vistas.filter((q) => q.e.vez === hoy);
  const estrenadas = deHoy.filter((q) => q.e.primera === hoy).length;
  const porVer = preguntas.filter((q) => !q.e?.primera);
  const vispera = D === 1;

  const vencidas = vistas
    .filter((q) => q.e.vez !== hoy && (vispera || (q.e.prox ?? '') <= hoy))
    .sort((a, b) => a.e.caja - b.e.caja || (a.e.prox ?? '').localeCompare(b.e.prox ?? '') || a.n - b.n)
    .slice(0, Math.max(0, TOPES.repaso - (deHoy.length - estrenadas)));
  const repaso = [];
  for (const caja of [0, 1, 2, 3, 4])
    repaso.push(
      ...intercalar(
        vencidas.filter((q) => q.e.caja === caja),
        repaso.at(-1)?.tema,
      ),
    );

  // Las nuevas del día se cuentan con las que había al empezarlo: volver a abrir la página no trae más
  const habia = porVer.length + estrenadas;
  const cupo =
    D === null
      ? TOPES.sinFecha
      : vispera
        ? vistas.some((q) => q.e.primera !== hoy)
          ? 0
          : TOPES.nuevas
        : Math.min(TOPES.nuevas, Math.ceil(habia / (D - 1)));
  const nuevas = intercalar(porVer.slice(0, Math.max(0, cupo - estrenadas)), repaso.at(-1)?.tema);
  const sinVer = D === null ? 0 : vispera ? porVer.length - nuevas.length : Math.max(0, habia - TOPES.nuevas * (D - 1));

  const manana = sumarDias(hoy, 1);
  const vienen = vistas.map((q) => q.e.prox).filter((x) => x > hoy);
  if (porVer.length > nuevas.length && !vispera) vienen.push(manana);
  if (D !== null && D > 1) vienen.push(sumarDias(hoy, D - 1)); // el día antes se repasan todas
  return {
    repaso,
    nuevas,
    otraVez: vistas.filter((q) => pideOtra(q.e, hoy)),
    sinVer,
    sigue: vispera ? '' : (vienen.sort()[0] ?? ''),
  };
}

/** Para practicar de más: las que ya vio, las más flojas primero. Si no ha visto ninguna, las primeras. */
export const deMas = (preguntas, { cuantas = 20 } = {}) => {
  const vistas = preguntas
    .filter((q) => q.e?.primera)
    .sort((a, b) => a.e.caja - b.e.caja || (a.e.vez ?? '').localeCompare(b.e.vez ?? '') || a.n - b.n);
  return (vistas.length ? vistas : preguntas).slice(0, cuantas);
};
