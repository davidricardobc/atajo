#!/usr/bin/env node
// El tablero de la persona: su semana, sus metas, sus mensajes y sus documentos en una página, con una caja para hablarle a Atajo.
// Todo pasa en su computador y no gasta tokens.
//
// Uso:
//   node scripts/tablero.mjs                      lo abre en el navegador y queda en segundo plano
//        [--puerto 8780] [--sin-abrir] [--aqui]   con --aqui, se queda en esta ventana
//   node scripts/tablero.mjs --al-abrir           lo usa el ícono: termina en 1 si la persona prefiere que abra la conversación

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encontrarRaiz, esEjecucionDirecta, leerArgumentos, leerKit } from './lib/comun.mjs';
import { abrirYa, pedirPantalla } from './lib/abrir.mjs';
import { leerPuerto, servirAparte, servirAqui, yaAbierta } from './lib/pagina-local.mjs';
import { comoLeHablo } from './lib/persona.mjs';
import { copiarSiToca } from './lib/copia.mjs';
import { crearServidor, huellaDelTablero } from './lib/tablero-servidor.mjs';
import { di, hablarComo } from './lib/idiomas.mjs';
import { repasar } from './vista.mjs';

const PUERTO = 8780;

/** Lo que pudo quedar a medias desde la última vez: el inglés, o el ícono si la carpeta se movió. Nada de esto impide abrir. */
async function ponerAlDia(raiz) {
  const enIngles =
    fs.existsSync(path.join(raiz, '.atajo', 'en-ingles')) || fs.existsSync(path.join(raiz, '.atajo', 'idioma-es'));
  if (enIngles)
    try {
      if ((await import('./idioma.mjs')).repararIdioma(raiz)) hablarComo(raiz);
    } catch {
      /* la próxima vez */
    }
  try {
    (await import('./icono.mjs')).seguirLaCarpeta(raiz);
  } catch {
    /* la próxima vez */
  }
}

/** Su dirección, con la llave. Si no está abierto, lo prende. */
export async function direccion(raiz, puerto) {
  if (process.env.ATAJO_ABRIR_SIMULAR) return `http://127.0.0.1:${PUERTO}/#llave-simulada-1234567890`; // para medir: no deja nada corriendo
  return (
    (await yaAbierta(raiz, 'tablero', huellaDelTablero(raiz))) ||
    servirAparte(raiz, fileURLToPath(import.meta.url), puerto === undefined ? [] : ['--puerto', String(puerto)])
  );
}

async function principal() {
  encontrarRaiz([process.cwd()]); // para que hasta un error en las opciones salga en su idioma
  const { banderas } = leerArgumentos(process.argv.slice(2), {
    sinValor: ['sin-abrir', 'aqui', 'al-abrir'],
    conValor: ['puerto'],
  });
  const raiz = encontrarRaiz([banderas.raiz]);
  if (!raiz) throw new Error(di('no encontré la carpeta de Atajo', "I couldn't find the Atajo folder"));
  pedirPantalla();
  if (process.env.ATAJO_CHARLA && !banderas['al-abrir']) {
    console.log(
      di(
        'Ya lo tiene abierto: es la página donde te está leyendo.',
        "They already have it open: it's the page where they're reading you.",
      ),
    );
    return;
  }
  if (banderas['al-abrir']) await ponerAlDia(raiz);
  const vista = banderas['al-abrir'] ? repasar(raiz).catch(() => false) : null; // en la carpeta, solo lo suyo
  if (banderas['al-abrir'] && leerKit(raiz).abrir === 'conversacion') {
    await vista;
    process.exitCode = 1;
    return;
  }
  if (banderas['al-abrir'])
    console.log(
      { es: '\n  Abriendo tu tablero…', usted: '\n  Abriendo su tablero…', en: '\n  Opening your board…' }[
        comoLeHablo(raiz)
      ],
    );
  const puerto = leerPuerto(banderas);
  let url;
  if (banderas.aqui) url = await servirAqui(raiz, 'tablero', crearServidor({ raiz }), puerto, PUERTO);
  else url = await direccion(raiz, puerto);
  if (!banderas['al-abrir'])
    console.log(
      di(
        `Su tablero: ${url}\nSi le das la dirección, va completa: lo que sigue al # es la llave. Solo se ve en este computador. Se actualiza solo con lo que anotes.`,
        `Their board: ${url}\nIf you give them the address, include all of it: what comes after the # is the key. It can only be seen on this computer. It updates by itself as you save things.`,
      ),
    );
  if (!banderas['sin-abrir'] && !(await abrirYa(url)))
    throw new Error(di('no pude abrir el navegador', "I couldn't open the browser"));
  await vista;
  await copiarSiToca(raiz);
}

if (esEjecucionDirecta(import.meta.url))
  principal().catch((e) => {
    console.error(di(`No pude: ${e.message}`, `I couldn't: ${e.message}`));
    process.exitCode = 1;
  });
