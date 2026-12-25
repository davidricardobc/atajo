#!/usr/bin/env node
// Antes de la 1.0 los datos de la persona estaban sueltos en la raíz (perfil/, clientes/, kit.local.json…). Ahora están
// juntos en mis-cosas/. Esto los pasa; el inicio de sesión lo corre solo la primera vez.
//
// Uso:
//   node scripts/mudanza.mjs            pasa lo que siga suelto y dice qué hizo
//   node scripts/mudanza.mjs --volver   lo deja otra vez suelto, para regresar a una versión de antes de la 1.0
//
// No borra nada:
// - Lo que no está en mis-cosas/ se mueve entero.
// - Si allá ya hay algo, se junta archivo por archivo. Una plantilla sin tocar le cede el puesto al archivo de la persona;
//   dos versiones distintas se quedan las dos, y la vieja lleva "-de-antes" en el nombre.
// - Un archivo abierto en otro programa, que Windows no suelta, se copia y el original espera hasta la próxima.
// - Lo que ya no hace falta (una copia igual, una plantilla vieja sin llenar) queda en .atajo/de-antes/. También los
//   archivos del kit que esta versión ya no trae, cuando se actualiza con el zip: git los quita solo.
// Sin dependencias. Node 18 o superior.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {
  deAUno,
  encontrarRaiz,
  esEjecucionDirecta,
  leerArgumentos,
  rutaRelativa,
  MARCA_PLANTILLA,
} from './lib/comun.mjs';
import { EN_LA_RAIZ_ANTES, lugar, orden } from './lib/lugares.mjs';
import { di, hablarComo } from './lib/idiomas.mjs';

const APARTE = '.atajo/de-antes';
const YA_NO_VAN = [
  'LEEME.md',
  'CONTRIBUIR.md',
  'CREDITOS.md',
  ...Object.keys(EN_LA_RAIZ_ANTES).map((x) => `plantillas/datos/${x}`),
];
const REGISTRO = '.atajo/mudanza.json';

const leer = (ruta) => fs.readFileSync(ruta);
const huella = (ruta) => createHash('sha256').update(leer(ruta)).digest('hex');
const texto = (ruta) => leer(ruta).toString('utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim();
const existe = (ruta) => {
  try {
    fs.lstatSync(ruta);
    return true;
  } catch {
    return false;
  }
};

/** Un nombre que no choque: notas.md → notas-de-antes.md, notas-de-antes-2.md */
function libre(ruta) {
  const { dir, name, ext } = path.parse(ruta);
  for (let i = 1; ; i++) {
    const otra = path.join(dir, `${name}-de-antes${i > 1 ? `-${i}` : ''}${ext}`);
    if (!existe(otra)) return otra;
  }
}

/** Los pares [de, a], por su ruta dentro del kit. La red vieja (red/) son páginas que se arman solas: solo se guardan. */
function pares(raiz, volver) {
  const como = orden(raiz) === 'en' ? 'en' : 'es';
  const suyos = Object.entries(EN_LA_RAIZ_ANTES).map(([antes, ahora]) => [antes, lugar(raiz, ahora, como)]);
  if (volver) return suyos.map(([antes, ahora]) => [ahora, antes]);
  return [
    ...suyos,
    ['red/modelos', lugar(raiz, 'modelos-3d', como)],
    ...(existe(path.join(raiz, 'red', 'red.json')) ? [['red', '.atajo/red']] : []),
  ];
}

const restosDelKit = (raiz) =>
  existe(path.join(raiz, '.git')) ? [] : YA_NO_VAN.filter((r) => existe(path.join(raiz, r)));

export const quedaAlgoSuelto = (raiz) =>
  pares(raiz, false).some(([de]) => existe(path.join(raiz, de))) || restosDelKit(raiz).length > 0;

/** Lo que la última vez estaba abierto en otro programa, si todavía está en el sitio viejo. */
export const quedoEsperando = (raiz) => {
  try {
    return JSON.parse(texto(path.join(raiz, REGISTRO))).esperan.some((r) => existe(path.join(raiz, r)));
  } catch {
    return false;
  }
};

/**
 * Pasa los datos. Devuelve { pasaron, esperan, dobles }, con rutas dentro del kit: lo que quedó en su sitio, lo que está
 * abierto en otro programa (ya se copió) y lo que tenía dos versiones distintas ([la de ahora, la de antes]).
 * `nombres`: otros pares [de, a]. Con ellos, scripts/idioma.mjs les cambia el nombre a las carpetas.
 */
export function mudar(raiz, { volver = false, nombres = null } = {}) {
  const rel = (ruta) => rutaRelativa(raiz, ruta);
  const antes = (() => {
    try {
      return JSON.parse(texto(path.join(raiz, REGISTRO)));
    } catch {
      return {};
    }
  })();
  const copiados = volver ? {} : { ...antes.copiados };
  const informe = { pasaron: [], esperan: [], dobles: [] };

  const poner = (de, a) => {
    fs.mkdirSync(path.dirname(a), { recursive: true });
    try {
      fs.renameSync(de, a);
      return;
    } catch {
      /* abierto en otro programa: se copia */
    }
    fs.copyFileSync(de, a, fs.constants.COPYFILE_EXCL);
    if (huella(de) !== huella(a)) {
      fs.rmSync(a);
      throw new Error(
        di(
          `no pude copiar completo ${rel(de)}. Ciérralo en los otros programas y vuelve a abrir Atajo`,
          `I couldn't copy all of ${rel(de)}. Close it in any other program and open Atajo again`,
        ),
      );
    }
    copiados[rel(de)] = huella(de);
    informe.esperan.push(rel(de));
  };
  const apartar = (ruta) => {
    const destino = path.join(raiz, APARTE, rel(ruta));
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    try {
      fs.renameSync(ruta, existe(destino) ? libre(destino) : destino);
    } catch {
      informe.esperan.push(rel(ruta));
    }
  };
  const esPlantilla = (ruta) => {
    const modelos = ['plantillas/datos', 'idiomas/en/datos'].map((m) => path.join(raiz, m, rel(ruta)));
    return texto(ruta).includes(MARCA_PLANTILLA) || modelos.some((m) => existe(m) && texto(m) === texto(ruta));
  };
  const juntarArchivo = (de, a) => {
    if (!existe(a)) poner(de, a);
    else if (copiados[rel(de)] === huella(de) || texto(de) === texto(a) || texto(de).includes(MARCA_PLANTILLA))
      apartar(de);
    else if (esPlantilla(a)) {
      apartar(a);
      poner(de, a);
    } else {
      const otra = libre(a);
      poner(de, otra);
      informe.dobles.push([rel(a), rel(otra)]);
    }
  };
  const juntar = (de, a) => {
    if (existe(a) && fs.lstatSync(de).isDirectory() !== fs.lstatSync(a).isDirectory()) {
      // una carpeta y un archivo con el mismo nombre
      const otra = libre(a);
      informe.dobles.push([rel(a), rel(otra)]);
      juntar(de, otra);
      return;
    }
    if (!existe(a)) {
      fs.mkdirSync(path.dirname(a), { recursive: true });
      try {
        fs.renameSync(de, a);
        return;
      } catch {
        /* algo adentro está abierto: va por partes */
      }
    }
    const que = fs.lstatSync(de);
    if (que.isSymbolicLink()) {
      informe.esperan.push(rel(de));
      return;
    } // un acceso a otra carpeta: no se toca lo de afuera
    if (!que.isDirectory()) {
      juntarArchivo(de, a);
      return;
    }
    fs.mkdirSync(a, { recursive: true });
    for (const nombre of fs.readdirSync(de)) juntar(path.join(de, nombre), path.join(a, nombre));
    try {
      fs.rmdirSync(de);
    } catch {
      /* quedó algo adentro */
    }
  };

  return deAUno(raiz, () => {
    for (const [de, a] of nombres ?? pares(raiz, volver)) {
      if (!existe(path.join(raiz, de))) continue;
      juntar(path.join(raiz, de), path.join(raiz, a));
      if (de !== 'red') informe.pasaron.push(a);
    }
    if (!volver && !nombres) for (const r of restosDelKit(raiz)) apartar(path.join(raiz, r));
    if (informe.pasaron.length || informe.esperan.length) {
      const quedan = Object.fromEntries(Object.entries(copiados).filter(([de]) => existe(path.join(raiz, de))));
      fs.mkdirSync(path.join(raiz, '.atajo'), { recursive: true });
      fs.writeFileSync(
        path.join(raiz, REGISTRO),
        `${JSON.stringify({ cuando: new Date().toISOString(), volver, ...informe, copiados: quedan }, null, 2)}\n`,
        'utf8',
      );
    }
    return informe;
  });
}

async function principal() {
  encontrarRaiz(); // para que hasta un error en las opciones salga en su idioma
  const { banderas } = leerArgumentos(process.argv.slice(2), { sinValor: ['volver'] });
  const raiz = encontrarRaiz([banderas.raiz]);
  if (!raiz)
    throw new Error(di('no encontré kit.json hacia arriba', "I couldn't find kit.json in this folder or above it"));
  const enIngles = banderas.volver && orden(raiz) === 'en'; // la versión vieja solo conoce los nombres en español
  if (enIngles) {
    (await import('./idioma.mjs')).ponerIdioma(raiz, 'es');
    hablarComo(true);
  }
  const r = mudar(raiz, { volver: banderas.volver });
  if (!r.pasaron.length) {
    console.log(di('No había nada por pasar.', 'There was nothing to move.'));
    return;
  }
  console.log(
    banderas.volver
      ? di(
          `Tus cosas quedaron sueltas en la raíz, como antes de la 1.0: ${r.pasaron.join(', ')}. Ya puedes poner la versión vieja. Si abres Atajo con esta, se vuelven a juntar.`,
          `Your things are loose in the main folder again, as they were before 1.0: ${r.pasaron.join(', ')}. You can put the old version back now. If you open Atajo with this one, they get grouped again.`,
        )
      : di(
          `Tus cosas quedaron juntas en ${path.posix.dirname(lugar(raiz, 'perfil'))}/. No se borró nada.`,
          `Your things are now together in ${path.posix.dirname(lugar(raiz, 'perfil'))}/. Nothing was deleted.`,
        ),
  );
  if (enIngles)
    console.log(
      'They also have their Spanish names again, the only ones that version knows. Once it is in place, node scripts/idioma.mjs en brings your skills back to English.',
    );
  for (const [ahora, vieja] of r.dobles)
    console.log(
      di(
        `Había dos versiones de ${ahora}: la de antes quedó en ${vieja}.`,
        `There were two versions of ${ahora}: the older one is in ${vieja}.`,
      ),
    );
  if (r.esperan.length)
    console.log(
      di(
        `Abierto en otro programa (ya hay copia en su sitio nuevo): ${r.esperan.join(', ')}.`,
        `Open in another program (there's already a copy in the new place): ${r.esperan.join(', ')}.`,
      ),
    );
}

if (esEjecucionDirecta(import.meta.url)) {
  principal().catch((error) => {
    console.error(
      di(`Atajo: no pude pasar tus cosas: ${error.message}`, `Atajo: I couldn't move your things: ${error.message}`),
    );
    process.exitCode = 1;
  });
}
