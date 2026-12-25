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

import { mandaAfuera } from './lib/afuera.mjs';
import { encontrarRaiz, esEjecucionDirecta, leerStdin } from './lib/comun.mjs';
import { alConector } from './lib/conectores.mjs';
import { Demasiado, ponerTope } from './lib/consola.mjs';
import { canalesDelEquipo } from './lib/firmas.mjs';
import { BORRAN, dentroDe, olvidarRutas } from './lib/guardia/archivos.mjs';
import { borraDatos, borraDeLaBase } from './lib/guardia/borrar.mjs';
import { cambiaElKit } from './lib/guardia/cambiar.mjs';
import {
  aflojaUnCandado,
  firmaPorElla,
  hablaPorElla,
  loEscribeAdentro,
  loFirma,
  SOLO_ELLA,
} from './lib/guardia/firmar.mjs';
import { delKit, quitaMateria, soloEstaEscrito } from './lib/guardia/kit.mjs';
import { alLeer, dejandolos, noVan, porQueNo, sinEsaClave } from './lib/guardia/leer.mjs';
import { PIDE_AYUDA, reglaDe, SOLO_PAQUETES } from './lib/guardia/reglas.mjs';
import { negar, pedirSi, preguntar } from './lib/guardia/respuestas.mjs';
import { di } from './lib/idiomas.mjs';
import {
  claveCorriente,
  claveEn,
  claveSinNombrar,
  corrientesDePaso,
  enOtroEquipo,
  secretoEnComando,
} from './lib/lecturas.mjs';
import { comoRuta, lecturasDe, NO_CORREN, nombreDe, queEscribe } from './lib/programas.mjs';
import { comodinAlcanzaSecreto, nombreEsSecreto, olvidarDisco } from './lib/secretos.mjs';

export { nombreEsSecreto, secretoEnComando };

const HERRAMIENTAS_DE_COMANDO = new Set(['Bash', 'PowerShell']);
const AL_ESCRIBIR = /^(?:Write|Edit|MultiEdit)$/;

// Guardar un texto con el kit no publica ni lee nada, aunque el texto diga "git push" o ".env".
// Solo vale si la línea completa es ese comando con textos entre comillas simples (literales en Bash y en
// PowerShell), comillas dobles sin variables ni escapes, u opciones sueltas, todo en una línea (fuera de las
// comillas, un salto de línea es otro comando). Cualquier otra cosa se revisa. Borrar no está en la lista.
const CITADO = String.raw`'[^'‘’‚‛]*'|"[^"\\\x60$“”„]*"`;
const SOLO_GUARDA = new RegExp(
  String.raw`^(?!.*--raiz)\s*node[ \t]+(?:\.\/)?scripts\/(?:(?:anotar|diario)\.mjs|memoria\.mjs[ \t]+(?:guardar|buscar|conoce|corregir)|chequeos\.mjs[ \t]+agregar)(?:[ \t]+(?:--[\w-]+=)?(?:${CITADO}|[\w,.:/-]+))*\s*$`,
);

const BAJAN = /^(?:curl|wget|irm|iwr|invoke-restmethod|invoke-webrequest|start-bitstransfer)$/i;
/** Baja un programa de internet y lo corre sin que nadie lo haya leído: curl … | bash, iex (irm …). */
function correLoQueBaja(c) {
  const consola = /^(?:(?:ba|z|da|k)?sh|iex|invoke-expression|pwsh|powershell)$/i.test(c.programa);
  if (!consola && !/^(?:python[\d.]*|py|node|perl|ruby)$/i.test(c.programa)) return null;
  const da = c.palabras.slice(c.desde + 1).filter(Boolean);
  const traeCodigo = da.some((w) => /^(?:-[cepm]|--(?:eval|print))$/.test(w)); // python -m json.tool, node -e '…': lo que le llega son datos
  const loRecibe =
    BAJAN.test(c.recibe?.programa ?? '') &&
    (/^i/i.test(c.programa) ||
      (consola && da.includes('-s')) ||
      (!(traeCodigo && !consola) && da.every((w) => w.startsWith('-'))));
  const baja = loRecibe || ((consola || traeCodigo) && c.hijos?.some((x) => BAJAN.test(x.programa)));
  return baja
    ? {
        motivo: di(
          'baja un programa de internet y lo corre en este computador sin que nadie lo haya leído. Dale sí solo si conoces esa página',
          'it downloads a program from the internet and runs it on this computer without anyone reading it first. Say yes only if you know that site',
        ),
      }
    : null;
}

// El programador de tareas, cron, un servicio o lo que arranca con el computador: sigue ahí cuando Atajo se cierra. Lo que ella firma va por cada.mjs
const DE_FONDO =
  /^(?:schtasks\s(?!.*\/(?:query\b|\?))|(?:register|new|set|unregister)-scheduledtask(?![\w-])|crontab(?!\s+-l\b)|at\s+\S|launchctl\s+(?:load|bootstrap|submit|enable|unload|bootout|remove)\b|systemctl\s(?:.*\s)?(?:enable|disable|link|mask)(?=\s|$)|systemd-run\s(?:.*\s)?--on-|sc\s+create\b|new-service\b|pm2\s+startup\b|(?:reg\s+add|(?:set|new)-itemproperty)\s.*\\run(?:once)?(?!\w))/i;
function quedaCorriendo(c) {
  const linea = `${nombreDe(c.programa)}${c.linea.slice(c.programa.length)}`;
  return DE_FONDO.test(linea) && !PIDE_AYUDA.test(c.linea)
    ? {
        motivo: di(
          'cambia lo que este computador hace solo, aunque Atajo esté cerrado. Dale sí solo si lo pediste',
          'it changes what this computer does on its own, even with Atajo closed. Say yes only if you asked for it',
        ),
      }
    : null;
}

/** En Windows, lo que mira en otro computador de la red. */
function vaLejos(c) {
  const donde = process.platform === 'win32' && enOtroEquipo(c)?.slice(0, 200);
  return donde
    ? {
        motivo: di(
          `va a mirar en otro computador de la red (${donde}), y para entrar Windows le manda tu usuario y una huella de tu clave. Dale sí solo si conoces ese computador`,
          `it will look on another computer in the network (${donde}), and to get in Windows sends it your user name and a fingerprint of your password. Say yes only if you know that computer`,
        ),
      }
    : null;
}

// ---------- La decisión ----------

const TOPE_MS = 3000; // de trabajo. El hook tiene 15 segundos: si se pasa, Claude Code bloquea el comando sin decir por qué

function revisarComando(comando, ps, cwd) {
  olvidarRutas();
  olvidarDisco(cwd);
  ponerTope(TOPE_MS);
  const raiz = encontrarRaiz([cwd]);
  const afloja = aflojaUnCandado(comando);
  if (afloja) return { permissionDecision: 'deny', permissionDecisionReason: afloja };
  if (SOLO_GUARDA.test(comando) && (!raiz || dentroDe('scripts', 'scripts/anotar.mjs', cwd, raiz))) return null;
  let decision = null;
  for (const programas of lecturasDe(comando, ps, cwd)) {
    // de cada forma de leerlo queda la respuesta más estricta
    const esta = decidirSobre(programas, raiz);
    if (esta?.permissionDecision === 'deny') return esta;
    decision ??= esta;
  }
  return decision;
}

function decidirSobre(programas, raiz) {
  for (const c of programas) {
    const h = claveEn(c);
    if (h) return negar(h.nombre, h.tipo);
  }
  const pide = (k) =>
    k.repite
      ? { permissionDecision: 'deny', permissionDecisionReason: k.repite }
      : { ...preguntar(k.motivo), ...(k.borra ? { borra: k.borra, porPalabras: k.porPalabras } : {}) };
  for (const c of programas) {
    const k = firmaPorElla(c, raiz);
    if (k) return pide(k);
  }
  programas = programas.filter((c) => !soloEstaEscrito(c, raiz));
  for (const c of programas) {
    const k = delKit(c, raiz) ?? hablaPorElla(c, raiz) ?? vaLejos(c) ?? borraDeLaBase(c);
    if (k) return pide(k);
  }
  // Lo de aquí en adelante ya mira el disco
  for (const c of programas) {
    const k = cambiaElKit(c, raiz) ?? borraDatos(c, raiz) ?? correLoQueBaja(c) ?? quedaCorriendo(c) ?? quitaMateria(c);
    if (k) return pide(k);
  }
  const deEsos = noVan(raiz);
  for (const c of programas) {
    const r = claveCorriente(c, deEsos);
    if (r) return preguntar(porQueNo(r));
  }
  const enteras = programas.map((c) => claveSinNombrar(c, programas)).filter(Boolean);
  if (enteras.some((h) => !h.copia)) return sinEsaClave(enteras.find((h) => !h.copia));
  for (const c of programas) {
    const l = corrientesDePaso(c, programas, deEsos);
    if (l.length) return dejandolos(l);
  }
  for (const c of programas) {
    if (
      c.palabras.some((x) => /^(?:powershell|pwsh)$/.test(nombreDe(x))) &&
      c.palabras.some((x) => /^-e(?:c|n(?:c\w*)?)?$/i.test(x))
    ) {
      return pedirSi(
        di(
          'powershell con -EncodedCommand oculta el comando real y la guardia no puede revisarlo',
          'powershell with -EncodedCommand hides the real command, and the guard cannot check it',
        ),
      );
    }
    const apodo = /^\$\{?(\w+)\}?$/.exec(c.programa)?.[1]; // & $git push: una variable que se llama como el programa casi siempre lo es
    const x = apodo ? { programa: apodo, linea: apodo + c.linea.slice(c.programa.length) } : c;
    const regla =
      NO_CORREN.test(x.programa) || SOLO_PAQUETES.test(x.linea) || PIDE_AYUDA.test(x.linea) ? null : reglaDe(x);
    if (regla && (!apodo || regla.patron.exec(x.linea).index === 0))
      return {
        ...pedirSi(di(...regla.motivo)),
        publica: { enVivo: regla.enVivo, palabras: c.palabras.map(comoRuta), carpeta: c.carpeta },
      };
    const afuera = mandaAfuera(c, programas);
    if (afuera) return pedirSi(afuera);
    const enBloque =
      c.recibe ||
      c.palabras.some((w) => /^\$_(?:\.\w+)?$/.test(w)) ||
      c.hijos?.some((y) => y.enGrupo && /^(?:get-childitem|gci|dir|ls)$/.test(y.programa));
    if (c.ps && enBloque && BORRAN.test(c.programa))
      return pedirSi(
        di(
          'borra en bloque todo lo que le llega, sin pasar por el archivo',
          'it deletes in bulk everything it is given, for good',
        ),
      ); // gci x | Remove-Item, gci x | % { Remove-Item $_ }
    if (c.ps && c.recibe && /^(?:set-content|sc)$/.test(c.programa) && !queEscribe(c).conRuta)
      return pedirSi(
        di('cambia en bloque todos los archivos que le llegan', 'it changes in bulk every file it is given'),
      ); // gci x | Set-Content -Value ''
  }
  const [h] = enteras;
  return h
    ? preguntar(
        di(
          `va a copiar todos los archivos de ${h.donde === '.' ? 'esta carpeta' : h.donde}, también ${h.clave}. Dale una carpeta concreta o deja la clave por fuera`,
          `it will copy every file in ${h.donde === '.' ? 'this folder' : h.donde}, ${h.clave} included. Give it one specific folder or leave the key out`,
        ),
      )
    : null;
}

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
