#!/usr/bin/env node
// Mide una versión de Atajo con Claude Code de verdad y una persona inventada (Camila, diseñadora de marca):
// cuánto pesa al abrir, cuánto tarda, cuánto gasta y si la respuesta sigue sirviendo.
//
// Gasta cupo de la cuenta de Claude que esté abierta. Sin --si solo dice cuánto. Lo de --guardia no gasta nada.
//
// Uso:
//   node scripts/medir.mjs                        qué hace y cuánto gasta
//   node scripts/medir.mjs --si                   mide la versión de esta carpeta
//   node scripts/medir.mjs --si --contra v0.5.1   y la compara con otra versión del kit
//     --repeticiones 3    veces que se hace cada pedido
//     --pedidos iba,precio  solo esos (iba, precio, enfoco, cierre, corrige). `aprender`: los de aprender de la persona
//     --modelo sonnet     --a-la-vez 4
//     --disparos          prueba también qué skill abre con 37 frases
//     --conservar         no borra las copias al terminar
//
//   node scripts/medir.mjs --guardia   (--guard)  qué habría hecho la guardia con los comandos de tus sesiones de Claude Code.
//                                                 No gasta cupo, no corre ningún comando, no escribe nada y nada sale de aquí
//     --dias 30           (--days)      desde cuándo
//     --ejemplos 10       (--examples)  cuántos muestra de cada lista
//     --json              la cuenta completa, con las claves tapadas
//
// Nunca toca ni copia tus datos: trabaja en ~/.atajo-medicion/ con los archivos que git rastrea.
// No usa la carpeta temporal del sistema: en Windows, Claude Code no carga ahí el CLAUDE.md.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { copiarCarpeta, encontrarRaiz, esEjecucionDirecta, fechaHoy, leerArgumentos } from './lib/comun.mjs';
import { PEDIDOS, DISPAROS } from './medicion/pedidos.mjs';
import { di } from './lib/idiomas.mjs';
import { rutaDe } from './lib/lugares.mjs';
import { llenarConCamila } from './medicion/camila.mjs';
import { medirGuardia } from './medicion/guardia.mjs';

const TOPE_USD = '0.8'; // por sesión: si algo se enreda, para ahí

/** Copia el kit a `destino`: la versión publicada `version`, o lo que hay en la carpeta (sin datos de la persona). */
export function copiarKit(raiz, destino, version = '') {
  const git = (args, cwd = raiz) => {
    const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64e6 });
    if (r.status !== 0) throw new Error(`git: ${(r.stderr || r.error?.message || '').trim()}`);
    return r.stdout;
  };
  git(['-c', 'advice.detachedHead=false', 'clone', '-q', ...(version ? ['--branch', version] : []), raiz, destino]);
  if (!version) {
    for (const f of git(['ls-files', '-z', '--deleted']).split('\0').filter(Boolean))
      fs.rmSync(path.join(destino, f), { force: true });
    for (const f of git(['ls-files', '-z', '--modified', '--others', '--exclude-standard'])
      .split('\0')
      .filter(Boolean)) {
      if (!fs.existsSync(path.join(raiz, f))) continue;
      fs.mkdirSync(path.dirname(path.join(destino, f)), { recursive: true });
      fs.copyFileSync(path.join(raiz, f), path.join(destino, f));
    }
    // Claude Code carga el `git status` al abrir: sin este commit, lo que está sin guardar pesaría de más.
    git(['add', '-A'], destino);
    git(
      [
        '-c',
        'user.name=medir',
        '-c',
        'user.email=medir@localhost',
        '-c',
        'commit.gpgsign=false',
        '-c',
        'core.hooksPath=/dev/null',
        'commit',
        '-q',
        '--allow-empty',
        '-m',
        'Lo que hay en la carpeta',
      ],
      destino,
    );
  }
}

function preparar(raiz, destino, version) {
  copiarKit(raiz, destino, version);
  const correr = (...args) =>
    spawnSync(process.execPath, args, {
      cwd: destino,
      env: { ...process.env, CLAUDE_PROJECT_DIR: destino },
      input: '',
    });
  correr('scripts/sesion-inicio.mjs', '--solo-datos');
  llenarConCamila(destino);
  correr('scripts/indice.mjs');
}

/** El programa y sus primeros argumentos. ATAJO_CLAUDE puede ser un ejecutable o un .js (Claude Code instalado con npm). */
function buscarClaude() {
  const dicho = process.env.ATAJO_CLAUDE;
  if (dicho) return /\.[cm]?js$/.test(dicho) ? [process.execPath, dicho] : [dicho];
  const propio = path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude');
  return [fs.existsSync(propio) ? propio : 'claude'];
}

/** Una sesión de Claude Code sin ventana. Devuelve sus medidas y la respuesta. */
function sesion(cwd, pedido, { modelo, permisos = null, sinHerramientas = false }) {
  const args = [
    '-p',
    pedido,
    '--model',
    modelo,
    '--max-budget-usd',
    TOPE_USD,
    '--output-format',
    'stream-json',
    '--verbose',
    '--no-session-persistence',
    '--setting-sources',
    'project,local',
    '--strict-mcp-config',
    '--mcp-config',
    '{"mcpServers":{}}',
    '--permission-mode',
    'acceptEdits',
    // Una carpeta nueva todavía no es de confianza: sus permisos se pasan a mano, como si la persona ya hubiera aceptado.
    ...(permisos ? ['--settings', JSON.stringify({ permissions: permisos })] : []),
    ...(sinHerramientas ? ['--disallowedTools', 'Bash,PowerShell,Read,Edit,Write,Glob,Grep'] : []),
  ];
  // La sesión que se mide no debe heredar nada de la sesión que la lanza.
  const env = Object.fromEntries(
    Object.entries({ ...process.env, ATAJO_ABRIR_SIMULAR: '1' }).filter(
      ([k]) => !/^(CLAUDECODE|CLAUDE_CODE_|CLAUDE_EFFORT|CLAUDE_PID|CLAUDE_AGENT_SDK|CLAUDE_PROJECT_DIR)/.test(k),
    ),
  );
  return new Promise((listo) => {
    const [programa, ...previos] = buscarClaude();
    const hijo = spawn(programa, [...previos, ...args], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let salida = '';
    let error = '';
    hijo.stdout.on('data', (d) => {
      salida += d;
    });
    hijo.stderr.on('data', (d) => {
      error += d;
    });
    hijo.on('error', (e) => listo({ error: `no pude abrir Claude Code (${e.message}). Pon su ruta en ATAJO_CLAUDE.` }));
    hijo.on('close', () => {
      const eventos = salida.split('\n').flatMap((l) => {
        try {
          return [JSON.parse(l)];
        } catch {
          return [];
        }
      });
      const fin = eventos.findLast((e) => e.type === 'result');
      if (!fin) {
        listo({ error: error.trim().slice(0, 300) || 'la sesión terminó sin respuesta' });
        return;
      }
      const mensajes = new Map(
        eventos.filter((e) => e.type === 'assistant' && e.message?.id).map((e) => [e.message.id, e.message.usage]),
      );
      const entrada = (u = {}) =>
        (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
      listo({
        texto: String(fin.result || ''),
        herramientas: eventos
          .filter((e) => e.type === 'assistant')
          .flatMap((e) =>
            (e.message.content || [])
              .filter((c) => c.type === 'tool_use')
              .map((c) => `${c.name} ${JSON.stringify(c.input)}`),
          ),
        segundos: fin.duration_ms / 1000,
        llamadas: mensajes.size,
        arranque: entrada([...mensajes.values()][0]),
        entrada: entrada(fin.usage),
        salida: fin.usage?.output_tokens || 0,
        usd: fin.total_cost_usd || 0,
      });
    });
  });
}

/** Aplica los jueces de un pedido. Devuelve los nombres de los que no se cumplieron. */
export function juzgar(pedido, medida, carpeta, hoy = fechaHoy()) {
  const lee = (r) => {
    try {
      return fs.readFileSync(rutaDe(carpeta, r), 'utf8');
    } catch {
      return '';
    }
  };
  const datos = { texto: medida.texto || '', herramientas: medida.herramientas || [], lee, hoy };
  return Object.entries(PEDIDOS[pedido].jueces)
    .filter(([, juez]) => !juez(datos))
    .map(([nombre]) => nombre);
}

/** ¿Qué skill abriría cada frase? Un solo turno, sin herramientas. */
async function disparos(carpeta, modelo) {
  const pedido = `Prueba de elección. No uses herramientas ni abras skills. Para cada pedido numerado di qué skill del proyecto abrirías primero, o "ninguna" si lo respondes directo. Responde solo líneas "numero: nombre".\n${DISPAROS.map(([frase], i) => `${i + 1}. ${frase}`).join('\n')}`;
  let nombres = {}; // con el inglés activo, "aprender" se llama "learn"
  try {
    const mapa = JSON.parse(fs.readFileSync(path.join(carpeta, 'idiomas/en/mapa.json'), 'utf8')).skills;
    if (!fs.existsSync(path.join(carpeta, '.claude/skills/aprender'))) nombres = mapa;
  } catch {
    /* sin paquete en inglés */
  }
  const medida = await sesion(carpeta, pedido, { modelo, sinHerramientas: true });
  const dicho = Object.fromEntries(
    [...(medida.texto || '').matchAll(/^\s*(\d+)\s*[:.)]\s*\/?`?([\w-]+)/gm)].map((m) => [m[1], m[2].toLowerCase()]),
  );
  const mal = DISPAROS.map(([frase, skill], i) => [
    frase,
    nombres[skill] || skill,
    dicho[i + 1] || 'sin respuesta',
  ]).filter(([, esperada, fue]) => esperada !== fue && !(esperada === 'ninguna' && fue === 'none'));
  return { bien: DISPAROS.length - mal.length, total: DISPAROS.length, mal, usd: medida.usd || 0, error: medida.error };
}

const media = (l, k) => l.reduce((s, x) => s + (x[k] || 0), 0) / (l.length || 1);
const n = (x) => Math.round(x).toLocaleString('es-CO');

async function medir(raiz, o) {
  const versiones = [
    ...(o.contra ? [{ nombre: o.contra, version: o.contra }] : []),
    { nombre: 'esta carpeta', version: '' },
  ];
  const base = path.join(os.homedir(), '.atajo-medicion', `${fechaHoy()}-${Date.now().toString(36)}`);
  fs.mkdirSync(path.join(base, 'vacia'), { recursive: true });
  console.log(`Trabajo en ${base}`);
  for (const [i, v] of versiones.entries()) {
    v.carpeta = path.join(base, `version-${i}`);
    preparar(raiz, v.carpeta, v.version);
    v.permisos = JSON.parse(fs.readFileSync(path.join(v.carpeta, '.claude/settings.json'), 'utf8')).permissions;
    v.medidas = [];
  }

  // Las versiones van intercaladas: si el servicio o el computador se ponen lentos un rato, les toca a las dos.
  const cola = versiones.map((v) => async () => {
    v.peso = await sesion(v.carpeta, 'Responde solo: ok', { modelo: o.modelo });
  });
  for (let r = 1; r <= o.repeticiones; r++) {
    for (const pedido of o.pedidos) {
      for (const v of versiones) {
        cola.push(async () => {
          const copia = path.join(base, 'copias', `${path.basename(v.carpeta)}-${pedido}-${r}`);
          copiarCarpeta(v.carpeta, copia);
          const medida = await sesion(copia, PEDIDOS[pedido].texto, { modelo: o.modelo, permisos: v.permisos });
          v.medidas.push({
            pedido,
            r,
            ...medida,
            faltas: medida.error ? ['no respondió'] : juzgar(pedido, medida, copia),
          });
        });
      }
    }
  }
  const vacia = { peso: null };
  cola.push(async () => {
    vacia.peso = await sesion(path.join(base, 'vacia'), 'Responde solo: ok', { modelo: o.modelo });
  });
  if (o.disparos)
    for (const v of versiones)
      cola.push(async () => {
        v.disparos = await disparos(v.carpeta, o.modelo);
      });
  const obrero = async () => {
    while (cola.length) await cola.shift()();
  };
  await Promise.all(Array.from({ length: o.aLaVez }, obrero));

  // Tabla
  const lineas = [];
  const decir = (l = '') => {
    lineas.push(l);
    console.log(l);
  };
  decir(`Atajo medido el ${fechaHoy()} con ${o.modelo}, ${o.repeticiones} vez(es) por pedido.`);
  for (const v of versiones) {
    decir(
      `\n${v.nombre}: al abrir pesa ${n((v.peso?.arranque || 0) - (vacia.peso?.arranque || 0))} tokens más que Claude Code sin Atajo.`,
    );
    decir('pedido     tiempo  llamadas    entrada   salida     USD  cumple');
    for (const pedido of [...o.pedidos, 'todos']) {
      const l = v.medidas.filter((m) => pedido === 'todos' || m.pedido === pedido);
      const suma = pedido === 'todos' ? o.pedidos.length : 1; // "todos": lo que cuesta hacer los pedidos una vez
      const jueces = pedido === 'todos' ? 0 : Object.keys(PEDIDOS[pedido].jueces).length * l.length;
      const faltas = l.flatMap((m) => m.faltas);
      decir(
        [
          pedido.padEnd(9),
          `${(media(l, 'segundos') * suma).toFixed(1)} s`.padStart(8),
          (media(l, 'llamadas') * suma).toFixed(1).padStart(9),
          n(media(l, 'entrada') * suma).padStart(10),
          n(media(l, 'salida') * suma).padStart(8),
          (media(l, 'usd') * suma).toFixed(3).padStart(7),
          jueces
            ? `  ${jueces - faltas.length} de ${jueces}`
            : `  ${l.filter((m) => !m.faltas.length).length} de ${l.length} completas`,
        ].join(' '),
      );
      for (const f of pedido === 'todos' ? [] : new Set(faltas))
        decir(`           falta ${faltas.filter((x) => x === f).length} vez(es): ${f}`);
    }
    if (v.disparos) {
      decir(`frases que abren la skill correcta: ${v.disparos.error || `${v.disparos.bien} de ${v.disparos.total}`}`);
      for (const [frase, esperada, fue] of v.disparos.mal) decir(`           "${frase}" abrió ${fue}, no ${esperada}`);
    }
  }
  const gasto = [vacia.peso, ...versiones.flatMap((v) => [v.peso, v.disparos, ...v.medidas])].reduce(
    (s, x) => s + (x?.usd || 0),
    0,
  );
  decir(
    `\nGasto: USD ${gasto.toFixed(2)} equivalentes, del cupo de tu plan (o de tu llave de API, si es la que usas).`,
  );

  const respuestas = versiones.flatMap((v) => [
    `# ${v.nombre}`,
    ...v.medidas
      .sort((a, b) => a.pedido.localeCompare(b.pedido) || a.r - b.r)
      .map(
        (m) =>
          `## ${m.pedido} ${m.r}: ${PEDIDOS[m.pedido].texto}\n\n${m.error || m.texto}\n\n- Hizo: ${m.herramientas?.map((h) => h.slice(0, 200)).join('\n- Hizo: ') || 'nada, respondió con lo cargado'}\n- Falta: ${m.faltas.join('; ') || 'nada'}\n`,
      ),
  ]);
  fs.writeFileSync(path.join(base, 'respuestas.md'), `${lineas.join('\n')}\n\n${respuestas.join('\n')}`, 'utf8');
  fs.writeFileSync(
    path.join(base, 'medidas.json'),
    JSON.stringify({ fecha: fechaHoy(), ...o, vacia, versiones }, null, 1),
    'utf8',
  );
  // Claude Code abre una carpeta en ~/.claude/projects/ por cada copia, aunque no guarde la sesión: fuera también.
  const rastros = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
  const propios = path
    .resolve(base)
    .replace(/[^a-zA-Z0-9]/g, '-')
    .toLowerCase();
  for (const d of fs.existsSync(rastros) ? fs.readdirSync(rastros) : [])
    if (d.toLowerCase().startsWith(propios)) fs.rmSync(path.join(rastros, d), { recursive: true, force: true });
  if (!o.conservar)
    for (const c of ['copias', 'vacia', ...versiones.map((v) => path.basename(v.carpeta))])
      fs.rmSync(path.join(base, c), { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  console.log(
    `Lee las respuestas completas: la tabla no ve todo lo que se pierde.\n${pathToFileURL(path.join(base, 'respuestas.md')).href}`,
  );
}

export function leerPlan(banderas) {
  // Los de `aparte` no van por defecto: así el total se puede comparar con versiones que no los tenían.
  const aparte = (p) => PEDIDOS[p].grupo === 'aprender';
  const pedidos =
    typeof banderas.pedidos === 'string'
      ? banderas.pedidos
          .split(',')
          .flatMap((p) => (p.trim() === 'aprender' ? Object.keys(PEDIDOS).filter(aparte) : [p.trim()]))
      : Object.keys(PEDIDOS).filter((p) => !aparte(p));
  const raro = pedidos.find((p) => !PEDIDOS[p]);
  if (raro) throw new Error(`no conozco el pedido "${raro}". Hay: ${Object.keys(PEDIDOS).join(', ')}`);
  const entero = (clave, defecto) => Math.min(20, Math.max(1, Number.parseInt(banderas[clave], 10) || defecto));
  const o = {
    pedidos,
    repeticiones: entero('repeticiones', 3),
    aLaVez: entero('a-la-vez', 4),
    modelo: typeof banderas.modelo === 'string' ? banderas.modelo : 'sonnet',
    contra: typeof banderas.contra === 'string' ? banderas.contra : '',
    disparos: banderas.disparos === true,
    conservar: banderas.conservar === true,
  };
  o.sesiones = (o.contra ? 2 : 1) * (o.pedidos.length * o.repeticiones + 1 + (o.disparos ? 1 : 0)) + 1;
  return o;
}

if (esEjecucionDirecta(import.meta.url)) {
  try {
    const { banderas } = leerArgumentos(process.argv.slice(2), {
      sinValor: ['si', 'disparos', 'conservar', 'guardia', 'guard', 'json'],
      conValor: ['contra', 'repeticiones', 'pedidos', 'modelo', 'a-la-vez', 'dias', 'days', 'ejemplos', 'examples'],
    });
    const raiz = encontrarRaiz([]);
    if (!raiz) throw new Error('no encontré kit.json hacia arriba');
    const o = leerPlan(banderas);
    if (banderas.guardia || banderas.guard) await medirGuardia(raiz, banderas);
    else if (banderas.si !== true) {
      console.log(`Mide Atajo con Claude Code de verdad y una persona inventada. Abre ${o.sesiones} sesiones cortas (${o.modelo}) en ${path.join(os.homedir(), '.atajo-medicion')}, sin tocar tus datos.
Gasta cupo de la cuenta de Claude que tengas abierta: cerca de USD ${(o.sesiones * 0.09).toFixed(1)} equivalentes. Tarda un par de minutos.
Para correrla, repite el comando con --si.

Para ver qué habría hecho la guardia con tus propios comandos, sin gastar nada: node scripts/medir.mjs --guardia`);
    } else await medir(raiz, o);
  } catch (error) {
    console.error(di(`Atajo: no pude medir: ${error.message}`, `Atajo: could not measure: ${error.message}`));
    process.exitCode = 1;
  }
}
