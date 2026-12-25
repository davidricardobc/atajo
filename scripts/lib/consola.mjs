// Lee un comando como lo leería la consola: qué programas correría y con qué palabras. No corre nada.
// Lo usa la guardia para no confundir un texto con un comando, ni un comando con un texto.
//
// No conoce toda la gramática de Bash ni de PowerShell. Lo que no entiende o queda sin cerrar lo lee como
// comando, que es el lado seguro: a lo sumo revisa de más.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { di } from './idiomas.mjs';

/** En Bash, \x puede ser una carpeta de Windows o un carácter suelto: se deja esta marca y quien compara prueba las dos. */
export const BARRA = '\u0002';

// Nadie espera a la guardia: si revisar un comando toma más de esto, deja de mirar y se pregunta. Cuenta su propio trabajo y no el
// reloj, para no preguntar de más en un computador viejo o muy ocupado. El reloj solo manda cuando ya se acercan los 15 segundos del hook.
export class Demasiado extends Error {}
const DE_MAS_POR_RELOJ = 6000;
let hasta = Infinity;
let tope = Infinity;
let desde;
export const ponerTope = (ms) => {
  hasta = Date.now() + ms;
  tope = ms;
  desde = process.cpuUsage();
};
export function aTiempo() {
  const pasado = Date.now() - hasta;
  if (!(pasado > 0)) return;
  const { user, system } = process.cpuUsage(desde);
  if ((user + system) / 1000 > tope || pasado > DE_MAS_POR_RELOJ)
    throw new Demasiado(
      di('el comando es demasiado largo para revisarlo todo', 'the command is too long to check all of it'),
    );
}

const HEREDOC = /<<(-?)[ \t]*(?:'([^'\n]+)'|"([^"\n]+)"|(\\?)([^\s'"\\;|&<>()`$]+))/y;
const TEXTO_CON_ESCAPES = /\$'((?:[^'\\]|\\[\s\S])*)'/y; // $'…' de Bash
const CUENTA_VIEJA = /\$\[[^[\]$`\n]*\]/y; // $[1<<2]
const VARIABLE = /\$\{[^{}$`'"\s]*\}/y;
const CORRIENTE = /[^\s'"`\\$(){}<>|;&#@]+/y;
const CORRIENTE_PS = /[^\s'"`\\$(){}<>|;&#@,]+/y; // ahí la coma separa una lista
const SUSTITUCION = /\$\(((?:[^()]|\([^()]*\))*)\)|(?<!\\)`([^`]*)`/g;
// $(pwd) y $((Get-Location).Path) son la carpeta donde corre el comando. $(git rev-parse --show-toplevel), la del repositorio.
const AQUI =
  /\$\(\s*(?:pwd(?:\s+-[LPW]+)?|get-location|gl|\$pwd(?:\.path)?|\(\s*(?:pwd|get-location|gl|\$pwd)\s*\)(?:\.path)?)\s*\)/iy;
const DEL_REPO = /\$\(\s*git\s+rev-parse\s+--show-toplevel\s*\)/y;
// PowerShell: [string], [string[]] o [Collections.Generic.List[string]] antes de un valor, y sus operadores.
export const TIPO = String.raw`(?:\[[\w.]+(?:\[[\w.,]*\])?\])*`;
export const OPERADOR =
  /^(?:[-+*/%]?=|\?\?=?|[-+*/%]|\.\.|-(?:[ci]?(?:not)?(?:like|match|contains|in)|[ci]?(?:eq|ne|gt|ge|lt|le|replace|split)|join|and|or|xor|not|band|bor|bxor|bnot|shl|shr|is|isnot|as|f))$/i;
// En PowerShell, lo que sigue a estas opciones es su valor y no una ruta.
export const CON_VALOR_PS =
  /^-(?:filt\w*|inc\w*|exc\w*|dep\w*|attr\w*|pat(?!h$)\w*|enc\w*|context|credential|(?:from|to)session|e[av]|error\w*|w[av]|warning\w*|information\w*|o[vb]|out\w*)$/i;
const LLENA = new RegExp(String.raw`^(${TIPO}\$(?:[\w:]+|\{[\w:]+\}))((?:[-+*/%]|\?\?)?=)`); // $x='a'
const IGUAL = /^()((?:[-+*/%]|\?\?)?=)/; // $x ='a'
const ANTES_DE_VALOR = new RegExp(String.raw`^!*${TIPO}$`); // !$x, [int]$x

const enPunto = (patron, texto, i) => {
  patron.lastIndex = i;
  return patron.exec(texto);
};
/** \n es un salto y \x2e es un punto: $'\x2eenv' es .env */
const sinEscapes = (texto) =>
  texto.replace(
    /\\(?:x([\da-fA-F]{1,2})|u([\da-fA-F]{1,4})|U([\da-fA-F]{1,8})|([0-7]{1,3})|([\s\S]))/g,
    (_, x, u, U, octal, letra) =>
      letra
        ? ({ n: '\n', t: '\t', r: '\r' }[letra] ?? letra)
        : String.fromCodePoint(Math.min(octal ? parseInt(octal, 8) : parseInt(x ?? u ?? U, 16), 0x10ffff)),
  );
/** .{env,x} son dos palabras para Bash: .env y .x. El cupo evita que muchas llaves seguidas se multipliquen sin fin. */
export function sinLlaves(palabra, cupo = 64) {
  const m =
    cupo >= 2 && palabra.includes('{') && [...palabra.matchAll(/\{([^{}]*)\}/g)].find((x) => x[1].includes(','));
  if (!m) return [palabra];
  const opciones = m[1].split(',');
  return opciones.flatMap((x) =>
    sinLlaves(palabra.slice(0, m.index) + x + palabra.slice(m.index + m[0].length), cupo / opciones.length),
  );
}
/** Lo que da un paréntesis de PowerShell, si es una ruta que se sabe: (Join-Path a b) es a/b, (Get-Item a) es a y (Get-Location), la carpeta actual. */
function rutaQueDa(programas) {
  const c = programas.find((x) => x.palabras.length);
  if (!c || c.comas.size || programas.some((x) => x !== c && x.palabras.length && !x.dicho)) return null;
  if (/^(?:get-location|gl|pwd)$/i.test(c.palabras[0])) return '$PWD';
  if (!/^(?:join-path|get-item|gi|resolve-path|rvpa|convert-path|cvpa)$/i.test(c.palabras[0])) return null;
  return (
    c.palabras
      .filter((w, j) => j && (c.citadas.has(j) || !w.startsWith('-')) && !CON_VALOR_PS.test(c.palabras[j - 1]))
      .join('/') || null
  );
}
const finDeLinea = (texto, i) => {
  const f = texto.indexOf('\n', i);
  return f === -1 ? texto.length : f;
};

// //equipo/carpeta: preguntarle al disco por algo de otro equipo puede tardar más de lo que un hook espera.
export const esDeRed = (ruta) => /^[\\/]{2}/.test(ruta);
export const esCarpeta = (ruta) => {
  try {
    return !esDeRed(ruta) && fs.statSync(ruta).isDirectory();
  } catch {
    return false;
  }
};

const delRepo = (carpeta) => {
  let d = carpeta;
  while (!fs.existsSync(path.join(d, '.git'))) {
    if (d === path.dirname(d)) return carpeta;
    d = path.dirname(d);
  }
  return d;
};

const CONOCIDAS = [
  [/^(?:\$PWD|\$\{PWD\})(?:\.Path)?(?=\/|$)/i, (carpeta) => carpeta],
  [/^\$\{DEL_REPO\}(?=\/|$)/, (carpeta) => carpeta && delRepo(carpeta)],
  [/^(?:~|\$HOME|\$\{HOME\}|\$env:USERPROFILE)(?=\/|$)/i, () => os.homedir()],
  [
    /^(?:\$CLAUDE_PROJECT_DIR|\$\{CLAUDE_PROJECT_DIR\}|\$env:CLAUDE_PROJECT_DIR)(?=\/|$)/,
    () => process.env.CLAUDE_PROJECT_DIR,
  ],
];
/** La ruta de verdad a la que apunta una palabra, o null si depende de una variable que no se conoce. */
export function rutaReal(palabra, carpeta = process.cwd()) {
  let p = String(palabra).replace(/\\/g, '/');
  // El nombre de una carpeta que se conoce puede llevar un % o un $: lo que no se sabe se busca solo en lo que sigue.
  let desde = null;
  for (const [patron, cual] of CONOCIDAS) {
    const m = patron.exec(p);
    if (!m) continue;
    desde = cual(carpeta);
    if (!desde) return null;
    p = p.slice(m[0].length);
    break;
  }
  if (process.platform === 'win32' && !desde) p = p.replace(/^\/([a-z])(?=\/|$)/i, '$1:/'); // /c/proyecto, como la escribe Git Bash
  if (/[$`]|%\w[^%/]*%/.test(p) || (carpeta === null && !desde && !path.isAbsolute(p))) return null;
  return desde ? path.resolve(desde, `.${p}`) : path.resolve(carpeta ?? '/', p);
}

/**
 * Los programas que correría un comando, en orden. Cada uno es { palabras, textos, citadas, comas, entradas, valores, destinos, agregan, datos, recibe, dentro, en, enGrupo, pegado, dicho, llamado, quiza, consola }:
 *   textos: qué palabras llevan algo entre comillas (sus posiciones). citadas: cuáles empiezan con ellas.
 *   comas: en PowerShell a, b es una lista, un solo valor en dos palabras. Aquí van las que siguen en la próxima.
 *   entradas: qué palabras son el archivo que lee con <.
 *   valores: qué palabras empiezan por una variable o van pegadas a un grupo, como $x.key, [int]$x.key o (…).key en PowerShell.
 *   destinos: los archivos donde escribe, con > o >>. agregan: cuáles van con >>, que no borra lo que había.
 *   datos: el texto de un heredoc o de un <<<.
 *   recibe: el programa que le manda su salida por una tubería.
 *   dentro: el programa que usa su salida como argumento, como en cat $(ls).
 *   en: en qué palabra de ese programa va (su posición).
 *   enGrupo: va entre paréntesis o llaves de ese programa, como en Where-Object { … }. Dice con qué cierra: ) o }.
 *   pegado: esos paréntesis van pegados a una palabra: $x.Add(…), @(…). Si no, en PowerShell son un argumento más.
 *   dicho: lo que da ya está en las palabras de ese programa, porque es una ruta que se sabe: (Join-Path a b).
 *   llamado: en PowerShell lleva un & antes, que corre lo que diga un texto: & 'git.exe' push.
 *   quiza: va después de && o de ||: puede que no corra.
 *   monto: un $ con números que la consola va a cambiar por nada: "$150.000" le llega al programa como 50.000.
 *   consola: dónde corre. Un cd dentro de ( … ) o de $( … ) no cambia la carpeta de lo que sigue afuera.
 * ps: con las reglas de PowerShell, donde el escape es ` y no \.
 */
export function leerComandos(comando, ps = false, afuera = null) {
  // PowerShell acepta comillas tipográficas, y rayas en vez de guion: Remove-Item x –Recurse.
  const t = ps
    ? String(comando)
        .replace(/[‘’‚‛]/g, "'")
        .replace(/[“”„]/g, '"')
        .replace(/(?<=^|\s)[–—―](?=\w)/g, '-')
    : String(comando);
  const escape = ps ? '`' : '\\';
  const todos = [];
  const heredocs = []; // su texto empieza en la línea siguiente
  const sueltas = new Set(); // comillas que no cierran
  const primera = { padre: afuera };
  const corriente = ps ? CORRIENTE_PS : CORRIENTE;
  let cuentas = 0; // dentro de cuántos (( )) va
  let i = 0;

  const nuevo = (dentro, recibe, enGrupo, consola, pegado) => {
    aTiempo();
    const c = {
      palabras: [],
      textos: new Set(),
      citadas: new Set(),
      comas: new Set(),
      entradas: new Set(),
      valores: new Set(),
      destinos: [],
      agregan: new Set(),
      datos: '',
      dentro,
      en: dentro?.palabras.length ?? 0,
      recibe,
      enGrupo,
      pegado,
      conGrupo: false,
      llamado: false,
      quiza: false,
      consola,
    };
    todos.push(c);
    return c;
  };

  /** ¿En p hay un monto que la consola se va a comer? */
  const verMonto = (c, texto, p) => {
    c.monto ||= enPunto(/\$\d+(?:[.,]\d+)*/y, texto, p)?.[0] ?? '';
  };

  /** En un heredoc sin comillas y en un @" de PowerShell el texto no es comando, pero lo que va en $(…) sí corre. */
  const sustituciones = (texto, c) => {
    for (const m of texto.matchAll(ps ? /(?<!`)\$(?=\d)/g : /(?<!\\)\$(?=\d)/g)) verMonto(c, texto, m.index);
    for (const m of texto.matchAll(SUSTITUCION))
      for (const x of leerComandos(m[1] ?? m[2], ps, c.consola)) {
        x.dentro ??= c;
        todos.push(x);
      }
  };

  /** Lee lo que va en $( … ), también dentro de comillas. En $(( 1 << 2 )) el << es de la cuenta: no abre un heredoc. */
  const sustitucion = (c) => {
    const cuenta = !ps && t[i + 2] === '(';
    i += 2;
    cuentas += cuenta;
    leer(')', c);
    cuentas -= cuenta;
  };

  /** Si en i hay un $(…) que se sabe qué da, lo pasa y devuelve la variable que vale lo mismo. */
  const sabida = () => {
    const [m, vale] =
      [
        [AQUI, '$PWD'],
        [DEL_REPO, '${DEL_REPO}'],
      ]
        .map(([patron, x]) => [enPunto(patron, t, i), x])
        .find(([x]) => x) ?? [];
    if (m) i += m[0].length;
    return vale;
  };

  /** Lo que hay entre las comillas que abren en i, o null si no cierran. */
  const comillas = (c) => {
    const abre = i;
    const leidos = todos.length;
    const pendientes = [...heredocs];
    if (t[i] === "'") {
      const cierra = t.indexOf("'", i + 1);
      if (cierra === -1) return null;
      i = cierra + 1;
      return t.slice(abre + 1, cierra);
    }
    let dicho = '';
    i++;
    while (i < t.length) {
      if (t[i] === '"') {
        i++;
        return dicho;
      }
      if (t[i] === escape) {
        const x = t[i + 1] ?? '';
        if (ps || '"\\$`'.includes(x)) dicho += x;
        else if (x !== '\n') dicho += `\\${x}`;
        i += 2;
      } else if (t.startsWith('$(', i)) {
        const vale = sabida();
        if (vale) dicho += vale;
        else sustitucion(c);
      } else if (t[i] === '`') {
        i++;
        leer('`', c);
      } else {
        if (t[i] === '$') verMonto(c, t, i);
        dicho += t[i++];
      }
    }
    // No cierran: lo que se leyó adentro se vuelve a leer como comandos sueltos.
    i = abre;
    todos.length = leidos;
    heredocs.splice(0, heredocs.length, ...pendientes);
    return null;
  };

  /** Al terminar la línea, aparta el texto de los heredocs que abrió. Si uno no cierra, se lee como comandos. */
  const apartarHeredocs = () => {
    for (const { c, marca, tabs, literal } of heredocs.splice(0)) {
      aTiempo();
      for (let p = i; p < t.length; p = finDeLinea(t, p) + 1) {
        const linea = t.slice(p, finDeLinea(t, p)).replace(/\r$/, '');
        if ((tabs ? linea.replace(/^\t+/, '') : linea) !== marca) continue;
        const cuerpo = t.slice(i, p);
        c.datos += cuerpo;
        if (!literal) sustituciones(cuerpo, c);
        i = finDeLinea(t, p);
        break;
      }
    }
  };

  /** Lee programas hasta `fin`, o hasta el final. */
  function leer(fin, dentro, enGrupo = false, pegado = false) {
    const consola = !dentro ? primera : ps || fin === '}' ? dentro.consola : { padre: dentro.consola };
    let c = nuevo(dentro, null, enGrupo, consola, pegado);
    let anterior = null;
    let palabra = null;
    let texto = false;
    let citada = false;
    let destino = false;
    let agrega = false;
    let entrada = false;
    let dada = false;
    let valor = false;
    let llaves = false;
    let coma = false; // lo último fue una coma: la lista sigue, también en la línea de abajo
    let corchetes = 0; // en $x[1,2] la coma no separa palabras
    let casos = 0; // cuántos case … esac hay abiertos
    const sumar = (x, entreComillas = false) => {
      citada ||= entreComillas && palabra === null;
      palabra = (palabra ?? '') + x;
      texto ||= entreComillas;
      coma = false;
    };
    const cerrar = () => {
      if (palabra === null) return;
      for (const p of llaves ? sinLlaves(palabra) : [palabra]) {
        if (destino) {
          if (agrega) c.agregan.add(c.destinos.length);
          c.destinos.push(p);
          continue;
        }
        if (dada) c.datos += `${p}\n`;
        for (const [es, donde] of [
          [texto, c.textos],
          [citada, c.citadas],
          [entrada, c.entradas],
          [valor, c.valores],
        ])
          if (es) donde.add(c.palabras.length);
        c.palabras.push(p);
      }
      palabra = null;
      texto = citada = destino = agrega = entrada = dada = valor = llaves = false;
      corchetes = 0;
    };
    /** En PowerShell, una cuenta con valores que termina en un operador sigue en la línea de abajo: $x = 'a' +⏎ 'b'. git log -f no es una cuenta. */
    const faltaAlgo = () => {
      const n = c.palabras.length - 1;
      if (!ps || n < 0 || c.llamado || c.textos.has(n) || !OPERADOR.test(c.palabras[n])) return false;
      const k = /^(?:[-+*/%]|\?\?)?=$/.test(c.palabras[1] ?? '') ? 2 : 0;
      return (
        n < k ||
        c.citadas.has(k) ||
        c.valores.has(k) ||
        c.palabras[k].startsWith('[') ||
        (OPERADOR.test(c.palabras[k]) && (n > k || c.conGrupo))
      );
    };
    const vacio = () => !c.palabras.length && !c.destinos.length && !c.conGrupo;
    const otro = (recibe = null) => {
      cerrar();
      destino = agrega = entrada = dada = coma = false;
      if (casos && c.palabras[0] === 'esac') casos--;
      if (!vacio()) anterior = c;
      c = nuevo(dentro, recibe, enGrupo, consola, pegado);
    };
    const grupo = (cierre) => {
      const suelto = palabra === null;
      const desde = todos.length;
      c.conGrupo = true;
      entrada = dada = coma = false;
      leer(cierre, c, cierre, !suelto);
      const suyos = todos.slice(desde);
      const ruta = ps && suelto && cierre === ')' ? rutaQueDa(suyos) : null;
      const propiedad = enPunto(/\.(?:FullName|Path|ProviderPath)\b(?![.([])/iy, t, i)?.[0] ?? '';
      if (ruta !== null && t[i + propiedad.length] !== '.') {
        for (const x of suyos) x.dicho = true;
        i += propiedad.length;
        sumar(ruta, true);
        cerrar();
      } else valor ||= ps && t[i] === '.'; // (Get-Content x.json | ConvertFrom-Json).key
    };
    /** En case x in a) …;; esac, el ) que sigue a cada opción no cierra el $( … ) que lo rodea. */
    const esOpcion = () => {
      const primera = c.palabras[0] ?? palabra;
      if (primera === 'case' && c.palabras.includes('in')) casos++;
      return casos > 0 && primera !== 'esac';
    };

    while (i < t.length) {
      const x = t[i];
      const y = t[i + 1];
      const trozo = enPunto(corriente, t, i)?.[0];
      if (trozo) {
        // $x='a', [string]$x='a' y $x ='a' son lo mismo que $x = 'a': la variable, el = y lo que sigue.
        const llena =
          ps &&
          !destino &&
          !texto &&
          (palabra !== null
            ? !c.palabras.length && LLENA.exec(palabra + trozo)
            : c.palabras.length === 1 && c.valores.has(0) && IGUAL.exec(trozo));
        if (llena) {
          i += llena[0].length - (palabra?.length ?? 0);
          if (palabra !== null) {
            palabra = llena[1];
            cerrar();
          }
          sumar(llena[2]);
          cerrar();
          continue;
        }
        sumar(trozo);
        if (ps)
          for (const y of trozo)
            if (y === '[') corchetes++;
            else if (y === ']') corchetes--;
        i += trozo.length;
        continue;
      }
      if (x === ')' && !ps && esOpcion()) {
        i++;
        otro();
        continue;
      }
      if (x === fin && (ps || x !== '}' || palabra === null)) {
        i++;
        break;
      } // en Bash, a} es una palabra

      if (x === ',' && ps && corchetes < 1) {
        i++;
        cerrar();
        if (c.palabras.length) c.comas.add(c.palabras.length - 1);
        coma = true;
        continue;
      }
      if (x === '\n') {
        cerrar();
        i++;
        if (coma || faltaAlgo()) continue;
        if (!vacio() || !c.recibe) otro(); // después de una | el comando sigue en la línea de abajo
        apartarHeredocs();
        continue;
      }
      if (/\s/.test(x)) {
        i++;
        cerrar();
        continue;
      }
      // En Bash un # abre un comentario después de un espacio o de un operador. Un espacio duro (\u00a0) es una letra más.
      if (x === '#' && palabra === null && (ps || i === 0 || /[ \t\n;|&()<>]/.test(t[i - 1]))) {
        i = finDeLinea(t, i);
        continue;
      }
      if (ps && x === '<' && y === '#') {
        const f = t.indexOf('#>', i + 2);
        i = (f === -1 ? i : f) + 2;
        continue;
      } // <# … #>

      if (x === escape && y !== undefined) {
        const salto = enPunto(/\r?\n/y, t, i + 1);
        if (!salto) sumar(ps ? y : BARRA + y);
        i += 1 + (salto ? salto[0].length : 1);
        continue;
      }
      if (x === "'" || x === '"') {
        const dicho = sueltas.has(i) ? null : comillas(c);
        if (dicho === null) {
          sueltas.add(i);
          i++;
        } else sumar(dicho, true);
        continue;
      }
      if (x === '@' && ps && palabra === null && enPunto(/@['"][ \t]*\r?\n/y, t, i)) {
        // un texto de varias líneas: @' … '@
        const cierra = t.indexOf(`\n${y}@`, i + 2);
        if (cierra !== -1) {
          const cuerpo = t.slice(finDeLinea(t, i) + 1, cierra);
          if (y === '"') sustituciones(cuerpo, c);
          sumar(cuerpo, true);
          i = cierra + 3;
          continue;
        }
      }

      if (x === '$' && (palabra === null || (ps && ANTES_DE_VALOR.test(palabra)))) valor = true;
      if (x === '$' && y === '(') {
        const vale = sabida();
        sumar(vale ?? '');
        if (!vale) sustitucion(c);
        continue;
      }
      if (x === '$') {
        verMonto(c, t, i);
        const conEscapes = ps ? null : enPunto(TEXTO_CON_ESCAPES, t, i);
        const nombre = enPunto(VARIABLE, t, i) ?? (ps ? null : enPunto(CUENTA_VIEJA, t, i));
        if (conEscapes) sumar(sinEscapes(conEscapes[1]), true);
        else sumar(nombre?.[0] ?? x);
        i += (conEscapes ?? nombre ?? [x])[0].length;
        continue;
      }
      if (x === '`') {
        i++;
        sumar('');
        leer('`', c);
        continue;
      }

      if (x === '(') {
        const cuenta = !ps && y === '(';
        i++;
        cuentas += cuenta;
        grupo(')');
        cuentas -= cuenta;
        continue;
      }
      if (x === ')') {
        i++;
        cerrar();
        continue;
      }
      if (x === '{' && y === '}') {
        i += 2;
        sumar('{}');
        continue;
      }
      if (x === '{' && (ps || (palabra === null && /\s/.test(y ?? ' ')))) {
        i++;
        grupo('}');
        continue;
      }

      if (x === ';') {
        i++;
        otro();
        continue;
      }
      if (x === '|') {
        i += y === '|' || y === '&' ? 2 : 1;
        cerrar();
        otro(y === '|' ? null : (vacio() && anterior) || c);
        c.quiza = y === '|';
        continue;
      }
      if (x === '&' && y !== '>') {
        i += y === '&' ? 2 : 1;
        otro();
        c.quiza = y === '&';
        c.llamado = ps && !c.quiza;
        continue;
      }
      if (x === '>' || x === '&') {
        if (x === '>' && !texto && /^(?:\d+|\*)$/.test(palabra ?? '')) palabra = null; // 2> y *>
        cerrar();
        coma = false;
        i += x === '&' ? 2 : 1;
        const doble = t[i] === '>';
        if (doble || t[i] === '|') i++;
        if (t[i] === '&' && /[\d-]/.test(t[i + 1] ?? ''))
          i += 2; // 2>&1
        else {
          destino = true;
          agrega = doble;
        }
        continue;
      }
      if (x === '<') {
        cerrar();
        const h = ps || cuentas || t[i + 2] === '<' ? null : enPunto(HEREDOC, t, i);
        if (h)
          heredocs.push({
            c,
            marca: h[2] ?? h[3] ?? h[5],
            tabs: h[1] === '-',
            literal: h[5] === undefined || h[4] === '\\',
          });
        entrada = y !== '<';
        dada = !ps && t.startsWith('<<<', i);
        coma = false;
        i += h ? h[0].length : t.startsWith('<<<', i) ? 3 : 1; // lo que sigue es lo que lee: una palabra más
        continue;
      }
      llaves ||= x === '{' && !ps;
      sumar(x);
      i++;
    }
    cerrar();
  }

  leer(null, null);
  return todos.filter((c) => c.palabras.length || c.destinos.length || c.datos);
}
