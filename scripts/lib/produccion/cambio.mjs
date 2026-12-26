// @ts-check
// Un cambio, antes de subir: su rama, lo que trae frente a producción y la hoja que lee el guardián. Aquí un programa
// mira lo que se puede ver sin entender el cambio: una clave, un borrado de datos, un archivo que cambia cómo se
// despliega.
//
// EN: A change before it ships: its branch, what it brings compared to production, and the sheet the guardian reads.
// A program checks here what can be seen without understanding the change: a key, deleted data, a file that alters
// how the project is deployed.

/** @import { Cambio, Escrito, Firma } from './tipos.mjs' */

import fs from 'node:fs';
import path from 'node:path';
import { enUnaLinea } from '../comun.mjs';
import { paraElEquipo } from '../github.mjs';
import { di } from '../idiomas.mjs';
import { nombreEsSecreto, pareceLlave } from '../secretos.mjs';
import { elQueBorra, esMigracion } from './borra-datos.mjs';
import { corta, deGit, git, hayRama, porGuardar, ramaDeAhora } from './comandos.mjs';
import { andando, cambiar, esperar, FINAL, guardar, laQue, seRetoma, sigueVigente } from './lista.mjs';
import {
  dondeVaEncima,
  elDeArriba,
  elQueChoca,
  irEncima,
  JUNTOS,
  laBase,
  losDeAbajo,
  ponerAlDia,
  reconocerElDeAbajo,
} from './tanda.mjs';
import { loQueFallo, noLoAcepto, yaEsta } from './textos.mjs';
import { soloTexto } from './solo-texto.mjs';
import { elMismoRevisor } from './veredicto.mjs';

// ---------- Su rama ----------

/** «Cierre de caja más rápido» → cierre-de-caja-mas-rapido */
function enNombre(texto) {
  const palabras = texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z\d]+/g, '-')
    .replace(/^-|-$/g, '')
    .split('-');
  return palabras.slice(0, 5).join('-') || 'cambio';
}

/** @param {Cambio} c */
const nombreDeRama = (c) => `atajo/${c.n}-${enNombre(c.que)}`;

/**
 * Está en vivo y otros van encima: se arregla hacia adelante. Lo suyo sigue arriba mientras tanto, y la rama es otra,
 * porque la de antes no tiene lo que vino después.
 * @param {Firma} f
 * @param {Cambio} c
 */
function haciaAdelante(f, c) {
  let i = 2;
  while (hayRama(f.carpeta, `${nombreDeRama(c)}-${i}`)) i++;
  Object.assign(c, { rama: `${nombreDeRama(c)}-${i}`, enVivo: c.subio });
  for (const viejo of ['adelante', 'subio', 'commit', 'revisado', 'hoja', 'sobre', 'base']) delete c[viejo];
}

/** Lo apartado, o lo que salió para corregirlo, vuelve a la lista; y si la lista se había cerrado sola, se abre. */
function retomar(raiz, n) {
  cambiar(raiz, (hoy) => {
    const c = hoy.lista.find((x) => x.n === Number(n));
    const sigueArriba = c?.estado === 'arriba' && c.adelante;
    const salio = c?.estado === 'falta';
    if (!c || !(seRetoma(hoy, c) || ((sigueArriba || salio) && sigueVigente(hoy)))) return;
    if (sigueArriba) haciaAdelante(hoy, c);
    c.estado = 'falta';
    delete c.porque;
    delete hoy.cerrada;
  });
}

/**
 * El cambio sobre el que se hace el que sigue, o null si va directo sobre producción.
 * @param {Firma} f
 * @param {Cambio} c
 */
function elQueTieneAntes(f, c) {
  const abajo = dondeVaEncima(f, c);
  if (!abajo || losDeAbajo(f, abajo).length + 1 < JUNTOS) return abajo;
  throw new Error(
    di(
      `ya van ${JUNTOS} hechos sin subir: manda esos primero (revisar ${abajo.n})`,
      `there are ${JUNTOS} done and not shipped: send those first (review ${abajo.n})`,
    ),
  );
}

/** Abre la rama de un cambio, desde lo que hoy está en producción o encima de los que están hechos y no han salido. */
export function empezar(raiz, n) {
  retomar(raiz, n);
  const f = andando(raiz);
  const c = laQue(f, n);
  if (FINAL.has(c.estado)) throw new Error(yaEsta(c));
  c.estado = 'falta';
  c.rama ||= nombreDeRama(c);
  const falta = ramaDeAhora(f.carpeta) !== c.rama && porGuardar(f);
  if (falta) throw new Error(falta);
  /** @type {string[]} */
  let choca = [];
  if (hayRama(f.carpeta, c.rama)) {
    alDia(f);
    choca = ponerAlDia(f, c) ?? [];
    if (ramaDeAhora(f.carpeta) !== c.rama) deGit(f.carpeta, 'switch', c.rama);
  } else {
    const abajo = elQueTieneAntes(f, c);
    alDia(f);
    irEncima(c, abajo);
    deGit(f.carpeta, 'switch', '-c', c.rama, abajo?.rama ?? f.rama);
  }
  Object.assign(f, { trabaja: process.env.CLAUDE_CODE_SESSION_ID ?? f.sesion, empujones: 0 });
  guardar(raiz, f, c);
  return { ...c, choca };
}

/**
 * Deja la rama de producción de aquí igual a la de verdad.
 * @param {Firma} f
 */
export function alDia(f) {
  if (!f.remoto) return;
  deGit(f.carpeta, 'fetch', '--quiet', f.remoto, f.rama);
  const aqui = deGit(f.carpeta, 'rev-parse', f.rama);
  const alla = deGit(f.carpeta, 'rev-parse', `${f.remoto}/${f.rama}`);
  if (aqui === alla) return;
  if (!git(f.carpeta, 'merge-base', '--is-ancestor', aqui, alla).ok) {
    throw new Error(
      di(
        `tu rama ${f.rama} tiene cambios que no están en producción: mírala antes de seguir`,
        `your ${f.rama} branch has changes that are not in production: look at it before going on`,
      ),
    );
  }
  if (ramaDeAhora(f.carpeta) === f.rama) {
    deGit(f.carpeta, 'merge', '--ff-only', '--quiet', `${f.remoto}/${f.rama}`);
  } else {
    deGit(f.carpeta, 'update-ref', `refs/heads/${f.rama}`, alla, aqui);
  }
}

/**
 * La rama de donde sale ese cambio. Nunca la de producción.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function laRama(f, c, pedida) {
  const rama = pedida || c.rama || ramaDeAhora(f.carpeta);
  if (f.porPr && !/^atajo\/./.test(rama)) {
    throw new Error(
      di(
        `por PR solo sube una rama atajo/…, y esta es «${rama}»: node scripts/produccion.mjs empezar ${c.n}`,
        `through a PR only an atajo/… branch goes up, and this is "${rama}": node scripts/produccion.mjs start ${c.n}`,
      ),
    );
  }
  if (!rama || rama === f.rama) {
    throw new Error(
      di(
        `el cambio va en su rama, no en ${f.rama}: node scripts/produccion.mjs empezar ${c.n}`,
        `the change goes on its own branch, not on ${f.rama}: node scripts/produccion.mjs start ${c.n}`,
      ),
    );
  }
  if (!hayRama(f.carpeta, rama)) throw new Error(di(`no existe la rama ${rama}`, `there is no branch ${rama}`));
  return rama;
}

// ---------- Lo que trae ----------

const DESPLIEGA = new RegExp(
  String.raw`(?:^|\/)(?:\.github\/workflows\/.+|\.gitlab-ci\.ya?ml|vercel\.json|netlify\.toml` +
    String.raw`|wrangler\.(?:toml|jsonc?)|fly\.toml|render\.ya?ml|railway\.(?:toml|json)` +
    String.raw`|Procfile|Dockerfile[^/]*|docker-compose[^/]*\.ya?ml|[^/]+\.tf)$`,
);
/** @param {Firma} f */
const diferencias = (f, ...pide) => deGit(f.carpeta, '-c', 'core.quotepath=off', 'diff', ...pide);

/**
 * Los renglones que agrega ese cambio, archivo por archivo.
 * @param {Firma} f
 */
function renglonesNuevos(f, ...pide) {
  /** @type {Escrito[]} */
  const escritos = [];
  let titulo = true; // antes del primer @@ va el nombre del archivo; después, sus renglones
  for (const l of diferencias(f, '--no-ext-diff', '--no-color', '--dst-prefix=b/', ...pide).split('\n')) {
    if (l.startsWith('diff --git ')) {
      escritos.push({ ruta: '', nuevo: false, renglones: [] });
      titulo = true;
      continue;
    }
    const este = escritos[escritos.length - 1];
    if (l.startsWith('@@')) titulo = false;
    else if (!titulo && l.startsWith('+')) este.renglones.push(l.slice(1));
    else if (titulo && l.startsWith('new file')) este.nuevo = true;
    else if (titulo && l.startsWith('+++ ')) este.ruta = l.replace(/^\+\+\+ "?b\/|["\t]+$/g, '');
  }
  return escritos;
}

/**
 * Las migraciones van aparte, porque corren al salir; y completas, porque con otro nombre corren otra vez.
 * @param {Firma} f
 */
function loQueEscribe(f, archivos, base, rama) {
  const migraciones = archivos.filter(esMigracion);
  const esas = (magia) => migraciones.map((a) => `:(${magia},literal)${a}`);
  return {
    delCodigo: renglonesNuevos(f, base, rama, '--', ':(top)', ...esas('top,exclude')),
    deMigraciones: migraciones.length ? renglonesNuevos(f, '--no-renames', base, rama, '--', ...esas('top')) : [],
  };
}

/**
 * Por qué ese cambio espera un sí aparte (`espera`) y por dónde se sigue (`salida`). Vacío si no espera nada.
 * @param {Firma} f
 */
function pideOtroSi(f, archivos, escrito) {
  const datos = !f.tambien?.includes('datos') && elQueBorra(escrito);
  if (datos) {
    const renglon = enUnaLinea(datos).slice(0, 120);
    return {
      espera: di(`borra datos: «${renglon}»`, `it deletes data: "${renglon}"`),
      salida: di(
        'Mira primero si se puede sin borrar: marcar o esconder eso, y guardar una copia; así sigue en esta misma ' +
          'lista (empezar N). Si hay que borrarlo, proponle otra lista con --tambien datos, que diga qué se borra y ' +
          'dónde queda la copia: ese sí lo da la persona.',
        'See first whether it can be done without deleting: mark it or hide it, and keep a copy; that way it goes on ' +
          'in this same list (start N). If it has to be deleted, propose another list with --tambien data, saying ' +
          'what is deleted and where the copy is: that yes is theirs to give.',
      ),
    };
  }
  const despliegue = !f.tambien?.includes('despliegue') && archivos.find((a) => DESPLIEGA.test(a));
  if (!despliegue) return {};
  return {
    espera: di(`cambia cómo se despliega (${despliegue})`, `it changes how it is deployed (${despliegue})`),
    salida: di(
      'Si hace falta, proponle otra lista con --tambien despliegue.',
      'If it is needed, propose another list with --tambien deployment.',
    ),
  };
}

/**
 * Lo que trae ese cambio, sin lo que tenga debajo, y lo que un programa puede ver sin entenderlo.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function elCambio(f, c, rama) {
  const { base, encima } = laBase(f, c, rama);
  const archivos = diferencias(f, '--name-only', base, rama).split('\n').filter(Boolean);
  const escrito = loQueEscribe(f, archivos, base, rama);
  const conLlave = [...escrito.delCodigo, ...escrito.deMigraciones].some((a) => a.renglones.some(pareceLlave));
  const llave =
    archivos.find((a) => nombreEsSecreto(a)) ?? (conLlave ? di('una línea del cambio', 'a line in the change') : '');
  return { base, encima, archivos, llave, ...pideOtroSi(f, archivos, escrito) };
}

// ---------- La hoja del guardián ----------

const GRANDE = 150_000; // letras
const SIN_LEER = [
  'package-lock.json',
  'npm-shrinkwrap.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lock',
  'composer.lock',
  'Gemfile.lock',
  'poetry.lock',
  'uv.lock',
  'Cargo.lock',
  'go.sum',
  '*.min.js',
  '*.min.css',
  '*.map',
]; // los escribe un programa: se nombran y ya

/**
 * @param {Firma} f
 * @param {Cambio} c
 */
function escribirHoja(raiz, f, c, { base, rama, archivos, dif }) {
  const hoja = path.join(raiz, '.atajo', 'produccion', `cambio-${c.n}-${corta(c.commit)}.md`);
  const borrar = f.tambien?.includes('datos')
    ? di('ella lo firmó. Compruébalo en', 'they signed it. Check it in')
    : di('no está firmado. Lo que firmó está en', "it isn't signed. What they signed is in");
  const juntos = f.deAUno?.cuales.includes(c.n) ? [{ cuando: 0, detalle: f.deAUno.detalle }] : [];
  const antes = [...juntos, ...c.intentos].map((i) => loQueFallo(i).slice(0, 300)).join(' · ');
  const abajo = losDeAbajo(f, c).map((x) => `${x.n} (${x.que})`);
  const renglones = [
    `# ${c.que}`,
    '',
    `- ${di('Proyecto', 'Project')}: ${f.carpeta}`,
    `- ${di('Commit que se revisa', 'Commit under review')}: ${corta(c.commit)}`,
    `- ${di('Borrar datos', 'Deleting data')}: ${borrar} ${path.join(raiz, '.atajo', 'firmas', 'produccion.json')}`,
    ...(abajo.length
      ? [`- ${di('Va encima de, y sale con', 'Goes on top of, and ships with')}: ${abajo.join(' · ')}`]
      : []),
    ...(antes ? [`- ${di('Antes falló', 'It failed before')}: ${antes}`] : []),
    '',
    `## ${di('Commits', 'Commits')}`,
    '',
    deGit(f.carpeta, 'log', '--format=- %s', `${base}..${rama}`),
    '',
    `## ${di('Archivos', 'Files')}`,
    '',
    ...archivos.map((a) => `- ${a}`),
    '',
    `## ${di('El cambio', 'The change')}`,
    '',
    '````diff',
    dif,
    '````',
  ];
  fs.mkdirSync(path.dirname(hoja), { recursive: true });
  fs.writeFileSync(hoja, `${renglones.join('\n')}\n`);
  return hoja;
}

/**
 * Unas palabras las relee quien las cambió, sin otro agente. Si algo de este cambio ya falló, o lo devolvieron, no.
 * @param {Firma} f
 * @param {Cambio} c
 */
function loRelee(f, c, base) {
  const { commit = '' } = c;
  if (c.revisado?.commit === commit) return Boolean(c.revisado?.propio);
  if (c.devueltas || c.intentos.length || f.deAUno?.cuales.includes(c.n)) return false;
  const dif = diferencias(f, '--no-ext-diff', '--no-color', '--no-renames', '--dst-prefix=b/', '-U0', base, commit);
  if (!soloTexto(dif)) return false;
  const dijo = di(
    'Solo cambia unas palabras: las releyó quien las cambió, sin otro agente.',
    'It only changes a few words: whoever changed them read them again, without another agent.',
  );
  c.revisado = { commit, pasa: true, cuando: Date.now(), dijo, avisos: [], propio: true };
  return true;
}

/**
 * Deja el cambio en un archivo para que lo lea el revisor, y dice con qué encargo mandarlo.
 * @param {string} raiz
 * @param {number | string} n
 * @param {{ rama?: string, guardar?: string }} [pide]
 */
export function revisar(raiz, n, { rama: pedida, guardar: mensaje } = {}) {
  const f = andando(raiz);
  const c = laQue(f, n);
  const rama = laRama(f, c, pedida);
  if (mensaje && ramaDeAhora(f.carpeta) === rama) {
    deGit(f.carpeta, 'add', '-A');
    if (!git(f.carpeta, 'diff', '--cached', '--quiet').ok) {
      const sinRutas = paraElEquipo(mensaje, [f.carpeta, raiz]); // el commit sale de este computador
      const guardado = git(f.carpeta, 'commit', '-q', '-m', sinRutas || c.que);
      if (!guardado.ok) throw new Error(noLoAcepto(guardado.error, `${di('revisar', 'review')} ${c.n} --guardar`));
    }
  }
  const falta = porGuardar(f);
  if (falta) throw new Error(falta);

  const commit = deGit(f.carpeta, 'rev-parse', rama);
  reconocerElDeAbajo(f, c, rama);
  const { base, archivos, llave, espera, salida } = elCambio(f, c, rama);
  if (!archivos.length) throw new Error(di('esa rama no cambia nada', 'that branch changes nothing'));
  const marcas = /^(.+?):\d+: leftover conflict marker/m.exec(
    git(f.carpeta, 'diff', '--check', base, commit).sale,
  )?.[1];
  if (marcas) {
    throw new Error(
      di(
        `quedaron marcas de un choque en ${marcas}: arréglalo y repite`,
        `there are clash markers left in ${marcas}: fix it and repeat`,
      ),
    );
  }
  if (llave) {
    throw new Error(
      di(
        `el cambio lleva una clave (${llave}). Sácala también del historial de la rama: rama nueva desde ` +
          `${f.rama}, y el valor en la configuración del servidor`,
        `the change has a key in it (${llave}). Take it out of the branch history too: a new branch from ` +
          `${f.rama}, and the value in the server settings`,
      ),
    );
  }
  Object.assign(c, { rama, commit });
  if (espera) return esperar(raiz, f, c, espera, salida);

  const sinLosDeProgramas = SIN_LEER.map((x) => `:(exclude,glob)**/${x}`);
  const dif = diferencias(f, '--no-ext-diff', '--no-color', base, rama, '--', '.', ...sinLosDeProgramas);
  const miles = Math.round(dif.length / 1000);
  if (dif.length > GRANDE) {
    throw new Error(
      di(
        `son ${miles} mil letras: nadie revisa eso bien de una. Pártelo en cambios más chicos`,
        `that's ${miles} thousand characters: nobody reviews that well in one go. Split it into smaller changes`,
      ),
    );
  }
  c.hoja = escribirHoja(raiz, f, c, { base, rama, archivos, dif });
  const chico = loRelee(f, c, base);
  guardar(raiz, f, c);
  const tanda = [...losDeAbajo(f, laQue(f, n)), laQue(f, n)];
  const choca = elQueChoca(f, laQue(f, n))?.n;
  return {
    hoja: c.hoja,
    commit,
    archivos,
    dif: chico ? dif : '',
    revisor: elMismoRevisor(f),
    // Los que le faltan por leer al guardián, y hasta cuál se sube de una vez
    porLeer: tanda.flatMap((x) =>
      x.hoja && x.commit && x.revisado?.commit !== x.commit ? [{ n: x.n, hoja: x.hoja, commit: x.commit }] : [],
    ),
    hasta: elDeArriba(f, laQue(f, n)).n,
    choca,
    otro:
      f.porPr || f.emergencia || f.deAUno || tanda.length >= JUNTOS
        ? undefined
        : f.lista.find((x) => x.estado === 'falta' && !x.hoja && !x.intentos.length)?.n,
  };
}
