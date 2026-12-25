// Los archivos que toca un comando: en qué carpeta caen, y qué pasa si los cambia o los borra.
//
// - Los programas de Atajo corren sin preguntar, así que cambiarlos se pregunta. Vale lo mismo escribir en uno, copiarle otro
//   encima, borrarlo o mover la carpeta que lo tiene. También los ajustes que dicen qué corre.
// - Lo de la persona no está en git: lo que se borra de ahí no vuelve. Vaciar un archivo o sacarlo de Atajo cuenta igual.
//   Moverlo a archivo/ no, porque se puede deshacer. Tampoco lo que el git de un proyecto ya tiene guardado tal como está.
//
// EN: The files a command touches: which folder they land in, and what happens if it changes or deletes them. Atajo's own
// programs run without asking, so changing one does ask: writing to it, copying another over it, deleting it or moving the
// folder that holds it all count the same, and so do the settings that say what runs. The person's files aren't in git, so
// what gets deleted there doesn't come back. Emptying a file or moving it out of Atajo counts the same. Moving it to archive/
// doesn't, because that can be undone, and neither does what a project's own git already holds just as it is.

import fs from 'node:fs';
import path from 'node:path';
import { esSuelto } from '../bandeja.mjs';
import { aTiempo, CON_VALOR_PS, esCarpeta, esDeRed, rutaReal } from '../consola.mjs';
import { di } from '../idiomas.mjs';
import { EN_LA_RAIZ, EN_LA_RAIZ_ANTES, lugar } from '../lugares.mjs';
import { comoRuta, limpia, queEscribe, tiene, traslado } from '../programas.mjs';
import { expandir } from '../secretos.mjs';

// ---------- Dónde cae una ruta ----------

const igual = (x) => (process.platform === 'linux' ? x : x.toLowerCase()); // en Windows y en Mac, SCRIPTS es scripts
const reales = new Map(); // lo que ya se le preguntó al disco en este comando
/** Cada comando mira el disco de nuevo: el anterior pudo cambiarlo. */
export const olvidarRutas = () => reales.clear();

/** La ruta sin enlaces ni nombres cortos. Si no existe, la de la carpeta más cercana que sí. */
function sinEnlaces(x) {
  if (!reales.has(x)) {
    aTiempo();
    let r = x;
    if (!esDeRed(x))
      try {
        r = fs.realpathSync.native(x);
      } catch {
        if (path.dirname(x) !== x) r = path.join(sinEnlaces(path.dirname(x)), path.basename(x));
      }
    reales.set(x, r);
  }
  return reales.get(x);
}

/** Por dónde va una ruta dentro de otra: '' si es la misma, null si queda afuera o no se sabe. */
function dentro(padre, hija) {
  if (!padre || !hija) return null;
  for (const real of [(x) => x, sinEnlaces]) {
    const rel = path.relative(igual(real(padre)), igual(real(hija)));
    if (!/^\.\.(?:[\\/]|$)/.test(rel) && !path.isAbsolute(rel)) return rel;
  }
  return null;
}
export const dentroDe = (carpetaDelKit, ruta, desde, raiz) =>
  dentro(path.join(raiz, carpetaDelKit), rutaReal(ruta, desde && sinEnlaces(desde)));

// ---------- Qué hace un programa con ellos ----------

// En el modo que acepta ediciones, estos corren sin preguntar.
export const BORRAN = /^(?:rm|unlink|shred|truncate|del|erase|remove-item|ri|clear-content|clc)$/;
const ESCRIBEN = /^(?:tee|tee-object|touch|set-content|sc|add-content|ac|out-file|new-item|ni)$/;
const MUEVEN = /^(?:mv|move|move-item|mi|ren|rename-item|rni)$/;
const COPIAN = /^(?:cp|copy|copy-item|cpi|ln|install)$/;
/** Lo que se le da a un programa, sin sus opciones ni el texto que escribe en un archivo. */
function argumentos(c) {
  const texto = new Set(c.ps && ESCRIBEN.test(c.programa) ? queEscribe(c).texto : []);
  return c.palabras.map(comoRuta).filter((w, j, todas) => {
    if (j <= c.desde || !w || texto.has(j) || (w.startsWith('-') && !c.citadas.has(j))) return false;
    let k = j;
    while (c.comas.has(k - 1)) k--; // -Exclude a, b: los dos son de -Exclude
    return !(c.ps && CON_VALOR_PS.test(todas[k - 1] ?? ''));
  });
}

// Los que corren un programa escrito ahí mismo: python -c '…', node -e '…'
const CORRE_CODIGO = /^(?:python[\d.]*|py|node|deno|bun|perl|ruby|php)$/i;
const entreComillas = (codigo) => [...codigo.matchAll(/(['"`])([\p{L}\p{N} ._\-\\/:()&]{1,300})\1/gu)].map((m) => m[2]);

const AQUI_MISMO = /^\.{1,2}[\\/]?$/;

// ---------- Cambiar los programas de Atajo ----------

// Lo que corre sin preguntar, o lo que abre un script de Atajo, y los ajustes que dicen qué corre.
const CORREN = [
  '.claude/agents/guardian.md',
  'scripts',
  '.claude/settings.json',
  '.claude/settings.local.json',
  'plantillas/memoria',
  'plantillas/red',
  'plantillas/revisor',
  'plantillas/tablero',
];

/** Dónde queda cada cosa que se copia o se mueve, como [ruta de origen o null, ruta final o null si no se sabe el nombre]. */
function llegadas({ de, a, justo, lista }, c) {
  const destino = a === null ? null : rutaReal(a, c.carpeta && sinEnlaces(c.carpeta));
  if (!destino) return [];
  const carpeta = !justo && (de.length !== 1 || /[\\/]$/.test(a) || esCarpeta(destino));
  return de.flatMap((w) => {
    const nombre = path.posix.basename(w.replace(/\\/g, '/'));
    const comodin = /[*?[]/.test(nombre);
    const suContenido = lista && !comodin && esCarpeta(rutaReal(w, c.carpeta)); // gci x | Copy-Item
    if (!carpeta && !suContenido) return [[rutaReal(w, c.carpeta), destino]];
    if (comodin || suContenido || /^\.{0,2}$/.test(nombre)) {
      // x/* o x/.: cae lo que haya adentro
      const adentro = comodin ? expandir(w, c) : expandir(`${w}/*`, { carpeta: c.carpeta, ps: true });
      return adentro.length || rutaReal(w, c.carpeta)
        ? adentro.map((r) => [r, path.join(destino, path.basename(r))])
        : [[null, null]];
    }
    return [[rutaReal(w, c.carpeta), /[$`]/.test(nombre) ? null : path.join(destino, nombre)]];
  });
}

// Lo que escribe un programa escrito ahí mismo: fs.writeFileSync('scripts/x.mjs', …), open('scripts/x.mjs', 'w'), [IO.File]::WriteAllText("scripts/x.mjs", …)
const ESCRIBE_CON_CODIGO =
  /\b(?:writeFile|appendFile|copyFile|createWriteStream|cpSync|rename|write_text|write_bytes|shutil\.(?:copy|move))\w*\s*\(|\bopen\s*\([^)]*,\s*(?:mode\s*=\s*)?['"][wax]/;
const ESCRIBE_CON_NET = /^\[(?:system\.)?io\.file\]::(?:write|append|create|copy|move|replace|openwrite)/i;
/** Lo que corre sin preguntar no se cambia sin preguntar, tampoco copiando encima la carpeta que lo tiene. */
export function cambiaElKit(c, raiz) {
  if (!raiz) return null;
  const zonas = CORREN.map((z) => path.join(raiz, z));
  const real = (w) => rutaReal(w, c.carpeta && sinEnlaces(c.carpeta));
  const llega = (w) => (/[*?[]/.test(w) ? expandir(w, c) : [real(w)]);
  const adentro = (r) => zonas.some((z) => dentro(z, r) !== null);
  const edita = /^(?:sed|perl)$/.test(c.programa) && tiene(c, String.raw`-(?!-)[a-zA-Z]*i\S*|--in-place\S*`);
  let cual = [
    ...c.destinos.map(comoRuta),
    ...(edita || BORRAN.test(c.programa) || ESCRIBEN.test(c.programa) ? argumentos(c) : []),
  ].findLast((w) => llega(w).some(adentro));
  if (c.programa === 'dd')
    cual ??= c.palabras.map((w) => /^of=(.+)/.exec(comoRuta(w))?.[1]).find((w) => w && adentro(real(w)));
  // Entre las comillas de un programa hay archivos y hay frases: cuenta lo que termina como un archivo y cae en una carpeta que existe
  const esArchivo = (w) => {
    const r = real(w);
    return (
      r &&
      adentro(r) &&
      (zonas.some((z) => dentro(z, r) === '') ||
        (/^(?:[a-z]:)?[^:]*[^\s.:]\.[a-z]\w{0,7}$/i.test(w) && fs.existsSync(path.dirname(r))))
    );
  };
  if (CORRE_CODIGO.test(c.programa) && ESCRIBE_CON_CODIGO.test(c.codigo || c.linea))
    cual ??= entreComillas(c.codigo || c.linea).find(esArchivo);
  if (ESCRIBE_CON_NET.test(c.programa))
    cual ??= c.hijos
      ?.flatMap((x) => x.palabras)
      .map(limpia)
      .find(esArchivo);
  const mueve = MUEVEN.test(c.programa);
  if (!cual && (mueve || COPIAN.test(c.programa))) {
    const van = traslado(c);
    if (mueve) cual = van.de.find((w) => llega(w).some((r) => adentro(r) || zonas.some((z) => dentro(r, z) !== null)));
    const entera = mueve || tiene(c, c.ps ? '-(?:r|re\\w*)' : '-(?!-)\\w*[aRr]\\w*|--(?:recursive|archive)', 'i');
    const cambia = ([origen, queda]) => {
      if (queda === null)
        return (
          adentro(real(van.a)) ||
          zonas.some((z) => {
            const rel = dentro(real(van.a), z);
            return rel !== null && (entera || (rel === path.basename(rel) && z.endsWith('.json')));
          })
        ); // un archivo suelto no reemplaza una carpeta
      return (
        adentro(queda) ||
        zonas.some((z) => {
          const rel = dentro(queda, z);
          return rel && (origen === null || fs.existsSync(path.join(origen, rel)));
        })
      );
    };
    cual ??= llegadas(van, c).some(cambia) ? van.a : null;
  }
  if (!cual) return null;
  const que = AQUI_MISMO.test(cual) ? di('los archivos de Atajo', "Atajo's own files") : cual;
  return {
    motivo: di(
      `va a cambiar ${que}. Los scripts de Atajo corren sin preguntar, así que cambiarlos sí se pregunta`,
      `it will change ${que}. Atajo's scripts run without asking, so changing them does need your OK`,
    ),
  };
}

// ---------- Borrar lo de la persona ----------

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
