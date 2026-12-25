// El mismo mensaje para varias personas, uno por uno: "2 de 7 · Ana Torres". Cada quien recibe el suyo, en su propio chat y con
// su nombre, y el clic de enviar lo da siempre la persona.
//
// - Queda en .atajo/filas.json hasta terminar: se puede cerrar la página y seguir mañana donde iba.
// - Al terminar se anota una sola vez a quiénes les mandó. A quien se saltó, no.
// - Hasta 50 de una vez: es para gente que ya la conoce, no para escribirles a desconocidos.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { aSuNombre, comoSaludar, quienEs } from './contactos.mjs';
import { escribirSiCambio, leerKit, leerTexto } from './comun.mjs';
import { di } from './idiomas.mjs';
import { numero } from './telefono.mjs';

export const TOPE = 50;
const DIAS = 30; // una fila que nadie terminó en un mes ya no sirve
const ruta = (raiz) => path.join(raiz, '.atajo', 'filas.json');
const fallo = (codigo, mensaje) => Object.assign(new Error(mensaje), { codigo });

export function leerFilas(raiz, ahora = Date.now()) {
  try {
    return JSON.parse(leerTexto(ruta(raiz))).filter(
      (f) => f.id && f.gente?.length && ahora - f.creada < DIAS * 86400000,
    );
  } catch {
    return [];
  }
}
function guardar(raiz, filas) {
  fs.mkdirSync(path.dirname(ruta(raiz)), { recursive: true });
  escribirSiCambio(ruta(raiz), `${JSON.stringify(filas)}\n`);
}
const una = (raiz, id) =>
  leerFilas(raiz).find((f) => f.id === id) ??
  (() => {
    throw fallo(409, 'cambio');
  })();
const cambiar = (raiz, fila) =>
  guardar(
    raiz,
    leerFilas(raiz).map((f) => (f.id === fila.id ? fila : f)),
  );

/** Para el tablero: cuántos van, sin los mensajes. */
export const resumenDe = ({ id, titulo, orden, creada, gente }) => ({
  id,
  titulo,
  orden,
  creada,
  van: gente.filter((x) => x.va).length,
  son: gente.length,
});

/**
 * Arma la fila. gente: [{ a: 'Luis' o 'Luis 300 123 4567', texto? }]; si alguien no trae su texto, va el de todos con su nombre.
 * Devuelve { fila, guardar: los contactos nuevos, faltan: de quiénes no se sabe el número o el correo }. De esos se abre igual,
 * y la persona los escoge allá.
 */
export function armarFila(
  raiz,
  { orden = 'whatsapp', titulo = '', asunto = '', texto = '', cierra = '', celular, gente = [] },
) {
  if (!['whatsapp', 'correo'].includes(orden))
    throw fallo(400, di('solo por WhatsApp o por correo', 'only by WhatsApp or email'));
  const medio = orden === 'correo' ? 'correo' : 'celular';
  const { indicativo } = leerKit(raiz).enviar ?? {};
  const van = [];
  const nuevos = [];
  const faltan = [];
  for (const { a, texto: suyo } of gente) {
    if (!String(a ?? '').trim()) continue;
    const q = quienEs(raiz, a, medio);
    if (q.falta === 'cual')
      throw fallo(
        400,
        di(
          `hay ${q.entre.length} que se llaman así: ${q.entre.slice(0, 6).join(', ')}. Escribe el nombre completo`,
          `there are ${q.entre.length} with that name: ${q.entre.slice(0, 6).join(', ')}. Write the full name`,
        ),
      );
    let valor = '';
    if (!q.falta)
      try {
        valor = medio === 'celular' ? numero(q.valor, indicativo) : q.valor;
      } catch (e) {
        throw fallo(400, q.nombre ? `${q.nombre}: ${e.message}` : e.message);
      }
    else faltan.push(q.nombre);
    if (van.some((x) => (valor ? x.a === valor : x.nombre === q.nombre))) continue; // dos veces la misma persona es una
    if (q.guardar) nuevos.push(q.guardar);
    van.push({
      nombre: q.nombre || (medio === 'celular' ? `+${valor}` : valor),
      a: valor,
      texto: aSuNombre(String(suyo ?? texto).trim(), q.nombre),
    });
  }
  if (!van.length) throw fallo(400, di('escoge al menos a una persona', 'choose at least one person'));
  if (van.length > TOPE)
    throw fallo(
      400,
      di(
        `van ${van.length} personas, y de una vez caben ${TOPE}`,
        `that's ${van.length} people, and ${TOPE} fit at a time`,
      ),
    );
  if (van.some((x) => !x.texto)) throw fallo(400, di('falta el mensaje', 'the message is missing'));
  const fila = {
    id: crypto.randomBytes(6).toString('hex'),
    titulo: String(titulo).trim().slice(0, 80) || primerasPalabras(van[0].texto),
    orden,
    asunto: String(asunto).trim().slice(0, 200),
    cierra: String(cierra ?? ''),
    creada: Date.now(),
    ...(celular && { celular: true }),
    ...(gente.some((x) => x.texto !== undefined) && { distintos: true }),
    gente: van,
  };
  guardar(raiz, [...leerFilas(raiz).slice(-9), fila]);
  return { fila, guardar: nuevos, faltan };
}
/** Sin título, se sabe cuál es por lo primero que dice después del saludo. */
function primerasPalabras(texto) {
  const l =
    texto
      .replace(
        /^\s*[¡!]?\s*(?:hola|buen[oa]s?(?:\s+(?:d[ií]as?|tardes|noches))?|hi|hello|hey|dear)\b[^.!:\n]{0,60}[.!:\n]+\s*/iu,
        '',
      )
      .replace(/\s+/g, ' ')
      .trim() || texto.trim();
  return l.length <= 48 ? l : `${l.slice(0, l.lastIndexOf(' ', 48))}…`;
}

export const verFila = (raiz, id) => una(raiz, id);
/** Para la página: cómo decirle a cada quien en los botones ("Saltar a Ana"). Si dos se llaman igual, allá sale el nombre completo. */
export function aLaVista(fila) {
  const saludos = fila.gente.map((x) => comoSaludar(x.nombre));
  return {
    ...fila,
    gente: fila.gente.map((x, k) => ({
      ...x,
      saludo: saludos.filter((s) => s === saludos[k]).length > 1 ? '' : saludos[k],
    })),
  };
}

/** Qué pasó con esa persona: 'enviado' o 'saltado'. `termino` es true cuando no falta nadie. */
export function pasar(raiz, { id, k, va }) {
  const fila = una(raiz, id);
  if (!fila.gente[k] || !['enviado', 'saltado'].includes(va)) throw fallo(409, 'cambio');
  fila.gente[k].va = va;
  cambiar(raiz, fila);
  return { fila, termino: fila.gente.every((x) => x.va) };
}

/** Lo que corrigió en el de una persona: solo en ese o, con `todos`, también en los que faltan, cada uno con su nombre. */
export function corregirFila(raiz, { id, k, texto, todos = false }) {
  const fila = una(raiz, id);
  const esta = fila.gente[k];
  const dice = String(texto ?? '').trim();
  if (!esta) throw fallo(409, 'cambio');
  if (!dice) throw fallo(400, di('falta el mensaje', 'the message is missing'));
  const saludo = comoSaludar(esta.nombre);
  const deTodos = saludo
    ? dice.replace(
        new RegExp(`(?<!\\p{L})${saludo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`, 'gu'),
        '[nombre]',
      )
    : dice;
  esta.texto = dice;
  if (todos) for (const x of fila.gente) if (x !== esta && !x.va) x.texto = aSuNombre(deTodos, x.nombre);
  cambiar(raiz, fila);
  return { fila };
}

/** Se va de la lista: ya terminó, o la persona no quiere seguir. Devuelve { fila, quienes: a los que sí les mandó }. */
export function quitarFila(raiz, id) {
  const fila = una(raiz, id);
  guardar(
    raiz,
    leerFilas(raiz).filter((f) => f.id !== id),
  );
  return { fila, quienes: fila.gente.filter((x) => x.va === 'enviado').map((x) => x.nombre) };
}
