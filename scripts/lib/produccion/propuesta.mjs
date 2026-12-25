// @ts-check
// La propuesta: lo que la persona lee antes de escribir «firmo». Dice todo lo que se va a poder hacer sin
// preguntarle, con los comandos letra por letra, y qué queda por fuera. Es lo mismo que después se cumple: no hay
// otra lista.
//
// EN: The proposal: what the person reads before typing "I sign". It says everything that can be done without asking,
// with the commands letter by letter, and what is left out. It is also exactly what gets enforced later: there is no
// other list.

/** @import { Cambio, Canal, Como, Propuesta, Tambien } from './tipos.mjs' */

import path from 'node:path';
import { enUnaLinea } from '../comun.mjs';
import { leerFirma, nombreDelCanal, proponerFirma } from '../firmas.mjs';
import { di, enLista } from '../idiomas.mjs';
import { MINUTO, sueltos } from './comandos.mjs';
import { FINAL, INTENTOS, libre, repararCorte } from './lista.mjs';
import { estaListo } from './listo.mjs';
import { cuando } from './textos.mjs';

const HORA = 60 * MINUTO;
const HORAS_MAX = 72;

export function leerHasta(texto, ahora = new Date()) {
  if (!texto) return ahora.getTime() + 12 * HORA;
  const hasta = new Date(String(texto).trim().replace(' ', 'T')).getTime();
  if (Number.isNaN(hasta)) {
    throw new Error(
      di(
        `no entendí hasta cuándo: «${texto}». Va así: --hasta '2026-12-25 06:00'`,
        `I didn't get until when: "${texto}". It goes like this: --hasta '2026-12-25 06:00'`,
      ),
    );
  }
  if (hasta <= ahora.getTime()) throw new Error(di('esa hora ya pasó', 'that time is already past'));
  return Math.min(hasta, ahora.getTime() + HORAS_MAX * HORA);
}

// ---------- Lo que se le muestra ----------

export const ARRANCA = () => di('Escribe «firmo» y arranca.', 'Type "I sign" and it starts.');
const conNombre = (es, en, valor) => valor && `${di(es, en)}: ${valor}`;

/** Lo que solo se puede con --tambien, dicho según a dónde llega: a producción o a un PR. */
const TAMBIEN = {
  produccion: {
    despliegue: ['cambiar cómo se despliega', 'change how it is deployed'],
    datos: ['BORRAR DATOS de producción', 'DELETE production DATA'],
  },
  pr: {
    despliegue: ['proponer un cambio en cómo se despliega', 'propose a change to how it is deployed'],
    datos: ['proponer un cambio que BORRA DATOS', 'propose a change that DELETES DATA'],
  },
};
/** @param {Propuesta} f */
const loQueTambien = (f, donde) =>
  conNombre(
    'También puede',
    'It can also',
    f.tambien?.length && enLista(f.tambien.map((x) => di(...TAMBIEN[donde][x]))),
  );
/** @param {Propuesta} f */
const lasDudas = (f) => conNombre('Dudas', 'Questions', f.equipo?.length && enLista(f.equipo.map(nombreDelCanal)));

/**
 * Lo que no firmó y espera su sí, si aparece.
 * @param {Propuesta} f
 */
function loQueEspera(f) {
  const esperan = [
    !f.tambien?.includes('datos') && di('borrar datos', 'deleting data'),
    !f.tambien?.includes('despliegue') && di('cambiar cómo se despliega', 'changing how it is deployed'),
  ].filter(Boolean);
  return esperan.length
    ? di(` Esperan tu sí: ${enLista(esperan)}.`, ` These wait for your yes: ${enLista(esperan)}.`)
    : '';
}

/** @param {Propuesta} f */
function loQueReemplaza(f) {
  if (!f.reemplaza) return '';
  const faltaba = enLista(f.reemplaza);
  return di(
    `Reemplaza la lista que ya habías firmado, donde faltaba: ${faltaba}`,
    `It replaces the list you had already signed, which still had: ${faltaba}`,
  );
}

/** @param {Propuesta} f */
function comoSeVeSana(f) {
  return enLista(
    f.sana.map(({ url, dice }) => {
      const [palabra, word] = dice ? [` y dice «${dice}»`, ` and says "${dice}"`] : ['', ''];
      return di(`${url} contesta${palabra}`, `${url} answers${word}`);
    }),
  );
}

/** @param {Propuesta} f */
const dondeSeEnsaya = (f) => [
  conNombre('Se ensaya con', 'Rehearsed with', f.ensayar),
  conNombre(
    'La copia se abre en',
    'The copy opens at',
    f.copia || di('la dirección que diga ese comando', 'the address that command gives'),
  ),
];

/**
 * Con --por-pr, lo primero que se lee es que nada llega a producción.
 * @param {Propuesta} f
 */
function bloquePorPr(f) {
  return [
    conNombre('CADA CAMBIO COMO UN PR', 'EACH CHANGE AS A PR', f.proyecto),
    ...f.lista.map((c) => `${c.n}. ${c.que}`),
    di(
      'Nada llega a producción. Cada cambio queda como un PR, y lo une una persona de tu equipo',
      'Nothing reaches production. Each change is left as a PR, and a person on your team merges it',
    ),
    conNombre('Hasta', 'Until', cuando(f.hasta)),
    f.ensayar
      ? di(
          'Cada cambio: prueba, revisión, ensayo en una copia, PR',
          'Each change: test, review, rehearsal on a copy, PR',
        )
      : di('Cada cambio: prueba, revisión, PR', 'Each change: test, review, PR'),
    conNombre('Se prueba con', 'Tested with', f.pruebas),
    ...(f.ensayar
      ? [...dondeSeEnsaya(f), conNombre('La copia está sana si', 'The copy is healthy if', comoSeVeSana(f))]
      : [di('Sin copia para ensayar, y el PR lo dice', 'No copy to rehearse on, and the PR says so')]),
    di(
      `Sube solo la rama del cambio (atajo/…) a ${f.repo}, y abre el PR hacia ${f.rama}. Nunca empuja a ${f.rama}`,
      `It pushes only the change's branch (atajo/…) to ${f.repo}, and opens the PR into ${f.rama}. It never ` +
        `pushes to ${f.rama}`,
    ),
    lasDudas(f),
    loQueTambien(f, 'pr'),
    di(
      'Por fuera: unir o aprobar un PR, pagar, leer claves y escribirle a un cliente.',
      'Left out: merging or approving a PR, paying, reading keys and writing to a client.',
    ) + loQueEspera(f),
    loQueReemplaza(f),
    ARRANCA(),
  ];
}

/** @param {Propuesta} f */
function bloqueHastaProduccion(f) {
  const comoSube = enLista([f.remoto && `git push ${f.remoto} ${f.rama}`, f.desplegar].filter(Boolean));
  const conVolver = f.volver ? ` (${f.volver})` : '';
  return [
    conNombre('HASTA PRODUCCIÓN', 'ALL THE WAY TO PRODUCTION', f.proyecto),
    ...f.lista.map((c) => `${c.n}. ${c.que}`),
    conNombre('Hasta', 'Until', cuando(f.hasta)),
    f.ensayar
      ? di(
          'Cada cambio: prueba, revisión, ensayo en una copia, producción',
          'Each change: test, review, rehearsal on a copy, production',
        )
      : di('Cada cambio: prueba, revisión, producción', 'Each change: test, review, production'),
    conNombre('Se prueba con', 'Tested with', f.pruebas),
    ...(f.ensayar
      ? dondeSeEnsaya(f)
      : [
          di(
            'Sin copia para ensayar: cada cambio sale directo a producción',
            'No copy to rehearse on: each change goes straight to production',
          ),
        ]),
    conNombre('Sube con', 'Goes up with', comoSube),
    conNombre('Está sana si', "It's healthy if", comoSeVeSana(f)),
    f.ensayar &&
      di(
        'Si no pasa el ensayo: no sale, y tu página sigue igual',
        "If it doesn't pass the rehearsal: it doesn't go out, and your page stays the same",
      ),
    di(
      `Si un cambio la daña: vuelve a la versión sana${conVolver}, lo corrige y lo intenta otra vez, hasta ` +
        `${INTENTOS} veces`,
      `If a change breaks it: back to the healthy version${conVolver}, fix it and try again, up to ${INTENTOS} times`,
    ),
    conNombre('Si falla, primero mira', 'If it breaks, it looks first at', f.registro),
    lasDudas(f),
    loQueTambien(f, 'produccion'),
    di(
      'Por fuera: pagar, leer claves y escribirle a un cliente.',
      'Left out: paying, reading keys and writing to a client.',
    ) + loQueEspera(f),
    loQueReemplaza(f),
    ARRANCA(),
  ];
}

/**
 * Lo que Claude le muestra a la persona, tal cual, antes de que firme.
 * @param {Propuesta} f
 */
export const bloqueParaFirmar = (f) => (f.porPr ? bloquePorPr(f) : bloqueHastaProduccion(f)).filter(Boolean).join('\n');

// ---------- Proponerla ----------

/**
 * Revisa que se pueda y deja la propuesta lista para firmar.
 * @param {string} raiz
 * @param {string} carpeta
 * @param {string[]} cosas
 * @param {Partial<Como> & {
 *   hasta?: string, equipo?: Canal[], tambien?: Tambien[], sesion?: string, ahora?: Date,
 * }} [pide]
 * @returns {Promise<{ falta?: string[], bloque?: string, nota?: string }>}
 */
export async function proponer(
  raiz,
  carpeta,
  cosas,
  { hasta, equipo = [], tambien = [], sesion, ahora = new Date(), ...pide } = {},
) {
  const donde = path.resolve(carpeta || '.');
  /** @type {Cambio[]} */
  const lista = cosas
    .map(enUnaLinea)
    .filter(Boolean)
    .map((que, i) => ({ n: i + 1, que, estado: 'falta', intentos: [] }));
  if (!lista.length) {
    throw new Error(
      di(
        "falta la lista: node scripts/firma.mjs produccion <carpeta> 'Primer cambio' 'Segundo cambio'",
        "the list is missing: node scripts/firma.mjs production <folder> 'First change' 'Second change'",
      ),
    );
  }
  const anterior = leerFirma(raiz, 'produccion');
  if (anterior) {
    libre(anterior);
    repararCorte(anterior);
  }
  const { falta, como, nota } = await estaListo(donde, pide);
  if (falta.length) return { falta };

  const vigente = anterior && !anterior.cerrada && ahora.getTime() < anterior.hasta;
  const quedaba = vigente ? anterior.lista.filter((c) => !FINAL.has(c.estado)).map((c) => c.que) : [];
  const f = {
    proyecto: path.basename(donde),
    carpeta: donde,
    .../** @type {Como} */ (como), // si no falta nada, está completo
    hasta: leerHasta(hasta, ahora),
    equipo,
    tambien,
    lista,
    sueltos: sueltos(donde),
    ...(quedaba.length && { reemplaza: quedaba }),
  };
  proponerFirma(raiz, 'produccion', f, { ...(sesion !== undefined && { sesion }), ahora });
  return { bloque: bloqueParaFirmar(f), nota };
}
