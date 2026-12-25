#!/usr/bin/env node
// Construye la red: toma un JSON (ver CONTRATO.md) y las plantillas, y escribe dos páginas con los mismos datos:
//   <salida>/3d.html     la red en 3D: se entra a un cerebro
//   <salida>/index.html  la versión plana, que corre en cualquier equipo (a ella pasa la 3D si el equipo no puede)
// Las imágenes van al lado, en <salida>/img/. Sin dependencias: solo Node 18 o superior.
//
// Uso:  node construir.mjs [red.json] [carpeta-de-salida] [--una-pieza] [--sin-3d]
//   red.json           por defecto ./red.json
//   carpeta-de-salida  por defecto ./salida
//   --una-pieza        mete las imágenes dentro de cada HTML (un solo archivo para enviar)
//   --sin-3d           solo la versión plana
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve, basename, extname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const unaPieza = args.includes('--una-pieza'),
  con3d =
    !args.includes('--sin-3d') && ['red3d.html', 'red3d.min.js'].every((f) => existsSync(join(aqui, 'plantilla', f)));
const [entrada = 'red.json', salida = 'salida'] = args.filter((a) => !a.startsWith('--'));
const rutaJson = resolve(entrada),
  carpeta = resolve(salida);
const TIPOS = [
  'persona',
  'prioridad',
  'proyecto',
  'cliente',
  'pendiente',
  'documento',
  'decision',
  'aprendizaje',
  'skill',
  'agente',
  'herramienta',
];
const MOTOR = ['skill', 'agente', 'herramienta'],
  VIDA = 6; // con seis cosas suyas o más, la red es de la persona y lo de Atajo espera detrás de un botón
const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

function fallar(msg) {
  console.error('No se pudo construir: ' + msg);
  process.exit(1);
}
if (!existsSync(rutaJson)) fallar(`no existe ${rutaJson}. Pasa la ruta del JSON: node construir.mjs mi-red.json`);

let red;
try {
  let txt = readFileSync(rutaJson, 'utf8');
  if (txt.charCodeAt(0) === 0xfeff) txt = txt.slice(1);
  red = JSON.parse(txt);
} catch (e) {
  fallar(`el JSON no se pudo leer (${e.message}).`);
}

// ---- Validación del contrato ----
const avisos = [],
  rutaModelos = typeof red.modelos === 'string' && red.modelos ? red.modelos : 'modelos';
delete red.modelos; // es una ruta de este computador: no va en la página
if (!Array.isArray(red.nodos) || !red.nodos.length) fallar('falta la lista "nodos".');
if (!Array.isArray(red.enlaces)) {
  red.enlaces = [];
  avisos.push('No hay "enlaces": cada neurona se conecta sola a la persona.');
}
if (!red.persona || !red.persona.nombre) avisos.push('Falta "persona.nombre".');
const ids = new Set();
for (const n of red.nodos) {
  if (n.id == null || n.id === '') fallar('hay un nodo sin "id".');
  if (ids.has(String(n.id))) fallar(`el id "${n.id}" está repetido.`);
  ids.add(String(n.id));
  if (!TIPOS.includes(n.tipo))
    fallar(`el nodo "${n.id}" tiene un tipo que no existe: "${n.tipo}". Tipos: ${TIPOS.join(', ')}.`);
  if (!n.nombre) avisos.push(`El nodo "${n.id}" no tiene "nombre": se muestra el id.`);
  if (n.url && !/^(https?|file):\/\//i.test(n.url)) {
    avisos.push(`La url de "${n.id}" no empieza por http, https o file: se ignora.`);
    delete n.url;
  }
}
if (!red.nodos.some((n) => n.tipo === 'persona')) ids.add('yo'); // la persona se crea sola con el id "yo"
// Una ruta local que no existe en este computador: "Abrir" daría error
for (const n of red.nodos) {
  if (!n.ruta || n.url || /^[a-z][a-z0-9+.-]+:\/\//i.test(n.ruta)) continue;
  if (!existsSync(isAbsolute(n.ruta) ? n.ruta : join(resolve(salida), n.ruta)))
    avisos.push(`La ruta de "${n.id}" no existe en este computador (${n.ruta}): "Abrir" no va a encontrar nada.`);
}
red.enlaces = red.enlaces.filter((e) => {
  const ok = ids.has(String(e.de)) && ids.has(String(e.a));
  if (!ok) avisos.push(`Enlace ignorado: "${e.de}" → "${e.a}" apunta a un id que no existe.`);
  return ok;
});

// ---- Imágenes: se copian al lado, o se incrustan con --una-pieza ----
mkdirSync(carpeta, { recursive: true });
const base = dirname(rutaJson),
  usados = new Map();
let copiadas = 0;
for (const n of red.nodos) {
  if (!n.imagen) continue;
  if (/^(https?:|data:)/i.test(n.imagen)) {
    avisos.push(`La imagen de "${n.id}" es remota o incrustada: se quita para no pedir nada a internet.`);
    delete n.imagen;
    continue;
  }
  const origen = isAbsolute(n.imagen) ? n.imagen : join(base, n.imagen);
  const tipo = MIME[extname(origen).toLowerCase()];
  if (!existsSync(origen) || !tipo) {
    avisos.push(`No se encontró la imagen de "${n.id}" (${n.imagen}): la neurona sale sin foto.`);
    delete n.imagen;
    continue;
  }
  if (unaPieza) {
    n.imagen = `data:${tipo};base64,${readFileSync(origen).toString('base64')}`;
    copiadas++;
    continue;
  }
  let nombre = basename(origen);
  if (usados.has(nombre) && usados.get(nombre) !== origen) nombre = `${String(n.id).replace(/[^\w-]/g, '_')}-${nombre}`;
  usados.set(nombre, origen);
  mkdirSync(join(carpeta, 'img'), { recursive: true });
  copyFileSync(origen, join(carpeta, 'img', nombre));
  n.imagen = 'img/' + encodeURIComponent(nombre);
  copiadas++;
}

// ---- Plantillas ----
const leer = (p) => (existsSync(join(aqui, p)) ? readFileSync(join(aqui, p)) : null);
const sans = leer('fuentes/bricolage-grotesque-subset.woff2'),
  mono = leer('fuentes/geist-mono-subset.woff2');
let fuentes = '';
if (sans)
  fuentes += `@font-face { font-family: "Bricolage Grotesque"; src: url(data:font/woff2;base64,${sans.toString('base64')}) format("woff2"); font-weight: 200 800; font-display: block; }\n`;
if (mono)
  fuentes += `@font-face { font-family: "Geist Mono"; src: url(data:font/woff2;base64,${mono.toString('base64')}) format("woff2"); font-weight: 100 900; font-display: block; }\n`;
if (!sans || !mono) avisos.push('Faltan fuentes en fuentes/: la página usa las del sistema.');
const dentro = (svg) =>
  svg
    .replace(/<\?xml[^>]*>/, '')
    .replace(/<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .trim();
const simbolo = leer('identidad/atajo-simbolo.svg'),
  favicon = leer('identidad/favicon.svg');
// En español también: el tipo se llama prioridad en el archivo, pero a la persona se le dice meta, como en todo Atajo
const enIngles = red.idioma === 'en',
  textos = enIngles ? JSON.parse(leer('textos-en.json')) : { Prioridad: 'Meta', Prioridades: 'Metas' };
const titulo = String(red.titulo || textos['Mi red'] || 'Mi red').replace(/[<>&]/g, '');
const BARRA = String.fromCharCode(92),
  sep = (c) => String.fromCharCode(c);
const SIN_JS = 'Esta página necesita JavaScript para dibujar la red.'; // la página no puede traducir esto sola
// Dentro de <script>: sin '<' y sin separadores de línea Unicode
const enScript = (x) =>
  JSON.stringify(x)
    .split('<')
    .join(BARRA + 'u003c')
    .split(sep(0x2028))
    .join(BARRA + 'u2028')
    .split(sep(0x2029))
    .join(BARRA + 'u2029');
const vestir = (plantilla, datos) =>
  readFileSync(join(aqui, 'plantilla', plantilla), 'utf8')
    .replace('/*__FUENTES__*/', () => fuentes)
    .replace('<html lang="es"', () => `<html lang="${enIngles ? 'en' : 'es'}"`)
    .replace(SIN_JS, () => textos[SIN_JS] ?? SIN_JS)
    .replace('/*__TEXTOS__*/null', () => enScript(textos))
    .replace('__TITULO__', () => titulo)
    .replace('__DE_QUIEN__', () => titulo)
    .replace('__FAVICON__', () => (favicon ? encodeURIComponent(favicon.toString('utf8').replace(/\s+/g, ' ')) : ''))
    .replace('<!--__SIMBOLO__-->', () => (simbolo ? dentro(simbolo.toString('utf8')) : ''))
    .replace(/\/\*__RED__\*\/[\s\S]*?;<\/script>/, () => `${enScript(datos)};</script>`);

// "motor" en el JSON manda; si no viene, lo decide cuánto hay de la persona
red.motor =
  typeof red.motor === 'boolean'
    ? red.motor
    : red.nodos.filter((n) => n.tipo !== 'persona' && !MOTOR.includes(n.tipo)).length < VIDA;
// La plana muestra el primer nivel. El segundo (nivel 2), las herramientas y el motor guardado solo salen en 3D, donde hay espacio.
const enPlana = new Set(
  red.nodos
    .filter((n) => +n.nivel !== 2 && n.tipo !== 'herramienta' && (red.motor || !MOTOR.includes(n.tipo)))
    .map((n) => String(n.id)),
);
if (!red.nodos.some((n) => n.tipo === 'persona')) enPlana.add('yo');
const plana = {
  ...red,
  nodos: red.nodos.filter((n) => enPlana.has(String(n.id))),
  enlaces: red.enlaces.filter((e) => enPlana.has(String(e.de)) && enPlana.has(String(e.a))),
};
writeFileSync(
  join(carpeta, 'index.html'),
  vestir('red.html', plana).replace('/*__TRESD__*/""', () => (con3d ? '"3d.html"' : '""')),
);

const pagina3d = join(carpeta, '3d.html');
let detalle3d = '';
if (con3d) {
  // Modelos propios (opcional): una carpeta con cerebro.glb, boton.glb y neuronas/*.glb. Sin ella, todo sale por código.
  const deModelos = isAbsolute(rutaModelos) ? rutaModelos : join(base, rutaModelos);
  const glb = (f) => {
    if (!existsSync(join(deModelos, f))) return '';
    const bytes = readFileSync(join(deModelos, f));
    if (bytes.toString('latin1', 0, 4) === 'glTF') return bytes.toString('base64');
    avisos.push(`${f} no es un GLB: esa pieza sale por código.`);
    return '';
  };
  const neuronas = existsSync(join(deModelos, 'neuronas'))
    ? readdirSync(join(deModelos, 'neuronas'))
        .filter((f) => /\.glb$/i.test(f))
        .sort()
        .map((f) => glb(join('neuronas', f)))
    : [];
  const modelos = { cerebro: glb('cerebro.glb'), boton: glb('boton.glb'), neuronas },
    cuantos = [modelos.cerebro, modelos.boton, ...neuronas].filter(Boolean).length;
  const cerebro = leer('plantilla/cerebro.bin'),
    codigo = leer('plantilla/red3d.min.js')
      .toString('utf8')
      .replace(/<\/script/gi, '<' + BARRA + '/script');
  const html3d = vestir('red3d.html', red)
    .replace('/*__PLANA__*/""', () => '"index.html"')
    .replace('/*__CEREBRO__*/""', () => `"${cerebro ? cerebro.toString('base64') : ''}"`)
    .replace('/*__MODELOS__*/{}', () => (cuantos ? enScript(modelos) : '{}'))
    .replace('/*__CODIGO__*/', () => codigo);
  writeFileSync(pagina3d, html3d);
  detalle3d = `  ${enIngles ? 'In 3D' : 'En 3D'}: ${(html3d.length / 1048576).toFixed(1)} MB${cuantos ? `, con ${cuantos} ${cuantos === 1 ? 'modelo propio' : 'modelos propios'}` : ''}.`;
} else if (existsSync(pagina3d)) rmSync(pagina3d); // una 3D vieja mostraría datos viejos

// Se cuentan como en la página: las de la persona, y aparte las de cómo trabaja Atajo
const suyas = red.nodos.filter((n) => !MOTOR.includes(n.tipo)),
  piezas = red.nodos.length - suyas.length;
const cuenta = {};
for (const n of suyas) cuenta[n.tipo] = (cuenta[n.tipo] || 0) + 1;
const de = red.persona?.nombre,
  cosas = enIngles
    ? ['neuron|neurons', 'link|links', 'image|images']
    : ['neurona|neuronas', 'enlace|enlaces', 'imagen|imágenes'];
console.log(
  `${enIngles ? `${de || 'Someone'}'s network` : `Red de ${de || 'alguien'}`}: ${[suyas.length, red.enlaces.length, copiadas].map((n, i) => `${n} ${cosas[i].split('|')[+(n !== 1)]}`).join(', ')}.${piezas ? (enIngles ? ` ${red.motor ? 'Around them' : 'Behind a button'}, ${piezas} more on how Atajo works.` : ` ${red.motor ? 'Alrededor' : 'Detrás de un botón'}, otras ${piezas} de cómo trabaja Atajo.`) : ''}`,
);
console.log(
  '  ' +
    Object.entries(cuenta)
      .map(([t, c]) => `${t} ${c}`)
      .join(' · '),
);
if (detalle3d) console.log(detalle3d);
for (const a of avisos) console.log('  Aviso: ' + a);
if (con3d) console.log('En 3D: ' + pagina3d);
console.log('Plana: ' + join(carpeta, 'index.html'));
