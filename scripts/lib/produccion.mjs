// @ts-check
// Hasta producción: la persona firma una lista cerrada de cambios (lib/firmas.mjs) y Atajo los sube, sin
// preguntarle en cada uno. Lo que cuida producción está aquí, en un programa, y no en lo que Claude recuerde.
// `subirlo`, abajo, es la receta completa. Se usa lo que se firmó: los comandos quedan copiados en la firma, y
// cambiar un archivo después no los cambia. Pagar, leer claves y escribirle a un cliente no están aquí ni firmando.
//
// EN: All the way to production: the person signs a closed list of changes (lib/firmas.mjs) and Atajo ships them
// without asking on each one. What protects production lives here, in a program, not in what Claude
// remembers. `subirlo`, below, is the whole recipe. It uses what was signed: the commands are copied into the
// signature, and editing a file later does not change them.
//
// Las piezas, en lib/produccion/ (the pieces):
//   listo, propuesta        si se puede, y lo que ella lee antes de firmar (what they read before signing)
//   lista                   la lista firmada y quién la puede tocar (the signed list)
//   cambio, veredicto       la rama, la hoja y lo que dijo el guardián (branch, review sheet, verdict)
//   tanda                   varios que se leen, se ensayan y salen juntos (several that ship together)
//   ensayar, por-pr         la copia, o el PR para una persona del equipo (the rehearsal, the PR)
//   salud, devolver, encima si la página está sana, volver si no, y qué va encima (health, going back, what's on top)
//   seguir, oir, sin-nadie  que no se detenga; «firmo», «para» y «sigue»; un permiso que nadie contesta
//                           (keep going; "I sign", "stop" and "go on"; a permission nobody answers)
//   como-va, textos         cómo se cuenta (how it is told)
//   apuntes, comandos       lo que queda escrito, y cómo se corre un comando (the log, running commands)

/** @import { Cambio, Firma, Junto, Resultado } from './produccion/tipos.mjs' */

import { leerFirma, sinSuFirmo } from './firmas.mjs';
import { di } from './idiomas.mjs';
import { apuntarSi } from './produccion/apuntes.mjs';
import { alDia, elCambio, laRama } from './produccion/cambio.mjs';
import {
  corta,
  correr,
  deGit,
  DIA,
  git,
  porGuardar,
  ramaDeAhora,
  segundos,
  sinGuardar,
  volverALaRama,
} from './produccion/comandos.mjs';
import { volverALaSana } from './produccion/devolver.mjs';
import { conFirma, losDeEncima, losNumeros, versionDeAntes } from './produccion/encima.mjs';
import { ensayar, yaNoSale } from './produccion/ensayar.mjs';
import {
  andando,
  cambiar,
  esperar,
  FINAL,
  guardar,
  laQue,
  libre,
  ocupando,
  repararCorte,
  sigueVigente,
  siguiente,
} from './produccion/lista.mjs';
import { dejarEnUnPr } from './produccion/por-pr.mjs';
import { quedoSana, queLePasa } from './produccion/salud.mjs';
import { deAUno, loFrena, losDeAbajo, noVanJuntos, ponerLoSuyo } from './produccion/tanda.mjs';
import { enPalabras, loQueQuedo, noLoAcepto, yaEsta } from './produccion/textos.mjs';

export { empezar, revisar } from './produccion/cambio.mjs';
export { alEmpezar, comoVa } from './produccion/como-va.mjs';
export { apartar, cerrar, firmada, pausar, siguiente } from './produccion/lista.mjs';
export { estaListo } from './produccion/listo.mjs';
export { alOirla } from './produccion/oir.mjs';
export { bloqueParaFirmar, leerHasta, proponer } from './produccion/propuesta.mjs';
export { queLePasa } from './produccion/salud.mjs';
export { queSigue } from './produccion/seguir.mjs';
export { siNadieContesta } from './produccion/sin-nadie.mjs';
export { apuntarVeredicto } from './produccion/veredicto.mjs';

// ---------- Subir ----------

/**
 * Sube un cambio, con los que tenga debajo y todavía no hayan salido. Si juntos no se puede, sube los que sí: lo que va
 * debajo del que no pasa, o de a uno hasta encontrar cuál es.
 * Devuelve { arriba }, { pr }, { no }, { espera }, { mal, van } o { mal, sigueMal }.
 * @param {string} raiz
 * @param {number | string} n
 * @param {{ rama?: string, mensaje?: string }} [pide]
 * @returns {Promise<Resultado>}
 */
export async function subir(raiz, n, pide = {}) {
  const r = await deUnaVez(raiz, n, pide);
  if (!r.separa) return r;
  /** @type {Resultado} */
  let ultimo = {};
  const salieron = [];
  for (const m of r.separa) {
    ultimo = await subir(raiz, m);
    salieron.push(...(ultimo.salieron ?? []), ...(ultimo.arriba ? [m] : []));
    if (!ultimo.arriba) return { ...ultimo, n: ultimo.n ?? m, salieron };
  }
  return r.deAUno ? { ...ultimo, salieron: salieron.slice(0, -1) } : { ...r, salieron };
}

/**
 * Una pasada completa por la receta. `mensaje` es el del commit, cuando el repo no acepta como título lo que se firmó.
 * @param {string} raiz
 * @param {number | string} n
 * @param {{ rama?: string, mensaje?: string }} pide
 * @returns {Promise<Resultado>}
 */
async function deUnaVez(raiz, n, { rama, mensaje }) {
  let f;
  try {
    f = andando(raiz);
  } catch (e) {
    return { no: e.message };
  }
  const no = sinSuFirmo(f);
  if (no) return { no };
  const c = laQue(f, n);
  if (mensaje?.trim()) c.mensaje = mensaje.trim(); // queda en la firma: sirve también si hay que repetirlo
  return ocupando(raiz, f, c, async () => {
    try {
      return await subirlo(raiz, f, c, rama);
    } catch (e) {
      if (c.estado !== 'subiendo') return { no: e.message + repararCorte(f) };
      return {
        no: di(
          `se cortó a la mitad (${e.message}). Córrelo otra vez: mira qué alcanzó a salir y termina`,
          `it was cut off halfway (${e.message}). Run it again: it checks what got out and finishes`,
        ),
      };
    }
  });
}

/**
 * La receta. Cada paso contesta null si se puede seguir, o lo que hay que decir si hasta ahí llegó. Producción no se
 * toca antes del 7, salvo para terminar lo que quedó a medias.
 * EN: The recipe. Each step returns null to go on, or what to say if this is as far as it gets. Production isn't
 * touched before step 7, except to finish something left halfway.
 * @param {Firma} f
 * @param {Cambio} c
 */
async function subirlo(raiz, f, c, pedida) {
  // 1. ¿Le toca? Si la vez pasada se cortó a la mitad, primero se termina eso
  const pendiente = noLeToca(f, c) ?? (await terminarLoCortado(raiz, f, c));
  if (pendiente) return pendiente;
  // Si un ensayo tocó producción, no sale ninguno más hasta que se firme otra vez
  if (f.ensayar && f.ensayoNo) return esperar(raiz, f, c, f.ensayoNo);

  // 2. El cambio es el mismo que leyó, o está leyendo, el guardián, y no trae una clave ni algo que espere otro sí
  const revisado = loRevisado(f, c, pedida);
  if ('no' in revisado) return revisado;
  if (revisado.espera) return esperar(raiz, f, c, revisado.espera, revisado.salida);

  // 3. Producción está sana antes de tocarla: si no, después no se sabría quién la dañó
  const mala = await yaEstabaMala(f);
  if (mala) return mala;

  // 4. Las pruebas corren sobre el cambio junto a lo último de producción, que es lo que de verdad va a salir
  alDia(f);
  const junto = juntar(raiz, f, c, revisado);
  if ('no' in junto) return junto;
  const sube = { ...revisado, ...junto };
  const prueba = await correr(f.pruebas, f.carpeta, { mas: { CI: '1' } });
  if (!prueba.ok) return noPasoLasPruebas(f, c, sube, prueba);

  // 5. El ensayo en una copia, si firmó dónde
  const noPaso = f.ensayar ? await ensayar(raiz, f, c, sube) : null;
  if (noPaso) return noPaso;

  // 6. Sin el «pasa» del guardián no sale. Si todavía está leyendo, se le espera
  const sinEl = await esperarAlGuardian(raiz, f, c);
  if (sinEl) return noSale(f, sube.rama, sinEl, c);

  // 7. Sale: como un PR para una persona del equipo, o a producción
  if (f.porPr) return dejarEnUnPr(raiz, f, c, { ...sube, prueba });
  const noSubio = alRemoto(raiz, f, c, sube);
  if (noSubio) return noSubio;

  // 8. Se despliega y se mira. Si no queda sana, vuelve sola a la versión de antes
  return desplegarYMirar(raiz, f, c);
}

/**
 * @param {Firma} f
 * @param {Cambio} c
 */
function noLeToca(f, c) {
  if (FINAL.has(c.estado)) return { no: yaEsta(c) };
  const mala = f.emergencia;
  if (mala && mala !== c.n) {
    return {
      no: di(
        `producción está mala desde el ${mala}: primero hay que recuperarla (corrige el ${mala} y súbelo)`,
        `production has been broken since ${mala}: it has to be recovered first (fix ${mala} and ship it)`,
      ),
    };
  }
  const otra = f.lista.find((x) => x.estado === 'subiendo');
  if (otra && otra.n !== c.n) {
    return {
      no: di(
        `el ${otra.n} quedó a medias: termínalo primero (subir ${otra.n})`,
        `${otra.n} was left halfway: finish it first (ship ${otra.n})`,
      ),
    };
  }
  return null;
}

const DIJO_QUE_NO = () =>
  di(
    'el guardián dijo que no pasa: corrige lo que encontró y mándalo a revisar otra vez',
    "the guardian said it doesn't pass: fix what it found and send it for review again",
  );
const suVeredicto = (c, commit = c.commit) => (commit && c.revisado?.commit === commit ? c.revisado : null);

const PACIENCIA = 10 * 60; // segundos
/**
 * Espera lo que diga el guardián de este commit, y de los que salen con él. Devuelve '' si pasan, o por qué no sale.
 * EN: Waits for the verdict on this exact commit, and on the ones that ship with it. Returns '' if they pass, or why it
 * doesn't go out.
 * @param {Firma} f
 * @param {Cambio} c
 */
async function esperarAlGuardian(raiz, f, c) {
  const suyos = () => {
    const lista = leerFirma(raiz, 'produccion')?.lista ?? [];
    return [...(c.con ?? []), c].map(({ n }) => suVeredicto(lista.find((x) => x.n === n) ?? {}));
  };
  if (suyos().every((x) => x?.pasa)) return '';
  for (let i = 0; !suyos().every(Boolean) && i < PACIENCIA; i++) await segundos(1);
  guardar(raiz, f, c); // trae lo que apuntó su gancho
  const dijeron = suyos();
  const dijo = dijeron.find((x) => x?.pasa === false) ?? (dijeron.every(Boolean) ? dijeron[0] : null);
  if (!dijo) {
    return di(
      'el guardián no contestó en diez minutos, y sin él no sale. Mándalo a revisar otra vez',
      "the guardian didn't answer in ten minutes, and nothing goes out without it. Send it for review again",
    );
  }
  return dijo.pasa ? yaNoSale(raiz, f) : DIJO_QUE_NO(); // mientras se esperaba, la persona pudo pedir que parara
}

/**
 * El commit que aprobó el guardián, o el que está leyendo, con lo que trae y con los que salen con él. { no } si falta
 * algo.
 * @param {Firma} f
 * @param {Cambio} c
 * @returns {{ no: string } | (Omit<Junto, 'antes' | 'nuevo'> & { espera?: string, salida?: string })}
 */
function loRevisado(f, c, pedida) {
  const falta = porGuardar(f);
  if (falta) return { no: falta };
  const deAbajo = losDeAbajo(f, c);
  const no = noVanJuntos(f, c, deAbajo);
  if (no) return { no };
  const abajo = [];
  for (const x of deAbajo) {
    const suyo = loDeUno(f, x, x.rama);
    if ('no' in suyo) return loFrena([...deAbajo, c], x, suyo);
    if (suyo.espera) return loFrena([...deAbajo, c], x, { no: suyo.espera });
    abajo.push({ n: x.n, ...suyo });
  }
  const suyo = loDeUno(f, c, pedida);
  return 'no' in suyo ? loFrena([...deAbajo, c], c, suyo) : { ...suyo, abajo };
}

/**
 * @param {Firma} f
 * @param {Cambio} c
 * @returns {{ no: string } | (Omit<Junto, 'antes' | 'nuevo' | 'abajo'> & { espera?: string, salida?: string })}
 */
function loDeUno(f, c, pedida) {
  const rama = laRama(f, c, pedida);
  const commit = deGit(f.carpeta, 'rev-parse', rama);
  const loTiene = c.hoja && c.commit === commit; // se lo mandaron, y todavía no contesta
  if (!suVeredicto(c, commit) && !loTiene) {
    return {
      no: di(
        `falta que lo revise el guardián en su última versión (${corta(commit)}): node scripts/produccion.mjs ` +
          `revisar ${c.n}`,
        `the guardian has to review its latest version (${corta(commit)}): node scripts/produccion.mjs review ${c.n}`,
      ),
    };
  }
  if (suVeredicto(c, commit)?.pasa === false) return { no: DIJO_QUE_NO() };
  const { base, encima, archivos, llave, espera, salida } = elCambio(f, c, rama);
  if (!archivos.length) return { no: di('esa rama no cambia nada', 'that branch changes nothing') };
  if (llave) return { no: di(`el cambio lleva una clave (${llave})`, `the change has a key in it (${llave})`) };
  return { rama, commit, archivos, espera, salida, base: encima ? base : undefined };
}

/** @param {Firma} f */
async function yaEstabaMala(f) {
  if (f.emergencia || (f.porPr && !f.ensayar)) return null; // este viene a recuperarla, o nada llega a producción
  const mal = await queLePasa(f.sana, { segura: true });
  return mal
    ? {
        no: di(
          `producción ya está mala antes de tocarla: ${mal}. Si fue el último que subió, node ` +
            'scripts/produccion.mjs volver N',
          `production is already broken before touching it: ${mal}. If it was the last one shipped, node ` +
            'scripts/produccion.mjs rollback N',
        ),
      }
    : null;
}

/**
 * El cambio en un solo commit sobre lo último de producción, suelto: es lo que se prueba y lo que va a salir. Los que
 * van debajo, primero, cada uno en el suyo.
 * @param {Firma} f
 * @param {Cambio} c
 * @param {Omit<Junto, 'antes' | 'nuevo'>} revisado
 * @returns {{ no: string } | { antes: string, nuevo: string }}
 */
function juntar(raiz, f, c, revisado) {
  const { carpeta } = f;
  const { abajo = [] } = revisado;
  const antes = deGit(carpeta, 'rev-parse', f.rama);
  // Si el programa se corta de aquí en adelante, se sabe a qué volver; y si esa versión venía mala, a esa no se vuelve
  Object.assign(c, { antes, veniaMala: Boolean(f.emergencia) });
  delete c.con;
  guardar(raiz, f, c);
  deGit(carpeta, 'switch', '--quiet', '--detach', antes);
  const con = [];
  for (const { n, ...x } of abajo) {
    const uno = ponerUno(f, laQue(f, n), x);
    if ('no' in uno) {
      const tanda = [...abajo.map((y) => laQue(f, y.n)), c];
      return loFrena(tanda, laQue(f, n), uno);
    }
    con.push({ n, subio: uno.nuevo });
  }
  if (con.length) c.con = con;
  const este = ponerUno(f, c, revisado);
  if (!('no' in este)) return { antes, ...este };
  return con.length ? loFrena([...abajo.map((y) => laQue(f, y.n)), c], c, este) : este;
}

/**
 * Pone un cambio, en un solo commit, encima de lo que haya abierto.
 * @param {Firma} f
 * @param {Cambio} c
 * @param {{ rama: string, commit: string, base?: string }} suyo
 * @returns {{ no: string } | { nuevo: string }}
 */
function ponerUno(f, c, { rama, commit, base }) {
  const { carpeta } = f;
  // Si se hizo encima de otro de la lista, solo lo suyo: lo de abajo ya está
  const puso = base ? ponerLoSuyo(f, c, { base, commit }) : git(carpeta, 'merge', '--squash', rama);
  if (!puso.ok) {
    return noSale(
      f,
      rama,
      di(
        `choca con lo que ya está en producción. Ponlo al día en su rama (git merge ${f.rama}), arregla el ` +
          'choque y repite la revisión',
        `it clashes with what's already in production. Bring its branch up to date (git merge ${f.rama}), solve ` +
          'the clash and get it reviewed again',
      ),
    );
  }
  if (git(carpeta, 'diff', '--cached', '--quiet').ok) {
    return noSale(
      f,
      rama,
      di(
        'ya estaba en producción: no hay nada nuevo que subir',
        'it was already in production: there is nothing new to ship',
      ),
    );
  }
  const revisado = di(`Revisado en ${corta(commit)}.`, `Reviewed at ${corta(commit)}.`);
  const probado = deGit(carpeta, 'write-tree');
  // Con las reglas del repo: aquí sus ganchos corren siempre
  const guardado = git(carpeta, 'commit', '--quiet', '-m', c.mensaje ?? c.que, '-m', `${conFirma(f)} ${revisado}`);
  if (!guardado.ok) {
    return noSale(f, rama, noLoAcepto(guardado.error, `${di('subir', 'ship')} ${c.n} --mensaje`));
  }
  const nuevo = deGit(carpeta, 'rev-parse', 'HEAD');
  const otros = deGit(carpeta, '-c', 'core.quotepath=off', 'diff', '--name-only', probado).split('\n').join(', ');
  if (otros) return noSale(f, rama, loCambioUnGancho(rama, nuevo, otros));
  return { nuevo };
}

const loCambioUnGancho = (rama, nuevo, archivos) =>
  di(
    `un gancho del repo le cambió archivos al guardarlo (${archivos}), y eso no lo vio el guardián. Mira qué cambió ` +
      `(git diff ${rama} ${corta(nuevo)}), déjalo así en su rama y repite la revisión`,
    `one of the repo's hooks changed files while committing (${archivos}), and the guardian didn't see that. Look at ` +
      `what changed (git diff ${rama} ${corta(nuevo)}), leave it like that on its branch and get it reviewed again`,
  );

/**
 * No salió, y HEAD está suelto con el cambio junto: el proyecto vuelve a la rama del cambio. Si era una tanda (`c`) y el
 * guardián devolvió uno, se dice cuál, y lo de abajo sí puede salir.
 * @param {Firma} f
 * @param {Cambio} [c]
 * @returns {{ no: string, n?: number, separa?: number[] }}
 */
function noSale(f, rama, no, c) {
  const r = { no: no + loQueQuedo(volverALaRama(f.carpeta, rama)) };
  if (!c?.con) return r;
  const tanda = [...c.con.map((x) => laQue(f, x.n)), c];
  const devuelto = tanda.find((x) => suVeredicto(x)?.pasa === false);
  return devuelto ? { ...loFrena(tanda, devuelto, r), no: r.no } : r;
}

/**
 * @param {Firma} f
 * @param {Cambio} c
 * @param {Junto} sube
 * @param {{ sale: string }} prueba
 * @returns {Resultado}
 */
function noPasoLasPruebas(f, c, { rama }, prueba) {
  const fallan = di(
    'las pruebas fallan con el cambio junto a lo que ya está en producción. No subió nada',
    "the tests fail with the change on top of what's in production. Nothing went up",
  );
  const r = noSale(f, rama, `${fallan}:\n${prueba.sale}`);
  return c.con ? deAUno(c, r.no) : r;
}

/**
 * Mueve la rama de producción a lo que se probó y lo sube. Devuelve null, o { no } y todo queda como estaba.
 * @param {string} raiz
 * @param {Firma} f
 * @param {Cambio} c
 * @param {Junto} sube
 */
function alRemoto(raiz, f, c, { rama, antes, nuevo }) {
  const { carpeta, remoto } = f;
  if (deGit(carpeta, 'rev-parse', f.rama) !== antes) {
    throw new Error(
      di(
        `la rama ${f.rama} cambió mientras tanto. Córrelo otra vez`,
        `the ${f.rama} branch changed in the meantime. Run it again`,
      ),
    );
  }
  deGit(carpeta, 'switch', '--quiet', '-C', f.rama, nuevo); // hasta aquí esa rama no se había movido
  Object.assign(c, { estado: 'subiendo', subio: nuevo });
  Object.assign(f, { empujones: 0, trabaja: process.env.CLAUDE_CODE_SESSION_ID ?? f.trabaja });
  guardar(raiz, f, c);
  if (!remoto) return null;
  const empuje = git(carpeta, 'push', remoto, f.rama);
  if (empuje.ok) return null;
  deGit(carpeta, 'reset', '--keep', antes);
  git(carpeta, 'switch', '--quiet', rama);
  delete c.subio;
  delete c.con;
  c.estado = 'falta';
  return {
    no: di(`el repositorio no dejó subir: ${empuje.error}`, `the repository didn't let it through: ${empuje.error}`),
  };
}

/**
 * @param {Firma} f
 * @param {Cambio} c
 */
async function desplegarYMirar(raiz, f, c) {
  if (f.desplegar) {
    c.paso = 'desplegar'; // está en la rama, pero todavía no en producción
    guardar(raiz, f, c);
    const d = await correr(f.desplegar, f.carpeta, { minutos: 15 });
    if (!d.ok) return seDevuelve(raiz, f, c, di(`el despliegue falló:\n${d.sale}`, `the deploy failed:\n${d.sale}`));
  }
  c.paso = 'mirar';
  guardar(raiz, f, c);
  return mirarComoQuedo(raiz, f, c);
}

/**
 * @param {Firma} f
 * @param {Cambio} c
 */
async function mirarComoQuedo(raiz, f, c) {
  const mal = await quedoSana(f, c.subio);
  if (mal) return seDevuelve(raiz, f, c, mal);
  const salieron = tambienSalieron(raiz, f, c);
  c.estado = 'arriba';
  delete c.con;
  delete c.paso;
  delete f.emergencia;
  f.empujones = 0;
  guardar(raiz, f, c);
  const intento = c.intentos.length + 1;
  apuntarSi(
    raiz,
    f,
    c,
    intento > 1 ? di(`quedó sana al intento ${intento}`, `healthy on attempt ${intento}`) : di('quedó sana', 'healthy'),
  );
  return { arriba: corta(c.subio), salieron, sigue: siguiente(f) };
}

/**
 * Dañó producción: se quita. De una tanda no se sabe cuál fue, así que se vuelve completa a la versión de antes.
 * @param {Firma} f
 * @param {Cambio} c
 */
const seDevuelve = (raiz, f, c, mal) =>
  volverALaSana(raiz, f, c, mal, c.con && c.antes ? { entera: { a: c.antes, salen: [] } } : {});

/**
 * Los que salieron con él quedan arriba, cada uno con su commit. Devuelve cuáles.
 * @param {Firma} f
 * @param {Cambio} c
 */
function tambienSalieron(raiz, f, c) {
  const con = c.con ?? [];
  if (!con.length) return [];
  cambiar(raiz, (hoy) => {
    for (const { n, subio } of con) {
      Object.assign(laQue(hoy, n), { estado: 'arriba', subio, antes: c.antes, veniaMala: Boolean(c.veniaMala) });
    }
  });
  guardar(raiz, f, c); // trae lo que se acaba de apuntar
  for (const { n } of con) apuntarSi(raiz, f, laQue(f, n), di('quedó sana', 'healthy'));
  return con.map((x) => x.n);
}

// ---------- Si se cortó a la mitad (se cerró la ventana, se fue la luz) ----------

/**
 * Mira qué alcanzó a pasar y lo termina. null si no había nada a medias, o si no alcanzó a subir: ahí se empieza de
 * nuevo.
 * @param {Firma} f
 * @param {Cambio} c
 */
async function terminarLoCortado(raiz, f, c) {
  if (c.estado !== 'subiendo') return null;
  if (c.volviendo) return terminarDeVolver(raiz, f, c);
  if (f.remoto) {
    git(f.carpeta, 'fetch', '--quiet', f.remoto, f.rama);
    const llego = git(f.carpeta, 'merge-base', '--is-ancestor', c.subio, `${f.remoto}/${f.rama}`).ok;
    if (!llego) return noAlcanzoASubir(f, c);
  }
  return terminarSubida(raiz, f, c);
}

/**
 * @param {Firma} f
 * @param {Cambio} c
 */
const terminarDeVolver = (raiz, f, c) =>
  volverALaSana(raiz, f, c, c.volviendo?.detalle ?? '', { ...c.volviendo, retoma: true });

/**
 * @param {Firma} f
 * @param {Cambio} c
 */
function noAlcanzoASubir(f, c) {
  const { carpeta } = f;
  const sigueAhi = ramaDeAhora(carpeta) === f.rama && git(carpeta, 'rev-parse', 'HEAD').sale === c.subio;
  if (sigueAhi) deGit(carpeta, 'reset', '--keep', c.antes);
  delete c.subio;
  delete c.con;
  c.estado = 'falta';
  return null;
}

/**
 * El cambio ya está en la rama de producción. Si no consta que se desplegó, se despliega: hacerlo dos veces no daña
 * nada, y darlo por arriba sin que saliera, sí.
 * @param {Firma} f
 * @param {Cambio} c
 */
async function terminarSubida(raiz, f, c) {
  if (!f.desplegar || c.paso === 'mirar') return mirarComoQuedo(raiz, f, c);
  const falta = porGuardar(f);
  if (falta) return { no: falta };
  alDia(f);
  if (deGit(f.carpeta, 'rev-parse', f.rama) !== c.subio) {
    delete c.paso;
    const porque = di(
      `quedó en ${f.rama} sin desplegar, y alguien subió algo encima. Sale con el próximo que se despliegue`,
      `it was left on ${f.rama} without being deployed, and someone shipped something on top. It goes out with ` +
        'the next deploy',
    );
    for (const { n } of c.con ?? []) esperar(raiz, f, laQue(f, n), porque);
    return esperar(raiz, f, c, porque);
  }
  if (ramaDeAhora(f.carpeta) !== f.rama) deGit(f.carpeta, 'switch', '--quiet', f.rama);
  return desplegarYMirar(raiz, f, c);
}

// ---------- Después de subir ----------

/**
 * Quita uno que ya estaba arriba: la persona lo pide o, con `corregir`, hay que arreglarlo y volverlo a subir. Primero
 * mira: si producción está sana, eso no es un daño, y si otros van encima no se toca nada.
 */
export async function volver(raiz, n, { corregir = false } = {}) {
  const f = laUltima(raiz);
  libre(f);
  const c = laQue(f, n);
  const termino = f.cerrada?.cuando ?? f.hasta;
  if (Date.now() > termino + DIA) {
    return {
      no: di(
        'esa lista se acabó hace más de un día. Quitarlo ahora es un cambio nuevo: va por /publicar o con otra firma',
        'that list ended more than a day ago. Taking it out now is a new change: it goes through /publish or a ' +
          'new signature',
      ),
    };
  }
  const no = sinSuFirmo(f);
  if (no) return { no };
  if (c.volviendo) return ocupando(raiz, f, c, () => terminarDeVolver(raiz, f, c));
  if (c.estado !== 'arriba') {
    return { no: di(`el ${c.n} no está arriba: ${enPalabras(c)}`, `${c.n} is not live: ${enPalabras(c)}`) };
  }
  if (sinGuardar(f.carpeta)) {
    return { no: di('hay cambios sin guardar en el proyecto', 'there are uncommitted changes in the project') };
  }
  return ocupando(raiz, f, c, async () => {
    alDia(f);
    const mal = await queLePasa(f.sana, { segura: true });
    const encima = losDeEncima(f, c);
    if (encima && !mal) return vaHaciaAdelante(raiz, f, c, encima);
    // Dañada, y no se puede sacar solo: se vuelve completa a la versión de antes, si nadie más pierde nada
    const entera = encima ? versionDeAntes(f, c) : null;
    const porque = corregir
      ? mal || di('sale para mejorarlo', 'it comes out to be improved')
      : di('se quitó después de subir', 'it was taken out after going up');
    return volverALaSana(raiz, f, c, porque, { fuera: !corregir, sana: !mal, entera });
  });
}

/**
 * Producción está sana y otros van encima del que se quiere sacar: no se toca nada, y se dice por dónde sí.
 * @param {Firma} f
 * @param {Cambio} c
 */
function vaHaciaAdelante(raiz, f, c, encima) {
  const quien = encima.length
    ? di(
        `${losNumeros(encima)} ${encima.length > 1 ? 'van' : 'va'} encima del ${c.n}`,
        `${losNumeros(encima)} ${encima.length > 1 ? 'are' : 'is'} on top of ${c.n}`,
      )
    : di(`hay cambios encima del ${c.n}`, `there are changes on top of ${c.n}`);
  const vigente = sigueVigente(f);
  if (vigente) c.adelante = true; // con esto, `empezar` lo recibe aunque siga arriba
  guardar(raiz, f, c);
  const comoSi = vigente
    ? di(
        `Arréglalo hacia adelante: node scripts/produccion.mjs empezar ${c.n} abre una rama desde lo que está en ` +
          'vivo, y se revisa y sube como los demás',
        `Fix it going forward: node scripts/produccion.mjs start ${c.n} opens a branch from what is live, and it is ` +
          'reviewed and shipped like the others',
      )
    : di('Lo que haya que cambiarle va con otra firma', 'Whatever has to change in it needs a new signature');
  return {
    no: di(
      `${quien}, y sacarlo solo choca con eso. Producción está sana y no se tocó. ${comoSi}`,
      `${quien}, and taking it out alone clashes with that. Production is healthy and wasn't touched. ${comoSi}`,
    ),
  };
}

/** Mira producción cada minuto, un rato. Devuelve '' o qué le pasó (dos miradas malas seguidas). */
export async function vigilar(raiz, minutos = 0) {
  const f = laUltima(raiz);
  for (let i = 0; ; i++) {
    const mal = await queLePasa(f.sana, { segura: true });
    if (mal || i >= minutos) return mal;
    await segundos(60);
  }
}

/** La última lista, aunque ya se haya cerrado o vencido. */
function laUltima(raiz) {
  const f = leerFirma(raiz, 'produccion');
  if (!f) throw new Error(di('no hay ninguna lista', 'there is no list'));
  return f;
}
