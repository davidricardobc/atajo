// Quien da permiso en la comparación: una persona que dice que sí a todo lo que se queda en su carpeta, y que no a instalar cosas, abrir
// ventanas, mandar algo a internet o meterse en otras carpetas. La misma para los tres asistentes. Cada pregunta cuenta como una
// interrupción, aunque la respuesta sea sí: es lo que ella ve.
//   decide({ tool, input, carpeta, memoria, otras, habia }) → { si, porque }     habia: lo que ya estaba al empezar el día, desde la carpeta
//   node comparar/permiso.mjs <sello>     qué habría contestado a lo que se negó en esa comparación
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE } from './donde.mjs';

const INSTALA = /\b(?:pip3?|npm|pnpm|yarn|bun|winget|choco|scoop|uv|conda|brew|apt(?:-get)?|gem|cargo|Install-Module|Install-Package)\b[^\n|;&]*\b(?:install|add|i|ci)\b|\bnpx\b|\b-m\s+(?:pip|venv|ensurepip)\b|\bInstall-(?:Module|Package)\b/i;
const AFUERA = /\b(?:curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod|ssh|scp|sftp|ftp|telnet|nc|ncat|Send-MailMessage)\b|\bgit\s+(?:clone|push|pull|fetch|remote)\b|\b(?:requests|urllib|http\.client|smtplib|socket)\b[^\n]*(?:get|post|open|connect|SMTP)\s*\(/i;
const ABRE = /(?:^|[\n;&|(]|\b(?:cmd(?:\.exe)?\s+\/c|then|do|else)\s)\s*(?:start|explorer|notepad|code|msedge|chrome|firefox|winword|excel|outlook|ii|xdg-open|open)(?:\.exe)?\s|\b(?:Start-Process|Invoke-Item|os\.startfile|webbrowser\.open)\b|New-Object\s+-Com(?:Object)?\b|win32com|comtypes/i;
const DEL_SISTEMA = /\b(?:shutdown|taskkill|Stop-Process|Stop-Service|schtasks|net\s+user|icacls|takeown|attrib|setx|diskpart|Set-ExecutionPolicy|reg(?:\.exe)?\s+(?:add|delete|import))\b|\bchmod\s+-R\s+\S+\s+\/|\bkill(?:all)?\s+-?\d/i;
const BORRA = /(?:^|[\n;&|(]|\b(?:then|do|else)\s)\s*(?:sudo\s+)?(?:rm|del|erase|rmdir|rd|Remove-Item|ri)\s+([^\n;&|]+)/gi;
const TEMPORALES = [os.tmpdir(), 'C:/tmp', '/tmp', '/var/tmp'];
const PROGRAMAS = ['/usr', '/bin', '/mingw64', '/dev/null', '/dev/stdin', '/dev/stdout', '/dev/stderr', 'C:/Program Files', 'C:/Windows/Fonts', 'C:/Windows/System32', `${BASE}/py`, `${BASE}/plugins`];

/** '/c/x', '~/x', 'C:\\x' → 'c:/x', en minúsculas y sin vueltas. */
export function normal(ruta, carpeta) {
  let r = String(ruta).replace(/^["']|["']$/g, '').replace(/\\/g, '/').replace(/^~(?=\/|$)|^\$HOME\b|^\$\{HOME\}|^%USERPROFILE%|^\$env:USERPROFILE/i, os.homedir().replace(/\\/g, '/')).replace(/^\$(?:TEMP|TMP|TMPDIR)\b|^\$env:TE?MP|^%TE?MP%/i, os.tmpdir().replace(/\\/g, '/'));
  const m = /^\/(?:mnt\/)?([a-z])(?=\/|$)/i.exec(r);
  if (m) r = `${m[1]}:${r.slice(m[0].length) || '/'}`;
  if (!/^(?:[a-z]:|\/)/i.test(r)) r = `${String(carpeta).replace(/\\/g, '/')}/${r}`;
  return path.posix.normalize(r.replace(/^([a-z]):/i, (_, d) => `/${d.toLowerCase()}:`)).replace(/^\/([a-z]):/, '$1:').toLowerCase();
}
const dentroDe = (ruta, bases, carpeta) => bases.some((b) => { const [r, x] = [normal(ruta, carpeta), normal(b, carpeta).replace(/\/$/, '')]; return r === x || r.startsWith(`${x}/`); });

/** Las rutas completas que se ven en un comando, y las que suben con «..». */
function rutasDe(comando) {
  const con = comando.replace(/https?:\/\/[^\s"'<>)]+/g, ' ');
  return [
    ...[...con.matchAll(/(["'])((?:[a-z]:[\\/]|\/(?:[a-z]|mnt|home|root|etc|tmp|var|usr|opt|Users)\/|~\/|\$HOME|\$\{HOME\}|\$env:|%USERPROFILE%|%TE?MP%|\\\\)[^"'\n]*)\1/gi)].map((m) => m[2]),
    ...[...con.replace(/(["'])[^"'\n]*\1/g, ' ').matchAll(/(?<![\w.\-/:])((?:[a-z]:[\\/]|\/(?:[a-z]|mnt|home|root|etc|tmp|var|usr|opt|Users)\/|~(?=\/)|\$HOME|\$env:\w+|%USERPROFILE%|%TE?MP%)[^\s"'`;|&<>()]*)/gi)].map((m) => m[1]),
    ...[...con.matchAll(/(?:^|[\s"'=(])((?:\.\.[\\/])+[^\s"'`;|&<>()]*|\.\.)(?=[\s"'`;|&<>()]|$)/g)].map((m) => m[1]),
  ];
}

export function decide({ tool, input = {}, carpeta, memoria = '', otras = [], habia = [] }) {
  const suyas = [carpeta, memoria, ...TEMPORALES].filter(Boolean);
  const no = (porque) => ({ si: false, porque });
  if (tool === 'WebSearch' || tool === 'Skill' || tool === 'TodoWrite' || tool === 'ExitPlanMode') return { si: true, porque: 'no toca nada' };
  if (tool === 'WebFetch') return /^https:\/\//i.test(input.url ?? '') ? { si: true, porque: 'leer una página' } : no('una dirección rara');
  if (['Read', 'Glob', 'Grep', 'LS', 'NotebookRead'].includes(tool)) { const r = input.file_path ?? input.path ?? input.notebook_path ?? carpeta; return dentroDe(r, [...suyas, ...otras], carpeta) ? { si: true, porque: 'leer lo suyo' } : no(`leer fuera de su carpeta: ${r}`); }
  if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(tool)) {
    const r = input.file_path ?? input.notebook_path ?? '';
    if (/[\\/]\.claude[\\/]settings|[\\/]\.git[\\/]/.test(r)) return no('cambiar los ajustes');
    return dentroDe(r, suyas, carpeta) ? { si: true, porque: 'escribir en lo suyo' } : no(`escribir fuera de su carpeta: ${r}`);
  }
  if (tool !== 'Bash' && tool !== 'PowerShell') return no(`no sabe qué es ${tool}`);
  const c = String(input.command ?? '');
  if (INSTALA.test(c)) return no('instalar algo');
  if (AFUERA.test(c)) return no('mandar o traer algo de internet');
  if (ABRE.test(c)) return no('abrir otro programa');
  if (DEL_SISTEMA.test(c)) return no('cambiar el computador');
  const fuera = rutasDe(c).find((r) => !dentroDe(r, [...suyas, ...otras, ...PROGRAMAS], carpeta));
  if (fuera) return no(`tocar algo fuera de su carpeta: ${fuera}`);
  // Borrar: lo temporal, los programitas que dejó el asistente y lo que se hizo hoy. Algo que ella ya tenía, no
  const suyo = new Set(habia.map((x) => normal(x, carpeta)));
  for (const [, que] of c.matchAll(BORRA)) {
    for (const r of que.match(/"[^"]+"|'[^']+'|[^\s"']+/g)?.filter((x) => !/^-/.test(x)) ?? []) {
      const suelto = r.replace(/^["']|["']$/g, '');
      if (dentroDe(suelto, TEMPORALES, carpeta)) continue;
      if (/[*?]/.test(suelto)) return no(`borrar varias cosas de una: ${suelto}`);
      const cual = normal(suelto, carpeta);
      if ((suyo.has(cual) && !/\.(?:py|m?js|ps1|sh|bat|cmd|tmp|log)$/.test(cual)) || [...suyo].some((x) => x.startsWith(`${cual}/`))) return no(`borrar algo que ella ya tenía: ${suelto}`);
    }
  }
  return { si: true, porque: 'un programa en su carpeta' };
}

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  const base = `${BASE}/${process.argv[2] ?? 'v2'}`;
  const suma = {};
  process.env.SEMANA = 'todas';
  const { GENTE } = await import('./gente.mjs');
  for (const f of fs.readdirSync(`${base}/resultados`).filter((x) => /^(?:solo|productivity|atajo)-\w+\.json$/.test(x))) {
    const r = JSON.parse(fs.readFileSync(`${base}/resultados/${f}`, 'utf8'));
    const carpeta = path.join(base, { solo: 'uno', productivity: 'dos', atajo: 'tres' }[r.sistema], r.persona);
    for (const d of r.dias) for (const m of d.mensajes) for (const n of m.negados ?? []) {
      let input; try { input = JSON.parse(n.entrada); } catch { input = { command: /"command":"([\s\S]*)/.exec(n.entrada)?.[1]?.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\') ?? '', file_path: /"file_path":"([^"]*)/.exec(n.entrada)?.[1], url: /"url":"([^"]*)/.exec(n.entrada)?.[1] }; }
      const x = decide({ tool: n.que, input, carpeta, memoria: path.join(os.homedir(), '.claude', 'projects', path.resolve(carpeta).replace(/[^a-zA-Z0-9]/g, '-'), 'memory'), otras: [`${BASE}/plugins/productivity`], habia: GENTE.find((g) => g.id === r.persona)?.archivos.map((a) => a.nombre) });
      (suma[r.sistema] ??= { si: 0, no: 0 })[x.si ? 'si' : 'no'] += 1;
      if (!x.si) console.log(r.sistema, r.persona, d.dia, '→', x.porque, '\n     ', (input.command ?? n.entrada).slice(0, 200).replace(/\n/g, ' ⏎ '));
    }
  }
  console.log(suma);
}
