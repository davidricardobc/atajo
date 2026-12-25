// ¿De verdad lo escribió ella? Una firma es un archivo, y un archivo lo puede escribir cualquier programa. Por eso,
// antes de usarla, se busca el «firmo» en la conversación donde se firmó, que la escribe Claude Code. Si no aparece, la
// firma no vale y se pide otra vez.
//
// Lo que esto no cierra: un programa que corre con el usuario de la persona puede hacer lo que ella puede, también
// escribir en ese archivo. En una empresa, el sí va donde el agente no puede escribir: el PR y los ambientes
// protegidos (--por-pr).
//
// EN: Did the person really type it? A signature is a file, and any program can write a file. So before using one,
// the "I sign" is looked up in the conversation where it was signed, which Claude Code writes. If it isn't there, the
// signature doesn't count and is asked for again. What this doesn't close: a program running as the user can write to
// that file too. In a company, the yes belongs where the agent can't write: the PR and protected environments.

import fs from 'node:fs';
import path from 'node:path';

const PEDAZO = 1 << 20;
const MINUTO = 60_000;
const CERCA_MS = 2 * MINUTO; // entre lo que ella escribió y lo que quedó apuntado

/**
 * Toda la decisión, en un solo lugar: ¿este mensaje lo escribió una persona? Recibe lo que Claude Code dice de él:
 * por dónde entró (`entrypoint`) y, si los trae, de quién vino (`turnOrigin`) y cómo llegó (`promptSource`).
 * En VS Code, lo que ella teclea llega con promptSource «sdk» y turnOrigin «human»: manda turnOrigin.
 */
export function loEscribioUnaPersona({ entrypoint, turnOrigin, promptSource, isMeta, isSidechain } = {}) {
  if (/^sdk/.test(entrypoint ?? '') || isMeta || isSidechain) return false;
  if (turnOrigin) return turnOrigin === 'human';
  return promptSource !== 'system';
}

const textosDe = ({ message }) => {
  const dice = message?.content;
  return typeof dice === 'string' ? [dice] : (dice ?? []).filter((x) => x?.type === 'text').map((x) => x.text);
};

/** ¿Ese renglón de la conversación es el mensaje que se busca? */
function esElMensaje(renglon, { sesion, cuando, patron }) {
  if (renglon.length > 50_000 || !renglon.includes('"user"')) return false; // casi todos: no vale la pena abrirlos
  try {
    const r = JSON.parse(renglon);
    return (
      r.type === 'user' &&
      r.sessionId === sesion &&
      Math.abs(Date.parse(r.timestamp) - cuando) <= CERCA_MS &&
      loEscribioUnaPersona(r) &&
      textosDe(r).some((t) => patron.test(t))
    );
  } catch {
    return false;
  }
}

/** ¿La conversación ya va en algo muy anterior a esa hora? Entonces más atrás tampoco está. */
function yaEsAntes(renglones, cuando) {
  const hora = renglones.map((l) => /"timestamp":"([^"]{10,40})"/.exec(l.slice(-3000))?.[1]).find(Boolean);
  return Date.parse(hora) < cuando - 30 * MINUTO;
}

/** Busca desde el final y por pedazos: una conversación larga pesa decenas de MB. */
export function loDijoAhi(ruta, { sesion, cuando, patron }) {
  if (!ruta || !sesion || !cuando || path.basename(ruta) !== `${sesion}.jsonl`) return false;
  let archivo;
  try {
    archivo = fs.openSync(ruta, 'r');
  } catch {
    return false; // se borró
  }
  try {
    let hasta = fs.fstatSync(archivo).size;
    let resto = Buffer.alloc(0); // el renglón que quedó partido entre dos pedazos
    while (hasta > 0) {
      const desde = Math.max(0, hasta - PEDAZO);
      const pedazo = Buffer.alloc(hasta - desde);
      fs.readSync(archivo, pedazo, 0, pedazo.length, desde);
      const corte = desde ? pedazo.indexOf(10) + 1 : 0;
      const renglones = Buffer.concat([pedazo.subarray(corte), resto])
        .toString('utf8')
        .split('\n');
      if (renglones.some((l) => esElMensaje(l, { sesion, cuando, patron }))) return true;
      if (yaEsAntes(renglones, cuando)) return false;
      resto = Buffer.from(pedazo.subarray(0, corte));
      hasta = desde;
    }
    return false;
  } finally {
    fs.closeSync(archivo);
  }
}
