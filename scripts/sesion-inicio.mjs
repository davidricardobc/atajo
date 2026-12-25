#!/usr/bin/env node
// Hook SessionStart de Atajo (también sirve para /retomar a mano).
//
// 1. Si los datos siguen sueltos en la raíz (versiones de antes de la 1.0), los junta en mis-cosas/. Después crea los que
//    falten desde plantillas/datos/. Nunca pisa ni borra lo que existe.
// 2. Escribe la marca de inicio de sesión en .atajo/sesion.json (la usa el hook Stop).
// 3. Saluda a la persona (lib/saludo.mjs) y le pasa al modelo lo que necesita saber (lib/inicio.mjs): la fecha con su día, lo que
//    dicen los archivos de la persona, lo que vale hoy, en qué va cada cosa y lo que sigue.
// Lo que sale por stdout entra como contexto de la sesión. Nunca falla: si algo falta, lo dice.
//
// 4. En una sesión de la nube (lib/nube.mjs) lo primero es traer lo suyo de su repositorio privado. En su computador, si usa la nube, se
//    pone al día aparte.
//
// 5. Si hay algo programado (lib/encargos.mjs), cuenta lo que quedó listo mientras ella no estaba y pone a hacer lo que se pasó.
//    Cuando el que abre es ese mismo programa (ATAJO_SOLO), solo pasa los datos: no es una visita de ella.
//
// Son dos hooks a la vez: este, con el hilo, y el mismo con --archivos, que solo lee y pasa lo que dicen los archivos de la persona.
// Claude Code recibe hasta 10.000 letras de cada uno. A mano sale todo junto.
//
// Uso manual: node scripts/sesion-inicio.mjs [--raiz <carpeta>] [--solo-datos]

import fs from 'node:fs';
import path from 'node:path';
import {
  crearDatosFaltantes,
  encontrarRaiz,
  escribirMarcaSesion,
  esEjecucionDirecta,
  fechaHoy,
  leerArgumentos,
  leerKit,
  leerMarcaSesion,
  leerStdinJson,
  leerTexto,
  recordarAjustes,
} from './lib/comun.mjs';
import { enLaNube } from './lib/abrir.mjs';
import { marcarArranque } from './lib/charla.mjs';
import { apuntarFalla } from './lib/fallas.mjs';
import { leerFirma } from './lib/firmas.mjs';
import { di, enIngles, hablarComo } from './lib/idiomas.mjs';
import {
  anotarDichos,
  anotarOferta,
  armarArchivos,
  armarInicio,
  faltaComoHablarme,
  TOPE,
  yaPropuesto,
} from './lib/inicio.mjs';
import { lugar, rutaDe } from './lib/lugares.mjs';
import { armarSaludo } from './lib/saludo.mjs';
import { marcarVista } from './lib/vista.mjs';
import { mudar, quedaAlgoSuelto } from './mudanza.mjs';

/** Lo que hay que saber la primera vez que se abre después de la mudanza. El manual va aquí: CLAUDE.md lo buscó antes de que llegara. */
export function contarMudanza(raiz, { pasaron, esperan, dobles }) {
  if (!pasaron.length) return '';
  const cajon = path.posix.dirname(lugar(raiz, 'perfil'));
  const manual = lugar(raiz, 'perfil/manual.md');
  const pares = dobles.map(([a, b]) => `\`${a}\` ${di('y', 'and')} \`${b}\``).join('; ');
  return [
    di(
      `Con esta versión, lo de la persona quedó junto en \`${cajon}/\` (antes estaba suelto en la raíz). No se borró nada. Díselo en una línea, sin tecnicismos, y ofrécele poner el ícono de Atajo en su escritorio para abrirlo con doble clic (\`node scripts/icono.mjs\`).`,
      `With this version, everything of theirs is together in \`${cajon}/\` (it used to sit loose in the root). Nothing was deleted. Tell them in one line, in plain words, and offer to put the Atajo icon on their desktop so it opens with a double click (\`node scripts/icono.mjs\`).`,
    ),
    ...(dobles.length
      ? [
          di(
            `De esto había dos versiones y se guardaron las dos. Ofrécele compararlas: ${pares}.`,
            `There were two versions of these and both were kept. Offer to compare them: ${pares}.`,
          ),
        ]
      : []),
    ...(esperan.length
      ? [
          di(
            `Seguían abiertos en otro programa: ${esperan.join(', ')}. Ya hay copia en su sitio nuevo.`,
            `These were open in another program: ${esperan.join(', ')}. There is already a copy in the new place.`,
          ),
        ]
      : []),
    ...(fs.existsSync(path.join(raiz, manual))
      ? [
          `${di('Este es su manual', 'This is their manual')}, \`${manual}\`:`,
          leerTexto(path.join(raiz, manual)).trim().slice(0, 4000),
        ]
      : []),
  ].join('\n');
}

async function principal() {
  const { banderas } = leerArgumentos(process.argv.slice(2), { sinValor: ['solo-datos', 'archivos'] });
  // --solo-datos se corre a mano (lo usa /arranque): no hay datos de un hook que esperar.
  const entrada = banderas['solo-datos'] ? {} : await leerStdinJson();
  const raiz = encontrarRaiz([banderas.raiz, entrada.cwd]);
  if (!raiz) {
    console.log('Atajo: no encontré kit.json hacia arriba. Abre Claude Code en la carpeta del kit o corre /arranque.');
    return;
  }
  if (banderas.archivos) {
    if (entrada.source === 'resume' && process.env.ATAJO_SIGUE) return; // siguió la conversación desde el tablero: ya los tiene
    if (enLaNube()) await (await import('./lib/nube.mjs')).esperarLoSuyo(raiz);
    for (let k = 0; k < 20 && quedaAlgoSuelto(raiz); k++)
      await new Promise((r) => {
        setTimeout(r, 150);
      }); // el otro hook los está juntando
    const suyos = armarArchivos(raiz);
    if (suyos)
      console.log(
        entrada.hook_event_name
          ? JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: suyos } })
          : suyos,
      );
    return;
  }
  const origen = entrada.source || (entrada.hook_event_name ? 'hook' : 'manual');
  if (process.env.ATAJO_SOLO) {
    console.log(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'SessionStart',
          additionalContext: armarInicio(raiz, { origen, solo: true, tope: TOPE }),
        },
      }),
    );
    return;
  }
  let nube = '';
  if (!banderas['solo-datos'] && (enLaNube() || leerFirma(raiz, 'nube'))) {
    const { alAbrir, alDiaAparte, enSuComputador } = await import('./lib/nube.mjs');
    if (enLaNube()) nube = alAbrir(raiz);
    else {
      nube = enSuComputador(raiz);
      await alDiaAparte(raiz, { conAtajo: true });
    }
  }
  let mudanza = '';
  if (quedaAlgoSuelto(raiz)) {
    try {
      mudanza = contarMudanza(raiz, mudar(raiz));
    } catch (error) {
      mudanza = di(
        `No alcancé a juntar lo de la persona en una sola carpeta: ${error.message}. Nada se perdió y todo funciona igual; se intenta otra vez al abrir.`,
        `Their things could not be put together in one folder: ${error.message}. Nothing was lost and everything still works; it will be tried again next time.`,
      );
    }
  }
  // Las carpetas van en el idioma de las skills. Si algo quedó a medias (un archivo abierto, una actualización a mano), se termina aquí.
  const idioma = await import('./idioma.mjs');
  try {
    if (idioma.repararIdioma(raiz)) hablarComo(raiz);
  } catch {
    /* se intenta otra vez al abrir */
  }
  if (idioma.carpetasAlReves(raiz)) {
    try {
      idioma.cambiarCarpetas(raiz, enIngles(raiz) ? 'en' : 'es');
    } catch {
      /* se intenta otra vez al abrir */
    }
  }
  const creados = crearDatosFaltantes(raiz).filter((x) => !enLaNube() || !/(?:LEEME|README)\.txt$/.test(x)); // ese no viaja: allá siempre se crea
  recordarAjustes(raiz);
  if (!banderas['solo-datos'] && !enLaNube() && leerKit(raiz).copia === 'semanal')
    await (await import('./lib/copia.mjs')).copiarSiToca(raiz).catch(() => {});
  if (banderas['solo-datos']) {
    if (mudanza) console.log(mudanza);
    console.log(
      creados.length
        ? `${di('Datos creados', 'Starter files created')}: ${creados.join(', ')}.`
        : di('Los datos ya estaban completos.', 'All the starter files were already there.'),
    );
    return;
  }
  if (process.env.ATAJO_CHARLA) marcarArranque(raiz, process.env.ATAJO_CHARLA); // el tablero sabe que ya abrió
  if (origen === 'resume' && process.env.ATAJO_SIGUE) return; // La persona siguió la conversación desde el tablero: esto ya está dicho.
  const desde = Date.parse(leerMarcaSesion(raiz)?.inicio ?? '') || 0;
  // Una compactación no es una sesión nueva: la marca de inicio se conserva.
  if (origen !== 'compact') escribirMarcaSesion(raiz, { sessionId: entrada.session_id, origen });
  const callada = (donde, queda) => (e) => {
    apuntarFalla(raiz, `sesion-inicio, ${donde}`, e);
    return queda;
  };
  const firmado = leerFirma(raiz, 'produccion')
    ? await import('./lib/produccion.mjs')
        .then((m) => m.alEmpezar(raiz, entrada.session_id))
        .catch(callada('lo firmado', ''))
    : '';
  // Casi nadie tiene algo programado: solo entonces se carga lo demás
  const hayProgramado =
    origen !== 'compact' &&
    !enLaNube() &&
    [
      path.join(raiz, '.atajo', 'cada.json'),
      path.join(raiz, '.atajo', 'firmas', 'cada.json'),
      rutaDe(raiz, 'bitacora/solo'),
    ].some((x) => fs.existsSync(x));
  const solo = hayProgramado
    ? await import('./lib/encargos.mjs').then((m) => m.alAbrir(raiz)).catch(callada('los encargos', {}))
    : {};
  const aparte = [!enLaNube() && nube, solo.contexto, mudanza, firmado].filter(Boolean);
  const contexto = [
    armarInicio(raiz, {
      origen,
      creados,
      desde,
      ...(enLaNube() && { nube }),
      ...(entrada.hook_event_name && { tope: TOPE - aparte.reduce((n, x) => n + x.length + 2, 0) }),
    }),
    ...aparte,
  ].join('\n\n');
  // Como hook, además del contexto para el modelo, un saludo que solo ve la persona. A mano, el texto y ya.
  const saludo =
    entrada.hook_event_name && ['startup', 'clear'].includes(origen)
      ? armarSaludo(raiz, { desde, enIngles: enIngles(raiz), kit: leerKit(raiz), listo: solo.filas })
      : '';
  console.log(
    entrada.hook_event_name
      ? JSON.stringify({
          ...(saludo ? { systemMessage: saludo } : {}),
          hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: contexto },
        })
      : contexto,
  );
  marcarVista(raiz, entrada.session_id);
  if (entrada.hook_event_name) {
    anotarDichos(raiz);
    anotarOferta(raiz);
  }
  if (faltaComoHablarme(raiz)) {
    fs.mkdirSync(path.join(raiz, '.atajo'), { recursive: true });
    fs.writeFileSync(yaPropuesto(raiz), `${fechaHoy()}\n`);
  }
}

if (esEjecucionDirecta(import.meta.url)) {
  principal().catch((error) => {
    apuntarFalla(encontrarRaiz(), 'sesion-inicio', error);
    console.log(
      di(
        `Atajo: el inicio de sesión falló sin bloquear nada: ${error.message}`,
        `Atajo: the start of the session failed, without blocking anything: ${error.message}`,
      ),
    );
  });
}
