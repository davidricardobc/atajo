// Un hilo de guardia.mjs: lee una sesión, o le pregunta a la guardia por una tanda de comandos. Un historial puede pesar
// varios gigas y traer decenas de miles de comandos: con uno solo se iba media hora.

import fs from 'node:fs';
import { parentPort } from 'node:worker_threads';
import { decidir } from '../guardia.mjs';
import { esDeRed } from '../lib/consola.mjs';
import { di, hablarComo } from '../lib/idiomas.mjs';

const PEDAZO = 4 << 20;
const RECUERDA = 5000; // rutas de cada clase: de ahí en adelante pesa más en memoria de lo que ahorra
const MARCA = Buffer.from('"type":"tool_use"');

/**
 * Los renglones donde Claude usó la consola. Casi todo lo demás son respuestas e imágenes: se busca en los bytes y solo
 * esos renglones se vuelven texto.
 */
function* renglonesConComando(ruta) {
  const abierto = fs.openSync(ruta, 'r');
  try {
    let bytes = Buffer.allocUnsafe(PEDAZO);
    let resto = 0; // lo que quedó de un renglón sin terminar, al comienzo de `bytes`
    for (let fin = false; !fin;) {
      if (resto === bytes.length) bytes = Buffer.concat([bytes, Buffer.allocUnsafe(bytes.length)]);
      const leidos = fs.readSync(abierto, bytes, resto, bytes.length - resto, null);
      fin = leidos === 0;
      const lleno = bytes.subarray(0, resto + leidos);
      const hasta = fin ? lleno.length : lleno.lastIndexOf(10) + 1;
      yield* enEstePedazo(lleno.subarray(0, hasta));
      bytes.copyWithin(0, hasta, lleno.length);
      resto = lleno.length - hasta;
    }
  } finally {
    fs.closeSync(abierto);
  }
}

function* enEstePedazo(bytes) {
  for (let i = bytes.indexOf(MARCA); i !== -1;) {
    const salto = bytes.indexOf(10, i);
    const fin = salto === -1 ? bytes.length : salto;
    const renglon = bytes.toString('utf8', bytes.lastIndexOf(10, i) + 1, fin);
    if (/"name":"(?:Bash|PowerShell)"/.test(renglon)) yield renglon;
    i = bytes.indexOf(MARCA, fin);
  }
}

function comandosDe({ ruta, desde }) {
  const comandos = [];
  for (const renglon of renglonesConComando(ruta)) {
    let r;
    try {
      r = JSON.parse(renglon);
    } catch {
      continue; // un renglón a medias: Claude Code se cerró mientras lo escribía
    }
    const cuando = Date.parse(r?.timestamp);
    if (!(cuando >= desde) || !Array.isArray(r.message?.content)) continue;
    for (const uso of r.message.content) {
      const comando = uso?.input?.command;
      if (uso?.type !== 'tool_use' || !/^(?:Bash|PowerShell)$/.test(uso.name) || typeof comando !== 'string') continue;
      const cwd = typeof r.cwd === 'string' ? r.cwd : '';
      comandos.push({ id: uso.id, sesion: r.sessionId ?? ruta, cuando, herramienta: uso.name, comando, cwd });
    }
  }
  return comandos;
}

/**
 * La guardia mira el disco de nuevo con cada comando, porque el anterior pudo cambiarlo. Aquí no corre ninguno: cada
 * cosa se mira una vez, y va varias veces más rápido. Solo vale en este hilo.
 */
function mirarUnaVez() {
  const recordar = (hacer) => {
    const visto = new Map();
    return (ruta, opciones) => {
      const clave = `${ruta}\0${JSON.stringify(opciones) ?? ''}`;
      if (visto.size > RECUERDA) visto.clear();
      if (!visto.has(clave)) {
        try {
          visto.set(clave, { da: hacer(ruta, opciones) });
        } catch (error) {
          visto.set(clave, { error });
        }
      }
      const { da, error } = visto.get(clave);
      if (error) throw error;
      return da;
    };
  };
  Error.stackTraceLimit = 0; // buscar algo que no está crea un error, y armar cada uno con su rastro sale caro
  const { native } = fs.realpathSync;
  for (const cual of ['existsSync', 'statSync', 'readdirSync', 'readFileSync', 'realpathSync'])
    fs[cual] = recordar(fs[cual]);
  fs.realpathSync.native = recordar(native);
}

/** Del motivo queda la primera frase: lo que sigue le dice a la persona o a Claude qué hacer, y aquí ya pasó. */
const enCorto = (motivo) =>
  motivo
    .replace(/^(?:Atajo pide confirmación|Atajo needs your OK|No corrió|It didn't run): /, '')
    .replace(/^Atajo (?=bloque|blocked)/, '')
    .split(/: |\. (?=\p{Lu})/u)[0] // «git checkout . descarta…» no termina en ese punto
    .replace(/\.$/, '');

function respuesta({ herramienta, comando, cwd }) {
  try {
    // Mirar una carpeta de la red saldría de este computador: esos comandos se revisan como si fueran de aquí.
    const d = decidir({ tool_name: herramienta, tool_input: { command: comando }, cwd: esDeRed(cwd) ? '' : cwd });
    return { decision: d?.permissionDecision ?? 'pasa', motivo: d ? enCorto(d.permissionDecisionReason) : '' };
  } catch {
    // Con el gancho pasa lo mismo: si la guardia falla, pregunta.
    return { decision: 'ask', motivo: di('la guardia no pudo revisarlo', 'the guard could not check it') };
  }
}

parentPort.on('message', ({ leer, preguntar, raiz }) => {
  if (leer) {
    try {
      parentPort.postMessage(comandosDe(leer));
    } catch {
      parentPort.postMessage(null); // una sesión que no se deja leer no daña la cuenta de las demás
    }
    return;
  }
  hablarComo(raiz);
  parentPort.postMessage(preguntar.map(respuesta));
});

// Dentro de una sesión de Claude Code, esa variable le diría a la guardia que todos los comandos son de esta carpeta.
delete process.env.CLAUDE_PROJECT_DIR;
mirarUnaVez();
