// @ts-check
// Volver a la versión sana. Es la red, no el plan: solo se usa cuando un cambio pasó las pruebas, al guardián y al
// ensayo, y aun así dañó producción, o cuando la persona pide quitarlo. No se da por hecho: después de volver se mira
// la página otra vez.
//
// EN: Going back to the healthy version. This is the safety net, not the plan: it is used only when a change got past
// the tests, the guardian and the rehearsal and still broke production, or when the person asks to take it out. The
// page is checked again afterwards.

/** @import { Cambio, Firma, Resultado, Vuelta } from './tipos.mjs' */

import { di } from '../idiomas.mjs';
import { pareceClave } from '../secretos.mjs';
import { apuntarSi } from './apuntes.mjs';
import { cola, corta, correr, deGit, git, ramaDeAhora } from './comandos.mjs';
import { conFirma, losNumeros } from './encima.mjs';
import { cambiar, guardar, INTENTOS } from './lista.mjs';
import { quedoSana } from './salud.mjs';
import { enElEnsayo, porqueNoSalio } from './textos.mjs';

/**
 * El commit que lo deshace ya está en la rama: se cortó después de hacerlo.
 * @param {Firma} f
 */
const yaDeshecho = (f, commit) =>
  git(f.carpeta, 'log', '--format=%b', `${commit}..${f.rama}`).sale.includes(`This reverts commit ${commit}`);

/**
 * Deshace ese commit, y nada más.
 * @param {Firma} f
 */
function deshacer(f, commit) {
  if (yaDeshecho(f, commit)) return '';
  const r = git(f.carpeta, 'revert', '--no-edit', commit);
  if (r.ok) return '';
  git(f.carpeta, 'revert', '--abort');
  return di(
    `no pude deshacer el commit ${corta(commit)}: ${r.error}`,
    `I couldn't undo commit ${corta(commit)}: ${r.error}`,
  );
}

/**
 * Pone otra vez, completa, la versión que estaba sana. Es un commit nuevo hacia adelante: la historia no se toca.
 * @param {Firma} f
 */
function ponerLaDeAntes(f, sana) {
  const { carpeta, rama } = f;
  if (git(carpeta, 'diff', '--quiet', sana, rama).ok) return ''; // se cortó después de ponerla
  const que = di(`Vuelve a la versión sana ${corta(sana)}`, `Back to the healthy version ${corta(sana)}`);
  const nuevo = deGit(carpeta, 'commit-tree', `${sana}^{tree}`, '-p', rama, '-m', que, '-m', conFirma(f));
  const r = git(carpeta, 'merge', '--ff-only', '--quiet', nuevo);
  if (r.ok) return '';
  return di(
    `no pude poner la versión ${corta(sana)}: ${r.error}`,
    `I couldn't put version ${corta(sana)} back: ${r.error}`,
  );
}

/**
 * Vuelve a la versión sana y confirma que volvió. Devuelve '' o qué le sigue pasando.
 * @param {Firma} f
 */
async function devolver(f, commit, { retoma, entera }) {
  const { carpeta, rama, remoto } = f;
  if (ramaDeAhora(carpeta) !== rama) deGit(carpeta, 'switch', rama);
  // El comando rápido va primero y git queda igual enseguida. Devuelve una sola versión: sirve si ese fue el último
  // en salir. Si esto ya se había cortado no se repite: dos vueltas atrás pueden caer en la versión mala
  const rapido = f.volver && !retoma && deGit(carpeta, 'rev-parse', rama) === commit;
  if (rapido) await correr(f.volver, carpeta, { minutos: 15 });

  const noPudo = entera ? ponerLaDeAntes(f, entera.a) : deshacer(f, commit);
  if (noPudo) return noPudo;
  if (remoto) {
    const empuje = git(carpeta, 'push', remoto, rama);
    if (!empuje.ok) return di(`el arreglo no subió: ${empuje.error}`, `the fix didn't go up: ${empuje.error}`);
  }
  if (f.desplegar && !rapido) {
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
 * @param {Firma} f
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
 * Los que salieron con él porque iban encima vuelven a la lista, y se revisan otra vez. Devuelve cuáles.
 * @param {Firma} f
 */
function otraVezPorSubir(raiz, f, { a, salen }) {
  if (!git(f.carpeta, 'diff', '--quiet', a, f.rama).ok) return []; // no se pudo poner esa versión: siguen donde estaban
  const seFue = (commit) => commit && !git(f.carpeta, 'merge-base', '--is-ancestor', commit, a).ok;
  cambiar(raiz, (hoy) => {
    for (const x of hoy.lista) {
      if (seFue(x.enVivo)) delete x.enVivo;
      if (!salen.includes(x.n)) continue;
      x.estado = 'falta';
      delete x.subio;
      delete x.revisado;
    }
  });
  return salen;
}

/**
 * Un cambio llegó a producción y la dañó, o sale por otra razón: la persona pidió quitarlo (`fuera`), o producción
 * está sana (`sana`) y sale para mejorarlo. Con `entera`, se vuelve a la versión completa de antes, porque otros van
 * encima. Con `retoma`, el programa se había cortado volviendo.
 * Devuelve { mal } con lo que pasó, y { sigueMal } si ni al volver quedó sana.
 * @param {string} raiz
 * @param {Firma} f
 * @param {Cambio} c
 * @param {string} loQuePaso
 * @param {Vuelta} [vuelta]
 * @returns {Promise<Resultado>}
 */
export async function volverALaSana(raiz, f, c, loQuePaso, { fuera, sana, entera, retoma } = {}) {
  const detalle = loQuePaso + (fuera || sana || retoma ? '' : await elRegistro(f));
  const volvio = c.subio;
  const juntos = (c.con ?? []).map((x) => x.n);
  // si se corta volviendo, al retomar se termina de volver
  Object.assign(c, { estado: 'subiendo', volviendo: { detalle, fuera, sana, entera } });
  guardar(raiz, f, c);
  const sigueMal = await devolver(f, volvio, { retoma, entera });
  const salen = entera ? otraVezPorSubir(raiz, f, entera) : [];

  if (juntos.length) sePartio(raiz, f, c, juntos, detalle);
  delete c.volviendo;
  delete c.con;
  delete c.paso;
  delete c.subio;
  delete c.adelante;
  delete c.revisado; // lo corregido se revisa otra vez
  delete c.hoja; // y si el guardián contesta tarde sobre este, ya no cuenta
  c.estado = 'falta';
  if (!juntos.length && !sana && (sigueMal || !fuera)) {
    c.intentos.push({ commit: c.commit, cuando: Date.now(), detalle });
  }
  const paso = { detalle, volvio, salen, juntos };
  if (sigueMal) return quedoMala(raiz, f, c, { ...paso, sigueMal, sana });
  delete f.emergencia;
  if (juntos.length) return laTandaPorCorregir(raiz, f, c, { ...paso, juntos: [...juntos, c.n] });
  if (fuera) return quedoQuitado(raiz, f, c, paso);
  return sana ? quedoParaMejorar(raiz, f, c, paso) : quedoPorCorregir(raiz, f, c, paso);
}

/**
 * Una tanda dañó producción y no se sabe cuál de ellos fue: a ninguno se le cuenta el intento, todos se revisan otra vez
 * sabiendo qué pasó, y desde ahí van de a uno.
 * @param {Firma} f
 * @param {Cambio} c
 * @param {number[]} juntos
 */
function sePartio(raiz, f, c, juntos, detalle) {
  f.deAUno = { cuales: [...juntos, c.n], detalle };
  cambiar(raiz, (hoy) => {
    for (const x of hoy.lista.filter((y) => juntos.includes(y.n))) {
      delete x.revisado;
      delete x.hoja;
    }
  });
}

/**
 * @param {Firma} f
 * @param {Cambio} c
 * @returns {Resultado}
 */
function laTandaPorCorregir(raiz, f, c, { detalle, volvio, juntos }) {
  f.empujones = 0;
  guardar(raiz, f, c);
  aSuRama(f, c);
  apuntarSi(
    raiz,
    f,
    c,
    di(
      `salió con otros (${losNumeros(juntos)}), juntos dañaron producción y volvió a la versión sana`,
      `it went out with others (${losNumeros(juntos)}), together they broke production, and it went back to the healthy version`,
    ),
    { volvio },
  );
  return { mal: detalle, juntos };
}

/**
 * Ni al volver quedó sana: nada más sube hasta recuperarla.
 * @param {Firma} f
 * @param {Cambio} c
 */
function quedoMala(raiz, f, c, { detalle, sigueMal, sana, volvio, salen, juntos }) {
  f.emergencia = juntos[0] ?? c.n; // de una tanda, se empieza por el primero
  guardar(raiz, f, c);
  aSuRama(f, c);
  apuntarSi(
    raiz,
    f,
    c,
    sana
      ? di(`salió, y sin él producción quedó mal: ${sigueMal}`, `it came out, and production went bad: ${sigueMal}`)
      : di(
          `dañó producción y al volver sigue mal: ${sigueMal}`,
          `it broke production and it's still bad after going back: ${sigueMal}`,
        ),
    { volvio },
  );
  return { mal: detalle, sigueMal, sana, salen, juntos: juntos.length ? [...juntos, c.n] : undefined, n: f.emergencia };
}

/**
 * Estaba sana y salió para mejorarlo: no es un daño, y no gasta un intento.
 * @param {Firma} f
 * @param {Cambio} c
 * @returns {Resultado}
 */
function quedoParaMejorar(raiz, f, c, { volvio, salen }) {
  f.empujones = 0;
  guardar(raiz, f, c);
  aSuRama(f, c);
  apuntarSi(
    raiz,
    f,
    c,
    di('salió para mejorarlo, y producción sigue sana', 'it came out to be improved, and production is healthy'),
    { volvio },
  );
  return { salio: 'mejorar', salen };
}

const sinLosDeEncima = (salen) =>
  salen.length
    ? di(
        `. Con él salieron ${losNumeros(salen)}, que iban encima`,
        `. ${losNumeros(salen)} came out with it, being on top`,
      )
    : '';

/**
 * @param {Firma} f
 * @param {Cambio} c
 * @returns {Resultado}
 */
function quedoQuitado(raiz, f, c, { detalle, volvio, salen }) {
  Object.assign(c, { estado: 'apartada', porque: detalle, fuera: true });
  guardar(raiz, f, c);
  const quedo = di('se quitó, y producción quedó sana', 'it was taken out, and production is healthy');
  apuntarSi(raiz, f, c, quedo + sinLosDeEncima(salen), { volvio });
  return { salio: 'quitar', apartada: true, salen };
}

/**
 * Volvió bien. Se corrige y se intenta otra vez, hasta que se acaben los intentos.
 * @param {Firma} f
 * @param {Cambio} c
 */
function quedoPorCorregir(raiz, f, c, { detalle, volvio, salen }) {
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
    ) + sinLosDeEncima(salen),
    { volvio },
  );
  return { mal: detalle, van, ensayos: enElEnsayo(c), apartada, salen };
}

/**
 * @param {Firma} f
 * @param {Cambio} c
 */
const aSuRama = (f, c) => c.rama && git(f.carpeta, 'switch', '--quiet', c.rama);
