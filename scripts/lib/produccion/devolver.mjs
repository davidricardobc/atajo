// Volver a la versión sana. Es la red, no el plan: solo se usa cuando un cambio pasó las pruebas, al guardián y al
// ensayo, y aun así dañó producción, o cuando la persona pide quitarlo. No se da por hecho: después de volver se mira
// la página otra vez.
//
// EN: Going back to the healthy version. This is the safety net, not the plan: it is used only when a change got past
// the tests, the guardian and the rehearsal and still broke production, or when the person asks to take it out. The
// page is checked again afterwards.

import { di } from '../idiomas.mjs';
import { pareceClave } from '../secretos.mjs';
import { apuntarSi } from './apuntes.mjs';
import { cola, corta, correr, deGit, git, ramaDeAhora } from './comandos.mjs';
import { guardar, INTENTOS } from './lista.mjs';
import { quedoSana } from './salud.mjs';
import { enElEnsayo, porqueNoSalio } from './textos.mjs';

/** El commit que lo deshace ya está en la rama: se cortó después de hacerlo. */
const yaDeshecho = (f, commit) =>
  git(f.carpeta, 'log', '--format=%b', `${commit}..${f.rama}`).sale.includes(`This reverts commit ${commit}`);

/** Vuelve a la versión sana y confirma que volvió. Devuelve '' o qué le sigue pasando. */
async function devolver(f, commit, retoma) {
  const { carpeta, rama, remoto } = f;
  if (ramaDeAhora(carpeta) !== rama) deGit(carpeta, 'switch', rama);
  // El comando rápido va primero y git queda igual enseguida. Si esto ya se había cortado no se repite: dos vueltas
  // atrás pueden caer en la versión mala
  if (f.volver && !retoma) await correr(f.volver, carpeta, { minutos: 15 });

  const r = yaDeshecho(f, commit) ? { ok: true } : git(carpeta, 'revert', '--no-edit', commit);
  if (!r.ok) {
    git(carpeta, 'revert', '--abort');
    return di(
      `no pude deshacer el commit ${corta(commit)}: ${r.error}`,
      `I couldn't undo commit ${corta(commit)}: ${r.error}`,
    );
  }
  if (remoto) {
    const empuje = git(carpeta, 'push', remoto, rama);
    if (!empuje.ok) return di(`el arreglo no subió: ${empuje.error}`, `the fix didn't go up: ${empuje.error}`);
  }
  if (f.desplegar && (retoma || !f.volver)) {
    const d = await correr(f.desplegar, carpeta, { minutos: 15 });
    if (!d.ok) {
      return di(
        `al volver, el despliegue falló: ${cola(d.sale, 400)}`,
        `going back, the deploy failed: ${cola(d.sale, 400)}`,
      );
    }
  }
  return quedoSana(f, deGit(carpeta, 'rev-parse', rama));
}

/**
 * Lo que el servidor dejó escrito al fallar, si la firma dice dónde está. Se copia antes de volver, y rápido:
 * producción está mala.
 */
async function elRegistro(f) {
  if (!f.registro) return '';
  const { sale } = await correr(f.registro, f.carpeta, { minutos: 1 / 3, callado: true });
  const renglones = sale.split('\n').filter((l) => l.trim() && !pareceClave(l));
  // El mismo error una y otra vez, con otra hora: con el último basta
  const sinNumeros = renglones.map((l) => l.replace(/\d+/g, '#').trim());
  const limpio = renglones.filter((_, i) => !sinNumeros.includes(sinNumeros[i], i + 1)).join('\n');
  return limpio && `\n${di('El registro', 'The log')}:\n${limpio}`;
}

/**
 * Un cambio llegó a producción y la dañó, o la persona pidió quitarlo (`fuera`). Con `retoma`, el programa se había
 * cortado volviendo.
 * Devuelve { mal } con lo que pasó, y { sigueMal } si ni al volver quedó sana.
 */
export async function volverALaSana(raiz, f, c, loQuePaso, { fuera = false, retoma = false } = {}) {
  const detalle = loQuePaso + (fuera || retoma ? '' : await elRegistro(f));
  const volvio = c.subio;
  // si se corta volviendo, al retomar se termina de volver
  Object.assign(c, { estado: 'subiendo', volviendo: { detalle, fuera } });
  guardar(raiz, f, c);
  const sigueMal = await devolver(f, volvio, retoma);

  delete c.volviendo;
  delete c.paso;
  delete c.subio;
  delete c.revisado; // lo corregido se revisa otra vez
  c.estado = 'falta';
  if (sigueMal || !fuera) c.intentos.push({ commit: c.commit, cuando: Date.now(), detalle });
  if (sigueMal) return quedoMala(raiz, f, c, { detalle, sigueMal, volvio });
  delete f.emergencia;
  return fuera ? quedoQuitado(raiz, f, c, { detalle, volvio }) : quedoPorCorregir(raiz, f, c, { detalle, volvio });
}

/** Ni al volver quedó sana: nada más sube hasta recuperarla. */
function quedoMala(raiz, f, c, { detalle, sigueMal, volvio }) {
  f.emergencia = c.n;
  guardar(raiz, f, c);
  aSuRama(f, c);
  apuntarSi(
    raiz,
    f,
    c,
    di(
      `dañó producción y al volver sigue mal: ${sigueMal}`,
      `it broke production and it's still bad after going back: ${sigueMal}`,
    ),
    { volvio },
  );
  return { mal: detalle, sigueMal };
}

function quedoQuitado(raiz, f, c, { detalle, volvio }) {
  Object.assign(c, { estado: 'apartada', porque: detalle, fuera: true });
  guardar(raiz, f, c);
  apuntarSi(raiz, f, c, di('se quitó, y producción quedó sana', 'it was taken out, and production is healthy'), {
    volvio,
  });
  return { mal: detalle, apartada: true };
}

/** Volvió bien. Se corrige y se intenta otra vez, hasta que se acaben los intentos. */
function quedoPorCorregir(raiz, f, c, { detalle, volvio }) {
  const van = c.intentos.length;
  const apartada = van >= INTENTOS;
  if (apartada) Object.assign(c, { estado: 'apartada', porque: porqueNoSalio(c) });
  f.empujones = 0;
  guardar(raiz, f, c);
  if (!apartada) aSuRama(f, c);
  apuntarSi(
    raiz,
    f,
    c,
    di(
      `dañó producción y volvió a la versión sana (intento ${van})`,
      `it broke production and went back to the healthy version (attempt ${van})`,
    ),
    { volvio },
  );
  return { mal: detalle, van, ensayos: enElEnsayo(c), apartada };
}

const aSuRama = (f, c) => c.rama && git(f.carpeta, 'switch', '--quiet', c.rama);
