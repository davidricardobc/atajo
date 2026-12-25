// El día en un solo texto, para llevarlo en el celular: primero lo de hoy y lo de mañana, después el resto de la lista en su orden.
// Lo usan el tablero («Llevarme el día») y preparar.mjs dia. Se lo manda ella misma, a su propio chat: aquí nada se envía.

import { paraElla } from './a-mano.mjs';
import { cuadro } from './celular.mjs';
import { sinElDia } from './fechas.mjs';
import { di } from './idiomas.mjs';
import { region } from './region.mjs';
import { leerListas } from './semana.mjs';

const conMayuscula = (x) => `${x[0]?.toUpperCase() ?? ''}${x.slice(1)}`;
const cabeEnUnCuadro = (enlace) => {
  try {
    cuadro(enlace);
    return true;
  } catch {
    return false;
  }
};

/** Cuándo es, si es ya: "Hoy", "Mañana" o "Se venció". Lo demás conserva el día en su texto. */
function para({ dia }) {
  if (!dia || dia.faltan > 1 || dia.faltan < -14) return '';
  return dia.faltan === 1
    ? di('Mañana', 'Tomorrow')
    : dia.faltan === 0
      ? di('Hoy', 'Today')
      : di('Se venció', 'Overdue');
}

/**
 * { titulo: 'Miércoles 23 de diciembre', texto }. Sin nada pendiente, el texto va vacío.
 * `enlace` convierte el texto en la dirección que va en el cuadro: si no cabe, se dejan las últimas por fuera y se dice cuántas son.
 */
export function elDia(raiz, enlace = (t) => t, ahora = new Date()) {
  const fecha = ahora.toLocaleDateString(region(), { weekday: 'long', day: 'numeric', month: 'long' });
  const titulo = conMayuscula(di(fecha.replace(',', ''), fecha));
  const listas = leerListas(raiz, ahora);
  // Lo que dicen sus archivos va primero en cada día: son las citas y las cuentas, con su hora
  const suyos = paraElla(raiz, listas, ahora).map((x) => ({ texto: x.texto, dia: { faltan: x.faltan } }));
  const urge = (x) =>
    ({ '': 3, [di('Hoy', 'Today')]: 0, [di('Mañana', 'Tomorrow')]: 1, [di('Se venció', 'Overdue')]: 2 })[para(x)];
  const lineas = [...suyos, ...listas.cola, ...listas.suyas]
    .sort((a, b) => urge(a) - urge(b))
    .map((x) => (para(x) ? `- *${para(x)}:* ${sinElDia(x.texto)}` : `- ${conMayuscula(x.texto)}`));
  if (!lineas.length) return { titulo, texto: '' };
  const armar = (n) =>
    [
      `*${titulo}*`,
      ...lineas.slice(0, n),
      ...(n < lineas.length
        ? [di(`- Y ${lineas.length - n} más en el tablero`, `- And ${lineas.length - n} more on the board`)]
        : []),
    ].join('\n');
  let n = lineas.length;
  while (n > 1 && !cabeEnUnCuadro(enlace(armar(n)))) n -= 1;
  return { titulo, texto: armar(n) };
}
