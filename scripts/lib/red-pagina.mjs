// Página de la red de Atajo.
//
// aContrato(modelo) convierte el modelo de scripts/red.mjs al formato de
// plantillas/red/CONTRATO.md (persona, nodos, enlaces). construirRed() lo escribe en
// .atajo/red/red.json y llama a plantillas/red/construir.mjs, que arma al lado 3d.html (la red en 3D)
// e index.html (la versión plana) con la pieza visual del kit, sin internet. Si la
// pieza no está, deja una página mínima para que la persona igual vea algo.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { deIso, sinElDia, sinIso } from './fechas.mjs';
import { di, enLista, hablarComo } from './idiomas.mjs';
import { rutaDe } from './lugares.mjs';
import { deQuienHabla, DE_SALUD, laNombra, palabrasDe, sinDatos } from './red-persona.mjs';

const esc = (t) =>
  String(t ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const corto = (t, palabras = 5) => {
  const p = String(t || '')
    .trim()
    .split(/\s+/);
  return p.length > palabras ? `${p.slice(0, palabras).join(' ')}…` : p.join(' ');
};
const mayuscula = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const normal = (t) =>
  String(t || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
// Palabras que no deben cerrar un texto recortado ("Hago tortas por encargo en").
const ENLACES = new Set(
  'a al con de del el en la las lo los mi mis o para por que su sus u un una y an and at by for from in my of on or the to with your'.split(
    ' ',
  ),
);
// Recorta en palabra completa, sin puntos suspensivos y sin terminar en una palabra de enlace.
export const recortar = (t, palabras = 6) => {
  let p = String(t || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (p.length > palabras) {
    p = p.slice(0, palabras);
    // Si se corta, mejor antes de la última "y": "Elegir 5 empresas y mandar" -> "Elegir 5 empresas".
    const y = p.map(normal).findLastIndex((w) => w === 'y' || w === 'and');
    if (y >= 2) p = p.slice(0, y);
    // Un número suelto al final solo sobra si va pegado a un artículo ("para las 3"); "capítulo 2" se queda.
    const colgando = () =>
      ENLACES.has(normal(p[p.length - 1])) ||
      (/^\d+$/.test(p[p.length - 1]) && p.length > 2 && ENLACES.has(normal(p[p.length - 2])));
    while (p.length > 1 && colgando()) p.pop();
  }
  while (p.length > 1 && ENLACES.has(normal(p[p.length - 1]))) p.pop();
  return p.join(' ');
};
// "soy AI builder; construyo..." -> "AI builder": la primera idea de la frase, entera.
export const rolCorto = (frase) => {
  const primera = String(frase || '')
    .split(/[;,.:()]|\s+(?:y|e|pero|and|but)\s+/i)[0]
    .replace(/^(?:soy|trabajo como|me dedico a|(?:i am|i'm|i work as)(?:\s+an?)?)\s+/i, '')
    .trim();
  return primera ? recortar(primera, 6) : di('Hecho con Atajo', 'Made with Atajo');
};
// Una línea por skill del kit. Las skills propias (mi-*) usan su primera frase, recortada.
const FRASES_SKILLS = {
  arranque: ['Tu plan de la semana en 4 preguntas.', "Your week's plan in 4 questions."],
  tablero: ['Tu semana en una página.', 'Your week on one page.'],
  retomar: ['En qué ibas y el siguiente paso.', 'Where you were and the next step.'],
  red: ['Tu sistema como una red.', 'Your system as a network.'],
  leveling: ['Algo más grande, cada semana.', 'Something bigger, every week.'],
  entrevista: ['Saca lo que tienes en la cabeza.', "Gets what's in your head onto paper."],
  auditoria: ['Revisa el sistema con evidencia.', 'Checks the system, with evidence.'],
  conectar: ['Enlaza proyectos y herramientas.', 'Links projects and tools.'],
  diagnostico: ['Escucha al cliente antes de proponer.', 'Listens to the client before proposing.'],
  propuesta: ['Tres opciones con precio, en borrador.', 'Three priced options, as a draft.'],
  aprender: ['Lecciones con fuente.', 'Lessons with their source.'],
  seguridad: ['Revisa datos personales y claves.', 'Checks personal data and keys.'],
  publicar: ['Nada sale sin tu sí.', 'Nothing goes out without your yes.'],
  codex: ['Delega encargos a Codex.', 'Hands work to Codex.'],
  equipo: ['Reparte un encargo entre agentes.', 'Splits a job among agents.'],
  implementar: ['De una tarea a código por revisar.', 'From a task to code ready for review.'],
  produccion: ['Lleva tus cambios hasta producción.', 'Takes your changes live.'],
  'revisar-pr': ['Revisa código y prueba cada hallazgo.', 'Reviews code and proves each finding.'],
  ausente: ['El trabajo sigue mientras no estás.', "Work goes on while you're away."],
  cada: ['Lo hace solo, cada tanto.', 'Does it on its own, every so often.'],
  estudiar: ['Preguntas de tus apuntes, hasta el examen.', 'Questions from your notes, until the exam.'],
  regla: ['Convierte tu corrección en regla.', 'Turns your correction into a rule.'],
  memoria: ['Lo que Atajo sabe de ti.', 'What Atajo knows about you.'],
  relevo: ['Pasa el trabajo a otra sesión.', 'Hands the work to another session.'],
  orquestar: ['Qué modelo usar y cuánto gastar.', 'Which model to use and how much to spend.'],
  app: ['Una aplicación de punta a punta.', 'An app from start to finish.'],
  diseno: ['Sube el nivel visual de un sitio.', 'Raises how a site looks.'],
  revision: ['Una página para aprobar mucho rápido.', 'One page to approve a lot, fast.'],
  video: ['Edita tu toma en video vertical.', 'Edits your take into a vertical video.'],
};
const AGENTES = {
  constructor: [
    'Constructor',
    'Builder',
    'Construye una pieza y la deja probada.',
    'Builds one piece and leaves it tested.',
  ],
  investigador: ['Investigador', 'Researcher', 'Reúne lo que ya se sabe.', 'Gathers what is already known.'],
  redactor: [
    'Redactor',
    'Writer',
    'Escribe en tu voz, siempre en borrador.',
    'Writes in your voice, always as a draft.',
  ],
  revisor: [
    'Revisor',
    'Reviewer',
    'Revisa sin haber visto cómo se hizo.',
    'Reviews without having seen how it was made.',
  ],
};
const frasePropia = (texto) => (texto ? `${mayuscula(recortar(String(texto).replace(/\.$/, ''), 8))}.` : undefined);
export const fraseSkill = (s) =>
  FRASES_SKILLS[s.clave || s.nombre] ? di(...FRASES_SKILLS[s.clave || s.nombre]) : frasePropia(s.descripcion);
// "Entregar el capítulo 2 · P1 tesis · jueves" -> "Entregar el capítulo 2".
const tareaLimpia = (t) =>
  String(t || '')
    .split(' · ')[0]
    .replace(/^(?:candidata para \W*leveling\W*|dejar de hacer a mano|stop doing by hand):\s*/i, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
// «Cobrar C-118 a Daniela: con IVA; es la última» -> «Cobrar C-118 a Daniela»
const loPrimeroDe = (t) => {
  const antes = t.split(/[:;]\s/)[0];
  return enPalabras(antes) > 2 ? antes : t;
};
const id = (prefijo, i) => `${prefijo}${i + 1}`;
const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const enPalabras = (t) => (String(t || '').match(/[\p{L}\p{N}]+/gu) ?? []).length;
const elDia = (d) => (d ? d.toLocaleDateString(di('es-CO', 'en-US'), { day: 'numeric', month: 'long' }) : '');
/** El título de algo que se escribió como frase: «Cuota del congelador: vence el viernes 8» → «Cuota del congelador». */
export const titular = (t) => {
  const limpio = sinDatos(
    String(t || '')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[*_`"«»]/g, ''),
  );
  const [antes, ...resto] = limpio.split(/:\s+/),
    despues = resto.join(': ');
  const trozo = enPalabras(antes) > 6 && enPalabras(despues) > 3 ? despues : antes; // «En todo lo que se escriba a su nombre: importes con dos decimales»
  const frase = trozo.split(/[;,.](?:\s|$)/)[0];
  return mayuscula(recortar(enPalabras(frase) > 1 ? frase : trozo, 7));
};

/** Modelo de red.mjs → JSON del contrato de la red. */
export function aContrato(m) {
  hablarComo(m.idioma === 'en');
  const nodos = [];
  const enlaces = [];
  const dicen = []; // lo que puede nombrar a alguien: { id, que, palabras } o, si es una línea suya, { id, que, texto }
  const personaId = 'yo';
  nodos.push({
    id: personaId,
    tipo: 'persona',
    nombre: m.persona.nombre,
    frase: m.persona.frase ? mayuscula(m.persona.frase) + '.' : undefined,
  });

  const prioridades = m.prioridades.map((p, i) => {
    const n = {
      id: `p${i + 1}`,
      tipo: 'prioridad',
      nombre: mayuscula(recortar(p.titulo, 6)),
      frase: [
        p.senal &&
          !/^(?:por definir|to be defined|tbd)/i.test(p.senal) &&
          `${mayuscula(sinDatos(sinIso(p.senal, di('es', 'en'))).replace(/\.$/, ''))}.`,
        p.fecha && di(`Para el ${elDia(deIso(p.fecha)) || p.fecha}.`, `By ${elDia(deIso(p.fecha)) || p.fecha}.`),
      ]
        .filter(Boolean)
        .join(' '),
      peso: 6,
      clave: p.id,
    };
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
    const n = {
      id: id('r', i),
      tipo: 'proyecto',
      nombre: corto(p.nombre, 4),
      frase: p.para ? mayuscula(p.para) + '.' : undefined,
      peso: 7,
    };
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
    const n = {
      id: id('f', i),
      tipo: 'proyecto',
      nombre: corto(f.nombre, 4),
      frase: f.detalle ? mayuscula(sinDatos(f.detalle)) : undefined,
      peso: 8,
    };
    nodos.push(n);
    dicen.push({ id: n.id, que: 'proyecto', texto: `${f.nombre}. ${f.detalle}` });
    const pr = prioridadDe(f.prioridad || f.nombre);
    if (pr) enlaces.push({ de: n.id, a: pr.id, tipo: 'sirve a' });
  });

  // Lo que viene en la Cola (máximo 5)
  (m.bitacora.cola || [])
    .map((c) => ({
      ...c,
      nombre: recortar(sinDatos(loPrimeroDe(sinElDia(tareaLimpia(c.texto)))), 7).replace(/[;:,.-]+$/, ''),
    }))
    .filter((c) => c.nombre && !vistos.has(normal(c.nombre)))
    .slice(0, 5)
    .forEach((c, i) => {
      vistos.add(normal(c.nombre));
      const n = {
        id: id('t', i),
        tipo: 'pendiente',
        nombre: mayuscula(c.nombre),
        frase: di(`Puesto ${i + 1} de lo que tienes por hacer.`, `Number ${i + 1} on your list.`),
        peso: 5,
      };
      nodos.push(n);
      dicen.push({ id: n.id, que: 'pendiente', texto: c.texto });
      const pr = prioridadDe(c.prioridad || c.texto);
      if (pr) enlaces.push({ de: n.id, a: pr.id, tipo: 'sirve a' });
    });

  m.decisiones.slice(0, 4).forEach((d, i) =>
    nodos.push({
      id: id('d', i),
      tipo: 'decision',
      nombre: corto(d.titulo, 5),
      frase: `${di('Decidido el', 'Decided on')} ${elDia(deIso(d.fecha)) || d.fecha}.`,
      peso: 3,
    }),
  );
  (m.aprendizajes || [])
    .slice(0, 4)
    .forEach((a, i) =>
      nodos.push({ id: id('a', i), tipo: 'aprendizaje', nombre: titular(a.tema || a.texto), frase: a.texto, peso: 3 }),
    );
  // Sus documentos terminados y sus archivos. Cada uno se une a la gente que nombra.
  const { gente = [], papeles = [], archivos = [] } = m.mundo ?? {};
  papeles.forEach((x, i) => {
    const dia = elDia(
      deIso(/^\d{4}-\d{2}-\d{2}(?=-)/.exec(path.basename(x.ruta))?.[0]) ?? (x.cuando ? new Date(x.cuando) : null),
    );
    nodos.push({
      id: id('o', i),
      tipo: 'documento',
      nombre: recortar(x.nombre, 8),
      frase: `${di('Terminado', 'Finished')}${dia ? di(` el ${dia}`, ` on ${dia}`) : ''}${x.para ? di(`, para ${x.para}`, `, for ${x.para}`) : ''}.`,
      ruta: x.ruta,
      peso: 5,
    });
    dicen.push({ id: id('o', i), que: 'papel', palabras: x.palabras });
  });
  archivos.forEach((x, i) => {
    nodos.push({
      id: id('x', i),
      tipo: 'documento',
      nombre: recortar(x.nombre, 6),
      frase: di('Un archivo tuyo.', 'One of your files.'),
      ruta: x.ruta,
      peso: 3,
      nivel: i < 5 ? undefined : 2,
    });
    dicen.push({ id: id('x', i), que: 'archivo', palabras: x.palabras });
  });
  // Lo que sabe de ella: sus datos, y cada regla que le enseñó
  const nombres = gente.map((g) => g.nombre);
  (m.datos || [])
    .map((d) => ({ ...d, texto: sinDatos(d.texto) }))
    .filter((d) => palabrasDe(d.texto).length > 1 && !DE_SALUD.test(d.texto))
    .slice(0, 6)
    .forEach((d, i) => {
      const [quien, ...que] = d.texto.split(/:\s+/); // «Daniela Montes: solo WhatsApp» cuelga de ella y se llama «Solo WhatsApp»
      const deElla = que.length && deQuienHabla(quien, nombres).length && enPalabras(quien) < 5;
      nodos.push({
        id: id('b', i),
        tipo: 'aprendizaje',
        nombre: titular(deElla ? que.join(': ') : d.texto),
        frase: d.texto,
        peso: 3,
        nivel: i < 4 ? undefined : 2,
      });
      dicen.push({ id: id('b', i), que: 'dato', texto: d.texto });
    });
  (m.reglas || []).slice(0, 4).forEach((r, i) =>
    nodos.push({
      id: id('e', i),
      tipo: 'aprendizaje',
      nombre: titular(r.texto),
      frase: `${di('Se lo enseñaste el', 'You taught it this on')} ${elDia(deIso(r.fecha)) || r.fecha}: ${sinDatos(r.texto)}`,
      peso: 3,
    }),
  );
  // Su gente: en el centro de lo que se habla de cada quien
  for (const x of dicen)
    x.nombra = x.texto === undefined ? nombres.filter((n) => laNombra(n, x.palabras)) : deQuienHabla(x.texto, nombres);
  const suyo = (x) => (x.que === 'proyecto' ? 3 : x.que === 'archivo' ? 1 : 2);
  const conLoSuyo = gente
    .map((g) => ({ ...g, van: dicen.filter((x) => x.nombra.includes(g.nombre)) }))
    .map((g) => ({ ...g, cuenta: (g.fuerza ?? 1) + g.van.reduce((s, x) => s + suyo(x), 0) }))
    .sort((a, b) => b.cuenta - a.cuenta);
  conLoSuyo.forEach((g, i) => {
    const n = { id: id('c', i), tipo: 'cliente', nombre: recortar(g.nombre, 5) };
    // Un trabajo abierto que se llama como ella («Inmobiliaria Otún») es ella: no va dos veces
    const mismo = nodos.find(
      (x) => x.tipo === 'proyecto' && /^f\d/.test(x.id) && normal(x.nombre) === normal(n.nombre),
    );
    const van = g.van.filter((x) => x.id !== mismo?.id);
    if (mismo) {
      nodos.splice(nodos.indexOf(mismo), 1);
      for (const e of enlaces) {
        if (e.de === mismo.id) e.de = n.id;
        if (e.a === mismo.id) e.a = n.id;
      }
    }
    const de = (que) => van.filter((x) => x.que === que).length;
    const sale = [
      de('papel') && cuantos(de('papel'), di('documento', 'document'), di('documentos', 'documents')),
      de('archivo') &&
        cuantos(de('archivo'), di('archivo tuyo', 'file of yours'), di('archivos tuyos', 'files of yours')),
      de('pendiente') && cuantos(de('pendiente'), di('pendiente', 'thing to do'), di('pendientes', 'things to do')),
      de('proyecto') && di('un trabajo abierto', 'work in progress'),
    ].filter(Boolean);
    const donde = sale.length
      ? `${di('Sale en', 'Shows up in')} ${enLista(sale)}.`
      : mismo
        ? ''
        : di('Le has escrito con Atajo.', "You've written to them with Atajo.");
    nodos.push({
      ...n,
      frase: [mismo?.frase, donde].filter(Boolean).join(' '),
      peso: mismo ? 8 : Math.min(8, 4 + van.length),
      nivel: i < 9 ? undefined : 2,
    });
    enlaces.push({ de: personaId, a: n.id });
    for (const x of van) enlaces.push({ de: x.id, a: n.id });
  });
  // Un documento o un pendiente que no nombra a nadie cuelga de la meta que se le parece
  for (const x of dicen.filter((y) => ['papel', 'pendiente'].includes(y.que) && !enlaces.some((e) => e.de === y.id))) {
    const pr = prioridades.find((p) =>
      [...(x.palabras ?? palabrasDe(x.texto))].some((w) => w.length > 4 && p.texto.includes(w)),
    );
    if (pr) enlaces.push({ de: x.id, a: pr.id, tipo: 'sirve a' });
  }
  // Skills: primero las propias (mi-*), que son las que más dicen de la persona. Desde la 25 van en segundo plano, solo en 3D.
  const propia = (s) => s.nombre.startsWith('mi-');
  const skills = [...m.skills.filter(propia), ...m.skills.filter((s) => !propia(s))].slice(0, 40).map((s, i) => ({
    id: id('s', i),
    tipo: 'skill',
    nombre: `/${s.nombre}`,
    frase: fraseSkill(s),
    peso: propia(s) ? 3 : 2,
    nivel: i < 24 ? undefined : 2,
    clave: s.clave || s.nombre,
  }));
  const equipo = skills.find((s) => s.clave === 'equipo');
  nodos.push(...skills);
  (m.agentes || []).slice(0, 8).forEach((a, i) => {
    nodos.push({
      id: id('g', i),
      tipo: 'agente',
      nombre: AGENTES[a.nombre]
        ? di(...AGENTES[a.nombre].slice(0, 2))
        : mayuscula(recortar(a.nombre.replace(/[-_]+/g, ' '), 3)),
      frase: AGENTES[a.nombre] ? di(...AGENTES[a.nombre].slice(2)) : frasePropia(a.descripcion),
      peso: 4,
    });
    if (equipo) enlaces.push({ de: equipo.id, a: id('g', i), tipo: 'le encarga a' });
  });
  (m.herramientas || []).slice(0, 12).forEach((h, i) =>
    nodos.push({
      id: id('h', i),
      tipo: 'herramienta',
      nombre: corto(h.nombre, 3),
      frase: h.para ? `${mayuscula(h.para)}.` : undefined,
      peso: 2,
      nivel: 2,
    }),
  );

  for (const n of nodos) {
    delete n.clave;
    for (const k of Object.keys(n)) if (n[k] === undefined || n[k] === '') delete n[k];
  }
  return {
    ...(m.idioma === 'en' ? { idioma: 'en' } : {}),
    titulo: m.persona.titulo || di('Mi red', 'My network'),
    persona: { nombre: m.persona.nombre, rol: rolCorto(m.persona.frase) },
    nodos,
    enlaces,
  };
}

function paginaMinima(contrato) {
  const lista = contrato.nodos
    .map((n) => `<li><b>${esc(n.nombre)}</b> <small>${esc(n.tipo)}</small><br>${esc(n.frase || '')}</li>`)
    .join('\n');
  return `<!doctype html><html lang="${di('es', 'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(contrato.titulo)}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:720px;margin:32px auto;padding:0 16px;background:#0e1116;color:#e8ecf2}small{color:#8b95a5}li{margin:8px 0}</style></head>
<body><h1>${esc(contrato.titulo)}</h1><p>${di('Falta la pieza visual del kit (plantillas/red). Esta es la lista de tu red.', 'The visual part of the kit is missing (plantillas/red). This is your network as a list.')}</p><ul>${lista}</ul></body></html>\n`;
}

// Corre plantillas/red/construir.mjs. Devuelve lo que construyó, o { error } si no pudo.
function correrConstructor(kit, json, carpeta) {
  const constructor = path.join(kit, 'plantillas', 'red', 'construir.mjs'),
    pagina3d = path.join(carpeta, '3d.html');
  if (!fs.existsSync(constructor)) return { error: '' };
  const r = spawnSync(process.execPath, [constructor, json, carpeta], { encoding: 'utf8', timeout: 30000 });
  if (r.status !== 0) return { error: (r.stderr || r.stdout || di('no respondió', 'no answer')).trim().slice(0, 200) };
  return {
    pagina: path.join(carpeta, 'index.html'),
    pagina3d: fs.existsSync(pagina3d) ? pagina3d : '',
    mensaje: (r.stdout || '')
      .trim()
      .replace(/^Red de Tú:/, 'Tu red:')
      .replace(/^You's network:/, 'Your network:'),
  };
}

const DE_ATAJO = new Set(['persona', 'skill', 'agente', 'herramienta']);
/** Lo suyo que entró desde la última vez que se armó, lo más grande primero: así se nota que crece. Sin una red de antes, nada. */
function loNuevo(json, nodos) {
  try {
    const ya = new Set(JSON.parse(fs.readFileSync(json, 'utf8')).nodos.map((n) => n.nombre));
    const l = nodos
      .filter((n) => !DE_ATAJO.has(n.tipo) && !ya.has(n.nombre))
      .sort((a, b) => b.peso - a.peso)
      .map((n) => n.nombre);
    return l.length
      ? `\n  ${di('Lo nuevo desde la última vez', 'New since last time')}: ${l.slice(0, 4).join(' · ')}${l.length > 4 ? di(` · y ${l.length - 4} más`, ` · and ${l.length - 4} more`) : ''}`
      : '';
  } catch {
    return '';
  }
}

/**
 * Escribe red.json, index.html (plana) y 3d.html en .atajo/red/, dentro de `raiz`.
 * Devuelve { pagina, pagina3d, mensaje, contrato }; pagina3d va vacío si no se construyó.
 * `kit` es la carpeta del kit donde vive plantillas/red (por defecto, la misma raíz).
 */
export function construirRed(raiz, modelo, { kit = raiz } = {}) {
  const carpeta = path.join(raiz, '.atajo', 'red');
  fs.mkdirSync(carpeta, { recursive: true });
  const contrato = aContrato(modelo);
  const json = path.join(carpeta, 'red.json');
  const modelos = rutaDe(raiz, 'modelos-3d'),
    nuevo = loNuevo(json, contrato.nodos);
  fs.writeFileSync(
    json,
    JSON.stringify(
      { ...contrato, ...(fs.existsSync(modelos) ? { modelos: path.relative(carpeta, modelos) } : {}) },
      null,
      2,
    ) + '\n',
    'utf8',
  );
  const hecho = correrConstructor(kit, json, carpeta);
  if (hecho.error === undefined) return { ...hecho, mensaje: hecho.mensaje + nuevo, contrato };
  const pagina = path.join(carpeta, 'index.html');
  fs.writeFileSync(pagina, paginaMinima(contrato), 'utf8');
  fs.rmSync(path.join(carpeta, '3d.html'), { force: true }); // la 3D de antes tendría datos viejos
  return {
    pagina,
    pagina3d: '',
    contrato,
    mensaje: hecho.error
      ? di(
          `La pieza visual no se construyó: ${hecho.error}. Dejé una página simple.`,
          `The visual part wasn't built: ${hecho.error}. There is a simple page instead.`,
        )
      : di(
          'No encontré plantillas/red: dejé una página simple con la lista.',
          'plantillas/red is missing: there is a simple page with the list instead.',
        ),
  };
}

/** La red de una persona ficticia (plantillas/red/ejemplo/), en .atajo/red/ejemplo/: sirve para mostrar Atajo sin enseñar datos propios. */
export function construirEjemplo(raiz, { kit = raiz } = {}) {
  hablarComo(raiz);
  const hecho = correrConstructor(
    kit,
    path.join(kit, 'plantillas', 'red', 'ejemplo', di('ejemplo.json', 'ejemplo.en.json')),
    path.join(raiz, '.atajo', 'red', 'ejemplo'),
  );
  if (hecho.error !== undefined)
    throw new Error(
      di(
        `No se pudo construir el ejemplo: ${hecho.error || 'falta plantillas/red'}`,
        `The example couldn't be built: ${hecho.error || 'plantillas/red is missing'}`,
      ),
    );
  return hecho;
}
