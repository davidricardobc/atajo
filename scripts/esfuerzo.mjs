#!/usr/bin/env node
// Cuánto piensa Atajo antes de contestar. Pensar es casi todo lo que la persona espera y buena parte de lo que gasta, así que el kit lo
// trae en lo justo: un precio, una cita o un mensaje no piden más. Lo que sí lo pide lo lleva escrito: una propuesta, un diagnóstico o
// una revisión de seguridad traen `effort: high` en su SKILL.md, y Claude Code lo sube en ese turno y después lo devuelve.
//
// Si ella escribe «piénsalo bien», ese mensaje va con más: en su página lo pide lib/hablar.mjs; en la consola lo recuerda al-escribir.mjs.
//
// Uso:
//   node scripts/esfuerzo.mjs          dice cómo está
//   node scripts/esfuerzo.mjs mucho    piensa más en todo, desde la próxima conversación (o medio)
//   node scripts/esfuerzo.mjs justo    lo deja como viene
//   Opción: --raiz <carpeta>
//
// El kit lo dice en .claude/settings.json (effortLevel). Lo que ella escoge va en .claude/settings.local.json, que manda sobre el otro.

import fs from 'node:fs';
import path from 'node:path';
import { cambiarLocal, encontrarRaiz, esEjecucionDirecta, leerArgumentos, leerTexto } from './lib/comun.mjs';
import { di } from './lib/idiomas.mjs';

const NIVELES = { justo: '', medio: 'medium', mucho: 'high' };
const EN_INGLES = { light: 'justo', medium: 'medio', deep: 'mucho' };

/** «Piénsalo bien», «revísalo a fondo», «tómate tu tiempo»: se lo está pidiendo a Atajo. «Limpiar a fondo la cocina», no. */
const PIDE_MAS = new RegExp(
  `(?<!\\p{L})(?:${[
    '(?:pi[eé]ns[ae]|pens[aá]|rev[ií]s[ae]|revis[aá]|anal[ií][zc][ae]|analiz[aá]|est[uú]di[ae]|estudi[aá]|m[ií]r[ae]|f[ií]j[ae]te|fijate)(?:me)?(?:l[aoe]s?)?(?: \\p{L}+){0,3}? (?:bien|a fondo|con (?:toda )?(?:la )?(?:calma|cuidado|detalle)|despacio|dos veces)',
    '(?:pi[eé]ns[ae]|pens[aá])(?:l[ao]s?)? siempre m[aá]s',
    'siempre (?:pi[eé]ns[ae]|pens[aá])(?:l[ao]s?)? m[aá]s',
    'piens[ae]l[ao]s? m[aá]s',
    'piénsel[ao]s? m[aá]s',
    'piénsal[ao]s? m[aá]s',
    't[oó]m(?:ate|[eé]se) (?:tu|su|el) tiempo',
    't[oó]m(?:atelo|eselo|átelo|éselo) con calma',
    '(?:think|look|check|go)(?: \\p{L}+){0,3}? (?:through|hard|harder|carefully|deeply|in depth|twice)',
    'take your time',
    'ultrathink',
  ].join('|')})(?!\\p{L})`,
  'iu',
);
export const pideMas = (texto) => PIDE_MAS.test(String(texto ?? '').normalize('NFC'));
/** «Ya no pienses tanto», «contesta más rápido»: si lo había dejado en más, quiere devolverlo. */
const PIDE_MENOS =
  /(?<!\p{L})(?:(?:no|ya no) (?:lo |la |las cosas )?piens[ea]s? tanto|(?:pi[eé]ns[ae]|pens[aá]) menos|(?:cont[eé]st|resp[oó]nd)[ae](?:me)? m[aá]s r[aá]pido|(?:don'?t|stop) (?:think|overthink)(?:ing)?(?: so (?:much|hard)| too (?:much|hard)| it)?|think less|answer (?:me )?faster)(?!\p{L})/iu;
export const pideMenos = (texto) => PIDE_MENOS.test(String(texto ?? '').normalize('NFC'));

const delArchivo = (ruta) => {
  try {
    return JSON.parse(leerTexto(ruta)).effortLevel;
  } catch {
    return undefined;
  }
};
const suyo = (raiz) => delArchivo(path.join(raiz, '.claude', 'settings.local.json'));

/** justo, medio o mucho: lo que ella escogió. */
export function comoPiensa(raiz) {
  const dice = suyo(raiz);
  return !dice || dice === 'low' ? 'justo' : (Object.keys(NIVELES).find((k) => NIVELES[k] === dice) ?? dice);
}

export function ponerEsfuerzo(raiz, cual) {
  cambiarLocal(raiz, ({ effortLevel, ...queda }) => (NIVELES[cual] ? { ...queda, effortLevel: NIVELES[cual] } : queda));
}

/** Las skills que piden más por su cuenta, por su nombre. */
export function lasQuePidenMas(raiz) {
  const casa = path.join(raiz, '.claude', 'skills');
  const pide = (n) => {
    try {
      return /^---\r?\n[\s\S]*?^effort: high\r?$[\s\S]*?^---/m.test(leerTexto(path.join(casa, n, 'SKILL.md')));
    } catch {
      return false;
    }
  };
  return fs.readdirSync(casa).filter(pide);
}

function principal() {
  encontrarRaiz();
  const {
    banderas,
    posicionales: [orden = ''],
  } = leerArgumentos(process.argv.slice(2), {});
  const raiz = encontrarRaiz([banderas.raiz]);
  if (!raiz)
    throw new Error(di('no encontré kit.json hacia arriba', "I couldn't find kit.json in this folder or above it"));
  const cual = EN_INGLES[orden] ?? orden;
  if (orden && !(cual in NIVELES))
    throw new Error(
      di(`no conozco "${orden}". Hay: justo, medio y mucho`, `there is no "${orden}". There's: light, medium and deep`),
    );
  if (orden) ponerEsfuerzo(raiz, cual);
  const [hoy, desde] = [
    comoPiensa(raiz),
    orden ? di(' Desde la próxima conversación.', ' From the next conversation on.') : '',
  ];
  const skills = lasQuePidenMas(raiz)
    .map((x) => `/${x}`)
    .join(', ');
  console.log(
    hoy === 'justo'
      ? di(
          `Piensa lo justo, como viene.${desde} Con más: ${skills}, y el mensaje donde la persona lo pida («piénsalo bien»).`,
          `It thinks just enough, as it comes.${desde} With more: ${skills}, and any message where the person asks for it ("think it through").`,
        )
      : di(
          `Piensa ${hoy === 'medio' ? 'un poco más' : hoy === 'mucho' ? 'a fondo' : `en «${hoy}»`} en todo.${desde} Demora y gasta más. Como venía: node scripts/esfuerzo.mjs justo`,
          `It thinks ${hoy === 'medio' ? 'a bit more' : hoy === 'mucho' ? 'deeply' : `at "${hoy}"`} about everything.${desde} It's slower and uses more. Back to how it came: node scripts/esfuerzo.mjs light`,
        ),
  );
}

if (esEjecucionDirecta(import.meta.url)) {
  try {
    principal();
  } catch (error) {
    console.error(`Atajo: ${error.message}`);
    process.exitCode = 1;
  }
}
