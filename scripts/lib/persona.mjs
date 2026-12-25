// Quién es la persona y cómo se le habla, leído de su perfil. Aparte y liviano: lo usa cada inicio de sesión.

import fs from 'node:fs';
import { extraerSeccion, MARCA_PLANTILLA } from './comun.mjs';
import { cualquiera, di, enIngles, enLosDos } from './idiomas.mjs';
import { deVos } from './voseo.mjs';
import { rutaDe } from './lugares.mjs';

const leer = (raiz, rel) => {
  try {
    return fs.readFileSync(rutaDe(raiz, rel), 'utf8');
  } catch {
    return '';
  }
};
export const sinLlenar = (texto) => !texto || texto.includes(MARCA_PLANTILLA);
export const limpiar = (t) =>
  String(t || '')
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => b || a)
    .trim();

export const sinCodigo = (texto) => texto.replace(/```[\s\S]*?```/g, '');

/** Secciones "## Título" de un Markdown: [{ titulo, cuerpo }]. */
export function secciones(texto) {
  const partes = sinCodigo(texto).split(/^## /m).slice(1);
  return partes.map((p) => {
    const salto = p.indexOf('\n');
    return { titulo: limpiar(salto === -1 ? p : p.slice(0, salto)), cuerpo: salto === -1 ? '' : p.slice(salto + 1) };
  });
}

/** Valor de una línea "- Clave: valor" (la primera clave que exista, en cualquiera de los dos idiomas). */
export function campo(texto, ...claves) {
  for (const clave of claves.flatMap(enLosDos)) {
    const m = new RegExp(`^[ \\t]*-[ \\t]*${clave}[^:\\n]*:[ \\t]*(\\S.*)$`, 'im').exec(texto); // sin \\s: se comería el salto y leería la línea siguiente
    if (m && limpiar(m[1])) return limpiar(m[1]).replace(/\.$/, '');
  }
  return '';
}

/** Lo que su perfil dice de quién es. Recibe el texto de perfil/quien-soy.md. */
export function datosDe(quien) {
  if (sinLlenar(quien)) return { nombre: '', como: '', frase: '' };
  const nombre = campo(quien, 'Nombre completo', 'Nombre').replace(/\s*\(.*\)\s*$/, '');
  const como = campo(quien, 'Cómo me llama').split(/[,;(]/)[0].trim();
  return {
    nombre,
    como: como || nombre.split(/\s+/)[0],
    frase: campo(quien, 'En una frase').replace(/\s*\(\d{4}-\d{2}-\d{2}\)$/, ''),
  };
}

/** Esos datos en la línea con la que empieza el manual, que es lo que Claude lee en cada sesión. */
export function quienEs({ nombre, como, frase }) {
  const hace = frase
    ? frase[0].toUpperCase() + frase.slice(1)
    : di('A qué se dedica: pendiente', 'What they do: pending');
  return [nombre ? `${nombre} (${como || nombre})` : como, hace]
    .filter(Boolean)
    .map((x) => `${x}.`)
    .join(' ');
}

/** El manual con ese nombre en su título, o sin ninguno. */
export const conNombre = (manual, nombre) =>
  manual.replace(
    /^# (?:(Manual)(?: de.*)?|Guide(?: to.*)?)$/m,
    (_, es) => `# ${es ? 'Manual' : 'Guide'}${nombre && ` ${es ? 'de' : 'to'} ${nombre}`}`,
  );

/** { nombre, titulo, frase, conocida }. El nombre completo, o 'Tú' si todavía no se sabe. */
export function leerPersona(raiz) {
  let { nombre, frase } = datosDe(leer(raiz, 'perfil/quien-soy.md'));
  const manual = nombre ? '' : leer(raiz, 'perfil/manual.md');
  if (!sinLlenar(manual))
    nombre = limpiar((/^# (?:Manual de|Guide to) (.+)$/m.exec(manual) || [])[1]).replace(/\s*\(.*\)\s*$/, '');
  return {
    nombre: nombre || di('Tú', 'You'),
    titulo: nombre ? di(`Red de ${nombre}`, `${nombre}'s network`) : di('Tu red', 'Your network'),
    frase,
    conocida: Boolean(nombre),
  };
}

/** Cómo se le dice al saludarla ("Camila", "doña Marta") y si se le habla de usted o de vos. */
export function trato(raiz) {
  const { como } = datosDe(leer(raiz, 'perfil/quien-soy.md'));
  const { nombre, conocida } = leerPersona(raiz);
  const hablarme = (extraerSeccion(leer(raiz, 'perfil/manual.md'), 'Cómo hablarme') ?? []).join('\n');
  return {
    nombre: como || (conocida ? nombre.split(/\s+/)[0] : ''),
    usted: /\busted\b/i.test(hablarme) && !/\bde (?:t[uú]|vos)\b/i.test(hablarme),
    vos: /\bde vos\b/i.test(hablarme),
  };
}

/** Para los textos que ve en pantalla: 'es' (de tú), 'usted' o 'en' (skills en inglés, con scripts/idioma.mjs). */
export const comoLeHablo = (raiz) => (enIngles(raiz) ? 'en' : trato(raiz).usted ? 'usted' : 'es');

/** El que le toca de { es, usted, en }. Quien vosea recibe el de tú pasado a vos (voseo.mjs). */
export function enSuTrato(raiz, { es, usted = es, en = es }) {
  if (enIngles(raiz)) return en;
  const t = trato(raiz);
  return t.usted ? usted : t.vos ? deVos(es) : es;
}

const ES_META = new RegExp(`^${cualquiera('Prioridad')}\\s*\\d+\\s*[:·.-]?\\s*`, 'i');
/** Lo que la persona quiere lograr: [{ id, titulo, que, fecha, senal, paso, lograda }]. `paso` es lo que toca ahora para que avance; `lograda`, qué día llegó. */
export function leerPrioridades(raiz) {
  const texto = leer(raiz, 'perfil/prioridades.md');
  if (sinLlenar(texto)) return [];
  return secciones(texto)
    .filter((s) => ES_META.test(s.titulo))
    .map((s, i) => {
      const titulo = limpiar(s.titulo.replace(ES_META, '')) || campo(s.cuerpo, 'Qué');
      return {
        id: `P${i + 1}`,
        titulo: titulo || `${di('Prioridad', 'Goal')} ${i + 1}`,
        que: campo(s.cuerpo, 'Qué'),
        fecha: campo(s.cuerpo, 'Fecha límite', 'Fecha'),
        senal: campo(s.cuerpo, 'Señal de éxito', 'Senal de exito').replace(
          /\s*\((?:propuesta|proposed)\b[^()]*\)/i,
          '',
        ), // la 0.5 anotaba ahí que faltaba confirmarla
        paso: campo(s.cuerpo, 'Siguiente paso'),
        lograda: campo(s.cuerpo, 'Lograda'),
      };
    })
    .filter((p) => p.titulo && !/^\s*$/.test(p.titulo));
}
