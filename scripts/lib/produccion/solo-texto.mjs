// @ts-check
// ¿Este cambio solo toca unas palabras que lee la gente? Un horario o una frase no necesitan otro agente que lea el
// proyecto entero: los relee quien los cambió, y siguen igual las pruebas, el ensayo y la vuelta atrás.
//
// Ante la duda, no: cualquier renglón de código, un número con precio, una promesa (envío, gratis, garantía) o una
// consulta van al guardián.
//
// EN: Does this change only touch a few words people read? Opening hours or a sentence don't need another agent to read
// the whole project: whoever changed them reads them again, and the tests, the rehearsal and the rollback stay the
// same. When in doubt, no: any line of code, a price, a promise (shipping, free, warranty) or a query goes to the
// guardian.

const HASTA = 10; // renglones
const DE_PRUEBA = /(?:^|\/)(?:tests?|pruebas?|specs?|__tests__)\/|(?:^|[/_.-])(?:tests?|pruebas?|spec)[_.-][^/]*$/i;

/** Lo que cuesta plata, compromete, abre una puerta o toca datos no es «solo un texto». */
const PESA = new RegExp(
  String.raw`[$€£¥%]|\b(?:usd|cop|mxn|eur)\b` +
    String.raw`|preci|pric|pag[ao]|payment|\bpay|cobr|charg|cuesta|cost|valor|total|descuent|discount|cup[oó]n|coupon` +
    String.raw`|env[ií]|shipping|deliver|entrega|grati|\bfree\b|garant|warrant|devol|refund|return` +
    String.raw`|clave|contrase|password|token|secret|\b(?:select|insert|update|delete|drop|alter)\b` +
    String.raw`|https?:|@`,
  'i',
);
/** Palabras seguidas, como las escribiría una persona: sin rutas, llaves ni signos de código. */
const FRASE = String.raw`[\p{L}\p{N} .,:;¡!¿?«»()-]+`;
/** Entre comillas solo cuenta si empieza como una frase: 'nombre asc' o class="boton rojo" cambian lo que hace. */
const ENTRE_COMILLAS = new RegExp(String.raw`(["'])[¡¿«]?\p{Lu}(?=[^"']* )${FRASE}\1`, 'gu');
const ENTRE_ETIQUETAS = new RegExp(String.raw`>${FRASE}</`, 'gu');
const sinFrases = (renglon) => renglon.replace(ENTRE_COMILLAS, '«»').replace(ENTRE_ETIQUETAS, '></');

/**
 * ¿Son los mismos renglones con otras palabras?
 * @param {string[]} salen
 * @param {string[]} entran
 */
const mismaForma = (salen, entran) =>
  salen.length === entran.length &&
  salen.every((l, i) => {
    const otro = entran[i];
    return !PESA.test(l) && !PESA.test(otro) && sinFrases(l) !== l && sinFrases(l) === sinFrases(otro);
  });

/** @param {string} dif lo que contesta `git diff -U0 --no-renames` */
export function soloTexto(dif) {
  let renglones = 0;
  for (const archivo of dif.split(/^diff --git /m).slice(1)) {
    const [titulo, ...trozos] = archivo.split(/^@@.*$/m);
    const ruta = /^\+\+\+ b\/(.+?)\t?$/m.exec(titulo)?.[1];
    // Uno nuevo, borrado, binario o con otros permisos no es cambiar una frase
    if (!ruta || !trozos.length || /^(?:new|deleted|old) (?:file )?mode|^--- \/dev\/null/m.test(titulo)) return false;
    for (const trozo of trozos) {
      const de = (signo) =>
        trozo
          .split('\n')
          .filter((l) => l.startsWith(signo))
          .map((l) => l.slice(1));
      const [salen, entran] = [de('-'), de('+')];
      if (DE_PRUEBA.test(ruta) && !salen.length) continue; // agregar una prueba no cambia lo que sale
      renglones += entran.length;
      if (!mismaForma(salen, entran)) return false;
    }
  }
  return renglones > 0 && renglones <= HASTA;
}
