// ¿Dos textos hablan de lo mismo? Se comparan las raíces de sus palabras, no sinónimos. Lo usan las reglas (memoria.mjs) y los datos
// (datos.mjs), para no guardar dos veces lo mismo.

import { plano } from './comun.mjs';

const VACIAS = new Set(
  `a al algo ante asi aun bien cada como con cual cuando cuanto de del desde donde dos el ella ellos en entre era es esa ese eso esta estan este esto fue ha hace hacer hacia hasta hay haz la las le les lo los mas me menos mi mis mucho muy nada ni no nos o otra otro para pero por porque pues que quien se sea ser si sido siempre nunca sin sobre solo son su sus tambien tan te tengo ti tiene toda todas todo todos tu tus un una unas uno unos usa usar uses usen use ya yo
  the and for with not never always when what that this from your you are but because into onto have has had will would should don dont does do any all`.split(
    /\s+/,
  ),
);
// "cortas" y "corto", "opción" y "opciones": sin plural ni género, las primeras cinco letras.
const tronco = (p) => (p.length > 4 ? p.replace(/(?:es|s)$/, '').replace(/[aeo]$/, '') : p).slice(0, 5);
/** Las raíces de las palabras de un texto. Para comparar muchos, se calculan una vez y se pasan en lugar del texto. */
export const raices = (t) =>
  t instanceof Set
    ? t
    : new Set(
        plano(t)
          .split(/[^\p{L}\p{N}]+/u)
          .filter((p) => p.length > 2 && !VACIAS.has(p))
          .map(tronco),
      );

/** De 0 a 1: cuánto del texto más corto está en el otro. Compara raíces de palabras, no sinónimos. */
export function parecido(a, b) {
  const [x, y] = [raices(a), raices(b)];
  const menor = Math.min(x.size, y.size);
  return menor ? [...x].filter((p) => y.has(p)).length / menor : 0;
}

/** ¿Dos cosas dicen casi lo mismo? Más exigente que parecido: pide al menos tres palabras en común, o todas. */
export function repite(a, b) {
  const [x, y] = [raices(a), raices(b)];
  const comunes = [...x].filter((p) => y.has(p)).length;
  return comunes >= 3 ? comunes / Math.min(x.size, y.size) >= 0.6 : comunes === 2 && x.size === 2 && y.size === 2;
}
