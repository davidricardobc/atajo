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
// Se empieza a leer por `decidirSobre`: es el orden en que se mira un comando. (Start reading there.)
// Las piezas, en lib/guardia/ (the pieces):
//   reglas     la tabla de lo que publica, borra en bloque o descarta (the table of what publishes or deletes)
//   archivos   los programas de Atajo y lo de la persona: cambiarlos o borrarlos (changing or deleting files)
//   leer       lo que no se lee porque sí (what needs a reason to be read)
//   correr     lo que corre y necesita un sí (what runs and needs a yes)
//   firmar     lo que solo puede decir la persona (what only the person can say)
//   servicios  el correo, Slack y lo demás que conectó (connected services)
//   preguntar  lo último antes de la pregunta (the last step before asking)

import { mandaAfuera } from './lib/afuera.mjs';
import { encontrarRaiz, esEjecucionDirecta, leerStdin } from './lib/comun.mjs';
import { Demasiado, ponerTope } from './lib/consola.mjs';
import { borraDatos, cambiaElKit, olvidarRutas } from './lib/guardia/archivos.mjs';
import {
  correLoQueBaja,
  delKit,
  quedaCorriendo,
  quitaMateria,
  soloEstaEscrito,
  soloGuarda,
  vaEscondido,
} from './lib/guardia/correr.mjs';
import { aflojaUnCandado, firmaPorElla, hablaPorElla, loEscribeAdentro, SOLO_ELLA } from './lib/guardia/firmar.mjs';
import { alLeer, conEsaClave, dejandolos, negar, noVan, porQueNo, sinEsaClave, vaLejos } from './lib/guardia/leer.mjs';
import { borraDeLaBase, enBloque, reglaPara } from './lib/guardia/reglas.mjs';
import { di } from './lib/idiomas.mjs';
import { claveCorriente, claveEn, claveSinNombrar, corrientesDePaso, secretoEnComando } from './lib/lecturas.mjs';
import { comoRuta, lecturasDe } from './lib/programas.mjs';
import { comodinAlcanzaSecreto, nombreEsSecreto, olvidarDisco } from './lib/secretos.mjs';

export { nombreEsSecreto, secretoEnComando };

const HERRAMIENTAS_DE_COMANDO = new Set(['Bash', 'PowerShell']);
const AL_ESCRIBIR = /^(?:Write|Edit|MultiEdit)$/;
const POR_UN_SERVICIO = /^(?:mcp__|CronCreate$|ScheduleWakeup$)/;

// Corre antes de cada comando, y cada archivo que se carga se nota: lo de los servicios se carga cuando llega uno. Quien
// importa `decidir` (las pruebas, medir.mjs) lo recibe ya cargado.
const ES_EL_GANCHO = esEjecucionDirecta(import.meta.url);
let servicios;
const cargarServicios = async () => {
  servicios = await import('./lib/guardia/servicios.mjs');
};
if (!ES_EL_GANCHO) await cargarServicios();

// ---------- Cómo contesta ----------

const preguntar = (motivo) => ({
  permissionDecision: 'ask',
  permissionDecisionReason: `${di('Atajo pide confirmación', 'Atajo needs your OK')}: ${motivo}.`,
});
const pedirSi = (motivo) =>
  preguntar(
    `${motivo}. ${di('Antes de aprobar, revisa resultado, pruebas, impacto y cómo revertir (skill /publicar). Un sí aquí se anota en tus aprobaciones', 'Before you approve, check the result, the tests, the impact and how to undo it (the /publish skill). A yes here is noted in your approvals')}`,
  );
const devolver = (motivo) => ({ permissionDecision: 'deny', permissionDecisionReason: motivo });
/** Lo que vio una pieza: `motivo` se le pregunta a la persona y `repite` se le devuelve a Claude, para que lo haga de otra forma. */
function contestar(k) {
  if (k?.repite) return devolver(k.repite);
  if (!k?.motivo) return k;
  return { ...preguntar(k.motivo), ...(k.borra ? { borra: k.borra, porPalabras: k.porPalabras } : {}) };
}

// ---------- La decisión ----------

/** Devuelve la decisión para una entrada de PreToolUse, o null si no aplica. */
export function decidir(entrada) {
  const herramienta = entrada.tool_name || '';
  const datos = entrada.tool_input || {};
  const cwd = entrada.cwd || process.cwd();
  if (HERRAMIENTAS_DE_COMANDO.has(herramienta)) {
    try {
      return revisarComando(String(datos.command || datos.script || ''), herramienta === 'PowerShell', cwd);
    } catch (error) {
      if (error instanceof Demasiado)
        return preguntar(`${error.message}. ${di('Míralo antes de aprobar', 'Look at it before you approve')}`);
      throw error;
    }
  }
  for (const campo of ['file_path', 'path', 'notebook_path']) {
    const tipo = nombreEsSecreto(datos[campo]);
    if (tipo) return contestar(negar(datos[campo], tipo));
  }
  if (AL_ESCRIBIR.test(herramienta) && loEscribeAdentro(datos, cwd)) return devolver(SOLO_ELLA());
  if (POR_UN_SERVICIO.test(herramienta) && servicios.loFirma(datos)) return devolver(SOLO_ELLA());
  if (herramienta.startsWith('mcp__')) return contestar(servicios.delServicio(herramienta, datos, cwd));
  const tipo =
    herramienta === 'Grep' &&
    datos.glob &&
    (nombreEsSecreto(datos.glob) ||
      comodinAlcanzaSecreto(datos.glob, { carpeta: datos.path || entrada.cwd, ps: true }));
  if (tipo) return contestar(negar(datos.glob, tipo));
  return /^(?:Read|Grep)$/.test(herramienta) ? contestar(alLeer(herramienta, datos, cwd)) : null;
}

const TOPE_MS = 3000; // de trabajo. El hook tiene 15 segundos: si se pasa, Claude Code bloquea el comando sin decir por qué

function revisarComando(comando, ps, cwd) {
  olvidarRutas();
  olvidarDisco(cwd);
  ponerTope(TOPE_MS);
  const raiz = encontrarRaiz([cwd]);
  const afloja = aflojaUnCandado(comando);
  if (afloja) return devolver(afloja);
  if (soloGuarda(comando, cwd, raiz)) return null;
  let decision = null;
  for (const programas of lecturasDe(comando, ps, cwd)) {
    // de cada forma de leerlo queda la respuesta más estricta
    const esta = decidirSobre(programas, raiz);
    if (esta?.permissionDecision === 'deny') return esta;
    decision ??= esta;
  }
  return decision;
}

/** Lo que se contesta sobre los programas de un comando, o null si no hay nada que decir. */
function decidirSobre(programas, raiz) {
  // Una llave no se lee, ni con un sí
  for (const c of programas) {
    const h = claveEn(c);
    if (h) return contestar(negar(h.nombre, h.tipo));
  }
  // Su firma la pone solo la persona
  for (const c of programas) {
    const k = firmaPorElla(c, raiz);
    if (k) return contestar(k);
  }
  programas = programas.filter((c) => !soloEstaEscrito(c, raiz));
  // Lo de Atajo, lo de la persona y su computador
  for (const c of programas) {
    const k = delKit(c, raiz) ?? hablaPorElla(c, raiz) ?? vaLejos(c) ?? borraDeLaBase(c);
    if (k) return contestar(k);
  }
  // Lo de aquí en adelante ya mira el disco
  for (const c of programas) {
    const k = cambiaElKit(c, raiz) ?? borraDatos(c, raiz) ?? correLoQueBaja(c) ?? quedaCorriendo(c) ?? quitaMateria(c);
    if (k) return contestar(k);
  }
  // Lo que no se lee porque sí: si lo nombra, si está en la carpeta que lee entera o si solo iba a pasar por ahí
  const deEsos = noVan(raiz);
  for (const c of programas) {
    const r = claveCorriente(c, deEsos);
    if (r) return preguntar(porQueNo(r));
  }
  const enteras = programas.map((c) => claveSinNombrar(c, programas)).filter(Boolean);
  if (enteras.some((h) => !h.copia)) return contestar(sinEsaClave(enteras.find((h) => !h.copia)));
  for (const c of programas) {
    const l = corrientesDePaso(c, programas, deEsos);
    if (l.length) return contestar(dejandolos(l));
  }
  // Lo que publica, borra en bloque, descarta o sale de este computador
  for (const c of programas) {
    const escondido = vaEscondido(c);
    if (escondido) return pedirSi(escondido);
    const regla = reglaPara(c);
    if (regla)
      return {
        ...pedirSi(di(...regla.motivo)),
        publica: { enVivo: regla.enVivo, palabras: c.palabras.map(comoRuta), carpeta: c.carpeta },
      };
    const motivo = mandaAfuera(c, programas) || enBloque(c);
    if (motivo) return pedirSi(motivo);
  }
  return enteras.length ? contestar(conEsaClave(enteras[0])) : null;
}

// ---------- Como gancho ----------

/** Si iba a borrar de la memoria o a publicar, falta un paso (lib/guardia/preguntar.mjs). */
async function antesDePreguntar(decision, entrada) {
  const { borra, porPalabras, publica, ...dice } = decision ?? {};
  if (!borra && !publica) return decision;
  const { loQueBorra, primeroPorFirma } = await import('./lib/guardia/preguntar.mjs');
  const repite = publica && (await primeroPorFirma(publica, entrada));
  if (repite) return devolver(repite);
  const motivo = borra && (await loQueBorra({ borra, porPalabras }, entrada.cwd));
  return motivo ? preguntar(motivo) : dice;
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
    if (loEscribeAdentro(entrada.tool_input ?? {}, entrada.cwd || process.cwd())) imprimir(devolver(SOLO_ELLA()));
    return;
  }
  const arreglado = conApostrofo(entrada ?? {});
  if (arreglado) entrada.tool_input = arreglado;
  if (POR_UN_SERVICIO.test(entrada?.tool_name)) await cargarServicios();
  const decision = await antesDePreguntar(decidir(entrada || {}), entrada);
  if (decision || arreglado) imprimir({ ...decision, ...(arreglado && { updatedInput: arreglado }) });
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

if (ES_EL_GANCHO) {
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
