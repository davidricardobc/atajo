// Lo último antes de preguntarle a la persona. Si va a borrar algo de la memoria, que la pregunta muestre qué es. Si Claude
// publica por su cuenta y no hay nada firmado, se le devuelve una vez, con el camino de la firma.
//
// Hace falta pocas veces: guardia.mjs lo carga cuando ya va a preguntar por una de esas dos cosas.
//
// EN: The last step before asking the person. If something is about to be deleted from memory, the question shows what it
// is. If Claude is publishing on its own and nothing is signed, it goes back once, with the way to sign. It is rarely
// needed: guardia.mjs loads it when it is about to ask about one of those two.

import { encontrarRaiz } from '../comun.mjs';
import { di } from '../idiomas.mjs';

/** Antes de borrar algo de la memoria, la pregunta muestra qué es. Pregunta siempre: detrás de este comando puede venir otro. */
export async function loQueBorra({ borra, porPalabras }, cwd) {
  try {
    const { encontrar, leerMemoria } = await import('../memoria.mjs');
    const cosas = leerMemoria(encontrarRaiz([cwd]));
    let cosa = cosas.find((c) => c.id === borra || c.chequeo === borra);
    if (!cosa && porPalabras && !/[$`]/.test(borra)) {
      try {
        cosa = encontrar(
          cosas.filter((c) => c.puede.includes('borrar')),
          borra,
        );
      } catch (e) {
        if (e.parecidas?.length)
          return di(
            `«${borra.slice(0, 80)}» está en ${e.parecidas.length} cosas que sabe de ti: te las va a mostrar, sin borrar ninguna`,
            `“${borra.slice(0, 80)}” is in ${e.parecidas.length} things it knows about you: it will show them to you, without deleting any`,
          );
      }
    }
    return cosa
      ? `${di('va a borrar de lo que sabe de ti', 'it will delete this from what it knows about you')}: «${`${cosa.titulo ? `${cosa.titulo}: ` : ''}${cosa.texto}`.replace(/\s+/g, ' ').slice(0, 300)}»`
      : null;
  } catch {
    return null;
  }
}

/** Claude publica por su cuenta y no hay nada firmado: se lo devuelve una vez, con el camino (lib/pide-subir.mjs). */
export async function primeroPorFirma(publica, { cwd, session_id: sesion }) {
  try {
    const { primeroLaFirma, saleConElPush, tocaLaFirma } = await import('../pide-subir.mjs');
    if (tocaLaFirma(encontrarRaiz([cwd]), sesion, publica.enVivo || saleConElPush(publica))) return primeroLaFirma();
  } catch (e) {
    (await import('../fallas.mjs')).apuntarFalla(encontrarRaiz([cwd]), 'guardia, la firma', e); // sin eso, se le pregunta a ella
  }
  return null;
}
