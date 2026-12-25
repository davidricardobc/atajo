#!/usr/bin/env node
// Estudiar con lo suyo: las preguntas salen de su material, cada una con el renglón de donde salió, y vuelven el día que toca hasta el
// examen (lib/estudiar.mjs). Practicar es en una página de este computador: no gasta tokens y sirve sin internet.
//
// Uso (entre paréntesis, la misma orden en inglés):
//   node scripts/estudiar.mjs guardar 'mis-cosas/estudio/borrador.md' --materia 'Bioquímica' --examen 2027-01-15     (save)
//        --llama 'parcial'     cómo le dice ella al examen
//   El borrador: «## » y la pregunta; debajo la respuesta; «> » y el renglón, copiado del archivo; «de: » el archivo; «tema: » el tema.
//   Cada renglón se busca en su archivo: la pregunta que no lo tenga no se guarda, y dice cuál y por qué. El sitio lo pone el programa.
//   node scripts/estudiar.mjs practicar 'bioquímica'               abre la página de practicar     (practice)
//   node scripts/estudiar.mjs lista                                materias, examen, cuántas tocan hoy y cuántas van firmes     (list)
//   node scripts/estudiar.mjs hoy 'bioquímica'                     las de hoy, para preguntarlas en la conversación     (today)
//   node scripts/estudiar.mjs marca 'bioquímica' 7 --si            o --medias, o --no     (mark, --yes, --half, --no)
//   node scripts/estudiar.mjs examen 'bioquímica' 2027-01-20       cambia la fecha     (exam)
//   node scripts/estudiar.mjs quitar 'bioquímica' 7                esa pregunta; sin número, la materia completa     (remove)
//   Opciones: --raiz <carpeta>, --sin-abrir

import fs from 'node:fs';
import path from 'node:path';
import { abrirYa, desdeElCelular, pedirPantalla } from './lib/abrir.mjs';
import { encontrarRaiz, esEjecucionDirecta, leerArgumentos } from './lib/comun.mjs';
import {
  cuandoEs,
  elRepaso,
  firme,
  guardar,
  laMateria,
  lasMaterias,
  marcar,
  minutos,
  ponerExamen,
  quitarMateria,
  quitarPregunta,
} from './lib/estudiar.mjs';
import { di, enLista } from './lib/idiomas.mjs';
import { rutaDe } from './lib/lugares.mjs';

const EN_INGLES = {
  save: 'guardar',
  practice: 'practicar',
  list: 'lista',
  today: 'hoy',
  mark: 'marca',
  exam: 'examen',
  remove: 'quitar',
};
const cuantas = (n) => di(`${n} ${n === 1 ? 'pregunta' : 'preguntas'}`, `${n} ${n === 1 ? 'question' : 'questions'}`);
const rato = (n) =>
  minutos(n) === 1 ? di('un minuto', 'a minute') : di(`unos ${minutos(n)} minutos`, `about ${minutos(n)} minutes`);

function comoVa(m) {
  const r = elRepaso(m);
  const firmes = m.preguntas.filter((p) => firme(p.e)).length;
  const hoy = r.cola.length
    ? di(
        `hoy ${cuantas(r.cola.length)}, ${rato(r.cola.length)}`,
        `today ${cuantas(r.cola.length)}, ${rato(r.cola.length)}`,
      )
    : di('hoy no toca nada', 'nothing due today');
  return `- ${[m.nombre, m.examen ? `${m.llama} ${cuandoEs(m.examen, r.hoy)} (${m.examen})` : di('sin fecha de examen', 'no exam date'), r.D !== null && r.D < 0 ? di('ya pasó', 'already past') : hoy, di(`firmes: ${firmes} de ${m.preguntas.length}`, `solid: ${firmes} of ${m.preguntas.length}`)].join(' · ')}`;
}
const avisoSinVer = (r) =>
  r.sinVer
    ? di(
        `Ojo: a 20 nuevas por día, ${r.sinVer} se quedan sin ver antes del examen. Dile que escojan juntos cuáles van primero.`,
        `Heads up: at 20 new ones a day, ${r.sinVer} won't be seen before the exam. Offer to choose together which go first.`,
      )
    : '';

function alGuardar(raiz, borrador, b) {
  const x = guardar(raiz, borrador, { materia: b.materia, examen: b.examen, llama: b.llama });
  const l = [
    x.guardadas.length
      ? di(
          `Quedaron ${cuantas(x.guardadas.length)} en ${x.m.nombre}, cada una comprobada en su archivo.`,
          `${cuantas(x.guardadas.length)} saved in ${x.m.nombre}, each one checked against its file.`,
        )
      : di('No se guardó ninguna nueva.', 'No new ones were saved.'),
  ];
  const de = new Map();
  for (const p of x.guardadas) {
    const f = path.basename(p.fuente.split(',')[0]);
    de.set(f, (de.get(f) ?? 0) + 1);
  }
  if (de.size) l.push(`${di('Salieron de', 'They came from')}: ${enLista([...de].map(([f, n]) => `${f} (${n})`))}.`);
  if (x.ya.length)
    l.push(
      di(`${x.ya.length} ya estaban y no se tocaron.`, `${x.ya.length} were already there and stayed as they were.`),
    );
  if (x.malas.length)
    l.push(
      di(
        `NO entraron ${x.malas.length}. Corrígelas en el borrador y repite la orden:`,
        `${x.malas.length} did NOT go in. Fix them in the draft and run this again:`,
      ),
      ...x.malas.map((y) => `- ${y.pregunta}: ${y.porque}`),
    );
  if (x.dudas.length)
    l.push(
      di(
        'Revisa estas: la respuesta trae una cifra que su renglón no dice. Si es una cuenta, está bien.',
        "Check these: the answer has a figure its line doesn't. If it's a calculation, fine.",
      ),
      ...x.dudas.map((y) => `- ${y.n}. ${y.pregunta}: ${y.cifras.join(', ')}`),
    );
  if (x.m) {
    const r = elRepaso(x.m);
    l.push(
      comoVa(x.m).slice(2),
      avisoSinVer(r),
      !x.m.examen &&
        di(
          'Falta la fecha del examen: con ella se reparte mejor. --examen 2027-01-15',
          'The exam date is missing: with it, the days are planned better. --examen 2027-01-15',
        ),
    );
  }
  // El borrador que quedó en su carpeta de estudio ya no hace falta: todo está en preguntas.md
  if (!x.malas.length && path.dirname(path.resolve(borrador)) === path.resolve(rutaDe(raiz, 'estudio')))
    fs.rmSync(borrador, { force: true });
  if (x.malas.length && !x.guardadas.length) process.exitCode = 1;
  return l.filter(Boolean).join('\n');
}

function deHoy(m) {
  const r = elRepaso(m);
  if (!r.cola.length)
    return r.D !== null && r.D <= 0
      ? di(
          `${m.nombre}: ${r.D ? 'el examen ya pasó' : 'el examen es hoy'}. No hay nada programado.`,
          `${m.nombre}: ${r.D ? 'the exam is over' : 'the exam is today'}. Nothing is scheduled.`,
        )
      : di(
          `${m.nombre}: por hoy está completo.${r.sigue ? ` Sigue ${cuandoEs(r.sigue, r.hoy)}.` : ''}`,
          `${m.nombre}: done for today.${r.sigue ? ` Next is ${cuandoEs(r.sigue, r.hoy)}.` : ''}`,
        );
  return [
    di(
      `${m.nombre}: ${cuantas(r.cola.length)}. De a una: primero su intento, después una pista, al final la respuesta con su renglón. Al terminar cada una: node scripts/estudiar.mjs marca '${m.nombre}' <número> --si, --medias o --no`,
      `${m.nombre}: ${cuantas(r.cola.length)}. One at a time: first their try, then a hint, and only then the answer with its line. After each one: node scripts/estudiar.mjs mark '${m.nombre}' <number> --yes, --half or --no`,
    ),
    ...r.cola.map((p) =>
      [
        `\n${p.n}. ${p.pregunta}`,
        `   ${di('Respuesta', 'Answer')}: ${p.respuesta.replace(/\n/g, '\n   ')}`,
        p.cita &&
          `   ${di('Su material', 'Their material')}: «${p.cita.replace(/==/g, '').replace(/\n/g, ' ')}»${p.fuente ? ` (${p.fuente})` : ''}`,
      ]
        .filter(Boolean)
        .join('\n'),
    ),
  ].join('\n');
}

async function abrirPagina(m, b) {
  pedirPantalla();
  if (desdeElCelular())
    throw new Error(
      di(
        'la página se abre en el computador. Desde el celular, pregúntale aquí: node scripts/estudiar.mjs hoy',
        'the page opens on the computer. From the phone, quiz them right here: node scripts/estudiar.mjs today',
      ),
    );
  const { direccion } = await import('./tablero.mjs');
  const url = (await direccion(encontrarRaiz([b.raiz]))).replace('/#', `/practicar?m=${encodeURIComponent(m.id)}#`);
  if (!b['sin-abrir'] && !(await abrirYa(url)))
    throw new Error(di('no pude abrir el navegador', "I couldn't open the browser"));
  return di(
    `Practicar ${m.nombre}: ${url}\nSe abre en su computador. No gasta de su plan y lo que marque queda guardado.`,
    `Practice ${m.nombre}: ${url}\nIt opens on their computer. It doesn't use their plan, and what they mark is saved.`,
  );
}

async function principal() {
  encontrarRaiz();
  const {
    banderas: b,
    posicionales: [pedida = 'lista', cual, n],
  } = leerArgumentos(process.argv.slice(2), {
    sinValor: ['si', 'medias', 'no', 'yes', 'half', 'sin-abrir'],
    conValor: ['materia', 'examen', 'llama'],
  });
  const raiz = encontrarRaiz([b.raiz]);
  if (!raiz)
    throw new Error(di('no encontré kit.json hacia arriba', "I couldn't find kit.json in this folder or above it"));
  const hace = {
    guardar() {
      const ruta = cual && [path.resolve(raiz, cual), path.resolve(cual)].find((x) => fs.existsSync(x));
      if (!ruta)
        throw new Error(
          di(
            `no encontré el borrador${cual ? ` «${cual}»` : ''}`,
            `I couldn't find the draft${cual ? ` "${cual}"` : ''}`,
          ),
        );
      return alGuardar(raiz, ruta, b);
    },
    lista: () =>
      lasMaterias(raiz).map(comoVa).join('\n') ||
      di('Todavía no hay nada para estudiar.', "There's nothing to study yet."),
    hoy: () => deHoy(laMateria(raiz, cual)),
    practicar: () => abrirPagina(laMateria(raiz, cual), b),
    marca() {
      const como = b.si || b.yes ? 'si' : b.medias || b.half ? 'medias' : b.no ? 'no' : '';
      const { m, p, conto } = marcar(raiz, laMateria(raiz, cual).id, n, como);
      const r = elRepaso(m);
      return [
        conto
          ? di(`${p.n}: vuelve ${cuandoEs(p.e.prox, r.hoy)}.`, `${p.n}: comes back ${cuandoEs(p.e.prox, r.hoy)}.`)
          : di(
              `${p.n}: no cambia su fecha. Cuenta la primera respuesta del día, y solo si tocaba hoy.`,
              `${p.n}: its date doesn't change. Only the first answer of the day counts, and only if it was due.`,
            ),
        r.cola.length
          ? di(`Quedan ${r.cola.length}. Sigue la ${r.cola[0].n}.`, `${r.cola.length} left. Next is ${r.cola[0].n}.`)
          : di(
              `Por hoy está completo.${r.sigue ? ` Sigue ${cuandoEs(r.sigue, r.hoy)}.` : ''}`,
              `Done for today.${r.sigue ? ` Next is ${cuandoEs(r.sigue, r.hoy)}.` : ''}`,
            ),
      ].join(' ');
    },
    examen() {
      const m = ponerExamen(raiz, laMateria(raiz, cual).id, n, b.llama);
      return [comoVa(m).slice(2), avisoSinVer(elRepaso(m))].filter(Boolean).join('\n');
    },
    quitar() {
      const m = laMateria(raiz, cual);
      if (n) {
        const { pregunta } = quitarPregunta(raiz, m.id, n);
        return di(`Quitada: «${pregunta}»`, `Removed: "${pregunta}"`);
      }
      if (!cual)
        throw new Error(
          di(
            `di cuál materia: ${enLista(lasMaterias(raiz).map((x) => x.nombre))}`,
            `say which subject: ${enLista(lasMaterias(raiz).map((x) => x.nombre))}`,
          ),
        );
      quitarMateria(raiz, m.id);
      return di(
        `Quitada ${m.nombre}, con sus ${cuantas(m.preguntas.length)}. Su material sigue donde estaba.`,
        `Removed ${m.nombre}, with its ${cuantas(m.preguntas.length)}. Their material is still where it was.`,
      );
    },
  }[Object.hasOwn(EN_INGLES, pedida) ? EN_INGLES[pedida] : pedida];
  if (!hace)
    throw new Error(
      di(
        `no conozco "${pedida}". Hay: ${Object.values(EN_INGLES).join(', ')}`,
        `there is no "${pedida}". There's: ${Object.keys(EN_INGLES).join(', ')}`,
      ),
    );
  console.log(await hace());
}

if (esEjecucionDirecta(import.meta.url))
  principal().catch((error) => {
    console.error(`Atajo: ${error.message}`);
    process.exitCode = 1;
  });
