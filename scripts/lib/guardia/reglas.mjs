// Lo que publica, borra en bloque o descarta trabajo. Es una tabla: cada regla dice cómo se ve un comando así y qué se le
// cuenta a la persona antes de pedirle el sí. Contesta la primera que aplica. Para cuidar un comando más, se agrega aquí.
//
//   patron   cómo se ve, ya separado de los demás programas del comando
//   motivo   lo que lee la persona, en español y en inglés
//   enVivo   cambia el sitio publicado: sin nada firmado, se devuelve una vez con el camino de la firma (lib/pide-subir.mjs)
//
// Al final está lo que no cabe en una tabla: lo que borra datos de una base, y lo que en PowerShell borra todo lo que le llega.
//
// EN: What publishes, deletes in bulk or throws work away. It is a table: each rule says what such a command looks like
// and what the person is told before being asked for a yes. The first rule that matches is the one that answers. To cover
// one more command, add it here. `enVivo` marks what changes the published site: with nothing signed, it goes back once
// with the way to sign. At the end is what doesn't fit in a table: what deletes data from a database, and what in
// PowerShell deletes everything it is given.

import { di } from '../idiomas.mjs';
import { GIT, NO_CORREN, queEscribe } from '../programas.mjs';
import { BORRAN } from './archivos.mjs';

const con = (resto, banderas = 'i') => new RegExp(String.raw`(?:^|[\s/\\])${resto}`, banderas);
const git = (resto, banderas) => con(GIT + resto, banderas);
const TODO = String.raw`(?:\.\/?|:\/|\*)(?=\s|$)`; // git restore ., :/ o *
const PUBLICA = String.raw`(?:(?:re)?deploy|publish|publicar|desplegar)`;
const ARCHIVO_QUE_PUBLICA = String.raw`${PUBLICA}(?:[-_.](?:prod\w*|live|site|web|app|all|todo|sitio|pagina))?`;
const CORRE_ARCHIVOS = String.raw`(?:node|deno|bun|tsx|ts-node|python[\d.]*|py|bash|sh|zsh|pwsh|powershell|ruby|php|perl)(?:\.exe)?`;
const NO_ES_DE_VERDAD = String.raw`--?(?:dry-?run|help|staging|stage|preview|copy|copia|local|test|check|plan|status)|-h|-n`;

const REGLAS = [
  // git: publicar, y lo que descarta trabajo o la forma de recuperarlo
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
  // Los que publican un sitio, un paquete o algo en GitHub, o lo suben a otro computador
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
  // Los que borran en bloque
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
  REGLAS.find((r) => (c.programa !== 'git' || r.patron.source.startsWith(SOLO_GIT)) && r.patron.test(c.linea));

// Instalar o consultar un paquete no lo corre: npm install vercel. Y pedir ayuda tampoco: gh pr create --help.
const CON_NOMBRE = 'prefix|cwd|dir|filter|workspace';
const SOLO_PAQUETES = new RegExp(
  String.raw`^(?:npm|pnpm|yarn|bun)(?:\s+(?:(?:--(?:${CON_NOMBRE})|-[CFw])\s+\S+|--(?!(?:${CON_NOMBRE})\s)\S+|-(?![CFw]\s|-)\S+))*\s+(?:i|install|add|ci|view|info|show|ls|list|outdated|why|explain|un|uninstall|remove|up|update|upgrade|audit|search|docs|repo|help)(?=\s|$)`,
);
export const PIDE_AYUDA =
  /^(?:git|gh|glab|vercel|netlify|wrangler|firebase|az|docker|podman|kubectl|terraform|supabase|fly|flyctl|railway|gcloud)(?:\s+[a-z][\w-]*)*\s+--help$/;

/** La regla que le toca a un programa que de verdad va a correr, o null. */
export function reglaPara(c) {
  const apodo = /^\$\{?(\w+)\}?$/.exec(c.programa)?.[1]; // & $git push: una variable que se llama como el programa casi siempre lo es
  const x = apodo ? { programa: apodo, linea: apodo + c.linea.slice(c.programa.length) } : c;
  const regla =
    NO_CORREN.test(x.programa) || SOLO_PAQUETES.test(x.linea) || PIDE_AYUDA.test(x.linea) ? null : reglaDe(x);
  return regla && (!apodo || regla.patron.exec(x.linea).index === 0) ? regla : null;
}

/** En PowerShell, lo que borra o cambia todo lo que le llega. No cabe en la tabla: depende de quién se lo pasa. */
export function enBloque(c) {
  if (!c.ps) return null;
  const leLlega =
    c.recibe ||
    c.palabras.some((w) => /^\$_(?:\.\w+)?$/.test(w)) ||
    c.hijos?.some((y) => y.enGrupo && /^(?:get-childitem|gci|dir|ls)$/.test(y.programa));
  if (leLlega && BORRAN.test(c.programa))
    return di(
      'borra en bloque todo lo que le llega, sin pasar por el archivo',
      'it deletes in bulk everything it is given, for good',
    ); // gci x | Remove-Item, gci x | % { Remove-Item $_ }
  if (c.recibe && /^(?:set-content|sc)$/.test(c.programa) && !queEscribe(c).conRuta)
    return di('cambia en bloque todos los archivos que le llegan', 'it changes in bulk every file it is given'); // gci x | Set-Content -Value ''
  return null;
}

// ---------- Una base de datos ----------

/** Lo que borra datos de una base y no se devuelve: una tabla entera, una columna, un DELETE sin WHERE. */
export const BORRA_DATOS =
  /\bdrop\s+(?:table|database|schema|column|collection)\b|\btruncate\s+(?:table\s+)?["`\w]|\bdelete\s+from\s+["`\w.]+["`]?\s*(?:;|["'`)]|$)|\b(?:dropDatabase|dropCollection|dropTable|drop_table|dropColumn|remove_column)\s*\(|\.deleteMany\s*\(\s*(?:\{\s*\}\s*)?\)|\bflush(?:all|db)\b|\bmigrate(?::|\s+)reset\b/i;
const BASE_DE_DATOS =
  /^(?:psql|mysql|mariadb|sqlite3?|mongosh?|redis-cli|sqlcmd|duckdb|turso|clickhouse(?:-client)?|cqlsh|bq)$/i;
const POR_OTRO =
  /(?:^|\s)(?:d1\s+execute|supabase\s+db|pg:psql|exec(?:\s+-\S+)*\s+\S+\s+(?:psql|mysql|mongosh?|redis-cli))(?=\s)/i;
const LA_REINICIA =
  /(?:^|\s)(?:prisma\s+migrate\s+reset|prisma\s+db\s+push\s.*--(?:force-reset|accept-data-loss)|supabase\s+db\s+reset|db:(?:drop|reset|wipe)|migrate:(?:fresh|reset|refresh)|manage\.py\s+flush|schema:drop|d1\s+delete)(?=\s|$)/i;
/** Borrar datos de una base: psql -c 'DROP TABLE …', prisma migrate reset. */
export function borraDeLaBase(c) {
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
