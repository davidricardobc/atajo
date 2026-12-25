// "Lo que hoy es así": los datos sueltos que valen ahora y no están en ningún archivo de la persona. Sus vacaciones, la dirección
// nueva, a cuánto quedó la pechuga. Claude los recibe al empezar cada conversación, así que ayer y hoy dicen lo mismo.
//
// - Un dato vive en un solo lugar. Si ya está en un archivo suyo, se corrige allá (scripts/bandeja.mjs corregir) y no aquí.
// - "Pechuga: $16.800" reemplaza a "Pechuga: $15.600": lo de antes de los dos puntos es de qué se habla.
// - Lo que tiene fecha de salida ("vacaciones del 18 al 29 de enero") deja de mostrarse al otro día. No se borra.
//
// Van en conocimiento/datos.md, una viñeta por dato: "- (2027-01-05, hasta 2027-01-29) Vacaciones: del 18 al 29 de enero".

import fs from 'node:fs';
import { enUnaLinea, fechaHoy, leerTexto, plano, sinPuntoFinal } from './comun.mjs';
import { diaEscrito, fijarDia, sinIso } from './fechas.mjs';
import { di } from './idiomas.mjs';
import { repite } from './iguales.mjs';
import { rutaDe } from './lugares.mjs';

export const DATOS = 'conocimiento/datos.md';
const CABEZA = () =>
  di(
    '# Lo que hoy es así\n\nDatos que valen hoy y no están en otro de tus archivos. Atajo los tiene en cuenta siempre. Corrígelos o bórralos aquí mismo.\n',
    "# What's true today\n\nFacts that hold today and aren't in another file of yours. Atajo always keeps them in mind. Fix or delete them right here.\n",
  );
const LINEA = /^[-*]\s+(?:\((\d{4}-\d{2}-\d{2})(?:,\s*(?:hasta|until)\s+(\d{4}-\d{2}-\d{2}))?\)\s*)?(\S.*)$/;
const VAN = 24; // los más nuevos
const LARGO = 300;

const partir = (l) => {
  const [, desde = '', hasta = '', texto] = LINEA.exec(l) ?? [];
  return texto ? { texto: texto.trim(), desde, hasta } : null;
};
/** De qué habla: "Pechuga: $16.800" habla de la pechuga. '' si no lo dice. */
const deQue = (texto) => plano(/^([^:]{2,48}):\s/.exec(texto)?.[1] ?? '');
/** «Entrega del 9: faltan 5 cajas» y «Entrega del 9, turno: ya son 7» empiezan igual: quizás el de antes ya no es cierto. */
function empiezaIgual(a, b) {
  const [corto, largo] = [
    plano(/^([^:]{2,90}):\s/.exec(a)?.[1] ?? ''),
    plano(/^([^:]{2,90}):\s/.exec(b)?.[1] ?? ''),
  ].sort((x, y) => x.length - y.length);
  return corto.split(' ').length > 1 && largo.startsWith(corto) && !/[\p{L}\p{N}]/u.test(largo[corto.length] ?? '');
}

/** Hasta cuándo vale, si lo dice: "vacaciones del 18 al 29 de enero", "cerrado hasta el lunes". */
function hastaCuando(texto, ahora) {
  const m =
    /(?<!\p{L})(?:hasta|until|through|(?:del?|from)\s+(?:el\s+)?[\p{L}\d\s]{1,24}?\s+(?:al?|to))\s+(?:el\s+)?(.{3,40})$/iu.exec(
      texto,
    );
  const d = m && diaEscrito(m[1], ahora);
  return d && d.faltan >= 0 ? d.dia : '';
}

/**
 * El archivo con ese dato puesto. Si ya había uno de lo mismo, lo reemplaza: `antes` es lo que decía. Con `refina`, cambia el que
 * tenga esas palabras. `idioma`: cómo se le habla, para que las fechas queden como se dicen. `casi`: los que hablan casi de lo mismo y
 * siguen ahí.
 */
export function ponerDato(contenido, dicho, { hasta = '', refina = '', ahora = new Date(), idioma = 'es' } = {}) {
  let texto = sinIso(
    fijarDia(
      sinPuntoFinal(enUnaLinea(dicho))
        .replace(/<!--|-->/g, '')
        .replace(/^(?:[-*#>]+\s+)+/, '')
        .trim(),
      ahora,
    ),
    idioma,
    ahora,
  );
  texto = texto && texto[0].toUpperCase() + texto.slice(1);
  if (!/[\p{L}\p{N}]/u.test(texto)) throw new Error(di('falta el dato', 'the fact is missing'));
  if (texto.length > LARGO)
    throw new Error(
      di(
        `muy largo para un dato (${texto.length} letras, caben ${LARGO}): va en una nota, en la carpeta de lo que se trate`,
        `too long for a fact (${texto.length} characters, ${LARGO} fit): it goes in a note, in the folder it belongs to`,
      ),
    );
  if (hasta && !/^\d{4}-\d{2}-\d{2}$/.test(hasta))
    throw new Error(di('--hasta va así: 2027-01-29', '--hasta goes like this: 2027-01-29'));
  const lineas = (contenido.trim() ? contenido : CABEZA()).replaceAll('\r\n', '\n').trimEnd().split('\n');
  const es = (l) => {
    const d = partir(l)?.texto;
    return (
      Boolean(d) &&
      (refina
        ? plano(d).includes(plano(refina))
        : plano(d) === plano(texto) || Boolean(deQue(texto) && deQue(d) === deQue(texto)))
    );
  };
  const viejas = lineas.filter(es);
  if (refina && viejas.length !== 1)
    throw new Error(
      viejas.length
        ? di(
            `"${refina}" está en ${viejas.length} datos: usa más palabras`,
            `"${refina}" is in ${viejas.length} facts: use more words`,
          )
        : di(`no hay un dato que diga "${refina}"`, `no fact says "${refina}"`),
    );
  const fin = hasta || hastaCuando(texto, ahora);
  const quedan = lineas.filter((l) => !es(l));
  if (!/^[-*]\s/.test(quedan.at(-1) ?? '')) quedan.push('');
  return {
    contenido: `${[...quedan, `- (${fechaHoy(ahora)}${fin ? `, ${di('hasta', 'until')} ${fin}` : ''}) ${texto}`].join('\n').replace(/\n{3,}/g, '\n\n')}\n`,
    texto,
    hasta: fin,
    antes: viejas.map((l) => partir(l).texto).filter((x) => plano(x) !== plano(texto)),
    casi: quedan
      .map((l) => partir(l)?.texto)
      .filter((x) => x && (empiezaIgual(x, texto) || repite(x, texto)))
      .slice(-2),
  };
}

/** Los que hay: [{ texto, desde, hasta }]. Una viñeta sin fecha, que escribió ella, también vale. */
export function leerDatos(raiz) {
  let t = '';
  try {
    t = leerTexto(rutaDe(raiz, DATOS));
  } catch {
    return [];
  }
  return t.split(/\r?\n/).map(partir).filter(Boolean);
}

/** Los que valen hoy, para el inicio de la conversación. '' si no hay. */
export function loQueVale(raiz, ahora = new Date()) {
  if (!fs.existsSync(rutaDe(raiz, DATOS))) return '';
  const hoy = fechaHoy(ahora);
  return leerDatos(raiz)
    .filter((x) => !x.hasta || x.hasta >= hoy)
    .slice(-VAN)
    .map((x) => `- ${x.texto}${x.desde ? ` (${x.desde})` : ''}`)
    .join('\n');
}
