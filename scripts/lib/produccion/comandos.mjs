// @ts-check
// git y los comandos que la persona firmó, corridos sin ventanas y con un tope de tiempo. Aquí no se decide nada de
// producción: esto solo corre, espera y devuelve lo que pasó.
//
// EN: Runs git and the commands the person signed, with no prompts and a time limit. It makes no decisions about
// production: it only runs things, waits and reports what happened.

/** @import { Firma } from './tipos.mjs' */

import { spawn, spawnSync } from 'node:child_process';
import { di } from '../idiomas.mjs';

export const MINUTO = 60_000;
export const DIA = 24 * 60 * MINUTO;

// Solo en las pruebas: cuántos milisegundos dura un «segundo». La guardia no deja ponerlo desde un comando
const rapido = () => Number(process.env.ATAJO_PRODUCCION_RAPIDO) || 0;
export const segundos = (s) =>
  new Promise((listo) => {
    setTimeout(listo, s * (rapido() || 1000));
  });

export const corta = (sha) => String(sha ?? '').slice(0, 7);

/** Lo último que dijo un comando, sin colores: ahí es donde cuenta por qué falló. */
export function cola(texto, tope = 1200) {
  const limpio = String(texto ?? '')
    .replace(/\x1b\[[\d;]*[A-Za-z]/g, '')
    .trim();
  return limpio.length > tope ? `…${limpio.slice(-tope)}` : limpio;
}

// Que nada se quede esperando a alguien: ni una contraseña, ni un editor
const SIN_VENTANAS = {
  GIT_TERMINAL_PROMPT: '0',
  GCM_INTERACTIVE: 'never',
  GIT_EDITOR: 'true',
  GIT_MERGE_AUTOEDIT: 'no',
};

// ---------- git ----------

export function git(carpeta, ...args) {
  const r = spawnSync('git', ['-C', carpeta, ...args], {
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 128e6,
    timeout: 5 * MINUTO,
    env: { ...process.env, ...SIN_VENTANAS },
  });
  return {
    ok: r.status === 0,
    sale: String(r.stdout ?? '').trim(),
    error: cola(r.stderr || r.error?.message || r.stdout, 600),
  };
}

/** Lo mismo, cuando seguir después de un error de git sería peligroso. */
export function deGit(carpeta, ...args) {
  const r = git(carpeta, ...args);
  if (!r.ok) throw new Error(`git ${args[0]}: ${r.error}`);
  return r.sale;
}

export const ramaDeAhora = (carpeta) => git(carpeta, 'branch', '--show-current').sale;
export const hayRama = (carpeta, rama) => git(carpeta, 'rev-parse', '--verify', '-q', `refs/heads/${rama}`).ok;

export const sinGuardar = (carpeta) => git(carpeta, 'status', '--porcelain', '--untracked-files=no').sale;

/**
 * Suelta lo que se estaba juntando y abre esa rama, sin nada en el índice. Lo que un gancho o una prueba haya cambiado
 * encima no se pierde: si no cabe en la rama, queda en `git stash list`, y devuelve con qué nombre buscarlo ahí.
 */
export function volverALaRama(carpeta, rama, desde = 'HEAD') {
  const abrirla = () => {
    const r = git(carpeta, 'switch', '--quiet', rama);
    return ramaDeAhora(carpeta) === rama ? '' : r.error; // un gancho puede fallar después de cambiar de rama
  };
  if (git(carpeta, 'reset', '--merge', desde).ok && !abrirla()) return '';
  const copia = deGit(carpeta, 'stash', 'create');
  const nombre = copia && di(`Atajo: lo que no cupo en ${rama}`, `Atajo: what didn't fit on ${rama}`);
  if (copia) {
    deGit(carpeta, 'stash', 'store', '-m', nombre, copia);
    deGit(carpeta, 'reset', '--hard', desde);
  }
  const error = abrirla();
  if (error) throw new Error(`git switch: ${error}`);
  return nombre;
}

/** Archivos nuevos que nadie ha metido a git: aquí las pruebas los ven y en producción no van a estar. */
export const sueltos = (carpeta) =>
  git(carpeta, '-c', 'core.quotepath=off', 'ls-files', '--others', '--exclude-standard')
    .sale.split('\n')
    .filter(Boolean);

/**
 * Lo que falta por guardar en el proyecto, o ''. Los sueltos que ya estaban cuando firmó no cuentan.
 * @param {Firma} f
 */
export function porGuardar(f) {
  if (sinGuardar(f.carpeta)) {
    return di(
      "hay cambios sin guardar: node scripts/produccion.mjs revisar N --guardar 'qué cambiaste'",
      "there are uncommitted changes: node scripts/produccion.mjs review N --guardar 'what you changed'",
    );
  }
  const nuevos = sueltos(f.carpeta).filter((x) => !f.sueltos?.includes(x));
  if (!nuevos.length) return '';
  const cuales = nuevos.slice(0, 4).join(', ');
  return di(
    `hay archivos nuevos que no están en git (${cuales}): aquí las pruebas los ven, pero en producción no van a ` +
      'estar. Guárdalos con --guardar o quítalos',
    `there are new files not in git (${cuales}): the tests see them here, but they won't be in production. ` +
      'Commit them with --guardar or take them out',
  );
}

// ---------- Los comandos que firmó ----------

/** Para el programa y todo lo que abrió: un despliegue suele dejar hijos. */
function parar(proceso) {
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(proceso.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    return;
  }
  try {
    process.kill(-proceso.pid, 'SIGKILL');
  } catch {
    /* ya terminó */
  }
}

/**
 * Devuelve si salió bien y lo último que dijo (`sale`), y aparte la salida y los avisos. Con `callado`, no cuenta que
 * se pasó del tope.
 */
export function correr(comando, carpeta, { minutos = 10, tope = minutos * MINUTO, mas = {}, callado = false } = {}) {
  return new Promise((listo) => {
    const proceso = spawn(comando, {
      shell: true,
      cwd: carpeta,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...SIN_VENTANAS, ...mas },
      detached: process.platform !== 'win32',
    });
    let dijo = '';
    const aparte = { salida: '', avisos: '' };
    const oir = (tubo, cual) => {
      tubo.setEncoding('utf8');
      tubo.on('data', (x) => {
        dijo = (dijo + x).slice(-20_000);
        aparte[cual] = (aparte[cual] + x).slice(-20_000);
      });
    };
    oir(proceso.stdout, 'salida');
    oir(proceso.stderr, 'avisos');

    const soltar = () => {
      for (const tubo of [proceso.stdout, proceso.stderr]) tubo.destroy();
      listo({ ok: false, sale: cola(dijo), ...aparte });
    };
    const reloj = setTimeout(() => {
      if (!callado) {
        dijo +=
          `\n` +
          `${di(`Se pasó de ${minutos} minutos y lo paré.`, `It went over ${minutes(minutos)} and I stopped it.`)}`;
      }
      parar(proceso);
      // Si algo que dejó suelto todavía tiene la salida tomada, el cierre no llega nunca: no se espera
      setTimeout(soltar, 5000).unref();
    }, tope);
    proceso.on('error', (e) => {
      clearTimeout(reloj);
      listo({ ok: false, sale: e.message, ...aparte });
    });
    proceso.on('close', (codigo) => {
      clearTimeout(reloj);
      listo({ ok: codigo === 0, sale: cola(dijo), ...aparte });
    });
  });
}
const minutes = (n) => `${n} minute${n === 1 ? '' : 's'}`;
