#!/usr/bin/env node
// Arma la línea de tiempo por palabra: el texto corregido de cada escena con los tiempos de lo que se oyó.
// Uso: node linea-de-tiempo.mjs --escenas escenas.json --palabras palabras.json --salida linea-de-tiempo.json
//                               [--toma toma-limpia.mp4] [--video toma-limpia.mp4] [--antes 0.15]

import fs from 'node:fs';
import path from 'node:path';
import { duracion, detectarSilencios, numero, seg, arrancar } from './herramientas.mjs';

const AYUDA = `
Arma la línea de tiempo por palabra para Remotion: el texto corregido de cada escena con los
tiempos de lo que se oyó en la toma limpia.

Uso:
  node linea-de-tiempo.mjs --escenas escenas.json --palabras palabras.json --salida linea-de-tiempo.json [opciones]

Entradas:
  --escenas    JSON con [{ "id": "gancho", "texto": "lo que se dijo, bien escrito" }, ...] en orden.
  --palabras   JSON de transcribir.mjs hecho sobre la toma limpia.
Opciones:
  --toma ruta    la toma limpia. Con ella ajusta cada palabra a los silencios reales (la transcripción
                 adelanta el inicio después de una pausa) y toma la duración exacta.
  --video ruta   ruta del video tal como la verá Remotion, relativa a public/ (por defecto toma-limpia.mp4).
  --antes 0.15   segundos que cada escena arranca antes de su primera palabra (por defecto 0.15).

Imprime qué porcentaje de palabras coincidió. Por debajo de 85 % revisa escenas.json contra lo
que se dijo de verdad. Con --toma necesita ffmpeg y ffprobe; sin ella, solo Node.
`;

/** Palabra en minúsculas, sin acentos ni signos, para comparar. */
export function normal(texto) {
  return String(texto)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function distancia(a, b) {
  let previa = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const fila = [i];
    for (let j = 1; j <= b.length; j++) {
      fila[j] = Math.min(previa[j] + 1, fila[j - 1] + 1, previa[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previa = fila;
  }
  return previa[b.length];
}

/** Costo de emparejar dos palabras: 0 iguales, 0.4 una empieza con la otra, 0.6 se parecen, 1 distintas. */
export function costo(a, b) {
  const x = normal(a);
  const y = normal(b);
  if (!x || !y) return 1;
  if (x === y) return 0;
  if (x.startsWith(y) || y.startsWith(x)) return 0.4;
  return distancia(x, y) / Math.max(x.length, y.length) <= 0.34 ? 0.6 : 1;
}

/**
 * Ajusta las palabras oídas a los silencios reales: si una palabra empieza dentro de un silencio,
 * empieza cuando el silencio termina; si termina dentro de uno, termina cuando el silencio empieza.
 */
export function pegarASilencios(palabras, silencios, holgura = 0.02) {
  return palabras.map((p) => {
    let { inicio, fin } = p;
    const enInicio = silencios.find((s) => inicio >= s.inicio - holgura && inicio < s.fin);
    if (enInicio) inicio = enInicio.fin;
    const enFin = silencios.find((s) => fin > s.inicio && fin <= s.fin + holgura);
    if (enFin) fin = Math.max(inicio + 0.08, enFin.inicio);
    if (fin <= inicio) fin = inicio + 0.12;
    return { ...p, inicio: +inicio.toFixed(3), fin: +fin.toFixed(3) };
  });
}

/**
 * Empareja el texto corregido con lo oído (alineación por programación dinámica) y reparte los tiempos.
 * Las palabras corregidas sin pareja toman un tiempo interpolado entre sus vecinas.
 * Devuelve { palabras: [{ texto, inicio, fin, escena }], coincidencia }.
 */
export function alinear(objetivo, oidas, total) {
  const n = objetivo.length;
  const m = oidas.length;
  const tabla = Array.from({ length: n + 1 }, (_, i) =>
    new Float64Array(m + 1).fill(0).map((_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      tabla[i][j] = Math.min(
        tabla[i - 1][j - 1] + costo(objetivo[i - 1].texto, oidas[j - 1].texto),
        tabla[i - 1][j] + 1,
        tabla[i][j - 1] + 1,
      );
    }
  }
  const pareja = new Array(n).fill(null);
  let iguales = 0;
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    const c = costo(objetivo[i - 1].texto, oidas[j - 1].texto);
    if (Math.abs(tabla[i][j] - (tabla[i - 1][j - 1] + c)) < 1e-9) {
      if (c < 1) {
        pareja[i - 1] = oidas[j - 1];
        if (c === 0) iguales++;
      }
      i--;
      j--;
    } else if (Math.abs(tabla[i][j] - (tabla[i - 1][j] + 1)) < 1e-9) {
      i--;
    } else {
      j--;
    }
  }
  const tiempos = pareja.map((p) => (p ? { inicio: p.inicio, fin: p.fin } : null));
  for (let k = 0; k < n; k++) {
    if (tiempos[k]) continue;
    let a = k - 1;
    while (a >= 0 && !tiempos[a]) a--;
    let b = k + 1;
    while (b < n && !tiempos[b]) b++;
    const desde = a >= 0 ? tiempos[a].fin : 0;
    const hasta = b < n ? tiempos[b].inicio : total;
    const huecos = b - a - 1;
    const paso = Math.max(0, hasta - desde) / huecos;
    for (let q = a + 1; q < b; q++) {
      const orden = q - a - 1;
      tiempos[q] = { inicio: desde + paso * orden, fin: desde + paso * (orden + 1) };
    }
  }
  let previo = 0;
  const palabras = objetivo.map((o, k) => {
    const inicio = Math.max(previo, tiempos[k].inicio);
    const fin = Math.max(inicio + 0.05, tiempos[k].fin);
    previo = inicio;
    return { texto: o.texto, inicio: +inicio.toFixed(3), fin: +fin.toFixed(3), escena: o.escena };
  });
  return { palabras, coincidencia: n ? +(iguales / n).toFixed(3) : 0 };
}

/** Valida escenas.json. */
export function leerEscenas(datos) {
  if (!Array.isArray(datos) || !datos.length)
    throw new Error('escenas.json debe ser una lista con al menos una escena');
  const vistos = new Set();
  return datos.map((e, i) => {
    if (!e || typeof e.id !== 'string' || !e.id.trim()) throw new Error(`la escena ${i + 1} no tiene "id"`);
    if (vistos.has(e.id)) throw new Error(`el id "${e.id}" está repetido en escenas.json`);
    vistos.add(e.id);
    if (typeof e.texto !== 'string' || !e.texto.trim()) throw new Error(`la escena "${e.id}" no tiene "texto"`);
    return { id: e.id, texto: e.texto.trim() };
  });
}

/** Línea de tiempo completa a partir de escenas, palabras oídas y la duración total. */
export function armarLinea(escenas, oidas, { total, video = 'toma-limpia.mp4', antes = 0.15 } = {}) {
  const lista = leerEscenas(escenas);
  const objetivo = lista.flatMap((e, indice) => e.texto.split(/\s+/).map((texto) => ({ texto, escena: indice })));
  const fin = total || (oidas.length ? oidas[oidas.length - 1].fin + 0.5 : 0);
  const { palabras, coincidencia } = alinear(objetivo, oidas, fin);
  const inicios = lista.map((_, indice) => {
    if (indice === 0) return 0;
    const primera = palabras.find((p) => p.escena === indice);
    return Math.max(0, primera.inicio - antes);
  });
  for (let k = 1; k < inicios.length; k++) inicios[k] = Math.max(inicios[k], inicios[k - 1]);
  const escenasConTiempo = lista.map((e, k) => ({
    id: e.id,
    inicio: +inicios[k].toFixed(3),
    fin: +(k < lista.length - 1 ? inicios[k + 1] : fin).toFixed(3),
  }));
  return {
    video,
    duracion: +fin.toFixed(3),
    coincidencia,
    escenas: escenasConTiempo,
    palabras: palabras.map(({ texto, inicio, fin: f }) => ({ texto, inicio, fin: f })),
  };
}

function leerJson(ruta, nombre) {
  if (!ruta || ruta === true) throw new Error(`falta --${nombre}`);
  if (!fs.existsSync(ruta)) throw new Error(`no existe ${ruta}`);
  return JSON.parse(fs.readFileSync(ruta, 'utf8').replace(/^﻿/, ''));
}

arrancar(import.meta.url, AYUDA, ({ banderas }) => {
  const escenas = leerJson(banderas.escenas, 'escenas');
  let oidas = leerJson(banderas.palabras, 'palabras');
  if (!banderas.salida || banderas.salida === true) throw new Error('falta --salida');
  let total = null;
  if (banderas.toma && banderas.toma !== true) {
    total = duracion(banderas.toma);
    oidas = pegarASilencios(oidas, detectarSilencios(banderas.toma, { umbral: -40, minima: 0.1 }));
  }
  const linea = armarLinea(escenas, oidas, {
    total,
    video: banderas.video && banderas.video !== true ? banderas.video : 'toma-limpia.mp4',
    antes: numero(banderas.antes, 'antes', 0.15),
  });
  fs.mkdirSync(path.dirname(path.resolve(banderas.salida)), { recursive: true });
  fs.writeFileSync(banderas.salida, `${JSON.stringify(linea, null, 1)}\n`, 'utf8');
  console.log(
    `Coincidencia con el texto corregido: ${Math.round(linea.coincidencia * 100)} % de ${linea.palabras.length} palabras.`,
  );
  if (linea.coincidencia < 0.85)
    console.log('Aviso: menos de 85 %. Revisa que escenas.json diga lo que se dijo de verdad.');
  console.log(`Escenas: ${linea.escenas.map((e) => `${e.id} ${seg(e.inicio)}-${seg(e.fin)}`).join(' | ')}`);
  console.log(`Línea de tiempo: ${banderas.salida} (${seg(linea.duracion)} s)`);
});
