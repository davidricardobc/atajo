// Lo que se borra y no vuelve: los archivos de la persona, que no están en git, y los datos de una base. Vaciar un archivo
// o sacarlo de Atajo cuenta igual. Moverlo a archivo/ no, porque se puede deshacer. Tampoco lo que el git de un proyecto
// ya tiene guardado tal como está.
//
// EN: What gets deleted and doesn't come back: the person's files, which aren't in git, and the data in a database.
// Emptying a file or moving it out of Atajo counts the same. Moving it to archive/ doesn't, because that can be undone.
// Neither does what a project's own git already holds just as it is.

import fs from 'node:fs';
import path from 'node:path';
import { esSuelto } from '../bandeja.mjs';
import { BORRA_DATOS } from '../conectores.mjs';
import { rutaReal } from '../consola.mjs';
import { di } from '../idiomas.mjs';
import { EN_LA_RAIZ, EN_LA_RAIZ_ANTES, lugar } from '../lugares.mjs';
import { comoRuta, limpia, queEscribe, tiene, traslado } from '../programas.mjs';
import {
  AQUI_MISMO,
  argumentos,
  BORRAN,
  COPIAN,
  CORRE_CODIGO,
  dentro,
  dentroDe,
  entreComillas,
  ESCRIBEN,
  MUEVEN,
} from './archivos.mjs';

// ---------- Lo de la persona ----------

// No dicen nada: > x, echo "" > x, cat /dev/null > x, $null > x, Set-Content x ''
const NADA = /^(?::|true|echo|printf|cat|type|write-output|-[en]+|\/dev\/null|nul|\$null|\\n|)$/i;
const callado = (c, palabras) =>
  !c.datos &&
  palabras.every((w) => NADA.test(limpia(w))) &&
  !c.hijos?.length &&
  (!c.recibe || callado(c.recibe, c.recibe.palabras.slice(c.recibe.desde)));
/** Los archivos que un programa deja vacíos. Con >> o -Append no se pierde lo que había. */
function vacia(c) {
  if (!/^(?:set-content|sc|out-file)$/.test(c.programa))
    return callado(c, c.palabras.slice(c.desde)) ? c.destinos.filter((w, j) => !c.agregan.has(j)).map(comoRuta) : [];
  const { ruta, texto } = queEscribe(c);
  return !tiene(c, '-app\\w*', 'i') &&
    callado(
      c,
      texto.map((j) => c.palabras[j]),
    )
    ? ruta.map((j) => comoRuta(c.palabras[j]))
    : [];
}

/**
 * ¿Lo tiene el git de un proyecto, tal como está ahora? Entonces borrarlo se puede deshacer. Lo nuevo, lo cambiado y lo que git no mira, no.
 * Lo dice el índice de ese proyecto. Se lee sin correr git, porque los ajustes de un proyecto pueden hacerle correr otro programa.
 */
function estaEnGit(ruta, raiz) {
  let d = ruta && path.dirname(ruta);
  while (d && dentro(raiz, d) && !fs.existsSync(path.join(d, '.git'))) d = path.dirname(d);
  if (!d || !dentro(raiz, d)) return false; // el git de Atajo no guarda los datos de la persona
  try {
    const { size, mtimeMs } = fs.statSync(ruta);
    const indice = fs.readFileSync(path.join(d, '.git', 'index'));
    const nombre = Buffer.from(path.relative(d, ruta).replace(/\\/g, '/'));
    // Antes de cada nombre van la fecha (54 bytes atrás), el tamaño (26) y el largo del nombre (2). Después, un cero.
    for (let i = indice.indexOf(nombre, 74); i !== -1; i = indice.indexOf(nombre, i + 1)) {
      if (indice[i + nombre.length] !== 0 || (indice.readUInt16BE(i - 2) & 0xfff) !== Math.min(nombre.length, 0xfff))
        continue;
      return indice.readUInt32BE(i - 26) === size && indice.readUInt32BE(i - 54) === Math.floor(mtimeMs / 1000);
    }
  } catch {
    /* sin índice, o en otra parte: no se sabe */
  }
  return false;
}

// sed -i '1,$d' x, y lo que borra desde un programa escrito ahí mismo: shutil.rmtree('mis-cosas'), [IO.File]::Delete("bandeja/x")
const BORRA_CON_SED = /\s-(?!-)[a-zA-Z]*i\S*\s[^]*(?:[\d$\/\s;'"])d(?=['";}\s]|$)/;
const BORRA_CON_CODIGO =
  /\b(?:rmtree|rmSync|rmdirSync|unlinkSync|unlink|rmdir|removedirs|truncateSync)\s*\(|\bos\.remove\s*\(|\bfs(?:\.promises)?\.rm\s*\(/;
const DATOS = [...EN_LA_RAIZ, ...Object.keys(EN_LA_RAIZ_ANTES)]; // y donde estaban antes de la 1.0, por si no se han mudado
/** Los datos de la persona no están en git: lo que se borra de ahí, se vacía o se saca del kit no vuelve. Un temporal que crea y borra el mismo comando todavía no existe. */
export function borraDatos(c, raiz) {
  if (!raiz) return null;
  const existe = (w) => /[*?[]/.test(w) || fs.existsSync(rutaReal(w, c.carpeta));
  const suelto = (w) => {
    const [uno] = (dentroDe('.', w, c.carpeta, raiz) ?? '').split(/[\\/]/);
    return Boolean(uno) && !/[*?[]/.test(uno) && esSuelto(uno) && fs.existsSync(path.join(raiz, uno));
  }; // lo que soltó en la carpeta principal
  const esDato = (w) =>
    (DATOS.some((d) => dentroDe(d, w, c.carpeta, raiz) !== null) || suelto(w)) &&
    existe(w) &&
    !estaEnGit(rutaReal(w, c.carpeta), raiz);
  let [hace, cual] = [['borrar', 'delete'], BORRAN.test(c.programa) ? argumentos(c).find(esDato) : null];
  if (!cual && c.programa === 'sed' && BORRA_CON_SED.test(c.linea))
    [hace, cual] = [['borrar renglones de', 'delete lines from'], argumentos(c).find(esDato)];
  if (!cual && CORRE_CODIGO.test(c.programa) && BORRA_CON_CODIGO.test(c.codigo || c.linea))
    cual = entreComillas(c.codigo || c.linea).find(esDato);
  if (!cual && /^\[(?:system\.)?io\.(?:file|directory)\]::delete$/i.test(c.programa))
    cual = c.hijos
      ?.flatMap((x) => x.palabras)
      .map(limpia)
      .find(esDato);
  if (!cual && (c.destinos.length || ESCRIBEN.test(c.programa)))
    [hace, cual] = [['vaciar', 'empty'], vacia(c).find(esDato)];
  if (MUEVEN.test(c.programa) || COPIAN.test(c.programa)) {
    const { de, a, sabidas } = traslado(c);
    const sale = (w) => dentroDe('.', w.replace(/(?<=[^$`])[$`][\s\S]*$/, ''), c.carpeta, raiz) === null; // archivo/$hoy está en archivo/
    if (MUEVEN.test(c.programa) && sabidas.some(sale))
      [hace, cual] = [['sacar del kit', 'move out of Atajo'], de.find(esDato)];
    if (a !== null && de.some((w) => /^(?:\/dev\/null|nul)$/i.test(w)) && esDato(a))
      [hace, cual] = [['vaciar', 'empty'], a];
  }
  if (!cual) return null;
  const que = AQUI_MISMO.test(cual) ? di('lo que hay en esta carpeta', 'what is in this folder') : cual;
  return {
    motivo: di(
      `va a ${hace[0]} ${que}. Tus datos no están en git: lo que se borra no vuelve. Moverlo a ${lugar(raiz, 'archivo')}/ sí se puede deshacer`,
      `it will ${hace[1]} ${que}. Your data is not in git: what gets deleted does not come back. Moving it to ${lugar(raiz, 'archivo')}/ can be undone`,
    ),
  };
}

// ---------- Una base de datos ----------

const BASE_DE_DATOS =
  /^(?:psql|mysql|mariadb|sqlite3?|mongosh?|redis-cli|sqlcmd|duckdb|turso|clickhouse(?:-client)?|cqlsh|bq)$/i;
const POR_OTRO =
  /(?:^|\s)(?:d1\s+execute|supabase\s+db|pg:psql|exec(?:\s+-\S+)*\s+\S+\s+(?:psql|mysql|mongosh?|redis-cli))(?=\s)/i;
const LA_REINICIA =
  /(?:^|\s)(?:prisma\s+migrate\s+reset|prisma\s+db\s+push\s.*--(?:force-reset|accept-data-loss)|supabase\s+db\s+reset|db:(?:drop|reset|wipe)|migrate:(?:fresh|reset|refresh)|manage\.py\s+flush|schema:drop|d1\s+delete)(?=\s|$)/i;
/** Borrar datos de una base: psql -c 'DROP TABLE …', prisma migrate reset. */
export function borraDeLaBase(c) {
  const todo = [...c.palabras, ...(c.recibe?.palabras ?? [])].join(' ');
  if (/^(?:git|gh|echo|grep|rg)$/i.test(c.programa)) return null; // solo lo nombran
  return LA_REINICIA.test(todo) || ((BASE_DE_DATOS.test(c.programa) || POR_OTRO.test(todo)) && BORRA_DATOS.test(todo))
    ? {
        motivo: di(
          'va a borrar datos de una base de datos, y eso no se devuelve sin una copia',
          'it will delete data from a database, and without a backup there is no way back',
        ),
      }
    : null;
}
