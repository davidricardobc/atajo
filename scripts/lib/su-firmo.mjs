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
const MARGEN_MS = 2 * MINUTO; // el mensaje puede quedar apuntado un poco después que la firma

/**
 * Toda la decisión, en un solo lugar: ¿este mensaje lo escribió una persona? Recibe lo que Claude Code dice de él:
 * por dónde entró (`entrypoint`) y, si los trae, de quién vino (`turnOrigin`) y cómo llegó (`promptSource`).
 * En VS Code, lo que ella teclea llega con promptSource «sdk» y turnOrigin «human»: manda turnOrigin.
 * Lo que escribe mientras Claude trabaja queda en fila y se apunta distinto, como `attachment`.
 */
export function loEscribioUnaPersona({ entrypoint, turnOrigin, promptSource, isMeta, isSidechain, attachment } = {}) {
  if (/^sdk/.test(entrypoint ?? '') || isMeta || isSidechain) return false;
  if (attachment) {
    const { type, commandMode, origin, isMeta: deUnPrograma } = attachment;
    const suyo = !origin || (origin.kind ?? origin) === 'human';
    return type === 'queued_command' && commandMode === 'prompt' && suyo && !deUnPrograma;
  }
  if (turnOrigin) return turnOrigin === 'human';
  return promptSource !== 'system';
}

const textosDe = ({ message, attachment }) => {
  const dice = attachment ? attachment.prompt : message?.content;
  return typeof dice === 'string' ? [dice] : (dice ?? []).filter((x) => x?.type === 'text').map((x) => x.text);
};

/** ¿Ese renglón de la conversación es el mensaje que se busca? */
function esElMensaje(renglon, { sesion, desde, hasta, patron }) {
  // casi todos: no vale la pena abrirlos
  if (renglon.length > 50_000 || !/"(?:user|queued_command)"/.test(renglon)) return false;
  try {
    const r = JSON.parse(renglon);
    const cuando = Date.parse(r.timestamp);
    return (
      (r.type === 'user' || (r.type === 'attachment' && r.attachment)) &&
      r.sessionId === sesion &&
      cuando >= desde &&
      cuando <= hasta + MARGEN_MS &&
      loEscribioUnaPersona(r) &&
      textosDe(r).some((t) => patron.test(t))
    );
  } catch {
    return false;
  }
}

/** ¿La conversación ya va en algo muy anterior a esa hora? Entonces más atrás tampoco está. */
function yaEsAntes(renglones, desde) {
  const hora = renglones.map((l) => /"timestamp":"([^"]{10,40})"/.exec(l.slice(-3000))?.[1]).find(Boolean);
  return Date.parse(hora) < desde - 30 * MINUTO;
}

/**
 * ¿Lo dijo en esa conversación, entre `desde` y `hasta`? Busca desde el final y por pedazos: una conversación larga
 * pesa decenas de MB.
 */
export function loDijoAhi(ruta, { sesion, desde, hasta, patron }) {
  if (!ruta || !sesion || !desde || !hasta || path.basename(ruta) !== `${sesion}.jsonl`) return false;
  let archivo;
  try {
    archivo = fs.openSync(ruta, 'r');
  } catch {
    return false; // se borró
  }
  try {
    let fin = fs.fstatSync(archivo).size;
    let resto = Buffer.alloc(0); // el renglón que quedó partido entre dos pedazos
    while (fin > 0) {
      const inicio = Math.max(0, fin - PEDAZO);
      const pedazo = Buffer.alloc(fin - inicio);
      fs.readSync(archivo, pedazo, 0, pedazo.length, inicio);
      const corte = inicio ? pedazo.indexOf(10) + 1 : 0;
      const renglones = Buffer.concat([pedazo.subarray(corte), resto])
        .toString('utf8')
        .split('\n');
      if (renglones.some((l) => esElMensaje(l, { sesion, desde, hasta, patron }))) return true;
      if (yaEsAntes(renglones, desde)) return false;
      resto = Buffer.from(pedazo.subarray(0, corte));
      fin = inicio;
    }
    return false;
  } finally {
    fs.closeSync(archivo);
  }
}

/**
 * ¿La conversación está, pero escrita de una forma que esta versión de Atajo no conoce? Claude Code puede cambiar cómo
 * las guarda. Entonces ninguna firma se puede comprobar, y pedirle que firme otra vez no arregla nada.
 */
export function noLaSabeLeer(ruta, sesion) {
  let archivo;
  try {
    archivo = fs.openSync(ruta, 'r');
  } catch {
    return false; // se borró
  }
  try {
    const { size } = fs.fstatSync(archivo);
    const pedazo = Buffer.alloc(Math.min(size, PEDAZO));
    fs.readSync(archivo, pedazo, 0, pedazo.length, 0);
    const conocido = pedazo
      .toString('utf8')
      .split('\n')
      .some((renglon) => {
        try {
          const r = JSON.parse(renglon);
          return (
            r.type === 'user' && r.sessionId === sesion && Date.parse(r.timestamp) > 0 && r.message?.content != null
          );
        } catch {
          return false;
        }
      });
    return size > 0 && !conocido;
  } finally {
    fs.closeSync(archivo);
  }
}
