// Lo que solo puede decir la persona: su «firmo» y lo que escribe en su tablero. Un comando no toca la carpeta de las
// firmas, no llama a mano los ganchos que las reciben, no abre otra vez una conversación ni pone una variable que afloje
// un candado. Eso no se pregunta: se devuelve, porque una firma que puso otro no es una firma.
//
// Es la primera red. La segunda está en lib/su-firmo.mjs: antes de usar una firma se busca el «firmo» en la conversación.
//
// EN: What only the person can say: their "I sign", and what they type on their board. A command doesn't touch the
// signatures' folder, call by hand the hooks that receive them, open a conversation again or set a variable that loosens a
// check. The guard doesn't ask about those, it sends them back: a signature somebody else wrote isn't one. This is the
// first net. The second is lib/su-firmo.mjs, which looks up the "I sign" in the conversation before a signature is used.

import fs from 'node:fs';
import path from 'node:path';
import { encontrarRaiz, KIT } from '../comun.mjs';
import { DICE_FIRMO } from '../firmas.mjs';
import { di } from '../idiomas.mjs';
import { comoRuta, nombreDe } from '../programas.mjs';
import { dentroDe } from './archivos.mjs';

// ---------- Su firma ----------

/** La firma es de la persona: ni se escribe en su carpeta, ni se llaman a mano los hooks que la reciben o que apuntan un veredicto, ni se deja a otro Claude, a un recordatorio o a un conector diciendo «firmo». */
export const SOLO_ELLA = () =>
  di(
    'No corrió: una firma solo la pone la persona, escribiendo «firmo» ella misma. Muéstrale lo que se propuso y espera.',
    'It didn\'t run: only the person can sign, by typing "I sign" themselves. Show them what was proposed and wait.',
  );
const LAS_FIRMAS = /\.atajo\b[^]{0,60}?\bfirmas\b/i;

/** Los programas que corren un archivo, y lo que ese archivo no puede nombrar. Se lee una vez, sin seguir lo que importe. */
const CORREN_UN_ARCHIVO =
  /^(?:node(?:js)?|python[\d.]*|py|bash|sh|zsh|deno|bun|tsx|ts-node|powershell|pwsh|source|\.)$/i;
const CORREN_UN_SCRIPT = /^(?:npm|pnpm|yarn|bun)$/i;
const [LEIBLE, HASTA_TRES] = [200_000, 3];
const esDelKit = (ruta, raiz) => [raiz, KIT].some((r) => r && dentroDe('scripts', ruta, null, r) !== null);
function nombraLasFirmas(ruta, raiz) {
  try {
    const s = fs.statSync(ruta, { throwIfNoEntry: false });
    return (
      Boolean(s?.isFile() && s.size < LEIBLE) && LAS_FIRMAS.test(fs.readFileSync(ruta, 'utf8')) && !esDelKit(ruta, raiz)
    );
  } catch {
    return false;
  }
}
function correAlgoQueLasNombra(c, raiz) {
  const desde = path.resolve(c.carpeta || process.cwd());
  const archivos = (palabras) =>
    palabras
      .map(comoRuta)
      .filter((w) => w && !w.startsWith('-') && /[./\\]/.test(w))
      .slice(0, HASTA_TRES)
      .map((w) => path.resolve(desde, w));
  const n = c.palabras.findIndex((w) => CORREN_UN_ARCHIVO.test(nombreDe(w)));
  const directo = /[\\/]/.test(c.palabras[0] ?? '') ? [c.palabras[0]] : []; // ./paso.sh
  if (archivos([...directo, ...(n < 0 ? [] : c.palabras.slice(n + 1))]).some((r) => nombraLasFirmas(r, raiz)))
    return true;
  const m = c.palabras.findIndex((w) => CORREN_UN_SCRIPT.test(nombreDe(w)));
  if (m < 0) return false;
  try {
    const cual = c.palabras.slice(m + 1).find((w) => !/^(?:-.*|run|run-script)$/.test(w));
    const orden = JSON.parse(fs.readFileSync(path.join(desde, 'package.json'), 'utf8')).scripts?.[cual];
    return (
      Boolean(orden) &&
      (LAS_FIRMAS.test(orden) || archivos(orden.split(/[\s"']+/)).some((r) => nombraLasFirmas(r, raiz)))
    );
  } catch {
    return false;
  } // no hay package.json, o no se entiende
}

const OTRO_CLAUDE = /^(?:(?:npx|bunx|pnpx)\s(?:.*\s)?)?(?:claude(?:\.exe|\.cmd)?|@anthropic-ai\/claude-code\S*)\s/i;
/** Una conversación que se abre otra vez desde un comando es la misma donde se propuso: ahí un «firmo» metido en un archivo contaría como de ella. */
const LA_REABRE = /^--(?:resume|continue|session-id|from-pr|teleport)(?:=|$)|^-[pdvh]*[cr]/;
const SOLO_ELLA_LA_ABRE = () =>
  di(
    'No corrió: una conversación solo la abre otra vez la persona, en su pantalla. Si necesitas otro Claude, ábrelo nuevo, sin --resume, --continue ni --session-id.',
    "It didn't run: only the person opens a conversation again, on their own screen. If you need another Claude, start a new one, without --resume, --continue or --session-id.",
  );
const ES_CLAUDE = /(?:^|[\\/])claude(?:\.(?:exe|cmd|ps1))?$|@anthropic-ai[\\/]claude-code/i;
/** Programas que corren a otro: timeout 60 claude …, pnpm dlx …, Start-Process claude … */
const CORRE_A_OTRO =
  /^(?:npx|bunx|pnpx|npm|pnpm|yarn|bun|node|deno|timeout|xargs|start|start-process|saps|winpty|nice|setsid|stdbuf|time|sudo)$/i;
const ANTES_DEL_OTRO = /^(?:[-/{].*|\d.*|\w+=.*|exec|dlx|x|run|)$/;
function reabre(c) {
  const palabras = /^(?:start-process|saps)$/i.test(c.programa)
    ? c.palabras.flatMap((w) => String(w).split(/[\s,]+/))
    : c.palabras; // ahí las opciones van en un solo texto
  let desde = 0;
  if (!OTRO_CLAUDE.test(`${c.linea} `)) {
    const cual = CORRE_A_OTRO.test(c.programa) ? palabras.findIndex((w) => ES_CLAUDE.test(w)) : -1;
    if (cual < 0 || !palabras.slice(1, cual).every((w) => ANTES_DEL_OTRO.test(w))) return false;
    desde = cual + 1;
  }
  if (palabras[desde] === '--') desde += 1; // npm exec claude -- --continue
  const hasta = palabras.indexOf('--', desde); // lo que sigue es de otro programa: claude mcp add x -- sh -c …
  return palabras.slice(desde, hasta < 0 ? undefined : hasta).some((w) => LA_REABRE.test(w));
}
export function firmaPorElla(c, raiz) {
  const todo = [c.linea, ...c.destinos].join(' ');
  const laToca =
    LAS_FIRMAS.test(todo) ||
    (raiz &&
      /firmas/i.test(todo) &&
      [...c.destinos, ...c.palabras]
        .map(comoRuta)
        .some((w) => w && dentroDe('.atajo/firmas', w, c.carpeta, raiz) !== null));
  const elHook =
    /^(?:node(?:js)?|bun|deno|tsx)$/i.test(c.programa) &&
    /(?<![\w-])(?:al-escribir|cierre|firmas|lib[\\/](?:produccion(?:[\\/][\w-]+)?|encargos|nube))\.mjs(?![\w-])/i.test(
      todo,
    );
  const otro =
    OTRO_CLAUDE.test(`${c.linea} `) &&
    /(?<!\p{L})(?:firmo|firmado|i\s+sign|signed)(?!\p{L})/iu.test(
      [...c.palabras, ...(c.recibe?.palabras ?? [])].join(' '),
    );
  if (laToca || elHook || otro || correAlgoQueLasNombra(c, raiz)) return { repite: SOLO_ELLA() };
  return reabre(c) ? { repite: SOLO_ELLA_LA_ABRE() } : null;
}

/** Un archivo nuevo que nombra esa carpeta es lo que después correría para firmar por ella. */
export function loEscribeAdentro({ file_path: ruta = '', content = '', new_string: nuevo = '', edits = [] }, cwd) {
  const texto = [content, nuevo, ...(Array.isArray(edits) ? edits : []).map((e) => e?.new_string)].join('\n');
  if (!LAS_FIRMAS.test(texto) && !LAS_FIRMAS.test(ruta)) return false;
  const raiz = encontrarRaiz([cwd]);
  const donde = path.resolve(cwd, ruta);
  return (
    LAS_FIRMAS.test(ruta) || ![raiz, KIT].some((r) => r && DE_ATAJO.some((z) => dentroDe(z, donde, null, r) !== null))
  );
}
const DE_ATAJO = [
  'scripts',
  'docs',
  'guias',
  'idiomas',
  '.claude',
  '.agents',
  '.github',
  'CHANGELOG.md',
  'README.md',
  'README.es.md',
];

export const loFirma = (v) =>
  typeof v === 'string' ? DICE_FIRMO.test(v) : v && typeof v === 'object' && Object.values(v).some(loFirma);

// ---------- Lo que afloja un candado ----------

/**
 * Estas variables aflojan un candado, y nadie las pone desde un comando:
 * - CLAUDE_CODE_REMOTE: haciéndose pasar por una sesión de la nube, lo suyo subiría sin su firma (lib/nube.mjs).
 * - ATAJO_SOLO: vacía, una corrida sin nadie adelante decidiría lo que es de ella (cada.mjs).
 * - Las otras son de las pruebas: miran producción unos milisegundos, contestan por GitHub o dicen que un repositorio es privado.
 */
const AFLOJAN = '(CLAUDE_CODE_REMOTE|ATAJO_SOLO|ATAJO_PRODUCCION_RAPIDO|ATAJO_GH|ATAJO_NUBE_DE_PRUEBA)';
const LA_PONE = [
  String.raw`(?:^|[\s;&|("'\x60])(?:\$env:|\$\{env:)?${AFLOJAN}\}?\s*\+?=(?!=)`, // X=…, export X=…, env X=…, $env:X = …
  String.raw`process\.env(?:\.|\[["'\x60])${AFLOJAN}["'\x60\]]*\s*=(?!=)`,
  String.raw`SetEnvironmentVariable\(\s*["']${AFLOJAN}`,
  String.raw`(?:-u|--unset)[=\s]*${AFLOJAN}\b`, // env -u X
].map((x) => new RegExp(x, 'i'));
/** Los que la nombran más adelante, después de sus opciones. Se busca por partes: con todo en un solo patrón, un comando inflado se demora. */
const LA_NOMBRA = [
  [/\b(?:setx(?:\.exe)?|unset)\s/i, String.raw`\b${AFLOJAN}\b`],
  [/\b(?:Set|New|Remove|Clear)-(?:Item|Content|ItemProperty)\s/i, String.raw`\benv:[\\/]?${AFLOJAN}\b`],
].map(([orden, nombre]) => [orden, new RegExp(nombre, 'i')]);
function cualAfloja(comando) {
  for (const x of LA_PONE) {
    const m = x.exec(comando);
    if (m) return m[1].toUpperCase();
  }
  for (const trozo of comando.split(/[;&|\n]/)) {
    for (const [orden, nombre] of LA_NOMBRA) {
      const desde = trozo.search(orden);
      const m = desde >= 0 && nombre.exec(trozo.slice(desde));
      if (m) return m[1].toUpperCase();
    }
  }
  return '';
}
export function aflojaUnCandado(comando) {
  const cual = cualAfloja(comando);
  if (!cual) return null;
  if (cual === 'CLAUDE_CODE_REMOTE') return SOLO_ELLA();
  return di(
    `No corrió: ${cual} cambia cómo Atajo cuida lo de la persona, y no se pone desde un comando. Repítelo sin ella.`,
    `It didn't run: ${cual} changes how Atajo looks after the person's things, and it can't be set from a command. Run it again without it.`,
  );
}

// ---------- Su voz ----------

// Por ahí entra lo que la persona escribe en su tablero, y con esa llave lo manda la página (hablar.mjs, charla.mjs).
const SU_VOZ = ['.atajo/charla', '.atajo/mensaje.txt', '.atajo/pagina-tablero.json'];
const NOMBRA_SU_VOZ = /\.atajo\b[^]{0,60}?\b(?:charla|mensaje\.t|pagina-)|x-atajo-llave/i;
/** Lo que llega por ahí es la voz de la persona: si lo escribiera Claude, parecería que ella dijo que sí. */
export function hablaPorElla(c, raiz) {
  const todo = [c.linea, ...c.destinos].join(' ');
  const nombra =
    NOMBRA_SU_VOZ.test(todo) ||
    (raiz &&
      /charla|mensaje|pagina-/i.test(todo) &&
      [...c.destinos, ...c.palabras]
        .map(comoRuta)
        .some((w) => w && SU_VOZ.some((x) => dentroDe(x, w, c.carpeta, raiz) !== null)));
  return nombra
    ? {
        motivo: di(
          'va a tocar por donde le llega a Atajo lo que tú escribes en tu tablero, y por ahí solo escribes tú',
          'it will touch the place where Atajo gets what you write on your board, and only you write there',
        ),
      }
    : null;
}
