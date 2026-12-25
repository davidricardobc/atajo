/** Un texto como nombre de archivo: 'Óptica Claro & Cía.' → 'optica-claro-cia' */
export const paraNombre = (t, tope = 60) =>
  String(t)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, tope)
    .replace(/-+$/, '');

const CHICAS = /^(?:de|del|la|las|el|los|y|e|o|a|al|en|por|para|con|sin|un|una|of|the|and|for|to|in|on|at|by|or)$/;
const inicial = (p) => (/^\p{Ll}+(?!\p{L})/u.test(p) ? p.charAt(0).toUpperCase() + p.slice(1) : p); // «iPhone» se queda
const enCapital = (p) => (CHICAS.test(p.toLowerCase()) ? p.toLowerCase() : inicial(p.toLowerCase()));

// «Reunión del 12», «Lista de precios»: va en mayúscula porque empieza la frase. «Marta de la Torre» sí es un nombre.
const EMPIEZA = /(?:^|[\n.:!?])[\s#*_>|()\d.-]*$/u;
const DE_COSA = /^\s+(?:del\s+\d|(?:de|del|para|of|for)\s+(?!(?:la|las|los|el|the|an?)\s+[^\p{Ll}])\p{Ll})/u;

/** Cada palabra de un texto, como va escrita: si sale alguna vez en minúscula, así. Las que solo salen en mayúsculas no dicen nada. */
function escritas(texto, llave) {
  const m = new Map();
  for (const x of texto.matchAll(/\p{L}+/gu)) {
    const [p, k, fin] = [x[0], llave(x[0]), x.index + x[0].length];
    if (p === p.toUpperCase()) continue;
    const deCosa =
      p !== p.toLowerCase() &&
      DE_COSA.test(texto.slice(fin, fin + 30)) &&
      EMPIEZA.test(texto.slice(Math.max(0, x.index - 12), x.index));
    if (!m.has(k) || p === p.toLowerCase()) m.set(k, deCosa ? p.toLowerCase() : p);
  }
  return m;
}

/** Un texto como nombre de un archivo que se le manda a alguien: con espacios y tildes, y sin lo que Windows no deja. */
export function comoArchivo(t, tope = 110) {
  const limpio = String(t)
    .normalize('NFC')
    .replace(/[\\/:*?"<>|%$`\p{Cc}\p{Cf}]+/gu, ' ')
    .replace(/'/g, '’')
    .replace(/\s+/g, ' ')
    .replace(/^[-.~\s]+/, '')
    .slice(0, tope)
    .replace(/[\s.]+$/, '');
  return /^(?:con|prn|aux|nul|com\d|lpt\d)$/i.test(limpio) ? `${limpio} 1` : limpio; // Windows se reserva esos nombres
}

/** Las que solo salen en mayúsculas. En un título dan la tilde («COTIZACIÓN» → cotización); en medio de una frase son siglas («IVA»). */
function enGrande(texto) {
  const m = new Map();
  for (const linea of texto.split('\n')) {
    const deTitulo = linea === linea.toUpperCase();
    for (const [p] of linea.matchAll(/\p{Lu}{2,}(?!\p{L})/gu)) {
      const k = paraNombre(p);
      if (!deTitulo && p.length < 6) m.set(k, p);
      else if (!m.has(k)) m.set(k, p.toLowerCase());
    }
  }
  return m;
}

/** «carta-recibos-concepcion-laborda» → «Carta recibos Concepción Laborda»: el nombre del archivo, con las tildes del documento. Un número como «C-122» sale como está escrito. */
export function comoSeLee(asunto, texto = '') {
  const [escrita, grande] = [escritas(texto, (p) => paraNombre(p)), enGrande(texto)];
  const numeros = new Map(
    [...texto.matchAll(/(?<![\p{L}\p{N}-])\p{Lu}{1,5}-\d{1,8}(?![\p{L}\p{N}])/gu)].map(([x]) => [paraNombre(x), x]),
  );
  const partes = asunto.split('-');
  const l = [];
  for (let i = 0; i < partes.length; i += 1) {
    const numero = numeros.get(`${partes[i]}-${partes[i + 1]}`);
    l.push(numero ?? escrita.get(partes[i]) ?? grande.get(partes[i]) ?? partes[i]);
    if (numero) i += 1;
  }
  return inicial(l.join(' '));
}

/** En inglés un título lleva cada palabra en mayúscula, menos las chicas: «Call Sheet Week 5», «Corrections to Hand In». */
export const tituloIngles = (t) =>
  t.replace(/[\p{L}\p{N}’']+/gu, (p, i) => (i && CHICAS.test(p) && i + p.length < t.length ? p : inicial(p)));

/** «CUENTA DE COBRO» → «Cuenta de cobro», y «COTIZACIÓN PARA ANA RUIZ» → «Cotización para Ana Ruiz»: cada palabra como va en el documento. Una sigla se queda. */
export function comoTitulo(titulo, texto = '') {
  const t = titulo.trim();
  if (t !== t.toUpperCase() || !/\p{L}{6}/u.test(t)) return inicial(t);
  const escrita = escritas(texto, (p) => p.toLowerCase());
  return inicial(
    t.replace(
      /\p{L}+/gu,
      (p) => escrita.get(p.toLowerCase()) ?? (p.length > 4 || CHICAS.test(p.toLowerCase()) ? p.toLowerCase() : p),
    ),
  );
}

/** Cómo se llama un documento a la vista, ni todo en mayúsculas ni sin tildes: salen de lo que dice (`texto`). «optica claro cuentas» → «Óptica Claro Cuentas». */
export function comoDocumento(titulo, texto = '') {
  const limpio = comoTitulo(titulo.replace(/\s+/g, ' ').trim(), texto);
  return /^[\w\s]+$/.test(limpio) ? comoSeLee(limpio.toLowerCase().replace(/ /g, '-'), texto) : limpio;
}

/** El nombre que va en una carpeta, escrito como sale en el documento: «notaria-tercera» → «Notaría Tercera». Si no sale, el de la carpeta. */
export function comoSeLlama(carpeta, texto = '') {
  const partes = carpeta.split('-');
  const palabras = [...texto.matchAll(/[\p{L}\p{N}]+/gu)];
  let enMayusculas = '';
  for (let i = 0; i < palabras.length; i++) {
    if (paraNombre(palabras[i][0]) !== partes[0]) continue;
    const fin = palabras[i + partes.length - 1];
    const dicho = fin && texto.slice(palabras[i].index, fin.index + fin[0].length);
    if (!dicho || /\n/.test(dicho) || paraNombre(dicho) !== carpeta) continue;
    if (dicho !== dicho.toUpperCase() && dicho !== dicho.toLowerCase()) return dicho;
    enMayusculas ||= dicho;
  }
  return (enMayusculas || partes.join(' ')).replace(/\p{L}+/gu, enCapital).replace(/^\p{Ll}/u, (x) => x.toUpperCase());
}

/** Un nombre que viene de afuera: sin carpetas, sin signos que Windows no acepta y sin letras invisibles (hay una que voltea el nombre, y con ella un programa parece un PDF). */
export const nombreLimpio = (n) =>
  String(n)
    .replace(/\\/g, '/')
    .split('/')
    .at(-1)
    .replace(/[\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/[\u0000-\u001f<>:"|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ (?=\.[^.]*$)/, '')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .slice(-150);
