// Lo que corre un comando y necesita un sí.
//
// - Los programas de Atajo. Los permisos los dejan correr sin preguntar, y casi siempre está bien. Aquí está lo que sí se
//   pregunta: borrar de la memoria, bajar algo, gastar cupo, abrir una página de internet, trabajar en otra carpeta.
// - Lo que nadie ha leído: un programa que baja de internet y corre de una vez, o un comando escondido.
// - Lo que sigue andando en el computador con Atajo cerrado.
//
// Y lo contrario, lo que parece un comando y no corre: el texto que se guarda con Atajo (`soloGuarda`) y el que va escrito
// en lo que ella va a firmar (`soloEstaEscrito`).
//
// EN: What a command runs that needs a yes. Atajo's own programs: the permissions let them run without asking, which is
// nearly always right, so here is only what does ask: deleting from memory, downloading something, using up the plan, opening
// a web page, working on another folder. Then what nobody has read: a program downloaded and run in one go, or a hidden
// command. And what keeps going on the computer once Atajo is closed. Also the opposite, what looks like a command and
// doesn't run: text being saved with Atajo (`soloGuarda`), or written into what the person is about to sign
// (`soloEstaEscrito`).

import fs from 'node:fs';
import path from 'node:path';
import { enBandeja } from '../bandeja.mjs';
import { KIT } from '../comun.mjs';
import { BARRA } from '../consola.mjs';
import { di } from '../idiomas.mjs';
import { comoRuta, limpia, NO_CORREN, nombreDe } from '../programas.mjs';
import { nombreDeClaves } from '../secretos.mjs';
import { dentroDe } from './archivos.mjs';
import { conClaves, noLeer } from './leer.mjs';
import { PIDE_AYUDA } from './reglas.mjs';

// ---------- Los programas de Atajo ----------

/** ¿Es una página de este computador? http://localhost:x@otra.com no lo es, aunque empiece igual. */
function esLocal(direccion) {
  try {
    const { hostname, username, password } = new URL(direccion);
    return /^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(hostname) && !username && !password;
  } catch {
    return false;
  }
}

/** Lo que los permisos dejan correr sin preguntar (node scripts/memoria.mjs …) y sí necesita un sí. Devuelve { motivo, borra, porPalabras } o null. */
export function delKit(c, raiz) {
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
    const archivo = resto.slice(1).find((x) => !x.startsWith('--')) ?? '';
    // Tiene que haber uno así: «¿cuál era la clave del wifi?» son palabras, no un archivo
    if (
      nombreDeClaves(archivo) &&
      (fs.existsSync(path.resolve(raiz, archivo)) || enBandeja(raiz).some((x) => nombreDeClaves(x.nombre)))
    )
      return { motivo: conClaves(archivo) };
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

/** Quitar una materia de estudio completa, con su avance. Una sola pregunta (lleva su número) no se pregunta. */
export function quitaMateria(c) {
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

// ---------- Lo que nadie ha leído, o queda andando ----------

const BAJAN = /^(?:curl|wget|irm|iwr|invoke-restmethod|invoke-webrequest|start-bitstransfer)$/i;
/** Baja un programa de internet y lo corre sin que nadie lo haya leído: curl … | bash, iex (irm …). */
export function correLoQueBaja(c) {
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

/** powershell -EncodedCommand …: lo que correría va escondido. */
export const vaEscondido = (c) =>
  c.palabras.some((x) => /^(?:powershell|pwsh)$/.test(nombreDe(x))) &&
  c.palabras.some((x) => /^-e(?:c|n(?:c\w*)?)?$/i.test(x))
    ? di(
        'powershell con -EncodedCommand oculta el comando real y la guardia no puede revisarlo',
        'powershell with -EncodedCommand hides the real command, and the guard cannot check it',
      )
    : null;

// El programador de tareas, cron, un servicio o lo que arranca con el computador: sigue ahí cuando Atajo se cierra. Lo que ella firma va por cada.mjs
const DE_FONDO =
  /^(?:schtasks\s(?!.*\/(?:query\b|\?))|(?:register|new|set|unregister)-scheduledtask(?![\w-])|crontab(?!\s+-l\b)|at\s+\S|launchctl\s+(?:load|bootstrap|submit|enable|unload|bootout|remove)\b|systemctl\s(?:.*\s)?(?:enable|disable|link|mask)(?=\s|$)|systemd-run\s(?:.*\s)?--on-|sc\s+create\b|new-service\b|pm2\s+startup\b|(?:reg\s+add|(?:set|new)-itemproperty)\s.*\\run(?:once)?(?!\w))/i;
export function quedaCorriendo(c) {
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

// ---------- Lo que parece un comando y no corre ----------

// Guardar un texto con el kit no publica ni lee nada, aunque el texto diga "git push" o ".env".
// Solo vale si la línea completa es ese comando con textos entre comillas simples (literales en Bash y en
// PowerShell), comillas dobles sin variables ni escapes, u opciones sueltas, todo en una línea (fuera de las
// comillas, un salto de línea es otro comando). Cualquier otra cosa se revisa. Borrar no está en la lista.
const CITADO = String.raw`'[^'‘’‚‛]*'|"[^"\\\x60$“”„]*"`;
const SOLO_GUARDA = new RegExp(
  String.raw`^(?!.*--raiz)\s*node[ \t]+(?:\.\/)?scripts\/(?:(?:anotar|diario)\.mjs|memoria\.mjs[ \t]+(?:guardar|buscar|conoce|corregir)|chequeos\.mjs[ \t]+agregar)(?:[ \t]+(?:--[\w-]+=)?(?:${CITADO}|[\w,.:/-]+))*\s*$`,
);
export const soloGuarda = (comando, cwd, raiz) =>
  SOLO_GUARDA.test(comando) && (!raiz || dentroDe('scripts', 'scripts/anotar.mjs', cwd, raiz));

/**
 * Lo que solo se propone o se cuenta: node scripts/firma.mjs … --desplegar 'npm run deploy' no despliega nada, lo escribe en lo que ella va a
 * firmar. Vale para esos dos programas de este Atajo y para esas opciones. --pruebas no está: esas sí corren ahí mismo.
 */
const SOLO_SE_ESCRIBE = {
  'firma.mjs': { conValor: ['desplegar', 'volver', 'registro', 'ensayar'], sinValor: ['por-pr', 'ya-no'] },
  'produccion.mjs': { conValor: ['guardar', 'mensaje', 'porque'], sinValor: ['corregir'] },
};
export function soloEstaEscrito(c, raiz) {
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
