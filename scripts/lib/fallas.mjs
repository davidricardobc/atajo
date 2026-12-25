// Lo que falla por dentro sin que nadie lo vea. Los ganchos de Atajo no frenan a la persona cuando algo sale mal: siguen como
// si nada. Eso está bien para ella y mal para quien tiene que arreglarlo, así que aquí queda escrito qué falló, dónde y cuándo.
// Es un archivo de este computador, no sale de aquí y no crece sin fin.
//
// EN: What fails inside without anyone seeing it. Atajo's hooks don't stop the person when something goes wrong: they carry on as
// if nothing happened. That's right for them and wrong for whoever has to fix it, so what failed, where and when is written here.
// It's a file on this computer, it never leaves, and it doesn't grow forever.

import fs from 'node:fs';
import path from 'node:path';

const TOPE = 200_000; // en letras: unas mil fallas. Al pasarse queda la mitad más nueva
export const dondeLasFallas = (raiz) => path.join(raiz, '.atajo', 'fallas.log');

/** Deja escrita una falla. Nunca lanza: si ni eso se puede, no hay a quién contarle. */
export function apuntarFalla(raiz, donde, error, ahora = new Date()) {
  if (!raiz) return;
  try {
    const archivo = dondeLasFallas(raiz);
    fs.mkdirSync(path.dirname(archivo), { recursive: true });
    if (fs.existsSync(archivo) && fs.statSync(archivo).size > TOPE) {
      const viejas = fs.readFileSync(archivo, 'utf8');
      fs.writeFileSync(archivo, viejas.slice(viejas.indexOf('\n', viejas.length / 2) + 1));
    }
    fs.appendFileSync(archivo, `${ahora.toISOString()} ${donde}: ${error?.stack ?? error}\n`);
  } catch {
    /* no hay dónde escribirla */
  }
}
