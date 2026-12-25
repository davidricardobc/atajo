// Lo que la persona está estudiando: las preguntas que salieron de su material y cómo le ha ido con cada una.
//
//   mis-cosas/estudio/<materia>/preguntas.md   se lee y se corrige a mano: lo que ella cambie ahí es lo que vale
//   mis-cosas/estudio/<materia>/avance.json    las cajas y las fechas (lib/repaso.mjs), por el número de la pregunta
//
// Ninguna pregunta entra sin un renglón de su material, y ese renglón se busca en el archivo antes de guardarla (lib/fuente.mjs).
// Aquí no se llama a Claude: practicar sirve sin internet y no gasta.

import fs from 'node:fs';
import path from 'node:path';
import { deAUno, enUnaLinea, escribirSiCambio, fechaHoy, leerParaEscribir, leerTexto, plano } from './comun.mjs';
import { deIso } from './fechas.mjs';
import { cifrasDeMas, comoRuta, comoSitio, dondeEsta, lectorDeFuentes, partirFuente } from './fuente.mjs';
import { di, enLista } from './idiomas.mjs';
import { rutaDe } from './lugares.mjs';
import { paraNombre } from './nombres.mjs';
import { region } from './region.mjs';
import { COMO, deMas, faltan, firme, loDeHoy, minutos, sumarDias, trasContestar } from './repaso.mjs';

const base = (raiz) => rutaDe(raiz, 'estudio');
const [PREGUNTAS, AVANCE] = [
  ['preguntas.md', 'questions.md'],
  ['avance.json', 'progress.json'],
];
const elDe = (carpeta, nombres) =>
  path.join(carpeta, nombres.find((n) => fs.existsSync(path.join(carpeta, n))) ?? di(...nombres));
export const enFecha = (dia, conSemana = true) =>
  deIso(dia)
    .toLocaleDateString(region(), { ...(conSemana && { weekday: 'long' }), day: 'numeric', month: 'long' })
    .replace(/,(?= \d+ de )/, '');

// ---------- El archivo de preguntas ----------

const TITULO = /^##\s+(?:(\d{1,4})\.\s+)?(\S.*)$/;
const CAMPO = /^(de|from|tema|topic)\s*:\s*(.*)$/i;
const FECHA = /^(\p{L}[\p{L} ]{1,24}?)\s*:\s*(\d{4}-\d{2}-\d{2})\s*$/u;
/** Un renglón que empieza como una marca del archivo va con \ adelante, para que siga siendo parte de la respuesta. */
const guardado = (l) => (/^(?:[#>\\]|(?:de|from|tema|topic)\s*:)/i.test(l) ? `\\${l}` : l);

/** Una pregunta escrita: { n, pregunta, respuesta, cita, fuente, tema }. Lo que falte va vacío. */
export function leerBloque(crudo) {
  const [primera, ...l] = crudo.replace(/\r\n?/g, '\n').split('\n');
  const [, n, pregunta] = TITULO.exec(primera);
  const campos = {};
  const sinVacias = () => {
    while (l.length && !l.at(-1).trim()) l.pop();
  };
  for (sinVacias(); l.length; sinVacias()) {
    const [, que, vale] = CAMPO.exec(l.at(-1)) ?? [];
    const cual = que && (/^(?:de|from)$/i.test(que) ? 'fuente' : 'tema');
    if (!cual || cual in campos) break;
    campos[cual] = vale.trim();
    l.pop();
  }
  const cita = [];
  while (l.length && /^\s*>/.test(l.at(-1))) cita.unshift(l.pop().replace(/^\s*>\s?/, ''));
  return {
    n: Number(n) || 0,
    pregunta: pregunta.trim(),
    respuesta: l
      .map((x) => x.replace(/^\\(?=\S)/, ''))
      .join('\n')
      .trim(),
    cita: cita.join('\n').trim(),
    fuente: '',
    tema: '',
    ...campos,
  };
}
const enBloque = ({ n, pregunta, respuesta, cita, fuente, tema }) =>
  [
    `## ${n}. ${enUnaLinea(pregunta).replace(/^#+\s*/, '')}`,
    ...respuesta
      .trim()
      .split('\n')
      .map((l) => guardado(l.trimEnd())),
    ...(cita ? cita.split('\n').map((l) => `> ${l}`) : []),
    ...(fuente ? [`${di('de', 'from')}: ${fuente}`] : []),
    ...(tema ? [`${di('tema', 'topic')}: ${tema}`] : []),
  ].join('\n');

/** El texto partido en lo de arriba y los bloques. Un «## » dentro de una respuesta ya va con \ adelante. */
function partir(texto) {
  const [cabeza, ...bloques] = texto.replace(/\r\n?/g, '\n').split(/^(?=##\s+\S)/m);
  return /^##\s/.test(cabeza) ? { cabeza: '', bloques: [cabeza, ...bloques] } : { cabeza, bloques };
}
const unir = (cabeza, bloques) =>
  `${[cabeza.trimEnd(), ...bloques.map((b) => b.trim())].filter(Boolean).join('\n\n')}\n`;

function leerAvance(carpeta) {
  try {
    const x = JSON.parse(leerTexto(elDe(carpeta, AVANCE)));
    return x && typeof x.preguntas === 'object' ? x : { preguntas: {} };
  } catch {
    return { preguntas: {} };
  }
}
const guardarAvance = (m) => escribirSiCambio(elDe(m.carpeta, AVANCE), `${JSON.stringify(m.avance, null, 1)}\n`);

/**
 * Una materia: { id, nombre, carpeta, examen, llama, preguntas: [{ n, pregunta, respuesta, cita, fuente, tema, e }], avance, cabeza, bloques }.
 * Las que ella escribió a mano sin número reciben el que sigue, y queda anotado: el avance va por número.
 */
function abrirMateria(raiz, id) {
  const carpeta = path.join(base(raiz), id);
  const ruta = elDe(carpeta, PREGUNTAS);
  const { cabeza, bloques } = partir(leerTexto(ruta));
  const avance = leerAvance(carpeta);
  const usados = new Set();
  let mayor = Math.max(0, ...Object.keys(avance.preguntas).map(Number), ...bloques.map((b) => leerBloque(b).n));
  const preguntas = bloques.map((b, k) => {
    const p = leerBloque(b);
    if (!p.n || usados.has(p.n)) {
      p.n = mayor += 1;
      bloques[k] = b.replace(TITULO.exec(b.split('\n')[0])[0], `## ${p.n}. ${p.pregunta}`);
    }
    usados.add(p.n);
    return { ...p, e: avance.preguntas[p.n] };
  });
  const fecha = cabeza
    .split('\n')
    .map((l) => FECHA.exec(l))
    .find((x) => x && deIso(x[2]));
  const m = {
    id,
    nombre: /^#\s+(\S.*)$/m.exec(cabeza)?.[1].trim() || id,
    carpeta,
    ruta,
    cabeza,
    bloques,
    preguntas,
    avance,
    mayor,
    examen: fecha?.[2] ?? '',
    llama: fecha?.[1].toLowerCase() ?? di('examen', 'exam'),
  };
  if (unir(cabeza, bloques) !== unir(...Object.values(partir(leerTexto(ruta)))))
    try {
      leerParaEscribir(ruta);
      escribirSiCambio(ruta, unir(cabeza, bloques));
    } catch {
      /* se ve igual; queda anotado cuando se pueda escribir */
    }
  return m;
}
const escribir = (m) => {
  if (fs.existsSync(m.ruta)) leerParaEscribir(m.ruta);
  escribirSiCambio(m.ruta, unir(m.cabeza, m.bloques));
};

/** Todas, la del examen más cercano primero. Una que no se deja leer no tumba a las demás. */
export function lasMaterias(raiz) {
  let l = [];
  try {
    l = fs
      .readdirSync(base(raiz), { withFileTypes: true })
      .filter((e) => e.isDirectory() && PREGUNTAS.some((n) => fs.existsSync(path.join(base(raiz), e.name, n))));
  } catch {
    /* todavía ninguna */
  }
  return l
    .flatMap((e) => {
      try {
        return [abrirMateria(raiz, e.name)];
      } catch {
        return [];
      }
    })
    .sort((a, b) => (a.examen || '9').localeCompare(b.examen || '9') || a.nombre.localeCompare(b.nombre));
}

/** La que ella nombra: completa, a medias o sin tildes. Con una sola, no hace falta decir cuál. */
export function laMateria(raiz, dicha) {
  const todas = lasMaterias(raiz);
  if (!todas.length) throw new Error(di('todavía no hay ninguna materia guardada', "there's no subject saved yet"));
  if (!dicha && todas.length === 1) return todas[0];
  const q = plano(dicha ?? '');
  const son = q
    ? ([
        (m) => m.id === dicha || plano(m.nombre) === q,
        (m) => plano(m.nombre).startsWith(q),
        (m) => plano(m.nombre).includes(q),
      ]
        .map((f) => todas.filter(f))
        .find((x) => x.length) ?? [])
    : [];
  if (son.length === 1) return son[0];
  throw new Error(
    di(
      `${q && !son.length ? `no hay una materia «${dicha}»` : 'di cuál materia'}. Hay: ${enLista(todas.map((m) => m.nombre))}`,
      `${q && !son.length ? `there's no subject "${dicha}"` : 'say which subject'}. There's: ${enLista(todas.map((m) => m.nombre))}`,
    ),
  );
}

/** Lo de hoy de una materia, con lo que se le dice: { hoy, D, repaso, nuevas, otraVez, sinVer, sigue, cola }. */
export function elRepaso(m, ahora = new Date()) {
  const hoy = fechaHoy(ahora);
  const D = faltan(hoy, m.examen);
  const x = loDeHoy(m.preguntas, { hoy, D });
  return { hoy, D, ...x, cola: [...x.repaso, ...x.nuevas, ...x.otraVez] };
}
/** «hoy», «mañana», «el viernes» o «el 15 de enero». */
export function cuandoEs(dia, hoy) {
  const n = faltan(hoy, dia);
  if (n === 0 || n === 1) return n ? di('mañana', 'tomorrow') : di('hoy', 'today');
  return n > 1 && n < 7
    ? di(`el ${enFecha(dia).split(' ')[0]}`, `on ${deIso(dia).toLocaleDateString(region(), { weekday: 'long' })}`)
    : di(`el ${enFecha(dia, false)}`, `on ${enFecha(dia, false)}`);
}

/** Para la semana: una por materia, mientras no haya pasado el examen. */
export function paraLaSemana(raiz, ahora = new Date()) {
  return lasMaterias(raiz).flatMap((m) => {
    const r = elRepaso(m, ahora);
    if (!m.preguntas.length || (r.D !== null && r.D < 0)) return [];
    const son = r.cola.length;
    return [
      {
        id: m.id,
        nombre: m.nombre,
        examen: m.examen,
        cuando: m.examen ? `${m.llama} ${cuandoEs(m.examen, r.hoy)}` : '',
        hoy: son,
        minutos: son ? minutos(son) : 0,
        empezo: m.preguntas.some((p) => p.e?.vez === r.hoy),
        sigue: r.sigue ? cuandoEs(r.sigue, r.hoy) : '',
      },
    ];
  });
}
/** Los exámenes de hoy y de mañana, como una cita más de sus archivos (a-mano.mjs). */
export const examenes = (raiz, ahora = new Date()) =>
  lasMaterias(raiz).flatMap((m) => {
    const n = m.examen ? faltan(fechaHoy(ahora), m.examen) : -1;
    return n === 0 || n === 1
      ? [
          {
            faltan: n,
            dia: m.examen,
            hora: '',
            texto: di(`${m.llama[0].toUpperCase()}${m.llama.slice(1)} de ${m.nombre}`, `${m.nombre} ${m.llama}`),
            quien: m.nombre,
            de: path.basename(m.ruta),
            ruta: m.ruta,
          },
        ]
      : [];
  });

// ---------- Guardar ----------

const lafecha = (t) => {
  const d = deIso(t);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t ?? '') || !d || fechaHoy(d) !== t)
    throw new Error(
      di(`la fecha va así: 2027-01-15, y llegó «${t}»`, `the date goes like this: 2027-01-15, and I got "${t}"`),
    );
  return t;
};
const palabraDe = (t) => {
  const x = enUnaLinea(t ?? '').toLowerCase();
  if (x && !/^\p{L}[\p{L} ]{1,24}$/u.test(x))
    throw new Error(di('eso va en una palabra: parcial, quiz, final', 'that goes in one word: midterm, quiz, final'));
  return x;
};
function conFecha(cabeza, dia, llama) {
  const l = cabeza.trimEnd().split('\n');
  const k = l.findIndex((x) => FECHA.test(x));
  const nueva = `${llama}: ${dia}`;
  if (k === -1) l.push('', nueva);
  else l[k] = nueva;
  return l.join('\n');
}

/**
 * Revisa el borrador y guarda las que pasan: { m, guardadas, ya, malas: [{ pregunta, porque }], dudas, fuentes }. Lo que ya estaba no se
 * toca, aunque el borrador diga otra cosa: pudo corregirlo ella.
 */
export function guardar(raiz, borrador, { materia, examen, llama } = {}) {
  const { cabeza, bloques } = partir(leerTexto(borrador));
  const nombre = enUnaLinea(materia ?? /^#\s+(\S.*)$/m.exec(cabeza)?.[1] ?? '');
  if (!nombre)
    throw new Error(di("falta la materia: --materia 'Bioquímica'", "the subject is missing: --materia 'Biochemistry'"));
  if (!bloques.length)
    throw new Error(
      di(
        'el borrador no trae preguntas. Cada una empieza con «## »',
        'the draft has no questions. Each one starts with "## "',
      ),
    );
  if (examen) lafecha(examen);
  const como = palabraDe(llama);
  const fuente = lectorDeFuentes(raiz);
  return deAUno(raiz, () => {
    const antes = lasMaterias(raiz).find((m) => plano(m.nombre) === plano(nombre));
    const id = antes?.id ?? (paraNombre(nombre) || `materia-${Date.now().toString(36)}`);
    const carpeta = path.join(base(raiz), id);
    const m = antes ?? {
      id,
      nombre,
      carpeta,
      ruta: elDe(carpeta, PREGUNTAS),
      cabeza: `# ${nombre}\n\n${di('Se puede cambiar o borrar lo que sea: vale lo que diga aquí. El número de cada pregunta se queda.', 'Change or delete anything you like: what it says here is what counts. Leave the numbers as they are.')}\n`,
      bloques: [],
      preguntas: [],
      avance: { preguntas: {} },
      mayor: 0,
      examen: '',
      llama: di('examen', 'exam'),
    };
    const estan = new Set(m.preguntas.map((p) => plano(p.pregunta)));
    const [malas, dudas, ya, nuevas] = [[], [], [], []];
    for (const b of bloques) {
      const p = leerBloque(b);
      const mal = (porque) => malas.push({ pregunta: p.pregunta, porque });
      if (estan.has(plano(p.pregunta))) {
        ya.push(p);
        continue;
      }
      if (!p.respuesta) {
        mal(di('no trae respuesta', 'it has no answer'));
        continue;
      }
      if (!p.cita) {
        mal(
          di(
            'no trae el renglón del material («> …»): sin él no entra',
            'it has no line from the material ("> …"): without it, it stays out',
          ),
        );
        continue;
      }
      if (!p.fuente) {
        mal(di('no dice de qué archivo salió («de: …»)', 'it doesn\'t say which file it came from ("from: …")'));
        continue;
      }
      const { ruta: dicha } = partirFuente(p.fuente);
      try {
        const doc = fuente(dicha);
        const hallado = doc.buscar(p.cita);
        if (!hallado) {
          mal(
            /\.\.\.|…/.test(p.cita)
              ? di(
                  `ese renglón no está en ${path.basename(dicha)}: cópialo seguido, sin puntos suspensivos`,
                  `that line isn't in ${path.basename(dicha)}: copy it in one piece, without an ellipsis`,
                )
              : di(
                  `ese renglón no está en ${path.basename(dicha)}. Cópialo tal cual, o quítala`,
                  `that line isn't in ${path.basename(dicha)}. Copy it exactly, or drop the question`,
                ),
          );
          continue;
        }
        if (hallado.corto) {
          mal(
            di(
              'el renglón es muy corto para comprobar algo: copia la frase completa',
              'the line is too short to prove anything: copy the whole sentence',
            ),
          );
          continue;
        }
        const sobran = cifrasDeMas(p.respuesta, p.cita);
        const sitio = comoSitio(hallado.sitio);
        nuevas.push({
          ...p,
          n: m.mayor + nuevas.length + 1,
          fuente: [comoRuta(raiz, doc.ruta), sitio].filter(Boolean).join(', '),
        });
        if (sobran.length) dudas.push({ n: nuevas.at(-1).n, pregunta: p.pregunta, cifras: sobran });
        estan.add(plano(p.pregunta));
      } catch (e) {
        mal(e.message);
      }
    }
    if (nuevas.length || (antes && (examen || como))) {
      m.llama = como || m.llama;
      if (examen || (como && m.examen)) {
        m.examen = examen ?? m.examen;
        m.cabeza = conFecha(m.cabeza, m.examen, m.llama);
      }
      m.bloques.push(...nuevas.map(enBloque));
      escribir(m);
    }
    return { m: nuevas.length || antes ? abrirMateria(raiz, id) : null, guardadas: nuevas, ya, malas, dudas };
  });
}

export const ponerExamen = (raiz, id, dia, llama) =>
  deAUno(raiz, () => {
    const m = abrirMateria(raiz, id);
    m.cabeza = conFecha(m.cabeza, lafecha(dia), palabraDe(llama) || m.llama);
    escribir(m);
    return abrirMateria(raiz, id);
  });

// ---------- Practicar ----------

const fallo = (codigo, mensaje) => Object.assign(new Error(mensaje), { codigo });
const una = (m, n) =>
  m.preguntas.find((p) => p.n === Number(n)) ??
  (() => {
    throw fallo(409, di(`no hay una pregunta ${n} en ${m.nombre}`, `there's no question ${n} in ${m.nombre}`));
  })();

/** Anota cómo le fue: { m, p, conto, antes }. `conto`: cambió cuándo vuelve. Lo de hoy cuenta una vez; practicar de más, no. */
export function marcar(raiz, id, n, como, ahora = new Date()) {
  if (!COMO.includes(como)) throw fallo(400, di('va --si, --medias o --no', 'it takes --si, --medias or --no'));
  return deAUno(raiz, () => {
    const m = abrirMateria(raiz, id);
    const p = una(m, n);
    const r = elRepaso(m, ahora);
    const antes = p.e ?? null;
    const e = trasContestar(p.e, como, { hoy: r.hoy, D: r.D, toca: r.cola.includes(p) });
    if (e !== p.e) {
      m.avance.preguntas[p.n] = e;
      p.e = e;
      guardarAvance(m);
    }
    return { m, p, antes, conto: e !== antes && e?.prox !== antes?.prox };
  });
}
/** Deja una pregunta como estaba antes de marcarla. */
export const devolverMarca = (raiz, id, n, antes) =>
  deAUno(raiz, () => {
    const m = abrirMateria(raiz, id);
    if (antes) m.avance.preguntas[n] = antes;
    else delete m.avance.preguntas[n];
    guardarAvance(m);
  });

/** Quita una pregunta y devuelve lo que hace falta para ponerla otra vez: { n, puesto, bloque, e }. */
export const quitarPregunta = (raiz, id, n) =>
  deAUno(raiz, () => {
    const m = abrirMateria(raiz, id);
    const k = m.preguntas.indexOf(una(m, n));
    const era = {
      n: Number(n),
      puesto: k,
      bloque: m.bloques[k],
      pregunta: m.preguntas[k].pregunta,
      e: m.avance.preguntas[n],
    };
    m.bloques.splice(k, 1);
    escribir(m);
    if (era.e) {
      delete m.avance.preguntas[n];
      guardarAvance(m);
    }
    return era;
  });
export const ponerPregunta = (raiz, id, { n, puesto, bloque, e }) =>
  deAUno(raiz, () => {
    const m = abrirMateria(raiz, id);
    if (m.preguntas.some((p) => p.n === n)) return;
    m.bloques.splice(puesto, 0, bloque);
    escribir(m);
    if (e) {
      m.avance.preguntas[n] = e;
      guardarAvance(m);
    }
  });
/** Corrige la pregunta o la respuesta. El renglón del material y el avance se quedan. Devuelve cómo estaba, para deshacer. */
export const corregirPregunta = (raiz, id, n, { pregunta, respuesta, bloque }) =>
  deAUno(raiz, () => {
    const m = abrirMateria(raiz, id);
    const p = una(m, n);
    const k = m.preguntas.indexOf(p);
    const era = m.bloques[k];
    const [q, r] = [
      enUnaLinea(pregunta ?? '').slice(0, 1000),
      String(respuesta ?? '')
        .replace(/\r\n?/g, '\n')
        .trim()
        .slice(0, 6000),
    ];
    if (!bloque && (!q || !r))
      throw fallo(
        400,
        di('la pregunta y la respuesta no pueden ir vacías', "the question and the answer can't be empty"),
      );
    m.bloques[k] = bloque ?? enBloque({ ...p, pregunta: q, respuesta: r });
    escribir(m);
    return era;
  });
/** Quita la materia completa. */
export const quitarMateria = (raiz, id) =>
  deAUno(raiz, () => {
    const m = abrirMateria(raiz, id);
    fs.rmSync(m.carpeta, { recursive: true, force: true });
    return m;
  });

/** El archivo de donde salió una pregunta, si todavía está. */
export const suArchivo = (raiz, p) => (p.fuente ? dondeEsta(raiz, partirFuente(p.fuente).ruta) : '');

export { deMas, firme, minutos, sumarDias };
