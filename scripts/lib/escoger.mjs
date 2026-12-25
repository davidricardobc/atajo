// Cómo entra un archivo a la bandeja: la ventana de escoger archivos del computador, donde la persona busca como ya sabe
// y nadie le pide una ruta, y la copia.
// Nada de lo que traiga un nombre se ejecuta: el programa es fijo y el título viaja aparte.
// Para las pruebas, ATAJO_ESCOGER trae las rutas "escogidas" y no se abre nada.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { desdeElCelular, deWindows, simulado } from './abrir.mjs';
import { rutaDe } from './lugares.mjs';
import { nombreLimpio } from './nombres.mjs';
import { nombreEsSecreto } from './secretos.mjs';
import { di } from './idiomas.mjs';

const EN_WINDOWS = `
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
Add-Type -AssemblyName System.Windows.Forms
$v = New-Object System.Windows.Forms.OpenFileDialog
$v.Title = $env:ATAJO_TITULO
$v.Multiselect = $true
$d = Join-Path $env:USERPROFILE 'Downloads'
if (Test-Path -LiteralPath $d) { $v.InitialDirectory = $d }
$encima = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false }
if ($v.ShowDialog($encima) -eq 'OK') { $v.FileNames }
`;
// El título va como argumento: por una variable, un Mac cambia las tildes
const EN_MAC = `
on run argv
  tell current application to activate
  set escogidos to choose file with prompt (item 1 of argv) with multiple selections allowed
  set salida to ""
  repeat with uno in escogidos
    set salida to salida & POSIX path of uno & linefeed
  end repeat
  return salida
end run
`;

/** Las rutas que la persona señaló; [] si cerró la ventana. Lanza un error si este computador no tiene cómo mostrarla. */
export function pedirArchivos(titulo) {
  if (process.env.ATAJO_ESCOGER !== undefined || process.env.ATAJO_ABRIR_SIMULAR) {
    const rutas = (process.env.ATAJO_ESCOGER ?? '').split(path.delimiter).filter(Boolean);
    simulado(`Escogería: «${titulo}» ${rutas.join(', ') || 'nada'}`);
    return rutas;
  }
  if (desdeElCelular())
    throw new Error(
      di(
        'la persona no está frente a este computador y no ve esta ventana. Que adjunte el archivo ahí mismo, en el chat',
        "the person isn't at this computer and can't see this window. Have them attach the file right there, in the chat",
      ),
    );
  const correr = (programa, args, input) =>
    spawnSync(programa, args, {
      input,
      encoding: 'utf8',
      env: { ...process.env, ATAJO_TITULO: titulo },
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    });
  const lineas = (t) =>
    t
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  if (process.platform === 'win32') {
    const r = correr(deWindows('powershell.exe'), [
      '-NoProfile',
      '-NonInteractive',
      '-STA',
      '-EncodedCommand',
      Buffer.from(EN_WINDOWS, 'utf16le').toString('base64'),
    ]);
    if (r.error || r.status !== 0)
      throw new Error(di('no pude abrir la ventana de archivos', "I couldn't open the file window"));
    return lineas(r.stdout);
  }
  if (process.platform === 'darwin') {
    const r = correr('osascript', ['-', titulo], EN_MAC);
    if (r.status === 0) return lineas(r.stdout);
    if (/-128/.test(r.stderr ?? '')) return []; // cerró la ventana
    throw new Error(di('no pude abrir la ventana de archivos', "I couldn't open the file window"));
  }
  for (const [programa, args] of [
    ['zenity', ['--file-selection', '--multiple', '--separator=\n', `--title=${titulo}`]],
    ['kdialog', ['--title', titulo, '--multiple', '--separate-output', '--getopenfilename', process.env.HOME ?? '.']],
  ]) {
    const r = correr(programa, args);
    if (!r.error) return r.status === 0 ? lineas(r.stdout) : [];
  }
  throw new Error(
    di(
      'este computador no tiene con qué abrir la ventana de archivos',
      'this computer has no way to open the file window',
    ),
  );
}

/** Deja en la bandeja una copia de un archivo (una ruta o su contenido). No pisa: si ya hay uno con ese nombre, le pone (2). */
export function dejarEnBandeja(raiz, nombre, contenido) {
  // El nombre puede venir de afuera: sin carpetas, sin signos que Windows no acepta y sin los nombres que reserva
  const [crudo, limpio] = [path.basename(String(nombre).replace(/\\/g, '/')), nombreLimpio(nombre)];
  if (!limpio || /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(limpio))
    throw new Error(
      di('ese archivo tiene un nombre que no se puede guardar', "that file has a name that can't be saved"),
    );
  if (nombreEsSecreto(crudo) || nombreEsSecreto(limpio))
    throw new Error(di('ese archivo guarda claves: no lo copio', "that file holds passwords or keys: I won't copy it"));
  const ext = path.extname(limpio);
  const base = rutaDe(raiz, 'bandeja');
  fs.mkdirSync(base, { recursive: true });
  for (let n = 1; ; n++) {
    const final = path.join(base, n === 1 ? limpio : `${path.basename(limpio, ext)} (${n})${ext}`);
    if (fs.existsSync(final)) continue;
    if (Buffer.isBuffer(contenido)) fs.writeFileSync(final, contenido, { flag: 'wx' });
    else fs.copyFileSync(contenido, final, fs.constants.COPYFILE_EXCL);
    return path.basename(final);
  }
}
