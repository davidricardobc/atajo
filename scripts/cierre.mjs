#!/usr/bin/env node
// Hook Stop, StopFailure, Notification, PreCompact, SubagentStop y PermissionRequest de Atajo.
//
// Stop: si durante ESTA sesión (desde la marca de .atajo/sesion.json) cambió algún archivo
// del kit o de la bitácora de trabajo después del último punto de retorno (bitacora/ahora.md),
// lo deja en el diario él mismo (lib/rastro.mjs): la persona no espera una vuelta más por eso. Si pasa tres veces
// seguidas sin que Claude anote nada, sale con código 2 y le pide el punto de retorno: un trabajo largo sí lo necesita.
// stop_hook_active evita el bucle. No bloquea si el último mensaje termina en pregunta
// (el agente está esperando a la persona) ni si no hay marca de sesión.
// Además guarda solo lo que hablaron (lib/hablado.mjs) y lo que Atajo escribió para otra gente (lib/borradores.mjs): la cotización
// que dio de palabra y el correo de ayer tienen que aparecer mañana.
// En la misma vuelta corre las reglas que se revisan solas (scripts/chequeos.mjs), si la persona prendió alguna.
//
// Con una lista firmada para llevar hasta producción (lib/produccion.mjs), además: en Stop, si queda algo por hacer, no se detiene y sigue
// con lo que falta, y cuando termina, lo que avisó el revisor llega a la persona aunque Claude no lo cuente; en SubagentStop apunta el veredicto del guardián; y en PermissionRequest espera a que la persona conteste, con el
// permiso en la pantalla. Si en tres minutos nadie contesta, dice que no, lo deja apuntado y el trabajo sigue.
//
// PreCompact: anota en el diario del día "compactación a las HH:MM" y deja seguir.
//
// Cuando Atajo hace solo algo programado (ATAJO_SOLO, lib/encargos.mjs) no es una visita de ella: en Stop solo se mira que haya contestado, porque
// su último mensaje es el resultado, y se guarda lo que escribió para otra gente.
//
// PostToolUse de una orden con --ya-conteste: en su página, Atajo contesta y guarda en un solo mensaje. Si quedó guardado, hace aquí
// lo mismo que en Stop y termina el turno (continue: false): la persona no espera una vuelta más solo para que Claude diga "listo".
//
// En una conversación que se abrió desde el tablero (ATAJO_CHARLA), además le deja a la página lo que Atajo contestó (Stop),
// que no pudo contestar (StopFailure) o que está esperando un permiso en su ventana (Notification).
//
// Uso manual: node scripts/cierre.mjs [--raiz <carpeta>] [--evento Stop|PreCompact]

import fs from 'node:fs';
import path from 'node:path';
import {
  leerStdinJson,
  encontrarRaiz,
  leerKit,
  listarArchivos,
  rutaRelativa,
  perfilSinLlenar,
  fechaHoy,
  horaAhora,
  anotarEnDiario,
  leerArgumentos,
  esEjecucionDirecta,
  leerMarcaSesion,
  terminaEnPregunta,
  terminaAhi,
  plano,
} from './lib/comun.mjs';
import { enLaNube } from './lib/abrir.mjs';
import { finalDe, partes } from './lib/conversacion.mjs';
import { apuntarFalla } from './lib/fallas.mjs';
import { preguntarAGit } from './lib/git.mjs';
import { comprobarLoQueDura, leerFirma } from './lib/firmas.mjs';
import { di } from './lib/idiomas.mjs';
import { CARPETAS_DATOS, esIndice, lugar, porDentro, rutaDe } from './lib/lugares.mjs';
import { dejarRastro, ultimoRastro } from './lib/rastro.mjs';
import { nombreEsSecreto } from './lib/secretos.mjs';
import { revisarSesion, mensajeDeChequeos } from './chequeos.mjs';

// Lo que no exige punto de retorno: la bitácora misma, lo que la persona edita a su ritmo
// (perfil, decisiones, entrevistas, clientes), lo que deja o recoge, lo archivado, lo generado y la copia para Codex.
export const FUERA_DEL_CHEQUEO = [
  'bitacora',
  'archivo',
  'perfil',
  'entrevistas',
  'clientes',
  'decisiones',
  'bandeja',
  'entregas',
  'AGENTS.md',
  'conocimiento/indice.md',
  'ajustes.json',
  'CLAUDE.local.md',
];

// Carpetas de datos que sí se revisan aunque git las ignore (son trabajo de la sesión).
const DATOS_REVISADOS = CARPETAS_DATOS.filter((c) => !FUERA_DEL_CHEQUEO.includes(c.split('/')[0]));

/** Archivos que git ignora (fuera de las carpetas de datos). Vacío si no hay git. */
export function ignoradosPorGit(raiz) {
  const ignorados = new Set();
  const dice = preguntarAGit(raiz, ['ls-files', '--others', '--ignored', '--exclude-standard', '-z']) ?? '';
  for (const ruta of dice.split('\0')) if (ruta) ignorados.add(ruta.replace(/\\/g, '/'));
  return ignorados;
}

function dentroDeDatos(relativa) {
  return DATOS_REVISADOS.some((c) => relativa === c || relativa.startsWith(`${c}/`));
}

/**
 * Archivos modificados después de ahora.md y dentro de la sesión actual, más recientes primero.
 * Sin marca de sesión no hay evidencia de que el cambio sea de esta sesión: no se cuenta nada.
 * No cuentan: secretos, archivos ignorados por git fuera de las carpetas de datos y .claude/settings.local.json.
 */
export function cambiosDespuesDelRetorno(raiz, { toleranciaMs = 5000, inicioSesionMs = null, ignorados = null } = {}) {
  const rutaAhora = rutaDe(raiz, 'bitacora/ahora.md');
  if (!fs.existsSync(rutaAhora)) return { existeAhora: false, cambios: [] };
  if (inicioSesionMs === null) return { existeAhora: true, cambios: [] };
  const limite = Math.max(
    fs.statSync(rutaAhora).mtimeMs + toleranciaMs,
    ultimoRastro(raiz).cuando + toleranciaMs,
    inicioSesionMs,
  );
  const fueraPorGit = ignorados || ignoradosPorGit(raiz);
  const cambios = [];
  for (const archivo of listarArchivos(raiz, { excluir: FUERA_DEL_CHEQUEO.map((c) => lugar(raiz, c)) })) {
    const relativa = rutaRelativa(raiz, archivo);
    if (esIndice(relativa)) continue;
    if (nombreEsSecreto(relativa)) continue;
    if (fueraPorGit.has(relativa) && !dentroDeDatos(porDentro(relativa))) continue;
    const mtime = fs.statSync(archivo).mtimeMs;
    if (mtime > limite) cambios.push({ ruta: relativa, mtime });
  }
  cambios.sort((a, b) => b.mtime - a.mtime);
  return { existeAhora: true, cambios };
}

const SEGUIDOS = 3;
const quedoGuardado = (cambios) =>
  `${di('Se guardó', 'Saved')}: ${cambios
    .slice(0, 4)
    .map((c) => c.ruta)
    .join(', ')}${cambios.length > 4 ? di(` y ${cambios.length - 4} más`, ` and ${cambios.length - 4} more`) : ''}`;

export function mensajeDeCierre(cambios, ahora = new Date()) {
  const lista = cambios
    .slice(0, 6)
    .map((c) => `  - ${c.ruta}`)
    .join('\n');
  const extra =
    cambios.length > 6 ? di(`\n  (y ${cambios.length - 6} más)`, `\n  (and ${cambios.length - 6} more)`) : '';
  const hora = `${fechaHoy(ahora)} ${horaAhora(ahora)}`;
  return [
    di(
      `Atajo: hubo cambios en esta sesión después del último punto de retorno. Hora real: ${hora} (usa esta, no una calculada).`,
      `Atajo: something changed in this session after the last return point. Real time: ${hora} (use this one, not a guess).`,
    ),
    di(
      "Antes de cerrar, anótalo: `node scripts/anotar.mjs 'qué pasó' --frente 'nombre' --siguiente 'lo que sigue'` (con `--cierra N` si terminó la línea N de la Cola). Actualiza de una vez el diario, el punto de retorno y la Cola.",
      "Before you finish, note it: `node scripts/anotar.mjs 'what happened' --frente 'name' --siguiente 'what comes next'` (with `--cierra N` if it finished line N of \"Up next\"). It updates the journal, the return point and the list in one go.",
    ),
    di(
      'Si estabas esperando una respuesta de la persona, después de actualizar vuelve a mostrar la pregunta pendiente completa.',
      'If you were waiting for an answer from the person, show the whole pending question again after updating.',
    ),
    di('Archivos cambiados:', 'Files that changed:'),
    lista + extra,
  ].join('\n');
}

export function anotarCompactacion(raiz, entrada, ahora = new Date()) {
  const manual = entrada.trigger === 'manual';
  const sesion = entrada.session_id ? ` · ${di('sesión', 'session')} ${String(entrada.session_id).slice(0, 6)}` : '';
  const linea = `- ${horaAhora(ahora)} · ${di(`compactación ${manual ? 'manual' : 'automática'} del contexto`, `context compacted ${manual ? 'by hand' : 'automatically'}`)}${sesion}. ${di('Al volver, lee', 'When you come back, read')} ${lugar(raiz, 'bitacora/ahora.md')}.`;
  return anotarEnDiario(raiz, linea, ahora);
}

// ---------- Lo que dijo antes de guardar ----------

/** Lo que va desde el último mensaje de la persona. */
const elTurno = (entradas) =>
  entradas.slice(
    entradas.findLastIndex((x) => x.type === 'user' && !partes(x).some((c) => c.type === 'tool_result')) + 1,
  );
/** El mensaje donde está esa parte: lo que dice y las órdenes que lleva. */
function mensajeCon(entradas, es) {
  const mia = entradas.findLast((x) => x.type === 'assistant' && partes(x).some(es));
  const suyas = mia
    ? entradas.filter((x) => x.type === 'assistant' && x.message.id === mia.message.id).flatMap(partes)
    : [];
  return {
    texto: suyas
      .filter((c) => c.type === 'text')
      .map((c) => c.text.trim())
      .filter(Boolean)
      .join('\n\n'),
    ordenes: suyas.filter((c) => c.type === 'tool_use'),
  };
}
/** «Anotado.» o «Voy a guardarlo» no es una respuesta. Después de un trabajo (una hoja, una cuenta) se pide más: ahí es donde se le olvida contar lo que hizo. */
const esRespuesta = (texto, trabajo) =>
  texto.length >= (trabajo ? 70 : 30) &&
  !/:$/.test(texto) &&
  !(
    texto.length < 90 &&
    /^(?:voy a|d[eé]jame|ya lo (?:anoto|guardo)|lo (?:anoto|guardo)|let me|i'?ll|i am going to|i'm going to)(?!\p{L})/iu.test(
      texto,
    )
  );
/** Lo que dijo en el mismo mensaje en que pidió guardar ('' si no contestó todavía), y si algo más de ese mensaje falló. */
export function loQueYaDijo({ transcript_path: ruta, tool_use_id: id }) {
  const turno = elTurno(finalDe(ruta));
  const { texto, ordenes } = mensajeCon(turno, (c) => c.type === 'tool_use' && c.id === id);
  const fallo = turno.some(
    (x) => x.type === 'user' && partes(x).some((c) => c.is_error && ordenes.some((o) => o.id === c.tool_use_id)),
  );
  const trabajo = turno.some(
    (x) =>
      x.type === 'assistant' && partes(x).some((c) => c.type === 'tool_use' && !ordenes.some((o) => o.id === c.id)),
  );
  return { dijo: esRespuesta(texto, trabajo) ? texto : '', fallo };
}
const FALTA_CONTESTAR = [
  'Quedó guardado, pero todavía no le has contestado: dile ahora la respuesta completa, con lo que hiciste y dónde quedó.',
  "It's saved, but you haven't answered yet: give them the full answer now, with what you did and where it is.",
];
const SOLO_LO_NUEVO = [
  'Tu respuesta ya la tiene en pantalla: no la repitas. Atiende el aviso. Si cambia algo de lo que le dijiste, dile solo eso, en una línea; si no, contesta «Listo» y nada más.',
  'Your answer is already on their screen: do not repeat it. Deal with the note above. If it changes something you told them, tell them only that, in one line; if it does not, answer "Done" and nothing else.',
];
const SIGUE_LA_LISTA = [
  'Tu respuesta ya la tiene en pantalla: no la repitas. Sigue con la lista que firmó.',
  'Your answer is already on their screen: do not repeat it. Go on with the list they signed.',
];
const NO_AGREGA =
  /^(?:¡?listo|hecho|anotad|apuntad|guardad|(?:ya )?qued[oó] (?:anotad|apuntad|guardad|list)|(?:para \S+ )?(?:no cambia nada|nada cambia)|done|saved|noted|all (?:set|done)|got it|nothing (?:else )?changes)/iu; // «Listo, anotado.»
const GUARDA = /\bscripts[\\/](?:anotar|perfil|memoria)\.mjs/;
const PARA_OTRO = /^\s*(?:>|```)/m; // lo que escribió para mandar
/** Lo último que contestó antes de guardar, o el mensaje que ya dejó escrito para otra persona. «Voy a mirar la planilla» no cuenta. */
function loContestado(entradas) {
  for (const x of [...entradas].reverse()) {
    if (x.type !== 'assistant' || !partes(x).some((c) => c.type === 'text')) continue;
    const { texto, ordenes } = mensajeCon(entradas, (c) => partes(x).includes(c));
    if (
      ordenes.length &&
      (ordenes.some((c) => GUARDA.test(c.input?.command ?? '')) || PARA_OTRO.test(texto)) &&
      esRespuesta(texto, true)
    )
      return texto;
  }
  return '';
}
/** Contestó, guardó y al final solo dijo "listo": la respuesta es la de antes. En su página se ve una sola. */
export function respuestaEntera({ transcript_path: ruta, last_assistant_message: dijo }) {
  const final = String(dijo ?? '').trim();
  const texto = loContestado(elTurno(finalDe(ruta)));
  if (texto && texto.includes(final)) return texto;
  const suyas = new Set(plano(texto).match(/[\p{L}\d]{4,}/gu));
  const repetidas = [...suyas].filter((p) => plano(final).includes(p)).length;
  if (!esRespuesta(texto, true) || repetidas * 2 >= suyas.size) return final; // la volvió a decir entera
  return NO_AGREGA.test(final) && final.length < 60 ? texto : `${texto}\n\n${final}`;
}

const SOLO = Boolean(process.env.ATAJO_SOLO);

async function principal() {
  const { banderas } = leerArgumentos(process.argv.slice(2), { conValor: ['evento'] });
  const entrada = await leerStdinJson();
  const evento = banderas.evento || entrada.hook_event_name || 'Stop';
  const raiz = encontrarRaiz([banderas.raiz, entrada.cwd]);
  if (!raiz || (SOLO && evento !== 'Stop')) return; // Sin kit no hay nada que exigir.

  if (evento === 'PreCompact') {
    anotarCompactacion(raiz, entrada);
    return;
  }
  if (evento === 'SubagentStop' || evento === 'PermissionRequest') {
    await conLoFirmado(raiz, evento, entrada);
    return;
  }
  const { ATAJO_CHARLA: charla } = process.env;
  const alTablero = async (mas) => {
    if (charla)
      (await import('./lib/charla.mjs')).guardarRespuesta(raiz, {
        charla,
        sesion: entrada.session_id,
        texto: entrada.last_assistant_message,
        ...mas,
      });
  };
  if (evento === 'Notification') {
    await alTablero({ estado: 'permiso', texto: '' });
    return;
  }
  if (evento === 'StopFailure') {
    await apuntarLoHablado(raiz, entrada);
    await alTablero({ estado: 'fallo' });
    await alDiaConLaNube(raiz, entrada);
    return;
  }
  const cerrar = async (dijo) => {
    comprobarLoFirmado(raiz);
    let texto = dijo;
    try {
      exigirRetorno(raiz, { ...entrada, last_assistant_message: dijo });
      if (evento === 'Stop') await seguirLaLista(raiz, entrada);
      if (process.exitCode !== 2) texto = await conLosAvisos(raiz, entrada, dijo);
    } finally {
      await alTablero({ texto, sigue: process.exitCode === 2 });
    }
    await apuntarLoHablado(raiz, entrada, texto);
    if (/^\s*(?:>|```)/m.test(dijo ?? '')) await guardarLoEscrito(raiz, dijo);
    if (process.exitCode !== 2) await alDiaConLaNube(raiz, entrada);
  };
  if (evento !== 'PostToolUse') {
    await cerrar(charla ? respuestaEntera(entrada) : entrada.last_assistant_message);
    return;
  }
  if (!charla) return; // en la consola no: ahí Claude Code lo cuenta en inglés, como si algo hubiera fallado
  const { dijo, fallo } = loQueYaDijo(entrada);
  // Preguntó cómo va a mitad de una lista firmada: lee la respuesta ya, y Claude sigue
  const enMedio = Boolean(dijo) && (await leQuedaLista(raiz, entrada));
  if (enMedio) await alTablero({ texto: dijo, sigue: true });
  const hayAlgoMas = fallo || !terminaAhi(entrada.tool_response?.stdout);
  const falta = !dijo ? FALTA_CONTESTAR : hayAlgoMas ? SOLO_LO_NUEVO : enMedio ? SIGUE_LA_LISTA : null;
  if (falta) {
    console.log(
      JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: di(...falta) } }),
    );
    return;
  }
  await cerrar(dijo);
  if (process.exitCode !== 2)
    console.log(
      JSON.stringify({ continue: false, suppressOutput: true, stopReason: di('Atajo contestó.', 'Atajo answered.') }),
    );
}

async function leQuedaLista(raiz, { session_id: sesion }) {
  if (!leerFirma(raiz, 'produccion')) return false;
  try {
    return (await import('./lib/produccion/seguir.mjs')).quedaAlgo(raiz, sesion);
  } catch (e) {
    apuntarFalla(raiz, 'cierre, si queda lista', e);
    return false;
  }
}

/** Si queda algo de lo que firmó para llevar a producción, Claude no se detiene: sigue. */
async function seguirLaLista(raiz, { session_id: sesion, background_tasks: tareas }) {
  if (!leerFirma(raiz, 'produccion')) return;
  try {
    const sigue = (await import('./lib/produccion.mjs')).queSigue(raiz, sesion, tareas);
    if (sigue) {
      process.stderr.write(`${sigue}\n`);
      process.exitCode = 2;
    }
  } catch (e) {
    apuntarFalla(raiz, 'cierre, seguir la lista', e); // no deja a la persona sin su respuesta
  }
}

/**
 * Lo que avisó el revisor le llega a la persona aunque Claude no se lo cuente: en su página se agrega a la respuesta; en
 * la consola, donde ya la leyó, Claude se lo dice en una vuelta más.
 */
async function conLosAvisos(raiz, { session_id: sesion }, dijo) {
  if (!leerFirma(raiz, 'produccion')) return dijo;
  try {
    const { avisosSinContar, comoSeLee, queLoCuente } = await import('./lib/produccion/avisos.mjs');
    const avisos = avisosSinContar(raiz, sesion, dijo);
    if (avisos && process.env.ATAJO_CHARLA) return `${dijo}\n\n${comoSeLee(avisos)}`;
    if (avisos) {
      process.stderr.write(`${queLoCuente(avisos)}\n`);
      process.exitCode = 2;
    }
  } catch (e) {
    apuntarFalla(raiz, 'cierre, los avisos del revisor', e); // no deja a la persona sin su respuesta
  }
  return dijo;
}

/** El veredicto del guardián, y un permiso que nadie contesta. */
async function conLoFirmado(raiz, evento, entrada) {
  if (!leerFirma(raiz, 'produccion')) return;
  const { apuntarVeredicto, siNadieContesta } = await import('./lib/produccion.mjs');
  if (evento === 'SubagentStop') {
    const falta = apuntarVeredicto(raiz, entrada)?.falta;
    if (falta && entrada.stop_hook_active !== true) {
      process.stderr.write(`${falta}\n`);
      process.exitCode = 2;
    }
    return;
  }
  const message = await siNadieContesta(raiz, entrada);
  if (message)
    console.log(
      JSON.stringify({
        hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'deny', message } },
      }),
    );
}

/** Lo que acaba de firmar para rato: su «firmo» ya está en la conversación, y ahí se comprueba. Son milisegundos, y una sola vez. */
function comprobarLoFirmado(raiz) {
  try {
    if (!SOLO) comprobarLoQueDura(raiz);
  } catch (e) {
    apuntarFalla(raiz, 'cierre, lo firmado', e); // se comprueba al usarlo
  }
}

/** Si usa la nube (lib/nube.mjs): allá se guarda antes de terminar, porque esa máquina se borra; en su computador, aparte y sin que espere. */
async function alDiaConLaNube(raiz, { stop_hook_active: yaSiguio }) {
  if (SOLO || (!enLaNube() && !leerFirma(raiz, 'nube'))) return;
  try {
    const { alCerrar, alDiaAparte } = await import('./lib/nube.mjs');
    if (!enLaNube()) {
      await alDiaAparte(raiz);
      return;
    }
    const { ella, claude } = alCerrar(raiz);
    if (claude && !yaSiguio) {
      process.stderr.write(`${claude}\n`);
      process.exitCode = 2;
    } else if (ella) console.log(JSON.stringify({ systemMessage: ella }));
  } catch (e) {
    apuntarFalla(raiz, 'cierre, la nube', e); // no deja a la persona sin su respuesta
  }
}

/** Lo que ella pidió y lo que Atajo contestó. */
async function apuntarLoHablado(raiz, { session_id: sesion }, respuesta) {
  if (!SOLO)
    try {
      (await import('./lib/hablado.mjs')).apuntar(raiz, { sesion, respuesta, sigue: process.exitCode === 2 });
    } catch (e) {
      apuntarFalla(raiz, 'cierre, lo hablado', e);
    }
}

/** Lo que Atajo le escribió a otra gente. Solo se carga si la respuesta trae algo así, y si falla no daña el cierre. */
async function guardarLoEscrito(raiz, respuesta) {
  try {
    const [{ guardarBorradores }, { mensajes }] = await Promise.all([
      import('./lib/borradores.mjs'),
      import('./lib/tablero.mjs'),
    ]);
    guardarBorradores(raiz, respuesta, { aprobados: mensajes(raiz).map((m) => m.texto) });
  } catch (e) {
    apuntarFalla(raiz, 'cierre, lo que escribió', e);
  }
}

// «Revisé la ley, y aquí está la respuesta.» Y ahí se acaba. Pasa muy poco (una de 1.742 en las semanas de prueba), pero deja a la persona en blanco
const SOLO_ANUNCIA =
  /(?::|(?:aqu[ií] (?:est[aá]|va|tiene[sn]?) (?:la|tu|su) respuesta|esto es lo que (?:encontr[eé]|sali[oó]|dice)|te (?:lo )?(?:cuento|explico)|here(?:[’']s| is) (?:the|your) answer|here(?:[’']s| is) what (?:i found|it says)|let me (?:check|look|see)[^.]{0,60})[.…]?)$/iu;

// «Listo.» y nada más: guardó, creyó que ya había contestado, y la persona se queda sin saber qué. Antes de guardar en el mismo mensaje no pasaba nunca
const SOLO_LISTO =
  /^(?:listo|hecho|anotado|apuntado|guardado|ya qued[oó]|qued[oó] (?:anotado|apuntado|guardado|listo)|saved|noted|done|all (?:set|done)|got it)[.!…]*$/iu;
// «Te dejé listos los dos mensajes de arriba», y arriba no hay ninguno: en su página solo se ve esta respuesta. Una de 132 en el examen de la 1.1
const UN_TEXTO = [
  String.raw`(?:mensaje|texto|correo|borrador|carta|nota|respuesta)(?:e?s)?`,
  String.raw`(?:messages?|texts?|drafts?|emails?|letters?|notes?|repl(?:y|ies))`,
];
const HABLA_DE_ARRIBA = new RegExp(
  String.raw`(?<!\p{L})(?:${UN_TEXTO[0]}(?!\p{L})[^.:;!?\n]{0,30}(?<!\p{L})arriba|${UN_TEXTO[1]}(?!\p{L})[^.:;!?\n]{0,30}(?<!\p{L})above|above ${UN_TEXTO[1]})(?!\p{L})`,
  'iu',
);
export const faltaElTexto = (final) =>
  HABLA_DE_ARRIBA.test(final) && !PARA_OTRO.test(final) && !/[«“"][^»”"]{50,}[»”"]/.test(final);

/** ¿Hay una respuesta en lo que va del turno? En la consola se queda a la vista aunque después diga «listo». */
const contestoAntes = ({ transcript_path: ruta }) =>
  elTurno(finalDe(ruta)).some(
    (x) => x.type === 'assistant' && partes(x).some((c) => c.type === 'text' && esRespuesta(c.text.trim(), true)),
  );

/** Si no terminó de contestar, falta anotar algo o se rompió una regla, sale con código 2 y lo dice. */
function exigirRetorno(raiz, entrada) {
  if (entrada.stop_hook_active === true) return; // Ya pedimos el punto de retorno en esta vuelta.
  const final = String(entrada.last_assistant_message ?? '').trim();
  const falta = SOLO_ANUNCIA.test(final)
    ? di(
        'Atajo: anunciaste la respuesta y no la escribiste. Dísela ahora, completa.',
        'Atajo: you announced the answer and never wrote it. Give it now, in full.',
      )
    : SOLO_LISTO.test(final) && (SOLO || process.env.ATAJO_CHARLA || !contestoAntes(entrada))
      ? di(
          `Atajo: solo le dijiste «${final}». Dale ahora la respuesta completa: lo que te pidió, lo que hiciste y dónde quedó.`,
          `Atajo: all you told them was "${final}". Give them the full answer now: what they asked for, what you did and where it is.`,
        )
      : process.env.ATAJO_CHARLA && faltaElTexto(final)
        ? di(
            'Atajo: hablas de un texto «de arriba» y en tu respuesta no está: en su página solo se ve esa respuesta. Dásela completa ahora, con cada texto para mandar en un bloque `>`. Si el de arriba es suyo, contesta «Listo» y nada más.',
            'Atajo: you mention a text "above" and it is not in your answer: on their page that answer is all they see. Give it in full now, with each text to send in a `>` block. If the one above is theirs, answer "Done" and nothing else.',
          )
        : '';
  if (falta) {
    process.stderr.write(`${falta}\n`);
    process.exitCode = 2;
  }
  if (SOLO || perfilSinLlenar(raiz)) return; // Kit recién instalado: /arranque se encarga.

  const marca = leerMarcaSesion(raiz);
  let reglas = '';
  try {
    const fallas = revisarSesion(raiz, {
      inicioMs: marca ? marca.inicio_ms : null,
      respuesta: entrada.last_assistant_message,
    });
    if (fallas.length) reglas = mensajeDeChequeos(fallas);
  } catch (e) {
    apuntarFalla(raiz, 'cierre, los chequeos', e); // un chequeo dañado no le quita al cierre su trabajo principal
  }
  if (reglas) {
    process.stderr.write(`${reglas}\n`);
    process.exitCode = 2;
  }
  if (terminaEnPregunta(entrada.last_assistant_message)) return; // Espera respuesta de la persona.

  const kit = leerKit(raiz);
  const toleranciaMs = (Number(kit.cierre.tolerancia_segundos) || 5) * 1000;
  const { existeAhora, cambios } = cambiosDespuesDelRetorno(raiz, {
    toleranciaMs,
    inicioSesionMs: marca ? marca.inicio_ms : null,
  });
  if (!existeAhora) {
    process.stderr.write(
      di(
        `Atajo: no existe \`${lugar(raiz, 'bitacora/ahora.md')}\`. Créalo con los cuatro bloques antes de cerrar.\n`,
        `Atajo: \`${lugar(raiz, 'bitacora/ahora.md')}\` doesn't exist. Create it with its four blocks before you finish.\n`,
      ),
    );
    process.exitCode = 2;
    return;
  }
  if (cambios.length === 0) return;
  const antes = ultimoRastro(raiz);
  const seguidos = antes.cuando > fs.statSync(rutaDe(raiz, 'bitacora/ahora.md')).mtimeMs ? antes.seguidos + 1 : 1;
  if (seguidos < SEGUIDOS) {
    dejarRastro(raiz, quedoGuardado(cambios), { seguidos });
    return;
  }
  dejarRastro(raiz, quedoGuardado(cambios)); // lo cuenta de nuevo desde aquí: se lo pide una vez, no en cada respuesta
  process.stderr.write(`${mensajeDeCierre(cambios)}\n`);
  process.exitCode = 2;
}

if (esEjecucionDirecta(import.meta.url)) {
  principal().catch((error) => {
    // Un error del hook no debe bloquear el cierre.
    apuntarFalla(encontrarRaiz(), 'cierre', error);
    process.stderr.write(`Atajo: cierre.mjs falló sin bloquear: ${error.message}\n`);
    process.exitCode = 0;
  });
}
