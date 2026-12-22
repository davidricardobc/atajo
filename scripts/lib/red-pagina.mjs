// Página de la red de Atajo.
//
// aContrato(modelo) convierte el modelo de scripts/red.mjs al formato de
// plantillas/red/CONTRATO.md (persona, nodos, enlaces). construirRed() lo escribe en
// red/red.json y llama a plantillas/red/construir.mjs, que arma red/3d.html (la red en 3D)
// y red/index.html (la versión plana) con la pieza visual del kit, sin internet. Si la
// pieza no está, deja una página mínima para que la persona igual vea algo.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const corto = (t, palabras = 5) => {
  const p = String(t || '').trim().split(/\s+/);
  return p.length > palabras ? `${p.slice(0, palabras).join(' ')}…` : p.join(' ');
};
const mayuscula = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const normal = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// Palabras que no deben cerrar un texto recortado ("Hago tortas por encargo en").
const ENLACES = new Set(['a', 'al', 'con', 'de', 'del', 'el', 'en', 'la', 'las', 'lo', 'los', 'mi', 'mis', 'o', 'para', 'por', 'que', 'su', 'sus', 'u', 'un', 'una', 'y']);
// Recorta en palabra completa, sin puntos suspensivos y sin terminar en una palabra de enlace.
export const recortar = (t, palabras = 6) => {
  let p = String(t || '').trim().split(/\s+/).filter(Boolean);
  if (p.length > palabras) {
    p = p.slice(0, palabras);
    // Si se corta, mejor antes de la última "y": "Elegir 5 empresas y mandar" -> "Elegir 5 empresas".
    const y = p.map(normal).lastIndexOf('y');
    if (y >= 2) p = p.slice(0, y);
    // Un número suelto al final solo sobra si va pegado a un artículo ("para las 3"); "capítulo 2" se queda.
    const colgando = () => ENLACES.has(normal(p[p.length - 1]))
      || (/^\d+$/.test(p[p.length - 1]) && p.length > 2 && ENLACES.has(normal(p[p.length - 2])));
    while (p.length > 1 && colgando()) p.pop();
  }
  while (p.length > 1 && ENLACES.has(normal(p[p.length - 1]))) p.pop();
  return p.join(' ');
};
// "soy AI builder; construyo..." -> "AI builder": la primera idea de la frase, entera.
export const rolCorto = (frase) => {
  const primera = String(frase || '').split(/[;,.:()]|\s+(?:y|e|pero)\s+/i)[0].replace(/^(soy|trabajo como|me dedico a)\s+/i, '').trim();
  return primera ? recortar(primera, 6) : 'Hecho con Atajo';
};
// Una línea por skill del kit. Las skills propias (mi-*) usan su primera frase, recortada.
const FRASES_SKILLS = {
  arranque: 'Tu plan de la semana en 4 preguntas.',
  retomar: 'En qué ibas y el siguiente paso.',
  red: 'Tu sistema como una red.',
  leveling: 'Una mejora por semana.',
  entrevista: 'Saca lo que tienes en la cabeza.',
  auditoria: 'Revisa el sistema con evidencia.',
  conectar: 'Enlaza proyectos y herramientas.',
  diagnostico: 'Escucha al cliente antes de proponer.',
  propuesta: 'Tres opciones con precio, en borrador.',
  aprender: 'Lecciones con fuente.',
  seguridad: 'Revisa datos personales y claves.',
  publicar: 'Nada sale sin tu sí.',
  codex: 'Delega encargos a Codex.',
  equipo: 'Reparte un encargo entre agentes.',
  implementar: 'De una tarea a código por revisar.',
  'revisar-pr': 'Revisa código y prueba cada hallazgo.',
  ausente: 'El trabajo sigue mientras no estás.',
  regla: 'Convierte tu corrección en regla.',
  relevo: 'Pasa el trabajo a otra sesión.',
  orquestar: 'Qué modelo usar y cuánto gastar.',
  app: 'Una aplicación de punta a punta.',
  diseno: 'Sube el nivel visual de un sitio.',
  revision: 'Una página para aprobar mucho rápido.',
  video: 'Edita tu toma en video vertical.',
};
const FRASES_AGENTES = {
  constructor: 'Construye una pieza y la deja probada.',
  investigador: 'Reúne lo que ya se sabe.',
  redactor: 'Escribe en tu voz, siempre en borrador.',
  revisor: 'Revisa sin haber visto cómo se hizo.',
};
const frasePropia = (texto) => (texto ? `${mayuscula(recortar(String(texto).replace(/\.$/, ''), 8))}.` : undefined);
export const fraseSkill = (s) => FRASES_SKILLS[s.clave || s.nombre]
  || frasePropia(s.descripcion);
// "Entregar el capítulo 2 · P1 tesis · jueves" -> "Entregar el capítulo 2".
const tareaLimpia = (t) => String(t || '').split(' · ')[0].replace(/^candidata para \W*leveling\W*:\s*/i, '').replace(/\([^)]*\)/g, ' ').replace(/`/g, '').replace(/\s+/g, ' ').trim();
const id = (prefijo, i) => `${prefijo}${i + 1}`;

/** Modelo de red.mjs → JSON del contrato de la red. */
export function aContrato(m) {
  const nodos = [];
  const enlaces = [];
  const personaId = 'yo';
  nodos.push({ id: personaId, tipo: 'persona', nombre: m.persona.nombre, frase: m.persona.frase ? mayuscula(m.persona.frase) + '.' : undefined });

  const prioridades = m.prioridades.map((p, i) => {
    const n = { id: `p${i + 1}`, tipo: 'prioridad', nombre: mayuscula(recortar(p.titulo, 6)), frase: [p.senal && `Señal: ${p.senal}.`, p.fecha && `Fecha: ${p.fecha}.`].filter(Boolean).join(' '), peso: 6, clave: p.id };
    nodos.push(n);
    return { ...n, texto: normal(`${p.titulo} ${p.que}`) };
  });
  const prioridadDe = (texto) => {
    const marca = (String(texto).match(/\bP(\d)\b/) || [])[1];
    if (marca) return prioridades[Number(marca) - 1];
    const t = normal(texto);
    return prioridades.find((p) => t.split(/\W+/).some((w) => w.length > 4 && p.texto.includes(w)));
  };

  // Proyectos enlazados y frentes abiertos: los dos se ven como proyectos.
  const vistos = new Set();
  m.proyectos.forEach((p, i) => {
    const n = { id: id('r', i), tipo: 'proyecto', nombre: corto(p.nombre, 4), frase: p.para ? mayuscula(p.para) + '.' : undefined, peso: 7 };
    if (/^https?:\/\//i.test(p.donde)) n.url = p.donde;
    else if (p.donde && /^[a-z]:\\|^\//i.test(p.donde)) n.ruta = p.donde;
    nodos.push(n);
    vistos.add(normal(p.nombre));
    const pr = prioridadDe(`${p.nombre} ${p.para}`);
    if (pr) enlaces.push({ de: n.id, a: pr.id, tipo: 'sirve a' });
  });
  m.bitacora.frentes.forEach((f, i) => {
    if (vistos.has(normal(f.nombre))) return;
    vistos.add(normal(f.nombre));
    const n = { id: id('f', i), tipo: 'proyecto', nombre: corto(f.nombre, 4), frase: f.detalle ? mayuscula(f.detalle) : undefined, peso: 8 };
    nodos.push(n);
    const pr = prioridadDe(f.prioridad || f.nombre);
    if (pr) enlaces.push({ de: n.id, a: pr.id, tipo: 'sirve a' });
  });

  // Lo que viene en la Cola (máximo 5): hace que la red de alguien nuevo se vea viva.
  (m.bitacora.cola || [])
    .map((c) => ({ ...c, nombre: recortar(tareaLimpia(c.texto), 6) }))
    .filter((c) => c.nombre && !vistos.has(normal(c.nombre)))
    .slice(0, 5)
    .forEach((c, i) => {
      vistos.add(normal(c.nombre));
      const n = { id: id('t', i), tipo: 'proyecto', nombre: mayuscula(c.nombre), frase: `Puesto ${i + 1} de tu Cola.`, peso: 4 };
      nodos.push(n);
      const pr = prioridadDe(c.prioridad || c.texto);
      if (pr) enlaces.push({ de: n.id, a: pr.id, tipo: 'sirve a' });
    });

  m.decisiones.slice(0, 4).forEach((d, i) => nodos.push({ id: id('d', i), tipo: 'decision', nombre: corto(d.titulo, 5), frase: `Decidido el ${d.fecha}.`, peso: 3 }));
  (m.aprendizajes || []).slice(0, 4).forEach((a, i) => nodos.push({ id: id('a', i), tipo: 'aprendizaje', nombre: corto(a.tema || a.texto, 4), frase: a.texto, peso: 3 }));
  // Skills: primero las propias (mi-*), que son las que más dicen de la persona. Desde la 25 van en segundo plano, solo en 3D.
  const propia = (s) => s.nombre.startsWith('mi-');
  const skills = [...m.skills.filter(propia), ...m.skills.filter((s) => !propia(s))].slice(0, 40)
    .map((s, i) => ({ id: id('s', i), tipo: 'skill', nombre: `/${s.nombre}`, frase: fraseSkill(s), peso: propia(s) ? 3 : 2, nivel: i < 24 ? undefined : 2, clave: s.clave || s.nombre }));
  const equipo = skills.find((s) => s.clave === 'equipo');
  nodos.push(...skills);
  (m.agentes || []).slice(0, 8).forEach((a, i) => {
    nodos.push({ id: id('g', i), tipo: 'agente', nombre: mayuscula(recortar(a.nombre.replace(/[-_]+/g, ' '), 3)), frase: FRASES_AGENTES[a.nombre] || frasePropia(a.descripcion), peso: 4 });
    if (equipo) enlaces.push({ de: equipo.id, a: id('g', i), tipo: 'le encarga a' });
  });
  (m.herramientas || []).slice(0, 12).forEach((h, i) => nodos.push({ id: id('h', i), tipo: 'herramienta', nombre: corto(h.nombre, 3), frase: h.para ? `${mayuscula(h.para)}.` : undefined, peso: 2, nivel: 2 }));

  for (const n of nodos) { delete n.clave; for (const k of Object.keys(n)) if (n[k] === undefined || n[k] === '') delete n[k]; }
  return { titulo: m.persona.titulo || 'Mi red', persona: { nombre: m.persona.nombre, rol: rolCorto(m.persona.frase) }, nodos, enlaces };
}

function paginaMinima(contrato) {
  const lista = contrato.nodos.map((n) => `<li><b>${esc(n.nombre)}</b> <small>${esc(n.tipo)}</small><br>${esc(n.frase || '')}</li>`).join('\n');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(contrato.titulo)}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:720px;margin:32px auto;padding:0 16px;background:#0e1116;color:#e8ecf2}small{color:#8b95a5}li{margin:8px 0}</style></head>
<body><h1>${esc(contrato.titulo)}</h1><p>Falta la pieza visual del kit (plantillas/red). Esta es la lista de tu red.</p><ul>${lista}</ul></body></html>\n`;
}

// Corre plantillas/red/construir.mjs. Devuelve lo que construyó, o { error } si no pudo.
function correrConstructor(kit, json, carpeta) {
  const constructor = path.join(kit, 'plantillas', 'red', 'construir.mjs'), pagina3d = path.join(carpeta, '3d.html');
  if (!fs.existsSync(constructor)) return { error: '' };
  const r = spawnSync(process.execPath, [constructor, json, carpeta], { encoding: 'utf8', timeout: 30000 });
  if (r.status !== 0) return { error: (r.stderr || r.stdout || 'no respondió').trim().slice(0, 200) };
  return { pagina: path.join(carpeta, 'index.html'), pagina3d: fs.existsSync(pagina3d) ? pagina3d : '', mensaje: (r.stdout || '').trim().replace(/^Red de Tú:/, 'Tu red:') };
}

/**
 * Escribe red/red.json, red/index.html (plana) y red/3d.html dentro de `raiz`.
 * Devuelve { pagina, pagina3d, mensaje, contrato }; pagina3d va vacío si no se construyó.
 * `kit` es la carpeta del kit donde vive plantillas/red (por defecto, la misma raíz).
 */
export function construirRed(raiz, modelo, { kit = raiz } = {}) {
  const carpeta = path.join(raiz, 'red');
  fs.mkdirSync(carpeta, { recursive: true });
  const contrato = aContrato(modelo);
  const json = path.join(carpeta, 'red.json');
  fs.writeFileSync(json, JSON.stringify(contrato, null, 2) + '\n', 'utf8');
  const hecho = correrConstructor(kit, json, carpeta);
  if (hecho.error === undefined) return { ...hecho, contrato };
  const pagina = path.join(carpeta, 'index.html');
  fs.writeFileSync(pagina, paginaMinima(contrato), 'utf8');
  fs.rmSync(path.join(carpeta, '3d.html'), { force: true }); // la 3D de antes tendría datos viejos
  return { pagina, pagina3d: '', contrato, mensaje: hecho.error ? `La pieza visual no se construyó: ${hecho.error}. Dejé una página simple.` : 'No encontré plantillas/red: dejé una página simple con la lista.' };
}

/** La red de una persona ficticia (plantillas/red/ejemplo/), en red/ejemplo/: sirve para mostrar Atajo sin enseñar datos propios. */
export function construirEjemplo(raiz, { kit = raiz } = {}) {
  const hecho = correrConstructor(kit, path.join(kit, 'plantillas', 'red', 'ejemplo', 'ejemplo.json'), path.join(raiz, 'red', 'ejemplo'));
  if (hecho.error !== undefined) throw new Error(`No se pudo construir el ejemplo: ${hecho.error || 'falta plantillas/red'}`);
  return hecho;
}
