// @ts-check
// El ensayo: pone en una copia exactamente lo que va a salir y lo mira con las mismas reglas de producción. Lo que
// falla aquí no lo ve ningún cliente. Mientras tanto la rama de producción de aquí no se mueve: si esto se corta, el
// cambio no queda junto en ella.
//
// EN: The rehearsal: it puts exactly what will ship on a copy and checks it with production's own rules. No customer
// sees what fails here. The local production branch does not move meanwhile: if this gets cut off, the change is not
// left sitting on it.

/** @import { Cambio, Firma, Junto, Resultado } from './tipos.mjs' */

import { enUnaLinea } from '../comun.mjs';
import { enLaCopia, esProduccion, tocaProduccion, ultimaDireccion } from '../ensayo.mjs';
import { di } from '../idiomas.mjs';
import { pareceClave } from '../secretos.mjs';
import { apuntarElEnsayo } from './apuntes.mjs';
import { correr, deGit, git, sinGuardar, volverALaRama } from './comandos.mjs';
import { esperar, firmada, guardar, INTENTOS } from './lista.mjs';
import { quedoSana, queLePasa } from './salud.mjs';
import { deAUno } from './tanda.mjs';
import { enElEnsayo, loQueQuedo, porqueNoSalio } from './textos.mjs';

// ---------- Cómo puede terminar ----------

/**
 * No pasó: no sale, cuenta como un intento y queda por corregir. Producción no se ha tocado.
 * @param {Firma} f
 * @param {Cambio} c
 */
function noPaso(raiz, f, c, detalle, suPagina) {
  const desdeAntes =
    f.emergencia &&
    di(
      'Tu página sigue mala desde antes, y esto no la tocó',
      'Your page is still broken from before, and this did not touch it',
    );
  c.intentos.push({ commit: c.commit, cuando: Date.now(), detalle, ensayo: true });
  delete c.revisado; // lo corregido se revisa otra vez
  delete c.hoja; // y si el guardián contesta tarde sobre este, ya no cuenta
  const van = c.intentos.length;
  const apartada = van >= INTENTOS && f.emergencia !== c.n; // el que recupera producción no se aparta
  if (apartada) Object.assign(c, { estado: 'apartada', porque: porqueNoSalio(c) });
  f.empujones = 0;
  guardar(raiz, f, c);
  apuntarElEnsayo(
    raiz,
    f,
    c,
    di(
      `no pasó (intento ${van}), y producción no se tocó`,
      `didn't pass (attempt ${van}), and production wasn't touched`,
    ),
  );
  return { ensayo: true, mal: detalle, van, ensayos: enElEnsayo(c), apartada, suPagina: desdeAntes || suPagina };
}

/**
 * Lo que se firmó no sirve para ensayar, porque llega a producción. No se corre otra vez: hace falta otra firma.
 * @param {Firma} f
 * @param {Cambio} c
 */
function noEsUnaCopia(raiz, f, c, porque) {
  f.ensayoNo = di(
    `${porque}. Hay que firmar otra vez, con una copia que sea otra página`,
    `${porque}. It has to be signed again, with a copy that is another page`,
  );
  apuntarElEnsayo(
    raiz,
    f,
    c,
    di(
      'no se pudo ensayar: lo que se firmó llega a producción',
      "it couldn't be rehearsed: what was signed reaches production",
    ),
  );
  return esperar(raiz, f, c, f.ensayoNo);
}

/**
 * Lo que pudo cambiar mientras se probaba: la persona pidió parar o la firma se acabó. Devuelve por qué ya no sale, o
 * ''.
 * @param {Firma} f
 */
export function yaNoSale(raiz, f) {
  const hoy = firmada(raiz);
  if (!hoy || hoy.firmada !== f.firmada) {
    return di(
      'pasó las pruebas, pero la firma se acabó mientras tanto: no salió',
      'it passed the tests, but the signature ended in the meantime: it did not go out',
    );
  }
  if (hoy.pausa) {
    return di(
      'pasó las pruebas, pero la persona pidió parar: no salió. Cuando escriba «sigue», súbelo',
      'it passed the tests, but the person asked to stop: it did not go out. When they type "go on", ship it',
    );
  }
  return '';
}

// ---------- Lo que se comprueba ----------

/**
 * Qué le pasa a la página de verdad. Un ensayo no debería moverla: si comparte algo con la copia, se sabe aquí.
 * @param {Firma} f
 */
async function comoSigueLaSuya(f) {
  const mal = f.emergencia ? '' : await queLePasa(f.sana, { segura: true });
  return mal && di(`OJO: tu página no está sana: ${mal}`, `CAREFUL: your page is not healthy: ${mal}`);
}

function seDanoLaSuya(suPagina) {
  return di(
    `${suPagina}. Pasó mientras se ensayaba, y no se subió nada. Mira si la copia comparte algo con producción, ` +
      'como la base de datos',
    `${suPagina}. It happened during the rehearsal, and nothing went up. Check whether the copy shares something ` +
      'with production, like the database',
  );
}

/** Para corregir hace falta verlo. Lo que parece una clave no se repite. */
function loQueDijoElComando(r) {
  const dijo = r.sale
    .split('\n')
    .filter((l) => l.trim() && !pareceClave(l))
    .join('\n');
  return dijo && `\n${di('Lo que dijo el comando', 'What the command said')}:\n${dijo}`;
}

/**
 * { llego } si una de esas direcciones es la de producción, o null.
 * @param {Firma} f
 */
function esLaDeProduccion(f, direcciones) {
  const cual = direcciones.find((x) => x && esProduccion(x, f));
  if (!cual) return null;
  return {
    llego: di(
      `la copia resultó ser la misma dirección de producción (${cual})`,
      `the copy turned out to be the same address as production (${cual})`,
    ),
  };
}

/**
 * ¿Subió algo a la rama de producción mientras se ensayaba? { llego } si fue este cambio, { no } si fue otra persona, o
 * null.
 * @param {Firma} f
 * @param {Junto} sube
 */
function seMovioLaRama(f, { commit, antes, nuevo }) {
  const { carpeta, remoto } = f;
  if (!remoto) return null;
  deGit(carpeta, 'fetch', '--quiet', remoto, f.rama);
  const alla = deGit(carpeta, 'rev-parse', `${remoto}/${f.rama}`);
  if (alla === antes) return null;
  const adentro = (sha) => git(carpeta, 'merge-base', '--is-ancestor', sha, alla).ok;
  if (mismosArchivos(carpeta, alla, nuevo) || adentro(commit) || adentro(nuevo)) {
    return {
      llego: di(
        `el comando de ensayar subió el cambio a ${f.rama}, que es producción`,
        `the rehearsal command pushed the change to ${f.rama}, which is production`,
      ),
    };
  }
  return {
    no: di(
      'alguien más subió algo a producción mientras se ensayaba. Córrelo otra vez: se ensaya con eso adentro',
      'someone else shipped something to production during the rehearsal. Run it again: it gets rehearsed with ' +
        'that in it',
    ),
  };
}
function mismosArchivos(carpeta, uno, otro) {
  const arbol = (sha) => deGit(carpeta, 'rev-parse', `${sha}^{tree}`);
  return arbol(uno) === arbol(otro);
}

/**
 * Mira la copia con las direcciones y las palabras de producción. '' si está sana, o qué le pasa.
 * @param {Firma} f
 */
async function mirarLaCopia(f, r, copia, commit) {
  if (!r.ok) return di('el comando de ensayar falló', 'the rehearsal command failed');
  if (!copia) {
    return di(
      'el comando de ensayar no dijo en qué dirección quedó la copia. Si siempre es la misma, se firma con --copia',
      "the rehearsal command didn't say at which address the copy is. If it's always the same one, it's signed " +
        'with --copia',
    );
  }
  const sana = f.sana.map((s) => ({ ...s, url: enLaCopia(s.url, copia), copia }));
  return quedoSana({ ...f, enCopia: copia, sana, sale: f.sale && enLaCopia(f.sale, copia) }, commit);
}

/**
 * La copia está sana, pero lo que se vio ya no es lo que saldría. Devuelve por qué, o ''.
 * @param {Firma} f
 * @param {string} estaba
 * @param {Junto} sube
 */
function cambioAlgo(f, estaba, { rama, commit, antes }) {
  const { carpeta } = f;
  const ahora = sinGuardar(carpeta);
  if (ahora !== estaba) {
    const cuales = enUnaLinea(ahora).slice(0, 200);
    return di(
      `pasó el ensayo, pero el comando dejó archivos cambiados: ${cuales}. Guárdalos en la rama del cambio, o ` +
        'que el comando no los toque, y repite la revisión',
      `it passed the rehearsal, but the command left changed files: ${cuales}. Commit them on the change's ` +
        'branch, or keep the command from touching them, and get it reviewed again',
    );
  }
  const sigueEn = (cual, sha) => git(carpeta, 'rev-parse', `refs/heads/${cual}`).sale === sha;
  if (sigueEn(f.rama, antes) && sigueEn(rama, commit)) return '';
  return di(
    'las ramas cambiaron mientras se ensayaba, y lo que se vio en la copia ya no es lo que saldría. Córrelo otra vez',
    'the branches changed during the rehearsal, and what was seen on the copy is no longer what would go out. ' +
      'Run it again',
  );
}

// ---------- El ensayo ----------

/**
 * Pone el cambio en la copia y lo mira. Devuelve null si pasó, o lo que contesta `subir`.
 * @param {Firma} f
 * @param {Cambio} c
 * @param {Junto} sube
 * @returns {Promise<Resultado | null>}
 */
export async function ensayar(raiz, f, c, sube) {
  const { rama, commit, nuevo } = sube;
  delete c.ensayado;
  // Lo que se revisó, en su rama. Si producción avanzó desde entonces, lo que va a salir es eso junto con lo nuevo, y
  // es lo que se ensaya. Nunca desde la rama de producción: hay servicios que por ella deciden a dónde va
  const igual = mismosArchivos(f.carpeta, commit, nuevo);
  deGit(f.carpeta, 'switch', '--quiet', ...(igual ? [rama] : ['--detach', nuevo]));
  const r = await enLaDeEnsayo(raiz, f, c, { ...sube, enVivo: igual ? commit : nuevo });
  if (git(f.carpeta, 'switch', '--quiet', rama).ok) return r;
  const copia = volverALaRama(f.carpeta, rama); // el comando dejó archivos cambiados que no caben en ella
  return r?.no ? { no: r.no + loQueQuedo(copia) } : r;
}

/**
 * @param {Firma} f
 * @param {Cambio} c
 * @param {Junto & { enVivo: string }} sube
 * @returns {Promise<Resultado | null>}
 */
async function enLaDeEnsayo(raiz, f, c, sube) {
  const enUso = () => {
    f.desde = Date.now();
    guardar(raiz, f, c);
  };
  const peligro = tocaProduccion(f.ensayar, f); // otra vez: el package.json lo pudo cambiar este mismo cambio
  if (peligro) {
    return noEsUnaCopia(
      raiz,
      f,
      c,
      di(`el comando de ensayar va a producción (${peligro})`, `the rehearsal command goes to production (${peligro})`),
    );
  }

  // 1. A la copia
  const estaba = sinGuardar(f.carpeta);
  enUso();
  const tope = Number(process.env.ATAJO_ENSAYO_TOPE) || undefined; // en milisegundos, solo para las pruebas
  const r = await correr(f.ensayar, f.carpeta, { minutos: 15, tope });
  const impresa = ultimaDireccion(r.salida, r.avisos);
  const copia = f.copia || impresa;

  // 2. ¿Llegó a producción? Por la dirección que dijo, o por la rama
  const movida = esLaDeProduccion(f, [impresa, copia]) ?? seMovioLaRama(f, sube);
  if (movida && 'no' in movida) return movida;
  if (movida) {
    const danada = await comoSigueLaSuya(f);
    return noEsUnaCopia(raiz, f, c, danada ? `${danada}. ${movida.llego}` : movida.llego);
  }

  // 3. ¿La copia está sana? ¿Y la de verdad sigue como estaba?
  const mal = await mirarLaCopia(f, r, copia, sube.enVivo);
  const suPagina = await comoSigueLaSuya(f);
  if (mal && c.con && !suPagina) return deAUno(c, mal); // entre varios no se sabe cuál fue: a ninguno se le cuenta
  if (mal && !c.con) return noPaso(raiz, f, c, mal + loQueDijoElComando(r), suPagina);
  const otraCosa = suPagina ? seDanoLaSuya(suPagina) : cambioAlgo(f, estaba, sube);
  if (otraCosa) return { no: otraCosa };

  // 4. Ensayar se demora. Si mientras tanto la persona pidió parar, o la firma se acabó, todavía es tiempo: no sale
  enUso();
  const parar = yaNoSale(raiz, f);
  if (parar) return { no: parar };
  c.ensayado = { comando: f.ensayar, miradas: f.sana.map((s) => ({ url: enLaCopia(s.url, copia), dice: s.dice })) };
  return null;
}
