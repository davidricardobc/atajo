// ¿Una página se queda quieta al abrirla? Si trae un programa, o una imagen o un estilo de internet, al abrirla podría
// llevarse lo que dice adentro. Lo preguntan abrir.mjs y el tablero antes de abrir una que está en este computador.
//
// Busca en todo el texto, sin seguir las marcas como un navegador: así no hay forma de esconderle algo entre comillas o en
// un comentario. A cambio, una página que habla de programación puede parecer dudosa, y ahí se le pregunta a la persona.
// Un enlace normal no cuenta: ese lo toca ella.

import fs from 'node:fs';

const TOPE = 8 * 1024 * 1024;
const CORREN =
  /<(?:[\w.-]+:)?(?:script|i?frame|frameset|object|embed|applet|base|form|portal|animate\w*|set|discard|handler|listener)(?=[\s/>]|$)|[\s"'/]on[a-z]{3,}\s*=|\bsrcdoc\s*=|<\?xml-stylesheet|<!ENTITY|\u0000/i;
const CON_DIRECCION =
  /[\s"'/](srcset|imagesrcset|src|poster|background|data|action|formaction|ping|manifest|lowsrc|dynsrc|codebase|classid|attributionsrc|(?:xlink:)?href)\s*=(?=\s*(?:"([^"]*)|'([^']*)|([^\s>]*)))/gi;
const CARGAN_HREF = /<(?:[\w.-]+:)?(?:image|feimage|font-face-uri)(?=[\s/>])/i; // en un dibujo SVG
const DE_META = /^(?:content-type|content-language|content-security-policy|x-ua-compatible)$/i;
const SENAS = {
  colon: ':',
  sol: '/',
  bsol: '\\',
  period: '.',
  tab: '',
  newline: '',
  amp: '&',
  quot: '"',
  apos: "'",
  lpar: '(',
};
const letra = (n) => {
  try {
    return String.fromCodePoint(n);
  } catch {
    return '';
  }
};
/** Como lo entiende el navegador: "&#104;ttp" es "http". */
const descifrar = (t) =>
  t
    .replace(/&#x([0-9a-f]+);?/gi, (_, x) => letra(parseInt(x, 16)))
    .replace(/&#(\d+);?/g, (_, x) => letra(Number(x)))
    .replace(/&(\w+);/g, (todo, x) => SENAS[x.toLowerCase()] ?? todo);

/** ¿Lleva a otra parte? Lo de su misma carpeta, un pedazo de la página (#) o algo que viene adentro (data:), no. */
function sale(direccion) {
  const d = descifrar(direccion).replace(/[\u0000-\u0020"']/g, '');
  return (
    !/^data:(?:image|font|audio|video)\//i.test(d) &&
    (/^(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i.test(d) || /^[^/?#]*&\w+;/.test(d))
  );
}

/** true si al abrirla no corre nada ni llama a nadie. */
export function esQuieta(texto) {
  if (CORREN.test(texto)) return false;
  if (
    [...texto.matchAll(/http-equiv\s*=\s*["']?([^"'>]*)/gi)].some(
      ([, x]) => !DE_META.test(descifrar(x).trim().split(/\s/)[0]),
    )
  )
    return false;
  if ([...texto.matchAll(/<link(?=[\s/>])([^>]*)/gi)].some(([, x]) => !/href\s*=\s*["']?\s*data:image\//i.test(x)))
    return false; // un estilo de la carpeta puede llamar a otro
  let enlaces = false;
  for (const m of texto.matchAll(CON_DIRECCION)) {
    const valor = m[2] ?? m[3] ?? m[4];
    if (!(/srcset$/i.test(m[1]) ? valor.split(/,\s+|\s+/) : [valor]).some(sale)) continue;
    const deEnlace =
      /href$/i.test(m[1]) && /^<a(?:rea)?\s/i.test(texto.slice(texto.lastIndexOf('<', m.index), m.index + 1));
    if (!deEnlace || /^\s*javascript:/i.test(descifrar(valor).replace(/[\u0000-\u001f]/g, ''))) return false;
    enlaces = true;
  }
  if (enlaces && CARGAN_HREF.test(texto)) return false;
  const estilos = descifrar(texto).replace(/\\([0-9a-f]{1,6})\s?/gi, (_, x) => letra(parseInt(x, 16)));
  return (
    !/@import/i.test(estilos) &&
    ![...estilos.matchAll(/(?:url|image-set|src)\(([^)]{0,2000})/gi)].some(
      ([, x]) => sale(x) || /["']\s*(?:https?:|[\\/]{2})/i.test(x.replace(/^\s*["']?data:.*/is, '')),
    )
  );
}

/** Lo mismo, de un archivo. Lo que no es una página (un PDF, una foto) siempre está quieto; si no se puede leer entera, no. */
export function archivoQuieto(ruta) {
  if (!/\.(?:x?html?|svgz?|xml|mht(?:ml)?)$/i.test(ruta)) return true;
  if (/\.(?:svgz|mht(?:ml)?)$/i.test(ruta) || fs.statSync(ruta).size > TOPE) return false;
  const datos = fs.readFileSync(ruta);
  return esQuieta(datos[0] === 0xff && datos[1] === 0xfe ? datos.toString('utf16le') : datos.toString('utf8'));
}
