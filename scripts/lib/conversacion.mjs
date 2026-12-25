// La conversación, como la guarda Claude Code: un archivo con una línea por cada parte de un mensaje. Lo leen los hooks que necesitan
// saber qué pasó antes. No es algo que Claude Code prometa mantener igual: quien lo use tiene que servir también si no se puede leer.

import fs from 'node:fs';

export const partes = (x) => (Array.isArray(x?.message?.content) ? x.message.content : []);

/** Lo último de la conversación. [] si no se puede leer. */
export function finalDe(ruta, tope = 600_000) {
  try {
    const { size } = fs.statSync(ruta);
    const desde = Math.max(0, size - tope); // una conversación larga pesa: lo que se busca está al final
    const f = fs.openSync(ruta, 'r');
    const b = Buffer.alloc(size - desde);
    try {
      fs.readSync(f, b, 0, b.length, desde);
    } finally {
      fs.closeSync(f);
    }
    return b
      .toString('utf8')
      .split('\n')
      .flatMap((l) => {
        try {
          return [JSON.parse(l)];
        } catch {
          return [];
        }
      });
  } catch {
    return [];
  }
}
