// La conversación que empezó en el tablero, vista desde la página: qué preguntó la persona, si Atajo sigue pensando y qué
// contestó. Son archivos pequeños en .atajo/charla/, cada uno con un solo dueño:
//
//   ventana.json     quien tiene abierta la ventana (hablar.mjs): qué conversación es y qué se le pidió. Su fecha dice si sigue viva.
//   respuesta.json   el hook de cierre (cierre.mjs): lo último que contestó, o que está esperando un permiso. Si la ventana se
//                    cerró sin empezar, lo deja dicho hablar.mjs.
//   pedido.json      el tablero: lo que la persona escribió después, para la misma ventana.
//   arranco.json     el hook de inicio: Claude Code ya abrió. Sin él, está preguntando algo antes (la carpeta, la cuenta).
//   ver.json         el tablero: la persona quiere ver la ventana.
//   hace.json        la guardia (guardia.mjs), que ya mira cada comando: si está buscando, leyendo o armando un documento.
//
// Solo cuentan las conversaciones que se abrieron desde el tablero (ATAJO_CHARLA). Las demás no dejan nada aquí.

import fs from 'node:fs';
import path from 'node:path';
import { esSobre, recado } from './borradores.mjs';
import { terminaEnPregunta } from './comun.mjs';
import { buscarContacto, leerContactos } from './contactos.mjs';
import { leerDocumento } from './documento.mjs';

const VIVA = 8000; // sin señales en ese rato, la ventana se cerró
const VENCE = 10 * 60_000; // un pedido que nadie recogió no aparece mañana
const A_LA_VISTA = 2 * 3600_000; // con la ventana cerrada, la última respuesta se queda este rato en la página
const ABANDONADA = 3 * 3600_000; // y una ventana escondida que nadie usó más, se cierra: si vuelve, sigue donde iba
export const SIN_ARRANCAR = 12_000; // si Claude Code no ha abierto en este rato, está preguntando algo
const TOPE = 60_000; // lo que pasa de ahí se queda en la ventana, y la página lo dice
const en = (raiz, cual) => path.join(raiz, '.atajo', 'charla', `${cual}.json`);
const leer = (raiz, cual) => {
  try {
    return JSON.parse(fs.readFileSync(en(raiz, cual), 'utf8'));
  } catch {
    return null;
  }
};
const quitar = (raiz, cual) => fs.rmSync(en(raiz, cual), { force: true });
const TODO = ['ventana', 'pedido', 'respuesta', 'arranco', 'ver', 'hace'];
const edad = (raiz, cual, ahora) => {
  try {
    return ahora - fs.statSync(en(raiz, cual)).mtimeMs;
  } catch {
    return Infinity;
  }
};
function escribir(raiz, cual, datos) {
  const ruta = en(raiz, cual);
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, JSON.stringify(datos), { mode: 0o600 });
}

// ---------- La ventana ----------

export const abrirVentana = (raiz, { charla, pregunta, sigue = false }) => {
  quitar(raiz, 'pedido');
  escribir(raiz, 'ventana', { charla, pregunta, sigue, desde: Date.now() });
};
export const darSenal = (raiz) => {
  try {
    const ya = new Date();
    fs.utimesSync(en(raiz, 'ventana'), ya, ya);
  } catch {
    /* la borraron: se vuelve a escribir en la próxima */
  }
};
export const cerrarVentana = (raiz) => {
  for (const x of TODO) if (x !== 'respuesta') quitar(raiz, x);
};
export const ventana = (raiz, ahora = Date.now()) =>
  edad(raiz, 'ventana', ahora) < VIVA ? leer(raiz, 'ventana') : null;
/** Claude Code ya abrió en esta conversación: lo dice el hook de inicio. */
export const marcarArranque = (raiz, charla) => escribir(raiz, 'arranco', { charla });
const arranco = (raiz, v) => leer(raiz, 'arranco')?.charla === v?.charla;
export const yaArranco = (raiz) => {
  const v = leer(raiz, 'ventana');
  return Boolean(v) && arranco(raiz, v);
};

/** Claude Code se cerró sin haber empezado: la persona escogió «No, exit» o cerró la ventana. */
export function seCerro(raiz) {
  const v = leer(raiz, 'ventana');
  if (v && !arranco(raiz, v) && leer(raiz, 'respuesta')?.charla !== v.charla)
    escribir(raiz, 'respuesta', {
      charla: v.charla,
      pregunta: v.pregunta,
      texto: '',
      estado: 'cerro',
      cuando: Date.now(),
    });
}

/** La persona pidió ver la ventana. Se usa una sola vez. */
export function quiereVerla(raiz) {
  if (!leer(raiz, 'ver')) return false;
  quitar(raiz, 'ver');
  return true;
}
export const pedirVerla = (raiz) => {
  if (ventana(raiz)) escribir(raiz, 'ver', {});
};
/** ¿Hay que subirla? Atajo pide un permiso, o Claude Code pregunta algo antes de empezar. */
export function hayQueVerla(raiz, ahora = Date.now()) {
  const v = leer(raiz, 'ventana');
  const r = leer(raiz, 'respuesta');
  return (
    Boolean(v) &&
    ((r?.charla === v.charla && r.estado === 'permiso') || (!arranco(raiz, v) && ahora - v.desde > SIN_ARRANCAR))
  );
}
/** Terminó de contestar hace rato y nadie siguió. */
export const abandonada = (raiz, ahora = Date.now()) => {
  const r = leer(raiz, 'respuesta');
  return deAhora(r, leer(raiz, 'ventana')) && r.estado === 'lista' && ahora - r.cuando > ABANDONADA;
};

// ---------- Lo que está haciendo ----------

const HACE = [
  [/\bscripts[\\/]entregar\.mjs/, 'documento'],
  [/\bscripts[\\/]bandeja\.mjs/, 'lee'],
  [/\bscripts[\\/]preparar\.mjs/, 'prepara'],
  [/\bscripts[\\/](?:anotar|diario|memoria|perfil)\.mjs/, 'anota'],
];
/** Mientras contesta, que la espera diga algo: busca en internet, lee, arma un documento, lo anota o lo deja listo para mandar. */
export function marcarQueHace(raiz, charla, { tool_name: con = '', tool_input: { command = '' } = {} }) {
  const que = /^Web/.test(con) ? 'busca' : HACE.find(([r]) => r.test(command))?.[1];
  if (que) escribir(raiz, 'hace', { charla, que });
}

// ---------- Lo que contestó ----------

/** ¿Lo último que contestó es de lo que se le pidió ahora, o de antes? */
const deAhora = (r, v) => Boolean(r) && (!v || r.charla === v.charla);

/**
 * Lo llama el hook de cierre. `sigue`: el hook le pidió algo más (anotar), así que todavía no termina.
 * Si después de eso solo dice "listo, quedó anotado", se queda la respuesta de verdad.
 */
export function guardarRespuesta(raiz, { charla, sesion, texto, sigue = false, estado = 'lista' }) {
  const antes = leer(raiz, 'respuesta');
  const entera = String(texto ?? '').trim();
  const nueva = entera.slice(0, TOPE);
  const laDeAntes =
    antes?.charla === charla &&
    antes.estado === 'sigue' &&
    antes.texto.length > 160 &&
    nueva.length < antes.texto.length * 0.4;
  const { pregunta = '' } = [leer(raiz, 'ventana'), antes].find((x) => x?.charla === charla) ?? {}; // con la ventana cerrada, se sigue sabiendo a qué contestó
  escribir(raiz, 'respuesta', {
    charla,
    pregunta,
    sesion: sesion ?? charla,
    texto: laDeAntes ? antes.texto : nueva,
    larga: laDeAntes ? antes.larga === true : entera.length > TOPE,
    estado: sigue ? 'sigue' : estado,
    cuando: Date.now(),
  });
}

/** Un texto para otra persona, con su sobre aparte. Si se sabe quién es, `a` dice cómo mandárselo con un clic. */
function conSobre(raiz, b, previos) {
  const r = recado(b, previos);
  const gente = r.para ? buscarContacto(leerContactos(raiz), r.para) : [];
  const [c] = gente;
  const por = gente.length !== 1 ? '' : c.correo && (r.asunto || !c.celular) ? 'correo' : c.celular ? 'whatsapp' : '';
  return { ...b, ...r, ...(por ? { a: { nombre: c.nombre, por } } : {}) };
}

const deCarta = (b) => b?.t === 'cita' || b?.t === 'codigo';

/** Lo que muestra la página, o null si no hay nada que mostrar. */
export function leerCharla(raiz, ahora = Date.now()) {
  const v = ventana(raiz, ahora);
  const r = leer(raiz, 'respuesta');
  if (!v) {
    // La cerró de un golpe, con la X: queda el rastro de lo que había pedido, y nada contestó a eso
    const rastro = edad(raiz, 'ventana', ahora) < VENCE ? leer(raiz, 'ventana') : null;
    const cerro =
      r?.estado === 'cerro'
        ? r
        : rastro && r?.charla !== rastro.charla
          ? { ...rastro, cuando: ahora - edad(raiz, 'ventana', ahora) }
          : null;
    if (cerro)
      return ahora - cerro.cuando < VENCE
        ? {
            viva: false,
            arranco: false,
            pregunta: cerro.pregunta ?? '',
            desde: cerro.cuando,
            estado: 'cerro',
            hace: '',
            bloques: [],
            deAntes: false,
            cuando: cerro.cuando,
          }
        : null;
    if (!r?.texto || ahora - r.cuando > A_LA_VISTA) return null;
  }
  const esta = deAhora(r, v);
  const estado = !v ? 'lista' : !esta || r.estado === 'sigue' ? 'pensando' : r.estado;
  // Si sigue la misma conversación, lo de antes queda a la vista mientras piensa
  const { bloques } = leerDocumento(esta || v.sigue ? (r?.texto ?? '') : '');
  const hace = estado === 'pensando' ? leer(raiz, 'hace') : null;
  return {
    viva: Boolean(v),
    arranco: !v || esta || arranco(raiz, v),
    pregunta: v?.pregunta ?? r?.pregunta ?? '',
    desde: v?.desde ?? 0,
    estado,
    hace: hace?.charla === v?.charla ? (hace?.que ?? '') : '',
    bloques: bloques.flatMap((b, k) =>
      deCarta(b)
        ? conSobre(raiz, b, bloques.slice(0, k))
        : esSobre(b) && deCarta(bloques.slice(k).find((x) => !esSobre(x)))
          ? []
          : b,
    ),
    deAntes: !esta,
    larga: r?.larga === true && (esta || v.sigue === true),
    pregunto: estado === 'lista' && terminaEnPregunta(r?.texto),
    cuando: r?.cuando ?? 0,
  };
}
export const olvidarCharla = (raiz) => {
  for (const x of TODO) quitar(raiz, x);
};
/** Con qué nombre la retoma Claude Code. No es el de la ventana si la persona escribió /clear en ella. */
export const sesionParaSeguir = (raiz) => nombreDeSesion(leer(raiz, 'respuesta')?.sesion);
/** El nombre va en un comando: uno que empiece por guion se leería como una opción. */
export const nombreDeSesion = (x) => (/^[a-z0-9][\w-]{0,63}$/i.test(x ?? '') ? x : '');

// ---------- Lo que ella escribe después ----------

/** Si todavía hay uno esperando turno en la misma conversación, van los dos. */
export function pedir(raiz, pedido) {
  const antes = leer(raiz, 'pedido');
  const juntos = antes?.texto && pedido.texto && pedido.sigue && !pedido.ya && Date.now() - antes.cuando < VENCE;
  escribir(raiz, 'pedido', {
    ...pedido,
    ...(juntos ? { texto: `${antes.texto}\n\n${pedido.texto}`, sigue: antes.sigue } : {}),
    cuando: Date.now(),
  });
}
/** El pedido que ya se puede atender: el que no espera (`ya`, `cerrar`), o cualquiera si Atajo terminó de contestar. */
export function tomarPedido(raiz, ahora = Date.now()) {
  const p = leer(raiz, 'pedido');
  if (!p) return null;
  if (ahora - p.cuando > VENCE) {
    quitar(raiz, 'pedido');
    return null;
  }
  const r = leer(raiz, 'respuesta');
  const libre = deAhora(r, leer(raiz, 'ventana')) && !['sigue', 'permiso'].includes(r.estado) && ahora - r.cuando > 600; // un respiro: Claude Code termina de guardar la conversación
  if (!p.ya && !p.cerrar && !libre) return null;
  quitar(raiz, 'pedido');
  return p;
}
