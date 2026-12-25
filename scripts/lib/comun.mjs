// Funciones compartidas por los scripts de Atajo.
// Sin dependencias. Corre en Node 18 o superior, en Windows y Mac.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { di, enLosDos, hablarComo, rotuloPara } from './idiomas.mjs';
import { CARPETAS_DATOS, EN_LA_RAIZ, lugar, orden, porDentro, rutaDe } from './lugares.mjs';

/** La carpeta de estos programas. Lo que haya que correr sale de aquí, nunca de la carpeta que diga --raiz: esa solo trae datos. */
export const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const MARCA_PLANTILLA = '<!-- plantilla: sin llenar -->';
const CARPETAS_SIEMPRE_FUERA = ['.git', 'node_modules', '.claude', '.agents', '.claude-plugin', 'plugins', '.atajo'];

/** Lee todo stdin. Si no hay stdin (terminal) o tarda demasiado, devuelve ''. */
export function leerStdin({ esperaMs = 5000 } = {}) {
  return new Promise((resolver) => {
    if (process.stdin.isTTY) return resolver('');
    let texto = '';
    let listo = false;
    let llego = false;
    const terminar = () => {
      if (listo) return;
      listo = true;
      clearTimeout(reloj);
      // Si quien llama dejó la entrada abierta sin escribir, hay que soltarla: si no, el proceso nunca termina.
      process.stdin.pause();
      process.stdin.unref?.();
      resolver(texto);
    };
    // Con el computador ahogado, el reloj suena antes de que este proceso alcance a mirar lo que ya le había llegado, y se perdía. Al sonar se
    // mira otra vez, y si algo alcanzó a llegar se espera a que termine.
    let reloj = setTimeout(() => {
      reloj = setTimeout(() => {
        if (llego) reloj = setTimeout(terminar, esperaMs);
        else terminar();
      }, 200);
    }, esperaMs);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (parte) => {
      llego = true;
      texto += parte;
    });
    process.stdin.on('end', terminar);
    process.stdin.on('error', terminar);
  });
}

/** Lee stdin y lo interpreta como JSON. Si falla, devuelve {}. */
export async function leerStdinJson(opciones) {
  const texto = await leerStdin(opciones);
  if (!texto.trim()) return {};
  try {
    return JSON.parse(texto);
  } catch {
    return {};
  }
}

/** En una sesión de la nube la máquina va en UTC. Esto le pone la hora de donde vive la persona, que viajó con lo suyo (lib/nube.mjs). */
export function ponerZona(raiz) {
  const { zona } = leerJsonSeguro(path.join(raiz, '.atajo', 'nube.json'));
  if (zona) process.env.TZ = zona;
}

/** Busca hacia arriba la carpeta que contiene kit.json. Prueba varias pistas en orden. Al encontrarla ya se sabe en qué idioma hablar. */
export function encontrarRaiz(pistas = []) {
  const candidatos = [process.env.CLAUDE_PROJECT_DIR, ...pistas, process.cwd()].filter(Boolean);
  for (const candidato of candidatos) {
    let actual = path.resolve(String(candidato));
    for (;;) {
      if (fs.existsSync(path.join(actual, 'kit.json'))) {
        if (process.env.CLAUDE_CODE_REMOTE === 'true') ponerZona(actual);
        hablarComo(actual);
        return actual;
      }
      const padre = path.dirname(actual);
      if (padre === actual) break;
      actual = padre;
    }
  }
  return null;
}

function leerJsonSeguro(ruta) {
  try {
    const leido = JSON.parse(leerTexto(ruta));
    return leido && typeof leido === 'object' ? leido : {};
  } catch {
    return {};
  }
}

// Un texto entre comillas se deja como está; por fuera sobran las comas del final y los comentarios.
const SOBRA = /"(?:\\.|[^"\\])*"|,(?=\s*(?:\/\/[^\n]*\s*)*[}\]])|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
const SIN_COMA = /((?:"(?:\\.|[^"\\])*"|[\d}\]]|true|false|null)[ \t]*)(\r?\n\s*)(?=")/g;
/** Un JSON que alguien cambió a mano: con una coma de más o de menos, comillas curvas o un comentario se entiende igual. null si no hay cómo. */
export function jsonAMano(texto) {
  const intentos = [
    (t) => t,
    (t) => t.replace(SOBRA, (x) => (x[0] === '"' ? x : '')),
    (t) =>
      t
        .replace(/[“”„]/g, '"')
        .replace(SOBRA, (x) => (x[0] === '"' ? x : ''))
        .replace(SIN_COMA, '$1,$2'),
  ];
  for (const arreglar of intentos) {
    try {
      const x = JSON.parse(arreglar(texto));
      return x && typeof x === 'object' && !Array.isArray(x) ? x : null;
    } catch {
      /* sigue con el otro */
    }
  }
  return null;
}

const losBuenos = (raiz) => path.join(raiz, '.atajo', 'ajustes-buenos.json');
/**
 * Las elecciones de la persona: { ajustes, roto }. Si el archivo no se entiende (roto), vale lo último que se entendió; y si no hay
 * (sinAntes), lo más reservado: ni se leen sus archivos al empezar ni se guarda lo que hablan. Lo que pidió no se pierde por un signo.
 */
export function leerAjustes(raiz) {
  let texto = '';
  try {
    texto = leerTexto(rutaDe(raiz, 'ajustes.json'));
  } catch {
    return { ajustes: {}, roto: false };
  }
  const leidos = texto.trim() ? jsonAMano(texto) : null;
  if (leidos) return { ajustes: leidos, roto: false };
  let antes = null;
  try {
    antes = jsonAMano(leerTexto(losBuenos(raiz)));
  } catch {
    /* nunca se guardó */
  }
  return antes
    ? { ajustes: antes, roto: true }
    : { ajustes: { charlas: false, inicio: { archivos: false } }, roto: true, sinAntes: true };
}
/** Los archivos de la persona que se leen como ajustes y hoy no se entienden, con su lugar. */
export const noSeEntienden = (raiz) =>
  ['ajustes.json', 'perfil/chequeos.json']
    .filter((rel) => {
      try {
        return !jsonAMano(leerTexto(rutaDe(raiz, rel)));
      } catch {
        return false;
      }
    })
    .map((rel) => lugar(raiz, rel));
/** Guarda aparte los ajustes que se entienden, por si un día no. Se llama al abrir y cada vez que cambian. */
export function recordarAjustes(raiz) {
  const { ajustes, roto } = leerAjustes(raiz);
  if (!roto && (Object.keys(ajustes).length || fs.existsSync(losBuenos(raiz))))
    escribirSiCambio(losBuenos(raiz), `${JSON.stringify(ajustes, null, 2)}\n`);
}
/** Copia un archivo de la persona en .atajo/de-antes/, antes de escribirle encima. */
export function dejarAparte(raiz, ruta) {
  const aparte = path.join(raiz, '.atajo', 'de-antes', `${path.parse(ruta).name}-${Date.now()}${path.extname(ruta)}`);
  fs.mkdirSync(path.dirname(aparte), { recursive: true });
  fs.copyFileSync(ruta, aparte);
}
/** Cambia los ajustes de la persona: `cambio` recibe los de ahora y devuelve los nuevos. Si el archivo no se entendía, el de antes queda aparte. */
export function cambiarAjustes(raiz, cambio) {
  const ruta = rutaDe(raiz, 'ajustes.json');
  const { ajustes, roto } = leerAjustes(raiz);
  if (roto) dejarAparte(raiz, ruta);
  else if (fs.existsSync(ruta)) leerParaEscribir(ruta); // si no está en UTF-8, avisa antes de tocarlo
  escribirSiCambio(ruta, `${JSON.stringify(cambio(ajustes), null, 2)}\n`);
  recordarAjustes(raiz);
}

/**
 * Lee kit.json (valores del kit) y encima mis-cosas/ajustes.json (elecciones de la persona, fuera de git).
 * Si falta algo o está roto, devuelve valores por defecto.
 */
export function leerKit(raiz) {
  const base = {
    nombre: 'Atajo',
    version: '',
    firma: 'github.com/davidricardobc/atajo',
    firma_en_salidas: false,
    autonomia: 'equilibrado',
    leveling_dia: '',
    red_vista: '3d',
    charlas: true,
    inicio: { archivos: true, ahora_max_lineas: 60, cola_lineas: 15 },
    cierre: { tolerancia_segundos: 5 },
    indice: { excluir: ['archivo', 'plantillas'], max_lineas: 200 },
    codex: { modelo: '', nivel_por_defecto: 'medium' },
  };
  const kit = leerJsonSeguro(path.join(raiz, 'kit.json'));
  const local = leerAjustes(raiz).ajustes;
  const anidadas = ['inicio', 'cierre', 'indice', 'codex'];
  const resultado = { ...base, ...kit, ...local };
  for (const clave of anidadas) {
    resultado[clave] = { ...base[clave], ...(kit[clave] || {}), ...(local[clave] || {}) };
  }
  return resultado;
}

/** Lee un archivo UTF-8 y quita el BOM si lo tiene. */
export function leerTexto(ruta) {
  return fs.readFileSync(ruta, 'utf8').replace(/^﻿/, '');
}

/** Lee un archivo que se va a volver a escribir. Si no está en UTF-8, avisa: al guardarlo se dañarían las tildes. */
export function leerParaEscribir(ruta) {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(fs.readFileSync(ruta));
  } catch (e) {
    if (e.code !== 'ERR_ENCODING_INVALID_ENCODED_DATA') throw e;
    throw new Error(
      di(
        `${path.basename(ruta)} no está guardado en UTF-8 y se le dañarían las tildes: ábrelo, guárdalo como UTF-8 y repite`,
        `${path.basename(ruta)} isn't saved as UTF-8 and its accents would break: open it, save it as UTF-8 and try again`,
      ),
    );
  }
}

/** Escribe solo si el contenido cambió. Crea la carpeta si hace falta. Devuelve true si escribió. */
export function escribirSiCambio(ruta, contenido) {
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  if (fs.existsSync(ruta) && leerTexto(ruta) === contenido) return false;
  escribirEncima(ruta, contenido);
  return true;
}

/** Windows no deja pisar un archivo escondido (vista.mjs), pero sí abrirlo y cambiarle lo de adentro: así sigue escondido. */
export function escribirEncima(ruta, contenido) {
  try {
    fs.writeFileSync(ruta, contenido);
  } catch (e) {
    if (e.code !== 'EPERM' || !fs.existsSync(ruta)) throw e;
    const abierto = fs.openSync(ruta, 'r+');
    try {
      fs.ftruncateSync(abierto);
      fs.writeFileSync(abierto, contenido);
    } finally {
      fs.closeSync(abierto);
    }
  }
}

/**
 * Copia una carpeta entera, o un archivo, encima de lo que haya. `salvo(ruta)`: lo que no se copia.
 * No es fs.cpSync a propósito: en Windows, con una tilde en la ruta (C:\Users\José), Node 24 se cae al copiar una carpeta, sin decir nada.
 */
export function copiarCarpeta(de, a, { salvo = () => false } = {}) {
  if (salvo(de)) return;
  if (!fs.statSync(de).isDirectory()) {
    fs.mkdirSync(path.dirname(a), { recursive: true });
    fs.copyFileSync(de, a);
    return;
  }
  fs.mkdirSync(a, { recursive: true });
  for (const nombre of fs.readdirSync(de)) copiarCarpeta(path.join(de, nombre), path.join(a, nombre), { salvo });
}

/** Sin tildes, en minúsculas, con un solo apóstrofo (Priya’s y Priya's) y sin espacios de sobra: para comparar textos escritos a mano. */
export function plano(texto) {
  return String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Todo en una línea. Cuentan también los saltos que el editor no muestra: en un archivo de reglas, una línea de más es otra regla. */
/** Sin el punto del final. El de una abreviatura se queda: "el martes a las 9 a. m.". */
export const sinPuntoFinal = (t) =>
  t.replace(/\.$/, '').replace(/(?<=(?:^|[\s\d])[ap]\.\s?m|\bS\.\s?A(?:\.\s?S)?|\betc)$/i, '.');
export const enUnaLinea = (t) =>
  String(t)
    .split(/[\r\n\v\f\u0085\u2028\u2029]+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join(' ');

/** Con comillas dobles, la consola convierte $2.400.000 en .400.000 y $50.000 en 0.000: mejor no anotar que anotar mal. */
export function revisarMonto(texto) {
  if (/(?:^|[\s(:])(?:[.,]\d{3}(?!\d)|0[.,]000(?![\d]))/.test(texto))
    throw new Error(
      di(
        `"${texto}" parece un monto al que la consola le comió el principio. Escríbelo entre comillas simples: 'cerré en $2.400.000'`,
        `"${texto}" looks like an amount that lost its beginning in the console. Write it in single quotes: 'closed at $2,400'`,
      ),
    );
}

/** Un título que parte la página en secciones: "## Cola". Escrito a mano también vale "# COLA" o "##Cola"; "#urgente" no. */
const TITULO = /^(?:#\s+|##(?!#)\s*)(?=\S)/;
/** ¿Esa línea es el título que se busca, en cualquiera de los dos idiomas? Puede seguir algo más: "## Espera decisión de Ana". */
function esTitulo(linea, titulo) {
  const dice = TITULO.test(linea) ? plano(linea.replace(TITULO, '')) : '';
  return enLosDos(titulo)
    .map(plano)
    .some((t) => dice.startsWith(t) && !/^\w/.test(dice.slice(t.length)));
}

/** Una lista pegada de Word (•, –) o numerada como se hace en español (1.- o 1-), escrita como las del kit. */
const comoVineta = (l) =>
  l.replace(/^(\s*)[•·●▪◦‣☐–—]\s+(?=\S)/, '$1- ').replace(/^(\d{1,3})(?:[.)]-|-)\s+(?=\S)/, '$1. ');

/** Aplica `cambiar(lineas)` al cuerpo de la sección "## Título". Si la sección no existe, la crea al final. */
export function enSeccion(texto, titulo, cambiar) {
  const lineas = texto.split('\n');
  let i = lineas.findIndex((l) => esTitulo(l, titulo));
  if (i === -1) {
    while (lineas.length && lineas.at(-1).trim() === '') lineas.pop();
    lineas.push('', `## ${rotuloPara(texto, titulo)}`);
    i = lineas.length - 1;
  }
  let j = lineas.findIndex((l, k) => k > i && TITULO.test(l));
  if (j === -1) j = lineas.length;
  const cuerpo = lineas
    .slice(i + 1, j)
    .filter((l) => l.trim() !== '')
    .map(comoVineta);
  return [...lineas.slice(0, i + 1), '', ...cambiar(cuerpo), '', ...lineas.slice(j)].join('\n');
}

/** Fecha local AAAA-MM-DD. */
export function fechaHoy(fecha = new Date()) {
  const aa = fecha.getFullYear();
  const mm = String(fecha.getMonth() + 1).padStart(2, '0');
  const dd = String(fecha.getDate()).padStart(2, '0');
  return `${aa}-${mm}-${dd}`;
}

/** Día de la semana: con la fecha sola, quien lee tiene que adivinar qué día es. */
export const diaSemana = (fecha = new Date()) => fecha.toLocaleDateString(di('es', 'en'), { weekday: 'long' });

/** Hora local HH:MM. */
export function horaAhora(fecha = new Date()) {
  return `${String(fecha.getHours()).padStart(2, '0')}:${String(fecha.getMinutes()).padStart(2, '0')}`;
}

/** Ruta relativa a la raíz, siempre con barras normales. */
export function rutaRelativa(raiz, ruta) {
  return path.relative(raiz, ruta).split(path.sep).join('/');
}

/**
 * Lista archivos de forma recursiva.
 * excluir: prefijos relativos a la raíz (carpetas o archivos), con barras normales.
 */
export function listarArchivos(raiz, { extensiones = null, excluir = [] } = {}) {
  const fuera = [...CARPETAS_SIEMPRE_FUERA, ...excluir].map((e) => e.replace(/\\/g, '/').replace(/\/+$/, ''));
  const resultado = [];
  const recorrer = (carpeta) => {
    let entradas;
    try {
      entradas = fs.readdirSync(carpeta, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entrada of entradas) {
      const completa = path.join(carpeta, entrada.name);
      const relativa = rutaRelativa(raiz, completa);
      if (fuera.some((f) => relativa === f || relativa.startsWith(`${f}/`))) continue;
      if (entrada.isDirectory()) {
        recorrer(completa);
      } else if (entrada.isFile()) {
        if (extensiones && !extensiones.includes(path.extname(entrada.name).toLowerCase())) continue;
        resultado.push(completa);
      }
    }
  };
  recorrer(raiz);
  return resultado.sort((a, b) => rutaRelativa(raiz, a).localeCompare(rutaRelativa(raiz, b)));
}

/** Verdadero si perfil/quien-soy.md sigue siendo la plantilla sin llenar (o no existe). */
export function perfilSinLlenar(raiz) {
  const ruta = rutaDe(raiz, 'perfil/quien-soy.md');
  if (!fs.existsSync(ruta)) return true;
  return leerTexto(ruta).includes(MARCA_PLANTILLA);
}

/** Línea de firma para los documentos que salen. Vacía si la persona no la prende con "firma_en_salidas": true en sus ajustes. */
export function lineaFirma(kit) {
  if (kit.firma_en_salidas !== true) return '';
  return `${di('Hecho con', 'Made with')} ${kit.nombre || 'Atajo'} · ${kit.firma || 'github.com/davidricardobc/atajo'}`;
}

/** Devuelve las líneas de una sección "## Título" hasta el siguiente "## ". */
export function extraerSeccion(texto, titulo) {
  const lineas = texto.split(/\r?\n/);
  const inicio = lineas.findIndex((l) => esTitulo(l, titulo));
  if (inicio === -1) return null;
  const cuerpo = [];
  for (let i = inicio + 1; i < lineas.length; i++) {
    if (TITULO.test(lineas[i])) break;
    cuerpo.push(comoVineta(lineas[i]));
  }
  return cuerpo;
}

/** Lo que se escribe en una lista que quedó vacía. */
export const nada = () => di('- Nada por ahora.', '- Nothing for now.');
/** Cómo empiezan las líneas entre paréntesis que han traído las plantillas. "- (urgente) pagar la luz" la escribió la persona: esa no se esconde ni se borra. */
const DE_PLANTILLA = new RegExp(
  `^\\((?:${[
    'cosas que solo tu puedes',
    'ideas sin prioridad hoy',
    'los ultimos diez cerrados',
    'lecciones que ya se volvieron',
    'correcciones (?:repetidas )?que ',
    'ahorra tiempo(?: al agente)?:',
    'se agrega una linea cada vez',
    'lo que (?:digas aqui|la persona agregue)',
    'la primera sale de tu trabajo',
    'pendiente: lo que diga',
    'sin definir; por ahora',
    'things only you can do',
    'ideas that serve no goal',
    'the last ten things you finished',
    'lessons that already became',
    '(?:repeated )?corrections (?:that|they want)',
    'saves (?:the agent )?time:',
    'a line is added every time',
    'what you say here adds',
    'the first one comes out',
    'pending: whatever they say',
    'not set; for now',
  ].join('|')})`,
);
/** Líneas de ejemplo de las plantillas: "- (cosas que solo tú…)", "- Nada por ahora." o, en las de antes de la 1.0, la instalación y «Correr `/arranque`». */
export const esLineaDeEjemplo = (l) =>
  /^\s*(?:[-*]|\d+[.)])\s*(?:(?:Nada(?: por ahora)?|Nothing(?: for now)?)\.?\s*$|\*\*(?:Instalación de Atajo\*\*: último paso: kit instalado|Installing Atajo\*\*: last step: kit installed)|(?:Correr|Run) `\/(?:arranque|kickoff)`|Kit recién instalado|Just installed, no session)/i.test(
    l,
  ) ||
  (/^\s*[-*]\s*\(/.test(l) && DE_PLANTILLA.test(plano(l.replace(/^\s*[-*]\s*/, ''))));

/**
 * Lo que se escribió después del nombre del programa. Git Bash, en Windows, toma por ruta suya un texto que empieza con «/»: «/health
 * dice la versión» llega como «C:/Program Files/Git/health dice la versión». Aquí vuelve a quedar como se escribió.
 */
export function argumentos(argv = process.argv.slice(2), { MSYSTEM, EXEPATH } = process.env) {
  if (!MSYSTEM || !EXEPATH) return argv;
  const suya = `${EXEPATH.replace(/[\\/]+(?:(?:usr[\\/]+)?bin[\\/]*)?$/i, '').replace(/\\/g, '/')}/`.toLowerCase();
  return argv.map((a) => {
    const desde = /^--[^=/]*=/.exec(a)?.[0].length ?? 0; // --guardar=/health…
    return a.slice(desde).toLowerCase().startsWith(suya) ? `${a.slice(0, desde)}/${a.slice(desde + suya.length)}` : a;
  });
}

/** Con --ayuda, cualquier comando del kit muestra el comentario con que empieza su archivo y termina ahí, sin hacer nada. */
export function ayudaSiLaPiden(argv = process.argv.slice(2)) {
  if (!argv.some((a) => /^(?:--help|--ayuda|-h|-\?|\/\?)$/.test(a))) return;
  const lineas = leerTexto(process.argv[1]).split(/\r?\n/).slice(1);
  console.log(
    lineas
      .slice(
        0,
        lineas.findIndex((l) => !l.startsWith('//')),
      )
      .map((l) => l.replace(/^\/\/ ?/, ''))
      .join('\n'),
  );
  process.exit(0);
}

/** Una opción mal escrita se dice, no se adivina: --ejemplos por --ejemplo mostraría los datos de verdad. */
export function opcionDesconocida(nombre, hay) {
  const cerca =
    hay.find((h) => h.startsWith(nombre) || nombre.startsWith(h)) ??
    hay.find((h) => h.length > 3 && [...h].filter((x, i) => x !== nombre[i]).length < 3);
  const todas = hay.map((h) => `--${h}`).join(', ');
  return new Error(
    di(
      `no conozco la opción --${nombre}. ${cerca ? `¿Querías --${cerca}?` : `Hay: ${todas || 'ninguna'}`}`,
      `there is no --${nombre} option. ${cerca ? `Did you mean --${cerca}?` : `There's: ${todas || 'none'}`}`,
    ),
  );
}

/**
 * Argumentos simples: --clave valor, --bandera, y posicionales. Cada programa dice qué opciones tiene: las de `sinValor`
 * nunca toman el texto que sigue y las de `conValor` siempre. Una que no está en ninguna lista es un error.
 * @param {string[]} [escrito]
 * @param {{ sinValor?: string[], conValor?: string[] }} [opciones]
 * @returns {{ banderas: Record<string, any>, posicionales: string[] }}
 */
export function leerArgumentos(escrito = process.argv.slice(2), { sinValor = [], conValor = [] } = {}) {
  const argv = argumentos(escrito);
  ayudaSiLaPiden(argv);
  const llevan = [...conValor, 'raiz'];
  const nadieMira = process.env.ATAJO_SOLO || process.env.CLAUDE_CODE_REMOTE === 'true'; // corre solo, o en la nube, que no tiene pantalla
  const banderas = nadieMira && sinValor.includes('sin-abrir') ? { 'sin-abrir': true } : {};
  const posicionales = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) {
      posicionales.push(a);
      continue;
    }
    const [, nombre, pegado] = /^--([^=]*)(?:=([\s\S]*))?$/.exec(a); // --refina=x
    if (sinValor.includes(nombre)) {
      banderas[nombre] = true;
      continue;
    }
    if (!llevan.includes(nombre)) throw opcionDesconocida(nombre, [...sinValor, ...llevan]);
    const valor = pegado ?? argv[++i];
    if (valor === undefined || (pegado === undefined && valor.startsWith('--')))
      throw new Error(di(`--${nombre} necesita un texto`, `--${nombre} needs a text`));
    banderas[nombre] = valor;
  }
  return { banderas, posicionales };
}

/** Cambia .claude/settings.local.json, donde la persona manda sobre los ajustes del kit y que no se toca al actualizar. Si queda vacío, se va. */
export function cambiarLocal(raiz, cambia) {
  const ruta = path.join(raiz, '.claude', 'settings.local.json');
  let hay = {};
  if (fs.existsSync(ruta))
    try {
      hay = JSON.parse(leerTexto(ruta));
    } catch {
      throw new Error(
        di(
          'no entiendo .claude/settings.local.json: le sobra o le falta un signo',
          "I can't read .claude/settings.local.json: it has a sign too many or one missing",
        ),
      );
    }
  const queda = cambia(hay);
  if (Object.keys(queda).length) {
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    escribirSiCambio(ruta, `${JSON.stringify(queda, null, 2)}\n`);
  } else fs.rmSync(ruta, { force: true });
}

/**
 * En su página, Atajo contesta y guarda en un solo mensaje: la orden de guardar lleva --ya-conteste. Si quedó bien y no hay nada más
 * que decirle, el programa cierra con esta línea, y el hook (cierre.mjs) termina el turno ahí: la persona no espera otra vuelta.
 */
export function yaContesto(argv = process.argv) {
  const k = argv.indexOf('--ya-conteste');
  if (k > 0) argv.splice(k, 1);
  return k > 0;
}
const TERMINA = [
  'Quedó guardado y ya le contestaste: aquí termina.',
  "It's saved and you already answered: this ends here.",
];
export const aquiTermina = () => di(...TERMINA);
export const terminaAhi = (salida) =>
  TERMINA.includes(
    String(salida ?? '')
      .trimEnd()
      .split('\n')
      .at(-1)
      .trim(),
  );

let miTurno = false;
/**
 * Lee, cambia y escribe de a uno: dos sesiones que anotan en el mismo instante no se pisan.
 * Espera hasta tres segundos y, si nada, sigue igual: peor es no anotar. Un turno que alguien dejó tirado vence a los cinco.
 */
export function deAUno(raiz, hacer) {
  if (miTurno) return hacer();
  const turno = path.join(raiz, '.atajo', 'anotando');
  const soltar = () => {
    if (miTurno) {
      miTurno = false;
      try {
        fs.rmdirSync(turno);
      } catch {
        /* ya no está */
      }
    }
  };
  try {
    fs.mkdirSync(path.dirname(turno), { recursive: true });
  } catch {
    /* se sabrá al escribir */
  }
  for (const hasta = Date.now() + 3000; ;) {
    try {
      fs.mkdirSync(turno);
      miTurno = true;
      break;
    } catch {
      /* es de otro */
    }
    try {
      if (Date.now() - fs.statSync(turno).mtimeMs > 5000) fs.rmdirSync(turno);
    } catch {
      /* lo acaba de soltar */
    }
    if (Date.now() > hasta || !fs.existsSync(path.dirname(turno))) break;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15);
  }
  process.once('exit', soltar);
  try {
    return hacer();
  } finally {
    soltar();
    process.off('exit', soltar);
  }
}

/** Con qué empieza el diario de un día. */
export const tituloDiario = (dia) => `# ${di('Diario', 'Journal')} ${dia}\n`;
/** Agrega una línea al diario del día. Crea el archivo con encabezado si no existe. */
export function anotarEnDiario(raiz, linea, fecha = new Date()) {
  const dia = fechaHoy(fecha);
  const ruta = rutaDe(raiz, `bitacora/diario/${dia}.md`);
  return deAUno(raiz, () => {
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    let contenido = fs.existsSync(ruta) ? leerTexto(ruta) : `${tituloDiario(dia)}\n`;
    if (!contenido.endsWith('\n')) contenido += '\n';
    contenido += `${linea}\n`;
    fs.writeFileSync(ruta, contenido, 'utf8');
    return ruta;
  });
}

/**
 * Crea los datos de la persona que falten, copiando desde plantillas/datos/ a la misma ruta (o desde idiomas/en/datos/).
 * Nunca pisa un archivo que ya existe. Devuelve la lista de rutas relativas creadas.
 */
export function crearDatosFaltantes(raiz, como = orden(raiz)) {
  const creados = [];
  for (const carpeta of CARPETAS_DATOS) {
    const relativa = lugar(raiz, carpeta, como);
    if (!fs.existsSync(path.join(raiz, relativa))) {
      fs.mkdirSync(path.join(raiz, relativa), { recursive: true });
      creados.push(`${relativa}/`);
    }
  }
  const origen = como === 'en' ? path.join(raiz, 'idiomas', 'en', 'datos') : path.join(raiz, 'plantillas', 'datos');
  if (!fs.existsSync(origen)) return creados;
  for (const archivo of listarArchivos(origen)) {
    const suya = rutaRelativa(origen, archivo);
    if (!EN_LA_RAIZ.includes(suya.split('/')[0])) continue; // plantillas de una versión vieja: actualizar con el zip no las quita
    const relativa = como === 'antes' ? lugar(raiz, porDentro(suya), como) : suya;
    const destino = path.join(raiz, ...relativa.split('/'));
    if (fs.existsSync(destino)) continue;
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.copyFileSync(archivo, destino);
    creados.push(relativa);
  }
  return creados;
}

/** Ruta de la marca de sesión (fuera de git). */
export function rutaMarcaSesion(raiz) {
  return path.join(raiz, '.atajo', 'sesion.json');
}

/** Escribe la marca de inicio de sesión: cuándo empezó y de dónde vino. */
export function escribirMarcaSesion(raiz, { sessionId = '', origen = 'manual', ahora = new Date() } = {}) {
  const ruta = rutaMarcaSesion(raiz);
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  const marca = { sesion: String(sessionId || ''), inicio: ahora.toISOString(), inicio_ms: ahora.getTime(), origen };
  fs.writeFileSync(ruta, `${JSON.stringify(marca, null, 2)}\n`, 'utf8');
  return marca;
}

/** Lee la marca de sesión. Devuelve null si no hay o está rota. */
export function leerMarcaSesion(raiz) {
  const ruta = rutaMarcaSesion(raiz);
  if (!fs.existsSync(ruta)) return null;
  try {
    const marca = JSON.parse(leerTexto(ruta));
    if (!marca || typeof marca.inicio_ms !== 'number') return null;
    return marca;
  } catch {
    return null;
  }
}

/** Verdadero si el mensaje termina preguntando algo: el agente espera respuesta, no cierra. */
export function terminaEnPregunta(mensaje) {
  if (typeof mensaje !== 'string') return false;
  const limpio = mensaje
    .slice(-300)
    .replace(/[\s*_`>)\]"'»]+$/g, '')
    .trimEnd(); // solo el final: en un texto con miles de espacios, buscar en todo se demora
  return /\?$/.test(limpio);
}

/** Verdadero si el módulo se ejecutó directamente con node (no importado por otro). */
export function esEjecucionDirecta(metaUrl) {
  if (!process.argv[1]) return false;
  const igual = (ruta) => {
    const propia = pathToFileURL(ruta).href;
    return process.platform === 'win32' ? propia.toLowerCase() === String(metaUrl).toLowerCase() : propia === metaUrl;
  };
  const escrita = path.resolve(process.argv[1]);
  if (igual(escrita)) return true;
  // metaUrl ya trae la ruta de verdad, y la escrita puede pasar por un enlace (una carpeta en otro disco, /tmp en un Mac): sin esto, el programa no haría nada
  try {
    return igual(fs.realpathSync(escrita));
  } catch {
    return false;
  }
}

export { MARCA_PLANTILLA };
