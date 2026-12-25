// Lo que Atajo sabe de la persona, en un solo texto: para pegarlo en otro asistente, o para guardarlo.
// Va en primera persona, porque quien lo lee es otro asistente al que ella le habla. No lleva los datos de sus contactos ni
// lo que puso en pausa: eso no hace falta para conocerla.

import fs from 'node:fs';
import path from 'node:path';
import { fechaHoy, plano } from './comun.mjs';
import { di } from './idiomas.mjs';
import { rutaDe } from './lugares.mjs';
import { esLaMisma, leerMemoria, SECCIONES } from './memoria.mjs';
import { comoLeHablo, leerPersona } from './persona.mjs';
import { region } from './region.mjs';
import { pareceClave } from './secretos.mjs';
import { leerListas, leerMetas } from './semana.mjs';

const T = {
  es: {
    titulo: (n, f) =>
      `Esto es lo que mi asistente sabe de mí${n ? ` (${n})` : ''}, al ${f}. Úsalo para conocerme y contestarme como me gusta.`,
    hablar: 'Cómo quiero que me hables',
    reglas: 'Lo que siempre o nunca debes hacer',
    nunca: 'Esto no lo hagas sin preguntarme',
    persona: 'Quién soy',
    datos: 'Lo que hoy es así',
    metas: 'Lo que quiero lograr',
    pasos: 'avances',
    semana: 'Lo que tengo pendiente',
    suyas: 'Lo que solo puedo hacer yo',
    decide: 'Lo que estoy decidiendo',
    gente: 'Mis clientes',
    proyectos: 'Mis proyectos',
    claude: 'Lo que otro asistente fue notando',
    hasta: (f) => `, hasta el ${f}`,
  },
  en: {
    titulo: (n, f) =>
      `This is what my assistant knows about me${n ? ` (${n})` : ''}, as of ${f}. Use it to get to know me and answer the way I like.`,
    hablar: 'How I want you to talk to me',
    reglas: 'What you should always or never do',
    nunca: 'Never do this without asking me',
    persona: 'Who I am',
    datos: "What's true today",
    metas: 'What I want to achieve',
    pasos: 'steps so far',
    semana: 'What I have to do',
    suyas: 'What only I can do',
    decide: 'What I am deciding',
    gente: 'My clients',
    proyectos: 'My projects',
    claude: 'What another assistant noticed',
    hasta: (f) => `, by ${f}`,
  },
};
const enUna = (t) =>
  String(t)
    .replace(/\*\*|`/g, '')
    .replace(/\s*\n\s*/g, ' ')
    .trim();
const carpetas = (raiz, rel) => {
  try {
    return fs
      .readdirSync(rutaDe(raiz, rel), { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
      .map((e) => `${e.name[0].toUpperCase()}${e.name.slice(1).replace(/-/g, ' ')}`)
      .sort();
  } catch {
    return [];
  }
};
/** Sin lo que ya dijo un renglón de antes: el perfil repite el nombre y el oficio a propósito, y aquí sobra. */
const sinRepetir = (l) =>
  l.filter((x, i) => {
    const dice = plano(x.replace(/^[^:]{3,90}:\s*/, '')).replace(/\.$/, '');
    return !l.slice(0, i).some((y) => plano(y).includes(dice));
  });

export function paraLlevar(raiz, ahora = new Date()) {
  const t = T[comoLeHablo(raiz) === 'en' ? 'en' : 'es'];
  const { nombre, conocida } = leerPersona(raiz);
  const cosas = leerMemoria(raiz);
  const enTexto = (c) => enUna(`${c.titulo && !c.texto.startsWith(c.titulo) ? `${c.titulo}: ` : ''}${c.texto}`);
  const pideAntes = (c) => esLaMisma(c.seccion ?? '', SECCIONES.nunca);
  const de = (...grupos) => cosas.filter((c) => grupos.includes(c.grupo) && !pideAntes(c)).map(enTexto);
  const listas = leerListas(raiz);
  const partes = [
    [t.hablar, de('hablar')],
    [t.reglas, de('reglas', 'solas')],
    [t.nunca, cosas.filter((c) => c.grupo === 'reglas' && pideAntes(c)).map(enTexto)],
    [t.persona, sinRepetir(de('persona'))],
    [t.datos, de('datos')],
    [
      t.metas,
      leerMetas(raiz).map((m) =>
        enUna(
          `${m.titulo}${m.medida ? `: ${m.medida}` : ''}${m.van ? ` (${m.van}/${m.total})` : m.pasos ? ` (${t.pasos}: ${m.pasos})` : ''}${m.hasta ? t.hasta(m.hasta) : ''}`,
        ),
      ),
    ],
    [t.semana, listas.cola.map((x) => x.texto)],
    [t.suyas, listas.suyas.map((x) => x.texto)],
    [t.decide, listas.decide.map((x) => x.texto)],
    [t.gente, carpetas(raiz, 'clientes')],
    [t.proyectos, carpetas(raiz, 'proyectos')],
    [t.claude, de('claude')],
  ]
    .map(([titulo, l]) => [titulo, [...new Set(l)].filter((x) => x && !pareceClave(x))])
    .filter(([, l]) => l.length);
  if (!partes.length)
    throw new Error(
      di('todavía no hay nada que llevar: primero /arranque', 'there is nothing to take along yet: /kickoff first'),
    );
  return {
    texto: `${t.titulo(conocida ? nombre : '', fechaHoy(ahora))}\n${partes.map(([titulo, l]) => `\n${titulo.toUpperCase()}\n${l.map((x) => `- ${x}`).join('\n')}\n`).join('')}`,
    cosas: partes.reduce((n, [, l]) => n + l.length, 0),
  };
}

/** Lo deja en entregas/, con el día en el nombre y sin pisar el anterior. Devuelve { ruta, cosas }. */
export function llevar(raiz, ahora = new Date()) {
  const { texto, cosas } = paraLlevar(raiz, ahora);
  const ingles = comoLeHablo(raiz) === 'en';
  const dia = ahora.toLocaleDateString(region(ingles ? 'en' : 'es'), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const base = path.join(
    rutaDe(raiz, 'entregas'),
    ingles ? `What Atajo knows about me, ${dia}` : `Lo que Atajo sabe de mí, ${dia}`,
  );
  fs.mkdirSync(path.dirname(base), { recursive: true });
  let ruta = `${base}.txt`;
  for (let n = 2; fs.existsSync(ruta); n++) ruta = `${base} (${n}).txt`;
  fs.writeFileSync(ruta, `\uFEFF${texto.replace(/\n/g, process.platform === 'win32' ? '\r\n' : '\n')}`, { flag: 'wx' });
  return { ruta, cosas };
}
