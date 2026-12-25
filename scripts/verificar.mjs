#!/usr/bin/env node
// Verificación del kit: lo que se puede comprobar sin abrir Claude Code.
//
// - Cada skill de .claude/skills tiene frontmatter con name (igual a su carpeta) y description corta.
// - La copia para Codex (.agents/skills y AGENTS.md) está al día.
// - Los enlaces internos [texto](ruta) de los Markdown del kit apuntan a archivos que existen.
// - Los JSON del kit se leen bien y las skills y agentes del marketplace existen.
// - La versión de kit.json coincide con la del marketplace y con la primera de CHANGELOG.md.
// - Cada skill, guía y archivo con el que empieza la persona tiene su par en idiomas/<idioma>/.
// - Los instaladores tienen sintaxis válida (bash -n y el parser de PowerShell, si están).
//
// Uso: node scripts/verificar.mjs [--raiz <carpeta>]
// Sale con código 0 si todo pasa y 1 si algo falla. Lo corre .github/workflows/verificar.yml.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { listarArchivos, leerArgumentos, noSeEntienden, esEjecucionDirecta, rutaRelativa } from './lib/comun.mjs';
import { EN_LA_RAIZ, EN_LA_RAIZ_ANTES, lugar, otrosNombres, porDentro } from './lib/lugares.mjs';
import { carpetaGuardada } from './idioma.mjs';
import { esDeRed } from './lib/consola.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

// Las descripciones de todas las skills se cargan en cada sesión y en cada subagente: cortas o no se usan.
const MAX_DESCRIPCION = 240;
const largoDescripcion = (nombre, texto) => {
  const tope = nombre.startsWith('mi-') ? 1024 : MAX_DESCRIPCION; // las propias de la persona solo tienen el tope de Claude Code
  return texto.length > tope ? `description tiene ${texto.length} caracteres y el tope es ${tope}` : '';
};

/** Lee el frontmatter simple (clave: valor) de un SKILL.md. Devuelve null si no hay. */
export function leerFrontmatter(texto) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(texto);
  if (!m) return null;
  const datos = {};
  for (const linea of m[1].split(/\r?\n/)) {
    const par = /^([A-Za-z_-]+):\s*(.*)$/.exec(linea);
    if (par) datos[par[1]] = par[2].trim();
  }
  return datos;
}

/** Problemas de frontmatter en .claude/skills. */
export function revisarSkills(raiz) {
  const problemas = [];
  const base = path.join(raiz, '.claude', 'skills');
  if (!fs.existsSync(base)) return ['no existe .claude/skills'];
  for (const carpeta of fs.readdirSync(base, { withFileTypes: true })) {
    if (!carpeta.isDirectory()) continue;
    const ruta = path.join(base, carpeta.name, 'SKILL.md');
    if (!fs.existsSync(ruta)) {
      problemas.push(`${carpeta.name}: falta SKILL.md`);
      continue;
    }
    const fm = leerFrontmatter(fs.readFileSync(ruta, 'utf8'));
    if (!fm) {
      problemas.push(`${carpeta.name}: SKILL.md sin frontmatter`);
      continue;
    }
    if (fm.name !== carpeta.name)
      problemas.push(`${carpeta.name}: name es "${fm.name || ''}" y debe ser "${carpeta.name}"`);
    if (!fm.description) problemas.push(`${carpeta.name}: falta description`);
    else if (largoDescripcion(carpeta.name, fm.description))
      problemas.push(`${carpeta.name}: ${largoDescripcion(carpeta.name, fm.description)}`);
  }
  return problemas;
}

/** Enlaces Markdown relativos rotos en los .md del kit (sin datos de la persona ni plantillas). */
export function revisarEnlaces(raiz) {
  const problemas = [];
  const excluir = [...EN_LA_RAIZ, ...Object.keys(EN_LA_RAIZ_ANTES), 'plantillas', 'node_modules', 'CLAUDE.local.md'];
  const archivos = listarArchivos(raiz, { extensiones: ['.md'], excluir });
  const enlace = /(?<!!)\[[^\]\n]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  for (const archivo of archivos) {
    const texto = fs
      .readFileSync(archivo, 'utf8')
      .replace(/```[\s\S]*?```/g, '')
      .replace(/`[^`\n]*`/g, '');
    for (const m of texto.matchAll(enlace)) {
      const destino = m[1];
      if (/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(destino)) continue;
      const limpio = decodeURIComponent(destino.split('#')[0]);
      if (!limpio || esDeRed(limpio)) continue;
      if (!fs.existsSync(path.resolve(path.dirname(archivo), limpio))) {
        problemas.push(`${path.relative(raiz, archivo).replace(/\\/g, '/')}: enlace roto a ${destino}`);
      }
    }
  }
  return problemas;
}

/** JSON del kit, skills del marketplace y versiones. */
export function revisarJsonYVersiones(raiz) {
  const problemas = [];
  const leer = (rel) => {
    const ruta = path.join(raiz, rel);
    if (!fs.existsSync(ruta)) {
      problemas.push(`falta ${rel}`);
      return null;
    }
    try {
      return JSON.parse(fs.readFileSync(ruta, 'utf8'));
    } catch (e) {
      problemas.push(`${rel}: JSON inválido (${e.message})`);
      return null;
    }
  };
  const kit = leer('kit.json');
  leer('.claude/settings.json');
  leer('plantillas/datos/mis-cosas/ajustes.json');
  const mercado = leer('.claude-plugin/marketplace.json');
  const version = kit && kit.version;
  if (mercado) {
    if (version && mercado.version !== version)
      problemas.push(`marketplace.json dice ${mercado.version} y kit.json ${version}`);
    for (const plugin of mercado.plugins || []) {
      if (version && plugin.version !== version)
        problemas.push(`plugin ${plugin.name}: versión ${plugin.version}, kit.json ${version}`);
      for (const skill of plugin.skills || []) {
        const guardada = path.join(carpetaGuardada(raiz), path.basename(skill), 'SKILL.md'); // con el inglés puesto
        if (!fs.existsSync(path.join(raiz, skill, 'SKILL.md')) && !fs.existsSync(guardada))
          problemas.push(`plugin ${plugin.name}: no existe ${skill}/SKILL.md`);
      }
      for (const agente of plugin.agents || []) {
        if (!fs.existsSync(path.join(raiz, agente))) problemas.push(`plugin ${plugin.name}: no existe ${agente}`);
      }
    }
  }
  const cambios = path.join(raiz, 'CHANGELOG.md');
  if (version && fs.existsSync(cambios)) {
    const primera = /^## (\d+\.\d+\.\d+)/m.exec(fs.readFileSync(cambios, 'utf8'));
    if (!primera || primera[1] !== version)
      problemas.push(`CHANGELOG.md empieza en ${primera ? primera[1] : 'ninguna versión'} y kit.json dice ${version}`);
  }
  return problemas;
}

/**
 * Paquetes de idioma (idiomas/<idioma>/mapa.json): cada skill del kit en español tiene su par,
 * cada par existe con frontmatter válido y la marca del idioma, y cada guía tiene su traducción.
 */
export function revisarIdiomas(raiz) {
  const problemas = [];
  const base = path.join(raiz, 'idiomas');
  if (!fs.existsSync(base)) return problemas;
  for (const idioma of fs
    .readdirSync(base, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)) {
    const rel = `idiomas/${idioma}`;
    const rutaMapa = path.join(base, idioma, 'mapa.json');
    if (!fs.existsSync(rutaMapa)) {
      problemas.push(`${rel}: falta mapa.json`);
      continue;
    }
    let mapa;
    try {
      mapa = JSON.parse(fs.readFileSync(rutaMapa, 'utf8'));
    } catch (e) {
      problemas.push(`${rel}/mapa.json: JSON inválido (${e.message})`);
      continue;
    }
    const skills = mapa.skills || {};
    const marca = mapa.marca || '';
    const carpetaSkills = path.join(raiz, '.claude', 'skills');
    if (fs.existsSync(carpetaSkills)) {
      for (const e of fs.readdirSync(carpetaSkills, { withFileTypes: true })) {
        if (!e.isDirectory() || e.name.startsWith('mi-')) continue;
        const skill = path.join(carpetaSkills, e.name, 'SKILL.md');
        const activaEnOtroIdioma = marca && fs.existsSync(skill) && fs.readFileSync(skill, 'utf8').includes(marca);
        if (!activaEnOtroIdioma && !skills[e.name])
          problemas.push(`${rel}/mapa.json: falta el par de la skill ${e.name}`);
      }
    }
    const enMapa = new Set(Object.values(skills));
    for (const nombre of enMapa) {
      const ruta = path.join(base, idioma, 'skills', nombre, 'SKILL.md');
      if (!fs.existsSync(ruta)) {
        problemas.push(`${rel}: falta skills/${nombre}/SKILL.md`);
        continue;
      }
      const texto = fs.readFileSync(ruta, 'utf8');
      const fm = leerFrontmatter(texto);
      if (!fm || fm.name !== nombre) problemas.push(`${rel}/skills/${nombre}: name debe ser "${nombre}"`);
      if (!fm || !fm.description) problemas.push(`${rel}/skills/${nombre}: falta description`);
      else if (largoDescripcion(nombre, fm.description))
        problemas.push(`${rel}/skills/${nombre}: ${largoDescripcion(nombre, fm.description)}`);
      if (marca && !texto.includes(marca)) problemas.push(`${rel}/skills/${nombre}: falta la línea "${marca}"`);
    }
    const carpetaOtro = path.join(base, idioma, 'skills');
    if (fs.existsSync(carpetaOtro)) {
      for (const e of fs.readdirSync(carpetaOtro, { withFileTypes: true })) {
        if (e.isDirectory() && !enMapa.has(e.name)) problemas.push(`${rel}/skills/${e.name}: no está en mapa.json`);
      }
    }
    for (const [guia, otra] of Object.entries(mapa.guias || {})) {
      if (!fs.existsSync(path.join(raiz, 'guias', guia))) problemas.push(`${rel}/mapa.json: no existe guias/${guia}`);
      if (!fs.existsSync(path.join(base, idioma, 'guias', otra))) problemas.push(`${rel}: falta guias/${otra}`);
    }
    if (fs.existsSync(path.join(raiz, 'guias'))) {
      for (const guia of fs.readdirSync(path.join(raiz, 'guias')).filter((n) => n.endsWith('.md'))) {
        if (!(mapa.guias || {})[guia]) problemas.push(`${rel}/mapa.json: falta el par de guias/${guia}`);
      }
    }
    // Lo que se cambia o se crea con el idioma: el manual, el LEEME y cada archivo con el que empieza la persona
    const datos = path.join(raiz, 'plantillas', 'datos');
    const carpetas = Object.fromEntries(otrosNombres(idioma));
    const suPar = (rel) => {
      const leeme = /^(.+)\/LEEME\.txt$/.exec(rel);
      return leeme ? `${carpetas[leeme[1]]}/README.txt` : lugar(raiz, porDentro(rel), idioma);
    };
    for (const archivo of [
      'CLAUDE.md',
      'Start here.txt',
      ...listarArchivos(datos).map((r) => `datos/${suPar(rutaRelativa(datos, r))}`),
    ]) {
      if (!fs.existsSync(path.join(base, idioma, archivo))) problemas.push(`${rel}: falta ${archivo}`);
    }
  }
  return problemas;
}

function correrHerramienta(comando, args) {
  const r = spawnSync(comando, args, { encoding: 'utf8', timeout: 60000 });
  if (r.error) return null; // la herramienta no está
  return { codigo: r.status, salida: `${r.stdout || ''}${r.stderr || ''}`.trim() };
}

/** El Node que baja el instalador: las seis máquinas, con una sola versión. Si falta una, ese computador se queda sin Node. */
function revisarNodePortatil(raiz) {
  const ruta = path.join(raiz, 'scripts', 'node-portatil.txt');
  if (!fs.existsSync(ruta)) return [];
  const lineas = fs
    .readFileSync(ruta, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'))
    .map((l) =>
      /^[0-9a-f]{64}  node-(v\d+\.\d+\.\d+)-(win-(?:x64|arm64)\.zip|(?:darwin|linux)-(?:x64|arm64)\.tar\.gz)$/.exec(l),
    );
  if (lineas.some((m) => !m)) return ['scripts/node-portatil.txt: una línea no tiene la forma «huella  archivo»'];
  if (new Set(lineas.map((m) => m[2])).size !== 6 || lineas.length !== 6)
    return ['scripts/node-portatil.txt: van seis archivos, uno por cada sistema y chip'];
  return new Set(lineas.map((m) => m[1])).size === 1 ? [] : ['scripts/node-portatil.txt: hay versiones distintas'];
}

/** Sintaxis de los instaladores. Devuelve { problemas, omitidos }. */
export function revisarInstaladores(raiz) {
  const problemas = [];
  const omitidos = [];
  const guiones = (ext) =>
    ['instalar', 'node-portatil', ...(ext === 'sh' ? ['iniciar'] : [])]
      .map((n) => path.join(raiz, 'scripts', `${n}.${ext}`))
      .filter((r) => fs.existsSync(r));
  // En Windows, "bash" puede ser el lanzador de WSL (System32\bash.exe), lento o colgado.
  // Se usa el bash de Git for Windows si existe; si no, se omite.
  let exeBash = 'bash';
  if (process.platform === 'win32') {
    const candidatos = [
      process.env.ProgramFiles,
      process.env['ProgramFiles(x86)'],
      process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs'),
    ]
      .filter(Boolean)
      .map((base) => path.join(base, 'Git', 'bin', 'bash.exe'));
    exeBash = candidatos.find((c) => fs.existsSync(c)) || null;
  }
  for (const sh of guiones('sh')) {
    const bash = exeBash ? correrHerramienta(exeBash, ['-n', sh]) : null;
    if (!bash) {
      omitidos.push('bash -n (no hay bash; en Windows se busca el de Git for Windows)');
      break;
    }
    if (bash.codigo !== 0) problemas.push(`${path.basename(sh)}: ${bash.salida}`);
  }
  const parser = `$malo=$false; foreach ($f in ($env:ATAJO_PS1 -split '\\|')) { $e=$null; [System.Management.Automation.Language.Parser]::ParseFile($f,[ref]$null,[ref]$e) | Out-Null; if ($e.Count) { $malo=$true; $e | ForEach-Object { "$(Split-Path -Leaf $f): $_" } } }; if ($malo) { exit 1 }`;
  let psOk = false;
  for (const exe of ['pwsh', 'powershell']) {
    const r = spawnSync(exe, ['-NoProfile', '-NonInteractive', '-Command', parser], {
      encoding: 'utf8',
      timeout: 60000,
      env: { ...process.env, ATAJO_PS1: guiones('ps1').join('|') },
    });
    if (r.error) continue;
    psOk = true;
    if (r.status !== 0) problemas.push(`${r.stdout || ''}${r.stderr || ''}`.trim());
    break;
  }
  if (!psOk) omitidos.push('parser de PowerShell (no hay pwsh ni powershell)');
  for (const ps of guiones('ps1'))
    if (/[^\x00-\x7F]/.test(fs.readFileSync(ps, 'utf8')))
      problemas.push(`${path.basename(ps)} debe ser ASCII (PowerShell 5.1 lee mal los acentos sin BOM)`);
  problemas.push(...revisarNodePortatil(raiz));
  return { problemas, omitidos };
}

function revisarCodex(raiz) {
  const r = spawnSync(process.execPath, [path.join(AQUI, 'sincronizar-skills.mjs'), '--raiz', raiz, '--verificar'], {
    encoding: 'utf8',
  });
  return r.status === 0
    ? []
    : [`copia para Codex desincronizada: corre node scripts/sincronizar-skills.mjs\n${(r.stdout || '').trim()}`];
}

export function verificar(raiz) {
  const instaladores = revisarInstaladores(raiz);
  const grupos = [
    ['Skills con frontmatter válido', revisarSkills(raiz)],
    ['Copia para Codex al día', revisarCodex(raiz)],
    ['Enlaces internos', revisarEnlaces(raiz)],
    ['JSON, marketplace y versiones', revisarJsonYVersiones(raiz)],
    ['Los ajustes de la persona se entienden', noSeEntienden(raiz).map((x) => `${x}: le sobra o le falta un signo`)],
    ['Idiomas: cada skill y guía con su par', revisarIdiomas(raiz)],
    ['Sintaxis de los instaladores', instaladores.problemas],
  ];
  return { grupos, omitidos: instaladores.omitidos };
}

function principal() {
  const { banderas } = leerArgumentos();
  const raiz = path.resolve(banderas.raiz || path.join(AQUI, '..'));
  const { grupos, omitidos } = verificar(raiz);
  let fallas = 0;
  for (const [nombre, problemas] of grupos) {
    if (problemas.length === 0) {
      console.log(`[ok] ${nombre}`);
      continue;
    }
    fallas += problemas.length;
    console.log(`[falla] ${nombre}`);
    for (const p of problemas) console.log(`  - ${p}`);
  }
  for (const o of omitidos) console.log(`[omitido] ${o}`);
  console.log(fallas ? `\n${fallas} problema(s).` : '\nTodo en verde.');
  process.exitCode = fallas ? 1 : 0;
}

if (esEjecucionDirecta(import.meta.url)) {
  try {
    principal();
  } catch (error) {
    console.error(`Atajo: no pude verificar: ${error.message}`);
    process.exitCode = 1;
  }
}
