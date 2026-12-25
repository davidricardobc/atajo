// Dónde vive cada cosa de la persona. Es el único archivo que lo sabe: los demás le preguntan.
//
//   bandeja/     lo que la persona le deja a Atajo para que lo lea
//   entregas/    lo que Atajo le hace, listo para abrir, mandar o imprimir
//   mis-cosas/   todo lo demás que es suyo: copiar esas tres carpetas es llevarse su Atajo
//
// Los programas nombran cada cosa por dentro, siempre igual ('perfil/manual.md'), y aquí se vuelve una ruta de verdad.
// Se escogió midiendo: con los datos sueltos en la raíz, 1 de 16 personas simuladas lograba copiar todo lo suyo a otro
// computador; con este orden, 14 de 16. En inglés las carpetas tienen nombre en inglés: con los de español, quien no lo
// habla no encontraba nada.

import fs from 'node:fs';
import path from 'node:path';

const CAJON = 'mis-cosas';
export const PUERTAS = ['bandeja', 'entregas'];
const DEL_CAJON = [
  'perfil',
  'bitacora',
  'decisiones',
  'entrevistas',
  'revisiones',
  'clientes',
  'mensajes',
  'conocimiento',
  'estudio',
  'proyectos',
  'archivo',
  'modelos-3d',
  'conexiones.md',
  'contactos.md',
  'ajustes.json',
];

/** Las carpetas que se crean vacías si faltan, con su nombre de adentro. */
export const CARPETAS_DATOS = [
  ...PUERTAS,
  'perfil',
  'bitacora',
  'bitacora/diario',
  'decisiones',
  'entrevistas',
  'revisiones',
  'clientes',
  'conocimiento',
  'proyectos',
  'archivo',
];

/** Los datos que estaban sueltos en la raíz antes de la 1.0, y cómo se llaman ahora por dentro. */
const NUEVOS = ['mensajes', 'estudio', 'contactos.md', 'ajustes.json']; // no existían entonces: una carpeta suya que se llame así no se toca
export const EN_LA_RAIZ_ANTES = {
  ...Object.fromEntries(DEL_CAJON.filter((x) => !NUEVOS.includes(x)).map((x) => [x, x])),
  'kit.local.json': 'ajustes.json',
};

// Los nombres en inglés. Se usan si la carpeta de la persona se llama my-stuff (la pone node scripts/idioma.mjs en).
// Lo que no está aquí se llama igual en los dos: las carpetas de sus clientes, sus notas.
const EN_INGLES = {
  [CAJON]: 'my-stuff',
  bandeja: 'inbox',
  entregas: 'deliverables',
  'entregas/anteriores': 'previous',
  mensajes: 'messages',
  perfil: 'profile',
  'perfil/quien-soy.md': 'about-me.md',
  'perfil/negocio.md': 'business.md',
  'perfil/prioridades.md': 'priorities.md',
  'perfil/voz.md': 'voice.md',
  'perfil/marco.md': 'framework.md',
  'perfil/en-pausa.md': 'paused.md',
  'perfil/chequeos.json': 'checks.json',
  bitacora: 'journal',
  'bitacora/diario': 'daily',
  'bitacora/charlas': 'chats',
  'bitacora/solo': 'on-its-own',
  'bitacora/solo/programado.md': 'scheduled.md',
  'bitacora/ahora.md': 'now.md',
  'bitacora/pendientes.md': 'to-do.md',
  'bitacora/borradores.md': 'drafts.md',
  'bitacora/aprobaciones.md': 'approvals.md',
  decisiones: 'decisions',
  'decisiones/registro.md': 'log.md',
  entrevistas: 'interviews',
  revisiones: 'reviews',
  'revisiones/lotes': 'batches',
  clientes: 'clients',
  'clientes/LEEME.md': 'README.md',
  conocimiento: 'knowledge',
  'conocimiento/datos.md': 'facts.md',
  'conocimiento/aprendizajes.md': 'lessons.md',
  'conocimiento/indice.md': 'index.md',
  'conocimiento/cambios-en-archivos.md': 'changes-in-files.md',
  estudio: 'study',
  proyectos: 'projects',
  'proyectos/indice.md': 'index.md',
  archivo: 'archive',
  'modelos-3d': '3d-models',
  'conexiones.md': 'connections.md',
  'contactos.md': 'contacts.md',
  'ajustes.json': 'settings.json',
};

/** Cómo están puestas sus carpetas: 'es', 'en' o 'antes' (sueltas en la raíz, hasta que pase scripts/mudanza.mjs). */
export function orden(raiz) {
  if (!raiz) return 'es';
  const hay = (x) => fs.existsSync(path.join(raiz, x));
  const [es, en] = [hay(CAJON), hay(EN_INGLES[CAJON])];
  if (es !== en) return en ? 'en' : 'es';
  if (!es && (hay('perfil') || hay('bitacora'))) return 'antes';
  return hay('.claude/skills/kickoff/SKILL.md') ? 'en' : 'es'; // sin carpetas todavía, o a medio cambiar de idioma: mandan sus skills
}

/**
 * Para cambiar de idioma: [como se llama, como se va a llamar], de afuera hacia adentro. Cuando le toca a una de adentro,
 * la de afuera ya cambió: ['mis-cosas', 'my-stuff'], ['my-stuff/perfil', 'my-stuff/profile'].
 */
export function otrosNombres(a) {
  const hondo = (x) => (x === CAJON ? 0 : x.split('/').length);
  return Object.keys(EN_INGLES)
    .sort((x, y) => hondo(x) - hondo(y))
    .map((es) => {
      const adentroDe = es === CAJON || PUERTAS.includes(es) ? '' : `${path.posix.dirname(lugar('', es, a))}/`;
      const nombres = [es.split('/').at(-1), EN_INGLES[es]];
      return (a === 'en' ? nombres : nombres.reverse()).map((n) => adentroDe + n);
    })
    .filter(([de, hasta]) => de !== hasta);
}

const SIN_EXTENSION = Object.entries(EN_INGLES)
  .filter(([es]) => es.endsWith('.md'))
  .map(([es, en]) => [es.split('/').at(-1), en].map((x) => x.slice(0, -3)));
/** Cómo se llama en el otro idioma una nota del perfil o de la bitácora ('quien-soy' ↔ 'about-me'): así sus enlaces [[…]] siguen sirviendo. */
export const otroNombre = (nombre) =>
  SIN_EXTENSION.find((par) => par.includes(nombre))?.find((x) => x !== nombre) ?? '';

/** 'perfil/manual.md' → 'mis-cosas/perfil/manual.md'. Lo que no es de la persona se queda igual. */
export function lugar(raiz, rel, idioma = orden(raiz)) {
  const pedazos = rel.split('/');
  const puerta = PUERTAS.includes(pedazos[0]);
  if (!puerta && !DEL_CAJON.includes(pedazos[0])) return rel;
  if (idioma === 'antes')
    return rel === 'ajustes.json'
      ? 'kit.local.json'
      : ['mensajes', 'estudio', 'contactos.md'].includes(pedazos[0])
        ? `conocimiento/${rel}`
        : rel;
  const enSuIdioma = (es, nombre) => (idioma === 'en' ? (EN_INGLES[es] ?? nombre) : nombre);
  const ruta = pedazos.map((p, i) => enSuIdioma(pedazos.slice(0, i + 1).join('/'), p));
  return (puerta ? ruta : [enSuIdioma(CAJON, CAJON), ...ruta]).join('/');
}

/** La ruta completa en el disco. */
export const rutaDe = (raiz, rel) => path.join(raiz, ...lugar(raiz, rel).split('/'));

/** Al revés: 'mis-cosas/perfil/manual.md' → 'perfil/manual.md'. Sirve para comparar rutas sin importar el idioma. */
export function porDentro(rel) {
  if (rel === 'kit.local.json') return 'ajustes.json';
  const pedazos = rel.replace(/\\/g, '/').split('/');
  const enIngles = pedazos[0] === EN_INGLES[CAJON] || PUERTAS.some((p) => EN_INGLES[p] === pedazos[0]);
  if (pedazos[0] === CAJON || pedazos[0] === EN_INGLES[CAJON]) pedazos.shift();
  if (!enIngles) return pedazos.join('/') || CAJON;
  const dicho = [];
  for (const p of pedazos) {
    const antes = dicho.length ? `${dicho.join('/')}/` : '';
    const es = Object.keys(EN_INGLES).find(
      (k) => EN_INGLES[k] === p && k.startsWith(antes) && !k.slice(antes.length).includes('/'),
    );
    dicho.push(es ? es.slice(antes.length) : p);
  }
  return dicho.join('/') || CAJON;
}

/** El mismo archivo, con los nombres de aquí: 'my-stuff/clients/a.md' → 'mis-cosas/clientes/a.md'. Una carpeta que hizo ella misma conserva el suyo. */
export function conNombresDeAqui(raiz, rel) {
  const dentro = porDentro(rel);
  const aqui = lugar(raiz, dentro);
  return aqui === dentro && [CAJON, EN_INGLES[CAJON]].includes(rel.split('/')[0])
    ? `${orden(raiz) === 'en' ? EN_INGLES[CAJON] : CAJON}/${dentro}`
    : aqui;
}

/** Una carpeta como la escribe alguien: 'clientes/optica', 'clients/optica' y 'my-stuff/clients/optica' son la misma. */
export function carpetaDicha(texto) {
  const dicha = porDentro(
    String(texto ?? '')
      .replace(/\\/g, '/')
      .replace(/^\.?\/+|\/+$/g, ''),
  );
  return [...PUERTAS, ...DEL_CAJON].includes(dicha.split('/')[0]) ? dicha : porDentro(`${EN_INGLES[CAJON]}/${dicha}`);
}

/** ¿Es el índice de conocimiento, o una de sus partes? Se arma solo: no es una nota de la persona. */
export const esIndice = (rel) => /^conocimiento\/ind(?:ice|ex)[^/]*\.md$/.test(porDentro(rel));

/** Las carpetas de la persona a la vista en la raíz, en los dos idiomas. */
export const EN_LA_RAIZ = [CAJON, ...PUERTAS].flatMap((c) => [c, EN_INGLES[c]]);
