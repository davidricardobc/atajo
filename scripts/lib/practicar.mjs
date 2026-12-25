// La pantalla de practicar (plantillas/tablero/practicar.*): qué pregunta sigue, qué se anota y qué se le dice. La sirve el tablero, con
// sus mismas defensas. Nada llega como ruta: se abre o se cambia por el número de la pregunta. Aquí no se llama a Claude.

import path from 'node:path';
import { archivoQuieto } from './pagina-quieta.mjs';
import { abrirYa } from './abrir.mjs';
import {
  corregirPregunta,
  cuandoEs,
  deMas,
  devolverMarca,
  elRepaso,
  laMateria,
  marcar,
  ponerPregunta,
  quitarPregunta,
  suArchivo,
  sumarDias,
} from './estudiar.mjs';
import { comoSitio, partirFuente, resaltar } from './fuente.mjs';
import { di } from './idiomas.mjs';
import { DE_TRAMPA } from './leer-doc.mjs';
import { comoLeHablo, enSuTrato } from './persona.mjs';
import { pideOtra } from './repaso.mjs';

const es = {
  salir: 'Volver a tu semana',
  quedan: ['Queda 1', 'Quedan {n}'],
  anterior: 'Anterior',
  ver: 'Ver la respuesta',
  espacio: 'espacio',
  no: 'No la sabía',
  medias: 'A medias',
  si: 'La sabía',
  material: 'De tu material',
  abrir: 'Abrir {x}',
  abriendo: 'Abriendo {x}…',
  mal: 'Esta pregunta está mal',
  pregunta: 'La pregunta',
  respuesta: 'La respuesta',
  guardar: 'Guardar',
  quitar: 'Quitarla',
  dejar: 'Dejarla como estaba',
  corregida: 'Quedó corregida.',
  quitada: 'Quitada.',
  deshacer: 'Deshacer',
  no_esta: 'Ese archivo ya no está donde estaba. La pregunta sigue sirviendo.',
  corre: 'Ese archivo puede correr algo al abrirse. Ábrelo desde su carpeta si lo conoces.',
  listo: 'Listo por hoy',
  supiste: 'Supiste {si} de {n}.',
  todas: ['Supiste la que tocaba.', 'Supiste las {n}.'],
  manana: ['Esta vuelve mañana', 'Estas vuelven mañana'],
  mas: 'y {n} más',
  sigue: 'Sigue {x}.',
  examen_manana: '{x}. Con esto llegas repasado.',
  completo: 'Por hoy está completo',
  hoy_es: 'Hoy es el {x}',
  hoy_ayuda: 'Ya no hay nada programado. Un vistazo a las más flojas, y a confiar.',
  paso: 'El {x} ya pasó',
  paso_ayuda: 'Si hay otro, dile a Atajo la fecha y las preguntas vuelven a repartirse.',
  de_mas: 'Practicar otras',
  flojas: 'Repasar las más flojas',
  de_mas_fin: 'Eso fue de más: no cambia cuándo vuelve cada una.',
  sin_ver: 'A este ritmo, {n} se quedan sin ver antes del examen. Dile a Atajo cuáles van primero.',
  vacia: 'No quedan preguntas',
  vacia_ayuda: 'Pídele a Atajo que saque más de tu material.',
  cambio: 'Eso cambió mientras mirabas. Ya está al día.',
  dormida: 'Esta página se durmió. Ábrela otra vez desde Atajo.',
  error: 'No se pudo: {x}',
};
const usted = {
  ...es,
  salir: 'Volver a su semana',
  material: 'De su material',
  supiste: 'Supo {si} de {n}.',
  todas: ['Supo la que tocaba.', 'Supo las {n}.'],
  examen_manana: '{x}. Con esto llega repasado.',
  corre: 'Ese archivo puede correr algo al abrirse. Ábralo desde su carpeta si lo conoce.',
  paso_ayuda: 'Si hay otro, dígale a Atajo la fecha y las preguntas vuelven a repartirse.',
  sin_ver: 'A este ritmo, {n} se quedan sin ver antes del examen. Dígale a Atajo cuáles van primero.',
  vacia_ayuda: 'Pídale a Atajo que saque más de su material.',
  cambio: 'Eso cambió mientras miraba. Ya está al día.',
  dormida: 'Esta página se durmió. Ábrala otra vez desde Atajo.',
};
const en = {
  salir: 'Back to your week',
  quedan: ['1 left', '{n} left'],
  anterior: 'Previous',
  ver: 'Show the answer',
  espacio: 'space',
  no: "Didn't know it",
  medias: 'Partly',
  si: 'Knew it',
  material: 'From your material',
  abrir: 'Open {x}',
  abriendo: 'Opening {x}…',
  mal: 'Something is wrong here',
  pregunta: 'The question',
  respuesta: 'The answer',
  guardar: 'Save',
  quitar: 'Remove it',
  dejar: 'Leave it as it was',
  corregida: 'Fixed.',
  quitada: 'Removed.',
  deshacer: 'Undo',
  no_esta: "That file isn't where it was. The question still works.",
  corre: 'That file may run something when it opens. Open it from its folder if you know it.',
  listo: 'Done for today',
  supiste: 'You knew {si} out of {n}.',
  todas: ['You knew the one that was due.', 'You knew all {n}.'],
  manana: ['This one comes back tomorrow', 'These come back tomorrow'],
  mas: 'and {n} more',
  sigue: 'Next is {x}.',
  examen_manana: "{x}. You've gone over everything.",
  completo: "You're done for today",
  hoy_es: 'Today is the {x}',
  hoy_ayuda: 'Nothing else is scheduled. A quick look at the shaky ones, then trust yourself.',
  paso: 'The {x} is over',
  paso_ayuda: "If there's another one, give Atajo the date and the questions get planned again.",
  de_mas: 'Practice others',
  flojas: 'Go over the shaky ones',
  de_mas_fin: "That was extra: it doesn't change when each one comes back.",
  sin_ver: "At this pace, {n} won't be seen before the exam. Tell Atajo which go first.",
  vacia: 'No questions left',
  vacia_ayuda: 'Ask Atajo to take more from your material.',
  cambio: 'That changed while you were looking. This is what it says now.',
  dormida: 'This page went to sleep. Open it again from Atajo.',
  error: "That didn't work: {x}",
};
export const TEXTOS_PRACTICAR = { es, usted, en };

const fallo = (codigo, mensaje) => Object.assign(new Error(mensaje), { codigo });
const DE_ATRAS = 40; // cuántas se pueden devolver

/** Atiende lo que pide la pantalla. Lo que se puede deshacer se recuerda mientras la página esté prendida. */
export function crearPracticar(raiz) {
  const hechas = new Map();
  const anotar = (id, x) => {
    const l = hechas.get(id) ?? [];
    l.push(x);
    if (l.length > DE_ATRAS) l.shift();
    hechas.set(id, l);
  };

  const paraVer = (p, sitios) => {
    const { ruta, sitio } = partirFuente(p.fuente);
    if (ruta && !sitios.has(ruta)) sitios.set(ruta, Boolean(suArchivo(raiz, p)));
    return {
      n: p.n,
      pregunta: p.pregunta.replace(/\*\*/g, ''),
      respuesta: p.respuesta.replace(/\*\*/g, ''),
      cita: p.cita ? resaltar(p.cita.replace(/\*\*/g, ''), p.respuesta) : null,
      archivo: ruta ? path.basename(ruta) : '',
      sitio: comoSitio(sitio),
      hay: sitios.get(ruta) ?? false,
    };
  };
  /** Todo lo que necesita la pantalla. `como: 'mas'` trae otras, que no cambian ninguna fecha. */
  const ver = (m, como) => {
    const r = elRepaso(m);
    const sitios = new Map();
    const deHoy = m.preguntas.filter((p) => p.e?.vez === r.hoy);
    const manana = deHoy.filter((p) => p.e.prox === sumarDias(r.hoy, 1)).map((p) => p.pregunta);
    return {
      id: m.id,
      nombre: m.nombre,
      idioma: comoLeHablo(raiz) === 'en' ? 'en' : 'es',
      textos: enSuTrato(raiz, TEXTOS_PRACTICAR),
      llama: m.llama,
      cuando: m.examen ? `${m.llama} ${cuandoEs(m.examen, r.hoy)}` : '',
      faltan: r.D,
      son: m.preguntas.length,
      sinVer: r.sinVer,
      sigue: r.sigue ? cuandoEs(r.sigue, r.hoy) : '',
      cola: (como === 'mas' ? deMas(m.preguntas) : r.cola).map((p) => paraVer(p, sitios)),
      hoy: {
        son: deHoy.length,
        si: deHoy.filter((p) => p.e.fue === 'si').length,
        manana,
        como: deHoy.map((p) => p.e.fue),
      },
    };
  };

  return async ({ accion = 'ver', materia, n, como, pregunta, respuesta }) => {
    let m;
    try {
      m = laMateria(raiz, String(materia ?? ''));
    } catch (e) {
      throw fallo(404, e.message);
    }
    const deCual = () =>
      m.preguntas.find((p) => p.n === Number(n)) ??
      (() => {
        throw fallo(409, 'cambio');
      })();
    if (accion === 'ver') return ver(m, como);
    if (accion === 'marca') {
      deCual();
      const x = marcar(raiz, m.id, n, String(como));
      anotar(m.id, { que: 'marca', n: x.p.n, antes: x.antes });
      return { otraVez: pideOtra(x.p.e, elRepaso(x.m).hoy) };
    }
    if (accion === 'corregir') {
      deCual();
      const bloque = corregirPregunta(raiz, m.id, n, { pregunta, respuesta });
      anotar(m.id, { que: 'corregir', n: Number(n), bloque });
      return {
        queda: paraVer(
          laMateria(raiz, m.id).preguntas.find((p) => p.n === Number(n)),
          new Map(),
        ),
      };
    }
    if (accion === 'quitar') {
      deCual();
      anotar(m.id, { que: 'quitar', era: quitarPregunta(raiz, m.id, n) });
      return {};
    }
    if (accion === 'deshacer') {
      const x = hechas.get(m.id)?.pop();
      if (!x) throw fallo(409, 'cambio');
      if (x.que === 'marca') devolverMarca(raiz, m.id, x.n, x.antes);
      else if (x.que === 'quitar') ponerPregunta(raiz, m.id, x.era);
      else corregirPregunta(raiz, m.id, x.n, { bloque: x.bloque });
      const cual = x.n ?? x.era.n;
      return {
        que: x.que,
        queda: paraVer(
          laMateria(raiz, m.id).preguntas.find((p) => p.n === cual),
          new Map(),
        ),
      };
    }
    if (accion === 'abrir') {
      const ruta = suArchivo(raiz, deCual());
      if (!ruta) return { no_esta: true };
      if (DE_TRAMPA.test(ruta) || /\.\w+m$/i.test(ruta) || !archivoQuieto(ruta)) return { corre: true };
      if (!(await abrirYa(ruta))) throw fallo(500, di('no pude abrirlo', "I couldn't open it"));
      return {};
    }
    throw fallo(400, di('no sé qué hacer con eso', "I don't know what to do with that"));
  };
}
