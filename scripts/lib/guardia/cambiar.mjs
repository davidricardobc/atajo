// Cambiar los programas de Atajo, o los ajustes que dicen qué corre. Como corren sin preguntar, cambiarlos se pregunta.
// Vale lo mismo escribir en uno, copiarle otro encima, borrarlo o mover la carpeta que lo tiene.
//
// EN: Changing Atajo's own programs, or the settings that say what runs. They run without asking, so changing them does
// ask. Writing to one, copying another over it, deleting it or moving the folder that holds it all count the same.

import fs from 'node:fs';
import path from 'node:path';
import { esCarpeta, rutaReal } from '../consola.mjs';
import { di } from '../idiomas.mjs';
import { comoRuta, limpia, tiene, traslado } from '../programas.mjs';
import { expandir } from '../secretos.mjs';
import {
  AQUI_MISMO,
  argumentos,
  BORRAN,
  COPIAN,
  CORRE_CODIGO,
  dentro,
  entreComillas,
  ESCRIBEN,
  MUEVEN,
  sinEnlaces,
} from './archivos.mjs';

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
