// Abrir una página de Atajo y seguir: queda corriendo aparte, y ni la terminal ni el agente se quedan esperando.
// Lo usan el tablero y /memoria. Pedirla dos veces no deja dos corriendo.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { KIT, leerTexto } from './comun.mjs';
import { escuchar, pruebaDe } from './servidor-local.mjs';
import { di } from './idiomas.mjs';

const notaDe = (raiz, nombre) => path.join(raiz, '.atajo', `pagina-${nombre}.json`);

/** Con esto se reconoce si una página que ya está abierta es la de esta carpeta, en este idioma y con este código. */
export function huella(raiz, idioma, codigo) {
  const fechas = ['scripts/lib/servidor-local.mjs', 'plantillas/base.css', 'plantillas/una-vez.js', ...codigo].map(
    (f) => {
      try {
        return fs.statSync(path.join(KIT, f)).mtimeMs;
      } catch {
        return 0;
      }
    },
  );
  return crypto
    .createHash('sha1')
    .update([path.resolve(raiz), idioma, ...fechas].join('|'))
    .digest('hex')
    .slice(0, 16);
}

/** Lo que contesta esa dirección, en un segundo o nada. Sin fetch: carga más lento, y esto pasa cada vez que se abre la página. */
const pedir = (url) =>
  new Promise((ok, mal) => {
    http
      .get(url, { agent: false, signal: AbortSignal.timeout(1000) }, (r) => {
        let dice = '';
        r.setEncoding('utf8')
          .on('data', (d) => {
            dice += d;
            if (dice.length > 5000) r.destroy(new Error('no es la mía'));
          })
          .on('end', () => ok(dice))
          .on('error', mal);
      })
      .on('error', mal);
  });

/** La dirección de la que ya está abierta, o ''. En ese puerto puede contestar otro programa: no se le da la llave, se le pide que pruebe que la sabe. */
export async function yaAbierta(raiz, nombre, quien) {
  try {
    const { url } = JSON.parse(leerTexto(notaDe(raiz, nombre)));
    const [, puerto, llave] = /^http:\/\/127\.0\.0\.1:(\d+)\/#([\w-]+)$/.exec(url);
    const reto = crypto.randomBytes(16).toString('hex');
    return JSON.parse(await pedir(`http://127.0.0.1:${puerto}/api/aqui?reto=${reto}`)).prueba ===
      pruebaDe(llave, reto, puerto, quien)
      ? url
      : '';
  } catch {
    return '';
  }
}

/** Se apaga sola después de `minutos` sin que nadie la use. */
export function apagarSinUso(servidor, minutos) {
  let reloj = null;
  const seguir = () => {
    clearTimeout(reloj);
    reloj = setTimeout(() => {
      servidor.close();
      servidor.closeAllConnections?.();
    }, minutos * 60_000);
    reloj.unref();
  };
  servidor.on('request', seguir);
  servidor.on('listening', seguir);
  servidor.on('close', () => clearTimeout(reloj));
}

/** La sirve en este mismo proceso y deja anotado dónde está mientras siga abierta. `servidor` trae su llave. */
export async function servirAqui(raiz, nombre, servidor, puerto, deSiempre) {
  const nota = notaDe(raiz, nombre);
  let url;
  try {
    url = `http://127.0.0.1:${await escuchar(servidor, puerto ?? deSiempre, { intentos: puerto === undefined ? 10 : 1 })}/#${servidor.llave}`;
  } catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
    throw new Error(
      puerto === undefined
        ? di(
            `los puertos ${deSiempre} a ${deSiempre + 9} están ocupados: escoge otro con --puerto`,
            `ports ${deSiempre} to ${deSiempre + 9} are busy: pick another one with --puerto`,
          )
        : di(
            `el puerto ${puerto} está ocupado: quita --puerto y escojo uno libre`,
            `port ${puerto} is busy: remove --puerto and I'll pick a free one`,
          ),
    );
  }
  fs.mkdirSync(path.dirname(nota), { recursive: true });
  fs.rmSync(nota, { force: true });
  fs.writeFileSync(nota, JSON.stringify({ url, pid: process.pid }), { mode: 0o600 }); // trae la llave: solo la lee este usuario
  servidor.on('close', () => {
    try {
      if (leerTexto(nota).includes(url)) fs.rmSync(nota, { force: true });
    } catch {
      /* ya no está */
    }
  });
  return url;
}

/** Deja corriendo aparte `programa` (el que la sirve con --aqui) y devuelve la dirección. */
export function servirAparte(raiz, programa, argumentos) {
  // Su carpeta de trabajo es otra: así no impide borrar o mover la de Atajo en Windows.
  const hijo = spawn(process.execPath, [programa, ...argumentos, '--aqui', '--sin-abrir', '--raiz', raiz], {
    cwd: os.tmpdir(),
    env: { ...process.env, CLAUDE_PROJECT_DIR: raiz, ATAJO_SOLO: '' },
    detached: true,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((ok, mal) => {
    let dicho = '';
    let error = '';
    hijo.stderr.on('data', (d) => {
      error += d;
    });
    hijo.stdout.on('data', (d) => {
      dicho += d;
      const url = /http:\/\/127\.0\.0\.1:\d+\/#[\w-]+(?=\s)/.exec(dicho)?.[0];
      if (!url) return;
      for (const s of [hijo.stdout, hijo.stderr]) s.destroy();
      hijo.unref();
      ok(url);
    });
    hijo.on('exit', () =>
      mal(new Error(error.replace(/^Atajo:\s*/, '').trim() || di('la página no arrancó', "the page didn't start"))),
    );
  });
}

/** --puerto, revisado. undefined si no vino. */
export function leerPuerto(banderas) {
  if (banderas.puerto === undefined) return undefined;
  const p = Number(banderas.puerto);
  if (!(Number.isInteger(p) && p >= 0 && p < 65536))
    throw new Error(di('--puerto lleva un número', '--puerto takes a number'));
  return p;
}
