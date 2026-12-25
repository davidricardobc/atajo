// Cómo contesta la guardia: no deja (negar), le pregunta a la persona (preguntar) o le pide el sí de publicar (pedirSi).
// Cuando no hay nada que decir no contesta, y el comando sigue.
//
// EN: How the guard answers: it refuses (negar), asks the person (preguntar) or asks for the yes to publish (pedirSi).
// With nothing to say it says nothing, and the command goes on.

import path from 'node:path';
import { di } from '../idiomas.mjs';

export function negar(candidato, tipo) {
  const cual = path.basename(String(candidato).replace(/\\/g, '/'));
  return {
    permissionDecision: 'deny',
    permissionDecisionReason: di(
      `Atajo bloqueó el acceso a ${cual}: los archivos ${tipo} guardan secretos y no se leen, muestran ni editan desde el agente. Si necesitas un valor, pídele a la persona que lo configure a mano.`,
      `Atajo blocked access to ${cual}: ${tipo} files hold secrets, and the agent does not read, show or edit them. If you need a value, ask the person to set it by hand.`,
    ),
  };
}

export const preguntar = (motivo) => ({
  permissionDecision: 'ask',
  permissionDecisionReason: `${di('Atajo pide confirmación', 'Atajo needs your OK')}: ${motivo}.`,
});
export const pedirSi = (motivo) =>
  preguntar(
    `${motivo}. ${di('Antes de aprobar, revisa resultado, pruebas, impacto y cómo revertir (skill /publicar). Un sí aquí se anota en tus aprobaciones', 'Before you approve, check the result, the tests, the impact and how to undo it (the /publish skill). A yes here is noted in your approvals')}`,
  );
