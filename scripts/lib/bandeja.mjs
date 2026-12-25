// Qué archivos tiene la persona. Va aparte y liviano: lo miran el inicio de la conversación y cada mensaje.

import fs from 'node:fs';
import path from 'node:path';
import { cambiarAjustes, leerKit, leerTexto, listarArchivos, plano, rutaRelativa } from './comun.mjs';
import { di } from './idiomas.mjs';
import { EN_LA_RAIZ, EN_LA_RAIZ_ANTES, rutaDe } from './lugares.mjs';
import { nombreEsSecreto } from './secretos.mjs';

export const DE_TEXTO = ['.csv', '.tsv', '.txt'];
export const DE_OFICINA = [
  '.xlsx',
  '.xlsm',
  '.xls',
  '.ods',
  '.docx',
  '.docm',
  '.doc',
  '.odt',
  '.rtf',
  '.pdf',
  '.eml',
  '.msg',
  '.xml',
  '.zip',
  '.ics',
];

const NO_CUENTAN =
  /^(?:\.|~\$)|^(?:leeme|readme)\.(?:txt|md)$|^(?:desktop\.ini|thumbs\.db|node_modules|__pycache__)$|\.lnk$/i;
// Lo que hay de Atajo en la carpeta principal, hoy o en una versión vieja (bandeja.test.mjs lo compara con git). Lo demás lo puso la persona.
const DEL_KIT = new Set(
  [
    ...EN_LA_RAIZ,
    ...Object.keys(EN_LA_RAIZ_ANTES),
    'docs',
    'guias',
    'idiomas',
    'plantillas',
    'scripts',
    'AGENTS.md',
    'Atajo.cmd',
    'CHANGELOG.md',
    'CLAUDE.md',
    'CLAUDE.local.md',
    'CONTRIBUIR.md',
    'CREDITOS.md',
    'LEEME.md',
    'LEEME.txt',
    'LICENSE',
    'README.en.md',
    'README.es.md',
    'README.md',
    'Start here.txt',
    'kit.json',
  ].map((x) => x.toLowerCase()),
);
/** ¿Eso, en la carpeta principal, lo puso la persona? */
export const esSuelto = (nombre) => !NO_CUENTAN.test(nombre) && !DEL_KIT.has(nombre.toLowerCase());
/** Lo que soltó en la carpeta principal y no en la bandeja: al arrastrar un archivo a «atajo» cae ahí. Vale como si estuviera en la bandeja. */
export function sueltos(raiz) {
  try {
    return fs
      .readdirSync(raiz, { withFileTypes: true })
      .filter((e) => (e.isFile() || e.isDirectory()) && esSuelto(e.name));
  } catch {
    return [];
  }
}
/** Los archivos sueltos y los de las carpetas sueltas, con su ruta. */
export const rutasSueltas = (raiz, extensiones) =>
  sueltos(raiz).flatMap((e) =>
    e.isDirectory()
      ? listarArchivos(path.join(raiz, e.name), { extensiones })
      : extensiones.includes(path.extname(e.name).toLowerCase())
        ? [path.join(raiz, e.name)]
        : [],
  );

/** Lo que la persona dejó, lo más nuevo primero: [{ nombre, ruta, bytes, cuando, escrito }]: cuándo llegó y cuándo se escribió. Mira hasta tres carpetas adentro. */
export function enBandeja(raiz) {
  const salida = [];
  const andar = (d, n, base, hijos = null) => {
    try {
      hijos ??= fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of hijos) {
      if (NO_CUENTAN.test(e.name)) continue;
      const ruta = path.join(d, e.name);
      if (e.isDirectory()) {
        if (n < 3) andar(ruta, n + 1, base);
        continue;
      }
      if (!e.isFile()) continue;
      const s = fs.statSync(ruta);
      // Al copiar un archivo se conserva su fecha vieja: la de llegada es la de creación, donde el disco la guarda
      // El nombre lo puso otra persona y entra a la conversación: en una línea y corto
      salida.push({
        nombre: path
          .relative(base, ruta)
          .replace(/\\/g, '/')
          .replace(/[\u0000-\u001f`]/g, ' ')
          .slice(0, 120),
        ruta,
        bytes: s.size,
        cuando: Math.max(s.mtimeMs, s.birthtimeMs || 0),
        escrito: s.mtimeMs,
      });
    }
  };
  andar(rutaDe(raiz, 'bandeja'), 0, rutaDe(raiz, 'bandeja'));
  andar(raiz, 0, raiz, sueltos(raiz));
  return salida.sort((a, b) => b.cuando - a.cuando);
}

/** Dónde queda lo que cambió después en un archivo que no se puede corregir por dentro (un PDF, una foto). */
export const CAMBIOS = 'conocimiento/cambios-en-archivos.md';
export const notasDeCambios = (raiz) => {
  try {
    return leerTexto(rutaDe(raiz, CAMBIOS));
  } catch {
    return '';
  }
};
/** Lo que cambió después en ese archivo: va delante de lo que dice, siempre que se lee. '' si nada. */
export function avisoDeCambios(raiz, nombre, notas = notasDeCambios(raiz)) {
  const l = notas
    .split(/\r?\n/)
    .filter((x) => x.startsWith(`- «${nombre}»`))
    .map((x) => x.slice(x.indexOf('»') + 1).replace(/^:\s*/, ''));
  return l.length
    ? `${di('OJO, después de este archivo cambió', 'HEADS UP, this changed after this file')}: ${l.join(' · ')}\n`
    : '';
}

/** Los que ella pidió no leer. Van por su nombre: vale aunque el archivo cambie de carpeta. */
export const estaAparte = (raiz) => {
  const l = new Set([leerKit(raiz).inicio.sin_leer ?? []].flat().map((x) => plano(String(x))));
  return (ruta) => l.size > 0 && l.has(plano(path.basename(ruta)));
};
/** De una lista de archivos, sin esos. */
export const sinAparte = (raiz, lista) => {
  const aparte = estaAparte(raiz);
  return lista.filter((x) => !aparte(x.ruta ?? x));
};
export function apartar(raiz, nombre, si = true) {
  cambiarAjustes(raiz, (a) => {
    const antes = [a.inicio?.sin_leer ?? []].flat().filter((x) => plano(String(x)) !== plano(nombre));
    return { ...a, inicio: { ...a.inicio, sin_leer: si ? [...antes, nombre] : antes } };
  });
}

/**
 * Todos sus archivos, lo más nuevo primero: lo que hay en la bandeja, y las tablas, textos y documentos que ya se guardaron con un
 * cliente o un proyecto. A cada uno le agrega { rel, ext }. Los que guardan claves no salen.
 */
export function susArchivos(raiz) {
  const guardados = ['clientes', 'proyectos', 'conocimiento']
    .flatMap((c) => listarArchivos(rutaDe(raiz, c), { extensiones: [...DE_TEXTO, ...DE_OFICINA] }))
    .map((ruta) => {
      const s = fs.statSync(ruta);
      return {
        nombre: path.basename(ruta),
        ruta,
        bytes: s.size,
        cuando: Math.max(s.mtimeMs, s.birthtimeMs || 0),
        escrito: s.mtimeMs,
      };
    });
  return [...enBandeja(raiz), ...guardados]
    .filter((x) => !nombreEsSecreto(x.ruta))
    .sort((a, b) => b.cuando - a.cuando)
    .map((x) => ({
      ...x,
      rel: rutaRelativa(raiz, x.ruta).replace(/[\u0000-\u001f`<>"]/g, ' '),
      ext: path.extname(x.ruta).toLowerCase(),
    }));
}
