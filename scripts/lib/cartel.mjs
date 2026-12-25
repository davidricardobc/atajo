// Un cartel: una sola hoja para pegar en la puerta o en la nevera, con la letra más grande que quepa. El borrador se escribe normal.
//
//   # VACACIONES
//   ## Del 18 al 29 de enero
//   Volvemos el martes 2 de febrero.
//
// Un aviso corto va centrado. Si trae una lista, una tabla o varios títulos (las citas del mes), va a la izquierda, que se lee mejor.
// El tamaño se calcula aquí, midiendo a ojo cada letra, para que el Word y el PDF salgan iguales.

import { soloTexto, tituloEnDos } from './documento.mjs';

export const MARGEN = 45; // puntos: 1,6 cm
const MAXIMO = 54; // puntos del texto corrido
const MINIMO = 15;
/** Cuántas veces el tamaño del texto corrido: [letra, aire de arriba, aire de abajo]. */
export const PARTES = {
  t1: [2.5, 0, 0.55],
  t2: [1.5, 0.75, 0.2],
  t3: [1.2, 0.6, 0.15],
  texto: [1, 0, 0.5],
  punto: [1, 0, 0.32],
  celda: [0.9, 0.2, 0.2],
};
const ALTO = 1.22; // de un renglón

/** El ancho de un texto en negrita, en veces el tamaño de la letra. Con letras de Arial, que son las más anchas que pueden salir. */
const ancho = (t) =>
  [...t].reduce(
    (s, c) =>
      s + (/[iljtfr.,:;!'|()[\] ]/.test(c) ? 0.33 : /[mwMW@%—]/.test(c) ? 0.9 : /[A-ZÁÉÍÓÚÑ&]/.test(c) ? 0.72 : 0.58),
    0,
  );
/** En cuántos renglones cabe. */
function renglones(texto, tamano, cabe) {
  let [n, va] = [1, 0];
  for (const p of texto.split(/\s+/).filter(Boolean)) {
    const w = ancho(p) * tamano;
    if (va && va + w + 0.33 * tamano > cabe) {
      n++;
      va = 0;
    }
    va += (va ? 0.33 * tamano : 0) + w;
  }
  return n;
}
/** Un título no se parte por la mitad de una palabra: si "VACACIONES" no cabe, baja la letra. */
export const deTitulo = (en, base, cabe) =>
  Math.min(base * PARTES.t1[0], cabe / Math.max(1, ...soloTexto(en).split(/\s+/).map(ancho)));

const lineasDe = (en) =>
  en.reduce(
    (l, x) => {
      if (x.salto) l.push('');
      else l[l.length - 1] += x.texto ?? '';
      return l;
    },
    [''],
  );
/** Lo alto que sale todo con esa letra. */
function alto(bloques, base, cabe) {
  const caja = (tipo, texto, w = cabe, tamano = base * PARTES[tipo][0]) =>
    lineasDe(texto).reduce((s, l) => s + renglones(l, tamano, w), 0) * tamano * ALTO +
    base * (PARTES[tipo][1] + PARTES[tipo][2]);
  const uno = (b) => {
    if (b.t === 'titulo' && b.nivel === 1) {
      const { antes, en } = tituloEnDos(b.en);
      return (antes ? caja('t3', [{ texto: antes }]) : 0) + caja('t1', en, cabe, deTitulo(en, base, cabe));
    }
    if (b.t === 'titulo') return caja(b.nivel === 2 ? 't2' : 't3', b.en);
    if (b.t === 'parrafo') return caja('texto', b.en);
    if (b.t === 'lista')
      return b.items.reduce(
        (s, it) => s + caja('punto', it.en, cabe - 1.4 * base) + it.bloques.reduce((n, x) => n + uno(x), 0),
        0,
      );
    if (b.t === 'tabla') {
      const w = cabe / b.lados.length;
      return b.filas.reduce((s, f) => s + Math.max(...f.map((en) => caja('celda', en, w - 0.8 * base))), 0);
    }
    if (b.t === 'cita') return b.bloques.reduce((s, x) => s + uno(x), base);
    if (b.t === 'linea') return base;
    if (b.t === 'imagen') return 200;
    return b.t === 'codigo' ? b.texto.split('\n').length * base * ALTO : 0;
  };
  return bloques.reduce((s, b) => s + uno(b), 0);
}

/** { base: puntos del texto corrido, centrado, sobra }. `sobra`: no cupo en una hoja ni con la letra más chica de un cartel. */
export function aLaMedida(doc, [w, h]) {
  const [cabeW, cabeH] = [w - 2 * MARGEN, (h - 2 * MARGEN) * 0.95];
  let base = MAXIMO;
  while (base > MINIMO && alto(doc.bloques, base, cabeW) > cabeH) base -= 0.5;
  const centrado =
    !doc.bloques.some((b) => ['lista', 'tabla'].includes(b.t)) &&
    doc.bloques.filter((b) => b.t === 'titulo' && b.nivel > 1).length < 3;
  return { base, centrado, cabe: cabeW, sobra: alto(doc.bloques, base, cabeW) > cabeH };
}
