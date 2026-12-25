#!/usr/bin/env node
// Hook PreToolUse de Atajo: la guardia. Revisa los comandos de Bash y PowerShell antes de que corran.
//
// - Los que publican, despliegan, borran en bloque o descartan trabajo: pide confirmación (ask).
// - Los que suben un archivo, le escriben a alguien o abren este computador a internet: pide confirmación.
// - Los que leen o copian un archivo de claves (.env, *.pem, id_rsa*, credentials*...): los bloquea (deny).
//   Mirar solo nombres (ls, git ls-files, git check-ignore, Test-Path) sí se puede, si nadie los usa para abrirlos.
// - Los que muestran un archivo corriente donde la persona anotó sus claves («claves del banco.txt») o que pidió no leer: si lo nombran, pide
//   confirmación, porque eso le llega a Claude; si solo pasarían por él (cat bandeja/*, grep -r), sigue sin ese archivo y Claude lo sabe.
// - Los que leen una carpeta entera donde hay una clave (grep -r, find | xargs cat): los devuelve, para repetirlos sin ella. Copiarla (cp -r): pide confirmación.
// - Lo del kit que los permisos dejan pasar y necesita un sí: borrar algo de la memoria, traer un archivo de afuera, gastar cupo midiendo,
//   abrir una página de internet o una que se conecta, trabajar en los datos de otra carpeta, correr un script que se llama como uno de Atajo, o cambiar uno.
// - En Windows, lo que mira un archivo de otro computador de la red: pide confirmación, porque le manda allá el usuario y una huella de la clave.
// - Un monto entre comillas dobles para un programa del kit ("$150.000" le llega como 50.000): lo devuelve, para repetirlo bien.
// - Lo que escribe donde entra lo que la persona le dice a Atajo desde su tablero: pide confirmación. Hablaría por ella.
// - Lo que toca una firma suya o firma por ella: lo bloquea (lib/firmas.mjs).
// - Los conectores (correo, calendario, Slack, bases de datos): leer y dejar un borrador pasa; mandar, compartir, borrar o pagar pide
//   confirmación, y dice a quién y qué (lib/conectores.mjs).
// - Entrada vacía o ilegible, o un comando que toma demasiado revisar: pide confirmación (no deja pasar a ciegas).
// - 'Landry''s letter' es un apóstrofo en PowerShell y en Bash se pierde: a un programa del kit le llega 'Landry’s letter'.
// Si no hay nada que decir, no imprime nada y la herramienta sigue.
//
// Las llaves (.env, .pem...) las cubren los permisos "deny" de .claude/settings.json en todas las herramientas de archivo.
// Aquí, de las de leer y buscar, se mira además si es un archivo corriente donde la persona anotó sus claves, o uno que pidió no leer.
//
// La guardia es una red de seguridad, no una garantía: un comando puede esquivarla.
// Las reglas de CLAUDE.md y el sí explícito de la persona siguen siendo la primera línea.
//
// Uso manual: echo '{"tool_name":"Bash","tool_input":{"command":"git push"}}' | node scripts/guardia.mjs
//
// EN: Atajo's guard, a PreToolUse hook. It looks at every command, at the files Claude reads or searches, and at every
// call to a connected service, before they run. This file is the door: it reads what came in, decides and prints. With
// nothing to say it prints nothing, and the tool goes on.
//
// Las piezas, en lib/guardia/ (the pieces):
//   comando                en qué orden se mira un comando: se empieza a leer por aquí (the order: start reading here)
//   reglas                 la tabla de lo que publica, borra en bloque o descarta (the table of rules)
//   leer, borrar, cambiar  lo que no se lee porque sí, lo que se borra y no vuelve, los programas de Atajo
//                          (what isn't just read, what doesn't come back, Atajo's own programs)
//   firmar                 lo que solo puede decir la persona (what only the person can say)
//   kit                    los programas de Atajo que necesitan un sí (Atajo's programs that need a yes)
//   computador             lo que baja y corre, queda andando o va a otro equipo (what can happen to the computer)
//   archivos, respuestas   qué archivos toca un programa, y cómo se contesta (which files, and how it answers)

import { encontrarRaiz, esEjecucionDirecta, leerStdin } from './lib/comun.mjs';
import { alConector } from './lib/conectores.mjs';
import { Demasiado } from './lib/consola.mjs';
import { canalesDelEquipo } from './lib/firmas.mjs';
import { revisarComando } from './lib/guardia/comando.mjs';
import { loEscribeAdentro, loFirma, SOLO_ELLA } from './lib/guardia/firmar.mjs';
import { alLeer } from './lib/guardia/leer.mjs';
import { negar, preguntar } from './lib/guardia/respuestas.mjs';
import { di } from './lib/idiomas.mjs';
import { secretoEnComando } from './lib/lecturas.mjs';
import { comodinAlcanzaSecreto, nombreEsSecreto } from './lib/secretos.mjs';

export { nombreEsSecreto, secretoEnComando };

const HERRAMIENTAS_DE_COMANDO = new Set(['Bash', 'PowerShell']);
const AL_ESCRIBIR = /^(?:Write|Edit|MultiEdit)$/;

// ---------- La decisión ----------

/** Devuelve la decisión para una entrada de PreToolUse, o null si no aplica. */
export function decidir(entrada) {
  const herramienta = entrada.tool_name || '';
  const datos = entrada.tool_input || {};
  if (HERRAMIENTAS_DE_COMANDO.has(herramienta)) {
    try {
      return revisarComando(
        String(datos.command || datos.script || ''),
        herramienta === 'PowerShell',
        entrada.cwd || process.cwd(),
      );
    } catch (error) {
      if (error instanceof Demasiado)
        return preguntar(`${error.message}. ${di('Míralo antes de aprobar', 'Look at it before you approve')}`);
      throw error;
    }
  }
  for (const campo of ['file_path', 'path', 'notebook_path']) {
    const tipo = nombreEsSecreto(datos[campo]);
    if (tipo) return negar(datos[campo], tipo);
  }
  if (AL_ESCRIBIR.test(herramienta) && loEscribeAdentro(datos, entrada.cwd || process.cwd()))
    return { permissionDecision: 'deny', permissionDecisionReason: SOLO_ELLA() };
  if (/^(?:mcp__|CronCreate$|ScheduleWakeup$)/.test(herramienta) && loFirma(datos))
    return { permissionDecision: 'deny', permissionDecisionReason: SOLO_ELLA() };
  if (herramienta.startsWith('mcp__')) {
    const suyo = encontrarRaiz([entrada.cwd || process.cwd()]);
    const equipo = canalesDelEquipo(suyo);
    let r = alConector(herramienta, datos, { equipo });
    // Pasaría sin preguntar por estar firmado: ahí sí se busca su «firmo» en la conversación
    if (!r && equipo.length)
      r = alConector(herramienta, datos, { equipo: canalesDelEquipo(suyo, Date.now(), { comprobados: true }) });
    return !r
      ? null
      : r.niega
        ? { permissionDecision: 'deny', permissionDecisionReason: r.niega }
        : preguntar(r.motivo);
  }
  const tipo =
    herramienta === 'Grep' &&
    datos.glob &&
    (nombreEsSecreto(datos.glob) ||
      comodinAlcanzaSecreto(datos.glob, { carpeta: datos.path || entrada.cwd, ps: true }));
  if (tipo) return negar(datos.glob, tipo);
  return /^(?:Read|Grep)$/.test(herramienta) ? alLeer(herramienta, datos, entrada.cwd || process.cwd()) : null;
}

// ---------- Como gancho ----------

/** Antes de borrar algo de la memoria, la pregunta muestra qué es. Pregunta siempre: detrás de este comando puede venir otro. */
async function conLoQueBorra({ borra, porPalabras, publica: _, ...decision }, cwd) {
  if (!borra) return decision;
  try {
    const { encontrar, leerMemoria } = await import('./lib/memoria.mjs');
    const cosas = leerMemoria(encontrarRaiz([cwd]));
    let cosa = cosas.find((c) => c.id === borra || c.chequeo === borra);
    if (!cosa && porPalabras && !/[$`]/.test(borra)) {
      try {
        cosa = encontrar(
          cosas.filter((c) => c.puede.includes('borrar')),
          borra,
        );
      } catch (e) {
        if (e.parecidas?.length)
          return preguntar(
            di(
              `«${borra.slice(0, 80)}» está en ${e.parecidas.length} cosas que sabe de ti: te las va a mostrar, sin borrar ninguna`,
              `“${borra.slice(0, 80)}” is in ${e.parecidas.length} things it knows about you: it will show them to you, without deleting any`,
            ),
          );
      }
    }
    return cosa
      ? preguntar(
          `${di('va a borrar de lo que sabe de ti', 'it will delete this from what it knows about you')}: «${`${cosa.titulo ? `${cosa.titulo}: ` : ''}${cosa.texto}`.replace(/\s+/g, ' ').slice(0, 300)}»`,
        )
      : decision;
  } catch {
    return decision;
  }
}

/** Claude publica por su cuenta y no hay nada firmado: se lo devuelve una vez, con el camino (lib/pide-subir.mjs). */
async function primeroPorFirma({ cwd, session_id: sesion }, decision) {
  const { publica } = decision ?? {};
  if (!publica) return decision;
  try {
    const { primeroLaFirma, saleConElPush, tocaLaFirma } = await import('./lib/pide-subir.mjs');
    if (tocaLaFirma(encontrarRaiz([cwd]), sesion, publica.enVivo || saleConElPush(publica)))
      return { permissionDecision: 'deny', permissionDecisionReason: primeroLaFirma() };
  } catch (e) {
    (await import('./lib/fallas.mjs')).apuntarFalla(encontrarRaiz([cwd]), 'guardia, la firma', e); // sin eso, se le pregunta a ella
  }
  return decision;
}

/** En Bash, el apóstrofo que se escribió como en PowerShell. Lo demás del comando queda igual, y los permisos también. */
function conApostrofo({ tool_name: herramienta, tool_input: datos } = {}) {
  const comando = herramienta === 'Bash' && String(datos?.command ?? '');
  if (!comando || !/^\s*node[ \t]+(?:\.\/)?scripts\/[\w-]+\.mjs\s/.test(comando)) return null;
  const command = comando.replace(/(?<=\p{L})''(?=\p{L}|\s\p{L})/gu, '’');
  return command !== comando ? { ...datos, command } : null;
}

async function principal() {
  encontrarRaiz(); // para hablarle en su idioma desde el primer aviso
  const crudo = await leerStdin();
  if (!crudo.trim()) {
    imprimir({
      permissionDecision: 'ask',
      permissionDecisionReason: di(
        'La guardia de Atajo no recibió la entrada del hook. Revisa la acción antes de aprobar.',
        "Atajo's guard did not get the details of this action. Check it before you approve.",
      ),
    });
    return;
  }
  let entrada;
  try {
    entrada = JSON.parse(crudo);
  } catch {
    // Entrada ilegible: se revisa como texto y, si no hay motivo claro, se pide confirmación.
    const decision = decidir({ tool_name: 'Bash', tool_input: { command: crudo } }) || {
      permissionDecision: 'ask',
      permissionDecisionReason: di(
        'La guardia de Atajo no pudo leer la entrada del hook. Revisa la acción antes de aprobar.',
        "Atajo's guard could not read the details of this action. Check it before you approve.",
      ),
    };
    imprimir(decision);
    return;
  }
  if (AL_ESCRIBIR.test(entrada?.tool_name)) {
    // de un archivo que escribe, lo demás ya lo dicen los permisos
    if (loEscribeAdentro(entrada.tool_input ?? {}, entrada.cwd || process.cwd()))
      imprimir({ permissionDecision: 'deny', permissionDecisionReason: SOLO_ELLA() });
    return;
  }
  const arreglado = conApostrofo(entrada ?? {});
  if (arreglado) entrada.tool_input = arreglado;
  const decision = (await primeroPorFirma(entrada ?? {}, decidir(entrada || {}))) ?? null;
  if (decision || arreglado)
    imprimir({
      ...(decision && (await conLoQueBorra(decision, entrada.cwd))),
      ...(arreglado && { updatedInput: arreglado }),
    });
  // Si la conversación se ve en el tablero, allá dice qué está haciendo mientras contesta
  const { ATAJO_CHARLA: charla } = process.env;
  if (charla)
    try {
      const { marcarQueHace } = await import('./lib/charla.mjs');
      marcarQueHace(encontrarRaiz([entrada.cwd]), charla, entrada);
    } catch {
      /* sin eso, solo dice que está pensando */
    }
}

function imprimir(decision) {
  const salida = { hookSpecificOutput: { hookEventName: 'PreToolUse', ...decision } };
  process.stdout.write(`${JSON.stringify(salida)}\n`);
}

if (esEjecucionDirecta(import.meta.url)) {
  principal().catch((error) => {
    // Si la guardia falla, no deja pasar nada peligroso a ciegas: pide confirmación.
    import('./lib/fallas.mjs').then((m) => m.apuntarFalla(encontrarRaiz(), 'guardia', error)).catch(() => {});
    imprimir({
      permissionDecision: 'ask',
      permissionDecisionReason: di(
        `La guardia de Atajo falló (${error.message}). Revisa el comando antes de aprobar.`,
        `Atajo's guard failed (${error.message}). Check the command before you approve.`,
      ),
    });
  });
}
