// Ayudante de pruebas: arma un kit temporal y ejecuta scripts como lo haría Claude Code.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { crearZip } from '../lib/zip.mjs';

// Atajo sabe en qué país vive la persona por el reloj de su computador. Las pruebas son con gente de Colombia:
// así dan lo mismo aquí, en GitHub (que tiene el reloj en UTC) o en el país de quien las corra. La que necesita otro, lo pone.
process.env.TZ = 'America/Bogota';

export const RAIZ_SCRIPTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Cualquiera tiene una carpeta así (C:\Users\José Peña, «Ventas & cartera 100%»): todas las pruebas corren en una con tildes y signos. */
export const RARA = "atajo-prueba ñ é & (100%) it's ";

const hechas = new Set(); // al terminar se recogen todas, aunque a una prueba se le olvide
/** Carpeta temporal. Con conEspacio, termina en una que se llama «con espacio». */
export function carpetaTemporal(conEspacio = false) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), RARA));
  hechas.add(base);
  if (!conEspacio) return base;
  const conEsp = path.join(base, 'con espacio');
  fs.mkdirSync(conEsp);
  return conEsp;
}

export function crearKit({ perfilLleno = true, conAhora = true, conEspacio = false } = {}) {
  const raiz = carpetaTemporal(conEspacio);
  const escribir = (rel, contenido) => {
    const ruta = path.join(raiz, rel);
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, contenido, 'utf8');
    return ruta;
  };
  escribir(
    'kit.json',
    JSON.stringify(
      { nombre: 'Atajo', firma: 'github.com/davidricardobc/atajo', firma_en_salidas: true, autonomia: 'equilibrado' },
      null,
      2,
    ),
  );
  escribir('CLAUDE.md', '# Manual de prueba\n\nLee `mis-cosas/bitacora/ahora.md` primero. Ver [[marco]].\n');
  escribir(
    'mis-cosas/perfil/quien-soy.md',
    perfilLleno
      ? '# Quién soy\n\nSoy Ana, vendo servicios de contabilidad. Ver [[negocio]] y [[marco]].\n'
      : '<!-- plantilla: sin llenar -->\n# Quién soy\n\nLlena esto con /arranque.\n',
  );
  escribir(
    'mis-cosas/perfil/negocio.md',
    '---\netiquetas: [negocio, ventas]\nactualizado: 2026-10-01\n---\n# Negocio\n\nContabilidad para pymes. Enlaza con [[prioridades]].\n',
  );
  escribir('mis-cosas/perfil/prioridades.md', '# Prioridades\n\n1. Cerrar dos clientes. Ver [[nota-que-no-existe]].\n');
  escribir('mis-cosas/perfil/marco.md', '# Marco\n\nEscuchar, Decidir, Entregar.\n');
  escribir('mis-cosas/conocimiento/aprendizajes.md', '# Aprendizajes\n\n- 2026-10-01 · prueba: algo. Fuente: x.\n');
  escribir('mis-cosas/conocimiento/huerfana.md', '# Nota suelta\n\nNadie me enlaza.\n');
  escribir('plantillas/diario.md', '# Diario {{fecha}}\n\nEjemplo con [[enlace-de-plantilla]] que no debe contarse.\n');
  escribir('mis-cosas/archivo/viejo.md', '# Viejo\n\nTampoco cuento. [[otro-roto]]\n');
  // Quien no ha empezado tampoco tiene nada en sus listas: así quedan recién instaladas
  if (conAhora && !perfilLleno)
    escribir(
      'mis-cosas/bitacora/ahora.md',
      '# Ahora\n\n## Frentes abiertos\n\n- Nada.\n\n## Espera decisión\n\n- Nada.\n\n## Última actualización\n',
    );
  else if (conAhora) {
    escribir(
      'mis-cosas/bitacora/ahora.md',
      '# Ahora\n\n## Frentes abiertos\n\n- Propuesta: último paso borrador v1; siguiente revisar precios.\n\n## Espera decisión de Ana\n\n- Nada.\n\n## Última actualización\n\n2026-10-06 09:00, sesión abc.\n\n## Si se corta aquí, haz esto primero\n\nRevisar precios.\n',
    );
  }
  if (!perfilLleno)
    escribir('mis-cosas/bitacora/pendientes.md', '# Pendientes\n\n## Cola\n\n## Del usuario\n\n## Parqueadero\n');
  else
    escribir(
      'mis-cosas/bitacora/pendientes.md',
      '# Pendientes\n\n## Cola\n\n1. Revisar precios de la propuesta.\n2. Escribir correo de seguimiento.\n\n## Del usuario\n\n- Llamar al banco.\n\n## Parqueadero\n\n- Idea de podcast.\n',
    );
  escribir('.claude/skills/retomar/SKILL.md', '---\nname: retomar\ndescription: prueba\n---\n# Retomar\n');
  escribir('.claude/skills/arranque/SKILL.md', '---\nname: arranque\ndescription: prueba\n---\n# Arranque\n');
  return raiz;
}

/** Una caja como la de un Word, un Excel o un correo de Outlook de antes, con estos archivos adentro: { 'WordDocument': bytes, 'carpeta/otro': bytes }. */
export function cajaDe(partes) {
  const [P, FIN, NADA] = [512, 0xfffffffe, 0xffffffff];
  const fichas = [{ nombre: 'Root Entry', tipo: 5, hijos: [] }];
  for (const [ruta, datos] of Object.entries(partes)) {
    let en = 0;
    for (const [i, nombre] of ruta.split('/').entries()) {
      let k = fichas[en].hijos.find((h) => fichas[h].nombre === nombre);
      if (k === undefined) {
        k =
          fichas.push({
            nombre,
            tipo: i === ruta.split('/').length - 1 ? 2 : 1,
            hijos: [],
            datos: Buffer.from(datos),
          }) - 1;
        fichas[en].hijos.push(k);
      }
      en = k;
    }
  }
  const [cuerpo, sigue] = [[], []];
  const meter = (b) => {
    const [desde, n] = [sigue.length, Math.ceil(b.length / P)];
    for (let i = 1; i <= n; i++) sigue.push(i === n ? FIN : desde + i);
    cuerpo.push(b, Buffer.alloc(n * P - b.length));
    return n ? desde : FIN;
  };
  const lista = Buffer.alloc(Math.ceil(fichas.length / 4) * P);
  for (const f of fichas) f.desde = f.tipo === 2 ? meter(f.datos) : FIN;
  for (const [k, f] of fichas.entries()) {
    const o = k * 128;
    lista.write(f.nombre, o, 'utf16le');
    lista.writeUInt16LE((f.nombre.length + 1) * 2, o + 64);
    lista[o + 66] = f.tipo;
    lista[o + 67] = 1;
    for (const x of [68, 72, 76]) lista.writeUInt32LE(NADA, o + x);
    if (f.hijos.length) lista.writeUInt32LE(f.hijos[0], o + 76);
    lista.writeUInt32LE(f.desde, o + 116);
    lista.writeUInt32LE(f.tipo === 2 ? f.datos.length : 0, o + 120);
  }
  for (const f of fichas)
    for (const [i, h] of f.hijos.entries())
      if (i + 1 < f.hijos.length) lista.writeUInt32LE(f.hijos[i + 1], h * 128 + 72);
  const dondeLista = meter(lista);
  const nTabla = Math.ceil((sigue.length + 2) / 126);
  const tabla = Buffer.alloc(nTabla * P, 0xff);
  const primera = sigue.length;
  for (let i = 0; i < nTabla; i++) sigue.push(0xfffffffd);
  for (const [i, s] of sigue.entries()) tabla.writeUInt32LE(s, i * 4);
  const cabeza = Buffer.alloc(P, 0);
  cabeza.write('d0cf11e0a1b11ae1', 0, 'hex');
  cabeza.writeUInt16LE(0x3e, 24);
  cabeza.writeUInt16LE(3, 26);
  cabeza.writeUInt16LE(0xfffe, 28);
  cabeza.writeUInt16LE(9, 30);
  cabeza.writeUInt16LE(6, 32);
  cabeza.writeUInt32LE(nTabla, 44);
  cabeza.writeUInt32LE(dondeLista, 48);
  cabeza.writeUInt32LE(FIN, 60);
  cabeza.writeUInt32LE(FIN, 68);
  cabeza.fill(0xff, 76);
  for (let i = 0; i < nTabla; i++) cabeza.writeUInt32LE(primera + i, 76 + i * 4);
  return Buffer.concat([cabeza, ...cuerpo, tabla]);
}

export function borrarKit(raiz) {
  // Si la raíz es la subcarpeta "con espacio", se borra también la carpeta temporal que la contiene.
  const objetivo = path.basename(raiz) === 'con espacio' ? path.dirname(raiz) : raiz;
  fs.rmSync(objetivo, { recursive: true, force: true });
}

/** Marca de sesión para las pruebas del hook Stop: la sesión empezó hace `minutos`. */
export function marcarSesion(raiz, minutos = 60) {
  const ruta = path.join(raiz, '.atajo', 'sesion.json');
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  const inicio = new Date(Date.now() - minutos * 60_000);
  fs.writeFileSync(
    ruta,
    JSON.stringify({ sesion: 'prueba', inicio: inicio.toISOString(), inicio_ms: inicio.getTime(), origen: 'startup' }),
    'utf8',
  );
}

// Una prueba nunca abre nada de verdad en el computador de quien la corre, aunque se le olvide decirlo
process.env.ATAJO_ABRIR_SIMULAR ??= path.join(os.tmpdir(), `atajo-pruebas-${process.pid}.txt`);
process.on('exit', () => {
  for (const x of [...hechas, path.join(os.tmpdir(), `atajo-pruebas-${process.pid}.txt`)])
    try {
      fs.rmSync(x, { recursive: true, force: true });
    } catch {
      /* otro programa la tiene abierta */
    }
});

/** Lo que deja Claude Code cuando ella escribe «firmo»: un renglón en la conversación. Devuelve dónde quedó (transcript_path). */
export function escribioFirmo({ sesion = 's1', ahora = new Date(), dice = 'firmo', antes = [], ...campos } = {}) {
  const ruta = path.join(carpetaTemporal(), `${sesion}.jsonl`);
  const suyo = {
    type: 'user',
    message: { role: 'user', content: dice },
    sessionId: sesion,
    isSidechain: false,
    entrypoint: 'cli',
    timestamp: ahora.toISOString(),
    ...campos,
  };
  fs.writeFileSync(ruta, [...antes, suyo].map((x) => `${typeof x === 'string' ? x : JSON.stringify(x)}\n`).join(''));
  return ruta;
}

export function correr(script, { raiz, entrada = null, argumentos = [], entorno = {} } = {}) {
  const resultado = spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, script), ...argumentos], {
    input: entrada === null ? '' : typeof entrada === 'string' ? entrada : JSON.stringify(entrada),
    env: { ...process.env, CLAUDE_PROJECT_DIR: raiz, ATAJO_CHARLA: '', ATAJO_SIGUE: '', ...entorno },
    encoding: 'utf8',
    cwd: raiz,
  });
  return { codigo: resultado.status, salida: resultado.stdout, error: resultado.stderr };
}

/** Lo mismo, con lo que le llega al modelo en `salida` y lo que ve la persona en `saludo`. Solo para sesion-inicio.mjs como hook. */
export function abrirSesion(raiz, entrada = {}) {
  const hook = (...argumentos) =>
    correr('sesion-inicio.mjs', {
      raiz,
      argumentos,
      entrada: { hook_event_name: 'SessionStart', source: 'startup', cwd: raiz, ...entrada },
    });
  const r = hook();
  const j = JSON.parse(r.salida);
  // Son dos: el hilo y sus archivos. Claude recibe los dos
  const archivos = hook('--archivos').salida;
  return {
    ...r,
    salida: [
      j.hookSpecificOutput.additionalContext,
      archivos && JSON.parse(archivos).hookSpecificOutput.additionalContext,
    ]
      .filter(Boolean)
      .join('\n'),
    saludo: j.systemMessage ?? '',
  };
}

export function tocar(ruta, fecha) {
  fs.utimesSync(ruta, fecha, fecha);
}

/** Pone a todos los archivos del kit temporal una fecha de hace `minutos` (simula un kit viejo). */
export function envejecer(raiz, minutos) {
  const fecha = new Date(Date.now() - minutos * 60_000);
  const recorrer = (carpeta) => {
    for (const entrada of fs.readdirSync(carpeta, { withFileTypes: true })) {
      const completa = path.join(carpeta, entrada.name);
      if (entrada.isDirectory()) recorrer(completa);
      else fs.utimesSync(completa, fecha, fecha);
    }
  };
  recorrer(raiz);
}

/** Un Excel como el que exporta un programa: las fórmulas van sin su resultado. hojas: { nombre: [[celda]] }, y '=B2*C2' es una fórmula. */
export function excelDePrograma(hojas, { calcPr = '', estilos = '' } = {}) {
  const [X, R] = [
    'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"',
    'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  ];
  const xml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const celda = (x, donde) =>
    x === ''
      ? ''
      : typeof x === 'number'
        ? `<c r="${donde}"><v>${x}</v></c>`
        : x.startsWith('=')
          ? `<c r="${donde}"><f>${xml(x.slice(1))}</f>${calcPr ? '<v>0</v>' : '<v></v>'}</c>`
          : `<c r="${donde}" t="inlineStr"><is><t>${xml(x)}</t></is></c>`;
  const nombres = Object.keys(hojas);
  return crearZip([
    {
      nombre: '[Content_Types].xml',
      datos: '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
    },
    {
      nombre: 'xl/workbook.xml',
      datos: `<workbook ${X} xmlns:r="${R}"><sheets>${nombres.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${calcPr}</workbook>`,
    },
    {
      nombre: 'xl/_rels/workbook.xml.rels',
      datos: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${nombres.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
    },
    ...(estilos ? [{ nombre: 'xl/styles.xml', datos: estilos }] : []),
    ...nombres.map((n, i) => ({
      nombre: `xl/worksheets/sheet${i + 1}.xml`,
      datos: `<worksheet ${X}><sheetData>${hojas[n].map((f, j) => `<row r="${j + 1}">${f.map((x, k) => celda(x, `${String.fromCharCode(65 + k)}${j + 1}`)).join('')}</row>`).join('')}</sheetData></worksheet>`,
    })),
  ]);
}

/** Cuánto trabajo toma, en milisegundos de procesador. Con el computador ocupado, el reloj cuenta también lo que hacen los demás. */
export function trabajo(hacer) {
  const antes = process.cpuUsage();
  const sale = hacer();
  const { user, system } = process.cpuUsage(antes);
  return { sale, ms: (user + system) / 1000 };
}
