// Lo único que Atajo hace en GitHub con una lista firmada «por PR»: mirar si una rama está protegida,
// abrir el PR de un cambio con su evidencia y leer en qué va. No une, no aprueba y no usa permisos de
// administrador: aquí no hay ninguna orden que lo haga, y así se queda.
//
// EN: The only things Atajo does on GitHub: read whether a branch is protected, open a change's pull
// request with its evidence, and read where it stands. It never merges, approves or uses admin rights.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { di } from './idiomas.mjs';
import { pareceClave } from './secretos.mjs';

const SIN_PREGUNTAR = { GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', NO_COLOR: '1' };

/** Corre gh. En las pruebas, ATAJO_GH es un programa de mentira que contesta por él. */
function gh(carpeta, argumentos, { segundos = 60 } = {}) {
  const deMentira = process.env.ATAJO_GH;
  const programa = deMentira ? process.execPath : 'gh';
  const r = spawnSync(programa, deMentira ? [deMentira, ...argumentos] : argumentos, {
    cwd: carpeta,
    encoding: 'utf8',
    windowsHide: true,
    timeout: segundos * 1000,
    env: { ...process.env, ...SIN_PREGUNTAR },
  });
  return {
    ok: r.status === 0,
    noEsta: r.error?.code === 'ENOENT',
    sinSesion: r.status === 4 || /gh auth login/.test(r.stderr ?? ''),
    sale: String(r.stdout ?? '').trim(),
    error: String(r.stderr || r.error?.message || '')
      .trim()
      .slice(-400),
  };
}

const leerJson = (texto) => {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
};

/** 'git@github.com:ana/tienda.git' → 'ana/tienda'. '' si no es de GitHub. */
export function repoDeGitHub(url) {
  const partes = /^(?:https?:\/\/(?:[^@/]+@)?|git@|ssh:\/\/git@)github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i;
  return partes.exec(String(url ?? '').trim())?.[1] ?? '';
}

/** Un repositorio puede exigir PR de dos formas: con la protección de la rama o con las reglas del repositorio. */
const REGLAS_QUE_FRENAN = /pull_request|required_status_checks|"update"/;

/**
 * ¿La rama está protegida? Solo lee.
 * Devuelve { protegida } o, si no se pudo saber, { porque }.
 */
export function miraLaRama(carpeta, repo, rama) {
  if (!repo) return { porque: di('el repositorio no está en GitHub', "the repository isn't on GitHub") };
  const donde = encodeURIComponent(rama);
  const r = gh(carpeta, ['api', `repos/${repo}/branches/${donde}`, '--jq', '.protected'], { segundos: 20 });
  if (r.noEsta) {
    return { porque: di('no está instalado gh, el programa de GitHub', "gh, GitHub's program, isn't installed") };
  }
  if (r.sinSesion) {
    return { porque: di('gh no ha iniciado sesión (gh auth login)', "gh isn't signed in (gh auth login)") };
  }
  if (!r.ok) return { porque: di(`GitHub no contestó: ${r.error}`, `GitHub didn't answer: ${r.error}`) };
  if (r.sale === 'true') return { protegida: true };
  const reglas = gh(carpeta, ['api', `repos/${repo}/rules/branches/${donde}`], { segundos: 20 });
  return { protegida: reglas.ok && REGLAS_QUE_FRENAN.test(reglas.sale) };
}

// ---------- El PR ----------

const enBloque = (texto) => ['```text', texto.replace(/```/g, "'''"), '```'].join('\n');

/** C:\Ana\tienda, escrita de cualquier manera: C:/Ana/tienda, /c/Ana/tienda (Git Bash) o /mnt/c/Ana/tienda (WSL). */
function comoSeEscribe(carpeta) {
  const partes = carpeta.split(/[\\/]+/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const disco = /^([a-z]):$/i.exec(partes[0])?.[1];
  if (disco) partes[0] = `(?:${disco}:|(?:/mnt)?/${disco})`;
  return partes.join('[\\\\/]+');
}

/**
 * Lo que va a leer el equipo no lleva claves ni las carpetas de este computador: de una ruta queda lo de adentro, y de la
 * carpeta sola, su nombre. De la carpeta personal, ni eso: es el nombre de usuario.
 */
export function paraElEquipo(texto, carpetas) {
  let limpio = String(texto ?? '')
    .split('\n')
    .filter((l) => !pareceClave(l))
    .join('\n');
  const suya = os.homedir();
  for (const carpeta of [...carpetas, suya]) {
    const nombre = path.win32.basename(carpeta ?? '');
    if (!nombre) continue;
    const forma = comoSeEscribe(carpeta);
    const adentro = new RegExp(`${forma}[\\\\/]+(?=[^\\s\\\\/])`, 'gi');
    const sola = new RegExp(`${forma}[\\\\/]*`, 'gi');
    limpio = limpio.replace(adentro, carpeta === suya ? '~/' : '').replace(sola, carpeta === suya ? '~' : nombre);
  }
  return limpio.trim();
}

function queCambia({ que, hizo, archivos }) {
  const primeros = archivos.slice(0, 12).map((a) => `- \`${a}\``);
  const demas = archivos.length - primeros.length;
  if (demas > 0) primeros.push(di(`- y ${demas} más`, `- and ${demas} more`));
  const suyas = hizo && [
    '',
    di('En palabras del agente que lo hizo:', 'In the words of the agent that made it:'),
    '',
    ...hizo.split('\n').map((l) => `> ${l}`.trimEnd()),
  ];
  return [`## ${di('Qué cambia', 'What changes')}`, '', que, ...(suyas || []), '', ...primeros];
}

function comoSeProbo({ prueba, rama, base }) {
  const sobre = di(`junto a lo último de \`${rama}\` (${base})`, `on top of the latest \`${rama}\` (${base})`);
  return [
    `## ${di('Cómo se probó', 'How it was tested')}`,
    '',
    di(`\`${prueba.comando}\` pasa, ${sobre}.`, `\`${prueba.comando}\` passes, ${sobre}.`),
    ...(prueba.dijo ? ['', enBloque(prueba.dijo)] : []),
  ];
}

function dondeSeEnsayo({ ensayo }) {
  const titulo = `## ${di('Dónde se ensayó', 'Where it was rehearsed')}`;
  if (!ensayo) {
    return [
      titulo,
      '',
      di(
        'No se ensayó en una copia: este proyecto no tiene una.',
        "It wasn't rehearsed on a copy: this project doesn't have one.",
      ),
    ];
  }
  const miradas = ensayo.miradas.map(({ url, dice }) => {
    const palabra = dice ? di(` y dice «${dice}»`, ` and says "${dice}"`) : '';
    return di(`- ${url} contesta${palabra}`, `- ${url} answers${palabra}`);
  });
  return [
    titulo,
    '',
    di(`En una copia, con \`${ensayo.comando}\`:`, `On a copy, with \`${ensayo.comando}\`:`),
    '',
    ...miradas,
  ];
}

function queDijoElRevisor({ revision: { commit, dijo, devueltas = [] } }) {
  const antes = ({ commit: cual, dijo: porque }) => [
    '',
    di(
      `Antes había devuelto el commit ${cual}, y esto se corrigió:`,
      `Before that, it sent back commit ${cual}, and this got fixed:`,
    ),
    '',
    enBloque(porque),
  ];
  return [
    `## ${di('Qué dijo el revisor', 'What the reviewer said')}`,
    '',
    di(`Pasa, sobre el commit ${commit}.`, `Pass, on commit ${commit}.`),
    ...(dijo ? ['', enBloque(dijo)] : []),
    ...devueltas.flatMap(antes),
  ];
}

const comoSeQuita = () => [
  `## ${di('Cómo quitarlo', 'How to take it out')}`,
  '',
  di(
    'Antes de unirlo, cierra el PR. Después, con el botón Revert de este mismo PR.',
    "Before it's merged, close the PR. After, with this PR's Revert button.",
  ),
];

/** El cuerpo del PR: la evidencia, y qué falta. */
export function cuerpoDelPr(datos) {
  return [
    di(
      'Lo preparó un agente y lo revisó otro. Falta la revisión de una persona.',
      "An agent prepared this and another one reviewed it. It still needs a person's review.",
    ),
    ...['', ...queCambia(datos)],
    ...['', ...comoSeProbo(datos)],
    ...['', ...dondeSeEnsayo(datos)],
    ...['', ...queDijoElRevisor(datos)],
    ...['', ...comoSeQuita()],
    '',
  ].join('\n');
}

/**
 * Abre el PR de una rama que ya está arriba o, si ya tenía uno abierto, le pone al día el cuerpo.
 * Devuelve { url } o { error }.
 */
export function abrirPr(carpeta, { repo, rama, base, titulo, cuerpo }) {
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'atajo-pr-'));
  const archivo = path.join(casa, 'pr.md');
  try {
    fs.writeFileSync(archivo, cuerpo);
    const donde = ['--repo', repo];
    const busca = gh(carpeta, [
      'pr',
      'list',
      ...donde,
      '--head',
      rama,
      '--base',
      base,
      '--state',
      'open',
      '--json',
      'url',
    ]);
    if (!busca.ok) return { error: busca.error };
    const abierto = leerJson(busca.sale)?.[0]?.url;
    const r = abierto
      ? gh(carpeta, ['pr', 'edit', abierto, '--body-file', archivo])
      : gh(carpeta, [
          'pr',
          'create',
          ...donde,
          '--base',
          base,
          '--head',
          rama,
          '--title',
          titulo,
          '--body-file',
          archivo,
        ]);
    if (!r.ok) return { error: r.error };
    const url = abierto ?? /https:\/\/\S+\/pull\/\d+/.exec(r.sale)?.[0];
    return url ? { url } : { error: di('gh no dijo en qué dirección quedó el PR', "gh didn't say where the PR is") };
  } finally {
    fs.rmSync(casa, { recursive: true, force: true });
  }
}

/**
 * En qué va cada PR, por su dirección: 'aprobado', 'cambios', 'espera', 'unido' o 'cerrado'. null si gh no contesta.
 */
export function comoVanLosPr(carpeta, repo) {
  const campos = 'url,state,reviewDecision';
  const busca = ['pr', 'list', '--repo', repo, '--author', '@me', '--state', 'all', '--limit', '100', '--json', campos];
  const r = gh(carpeta, busca, { segundos: 8 });
  const lista = r.ok && leerJson(r.sale);
  if (!Array.isArray(lista)) return null;
  const DECISION = { APPROVED: 'aprobado', CHANGES_REQUESTED: 'cambios' };
  const va = ({ state, reviewDecision }) => {
    if (state === 'MERGED') return 'unido';
    if (state === 'CLOSED') return 'cerrado';
    return DECISION[reviewDecision] ?? 'espera';
  };
  return new Map(lista.map((pr) => [pr.url, va(pr)]));
}
