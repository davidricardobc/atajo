// «Un paso más»: el encargo que Atajo trae escrito. Una vez por semana busca algo más grande para una de sus metas, que ella no ha pedido,
// y le deja hecho el primer pedazo. Es una oportunidad y no una tarea: sin rachas ni puntos, y si dice que no, llega menos.
//
// Corre como todo lo programado (lib/encargos.mjs): lo firma ella. Se le ofrece una sola vez, cuando ya llevan unos días juntos.

import fs from 'node:fs';
import path from 'node:path';
import { fechaHoy } from './comun.mjs';
import { leerFirma } from './firmas.mjs';
import { di } from './idiomas.mjs';
import { lugar, rutaDe } from './lugares.mjs';
import { enSuTrato, leerPrioridades } from './persona.mjs';

/** Los que vienen con Atajo. `pide` es lo que ella lee y firma; `completo`, lo que se le pide a Claude ese día. */
export const PLANTILLAS = {
  paso: {
    nombre: () => di('Un paso más', 'One step further'),
    pide: (raiz) =>
      enSuTrato(raiz, {
        es: 'Busco algo más grande para una de tus metas, que no me has pedido, y te dejo hecho el primer pedazo. Si no hay nada que valga la pena, te lo digo y ya.',
        usted:
          'Busco algo más grande para una de sus metas, que no me ha pedido, y le dejo hecho el primer pedazo. Si no hay nada que valga la pena, se lo digo y ya.',
        en: "I look for something bigger for one of your goals, something you haven't asked for, and leave the first piece done. If there's nothing worth it, I say so and that's it.",
      }),
    completo(raiz) {
      const [metas, diario, charlas, antes, entregas] = [
        'perfil/prioridades.md',
        'bitacora/diario',
        'bitacora/charlas',
        `bitacora/solo/${di('Un paso más', 'One step further')}`,
        'entregas',
      ].map((r) => `\`${lugar(raiz, r)}\``);
      return di(
        `Busca lo más grande que le puedes adelantar esta semana a una de sus metas y que ella no te ha pedido.

1. Mira sus metas (${metas}), lo que pasó estos días (${diario} y ${charlas}), sus archivos, y lo que ya le propusiste (${antes}). Lo que dice «Dijo que no» no vuelve, ni con otro nombre.
2. Escoge una sola cosa: algo que hace a mano cada semana, o que no hace porque cree que no se puede, y que contigo sí. Más grande que un mensaje o un recordatorio, que mueva una de sus metas, y con un dato suyo que lo muestre.
3. Haz el primer pedazo completo, con sus datos de verdad: el documento en ${entregas}, la cuenta, los mensajes escritos. Que le sirva hoy, aunque no siga. Lo que supongas, dilo.
4. Cuéntaselo en menos de 90 palabras: qué es y para cuál meta, el dato, qué dejaste hecho y dónde, y qué falta. Termina con lo que te puede decir para seguir. Sin presión y sin felicitarla: es una opción.

Si esta semana no hay nada que valga la pena, dilo en una línea. No inventes.`,
        `Find the biggest thing you can get ahead on this week for one of their goals, something they haven't asked you for.

1. Look at their goals (${metas}), what happened these days (${diario} and ${charlas}), their files, and what you already suggested (${antes}). Anything marked "They said no" doesn't come back, not even under another name.
2. Pick one thing: something they do by hand every week, or don't do because they think it can't be done, and with you it can. Bigger than a message or a reminder, something that moves one of their goals, with a fact of theirs that shows it.
3. Do the whole first piece, with their real data: the document in ${entregas}, the math, the messages written out. It has to be useful today even if they stop there. Say what you assumed.
4. Tell them in under 90 words: what it is and for which goal, the fact, what you left done and where, and what's missing. End with what they can say to go on. No pressure and no praise: it's an option.

If there's nothing worth it this week, say so in one line. Don't make anything up.`,
      );
    },
  },
};

const OFRECIDO = (raiz) => path.join(raiz, '.atajo', 'oferta-paso.txt');
const DIAS = 5;
/** Lo que se le dice a Claude para que lo ofrezca, una sola vez: cuando ya hay metas y lleva varios días usándolo. */
export function ofrecerPaso(raiz) {
  if (
    fs.existsSync(OFRECIDO(raiz)) ||
    !leerPrioridades(raiz).length ||
    leerFirma(raiz, 'cada')?.lista?.some((e) => e.plantilla === 'paso')
  )
    return '';
  let dias = 0;
  try {
    dias = fs.readdirSync(rutaDe(raiz, 'bitacora/diario')).filter((x) => /^20\d\d-\d\d-\d\d\.md$/.test(x)).length;
  } catch {
    /* todavía no hay diario */
  }
  if (dias < DIAS) return '';
  return di(
    `Llevan ${dias} días de trabajo juntos y ya la conoces. Cuando termines lo que pida, y una sola vez, ofrécele en una línea que cada lunes le tengas algo más grande para una de sus metas, con el primer pedazo ya hecho. Si dice que sí, \`node scripts/cada.mjs paso --dias 'lunes' --a-las '7:00'\` imprime lo que ella firma (skill \`cada\`). Si no, no vuelvas sobre eso.`,
    `You've worked together for ${dias} days and you know them by now. When you finish what they ask for, and only once, offer in one line to have something bigger ready every Monday for one of their goals, with the first piece already done. If they say yes, \`node scripts/cada.mjs step --dias 'monday' --a-las '7:00'\` prints what they sign (\`every\` skill). If not, don't bring it up again.`,
  );
}
export function anotarPaso(raiz, ahora = new Date()) {
  if (ofrecerPaso(raiz)) fs.writeFileSync(OFRECIDO(raiz), `${fechaHoy(ahora)}\n`, 'utf8');
}
