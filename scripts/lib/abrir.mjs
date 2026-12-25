// Abre una dirección o un archivo con el programa que la persona usa para eso. Va como argumento suelto, sin consola:
// nada de lo que traiga el nombre se ejecuta.
//
// Para las pruebas, ATAJO_ABRIR_SIMULAR: no se abre, no se copia y no se toca el escritorio de nadie. Con 1, dice qué abriría;
// con la ruta de un archivo, lo anota ahí y sigue como si hubiera abierto (así se prueba con gente simulada).

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { di } from './idiomas.mjs';

/**
 * La ruta completa de un programa de Windows. Por su nombre solo, Windows busca primero en la carpeta de trabajo: ahí
 * alguien podría haber dejado otro que se llame igual.
 */
export const deWindows = (nombre) =>
  path.join(
    process.env.SystemRoot ?? 'C:\\Windows',
    { 'explorer.exe': '', 'powershell.exe': 'System32\\WindowsPowerShell\\v1.0' }[nombre] ?? 'System32',
    nombre,
  );

/** true si el programa arrancó. Queda suelto: no se espera a que termine. */
export function lanzar(programa, argumentos, extra = {}) {
  return new Promise((listo) => {
    const hijo = spawn(programa, argumentos, { detached: true, stdio: 'ignore', ...extra });
    hijo.on('error', () => listo(false));
    hijo.on('spawn', () => {
      hijo.unref();
      listo(true);
    });
  });
}

/** true en una sesión de la nube (claude.ai/code): corre en una máquina prestada, sin pantalla, que se borra. La pone Claude Code. */
export const enLaNube = () => process.env.CLAUDE_CODE_REMOTE === 'true';
/** true si no ve este computador: escribe desde el celular (Remote Control) o en la nube. ATAJO_CELULAR la pone Atajo.cmd; las otras, Claude Code. */
export const desdeElCelular = () =>
  enLaNube() || process.env.ATAJO_CELULAR === '1' || Boolean(process.env.CLAUDE_CODE_BRIDGE_SESSION_ID);

/** Lo que necesita pantalla, escritorio o quedarse instalado no sirve allá: el programa lo dice, en vez de contestar «listo». */
export function pedirPantalla() {
  if (enLaNube())
    throw new Error(
      di(
        'esta sesión está en la nube, en una máquina sin pantalla que se borra al terminar. Eso se hace en su computador, con Atajo abierto allá',
        'this session is in the cloud, on a machine with no screen that is wiped when it ends. That happens on their computer, with Atajo open there',
      ),
    );
}

/** true si no hay que abrir nada: es una prueba (lo dice o lo anota), o Atajo está haciendo solo algo programado y ella no está mirando. */
export function simulado(linea) {
  if (process.env.ATAJO_SOLO) return true;
  const donde = process.env.ATAJO_ABRIR_SIMULAR;
  if (!donde) return false;
  if (donde === '1') console.log(linea);
  else fs.appendFileSync(donde, `${JSON.stringify(linea)}\n`);
  return true;
}

/**
 * Con qué se abre cada cosa: [programa, argumentos, extra]. En Windows un archivo se abre por su ruta y con el Explorador:
 * rundll32 no encuentra uno que tenga una tilde (como file:///…) ni un emoji («Factura ✅.pdf»), y no avisa.
 */
export function conQue(destino, sistema = process.platform) {
  if (sistema !== 'win32') return [sistema === 'darwin' ? 'open' : 'xdg-open', [destino]];
  if (/^(?!file:)[a-z][\w+.-]+:/i.test(destino))
    return [deWindows('rundll32.exe'), ['url.dll,FileProtocolHandler', destino]];
  const ruta = /^file:/i.test(destino) ? fileURLToPath(destino) : destino;
  return [deWindows('explorer.exe'), [`"${ruta}"`], { windowsVerbatimArguments: true }];
}

/** Devuelve true si lo abrió (o si está simulando). */
export async function abrirYa(destino) {
  return simulado(`Abriría: ${destino}`) || lanzar(...conQue(destino));
}

/** Abre la carpeta con el archivo señalado, para arrastrarlo a un chat o a un correo. */
export async function mostrarEnCarpeta(ruta) {
  if (simulado(`Mostraría: ${ruta}`)) return true;
  if (process.platform === 'win32')
    return lanzar(deWindows('explorer.exe'), [`/select,"${ruta}"`], { windowsVerbatimArguments: true });
  return process.platform === 'darwin' ? lanzar('open', ['-R', ruta]) : lanzar('xdg-open', [path.dirname(ruta)]);
}
