#!/usr/bin/env node
// Atajo también en la nube: lo de la persona, en su repositorio privado de GitHub, para seguir desde claude.ai/code o desde el celular
// aunque su computador esté apagado. Lo que hace y lo que cuida está en lib/nube.mjs.
//
// Uso:
//   node scripts/nube.mjs                              con cuál repositorio va, cuándo quedó al día y qué falta
//   node scripts/nube.mjs preparar dueño/repositorio   revisa que sea privado y muestra qué subiría. Arranca cuando ella firme (setup)
//   node scripts/nube.mjs al-dia                       trae lo de allá y sube lo de aquí. Después de firmar se hace solo (sync)
//        [--gana aqui|nube]                            cuál lado vale, cuando solo ella lo sabe. El programa dice cuándo hace falta
//        [--con-programas]                             también trae lo que puede correr algo aquí, si lo hizo ella allá
//   node scripts/nube.mjs zona America/Bogota          en la nube: dónde vive, si no se sabe (timezone)
//   node scripts/nube.mjs quitar                       deja de usarla en este computador. Lo de GitHub lo borra ella allá (remove)

import { encontrarRaiz, esEjecucionDirecta, horaAhora, leerArgumentos } from './lib/comun.mjs';
import { di } from './lib/idiomas.mjs';
import { alDia, comoVa, ponerSuZona, preparar, queFalta, quitar } from './lib/nube.mjs';

const lista = (l) =>
  `${l.slice(0, 8).join(', ')}${l.length > 8 ? di(` y ${l.length - 8} más`, ` and ${l.length - 8} more`) : ''}`;
const son = (n, uno, muchos) => `${n} ${n === 1 ? uno : muchos}`;

function contar(r) {
  if (!r) return;
  if (r.distintos || r.faltan) {
    console.log(`${di('Falta una respuesta de ella', 'An answer from them is missing')}: ${queFalta(r)}.`);
    process.exitCode = 1;
    return;
  }
  const l = [
    r.trajo.length || r.subio.length
      ? di(
          `Al día: ${son(r.trajo.length, 'archivo llegó', 'archivos llegaron')} de la nube y ${son(r.subio.length, 'archivo subió', 'archivos subieron')}.`,
          `Up to date: ${son(r.trajo.length, 'file came', 'files came')} from the cloud and ${son(r.subio.length, 'file went', 'files went')} up.`,
        )
      : di('Al día: los dos lados están iguales.', 'Up to date: both sides are the same.'),
    r.trajo.length && `${di('Llegó', 'Came')}: ${lista(r.trajo)}.`,
    r.chocaron.length &&
      di(
        `Esto cambió en los dos lados y quedó junto: ${lista(r.chocaron)}. Revisa que se lea bien.`,
        `This changed on both sides and was put together: ${lista(r.chocaron)}. Check that it reads well.`,
      ),
    r.ocupados.length &&
      di(
        `Lo tiene abierto en otro programa y se trae la próxima vez: ${lista(r.ocupados)}.`,
        `They have it open in another program, so it comes next time: ${lista(r.ocupados)}.`,
      ),
    r.corren.length &&
      di(
        `No se trajo, porque puede correr algo en este computador: ${lista(r.corren)}. Si lo hizo ella: \`node scripts/nube.mjs al-dia --con-programas\`.`,
        `Not brought here, because it can run something on this computer: ${lista(r.corren)}. If they made it: \`node scripts/nube.mjs sync --con-programas\`.`,
      ),
    r.fuera.length && `${di('No sube', 'Stays here')}: ${lista(r.fuera.map((x) => `${x.nombre} (${x.porque})`))}.`,
    r.atajo === false &&
      di(
        'La rama main tiene cambios que no salieron de aquí: Atajo no la toca. Allá corre la versión que haya en esa rama.',
        "The main branch has changes that didn't come from here, so Atajo leaves it alone. The cloud runs whatever version is on that branch.",
      ),
  ];
  console.log(l.filter(Boolean).join('\n'));
}

function principal() {
  encontrarRaiz([process.cwd()]);
  const {
    banderas,
    posicionales: [orden = '', cual],
  } = leerArgumentos(process.argv.slice(2), {
    sinValor: ['con-programas', 'con-atajo', 'callado'],
    conValor: ['gana', 'raiz'],
  });
  const raiz = encontrarRaiz([banderas.raiz]);
  if (!raiz) throw new Error(di('no encontré la carpeta de Atajo', "I couldn't find the Atajo folder"));
  if (orden === '' || /^(?:como-va|status)$/.test(orden)) return console.log(comoVa(raiz));
  if (/^(?:preparar|setup)$/.test(orden)) {
    console.log(
      `${preparar(raiz, cual)}\n\n${di('(Muéstrale eso tal cual, completo. No sube nada hasta que ella escriba «firmo».)', '(Show them that exactly as it is, in full. Nothing goes up until they type "I sign".)')}`,
    );
    return undefined;
  }
  if (/^(?:al-dia|sync)$/.test(orden)) {
    const gana = { aqui: 'aqui', here: 'aqui', nube: 'nube', cloud: 'nube' }[banderas.gana ?? ''] ?? '';
    if (banderas.gana && !gana)
      throw new Error(di('--gana es aqui o nube', '--gana is aqui (here) or nube (the cloud)'));
    if (banderas.callado) {
      try {
        alDia(raiz, { callado: true, conAtajo: Boolean(banderas['con-atajo']) });
      } catch {
        /* quedó apuntado: se dice al abrir */
      }
      return undefined;
    }
    return contar(alDia(raiz, { gana, conProgramas: Boolean(banderas['con-programas']) }));
  }
  if (/^(?:zona|timezone)$/.test(orden))
    return console.log(
      di(
        `Listo: su hora es la de ${ponerSuZona(raiz, cual)}, ${horaAhora()}.`,
        `Done: their time is ${ponerSuZona(raiz, cual)}, ${horaAhora()}.`,
      ),
    );
  if (/^(?:quitar|remove)$/.test(orden)) {
    const repo = quitar(raiz);
    return console.log(
      repo
        ? di(
            `Listo: este computador ya no sube ni trae nada de ${repo}. Lo que había allá sigue en GitHub: si ella lo quiere borrar, es en https://github.com/${repo}/settings, abajo, «Delete this repository».`,
            `Done: this computer no longer uploads or brings anything from ${repo}. What was there is still on GitHub: if they want it gone, it's at https://github.com/${repo}/settings, at the bottom, "Delete this repository".`,
          )
        : di('Este computador no estaba usando la nube.', "This computer wasn't using the cloud."),
    );
  }
  throw new Error(
    di(
      `no conozco «${orden}». Sirven: preparar, al-dia, zona y quitar`,
      `I don't know "${orden}". These work: setup, sync, timezone and remove`,
    ),
  );
}

if (esEjecucionDirecta(import.meta.url))
  try {
    principal();
  } catch (e) {
    console.error(`Atajo: ${e.message}.`);
    process.exitCode = 1;
  }
