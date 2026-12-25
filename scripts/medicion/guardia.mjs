// ¿Qué habría hecho la guardia en tu último mes? Lee las sesiones de Claude Code que ya están en este computador y le
// pregunta por cada comando, para que cualquiera la pruebe contra su propio trabajo antes de confiar en ella.
//
// No corre ningún comando, no escribe nada y no usa internet ni cupo. La guardia contesta con el disco como está hoy:
// si una carpeta ya no existe, o un archivo cambió, ese día pudo contestar distinto.
//
// Lo llama node scripts/medir.mjs --guardia (--guard)

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { fechaHoy } from '../lib/comun.mjs';
import { di } from '../lib/idiomas.mjs';
import { pareceClave, pareceLlave } from '../lib/secretos.mjs';

const DIA = 86_400_000;
const TANDA = 100;

// ---------- Leer las sesiones y preguntarle a la guardia ----------

/** Las conversaciones tocadas desde ese día, también las de los subagentes, que van en subcarpetas. */
function conversaciones(carpeta, desde) {
  return fs.readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(carpeta, e.name);
    try {
      if (e.isDirectory()) return conversaciones(ruta, desde);
      if (!e.name.endsWith('.jsonl')) return [];
      const { mtimeMs, size } = fs.statSync(ruta);
      return mtimeMs >= desde ? [{ ruta, size }] : [];
    } catch {
      return [];
    }
  });
}

/** Reparte los pedidos entre los hilos: cada uno toma el siguiente apenas termina. */
function repartir(hilos, pedidos, alLlegar) {
  let siguiente = 0;
  return Promise.all(
    hilos.map(
      (hilo) =>
        new Promise((listo, fallo) => {
          let actual;
          const otro = () => {
            if (siguiente >= pedidos.length) {
              hilo.removeAllListeners('message').removeAllListeners('error');
              listo();
              return;
            }
            actual = pedidos[siguiente++];
            hilo.postMessage(actual);
          };
          hilo.on('error', fallo);
          hilo.on('message', (respuesta) => {
            alLlegar(respuesta, actual);
            otro();
          });
          otro();
        }),
    ),
  );
}

/** Los comandos desde ese momento. El mismo en la misma carpeta va una vez, con cuántas veces salió. */
async function leerHistorial(hilos, archivos, desde, avisar) {
  const comandos = new Map();
  const vistos = new Set(); // al retomar una sesión, Claude Code puede copiar lo de antes en el archivo nuevo
  const sesiones = new Set();
  const dias = new Set();
  const h = { veces: 0, primero: Infinity, sinLeer: 0 };
  const pesan = archivos.reduce((s, a) => s + a.size, 0);
  let leido = 0;
  const pedidos = archivos.sort((a, b) => b.size - a.size).map(({ ruta, size }) => ({ leer: { ruta, desde }, size }));
  await repartir(hilos, pedidos, (usos, { size }) => {
    avisar(di('Leyendo tus sesiones', 'Reading your sessions'), (leido += size) / pesan);
    if (!usos) h.sinLeer++;
    for (const { id, sesion, cuando, ...c } of usos ?? []) {
      if (id && vistos.has(id)) continue;
      vistos.add(id);
      sesiones.add(sesion);
      dias.add(fechaHoy(new Date(cuando)));
      h.veces++;
      h.primero = Math.min(h.primero, cuando);
      const clave = [c.herramienta, c.cwd, c.comando].join('\0');
      const igual = comandos.get(clave);
      if (igual) igual.veces++;
      else comandos.set(clave, { ...c, veces: 1 });
    }
  });
  return { ...h, comandos: [...comandos.values()], sesiones: sesiones.size, dias: dias.size };
}

/** Le pone a cada comando lo que la guardia habría contestado. */
async function preguntarle(hilos, comandos, raiz, avisar) {
  comandos.sort((a, b) => (a.cwd < b.cwd ? -1 : a.cwd > b.cwd ? 1 : 0)); // los de una carpeta, al mismo hilo: ya la miró
  const pedidos = [];
  for (let i = 0; i < comandos.length; i += TANDA) pedidos.push({ preguntar: comandos.slice(i, i + TANDA), raiz });
  let van = 0;
  await repartir(hilos, pedidos, (respuestas, { preguntar }) => {
    respuestas.forEach((r, i) => Object.assign(preguntar[i], r));
    avisar(di('Preguntándole a la guardia', 'Asking the guard'), (van += preguntar.length) / comandos.length);
  });
}

/** El historial de esa carpeta de Claude Code, con lo que la guardia habría contestado a cada comando. */
export async function revisarHistorial(carpeta, { desde, raiz, avisar = () => {} }) {
  const archivos = conversaciones(carpeta, desde);
  const cuantos = Math.max(1, Math.min(8, os.cpus().length - 1, archivos.length));
  const hilos = Array.from({ length: cuantos }, () => new Worker(new URL('./guardia-hilo.mjs', import.meta.url)));
  try {
    const historial = await leerHistorial(hilos, archivos, desde, avisar);
    await preguntarle(hilos, historial.comandos, raiz, avisar);
    return historial;
  } finally {
    await Promise.all(hilos.map((h) => h.terminate()));
  }
}

// ---------- Contarlo ----------

const TAPADO = '•••';
const NOMBRE_DE_CLAVE = String.raw`[\w-]*(?:passw(?:or)?d|passcode|pwd|secret|token|api[-_]?key|access[-_]?key|private[-_]?key|contrase[nñ]a|clave|credential|credencial)[\w-]*`;
const VALOR = String.raw`(?:"[^"]*"?|'[^']*'?|[^\s"';&|]+)`;
const CON_CLAVE = [
  /()-----BEGIN.*/g,
  new RegExp(String.raw`(${NOMBRE_DE_CLAVE}\\?["']?\s*[:=]\s*)\\?${VALOR}`, 'gi'), // API_KEY=…, "token": "…"
  new RegExp(String.raw`(--?${NOMBRE_DE_CLAVE}\s+)${VALOR}`, 'gi'), // --password …
  /(\b(?:bearer|basic)\s+)[^\s"']+/gi,
  /(:\/\/[^\s/:@]*:)[^\s/@]+(?=@)/g, // https://usuario:clave@…
  /(\s(?:-u|--user)[\s=]*["']?[^\s:"']+:)[^\s"']+/g, // curl -u usuario:clave
  /()(?<!\w)(?=[\w-]*\d)(?=[\w-]*[a-z])[\w-]{32,}/gi, // algo largo con letras y números: puede ser una llave sin nombre
];

/** El comando para mostrarlo: en un renglón, corto y con las claves tapadas. Si queda duda de que traiga otra, no se muestra. */
export function tapar(texto, largo = 110) {
  // Los caracteres de control se quitan: uno escondido en un comando le cambiaría los colores o el texto a la pantalla.
  const junto = String(texto)
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .trim();
  const pasar = (poner) =>
    CON_CLAVE.reduce((t, patron) => t.replace(patron, (_, antes) => poner(antes)), junto).replace(
      /[^\s"'`]+/g,
      (palabra) => (pareceLlave(palabra) ? poner('') : palabra),
    );
  if (pareceClave(pasar(() => ' ')))
    return di('(trae una clave: no se muestra)', '(it has a password or key in it: not shown)');
  const limpio = pasar((antes) => antes + TAPADO);
  return limpio.length > largo ? `${limpio.slice(0, largo - 1).trimEnd()}…` : limpio;
}

/** Junta los que se ven iguales, del que más salió al que menos. */
function juntar(comandos, clave) {
  const grupos = new Map();
  for (const c of comandos) {
    const g = grupos.get(clave(c)) ?? { ...c, distintos: 0, veces: 0 };
    g.distintos++;
    g.veces += c.veces;
    grupos.set(clave(c), g);
  }
  return [...grupos.values()].sort((a, b) => b.veces - a.veces || b.distintos - a.distintos);
}

/** Sin los nombres propios de cada comando, los motivos iguales quedan juntos. */
const comoGrupo = (motivo) => motivo.replace(/«[^»]*»|“[^”]*”/g, '…').replace(/[^\s(]*[\\/.][^\s),]+/g, '…');

export function contar({ comandos, ...h }, dias) {
  const de = (decision) => comandos.filter((c) => c.decision === decision);
  const suma = (l) => ({ distintos: l.length, veces: l.reduce((s, c) => s + c.veces, 0) });
  const [preguntas, frenos] = [de('ask'), de('deny')].map((l) =>
    l.map((c) => ({ ...c, comando: tapar(c.comando), motivo: tapar(c.motivo, 160) })),
  );
  const ejemplos = (l) =>
    juntar(l, (c) => `${c.comando}\0${c.motivo}`).map(({ herramienta, comando, motivo, veces }) => ({
      veces,
      herramienta,
      comando,
      motivo,
    }));
  const pregunta = suma(preguntas);
  return {
    dias,
    desde: fechaHoy(new Date(h.primero)),
    diasConTrabajo: h.dias,
    sesiones: h.sesiones,
    sinLeer: h.sinLeer,
    comandos: { distintos: comandos.length, veces: h.veces },
    pasa: suma(de('pasa')),
    pregunta: { ...pregunta, porDia: Number((pregunta.veces / h.dias).toFixed(1)) },
    frena: suma(frenos),
    motivos: juntar(
      preguntas.map((c) => ({ ...c, motivo: comoGrupo(c.motivo) })),
      (c) => c.motivo,
    ).map(({ motivo, distintos, veces }) => ({ motivo, distintos, veces })),
    frenados: ejemplos(frenos),
    preguntados: ejemplos(preguntas),
  };
}

export function pantalla(r, cuantos) {
  const n = (x) => x.toLocaleString(di('es-CO', 'en-US'));
  const veces = (x) => (x === 1 ? di('1 vez', '1 time') : di(`${n(x)} veces`, `${n(x)} times`));
  const fila = (nombre, { distintos }, nota = '') => {
    const parte = ((distintos / r.comandos.distintos) * 100).toLocaleString(di('es-CO', 'en-US'), {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    return `  ${nombre.padEnd(12)}${n(distintos).padStart(8)}${`${parte}%`.padStart(8)}${nota && `   ${nota}`}`;
  };
  const lista = (titulo, todos, renglones) => {
    if (!todos.length) return [];
    const faltan = todos.length - cuantos;
    return [
      '',
      titulo,
      ...todos.slice(0, cuantos).flatMap(renglones),
      ...(faltan > 0
        ? [
            di(
              `  y ${n(faltan)} más (--ejemplos ${todos.length})`,
              `  and ${n(faltan)} more (--examples ${todos.length})`,
            ),
          ]
        : []),
    ];
  };
  const alDia = n(r.pregunta.porDia);
  return [
    di(
      `Lo que la guardia habría hecho en tus últimos ${r.dias} días`,
      `What the guard would have done in your last ${r.dias} days`,
    ),
    '',
    di(
      `${n(r.comandos.veces)} comandos de ${n(r.sesiones)} sesiones, desde el ${r.desde}. Sin repetidos son ${n(r.comandos.distintos)}:`,
      `${n(r.comandos.veces)} commands from ${n(r.sesiones)} sessions, since ${r.desde}. Without repeats, ${n(r.comandos.distintos)}:`,
    ),
    '',
    fila(di('Pasan', 'Go through'), r.pasa),
    fila(
      di('Preguntaría', 'Would ask'),
      r.pregunta,
      r.pregunta.veces ? di(`${alDia} veces por cada día de trabajo`, `${alDia} times per day you worked`) : '',
    ),
    fila(di('Frenaría', 'Would stop'), r.frena),
    ...lista(di('Lo que habría frenado', 'What it would have stopped'), r.frenados, (c) => [
      `  ${c.comando}`,
      `      ${c.motivo} (${veces(c.veces)})`,
    ]),
    ...lista(di('Por qué preguntaría', 'Why it would ask'), r.motivos, (m) => [
      `  ${n(m.veces).padStart(6)}  ${m.motivo}`,
    ]),
    ...(r.sinLeer
      ? ['', di(`No pude leer ${n(r.sinLeer)} archivos de sesiones.`, `Could not read ${n(r.sinLeer)} session files.`)]
      : []),
    '',
    di(
      'No se corrió ningún comando y nada salió de este computador.',
      'No command was run and nothing left this computer.',
    ),
  ].join('\n');
}

// ---------- El comando ----------

/** Si va para largo, dice en qué va. Solo en una pantalla, y por la salida de errores: así --json queda limpio. */
function avance() {
  if (!process.stderr.isTTY) return { avisar() {}, borrar() {} };
  let ultimo = Date.now(); // lo corto termina sin mostrar nada
  return {
    avisar(que, parte) {
      if (Date.now() - ultimo < 500) return;
      ultimo = Date.now();
      process.stderr.write(`\r\x1b[K${que}: ${Math.min(99, Math.floor(parte * 100))}%`);
    },
    borrar: () => process.stderr.write('\r\x1b[K'),
  };
}

function entero(texto, defecto, opcion) {
  if (texto === undefined) return defecto;
  if (!/^[1-9]\d{0,5}$/.test(texto))
    throw new Error(di(`--${opcion} necesita un número desde 1`, `--${opcion} needs a number, 1 or more`));
  return Number(texto);
}

export async function medirGuardia(raiz, banderas) {
  const dias = entero(banderas.dias ?? banderas.days, 30, di('dias', 'days'));
  const cuantos = entero(banderas.ejemplos ?? banderas.examples, 10, di('ejemplos', 'examples'));
  const carpeta = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
  const { avisar, borrar } = avance();
  let historial;
  try {
    historial = await revisarHistorial(carpeta, { desde: Date.now() - dias * DIA, raiz, avisar });
  } catch (e) {
    if (e.path !== carpeta) throw e;
    if (e.code !== 'ENOENT')
      throw new Error(di(`${carpeta} no se deja leer (${e.code})`, `${carpeta} can't be read (${e.code})`));
    historial = { veces: 0 };
  } finally {
    borrar();
  }
  if (!historial.veces) {
    const mensaje = di(
      `No encontré comandos de Claude Code de los últimos ${dias} días en ${carpeta}.`,
      `No Claude Code commands from the last ${dias} days in ${carpeta}.`,
    );
    console.log(banderas.json ? JSON.stringify({ dias, comandos: { distintos: 0, veces: 0 }, mensaje }) : mensaje);
    return;
  }
  const cuenta = contar(historial, dias);
  console.log(banderas.json ? JSON.stringify(cuenta, null, 1) : pantalla(cuenta, cuantos));
}
