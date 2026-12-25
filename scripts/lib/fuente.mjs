// ¿Ese renglón está en el archivo, y dónde? Aquí se comprueba cada pregunta de estudio antes de guardarla (lib/estudiar.mjs).
//
// Se abre el archivo de verdad y se busca lo citado sin contar mayúsculas, tildes, espacios, saltos, viñetas ni guiones de fin de
// renglón. Las cifras y sus signos sí cuentan: «7,3» no está en «-7,3» ni en «17,3». El sitio (página, diapositiva, minuto o
// título) lo saca este programa, no Claude.

import fs from 'node:fs';
import path from 'node:path';
import { losArchivos } from './buscar.mjs';
import { rutaRelativa } from './comun.mjs';
import { DE_FOTO } from './foto.mjs';
import { di } from './idiomas.mjs';
import { leerDoc } from './leer-doc.mjs';
import { conNombresDeAqui } from './lugares.mjs';
import { loEscrito } from './oir.mjs';
import { nombreDeClaves, nombreEsSecreto } from './secretos.mjs';
import { DE_VIDEO, DE_VOZ } from './sonido.mjs';

const MAS_CORTO = 12; // letras: «ATP» está en todas partes y no prueba nada
const SUENA = [...DE_VOZ, ...DE_VIDEO];
const extension = (r) => path.extname(r).toLowerCase();
const ES_LAMINA = /\.(?:pptx?|ppsx?|odp)$/i;

// ---------- Comparar ----------

const LETRA = /[\p{L}\p{N}]/u;
const SIN_MARCAS = /[*_`"'«»“”‘’„]|==/g;
const VINETA = /^\s*(?:[-*•▪◦‣·–—]\s+|\|\s*|#{1,6}\s+|\d{1,3}[.)]\s+(?=\S))/;
/** Lo que queda de un texto para compararlo: las letras seguidas, de qué renglón es cada una y dónde empieza cada palabra. */
function seguido(renglones) {
  const [letras, renglon, empieza, suelta] = [[], [], [], []]; // suelta: antes había un espacio
  let corte = true;
  renglones.forEach((crudo, k) => {
    const l = crudo
      .replace(VINETA, '')
      .replace(SIN_MARCAS, '')
      .replace(/[‐‑‒–—−]/g, '-')
      .replace(/\s\|\s?|\s-\s/g, ' ');
    for (const [i, c] of [...l].entries()) {
      if (/[\s\u00ad\u200b]/u.test(c)) {
        corte = corte || c !== '\u00ad';
        continue;
      }
      // El guion entre dos letras no cuenta: en un PDF puede ser el que parte la palabra al final del renglón
      if (
        c === '-' &&
        LETRA.test(letras.at(-1) ?? '') &&
        !/\d/.test(letras.at(-1)) &&
        !/^-\s*\d/.test([...l].slice(i).join(''))
      ) {
        corte = true;
        continue;
      }
      for (const x of c
        .normalize('NFKC')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()) {
        letras.push(x);
        renglon.push(k);
        suelta.push(corte);
        empieza.push(corte || !LETRA.test(x) || !LETRA.test(letras.at(-2) ?? ''));
        corte = false;
      }
    }
    corte = true;
  });
  return { texto: letras.join(''), letras, renglon, empieza, suelta };
}

/** ¿Lo de antes o lo de después le cambia la cifra? «30» no está en «130», «30,5» ni «-30». */
function cifraCortada({ letras, suelta }, i, hasta) {
  const cifra = (k) => /\d/.test(letras[k] ?? '');
  const junto = (k) => k < letras.length && !suelta[k];
  const deAntes =
    cifra(i) &&
    ((junto(i) && cifra(i - 1)) ||
      (junto(i) && /[.,]/.test(letras[i - 1] ?? '') && junto(i - 1) && cifra(i - 2)) ||
      (letras[i - 1] === '-' && (suelta[i - 1] || !LETRA.test(letras[i - 2] ?? ''))));
  return (
    deAntes ||
    (cifra(hasta - 1) &&
      junto(hasta) &&
      (cifra(hasta) || (/[.,]/.test(letras[hasta]) && junto(hasta + 1) && cifra(hasta + 1))))
  );
}

/** En qué renglón empieza lo citado, o -1. */
function buscar(todo, cita) {
  const q = seguido(cita.split('\n')).texto;
  if (!q) return { en: -1 };
  for (let i = todo.texto.indexOf(q); i !== -1; i = todo.texto.indexOf(q, i + 1)) {
    const hasta = i + q.length;
    if (!todo.empieza[i] || (hasta < todo.letras.length && !todo.empieza[hasta]) || cifraCortada(todo, i, hasta))
      continue;
    const entero =
      (i === 0 || todo.renglon[i - 1] !== todo.renglon[i]) &&
      (hasta === todo.letras.length || todo.renglon[hasta] !== todo.renglon[hasta - 1]);
    return { en: todo.renglon[i], corto: q.length < MAS_CORTO && !entero };
  }
  return { en: -1 };
}

// ---------- El sitio ----------

const DE_PAGINA = /^\[(?:pág\.|page) (\d+)\]$/;
const DE_LAMINA = /^## (\d+)\. ?(.*)$/;
const DE_MINUTO = /^\((?:minuto|minute) (\d+)\)\s*/;
const DE_TITULO = /^#{1,6}\s+(\S.*)$/;

/** Los renglones del archivo sin las marcas que pone el lector, y el sitio de cada uno: { que: 'pagina', n } o { que: 'titulo', texto }. */
function conSitio(ruta, texto) {
  const ext = extension(ruta);
  const crudos = texto.split(/\r?\n/);
  const conMinutos = crudos.some((l) => DE_MINUTO.test(l));
  const conTitulos = crudos.some((l) => DE_TITULO.test(l));
  let sitio = ext === '.pdf' ? { que: 'pagina', n: 1 } : null;
  const [renglones, sitios] = [[], []];
  crudos.forEach((l, k) => {
    const [pagina, lamina, minuto, titulo] = [
      ext === '.pdf' && DE_PAGINA.exec(l),
      ES_LAMINA.test(ext) && DE_LAMINA.exec(l),
      DE_MINUTO.exec(l),
      DE_TITULO.exec(l),
    ];
    if (pagina) {
      sitio = { que: 'pagina', n: Number(pagina[1]) };
      return;
    }
    if (lamina) sitio = { que: 'lamina', n: Number(lamina[1]) };
    else if (minuto) sitio = { que: 'minuto', n: Number(minuto[1]) };
    else if (ext !== '.pdf' && !ES_LAMINA.test(ext) && !conMinutos && titulo)
      sitio = {
        que: 'titulo',
        texto: titulo[1]
          .replace(/[*_`#]/g, '')
          .trim()
          .slice(0, 80),
      };
    renglones.push(lamina ? lamina[2] : minuto ? l.replace(DE_MINUTO, '') : l);
    sitios.push(sitio ?? (['.txt', '.md'].includes(ext) && !conTitulos ? { que: 'renglon', n: k + 1 } : null));
  });
  return { ...seguido(renglones), sitios };
}

/** «diapositiva 14», como se le dice a ella. '' si no hay sitio que decir. */
export function comoSitio(s) {
  if (!s) return '';
  if (s.que === 'titulo') return di(`«${s.texto}»`, `"${s.texto}"`);
  return `${{ pagina: di('página', 'page'), lamina: di('diapositiva', 'slide'), minuto: di('minuto', 'minute'), renglon: di('renglón', 'line') }[s.que]} ${s.n}`;
}
const ESCRITO = /,\s*(?:(página|page|diapositiva|slide|minuto|minute|renglón|line)\s+(\d+)|«([^»]*)»|"([^"]*)")\s*$/iu;
const QUE_ES = {
  página: 'pagina',
  page: 'pagina',
  diapositiva: 'lamina',
  slide: 'lamina',
  minuto: 'minuto',
  minute: 'minuto',
  renglón: 'renglon',
  line: 'renglon',
};
/** «bandeja/clase.pptx, diapositiva 14» → { ruta, sitio }. */
export function partirFuente(escrita) {
  const m = ESCRITO.exec(escrita);
  const ruta = (m ? escrita.slice(0, m.index) : escrita).trim();
  return {
    ruta,
    sitio: !m
      ? null
      : m[1]
        ? { que: QUE_ES[m[1].toLowerCase()], n: Number(m[2]) }
        : { que: 'titulo', texto: m[3] ?? m[4] },
  };
}

// ---------- El archivo ----------

/** Dónde está hoy ese archivo: donde dice, o con el mismo nombre en otra de sus carpetas. '' si ya no está. */
export function dondeEsta(raiz, dicha) {
  const suelta = String(dicha ?? '')
    .trim()
    .replace(/^["'«]|["'»]$/g, '');
  if (!suelta) return '';
  const hay = (r) => {
    try {
      return fs.statSync(r).isFile();
    } catch {
      return false;
    }
  };
  const directo = [
    path.resolve(raiz, suelta),
    path.resolve(raiz, conNombresDeAqui(raiz, suelta.replace(/\\/g, '/'))),
  ].find(hay);
  if (directo) return directo;
  const nombre = path.basename(suelta.replace(/\\/g, '/')).normalize('NFC').toLowerCase();
  const iguales = losArchivos(raiz).filter((x) => path.basename(x.ruta).normalize('NFC').toLowerCase() === nombre);
  return iguales.length === 1 ? iguales[0].ruta : '';
}
/** Como se escribe en preguntas.md: desde la carpeta de Atajo si está adentro. */
export function comoRuta(raiz, ruta) {
  const rel = rutaRelativa(raiz, ruta);
  return rel.startsWith('..') || path.isAbsolute(rel) ? ruta.replace(/\\/g, '/') : rel;
}

const copiarla = (ruta) =>
  di(
    `no trae letras que se puedan comprobar. Mírala con Read, copia lo que dice en «${path.basename(loEscrito(ruta))}», al lado, y repite`,
    `it has no text to check against. Look at it with Read, copy what it says into "${path.basename(loEscrito(ruta))}", next to it, and try again`,
  );

/** Abre cada archivo una sola vez. `lector(dicha)` → { ruta, buscar(cita) } o lanza con el porqué. */
export function lectorDeFuentes(raiz) {
  const abiertos = new Map();
  const abrir = (dicha) => {
    const ruta = dondeEsta(raiz, dicha);
    if (!ruta) throw new Error(di(`no encontré «${dicha}»`, `I couldn't find "${dicha}"`));
    if (nombreEsSecreto(ruta) || nombreDeClaves(ruta))
      throw new Error(
        di('ese archivo parece guardar claves y no se lee', 'that file seems to hold passwords, so it is not read'),
      );
    const [suena, foto] = [SUENA.includes(extension(ruta)), DE_FOTO.includes(extension(ruta))];
    const escrita = loEscrito(ruta);
    let leida = ruta;
    let doc;
    if (suena || foto) {
      if (!fs.existsSync(escrita))
        throw new Error(
          suena
            ? di(
                'primero hay que escribir lo que dice: `node scripts/bandeja.mjs leer` con ese archivo',
                'first write down what it says: `node scripts/bandeja.mjs leer` with that file',
              )
            : copiarla(ruta),
        );
      leida = escrita;
    }
    try {
      doc = leerDoc(leida);
    } catch (e) {
      if (!e.seVe) throw e;
      if (!fs.existsSync(escrita)) throw new Error(copiarla(ruta));
      leida = escrita;
      doc = leerDoc(leida);
    }
    return { ruta, nota: doc.nota ?? '', ...conSitio(leida, doc.texto ?? '') };
  };
  return (dicha) => {
    if (!abiertos.has(dicha)) {
      try {
        abiertos.set(dicha, abrir(dicha));
      } catch (e) {
        abiertos.set(dicha, e);
      }
    }
    const doc = abiertos.get(dicha);
    if (doc instanceof Error) throw doc;
    return {
      ruta: doc.ruta,
      buscar: (cita) => {
        const { en, corto } = buscar(doc, cita);
        return en === -1 ? null : { sitio: doc.sitios[en], corto };
      },
    };
  };
}

// ---------- Lo que responde ----------

const VACIAS = new Set(
  'a al con cuando de del donde el en entre es esta este la las lo los mas no o para por que se ser si sin son su sus un una y the of to for is are in on at by it its and or an as that this with not from be'.split(
    ' ',
  ),
);
const palabras = (t) =>
  [...t.matchAll(/[\p{L}\p{N}]+(?:[-.,/][\p{L}\p{N}]+)*/gu)].map((m) => ({
    en: m.index,
    hasta: m.index + m[0].length,
    p: m[0]
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase(),
  }));
/** El renglón partido en [antes, lo que responde, después], para resaltarlo. Manda lo que venga entre ==…==; si no, lo que la respuesta repite. */
export function resaltar(cita, respuesta) {
  const marcada = /^([\s\S]*?)==([\s\S]+?)==([\s\S]*)$/.exec(cita);
  if (marcada) return marcada.slice(1).map((x) => x.replace(/==/g, ''));
  const suyas = new Set(
    palabras(respuesta)
      .map((x) => x.p)
      .filter((p) => !VACIAS.has(p) && (p.length > 2 || /\d/.test(p))),
  );
  const l = palabras(cita);
  let mejor = null;
  for (let i = 0; i < l.length; i++) {
    if (!suyas.has(l[i].p)) continue;
    let [hasta, cuantas] = [i, 1];
    for (let j = i + 1; j < l.length && j - hasta <= 3; j++)
      if (suyas.has(l[j].p)) {
        hasta = j;
        cuantas += 1;
      } else if (!VACIAS.has(l[j].p)) break;
    if (!mejor || cuantas > mejor.cuantas)
      mejor = {
        de: l[i].en,
        a: l[hasta].hasta + (/^[+%°]+/.exec(cita.slice(l[hasta].hasta))?.[0].length ?? 0),
        cuantas,
      };
  }
  return mejor ? [cita.slice(0, mejor.de), cita.slice(mejor.de, mejor.a), cita.slice(mejor.a)] : ['', cita, ''];
}

/** Las cifras de la respuesta que el renglón no trae: puede ser una cuenta, o un descuido. */
export const cifrasDeMas = (respuesta, cita) => {
  const de = (t) => [...new Set(t.match(/\d+(?:[.,]\d+)*/g) ?? [])];
  const hay = de(cita);
  return de(respuesta).filter((x) => !hay.includes(x));
};
