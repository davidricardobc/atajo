// Borrar algo de la memoria es borrarlo de verdad: sus copias dentro de Atajo también se van.
// - La red se arma otra vez, porque cada regla aprendida es una neurona con su texto.
// - La copia con que scripts/anotar.mjs deshace guarda archivos enteros: las que traen ese texto se vacían.
// Lo que ya es historia (el diario, las decisiones, las entrevistas) no se toca: se dice dónde más está escrito.

import fs from 'node:fs';
import path from 'node:path';
import { enUnaLinea, KIT, leerTexto, listarArchivos, plano, rutaRelativa } from './comun.mjs';
import { rutaDe } from './lugares.mjs';

const HISTORIA = ['bitacora', 'decisiones', 'entrevistas'];
const MAX_ARCHIVOS = 400;
const MAX_LUGARES = 4;

function quitarDeshacer(raiz, archivo, texto) {
  const ruta = path.join(raiz, '.atajo', 'anotar-antes.json');
  let copias;
  try {
    copias = [JSON.parse(leerTexto(ruta))].flat();
  } catch {
    return;
  }
  // En el archivo una regla puede ir en varias líneas; aquí llega en una.
  const junto = (t) => (t ?? '').replace(/\s+/g, ' ');
  // Sin su huella no se puede aplicar: si alguien deshace esa anotación, este archivo se queda como está y se avisa.
  for (const copia of copias)
    for (const a of copia.archivos || [])
      if (a.ruta === archivo || [a.antes, a.agrego].some((t) => junto(t).includes(junto(texto))))
        Object.assign(a, { antes: '', despues: '', agrego: '' });
  fs.writeFileSync(ruta, `${JSON.stringify(copias)}\n`, 'utf8');
}

async function rehacerRed(raiz) {
  if (!fs.existsSync(path.join(raiz, '.atajo', 'red', 'red.json'))) return [];
  try {
    const [{ leerRed }, { construirRed }] = await Promise.all([import('../red.mjs'), import('./red-pagina.mjs')]);
    construirRed(raiz, leerRed(raiz), { kit: KIT });
    return [];
  } catch {
    return ['.atajo/red/'];
  }
}

/** Quita las copias de algo que se acaba de borrar. Devuelve dónde más está escrito, como 'mis-cosas/bitacora/diario/2026-12-01.md:12'. */
export async function olvidar(raiz, { archivo, texto }) {
  quitarDeshacer(raiz, archivo, texto);
  const quedan = await rehacerRed(raiz);
  const buscado = plano(enUnaLinea(texto)).slice(0, 120);
  if (buscado.length < 12) return quedan; // con dos palabras saldría en todas partes
  const archivos = HISTORIA.flatMap((c) =>
    listarArchivos(rutaDe(raiz, c), { extensiones: ['.md'] }).slice(-MAX_ARCHIVOS),
  );
  for (const f of archivos) {
    leerTexto(f)
      .split(/\r?\n/)
      .forEach((l, i) => {
        if (plano(l).includes(buscado)) quedan.push(`${rutaRelativa(raiz, f)}:${i + 1}`);
      });
    if (quedan.length >= MAX_LUGARES) break;
  }
  return quedan.slice(0, MAX_LUGARES);
}
