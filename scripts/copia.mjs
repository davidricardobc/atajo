#!/usr/bin/env node
// La copia de seguridad de la persona: todo lo suyo en un solo archivo, para guardarlo aparte o pasarlo a otro computador.
//
// Uso:
//   node scripts/copia.mjs                     hace la copia en Documentos, la revisa y abre la carpeta donde quedó
//        [--en 'E:/']                          la deja en otra parte: una USB, una carpeta de la nube
//        [--sin-abrir]
//   node scripts/copia.mjs semanal|manual      que se haga sola cada semana, o que no
//   node scripts/copia.mjs traer               abre la ventana para que la persona escoja su copia, y la trae
//        ['ruta de la copia'] [--ver]          también sirve la carpeta donde copió lo suyo a mano; con --ver solo mira
//        [--gana copia|aqui]                   si un archivo cambió en los dos lados, cuál vale. Lo cambiado queda aparte
//        [--con-programas]                     también lo que puede correr algo aquí, si la persona dice que esa copia es suya
//   node scripts/copia.mjs --si-toca           la que se hace sola: solo si la pidió y ya pasó una semana

import fs from 'node:fs';
import path from 'node:path';
import { crearDatosFaltantes, encontrarRaiz, esEjecucionDirecta, leerArgumentos } from './lib/comun.mjs';
import { mostrarEnCarpeta, pedirPantalla } from './lib/abrir.mjs';
import { cadaSemana, hacerCopia, traerCopia, ultimaCopia, yaToca } from './lib/copia.mjs';
import { pedirArchivos } from './lib/escoger.mjs';
import { lugar, porDentro } from './lib/lugares.mjs';
import { enSuTrato, leerPersona } from './lib/persona.mjs';
import { di } from './lib/idiomas.mjs';
import { region } from './lib/region.mjs';
import { sincronizar } from './sincronizar-skills.mjs';

const pesa = (b) =>
  b < 1024 * 1024
    ? `${Math.max(1, Math.round(b / 1024))} KB`
    : `${(b / 1024 / 1024).toLocaleString(region(), { maximumFractionDigits: 1 })} MB`;
const varios = (n, uno, muchos) => `${n} ${n === 1 ? uno : muchos}`;
const lista = (l) =>
  `${l.slice(0, 8).join(', ')}${l.length > 8 ? di(` y ${l.length - 8} más`, ` and ${l.length - 8} more`) : ''}`;

/** Qué hay en lo que se trajo, dicho en las palabras de la persona. */
function resumen(rels) {
  const cuenta = (vale) => new Set(rels.map(porDentro).map(vale).filter(Boolean)).size;
  const de =
    (carpeta, n = 2) =>
    (r) =>
      r.startsWith(`${carpeta}/`) && r.split('/').length > n - 1 ? r.split('/').slice(0, n).join('/') : '';
  return [
    [cuenta((r) => /^clientes\/[^/]+\//.exec(r)?.[0]), di('cliente', 'client'), di('clientes', 'clients')],
    [cuenta((r) => /^proyectos\/[^/]+\//.exec(r)?.[0]), di('proyecto', 'project'), di('proyectos', 'projects')],
    [cuenta(de('mensajes')), di('mensaje', 'message'), di('mensajes', 'messages')],
    [
      cuenta(de('entregas', 9)),
      di('documento terminado', 'finished document'),
      di('documentos terminados', 'finished documents'),
    ],
    [cuenta(de('conocimiento')), di('nota', 'note'), di('notas', 'notes')],
  ]
    .filter(([n]) => n)
    .map((x) => varios(...x))
    .join(', ');
}

async function principal() {
  encontrarRaiz([process.cwd()]); // para que hasta un error en las opciones salga en su idioma
  const { banderas, posicionales } = leerArgumentos(process.argv.slice(2), {
    sinValor: ['sin-abrir', 'ver', 'si-toca', 'con-programas'],
    conValor: ['en', 'gana'],
  });
  const raiz = encontrarRaiz([banderas.raiz]);
  if (!raiz) throw new Error(di('no encontré la carpeta de Atajo', "I couldn't find the Atajo folder"));
  pedirPantalla(); // allá, lo suyo ya se guarda solo en su repositorio
  const [orden = 'hacer', cual] = posicionales;

  if (banderas['si-toca']) {
    if (yaToca(raiz)) hacerCopia(raiz, { sola: true });
    return;
  }
  if (orden === 'hacer') {
    const r = hacerCopia(raiz, { en: banderas.en });
    console.log(
      di(
        `Copia lista y revisada: ${r.ruta}\n${varios(r.archivos, 'archivo', 'archivos')}, ${pesa(r.bytes)}.`,
        `Backup ready and checked: ${r.ruta}\n${varios(r.archivos, 'file', 'files')}, ${pesa(r.bytes)}.`,
      ),
    );
    for (const x of r.fuera)
      console.log(di(`No va en la copia: ${x.nombre} (${x.porque}).`, `Not in the backup: ${x.nombre} (${x.porque}).`));
    if (r.sueltos)
      console.log(
        di(
          `También ${r.sueltos === 1 ? 'va un archivo que estaba suelto' : `van ${r.sueltos} archivos que estaban sueltos`} en la carpeta principal. En la copia ${r.sueltos === 1 ? 'queda' : 'quedan'} en la bandeja.`,
          `It also has ${r.sueltos === 1 ? 'one file that was loose' : `${r.sueltos} files that were loose`} in the main folder. In the backup ${r.sueltos === 1 ? "it's" : "they're"} in the inbox.`,
        ),
      );
    if (r.claves.length)
      console.log(
        di(
          `Ojo: adentro ${r.claves.length === 1 ? 'va' : 'van'} ${lista(r.claves)}, que ${r.claves.length === 1 ? 'parece guardar' : 'parecen guardar'} claves. Quien abra la copia las ve. Díselo antes de que la suba a la nube o la lleve en una USB.`,
          `Heads up: it includes ${lista(r.claves)}, which ${r.claves.length === 1 ? 'looks' : 'look'} like ${r.claves.length === 1 ? 'it holds' : 'they hold'} passwords. Anyone who opens the backup can see them. Tell them before they put it in the cloud or on a USB drive.`,
        ),
      );
    console.log(
      r.enLaNube
        ? di(
            `Está en su ${r.enLaNube}: si está prendido, ya queda también fuera de este computador.`,
            `It's in their ${r.enLaNube}: if syncing is on, it's also saved outside this computer.`,
          )
        : di(
            'Está en este mismo computador. Dile que la guarde también en otra parte: una USB, o la nube que ya use.',
            "It's on this same computer. Ask them to keep a copy somewhere else too: a USB drive, or the cloud they already use.",
          ),
    );
    if (!banderas['sin-abrir']) await mostrarEnCarpeta(r.ruta);
    return;
  }
  if (orden === 'semanal' || orden === 'manual') {
    cadaSemana(raiz, orden === 'semanal');
    if (orden === 'semanal') hacerCopia(raiz, { sola: true });
    console.log(
      orden === 'semanal'
        ? di(
            `Listo: se hace sola cada semana, en ${path.dirname(ultimaCopia(raiz).ruta)}, y se guardan las últimas cuatro. La primera ya quedó.`,
            `Done: it now runs by itself every week, in ${path.dirname(ultimaCopia(raiz).ruta)}, and keeps the last four. The first one is already there.`,
          )
        : di('Listo: ya no se hace sola.', "Done: it won't run by itself anymore."),
    );
    return;
  }
  if (orden !== 'traer')
    throw new Error(
      di(
        `no conozco "${orden}". Hay: hacer, semanal, manual y traer`,
        `I don't know "${orden}". There's: hacer, semanal, manual, and traer`,
      ),
    );
  if (banderas.gana && !['copia', 'aqui'].includes(banderas.gana))
    throw new Error(
      di(
        '--gana es copia (vale lo que viene) o aqui (vale lo que hay)',
        '--gana is copia (keep what comes in) or aqui (keep what is here)',
      ),
    );
  const titulo = enSuTrato(raiz, {
    es: 'Escoge tu copia de Atajo',
    usted: 'Escoja su copia de Atajo',
    en: 'Choose your Atajo backup',
  });
  const fuente = cual ?? pedirArchivos(titulo)[0];
  if (!fuente) {
    console.log(
      di(
        'Cerró la ventana sin escoger. No se trajo nada.',
        'The window was closed without choosing. Nothing was brought in.',
      ),
    );
    return;
  }
  if (!fs.existsSync(fuente)) throw new Error(di(`no encontré ${fuente}`, `I couldn't find ${fuente}`));
  const r = traerCopia(raiz, path.resolve(fuente), {
    gana: banderas.gana,
    ver: banderas.ver,
    conProgramas: banderas['con-programas'],
  });
  // Las skills y los programas, por su nombre. Lo demás, por el proyecto o la carpeta donde viene
  const vienen = [
    ...new Set(
      r.corren.map((x) => {
        const p = x.split('/');
        return /^(?:\.claude|scripts|plantillas)\//.test(x)
          ? p[p[0] === '.claude' ? 2 : 1]
          : p.slice(0, Math.min(p.length - 1, 3)).join('/');
      }),
    ),
  ];
  const otraVez = `node scripts/copia.mjs traer '${fuente}' --con-programas${banderas.gana ? ` --gana ${banderas.gana}` : ''}`;
  const programas =
    vienen.length && (r.hecho || !r.distintos.length)
      ? di(
          `No traje lo que puede correr algo en este computador: ${lista(vienen)}. Pregúntale a la persona si esa copia la hizo ella. Si dice que sí: ${otraVez}. Si se la mandaron, déjalo así.`,
          `I left out what could run something on this computer: ${lista(vienen)}. Ask the person if they made that backup themselves. If they say yes: ${otraVez}. If someone sent it to them, leave it like this.`,
        )
      : '';
  if (!r.hecho) {
    const nuevos = resumen(r.nuevos) ? ` (${resumen(r.nuevos)})` : '';
    console.log(
      di(
        `Trae ${varios(r.nuevos.length, 'archivo que aquí no está', 'archivos que aquí no están')}${nuevos}; ${r.iguales} ya están iguales.`,
        `It brings ${varios(r.nuevos.length, "file that isn't here", "files that aren't here")}${nuevos}; ${r.iguales} already match.`,
      ),
    );
    if (r.distintos.length) {
      const dia = (d) =>
        d.toLocaleString(region(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      const cuales = r.distintos
        .slice(0, 12)
        .map((d) =>
          di(
            `- ${d.rel}: el de la copia es del ${dia(d.copia)}; el de aquí, del ${dia(d.aqui)}`,
            `- ${d.rel}: the backup one is from ${dia(d.copia)}; the one here, from ${dia(d.aqui)}`,
          ),
        )
        .join('\n');
      console.log(
        di(
          `${varios(r.distintos.length, 'es distinto', 'son distintos')} en los dos lados:\n${cuales}`,
          `${varios(r.distintos.length, 'file differs', 'files differ')} between the two sides:\n${cuales}`,
        ),
      );
      console.log(
        di(
          `${banderas.ver ? '' : 'Todavía no traje nada. '}Pregúntale, sin nombrarle archivos, si vale lo de la copia o lo de este computador, y repite con el archivo y --gana copia (o aqui): node scripts/copia.mjs traer '${fuente}' --gana copia\nLo que se cambie queda aparte, no se pierde.`,
          `${banderas.ver ? '' : "I haven't brought anything in yet. "}Without naming files, ask the person whether to keep the backup's version or this computer's, and run it again with the file and --gana copia (or aqui): node scripts/copia.mjs traer '${fuente}' --gana copia\nAnything that gets replaced is set aside, not lost.`,
        ),
      );
    }
    if (programas) console.log(programas);
    return;
  }
  crearDatosFaltantes(raiz);
  sincronizar(raiz);
  const trajo = r.nuevos.length + (banderas.gana === 'copia' ? r.distintos.length : 0);
  const queTrajo = resumen(r.nuevos) ? ` (${resumen(r.nuevos)})` : '';
  const { nombre, conocida } = leerPersona(raiz);
  const deQuien = conocida
    ? di(
        ` Es lo de ${nombre}: si no es quien te escribe, díselo.`,
        ` It belongs to ${nombre}: if that isn't who is writing to you, say so.`,
      )
    : '';
  console.log(
    trajo
      ? di(
          `Traído: ${varios(trajo, 'archivo', 'archivos')}${queTrajo}. ${r.iguales} ya estaban iguales.${deQuien}`,
          `Brought in: ${varios(trajo, 'file', 'files')}${queTrajo}. ${r.iguales} already matched.${deQuien}`,
        )
      : di('Todo lo de esa copia ya estaba aquí.', 'Everything in that backup was already here.'),
  );
  if (r.aparte)
    console.log(di(`Lo que había antes quedó en ${r.aparte}.`, `What was there before is now in ${r.aparte}.`));
  if (r.fuera.length)
    console.log(di(`No traje, por seguridad: ${lista(r.fuera)}.`, `For safety, I didn't bring in: ${lista(r.fuera)}.`));
  if (programas) console.log(programas);
  if (trajo)
    console.log(
      di(
        `Lee ahora ${lugar(raiz, 'perfil/manual.md')} y ${lugar(raiz, 'bitacora/ahora.md')}: esta conversación empezó sin ellos. No le hagas las preguntas del arranque.`,
        `Now read ${lugar(raiz, 'perfil/manual.md')} and ${lugar(raiz, 'bitacora/ahora.md')}: this conversation started without them. Don't ask the kickoff questions.`,
      ),
    );
}

if (esEjecucionDirecta(import.meta.url))
  principal().catch((e) => {
    console.error(di(`No pude: ${e.message}`, `I couldn't: ${e.message}`));
    process.exitCode = 1;
  });
