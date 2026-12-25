// Lo que no se lee porque sí: el archivo donde la persona anotó sus claves («claves del banco.txt») y los que pidió no leer.
// Lo que se lee le llega a Claude. Si alguien nombra uno, se pregunta. Si solo iban a pasar por ahí, se sigue sin él y Claude
// sabe cuál no miró: así le dice a la persona dónde buscar, en vez de «no está».
//
// Una llave de verdad (.env, llave.pem) no se lee ni preguntando. Cuándo un comando lee una lo sabe lib/lecturas.mjs.
//
// EN: What needs a reason to be read: the file where the person wrote down their passwords ("bank passwords.txt") and the
// ones they asked not to read. Whatever is read reaches Claude. If one is named, the guard asks. If a search was only passing
// through, it goes on without that file and Claude knows which one it skipped, so it can tell the person where to look
// instead of "it isn't there". A real key (.env, key.pem) isn't read even with a yes. lib/lecturas.mjs knows when a command
// reads one.

import fs from 'node:fs';
import path from 'node:path';
import { estaAparte } from '../bandeja.mjs';
import { encontrarRaiz } from '../comun.mjs';
import { esCarpeta } from '../consola.mjs';
import { di, enLista } from '../idiomas.mjs';
import { deLaBusqueda, enOtroEquipo } from '../lecturas.mjs';
import { losDe, nombreDeClaves, olvidarDisco } from '../secretos.mjs';

/** Una llave: ni con un sí. */
export function negar(candidato, tipo) {
  const cual = path.basename(String(candidato).replace(/\\/g, '/'));
  return {
    repite: di(
      `Atajo bloqueó el acceso a ${cual}: los archivos ${tipo} guardan secretos y no se leen, muestran ni editan desde el agente. Si necesitas un valor, pídele a la persona que lo configure a mano.`,
      `Atajo blocked access to ${cual}: ${tipo} files hold secrets, and the agent does not read, show or edit them. If you need a value, ask the person to set it by hand.`,
    ),
  };
}

export const noLeer = (ruta) =>
  di(
    `va a leer «${path.basename(ruta).slice(0, 80)}», y le pediste no leerlo`,
    `it will read "${path.basename(ruta).slice(0, 80)}", and you asked it not to`,
  );
export const conClaves = (ruta) =>
  di(
    `«${path.basename(ruta).slice(0, 80)}» parece guardar claves, y lo que se lea de ahí le llega a Claude`,
    `"${path.basename(ruta).slice(0, 80)}" looks like it holds passwords, and whatever is read from it goes to Claude`,
  );

/** Los archivos corrientes que no se leen porque sí: donde anotó sus claves, y los que pidió no leer. */
export const noVan = (raiz) => {
  const aparte = raiz ? estaAparte(raiz) : () => false;
  return (r) => nombreDeClaves(r) || aparte(r);
};
export const porQueNo = (r) => (nombreDeClaves(r) ? conClaves(r) : noLeer(r));
const cuales = (l) =>
  enLista(
    l.map((r) =>
      di(
        `«${r.slice(0, 80)}» (${nombreDeClaves(r) ? 'parece guardar claves' : 'pidió no leerlo'})`,
        `"${r.slice(0, 80)}" (${nombreDeClaves(r) ? 'looks like it holds passwords' : 'they asked not to read it'})`,
      ),
    ),
  );
const siEstaAhi = () =>
  di(
    'Si lo que busca puede estar ahí, dile en cuál mirar: no digas que no existe',
    "If what they're looking for could be in there, tell them which file to check: don't say it doesn't exist",
  );

/** Iba a pasar por ellos sin que nadie se los pidiera: se devuelve para repetirlo sin esos, y a la persona no se le pregunta nada. */
export function dejandolos(l) {
  const uno = l[0].replaceAll("'", '?');
  return {
    repite: di(
      `No corrió: también pasaría por ${cuales(l)}. Repítelo sin eso (grep --exclude='${uno}', rg -g '!${uno}', -Exclude '${uno}' en PowerShell) o nombra los archivos que sí. ${siEstaAhi()}.`,
      `It didn't run: it would also go through ${cuales(l)}. Run it again without that (grep --exclude='${uno}', rg -g '!${uno}', -Exclude '${uno}' in PowerShell) or name the files you do want. ${siEstaAhi()}.`,
    ),
  };
}

/** Lo mismo con una llave de verdad (.env, llave.pem) que está en la carpeta que iba a leer entera. */
export function sinEsaClave({ donde, clave }) {
  const nombre = path.posix.basename(clave);
  const menos = /\s/.test(nombre) ? '' : `--exclude='${nombre.replace(/^\.env.*/, '.env*')}'`;
  return {
    repite: di(
      `No corrió: leería todos los archivos de ${donde === '.' ? 'esta carpeta' : donde}, también ${clave}. Repítelo en una carpeta concreta, con un filtro (--include=*.md)${menos && ` o sin esa clave (${menos})`}.`,
      `It didn't run: it would read every file in ${donde === '.' ? 'this folder' : donde}, ${clave} included. Run it again on one specific folder, with a filter (--include=*.md)${menos && ` or without that key (${menos})`}.`,
    ),
  };
}

/** Si en vez de leer esa carpeta la va a copiar (cp -r), se pregunta. */
export const conEsaClave = ({ donde, clave }) => ({
  motivo: di(
    `va a copiar todos los archivos de ${donde === '.' ? 'esta carpeta' : donde}, también ${clave}. Dale una carpeta concreta o deja la clave por fuera`,
    `it will copy every file in ${donde === '.' ? 'this folder' : donde}, ${clave} included. Give it one specific folder or leave the key out`,
  ),
});

/** Con la herramienta de leer o la de buscar. El archivo nombrado se pregunta; una búsqueda que solo pasaría por él sigue sin él, y Claude lo sabe. */
export function alLeer(herramienta, datos, cwd) {
  const ruta = path.resolve(cwd, String(datos.file_path ?? datos.path ?? '.'));
  const raiz = encontrarRaiz([cwd]);
  const deEsos = noVan(raiz);
  if (!esCarpeta(ruta)) return deEsos(ruta) && fs.existsSync(ruta) ? { motivo: porQueNo(ruta) } : null;
  if (herramienta !== 'Grep' || datos.output_mode !== 'content') return null; // las demás solo dicen nombres
  olvidarDisco(cwd);
  const { si, pasa } = deLaBusqueda(datos.glob);
  const l = [...new Set([...losDe(ruta, { es: deEsos, alcanza: pasa })].map((r) => path.basename(r)))];
  if (!l.length) return null;
  if (si.some(deEsos)) return { motivo: porQueNo(l[0]) };
  const menos = l.map((n) => `!${n.replace(/[^\p{L}\p{N}._-]+/gu, '*')}`); // el espacio y la coma parten el comodín
  return {
    updatedInput: { ...datos, glob: [datos.glob, ...menos].filter(Boolean).join(' ') },
    additionalContext: `${di(`La búsqueda no miró ${cuales(l.slice(0, 6))}`, `The search did not look in ${cuales(l.slice(0, 6))}`)}. ${siEstaAhi()}.`,
  };
}

/** En Windows, lo que mira en otro computador de la red. */
export function vaLejos(c) {
  const donde = process.platform === 'win32' && enOtroEquipo(c)?.slice(0, 200);
  return donde
    ? {
        motivo: di(
          `va a mirar en otro computador de la red (${donde}), y para entrar Windows le manda tu usuario y una huella de tu clave. Dale sí solo si conoces ese computador`,
          `it will look on another computer in the network (${donde}), and to get in Windows sends it your user name and a fingerprint of your password. Say yes only if you know that computer`,
        ),
      }
    : null;
}
