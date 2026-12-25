// «Tus archivos» en la página: lo último que tocó y, al escribir, en qué archivo está eso y qué dice.
//
// Lo busca buscar.mjs en este computador: contesta al instante, no gasta y a Claude no le llega nada. La página no recibe ni manda
// rutas: cada archivo va con un id de una lista que se arma aquí cada vez, así que no puede pedir otro.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { buscarEnTodo, deFabrica, losArchivos } from './buscar.mjs';
import { leerTexto, rutaRelativa } from './comun.mjs';
import { comoTexto, leerDocumento } from './documento.mjs';
import { esHablado, tituloDelMes } from './hablado.mjs';
import { di } from './idiomas.mjs';
import { esTabla } from './leer-doc.mjs';
import { lugar, porDentro, rutaDe } from './lugares.mjs';
import { region } from './region.mjs';

const CUANTOS = 12;
const ULTIMOS = 8;
const RATOS = 80; // de lo que hablaron en un mes, lo último
const TIPOS = {
  '.docx': 'Word',
  '.docm': 'Word',
  '.doc': 'Word',
  '.odt': 'Word',
  '.rtf': 'Word',
  '.xlsx': 'Excel',
  '.xlsm': 'Excel',
  '.xls': 'Excel',
  '.ods': 'Excel',
  '.csv': 'Excel',
  '.tsv': 'Excel',
  '.pptx': 'PPT',
  '.ppt': 'PPT',
  '.odp': 'PPT',
  '.eml': 'Correo',
  '.msg': 'Correo',
  '.xml': 'XML',
  '.pdf': 'PDF',
  '.html': 'WEB',
  '.htm': 'WEB',
  '.png': 'Foto',
  '.jpg': 'Foto',
  '.jpeg': 'Foto',
  '.webp': 'Foto',
  '.zip': 'ZIP',
  '.txt': 'Texto',
};
const id = (rel) => crypto.createHash('sha1').update(`archivo|${rel}`).digest('hex').slice(0, 12);
const fallo = (codigo, mensaje) => Object.assign(new Error(mensaje), { codigo });
const enFecha = (dia) =>
  new Date(`${dia}T12:00`).toLocaleDateString(region(), { weekday: 'long', day: 'numeric', month: 'long' });
/** Las cuentas que lleva Atajo para no perder el hilo: a ella no le dicen nada que no esté en otra parte. */
const DE_ATAJO = /^(?:bitacora\/(?:ahora|aprobaciones)|perfil\/marco|proyectos\/ind(?:ice|ex))\.md$/;

const LO_HIZO_SOLO = /^bitacora\/solo\/([^/]+)\/(\d{4}-\d{2}-\d{2})[^/]*\.md$/;

/** Un renglón de una nota como se lee, sin las marcas con que está escrito. */
const limpio = (l) =>
  l
    .replace(/^\|(.*)\|$/, (_, x) =>
      x
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean)
        .join(' · '),
    )
    .replace(/^(?:#+|[-*>]|\d+\.)\s+(?:\[[ x]\]\s+)?/i, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/\s\(\d{4}-\d{2}-\d{2}\)$/, '');

/** De qué parte de lo suyo es, dicho para ella. */
const casaDe = (rel) =>
  ({
    'bitacora/borradores.md': di('Mensajes', 'Messages'),
    'bitacora/pendientes.md': '',
    ...(esHablado(porDentro(rel)) || LO_HIZO_SOLO.test(porDentro(rel)) ? { [porDentro(rel)]: '' } : {}),
  })[porDentro(rel)] ??
  CASAS()[porDentro(rel).split('/')[0]] ??
  '';
const CASAS = () => ({
  bandeja: di('Bandeja', 'Inbox'),
  entregas: di('Terminado', 'Finished'),
  clientes: di('Clientes', 'Clients'),
  proyectos: di('Proyectos', 'Projects'),
  conocimiento: di('Notas', 'Notes'),
  estudio: di('Estudio', 'Study'),
  mensajes: di('Mensajes', 'Messages'),
  perfil: di('Perfil', 'Profile'),
  bitacora: di('Diario', 'Diary'),
  decisiones: di('Decisiones', 'Decisions'),
  entrevistas: di('Entrevistas', 'Interviews'),
  archivo: di('Archivado', 'Archived'),
});

const terminados = (raiz) => {
  try {
    return Object.values(JSON.parse(leerTexto(path.join(raiz, '.atajo', 'entregas.json'))));
  } catch {
    return [];
  }
};

/** Cómo se llama para ella: el título de lo que escribió Atajo, y el nombre que ella le puso a lo demás. */
function nombreDe(raiz, rel, hechos) {
  const [base, ext] = [path.basename(rel), path.extname(rel).toLowerCase()];
  const sinExt = base.slice(0, base.length - ext.length);
  const dia = /^(\d{4}-\d{2}-\d{2})\.md$/.exec(base)?.[1];
  const solo = LO_HIZO_SOLO.exec(porDentro(rel));
  if (solo) return `${solo[1]}, ${enFecha(solo[2]).replace(',', '')}`;
  if (dia) return di(`Diario del ${enFecha(dia).replace(',', '')}`, `Diary, ${enFecha(dia)}`);
  if (esHablado(porDentro(rel))) return tituloDelMes(rel);
  const hecho = hechos.find((x) => x.base === sinExt)?.titulo;
  if (hecho || ext !== '.md') return hecho || base;
  let titulo = '';
  try {
    titulo = leerDocumento(leerTexto(path.join(raiz, rel))).titulo;
  } catch {
    /* se queda con el nombre del archivo */
  }
  return titulo || `${sinExt[0].toUpperCase()}${sinExt.slice(1).replace(/-/g, ' ')}`;
}

function paraVer(raiz, hechos, { rel, cuando, en = [], cuantos = 0 }) {
  const ext = path.extname(rel).toLowerCase();
  const charla = esHablado(porDentro(rel));
  return {
    id: id(rel),
    nombre: nombreDe(raiz, rel, hechos),
    tipo: charla
      ? di('Charla', 'Chat')
      : di(TIPOS[ext] ?? 'Nota', { Foto: 'Photo', Texto: 'Text', Correo: 'Email' }[TIPOS[ext]] ?? TIPOS[ext] ?? 'Note'),
    casa: casaDe(rel),
    cuando,
    aqui: ext === '.md',
    en: en
      .map(({ donde, texto, marcas }) => ({
        donde: charla || esTabla(rel) ? donde : '',
        texto: ext === '.md' ? limpio(texto) : texto,
        marcas,
      }))
      .filter((x) => x.texto),
    mas: Math.max(0, cuantos - en.length),
  };
}

/** { hallados, mas, como: '' | 'parecido' | 'algunas' | 'nada', mirados, cerrados }. Sin nada que buscar, lo último que tocó. */
export function verArchivos(raiz, dicho = '') {
  const hechos = terminados(raiz);
  const pide = String(dicho).slice(0, 120).trim();
  if (!pide) {
    const suyos = losArchivos(raiz).filter(
      ({ rel }) =>
        /^(?:bandeja|entregas|clientes|proyectos|mensajes)\//.test(porDentro(rel)) && !DE_ATAJO.test(porDentro(rel)),
    );
    const conDocumento = new Set(hechos.map((x) => x.de).filter(Boolean)); // el borrador de algo terminado: basta con el documento
    return {
      hallados: suyos
        .filter((x) => !conDocumento.has(x.rel))
        .slice(0, ULTIMOS)
        .map((x) => paraVer(raiz, hechos, x)),
      mas: 0,
      como: '',
      mirados: suyos.length,
      cerrados: [],
    };
  }
  const { hallados, parecido, aMedias, mirados, cerrados = [] } = buscarEnTodo(raiz, pide, { escribiendo: true });
  // Si lo encontró en el borrador, lo que ella busca es el documento
  const documento = new Map(
    hechos
      .filter((x) => x.de)
      .map((x) => [
        x.de,
        Object.keys(x.archivos ?? {}).find((n) => fs.existsSync(path.join(rutaDe(raiz, 'entregas'), n))),
      ])
      .filter(([, n]) => n),
  );
  const vistos = new Map();
  for (const x of hallados.filter((y) => !DE_ATAJO.test(porDentro(y.rel)))) {
    const rel = documento.has(x.rel) ? `${lugar(raiz, 'entregas')}/${documento.get(x.rel)}` : x.rel;
    const ya = vistos.get(rel);
    if (!ya) vistos.set(rel, { ...x, rel });
    else if (!ya.en.length) Object.assign(ya, { en: x.en, cuantos: x.cuantos });
  }
  const todos = [...vistos.values()];
  return {
    hallados: todos.slice(0, CUANTOS).map((x) => paraVer(raiz, hechos, x)),
    mas: Math.max(0, todos.length - CUANTOS),
    como: !todos.length ? 'nada' : parecido ? 'parecido' : aMedias ? 'algunas' : '',
    mirados,
    cerrados,
  };
}

/** La ruta de uno que salió en la lista. Solo de esos. */
export function unHallado(raiz, cual) {
  const x = losArchivos(raiz).find(({ rel }) => id(rel) === cual);
  if (!x) throw fallo(409, 'cambio');
  return x.ruta;
}

/** Un mes de lo que hablaron, para leerlo: lo último primero, cada respuesta en su párrafo. */
function loHablado(texto) {
  const [cabeza, ...dias] = texto.split(/^(?=## )/m).map((d) => d.split(/\n(?=\*\*\d{2}:\d{2} · )/));
  let quedan = RATOS;
  return [[cabeza[0].split('\n')[0], ''], ...dias.reverse()]
    .map(([dia, ...ratos]) => {
      const van = quedan > 0 ? ratos.slice(-quedan) : [];
      quedan -= van.length;
      return van.length ? [dia.trim(), ...van.map((x) => x.trim().replace('\n', '\n\n'))].join('\n\n') : '';
    })
    .filter(Boolean)
    .join('\n\n');
}

/** Una nota, para leerla en la página: en muchos computadores no hay con qué abrir un .md. */
export const leerNota = (raiz, cual) => comoNota(raiz, unHallado(raiz, cual));
export function comoNota(raiz, ruta) {
  if (path.extname(ruta).toLowerCase() !== '.md')
    throw fallo(400, di('ese se abre con su programa', 'that one opens in its own program'));
  const rel = rutaRelativa(raiz, ruta);
  const sobra = deFabrica(rel);
  const suyo = esHablado(porDentro(rel))
    ? loHablado(leerTexto(ruta))
    : leerTexto(ruta)
        .split(/\r?\n/)
        .filter((l) => /^#/.test(l) || !sobra.has(l.trim()))
        .join('\n');
  const { bloques } = leerDocumento(suyo);
  // Sin el título, que ya va arriba, y sin los que quedaron vacíos
  const cuerpo = (bloques[0]?.t === 'titulo' ? bloques.slice(1) : bloques).filter(
    (b, k, l) => b.t !== 'titulo' || (l[k + 1] && (l[k + 1].t !== 'titulo' || l[k + 1].nivel > b.nivel)),
  );
  return {
    nombre: nombreDe(raiz, rel, terminados(raiz)),
    bloques: cuerpo,
    texto: comoTexto(cuerpo, { deWhatsapp: true }),
  };
}
