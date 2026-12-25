// Lo primero que ve la persona al abrir Atajo. Lo pinta Claude Code, no el modelo: sale al instante y no gasta tokens.

import fs from 'node:fs';
import path from 'node:path';
import { paraElla } from './a-mano.mjs';
import { enBandeja, sinAparte } from './bandeja.mjs';
import { rutaDe } from './lugares.mjs';
import { trato } from './persona.mjs';
import { region } from './region.mjs';
import { leerListas, loPrimero, loQueVence, puestaHoy, sinEmpezar } from './semana.mjs';
import { deVos } from './voseo.mjs';

const TEXTOS = {
  es: {
    hola: 'Hola',
    soy: 'Soy Atajo.',
    empezar: 'Para empezar, basta con escribir: empecemos',
    sigue: 'Sigue',
    toca: ['Te toca', 'Le toca'],
    bandeja: 'Bandeja',
    mas: (n) => ` (y ${n} más)`,
    dia: ['Hoy', 'Mañana', 'Se pasó'],
    ayuda: ['Escribe lo que necesites, con tus palabras.', 'Escriba lo que necesite, con sus palabras.'],
    fecha: (t) => t.replace(',', ''),
  },
  en: {
    hola: 'Hi',
    soy: "I'm Atajo.",
    empezar: "To begin, just type: let's start",
    sigue: 'Next',
    toca: ['Yours', 'Yours'],
    bandeja: 'Inbox',
    mas: (n) => ` (and ${n} more)`,
    dia: ['Today', 'Tomorrow', 'Overdue'],
    ayuda: ['Type what you need, in your own words.', 'Type what you need, in your own words.'],
    fecha: (t) => t,
  },
};

const corta = (t, tope = 72) =>
  t.length <= tope ? t : `${t.slice(0, t.lastIndexOf(' ', tope - 1)).replace(/[,;:.]$/, '')}…`;

/** El saludo, o '' si la persona lo apagó ("saludo": false en sus ajustes). `desde`: cuándo abrió la vez pasada. `listo`: los renglones de lo que Atajo hizo solo. */
export function armarSaludo(raiz, { ahora = new Date(), desde = 0, enIngles = false, kit = {}, listo = [] } = {}) {
  if (kit.saludo === false) return '';
  const t = TEXTOS[enIngles ? 'en' : 'es'];
  if (sinEmpezar(raiz)) return `\n${t.hola}. ${t.soy}\n\n${t.empezar}`;
  const { nombre, usted, vos } = trato(raiz);
  const hoy = t.fecha(
    ahora.toLocaleDateString(region(enIngles ? 'en' : 'es'), { weekday: 'long', day: 'numeric', month: 'long' }),
  );
  const listas = leerListas(raiz, ahora);
  const { cola, suyas } = listas;
  const cuando = (x) => t.dia[x.dia.faltan < 0 ? 2 : x.dia.faltan];
  const vence = loQueVence(listas);
  const conDia = (x) => corta(x.texto) + (vence.includes(x) ? ` (${cuando(x).toLowerCase()})` : '');
  const [sigue, suya] = [loPrimero(cola, puestaHoy(raiz, ahora)), loPrimero(suyas)];
  const otra = vence.find((x) => x !== sigue && x !== suya);
  const deHoy = paraElla(raiz, listas, ahora).filter((x) => x.faltan === 0); // lo dicen sus archivos: una cita, un turno, una cuenta
  const nuevos = sinAparte(raiz, enBandeja(raiz)).filter((x) => x.cuando > desde);
  const filas = [
    ...listo.map(([a, b]) => [a, corta(b)]),
    sigue && [t.sigue, conDia(sigue)],
    otra && [cuando(otra), corta(otra.texto)],
    deHoy.length && [t.dia[0], corta(deHoy[0].texto) + (deHoy.length > 1 ? t.mas(deHoy.length - 1) : '')],
    suya && [t.toca[+usted], conDia(suya) + (suyas.length > 1 ? t.mas(suyas.length - 1) : '')],
    nuevos.length && [
      t.bandeja,
      nuevos
        .slice(0, 2)
        .map((x) => corta(path.posix.basename(x.nombre), 40))
        .join(', ') + (nuevos.length > 2 ? t.mas(nuevos.length - 2) : ''),
    ],
  ].filter(Boolean);
  // La frase de ayuda sobra cuando la persona ya lleva unos días
  const dias = (() => {
    try {
      return fs.readdirSync(rutaDe(raiz, 'bitacora/diario')).filter((x) => /^\d{4}-/.test(x)).length;
    } catch {
      return 0;
    }
  })();
  return `\n${t.hola}${nombre ? `, ${nombre}` : ''}. ${hoy[0].toUpperCase()}${hoy.slice(1)}.${filas.length ? `\n\n${filas.map(([a, b]) => `${a.padEnd(9)} ${b}`).join('\n')}` : ''}${dias < 5 || !filas.length ? `\n\n${vos ? deVos(t.ayuda[0]) : t.ayuda[+usted]}` : ''}`;
}
