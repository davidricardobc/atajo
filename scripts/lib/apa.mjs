// Un trabajo en normas APA (séptima edición), como lo piden en el colegio y la universidad. El borrador se escribe normal:
//
//   # Título del trabajo          y debajo, una por línea: quién, universidad, materia, profesor y fecha → portada
//   ## Introducción               los títulos quedan en su nivel: centrado, a la izquierda, en cursiva
//   ## Referencias                hoja aparte, sangría francesa y en orden alfabético
//
// La letra, el interlineado, las márgenes y el número de página los ponen docx.mjs y documento-html.mjs.

import { soloTexto } from './documento.mjs';
import { di } from './idiomas.mjs';

const ROTULO = /^(?:tabla|figura|table|figure)\s*\d/i;
const REFERENCIAS = /^(?:lista de )?(?:referencias|bibliograf[ií]a|references|bibliography|works cited)\b/i;

/** Un párrafo con saltos de línea, como varios renglones. */
const renglones = (en) =>
  en
    .reduce(
      (l, x) => {
        if (x.salto) l.push([]);
        else l.at(-1).push(x);
        return l;
      },
      [[]],
    )
    .filter((l) => l.length);
const esCorto = (b) => b.t === 'parrafo' && renglones(b.en).every((l) => soloTexto(l).length <= 120);

/** Devuelve { doc, avisos }: las mismas partes, con la portada y las referencias en su puesto. */
export function enApa(doc) {
  const resto = [...doc.bloques];
  const bloques = [];
  const avisos = [];
  const titulo = resto[0]?.t === 'titulo' && resto[0].nivel === 1 ? resto.shift() : null;
  if (titulo) {
    const fin = resto.findIndex((b) => !esCorto(b));
    const cabe = fin > 0 && ['titulo', 'hoja', 'linea'].includes(resto[fin].t);
    if (cabe) {
      bloques.push({
        t: 'portada',
        titulo: titulo.en,
        renglones: resto.splice(0, fin).flatMap((b) => renglones(b.en)),
      });
      if (resto[0].t !== 'titulo') resto.shift();
    } else
      avisos.push(
        di(
          'No traía portada. Si la piden: debajo del título, una por línea, quién lo hizo, universidad, materia, profesor y fecha.',
          'It has no title page. If one is required: below the title, one per line, who wrote it, university, course, instructor, and date.',
        ),
      );
    bloques.push(titulo);
  }
  let referencias = null;
  for (const [i, b] of resto.entries()) {
    if (b.t === 'titulo') {
      if (referencias) bloques.push(...enOrden(referencias));
      referencias = REFERENCIAS.test(soloTexto(b.en).trim()) ? [] : null;
      if (referencias && bloques.at(-1)?.t !== 'hoja') bloques.push({ t: 'hoja' });
      bloques.push(b);
    } else if (referencias && b.t === 'parrafo') referencias.push(b.en);
    else if (referencias && b.t === 'lista') referencias.push(...b.items.map((it) => it.en));
    else
      bloques.push(
        b.t === 'parrafo' && ['tabla', 'imagen'].includes(resto[i + 1]?.t) && ROTULO.test(soloTexto(b.en))
          ? { ...b, t: 'rotulo' }
          : b,
      );
  }
  if (referencias) bloques.push(...enOrden(referencias));
  else avisos.push(di('No tiene la sección Referencias.', 'It has no References section.'));
  return { doc: { ...doc, bloques }, avisos };
}

/** En orden alfabético por autor (o por título, si no tiene), y con la dirección completa a la vista. */
function enOrden(l) {
  const autor = (en) => soloTexto(en).split(/[.,(]/)[0].trim();
  return l
    .map((en) => ({
      t: 'referencia',
      en: en.map((x) => (/^https?:/.test(x.url ?? '') && x.url.includes(x.texto) ? { ...x, texto: x.url } : x)),
    }))
    .sort(
      (a, b) =>
        autor(a.en).localeCompare(autor(b.en), 'es', { sensitivity: 'base' }) ||
        soloTexto(a.en).localeCompare(soloTexto(b.en), 'es'),
    );
}
