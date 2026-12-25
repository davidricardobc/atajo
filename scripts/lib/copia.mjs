// La copia de lo que es de la persona: hacerla, comprobarla y traerla de vuelta (o a otro computador).
//
// - Entra todo lo suyo: mis-cosas/, bandeja/, entregas/, lo que soltó en la carpeta principal, lo que creó con el prefijo mi- y las
//   notas que Claude Code guardó por su cuenta. Los archivos de claves (.env, *.pem) no entran: se dice cuáles. Uno corriente donde
//   anotó sus claves («passwords.txt») sí, porque es suyo; y se avisa, que esa copia suele terminar en la nube.
// - Al terminar se abre y se revisa cada archivo contra el original: una copia que nadie ha abierto no es una copia.
// - Al traer, lo que ya estaba no se pisa sin preguntar. Lo que se cambia queda en .atajo/de-antes/.
// - Un zip que viene de afuera puede traer nombres mañosos: solo se escribe en las carpetas de la persona, nunca más arriba.
// - Y puede no ser suyo. Lo que corre en un computador o le da órdenes a Claude (sus skills y programas, los ajustes de un
//   proyecto) no entra hasta que la persona diga que esa copia la hizo ella.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { cambiarAjustes, deAUno, fechaHoy, KIT, leerKit, leerTexto, MARCA_PLANTILLA } from './comun.mjs';
import { deWindows, lanzar } from './abrir.mjs';
import { sueltos } from './bandeja.mjs';
import { conNombresDeAqui, EN_LA_RAIZ_ANTES, PUERTAS, lugar, orden, porDentro } from './lugares.mjs';
import { carpetaDeClaude } from './memoria.mjs';
import { trato } from './persona.mjs';
import { nombreDeClaves, nombreEsSecreto } from './secretos.mjs';
import { abrirZip, crc32, escribirZip, TOPE_ZIP } from './zip.mjs';
import { di } from './idiomas.mjs';

const DE_CLAUDE = 'lo-que-guardo-claude';
const DE_ESTE_PC = 'CLAUDE.local.md'; // instrucciones que ella misma escribió para Claude
const PROPIAS = /^(?:\.claude\/skills|scripts|plantillas)\/mi-[^/]+(?:\/|$)/;
const NO_VAN = /^(?:node_modules|__pycache__|\.venv|\$RECYCLE\.BIN)$|^~\$|^(?:desktop\.ini|thumbs\.db|\.ds_store)$/i;
const RESERVADO = /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i;
const NOTA = (raiz) => path.join(raiz, '.atajo', 'copia.json');
const rutas = (p) => p.split(path.sep).join('/');

/** Los archivos de una carpeta, con su ruta relativa. No sigue enlaces: lo de afuera no es de aquí. */
function andar(base, rel = '', l = []) {
  let hijos = [];
  try {
    hijos = fs.readdirSync(path.join(base, rel), { withFileTypes: true });
  } catch {
    return l;
  }
  for (const e of hijos) {
    if (NO_VAN.test(e.name) || e.isSymbolicLink()) continue;
    const suyo = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) andar(base, suyo, l);
    else if (e.isFile()) l.push(suyo);
  }
  return l;
}

/** Todo lo que entra en una copia: { archivos: [{ nombre, ruta }], fuera: [nombre], sueltos: cuántos estaban en la carpeta principal }. */
export function loSuyo(raiz) {
  const cajon = lugar(raiz, 'perfil').split('/')[0];
  const carpetas =
    orden(raiz) === 'antes'
      ? [...PUERTAS, ...Object.keys(EN_LA_RAIZ_ANTES)]
      : [cajon, ...PUERTAS.map((p) => lugar(raiz, p))];
  const l = [];
  for (const c of carpetas) {
    const ruta = path.join(raiz, c);
    if (!fs.existsSync(ruta)) continue;
    if (fs.statSync(ruta).isFile()) l.push({ nombre: c, ruta });
    else for (const r of andar(ruta)) l.push({ nombre: `${c}/${r}`, ruta: path.join(ruta, r) });
  }
  for (const c of ['.claude/skills', 'scripts', 'plantillas'])
    for (const r of andar(path.join(raiz, c)))
      if (PROPIAS.test(`${c}/${r}`)) l.push({ nombre: `${c}/${r}`, ruta: path.join(raiz, c, r) });
  const notas = carpetaDeClaude(raiz);
  if (notas) for (const r of andar(notas)) l.push({ nombre: `${DE_CLAUDE}/${r}`, ruta: path.join(notas, r) });
  // Lo que soltó en la carpeta principal va en la bandeja de la copia: es donde Atajo lo buscará
  const hay = new Set(l.map((x) => x.nombre.toLowerCase()));
  const deAfuera = sueltos(raiz)
    .filter((e) => !NO_VAN.test(e.name))
    .flatMap((e) => (e.isDirectory() ? andar(path.join(raiz, e.name)).map((r) => `${e.name}/${r}`) : [e.name]));
  for (const r of deAfuera) {
    const { dir, name, ext } = path.posix.parse(`${lugar(raiz, 'bandeja')}/${r}`);
    let nombre = `${dir}/${name}${ext}`;
    for (let n = 2; hay.has(nombre.toLowerCase()); n++) nombre = `${dir}/${name} (${n})${ext}`;
    hay.add(nombre.toLowerCase());
    l.push({ nombre, ruta: path.join(raiz, r) });
  }
  if (fs.existsSync(path.join(raiz, DE_ESTE_PC))) l.push({ nombre: DE_ESTE_PC, ruta: path.join(raiz, DE_ESTE_PC) });
  const [archivos, fuera] = [[], []];
  let total = 0;
  for (const x of l) {
    const pesa = fs.statSync(x.ruta).size;
    if (nombreEsSecreto(x.nombre) || total + pesa > TOPE_ZIP) {
      fuera.push({
        nombre: x.nombre,
        porque: nombreEsSecreto(x.nombre)
          ? di('guarda claves', 'it holds passwords or keys')
          : di('pesa demasiado', "it's too big"),
      });
      continue;
    }
    total += pesa;
    archivos.push(x);
  }
  return { archivos, fuera, bytes: total, sueltos: deAfuera.length };
}

/** La carpeta Documentos de este computador, esté donde esté (a veces vive en OneDrive). */
export function documentos() {
  if (process.env.ATAJO_DOCUMENTOS) return process.env.ATAJO_DOCUMENTOS;
  const casa = os.homedir();
  const hay = (r) => r && fs.existsSync(r);
  if (process.platform === 'win32') {
    const r = spawnSync(
      deWindows('powershell.exe'),
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "[Console]::OutputEncoding=[Text.Encoding]::UTF8; [Environment]::GetFolderPath('MyDocuments')",
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 15_000 },
    );
    if (hay(r.stdout?.trim())) return r.stdout.trim();
  }
  let dicho = '';
  try {
    dicho =
      /^XDG_DOCUMENTS_DIR="?([^"\n]+)"?/m
        .exec(fs.readFileSync(path.join(casa, '.config', 'user-dirs.dirs'), 'utf8'))?.[1]
        .replace('$HOME', casa) ?? '';
  } catch {
    /* no lo tiene */
  }
  return [dicho, path.join(casa, 'Documents'), path.join(casa, 'Documentos')].find(hay) ?? casa;
}

const LEEME = {
  es: (n, cuando) =>
    `COPIA DE ATAJO\n\nLo de ${n || 'esta persona'} al ${cuando}: lo que Atajo sabe, sus clientes, sus proyectos, sus mensajes y sus documentos.\n\nPara usarla en otro computador:\n  1. Instala Atajo allá.\n  2. Escríbele: "trae mi copia". Se abre una ventana: escoge este archivo.\n\nTambién se puede abrir y mirar como cualquier archivo comprimido.\nGuárdala como guardas tus documentos: adentro hay cosas tuyas y de tus clientes.\n`,
  en: (n, cuando) =>
    `ATAJO BACKUP\n\nEverything that belongs to ${n || 'this person'} as of ${cuando}: what Atajo knows, clients, projects, messages and documents.\n\nTo use it on another computer:\n  1. Install Atajo there.\n  2. Tell it: "bring back my backup". A window opens: choose this file.\n\nYou can also open it and look inside like any zip file.\nKeep it the way you keep your documents: it holds things about you and your clients.\n`,
};

export function ultimaCopia(raiz) {
  try {
    return JSON.parse(leerTexto(NOTA(raiz)));
  } catch {
    return null;
  }
}

/**
 * Hace la copia y la revisa. Devuelve { ruta, archivos, bytes, fuera, sueltos, claves, enLaNube }.
 * `en`: otra carpeta (una USB). `sola`: la que se hace cada semana; de esas se guardan las últimas cuatro.
 */
export function hacerCopia(raiz, { en = '', sola = false, ahora = new Date() } = {}) {
  const { archivos, fuera, bytes, sueltos: afuera } = loSuyo(raiz);
  const claves = archivos.filter((x) => nombreDeClaves(x.nombre)).map((x) => path.posix.basename(x.nombre));
  if (!archivos.length) throw new Error(di('todavía no hay nada que copiar', "there's nothing to back up yet"));
  if (archivos.length > 65_000)
    throw new Error(
      di(
        'son más de 65.000 archivos: hay una carpeta de un programa entre lo tuyo. Pásala a otra parte y repite',
        "that's more than 65,000 files: there's a program's folder mixed in with your things. Move it somewhere else and try again",
      ),
    );
  const ingles = orden(raiz) === 'en';
  if (en && !fs.existsSync(en)) throw new Error(di(`no encontré la carpeta ${en}`, `I couldn't find the folder ${en}`));
  const carpeta = en || path.join(documentos(), ingles ? 'Atajo backups' : 'Copias de Atajo');
  fs.mkdirSync(carpeta, { recursive: true });
  const { nombre } = trato(raiz);
  const limpio = nombre
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  const base = `Atajo${limpio ? (ingles ? ` - ${limpio}` : ` de ${limpio}`) : ''} ${fechaHoy(ahora)}`;
  let ruta = path.join(carpeta, `${base}.zip`);
  for (let n = 2; fs.existsSync(ruta); n++) ruta = path.join(carpeta, `${base} (${n}).zip`);
  const aMedias = `${ruta}.a-medias`;
  fs.rmSync(aMedias, { force: true });
  escribirZip(aMedias, [
    {
      nombre: ingles ? 'README.txt' : 'LEEME.txt',
      datos: `\uFEFF${LEEME[ingles ? 'en' : 'es'](nombre, fechaHoy(ahora))}`,
    },
    ...archivos,
  ]);
  // Se abre como la abriría otro computador y se compara con lo que hay
  const z = abrirZip(aMedias);
  const prueba = path.join(raiz, '.atajo', 'probando-copia');
  try {
    if (z.nombres.length !== archivos.length + 1) throw new Error(di('faltan archivos', 'files are missing'));
    fs.rmSync(prueba, { recursive: true, force: true });
    fs.mkdirSync(prueba, { recursive: true });
    z.nombres.forEach(({ nombre: n }, k) => {
      const t = path.join(prueba, String(k));
      z.sacar(n, t);
      fs.rmSync(t);
    });
  } catch (e) {
    z.cerrar();
    fs.rmSync(aMedias, { force: true });
    throw new Error(
      di(
        `la copia no quedó bien (${e.message}): no la guardé. Repite, y si sigue igual, revisa el espacio del disco`,
        `the backup didn't come out right (${e.message}), so I didn't keep it. Try again, and if it happens again, check the disk space`,
      ),
    );
  } finally {
    z.cerrar();
    fs.rmSync(prueba, { recursive: true, force: true });
  }
  fs.renameSync(aMedias, ruta);

  const antes = ultimaCopia(raiz);
  let solas = antes?.solas ?? [];
  if (sola) {
    solas = [...solas.filter((r) => fs.existsSync(r)), ruta];
    for (const vieja of solas.splice(0, Math.max(0, solas.length - 4))) fs.rmSync(vieja, { force: true }); // solo las que hizo este mismo programa
  }
  fs.mkdirSync(path.dirname(NOTA(raiz)), { recursive: true });
  fs.writeFileSync(
    NOTA(raiz),
    `${JSON.stringify({ cuando: ahora.toISOString(), ruta, archivos: archivos.length, bytes, claves, solas }, null, 2)}\n`,
  );
  return {
    ruta,
    archivos: archivos.length,
    bytes,
    fuera,
    sueltos: afuera,
    claves,
    enLaNube:
      /[\\/](?:OneDrive[^\\/]*|Dropbox|Google Drive|Mi unidad|My Drive|iCloud\w*|Mobile Documents)[\\/]/i
        .exec(ruta)?.[0]
        .replace(/[\\/]/g, '')
        .replace(/ - .*/, '')
        .replace(/Mi unidad|My Drive/, 'Google Drive')
        .replace(/iCloud\w*|Mobile Documents/, 'iCloud') ?? '',
  };
}

/** Abre una copia: un zip, o una carpeta donde se copiaron las tres a mano. Devuelve [{ rel, crc, tamano, cuando, sacar }], sin nombres mañosos. */
function abrirFuente(fuente) {
  if (fs.statSync(fuente).isDirectory()) {
    return {
      cerrar() {},
      cosas: andar(fuente).map((n) => {
        const ruta = path.join(fuente, n);
        const s = fs.statSync(ruta);
        return {
          nombre: n,
          tamano: s.size,
          cuando: s.mtime,
          crc: () => crc32(fs.readFileSync(ruta)),
          sacar: (a) => {
            fs.copyFileSync(ruta, a, fs.constants.COPYFILE_EXCL);
            fs.utimesSync(a, s.atime, s.mtime);
          },
        };
      }),
    };
  }
  const z = abrirZip(fuente, { tope: 1024 * 1024 * 1024 });
  return {
    cerrar: z.cerrar,
    cosas: z.nombres
      .filter((x) => !x.nombre.endsWith('/'))
      .map((x) => ({ ...x, crc: () => x.crc, sacar: (a) => z.sacar(x.nombre, a) })),
  };
}

const PRIMERO = new Set([...PUERTAS, ...Object.keys(EN_LA_RAIZ_ANTES), 'mensajes', 'contactos.md', 'ajustes.json']);
const maliciosa = (n) =>
  /[\u0000-\u001f<>"|?*:]/.test(n) ||
  n.startsWith('/') ||
  n.split('/').some((p) => !p || p === '.' || p === '..' || /[. ]$/.test(p) || RESERVADO.test(p));

// Lo que empieza por punto son ajustes (.git, .vscode, .claude): con solo abrir el proyecto pueden correr algo. Un CLAUDE.md le da órdenes a Claude.
const CON_ORDENES = /(?:^|\/)(?:\.(?!gitkeep$|keep$)[^/]+|(?:claude(?:\.local)?|agents|gemini)\.md)(?:\/|$)/i;
const CORREN =
  /\.(?:exe|com|scr|pif|bat|cmd|ps1|psm1|vb[es]|jse?|mjs|cjs|ws[fh]|hta|ms[ip]|lnk|url|reg|jar|scf|appref-ms|iso|img|dmg|pkg|command|app|sh|desktop|py|(?:doc|dot|xls|xlt|ppt|pot)m|xlam)$/i;
/** ¿Este archivo de la copia puede correr algo aquí? */
export const corre = (nombre) => nombre.startsWith('scripts/') || CON_ORDENES.test(nombre) || CORREN.test(nombre);

/** A qué ruta de aquí va cada archivo de la copia, o null si no es de la persona. La copia puede venir en otro idioma, o de antes de la 1.0. */
function destinoDe(raiz, notas, nombre) {
  if (nombreEsSecreto(nombre)) return null;
  if (nombre.startsWith(`${DE_CLAUDE}/`))
    return notas && /\.md$/i.test(nombre) ? path.join(notas, ...nombre.slice(DE_CLAUDE.length + 1).split('/')) : null;
  if (PROPIAS.test(nombre) || nombre === DE_ESTE_PC) return path.join(raiz, ...nombre.split('/'));
  const [caja, ...resto] = nombre.split('/');
  // Dentro de mis-cosas/ también cabe lo que hizo ella por su cuenta: una carpeta de recetas, una nota suelta
  const suya = /^(?:mis-cosas|my-stuff)$/.test(caja) && !/^(?:LEEME|README)\.txt$/.test(resto.join('/'));
  return suya || PRIMERO.has(porDentro(nombre).split('/')[0])
    ? path.join(raiz, ...conNombresDeAqui(raiz, nombre).split('/'))
    : null;
}

/** Dónde guarda Claude Code lo que anota solo en esta carpeta. En un computador nuevo todavía no existe: es donde lo va a buscar. */
export const notasDe = (raiz) =>
  carpetaDeClaude(raiz) ||
  path.join(
    process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'),
    'projects',
    path.resolve(raiz).replace(/[^a-zA-Z0-9]/g, '-'),
    'memory',
  );
/** La ruta de aquí para un archivo que viene de afuera, o null si no es de la persona o trae un nombre mañoso. `notas`: notasDe(raiz). */
export const aDonde = (raiz, notas, nombre) => (maliciosa(nombre) ? null : destinoDe(raiz, notas, nombre));

/** El pedazo de ruta que va antes de lo suyo, si comprimió la carpeta entera: 'atajo/'. */
function antesDe(nombres) {
  for (const marca of ['mis-cosas/', 'my-stuff/', 'perfil/']) {
    const n = nombres
      .map((x) => ({ x, i: x.startsWith(marca) ? 0 : x.indexOf(`/${marca}`) + 1 }))
      .filter(({ x, i }) => (i || x.startsWith(marca)) && !/(?:^|\/)plantillas\/|(?:^|\/)idiomas\//.test(x))
      .sort((a, b) => a.i - b.i)[0];
    if (n) return n.x.slice(0, n.i);
  }
  return null;
}

const renglones = (t) =>
  t
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^(?:actualizado|updated):/.test(l));
/** ¿Sigue sin llenar? La marca sola no basta: quien llena el archivo a mano la deja puesta. Que no haya nada que no venga en las plantillas. */
export function sinLlenar(raiz, texto) {
  if (!texto.includes(MARCA_PLANTILLA)) return false;
  const deFabrica = new Set(
    ['plantillas/datos', 'idiomas/en/datos'].flatMap((d) =>
      andar(path.join(raiz, d))
        .filter((x) => x.endsWith('.md'))
        .flatMap((x) => renglones(leerTexto(path.join(raiz, d, x)))),
    ),
  );
  return renglones(texto).every((l) => deFabrica.has(l));
}
export const esPlantilla = (raiz, ruta) => {
  if (!/\.(?:md|json|txt)$/i.test(ruta)) return false;
  const t = leerTexto(ruta).trim();
  if (sinLlenar(raiz, t)) return true;
  const rel = rutas(path.relative(raiz, ruta));
  return [`plantillas/datos/${rel}`, `idiomas/en/datos/${rel}`].some((m) => {
    try {
      return leerTexto(path.join(raiz, m)).trim() === t;
    } catch {
      return false;
    }
  });
};

/**
 * Trae lo de una copia. Con `gana` vacío solo mira y, si hay archivos distintos en los dos lados, no toca nada.
 * gana: 'copia' (vale lo que viene) o 'aqui' (vale lo que hay). conProgramas: también lo que puede correr algo aquí, porque la copia es suya.
 * Devuelve { nuevos, iguales, distintos, fuera, corren, hecho }: corren es lo que no entró por eso.
 */
export function traerCopia(raiz, fuente, { gana = '', ver = false, conProgramas = false } = {}) {
  const f = abrirFuente(fuente);
  try {
    const prefijo = antesDe(f.cosas.map((x) => x.nombre));
    if (prefijo === null)
      throw new Error(
        di(
          'eso no es una copia de Atajo: adentro no está la carpeta mis-cosas',
          "that isn't an Atajo backup: there's no my-stuff folder inside",
        ),
      );
    const notas = notasDe(raiz);
    const r = { nuevos: [], iguales: 0, distintos: [], fuera: [], corren: [], hecho: false };
    const [escribir, choques] = [[], []];
    for (const x of f.cosas) {
      if (!x.nombre.startsWith(prefijo)) continue;
      const nombre = x.nombre.slice(prefijo.length);
      if (/^(?:LEEME|README)\.txt$/.test(nombre) || NO_VAN.test(path.posix.basename(nombre))) continue;
      const a = aDonde(raiz, notas, nombre);
      if (!a) {
        if (maliciosa(nombre) || nombreEsSecreto(nombre)) r.fuera.push(nombre);
        continue;
      }
      const cosa = { a, rel: a.startsWith(raiz) ? rutas(path.relative(raiz, a)) : nombre, x };
      if (!conProgramas && corre(nombre)) {
        if (!fs.existsSync(a) || fs.statSync(a).size !== x.tamano || crc32(fs.readFileSync(a)) !== x.crc())
          r.corren.push(cosa.rel);
        continue;
      }
      if (!fs.existsSync(a)) {
        escribir.push(cosa);
        r.nuevos.push(cosa.rel);
        continue;
      }
      if (fs.statSync(a).size === x.tamano && crc32(fs.readFileSync(a)) === x.crc()) {
        r.iguales++;
        continue;
      }
      if (esPlantilla(raiz, a)) {
        escribir.push(cosa);
        r.nuevos.push(cosa.rel);
        continue;
      }
      choques.push(cosa);
    }
    // Un archivo de la copia que quedó sin llenar no le quita el puesto a nada
    const prueba = path.join(raiz, '.atajo', 'trayendo');
    fs.rmSync(prueba, { recursive: true, force: true });
    fs.mkdirSync(prueba, { recursive: true });
    for (const c of choques) {
      const t = path.join(prueba, 'uno');
      if (c.x.tamano < 200_000 && /\.(?:md|json|txt)$/i.test(c.a)) {
        c.x.sacar(t);
        const vacia =
          sinLlenar(raiz, leerTexto(t)) ||
          leerTexto(t).replace(/\r\n/g, '\n').trim() === leerTexto(c.a).replace(/\r\n/g, '\n').trim();
        fs.rmSync(t);
        if (vacia) {
          r.iguales++;
          continue;
        }
      }
      r.distintos.push({ rel: c.rel, copia: c.x.cuando, aqui: fs.statSync(c.a).mtime });
      if (gana === 'copia') escribir.push(c);
    }
    if (ver || (r.distintos.length && !gana)) return r;

    const aparte = path.join(raiz, '.atajo', 'de-antes', `${fechaHoy()}-${String(Date.now()).slice(-6)}`);
    escribir.forEach(({ x }, k) => x.sacar(path.join(prueba, String(k)))); // primero todo completo: si uno viene dañado, aquí no cambia nada
    deAUno(raiz, () =>
      escribir.forEach(({ a, rel }, k) => {
        const t = path.join(prueba, String(k));
        if (fs.existsSync(a)) {
          const v = path.join(aparte, ...rel.split('/'));
          fs.mkdirSync(path.dirname(v), { recursive: true });
          fs.copyFileSync(a, v);
        }
        fs.mkdirSync(path.dirname(a), { recursive: true });
        try {
          fs.renameSync(t, a);
        } catch {
          fs.copyFileSync(t, a);
        }
      }),
    );
    r.hecho = true;
    r.aparte = fs.existsSync(aparte) ? rutas(path.relative(raiz, aparte)) : '';
    return r;
  } finally {
    f.cerrar();
    fs.rmSync(path.join(raiz, '.atajo', 'trayendo'), { recursive: true, force: true });
  }
}

const SEMANA = 7 * 86_400_000;
/** ¿Ya toca la de cada semana? Solo si la pidió. */
export function yaToca(raiz, ahora = Date.now()) {
  const antes = ultimaCopia(raiz);
  return leerKit(raiz).copia === 'semanal' && !(antes && ahora - Date.parse(antes.cuando) < SEMANA);
}

/** La de cada semana, aparte y sin hacer esperar a nadie: se llama al abrir. */
export const copiarSiToca = async (raiz) =>
  yaToca(raiz) &&
  !process.env.ATAJO_ABRIR_SIMULAR &&
  lanzar(process.execPath, [path.join(KIT, 'scripts', 'copia.mjs'), '--si-toca', '--raiz', raiz], {
    cwd: raiz,
    windowsHide: true,
  });

/** Que se haga sola cada semana, o no. El no también se guarda: el tablero la ofrece una sola vez. */
export const cadaSemana = (raiz, si) => cambiarAjustes(raiz, (a) => ({ ...a, copia: si ? 'semanal' : 'manual' }));
