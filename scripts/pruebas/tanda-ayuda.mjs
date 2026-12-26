// Para probar las tandas: tres cambios hechos uno encima del otro, y el guardián que contesta por todos en un mensaje.
import fs from 'node:fs';
import path from 'node:path';
import { SANA } from './tienda.mjs';
import { apuntarVeredicto } from '../lib/produccion.mjs';

export const conTres = (mas = {}) => ({ copia: true, cosas: ['El uno', 'El dos', 'El tres'], ...mas });
export const estados = (t) => t.lista().lista.map((c) => c.estado);

/** Los tres, cada uno con su renglón debajo del anterior: sin el de abajo, chocan. */
export function hacerLosTres(t, { malo = 0, mal = 'FALLA' } = {}) {
  let pagina = SANA;
  return [1, 2, 3].map((n) => {
    pagina += `renglón ${n}${n === malo ? ` ${mal}` : ''}\n`;
    return t.hacer(n, { 'pagina.txt': pagina }, '');
  });
}
/** El guardián abre las hojas y contesta en un solo mensaje. */
export function contesta(t, hojas, veredictos, abre = hojas) {
  const conversacion = path.join(t.base, 'agente.jsonl');
  const usos = abre.map(({ hoja }) => ({ type: 'tool_use', name: 'Read', input: { file_path: hoja } }));
  fs.writeFileSync(conversacion, `${JSON.stringify({ type: 'assistant', message: { content: usos } })}\n`);
  return apuntarVeredicto(t.raiz, {
    agent_type: 'guardian',
    agent_id: 'a1',
    session_id: 's1',
    agent_transcript_path: conversacion,
    last_assistant_message: veredictos
      .map((v, i) => `Sobre el ${i + 1}.\nAviso: algo del ${i + 1}\nVEREDICTO ${hojas[i].commit.slice(0, 7)}: ${v}`)
      .join('\n\n'),
  });
}
