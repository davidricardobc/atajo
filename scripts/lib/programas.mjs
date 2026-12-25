// Qué correría un comando: cada programa con sus palabras, también lo que va entre comillas para otra consola, en un heredoc
// o dentro de un código corto, desde qué carpeta corre cada uno y a dónde lleva archivos. No corre nada.
// Lo usan la guardia y lib/lecturas.mjs.

import path from 'node:path';
import {
  leerComandos,
  rutaReal,
  esCarpeta,
  aTiempo,
  BARRA,
  TIPO,
  OPERADOR,
  CON_VALOR_PS,
  Demasiado,
} from './consola.mjs';

const HUECO = '\u0001'; // un espacio dentro de comillas: lo citado cuenta como una sola palabra
export const LECTORES =
  /^(?:cat|type|gc|get-content|head|tail|less|more|cp|copy|mv|move|copy-item|cpi|move-item|base64|xxd|od|strings|openssl|source|\.)$/;

export const limpia = (p) => p.replaceAll(BARRA, '\\');
// Un comando de verdad no llega ni cerca. Uno hecho para cansar a la guardia no se revisa a medias: se pregunta.
const TOPE_PARTES = 5000;
const TOPE_TUBERIA = 100;
const TOPE_VALOR = 2000; // lo que hay en una variable: más largo no es una ruta ni una opción
const demasiado = () => new Demasiado('el comando trae demasiadas partes para revisarlas todas');
export const comoRuta = (p) => p.replace(/\u0002(?=[\w.])/g, '/').replaceAll(BARRA, '');
export const nombreDe = (p) =>
  path.posix
    .basename(limpia(p).replace(/\\/g, '/'))
    .replace(/\.(?:exe|cmd)$/i, '')
    .toLowerCase();

// git con opciones globales antes de la orden: git -C x push, git -P push, git --git-dir .git push.
const CON_CARPETA = 'git-dir|work-tree|namespace|exec-path|super-prefix|config-env|attr-source';
export const GIT = String.raw`git(?:\s+(?:-[Cc]\s+\S+|-[pP]|--(?:${CON_CARPETA})(?:=|\s+)\S+|--(?!(?:${CON_CARPETA})(?![\w-]))[a-z][\w-]*(?:=\S*)?))*\s+`;

/** ¿El programa lleva alguna de estas opciones? tiene(c, '-[a-z]*r|--recursive') */
export const tiene = (c, opciones, banderas = '') =>
  new RegExp(String.raw`\s(?:${opciones})(?=[\s=:]|$)`, banderas).test(c.linea);

// Palabras que van antes del programa y no cambian lo que hace: if [ -f x ], sudo rm, X=1 node.
const ANTES =
  /^(?:if|elif|elseif|while|until|then|else|do|!|-not|time|sudo|command|exec|builtin|nohup|env|\w+\+?=[\s\S]*)$/i;
const CONSOLA = /^(?:bash|sh|zsh|dash|ksh|fish|cmd|powershell|pwsh|eval|iex|invoke-expression)$/;
const DE_POWERSHELL = /^(?:powershell|pwsh|iex|invoke-expression)$|scriptblock\]::create$/;
const INTERPRETE = /^(?:node|nodejs|deno|bun|tsx|python[\d.]*|pythonw|py|ruby|perl|php|osascript|g?awk)$/;
const LLAMA_A_OTRO =
  /\b(?:system|popen|run|call|check_call|check_output|getoutput|exec|execSync|execFile|execFileSync|spawn|spawnSync|shell_exec|passthru)\s*\(([^)]*)/gi;
export const LITERAL = /(['"`])((?:\\[\s\S]|(?!\1)[^\\])*)\1/g;
// Escriben un texto, o lo guardan en un archivo. No es un comando, salvo que después alguien lo corra.
const DICEN = /^(?:echo|printf|write-output|set-content|sc|add-content|ac|out-file|tee-object|new-item|ni)$/;
const GUARDAN = /^(?:tee|tee-object|set-content|sc|add-content|ac|out-file|new-item|ni)$/;
const GUARDA_NET = /(?:\.|::)(?:write|append)\w*$/; // [IO.File]::WriteAllText('x.ps1', …)
const LLEVAN = /^(?:cp|copy|copy-item|cpi|mv|move|move-item|mi|ren|rename-item|rni|ln|install)$/;
const LLENAN = /^(?:export|local|declare|typeset|readonly)$/;
const LEEN = /^(?:read|unset|mapfile|readarray|getopts)$/;
// Estos no corren lo que reciben: buscan, muestran o solo llevan un mensaje.
export const NO_CORREN =
  /^(?:echo|printf|tee|tee-object|set-content|sc|add-content|ac|out-file|cat|type|head|tail|less|more|ls|ll|dir|stat|file|wc|cd|pushd|mkdir|touch|code|which|where|man|e?grep|fgrep|rg|ag|ack|findstr|jq|yq|sed|g?awk|cut|tr|sort|uniq|diff|curl|wget|claude|codex|get-\w+|gc|gci|gi|test-path|set-location|sl|new-item|ni|select-\w+|sls|write-\w+|where-object|read-host|throw|export|local|declare|typeset|readonly|\$.*|)$/;

// git y gh reciben muchos textos que no corren (un mensaje, lo que se busca). Solo estos usos los llevan a una consola.
const correTextos = (c) => {
  if (c.programa === 'git') return /\s(?:-c|config|rebase|bisect|filter-branch|submodule)(?=\s)/.test(c.linea);
  if (/^(?:gh|glab)$/.test(c.programa)) return /\salias\s/.test(c.linea);
  return !NO_CORREN.test(c.programa);
};

const ES_VARIABLE = new RegExp(String.raw`^${TIPO}\$(?:\{([\w:]+)\}|([\w:]+))$`);
/** El nombre de la variable de PowerShell que es una palabra, o null: $x, ${x}, [string]$x. */
export function variableDe(palabra) {
  const [, a, b] = ES_VARIABLE.exec(palabra ?? '') ?? [];
  return (a ?? b)?.toLowerCase() ?? null;
}

const preparar = (c, ps) => {
  if (c.linea !== undefined) return;
  const p = c.palabras.map(limpia);
  let k = p.findIndex((x) => !ANTES.test(x));
  c.asignado = variableDe(p[k]) !== null && /^(?:(?:[-+*/%]|\?\?)?=|in)$/i.test(p[k + 1] ?? ''); // $x = Test-Path .env; foreach ($f in gci)
  if (c.asignado) k += 2;
  c.desde = k === -1 ? p.length : k;
  // En PowerShell un texto, $x.y o $x -replace 'a','b' es un valor: sale tal cual, como con echo. Solo corre con un & antes.
  const primera = p[k] ?? '';
  const llena = /^\$[^\s,=]*\+?=/.test(primera) || /^\+?=/.test(p[k + 1] ?? ''); // $x.y = '.env'
  c.expresion =
    ps &&
    !c.asignado &&
    !c.llamado &&
    !llena &&
    (c.citadas.has(k) || primera.startsWith('$') || (primera !== '%' && OPERADOR.test(primera)));
  c.programa = c.expresion || (c.asignado && c.citadas.has(k)) ? '' : nombreDe(p[c.desde] ?? ''); // $x = 'un texto' tampoco corre nada
  c.linea = [c.programa, ...p.slice(c.desde + 1)].map((x) => x.replace(/\s/g, HUECO)).join(' ');
  Object.assign(c, { ps, codigo: '', deCodigo: new Set() });
};

// ---------- Quién le pasa qué a quién ----------

export const despuesDe = (c) => {
  const l = [];
  for (let x = c.pasa; x; x = x.pasa) if (l.push(x) > TOPE_TUBERIA) throw demasiado();
  return l;
};
/** Los programas que tienen a este adentro: en iex ('git push'), el iex. Más de cien, uno dentro de otro, no los hay. */
const rodean = (c) => {
  const l = [];
  for (let x = c.dentro; x && l.length < TOPE_TUBERIA; x = x.dentro) l.push(x);
  return l;
};

const esConsola = (w) => {
  const n = nombreDe(w);
  return CONSOLA.test(n) || /^(?:ssh|wsl)$|scriptblock\]::create$/.test(n);
};
const esInterprete = (w) => INTERPRETE.test(nombreDe(w));
/** La consola, o el intérprete, que hay en un programa: docker exec x bash. En grep bash x.sh no hay ninguna. */
const laQueCorre = (c, es) => (NO_CORREN.test(c.programa) ? undefined : c.palabras.find(es));

/** En qué palabra empieza el código que se le da a una consola, y si es de PowerShell: bash -c "…", cmd /c …, eval …. O null. */
function codigoDado(p) {
  const k = p.findIndex((x) => CONSOLA.test(nombreDe(x)));
  if (k === -1) return null;
  const ps = DE_POWERSHELL.test(nombreDe(p[k]));
  if (/^(?:eval|iex|invoke-expression)$/.test(nombreDe(p[k])))
    return { en: /^-com\w*$/i.test(p[k + 1] ?? '') ? k + 2 : k + 1, ps };
  const b = p.findIndex((x, j) => j > k && /^(?:-[a-z]*c|-com\w*|\/{1,2}[ck]|--command)$/i.test(x));
  return b === -1 ? null : { en: b + 1, ps };
}
const CODIGO_CORTO = /^(?:-[a-z]*[ecpr]|--eval|--print)$/i; // node -e "…", python -c "…"

/** ¿Un programa corre lo que le da el que lleva adentro? eval "$(…)", iex (…), ssh x "$(…)", node -e "$(…)", bash <(…). Con bash x.sh "$(…)" solo es un dato. */
function correLoQueLeDan(c, adentro) {
  const p = c.palabras.map(limpia);
  return (
    codigoDado(p) !== null ||
    p.some((w) => /^(?:ssh|wsl)$|scriptblock\]::create$/.test(nombreDe(w))) ||
    (p.some(esInterprete) && p.some((w) => CODIGO_CORTO.test(w))) ||
    (!c.ps && !!adentro.enGrupo && (p.some(esConsola) || /^(?:source|\.)$/.test(c.programa)))
  );
}

/** A dónde va lo que dice un programa, si allá lo pueden correr: los que siguen en la tubería y los que lo llevan adentro. */
function vaA(c) {
  if (!c.vaA) {
    c.vaA = despuesDe(c);
    let adentro = c;
    for (const x of rodean(c)) {
      c.vaA.push(...(correLoQueLeDan(x, adentro) ? [x] : []), ...despuesDe(x));
      adentro = x;
    }
  }
  return c.vaA;
}

/** Lo que dice un programa: un heredoc, echo … o, en PowerShell, un valor suelto. Allá cada parte de una lista es una línea. */
function loQueDice(c) {
  if (c.datos || !(c.expresion || DICEN.test(c.programa))) return c.datos;
  const desde = c.expresion ? c.desde : c.desde + 1;
  const partes = c.palabras
    .slice(desde)
    .filter((w, j) => c.citadas.has(desde + j) || !(c.ps ? /^-/ : /^-[neE]+$/).test(w))
    .map(limpia);
  return partes.join(c.ps || GUARDAN.test(c.programa) ? '\n' : ' ').replace(/\\n/g, '\n');
}

/** En git y gh, lo que sigue a -m, --body y parecidos es un mensaje: ni archivo ni comando. */
export function esMensaje(c, j) {
  if (!/^(?:git|gh|glab)$/.test(c.programa)) return false;
  const antes = limpia(c.palabras[j - 1] ?? '');
  if (
    c.programa === 'git' &&
    /^-[SG]/.test(/^-[SG]$/.test(antes) ? antes : c.palabras[j]) &&
    /\s(?:log|diff|show)\s/.test(c.linea)
  )
    return true; // git log -S texto
  if (/^--(?:message|body|title|notes|description|subject|grep|author|format|pretty|jq|template|search)$/.test(antes))
    return true;
  if (/^-[a-z]*m$/.test(antes)) return /\s(?:commit|tag|merge|notes|stash)(?:\s|$)/.test(c.linea);
  if (/^-[btnqf]$/.test(antes)) return c.programa !== 'git'; // -F sí es un archivo
  return c.textos.has(j) && /\s/.test(c.palabras[j]) && /^(?:-m|--[a-z-]+=|\w+=)/.test(c.palabras[j]);
}

// ---------- Lo que se guarda y después se corre ----------

const USOS = /\$(?:(\w+)|\{(\w+)([^{}]*)\})/g; // $f, ${f}, ${f[@]}, ${f%.md}
const USOS_PS = /\$(?:((?:\w+:)?\w+)|\{([\w:]+)\})/g;
/** Dónde usa variables una palabra: { nombre, como, en, largo }. En PowerShell da lo mismo la mayúscula. */
const usos = (w, ps) =>
  [...w.matchAll(ps ? USOS_PS : USOS)].map((m) => ({
    nombre: ps ? (m[1] ?? m[2]).toLowerCase() : (m[1] ?? m[2]),
    como: (!ps && m[3]) || '',
    en: m.index,
    largo: m[0].length,
  }));

/** Las variables que el comando corre como código: eval "$X", bash -c "$X", $x | iex, ssh servidor "$X". */
function lasQueCorren(programas) {
  const nombres = new Set();
  const suma = (palabras, ps) => {
    for (const w of palabras) for (const { nombre } of usos(w, ps)) nombres.add(nombre);
  };
  for (const c of programas) {
    const p = c.palabras.map(limpia);
    const dado = codigoDado(p)?.en ?? p.findIndex((w) => nombreDe(w) === 'ssh');
    if (dado !== -1) suma(c.palabras.slice(dado), c.ps);
    if (c.datos && laQueCorre(c, esConsola)) suma([c.datos], c.ps); // bash <<< "$X"
    if (vaA(c).some((x) => laQueCorre(x, esConsola))) suma(c.palabras, c.ps);
  }
  return nombres;
}

/** Las variables que llena un programa y lo que les guarda: [[nombre, en qué palabra, texto]]. */
function guardadosEn(c) {
  if (c.ps)
    return c.asignado
      ? c.palabras.slice(c.desde).map((w, j) => [variableDe(c.palabras[c.desde - 2]), c.desde + j, w])
      : [];
  return (LLENAN.test(c.programa) ? c.palabras : c.palabras.slice(0, c.desde)).flatMap((w, j) => {
    const m = /^(\w+)\+?=([\s\S]*)$/.exec(w);
    return m ? [[m[1], j, m[2]]] : [];
  });
}

// Corren el archivo que se les nombra, además de las consolas y los intérpretes.
const ABREN_Y_CORREN = /^(?:source|\.|call|start|start-process|saps|start-job|invoke-item|ii|invoke-command|icm)$/;
const correArchivos = (c) => ABREN_Y_CORREN.test(c.programa) || !!laQueCorre(c, (w) => esConsola(w) || esInterprete(w));

/**
 * Qué programa corre después lo que otro guarda en un archivo: cat > x.sh <<… ; bash x.sh. También si lo copia con otro
 * nombre, o si otro lo lee para una consola: cat x.sh | bash. Devuelve un Map de cada uno a { por, nombre, suelto, ps }.
 */
function quienesCorren(programas) {
  const quien = new Map();
  const guarda = (x) => GUARDAN.test(x.programa) || GUARDA_NET.test(x.programa);
  if (!programas.some((x) => x.destinos.length || guarda(x))) return quien;
  const nombra = new Map(programas.map((c) => [c, new Set()])); // los nombres que hay en cada programa, también en sus paréntesis
  for (const c of programas) {
    const suyos = c.palabras
      .filter((w, j) => j >= c.desde + !c.expresion && (c.citadas.has(j) || !w.startsWith('-')))
      .map(nombreDe);
    for (const x of [c, ...rodean(c)]) for (const n of suyos) nombra.get(x)?.add(n);
  }
  const escrito = new Map(); // archivo → los programas que dijeron lo que tiene
  const anota = (archivo, c) => {
    if (!escrito.has(archivo)) escrito.set(archivo, new Set());
    escrito.get(archivo).add(c);
  };
  for (const x of programas) {
    aTiempo();
    const suelto = escrito.has(x.programa);
    const lee = suelto
      ? [x.programa]
      : [...nombra.get(x)].flatMap((n) => [n, ...n.split(/[\s,]+/)]).filter((n) => escrito.has(n)); // '-File x.ps1'
    const por = suelto ? x : lee.length ? [x, ...vaA(x)].find(correArchivos) : null;
    if (por)
      for (const n of lee)
        for (const c of escrito.get(n))
          if (!quien.has(c))
            quien.set(c, { por, nombre: n, suelto: suelto || ABREN_Y_CORREN.test(por.programa), ps: /\.ps1$/.test(n) });
    if (LLEVAN.test(x.programa))
      for (const n of lee)
        for (const c of [...escrito.get(n)]) {
          aTiempo();
          for (const otro of nombra.get(x)) anota(otro, c);
        }
    for (const w of [x, ...rodean(x)].flatMap((y) => [y, ...despuesDe(y)])) {
      for (const n of [...w.destinos.map(nombreDe), ...(guarda(w) ? (nombra.get(w) ?? []) : [])]) anota(n, x);
    }
  }
  return quien;
}

const DE_OTRO_LENGUAJE = /\.(?:[cm]?[jt]sx?|py|rb|php|json|css|html?|sql|md|ya?ml)$/;
/**
 * bash correr.sh prueba.mts: la prueba es un dato de correr.sh, y si alguien la corre es con su lenguaje. En bash
 * prueba.mts no: ahí la lee la consola, renglón por renglón.
 */
function esDatoDeUnScript({ por, nombre }) {
  if (!DE_OTRO_LENGUAJE.test(nombre)) return false;
  const p = por.palabras.map(limpia);
  const suGuion = (j) => {
    for (; /^[-+]/.test(p[j] ?? ''); j++) if (/^[-+](?:[a-z]*o|-rcfile|-init-file)$/i.test(p[j])) j++; // -o pipefail
    return nombreDe(p[j] ?? '');
  };
  const consolas = [...p.keys()].filter((k) => /^(?:ba|da|fi|k|z)?sh$/.test(nombreDe(p[k])));
  return consolas.length > 0 && consolas.every((k) => suGuion(k + 1) !== nombre);
}

/** Lo que un programa le pasa a otra consola para que lo corra. Devuelve [[código, si es de PowerShell, si puede ser solo una frase]] y marca esas palabras. */
function codigoDe(c, corren, quien) {
  const p = c.palabras.map(limpia);
  const codigos = [];

  // bash -c "…", powershell -Command "…", cmd /c …, eval …, también detrás de otro programa: docker exec x sh -c "…"
  const dado = codigoDado(p);
  if (dado && dado.en < p.length) {
    codigos.push([
      p
        .slice(dado.en)
        .map((w, j) => (c.comas.has(dado.en + j) ? `${w},` : w))
        .join(' '),
      dado.ps,
    ]);
    for (let j = dado.en; j < p.length; j++) c.deCodigo.add(j);
  }
  // git submodule foreach … y git bisect run …: lo que sigue es otro comando.
  if (c.programa === 'git')
    for (const [orden, corre] of [
      ['submodule', 'foreach'],
      ['bisect', 'run'],
    ]) {
      const j = p.includes(orden) ? p.indexOf(corre, p.indexOf(orden) + 1) : -1;
      if (j !== -1)
        codigos.push([
          p
            .slice(j + 1)
            .filter((w, n) => n || !/^(?:-q|--quiet|--recursive)$/.test(w))
            .join(' '),
          false,
        ]);
    }
  // Un texto que llega a una consola: por la tubería, en un heredoc, en una variable, o en un archivo que este mismo comando corre después.
  const dice = loQueDice(c);
  if (dice) {
    const corre = quien.get(c);
    const van = [...(c.datos ? [c] : []), ...vaA(c), ...(corre ? [corre.por] : [])];
    const esDato = !!corre && !corre.suelto && esDatoDeUnScript(corre);
    const consola = van.map((x) => (esDato && x === corre.por ? undefined : laQueCorre(x, esConsola))).find(Boolean);
    const enVariable = rodean(c).some((x) => guardadosEn(x).some(([nombre]) => corren.has(nombre))); // X=$(cat <<…); eval "$X"
    if (consola || corre?.suelto || enVariable)
      codigos.push([dice, DE_POWERSHELL.test(nombreDe(consola ?? '')) || !!corre?.ps || (enVariable && c.ps)]);
    if (esDato || van.some((x) => laQueCorre(x, esInterprete))) c.codigo += dice;
  }

  // node -e, python -c: el código no son palabras sueltas, pero puede llamar a otro programa.
  const n = INTERPRETE.test(c.programa)
    ? c.desde
    : NO_CORREN.test(c.programa) || LECTORES.test(c.programa)
      ? -1
      : p.findIndex(esInterprete);
  if (n !== -1) {
    const esAwk = /awk$/.test(nombreDe(p[n]));
    const guion = esAwk ? p.findIndex((x, j) => j > n && c.textos.has(j) && !x.startsWith('-')) : -1;
    for (let j = n + 1; j < p.length; j++)
      if (j === guion || (!esAwk && j > n + 1 && CODIGO_CORTO.test(p[j - 1]))) {
        c.codigo += `${p[j]}\n`;
        c.deCodigo.add(j);
      }
  }
  for (const m of c.codigo.matchAll(LLAMA_A_OTRO))
    codigos.push([[...m[1].matchAll(LITERAL)].map((l) => l[2]).join(' '), false]);

  // Un texto guardado en una variable solo corre si este mismo comando se la pasa después a una consola: X='…'; eval "$X".
  if (corren.size)
    for (const [nombre, j, texto] of guardadosEn(c))
      if (corren.has(nombre) && c.textos.has(j)) codigos.push([limpia(texto), c.ps]);
  // Un texto con espacios para un programa que no conocemos puede ser un comando, ssh servidor "cat .env", o una frase, node avisar.mjs "falta el .env".
  const quizasFrase = !/^(?:git|gh|glab)$/.test(c.programa) && !p.some(esConsola);
  if (correTextos(c))
    for (const j of c.textos)
      if (/\s/.test(p[j]) && !c.deCodigo.has(j) && !c.puestas?.has(j) && !esMensaje(c, j))
        codigos.push([p[j].replace(/^(?:[-\w.]+\+?=)?!?/, ''), c.ps, quizasFrase, j]); // --exec="cat .env", alias.x="!cat .env"
  return codigos;
}

// ---------- A dónde lleva y qué escribe ----------

/**
 * Los argumentos de un programa de PowerShell, en orden: [opción o null, qué palabras son su valor, valor pegado].
 * a, b es un solo valor de dos palabras. Un paréntesis que no se sabe qué da es un valor sin palabras.
 */
function argumentosPs(c, llevaValor) {
  const parentesis = new Set((c.hijos ?? []).filter((x) => x.enGrupo === ')' && !x.pegado).map((x) => x.en));
  const salen = [];
  let espera = null; // la opción que todavía no tiene su valor
  for (let j = c.desde + 1; j <= c.palabras.length; j++) {
    if (parentesis.has(j)) {
      if (!espera) salen.push([null, []]);
      espera = null;
      if (c.valores.has(j) && c.palabras[j].startsWith('.')) continue; // (Get-Item x).Name
    }
    if (j === c.palabras.length) break;
    // -Path:x trae el valor pegado. Un texto entre comillas que empieza por guion no es una opción.
    const [, opcion, pegado] =
      (!c.citadas.has(j) && /^(-[a-z]\w*)(?::([\s\S]*))?$/i.exec(comoRuta(c.palabras[j]))) || [];
    if (opcion) {
      const uno = [opcion, pegado === undefined ? [] : [j], pegado];
      salen.push(uno);
      espera = pegado === undefined && llevaValor(opcion) ? uno : null;
      continue;
    }
    const lista = [j];
    while (c.comas.has(j) && j + 1 < c.palabras.length) lista.push(++j);
    if (espera) espera[1] = lista;
    else salen.push([null, lista]);
    espera = null;
  }
  return salen;
}

/** Lo que le llega a un Copy-Item por la tubería: las rutas que lista el primero, o '$' si no se sabe. */
function loQueLlega(c) {
  let x = c.recibe;
  for (let n = 0; x.recibe; x = x.recibe) if (++n > TOPE_TUBERIA) throw demasiado();
  if (x.expresion) return { de: x.palabras };
  if (!/^(?:get-childitem|gci|dir|ls|get-item|gi|resolve-path)$/.test(x.programa)) return { de: ['$'] };
  const { de } = traslado(x);
  return { de: de.length ? de : ['.'], lista: !/^(?:get-item|gi|resolve-path)$/.test(x.programa) };
}

/**
 * De dónde a dónde lleva archivos un cp, mv, ln, Copy-Item, Move-Item o parecido: { de, a, sabidas, justo, lista }.
 * a es null si no lo dice, y empieza por $ si depende de otro programa. sabidas: las que puede ser, con lo que el mismo comando guardó en sus variables.
 * justo: `a` es el nombre que queda, aunque ya exista una carpeta con ese nombre.
 * lista: de una carpeta no la lleva a ella, sino lo que tiene adentro: gci x | Copy-Item -Destination y.
 */
export function traslado(c) {
  const p = c.palabras.map((w) => comoRuta(w).replace(/\\/g, '/'));
  const deOtro = (j) => c.hijos?.some((x) => !x.enGrupo && x.en === j);
  // "$(mktemp -d)/x" no se sabe en qué carpeta queda. "archivo/$(date +%F)" sí.
  const destino = (j) => (j === undefined ? '$' : deOtro(j) && /^(?:\/|$)/.test(p[j]) ? `$${p[j]}` : p[j]);
  const de = [];
  const sueltas = []; // de cada una, qué palabras son
  let a = null;
  let justo = false;
  if (c.ps) {
    const RUTAS = /^-(?:pat|path|lit\w*|psp\w*|lp)$/i;
    const HACIA = /^-(?:des|new)\w*$/i;
    for (const [opcion, suyas, pegado] of argumentosPs(
      c,
      (o) => RUTAS.test(o) || HACIA.test(o) || CON_VALOR_PS.test(o),
    )) {
      if (!opcion) sueltas.push(suyas);
      else if (HACIA.test(opcion)) a = pegado ?? destino(suyas[0]);
      else if (RUTAS.test(opcion)) de.push(...(pegado === undefined ? suyas.map((j) => p[j]) : [pegado]));
    }
    if (a === null && sueltas.length > (de.length ? 0 : 1)) a = destino(sueltas.splice(de.length ? 0 : 1, 1)[0][0]);
  } else {
    for (let j = c.desde + 1; j < p.length; j++) {
      const w = p[j];
      if (w === '--') {
        while (++j < p.length) sueltas.push([j]);
        break;
      }
      const carpeta = /^(?:--t[a-z-]*(?:=(.*))?|-(?!-)[^\sStmog]*t(.*))$/.exec(w); // -t x, -tx, -rt x, --target-directory=x
      if (carpeta) a = (carpeta[1] ?? carpeta[2]) || (deOtro(j) ? '$' : ++j < p.length ? destino(j) : null);
      else if (/^-(?:\w*S|[mog])$/.test(w))
        j++; // cp -S .bak, install -m 755
      else if (/^(?:-(?!-)\w*T\w*|--no-t[a-z-]*)$/.test(w)) justo = true;
      else if (!w.startsWith('-') || w === '-') sueltas.push([j]);
    }
    if (a === null && sueltas.length > 1) a = destino(sueltas.pop()[0]);
    if (a === null && c.programa === 'ln' && sueltas.length) a = '.';
  }
  de.push(...sueltas.flatMap((l) => (l.length ? l.map((j) => p[j]) : ['$'])));
  const llega = c.ps && c.recibe && a !== null && !de.length ? loQueLlega(c) : null;
  if (llega) de.push(...llega.de);
  const todas = c.ps ? de.filter(Boolean) : de;
  if (a !== null && /^(?:ren|rename-item|rni)$/.test(c.programa)) {
    a = path.posix.join(path.posix.dirname(todas[0] ?? '.'), /[$`]/.test(a) ? '_' : a);
    justo = true;
  } // cambia el nombre, no la carpeta
  return { de: todas, a, sabidas: a === null ? [] : conValores(a, c.sabe, c.ps), justo, lista: !!llega?.lista };
}

// Las opciones de Set-Content y parecidos que no llevan valor: -PassThru no es -Path, ni -Verbose es -Value.
const SIN_VALOR_PS = /^-(?:fo\w*|pas\w*|no\w*|con\w*|wh\w*|wi|ver\w*|vb|deb\w*|db|app\w*|asb\w*|us\w*)$/i;

/**
 * En un programa de PowerShell que escribe un archivo, qué palabras son la ruta y cuáles el texto (sus posiciones).
 * conRuta: dice dónde escribir. Si no, escribe en los archivos que le llegan: Get-Item x | Set-Content -Value y.
 */
export function queEscribe(c) {
  const ruta = [];
  const texto = [];
  const sueltas = [];
  const dadas = new Set();
  for (const [opcion, suyas] of argumentosPs(c, (o) => !SIN_VALOR_PS.test(o))) {
    if (!opcion) {
      sueltas.push(suyas);
      continue;
    }
    const es = /^-(?:pat|path|lit\w*|psp\w*|lp|filep\w*)$/i.test(opcion)
      ? ruta
      : /^-(?:v|va\w*|inp\w*)$/i.test(opcion)
        ? texto
        : [];
    dadas.add(es);
    es.push(...suyas);
  }
  const faltan = [ruta, ...(/^(?:out-file|tee-object)$/.test(c.programa) ? [] : [texto])].filter((x) => !dadas.has(x));
  sueltas.forEach((l, n) => faltan[n]?.push(...l));
  return { ruta, texto, conRuta: dadas.has(ruta) || (faltan[0] === ruta && sueltas.length > 0) };
}

// ---------- Lo que hay en las variables ----------

/** Cambia las palabras de un programa: por cada una, las que quedan en su lugar. Lo que se sabía de ella pasa a las nuevas. */
function rehacer(c, nuevas) {
  const palabras = [];
  const marcas = Object.fromEntries(
    ['textos', 'citadas', 'comas', 'entradas', 'valores', 'puestas'].map((m) => [m, new Set()]),
  );
  c.lugares = nuevas.map((partes, j) => {
    const lugar = palabras.length;
    partes.forEach((w, n) => {
      for (const m of Object.keys(marcas)) if (c[m]?.has(j)) marcas[m].add(palabras.length);
      if (c.ps && n < partes.length - 1) marcas.comas.add(palabras.length); // allá, una lista en una variable es un solo valor
      palabras.push(w);
    });
    return lugar;
  });
  c.lugares.push(palabras.length);
  Object.assign(c, marcas, { palabras, linea: undefined });
  if (c.ps)
    for (const j of c.puestas) {
      c.textos.add(j);
      c.citadas.add(j);
    }
  preparar(c, c.ps);
}

// ${f%.md} es f sin esa cola, y ${f##*/}, sin la carpeta. Las demás formas se leen como f.
const segun = (x, como) => {
  const cola = /^%%?([^*?[\]]+)$/.exec(como)?.[1];
  return como === '##*/' ? x.split('/').at(-1) : cola && x.endsWith(cola) ? x.slice(0, -cola.length) : x;
};
/** Una palabra con los valores que se saben. Son varias si la variable es una lista: for f in a b. */
function conValores(palabra, sabe, ps) {
  let salen = [''];
  let desde = 0;
  for (const { nombre, como, en, largo } of usos(palabra, ps)) {
    aTiempo();
    const vale = sabe.get(nombre)?.map((x) => segun(x, como)) ?? [palabra.slice(en, en + largo)];
    const antes = palabra.slice(desde, en);
    salen = salen.flatMap((s) => vale.map((x) => s + antes + x)).slice(0, 64);
    if (salen[0].length > TOPE_VALOR * 10) throw demasiado();
    desde = en + largo;
  }
  return salen.map((s) => s + palabra.slice(desde));
}

/** Deja las palabras de un programa como si lo que hay en sus variables estuviera escrito. En Bash, sin comillas, un valor con espacios son varias palabras. */
function ponerValores(c, sabe) {
  c.puestas = new Set();
  const nuevas = c.palabras.map((w, j) => {
    if (!w.includes('$') || (c.ps && ((c.asignado && j < c.desde) || (c.valores.has(j) && /^\$\w+[.[(]/.test(w)))))
      return [w]; // $x.key es un dato de $x
    const salen = conValores(w, sabe, c.ps);
    if (salen.length === 1 && salen[0] === w) return [w];
    c.puestas.add(j);
    const separa = !c.ps && !c.textos.has(j) && !/^\w+\+?=/.test(w);
    return separa ? salen.flatMap((s) => s.split(/\s+/).filter(Boolean)) : salen;
  });
  if (c.puestas.size) rehacer(c, nuevas);
  const [destinos, agregan] = [c.destinos, c.agregan];
  Object.assign(c, { destinos: [], agregan: new Set() });
  destinos.forEach((w, j) => {
    for (const x of conValores(w, sabe, c.ps)) {
      if (agregan.has(j)) c.agregan.add(c.destinos.length);
      c.destinos.push(x);
    }
  });
}

/** Lo que queda en una variable de PowerShell, como lista, o null si no se sabe: 'x'; 'a', 'b'; 'a' + 'b'; @('a', 'b'); Join-Path a b. */
function valorDe(c, k = c.desde) {
  const w = c.palabras.slice(k);
  const hijos = (c.hijos ?? []).filter((x) => x.en >= k);
  if (hijos.length && w.every((x) => x === '@'))
    return hijos.every((x) => x.enGrupo && x.expresion) ? hijos.flatMap((x) => valorDe(x) ?? []) : null;
  if (hijos.length && !c.comas.size) return null; // en una lista, lo que sí se sabe
  if (c.programa === 'join-path')
    return [
      w
        .slice(1)
        .filter((x) => !x.startsWith('-'))
        .join('/'),
    ];
  if (!c.citadas.has(k) && !/^[$\d]/.test(w[0] ?? '')) return null; // $x = un comando
  const lista = [''];
  for (let j = 0; j < w.length; j++) {
    lista.push(lista.pop() + w[j]);
    if (c.comas.has(k + j)) lista.push('');
    else if (j < w.length - 1 && w[++j] !== '+') return null; // otra cuenta
  }
  return lista;
}

/**
 * Lo que se sabe de las variables después de un programa: D=proyectos, export D=x, X=(a b), for f in a b, $d = 'x', $d += 'y'.
 * quiza: puede que no corra. Si la variable ya tenía algo, hay dos posibilidades: modo.antes dice con cuál quedarse. Anota en modo si supo alguna y si hay dos.
 */
function despues(c, sabe, quiza, modo) {
  const hijos = c.hijos ?? [];
  const nuevos = []; // [nombre, lo que queda o null si no se sabe, si se suma a lo que había]
  if (c.ps) {
    if (c.asignado) nuevos.push([variableDe(c.palabras[c.desde - 2]), valorDe(c), c.palabras[c.desde - 1] === '+=']);
  } else if (/^(?:for|select)$/.test(c.programa)) {
    nuevos.push([
      c.palabras[c.desde + 1],
      c.palabras[c.desde + 2] === 'in' && !hijos.length ? c.palabras.slice(c.desde + 3) : null,
    ]);
  } else if (LEEN.test(c.programa)) {
    for (const w of c.palabras.slice(c.desde + 1)) nuevos.push([w, null]);
  } else {
    for (const [nombre, j, texto] of guardadosEn(c)) {
      const suyos = hijos.filter((x) => x.en === j);
      const lista = suyos.length && suyos.every((x) => x.enGrupo) && !texto; // X=(a b)
      nuevos.push([
        nombre,
        lista ? suyos.flatMap((x) => x.palabras) : suyos.length ? null : [texto],
        /^\w+\+=/.test(c.palabras[j]),
      ]);
    }
  }
  if (!nuevos.length) return sabe;
  const ahora = new Map(sabe);
  for (const [nombre, dado, suma] of nuevos) {
    if (quiza && ahora.has(nombre)) {
      modo.hayDos = true;
      if (modo.antes) continue;
    }
    const antes = suma ? ahora.get(nombre) : [];
    const vale = dado?.flatMap((v) => conValores(v, sabe, c.ps));
    const suyo =
      vale && antes ? [...(antes.length && vale.length ? [antes.at(-1) + vale[0]] : []), ...antes, ...vale] : [];
    // $PWD es la carpeta de ahora, no la de cuando se use.
    const queda = suyo.map((v) =>
      /^\$(?:PWD|\{PWD\}|\{DEL_REPO\})(?![\w:])/i.test(v) ? (rutaReal(comoRuta(v), c.carpeta) ?? v) : v,
    );
    if (queda.length && queda.join('').length <= TOPE_VALOR) {
      ahora.set(nombre, queda);
      modo.supo = true;
    } else ahora.delete(nombre);
  }
  return ahora;
}

const CAMBIA_DE_CARPETA = /^(?:cd|chdir|pushd|popd|set-location|sl|push-location|pop-location)$/;
const NO_CREAN =
  /^(?:echo|printf|ls|ll|dir|test|\[{1,2}|stat|cat|export|local|declare|typeset|readonly|test-path|get-\w+|gci|gi|write-\w+|)$/;
/** ¿Un cd a esa carpeta falla? No está, y nada de lo que corre antes la pudo crear. */
const noLlega = (carpeta, antes) => !!carpeta && !antes.includes(path.basename(carpeta)) && !esCarpeta(carpeta);

/**
 * Desde qué carpeta corre cada programa (un cd antes la cambia) y qué se sabe ahí de las variables. La carpeta es null si depende de una que no se conoce.
 * Si un cd falla, lo que sigue corre donde estaba: cd no-existe; rm -r perfil. Queda en modo.hayDos, y modo.antes lee el comando así.
 * modo.pone: además deja cada palabra como si lo que hay en sus variables estuviera escrito.
 */
function ubicar(programas, cwd, sabe, modo) {
  const carpetas = new Map(); // por consola: lo que va en ( … ) o en $( … ) tiene la suya
  const carpetaDe = (consola) => {
    for (let x = consola; x; x = x.padre) if (carpetas.has(x)) return carpetas.get(x);
    return cwd;
  };
  let previa = cwd;
  let ultima = '';
  let nombrado = '';
  let abiertos = 0; // cuántos if, for, while o case de Bash siguen abiertos
  for (const c of programas) {
    aTiempo();
    c.carpeta = carpetaDe(c.consola);
    if (!c.ps && ultima) c.palabras = c.palabras.map((w) => (w === '$_' ? ultima : w)); // test -f .env && cat $_
    c.en = c.dentro?.lugares?.[c.en] ?? c.en;
    if (modo.pone && sabe.size) ponerValores(c, sabe);
    const soloParaEl = c.desde < c.palabras.length && c.palabras.slice(0, c.desde).some((w) => /^\w+\+?=/.test(w)); // X=1 node a.js
    sabe = despues(
      c,
      sabe,
      abiertos > 0 || c.quiza || soloParaEl || c.enGrupo === '}' || c.consola !== programas[0].consola,
      modo,
    );
    c.sabe = sabe;
    if (!c.ps)
      for (const w of c.palabras.slice(0, c.desde + 1))
        abiertos += /^(?:if|for|while|until|select|case)$/.test(w) - /^(?:fi|done|esac)$/.test(w);
    ultima = c.palabras.at(-1);
    if (!CAMBIA_DE_CARPETA.test(c.programa)) {
      if (!NO_CREAN.test(c.programa)) nombrado += ` ${c.palabras.join(' ')}`;
      continue;
    }
    const a = c.palabras.slice(c.desde + 1).find((w) => w === '-' || !w.startsWith('-'));
    const nueva =
      a === '-' || /^pop/.test(c.programa) ? previa : rutaReal(a === undefined ? '~' : comoRuta(a), c.carpeta);
    if (noLlega(nueva, nombrado)) {
      modo.hayDos = true;
      if (modo.antes) continue;
    }
    previa = c.carpeta;
    carpetas.set(c.consola, nueva);
  }
}

// ---------- Leer un comando ----------

/** & (Get-Command git).Source push: el programa es lo que da el paréntesis. Se prueba con cada palabra que hay en él. */
function deUnParentesis(x) {
  if (x.enGrupo !== ')' || x.dicho || x.en !== 0 || !x.dentro.llamado) return [];
  return x.palabras.slice(0, 10).map((w) => {
    const c = { ...x.dentro };
    const [primera, ...resto] = c.palabras.map((p) => [p]);
    rehacer(
      c,
      primera && !(c.valores.has(0) && primera[0].startsWith('.')) ? [[w, ...primera], ...resto] : [[w], ...resto],
    );
    return c;
  });
}

/**
 * Los programas que correría un comando, también los que van entre comillas para otra consola o dentro de un código corto.
 * modo.pone: lo que el comando guarda en una variable se pone donde la usa. valores: lo que ya se sabe de ellas.
 */
function desarmar(comando, { ps, cwd, modo = {}, valores = new Map(), nivel = 0 }) {
  // Con demasiadas comillas dentro de comillas ya no se distingue: se quitan y todo se lee como comando.
  const alFondo = nivel > 4;
  let programas = leerComandos(alFondo ? comando.replace(/["'`]/g, ' ') : comando, ps);
  if (programas.length > TOPE_PARTES || programas.some((c) => c.palabras.length > TOPE_PARTES)) throw demasiado();
  for (const c of programas)
    for (const inicio of [c, c.recibe]) for (let x = inicio; x && x.linea === undefined; x = x.dentro) preparar(x, ps);
  for (const c of programas) {
    if (c.recibe) c.recibe.pasa ??= c;
    if (c.dentro && !c.dicho) (c.dentro.hijos ??= []).push(c); // los programas que le dan algo que no se sabe
  }
  if (ps) programas = programas.flatMap((c) => [c, ...deUnParentesis(c)]);
  ubicar(programas, cwd, valores, modo);
  if (alFondo) return programas;
  const corren = lasQueCorren(programas);
  const quien = quienesCorren(programas);
  const deAdentro = programas.flatMap((c) =>
    codigoDe(c, corren, quien).flatMap(([codigo, dePs, quizasFrase, palabra]) =>
      desarmar(codigo, {
        ps: dePs,
        cwd: c.carpeta,
        modo,
        valores: dePs === ps ? c.sabe : undefined,
        nivel: nivel + 1,
      }).map((x) => (x.dentro ? x : Object.assign(x, { dentro: c, deTexto: true, quizasFrase, deLaPalabra: palabra }))),
    ),
  );
  return [...programas, ...deAdentro];
}

/**
 * Las formas de leer un comando: con los valores que él mismo guarda en sus variables, si guarda alguno, y sin saber qué tienen.
 * Si un valor depende de un if o de un &&, o un cd va a una carpeta que no está, se lee con eso y sin eso. Quien decide se queda con la respuesta más estricta:
 * un valor puede no ser el que queda, así que saberlo sirve para ver más, nunca para dejar pasar.
 */
export function* lecturasDe(comando, ps, cwd) {
  const modo = { pone: true };
  yield desarmar(comando, { ps, cwd, modo });
  if (modo.hayDos) yield desarmar(comando, { ps, cwd, modo: { pone: true, antes: true } });
  if (modo.supo) yield desarmar(comando, { ps, cwd });
}
