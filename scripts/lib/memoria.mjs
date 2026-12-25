// Lo que Atajo sabe de la persona, en una sola lista: qué dice, dónde está escrito y cómo se cambia.
// La usan scripts/memoria.mjs (la consola y la página), scripts/chequeos.mjs y scripts/red.mjs (las neuronas de lo aprendido).
//
// No hay copia aparte: cada cosa es una viñeta de perfil/, un chequeo de perfil/chequeos.json, una skill mi-* o una
// nota que Claude Code guardó por su cuenta para esta carpeta. Cambiar algo aquí cambia ese archivo, y nada más.
// Los archivos se nombran por dentro ('perfil/manual.md'); lib/lugares.mjs sabe en qué carpeta están.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {
  jsonAMano,
  leerTexto,
  leerParaEscribir,
  plano,
  fechaHoy,
  enSeccion,
  enUnaLinea,
  revisarMonto,
  MARCA_PLANTILLA,
} from './comun.mjs';
import { DATOS, ponerDato } from './datos.mjs';
import { parecido, raices } from './iguales.mjs';
import { preguntarAGit } from './git.mjs';
import { cualquiera, di, enLosDos } from './idiomas.mjs';
import { rutaDe } from './lugares.mjs';
import { leerManual, MANUAL } from './manual.mjs';
import { comoLeHablo, conNombre, datosDe, quienEs } from './persona.mjs';

export { MANUAL };
export const PAUSA = 'perfil/en-pausa.md';
export const CHEQUEOS = 'perfil/chequeos.json';
export const SECCIONES = {
  hablarme: 'Cómo hablarme',
  nunca: 'Nunca sin preguntar',
  reglas: 'Reglas propias',
  instintos: 'Instintos promovidos',
};
export const MAX_REGLAS = 25; // con más, se cumplen menos: se avisa, no se bloquea
const MAX_TEXTO = 600;
const MAX_CONOCIDAS = 30;
const MAX_NOTA = 40_000; // una nota de Claude más larga se muestra cortada, así que no se deja editar: se perdería el resto

/** ¿Son la misma sección, aunque una esté en español y la otra en inglés? */
export const esLaMisma = (una, otra) =>
  enLosDos(otra).some((t) => plano(t) === plano(una)) || enLosDos(una).some((t) => plano(t) === plano(otra));
// De qué archivo sale cada grupo. En el manual depende de la sección; las que no están (prioridades, autonomía) las cambia /arranque.
const FUENTES = [
  [
    MANUAL,
    Object.fromEntries(
      [
        ['Quién es la persona', 'persona'],
        ['Cómo hablarme', 'hablar'],
        ['Nunca sin preguntar', 'reglas'],
        ['Reglas propias', 'reglas'],
        ['Instintos promovidos', 'reglas'],
      ].flatMap(([s, grupo]) => enLosDos(s).map((t) => [plano(t), grupo])),
    ),
  ],
  ['perfil/quien-soy.md', 'persona'],
  ['perfil/negocio.md', 'persona'],
  ['perfil/voz.md', 'hablar'],
  [DATOS, 'datos'],
  ['contactos.md', 'gente'],
];
export const GRUPOS = [
  'persona',
  'datos',
  'gente',
  'mensajes',
  'archivos',
  'reglas',
  'solas',
  'hablar',
  'skills',
  'claude',
  'pausa',
]; // «mensajes» y «archivos» los llena la página

const FECHA = /^\((\d{4}-\d{2}-\d{2})(?:,\s*(\d+)\s*(?:veces|times)|,\s*(?:hasta|until)\s+\d{4}-\d{2}-\d{2})?\)\s*/;
const ORIGEN = /\s*<!--\s*([\w./-]+\.md)\s*·\s*(.*?)\s*-->\s*$/;
const huella = (...partes) => createHash('sha1').update(partes.join('\n')).digest('hex').slice(0, 8);
const leer = (ruta) => {
  try {
    return leerTexto(ruta);
  } catch {
    return '';
  }
};
const conFecha = (texto, fecha, veces) => `(${fecha}${veces > 1 ? `, ${veces} ${di('veces', 'times')}` : ''}) ${texto}`;

/** Líneas de las plantillas que todavía no dicen nada: "(lo que la persona agregue)", "Nombre completo:", "Pendiente.", enlaces entre archivos. */
function esRelleno(texto) {
  const t = texto.trim();
  if (
    !t ||
    t.includes('{{') ||
    /^(?:Pendientes?|Pending)(?:$|\.|\s*\(|\s+(?:de|por) (?:definir|confirmar|llenar|preguntar)\b)/i.test(t) ||
    /^[^:]{1,90}:\s*(?:\([^)]*\)|pendiente|pending|_*)?\.?$/i.test(t)
  )
    return true;
  if (
    /^(?:Detalle en|Tu trabajo con|Details in)\b/.test(t) ||
    /^[^:]{1,90}:\s*(?:\[\[[^\]]+\]\]|(?:en |in )?`(?:[\w-]+\/)?(?:perfil\/manual|proyectos\/indice|profile\/manual|projects\/index)\.md`.*)$/.test(
      t,
    )
  )
    return true;
  if (!t.startsWith('(')) return false;
  let nivel = 0;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '(') nivel++;
    else if (t[i] === ')' && --nivel === 0) return /^\.?$/.test(t.slice(i + 1).trim());
  }
  return true;
}

/** Viñetas de un Markdown: [{ desde, hasta, seccion, texto }], con sus líneas [desde, hasta). Salta código, comentarios y frontmatter. */
export function leerVinetas(contenido) {
  const lineas = contenido.split(/\r?\n/);
  const lista = [];
  let seccion = '';
  let cerca = '';
  let comentario = false;
  let actual = null;
  let i = lineas[0] === '---' ? lineas.indexOf('---', 1) + 1 : 0;
  for (; i < lineas.length; i++) {
    const l = lineas[i];
    const codigo = /^\s*(```+|~~~+)/.exec(l);
    if (cerca || codigo) {
      if (!cerca) cerca = codigo[1];
      else if (codigo && codigo[1].startsWith(cerca)) cerca = '';
      actual = null;
    } else if (comentario || /^\s*<!--/.test(l)) {
      comentario = !l.includes('-->');
      actual = null;
    } else if (l.startsWith('#')) {
      const titulo = /^##\s+(.+?)\s*$/.exec(l);
      if (titulo) seccion = titulo[1];
      actual = null;
    } else if (/^[-*]\s+\S/.test(l)) {
      actual = { desde: i, hasta: i + 1, seccion, texto: l.replace(/^[-*]\s+/, '').trimEnd() };
      lista.push(actual);
    } else if (actual && /^\s+\S/.test(l)) {
      actual.hasta = i + 1;
      actual.texto += `\n${l.trim()}`;
    } else actual = null;
  }
  return lista;
}

// ---------- Lo que Claude Code guarda por su cuenta ----------

/** Carpeta donde Claude Code guarda su memoria de este proyecto, o '' si no hay. La nombra según la raíz del repositorio. */
export function carpetaDeClaude(raiz) {
  const base = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
  if (!fs.existsSync(base)) return '';
  const git = preguntarAGit(raiz, ['rev-parse', '--path-format=absolute', '--git-common-dir']) ?? '';
  const proyecto = /[\\/]\.git\s*$/.test(git) ? path.dirname(git.trim()) : raiz;
  const real = (ruta) => {
    try {
      return fs.realpathSync.native(ruta);
    } catch {
      return ruta;
    }
  };
  // Detrás de un enlace, o de un nombre corto de Windows (RUNNER~1), la misma carpeta tiene dos rutas.
  return (
    [proyecto, real(proyecto), raiz]
      .map((r) => path.join(base, path.resolve(r).replace(/[^a-zA-Z0-9]/g, '-'), 'memory'))
      .find((c) => fs.existsSync(c)) ?? ''
  );
}

const partirNota = (contenido) => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(contenido);
  const dato = (clave) => {
    const v = m && new RegExp(`^\\s*${clave}:\\s*(.+?)\\s*$`, 'm').exec(m[1])?.[1];
    if (!v) return '';
    if (v.startsWith('"')) {
      try {
        return JSON.parse(v);
      } catch {
        /* se deja como está */
      }
    }
    return v.replace(/^'(.*)'$/, '$1');
  };
  return { cabeza: m ? m[1] : null, cuerpo: (m ? m[2] : contenido).trim(), dato };
};
const enlaceA = (linea) => /\]\(([^)\s]+\.md)\)/.exec(linea)?.[1] || '';

function notasDeClaude(carpeta) {
  if (!carpeta) return [];
  const indice = path.join(carpeta, 'MEMORY.md');
  const vinetas = leerVinetas(leer(indice));
  const enIndice = new Map(vinetas.map((v) => [enlaceA(v.texto), v]));
  const notas = fs
    .readdirSync(carpeta)
    .filter((f) => f.endsWith('.md') && f !== 'MEMORY.md')
    .sort()
    .flatMap((f) => {
      let info;
      try {
        info = fs.statSync(path.join(carpeta, f));
      } catch {
        return [];
      } // un enlace que ya no lleva a nada
      if (!info.isFile()) return [];
      const contenido = leer(path.join(carpeta, f));
      const nota = partirNota(contenido);
      const larga = nota.cuerpo.length > MAX_NOTA;
      const linea = enIndice.get(f)?.texto || '';
      // "- [Título](nota.md): gancho". El gancho es lo que Claude lee en cada sesión; el resto, solo cuando lo busca.
      const [, titulo, gancho] = /^\[([^\]]+)\]\([^)]+\)[\s:–—-]*([\s\S]*)$/.exec(linea) || [];
      return [
        {
          id: huella('claude', f, contenido, linea),
          grupo: 'claude',
          archivo: path.join(carpeta, f),
          nota: f,
          titulo: titulo || nota.dato('name') || f.replace(/\.md$/, ''),
          texto: gancho || nota.dato('description') || enUnaLinea(nota.cuerpo.slice(0, 1000)).slice(0, 200),
          detalle: larga ? `${nota.cuerpo.slice(0, MAX_NOTA)}…` : nota.cuerpo,
          fecha: (nota.dato('modified') || info.mtime.toISOString()).slice(0, 10),
          veces: 1,
          puede: larga ? ['borrar'] : ['corregir', 'borrar'],
        },
      ];
    });
  const sueltas = vinetas
    .filter((v) => !enlaceA(v.texto))
    .map((v) => ({
      ...v,
      id: huella('claude', 'MEMORY.md', v.texto),
      grupo: 'claude',
      archivo: indice,
      veces: 1,
      puede: ['corregir', 'borrar'],
    }));
  return [...notas, ...sueltas];
}

// ---------- La lista ----------

function deArchivo(raiz, archivo, grupos) {
  const contenido = leer(rutaDe(raiz, archivo));
  if (!contenido || contenido.includes(MARCA_PLANTILLA)) return [];
  const actualizado = /^(?:actualizado|updated):\s*(\d{4}-\d{2}-\d{2})/m.exec(contenido)?.[1] || '';
  const vistas = new Map();
  return leerVinetas(contenido).flatMap((v) => {
    const grupo = typeof grupos === 'string' ? grupos : grupos[plano(v.seccion)];
    const [prefijo, fecha, veces] = FECHA.exec(v.texto) || [''];
    const texto = v.texto.slice(prefijo.length);
    if (!grupo || (fecha ? !texto.trim() : esRelleno(texto))) return []; // con fecha, la guardó Atajo: es de la persona
    const base = huella(archivo, v.seccion, v.texto);
    const repetida = (vistas.get(base) || 0) + 1;
    vistas.set(base, repetida);
    return [
      {
        ...v,
        id: repetida > 1 ? `${base}-${repetida}` : base,
        grupo,
        archivo,
        texto,
        fecha: fecha || actualizado,
        veces: Number(veces) || 1,
        puede: grupo === 'gente' ? ['corregir', 'borrar'] : ['corregir', 'pausar', 'borrar'],
      },
    ];
  });
}

/** Lo que quedó en pausa: no se carga en ninguna sesión y recuerda de dónde salió. */
function enPausa(raiz) {
  return deArchivo(raiz, PAUSA, 'pausa').map((c) => {
    const [marca, archivo, seccion] = ORIGEN.exec(c.texto) || [''];
    const vuelve = FUENTES.some(([f]) => f === archivo); // el origen se escribe a mano fácil: solo vale uno conocido
    return {
      ...c,
      texto: c.texto.slice(0, c.texto.length - marca.length),
      origen: vuelve ? { archivo, seccion } : { archivo: MANUAL, seccion: SECCIONES.reglas },
      puede: ['reactivar', 'borrar'],
    };
  });
}

export function leerChequeos(raiz) {
  const leido = jsonAMano(leer(rutaDe(raiz, CHEQUEOS)) || '{}');
  return Array.isArray(leido?.chequeos)
    ? leido.chequeos.filter((c) => c && typeof c.id === 'string' && typeof c.patron === 'string')
    : [];
}

/** Todo lo que Atajo sabe de la persona. Con claude: false no mira la memoria propia de Claude Code (es más rápido). */
export function leerMemoria(raiz, { claude = true } = {}) {
  const cosas = FUENTES.flatMap(([archivo, grupos]) => deArchivo(raiz, archivo, grupos));
  for (const c of leerChequeos(raiz)) {
    cosas.push({
      id: `solo-${c.id}`,
      grupo: c.activo === false ? 'pausa' : 'solas',
      archivo: CHEQUEOS,
      chequeo: c.id,
      texto: c.regla || c.id,
      fecha: c.desde || '',
      veces: 1,
      fallos: c.fallos || 0,
      sinRevisar: c.sin_revisar || '',
      puede: [c.activo === false ? 'reactivar' : 'pausar', 'borrar'],
    });
  }
  const skills = path.join(raiz, '.claude', 'skills');
  for (const d of fs.existsSync(skills)
    ? fs
        .readdirSync(skills)
        .filter((n) => n.startsWith('mi-'))
        .sort()
    : []) {
    const archivo = `.claude/skills/${d}/SKILL.md`;
    const contenido = leer(path.join(raiz, archivo));
    if (contenido)
      cosas.push({
        id: huella(archivo),
        grupo: 'skills',
        archivo,
        titulo: `/${d}`,
        texto: partirNota(contenido).dato('description'),
        fecha: '',
        veces: 1,
        puede: [],
      });
  }
  if (claude) cosas.push(...notasDeClaude(carpetaDeClaude(raiz)));
  cosas.push(...enPausa(raiz));
  return cosas.sort((a, b) => GRUPOS.indexOf(a.grupo) - GRUPOS.indexOf(b.grupo));
}

// ---------- Parecidos ----------

/** Las frases de la línea de antes que la nueva ya no trae: al reescribirla entera es fácil dejar una por fuera. */
export function sePerdio(antes, ahora) {
  const frases = antes.split(/(?<=[.;])\s+|\n+/).filter((f) => raices(f).size);
  const quedan = raices(ahora);
  return frases.length < 2 ? [] : frases.filter((f) => ![...raices(f)].some((r) => quedan.has(r)));
}

/** Las cosas que hablan de lo mismo, de más a menos parecida. */
export function buscarParecidas(cosas, texto, minimo = 0.34) {
  const buscadas = raices(texto);
  return cosas
    .map((c) => ({ ...c, puntaje: parecido(buscadas, `${c.titulo || ''} ${c.texto}`) }))
    .filter((c) => c.puntaje >= minimo)
    .sort((a, b) => b.puntaje - a.puntaje || (a.fecha < b.fecha ? 1 : -1));
}

// "Nunca pongas la palabra branding", "di «precio», nunca «tarifa»": de qué palabras habla una regla
const NOMBRA =
  /[«“"‘](\p{L}[\p{L}\p{N} .-]{2,29}?)[»”"’]|(?<!\p{L})(?:palabras?|words?)\s+(?:como\s+|like\s+)?(\p{L}{4,})/giu;
const NIEGA =
  /(?<!\p{L})(?:nunca|jam[aá]s|no|ni|sin|cero|evit\p{L}*|ning[uú]n[oa]?|never|not|avoid\p{L}*|without|don['’]?t)(?!\p{L})/iu;
/** Las que ya prohíben esa misma palabra, aunque estén escritas de otra forma: "Palabras que nunca uso: branding, sinergia". */
function yaLaNombran(cosas, regla) {
  const palabras = NIEGA.test(regla)
    ? [...regla.matchAll(NOMBRA)]
        .map((m) =>
          plano(m[1] ?? m[2])
            .trim()
            .replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        )
        .filter(Boolean)
    : [];
  const dice = palabras.length && new RegExp(`(?<![\\p{L}\\p{N}])(?:${palabras.join('|')})(?![\\p{L}\\p{N}])`, 'u');
  return dice
    ? cosas.filter(
        (c) =>
          !['persona', 'datos', 'gente', 'skills'].includes(c.grupo) &&
          NIEGA.test(c.texto) &&
          dice.test(plano(c.texto)),
      )
    : [];
}

/** Una sola cosa, por su id o por palabras que solo están en ella (si hay varias, manda la de esa sección). */
export function encontrar(cosas, cual, seccion = '') {
  const porId = cosas.find((c) => c.id === cual);
  if (porId) return porId;
  const dicen = cosas.filter(
    (c) => c.grupo !== 'skills' && plano(`${c.titulo || ''} ${c.texto}`).includes(plano(cual)),
  );
  const una = dicen.length > 1 && seccion ? dicen.filter((c) => c.seccion && esLaMisma(c.seccion, seccion)) : dicen;
  if (una.length === 1) return una[0];
  throw Object.assign(
    new Error(
      dicen.length
        ? di(`"${cual}" está en varias`, `"${cual}" is in more than one`)
        : di(
            `no encontré "${cual}". Búscala con otras palabras: node scripts/memoria.mjs buscar 'palabras'`,
            `"${cual}" isn't there. Look for it with other words: node scripts/memoria.mjs buscar 'words'`,
          ),
    ),
    { parecidas: dicen },
  );
}

// ---------- Cambios ----------

/** Escribe un grupo de archivos (null borra) y devuelve cómo estaban y cómo quedaron, para poder volver atrás. */
function escribir(cambios) {
  const antes = new Map([...cambios.keys()].map((r) => [r, fs.existsSync(r) ? leerParaEscribir(r) : null]));
  poner(cambios);
  return { antes, despues: cambios };
}
function poner(cambios) {
  for (const [ruta, contenido] of cambios) {
    if (contenido === null) {
      fs.rmSync(ruta, { force: true });
      continue;
    }
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, contenido, 'utf8');
  }
}

/** El archivo sin el cambio que lo llevó de `antes` a `escrito`, con lo que se escribió después. undefined si ya no se sabe dónde iba. */
function sinEseCambio(hay, antes, escrito) {
  if (hay === null || escrito === null) return undefined; // la nota que se borró volvió a aparecer, o el archivo ya no está
  if (hay.trimStart().startsWith('{')) return sinEseChequeo(hay, antes, escrito);
  const [ahora, viejas, nuevas] = [hay, antes ?? '', escrito].map((t) => t.split(/\r?\n/));
  let a = 0;
  while (a < viejas.length && a < nuevas.length && viejas[a] === nuevas[a]) a++;
  let z = 0;
  while (z < Math.min(viejas.length, nuevas.length) - a && viejas.at(-1 - z) === nuevas.at(-1 - z)) z++;
  const quitadas = viejas.slice(a, viejas.length - z);
  // Si el archivo no existía, lo que se puso son sus viñetas: el título se queda para lo que llegó después.
  const puestas = antes === null ? nuevas.filter((l) => /^[-*]\s/.test(l)) : nuevas.slice(a, nuevas.length - z);
  const donde = (lineas) => {
    const l = ahora.map((_, i) => i).filter((i) => lineas.every((x, k) => ahora[i + k] === x));
    return l.length === 1 ? l[0] : -1;
  };
  if (puestas.some((l) => l.trim())) {
    const i = donde(puestas);
    if (i === -1) return undefined;
    ahora.splice(i, puestas.length, ...quitadas);
    return ahora.join(finDe(hay));
  }
  // Solo se quitó algo: vuelve debajo de la línea que tenía encima. Si esa también cambió, al final de su sección o del archivo.
  const veces = (todas) => todas.filter((_, k) => quitadas.every((x, j) => todas[k + j] === x)).length;
  if (veces(ahora) > veces(nuevas)) return undefined; // ya volvió por otro camino
  const encima = viejas.slice(0, a).findLastIndex((l) => l.trim());
  let i = encima === -1 ? -1 : donde([viejas[encima]]);
  if (i === -1) {
    const titulo = viejas.slice(0, a).findLast((l) => l.startsWith('## '));
    const seccion = titulo ? ahora.indexOf(titulo) : -1;
    const sigue = ahora.findIndex((l, k) => k > seccion && l.startsWith('## '));
    i = (seccion === -1 || sigue === -1 ? ahora.length : sigue) - 1;
    while (i > 0 && !ahora[i].trim()) i--;
  } else for (let k = encima + 1; k < a && ahora[i + 1] === ''; k++) i++;
  ahora.splice(i + 1, 0, ...quitadas);
  return ahora.join(finDe(hay));
}
function sinEseChequeo(hay, antes, escrito) {
  try {
    const [ahora, viejos, nuevos] = [hay, antes ?? '{}', escrito].map((t) => JSON.parse(t).chequeos || []);
    const igual = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    const cambiados = viejos.filter(
      (c) =>
        !igual(
          c,
          nuevos.find((n) => n.id === c.id),
        ),
    );
    const quedan = ahora.filter(
      (c) =>
        !cambiados.some((v) => v.id === c.id) &&
        (viejos.some((v) => v.id === c.id) || !nuevos.some((n) => n.id === c.id)),
    );
    return `${JSON.stringify({ version: 1, chequeos: [...quedan, ...cambiados] }, null, 2)}\n`;
  } catch {
    return undefined;
  }
}

/**
 * Devuelve los archivos a como estaban. Si alguien escribió después en el mismo archivo, solo devuelve las líneas de ese
 * cambio y lo demás se queda. Lanza un error si no hubo nada que devolver.
 */
export function volverAtras({ antes, despues }) {
  const vuelven = new Map();
  for (const [ruta, escrito] of despues) {
    const hay = fs.existsSync(ruta) ? fs.readFileSync(ruta, 'utf8') : null;
    const queda = hay === escrito ? antes.get(ruta) : sinEseCambio(hay, antes.get(ruta), escrito);
    if (queda !== undefined) vuelven.set(ruta, queda);
  }
  if (!vuelven.size)
    throw Object.assign(
      new Error(di('ese archivo cambió después: no lo toqué', 'that file changed afterwards, so it was left alone')),
      { codigo: 409 },
    );
  poner(vuelven);
}

// Claude Code carga el archivo que siga a una @ suelta en el manual, también entre asteriscos o paréntesis.
// Entre comillas invertidas es solo texto. La de un correo va pegada a su nombre y se queda igual.
const sinCargas = (t) =>
  t
    .replace(/\\+(?=[`@])/g, '')
    .split(/(`[^`]+`)/)
    .map((p, i) =>
      i % 2 ? p : p.replace(/`/g, '').replace(/(^|[^\p{L}\p{N}.%+-])@(\S*[\p{L}\p{N}/]|\S+)/gu, '$1`@$2`'),
    )
    .join('');
const limpio = (texto) => {
  let t = enUnaLinea(texto ?? '');
  // Al quitar un pedazo puede quedar armado otro (<!<!----): se repite hasta que no cambie.
  for (let antes; antes !== t;) {
    antes = t;
    t = t
      .replace(/<!--|-->/g, '')
      .replace(/^(?:[-*#>]+\s+)+/, '')
      .trim();
  }
  t = sinCargas(t);
  if (!/[\p{L}\p{N}]/u.test(t))
    throw Object.assign(new Error(di('falta el texto', 'the text is missing')), { codigo: 400 });
  if (t.length > MAX_TEXTO)
    throw Object.assign(
      new Error(
        di(
          `muy largo: ${t.length} caracteres y caben ${MAX_TEXTO}. Lo largo va en una nota de mis-cosas/conocimiento/`,
          `too long: ${t.length} characters and ${MAX_TEXTO} fit. Long things go in a note in my-stuff/knowledge/`,
        ),
      ),
      { codigo: 400 },
    );
  return t;
};
const conFin = (contenido, eol) => (eol === '\r\n' ? contenido.replace(/\r?\n/g, '\r\n') : contenido);
const finDe = (contenido) => (contenido.includes('\r\n') ? '\r\n' : '\n');

/** El contenido con la viñeta cambiada por `nueva` (null la quita). */
function cambiarVineta(contenido, { desde, hasta }, nueva) {
  const eol = finDe(contenido);
  const lineas = contenido.split(/\r?\n/);
  lineas.splice(desde, hasta - desde, ...(nueva === null ? [] : [`- ${nueva}`]));
  return lineas.join(eol);
}

// Lo que traen las plantillas donde irá una regla. Es una lista corta a propósito: ante la duda, la línea se queda.
const EJEMPLO =
  /^[-*]\s+(?:\((?:correcciones|sin definir|pendiente|corrections|not set|pending)\b[^)]*\)|\{\{[^}]*\}\})\.?\s*$/i;

/** Agrega una viñeta al final de una sección (la crea si falta) y saca los ejemplos de la plantilla. */
function agregarVineta(contenido, seccion, texto) {
  const eol = finDe(contenido);
  if (!seccion) return `${contenido.trimEnd()}${eol}- ${texto}${eol}`; // un archivo sin secciones, como el de los datos
  return conFin(
    enSeccion(contenido.replace(/\r\n/g, '\n'), seccion, (cuerpo) => [
      ...cuerpo.filter((l) => !EJEMPLO.test(l)),
      `- ${texto}`,
    ]),
    eol,
  );
}

/**
 * Corrige, borra, pausa o reactiva una cosa. El id sale del texto: si el archivo cambió mientras tanto, no lo encuentra
 * y no toca nada. Devuelve { que, texto, archivo, antes, despues }.
 */
export function cambiar(raiz, id, accion, { texto, detalle } = {}) {
  const cosa = leerMemoria(raiz).find((c) => c.id === id);
  if (!cosa)
    throw Object.assign(
      new Error(
        di('eso ya cambió o no existe: vuelve a cargar la lista', 'that changed or is gone: load the list again'),
      ),
      { codigo: 409 },
    );
  if (!cosa.puede.includes(accion))
    throw Object.assign(new Error(di(`con esto no se puede ${accion}`, `this one can't do that (${accion})`)), {
      codigo: 400,
    });
  const cambios = new Map();

  if (cosa.chequeo) {
    const todos = leerChequeos(raiz);
    const quedan =
      accion === 'borrar'
        ? todos.filter((c) => c.id !== cosa.chequeo)
        : todos.map((c) => (c.id === cosa.chequeo ? { ...c, activo: accion === 'reactivar' } : c));
    cambios.set(rutaDe(raiz, CHEQUEOS), `${JSON.stringify({ version: 1, chequeos: quedan }, null, 2)}\n`);
  } else if (cosa.nota) {
    const indice = path.join(path.dirname(cosa.archivo), 'MEMORY.md');
    const contenido = leer(indice);
    const linea = leerVinetas(contenido).find((v) => enlaceA(v.texto) === cosa.nota);
    if (accion === 'borrar') {
      cambios.set(cosa.archivo, null);
      if (linea) cambios.set(indice, cambiarVineta(contenido, linea, null));
    } else {
      const resumen = limpio(texto);
      const nota = partirNota(leer(cosa.archivo));
      const cuerpo = String(detalle ?? nota.cuerpo).trim();
      const cabeza = nota.cabeza?.replace(/^description:.*$/m, () => `description: ${JSON.stringify(resumen)}`);
      cambios.set(cosa.archivo, `${cabeza === undefined ? '' : `---\n${cabeza}\n---\n\n`}${cuerpo}\n`);
      if (linea) cambios.set(indice, cambiarVineta(contenido, linea, `[${cosa.titulo}](${cosa.nota}): ${resumen}`));
    }
  } else {
    const ruta = path.isAbsolute(cosa.archivo) ? cosa.archivo : rutaDe(raiz, cosa.archivo);
    const contenido = leer(ruta);
    const [prefijo] = FECHA.exec(contenido.split(/\r?\n/)[cosa.desde].replace(/^[-*]\s+/, '')) || [''];
    if (accion === 'corregir') cambios.set(ruta, cambiarVineta(contenido, cosa, prefijo + limpio(texto)));
    else cambios.set(ruta, cambiarVineta(contenido, cosa, null));
    if (accion === 'pausar') {
      const pausa = rutaDe(raiz, PAUSA);
      const hoy =
        leer(pausa) ||
        di(
          '# En pausa\n\nReglas y datos que apagaste desde `/memoria`. Atajo no los lee ni los usa. Se prenden de nuevo en la misma página.\n',
          "# Paused\n\nRules and facts you turned off from `/about-me`. Atajo doesn't read or use them. Turn them back on from the same page.\n",
        );
      cambios.set(
        pausa,
        `${hoy.trimEnd()}\n${hoy.trimEnd().split('\n').at(-1).startsWith('- ') ? '' : '\n'}- ${prefijo}${enUnaLinea(cosa.texto)} <!-- ${cosa.archivo} · ${cosa.seccion} -->\n`,
      );
    }
    if (accion === 'reactivar') {
      const destino = rutaDe(raiz, cosa.origen.archivo);
      cambios.set(destino, agregarVineta(leer(destino), cosa.origen.seccion, prefijo + cosa.texto));
    }
  }
  manualAlDia(raiz, cambios);
  return {
    que: cosa.titulo ? `${cosa.titulo}: ${cosa.texto}` : cosa.texto,
    texto: cosa.texto,
    archivo: cosa.archivo,
    ...escribir(cambios),
  };
}

/** El manual, que es lo que se lee en cada sesión, dice quién es con lo de su perfil: si eso cambia, cambia con él. */
function manualAlDia(raiz, cambios) {
  const perfil = rutaDe(raiz, 'perfil/quien-soy.md');
  if (!cambios.has(perfil)) return;
  const manual = rutaDe(raiz, MANUAL);
  const dice = cambios.get(manual) ?? leer(manual);
  const [antes, ahora] = [leer(perfil), cambios.get(perfil)].map(datosDe);
  const linea = leerVinetas(dice).find((v) => v.texto === quienEs(antes));
  if (!linea) return; // la escribió a su manera
  const nuevo = cambiarVineta(dice, linea, quienEs(ahora));
  cambios.set(manual, antes.nombre === ahora.nombre ? nuevo : conNombre(nuevo, ahora.nombre || ahora.como));
}

/** Agrega palabras técnicas que la persona ya conoce, para no explicárselas más. Devuelve { linea, nuevas, antes, despues }. */
export function agregarConocidas(raiz, palabras) {
  const ruta = rutaDe(raiz, MANUAL);
  const contenido = leerManual(raiz);
  const enLista = (t) =>
    (t.match(/(?:\([^)]*\)|[^,])+/g) ?? []).map((p) => enUnaLinea(p).replace(/\.$/, '')).filter(Boolean); // la coma de excel (tablas, gráficos) no separa
  const vieja = leerVinetas(contenido).find((v) => new RegExp(`^${cualquiera('Ya sabe qué es')}:`, 'i').test(v.texto));
  const tenia = vieja ? enLista(vieja.texto.replace(/^[^:]*:/, '')).filter((p) => !/^\([^)]*\)$/.test(p)) : []; // la plantilla trae "(palabras técnicas; hasta 30)"
  const nuevas = enLista(limpio(palabras).replace(/\([^)]*\)/g, ''))
    .map(limpio)
    .filter((p, i, l) => !tenia.concat(l.slice(0, i)).some((x) => plano(x.replace(/\s*\([^)]*\)/g, '')) === plano(p)));
  const linea = `${/^[^:]+/.exec(vieja?.texto ?? di('Ya sabe qué es', 'Already knows'))[0]}: ${[...tenia, ...nuevas].slice(-MAX_CONOCIDAS).join(', ')}.`;
  return {
    linea,
    nuevas,
    ...escribir(
      new Map([
        [ruta, vieja ? cambiarVineta(contenido, vieja, linea) : agregarVineta(contenido, SECCIONES.hablarme, linea)],
      ]),
    ),
  };
}

/**
 * Guarda una regla de la persona en el manual, que es lo que se lee en cada sesión.
 * Si ya hay algo parecido no la repite: lanza un error con `parecidas`, y se afina con `refina` (el id, o palabras de esa
 * línea) o se insiste con `igual`. Lo que se afina se queda donde estaba, salvo que `en` diga otro lugar.
 * Con `en: 'datos'` no es una regla: es algo que hoy es así (lib/datos.mjs), y vale `hasta`.
 * Devuelve { linea, seccion, veces, reglas, antes, despues } y, según el caso, enSuArchivo, sigue (la de antes no se tocó), estabaEnPausa, decia
 * (el dato que reemplazó) o casi (los que hablan casi de lo mismo y siguen ahí).
 */
export function guardar(raiz, texto, { en = '', refina = '', igual = false, hoy = fechaHoy(), hasta = '' } = {}) {
  if (en === 'datos') {
    const ruta = rutaDe(raiz, DATOS);
    revisarMonto(texto ?? '');
    const r = ponerDato(leer(ruta), sinCargas(texto ?? ''), {
      hasta,
      refina:
        refina &&
        encontrar(
          leerMemoria(raiz).filter((c) => c.grupo === 'datos'),
          refina,
        ).texto,
      idioma: comoLeHablo(raiz),
    });
    const escrito = escribir(new Map([[ruta, r.contenido]]));
    const casi = leerMemoria(raiz, { claude: false }).filter((c) => c.grupo === 'datos' && r.casi.includes(c.texto));
    return {
      linea: r.texto,
      decia: r.antes,
      casi,
      hasta: r.hasta,
      seccion: '',
      enSuArchivo: DATOS,
      veces: 1,
      perdido: [],
      ...escrito,
    };
  }
  const regla = limpio(texto);
  revisarMonto(regla);
  if (en && !SECCIONES[en])
    throw new Error(
      di(
        `no conozco el lugar "${en}". Hay: ${Object.keys(SECCIONES).join(', ')}, datos`,
        `there is no "${en}". There's: ${Object.keys(SECCIONES).join(', ')}, datos`,
      ),
    );
  const ruta = rutaDe(raiz, MANUAL);
  const contenido = leerManual(raiz);
  const cosas = leerMemoria(raiz);
  // Cómo quedó: el id de la línea nueva y cuántas reglas van.
  const quedo = () => {
    const l = leerMemoria(raiz, { claude: false });
    return {
      id: l.find((c) => c.texto === regla && c.grupo !== 'pausa')?.id,
      reglas: l.filter((c) => c.grupo === 'reglas').length,
    };
  };
  const vieja = refina ? encontrar(cosas, refina, SECCIONES[en]) : null;
  const perdido = vieja ? sePerdio(vieja.texto, regla) : [];
  if (vieja?.chequeo)
    throw new Error(
      di(
        'eso es un chequeo: bórralo y agrega el nuevo con node scripts/chequeos.mjs agregar',
        'that one is a check: remove it and add the new one with node scripts/chequeos.mjs agregar',
      ),
    );
  if (vieja?.grupo === 'skills')
    throw new Error(di(`eso es una skill: cambia ${vieja.archivo}`, `that one is a skill: change ${vieja.archivo}`));
  if (!refina && !igual) {
    const esSuNombre = (c) => c.grupo === 'persona' && esLaMisma(c.seccion ?? '', 'Nombre y cómo quiero que me llamen'); // «firma siempre Anselmo Berdejo» no repite «Nombre completo: Anselmo Berdejo»
    const todas = [
      ...yaLaNombran(cosas, regla),
      ...buscarParecidas(
        cosas.filter((c) => !['gente', 'skills'].includes(c.grupo) && !esSuNombre(c)),
        regla,
        0.6,
      ),
    ];
    const parecidas = todas.filter((c, i) => todas.findIndex((x) => x.id === c.id) === i).slice(0, 4);
    if (parecidas.length)
      throw Object.assign(new Error(di('ya hay algo parecido', 'there is something similar already')), { parecidas });
  }
  // Un dato del perfil (quién es, su voz) se corrige en su archivo y no lleva cuenta: no es una regla.
  if (
    vieja &&
    !en &&
    FUENTES.some(([f]) => f === vieja.archivo) &&
    (vieja.archivo !== MANUAL || vieja.grupo === 'persona')
  ) {
    const hecho = cambiar(raiz, vieja.id, 'corregir', { texto: regla });
    return {
      ...hecho,
      linea: regla,
      seccion: vieja.seccion,
      veces: 1,
      enSuArchivo: vieja.archivo,
      perdido,
      ...quedo(),
    };
  }
  const pausada = vieja?.grupo === 'pausa';
  const hogar = pausada ? vieja.origen : vieja;
  const seccion = SECCIONES[en] || (hogar?.archivo === MANUAL ? hogar.seccion : SECCIONES.reglas);
  const veces = vieja ? vieja.veces + 1 : 1;
  const linea = conFecha(regla, hoy, veces);
  const enSuSitio = vieja?.archivo === MANUAL && vieja.grupo !== 'persona';
  const cambios = new Map([
    [
      ruta,
      enSuSitio && esLaMisma(vieja.seccion, seccion)
        ? cambiarVineta(contenido, vieja, linea)
        : agregarVineta(enSuSitio ? cambiarVineta(contenido, vieja, null) : contenido, seccion, linea),
    ],
  ]);
  if (pausada) cambios.set(rutaDe(raiz, PAUSA), cambiarVineta(leer(rutaDe(raiz, PAUSA)), vieja, null));
  const hecho = escribir(cambios);
  // Lo que estaba en otro archivo sigue ahí: borrarlo pide su propio sí.
  return {
    linea,
    seccion,
    veces,
    perdido,
    ...quedo(),
    estabaEnPausa: pausada,
    sigue: vieja && !enSuSitio && !pausada ? { id: vieja.id, archivo: vieja.archivo } : null,
    ...hecho,
  };
}
