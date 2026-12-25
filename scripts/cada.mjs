#!/usr/bin/env node
// Lo que Atajo hace solo cada tanto (lib/encargos.mjs). Aquí se propone, se ve y se quita. Lo firma la persona, escribiendo «firmo».
//
// Uso:
//   node scripts/cada.mjs proponer 'Quién me debe' --dias 'lunes' --a-las '8:00' --pide 'El encargo completo, como para alguien que no leyó esto'
//        --dias      'todos', 'hábiles', 'lunes, jueves', 'lunes a sábado', '1, 15', 'último' (del mes) o una fecha: 2027-01-03 (una sola vez)
//        --a-las     '8:00', '8 am, 2 pm'
//        --carpeta   '<proyecto>'   si trabaja también fuera de la carpeta de Atajo
//   node scripts/cada.mjs paso --dias 'lunes' --a-las '7:00'     «Un paso más», el que Atajo trae escrito (lib/paso.mjs). También se firma
//   node scripts/cada.mjs lista                     qué hay, cuándo toca y cómo le fue
//   node scripts/cada.mjs quitar 'Quién me debe'    sin nombre, los quita todos y no queda nada en el computador
//   node scripts/cada.mjs pausar|seguir 'Quién me debe'
//   node scripts/cada.mjs menos 'Quién me debe'     menos seguido
//   node scripts/cada.mjs no 'Un paso más' --porque 'no vende por Instagram'     esa idea no vuelve; a la segunda seguida, llega menos
//   node scripts/cada.mjs ya 'Quién me debe'        lo hace en este momento, igual que a su hora
//   node scripts/cada.mjs tocan                     lo que toque: es lo que corre el reloj del computador
//   Opción en todas: --raiz <carpeta>

import { enLaNube } from './lib/abrir.mjs';
import { encontrarRaiz, esEjecucionDirecta, leerArgumentos } from './lib/comun.mjs';
import {
  comoVan,
  dijoQueNo,
  elEncargo,
  hacerLoQueToca,
  losEncargos,
  menosSeguido,
  pausar,
  proponer,
  quitar,
} from './lib/encargos.mjs';
import { di, enLista } from './lib/idiomas.mjs';

const EN_INGLES = {
  propose: 'proponer',
  step: 'paso',
  less: 'menos',
  no: 'no',
  list: 'lista',
  remove: 'quitar',
  pause: 'pausar',
  resume: 'seguir',
  now: 'ya',
  due: 'tocan',
};

function renglon({ nombre, cuando, sigue, pausa, ultima }) {
  const fue =
    ultima &&
    (ultima.donde
      ? di(`la última, ${ultima.cuando}: ${ultima.donde}`, `last one, ${ultima.cuando}: ${ultima.donde}`)
      : di(
          `la última no salió (${ultima.cuando}): ${ultima.porque}`,
          `the last one didn't work out (${ultima.cuando}): ${ultima.porque}`,
        ));
  return `- ${nombre}: ${[cuando, pausa || (sigue && di(`sigue el ${sigue}`, `next is ${sigue}`)), fue].filter(Boolean).join(' · ')}`;
}

async function principal() {
  encontrarRaiz();
  const {
    banderas: b,
    posicionales: [pedida = 'lista', cual],
  } = leerArgumentos(process.argv.slice(2), { conValor: ['dias', 'a-las', 'pide', 'carpeta', 'porque'] });
  const raiz = encontrarRaiz([b.raiz]);
  if (!raiz)
    throw new Error(di('no encontré kit.json hacia arriba', "I couldn't find kit.json in this folder or above it"));
  if (enLaNube())
    throw new Error(
      di(
        'esto se programa en su computador: la máquina de la nube se borra al terminar. Para que corra con el computador apagado, está claude.ai/code/routines (cómo, en `guias/nube.md`)',
        "this is scheduled on their computer: the cloud machine is wiped when it ends. To have it run with their computer off, there's claude.ai/code/routines (how, in `idiomas/en/guias/cloud.md`)",
      ),
    );
  const nada = () => di('No hay nada programado.', 'Nothing is scheduled.');
  const paraFirmar = (x) =>
    `${di('Muéstrale esto tal cual, en un bloque aparte, y espera a que escriba «firmo»:', 'Show them this as it is, in a block of its own, and wait for them to type "I sign":')}\n\n${proponer(raiz, { dias: b.dias, horas: b['a-las'], ...x })}`;
  const elDelPaso = () => losEncargos(raiz).find((e) => e.plantilla === 'paso');
  const hace = {
    proponer: () => paraFirmar({ nombre: cual, pide: b.pide, carpeta: b.carpeta }),
    paso: () => paraFirmar({ plantilla: 'paso', dias: b.dias ?? 'lunes', horas: b['a-las'] ?? '7:00' }),
    no: () => dijoQueNo(raiz, (!cual && elDelPaso()) || elEncargo(raiz, cual), b.porque),
    menos: () => menosSeguido(raiz, elEncargo(raiz, cual)),
    lista: () => comoVan(raiz).map(renglon).join('\n') || nada(),
    quitar() {
      if (!losEncargos(raiz).length) return nada();
      const e = cual ? elEncargo(raiz, cual) : null;
      quitar(raiz, e);
      return e
        ? di(`Quitado: «${e.nombre}». Lo que ya hizo se queda.`, `Removed: "${e.nombre}". What it already did stays.`)
        : di(
            'Quitado todo lo programado. Lo que ya se hizo se queda.',
            'Everything scheduled is removed. What was already done stays.',
          );
    },
    pausar() {
      const e = elEncargo(raiz, cual);
      pausar(raiz, e, true);
      return di(`En pausa: «${e.nombre}».`, `Paused: "${e.nombre}".`);
    },
    seguir() {
      const e = elEncargo(raiz, cual);
      pausar(raiz, e, false);
      return renglon(comoVan(raiz).find((x) => x.id === e.id)).slice(2);
    },
    async ya() {
      const e = elEncargo(raiz, cual);
      const [r] = await hacerLoQueToca(raiz, { ya: e });
      if (!r)
        return di(
          'Ya se está haciendo uno. Espera a que termine.',
          'One is already being done. Wait for it to finish.',
        );
      return r.texto
        ? `${di('Listo', 'Done')}: ${r.donde}\n\n${r.texto}`
        : di(`No salió: ${r.porque}`, `It didn't work out: ${r.porque}`);
    },
    async tocan() {
      const l = await hacerLoQueToca(raiz);
      return l.length
        ? enLista(l.map((x) => `«${x.nombre}»${x.texto ? '' : ` (${x.porque})`}`))
        : di('No tocaba nada.', 'Nothing was due.');
    },
  }[EN_INGLES[pedida] ?? pedida];
  if (process.env.ATAJO_SOLO && hace !== undefined && !['lista', 'list'].includes(pedida))
    throw new Error(
      di(
        'esto lo decide ella, y ahora no está: déjalo escrito en el resultado',
        "that's their call, and they're not here now: put it in the result",
      ),
    );
  if (!hace)
    throw new Error(
      di(
        `no conozco "${pedida}". Hay: ${Object.values(EN_INGLES).join(', ')}`,
        `there is no "${pedida}". There's: ${Object.keys(EN_INGLES).join(', ')}`,
      ),
    );
  console.log(await hace());
}

if (esEjecucionDirecta(import.meta.url))
  principal().catch((error) => {
    console.error(`Atajo: ${error.message}`);
    process.exitCode = 1;
  });
