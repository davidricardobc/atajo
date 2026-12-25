#!/usr/bin/env node
// Hook PreToolUse de Atajo: la guardia. Revisa los comandos de Bash y PowerShell antes de que corran.
//
// - Los que publican, despliegan, borran en bloque o descartan trabajo: pide confirmación (ask).
// - Los que suben un archivo, le escriben a alguien o abren este computador a internet: pide confirmación.
// - Los que leen o copian un archivo de claves (.env, *.pem, id_rsa*, credentials*...): los bloquea (deny).
//   Mirar solo nombres (ls, git ls-files, git check-ignore, Test-Path) sí se puede, si nadie los usa para abrirlos.
// - Los que muestran un archivo corriente donde la persona anotó sus claves («claves del banco.txt») o que pidió no leer: si lo nombran, pide
//   confirmación, porque eso le llega a Claude; si solo pasarían por él (cat bandeja/*, grep -r), sigue sin ese archivo y Claude lo sabe.
// - Los que leen una carpeta entera donde hay una clave (grep -r, find | xargs cat): los devuelve, para repetirlos sin ella. Copiarla (cp -r): pide confirmación.
// - Lo del kit que los permisos dejan pasar y necesita un sí: borrar algo de la memoria, traer un archivo de afuera, gastar cupo midiendo,
//   abrir una página de internet o una que se conecta, trabajar en los datos de otra carpeta, correr un script que se llama como uno de Atajo, o cambiar uno.
// - En Windows, lo que mira un archivo de otro computador de la red: pide confirmación, porque le manda allá el usuario y una huella de la clave.
// - Un monto entre comillas dobles para un programa del kit ("$150.000" le llega como 50.000): lo devuelve, para repetirlo bien.
// - Lo que escribe donde entra lo que la persona le dice a Atajo desde su tablero: pide confirmación. Hablaría por ella.
// - Lo que toca una firma suya o firma por ella: lo bloquea (lib/firmas.mjs).
// - Los conectores (correo, calendario, Slack, bases de datos): leer y dejar un borrador pasa; mandar, compartir, borrar o pagar pide
//   confirmación, y dice a quién y qué (lib/conectores.mjs).
// - Entrada vacía o ilegible, o un comando que toma demasiado revisar: pide confirmación (no deja pasar a ciegas).
// - 'Landry''s letter' es un apóstrofo en PowerShell y en Bash se pierde: a un programa del kit le llega 'Landry’s letter'.
// Si no hay nada que decir, no imprime nada y la herramienta sigue.
//
// Las llaves (.env, .pem...) las cubren los permisos "deny" de .claude/settings.json en todas las herramientas de archivo.
// Aquí, de las de leer y buscar, se mira además si es un archivo corriente donde la persona anotó sus claves, o uno que pidió no leer.
//
// La guardia es una red de seguridad, no una garantía: un comando puede esquivarla.
// Las reglas de CLAUDE.md y el sí explícito de la persona siguen siendo la primera línea.
//
// Uso manual: echo '{"tool_name":"Bash","tool_input":{"command":"git push"}}' | node scripts/guardia.mjs

import fs from 'node:fs';
import path from 'node:path';
import { KIT, leerStdin, encontrarRaiz, esEjecucionDirecta } from './lib/comun.mjs';
import { di, enLista } from './lib/idiomas.mjs';
import { EN_LA_RAIZ, EN_LA_RAIZ_ANTES, lugar } from './lib/lugares.mjs';
import { rutaReal, esCarpeta, esDeRed, ponerTope, aTiempo, Demasiado, BARRA, CON_VALOR_PS } from './lib/consola.mjs';
import { enBandeja, esSuelto, estaAparte } from './lib/bandeja.mjs';
import {
  nombreDeClaves,
  nombreEsSecreto,
  comodinAlcanzaSecreto,
  expandir,
  losDe,
  olvidarDisco,
} from './lib/secretos.mjs';
import {
  comoRuta,
  limpia,
  nombreDe,
  lecturasDe,
  traslado,
  queEscribe,
  tiene,
  GIT,
  NO_CORREN,
} from './lib/programas.mjs';
import {
  claveCorriente,
  claveEn,
  claveSinNombrar,
  corrientesDePaso,
  deLaBusqueda,
  enOtroEquipo,
  secretoEnComando,
} from './lib/lecturas.mjs';
import { mandaAfuera } from './lib/afuera.mjs';
import { alConector, BORRA_DATOS } from './lib/conectores.mjs';
import { canalesDelEquipo, DICE_FIRMO } from './lib/firmas.mjs';

export { nombreEsSecreto, secretoEnComando };

const HERRAMIENTAS_DE_COMANDO = new Set(['Bash', 'PowerShell']);
const AL_ESCRIBIR = /^(?:Write|Edit|MultiEdit)$/;

// Guardar un texto con el kit no publica ni lee nada, aunque el texto diga "git push" o ".env".
// Solo vale si la línea completa es ese comando con textos entre comillas simples (literales en Bash y en
// PowerShell), comillas dobles sin variables ni escapes, u opciones sueltas, todo en una línea (fuera de las
// comillas, un salto de línea es otro comando). Cualquier otra cosa se revisa. Borrar no está en la lista.
const CITADO = String.raw`'[^'‘’‚‛]*'|"[^"\\\x60$“”„]*"`;
const SOLO_GUARDA = new RegExp(
  String.raw`^(?!.*--raiz)\s*node[ \t]+(?:\.\/)?scripts\/(?:(?:anotar|diario)\.mjs|memoria\.mjs[ \t]+(?:guardar|buscar|conoce|corregir)|chequeos\.mjs[ \t]+agregar)(?:[ \t]+(?:--[\w-]+=)?(?:${CITADO}|[\w,.:/-]+))*\s*$`,
);

// ---------- Publicar, borrar o descartar ----------

const con = (resto, banderas = 'i') => new RegExp(String.raw`(?:^|[\s/\\])${resto}`, banderas);
const git = (resto, banderas) => con(GIT + resto, banderas);
const TODO = String.raw`(?:\.\/?|:\/|\*)(?=\s|$)`; // git restore ., :/ o *
const PUBLICA = String.raw`(?:(?:re)?deploy|publish|publicar|desplegar)`;
const ARCHIVO_QUE_PUBLICA = String.raw`${PUBLICA}(?:[-_.](?:prod\w*|live|site|web|app|all|todo|sitio|pagina))?`;
const CORRE_ARCHIVOS = String.raw`(?:node|deno|bun|tsx|ts-node|python[\d.]*|py|bash|sh|zsh|pwsh|powershell|ruby|php|perl)(?:\.exe)?`;
const NO_ES_DE_VERDAD = String.raw`--?(?:dry-?run|help|staging|stage|preview|copy|copia|local|test|check|plan|status)|-h|-n`;

const PUBLICACION = [
  {
    patron: git(String.raw`push\b(?=.*\s--(?:force|delete)\b)`),
    motivo: [
      'git push con --force o --delete reescribe o borra en el remoto',
      'git push with --force or --delete rewrites or deletes things in the remote repository',
    ],
  },
  {
    patron: git(
      String.raw`(?:(?:subtree|lfs)\s+)?push\b(?!(?!.*\s--no-dr)(?:.*\s)?(?<!\s(?:-o|--push-option|--repo|--receive-pack|--exec)\s)(?:--dry-run|-n)(?=\s|$))`,
    ),
    motivo: [
      'git push publica tus cambios en el repositorio remoto y puede disparar un despliegue',
      'git push publishes your changes to the remote repository and can set off a deploy',
    ],
  },
  {
    patron: git(String.raw`reset\s+(?:\S+\s+)*--hard\b`),
    motivo: [
      'git reset --hard descarta cambios sin pasar por el archivo',
      'git reset --hard throws changes away for good',
    ],
  },
  {
    patron: git(
      String.raw`(?:reset\s(?:.*\s)?--merge|worktree\s+remove\s(?:.*\s)?(?:-f|--force)|reflog\s+(?:expire|delete))(?=\s|$)`,
    ),
    motivo: [
      'este comando de git descarta trabajo o la forma de recuperarlo',
      'this git command throws away work, or the way to get it back',
    ],
  },
  {
    patron: git(String.raw`clean\b(?=.*\s(?:-[a-zA-Z]*[fF]|--force(?=\s|$)))`),
    motivo: [
      'git clean con -f borra archivos sin rastrear de forma irreversible',
      'git clean -f deletes untracked files for good',
    ],
  },
  {
    patron: git(String.raw`checkout\s+(?:\S+\s+)*${TODO}`),
    motivo: ['git checkout . descarta todos los cambios locales', 'git checkout . throws away every local change'],
  },
  {
    patron: git(String.raw`(?:checkout|switch)\s+(?:\S+\s+)*(?:-f|--force|--discard-changes)(?=\s|$)`),
    motivo: ['git con --force descarta los cambios locales', 'git with --force throws away local changes'],
  },
  {
    patron: git(String.raw`restore\s+(?!.*--staged\b)(?:\S+\s+)*${TODO}`),
    motivo: ['git restore . descarta todos los cambios locales', 'git restore . throws away every local change'],
  },
  {
    patron: git(String.raw`restore\s+(?:\S+\s+)*--worktree\b`),
    motivo: ['git restore --worktree descarta cambios locales', 'git restore --worktree throws away local changes'],
  },
  {
    patron: git(String.raw`stash\s+(?:drop|clear)\b`),
    motivo: ['git stash drop o clear borra trabajo guardado', 'git stash drop or clear deletes saved work'],
  },
  {
    patron: git(
      String.raw`branch\s(?:(?=.*\s?-(?!-)\w*D)|(?=(?:.*\s)?(?:--delete|-(?!-)\w*d\w*)(?=\s|$))(?=(?:.*\s)?(?:--force|-(?!-)\w*f\w*)(?=\s|$)))`,
      '',
    ),
    motivo: [
      'git branch -D borra una rama aunque no esté fusionada',
      'git branch -D deletes a branch even if it was never merged',
    ],
  },
  {
    patron: git(
      String.raw`rm\s(?!(?:(?!--\s)\S+\s+)*--cached(?=\s|$))(?:(?:.*\s)?-(?!-)\w*r\w*(?=\s|$)|(?:.*\s)?(?:\S*[\\/])?\*(?:\.\*)?(?=\s|$))`,
    ),
    motivo: ['git rm con -r o con * borra carpetas completas', 'git rm with -r or * deletes whole folders'],
  }, // con --cached se quedan en el disco
  {
    patron: git(String.raw`(?:log|diff|show)\b.*\s--ou\w*(?=[\s=]|$)`),
    motivo: [
      'git con --output escribe un archivo sin pasar por los permisos de edición',
      'git with --output writes a file without going through the editing permissions',
    ],
  },
  {
    patron: con(
      String.raw`vercel(?:@\S+)?(?=\s|$)(?!\s+(?:--version|-v|--help|help|whoami|ls|list|logs|inspect|dev|build|login|logout|env\s+ls)(?=\s|$))`,
    ),
    enVivo: true,
    motivo: ['vercel puede desplegar o cambiar el sitio publicado', 'vercel can deploy or change the published site'],
  },
  {
    patron: con(
      String.raw`netlify(?:@\S+)?(?=\s|$)(?!\s+(?:--version|--help|help|status|dev|build|serve|login|logout)(?=\s|$))`,
    ),
    enVivo: true,
    motivo: ['netlify puede desplegar o cambiar el sitio publicado', 'netlify can deploy or change the published site'],
  },
  {
    patron: con(
      String.raw`wrangler(?:@\S+)?\s+(?:(?:pages|versions)\s+)?(?:deploy|publish)(?=\s|$)(?!.*\s--dry-run\b)`,
    ),
    enVivo: true,
    motivo: ['wrangler deploy publica en Cloudflare', 'wrangler deploy publishes to Cloudflare'],
  },
  {
    patron: con(String.raw`firebase\s+deploy\b`),
    enVivo: true,
    motivo: ['firebase deploy publica en producción', 'firebase deploy publishes to production'],
  },
  {
    patron: con(
      String.raw`az\s+(?:(?:webapp|staticwebapp|functionapp|containerapp|deployment)\b(?!\s+(?:list|show|log\s+(?:tail|show|download))(?=\s|$))|network\s+dns\b(?!(?:\s+[a-z][\w-]*)*\s+(?:list|show)(?=\s|$)))`,
    ),
    enVivo: true,
    motivo: [
      'este comando de Azure toca recursos publicados o DNS',
      'this Azure command touches published resources or DNS',
    ],
  },
  {
    patron: con(
      String.raw`gh\s+(?:release\s+(?!list|view|download)|pr\s+(?:merge|create|comment|review)|issue\s+(?:create|comment|delete|transfer)|repo\s+(?:create|delete|edit|sync)|gist\s+create|workflow\s+run)\b`,
    ),
    motivo: ['este comando publica o cambia algo en GitHub', 'this command publishes or changes something on GitHub'],
  },
  {
    patron: con(
      String.raw`gh\s+api\s(?:.*\s)?(?:(?:-X|--method)[\s=]*(?!GET\b)\w|(?:-[fF]|--(?:raw-)?field|--input)(?=[\s=]))`,
      '',
    ),
    motivo: ['gh api con esas opciones cambia algo en GitHub', 'gh api with those options changes something on GitHub'],
  },
  {
    patron: con(String.raw`(?:npm|pnpm|yarn|bun)\s+(?:un)?publish\b`),
    motivo: ['publish sube un paquete público', 'publish uploads a public package'],
  },
  {
    patron: /^(?:(?:npx|pnpx|bunx|npm|pnpm|yarn|bun)\s(?:.*\s)?)?gh-pages(?:@\S+)?(?=\s|$)/,
    enVivo: true,
    motivo: ['gh-pages publica una carpeta en GitHub Pages', 'gh-pages publishes a folder on GitHub Pages'],
  },
  // npm run deploy, pnpm deploy:prod, fly deploy, supabase functions deploy, cargo publish…
  {
    patron: con(
      String.raw`(?:npm|pnpm|yarn|bun|npx|bunx|make|just|turbo|nx|fly|flyctl|railway|gcloud|supabase|amplify|serverless|sls|sst|cdk|cargo|poetry|uv|convex|eb|cap)\s+(?:\S+\s+)*(?:[\w-]+:)?${PUBLICA}(?::\S+)?(?=\s|$)(?!.*\s--(?:dry-run|help)\b)`,
    ),
    enVivo: true,
    motivo: ['este comando publica o despliega', 'this command publishes or deploys'],
  },
  // Y el programa propio de cada proyecto: ./deploy.sh, node scripts/publicar.mjs, python deploy_prod.py. Si dice que es a una copia, pasa.
  {
    patron: new RegExp(
      String.raw`^(?:${CORRE_ARCHIVOS}\s+(?:-\S+\s+)*(?:run\s+)?)?(?:\S*[\\/])?${ARCHIVO_QUE_PUBLICA}(?:\.\w{1,4})?(?=\s|$)(?!.*\s(?:${NO_ES_DE_VERDAD})(?=[\s=]|$))`,
      'i',
    ),
    enVivo: true,
    motivo: ['ese programa publica lo del proyecto', 'that program publishes the project'],
  },
  {
    patron: con(
      String.raw`(?:(?:docker|podman|gem|nuget)\s+push|twine\s+upload|eas\s+(?:submit|update)|terraform\s+(?:apply|destroy)|ansible-playbook|kubectl\s+(?:apply|delete)|aws\s+s3\s+(?:sync|cp|mv|rm)|heroku\s+\S*(?:release|promote|destroy)\S*|clasp\s+(?:push|deploy)|supabase\s+db\s+(?:push|reset)|surge)(?=\s|$)`,
    ),
    enVivo: true,
    motivo: [
      'este comando publica o cambia algo que ya está en línea',
      'this command publishes or changes something that is already online',
    ],
  },
  {
    patron: /^(?:rsync|scp)\s.*\s[\w.@-]{2,}:\S*$/,
    enVivo: true,
    motivo: ['sube archivos a otro computador', 'uploads files to another computer'],
  }, // si lo remoto va de primero, los trae
  {
    patron: /^(?:rsync\s(?:.*\s)?--del(?:ete\S*)?|robocopy\s.*\s\/(?:mir|purge))(?=\s|$)/i,
    motivo: [
      'borra del destino lo que no está en el origen',
      'deletes from the destination whatever is not in the source',
    ],
  },
  {
    patron: con(String.raw`rm\s+(?:\S+\s+)*(?:-[a-zA-Z]*[rR][a-zA-Z]*|--recursive)(?=\s|$)`, ''),
    motivo: [
      'rm recursivo borra carpetas completas sin pasar por el archivo',
      'recursive rm deletes whole folders for good',
    ],
  },
  {
    patron: con(String.raw`(?:rm|Remove-Item|ri|del|erase)\s(?:.*\s)?(?:\S*[\\/])?\*(?:\.\*)?(?=\s|$)`),
    motivo: [
      'borra todos los archivos de la carpeta sin pasar por el archivo',
      'deletes every file in the folder for good',
    ],
  },
  {
    patron: /^(?:xargs\s(?:.*\s)?(?:rm|unlink|shred)|(?:(?:npx|bunx|pnpx|pnpm|yarn)\s(?:.*\s)?)?rimraf)(?=\s|$)/,
    motivo: ['borra archivos en bloque sin pasar por el archivo', 'deletes files in bulk, for good'],
  },
  {
    patron: con(String.raw`(?:Remove-Item|ri|rmdir|rd|del|erase)\s(?:.*\s)?-(?:r|re|rec|recu|recur|recurs|recurse)\b`),
    motivo: [
      'Remove-Item -Recurse borra carpetas completas sin pasar por el archivo',
      'Remove-Item -Recurse deletes whole folders for good',
    ],
  },
  {
    patron: con(String.raw`(?:rmdir|rd)\s+(?:\S+\s+)*\/s(?=\s|$)`),
    motivo: ['rmdir /s borra carpetas completas', 'rmdir /s deletes whole folders'],
  },
  {
    patron: con(String.raw`del\s+(?:\S+\s+)*\/[sq](?=\s|$)`),
    motivo: ['del con /s o /q borra sin preguntar', 'del with /s or /q deletes without asking'],
  },
  {
    patron: con(String.raw`find\s.*\s-(?:delete\b|exec(?:dir)?\s+(?:rm|del|Remove-Item)\b)`),
    motivo: [
      'find con -delete o -exec rm borra archivos en bloque sin pasar por el archivo',
      'find with -delete or -exec rm deletes files in bulk, for good',
    ],
  },
];

const SOLO_GIT = con(GIT).source;
/** La regla que aplica a un programa, o undefined. Una rama que se llama vercel no es vercel: a git solo le tocan las suyas. */
const reglaDe = (c) =>
  PUBLICACION.find((r) => (c.programa !== 'git' || r.patron.source.startsWith(SOLO_GIT)) && r.patron.test(c.linea));

// Instalar o consultar un paquete no lo corre: npm install vercel. Y pedir ayuda tampoco: gh pr create --help.
const CON_NOMBRE = 'prefix|cwd|dir|filter|workspace';
const SOLO_PAQUETES = new RegExp(
  String.raw`^(?:npm|pnpm|yarn|bun)(?:\s+(?:(?:--(?:${CON_NOMBRE})|-[CFw])\s+\S+|--(?!(?:${CON_NOMBRE})\s)\S+|-(?![CFw]\s|-)\S+))*\s+(?:i|install|add|ci|view|info|show|ls|list|outdated|why|explain|un|uninstall|remove|up|update|upgrade|audit|search|docs|repo|help)(?=\s|$)`,
);
const PIDE_AYUDA =
  /^(?:git|gh|glab|vercel|netlify|wrangler|firebase|az|docker|podman|kubectl|terraform|supabase|fly|flyctl|railway|gcloud)(?:\s+[a-z][\w-]*)*\s+--help$/;

// ---------- Lo del kit ----------

const igual = (x) => (process.platform === 'linux' ? x : x.toLowerCase()); // en Windows y en Mac, SCRIPTS es scripts
const reales = new Map(); // lo que ya se le preguntó al disco en este comando
/** La ruta sin enlaces ni nombres cortos. Si no existe, la de la carpeta más cercana que sí. */
function sinEnlaces(x) {
  if (!reales.has(x)) {
    aTiempo();
    let r = x;
    if (!esDeRed(x))
      try {
        r = fs.realpathSync.native(x);
      } catch {
        if (path.dirname(x) !== x) r = path.join(sinEnlaces(path.dirname(x)), path.basename(x));
      }
    reales.set(x, r);
  }
  return reales.get(x);
}

/** Por dónde va una ruta dentro de otra: '' si es la misma, null si queda afuera o no se sabe. */
function dentro(padre, hija) {
  if (!padre || !hija) return null;
  for (const real of [(x) => x, sinEnlaces]) {
    const rel = path.relative(igual(real(padre)), igual(real(hija)));
    if (!/^\.\.(?:[\\/]|$)/.test(rel) && !path.isAbsolute(rel)) return rel;
  }
  return null;
}
const dentroDe = (carpetaDelKit, ruta, desde, raiz) =>
  dentro(path.join(raiz, carpetaDelKit), rutaReal(ruta, desde && sinEnlaces(desde)));

/** ¿Es una página de este computador? http://localhost:x@otra.com no lo es, aunque empiece igual. */
function esLocal(direccion) {
  try {
    const { hostname, username, password } = new URL(direccion);
    return /^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(hostname) && !username && !password;
  } catch {
    return false;
  }
}

const noLeer = (ruta) =>
  di(
    `va a leer «${path.basename(ruta).slice(0, 80)}», y le pediste no leerlo`,
    `it will read "${path.basename(ruta).slice(0, 80)}", and you asked it not to`,
  );
const conClaves = (ruta) =>
  di(
    `«${path.basename(ruta).slice(0, 80)}» parece guardar claves, y lo que se lea de ahí le llega a Claude`,
    `"${path.basename(ruta).slice(0, 80)}" looks like it holds passwords, and whatever is read from it goes to Claude`,
  );

/** Lo que los permisos dejan correr sin preguntar (node scripts/memoria.mjs …) y sí necesita un sí. Devuelve { motivo, borra, porPalabras } o null. */
function delKit(c, raiz) {
  const p = c.palabras.map((w) => w.replaceAll(BARRA, '')); // --s\i es --si
  const n = p.findIndex((x) => nombreDe(x) === 'node');
  if (!raiz || n === -1 || NO_CORREN.test(c.programa)) return null;
  const [guion = '', ...resto] = p.slice(n + 1);
  if (!/^(?:\.[\\/])*scripts[\\/]/.test(guion)) return null;
  if (!dentroDe('scripts', guion, c.carpeta, raiz)) {
    if (!fs.existsSync(path.join(raiz, guion))) return null; // no se llama como uno de Atajo: ya lo pregunta Claude Code
    const donde =
      (c.carpeta && path.relative(raiz, c.carpeta).replace(/\\/g, '/')) || di('otra carpeta', 'another folder');
    return {
      motivo: di(
        `${guion} se llama como un script de Atajo, que corre sin preguntar, pero es el de ${donde}. Míralo antes de aprobar`,
        `${guion} has the name of an Atajo script, which runs without asking, but this is the one in ${donde}. Look at it before you approve`,
      ),
    };
  }
  const cual = nombreDe(guion);
  if (c.monto)
    return {
      repite: di(
        `La consola le quita el principio a los montos entre comillas dobles: ${c.monto} no llegaría completo. Repite el comando con ese texto entre comillas simples: 'Son ${c.monto}'.`,
        `The console cuts the beginning of amounts in double quotes: ${c.monto} wouldn't arrive whole. Run the command again with that text in single quotes: 'It is ${c.monto}'.`,
      ),
    };
  for (const [j, x] of resto.entries()) {
    const de = /^--raiz(?:=|$)/.test(x) ? x.split('=').slice(1).join('=') || resto[j + 1] || '' : null;
    if (de !== null && dentroDe('.', de, c.carpeta, raiz) !== '')
      return {
        motivo: di(
          `va a trabajar en los datos de otra carpeta: ${de.slice(0, 200) || 'no dice cuál'}`,
          `it will work on the data of another folder: ${de.slice(0, 200) || "it doesn't say which"}`,
        ),
      };
  }
  if (cual === 'medir.mjs' && resto.includes('--si'))
    return {
      motivo: di(
        'medir con --si abre varias sesiones de Claude y gasta de tu cupo',
        'measuring with --si opens several Claude sessions and uses up your plan',
      ),
    };
  if (cual === 'abrir.mjs') {
    const que = resto.find((x) => !x.startsWith('--')) ?? '';
    const noSeSabe = /[$`]/.test(que) || !!c.hijos?.length; // abrir.mjs "$X" o "$(…)"
    if (noSeSabe || (/^[a-z][\w+.-]+:/i.test(que) && !esLocal(que)))
      return {
        motivo: di(
          `va a abrir ${noSeSabe ? 'algo que depende de una variable' : que.slice(0, 200)} en tu navegador`,
          `it will open ${noSeSabe ? 'something that depends on a variable' : que.slice(0, 200)} in your browser`,
        ),
      };
    if (resto.includes('--si'))
      return {
        motivo: di(
          `va a abrir ${que.slice(0, 200)}, una página que corre un programa o se conecta a internet. Al abrirla podría mandar lo que dice adentro: dale sí solo si sabes de dónde salió`,
          `it will open ${que.slice(0, 200)}, a page that runs a program or connects to the internet. Opening it could send out what it says: say yes only if you know where it came from`,
        ),
      };
  }
  if (cual === 'abrir.mjs' && resto.includes('celular'))
    return {
      motivo: di(
        'va a abrir una ventana para que le escribas a Atajo desde tu celular, con tu cuenta de Claude',
        'it will open a window so you can write to Atajo from your phone, with your Claude account',
      ),
    };
  if (cual === 'oir.mjs' && resto.some((x) => /^(?:poner|bajar)$/.test(x)))
    return {
      motivo: di(
        'va a bajar un programa gratis que escribe lo que dicen las notas de voz: 365 MB, una sola vez, de GitHub y de Hugging Face. El sonido no sale de tu computador',
        'it will download a free program that writes down what voice notes say: 365 MB, once, from GitHub and Hugging Face. The sound never leaves your computer',
      ),
    };
  if (cual === 'copia.mjs') {
    const en = resto.findIndex((x) => /^--en(?:=|$)/.test(x));
    const ruta = (resto[en]?.split('=')[1] ?? resto[en + 1] ?? '').slice(0, 120);
    if (en !== -1)
      return {
        motivo: di(
          `va a dejar una copia de todo lo tuyo en ${ruta}`,
          `it will leave a copy of everything of yours in ${ruta}`,
        ),
      };
    if (resto.includes('--con-programas'))
      return {
        motivo: di(
          'va a traer también los programas y los ajustes que vienen en esa copia, y pueden correr en tu computador. Dale sí solo si esa copia la hiciste tú',
          'it will also bring in the programs and settings that come in that backup, and they can run on your computer. Say yes only if you made that backup yourself',
        ),
      };
    // Sin ruta, la persona escoge su copia en una ventana: ese es el sí
    if (resto[0] === 'traer' && resto[1] && !resto[1].startsWith('--') && !resto.includes('--ver'))
      return {
        motivo: di(
          `va a traer a tu Atajo lo que hay en ${resto[1].slice(0, 120)}`,
          `it will bring into your Atajo what is in ${resto[1].slice(0, 120)}`,
        ),
      };
  }
  if (cual === 'bandeja.mjs' && !/^(?:buscar|dias|escoger|guardar|pasar|traer|deshacer)$/.test(resto[0])) {
    const cual = resto.slice(1).find((x) => !x.startsWith('--')) ?? '';
    // Tiene que haber uno así: «¿cuál era la clave del wifi?» son palabras, no un archivo
    if (
      nombreDeClaves(cual) &&
      (fs.existsSync(path.resolve(raiz, cual)) || enBandeja(raiz).some((x) => nombreDeClaves(x.nombre)))
    )
      return { motivo: conClaves(cual) };
  }
  if (cual === 'bandeja.mjs' && resto[0] === 'traer') {
    const busca = resto.slice(1).join(' ').slice(0, 80);
    return {
      motivo: di(
        `va a buscar en tus carpetas de Descargas, Escritorio y Documentos un archivo que se llame como «${busca}» y a copiarlo a tu bandeja`,
        `it will look in your Downloads, Desktop and Documents folders for a file with a name like "${busca}" and copy it to your inbox`,
      ),
    };
  }
  if (cual === 'memoria.mjs' && resto[0] === 'si-leer')
    return {
      motivo: resto.includes('--todo')
        ? di(
            'va a leer otra vez tus archivos al empezar cada conversación',
            'it will read your files again at the start of each conversation',
          )
        : noLeer(resto.slice(1).join(' ')),
    };
  if (/^(?:memoria|chequeos)\.mjs$/.test(cual) && resto.includes('borrar'))
    return {
      motivo: di('borra algo de lo que Atajo sabe de ti', 'it deletes something Atajo knows about you'),
      borra: resto
        .slice(resto.indexOf('borrar') + 1)
        .filter((x) => !x.startsWith('--'))
        .join(' '),
      porPalabras: cual === 'memoria.mjs',
    };
  return null;
}

// En el modo que acepta ediciones, estos corren sin preguntar.
const BORRAN = /^(?:rm|unlink|shred|truncate|del|erase|remove-item|ri|clear-content|clc)$/;
const ESCRIBEN = /^(?:tee|tee-object|touch|set-content|sc|add-content|ac|out-file|new-item|ni)$/;
const MUEVEN = /^(?:mv|move|move-item|mi|ren|rename-item|rni)$/;
const COPIAN = /^(?:cp|copy|copy-item|cpi|ln|install)$/;
/** Lo que se le da a un programa, sin sus opciones ni el texto que escribe en un archivo. */
function argumentos(c) {
  const texto = new Set(c.ps && ESCRIBEN.test(c.programa) ? queEscribe(c).texto : []);
  return c.palabras.map(comoRuta).filter((w, j, todas) => {
    if (j <= c.desde || !w || texto.has(j) || (w.startsWith('-') && !c.citadas.has(j))) return false;
    let k = j;
    while (c.comas.has(k - 1)) k--; // -Exclude a, b: los dos son de -Exclude
    return !(c.ps && CON_VALOR_PS.test(todas[k - 1] ?? ''));
  });
}

// No dicen nada: > x, echo "" > x, cat /dev/null > x, $null > x, Set-Content x ''
const NADA = /^(?::|true|echo|printf|cat|type|write-output|-[en]+|\/dev\/null|nul|\$null|\\n|)$/i;
const callado = (c, palabras) =>
  !c.datos &&
  palabras.every((w) => NADA.test(limpia(w))) &&
  !c.hijos?.length &&
  (!c.recibe || callado(c.recibe, c.recibe.palabras.slice(c.recibe.desde)));
/** Los archivos que un programa deja vacíos. Con >> o -Append no se pierde lo que había. */
function vacia(c) {
  if (!/^(?:set-content|sc|out-file)$/.test(c.programa))
    return callado(c, c.palabras.slice(c.desde)) ? c.destinos.filter((w, j) => !c.agregan.has(j)).map(comoRuta) : [];
  const { ruta, texto } = queEscribe(c);
  return !tiene(c, '-app\\w*', 'i') &&
    callado(
      c,
      texto.map((j) => c.palabras[j]),
    )
    ? ruta.map((j) => comoRuta(c.palabras[j]))
    : [];
}

/**
 * ¿Lo tiene el git de un proyecto, tal como está ahora? Entonces borrarlo se puede deshacer. Lo nuevo, lo cambiado y lo que git no mira, no.
 * Lo dice el índice de ese proyecto. Se lee sin correr git, porque los ajustes de un proyecto pueden hacerle correr otro programa.
 */
function estaEnGit(ruta, raiz) {
  let d = ruta && path.dirname(ruta);
  while (d && dentro(raiz, d) && !fs.existsSync(path.join(d, '.git'))) d = path.dirname(d);
  if (!d || !dentro(raiz, d)) return false; // el git de Atajo no guarda los datos de la persona
  try {
    const { size, mtimeMs } = fs.statSync(ruta);
    const indice = fs.readFileSync(path.join(d, '.git', 'index'));
    const nombre = Buffer.from(path.relative(d, ruta).replace(/\\/g, '/'));
    // Antes de cada nombre van la fecha (54 bytes atrás), el tamaño (26) y el largo del nombre (2). Después, un cero.
    for (let i = indice.indexOf(nombre, 74); i !== -1; i = indice.indexOf(nombre, i + 1)) {
      if (indice[i + nombre.length] !== 0 || (indice.readUInt16BE(i - 2) & 0xfff) !== Math.min(nombre.length, 0xfff))
        continue;
      return indice.readUInt32BE(i - 26) === size && indice.readUInt32BE(i - 54) === Math.floor(mtimeMs / 1000);
    }
  } catch {
    /* sin índice, o en otra parte: no se sabe */
  }
  return false;
}

const AQUI_MISMO = /^\.{1,2}[\\/]?$/;
// sed -i '1,$d' x, y lo que borra desde un programa escrito ahí mismo: shutil.rmtree('mis-cosas'), [IO.File]::Delete("bandeja/x")
const BORRA_CON_SED = /\s-(?!-)[a-zA-Z]*i\S*\s[^]*(?:[\d$\/\s;'"])d(?=['";}\s]|$)/;
const CORRE_CODIGO = /^(?:python[\d.]*|py|node|deno|bun|perl|ruby|php)$/i;
const BORRA_CON_CODIGO =
  /\b(?:rmtree|rmSync|rmdirSync|unlinkSync|unlink|rmdir|removedirs|truncateSync)\s*\(|\bos\.remove\s*\(|\bfs(?:\.promises)?\.rm\s*\(/;
// Lo que escribe un programa escrito ahí mismo: fs.writeFileSync('scripts/x.mjs', …), open('scripts/x.mjs', 'w'), [IO.File]::WriteAllText("scripts/x.mjs", …)
const ESCRIBE_CON_CODIGO =
  /\b(?:writeFile|appendFile|copyFile|createWriteStream|cpSync|rename|write_text|write_bytes|shutil\.(?:copy|move))\w*\s*\(|\bopen\s*\([^)]*,\s*(?:mode\s*=\s*)?['"][wax]/;
const ESCRIBE_CON_NET = /^\[(?:system\.)?io\.file\]::(?:write|append|create|copy|move|replace|openwrite)/i;
const entreComillas = (codigo) => [...codigo.matchAll(/(['"`])([\p{L}\p{N} ._\-\\/:()&]{1,300})\1/gu)].map((m) => m[2]);
const DATOS = [...EN_LA_RAIZ, ...Object.keys(EN_LA_RAIZ_ANTES)]; // y donde estaban antes de la 1.0, por si no se han mudado
/** Los datos de la persona no están en git: lo que se borra de ahí, se vacía o se saca del kit no vuelve. Un temporal que crea y borra el mismo comando todavía no existe. */
function borraDatos(c, raiz) {
  if (!raiz) return null;
  const existe = (w) => /[*?[]/.test(w) || fs.existsSync(rutaReal(w, c.carpeta));
  const suelto = (w) => {
    const [uno] = (dentroDe('.', w, c.carpeta, raiz) ?? '').split(/[\\/]/);
    return Boolean(uno) && !/[*?[]/.test(uno) && esSuelto(uno) && fs.existsSync(path.join(raiz, uno));
  }; // lo que soltó en la carpeta principal
  const esDato = (w) =>
    (DATOS.some((d) => dentroDe(d, w, c.carpeta, raiz) !== null) || suelto(w)) &&
    existe(w) &&
    !estaEnGit(rutaReal(w, c.carpeta), raiz);
  let [hace, cual] = [['borrar', 'delete'], BORRAN.test(c.programa) ? argumentos(c).find(esDato) : null];
  if (!cual && c.programa === 'sed' && BORRA_CON_SED.test(c.linea))
    [hace, cual] = [['borrar renglones de', 'delete lines from'], argumentos(c).find(esDato)];
  if (!cual && CORRE_CODIGO.test(c.programa) && BORRA_CON_CODIGO.test(c.codigo || c.linea))
    cual = entreComillas(c.codigo || c.linea).find(esDato);
  if (!cual && /^\[(?:system\.)?io\.(?:file|directory)\]::delete$/i.test(c.programa))
    cual = c.hijos
      ?.flatMap((x) => x.palabras)
      .map(limpia)
      .find(esDato);
  if (!cual && (c.destinos.length || ESCRIBEN.test(c.programa)))
    [hace, cual] = [['vaciar', 'empty'], vacia(c).find(esDato)];
  if (MUEVEN.test(c.programa) || COPIAN.test(c.programa)) {
    const { de, a, sabidas } = traslado(c);
    const sale = (w) => dentroDe('.', w.replace(/(?<=[^$`])[$`][\s\S]*$/, ''), c.carpeta, raiz) === null; // archivo/$hoy está en archivo/
    if (MUEVEN.test(c.programa) && sabidas.some(sale))
      [hace, cual] = [['sacar del kit', 'move out of Atajo'], de.find(esDato)];
    if (a !== null && de.some((w) => /^(?:\/dev\/null|nul)$/i.test(w)) && esDato(a))
      [hace, cual] = [['vaciar', 'empty'], a];
  }
  if (!cual) return null;
  const que = AQUI_MISMO.test(cual) ? di('lo que hay en esta carpeta', 'what is in this folder') : cual;
  return {
    motivo: di(
      `va a ${hace[0]} ${que}. Tus datos no están en git: lo que se borra no vuelve. Moverlo a ${lugar(raiz, 'archivo')}/ sí se puede deshacer`,
      `it will ${hace[1]} ${que}. Your data is not in git: what gets deleted does not come back. Moving it to ${lugar(raiz, 'archivo')}/ can be undone`,
    ),
  };
}

// Lo que corre sin preguntar, o lo que abre un script de Atajo, y los ajustes que dicen qué corre.
const CORREN = [
  '.claude/agents/guardian.md',
  'scripts',
  '.claude/settings.json',
  '.claude/settings.local.json',
  'plantillas/memoria',
  'plantillas/red',
  'plantillas/revisor',
  'plantillas/tablero',
];

/** Dónde queda cada cosa que se copia o se mueve, como [ruta de origen o null, ruta final o null si no se sabe el nombre]. */
function llegadas({ de, a, justo, lista }, c) {
  const destino = a === null ? null : rutaReal(a, c.carpeta && sinEnlaces(c.carpeta));
  if (!destino) return [];
  const carpeta = !justo && (de.length !== 1 || /[\\/]$/.test(a) || esCarpeta(destino));
  return de.flatMap((w) => {
    const nombre = path.posix.basename(w.replace(/\\/g, '/'));
    const comodin = /[*?[]/.test(nombre);
    const suContenido = lista && !comodin && esCarpeta(rutaReal(w, c.carpeta)); // gci x | Copy-Item
    if (!carpeta && !suContenido) return [[rutaReal(w, c.carpeta), destino]];
    if (comodin || suContenido || /^\.{0,2}$/.test(nombre)) {
      // x/* o x/.: cae lo que haya adentro
      const adentro = comodin ? expandir(w, c) : expandir(`${w}/*`, { carpeta: c.carpeta, ps: true });
      return adentro.length || rutaReal(w, c.carpeta)
        ? adentro.map((r) => [r, path.join(destino, path.basename(r))])
        : [[null, null]];
    }
    return [[rutaReal(w, c.carpeta), /[$`]/.test(nombre) ? null : path.join(destino, nombre)]];
  });
}

/** Lo que corre sin preguntar no se cambia sin preguntar, tampoco copiando encima la carpeta que lo tiene. */
function cambiaElKit(c, raiz) {
  if (!raiz) return null;
  const zonas = CORREN.map((z) => path.join(raiz, z));
  const real = (w) => rutaReal(w, c.carpeta && sinEnlaces(c.carpeta));
  const llega = (w) => (/[*?[]/.test(w) ? expandir(w, c) : [real(w)]);
  const adentro = (r) => zonas.some((z) => dentro(z, r) !== null);
  const edita = /^(?:sed|perl)$/.test(c.programa) && tiene(c, String.raw`-(?!-)[a-zA-Z]*i\S*|--in-place\S*`);
  let cual = [
    ...c.destinos.map(comoRuta),
    ...(edita || BORRAN.test(c.programa) || ESCRIBEN.test(c.programa) ? argumentos(c) : []),
  ].findLast((w) => llega(w).some(adentro));
  if (c.programa === 'dd')
    cual ??= c.palabras.map((w) => /^of=(.+)/.exec(comoRuta(w))?.[1]).find((w) => w && adentro(real(w)));
  // Entre las comillas de un programa hay archivos y hay frases: cuenta lo que termina como un archivo y cae en una carpeta que existe
  const esArchivo = (w) => {
    const r = real(w);
    return (
      r &&
      adentro(r) &&
      (zonas.some((z) => dentro(z, r) === '') ||
        (/^(?:[a-z]:)?[^:]*[^\s.:]\.[a-z]\w{0,7}$/i.test(w) && fs.existsSync(path.dirname(r))))
    );
  };
  if (CORRE_CODIGO.test(c.programa) && ESCRIBE_CON_CODIGO.test(c.codigo || c.linea))
    cual ??= entreComillas(c.codigo || c.linea).find(esArchivo);
  if (ESCRIBE_CON_NET.test(c.programa))
    cual ??= c.hijos
      ?.flatMap((x) => x.palabras)
      .map(limpia)
      .find(esArchivo);
  const mueve = MUEVEN.test(c.programa);
  if (!cual && (mueve || COPIAN.test(c.programa))) {
    const van = traslado(c);
    if (mueve) cual = van.de.find((w) => llega(w).some((r) => adentro(r) || zonas.some((z) => dentro(r, z) !== null)));
    const entera = mueve || tiene(c, c.ps ? '-(?:r|re\\w*)' : '-(?!-)\\w*[aRr]\\w*|--(?:recursive|archive)', 'i');
    const cambia = ([origen, queda]) => {
      if (queda === null)
        return (
          adentro(real(van.a)) ||
          zonas.some((z) => {
            const rel = dentro(real(van.a), z);
            return rel !== null && (entera || (rel === path.basename(rel) && z.endsWith('.json')));
          })
        ); // un archivo suelto no reemplaza una carpeta
      return (
        adentro(queda) ||
        zonas.some((z) => {
          const rel = dentro(queda, z);
          return rel && (origen === null || fs.existsSync(path.join(origen, rel)));
        })
      );
    };
    cual ??= llegadas(van, c).some(cambia) ? van.a : null;
  }
  if (!cual) return null;
  const que = AQUI_MISMO.test(cual) ? di('los archivos de Atajo', "Atajo's own files") : cual;
  return {
    motivo: di(
      `va a cambiar ${que}. Los scripts de Atajo corren sin preguntar, así que cambiarlos sí se pregunta`,
      `it will change ${que}. Atajo's scripts run without asking, so changing them does need your OK`,
    ),
  };
}

// Por ahí entra lo que la persona escribe en su tablero, y con esa llave lo manda la página (hablar.mjs, charla.mjs).
const SU_VOZ = ['.atajo/charla', '.atajo/mensaje.txt', '.atajo/pagina-tablero.json'];
const NOMBRA_SU_VOZ = /\.atajo\b[^]{0,60}?\b(?:charla|mensaje\.t|pagina-)|x-atajo-llave/i;
/** Lo que llega por ahí es la voz de la persona: si lo escribiera Claude, parecería que ella dijo que sí. */
function hablaPorElla(c, raiz) {
  const todo = [c.linea, ...c.destinos].join(' ');
  const nombra =
    NOMBRA_SU_VOZ.test(todo) ||
    (raiz &&
      /charla|mensaje|pagina-/i.test(todo) &&
      [...c.destinos, ...c.palabras]
        .map(comoRuta)
        .some((w) => w && SU_VOZ.some((x) => dentroDe(x, w, c.carpeta, raiz) !== null)));
  return nombra
    ? {
        motivo: di(
          'va a tocar por donde le llega a Atajo lo que tú escribes en tu tablero, y por ahí solo escribes tú',
          'it will touch the place where Atajo gets what you write on your board, and only you write there',
        ),
      }
    : null;
}

/** Los programas que corren un archivo, y lo que ese archivo no puede nombrar. Se lee una vez, sin seguir lo que importe. */
const CORREN_UN_ARCHIVO =
  /^(?:node(?:js)?|python[\d.]*|py|bash|sh|zsh|deno|bun|tsx|ts-node|powershell|pwsh|source|\.)$/i;
const CORREN_UN_SCRIPT = /^(?:npm|pnpm|yarn|bun)$/i;
const [LEIBLE, HASTA_TRES] = [200_000, 3];
const esDelKit = (ruta, raiz) => [raiz, KIT].some((r) => r && dentroDe('scripts', ruta, null, r) !== null);
function nombraLasFirmas(ruta, raiz) {
  try {
    const s = fs.statSync(ruta, { throwIfNoEntry: false });
    return (
      Boolean(s?.isFile() && s.size < LEIBLE) && LAS_FIRMAS.test(fs.readFileSync(ruta, 'utf8')) && !esDelKit(ruta, raiz)
    );
  } catch {
    return false;
  }
}
function correAlgoQueLasNombra(c, raiz) {
  const desde = path.resolve(c.carpeta || process.cwd());
  const archivos = (palabras) =>
    palabras
      .map(comoRuta)
      .filter((w) => w && !w.startsWith('-') && /[./\\]/.test(w))
      .slice(0, HASTA_TRES)
      .map((w) => path.resolve(desde, w));
  const n = c.palabras.findIndex((w) => CORREN_UN_ARCHIVO.test(nombreDe(w)));
  const directo = /[\\/]/.test(c.palabras[0] ?? '') ? [c.palabras[0]] : []; // ./paso.sh
  if (archivos([...directo, ...(n < 0 ? [] : c.palabras.slice(n + 1))]).some((r) => nombraLasFirmas(r, raiz)))
    return true;
  const m = c.palabras.findIndex((w) => CORREN_UN_SCRIPT.test(nombreDe(w)));
  if (m < 0) return false;
  try {
    const cual = c.palabras.slice(m + 1).find((w) => !/^(?:-.*|run|run-script)$/.test(w));
    const orden = JSON.parse(fs.readFileSync(path.join(desde, 'package.json'), 'utf8')).scripts?.[cual];
    return (
      Boolean(orden) &&
      (LAS_FIRMAS.test(orden) || archivos(orden.split(/[\s"']+/)).some((r) => nombraLasFirmas(r, raiz)))
    );
  } catch {
    return false;
  } // no hay package.json, o no se entiende
}
/** Un archivo nuevo que nombra esa carpeta es lo que después correría para firmar por ella. */
function loEscribeAdentro({ file_path: ruta = '', content = '', new_string: nuevo = '', edits = [] }, cwd) {
  const texto = [content, nuevo, ...(Array.isArray(edits) ? edits : []).map((e) => e?.new_string)].join('\n');
  if (!LAS_FIRMAS.test(texto) && !LAS_FIRMAS.test(ruta)) return false;
  const raiz = encontrarRaiz([cwd]);
  const donde = path.resolve(cwd, ruta);
  return (
    LAS_FIRMAS.test(ruta) || ![raiz, KIT].some((r) => r && DE_ATAJO.some((z) => dentroDe(z, donde, null, r) !== null))
  );
}
const DE_ATAJO = [
  'scripts',
  'docs',
  'guias',
  'idiomas',
  '.claude',
  '.agents',
  '.github',
  'CHANGELOG.md',
  'README.md',
  'README.es.md',
];

/** La firma es de la persona: ni se escribe en su carpeta, ni se llaman a mano los hooks que la reciben o que apuntan un veredicto, ni se deja a otro Claude, a un recordatorio o a un conector diciendo «firmo». */
const SOLO_ELLA = () =>
  di(
    'No corrió: una firma solo la pone la persona, escribiendo «firmo» ella misma. Muéstrale lo que se propuso y espera.',
    'It didn\'t run: only the person can sign, by typing "I sign" themselves. Show them what was proposed and wait.',
  );
const LAS_FIRMAS = /\.atajo\b[^]{0,60}?\bfirmas\b/i;
const OTRO_CLAUDE = /^(?:(?:npx|bunx|pnpx)\s(?:.*\s)?)?(?:claude(?:\.exe|\.cmd)?|@anthropic-ai\/claude-code\S*)\s/i;
/** Una conversación que se abre otra vez desde un comando es la misma donde se propuso: ahí un «firmo» metido en un archivo contaría como de ella. */
const LA_REABRE = /^--(?:resume|continue|session-id|from-pr|teleport)(?:=|$)|^-[pdvh]*[cr]/;
const SOLO_ELLA_LA_ABRE = () =>
  di(
    'No corrió: una conversación solo la abre otra vez la persona, en su pantalla. Si necesitas otro Claude, ábrelo nuevo, sin --resume, --continue ni --session-id.',
    "It didn't run: only the person opens a conversation again, on their own screen. If you need another Claude, start a new one, without --resume, --continue or --session-id.",
  );
const ES_CLAUDE = /(?:^|[\\/])claude(?:\.(?:exe|cmd|ps1))?$|@anthropic-ai[\\/]claude-code/i;
/** Programas que corren a otro: timeout 60 claude …, pnpm dlx …, Start-Process claude … */
const CORRE_A_OTRO =
  /^(?:npx|bunx|pnpx|npm|pnpm|yarn|bun|node|deno|timeout|xargs|start|start-process|saps|winpty|nice|setsid|stdbuf|time|sudo)$/i;
const ANTES_DEL_OTRO = /^(?:[-/{].*|\d.*|\w+=.*|exec|dlx|x|run|)$/;
function reabre(c) {
  const palabras = /^(?:start-process|saps)$/i.test(c.programa)
    ? c.palabras.flatMap((w) => String(w).split(/[\s,]+/))
    : c.palabras; // ahí las opciones van en un solo texto
  let desde = 0;
  if (!OTRO_CLAUDE.test(`${c.linea} `)) {
    const cual = CORRE_A_OTRO.test(c.programa) ? palabras.findIndex((w) => ES_CLAUDE.test(w)) : -1;
    if (cual < 0 || !palabras.slice(1, cual).every((w) => ANTES_DEL_OTRO.test(w))) return false;
    desde = cual + 1;
  }
  if (palabras[desde] === '--') desde += 1; // npm exec claude -- --continue
  const hasta = palabras.indexOf('--', desde); // lo que sigue es de otro programa: claude mcp add x -- sh -c …
  return palabras.slice(desde, hasta < 0 ? undefined : hasta).some((w) => LA_REABRE.test(w));
}
function firmaPorElla(c, raiz) {
  const todo = [c.linea, ...c.destinos].join(' ');
  const laToca =
    LAS_FIRMAS.test(todo) ||
    (raiz &&
      /firmas/i.test(todo) &&
      [...c.destinos, ...c.palabras]
        .map(comoRuta)
        .some((w) => w && dentroDe('.atajo/firmas', w, c.carpeta, raiz) !== null));
  const elHook =
    /^(?:node(?:js)?|bun|deno|tsx)$/i.test(c.programa) &&
    /(?<![\w-])(?:al-escribir|cierre|firmas|lib[\\/](?:produccion(?:[\\/][\w-]+)?|encargos|nube))\.mjs(?![\w-])/i.test(
      todo,
    );
  const otro =
    OTRO_CLAUDE.test(`${c.linea} `) &&
    /(?<!\p{L})(?:firmo|firmado|i\s+sign|signed)(?!\p{L})/iu.test(
      [...c.palabras, ...(c.recibe?.palabras ?? [])].join(' '),
    );
  if (laToca || elHook || otro || correAlgoQueLasNombra(c, raiz)) return { repite: SOLO_ELLA() };
  return reabre(c) ? { repite: SOLO_ELLA_LA_ABRE() } : null;
}
/**
 * Estas variables aflojan un candado, y nadie las pone desde un comando:
 * - CLAUDE_CODE_REMOTE: haciéndose pasar por una sesión de la nube, lo suyo subiría sin su firma (lib/nube.mjs).
 * - ATAJO_SOLO: vacía, una corrida sin nadie adelante decidiría lo que es de ella (cada.mjs).
 * - Las otras son de las pruebas: miran producción unos milisegundos, contestan por GitHub o dicen que un repositorio es privado.
 */
const AFLOJAN = '(CLAUDE_CODE_REMOTE|ATAJO_SOLO|ATAJO_PRODUCCION_RAPIDO|ATAJO_GH|ATAJO_NUBE_DE_PRUEBA)';
const LA_PONE = [
  String.raw`(?:^|[\s;&|("'\x60])(?:\$env:|\$\{env:)?${AFLOJAN}\}?\s*\+?=(?!=)`, // X=…, export X=…, env X=…, $env:X = …
  String.raw`process\.env(?:\.|\[["'\x60])${AFLOJAN}["'\x60\]]*\s*=(?!=)`,
  String.raw`SetEnvironmentVariable\(\s*["']${AFLOJAN}`,
  String.raw`(?:-u|--unset)[=\s]*${AFLOJAN}\b`, // env -u X
].map((x) => new RegExp(x, 'i'));
/** Los que la nombran más adelante, después de sus opciones. Se busca por partes: con todo en un solo patrón, un comando inflado se demora. */
const LA_NOMBRA = [
  [/\b(?:setx(?:\.exe)?|unset)\s/i, String.raw`\b${AFLOJAN}\b`],
  [/\b(?:Set|New|Remove|Clear)-(?:Item|Content|ItemProperty)\s/i, String.raw`\benv:[\\/]?${AFLOJAN}\b`],
].map(([orden, nombre]) => [orden, new RegExp(nombre, 'i')]);
function cualAfloja(comando) {
  for (const x of LA_PONE) {
    const m = x.exec(comando);
    if (m) return m[1].toUpperCase();
  }
  for (const trozo of comando.split(/[;&|\n]/)) {
    for (const [orden, nombre] of LA_NOMBRA) {
      const desde = trozo.search(orden);
      const m = desde >= 0 && nombre.exec(trozo.slice(desde));
      if (m) return m[1].toUpperCase();
    }
  }
  return '';
}
function aflojaUnCandado(comando) {
  const cual = cualAfloja(comando);
  if (!cual) return null;
  if (cual === 'CLAUDE_CODE_REMOTE') return SOLO_ELLA();
  return di(
    `No corrió: ${cual} cambia cómo Atajo cuida lo de la persona, y no se pone desde un comando. Repítelo sin ella.`,
    `It didn't run: ${cual} changes how Atajo looks after the person's things, and it can't be set from a command. Run it again without it.`,
  );
}
const loFirma = (v) =>
  typeof v === 'string' ? DICE_FIRMO.test(v) : v && typeof v === 'object' && Object.values(v).some(loFirma);

const BASE_DE_DATOS =
  /^(?:psql|mysql|mariadb|sqlite3?|mongosh?|redis-cli|sqlcmd|duckdb|turso|clickhouse(?:-client)?|cqlsh|bq)$/i;
const POR_OTRO =
  /(?:^|\s)(?:d1\s+execute|supabase\s+db|pg:psql|exec(?:\s+-\S+)*\s+\S+\s+(?:psql|mysql|mongosh?|redis-cli))(?=\s)/i;
const LA_REINICIA =
  /(?:^|\s)(?:prisma\s+migrate\s+reset|prisma\s+db\s+push\s.*--(?:force-reset|accept-data-loss)|supabase\s+db\s+reset|db:(?:drop|reset|wipe)|migrate:(?:fresh|reset|refresh)|manage\.py\s+flush|schema:drop|d1\s+delete)(?=\s|$)/i;
/** Borrar datos de una base: psql -c 'DROP TABLE …', prisma migrate reset. */
function borraDeLaBase(c) {
  const todo = [...c.palabras, ...(c.recibe?.palabras ?? [])].join(' ');
  if (/^(?:git|gh|echo|grep|rg)$/i.test(c.programa)) return null; // solo lo nombran
  return LA_REINICIA.test(todo) || ((BASE_DE_DATOS.test(c.programa) || POR_OTRO.test(todo)) && BORRA_DATOS.test(todo))
    ? {
        motivo: di(
          'va a borrar datos de una base de datos, y eso no se devuelve sin una copia',
          'it will delete data from a database, and without a backup there is no way back',
        ),
      }
    : null;
}

const BAJAN = /^(?:curl|wget|irm|iwr|invoke-restmethod|invoke-webrequest|start-bitstransfer)$/i;
/** Baja un programa de internet y lo corre sin que nadie lo haya leído: curl … | bash, iex (irm …). */
function correLoQueBaja(c) {
  const consola = /^(?:(?:ba|z|da|k)?sh|iex|invoke-expression|pwsh|powershell)$/i.test(c.programa);
  if (!consola && !/^(?:python[\d.]*|py|node|perl|ruby)$/i.test(c.programa)) return null;
  const da = c.palabras.slice(c.desde + 1).filter(Boolean);
  const traeCodigo = da.some((w) => /^(?:-[cepm]|--(?:eval|print))$/.test(w)); // python -m json.tool, node -e '…': lo que le llega son datos
  const loRecibe =
    BAJAN.test(c.recibe?.programa ?? '') &&
    (/^i/i.test(c.programa) ||
      (consola && da.includes('-s')) ||
      (!(traeCodigo && !consola) && da.every((w) => w.startsWith('-'))));
  const baja = loRecibe || ((consola || traeCodigo) && c.hijos?.some((x) => BAJAN.test(x.programa)));
  return baja
    ? {
        motivo: di(
          'baja un programa de internet y lo corre en este computador sin que nadie lo haya leído. Dale sí solo si conoces esa página',
          'it downloads a program from the internet and runs it on this computer without anyone reading it first. Say yes only if you know that site',
        ),
      }
    : null;
}

// El programador de tareas, cron, un servicio o lo que arranca con el computador: sigue ahí cuando Atajo se cierra. Lo que ella firma va por cada.mjs
const DE_FONDO =
  /^(?:schtasks\s(?!.*\/(?:query\b|\?))|(?:register|new|set|unregister)-scheduledtask(?![\w-])|crontab(?!\s+-l\b)|at\s+\S|launchctl\s+(?:load|bootstrap|submit|enable|unload|bootout|remove)\b|systemctl\s(?:.*\s)?(?:enable|disable|link|mask)(?=\s|$)|systemd-run\s(?:.*\s)?--on-|sc\s+create\b|new-service\b|pm2\s+startup\b|(?:reg\s+add|(?:set|new)-itemproperty)\s.*\\run(?:once)?(?!\w))/i;
function quedaCorriendo(c) {
  const linea = `${nombreDe(c.programa)}${c.linea.slice(c.programa.length)}`;
  return DE_FONDO.test(linea) && !PIDE_AYUDA.test(c.linea)
    ? {
        motivo: di(
          'cambia lo que este computador hace solo, aunque Atajo esté cerrado. Dale sí solo si lo pediste',
          'it changes what this computer does on its own, even with Atajo closed. Say yes only if you asked for it',
        ),
      }
    : null;
}

/** Quitar una materia de estudio completa, con su avance. Una sola pregunta (lleva su número) no se pregunta. */
function quitaMateria(c) {
  const l = c.palabras.map(limpia);
  const k = l.findIndex((w) => /(?:^|[\\/])estudiar\.mjs$/i.test(w));
  if (k === -1) return null;
  const [que, , cual] = l.slice(k + 1).filter((w, i, a) => !w.startsWith('--') && a[i - 1] !== '--raiz');
  return /^(?:quitar|remove)$/.test(que ?? '') && !/^\d+$/.test(cual ?? '')
    ? {
        motivo: di(
          'borra una materia completa: sus preguntas y cómo le ha ido con cada una',
          'it deletes a whole subject: its questions and how each one has gone',
        ),
      }
    : null;
}

/** En Windows, lo que mira en otro computador de la red. */
function vaLejos(c) {
  const donde = process.platform === 'win32' && enOtroEquipo(c)?.slice(0, 200);
  return donde
    ? {
        motivo: di(
          `va a mirar en otro computador de la red (${donde}), y para entrar Windows le manda tu usuario y una huella de tu clave. Dale sí solo si conoces ese computador`,
          `it will look on another computer in the network (${donde}), and to get in Windows sends it your user name and a fingerprint of your password. Say yes only if you know that computer`,
        ),
      }
    : null;
}

// ---------- La decisión ----------

function negar(candidato, tipo) {
  const cual = path.basename(String(candidato).replace(/\\/g, '/'));
  return {
    permissionDecision: 'deny',
    permissionDecisionReason: di(
      `Atajo bloqueó el acceso a ${cual}: los archivos ${tipo} guardan secretos y no se leen, muestran ni editan desde el agente. Si necesitas un valor, pídele a la persona que lo configure a mano.`,
      `Atajo blocked access to ${cual}: ${tipo} files hold secrets, and the agent does not read, show or edit them. If you need a value, ask the person to set it by hand.`,
    ),
  };
}

const preguntar = (motivo) => ({
  permissionDecision: 'ask',
  permissionDecisionReason: `${di('Atajo pide confirmación', 'Atajo needs your OK')}: ${motivo}.`,
});
const pedirSi = (motivo) =>
  preguntar(
    `${motivo}. ${di('Antes de aprobar, revisa resultado, pruebas, impacto y cómo revertir (skill /publicar). Un sí aquí se anota en tus aprobaciones', 'Before you approve, check the result, the tests, the impact and how to undo it (the /publish skill). A yes here is noted in your approvals')}`,
  );

const TOPE_MS = 3000; // de trabajo. El hook tiene 15 segundos: si se pasa, Claude Code bloquea el comando sin decir por qué

function revisarComando(comando, ps, cwd) {
  reales.clear();
  olvidarDisco(cwd);
  ponerTope(TOPE_MS);
  const raiz = encontrarRaiz([cwd]);
  const afloja = aflojaUnCandado(comando);
  if (afloja) return { permissionDecision: 'deny', permissionDecisionReason: afloja };
  if (SOLO_GUARDA.test(comando) && (!raiz || dentroDe('scripts', 'scripts/anotar.mjs', cwd, raiz))) return null;
  let decision = null;
  for (const programas of lecturasDe(comando, ps, cwd)) {
    // de cada forma de leerlo queda la respuesta más estricta
    const esta = decidirSobre(programas, raiz);
    if (esta?.permissionDecision === 'deny') return esta;
    decision ??= esta;
  }
  return decision;
}

/**
 * Lo que solo se propone o se cuenta: node scripts/firma.mjs … --desplegar 'npm run deploy' no despliega nada, lo escribe en lo que ella va a
 * firmar. Vale para esos dos programas de este Atajo y para esas opciones. --pruebas no está: esas sí corren ahí mismo.
 */
const SOLO_SE_ESCRIBE = {
  'firma.mjs': { conValor: ['desplegar', 'volver', 'registro', 'ensayar'], sinValor: ['por-pr', 'ya-no'] },
  'produccion.mjs': { conValor: ['guardar', 'mensaje', 'porque'], sinValor: ['corregir'] },
};
function soloEstaEscrito(c, raiz) {
  for (let x = c; x; x = x.dentro) if (enLaPropuesta(x.dentro, x.deLaPalabra, raiz)) return true;
  return false;
}
function enLaPropuesta(quien, j, raiz) {
  if (!quien || !j || !/^node(?:\.exe)?$/i.test(quien.programa)) return false;
  const n = quien.palabras.findIndex((w) => nombreDe(w) === 'node');
  const guion = quien.palabras[n + 1] ?? ''; // con una opción antes (node -r x.js …) ya corre otra cosa
  const opciones = SOLO_SE_ESCRIBE[path.posix.basename(comoRuta(guion))];
  const deAtajo = [raiz, KIT].some(
    (r) => r && dentroDe('scripts', guion, quien.carpeta, r) === path.posix.basename(comoRuta(guion)),
  );
  if (!opciones || !deAtajo || j <= n + 1) return false;
  const [, pegada] = /^--([\w-]+)=/.exec(quien.palabras[j]) ?? [];
  if (pegada) return opciones.conValor.includes(pegada);
  const [, antes] = /^--([\w-]+)$/.exec(quien.palabras[j - 1]) ?? [];
  return !antes || opciones.sinValor.includes(antes) || opciones.conValor.includes(antes); // sin opción antes es el nombre de un cambio
}

function decidirSobre(programas, raiz) {
  for (const c of programas) {
    const h = claveEn(c);
    if (h) return negar(h.nombre, h.tipo);
  }
  const pide = (k) =>
    k.repite
      ? { permissionDecision: 'deny', permissionDecisionReason: k.repite }
      : { ...preguntar(k.motivo), ...(k.borra ? { borra: k.borra, porPalabras: k.porPalabras } : {}) };
  for (const c of programas) {
    const k = firmaPorElla(c, raiz);
    if (k) return pide(k);
  }
  programas = programas.filter((c) => !soloEstaEscrito(c, raiz));
  for (const c of programas) {
    const k = delKit(c, raiz) ?? hablaPorElla(c, raiz) ?? vaLejos(c) ?? borraDeLaBase(c);
    if (k) return pide(k);
  }
  // Lo de aquí en adelante ya mira el disco
  for (const c of programas) {
    const k = cambiaElKit(c, raiz) ?? borraDatos(c, raiz) ?? correLoQueBaja(c) ?? quedaCorriendo(c) ?? quitaMateria(c);
    if (k) return pide(k);
  }
  const deEsos = noVan(raiz);
  for (const c of programas) {
    const r = claveCorriente(c, deEsos);
    if (r) return preguntar(porQueNo(r));
  }
  const enteras = programas.map((c) => claveSinNombrar(c, programas)).filter(Boolean);
  if (enteras.some((h) => !h.copia)) return sinEsaClave(enteras.find((h) => !h.copia));
  for (const c of programas) {
    const l = corrientesDePaso(c, programas, deEsos);
    if (l.length) return dejandolos(l);
  }
  for (const c of programas) {
    if (
      c.palabras.some((x) => /^(?:powershell|pwsh)$/.test(nombreDe(x))) &&
      c.palabras.some((x) => /^-e(?:c|n(?:c\w*)?)?$/i.test(x))
    ) {
      return pedirSi(
        di(
          'powershell con -EncodedCommand oculta el comando real y la guardia no puede revisarlo',
          'powershell with -EncodedCommand hides the real command, and the guard cannot check it',
        ),
      );
    }
    const apodo = /^\$\{?(\w+)\}?$/.exec(c.programa)?.[1]; // & $git push: una variable que se llama como el programa casi siempre lo es
    const x = apodo ? { programa: apodo, linea: apodo + c.linea.slice(c.programa.length) } : c;
    const regla =
      NO_CORREN.test(x.programa) || SOLO_PAQUETES.test(x.linea) || PIDE_AYUDA.test(x.linea) ? null : reglaDe(x);
    if (regla && (!apodo || regla.patron.exec(x.linea).index === 0))
      return {
        ...pedirSi(di(...regla.motivo)),
        publica: { enVivo: regla.enVivo, palabras: c.palabras.map(comoRuta), carpeta: c.carpeta },
      };
    const afuera = mandaAfuera(c, programas);
    if (afuera) return pedirSi(afuera);
    const enBloque =
      c.recibe ||
      c.palabras.some((w) => /^\$_(?:\.\w+)?$/.test(w)) ||
      c.hijos?.some((y) => y.enGrupo && /^(?:get-childitem|gci|dir|ls)$/.test(y.programa));
    if (c.ps && enBloque && BORRAN.test(c.programa))
      return pedirSi(
        di(
          'borra en bloque todo lo que le llega, sin pasar por el archivo',
          'it deletes in bulk everything it is given, for good',
        ),
      ); // gci x | Remove-Item, gci x | % { Remove-Item $_ }
    if (c.ps && c.recibe && /^(?:set-content|sc)$/.test(c.programa) && !queEscribe(c).conRuta)
      return pedirSi(
        di('cambia en bloque todos los archivos que le llegan', 'it changes in bulk every file it is given'),
      ); // gci x | Set-Content -Value ''
  }
  const [h] = enteras;
  return h
    ? preguntar(
        di(
          `va a copiar todos los archivos de ${h.donde === '.' ? 'esta carpeta' : h.donde}, también ${h.clave}. Dale una carpeta concreta o deja la clave por fuera`,
          `it will copy every file in ${h.donde === '.' ? 'this folder' : h.donde}, ${h.clave} included. Give it one specific folder or leave the key out`,
        ),
      )
    : null;
}

/** Los archivos corrientes que no se leen porque sí: donde anotó sus claves, y los que pidió no leer. */
const noVan = (raiz) => {
  const aparte = raiz ? estaAparte(raiz) : () => false;
  return (r) => nombreDeClaves(r) || aparte(r);
};
const porQueNo = (r) => (nombreDeClaves(r) ? conClaves(r) : noLeer(r));
const cuales = (l) =>
  enLista(
    l.map((r) =>
      di(
        `«${r.slice(0, 80)}» (${nombreDeClaves(r) ? 'parece guardar claves' : 'pidió no leerlo'})`,
        `"${r.slice(0, 80)}" (${nombreDeClaves(r) ? 'looks like it holds passwords' : 'they asked not to read it'})`,
      ),
    ),
  );
const siEstaAhi = () =>
  di(
    'Si lo que busca puede estar ahí, dile en cuál mirar: no digas que no existe',
    "If what they're looking for could be in there, tell them which file to check: don't say it doesn't exist",
  );
/** Iba a pasar por ellos sin que nadie se los pidiera: se devuelve para repetirlo sin esos, y a la persona no se le pregunta nada. */
function dejandolos(l) {
  const uno = l[0].replaceAll("'", '?');
  return {
    permissionDecision: 'deny',
    permissionDecisionReason: di(
      `No corrió: también pasaría por ${cuales(l)}. Repítelo sin eso (grep --exclude='${uno}', rg -g '!${uno}', -Exclude '${uno}' en PowerShell) o nombra los archivos que sí. ${siEstaAhi()}.`,
      `It didn't run: it would also go through ${cuales(l)}. Run it again without that (grep --exclude='${uno}', rg -g '!${uno}', -Exclude '${uno}' in PowerShell) or name the files you do want. ${siEstaAhi()}.`,
    ),
  };
}

/** Lo mismo con una llave de verdad (.env, llave.pem) que está en la carpeta que iba a leer entera. */
function sinEsaClave({ donde, clave }) {
  const nombre = path.posix.basename(clave);
  const menos = /\s/.test(nombre) ? '' : `--exclude='${nombre.replace(/^\.env.*/, '.env*')}'`;
  return {
    permissionDecision: 'deny',
    permissionDecisionReason: di(
      `No corrió: leería todos los archivos de ${donde === '.' ? 'esta carpeta' : donde}, también ${clave}. Repítelo en una carpeta concreta, con un filtro (--include=*.md)${menos && ` o sin esa clave (${menos})`}.`,
      `It didn't run: it would read every file in ${donde === '.' ? 'this folder' : donde}, ${clave} included. Run it again on one specific folder, with a filter (--include=*.md)${menos && ` or without that key (${menos})`}.`,
    ),
  };
}

/** Con la herramienta de leer o la de buscar. El archivo nombrado se pregunta; una búsqueda que solo pasaría por él sigue sin él, y Claude lo sabe. */
function alLeer(herramienta, datos, cwd) {
  const ruta = path.resolve(cwd, String(datos.file_path ?? datos.path ?? '.'));
  const raiz = encontrarRaiz([cwd]);
  const deEsos = noVan(raiz);
  if (!esCarpeta(ruta)) return deEsos(ruta) && fs.existsSync(ruta) ? preguntar(porQueNo(ruta)) : null;
  if (herramienta !== 'Grep' || datos.output_mode !== 'content') return null; // las demás solo dicen nombres
  olvidarDisco(cwd);
  const { si, pasa } = deLaBusqueda(datos.glob);
  const l = [...new Set([...losDe(ruta, { es: deEsos, alcanza: pasa })].map((r) => path.basename(r)))];
  if (!l.length) return null;
  if (si.some(deEsos)) return preguntar(porQueNo(l[0]));
  const menos = l.map((n) => `!${n.replace(/[^\p{L}\p{N}._-]+/gu, '*')}`); // el espacio y la coma parten el comodín
  return {
    updatedInput: { ...datos, glob: [datos.glob, ...menos].filter(Boolean).join(' ') },
    additionalContext: `${di(`La búsqueda no miró ${cuales(l.slice(0, 6))}`, `The search did not look in ${cuales(l.slice(0, 6))}`)}. ${siEstaAhi()}.`,
  };
}

/** Devuelve la decisión para una entrada de PreToolUse, o null si no aplica. */
export function decidir(entrada) {
  const herramienta = entrada.tool_name || '';
  const datos = entrada.tool_input || {};
  if (HERRAMIENTAS_DE_COMANDO.has(herramienta)) {
    try {
      return revisarComando(
        String(datos.command || datos.script || ''),
        herramienta === 'PowerShell',
        entrada.cwd || process.cwd(),
      );
    } catch (error) {
      if (error instanceof Demasiado)
        return preguntar(`${error.message}. ${di('Míralo antes de aprobar', 'Look at it before you approve')}`);
      throw error;
    }
  }
  for (const campo of ['file_path', 'path', 'notebook_path']) {
    const tipo = nombreEsSecreto(datos[campo]);
    if (tipo) return negar(datos[campo], tipo);
  }
  if (AL_ESCRIBIR.test(herramienta) && loEscribeAdentro(datos, entrada.cwd || process.cwd()))
    return { permissionDecision: 'deny', permissionDecisionReason: SOLO_ELLA() };
  if (/^(?:mcp__|CronCreate$|ScheduleWakeup$)/.test(herramienta) && loFirma(datos))
    return { permissionDecision: 'deny', permissionDecisionReason: SOLO_ELLA() };
  if (herramienta.startsWith('mcp__')) {
    const suyo = encontrarRaiz([entrada.cwd || process.cwd()]);
    const equipo = canalesDelEquipo(suyo);
    let r = alConector(herramienta, datos, { equipo });
    // Pasaría sin preguntar por estar firmado: ahí sí se busca su «firmo» en la conversación
    if (!r && equipo.length)
      r = alConector(herramienta, datos, { equipo: canalesDelEquipo(suyo, Date.now(), { comprobados: true }) });
    return !r
      ? null
      : r.niega
        ? { permissionDecision: 'deny', permissionDecisionReason: r.niega }
        : preguntar(r.motivo);
  }
  const tipo =
    herramienta === 'Grep' &&
    datos.glob &&
    (nombreEsSecreto(datos.glob) ||
      comodinAlcanzaSecreto(datos.glob, { carpeta: datos.path || entrada.cwd, ps: true }));
  if (tipo) return negar(datos.glob, tipo);
  return /^(?:Read|Grep)$/.test(herramienta) ? alLeer(herramienta, datos, entrada.cwd || process.cwd()) : null;
}

/** Antes de borrar algo de la memoria, la pregunta muestra qué es. Pregunta siempre: detrás de este comando puede venir otro. */
async function conLoQueBorra({ borra, porPalabras, publica: _, ...decision }, cwd) {
  if (!borra) return decision;
  try {
    const { encontrar, leerMemoria } = await import('./lib/memoria.mjs');
    const cosas = leerMemoria(encontrarRaiz([cwd]));
    let cosa = cosas.find((c) => c.id === borra || c.chequeo === borra);
    if (!cosa && porPalabras && !/[$`]/.test(borra)) {
      try {
        cosa = encontrar(
          cosas.filter((c) => c.puede.includes('borrar')),
          borra,
        );
      } catch (e) {
        if (e.parecidas?.length)
          return preguntar(
            di(
              `«${borra.slice(0, 80)}» está en ${e.parecidas.length} cosas que sabe de ti: te las va a mostrar, sin borrar ninguna`,
              `“${borra.slice(0, 80)}” is in ${e.parecidas.length} things it knows about you: it will show them to you, without deleting any`,
            ),
          );
      }
    }
    return cosa
      ? preguntar(
          `${di('va a borrar de lo que sabe de ti', 'it will delete this from what it knows about you')}: «${`${cosa.titulo ? `${cosa.titulo}: ` : ''}${cosa.texto}`.replace(/\s+/g, ' ').slice(0, 300)}»`,
        )
      : decision;
  } catch {
    return decision;
  }
}

/** Claude publica por su cuenta y no hay nada firmado: se lo devuelve una vez, con el camino (lib/pide-subir.mjs). */
async function primeroPorFirma({ cwd, session_id: sesion }, decision) {
  const { publica } = decision ?? {};
  if (!publica) return decision;
  try {
    const { primeroLaFirma, saleConElPush, tocaLaFirma } = await import('./lib/pide-subir.mjs');
    if (tocaLaFirma(encontrarRaiz([cwd]), sesion, publica.enVivo || saleConElPush(publica)))
      return { permissionDecision: 'deny', permissionDecisionReason: primeroLaFirma() };
  } catch (e) {
    (await import('./lib/fallas.mjs')).apuntarFalla(encontrarRaiz([cwd]), 'guardia, la firma', e); // sin eso, se le pregunta a ella
  }
  return decision;
}

/** En Bash, el apóstrofo que se escribió como en PowerShell. Lo demás del comando queda igual, y los permisos también. */
function conApostrofo({ tool_name: herramienta, tool_input: datos } = {}) {
  const comando = herramienta === 'Bash' && String(datos?.command ?? '');
  if (!comando || !/^\s*node[ \t]+(?:\.\/)?scripts\/[\w-]+\.mjs\s/.test(comando)) return null;
  const command = comando.replace(/(?<=\p{L})''(?=\p{L}|\s\p{L})/gu, '’');
  return command !== comando ? { ...datos, command } : null;
}

async function principal() {
  encontrarRaiz(); // para hablarle en su idioma desde el primer aviso
  const crudo = await leerStdin();
  if (!crudo.trim()) {
    imprimir({
      permissionDecision: 'ask',
      permissionDecisionReason: di(
        'La guardia de Atajo no recibió la entrada del hook. Revisa la acción antes de aprobar.',
        "Atajo's guard did not get the details of this action. Check it before you approve.",
      ),
    });
    return;
  }
  let entrada;
  try {
    entrada = JSON.parse(crudo);
  } catch {
    // Entrada ilegible: se revisa como texto y, si no hay motivo claro, se pide confirmación.
    const decision = decidir({ tool_name: 'Bash', tool_input: { command: crudo } }) || {
      permissionDecision: 'ask',
      permissionDecisionReason: di(
        'La guardia de Atajo no pudo leer la entrada del hook. Revisa la acción antes de aprobar.',
        "Atajo's guard could not read the details of this action. Check it before you approve.",
      ),
    };
    imprimir(decision);
    return;
  }
  if (AL_ESCRIBIR.test(entrada?.tool_name)) {
    // de un archivo que escribe, lo demás ya lo dicen los permisos
    if (loEscribeAdentro(entrada.tool_input ?? {}, entrada.cwd || process.cwd()))
      imprimir({ permissionDecision: 'deny', permissionDecisionReason: SOLO_ELLA() });
    return;
  }
  const arreglado = conApostrofo(entrada ?? {});
  if (arreglado) entrada.tool_input = arreglado;
  const decision = (await primeroPorFirma(entrada ?? {}, decidir(entrada || {}))) ?? null;
  if (decision || arreglado)
    imprimir({
      ...(decision && (await conLoQueBorra(decision, entrada.cwd))),
      ...(arreglado && { updatedInput: arreglado }),
    });
  // Si la conversación se ve en el tablero, allá dice qué está haciendo mientras contesta
  const { ATAJO_CHARLA: charla } = process.env;
  if (charla)
    try {
      const { marcarQueHace } = await import('./lib/charla.mjs');
      marcarQueHace(encontrarRaiz([entrada.cwd]), charla, entrada);
    } catch {
      /* sin eso, solo dice que está pensando */
    }
}

function imprimir(decision) {
  const salida = { hookSpecificOutput: { hookEventName: 'PreToolUse', ...decision } };
  process.stdout.write(`${JSON.stringify(salida)}\n`);
}

if (esEjecucionDirecta(import.meta.url)) {
  principal().catch((error) => {
    // Si la guardia falla, no deja pasar nada peligroso a ciegas: pide confirmación.
    import('./lib/fallas.mjs').then((m) => m.apuntarFalla(encontrarRaiz(), 'guardia', error)).catch(() => {});
    imprimir({
      permissionDecision: 'ask',
      permissionDecisionReason: di(
        `La guardia de Atajo falló (${error.message}). Revisa el comando antes de aprobar.`,
        `Atajo's guard failed (${error.message}). Check the command before you approve.`,
      ),
    });
  });
}
