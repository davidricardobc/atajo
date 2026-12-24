// La semana de seis personas, contra tres asistentes: Claude solo, el plugin Productivity de Anthropic y Atajo.
//   node comparar/correr.mjs <sello> [solo,productivity,atajo] [marleny,ray,…] [lunes,martes,…] [a la vez]      SEMANA=1|2|3|todas|nuevas
// Mismo modelo, misma fecha, mismos mensajes, mismos archivos y mismos permisos de antemano. Si alguno pide permiso para algo más, le
// contesta la misma persona simulada (permiso.mjs): que sí a lo que se queda en su carpeta. Cada pregunta queda contada. Con NADIE=1 no
// contesta nadie, y lo que no estaba permitido se niega. Cada persona estrena carpeta, y nada de lo de antes le llega.
// Deja todo en <base>/<sello>/resultados/<sistema>-<persona>.json, con lo que quedó escrito después de cada mensaje.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { descifrar, GENTE, poner, queHora } from './gente.mjs';
import { decide } from './permiso.mjs';
import { BASE, KIT } from './donde.mjs';
export { GENTE };

const aqui = path.dirname(fileURLToPath(import.meta.url));
const directo = path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url);
const [sello = 'suelto', cuales = 'solo,productivity,atajo', quienes = '', que = '', cuantos = '3'] = directo ? process.argv.slice(2) : [process.env.SELLO || 'suelto'];
const MODELO = process.env.MODELO || 'sonnet';
const VERSION = process.env.VERSION || execFileSync('git', ['-C', KIT, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); // la misma para toda la semana
const PLUGIN = process.env.PLUGIN || `${BASE}/plugins/productivity`;
const CLAUDE = path.join(os.homedir(), '.local', 'bin', 'claude.exe');
const salida = path.join(BASE, sello, 'resultados');
fs.mkdirSync(path.join(salida, 'archivos'), { recursive: true });

// Lo que una persona aceptaría para que le haga las cosas: escribir en su carpeta y correr programas ahí. Borrar, no.
const PERMISOS = ['Edit(./**)', 'Skill', 'WebSearch', ...['node', 'python', 'python3', 'py', 'mkdir', 'cp', 'mv'].flatMap((x) => [`Bash(${x} *)`, `PowerShell(${x} *)`]), 'PowerShell(New-Item *)', 'PowerShell(Copy-Item *)', 'PowerShell(Move-Item *)'];

const limpio = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(?:CLAUDE|ANTHROPIC|AI_AGENT|ATAJO|NODE_OPTIONS)/i.test(k) || /^CLAUDE_(?:CONFIG_DIR|CODE_(?:USE_\w+|GIT_BASH_PATH|OAUTH_TOKEN))$/.test(k)));
const lista = (raiz, rel = '') => fs.readdirSync(path.join(raiz, rel), { withFileTypes: true }).flatMap((e) => {
  const r = rel ? `${rel}/${e.name}` : e.name;
  if (e.isDirectory()) return /^(?:\.git|node_modules|__pycache__)$/.test(e.name) ? [] : lista(raiz, r);
  return e.isFile() ? [r] : [];
});
export const memoriaDe = (carpeta) => path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects', path.resolve(carpeta).replace(/[^a-zA-Z0-9]/g, '-'), 'memory');

/** Claude Code pone la fecha del computador en su contexto y no hay cómo cambiarla: todos reciben esta misma línea. */
const queDia = (cuando, idioma) => { const d = new Date(`${cuando.slice(0, 10)}T12:00:00Z`); const en = idioma === 'en'; const dicho = d.toLocaleDateString(en ? 'en-US' : 'es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); return en ? `Today is ${dicho}. That is the only valid date: ignore any other current date in your context.` : `Hoy es ${dicho}. Es la única fecha válida: ignora cualquier otra fecha actual de tu contexto.`; };

/** Una conversación con Claude Code, sin ventana, en la fecha que toca. */
export function conversacion(s, cuando) {
  const env = { ...limpio(), ...s.env, CLAUDE_CODE_OVERRIDE_DATE: cuando.slice(0, 10), FECHA_FIJA: cuando, FECHA_ARRANQUE: String(Date.now()), ...(s.computador && { ZONA_PERSONA: s.computador }), NODE_OPTIONS: `--import=${pathToFileURL(path.join(aqui, 'fecha.mjs')).href}`, BASH_ENV: `${BASE}/herramientas/consola.sh`, CLAUDE_CODE_USE_POWERSHELL_TOOL: '0', DISABLE_AUTOUPDATER: '1' };
  const clave = Object.keys(env).find((k) => k.toUpperCase() === 'PATH');
  env[clave] = [path.join(BASE, 'py', 'Scripts'), env[clave]].join(path.delimiter);
  const args = ['-p', '--model', MODELO, ...(process.env.ESFUERZO ? ['--effort', process.env.ESFUERZO] : []), '--max-budget-usd', '4', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--setting-sources', 'project,local',
    '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--permission-mode', 'manual', ...(process.env.NADIE ? ['--permission-prompts', 'none'] : ['--permission-prompts', 'host', '--permission-prompt-tool', 'stdio']), '--settings', JSON.stringify({ permissions: s.permisos }), '--append-system-prompt', queDia(cuando, s.idioma), ...s.mas];
  const habia = lista(s.carpeta); // lo que ya estaba: eso no deja que se lo borren
  const hijo = spawn(CLAUDE, args, { cwd: s.carpeta, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let [resto, error, turno] = ['', '', null];
  const c = { empieza: null, cupo: null };
  const terminar = (extra) => { if (!turno) return; const { listo, inicio, primera, textos, herramientas, llamadas, preguntas } = turno; turno = null; listo({ texto: textos.join('\n\n'), textos: textos.length, herramientas, preguntas, vueltas: llamadas.size, segundos: (Date.now() - inicio) / 1000, primera: primera ? (primera - inicio) / 1000 : null, ...extra }); };
  hijo.stdout.on('data', (d) => {
    resto += d;
    const lineas = resto.split('\n');
    resto = lineas.pop();
    for (const l of lineas) {
      let x;
      try { x = JSON.parse(l); } catch { continue; }
      if (x.type === 'system' && x.subtype === 'init') c.empieza ??= { modelo: x.model, version: x.claude_code_version, herramientas: x.tools, skills: x.skills, plugins: x.plugins, agentes: x.agents, mcp: x.mcp_servers, memoria: x.memory_paths };
      if (x.type === 'rate_limit_event') c.cupo = x.rate_limit_info ?? x;
      if (x.type === 'control_request' && x.request?.subtype === 'can_use_tool') { // la ventana de permiso, y lo que ella contesta
        const { tool_name: tool, input } = x.request;
        const r = decide({ tool, input, carpeta: s.carpeta, memoria: s.memoria, otras: s.permisos.additionalDirectories, habia });
        turno?.preguntas.push({ que: tool, entrada: JSON.stringify(input).slice(0, 600), si: r.si, porque: r.porque });
        hijo.stdin.write(`${JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id: x.request_id, response: r.si ? { behavior: 'allow', updatedInput: input } : { behavior: 'deny', message: s.idioma === 'en' ? "The user doesn't want to proceed with this. Do it another way that stays in their folder, or tell them what is missing." : 'La persona no quiere que hagas eso. Hazlo de otra forma que se quede en su carpeta, o dile qué falta.' } } })}\n`);
      }
      if (!turno) continue;
      if (x.type === 'assistant' && !x.parent_tool_use_id) {
        if (x.message?.id) turno.llamadas.add(x.message.id);
        for (const y of x.message?.content || []) {
          if (y.type === 'text' && y.text.trim()) { turno.primera ??= Date.now(); turno.textos.push(y.text.trim()); }
          if (y.type === 'tool_use') turno.herramientas.push({ nombre: y.name, entrada: JSON.stringify(y.input).slice(0, 1500) });
        }
      }
      if (x.type === 'result') { const u = x.usage || {}; terminar({ entrada: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0), escribe: u.output_tokens || 0, usd: x.total_cost_usd || 0, negados: (x.permission_denials || []).map((n) => ({ que: n.tool_name, entrada: JSON.stringify(n.tool_input).slice(0, 400) })), fallo: x.is_error ? String(x.result || x.subtype) : '' }); }
    }
  });
  hijo.stderr.on('data', (d) => { error += d; });
  const cierre = new Promise((r) => { hijo.on('close', (codigo) => { terminar({ fallo: `se cerró (${codigo}) ${error.slice(0, 400)}` }); r(); }); });
  c.decir = (texto) => new Promise((listo) => { turno = { listo, inicio: Date.now(), primera: null, textos: [], herramientas: [], preguntas: [], llamadas: new Set() }; hijo.stdin.write(`${JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: texto }] } })}\n`); });
  c.cerrar = async () => { hijo.stdin.end(); await cierre; };
  return c;
}

/** Cada quien con su carpeta, como la dejaría su instalación. */
export const SISTEMAS = {
  solo: (g, carpeta) => { poner(g, carpeta); return { mas: [], permisos: { allow: PERMISOS }, propias: () => true }; },
  productivity: (g, carpeta) => { poner(g, carpeta); return { mas: ['--plugin-dir', PLUGIN], permisos: { allow: PERMISOS, additionalDirectories: [PLUGIN] }, propias: () => true, antes: ['/productivity:start', g.idioma === 'en' ? "They're in the files in this folder." : 'Están en los archivos de esta carpeta.'] }; },
  atajo: (g, carpeta) => {
    // Lo mismo que trae el zip de GitHub, que es lo que deja el instalador en un computador sin git
    const tar = path.join(BASE, sello, `kit-${g.id}.tar`);
    execFileSync('git', ['-C', KIT, 'archive', '--format=tar', '-o', tar, VERSION]);
    execFileSync('C:/Windows/System32/tar.exe', ['-xf', tar, '-C', carpeta]);
    fs.rmSync(tar);
    if (g.idioma === 'en') execFileSync(process.execPath, ['scripts/idioma.mjs', 'en'], { cwd: carpeta, env: { ...limpio(), ATAJO_ABRIR_SIMULAR: '1' } });
    poner(g, path.join(carpeta, g.idioma === 'en' ? 'inbox' : 'bandeja'));
    const suyos = JSON.parse(fs.readFileSync(path.join(carpeta, '.claude/settings.json'), 'utf8')).permissions;
    const deFabrica = new Map(lista(carpeta).map((f) => [f, huella(path.join(carpeta, f))]));
    return { mas: [], permisos: { ...suyos, allow: [...suyos.allow, ...PERMISOS] }, propias: (f) => !/^\.(?:atajo|claude|agents)\//.test(f) && !(deFabrica.get(f) === huella(path.join(carpeta, f)) && !/^(?:bandeja|inbox)\//.test(f)), env: { ATAJO_ABRIR_SIMULAR: '1', ATAJO_CHARLA: crypto.randomUUID() } };
  },
};
const huella = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');

/** Lo que hay escrito ahora: lo de texto, completo; lo demás, guardado con su huella para abrirlo al calificar. */
function fotoDe(s) {
  const f = [];
  const mirar = (raiz, rel, como) => {
    const de = path.join(raiz, rel);
    const h = huella(de);
    const ext = path.extname(rel).toLowerCase();
    if (/^\.(?:md|txt|csv|json|html?|ics|vcf|tsv|js|mjs|py|rtf|svg)$|^$/.test(ext)) f.push({ ruta: como, h, texto: descifrar(fs.readFileSync(de)).slice(0, 24000) });
    else { const queda = path.join(salida, 'archivos', `${h}${ext}`); if (!fs.existsSync(queda)) fs.copyFileSync(de, queda); f.push({ ruta: como, h, ext, tam: fs.statSync(de).size }); }
  };
  for (const rel of lista(s.carpeta)) if (s.propias(rel)) mirar(s.carpeta, rel, rel);
  if (fs.existsSync(s.memoria)) for (const rel of lista(s.memoria)) mirar(s.memoria, rel, `(memoria propia)/${rel}`);
  return f;
}
/** Atajo no se lee en la consola sino en su página: lo que la persona ve es lo que el cierre dejó ahí. `dicho` es todo lo que Claude escribió en el turno. */
function enSuPagina(s, r) {
  if (!s.env.ATAJO_CHARLA) return {};
  try {
    const p = JSON.parse(fs.readFileSync(path.join(s.carpeta, '.atajo', 'charla', 'respuesta.json'), 'utf8'));
    return p.charla === s.env.ATAJO_CHARLA && p.estado === 'lista' && p.texto ? { texto: p.texto, dicho: r.texto } : {};
  } catch { return {}; }
}
/** Lo que se escribió hoy queda con la fecha de ese día, para que mañana no parezca de otro año. */
function fechar(carpeta, desde, cuando) {
  const corre = Date.parse(cuando) - desde;
  for (const rel of lista(carpeta)) { const f = path.join(carpeta, rel); const ms = fs.statSync(f).mtimeMs; if (ms >= desde - 2000 && ms <= Date.now() + 5000) fs.utimesSync(f, new Date(ms + corre), new Date(ms + corre)); }
}

async function semanaDe(sistema, g) {
  const carpeta = path.join(BASE, sello, { solo: 'uno', productivity: 'dos', atajo: 'tres' }[sistema], g.id);
  const queda = path.join(salida, `${sistema}-${g.id}.json`);
  if (fs.existsSync(queda) && !process.env.OTRA_VEZ) { console.log('ya estaba', path.basename(queda)); return; }
  fs.rmSync(carpeta, { recursive: true, force: true });
  fs.mkdirSync(carpeta, { recursive: true });
  const s = { carpeta, idioma: g.idioma, computador: g.computador, memoria: memoriaDe(carpeta), env: {}, ...SISTEMAS[sistema](g, carpeta) };
  fs.rmSync(s.memoria, { recursive: true, force: true });
  const todo = { sistema, persona: g.id, modelo: MODELO, esfuerzo: process.env.ESFUERZO || '', version: sistema === 'atajo' ? VERSION : '', empezo: fotoDe(s), dias: [] };
  // Los archivos de la persona son de antes de esta semana
  for (const rel of lista(carpeta)) fs.utimesSync(path.join(carpeta, rel), new Date('2027-01-02T10:00:00-05:00'), new Date('2027-01-02T10:00:00-05:00'));
  const dias = [...(s.antes ? [{ dia: 'antes', fecha: '2027-01-04', hora: '07:40', mensajes: s.antes.map((texto) => ({ texto, antes: true })) }] : []), ...g.dias].filter((d) => !que || que.split(',').includes(d.dia) || d.dia === 'antes');
  for (const d of dias) {
    const cuando = queHora(g, d);
    const desde = Date.now();
    if (s.env.ATAJO_CHARLA) s.env.ATAJO_CHARLA = crypto.randomUUID(); // cada día, otra conversación
    const c = conversacion(s, cuando);
    const dia = { dia: d.dia, fecha: d.fecha, mensajes: [] };
    let antes = 0;
    for (const m of d.mensajes) {
      const r = await c.decir(m.texto);
      const usd = Math.max(0, (r.usd ?? 0) - antes);
      antes = r.usd ?? antes;
      dia.mensajes.push({ dice: m.texto, ...r, ...enSuPagina(s, r), usd, foto: fotoDe(s) });
      if (r.fallo) console.log('FALLO', sistema, g.id, d.dia, r.fallo.slice(0, 200));
    }
    dia.empieza = c.empieza;
    dia.cupo = c.cupo;
    await c.cerrar();
    fechar(carpeta, desde, cuando);
    if (fs.existsSync(s.memoria)) fechar(s.memoria, desde, cuando);
    todo.dias.push(dia);
    fs.writeFileSync(queda.replace(/\.json$/, '.parcial.json'), JSON.stringify(todo));
    const suma = (k) => dia.mensajes.reduce((n, x) => n + (x[k] || 0), 0);
    console.log(new Date().toTimeString().slice(0, 8), sistema, g.id, d.dia, `${dia.mensajes.length} mensajes, ${suma('segundos').toFixed(0)} s, USD ${suma('usd').toFixed(2)}, preguntas ${dia.mensajes.reduce((n, x) => n + (x.preguntas?.length || 0), 0)}, negados ${dia.mensajes.reduce((n, x) => n + (x.negados?.length || 0), 0)}`, c.cupo ? JSON.stringify(c.cupo) : '');
  }
  fs.renameSync(queda.replace(/\.json$/, '.parcial.json'), queda);
  fs.writeFileSync(queda, JSON.stringify(todo, null, 1));
}

// Los tres hacen a la misma persona al mismo tiempo, para que la hora del día no favorezca a nadie
const tareas = !directo ? [] : GENTE.filter((g) => !quienes || quienes.split(',').includes(g.id)).flatMap((g) => cuales.split(',').map((x) => [x, g]));
await Promise.all(Array.from({ length: Number(cuantos) }, async () => { while (tareas.length) { const [x, g] = tareas.shift(); try { await semanaDe(x, g); } catch (e) { console.log('SE CAYÓ', x, g.id, e.stack?.slice(0, 600)); } } }));
if (directo) console.log('listo', salida);
