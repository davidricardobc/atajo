// Qué se contesta sobre un comando, y en qué orden se mira. Se empieza a leer por `decidirSobre`: cada pregunta está en
// su archivo, y aquí solo queda cuál va antes. Primero, lo que no se deja ni con un sí: leer una llave o firmar por la
// persona. Después, lo de Atajo y lo de ella. Al final, la tabla de lo que publica o borra.
//
// Un comando se puede leer de varias formas (lib/programas.mjs): se miran todas y queda la respuesta más estricta.
//
// EN: What gets answered about a command, and the order it is checked in. Start reading at `decidirSobre`: each question
// has its own file, and only the order lives here. First, what isn't allowed even with a yes: reading a key or signing
// for the person. Then Atajo's own things and the person's. Last, the table of what publishes or deletes. A command can
// be read in more than one way (lib/programas.mjs): all of them are checked, and the strictest answer wins.

import { mandaAfuera } from '../afuera.mjs';
import { encontrarRaiz } from '../comun.mjs';
import { ponerTope } from '../consola.mjs';
import { di } from '../idiomas.mjs';
import { claveCorriente, claveEn, claveSinNombrar, corrientesDePaso } from '../lecturas.mjs';
import { comoRuta, lecturasDe } from '../programas.mjs';
import { olvidarDisco } from '../secretos.mjs';
import { dentroDe, olvidarRutas } from './archivos.mjs';
import { borraDatos, borraDeLaBase } from './borrar.mjs';
import { cambiaElKit } from './cambiar.mjs';
import { correLoQueBaja, quedaCorriendo, vaEscondido, vaLejos } from './computador.mjs';
import { aflojaUnCandado, firmaPorElla, hablaPorElla } from './firmar.mjs';
import { delKit, quitaMateria, soloEstaEscrito } from './kit.mjs';
import { conEsaClave, dejandolos, noVan, porQueNo, sinEsaClave } from './leer.mjs';
import { enBloque, reglaPara } from './reglas.mjs';
import { negar, pedirSi, preguntar } from './respuestas.mjs';

// Guardar un texto con el kit no publica ni lee nada, aunque el texto diga "git push" o ".env".
// Solo vale si la línea completa es ese comando con textos entre comillas simples (literales en Bash y en
// PowerShell), comillas dobles sin variables ni escapes, u opciones sueltas, todo en una línea (fuera de las
// comillas, un salto de línea es otro comando). Cualquier otra cosa se revisa. Borrar no está en la lista.
const CITADO = String.raw`'[^'‘’‚‛]*'|"[^"\\\x60$“”„]*"`;
const SOLO_GUARDA = new RegExp(
  String.raw`^(?!.*--raiz)\s*node[ \t]+(?:\.\/)?scripts\/(?:(?:anotar|diario)\.mjs|memoria\.mjs[ \t]+(?:guardar|buscar|conoce|corregir)|chequeos\.mjs[ \t]+agregar)(?:[ \t]+(?:--[\w-]+=)?(?:${CITADO}|[\w,.:/-]+))*\s*$`,
);

const TOPE_MS = 3000; // de trabajo. El hook tiene 15 segundos: si se pasa, Claude Code bloquea el comando sin decir por qué

export function revisarComando(comando, ps, cwd) {
  olvidarRutas();
  olvidarDisco(cwd);
  ponerTope(TOPE_MS);
  const raiz = encontrarRaiz([cwd]);
  const afloja = aflojaUnCandado(comando);
  if (afloja) return { permissionDecision: 'deny', permissionDecisionReason: afloja };
  if (SOLO_GUARDA.test(comando) && (!raiz || dentroDe('scripts', 'scripts/anotar.mjs', cwd, raiz))) return null;
  let decision = null;
  for (const programas of lecturasDe(comando, ps, cwd)) {
    // de cada forma de leerlo queda la respuesta más estricta
    const esta = decidirSobre(programas, raiz);
    if (esta?.permissionDecision === 'deny') return esta;
    decision ??= esta;
  }
  return decision;
}

/** Lo que se contesta sobre los programas de un comando, o null si no hay nada que decir. */
function decidirSobre(programas, raiz) {
  // Una llave no se lee, ni con un sí
  for (const c of programas) {
    const h = claveEn(c);
    if (h) return negar(h.nombre, h.tipo);
  }
  const pide = (k) =>
    k.repite
      ? { permissionDecision: 'deny', permissionDecisionReason: k.repite }
      : { ...preguntar(k.motivo), ...(k.borra ? { borra: k.borra, porPalabras: k.porPalabras } : {}) };
  // Su firma la pone solo la persona
  for (const c of programas) {
    const k = firmaPorElla(c, raiz);
    if (k) return pide(k);
  }
  programas = programas.filter((c) => !soloEstaEscrito(c, raiz));
  // Lo de Atajo, lo de la persona y su computador
  for (const c of programas) {
    const k = delKit(c, raiz) ?? hablaPorElla(c, raiz) ?? vaLejos(c) ?? borraDeLaBase(c);
    if (k) return pide(k);
  }
  // Lo de aquí en adelante ya mira el disco
  for (const c of programas) {
    const k = cambiaElKit(c, raiz) ?? borraDatos(c, raiz) ?? correLoQueBaja(c) ?? quedaCorriendo(c) ?? quitaMateria(c);
    if (k) return pide(k);
  }
  // Lo que no se lee porque sí: si lo nombra, si está en la carpeta que lee entera o si solo iba a pasar por ahí
  const deEsos = noVan(raiz);
  for (const c of programas) {
    const r = claveCorriente(c, deEsos);
    if (r) return preguntar(porQueNo(r));
  }
  const enteras = programas.map((c) => claveSinNombrar(c, programas)).filter(Boolean);
  if (enteras.some((h) => !h.copia)) return sinEsaClave(enteras.find((h) => !h.copia));
  for (const c of programas) {
    const l = corrientesDePaso(c, programas, deEsos);
    if (l.length) return dejandolos(l);
  }
  // Lo que publica, borra en bloque, descarta o sale de este computador
  for (const c of programas) {
    const escondido = vaEscondido(c);
    if (escondido) return pedirSi(escondido);
    const regla = reglaPara(c);
    if (regla)
      return {
        ...pedirSi(di(...regla.motivo)),
        publica: { enVivo: regla.enVivo, palabras: c.palabras.map(comoRuta), carpeta: c.carpeta },
      };
    const motivo = mandaAfuera(c, programas) || enBloque(c);
    if (motivo) return pedirSi(motivo);
  }
  return enteras.length ? conEsaClave(enteras[0]) : null;
}
