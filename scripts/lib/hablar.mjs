// Lo que la persona escribe en el tablero le llega a Claude Code, en una ventana suya, y la respuesta vuelve a la página.
//
//   tablero → .atajo/mensaje.txt → Atajo.cmd (Windows) o scripts/iniciar.sh (Mac y Linux) → este programa → claude
//
// Hay una sola ventana. Mientras siga abierta, lo que ella escriba después en el tablero sigue ahí mismo: se cierra Claude Code
// y se vuelve a abrir en esa conversación con el mensaje nuevo (claude --resume). Es Claude Code de siempre, a la vista: ella
// también puede escribirle en la ventana. La respuesta la deja el hook de cierre (charla.mjs).
//
// La ventana queda abajo, en la barra, para que ella siga en su página. Sube sola si Atajo le pide un permiso o si Claude Code
// pregunta algo antes de empezar: la primera vez, si confía en la carpeta. Cuando arranca, baja.
//
// El texto viaja en un archivo y nunca en un comando de consola: nada de lo que diga se ejecuta. Se usa una sola vez, y si
// pasaron más de tres minutos ya no vale: abrir Atajo mañana no manda lo de hoy.
// Como programa, entrega lo que haya esperando. Termina en 3 si no había nada, y en 1 si no encontró Claude Code.
//
// pasarAlCelular() abre esa misma ventana con el paso al celular (Remote Control de Claude Code): ella escribe desde la app
// de Claude y contesta este computador.

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { esEjecucionDirecta, KIT } from './comun.mjs';
import { deWindows, lanzar, simulado } from './abrir.mjs';
import { pideMas } from '../esfuerzo.mjs';
import { borrarHablado } from './hablado.mjs';
import { comoLeHablo } from './persona.mjs';
import { di } from './idiomas.mjs';
import {
  abandonada,
  abrirVentana,
  cerrarVentana,
  darSenal,
  hayQueVerla,
  nombreDeSesion,
  olvidarCharla,
  pedir,
  quiereVerla,
  seCerro,
  sesionParaSeguir,
  tomarPedido,
  ventana,
  yaArranco,
} from './charla.mjs';
import { region } from './region.mjs';

const VALE = 3 * 60_000;
const TOPE = 4000;
const buzon = (raiz) => path.join(raiz, '.atajo', 'mensaje.txt');
const cual = (raiz) => path.join(raiz, '.atajo', 'charla', 'retomar.txt'); // si sigue una conversación, su nombre

/** Sin caracteres raros y sin guion al principio: Claude Code lo leería como una opción. La tabulación se queda: separa las columnas de lo que se pega de Excel. */
export const limpiarMensaje = (texto) =>
  String(texto ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ')
    .trim()
    .replace(/^[-–—\s]+/, '');

/** Algo muy largo no cabe en un mensaje: queda entero en un archivo, y a Claude le llega cómo empieza, cómo termina y dónde está. Se guardan los diez últimos. */
export function queQuepa(raiz, mensaje, ahora = new Date()) {
  if (mensaje.length <= TOPE) return mensaje;
  const carpeta = path.join(raiz, '.atajo', 'pegado');
  fs.mkdirSync(carpeta, { recursive: true });
  const nombre = `${ahora.toISOString().replace(/\D/g, '')}.txt`;
  fs.writeFileSync(path.join(carpeta, nombre), `${mensaje}\n`, 'utf8');
  for (const viejo of fs.readdirSync(carpeta).sort().slice(0, -10))
    fs.rmSync(path.join(carpeta, viejo), { force: true });
  const [cuanto, donde, empieza, termina] = [
    mensaje.length.toLocaleString(region()),
    `.atajo/pegado/${nombre}`,
    `${mensaje.slice(0, 800).trim()}…`,
    `…${mensaje.slice(-800).trim()}`,
  ];
  return di(
    `Esto es largo (${cuanto} letras). Está completo en ${donde}: hay que leerlo todo antes de contestar.\n\nEmpieza así:\n${empieza}\n\nTermina así:\n${termina}`,
    `This is long (${cuanto} characters). It's all in ${donde}: read the whole thing before answering.\n\nIt starts like this:\n${empieza}\n\nIt ends like this:\n${termina}`,
  );
}

/** Lo que Claude Code le pone a sus procesos no puede pasar a una conversación nueva: creería que está dentro de otra. */
export function entornoLimpio() {
  const suyas = /^(?:CLAUDE_CONFIG_DIR|CLAUDE_CODE_(?:USE_\w+|GIT_BASH_PATH|OAUTH_TOKEN))$/;
  return Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^(?:CLAUDE|AI_AGENT)/i.test(k) || suyas.test(k)),
  );
}

/** Abre Atajo en una ventana suya, como el ícono del escritorio. */
async function abrirAtajo(raiz) {
  if (process.platform === 'win32')
    return lanzar(deWindows('explorer.exe'), [`"${path.join(KIT, 'Atajo.cmd')}"`], { windowsVerbatimArguments: true });
  const iniciar = path.join(KIT, 'scripts', 'iniciar.sh');
  if (process.platform === 'darwin') {
    const guion = path.join(raiz, '.atajo', 'Atajo.command');
    fs.writeFileSync(guion, `#!/bin/sh\nexec /bin/sh '${iniciar.replace(/'/g, "'\\''")}'\n`, { mode: 0o755 });
    fs.chmodSync(guion, 0o755);
    return lanzar('open', [guion]);
  }
  const env = entornoLimpio();
  for (const [programa, ...antes] of [
    ['xdg-terminal-exec'],
    ['gnome-terminal', '--'],
    ['konsole', '-e'],
    ['xfce4-terminal', '-x'],
    ['x-terminal-emulator', '-e'],
    ['xterm', '-e'],
  ]) {
    if (await lanzar(programa, [...antes, '/bin/sh', iniciar], { env })) return true;
  }
  return false;
}

/**
 * Le lleva el mensaje a Claude Code: a la ventana que ya está abierta o a una nueva. { abrio, aqui }: abrio es false si este
 * computador no tiene cómo (la persona lo pega) y aqui dice si siguió en la misma ventana.
 * sigue: es la misma conversación. ya: aunque no haya terminado lo anterior.
 */
export async function hablar(raiz, texto, { sigue = false, ya = false } = {}) {
  const limpio = limpiarMensaje(texto);
  if (!limpio)
    throw Object.assign(new Error(di('escribe primero qué necesitas', 'first write what you need')), { codigo: 400 });
  const mensaje = queQuepa(raiz, limpio);
  if (ventana(raiz)) {
    pedir(raiz, { texto: mensaje, sigue, ya });
    return { abrio: true, aqui: true };
  }
  if (simulado(`Hablaría: ${mensaje}`)) return { abrio: true, aqui: false };
  const retoma = sigue ? sesionParaSeguir(raiz) : '';
  fs.mkdirSync(path.dirname(cual(raiz)), { recursive: true });
  fs.writeFileSync(buzon(raiz), mensaje, 'utf8');
  if (retoma) fs.writeFileSync(cual(raiz), retoma, 'utf8');
  else {
    fs.rmSync(cual(raiz), { force: true });
    olvidarCharla(raiz);
  }
  const abrio = await abrirAtajo(raiz);
  if (!abrio) fs.rmSync(buzon(raiz), { force: true });
  return { abrio, aqui: false };
}

/** Cierra la conversación del tablero y su ventana, si sigue abierta. */
export function terminar(raiz) {
  if (ventana(raiz)) pedir(raiz, { cerrar: true });
  else olvidarCharla(raiz);
}

/**
 * Borra lo que han hablado: lo que guarda Atajo y lo que guarda aparte Claude Code de esta carpeta, con su propia orden (`claude purge`).
 * Con eso Claude Code también olvida que confiaba en la carpeta y vuelve a preguntar. Devuelve true.
 */
export async function borrarLoHablado(raiz, claude = dondeClaude()) {
  if (ventana(raiz))
    throw Object.assign(
      new Error(
        di(
          'primero cierra la conversación que está abierta: oprime Terminar',
          'first close the conversation that is open: press Finish',
        ),
      ),
      { codigo: 400 },
    );
  if (!claude)
    throw Object.assign(
      new Error(di('no encuentro Claude Code en este computador', "I can't find Claude Code on this computer")),
      { codigo: 400 },
    );
  const correr = (...orden) =>
    new Promise((listo) => {
      const hijo = spawn(claude[0], [...claude.slice(1), ...orden, raiz, '--yes'], {
        cwd: os.tmpdir(),
        env: entornoLimpio(),
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 60_000,
      });
      let dijo = '';
      for (const x of [hijo.stdout, hijo.stderr])
        x.on('data', (d) => {
          dijo += d;
        });
      hijo.on('error', () => listo(false));
      hijo.on('close', (codigo) => listo(codigo === 0 || /No Claude Code project data/i.test(dijo)));
    });
  // Antes se llamaba «claude project purge»
  if (!(await correr('purge')) && !(await correr('project', 'purge')))
    throw Object.assign(
      new Error(
        di(
          'Claude Code no pudo borrar las suyas. Las de Atajo siguen también',
          "Claude Code couldn't delete its copy, so Atajo's are still here too",
        ),
      ),
      { codigo: 400 },
    );
  borrarHablado(raiz);
  olvidarCharla(raiz);
  for (const x of ['pegado', 'abiertos', 'sesion.json'])
    fs.rmSync(path.join(raiz, '.atajo', x), { recursive: true, force: true });
  return true;
}

/** Abre la ventana que deja escribirle desde el celular. Solo cuando la persona lo pide. */
export async function pasarAlCelular(raiz) {
  if (simulado('Abriría el paso al celular')) return true;
  const senal = path.join(raiz, '.atajo', 'al-celular.txt');
  fs.mkdirSync(path.dirname(senal), { recursive: true });
  fs.writeFileSync(senal, 'Atajo.cmd lo lee y lo quita.\n', 'utf8');
  const abrio = await abrirAtajo(raiz);
  if (!abrio) fs.rmSync(senal, { force: true });
  return abrio;
}

/** El mensaje que está esperando, o ''. Sale del buzón al leerlo. */
export function recoger(raiz, ahora = Date.now()) {
  try {
    const { mtimeMs } = fs.statSync(buzon(raiz));
    const texto = fs.readFileSync(buzon(raiz), 'utf8');
    fs.rmSync(buzon(raiz), { force: true });
    return ahora - mtimeMs < VALE ? limpiarMensaje(texto) : '';
  } catch {
    return '';
  }
}

/** Con qué se llama a Claude Code sin pasar por la consola. El de npm en Windows es un .cmd: se busca a quién llama. */
export function dondeClaude(caminos = (process.env.PATH ?? process.env.Path ?? '').split(path.delimiter)) {
  for (const c of caminos.filter(Boolean)) {
    if (process.platform !== 'win32') {
      try {
        fs.accessSync(path.join(c, 'claude'), fs.constants.X_OK);
        return [path.join(c, 'claude')];
      } catch {
        /* aquí no está */
      }
    }
    const exe = path.join(c, 'claude.exe');
    if (fs.existsSync(exe)) return [exe];
    const cmd = path.join(c, 'claude.cmd');
    if (!fs.existsSync(cmd)) continue;
    const [, llama] =
      [...fs.readFileSync(cmd, 'utf8').matchAll(/"%(?:~dp0|dp0%)\\?([^"]+\.(?:exe|[cm]?js))"/gi)].findLast(
        (m) => !/(?:^|\\)node\.exe$/i.test(m[1]),
      ) ?? [];
    const de = llama && path.join(c, llama);
    if (de && fs.existsSync(de)) return /js$/i.test(de) ? [process.execPath, de] : [de];
  }
  return null;
}

// ---------- La ventana ----------

/** Lo que Claude Code deja prendido en la consola si se cierra de golpe (el cursor escondido, el ratón, la pantalla aparte) y lo que dejó escrito: al seguir, él lo vuelve a mostrar. */
const CONSOLA_LIMPIA =
  '\x1b[?1049l\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1004l\x1b[?1006l\x1b[?2004l\x1b[?25h\x1b[0m\x1b[2J\x1b[3J\x1b[H';

async function apagar(hijo) {
  const cerro = new Promise((listo) => {
    hijo.once('exit', listo);
  });
  if (process.platform === 'win32')
    spawnSync(deWindows('taskkill.exe'), ['/PID', String(hijo.pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
    });
  else hijo.kill('SIGTERM');
  const insistir = setTimeout(() => hijo.kill('SIGKILL'), 3000);
  await cerro;
  clearTimeout(insistir);
  if (process.stdout.isTTY) process.stdout.write(CONSOLA_LIMPIA);
  if (process.platform !== 'win32' && process.stdin.isTTY) spawnSync('stty', ['sane'], { stdio: 'inherit' });
}

// La consola clásica de Windows sube la ventana detrás de las demás. Esto la pone encima, sin quitarle el teclado a nadie.
const ENCIMA = `Add-Type -Namespace Atajo -Name Ventana -MemberDefinition '[DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow(); [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr d, int x, int y, int a, int b, uint f);'
$h = [Atajo.Ventana]::GetConsoleWindow(); foreach ($d in -1, -2) { [void][Atajo.Ventana]::SetWindowPos($h, [IntPtr]$d, 0, 0, 0, 0, 0x43) }; [Console]::Title = 'Atajo'`;
let escondida = false;
/** Baja o sube esta ventana. Lo entienden la consola de Windows, Windows Terminal y la Terminal del Mac; donde no, no pasa nada. */
export function esconder(si) {
  if (si === escondida) return;
  escondida = si;
  if (!process.stdout.isTTY) return;
  process.stdout.write(si ? '\x1b[2t' : '\x1b[1t');
  if (!si && process.platform === 'win32')
    spawn(
      deWindows('powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ENCIMA, 'utf16le').toString('base64')],
      { stdio: 'ignore' },
    ).on('error', () => {});
}

/** Mientras Claude Code está abierto: avisa que la ventana vive, la sube si hace falta y mira si la persona escribió algo más en el tablero. */
function loQuePase(raiz, hijo) {
  return new Promise((listo) => {
    let vueltas = 0;
    let abriendo = !yaArranco(raiz);
    const mirar = setInterval(() => {
      if (vueltas++ % 5 === 0) darSenal(raiz);
      if (abriendo && yaArranco(raiz)) {
        abriendo = false;
        titular('Atajo');
        esconder(true);
      }
      if (quiereVerla(raiz)) {
        abriendo = false;
        esconder(true);
        esconder(false);
      } else if (escondida && hayQueVerla(raiz)) esconder(false); // de abajo hacia arriba queda encima de las demás
      const pedido =
        tomarPedido(raiz) ?? (escondida && vueltas % 100 === 0 && abandonada(raiz) ? { cerrar: true } : null);
      if (pedido) {
        clearInterval(mirar);
        listo({ pedido });
      }
    }, 300);
    const fin = (codigo) => {
      clearInterval(mirar);
      listo({ codigo: codigo ?? 1 });
    };
    hijo.once('error', () => fin(1));
    hijo.once('exit', fin);
  });
}

/** Un Claude Code que nunca se ha usado en este computador se presenta antes: los colores, la cuenta y los avisos de seguridad. Solo se mira si ya pasó por ahí. */
export function claudeSinEstrenar(casa = process.env.CLAUDE_CONFIG_DIR || os.homedir()) {
  try {
    return JSON.parse(fs.readFileSync(path.join(casa, '.claude.json'), 'utf8')).hasCompletedOnboarding !== true;
  } catch (e) {
    return e.code === 'ENOENT';
  }
}

/** Quien instaló con la ventana de Windows ya entró a su cuenta: esa pantalla no le sale. Solo se mira si hay una, no cuál. */
export function claudeConCuenta(casa = process.env.CLAUDE_CONFIG_DIR || os.homedir()) {
  try {
    return Boolean(JSON.parse(fs.readFileSync(path.join(casa, '.claude.json'), 'utf8')).oauthAccount);
  } catch {
    return false;
  }
}

/** La primera vez, Claude Code pregunta en inglés si confía en la carpeta, y viene marcado el No. Esto queda escrito encima y en el título de la ventana. */
export const ANTES_DE_CONFIAR = {
  es: [
    'Abajo, Claude Code pregunta en inglés si los programas de esta carpeta son de confianza. Son los de Atajo.',
    '1. Flecha hacia abajo, hasta dejar la marca en «Yes».   2. Enter.',
    'Sale una sola vez.',
    'Flecha ↓ hasta «Yes», y Enter · Atajo',
  ], // el título: en una pestaña angosta se ve solo cómo empieza
  en: [
    'Below, Claude Code asks if you trust the programs in this folder. They are the ones Atajo uses.',
    '1. Down arrow, until the mark is on "Yes".   2. Enter.',
    'It only asks once.',
    'Press ↓ to "Yes", then Enter · Atajo',
  ],
};
export const ANTES_DE_ESTRENAR = {
  es: [
    'Abajo, Claude Code se presenta en inglés: son cuatro pantallas, una sola vez.',
    'A todo, Enter. En la última, «Trust this folder?», flecha hacia abajo hasta «Yes», y Enter.',
    'Si se abre el navegador, es para entrar a la cuenta de Claude.',
    'A todo, Enter. En la última, flecha ↓ hasta «Yes» · Atajo',
  ],
  en: [
    'Below, Claude Code introduces itself: four screens, only this once.',
    'Press Enter on each one. On the last, "Trust this folder?", arrow down to "Yes", then Enter.',
    'If your browser opens, it is to sign in to your Claude account.',
    'Enter on each one. On the last, ↓ to "Yes" · Atajo',
  ],
};
const YA_ENTRO = {
  es: ['cuatro pantallas, una sola vez', 'tres pantallas', 'Salen una sola vez.'],
  en: ['four screens, only this once', 'three screens', 'Only this once.'],
};
/** Esta ventana es de Atajo: lleva el verde del tablero, y Claude Code la suya con colores para fondo oscuro. Al terminar, la consola vuelve a los que tenía. */
const [PINTADA, SIN_PINTAR] = [
  '\x1b]11;rgb:0d/47/35\x07\x1b]10;rgb:f7/f3/e8\x07\x1b[2J\x1b[H',
  '\x1b]110\x07\x1b]111\x07',
];
const EN_OSCURO = ['--settings', '{"theme":"dark"}'];
const pintar = (con) => {
  if (process.stdout.isTTY) process.stdout.write(con);
};
const titular = (titulo) => {
  if (process.stdout.isTTY) process.stdout.write(`\x1b]0;${titulo}\x07`);
};

/** Conversa en esta ventana hasta que la persona la cierre. Devuelve el código con que terminó Claude Code. */
export async function conversar(raiz, texto, { retoma = '', claude = dondeClaude(), mas = [], cwd = raiz } = {}) {
  process.on('SIGINT', () => {}); // Ctrl+C es para Claude Code, no para este programa
  const yaAbrio = Boolean(retoma) || fs.existsSync(path.join(raiz, '.atajo', 'sesion.json')); // la primera vez pregunta si confía en la carpeta
  let sesion = retoma;
  pintar(PINTADA);
  if (!yaAbrio) {
    const [estrena, en] = [claudeSinEstrenar(), comoLeHablo(raiz) === 'en' ? 'en' : 'es'];
    let [que, como, una, titulo] = (estrena ? ANTES_DE_ESTRENAR : ANTES_DE_CONFIAR)[en];
    if (estrena && claudeConCuenta()) [que, una] = [que.replace(YA_ENTRO[en][0], YA_ENTRO[en][1]), YA_ENTRO[en][2]];
    const [fuerte, suelta] = process.stdout.isTTY ? ['\x1b[1;38;2;87;227;173m', '\x1b[0m'] : ['', ''];
    titular(titulo);
    process.stdout.write(`\n  ${que}\n\n  ${fuerte}${como}${suelta}\n  ${una}\n\n`);
  }
  try {
    for (;;) {
      const sigue = Boolean(sesion);
      const charla = crypto.randomUUID();
      abrirVentana(raiz, { charla, pregunta: texto, sigue });
      const empezo = Date.now();
      const env = { ...process.env, ATAJO_CHARLA: charla, CLAUDE_CODE_DISABLE_TERMINAL_TITLE: '1' }; // la ventana se sigue llamando Atajo
      if (sigue) env.ATAJO_SIGUE = '1';
      else delete env.ATAJO_SIGUE;
      if (yaAbrio) esconder(true);
      const hijo = spawn(
        claude[0],
        [
          ...claude.slice(1),
          ...(process.stdout.isTTY ? EN_OSCURO : []),
          ...(pideMas(texto) ? ['--effort', 'high'] : []),
          ...mas,
          ...(sigue ? ['--resume', sesion] : []),
          texto,
        ],
        { stdio: 'inherit', cwd, env },
      );
      const { pedido, codigo } = await loQuePase(raiz, hijo);
      if (!pedido) {
        if (codigo && sigue && Date.now() - empezo < 6000) {
          sesion = '';
          continue;
        } // esa conversación ya no está: se empieza otra
        seCerro(raiz);
        // Quedó en «No, exit»: la página lo explica y ofrece abrirla otra vez. Si se cayó sola, la ventana se queda para que se lea por qué
        if (codigo && !yaAbrio && Date.now() - empezo > 1500) return 0;
        if (codigo) esconder(false);
        return codigo;
      }
      await apagar(hijo);
      if (pedido.cerrar) {
        olvidarCharla(raiz);
        return 0;
      }
      texto = pedido.texto;
      sesion = pedido.sigue ? sesionParaSeguir(raiz) : '';
    }
  } finally {
    cerrarVentana(raiz);
    pintar(SIN_PINTAR);
  }
}

if (esEjecucionDirecta(import.meta.url)) {
  const raiz = process.cwd();
  const mensaje = recoger(raiz);
  let retoma = '';
  try {
    retoma = fs.readFileSync(cual(raiz), 'utf8').trim();
  } catch {
    /* es una nueva */
  }
  fs.rmSync(cual(raiz), { force: true });
  const claude = mensaje && dondeClaude();
  if (!claude) process.exitCode = 3;
  else process.exitCode = (await conversar(raiz, mensaje, { claude, retoma: nombreDeSesion(retoma) })) === 0 ? 0 : 1;
}
