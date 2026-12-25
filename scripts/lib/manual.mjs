// El manual de la persona, recién hecho desde su plantilla: con lo que ya se sepa de ella y lo demás en su valor de siempre.
// Así una regla se puede guardar desde el primer minuto, sin pasar antes por /arranque.

import fs from 'node:fs';
import path from 'node:path';
import { enSeccion, extraerSeccion, fechaHoy, leerTexto, MARCA_PLANTILLA } from './comun.mjs';
import { di } from './idiomas.mjs';
import { rutaDe } from './lugares.mjs';
import { conNombre, leerPersona, quienEs, trato } from './persona.mjs';

export const MANUAL = 'perfil/manual.md';

const SIN_ESTAR = [
  'Si no está y hay una duda, escoge la opción segura, anótala en `mis-cosas/decisiones/registro.md` y sigue.',
  "If they're away and something is unclear, take the safe option, note it in `my-stuff/decisions/log.md` and carry on.",
];
export const NIVELES = {
  prudente: [
    'careful',
    [
      [
        'Sin preguntar: leer, y crear o cambiar archivos en sus carpetas.',
        'Without asking: reading, and creating or changing files in their folders.',
      ],
      [
        'Pregunta antes de lanzar agentes y de tocar un proyecto enlazado.',
        'Ask before starting agents and before touching a linked project.',
      ],
      ['Si no está y hay una duda, para y anótala.', "If they're away and something is unclear, stop and note it."],
    ],
  ],
  equilibrado: [
    'balanced',
    [
      [
        'Sin preguntar: sus carpetas, agentes que le sirvan a una prioridad y, en un proyecto enlazado, lo local que se puede deshacer (con un commit que diga qué, por qué y cómo se probó).',
        'Without asking: their folders, agents that serve one of the goals and, in a linked project, local work that can be undone (with a commit that says what, why and how it was tested).',
      ],
      SIN_ESTAR,
    ],
  ],
  autonomo: [
    'independent',
    [
      [
        'Sin preguntar: sus carpetas, agentes y cualquier cambio local en un proyecto enlazado.',
        'Without asking: their folders, agents and any local change in a linked project.',
      ],
      SIN_ESTAR,
    ],
  ],
};
export const nombreDeNivel = (n) => di(n, NIVELES[n][0]);
export const autonomia = (n) => NIVELES[n][1].map((l) => `- ${di(...l)}`);
export const tratoDicho = (dicho = 'tu') =>
  di(`español, de ${/^t/i.test(dicho) ? 'tú' : /^v/i.test(dicho) ? 'vos («tenés», «fijate»)' : 'usted'}`, 'English');

export const enTresMeses = (hoy = new Date()) => {
  const f = new Date(hoy.getFullYear(), hoy.getMonth() + 3, hoy.getDate());
  return fechaHoy(f.getDate() === hoy.getDate() ? f : new Date(hoy.getFullYear(), hoy.getMonth() + 4, 0)); // el 30 de noviembre cae en el último de febrero
};

/** La línea que dice quién es, con lo que haya. */
export function quienEsHoy(raiz) {
  const { nombre, frase, conocida } = leerPersona(raiz);
  return quienEs({ nombre: conocida ? nombre : '', como: trato(raiz).nombre, frase });
}

/** El texto del manual con lo que se sabe hasta ahora. Lo que ya le hubiera dicho de cómo hablarle no se pierde. */
export function manualNuevo(raiz, { dicho, nivel = 'equilibrado', metas = '', hasta = enTresMeses() } = {}) {
  const plantilla = leerTexto(
    path.join(raiz, ...di('plantillas/manual.plantilla.md', 'idiomas/en/manual.template.md').split('/')),
  )
    .replaceAll('\r\n', '\n')
    .replace(/^<!--[\s\S]*?-->\n/, '');
  const { nombre, conocida } = leerPersona(raiz);
  const valores = {
    NOMBRE: nombre,
    QUIEN: quienEsHoy(raiz),
    TRATO: tratoDicho(dicho),
    HASTA: hasta,
    NIVEL: nombreDeNivel(nivel),
    AUTONOMIA: autonomia(nivel).join('\n'),
    METAS:
      metas ||
      di(
        '- Pendientes: pregúntale qué es lo más importante estos meses.',
        '- Pending: ask what matters most these months.',
      ),
  };
  const lleno = plantilla.replace(/\{\{(\w+)\}\}/g, (_, k) => valores[k]);
  const ruta = rutaDe(raiz, MANUAL);
  const yaDijo = ((fs.existsSync(ruta) && extraerSeccion(leerTexto(ruta), 'Cómo hablarme')) || []).filter((l) =>
    /^- \(\d{4}-/.test(l),
  );
  const nuevo = yaDijo.length ? enSeccion(lleno, 'Cómo hablarme', (c) => [...c, ...yaDijo]) : lleno;
  return conocida ? nuevo : conNombre(nuevo, '');
}

/** El manual como está; si todavía es la plantilla (o no existe), uno nuevo. No escribe nada. */
export function leerManual(raiz) {
  const ruta = rutaDe(raiz, MANUAL);
  const hay = fs.existsSync(ruta) ? leerTexto(ruta) : '';
  return hay && !hay.includes(MARCA_PLANTILLA) ? hay : manualNuevo(raiz);
}
