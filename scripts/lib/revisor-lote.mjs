// Lote del revisor: leer y validar lote.json, partir archivos en piezas, limpiar las marcas
// que llegan de la página y escribir revision.json y revision.md.
//
// Un lote es datos, no código: una carpeta con lote.json (formato en plantillas/revisor/CONTRATO.md).
// Lo que se muestra vive dentro de esa carpeta. Ninguna ruta del lote puede salir de ella.

import fs from 'node:fs';
import path from 'node:path';
import { leerTexto } from './comun.mjs';
import { rutaDe } from './lugares.mjs';
import { textos, formatear } from './revisor-textos.mjs';
import { di } from './idiomas.mjs';

export const ESTADOS = ['aprobado', 'ajustar', 'rehacer'];
export const MAX_TEXTO = 1024 * 1024; // un .md o .txt que pase de 1 MB no se muestra
const MAX_NOTA = 20000;
const MAX_ALERTAS = 40;

// Tipo de vista según la extensión del archivo de una pieza.
export const TIPOS = {
  '.md': 'texto',
  '.markdown': 'texto',
  '.txt': 'texto',
  '.png': 'imagen',
  '.jpg': 'imagen',
  '.jpeg': 'imagen',
  '.webp': 'imagen',
  '.gif': 'imagen',
  '.svg': 'imagen',
  '.mp4': 'video',
  '.webm': 'video',
  '.mp3': 'audio',
  '.wav': 'audio',
  '.ogg': 'audio',
  '.m4a': 'audio',
  '.pdf': 'pdf',
  '.html': 'pagina',
  '.htm': 'pagina',
};

const ID_VALIDO = /^[a-z0-9][a-z0-9-]{0,79}$/;

/** Texto a id: minúsculas, sin acentos, solo letras, números y guiones. */
export function aId(texto) {
  return (
    String(texto ?? '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 70)
      .replace(/-+$/, '') || 'pieza'
  );
}

/**
 * Ruta de un archivo del lote, solo si queda dentro de la carpeta del lote (también tras resolver
 * enlaces simbólicos). Devuelve null si sale de ella, es absoluta, no existe o no es un archivo.
 */
export function rutaDentro(carpeta, relativa) {
  if (typeof relativa !== 'string' || !relativa.trim() || relativa.includes('\0')) return null;
  if (path.isAbsolute(relativa) || /^[a-zA-Z]:/.test(relativa) || /^[\\/]/.test(relativa)) return null;
  const base = path.resolve(carpeta);
  const destino = path.resolve(base, relativa);
  const dentro = (b, d) => {
    const rel = path.relative(b, d);
    return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
  };
  if (!dentro(base, destino)) return null;
  try {
    const real = fs.realpathSync(destino);
    if (!dentro(fs.realpathSync(base), real) || !fs.statSync(real).isFile()) return null;
    return real;
  } catch {
    return null;
  }
}

const texto = (v, max = MAX_NOTA) => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v) : '');

/**
 * Valida y normaliza el contenido de lote.json. Nunca lanza: lo que no sirve se descarta y queda
 * en `problemas`. Las piezas con pregunta suben al principio (grupos y piezas, en orden estable).
 */
export function normalizarLote(datos, carpeta, { idioma = 'es' } = {}) {
  const problemas = [];
  const T = textos(idioma);
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
    return {
      titulo: path.basename(carpeta),
      grupos: [],
      problemas: [di('lote.json no es un objeto JSON', "lote.json isn't a JSON object")],
    };
  }
  let crudos = datos.grupos;
  if (!Array.isArray(crudos)) {
    if (Array.isArray(datos.piezas)) crudos = [{ nombre: T.revision, piezas: datos.piezas }];
    else {
      problemas.push(di('lote.json no tiene "grupos"', 'lote.json has no "grupos"'));
      crudos = [];
    }
  }
  const usados = new Set();
  const grupos = [];
  crudos.forEach((g, gi) => {
    if (!g || typeof g !== 'object') {
      problemas.push(di(`grupo ${gi + 1}: no es un objeto`, `group ${gi + 1}: it isn't an object`));
      return;
    }
    const nombre = texto(g.nombre, 200).trim() || di(`Grupo ${gi + 1}`, `Group ${gi + 1}`);
    const piezas = [];
    (Array.isArray(g.piezas) ? g.piezas : []).forEach((p, pi) => {
      const donde = di(`${nombre} · pieza ${pi + 1}`, `${nombre} · piece ${pi + 1}`);
      if (!p || typeof p !== 'object') {
        problemas.push(di(`${donde}: no es un objeto`, `${donde}: it isn't an object`));
        return;
      }
      let titulo = texto(p.titulo, 300).trim();
      const sinTitulo = !titulo;
      if (sinTitulo) {
        titulo = di(`Pieza ${pi + 1}`, `Piece ${pi + 1}`);
        problemas.push(di(`${donde}: falta "titulo"`, `${donde}: "titulo" is missing`));
      }
      // Sin id propio, sale del título (no del grupo: si el grupo cambia de nombre, las marcas siguen valiendo).
      const base =
        typeof p.id === 'string' && ID_VALIDO.test(p.id) ? p.id : aId(sinTitulo ? `Pieza ${pi + 1}` : titulo); // la marca no se pierde al cambiar de idioma
      let id = base;
      for (let n = 2; usados.has(id); n++) id = `${base}-${n}`;
      usados.add(id);
      const pieza = { id, grupo: nombre, titulo, tipo: 'texto', texto: texto(p.texto, MAX_TEXTO) };
      if (typeof p.archivo === 'string' && p.archivo.trim()) {
        const tipo = TIPOS[path.extname(p.archivo).toLowerCase()];
        const ruta = rutaDentro(carpeta, p.archivo);
        if (!tipo)
          problemas.push(
            di(
              `${titulo}: no sé mostrar "${path.extname(p.archivo) || p.archivo}"`,
              `${titulo}: I can't show "${path.extname(p.archivo) || p.archivo}"`,
            ),
          );
        else if (!ruta)
          problemas.push(
            di(
              `${titulo}: el archivo "${p.archivo}" no existe dentro de la carpeta del lote`,
              `${titulo}: the file "${p.archivo}" isn't inside the batch folder`,
            ),
          );
        else if (tipo === 'texto') {
          if (fs.statSync(ruta).size > MAX_TEXTO)
            problemas.push(di(`${titulo}: "${p.archivo}" pasa de 1 MB`, `${titulo}: "${p.archivo}" is over 1 MB`));
          else pieza.texto = [pieza.texto, leerTexto(ruta)].filter(Boolean).join('\n\n');
        } else {
          pieza.tipo = tipo;
          pieza.archivo = p.archivo.replace(/\\/g, '/');
        }
      }
      for (const campo of ['contexto', 'antes', 'despues', 'origen']) {
        const v = texto(p[campo]);
        if (v.trim()) pieza[campo] = v;
      }
      if (Array.isArray(p.alertas)) {
        const alertas = p.alertas
          .map((a) => texto(a, 200).trim())
          .filter(Boolean)
          .slice(0, MAX_ALERTAS);
        if (alertas.length) pieza.alertas = alertas;
      }
      const pregunta = typeof p.pregunta === 'string' ? { texto: p.pregunta } : p.pregunta;
      if (pregunta && typeof pregunta === 'object' && texto(pregunta.texto).trim()) {
        const opciones = Array.isArray(pregunta.opciones)
          ? pregunta.opciones
              .map((o) => texto(o, 300).trim())
              .filter(Boolean)
              .slice(0, 12)
          : [];
        pieza.pregunta = { texto: texto(pregunta.texto, 2000).trim(), opciones };
      }
      piezas.push(pieza);
    });
    if (!piezas.length) problemas.push(di(`${nombre}: grupo sin piezas`, `${nombre}: group with no pieces`));
    const conPregunta = piezas.filter((p) => p.pregunta);
    grupos.push({
      nombre,
      piezas: [...conPregunta, ...piezas.filter((p) => !p.pregunta)],
      conPregunta: conPregunta.length > 0,
    });
  });
  const ordenados = [...grupos.filter((g) => g.conPregunta), ...grupos.filter((g) => !g.conPregunta)]
    .filter((g) => g.piezas.length)
    .map(({ nombre, piezas }) => ({ nombre, piezas }));
  return { titulo: texto(datos.titulo, 300).trim() || path.basename(carpeta), grupos: ordenados, problemas };
}

/** Lee y normaliza <carpeta>/lote.json. Lanza un error con mensaje claro si no se puede leer. */
export function leerLote(carpeta, opciones) {
  const ruta = path.join(carpeta, 'lote.json');
  if (!fs.existsSync(ruta)) throw new Error(di(`no hay lote.json en ${carpeta}`, `there's no lote.json in ${carpeta}`));
  let datos;
  try {
    datos = JSON.parse(leerTexto(ruta));
  } catch (e) {
    throw new Error(di(`lote.json no es JSON válido (${e.message})`, `lote.json isn't valid JSON (${e.message})`));
  }
  return normalizarLote(datos, carpeta, opciones);
}

export const todasLasPiezas = (lote) => lote.grupos.flatMap((g) => g.piezas);

/** Lee revision.json. Si está roto, lo aparta con otro nombre para no perderlo y empieza de cero. */
export function leerRevision(carpeta) {
  const ruta = path.join(carpeta, 'revision.json');
  if (!fs.existsSync(ruta)) return { nota_general: '', piezas: {} };
  try {
    const r = JSON.parse(leerTexto(ruta));
    return {
      nota_general: texto(r.nota_general),
      piezas: r.piezas && typeof r.piezas === 'object' ? r.piezas : {},
      guardado: texto(r.guardado, 40),
    };
  } catch {
    try {
      fs.renameSync(ruta, path.join(carpeta, `revision.rota-${Date.now()}.json`));
    } catch {
      /* se queda donde está */
    }
    return { nota_general: '', piezas: {} };
  }
}

/** Deja solo lo que vale: piezas que existen, marcas conocidas y textos con tope. */
export function limpiarRevision(entrada, lote) {
  const ids = new Set(todasLasPiezas(lote).map((p) => p.id));
  const piezas = {};
  const fuente = entrada && typeof entrada.piezas === 'object' && entrada.piezas ? entrada.piezas : {};
  for (const [id, valor] of Object.entries(fuente)) {
    if (!ids.has(id) || !valor || typeof valor !== 'object') continue;
    const estado = ESTADOS.includes(valor.estado) ? valor.estado : '';
    const nota = texto(valor.nota);
    const respuesta = texto(valor.respuesta, 2000);
    if (estado || nota.trim() || respuesta.trim()) piezas[id] = { estado, nota, respuesta };
  }
  return { nota_general: texto(entrada && entrada.nota_general), piezas };
}

function fechaLocal(d = new Date()) {
  const dos = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

const sangria = (t) => String(t).trim().replace(/\r/g, '').split('\n').join('\n    ');

/** revision.md: lo que el asistente lee para aplicar las marcas. Rehacer primero. */
export function resumenMd(lote, revision, { idioma = 'es', fecha = fechaLocal() } = {}) {
  const T = textos(idioma);
  const piezas = todasLasPiezas(lote);
  const marca = (p) => revision.piezas[p.id] || {};
  const cuenta = { aprobado: 0, ajustar: 0, rehacer: 0 };
  for (const p of piezas) if (cuenta[marca(p).estado] !== undefined) cuenta[marca(p).estado]++;
  const hechas = cuenta.aprobado + cuenta.ajustar + cuenta.rehacer;
  const lineas = [
    `# ${formatear(T.md_titulo, { titulo: lote.titulo })}`,
    '',
    formatear(T.md_resumen, { fecha, total: piezas.length, ...cuenta, pendientes: piezas.length - hechas }),
    '',
    T.md_como_leer,
    '',
  ];
  if (revision.nota_general.trim()) lineas.push(`## ${T.nota_general}`, '', revision.nota_general.trim(), '');
  const fila = (p) => {
    const m = marca(p);
    const salida = [`- **${p.grupo} · ${p.titulo}** (\`${p.id}\`)`];
    if (p.origen) salida.push(`  - ${T.md_origen}: ${p.origen}`);
    if (m.respuesta && m.respuesta.trim()) salida.push(`  - ${T.md_respuesta}: ${sangria(m.respuesta)}`);
    if (m.nota && m.nota.trim()) salida.push(`  - ${T.md_nota}: ${sangria(m.nota)}`);
    return salida.join('\n');
  };
  for (const estado of ['rehacer', 'ajustar', 'aprobado']) {
    const lista = piezas.filter((p) => marca(p).estado === estado);
    if (lista.length) lineas.push(`## ${T.estados[estado]} (${lista.length})`, '', ...lista.map(fila), '');
  }
  const sueltas = piezas.filter(
    (p) => !marca(p).estado && ((marca(p).nota || '').trim() || (marca(p).respuesta || '').trim()),
  );
  if (sueltas.length) lineas.push(`## ${T.md_sin_estado} (${sueltas.length})`, '', ...sueltas.map(fila), '');
  const pendientes = piezas.filter((p) => !marca(p).estado && !sueltas.includes(p));
  if (pendientes.length)
    lineas.push(
      `## ${T.md_pendientes} (${pendientes.length})`,
      '',
      ...pendientes.map((p) => `- ${p.grupo} · ${p.titulo} (\`${p.id}\`)`),
      '',
    );
  return lineas.join('\n');
}

function escribirSeguro(ruta, contenido) {
  const temporal = `${ruta}.${process.pid}.tmp`;
  fs.writeFileSync(temporal, contenido, 'utf8');
  try {
    fs.renameSync(temporal, ruta);
  } catch {
    fs.writeFileSync(ruta, contenido, 'utf8');
    fs.rmSync(temporal, { force: true });
  }
}

/** Une lo que llegó de la página (solo las piezas que cambiaron) con lo ya guardado, y escribe revision.json y revision.md. Devuelve lo guardado. */
export function guardarRevision(carpeta, lote, entrada, { idioma = 'es', ahora = new Date() } = {}) {
  const antes = leerRevision(carpeta);
  const limpia = limpiarRevision(
    { nota_general: entrada?.nota_general ?? antes?.nota_general, piezas: { ...antes?.piezas, ...entrada?.piezas } },
    lote,
  );
  const guardada = { version: 1, lote: lote.titulo, guardado: ahora.toISOString(), ...limpia };
  escribirSeguro(path.join(carpeta, 'revision.json'), `${JSON.stringify(guardada, null, 1)}\n`);
  escribirSeguro(path.join(carpeta, 'revision.md'), resumenMd(lote, limpia, { idioma, fecha: fechaLocal(ahora) }));
  return guardada;
}

/**
 * Lo que la persona escribió en Ajustar y Rehacer, en todos los lotes de revisiones/lotes/: [{ fecha, lote, pieza, nota }].
 * Son correcciones ya dichas: leerlas aquí no gasta tokens ni le pregunta dos veces lo mismo.
 */
export function notasDeRevision(raiz, desde = '') {
  const base = rutaDe(raiz, 'revisiones/lotes');
  if (!fs.existsSync(base)) return [];
  return fs
    .readdirSync(base)
    .filter((l) => l !== 'ejemplo' && fs.existsSync(path.join(base, l, 'revision.json')))
    .flatMap((lote) => {
      let r;
      try {
        r = JSON.parse(leerTexto(path.join(base, lote, 'revision.json')));
      } catch {
        return [];
      }
      const fecha = texto(r.guardado, 40).slice(0, 10);
      if (desde && fecha < desde) return [];
      return Object.entries(r.piezas || {})
        .filter(([, m]) => m && ['ajustar', 'rehacer'].includes(m.estado) && texto(m.nota).trim())
        .map(([pieza, m]) => ({ fecha, lote, pieza, nota: texto(m.nota).trim() }));
    });
}

/**
 * Parte un Markdown en piezas por encabezados. nivel 2 corta en "## "; nivel 3 corta en "## " y
 * en "### " (el título lleva delante el "## " que lo contiene). Lo que va antes del primer corte
 * sale como introducción si tiene algo más que el título "# ". No corta dentro de bloques de código.
 */
export function partirMarkdown(contenido, { nivel = 2, introduccion = di('Introducción', 'Introduction') } = {}) {
  const tope = Math.min(Math.max(Number(nivel) || 2, 2), 3);
  const lineas = String(contenido ?? '')
    .replace(/^﻿/, '')
    .replace(/\r/g, '')
    .split('\n');
  const partes = [];
  let actual = { titulo: introduccion, lineas: [], esIntro: true };
  let padre = '';
  let enCodigo = false;
  const cerrar = () => {
    const cuerpo = actual.lineas.filter((l, i) => !(i === 0 && /^#{1,6}\s/.test(l)));
    const util = actual.esIntro ? cuerpo.filter((l) => l.trim() && !/^#\s/.test(l)) : cuerpo.filter((l) => l.trim());
    if (util.length) partes.push({ titulo: actual.titulo, texto: actual.lineas.join('\n').trim() });
  };
  for (const linea of lineas) {
    if (/^(```|~~~)/.test(linea)) enCodigo = !enCodigo;
    const m = enCodigo ? null : /^(#{2,3})\s+(.+?)\s*#*\s*$/.exec(linea);
    if (m && m[1].length <= tope) {
      cerrar();
      const titulo = m[2].trim();
      if (m[1].length === 2) padre = titulo;
      actual = {
        titulo: m[1].length === 3 && padre ? `${padre} · ${titulo}` : titulo,
        lineas: [linea],
        esIntro: false,
      };
    } else {
      actual.lineas.push(linea);
    }
  }
  cerrar();
  return partes;
}

/** Primer título "# " de un Markdown, o null. */
export function tituloMd(contenido) {
  const m = /^#\s+(.+)$/m.exec(String(contenido ?? ''));
  return m ? m[1].trim() : null;
}

/** Reemplaza (o agrega al final) el grupo con ese nombre. Devuelve el lote crudo nuevo. */
export function ponerGrupo(crudo, nombre, piezas) {
  const lote = crudo && typeof crudo === 'object' ? { ...crudo } : {};
  const grupos = Array.isArray(lote.grupos) ? [...lote.grupos] : [];
  const i = grupos.findIndex((g) => g && g.nombre === nombre);
  if (i === -1) grupos.push({ nombre, piezas });
  else grupos[i] = { ...grupos[i], nombre, piezas };
  lote.grupos = grupos;
  return lote;
}
