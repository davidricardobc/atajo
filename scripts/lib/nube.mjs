// Atajo en la nube: lo de la persona vive también en SU repositorio privado de GitHub, y cada sesión de nube (claude.ai/code) arranca con eso.
//
// - El repositorio tiene dos ramas. `main` es Atajo, tal como está en su computador y en su idioma. `memoria` es lo de ella: mis-cosas, la
//   bandeja, las entregas y lo que creó con mi-. Van aparte para que una versión nueva no choque con sus notas.
// - De su computador no sube nada hasta que ella lo firme («firmo»), y solo a un repositorio que GitHub diga que es privado. Eso se revisa
//   cada vez, no una: si un día lo vuelve público, no sube más.
// - Las claves no suben: ni los archivos de claves, ni los que por su nombre o por lo que traen adentro parecen guardar una. Se dice cuáles.
// - Si algo cambió en los dos lados, se juntan las dos versiones; de un Word o un Excel quedan los dos. Nunca se sube encima a la fuerza, y lo
//   que se cambia o se borra aquí queda en .atajo/de-antes/. Si de pronto faltan muchos archivos en un lado, no los borra en el otro: pregunta.
// - Con lo suyo viaja su zona horaria. Esas máquinas van en UTC: a las 8 de la noche en Bogotá, allá ya es mañana.
// - Todo pasa por un git aparte, .atajo/nube.git. Así sus cosas nunca entran al repositorio de Atajo, que es el que apunta a la página pública.
//
// En la nube se trae al abrir y se guarda al terminar cada respuesta (alAbrir y alCerrar). En su computador, lo mismo, pero aparte: no la hace esperar.
// Para las pruebas, ATAJO_NUBE_DE_PRUEBA: una carpeta que hace de GitHub. `dueño/repo.git` es el repositorio y `dueño/repo.estado` dice si es privado.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { deWindows, enLaNube, lanzar } from './abrir.mjs';
import { esSuelto } from './bandeja.mjs';
import { deAUno, escribirEncima, fechaHoy, horaAhora, leerKit, leerTexto, ponerZona } from './comun.mjs';
import { aDonde, corre, esPlantilla, loSuyo, notasDe, sinLlenar } from './copia.mjs';
import { leerFirma, proponerFirma, quitarFirma, sinSuFirmoLaPrimera } from './firmas.mjs';
import { di, enLista, hablarComo } from './idiomas.mjs';
import { conNombresDeAqui, EN_LA_RAIZ, EN_LA_RAIZ_ANTES, lugar, porDentro } from './lugares.mjs';
import { zonaDeAqui } from './paises.mjs';
import { enSuTrato } from './persona.mjs';
import { nombreDeClaves, nombreEsSecreto, pareceClave, pareceLlave } from './secretos.mjs';

const RAMA = 'memoria';
const [PUNTA, BASE, DEL_KIT] = [`refs/remoto/${RAMA}`, 'refs/atajo/base', 'refs/remoto/main'];
const FECHAS = '.atajo-fechas.json'; // git no guarda cuándo se escribió cada archivo, y Atajo lo usa para saber qué es lo último
const PESA_MUCHO = 50 * 1024 * 1024;
const VALE_REVISAR_MS = 30 * 60_000;
const aqui = (raiz, x) => path.join(raiz, '.atajo', x);
const leer = (ruta) => {
  try {
    return JSON.parse(leerTexto(ruta));
  } catch {
    return {};
  }
};

/** Cómo quedó la última vez: { cuando, trajo, subio, chocaron, corren, fuera, falla, main, reviso, zona, abrio }. */
export const nota = (raiz) => leer(aqui(raiz, 'nube.json'));
function apuntar(raiz, x) {
  const n = { ...nota(raiz), ...x };
  fs.mkdirSync(aqui(raiz, ''), { recursive: true });
  escribirEncima(aqui(raiz, 'nube.json'), `${JSON.stringify(n, null, 2)}\n`);
  return n;
}

// ---------- El git aparte ----------

function git(raiz, args, { entra, indice, arbol, callado = false, ms = 300_000 } = {}) {
  const env = { ...process.env, GIT_DIR: aqui(raiz, 'nube.git'), GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' };
  for (const k of Object.keys(env))
    if (
      /^GIT_(?:WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|COMMON_DIR|NAMESPACE|PREFIX)$/i.test(
        k,
      )
    )
      delete env[k];
  if (indice) env.GIT_INDEX_FILE = indice;
  if (arbol) env.GIT_WORK_TREE = arbol;
  if (callado) env.GCM_INTERACTIVE = 'never'; // nadie está mirando: que no salga la ventana de entrar a GitHub
  const r = spawnSync('git', args, {
    cwd: arbol ?? raiz,
    env,
    input: entra,
    timeout: ms,
    windowsHide: true,
    maxBuffer: 1024 * 1024 * 1024,
  });
  return {
    ok: r.status === 0,
    estado: r.status,
    sale: r.stdout ?? Buffer.alloc(0),
    dice: String(r.stdout ?? '').trim(),
    error: String(r.error?.message ?? r.stderr ?? '').trim(),
  };
}
const bien = (r) => {
  if (/ENOENT/.test(r.error))
    throw new Error(
      di(
        'en este computador falta git. Se baja de git-scm.com, se instala y se repite',
        'git is missing on this computer. Get it from git-scm.com, install it and try again',
      ),
    );
  if (!r.ok)
    throw new Error(di(`git no pudo: ${r.error.split('\n').at(-1)}`, `git couldn't: ${r.error.split('\n').at(-1)}`));
  return r;
};

function casa(raiz) {
  if (fs.existsSync(aqui(raiz, 'nube.git/HEAD'))) return;
  fs.mkdirSync(aqui(raiz, ''), { recursive: true });
  bien(git(raiz, ['init', '-q', '--bare']));
  for (const [k, v] of [
    ['core.longpaths', 'true'],
    ['core.autocrlf', 'false'],
    ['core.attributesfile', ''],
    ['gc.autodetach', 'false'],
  ])
    git(raiz, ['config', k, v]);
  if (enLaNube()) git(raiz, ['config', 'include.path', path.join(raiz, '.git', 'config')]); // la entrada a GitHub puede venir ahí
}

/** Lo que hay en esa versión: nombre → sha. Con `suyo`, los nombres salen en el idioma de aquí: si lo pasó a inglés, es lo mismo y no otra cosa. */
const leerArbol = (raiz, que, suyo = false) => {
  const r = git(raiz, ['ls-tree', '-r', '-z', que]);
  const como = (n) => (suyo && n !== FECHAS ? conNombresDeAqui(raiz, n) : n);
  return new Map(
    r.ok
      ? r.sale
          .toString('utf8')
          .split('\0')
          .filter(Boolean)
          .map((l) => {
            const k = l.indexOf('\t');
            return [como(l.slice(k + 1)), l.slice(0, k).split(' ')[2]];
          })
      : [],
  );
};
function conIndice(raiz, entradas, hacer) {
  const indice = aqui(raiz, `nube-indice-${process.pid}`);
  try {
    bien(git(raiz, ['read-tree', '--empty'], { indice }));
    bien(
      git(raiz, ['update-index', '-z', '--index-info'], {
        indice,
        entra: entradas.map(([n, sha]) => `100644 ${sha} 0\t${n}\0`).join(''),
      }),
    );
    return hacer(indice);
  } finally {
    fs.rmSync(indice, { force: true });
  }
}
const armarArbol = (raiz, hay) =>
  conIndice(raiz, [...hay], (indice) => bien(git(raiz, ['write-tree'], { indice })).dice);
const guardarTexto = (raiz, texto) => bien(git(raiz, ['hash-object', '-w', '--stdin'], { entra: texto })).dice;

// ---------- El repositorio de la persona ----------

/** «ana/mi-atajo», su dirección en GitHub o la de git → 'ana/mi-atajo'. '' si no es de GitHub. */
export function cualRepo(texto) {
  const m =
    /^(?:(?:https?:\/\/(?:[^@/\s]+@)?(?:www\.)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/]))?([A-Za-z0-9][\w-]*)\/([\w.-]+?)(?:\.git)?\/?$/.exec(
      String(texto ?? '')
        .trim()
        .replace(/[?#].*$/, ''),
    );
  return m && !/^\.+$/.test(m[2]) ? `${m[1]}/${m[2]}` : '';
}
const DE_PRUEBA = () => process.env.ATAJO_NUBE_DE_PRUEBA;
const direccion = (repo) => (DE_PRUEBA() ? path.join(DE_PRUEBA(), `${repo}.git`) : `https://github.com/${repo}.git`);

/** Con cuál trabaja: en la nube, el repositorio desde donde ella abrió la sesión; en su computador, el que firmó. null si ninguno. */
export function elSuyo(raiz) {
  if (!enLaNube()) {
    const f = leerFirma(raiz, 'nube');
    return f?.repo ? { repo: f.repo, url: direccion(f.repo) } : null;
  }
  const url = String(
    spawnSync('git', ['-C', raiz, 'remote', 'get-url', 'origin'], { encoding: 'utf8', timeout: 10_000 }).stdout ?? '',
  ).trim();
  const repo = /([^/\\:]+)[/\\]([^/\\]+?)(?:\.git)?[/\\]?$/.exec(url); // allá la dirección puede ser la de un intermediario: vale el final
  return repo ? { repo: `${repo[1]}/${repo[2]}`, url } : null;
}

/** ¿Es privado? 'privado', 'publico', 'no-existe' (o esta cuenta no lo ve) o 'no-se'. Lo dice GitHub, no la persona ni Claude. */
export function comoEsta(raiz, { repo, url }) {
  if (DE_PRUEBA()) {
    try {
      return leerTexto(path.join(DE_PRUEBA(), `${repo}.estado`)).trim();
    } catch {
      return 'no-existe';
    }
  }
  const con = { encoding: 'utf8', timeout: 20_000, windowsHide: true };
  const gh = spawnSync('gh', ['api', `repos/${repo}`, '--jq', '.private'], {
    ...con,
    env: { ...process.env, GH_PROMPT_DISABLED: '1' },
  });
  if (gh.status === 0 && /^(?:true|false)\s*$/.test(gh.stdout)) return /^true/.test(gh.stdout) ? 'privado' : 'publico';
  // Sin gh: lo que ve en su página alguien que no ha entrado. Si no la ve, falta saber si existe: con la cuenta de ella, git sí
  const web = spawnSync(
    process.platform === 'win32' ? deWindows('curl.exe') : 'curl',
    ['-sIL', '-m', '15', '-w', '\n%{http_code}', `https://github.com/${repo}`],
    con,
  );
  const codigo = String(web.stdout ?? '')
    .trim()
    .split('\n')
    .at(-1);
  if (codigo === '200') return 'publico';
  if (codigo !== '404') return 'no-se';
  casa(raiz);
  return git(raiz, ['ls-remote', '-q', url, 'HEAD']).ok ? 'privado' : 'no-existe';
}
const PORQUE = (repo) => ({
  publico: di(
    `github.com/${repo} es público: lo suyo lo vería cualquiera. No sube nada hasta que sea privado (en GitHub: Settings, General, Change visibility)`,
    `github.com/${repo} is public: anyone could see their things. Nothing goes up until it's private (on GitHub: Settings, General, Change visibility)`,
  ),
  'no-existe': di(
    `GitHub no encuentra ${repo}, o la cuenta de este computador no lo ve. Si falta crearlo: \`gh repo create ${repo} --private\`, vacío. Si ya existe, que entre a GitHub en este computador: \`gh auth login\``,
    `GitHub can't find ${repo}, or the account on this computer can't see it. If it needs creating: \`gh repo create ${repo} --private\`, empty. If it already exists, have them sign in to GitHub on this computer: \`gh auth login\``,
  ),
  'no-se': di(
    `no pude comprobar con GitHub que ${repo} sea privado, y sin eso no sube nada. Se intenta otra vez la próxima`,
    `I couldn't check with GitHub that ${repo} is private, and nothing goes up without that. It will be tried again next time`,
  ),
});
/** Se sigue solo si es privado. En una corrida seguida vale lo que dijo GitHub hace menos de media hora. */
function queSeaPrivado(raiz, va, ahora) {
  const n = nota(raiz);
  if (n.reviso?.repo === va.repo && Math.abs(ahora - n.reviso.cuando) < VALE_REVISAR_MS) return;
  const estado = comoEsta(raiz, va);
  if (estado !== 'privado') {
    apuntar(raiz, { reviso: null });
    throw Object.assign(new Error(PORQUE(va.repo)[estado] ?? PORQUE(va.repo)['no-se']), { estado });
  }
  apuntar(raiz, { reviso: { repo: va.repo, cuando: ahora.getTime() } });
}

// ---------- Qué sube ----------

const DE_TEXTO = /\.(?:md|txt|csv|tsv|json|html?|ya?ml|ini|log)$/i;
/** Lo que Atajo mismo escribe puede decir «la clave es…» en una frase. Ahí solo se busca la llave de un servicio, que no se confunde con nada. */
const LO_ESCRIBE_ATAJO = /^(?:bitacora|perfil|decisiones|entrevistas|revisiones)\//;
function guardaClaves({ nombre, ruta }, pesa) {
  if (nombreDeClaves(nombre)) return true;
  if (!DE_TEXTO.test(nombre) || pesa > 2_000_000) return false;
  const texto = leerTexto(ruta);
  return LO_ESCRIBE_ATAJO.test(porDentro(nombre)) ? pareceLlave(texto) : texto.split(/\r?\n/).some(pareceClave);
}
const VISTO = (raiz) => aqui(raiz, 'nube-visto.json'); // nombre → [bytes, cuándo cambió, sha]: lo que no ha cambiado no se vuelve a leer
/** Lo de ella que puede subir, y lo que no: { van: [{ nombre, ruta, s, sha }], fuera: [{ nombre, porque }], bytes }. */
export function loQueSube(raiz) {
  const [visto, notas] = [leer(VISTO(raiz)), notasDe(raiz)];
  const { archivos, fuera } = loSuyo(raiz);
  const r = { van: [], fuera: [...fuera], bytes: 0 };
  for (const x of archivos) {
    const [nombre, s] = [x.nombre.normalize('NFC'), fs.statSync(x.ruta)];
    if (/^(?:mis-cosas|my-stuff)\/(?:LEEME|README)\.txt$/.test(nombre)) continue; // el de Atajo: allá ya hay uno
    const v = visto[nombre];
    const sha = v?.[0] === s.size && v[1] === s.mtimeMs ? v[2] : '';
    const porque = !aDonde(raiz, notas, nombre)
      ? di('su nombre no sirve en otros computadores', "its name doesn't work on other computers")
      : s.size > PESA_MUCHO
        ? di('pesa más de 50 MB', "it's over 50 MB")
        : !sha && guardaClaves(x, s.size)
          ? di('parece guardar una clave', 'it seems to hold a password or a key')
          : '';
    if (porque) r.fuera.push({ nombre, porque });
    else {
      r.van.push({ nombre, ruta: x.ruta, s, sha });
      r.bytes += s.size;
    }
  }
  return r;
}

const losShas = (raiz, rutas) =>
  rutas.length
    ? bien(
        git(raiz, ['hash-object', '-w', '--no-filters', '--stdin-paths'], { entra: `${rutas.join('\n')}\n` }),
      ).dice.split('\n')
    : [];
/** Guarda en el git aparte lo que cambió desde la última vez: { hay: nombre → sha, escrito: nombre → segundos, ocupados: [nombre] }. */
function apuntarArchivos(raiz, van) {
  const r = { hay: new Map(), escrito: {}, ocupados: [] };
  const faltan = van.filter((x) => {
    r.escrito[x.nombre] = Math.round(x.s.mtimeMs / 1000);
    if (x.sha) return false;
    try {
      fs.closeSync(fs.openSync(x.ruta, 'r'));
      return true;
    } catch {
      r.ocupados.push(x.nombre);
      return false;
    }
  });
  losShas(
    raiz,
    faltan.map((x) => x.ruta),
  ).forEach((sha, k) => {
    faltan[k].sha = sha;
  });
  const visto = van.filter((x) => x.sha);
  for (const x of visto) r.hay.set(x.nombre, x.sha);
  escribirEncima(
    VISTO(raiz),
    JSON.stringify(Object.fromEntries(visto.map((x) => [x.nombre, [x.s.size, x.s.mtimeMs, x.sha]]))),
  );
  return r;
}

// ---------- Juntar los dos lados ----------

const otraVersion = (nombre, hay) => {
  const { dir, name, ext } = path.posix.parse(nombre);
  for (let n = 1; ; n++) {
    const x = path.posix.join(
      dir,
      `${name} (${di('la otra versión', 'the other version')}${n > 1 ? ` ${n}` : ''})${ext}`,
    );
    if (!hay(x)) return x;
  }
};
/** Las dos versiones de un texto en una, renglón por renglón. '' si no es texto, o si es una tabla y los dos lados cambiaron la misma fila: repetida, la suma mentiría. */
function juntarTexto(raiz, base, uno, otro, esTabla) {
  const d = fs.mkdtempSync(aqui(raiz, 'nube-junta-'));
  try {
    const rutas = [uno, base, otro].map((sha, k) => {
      const crudo = sha ? bien(git(raiz, ['cat-file', 'blob', sha])).sale : Buffer.alloc(0);
      const texto = crudo.toString('utf8');
      if (!Buffer.from(texto, 'utf8').equals(crudo)) return ''; // no viene en UTF-8: juntarlo lo dañaría
      fs.writeFileSync(path.join(d, String(k)), texto.replace(/\r\n/g, '\n'));
      return path.join(d, String(k));
    });
    if (rutas.includes('')) return '';
    const r = git(raiz, ['merge-file', '-p', '-q', ...(esTabla ? [] : ['--union']), ...rutas]);
    return r.estado === null || r.estado > (esTabla ? 0 : 127) ? '' : guardarTexto(raiz, r.sale);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
}

// De estos Atajo escribe el archivo entero cada vez: dos versiones juntas no dirían nada. Vale la más nueva
const DE_UNA_PIEZA = /^(?:bitacora\/ahora\.md|conocimiento\/ind(?:ice|ex)\.md)$/;
/**
 * Tres versiones de lo suyo: la última que fue igual en los dos lados (b), la de aquí (l) y la de allá (r). Lo que cambió en un solo lado
 * vale. Lo que cambió en los dos se junta. `gana` ('aqui' o 'nube') es lo que ella dijo cuando solo ella lo sabe: la primera vez que se
 * encuentran los dos lados, o si en uno faltan muchos archivos. Lo de `quietos` está aquí pero hoy no sube (le escribió una clave, o lo tiene
 * abierto otro programa): ni se borra allá ni se cambia aquí. Devuelve { final, traer: [{ nombre, sha }], chocaron, distintos, seVan }.
 */
function juntar(raiz, b, l, r, { gana, masNuevo, quietos }) {
  const [final, traer, chocaron, distintos] = [new Map(), [], [], []];
  for (const n of new Set([...l.keys(), ...r.keys()])) {
    const [va, vb, vc] = [l.get(n), b.get(n), r.get(n)];
    const este = () => {
      if (va) final.set(n, va);
    };
    const nube = () => {
      if (vc) final.set(n, vc);
      if (vc !== va) traer.push({ nombre: n, sha: vc });
    };
    if (quietos.has(n)) {
      if (vc) final.set(n, vc);
    } else if (va === vc) este();
    else if (va && vc && vb !== va && vb !== vc && DE_UNA_PIEZA.test(porDentro(n))) {
      if (masNuevo(n) === 'nube') nube();
      else este();
    } else if (!b.size && va && vc) {
      distintos.push(n);
      if (gana === 'nube') nube();
      else este();
    } else if (gana && vb && (!va || !vc)) {
      if (gana === 'nube') nube();
      else este();
    } else if (vc === vb) este();
    else if (va === vb || !va) nube();
    else if (!vc) este();
    else {
      const junto = /\.(?:md|txt|csv|tsv)$/i.test(n) ? juntarTexto(raiz, vb, va, vc, /\.[ct]sv$/i.test(n)) : '';
      if (junto) {
        final.set(n, junto);
        if (junto !== va) traer.push({ nombre: n, sha: junto });
        if (junto !== va && junto !== vc) chocaron.push(n);
        continue;
      }
      const otra = otraVersion(n, (x) => l.has(x) || r.has(x) || final.has(x));
      final.set(n, va);
      final.set(otra, vc);
      traer.push({ nombre: otra, sha: vc });
      chocaron.push(otra);
    }
  }
  // La nube distingue mayúsculas y Windows y Mac no: «Rosa.md» y «rosa.md» aquí serían el mismo archivo, y uno taparía al otro
  if (process.platform !== 'linux') {
    const hay = new Set([...final.keys()].filter((n) => l.has(n)).map((n) => n.toLowerCase()));
    for (const x of traer.filter((y) => y.sha && !l.has(y.nombre))) {
      const n = x.nombre;
      if (!hay.has(n.toLowerCase())) {
        hay.add(n.toLowerCase());
        continue;
      }
      x.nombre = otraVersion(n, (y) => hay.has(y.toLowerCase()) || final.has(y));
      final.delete(n);
      final.set(x.nombre, x.sha);
      hay.add(x.nombre.toLowerCase());
      chocaron.push(x.nombre);
    }
  }
  return { final, traer, chocaron, distintos, seVan: [...b.keys()].filter((n) => !final.has(n)) };
}

/** Pone aquí lo que cambió allá. Lo que había queda en .atajo/de-antes/. Devuelve lo que puso y lo que no: { puestos, corren, ocupados, raros }. */
function bajar(raiz, traer, escrito, { conProgramas, comoEstaba }) {
  const r = { puestos: [], corren: [], ocupados: [], raros: [] };
  const llega = aqui(raiz, `nube-llega-${process.pid}`);
  const aparte = aqui(raiz, `de-antes/${fechaHoy()}-${String(Date.now()).slice(-6)}`);
  const notas = notasDe(raiz);
  const van = traer
    .map((x) => ({ ...x, a: aDonde(raiz, notas, x.nombre) }))
    .filter((x) => {
      if (!x.a || nombreEsSecreto(x.nombre)) {
        r.raros.push(x.nombre);
        return false;
      }
      if (x.sha && !conProgramas && !enLaNube() && corre(x.nombre)) {
        r.corren.push(x.nombre);
        return false;
      }
      return true;
    })
    .sort((x, y) => Boolean(x.sha) - Boolean(y.sha)); // primero lo que se quita: pasar de «Rosa.md» a «rosa.md» es quitar una y poner otra
  if (!van.length) return r;
  fs.rmSync(llega, { recursive: true, force: true });
  fs.mkdirSync(llega, { recursive: true });
  try {
    const nuevos = van.filter((x) => x.sha);
    // Bajan todos juntos, cada uno con un número por nombre: el de verdad se le pone después, ya revisado
    if (nuevos.length)
      conIndice(
        raiz,
        nuevos.map((x, k) => [String(k), x.sha]),
        (indice) => bien(git(raiz, ['checkout-index', '-a', '-f', '-q'], { indice, arbol: llega })),
      );
    deAUno(raiz, () =>
      van.forEach((x) => {
        try {
          const [antes, hoy] = [comoEstaba.get(x.nombre), fs.statSync(x.a, { throwIfNoEntry: false })];
          if (hoy ? hoy.size !== antes?.size || hoy.mtimeMs !== antes.mtimeMs : antes) {
            r.ocupados.push(x.nombre);
            return;
          } // cambió mientras tanto: la próxima vez
          if (hoy) {
            const v = path.join(aparte, ...x.nombre.split('/'));
            fs.mkdirSync(path.dirname(v), { recursive: true });
            fs.copyFileSync(x.a, v);
          }
          if (!x.sha) fs.rmSync(x.a, { force: true });
          else {
            const t = path.join(llega, String(nuevos.indexOf(x)));
            fs.mkdirSync(path.dirname(x.a), { recursive: true });
            try {
              fs.renameSync(t, x.a);
            } catch {
              fs.copyFileSync(t, x.a);
            }
            if (escrito[x.nombre]) fs.utimesSync(x.a, escrito[x.nombre], escrito[x.nombre]);
          }
          r.puestos.push(x.nombre);
        } catch {
          r.ocupados.push(x.nombre);
        } // lo tiene abierto en otro programa: la próxima vez
      }),
    );
  } finally {
    fs.rmSync(llega, { recursive: true, force: true });
  }
  return r;
}

const NO_ENTRA =
  /could not read (?:username|password)|authentication failed|terminal prompts disabled|\b(?:401|403)\b|permission (?:to .* )?denied|access rights/i;
const noPudo = (error) =>
  new Error(
    NO_ENTRA.test(error)
      ? di(
          'GitHub no dejó entrar con la cuenta de este computador. Que entre con `gh auth login` y se repite',
          "GitHub didn't let this computer's account in. Have them sign in with `gh auth login` and try again",
        )
      : di(
          `no pude hablar con GitHub (${error.split('\n').at(-1).slice(0, 160)}). Lo suyo sigue completo donde está y se intenta otra vez`,
          `I couldn't reach GitHub (${error.split('\n').at(-1).slice(0, 160)}). Their things are all still where they were and it will be tried again`,
        ),
  );
const nuevoCommit = (raiz, arbol, padre, mensaje) =>
  bien(
    git(raiz, [
      '-c',
      'user.name=Atajo',
      '-c',
      'user.email=atajo@localhost',
      'commit-tree',
      arbol,
      ...(padre ? ['-p', padre] : []),
      '-m',
      mensaje,
    ]),
  ).dice;
/** Sube sin forzar. true si subió; false si alguien subió algo antes: se baja eso y se repite. */
function subir(raiz, va, commit, rama, callado) {
  const p = git(raiz, ['push', '-q', va.url, `${commit}:refs/heads/${rama}`], { callado });
  if (!p.ok && !/\[rejected\]|non-fast-forward|fetch first|cannot lock ref|remote ref updated since/i.test(p.error))
    throw noPudo(p.error);
  return p.ok;
}

/** Baja, junta y sube una vez. null si alguien subió algo en el intermedio. Con sinMirar no baja primero: si hacía falta, el push lo dice. */
function unaVuelta(raiz, va, { gana, conProgramas, callado, sinMirar }) {
  if (!sinMirar) {
    const t = git(raiz, ['fetch', '-q', '--no-tags', '--depth=1', va.url, `+refs/heads/${RAMA}:${PUNTA}`], { callado });
    if (!t.ok && !/couldn't find remote ref/i.test(t.error)) throw noPudo(t.error);
    if (!t.ok) git(raiz, ['update-ref', '-d', PUNTA]);
  }
  const punta = git(raiz, ['rev-parse', '-q', '--verify', PUNTA]).dice;
  const [b, alla] = [leerArbol(raiz, BASE, true), punta ? leerArbol(raiz, punta, true) : new Map()];
  const { zona: suZona = '', escrito: deAlla = {} } = alla.has(FECHAS)
    ? JSON.parse(git(raiz, ['cat-file', 'blob', alla.get(FECHAS)]).dice || '{}')
    : {};
  alla.delete(FECHAS);
  const { van, fuera } = loQueSube(raiz);
  const { hay: l, escrito, ocupados } = apuntarArchivos(raiz, van);
  const quietos = new Set([...ocupados, ...fuera.map((x) => x.nombre.normalize('NFC'))]);
  const r = new Map(alla);
  if (!b.size)
    for (const x of van) {
      // la primera vez que se encuentran: una plantilla sin llenar no compite con nada
      const suyo = r.get(x.nombre);
      if (!suyo || suyo === l.get(x.nombre) || !/\.(?:md|json|txt)$/i.test(x.nombre)) continue;
      if (esPlantilla(raiz, x.ruta)) l.delete(x.nombre);
      else if (sinLlenar(raiz, git(raiz, ['cat-file', 'blob', suyo]).dice)) r.set(x.nombre, l.get(x.nombre));
    }
  const j = juntar(raiz, b, l, r, {
    gana,
    quietos,
    masNuevo: (n) => ((deAlla[n] ?? 0) > (escrito[n] ?? 0) ? 'nube' : 'aqui'),
  });
  if (!gana && j.distintos.length) return { distintos: j.distintos };
  if (!gana && j.seVan.length > Math.max(10, b.size * 0.3))
    return {
      faltan: j.seVan.length,
      donde: j.seVan.filter((n) => !l.has(n)).length > j.seVan.length / 2 ? 'aqui' : 'nube',
    };
  const puso = j.traer.length
    ? bajar(raiz, j.traer, deAlla, { conProgramas, comoEstaba: new Map(van.map((x) => [x.nombre, x.s])) })
    : { puestos: [], corren: [], ocupados: [], raros: [] };
  const zona = enLaNube() ? suZona || nota(raiz).zona || '' : zonaDeAqui();
  const subio = [...new Set([...j.final.keys(), ...alla.keys()])].filter((n) => j.final.get(n) !== alla.get(n));
  if (subio.length || (zona && zona !== suZona)) {
    const cuando = (n) => (alla.get(n) === j.final.get(n) ? (deAlla[n] ?? escrito[n]) : (escrito[n] ?? deAlla[n]));
    const fechas = {
      zona,
      escrito: Object.fromEntries(
        [...j.final.keys()]
          .sort()
          .filter(cuando)
          .map((n) => [n, cuando(n)]),
      ),
    };
    const arbol = armarArbol(raiz, new Map([...j.final, [FECHAS, guardarTexto(raiz, JSON.stringify(fechas))]]));
    const commit = nuevoCommit(
      raiz,
      arbol,
      punta,
      `${fechaHoy()} ${horaAhora()} · ${enLaNube() ? di('desde la nube', 'from the cloud') : di('desde su computador', 'from their computer')}`,
    );
    if (!subir(raiz, va, commit, RAMA, callado)) return null;
    bien(git(raiz, ['update-ref', PUNTA, commit]));
  }
  // Lo que no se pudo poner aquí se compara otra vez la próxima, contra lo mismo de hoy
  const base = new Map(j.final);
  for (const n of [...puso.corren, ...puso.ocupados, ...puso.raros, ...quietos])
    if (b.has(n)) base.set(n, b.get(n));
    else base.delete(n);
  bien(git(raiz, ['update-ref', BASE, armarArbol(raiz, base)]));
  return {
    trajo: puso.puestos,
    corren: puso.corren,
    ocupados: puso.ocupados,
    chocaron: j.chocaron,
    subio,
    fuera,
    zona,
  };
}

// ---------- Atajo mismo, en la rama main ----------

const DEL_PUNTO =
  /^\.(?:gitignore|gitattributes|ignore|agents\/|claude\/(?:settings\.json$|(?:skills|agents|commands|rules)\/(?!mi-)))/;
// Ni las fotos de la página, ni sus skills y programas (van con lo de ella). Tampoco .github: correría las pruebas de Atajo en su cuenta.
const NO_HACE_FALTA =
  /^docs\/(?:img|sitio|en|index\.html)|^\.agents\/skills\/mi-|^(?:scripts|scripts\/pruebas|plantillas)\/mi-|(?:^|\/)(?:node_modules|__pycache__|\.DS_Store|Thumbs\.db)(?:\/|$)/i;
/** Los archivos de Atajo como están aquí, en su idioma: nada de ella ni de este computador. */
function losDeAtajo(raiz) {
  const suyos = new Set([...EN_LA_RAIZ, ...Object.keys(EN_LA_RAIZ_ANTES), 'CLAUDE.local.md']);
  const l = [];
  const andar = (rel) => {
    for (const e of fs.readdirSync(path.join(raiz, rel), { withFileTypes: true })) {
      const n = rel ? `${rel}/${e.name}` : e.name;
      if (
        e.isSymbolicLink() ||
        (!rel &&
          (suyos.has(e.name) ||
            (e.name.startsWith('.')
              ? !/^\.(?:gitignore|gitattributes|ignore|agents|claude)$/.test(e.name)
              : esSuelto(e.name))))
      )
        continue;
      if (e.isDirectory()) andar(n);
      else if (e.isFile() && !NO_HACE_FALTA.test(n) && !nombreEsSecreto(n) && (!n.startsWith('.') || DEL_PUNTO.test(n)))
        l.push(n);
    }
  };
  andar('');
  return l;
}
/** Qué hay en `main` del repositorio: '' (vacío o lo que pone GitHub al crearlo), 'atajo' (lo dejó este computador) u 'otra' (la lleva ella). */
function quienLlevaMain(raiz, va, callado) {
  const hay = git(raiz, ['ls-remote', va.url, 'refs/heads/main'], { callado });
  if (!hay.ok) throw noPudo(hay.error);
  const punta = /^[0-9a-f]{40,}/.exec(hay.dice)?.[0] ?? '';
  if (!punta || punta === nota(raiz).main) return { punta, de: punta ? 'atajo' : '' };
  bien(git(raiz, ['fetch', '-q', '--no-tags', '--depth=1', va.url, `+refs/heads/main:${DEL_KIT}`], { callado }));
  const nombres = [...leerArbol(raiz, punta).keys()];
  return {
    punta,
    de: nombres.every((x) => /^(?:README(?:\.md)?|LICENSE(?:\.\w+)?|\.gitignore)$/i.test(x)) ? '' : 'otra',
    esAtajo: nombres.includes('kit.json'),
  };
}
/** Deja en `main` este Atajo, para que las sesiones de allá arranquen con él. false si esa rama la lleva ella con git: no se toca. */
function subirAtajo(raiz, va, callado) {
  const { punta, de } = quienLlevaMain(raiz, va, callado);
  if (de === 'otra') return false;
  const nombres = losDeAtajo(raiz);
  const conCRLF = nombres.filter((n) => /\.(?:ps1|cmd)$/i.test(n)); // git los guarda con LF, como pide .gitattributes: si no, allá saldrían como cambiados
  const derechos = nombres.filter((n) => !conCRLF.includes(n));
  const hay = new Map(
    losShas(
      raiz,
      derechos.map((n) => path.join(raiz, n)),
    ).map((sha, k) => [derechos[k], sha]),
  );
  for (const n of conCRLF)
    hay.set(
      n,
      guardarTexto(
        raiz,
        Buffer.from(fs.readFileSync(path.join(raiz, n)).toString('latin1').replace(/\r\n/g, '\n'), 'latin1'),
      ),
    );
  const arbol = armarArbol(raiz, hay);
  if (punta && git(raiz, ['rev-parse', `${punta}^{tree}`]).dice === arbol) {
    apuntar(raiz, { main: punta });
    return true;
  }
  const commit = nuevoCommit(raiz, arbol, punta, `Atajo ${leerKit(raiz).version}`);
  if (!subir(raiz, va, commit, 'main', callado)) return false;
  apuntar(raiz, { main: commit });
  return true;
}

// ---------- Ponerse al día ----------

const vive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};
/** Uno a la vez en esta carpeta. Devuelve lo que devuelva `hacer`, o undefined si otro lo está haciendo y no se quiso esperar. */
function conTurno(raiz, hacer, esperaMs) {
  const turno = aqui(raiz, 'nube.turno');
  for (const hasta = Date.now() + esperaMs; ;) {
    try {
      fs.mkdirSync(aqui(raiz, ''), { recursive: true });
      fs.writeFileSync(turno, String(process.pid), { flag: 'wx' });
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    let quien = NaN;
    try {
      quien = Number(leerTexto(turno));
    } catch {
      /* lo acaba de soltar */
    }
    if (quien && !vive(quien)) {
      fs.rmSync(turno, { force: true });
      continue;
    } // a ese lo cerraron a la mitad
    if (Date.now() > hasta) return undefined;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
  }
  const soltar = () => fs.rmSync(turno, { force: true });
  process.once('exit', soltar);
  try {
    return hacer();
  } finally {
    soltar();
    process.off('exit', soltar);
  }
}

/**
 * Trae lo de allá, lo junta con lo de aquí y lo sube. Devuelve { trajo, subio, chocaron, corren, ocupados, fuera, atajo }, o lo que solo ella puede
 * decidir: { distintos } (primera vez, con cosas distintas en los dos lados) o { faltan, donde }. null si ya lo está haciendo otro.
 */
export function alDia(
  raiz,
  {
    gana = '',
    conProgramas = false,
    callado = false,
    sinMirar = false,
    conAtajo = !enLaNube(),
    esperaMs = callado ? 0 : 60_000,
  } = {},
  ahora = new Date(),
) {
  const va = elSuyo(raiz);
  if (!va)
    throw new Error(
      di(
        'Atajo todavía no está en la nube. Se propone con `node scripts/nube.mjs preparar dueño/repositorio` y lo firma ella',
        "Atajo isn't in the cloud yet. It's proposed with `node scripts/nube.mjs setup owner/repository` and they sign it",
      ),
    );
  const r = conTurno(
    raiz,
    () => {
      try {
        const no = enLaNube() ? '' : sinSuFirmoLaPrimera(raiz, 'nube', leerFirma(raiz, 'nube')); // allá, el sí es haber abierto la sesión desde su repositorio
        if (no) throw new Error(no);
        queSeaPrivado(raiz, va, ahora);
        casa(raiz);
        const atajo = conAtajo ? subirAtajo(raiz, va, callado) : undefined;
        let v = null;
        for (let k = 0; k < 4 && !v; k++)
          v = unaVuelta(raiz, va, { gana, conProgramas, callado, sinMirar: sinMirar && k === 0 });
        if (!v)
          throw noPudo(
            di('otra ventana subió algo al mismo tiempo', 'another window uploaded something at the same time'),
          );
        if (v.distintos || v.faltan) {
          apuntar(raiz, { falla: queFalta(v), decide: true });
          return v;
        }
        apuntar(raiz, {
          cuando: ahora.getTime(),
          trajo: v.trajo,
          subio: v.subio.length,
          chocaron: v.chocaron,
          corren: v.corren,
          fuera: v.fuera,
          zona: v.zona,
          falla: '',
          decide: false,
        });
        return { ...v, atajo };
      } catch (e) {
        apuntar(raiz, { falla: e.message, decide: false });
        throw e;
      }
    },
    esperaMs,
  );
  if (r === undefined && !callado)
    throw new Error(
      di(
        'ya se está poniendo al día en otra ventana: espera un momento y repite',
        "it's already being brought up to date in another window: wait a moment and try again",
      ),
    );
  return r ?? null;
}
const lista = (l) =>
  `${l.slice(0, 6).join(', ')}${l.length > 6 ? di(` y ${l.length - 6} más`, ` and ${l.length - 6} more`) : ''}`;
/** Lo que hay que preguntarle a ella, dicho para Claude. */
export const queFalta = ({ distintos, faltan, donde }) =>
  distintos
    ? di(
        `es la primera vez que se juntan los dos lados y ${distintos.length === 1 ? 'este archivo es distinto' : `estos ${distintos.length} archivos son distintos`}: ${lista(distintos)}. Pregúntale cuál vale: \`--gana aqui\` (los de este computador) o \`--gana nube\``,
        `this is the first time both sides meet and ${distintos.length === 1 ? 'this file is different' : `these ${distintos.length} files are different`}: ${lista(distintos)}. Ask them which one counts: \`--gana aqui\` (the ones here) or \`--gana nube\` (the cloud's)`,
      )
    : di(
        `${donde === 'aqui' ? 'aquí' : 'en la nube'} faltan ${faltan} archivos que la última vez estaban, y no se borró nada en el otro lado. Pregúntale si los borró ella: para traerlos de vuelta, \`--gana ${donde === 'aqui' ? 'nube' : 'aqui'}\`; para borrarlos también en el otro lado, \`--gana ${donde}\``,
        `${faltan} files that were there last time are missing ${donde === 'aqui' ? 'here' : 'in the cloud'}, and nothing was deleted on the other side. Ask them if they deleted them: to bring them back, \`--gana ${donde === 'aqui' ? 'nube' : 'aqui'}\`; to delete them on the other side too, \`--gana ${donde}\``,
      );

/** Lo mismo, aparte y sin que ella espere. En su computador: al terminar cada respuesta, y al abrir también Atajo mismo, por si se actualizó. */
export function alDiaAparte(raiz, { conAtajo = false } = {}) {
  return lanzar(
    process.execPath,
    [
      path.join(raiz, 'scripts', 'nube.mjs'),
      'al-dia',
      '--callado',
      ...(conAtajo ? ['--con-atajo'] : []),
      '--raiz',
      raiz,
    ],
    { cwd: raiz, windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: raiz } },
  );
}

// ---------- La firma ----------

const pesa = (b) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${Math.round(b / 1024 / 1024)} MB`);
/** Lo que ella firma. Dice todo: a dónde, qué sube, qué no, quién lo ve, cuándo y cómo se quita. */
export function bloqueDeLaNube(raiz, { repo, lleva }) {
  const { van, fuera, bytes } = loQueSube(raiz);
  const no = fuera.length
    ? lista(fuera.map((x) => `${x.nombre} (${x.porque})`))
    : di(
        'nada se queda por fuera hoy. Si aparece un archivo de claves, no sube',
        'nothing is left out today. If a file with passwords shows up, it stays here',
      );
  return enSuTrato(raiz, {
    es: `**Atajo también en la nube**

- **A dónde:** github.com/${repo}, tu repositorio. Hoy es privado: lo dijo GitHub.
- **Qué sube:** lo tuyo completo (${van.length} archivos, ${pesa(bytes)}): lo que Atajo sabe de ti, tus clientes, tus proyectos, tus mensajes y tus documentos.${lleva === 'otra' ? '' : ' Y Atajo mismo, para que arranque allá.'}
- **Qué no sube:** ${no}.
- **Quién lo ve:** tú, a quien le des entrada a ese repositorio, GitHub, y Claude cuando abras una sesión allá.
- **Cuándo:** ahora, y desde hoy al abrir Atajo y después de cada respuesta. Lo que hagas allá llega aquí igual.
- **Si deja de ser privado,** no sube más y te lo digo.
- **Se quita** con «deja de usar la nube». Lo que ya subió se borra en GitHub, borrando el repositorio.

Para que arranque, escribe «firmo».`,
    usted: `**Atajo también en la nube**

- **A dónde:** github.com/${repo}, su repositorio. Hoy es privado: lo dijo GitHub.
- **Qué sube:** lo suyo completo (${van.length} archivos, ${pesa(bytes)}): lo que Atajo sabe de usted, sus clientes, sus proyectos, sus mensajes y sus documentos.${lleva === 'otra' ? '' : ' Y Atajo mismo, para que arranque allá.'}
- **Qué no sube:** ${no}.
- **Quién lo ve:** usted, a quien le dé entrada a ese repositorio, GitHub, y Claude cuando abra una sesión allá.
- **Cuándo:** ahora, y desde hoy al abrir Atajo y después de cada respuesta. Lo que haga allá llega aquí igual.
- **Si deja de ser privado,** no sube más y se lo digo.
- **Se quita** con «deja de usar la nube». Lo que ya subió se borra en GitHub, borrando el repositorio.

Para que arranque, escriba «firmo».`,
    en: `**Atajo in the cloud too**

- **Where:** github.com/${repo}, your repository. It's private today: GitHub said so.
- **What goes up:** everything of yours (${van.length} files, ${pesa(bytes)}): what Atajo knows about you, your clients, your projects, your messages and your documents.${lleva === 'otra' ? '' : ' And Atajo itself, so it can start there.'}
- **What stays here:** ${no}.
- **Who can see it:** you, anyone you let into that repository, GitHub, and Claude when you open a session there.
- **When:** now, and from today when you open Atajo and after every answer. What you do there arrives here too.
- **If it stops being private,** nothing else goes up and I'll tell you.
- **To remove it,** say "stop using the cloud". What's already up there you delete on GitHub, by deleting the repository.

To start, type "I sign".`,
  });
}

/** Revisa que ese repositorio sirva y deja lista la firma. Devuelve el bloque que ella lee. */
export function preparar(raiz, texto, { sesion, ahora = new Date() } = {}) {
  if (enLaNube())
    throw new Error(
      di(
        'esto se prepara en su computador. Aquí ya se guarda solo en el repositorio desde donde abrió esta sesión, si es privado',
        "this is set up on their computer. Here it already saves by itself to the repository this session was opened from, if it's private",
      ),
    );
  const repo = cualRepo(texto);
  if (!repo)
    throw new Error(
      di(
        'dime cuál repositorio de GitHub: `node scripts/nube.mjs preparar dueño/repositorio`. Si no tiene uno, se crea vacío y privado: `gh repo create dueño/mi-atajo --private`',
        "tell me which GitHub repository: `node scripts/nube.mjs setup owner/repository`. If they don't have one, create it empty and private: `gh repo create owner/my-atajo --private`",
      ),
    );
  const va = { repo, url: direccion(repo) };
  const estado = comoEsta(raiz, va);
  if (estado !== 'privado') throw new Error(PORQUE(repo)[estado] ?? PORQUE(repo)['no-se']);
  if (leerFirma(raiz, 'nube')?.repo !== repo) olvidarLoDeAntes(raiz); // otro repositorio: se empieza de cero
  casa(raiz);
  const { de, esAtajo } = quienLlevaMain(raiz, va);
  if (de === 'otra' && !esAtajo)
    throw new Error(
      di(
        `${repo} ya tiene otras cosas en su rama main. Usa uno vacío, solo para Atajo`,
        `${repo} already has other things on its main branch. Use an empty one, just for Atajo`,
      ),
    );
  proponerFirma(raiz, 'nube', { repo }, { ...(sesion && { sesion }), ahora });
  return bloqueDeLaNube(raiz, { repo, lleva: de });
}
/** Escribió «firmo»: lo que sigue lo hace Claude, porque la primera subida se demora. */
export const alFirmar = (raiz, { repo }) => ({
  muestra: di(`Firmado. Subiendo a github.com/${repo}…`, `Signed. Uploading to github.com/${repo}…`),
  dice: di(
    `Firmó: Atajo también vive en su repositorio privado ${repo}. Corre ahora \`node scripts/nube.mjs al-dia\` (la primera vez puede tardar) y, cuando termine, dile cómo abrirlo: claude.ai/code o la app de Claude en el celular, escoger ${repo} y escribir. Los detalles están en \`guias/nube.md\`.`,
    `They signed: Atajo also lives in their private repository ${repo}. Run \`node scripts/nube.mjs sync\` now (the first time can take a while) and, when it's done, tell them how to open it: claude.ai/code or the Claude app on their phone, choose ${repo} and type. The details are in \`idiomas/en/guias/cloud.md\`.`,
  ),
});
function olvidarLoDeAntes(raiz) {
  for (const x of ['nube.git', 'nube.json', 'nube-visto.json'])
    fs.rmSync(aqui(raiz, x), { recursive: true, force: true });
}
/** Deja de usarla en este computador. Lo que está en GitHub lo borra ella allá: Atajo no borra repositorios. */
export function quitar(raiz) {
  const f = leerFirma(raiz, 'nube');
  quitarFirma(raiz, 'nube');
  olvidarLoDeAntes(raiz);
  return f?.repo ?? '';
}

// ---------- En una sesión de la nube ----------

/** Dónde abre ella un archivo suyo desde el celular: su página en GitHub, que ya lo tiene cuando termina la respuesta. */
export const enlaceDe = (repo, nombre) =>
  `https://github.com/${repo}/blob/${RAMA}/${nombre.normalize('NFC').split('/').map(encodeURIComponent).join('/')}`;
/** Al abrir allá: trae lo suyo, pone su hora y devuelve lo que Claude tiene que saber de estar ahí. Si no se pudo, eso va de primero. */
export function alAbrir(raiz, ahora = new Date()) {
  const va = elSuyo(raiz);
  let falla = va
    ? ''
    : di('esta carpeta no viene de un repositorio de GitHub', "this folder doesn't come from a GitHub repository");
  let trajo = 0;
  try {
    if (va) {
      const r = alDia(raiz, { esperaMs: 20_000 }, ahora);
      trajo = r.trajo?.length ?? 0;
      falla = r.distintos || r.faltan ? queFalta(r) : '';
    }
  } catch (e) {
    falla = e.message;
  }
  apuntar(raiz, { abrio: Date.now() });
  ponerZona(raiz);
  hablarComo(raiz);
  const { zona } = nota(raiz);
  if (zona && process.env.CLAUDE_ENV_FILE)
    try {
      fs.appendFileSync(process.env.CLAUDE_ENV_FILE, `export TZ='${zona.replace(/[^\w/+-]/g, '')}'\n`);
    } catch {
      /* es para lo que corra Claude; Atajo ya la sabe */
    }
  return [
    di(
      'Estás en una sesión de la nube: una máquina prestada, sin pantalla, que se borra al terminar.',
      "You're in a cloud session: a borrowed machine with no screen, wiped when it ends.",
    ),
    falla
      ? di(
          `OJO, lo que te cuente aquí se pierde: ${falla}. Díselo de primero, en una línea.`,
          `CAREFUL, what they tell you here will be lost: ${falla}. Tell them first, in one line.`,
        )
      : di(
          `Lo de la persona ${trajo ? 'llegó de' : 'se guarda en'} su repositorio privado ${va.repo} (rama ${RAMA}) y se guarda allá solo al terminar cada respuesta: no uses git para eso.`,
          `Their things ${trajo ? 'came from' : 'are saved in'} their private repository ${va.repo} (branch ${RAMA}) and are saved there by themselves after every answer: don't use git for that.`,
        ),
    di(
      'No abras ventanas, el tablero, el revisor ni la red, y no programes nada aquí: `cada` va en su computador.',
      "Don't open windows, the board, the reviewer or the network, and don't schedule anything here: `every` belongs on their computer.",
    ),
    !falla &&
      di(
        `Un documento terminado se lo das con su enlace, que abre cuando termina tu respuesta (\`entregar.mjs\` lo imprime): ${enlaceDe(va.repo, lugar(raiz, 'entregas'))}/NOMBRE, con %20 por cada espacio.`,
        `Give them a finished document as a link, which opens once your answer ends (\`entregar.mjs\` prints it): ${enlaceDe(va.repo, lugar(raiz, 'entregas'))}/NAME, with %20 for each space.`,
      ),
    di(
      'Un mensaje, un correo o un recordatorio, como enlace para tocar (`preparar.mjs` ya lo imprime así). Casi siempre te lee desde el celular: contesta corto.',
      'A message, an email or a reminder, as a link to tap (`preparar.mjs` already prints it that way). They are almost always reading on their phone: answer short.',
    ),
    !zona &&
      di(
        'Esta máquina va en hora UTC y no sé dónde vive la persona. Si importan la hora o la fecha, pregúntale la ciudad y corre `node scripts/nube.mjs zona America/Bogota`.',
        "This machine runs on UTC and I don't know where they live. If the time or the date matters, ask for their city and run `node scripts/nube.mjs timezone America/New_York`.",
      ),
  ]
    .filter(Boolean)
    .join(' ');
}
/** Al terminar cada respuesta allá: guarda. Si algo no se pudo, qué hay que decir, una vez por cada motivo: { claude } si él puede arreglarlo, y { ella }. */
export function alCerrar(raiz, ahora = new Date()) {
  const { falla: antes, fuera: yaDichos = [] } = nota(raiz);
  const nuevo = (falla, dice) => (falla && falla !== antes ? dice : {});
  try {
    const r = alDia(raiz, { sinMirar: true, esperaMs: 20_000 }, ahora);
    if (!r.distintos && !r.faltan) {
      const pierde = (r.fuera ?? []).filter((x) => !yaDichos.some((y) => y.nombre === x.nombre));
      if (!pierde.length) return {};
      const ella = di(
        `Esto no quedó guardado, y esta máquina se borra al terminar: ${lista(pierde.map((x) => `${x.nombre} (${x.porque})`))}.`,
        `This wasn't saved, and this machine is wiped when the session ends: ${lista(pierde.map((x) => `${x.nombre} (${x.porque})`))}.`,
      );
      return {
        ella,
        claude: `${ella} ${di('Si es por una clave, sácala del archivo y el resto se guarda. Si no, dile a la persona que lo baje.', "If it's because of a password, take it out of the file and the rest is saved. If not, tell the person to download it.")}`,
      };
    }
    const falla = queFalta(r);
    return nuevo(falla, {
      ella: di(
        'Lo de esta conversación todavía no quedó guardado: falta decidir cuál versión vale.',
        "This conversation isn't saved yet: someone has to decide which version counts.",
      ),
      claude: di(
        `Lo de esta conversación todavía no quedó guardado en su repositorio: ${falla}, con \`node scripts/nube.mjs al-dia\`.`,
        `This conversation isn't saved to their repository yet: ${falla}, with \`node scripts/nube.mjs sync\`.`,
      ),
    });
  } catch (e) {
    return nuevo(e.message, {
      ella: di(
        `Lo de esta conversación no quedó guardado: ${e.message}.`,
        `This conversation wasn't saved: ${e.message}.`,
      ),
    });
  }
}
/** El otro hook de abrir lee sus archivos: espera a que lleguen. */
export async function esperarLoSuyo(raiz, hastaMs = 50_000) {
  for (const t = Date.now(); Date.now() - t < hastaMs && !(nota(raiz).abrio > t - 20_000);)
    await new Promise((r) => {
      setTimeout(r, 150);
    });
  ponerZona(raiz);
  hablarComo(raiz);
}

// ---------- En su computador ----------

/** Lo que Claude tiene que saber hoy de la nube, estando en el computador. '' si no la usa o si todo está bien. */
export function enSuComputador(raiz) {
  if (!leerFirma(raiz, 'nube')) return '';
  const n = nota(raiz);
  return [
    n.falla &&
      (n.decide
        ? di(
            `La nube está esperando una respuesta suya: ${n.falla}, con \`node scripts/nube.mjs al-dia\`.`,
            `The cloud is waiting for an answer from them: ${n.falla}, with \`node scripts/nube.mjs sync\`.`,
          )
        : di(
            `Atajo no pudo ponerse al día con la nube: ${n.falla}. Díselo si trabaja desde allá.`,
            `Atajo couldn't sync with the cloud: ${n.falla}. Tell them if they work from there.`,
          )),
    n.corren?.length &&
      di(
        `En la nube quedó algo que puede correr en este computador, y no se trajo: ${lista(n.corren)}. Si lo hizo ella: \`node scripts/nube.mjs al-dia --con-programas\`.`,
        `Something that can run on this computer was left in the cloud, and wasn't brought here: ${lista(n.corren)}. If they made it: \`node scripts/nube.mjs sync --con-programas\`.`,
      ),
    n.chocaron?.length &&
      di(
        `Esto cambió aquí y en la nube, y quedó junto: ${lista(n.chocaron)}. Si trabaja en eso, revisa que se lea bien.`,
        `This changed both here and in the cloud, and was put together: ${lista(n.chocaron)}. If they work on it, check that it reads well.`,
      ),
  ]
    .filter(Boolean)
    .join(' ');
}
/** Cómo va, para cuando pregunta. */
export function comoVa(raiz, ahora = new Date()) {
  const va = elSuyo(raiz);
  if (!va)
    return di(
      'Atajo no está en la nube: vive solo en este computador. Cómo se pone: `guias/nube.md`.',
      "Atajo isn't in the cloud: it lives only on this computer. How to set it up: `idiomas/en/guias/cloud.md`.",
    );
  const n = nota(raiz);
  const cuando = n.cuando
    ? `${fechaHoy(new Date(n.cuando)) === fechaHoy(ahora) ? di('hoy', 'today') : fechaHoy(new Date(n.cuando))} ${horaAhora(new Date(n.cuando))}`
    : di('todavía nunca', 'not yet');
  return [
    `${di('Repositorio', 'Repository')}: github.com/${va.repo}`,
    `${di('Al día', 'Last synced')}: ${cuando}${n.cuando ? di(` (trajo ${n.trajo?.length ?? 0}, subió ${n.subio ?? 0})`, ` (brought ${n.trajo?.length ?? 0}, uploaded ${n.subio ?? 0})`) : ''}`,
    n.falla && `${di('Lo que falta', "What's missing")}: ${n.falla}`,
    n.fuera?.length && `${di('No sube', 'Stays here')}: ${lista(n.fuera.map((x) => `${x.nombre} (${x.porque})`))}`,
    enSuComputador(raiz).includes('--con-programas') &&
      `${di('Sin traer', 'Not brought')}: ${lista(n.corren)} (--con-programas)`,
  ]
    .filter(Boolean)
    .join('\n');
}
/** Dónde vive, cuando la sesión arrancó en la nube y ningún computador lo dijo. */
export function ponerSuZona(raiz, zona) {
  try {
    new Intl.DateTimeFormat('es', { timeZone: zona });
  } catch {
    throw new Error(
      di(
        `no conozco la zona ${zona}. Va así: America/Bogota, America/Mexico_City, Europe/Madrid`,
        `I don't know the time zone ${zona}. It looks like this: America/New_York, America/Chicago, Europe/London`,
      ),
    );
  }
  apuntar(raiz, { zona });
  ponerZona(raiz);
  return zona;
}
