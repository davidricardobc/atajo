// Los dos idiomas de Atajo: los títulos que los programas buscan en los archivos de la persona, y lo que le dicen.
//
// - Por dentro todo se nombra en español ('Cola'), igual que las carpetas en lugares.mjs. Al leer valen los dos idiomas:
//   quien cambia de idioma no pierde lo que ya tenía escrito. Al escribir manda el idioma que ya tiene ese archivo.
// - di('Hecho', 'Done') escoge según cómo se le habla. Los dos textos van juntos, para que nunca falte uno.
//
// Los nombres de las carpetas en inglés están en lugares.mjs; las skills y el CLAUDE.md, en idiomas/en/.

import fs from 'node:fs';
import path from 'node:path';
import { fechasEn } from './fechas.mjs';

/** Títulos, campos y marcas que algún programa busca. En una sola parte, para que quien escribe y quien lee digan lo mismo. */
const EN = {
  // bitacora/pendientes.md
  Cola: 'Up next',
  'Del usuario': 'Only you can do',
  Parqueadero: 'For later',
  'Cerrados recientes': 'Done lately',
  // bitacora/ahora.md
  'Frentes abiertos': 'In progress',
  'Espera decisión': 'Waiting on your decision',
  'Última actualización': 'Last update',
  'Si se corta aquí': 'If this stops here',
  // perfil/manual.md
  'Quién es la persona': 'About you',
  'Cómo hablarme': 'How to talk to me',
  'Prioridades del trimestre': 'Goals for this quarter',
  Autonomía: 'Autonomy',
  'Nunca sin preguntar': 'Never without asking',
  'Reglas propias': 'My rules',
  'Instintos promovidos': 'Lessons turned into rules',
  'Idioma y trato': 'Language',
  'Ya sabe qué es': 'Already knows',
  // perfil/prioridades.md
  Prioridad: 'Goal',
  Trimestre: 'Quarter',
  Qué: 'What',
  'Fecha límite': 'Due',
  Fecha: 'Date',
  'Señal de éxito': 'Sign of success',
  'Siguiente paso': 'Next step',
  Lograda: 'Reached',
  // perfil/quien-soy.md
  'Nombre y cómo quiero que me llamen': 'My name and what to call me',
  'A qué me dedico': 'What I do',
  'Nombre completo': 'Full name',
  Nombre: 'Name',
  'Cómo me llama': 'What to call me',
  'En una frase': 'In one sentence',
  'Cómo prefiero las respuestas': 'How I like answers',
  // conocimiento, proyectos, conexiones
  Lecciones: 'Lessons',
  'Cómo aplicarla': 'How to use it',
  Herramientas: 'Tools',
  Proyecto: 'Project',
  Cuándo: 'When',
  Ruta: 'Path',
};

/** ¿Se le habla en inglés? Lo dicen sus skills: las cambia node scripts/idioma.mjs en. */
export const enIngles = (raiz) => fs.existsSync(path.join(raiz, '.claude', 'skills', 'kickoff', 'SKILL.md'));

let ingles = false;
/** Desde aquí, di() contesta en el idioma de esta persona y las fechas se leen como ella las escribe. Cada programa lo llama al saber en qué carpeta está. */
export function hablarComo(raiz) {
  ingles = typeof raiz === 'boolean' ? raiz : enIngles(raiz);
  fechasEn(ingles);
  return ingles;
}
/** El texto que le toca. Uno solo de los dos sería un olvido, y una prueba lo revisa. */
export const di = (es, en) => (ingles ? en : es);

/** ['Luis', 'Ana', 'Pedro'] → "Luis, Ana y Pedro". */
export const enLista = (cosas) => new Intl.ListFormat(di('es', 'en'), { type: 'conjunction' }).format(cosas);

const ES = Object.fromEntries(Object.entries(EN).map(([es, en]) => [en, es]));
/** 'Prioridad 2' o 'Goal 2' → ['Prioridad 2', 'Goal 2']. Lo que no está en la lista se llama igual en los dos. */
export function enLosDos(rotulo) {
  const [, dicho, resto = ''] = /^(.*?)(\s+\d+)?$/.exec(rotulo);
  const es = EN[dicho] ? dicho : ES[dicho];
  return es ? [`${es}${resto}`, `${EN[es]}${resto}`] : [rotulo];
}

/** En qué idioma están los títulos de ese texto. Si no tiene ninguno conocido, en el que se le habla a la persona. */
export function idiomaDe(texto) {
  for (const [, titulo] of texto.matchAll(/^##\s+(.+?)(?:\s*[:(,].*|\s+\d+)?\s*$/gm)) {
    if (ES[titulo]) return 'en';
    if (EN[titulo]) return 'es';
  }
  return ingles ? 'en' : 'es';
}

/** Cómo se escribe ese rótulo en ese archivo. */
export const rotuloPara = (texto, rotulo) => enLosDos(rotulo).at(idiomaDe(texto) === 'en' ? -1 : 0);

/** Para armar expresiones: 'Cola' → '(?:Cola|Up next)'. */
export const cualquiera = (...rotulos) =>
  `(?:${rotulos
    .flatMap(enLosDos)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})`;
