// @ts-check
// La lista firmada: quién la puede tocar y en qué va cada cambio. En ella escriben dos: el programa que sube (la
// lista) y los ganchos (la persona pidió parar, o nadie contestó un permiso). Cada uno guarda lo suyo sobre lo último
// que haya, así ninguno pisa al otro.
//
// EN: The signed list: who may touch it and where each change stands. Two sides write to it: the program that ships
// (the list) and the hooks (the person asked to stop, or nobody answered a permission). Each saves its own part over
// the latest copy, so neither overwrites the other.

/** @import { Cambio, Firma } from './tipos.mjs' */

import { deAUno, enUnaLinea } from '../comun.mjs';
import { guardarFirma, leerFirma } from '../firmas.mjs';
import { di } from '../idiomas.mjs';
import { git, MINUTO, ramaDeAhora, volverALaRama } from './comandos.mjs';
import { DE_ATAJO } from './encima.mjs';
import { cuando, enPalabras, loQueQuedo } from './textos.mjs';

export const INTENTOS = 3; // los que no pasan el ensayo o dañan producción
export const FINAL = new Set(['arriba', 'apartada', 'revision']); // «revision»: su PR espera a una persona del equipo

// ---------- ¿Está en uso? ----------

function vivo(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM'; // existe, pero es de otro usuario
  }
}

/**
 * El que otro programa está subiendo ahora, o null. Mientras tanto el proyecto está en uso: ahí mismo cambia de rama y
 * corre las pruebas.
 * @param {Firma} f
 */
export function ocupado(f) {
  const deOtro = f.sube && f.pid !== process.pid && Date.now() - (f.desde ?? 0) < 90 * MINUTO && vivo(f.pid);
  return deOtro ? f.sube : null;
}

/** @param {Firma} f */
export function libre(f) {
  const n = ocupado(f);
  if (n) {
    throw new Error(
      di(
        `el ${n} está subiendo ahora mismo: van de a uno. Espera el aviso de que terminó`,
        `${n} is going up right now: they go one at a time. Wait until you're told it's done`,
      ),
    );
  }
}

/**
 * Mientras hace algo largo con el proyecto, nadie más lo toca.
 * @param {Firma} f
 * @param {Cambio} c
 */
export async function ocupando(raiz, f, c, hacer) {
  Object.assign(f, { sube: c.n, pid: process.pid, desde: Date.now() });
  guardar(raiz, f, c);
  try {
    return await hacer();
  } finally {
    f.pid = 0;
    delete f.sube;
    guardar(raiz, f, c);
  }
}

// ---------- Leerla y guardarla ----------

/** La lista firmada que sigue abierta, o null. */
export function firmada(raiz, ahora = Date.now()) {
  const f = raiz && leerFirma(raiz, 'produccion');
  return f && !f.cerrada && ahora < f.hasta ? f : null;
}

const DE_LOS_GANCHOS = ['cerrada', 'pausa', 'pidio', 'revisor'];

/**
 * El guardián puede contestar mientras el cambio se ensaya: lo que apuntó su gancho no se pisa.
 * @param {Cambio} c
 * @param {Firma} hoy
 */
function tomarElVeredicto(c, hoy) {
  const alla = hoy.lista.find((x) => x.n === c.n);
  if (!c.hoja || !alla?.revisado || alla.revisado.commit !== c.commit) return;
  if (alla.revisado.cuando <= (c.revisado?.cuando ?? 0)) return;
  Object.assign(c, { revisado: alla.revisado, devueltas: alla.devueltas });
  if (!c.devueltas) delete c.devueltas;
}
/**
 * Guarda ese cambio de la lista. Lo de los demás, y lo que apuntaron los ganchos mientras tanto, queda como esté.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function guardar(raiz, f, c) {
  deAUno(raiz, () => {
    const hoy = leerFirma(raiz, 'produccion');
    if (hoy && hoy.firmada !== f.firmada) return; // ya firmó otra
    if (hoy) {
      for (const k of DE_LOS_GANCHOS) {
        if (hoy[k] === undefined) {
          delete f[k];
        } else {
          f[k] = hoy[k];
        }
      }
      if (c) tomarElVeredicto(c, hoy);
      f.lista = f.lista.map((x, i) => (x.n === c?.n ? x : hoy.lista[i]));
    }
    guardarFirma(raiz, 'produccion', f);
  });
}

/**
 * Lo que escribe un gancho: sobre lo último que haya.
 * @param {string} raiz
 * @param {(f: Firma) => void} cambio
 */
export function cambiar(raiz, cambio) {
  return deAUno(raiz, () => {
    const f = leerFirma(raiz, 'produccion');
    if (f) {
      cambio(f);
      guardarFirma(raiz, 'produccion', f);
    }
    return f;
  });
}

/** @param {Firma} f */
export function laQue(f, n) {
  const c = f.lista.find((x) => x.n === Number(n));
  if (!c) {
    throw new Error(
      di(
        `no hay un ${n} en la lista: van del 1 al ${f.lista.length}`,
        `there's no ${n} on the list: it goes from 1 to ${f.lista.length}`,
      ),
    );
  }
  return c;
}

/**
 * La que sigue: primero las que no se han tocado; lo que quedó esperando, de último.
 * @param {Firma} f
 */
export const siguiente = (f) =>
  f.lista.find((c) => c.estado === 'subiendo') ?? f.lista.find((c) => c.estado === 'falta') ?? null;

export function abierta(raiz, ahora = Date.now()) {
  const f = leerFirma(raiz, 'produccion');
  if (!f) {
    throw new Error(
      di(
        'no hay una lista firmada. Propón una (node scripts/firma.mjs produccion) y la persona la firma',
        "there's no signed list. Propose one (node scripts/firma.mjs production) and the person signs it",
      ),
    );
  }
  if (f.cerrada) {
    throw new Error(
      di(
        'esa lista ya se cerró. Para subir algo más hay que firmar otra',
        'that list is closed. To ship anything else, a new one has to be signed',
      ),
    );
  }
  if (ahora >= f.hasta) {
    throw new Error(
      di(
        `la firma se venció (${cuando(f.hasta)}). Lo que falta necesita una nueva`,
        `the signature ran out (${cuando(f.hasta)}). What's left needs a new one`,
      ),
    );
  }
  libre(f);
  return f;
}

/** Lo mismo, para lo que hace avanzar la lista: en pausa no. */
export function andando(raiz) {
  const f = abierta(raiz);
  if (f.pausa) {
    throw new Error(
      di(
        'la persona pidió parar: la lista está en pausa. Cuando te escriba «sigue», continúa',
        'the person asked to stop: the list is paused. When they type "go on", it continues',
      ),
    );
  }
  repararCorte(f);
  return f;
}

// ---------- Si el programa se cortó ----------

/**
 * ¿Lo que hay abierto es el cambio que juntó este programa, o lo que había justo antes?
 * @param {Firma} f
 * @param {Cambio} c
 */
function esLoJunto(f, c) {
  const que = (...pide) => git(f.carpeta, ...pide).sale;
  if (que('rev-parse', 'HEAD') === c.antes) return true;
  // Uno, o los que alcanzó a juntar de la tanda
  const suyos = [1, 2, 3, 4, 5, 6].some((i) => que('rev-parse', `HEAD~${i}`) === c.antes);
  if (!suyos) return false;
  // El título puede ser el que pide el repo, y un gancho también lo cambia: lo que no cambia es el cuerpo
  return que('log', '-1', '--format=%s') === c.que || DE_ATAJO.test(que('log', '-1', '--format=%b'));
}

/**
 * El programa se cortó antes de subir nada, con el cambio ya junto aquí: se quita y se vuelve a su rama. Devuelve lo
 * que haya que contar, o ''.
 * @param {Firma} f
 */
export function repararCorte(f) {
  const c = f.lista.find((x) => x.n === f.sube);
  if (!c?.antes || c.estado !== 'falta') return '';
  const abierta = ramaDeAhora(f.carpeta);
  const suelto = !abierta && c.rama; // se cortó probando o ensayando: la rama de producción no se ha movido
  if (!suelto && abierta !== f.rama) return '';
  if (!esLoJunto(f, c)) return ''; // alguien siguió trabajando ahí: no se le toca
  const copia = volverALaRama(f.carpeta, c.rama, suelto ? 'HEAD' : c.antes);
  delete f.sube;
  return loQueQuedo(copia);
}

// ---------- Lo que no va a salir solo ----------

/**
 * La firma todavía sirve: no se ha vencido, y si la lista se cerró fue porque ya no quedaba nada.
 * @param {Firma} f
 */
export const sigueVigente = (f) => Date.now() < f.hasta && (!f.cerrada || Boolean(f.cerrada.sola));

/**
 * ¿Se puede retomar con la misma firma? Lo que se apartó por un dato que faltaba, o un PR al que le pidieron cambios,
 * sí.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function seRetoma(f, c) {
  if (!['apartada', 'revision'].includes(c.estado)) return false;
  if (c.fuera || c.intentos.length >= INTENTOS) return false; // ella pidió quitarlo, o la dañó tres veces
  return sigueVigente(f);
}

/**
 * Queda esperando el sí de la persona. `salida` es por dónde se sigue, si ya se sabe.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function esperar(raiz, f, c, porque, salida = '') {
  Object.assign(c, { estado: 'espera', porque });
  f.empujones = 0;
  guardar(raiz, f, c);
  return { espera: porque, salida };
}

/** Uno que no va a salir solo: se deja con el porqué y se sigue con los demás. */
export function apartar(raiz, n, porque, { espera = false } = {}) {
  const f = abierta(raiz);
  const c = laQue(f, n);
  if (c.estado === 'arriba' || c.estado === 'subiendo') {
    throw new Error(di(`el ${c.n} está ${enPalabras(c)}`, `${c.n} is ${enPalabras(c)}`));
  }
  if (!porque) {
    throw new Error(
      di(
        "dile por qué, para cuando vuelva: --porque 'falta que Ana escoja el color'",
        "say why, for when they're back: --porque 'Ana has to pick the color'",
      ),
    );
  }
  Object.assign(c, { estado: espera ? 'espera' : 'apartada', porque: enUnaLinea(porque) });
  f.empujones = 0;
  guardar(raiz, f, c);
  return siguiente(f);
}

export const cerrar = (raiz, porque = '') => {
  cambiar(raiz, (f) => {
    f.cerrada ||= { cuando: Date.now(), porque };
  });
};

export const pausar = (raiz) => {
  cambiar(raiz, (f) => {
    f.pausa ||= Date.now();
  });
};
