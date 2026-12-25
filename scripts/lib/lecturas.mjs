// Qué archivos abriría un comando, y si alguno guarda claves: los que nombra, los de una carpeta que lee o copia entera
// (grep -r, cp -r) y los de una lista que hace otro programa (find … | xargs cat).

import fs from 'node:fs';
import path from 'node:path';
import { BARRA, TIPO, CON_VALOR_PS, aTiempo, esCarpeta, sinLlaves } from './consola.mjs';
import {
  nombreDeClaves,
  nombreEsSecreto,
  comodinAlcanzaSecreto,
  comodinARegex,
  algunaClave,
  expandir,
  clavesDe,
  losDe,
} from './secretos.mjs';
import {
  limpia,
  comoRuta,
  lecturasDe,
  variableDe,
  despuesDe,
  esMensaje,
  traslado,
  queEscribe,
  tiene,
  GIT,
  LITERAL,
  LECTORES,
} from './programas.mjs';

// ---------- Solo mirar nombres ----------

// No dicen nada del archivo, ni el nombre: solo si está o no.
const CALLADOS = /^(?:test|\[|\[\[|touch|mkdir|chmod|chown|test-path)(?=\s|$)/;
// Dicen nombres, tamaños o estado, no el contenido. find, solo sin las opciones que abren archivos.
const DICEN_NOMBRES = [
  /^(?:ls|ll|dir|stat|basename|dirname|realpath|readlink|du|wc|which|echo|printf|file(?!.*\s-f)|get-childitem|gci|get-item|gi|resolve-path|split-path|join-path|write-output|write-host)(?=\s|$)(?!.*--files0-from)/,
  /^find(?=\s|$)(?!.*\s-(?:exec|execdir|ok|okdir|delete|fprint|fprintf|fls|files0-from)\b)/,
];
// En git, con qué opciones cada orden deja ver solo nombres, fechas o tamaños. Con cualquier otra (-p, -L, --binary,
// --no-index…) puede mostrar lo que hay en el archivo.
const HISTORIA =
  /^(?:-(?:\d+|n\d*|[szbwMCRiEFP]|M\d+%?)|--(?:no-(?!index)[\w-]+|name-only|name-status|(?:num|short|dir)?stat|summary|quiet|exit-code|cached|staged|relative|oneline|graph|all|follow|full-history|first-parent|reverse|merges|decorate|abbrev|abbrev-commit|diff-filter|max-count|skip|since|until|after|before|author|committer|grep|format|pretty|date|branches|tags|remotes|topo-order|date-order|simplify-by-decoration|color)(?:=\S*)?)$/;
const GIT_NOMBRA = {
  'check-ignore': /^-/,
  'ls-files': /^-/,
  rm: /^(?:-[rfnq]+|--(?:cached|quiet|dry-run|ignore-unmatch|force))$/,
  status:
    /^(?:-(?:[sbz]+|u\w*)|--(?:short|branch|show-stash|porcelain|long|ignored|untracked-files|ignore-submodules|column|ahead-behind|renames|find-renames|no-[\w-]+)(?:=\S*)?)$/,
  log: HISTORIA,
  diff: HISTORIA,
  show: HISTORIA,
};
const RESUME = /^--(?:name-only|name-status|(?:num|short|dir)?stat|summary|quiet)(?:=|$)/;
const ORDEN_GIT = new RegExp(String.raw`^${GIT}([a-z-]+)(?=\s|$)(.*)$`);

// Reciben una lista de nombres y la muestran, la recortan o la cuentan. xargs, Get-Content o Select-String abren los archivos.
const FILTROS =
  /^(?:e?grep|fgrep|rg|findstr|wc|head|tail|sort|uniq|cut|tr|nl|column|tee|sed|g?awk(?!.*(?:getline|system))|select-object|select|measure-object|measure|sort-object|where-object|where|\?|format-(?:table|list|wide)|f[tlw]|out-(?:null|string|host))(?=\s|$)/;
const CUENTAN = /^(?:wc|measure-object|measure|out-null|e?grep(?=.*\s-\w*[cq]))(?=\s|$)/;
const ESCRIBEN_PS = /^(?:set-content|sc|add-content|ac|out-file|tee-object)$/;
// xargs con sus opciones. Lo que queda es el programa que recibe los nombres: ls | xargs -n1 basename solo los muestra.
const XARGS = /^xargs(?:\s+(?:-[0rtx]+|--(?:null|no-run-if-empty|verbose)|-[InPLdsE]\s*\S+))*\s*/;
const BUSCADORES = /^(?:e?grep|fgrep|rg|ag|ack|findstr|select-string|sls|jq|yq|sed)$/;
// grep -l, -c y -q dicen en qué archivos está, no lo que encontraron.
const SOLO_CUALES = new RegExp(
  String.raw`^(?:[ef]?grep\s(?:.*\s)?-(?!-)[^\sefmdABCD]*[lLcq]|rg\s(?:.*\s)?-(?!-)[^\sefgjmdrtABCEMT]*[lcq]|(?:[ef]?grep|rg)\s(?:.*\s)?--(?:files(?:-with(?:out)?-match(?:es)?)?|count(?:-matches)?|quiet|silent)(?=\s|$))`,
);

function gitDiceNombres(linea) {
  const [, orden, resto] = ORDEN_GIT.exec(linea) ?? [];
  if (!Object.hasOwn(GIT_NOMBRA, orden ?? '')) return false;
  const opciones = resto
    .split(/\s--(?=\s|$)/)[0]
    .split(/\s+/)
    .filter((w) => w.startsWith('-'));
  if (!opciones.every((o) => GIT_NOMBRA[orden].test(o))) return false;
  if (orden === 'rm') return opciones.includes('--cached');
  return !/^(?:diff|show)$/.test(orden) || opciones.some((o) => RESUME.test(o));
}

const diceNombres = (linea) => DICEN_NOMBRES.some((r) => r.test(linea)) || gitDiceNombres(linea);

/** ls .env | xargs cat y cat $(ls .env) no son solo mirar nombres: otro programa los usa para abrir los archivos. */
function nadieLoAbre(c) {
  for (const x of despuesDe(c)) {
    const linea = x.linea.replace(XARGS, '');
    if (CUENTAN.test(linea)) return true;
    // Escribir el nombre en otro archivo no es abrirlo. Sin una ruta propia, escribe en los que le llegan: Get-Item .env | Set-Content -Value x.
    if (x.ps && ESCRIBEN_PS.test(x.programa)) return queEscribe(x).conRuta;
    if (linea === x.linea ? !FILTROS.test(linea) : linea && !diceNombres(linea)) return false;
  }
  const d = c.dentro;
  if (!d) return true;
  if (CALLADOS.test(d.linea) || /^\.(?:length|count|exists)$/.test(d.programa)) return true; // Test-Path (Join-Path x .env), (Get-Item .env).Length
  const guardado = d.asignado || d.palabras.some((w) => /^\w+=/.test(w)); // X=$(ls .env): después lo puede abrir cualquiera
  const agrupa = c.deTexto || (d.desde === d.palabras.length && !guardado);
  return (agrupa || diceNombres(d.linea) || FILTROS.test(d.linea)) && !d.asignado && nadieLoAbre(d);
}

function soloNombres(c) {
  if (c.ps && c.palabras.some((w) => [...limpia(w).matchAll(/\$\{([^{}]*)\}/g)].some(([, x]) => /[.\\/]/.test(x))))
    return false; // ${c:.env} es lo que dice el archivo
  if (CALLADOS.test(c.linea)) return true;
  // Un valor entre paréntesis o llaves es de quien lo lleva: -Include ('.env', '*.pem'), Where-Object { $_.Name -eq '.env' }
  const esValor = c.enGrupo && (c.textos.has(0) || /^[$.*\d-]/.test(limpia(c.palabras[0] ?? '')));
  if (esValor)
    return (
      seSalta(c.dentro, c.en) ||
      CALLADOS.test(c.dentro.linea) ||
      ((diceNombres(c.dentro.linea) || FILTROS.test(c.dentro.linea)) && nadieLoAbre(c.dentro)) ||
      (c.expresion && nadieLoAbre(c))
    );
  if (c.programa === 'git' && c.entradas.size) return false; // git check-ignore -v --stdin < .env repite cada línea
  return (
    (c.expresion || diceNombres(c.linea) || /^(?:where-object|where|\?)$/.test(c.programa)) &&
    !c.asignado &&
    nadieLoAbre(c)
  ); // where Name -eq '.env'
}

// ---------- Archivos que el comando nombra ----------

// Opciones seguidas de un valor: ese valor no es lo que se busca ni una ruta que se recorre.
const LLEVAN =
  /^(?:-f|--file|--(?:in|ex)clude(?:-\w+)?|--(?:after-|before-)?context|--max-\w+|-[Pp]ath|-LiteralPath|-Include|-Filter)$/;
const LLEVAN_RG =
  /^(?:-[ABCEMTdfgjmrt]|--(?:i?glob|type(?:-\w+)?|max-\w+|(?:after-|before-)?context|replace|sortr?|encoding|threads|file|colors?|ignore-file|pre))$/;

/** En grep y parecidos, qué palabra es lo que se busca (en sed y jq, el guion): no es un archivo. */
function patrones(c) {
  const fuera = new Set();
  const p = c.palabras.map(limpia);
  const k = c.programa === 'git' ? p.indexOf('grep', c.desde + 1) : BUSCADORES.test(c.programa) ? c.desde : -1;
  if (k === -1) return fuera;
  let visto = false;
  for (let j = k + 1; j < p.length; j++) {
    const conOpcion = /^(?:-e|--regexp|--expression|-[Pp]attern)$/.test(p[j]);
    if (!conOpcion && (c.programa === 'rg' ? LLEVAN_RG : LLEVAN).test(p[j])) {
      j++;
      continue;
    }
    if (!conOpcion && (visto || p[j].startsWith('-') || /^\d+$/.test(p[j]))) continue;
    if (conOpcion) j++;
    fuera.add(j);
    while (c.comas.has(j)) fuera.add(++j); // Select-String 'uno', 'dos'
    visto = true;
  }
  return fuera;
}

/** ¿Esa palabra nombra lo que el comando se salta? --exclude=.env, --exclude .env, -Exclude .env, *.pem */
function seSalta(c, j) {
  const p = c.palabras;
  let k = j;
  while (c.comas.has(k - 1)) k--; // -Exclude '*.pem', .env
  return (
    /^--exclude/i.test(p[k] ?? '') ||
    /^--exclude(?:-\w+)?$/i.test(p[k - 1] ?? '') ||
    (c.ps && /^-exc\w*$/i.test(p[k - 1] ?? ''))
  );
}

// process.env es código. Si en esa carpeta hay un archivo que se llama así, no.
const esCodigo = (nombre, c) =>
  /^(?:(?:globalThis\.)?process|import\.meta|Deno|Bun)\.env$/.test(nombre) &&
  !(c.carpeta && fs.existsSync(path.join(c.carpeta, nombre)));

/** Busca un archivo de claves en una palabra: HEAD:.env, --env-file=.env, file=@.env, notas.txt,.env */
function claveEnPalabra(palabra, c, conComodines = true) {
  if (/^https?:\/\//i.test(palabra)) return null; // una página, no un archivo
  for (const p of new Set([palabra.replaceAll(BARRA, ''), palabra.replaceAll(BARRA, '/')])) {
    for (const parte of [p, ...(/\s/.test(p) ? [] : p.split(/[,;:=@{}<>|"'`]+/))]) {
      const tipo =
        parte && !esCodigo(parte, c) && (nombreEsSecreto(parte) || (conComodines && comodinAlcanzaSecreto(parte, c)));
      if (tipo) return { nombre: path.posix.basename(parte.replace(/\\/g, '/')), tipo };
    }
  }
  return null;
}

// $x.key, !$x.key, [int]$x.key, $x?.key o (…).key en PowerShell: un dato de un objeto, no un archivo.
const PROPIEDAD = new RegExp(String.raw`^!*${TIPO}(?:\$[\w:]+|@)?(?:\??\.\w+|\??\[[^\]]*\]|\(\))+$`);

// Los que de verdad abren un archivo si se lo nombran. "falta el .env" empieza por algo que no es un programa: es una frase.
const ABREN =
  /^(?:node|deno|bun|tsx|python[\d.]*|py|ruby|perl|php|g?awk|bash|sh|zsh|cmd|powershell|pwsh|git|curl|wget|scp|rsync|tar|zip|7z|diff|cmp|sort|uniq|cut|tr|nl|wc|tac|tee|dd|vim?|nano|code|dotenvx?|env-cmd|docker|podman|vercel|npx|npm|pnpm|yarn)$/;

/** El archivo de claves que abriría un programa porque lo nombra, como { nombre, tipo }, o null. */
export function claveEn(c) {
  for (const d of c.destinos) {
    const h = claveEnPalabra(d, c);
    if (h) return h;
  }
  for (const [, , literal] of c.codigo.matchAll(LITERAL)) {
    const h = /\s/.test(literal) ? null : claveEnPalabra(literal, c, false);
    if (h) return h;
  }
  if (
    soloNombres(c) ||
    (c.quizasFrase && !(LECTORES.test(c.programa) || BUSCADORES.test(c.programa) || ABREN.test(c.programa)))
  )
    return null;
  const fuera = despuesDe(c).some((x) => XARGS.test(x.linea)) && !nadieLoAbre(c) ? new Set() : patrones(c); // en ls | grep .env | xargs cat, lo que busca es lo que se abre
  const escrito = new Set(c.ps && ESCRIBEN_PS.test(c.programa) ? queEscribe(c).texto : []); // Add-Content .gitignore '.env': lo que escribe no es el archivo
  for (const [j, dice] of c.palabras.entries()) {
    const p =
      c.ps && c.valores.has(j)
        ? dice
            .split('=')
            .filter((x, n) => !(PROPIEDAD.test(x) && (!n || x.includes('$'))))
            .join('=')
        : dice; // $x.key=$y.key
    if (!p || fuera.has(j) || c.deCodigo.has(j) || escrito.has(j) || esMensaje(c, j) || seSalta(c, j)) continue;
    // Una frase que termina en ".env" no es un archivo; "mis claves/.env" sí.
    if (/\s/.test(path.posix.basename(comoRuta(p).replace(/\\/g, '/'))) && !LECTORES.test(c.programa)) continue;
    const h = claveEnPalabra(p, c);
    if (h) return h;
  }
  return null;
}

// Los que llevan un archivo de un lado a otro sin mostrarlo.
const LO_LLEVAN =
  /^(?:cp|copy|copy-item|cpi|mv|move|move-item|mi|ren|rename-item|rni|rm|del|erase|remove-item|ri|start|open|xdg-open|explorer|start-process|invoke-item|ii)$/;
/** Las palabras de un programa que pueden ser un archivo que él muestre. */
function* rutasQueAbre(c) {
  if (LO_LLEVAN.test(c.programa) || soloNombres(c) || (SOLO_CUALES.test(c.linea) && nadieLoAbre(c))) return;
  const fuera = patrones(c);
  for (const [j, dice] of c.palabras.entries())
    if (
      j >= c.desde &&
      dice &&
      dice.length <= 400 &&
      !fuera.has(j) &&
      !c.deCodigo.has(j) &&
      !esMensaje(c, j) &&
      !seSalta(c, j)
    )
      yield comoRuta(dice);
}
/**
 * El archivo donde la persona anotó sus claves («claves del banco.txt») que un programa mostraría porque lo nombra, con su ruta, o null. Tiene
 * que existir: esas palabras salen en cualquier frase. `esDeEsos` mira otros: los que pidió no leer.
 */
export function claveCorriente(c, esDeEsos = nombreDeClaves) {
  for (const ruta of rutasQueAbre(c)) {
    const es = esDeEsos(ruta) && expandir(ruta, c).find((r) => esDeEsos(r) && !esCarpeta(r) && fs.existsSync(r));
    if (es) return es;
  }
  return null;
}
/** Los que mostraría de paso, sin que se los nombren: por un comodín (cat bandeja/*) o por leer la carpeta entera (grep -r). Hasta seis. */
export function corrientesDePaso(c, programas, esDeEsos) {
  const van = new Set();
  const poner = (l) => {
    for (const r of l) if (van.add(path.basename(r)).size >= 6) return true;
    return false;
  };
  for (const ruta of rutasQueAbre(c))
    if (/[*?[]/.test(ruta) && !esDeEsos(ruta) && poner(expandir(ruta, c).filter((r) => esDeEsos(r) && !esCarpeta(r))))
      return [...van];
  for (const { real, copia, nivel, alcanza } of carpetasQueAbre(c, programas, recorrido(c, true)))
    if (!copia && poner(losDe(real, { nivel, alcanza, es: esDeEsos }))) break;
  return [...van];
}

// \\equipo\carpeta, //equipo/carpeta, file://equipo/carpeta, \\equipo@80\carpeta y \\?\UNC\equipo\carpeta. Las de WSL (\\wsl$) son de este mismo computador, y //PID es una opción.
const OTRO_EQUIPO =
  /(?:^|=|::|file:)(?:[\\/]{2}(?![\\/])|[\\/]{4,})(?:[?.][\\/](?:unc|globalroot[\\/]device[\\/]mup)[\\/])?(?!wsl(?:\$|\.localhost)[\\/]|[?.][\\/])[\p{L}\p{N}_.$%{}~-]+(?:@(?:ssl|\d+))*[\\/]+[\p{L}\p{N}_.$%{~-]/iu;
/**
 * La palabra que lleva a otro computador de la red, o null. En Windows, con solo mirar si un archivo de allá existe, este
 * computador le manda a ese equipo el usuario de la persona y una huella de su clave.
 */
export function enOtroEquipo(c) {
  const dice = c.quizasFrase || /^(?:echo|printf|write-\w+)$/.test(c.programa);
  const texto = new Set([
    ...patrones(c),
    ...c.deCodigo,
    ...(c.ps && ESCRIBEN_PS.test(c.programa) ? queEscribe(c).texto : []),
  ]);
  return (
    [...c.palabras.filter((w, j) => !dice && !texto.has(j) && !esMensaje(c, j)), ...c.destinos]
      .map((w) => w.replaceAll(BARRA, ''))
      .find((w) => OTRO_EQUIPO.test(w)) ?? null
  );
}

/** Busca un secreto en un comando. Devuelve { nombre, tipo } o null. */
export function secretoEnComando(comando, { ps = false, cwd = process.cwd() } = {}) {
  for (const programas of lecturasDe(comando, ps, cwd))
    for (const c of programas) {
      const h = claveEn(c);
      if (h) return h;
    }
  return null;
}

// ---------- Archivos que abre sin nombrarlos ----------

const alguno = (comodines) => {
  const l = comodines.map(comodinARegex).filter(Boolean);
  return (...nombres) => l.some((r) => nombres.some((n) => r.test(n)));
};
/**
 * Un filtro (nombre, ruta…) que deja pasar lo que está en `solo`, si hay algo, y no está en `menos`.
 * Lo que no se sabe, pasa: un valor que depende de una variable, o uno con carpetas si no le dan la ruta.
 */
function colador(solo, menos = []) {
  const [a, b] = [alguno(solo), alguno(menos)];
  const todo = !solo.length || solo.some((x) => /[$`]/.test(x));
  return (nombre, ...rutas) => {
    const l = [nombre, ...rutas.filter(Boolean)];
    return (todo || a(...l) || (l.length === 1 && solo.some((x) => x.includes('/')))) && !b(...l);
  };
}

/** Separa las palabras de un programa en rutas y opciones con su valor. valor(patrón) da los valores de esas opciones. */
function separar(c, desde = c.desde + 1) {
  const fuera = patrones(c);
  const llevan = c.ps
    ? CON_VALOR_PS
    : c.programa === 'rg'
      ? LLEVAN_RG
      : c.programa === 'grep'
        ? LLEVAN
        : /^(?:-x|--(?:in|ex)clude(?:-\w+)?)$/;
  const pares = [];
  const rutas = [];
  const p = c.palabras.map(comoRuta);
  for (let j = desde; j < p.length; j++) {
    if (fuera.has(j)) continue;
    const [, opcion, pegado] =
      /^(--?[a-zA-Z][\w-]*)(?:[=:]([\s\S]*))?$/.exec(p[j]) ?? /^(-g)([\s\S]+)$/.exec(p[j]) ?? [];
    if (pegado !== undefined) pares.push([opcion, pegado]);
    else if (opcion && llevan.test(opcion)) {
      const valores = c.ps ? (c.hijos ?? []).filter((x) => x.enGrupo && x.en === j + 1).flatMap((x) => x.palabras) : []; // -Include @('*.md', '*.txt')
      if (!valores.length || p[j + 1] === '@')
        do valores.push(p[++j] ?? '');
        while (c.comas.has(j)); // -Include *.md, *.txt
      pares.push([opcion, ...valores.filter((v) => v !== '@')]);
    } else if (!/^(?:-|\d+$)/.test(p[j])) rutas.push(p[j]);
  }
  return {
    rutas: rutas.length ? rutas : ['.'],
    valor: (patron) => pares.filter(([o]) => patron.test(o)).flatMap(([, ...v]) => v),
  };
}

/** ¿Un programa que recibe nombres de archivo muestra lo que tienen, o solo cuáles son? */
const muestra = (linea) =>
  !!linea && !CALLADOS.test(linea) && !diceNombres(linea) && !CUENTAN.test(linea) && !SOLO_CUALES.test(linea);

/** ¿Una rama de find (-name '*.md' -not -path '*x*') deja pasar este archivo? Lo que no conoce o no se sabe, lo deja pasar. */
function cumple(rama, nombre, completa) {
  return (
    !rama.includes('-prune') &&
    rama.every((w, j) => {
      const [, que] = /^-i?(name|path|wholename|type)$/.exec(w) ?? [];
      const valor = rama[j + 1] ?? '';
      if (!que || valor.includes('$') || (/^(?:path|wholename)$/.test(que) && !completa)) return true;
      const si =
        que === 'type' ? valor.includes('f') : !!comodinARegex(valor)?.test(que === 'name' ? nombre : completa);
      return si !== /^(?:!|-not)$/.test(rama[j - 1] ?? '');
    })
  );
}

function recorridoDeFind(p, desde) {
  const inicio = p.findIndex((w, j) => j >= desde && !/^-[LHP]$/.test(w));
  const k = p.findIndex((w, j) => j >= inicio && /^[-(!]/.test(w));
  const rutas = inicio === -1 ? [] : p.slice(inicio, k === -1 ? p.length : k);
  const pruebas = k === -1 ? [] : p.slice(k);
  const niegaGrupo = pruebas.some((w, j) => /^(?:!|-not)$/.test(w) && pruebas[j + 1] === '('); // -not ( … ) no se desarma: llega a todo
  const ramas = [[]];
  for (const w of pruebas)
    if (/^-(?:o|or)$/.test(w)) ramas.push([]);
    else ramas.at(-1).push(w);
  const hondo = pruebas.indexOf('-maxdepth');
  const e = pruebas.findIndex((w) => /^-(?:exec|ok)(?:dir)?$/.test(w));
  return {
    rutas: rutas.length ? rutas : ['.'],
    nivel: hondo === -1 ? Infinity : Number(pruebas[hondo + 1]) || 1,
    alcanza: (nombre, rel, ruta) => niegaGrupo || ramas.some((r) => cumple(r, nombre, rel && `${ruta}/${rel}`)),
    abre: e !== -1 && muestra(pruebas.slice(e + 1).join(' ')),
  };
}

/**
 * Los archivos a los que llega un programa sin que se los nombren, según sus opciones, o null:
 * { rutas, nivel, alcanza(nombre, ruta desde la carpeta, carpeta), abre, copia }. Si no los abre él, solo dice cuáles son.
 * Con solo el nombre, alcanza dice si podría llegar a un archivo que se llame así. `corrientes`: se buscan archivos comunes, y no claves,
 * que casi siempre están en .gitignore y rg se salta.
 */
function recorrido(c, corrientes = false) {
  const { rutas, valor } = separar(c);
  const seVe = (nombre, rel = nombre) => !/(?:^|\/)\./.test(rel); // si no se lo piden, ls y rg se saltan lo que empieza por punto
  const recursivo = c.ps
    ? tiene(c, '-(?:s|r|re\\w*)', 'i')
    : tiene(c, '-(?!-)\\w*[Rr]\\w*|--(?:dereference-)?recursive');

  if (/^(?:[ef]?grep|diff)$/.test(c.programa)) {
    if (!recursivo) return null;
    const nombres = colador(valor(/^--include$/), valor(/^(?:--exclude|-x)$/));
    const carpetasNo = alguno(valor(/^--exclude-dir$/));
    const soloDice = SOLO_CUALES.test(c.linea) || (c.programa === 'diff' && tiene(c, '-(?!-)\\w*q\\w*|--brief'));
    return {
      rutas,
      alcanza: (n, rel = n) =>
        nombres(n) &&
        !rel
          .split('/')
          .slice(0, -1)
          .some((d) => carpetasNo(d)),
      abre: !soloDice,
    };
  }
  if (c.programa === 'rg') {
    // se salta lo que git ignora y lo oculto, salvo con -u, --no-ignore o un -g que lo nombre
    const globos = valor(/^(?:-g|--i?glob)$/).flatMap((g) => sinLlaves(g));
    const si = globos.filter((g) => !g.startsWith('!'));
    if (
      !corrientes &&
      !si.length &&
      !tiene(c, String.raw`-(?!-)[^\sefgjmdrtABCEMT]*u\S*|--unrestricted|--no-ignore\S*`)
    )
      return null;
    const ocultos = si.length || tiene(c, String.raw`-(?!-)\S*u\S*u\S*|-(?!-)\S*\.\S*|--hidden|-u\s(?:.*\s)?-u`);
    const nombres = colador(
      si,
      globos.filter((g) => g.startsWith('!')).map((g) => g.slice(1)),
    );
    return {
      rutas,
      alcanza: (n, rel) => nombres(n, rel) && (ocultos || seVe(n, rel)),
      abre: !SOLO_CUALES.test(c.linea),
    };
  }
  if (c.programa === 'find') return recorridoDeFind(c.palabras.map(comoRuta), c.desde + 1);
  if (/^(?:ls|ll|dir|get-childitem|gci)$/.test(c.programa)) {
    if (c.ps) {
      const hondo = valor(/^-dep\w*$/i)[0];
      const nivel = hondo !== undefined ? Number(hondo) + 1 || Infinity : recursivo ? Infinity : 1;
      const nombres = colador(valor(/^-(?:filt|inc)\w*$/i), valor(/^-exc\w*$/i));
      return { rutas, nivel, alcanza: (n) => nombres(n), abre: false };
    }
    const nivel = tiene(c, '-(?!-)\\w*d\\w*|--directory') ? 0 : tiene(c, '-(?!-)\\w*R\\w*|--recursive') ? Infinity : 1;
    return {
      rutas,
      nivel,
      alcanza: tiene(c, '-(?!-)\\w*[aAf]\\w*|--(?:almost-)?all') ? () => true : seVe,
      abre: false,
    };
  }

  // Copiar o empacar una carpeta se lleva también sus claves.
  const menos = colador([], valor(/^(?:-exc\w*|--exclude|-x)$/i));
  const seLleva = (l) => ({
    rutas: l,
    alcanza: (n, rel, ruta) => menos(n, rel, rel && `${ruta}/${rel}`),
    abre: true,
    copia: true,
  });
  const entera = recursivo || (!c.ps && tiene(c, '-(?!-)\\w*a\\w*|--archive'));
  if (entera && /^(?:cp|copy|copy-item|cpi)$/.test(c.programa)) return seLleva(traslado(c).de);
  if (entera && /^(?:scp|rsync)$/.test(c.programa)) return seLleva(rutas.slice(0, -1));
  if (entera && c.programa === 'zip') return seLleva(rutas.slice(1));
  if (
    c.programa === 'compress-archive' ||
    /^tar\s(?:-?\w*c\w*(?=\s|$)|.*\s(?:-(?!-)\w*c\w*|--create)(?=\s|$))/.test(c.linea)
  )
    return seLleva(rutas);

  if (c.programa === 'git') {
    // estas miran también archivos que git no conoce o que ignora
    const [, orden] = ORDEN_GIT.exec(c.linea) ?? [];
    if (!/^(?:diff|grep)$/.test(orden ?? '') || !tiene(c, '--no-index|--no-exclude-standard')) return null;
    // --stat dice cuánto cambió; --stat -p muestra también qué.
    const soloDice =
      orden === 'diff'
        ? gitDiceNombres(c.linea.replace(/\s--no-index(?=\s|$)/g, ''))
        : tiene(c, '-(?!-)[^\\sefmABCO]*[lLcq]\\S*|--(?:name-only|files-with(?:out)?-match(?:es)?|count|quiet)');
    return { rutas: separar(c, c.palabras.indexOf(orden) + 1).rutas, alcanza: () => true, abre: !soloDice };
  }
  return null;
}

const abre = (x) => (LECTORES.test(x.programa) || BUSCADORES.test(x.programa)) && !SOLO_CUALES.test(x.linea);
// En PowerShell la tubería lleva los archivos, no sus nombres: estos los abren.
const ABREN_PS = /^(?:cat|type|gc|get-content|select-string|sls|cp|copy|copy-item|cpi|compress-archive|import-\w+)$/;
const estaDentro = (y, x) => {
  for (let d = y.dentro; d; d = d.dentro) if (d === x) return true;
  return false;
};

/**
 * Quién abre los archivos que lista c: ls | xargs cat, gci | sls, cat $(ls), for f in $(ls); do cat $f; done.
 * Devuelve los pasos que hay en el camino, que pueden filtrar la lista, o null si nadie los abre.
 */
function camino(c, programas) {
  aTiempo();
  const pasos = [];
  const usan = (variable) => {
    if (!/^\w+$/.test(variable ?? '')) return null;
    const es = new RegExp(String.raw`\$\{?${variable}\}?(?:\.\w+)?$`, 'i'); // "$f", $f.FullName; en $d/notas.md el archivo es otro
    const luego = programas.slice(programas.indexOf(c) + 1).filter((y) => y.palabras.some((w) => es.test(w)));
    return luego.some((y) => abre(y) || (y.ps && camino(y, programas))) ? pasos : null;
  };
  if (c.asignado) return usan(variableDe(c.palabras[c.desde - 2])); // $x = gci; foreach ($f in gci)
  for (let x = c; x; x = x.dentro) {
    for (const y of despuesDe(x)) {
      if (CUENTAN.test(y.linea)) return null;
      const recibe = y.linea.replace(XARGS, '');
      if (recibe !== y.linea) {
        // xargs grep -l solo dice en cuáles está: el que sigue los puede abrir
        if (muestra(recibe)) return pasos;
        if (CUENTAN.test(recibe) || CALLADOS.test(recibe)) return null;
        continue;
      }
      if (y.ps && ABREN_PS.test(y.programa)) return pasos;
      if (/^(?:foreach-object|foreach|%)$/.test(y.programa))
        return programas.some((z) => abre(z) && estaDentro(z, y)) ? pasos : null;
      if (y.programa === 'read') return usan(limpia(y.palabras.at(-1)));
      pasos.push(y);
    }
    const d = x.dentro;
    if (!d) return null;
    if (d.programa === 'for') return usan(d.palabras[d.desde + 1]);
    if (abre(d)) return !x.enGrupo || d.ps ? pasos : null; // cat <(ls) lee la lista, no los archivos
    if (d.desde < d.palabras.length) return null;
    const guarda = d.palabras.map((w) => /^(\w+)=/.exec(w)?.[1]).find(Boolean); // X=$(ls)
    if (guarda) return usan(guarda);
  }
  return null;
}

/** Lo que busca un grep como RegExp, o null si no se entiende o si puede dejarla pensando. */
function deGrep(patron, x) {
  const literal = x.programa === 'fgrep' || tiene(x, '-(?!-)\\w*F\\w*|--fixed-strings');
  const extendido = x.programa === 'egrep' || tiene(x, '-(?!-)\\w*[EP]\\w*|--(?:extended|perl)-regexp');
  const fuente = literal
    ? patron.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
    : extendido
      ? patron
      : patron.replace(/\\?[|+?(){}]/g, (m) => (m.length === 2 ? m[1] : `\\${m}`));
  if (fuente.length > 200 || /\[\[|\\[<>]|\)[*+?{]|\$[\w{(]/.test(fuente) || (fuente.match(/[*+{]/g)?.length ?? 0) > 3)
    return null;
  try {
    return new RegExp(fuente, tiene(x, '-(?!-)\\w*i\\w*|--ignore-case') ? 'i' : '');
  } catch {
    return null;
  }
}

/** Qué archivos deja pasar un grep en la tubería: find . | grep -v dist | xargs cat. Si no lo entiende, todos. */
function filtroDe(x) {
  const busca = /^[ef]?grep$/.test(x.programa)
    ? [...patrones(x)].map((j) => deGrep(limpia(x.palabras[j] ?? ''), x))
    : [];
  if (!busca.length || !busca.every(Boolean)) return () => true;
  const alReves = tiene(x, '-(?!-)\\w*v\\w*|--invert-match');
  return (rel, completa) => [rel, completa].some((t) => busca.some((r) => r.test(t)) !== alReves);
}

/** Las carpetas que un programa abriría o copiaría enteras: { donde, real, nivel, alcanza, copia }. `donde`, como se escribió; `real`, en el disco. */
function* carpetasQueAbre(c, programas, r) {
  const pasos = !r ? null : r.abre ? [] : camino(c, programas);
  if (!pasos) return;
  const filtros = pasos.map(filtroDe);
  for (const donde of r.rutas) {
    const alcanza = (nombre, rel) => r.alcanza(nombre, rel, donde) && filtros.every((f) => f(rel, `${donde}/${rel}`));
    for (const real of expandir(donde, c)) yield { donde, real, nivel: r.nivel, alcanza, copia: !!r.copia };
  }
}

/** La clave que un programa leería o copiaría sin nombrarla, como { donde, clave, copia }, o null. Solo si de verdad está en el disco. */
export function claveSinNombrar(c, programas) {
  const r = recorrido(c);
  if (!r || !algunaClave((n) => r.alcanza(n))) return null;
  for (const { donde, real, copia, nivel, alcanza } of carpetasQueAbre(c, programas, r)) {
    const clave = clavesDe(real, { nivel, alcanza });
    if (clave) return { donde, clave, copia };
  }
  return null;
}

/** Con la herramienta de buscar: los que pasan por sus comodines (glob), que ella parte por espacios y por comas fuera de llaves. Los que quitan no cuentan. */
export function deLaBusqueda(glob) {
  const si = String(glob ?? '')
    .split(/\s+/)
    .flatMap((g) => (/\{.*\}/.test(g) ? sinLlaves(g) : g.split(',')))
    .filter((g) => g && !g.startsWith('!'));
  const pasa = colador(si);
  return { si, pasa: (nombre, rel) => pasa(nombre, rel, `/${rel}`) };
}
