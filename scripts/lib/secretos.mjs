// Nombres de archivo que guardan secretos. Lo usan la guardia (PreToolUse) y el cierre (Stop).
// Misma lista que permissions.deny en .claude/settings.json, el .gitignore y el .ignore del kit (lo cuida permisos.test.mjs).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { rutaReal, esCarpeta, esDeRed, aTiempo } from './consola.mjs';
import { di } from './idiomas.mjs';

export const SECRETOS = [
  { patron: /^\.env(\..+)?$/i, excepcion: /\.(example|sample|template|dist|ejemplo|plantilla)$/i, nombre: '.env' },
  { patron: /^.+\.env$/i, excepcion: /^(example|sample|template|ejemplo|plantilla)\.env$/i, nombre: '*.env' },
  { patron: /^\.envrc$/i, nombre: '.envrc' },
  { patron: /\.pem$/i, nombre: '*.pem' },
  { patron: /\.key$/i, nombre: '*.key' },
  { patron: /\.(p12|pfx)$/i, nombre: '*.p12 / *.pfx' },
  { patron: /\.(p8|ppk|jks|keystore|kdbx)$/i, nombre: '*.p8 / *.ppk / *.jks / *.keystore / *.kdbx' },
  { patron: /^id_(rsa|dsa|ecdsa|ed25519)(\..*)?$/i, excepcion: /\.pub$/i, nombre: 'id_rsa*' },
  { patron: /^\.?credentials/i, nombre: 'credentials*' }, // .credentials.json es la sesión de Claude Code
  { patron: /^\.git-credentials$/i, nombre: '.git-credentials' },
  { patron: /^([._]netrc|\.pgpass)$/i, nombre: '.netrc / .pgpass' },
  { patron: /^secrets?\.(json|ya?ml|toml)$/i, nombre: 'secrets.json' },
  { ruta: /(^|\/)\.codex\/auth\.json$/i, nombre: '.codex/auth.json' }, // la sesión de Codex
];

/** Devuelve el tipo de secreto si el nombre (o su parte final) es un archivo de secretos; si no, null. */
export function nombreEsSecreto(nombre) {
  if (!nombre) return null;
  // Rutas de Windows y de Unix; también referencias de git como HEAD:.env.
  const ruta = String(nombre).replace(/\\/g, '/');
  const base = path.posix.basename(ruta).replace(/^[^:]*:(?=\S)/, '');
  for (const regla of SECRETOS) {
    if (
      regla.ruta ? regla.ruta.test(ruta) : regla.patron.test(base) && !(regla.excepcion && regla.excepcion.test(base))
    )
      return regla.nombre;
  }
  return null;
}

const CON_CLAVES = /(?<!\p{L})(?:claves?|contrase[nñ]as?|passwords?|passcodes?|logins|credenciales)(?!\p{L})/iu;
// «palabras clave.xlsx», «puntos clave de la reunión.docx», «las claves del éxito.pdf»: ahí no hay contraseñas
const OTRAS_CLAVES =
  /(?<!\p{L})(?:palabra|punto|idea|fecha|concepto|tema|dato|frase|mensaje|persona|cliente|indicador|cifra|pregunta|momento|aspecto|elemento|factor|hecho|contacto|paso|texto|resultado|hito|m[eé]trica|aprendizaje|habilidad|proceso)(?:e?s)?[\s_-]+claves?(?!\p{L})|(?<!\p{L})claves?[\s_-]+(?:para|morse|del?[\s_-]+(?:sol|fa|do|[eé]xito|lectura|la[\s_-]+(?:reuni[oó]n|semana|charla|venta)))(?!\p{L})/giu;
const DE_CODIGO =
  /\.(?:html?|s?css|[cm]?[jt]sx?|py|rb|php|go|java|kt|cs|rs|swift|vue|svelte|map|sql|sh|bash|ps1|psm1|bat|cmd|json|ya?ml|toml)$/i;
/** Una lista de claves que alguien guardó en un archivo corriente: "claves del banco.txt", "passwords.xlsx". */
export function nombreDeClaves(nombre) {
  const base = path.posix.basename(String(nombre).replace(/\\/g, '/')).normalize('NFC');
  return !DE_CODIGO.test(base) && CON_CLAVES.test(base.replace(OTRAS_CLAVES, ' '));
}
const esTarjeta = (n) =>
  /^[3-6]\d{12,18}$/.test(n) &&
  [...n].reverse().reduce((s, d, i) => s + (i % 2 ? [0, 2, 4, 6, 8, 1, 3, 5, 7, 9][d] : Number(d)), 0) % 10 === 0;
/** ¿Trae la llave de un servicio (sk-…, ghp_…, -----BEGIN)? No depende de lo que diga al lado: solo un programa escribe así. */
export const pareceLlave = (t) => /\b(?:sk|pk|rk|gh[pousr]|xox[abpr]|AKIA|AIza|eyJ)[-_\w]{14,}|-----BEGIN/i.test(t);
/** ¿Ese renglón trae una clave, una llave de un servicio o el número de una tarjeta? */
export const pareceClave = (t) =>
  pareceLlave(t) ||
  /(?<!\p{L})(?:contrase[nñ]a|password|passcode)\s*(?:es|is|:|=)\s*\S|(?<!\p{L})(?:clave|token|pin|cvv)(?!\p{L})[^:=\n]{0,30}?(?:\s(?:es|is)\s|:|=)\s*(?=\S*\d)\S{3,}/iu.test(
    t,
  ) ||
  (String(t).match(/(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g) ?? []).some((n) => esTarjeta(n.replace(/\D/g, '')));

// Un comodín se compara con nombres típicos de claves. Si también sirve para archivos corrientes (*, *.json), depende
// de lo que haya de verdad en esa carpeta: bloquear `cat conocimiento/*` por si acaso estorba más de lo que cuida.
const TIPICOS = [
  '.env',
  '.env.local',
  '.env.production',
  'prod.env',
  '.envrc',
  'llave.pem',
  'servidor.key',
  'cert.p12',
  'cert.pfx',
  'llave.p8',
  'llave.ppk',
  'llave.jks',
  'llave.keystore',
  'llave.kdbx',
  'id_rsa',
  'id_dsa',
  'id_ecdsa',
  'id_ed25519',
  'credentials',
  'credentials.json',
  '.credentials.json',
  '.git-credentials',
  '.netrc',
  '_netrc',
  '.pgpass',
  'secret.json',
  'secret.yaml',
  'secret.yml',
  'secret.toml',
  'secrets.json',
  'secrets.yaml',
  'secrets.yml',
  'secrets.toml',
];
/** ¿Alguna clave de las típicas pasa este filtro? Con --include=*.md ninguna, y no hace falta mirar el disco. */
export const algunaClave = (pasa) => TIPICOS.some(pasa);
// credentials.md o credentials.ts dentro de una carpeta son un documento o código: por leerla entera no se pregunta.
const DOCUMENTO = /\.(?:mdx?|html?|s?css|[cm]?[jt]sx?|py|rb|php|go|java|kt|cs|rs|swift|vue|svelte|map)$/i;
const CORRIENTES = [
  'notas.md',
  'index.html',
  'datos.json',
  'package.json',
  'config.yaml',
  'config.yml',
  'ajustes.toml',
  'script.js',
  'cliente.txt',
  'imagen.png',
  'llaves.md',
  'carpeta',
  'src',
];
const COMODIN = /[*?[]/;
const igual = (x) => (process.platform === 'linux' ? x : x.toLowerCase()); // en Windows y en Mac da lo mismo

/**
 * El tipo de secreto que alcanza un comodín de la consola (.env*, .en?, *.pem, cred*), o null.
 * carpeta: desde dónde se lee. ps: en PowerShell el * también toma los archivos que empiezan por punto.
 */
export function comodinAlcanzaSecreto(token, { carpeta = process.cwd(), ps = false } = {}) {
  const ruta = String(token).replace(/\\/g, '/');
  const base = path.posix.basename(ruta);
  const regex = COMODIN.test(base) ? comodinARegex(base) : null;
  if (!regex) return null;
  const alcanza = (nombre) => regex.test(nombre) && (ps || base.startsWith('.') || !nombre.startsWith('.'));
  const tipico = TIPICOS.find((n) => alcanza(n) && nombreEsSecreto(n));
  if (!tipico) return null;
  const corto = !base.startsWith('.') && base.replace(/[*?[\]!^-]/g, '').length < 3;
  if (!corto && !CORRIENTES.some(alcanza)) return nombreEsSecreto(tipico);
  return nombreEsSecreto(expandir(ruta, { carpeta, ps }).find((r) => nombreEsSecreto(r) && !esCarpeta(r)));
}

// ---------- Lo que hay en el disco ----------

// Una carpeta enorme no puede hacer esperar a la persona: se mira lo más cercano y hasta ahí.
const TOPE_ENTRADAS = 20_000;
const TOPE_MS = 1000;
const SIN_MIRAR = new Set(['node_modules', '.git']);

const leidas = new Map(); // lo que ya se miró en este comando: cat a/* a/* no lee dos veces la carpeta
let deRed = false; // Atajo mismo puede estar en una carpeta de la red
export const olvidarDisco = (desde = '') => {
  leidas.clear();
  deRed = esDeRed(desde);
};

function entradasDe(carpeta) {
  aTiempo();
  if (!leidas.has(carpeta)) {
    let entradas = [];
    if (deRed || !esDeRed(carpeta))
      try {
        entradas = fs.readdirSync(carpeta, { withFileTypes: true });
      } catch {
        /* no existe, no es una carpeta o no se puede ver */
      }
    leidas.set(carpeta, entradas);
  }
  return leidas.get(carpeta);
}

/** Lo que hay en una carpeta y en las de adentro, a lo ancho y hasta `nivel` (1 es la carpeta misma): [ruta, si es otra carpeta]. */
function* recorrer(carpeta, nivel = Infinity) {
  const cola = [[carpeta, 1]];
  const hasta = Date.now() + TOPE_MS;
  let vistas = 0;
  for (const [dir, n] of cola) {
    for (const e of entradasDe(dir)) {
      if (++vistas > TOPE_ENTRADAS || Date.now() > hasta) return;
      const ruta = path.join(dir, e.name);
      yield [ruta, e.isDirectory()];
      if (e.isDirectory() && n < nivel && !SIN_MIRAR.has(e.name)) cola.push([ruta, n + 1]);
    }
  }
}

/** Las rutas a las que llega una palabra con comodines, como las abriría la consola. Sin comodines es una sola, exista o no. */
export function expandir(palabra, { carpeta = process.cwd(), ps = false } = {}) {
  const ruta = String(palabra).replace(/\\/g, '/');
  const partes = ruta.split('/');
  const k = partes.findIndex((p) => COMODIN.test(p));
  const fija = k === -1 ? ruta : partes.slice(0, k).join('/') || (ruta.startsWith('/') ? '/' : '.');
  let rutas = [rutaReal(fija, carpeta)].filter(Boolean);
  const resto = k === -1 ? [] : partes.slice(k).filter(Boolean);
  resto.forEach((parte, j) => {
    const regex = COMODIN.test(parte) ? comodinARegex(parte) : null;
    const seVe = (nombre) => ps || parte.startsWith('.') || !nombre.startsWith('.');
    rutas = rutas.flatMap((r) => {
      if (parte === '**')
        return [r, ...[...recorrer(r)].filter(([, carpetas]) => carpetas || j === resto.length - 1).map(([x]) => x)];
      return regex
        ? entradasDe(r)
            .filter((e) => regex.test(e.name) && seVe(e.name))
            .map((e) => path.join(r, e.name))
        : [path.join(r, parte)];
    });
  });
  return rutas;
}

/**
 * Los archivos que son `es` en una carpeta y en las de adentro, como rutas desde ella. Si le dan un archivo, mira si es uno de esos.
 * nivel: hasta qué profundidad (1 es la carpeta misma, 0 no la abre). alcanza(nombre, ruta desde la carpeta): si el comando llegaría a ese archivo.
 */
export function* losDe(carpeta, { nivel = Infinity, alcanza = () => true, es }) {
  const nombre = path.basename(carpeta);
  if (es(carpeta) && fs.existsSync(carpeta) && !esCarpeta(carpeta)) {
    if (alcanza(nombre, nombre)) yield nombre;
    return;
  }
  if (nivel < 1) return;
  for (const [ruta, otraCarpeta] of recorrer(carpeta, nivel)) {
    if (otraCarpeta || !es(ruta)) continue;
    const rel = path.relative(carpeta, ruta).replace(/\\/g, '/');
    if (alcanza(path.basename(ruta), rel)) yield rel;
  }
}

/** La primera clave que hay ahí, o null. */
export function clavesDe(carpeta, { nivel = Infinity, alcanza = () => true } = {}) {
  // En la raíz del disco y en la carpeta del usuario hay claves siempre: no hace falta buscar.
  if (nivel > 1 && [os.homedir(), path.parse(carpeta).root].some((x) => igual(x) === igual(carpeta)))
    return algunaClave((n) => alcanza(n, n)) ? di('las claves de tu usuario', 'the keys in your user folder') : null;
  return (
    losDe(carpeta, { nivel, alcanza, es: (r) => (r === carpeta || !DOCUMENTO.test(r)) && nombreEsSecreto(r) }).next()
      .value ?? null
  );
}

/** Convierte un comodín de shell en RegExp. Un [ sin cerrar es un carácter normal. Nunca lanza error. */
export function comodinARegex(comodin) {
  let fuente = '';
  for (let i = 0; i < comodin.length; i++) {
    const c = comodin[i];
    if (c === '*') {
      if (!fuente.endsWith('.*')) fuente += '.*';
      continue;
    }
    if (c === '?') {
      fuente += '.';
      continue;
    }
    if (c === '[') {
      const cierre = comodin.indexOf(']', i + 2);
      if (cierre !== -1) {
        const clase = comodin
          .slice(i + 1, cierre)
          .replace(/^!/, '^')
          .replace(/\\/g, '\\\\');
        fuente += `[${clase}]`;
        i = cierre;
        continue;
      }
    }
    fuente += c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  }
  try {
    return new RegExp(`^${fuente}$`, 'i');
  } catch {
    return null;
  }
}
