#!/usr/bin/env node
// Hook UserPromptSubmit de Atajo: corre cuando la persona manda un mensaje, antes de que Claude lo lea.
//
// 1. "Ya entregué el informe": si es claro cuál pendiente es (lib/hecho.mjs), lo cierra aquí mismo y se lo cuenta a Claude. La lista
//    queda bien aunque Claude no se acuerde o se acabe el cupo. Se devuelve con `node scripts/anotar.mjs --deshacer`.
// 2. Si sus listas o sus archivos cambiaron por otro lado desde la última respuesta (marcó algo en su tablero, soltó un archivo,
//    corrigió su Excel), le pasa cómo quedaron (lib/vista.mjs).
// 3. Lo que dijo se guarda con lo que Atajo le conteste (lib/hablado.mjs), para encontrarlo otro día.
// 4. «Piénsalo bien»: se lo recuerda, con cómo dejarlo así siempre (esfuerzo.mjs).
// 5. «Firmo», «para» y «sigue», sobre lo que Atajo lleva hasta producción o hace solo cada tanto (lib/firmas.mjs, lib/produccion.mjs y
//    lib/encargos.mjs): lo atiende el programa y no Claude, porque un sí solo lo da ella. Lo que firmó se le muestra tal como quedó.
// 6. Si algo de eso terminó mientras hablaban, se lo cuenta a Claude.
// 7. «Llévalo a producción sin preguntarme, que me voy», o varias cosas en vivo: le recuerda que la firma va primero, y lo apunta
//    para la guardia (lib/pide-subir.mjs). «Déjamelo en un PR»: con qué skill se hace.
// 8. Cómo contestar, en tres frases. El manual lo dice completo, pero se lee una vez, al empezar: pegado al mensaje se cumple.
//
// Lo demás casi siempre está callado. Nunca frena un mensaje: si algo falla, sigue como si no existiera y queda en lib/fallas.mjs.
// Con una excepción: si no se pudo guardar un «firmo» o un «para», la persona se entera ahí mismo.
//
// Uso manual: echo '{"prompt":"ya entregué el informe","cwd":"."}' | node scripts/al-escribir.mjs

import fs from 'node:fs';
import path from 'node:path';
import { comoPiensa, pideMas, pideMenos } from './esfuerzo.mjs';
import { deAUno, encontrarRaiz, esEjecucionDirecta, leerStdinJson } from './lib/comun.mjs';
import { apuntarFalla } from './lib/fallas.mjs';
import { oir } from './lib/hablado.mjs';
import { diceQueYa, losQueYaEstan } from './lib/hecho.mjs';
import { DICE_FIRMO, leerFirma } from './lib/firmas.mjs';
import { di } from './lib/idiomas.mjs';
import { leerPrioridades } from './lib/persona.mjs';
import { apuntarQueVaPorFirma, avisoDeLaFirma, avisoDelPr, pideSubirSola, pideUnPr } from './lib/pide-subir.mjs';
import { leerListas } from './lib/semana.mjs';
import { apuntarPedidos, archivosQueCambiaron, cambiaron, comoVan, marcarVista } from './lib/vista.mjs';

/** Lo que hay que contarle a Claude antes de que lea ese mensaje, o ''. */
export async function alEscribir(raiz, { prompt = '', session_id: sesion = '' } = {}, ahora = new Date()) {
  const cambio = cambiaron(raiz, sesion, ahora); // antes de cerrar nada: lo que se cierra aquí ya se le cuenta aparte
  const { cola, suyas } = leerListas(raiz, ahora);
  const hechos = losQueYaEstan(prompt, [...cola, ...suyas]);
  const dice = [];
  if (hechos.length) {
    const { anotar, avisoDeMeta } = await import('./anotar.mjs');
    const cuales = hechos.map((x) => x.texto).join('; ');
    deAUno(raiz, () =>
      anotar(
        raiz,
        { que: [`${di('Hecho', 'Done')}: ${cuales}`], cierra: hechos.map((x) => x.escrito), frentes: [] },
        ahora,
      ),
    );
    dice.push(
      di(
        `Acaba de decir que esto ya está, y Atajo ya lo cerró en su lista: ${cuales}. No lo cierres otra vez ni se lo vuelvas a nombrar como pendiente. Si no era eso: \`node scripts/anotar.mjs --deshacer\`.`,
        `They just said this is done, and Atajo already closed it in their list: ${cuales}. Don't close it again or bring it up as pending. If that's not what they meant: \`node scripts/anotar.mjs --deshacer\`.`,
      ),
    );
    const meta = avisoDeMeta(`${prompt}; ${cuales}`, leerPrioridades(raiz));
    if (meta) dice.push(`${meta[0].toUpperCase()}${meta.slice(1)}.`);
  } else if (diceQueYa(prompt)) {
    dice.push(
      di(
        'Parece decir que algo ya está. Si es de su lista o de lo que acaban de hablar, ciérralo en este turno con `--cierra` y no se lo vuelvas a nombrar.',
        "They seem to be saying something is done. If it's on their list or what you were just talking about, close it this turn with `--cierra` and don't bring it up again.",
      ),
    );
  }
  if (hechos.length || cambio) dice.push(comoVan(raiz, ahora));
  const suyos = await archivosQueCambiaron(raiz, sesion);
  if (suyos) dice.push(suyos);
  if (pideMas(prompt))
    dice.push(
      di(
        'Pide que lo pienses más: haz la cuenta o la comprobación dos veces y mira qué puede salir mal, antes de contestar. Si dice que siempre lo quiere así: `node scripts/esfuerzo.mjs mucho`.',
        "They're asking you to think harder: run the numbers or the check twice and look at what could go wrong, before you answer. If they say they always want it like that: `node scripts/esfuerzo.mjs deep`.",
      ),
    );
  else if (pideMenos(prompt) && comoPiensa(raiz) !== 'justo')
    dice.push(
      di(
        'Tiene a Atajo pensando de más en todo. Para que vuelva a contestar rápido: `node scripts/esfuerzo.mjs justo`.',
        'They have Atajo thinking hard about everything. To make it quick again: `node scripts/esfuerzo.mjs light`.',
      ),
    );
  if (pideSubirSola(prompt)) dice.push(avisoDeLaFirma());
  else if (pideUnPr(prompt)) dice.push(avisoDelPr());
  apuntarQueVaPorFirma(raiz, sesion, prompt);
  marcarVista(raiz, sesion, ahora);
  apuntarPedidos(raiz, prompt);
  return dice.join('\n');
}

/** Pidió un largo («en 3 renglones», «con detalle») o llamó una skill: eso manda. A un «gracias» tampoco le hace falta. */
const OTRO_LARGO =
  /^\s*\/|(?<!\p{L})(?:(?:con|m[aá]s) detalles?|detallad[oa]|paso a paso|expl[ií]came|a fondo|m[aá]s larg[oa]|rengl[oó]n(?:es)?|p[aá]rrafos?|(?:\d+|un[oa]s?|dos|tres|cinco|diez) (?:l[ií]neas?|frases?|palabras)|step by step|(?:in|more) detail|explain|longer|paragraphs?|(?:\d+|one|two|three|five|ten) (?:lines?|sentences?|words?))(?!\p{L})/iu;
export const comoContestar = (prompt) =>
  typeof prompt !== 'string' || prompt.trim().split(/\s+/, 3).length < 3 || OTRO_LARGO.test(prompt.slice(0, 4000))
    ? ''
    : di(
        'Si no te ha pedido otra cosa: unas 40 palabras, hasta 80 si son varias preguntas; aparte va lo que escribas para otra persona o en un documento. Primero la respuesta. Enseguida, de dónde sale, con sus números: «4 noches de 75.000», «5 días hábiles, según la política». Un solo aviso.',
        'Unless they asked for something else: about 40 words, up to 80 if they asked several things, not counting what you write for someone else or in a document. The answer first. Right after it, where it comes from, with its numbers: "4 nights at 75", "5 working days, per the policy". One heads-up at most.',
      );

async function principal() {
  if (process.env.ATAJO_SOLO) return; // lo hace solo a la hora que ella firmó: este mensaje no lo escribió ella
  const entrada = await leerStdinJson();
  const raiz = encontrarRaiz([entrada.cwd]);
  if (!raiz) return;
  const firma = await loDeLasFirmas(raiz, entrada); // de primero: es lo único de aquí que no puede fallar por culpa de otra cosa
  try {
    oir(raiz, { sesion: entrada.session_id, texto: entrada.prompt });
  } catch (e) {
    apuntarFalla(raiz, 'al-escribir, oir', e);
  }
  const callada = (donde) => (e) => {
    apuntarFalla(raiz, `al-escribir, ${donde}`, e);
    return '';
  };
  const solo = fs.existsSync(path.join(raiz, '.atajo', 'cada.json'))
    ? await import('./lib/encargos.mjs').then((m) => m.mientrasHablan(raiz)).catch(callada('encargos'))
    : '';
  const dice = [
    firma.dice,
    solo,
    await alEscribir(raiz, entrada).catch(callada('listas')),
    comoContestar(entrada.prompt),
  ]
    .filter(Boolean)
    .join('\n');
  if (dice)
    console.log(
      JSON.stringify({
        ...(firma.muestra ? { systemMessage: firma.muestra } : { suppressOutput: true }),
        hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: dice },
      }),
    );
}

/** Casi nunca hay nada firmado: solo entonces se carga lo demás. */
async function loDeLasFirmas(raiz, entrada) {
  if (!leerFirma(raiz, 'produccion') && !(DICE_FIRMO.test(entrada.prompt ?? '') && leerFirma(raiz, 'pendiente')))
    return {};
  try {
    return await (await import('./lib/produccion.mjs')).alOirla(raiz, entrada);
  } catch (e) {
    apuntarFalla(raiz, 'al-escribir, firmas', e);
    return String(entrada.prompt).trim().length < 60 ? noQuedo(e) : {}; // «firmo» y «para» son cortos: lo demás no tocaba la lista
  }
}

/** Escribió «firmo», «para» o «sigue» y no se pudo guardar. Callarlo sería dejarla creer que sí. */
const noQuedo = (e) => ({
  muestra: di(
    `Atajo no pudo guardar lo que acabas de escribir sobre la lista firmada (${e.message}). Escríbelo otra vez.`,
    `Atajo couldn't save what you just wrote about the signed list (${e.message}). Type it again.`,
  ),
  dice: di(
    'Si acaba de escribir «firmo», «para» o «sigue», no quedó guardado: díselo en una frase, pídele que lo escriba otra vez y no sigas ' +
      'con la lista hasta entonces.',
    'If they just typed "I sign", "stop" or "go on", it was not saved: tell them in one sentence, ask them to type it again, and ' +
      "don't go on with the list until then.",
  ),
});

if (esEjecucionDirecta(import.meta.url)) principal().catch((e) => apuntarFalla(encontrarRaiz(), 'al-escribir', e)); // es una ayuda: nunca frena lo que ella escribe
