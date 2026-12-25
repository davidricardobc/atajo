#!/usr/bin/env node
// Pone un ícono de Atajo en el escritorio y en el menú de aplicaciones, para volver a abrirlo con doble clic.
//
// Uso:
//   node scripts/icono.mjs                    lo pone
//   node scripts/icono.mjs --quitar           quita los que abren esta carpeta
//   node scripts/icono.mjs --en <carpeta>     lo pone en otra parte
//
// - Queda fuera de la carpeta de Atajo: solo con un sí de la persona. Con --en o --quitar, además, Claude Code pide permiso.
// - Si ya hay un "Atajo" que abre otra cosa, no lo toca: el nuevo lleva el nombre de su carpeta.
// - El ícono solo llama a Atajo.cmd (Windows) o scripts/iniciar.sh (Mac y Linux).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { encontrarRaiz, leerArgumentos, esEjecucionDirecta } from './lib/comun.mjs';
import { deWindows, pedirPantalla, simulado } from './lib/abrir.mjs';
import { di } from './lib/idiomas.mjs';

// Los datos van por variables de entorno: así una ruta con comillas o tildes no daña el comando.
const EN_WINDOWS = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$w = New-Object -ComObject WScript.Shell
$sitios = if ($env:ATAJO_EN) { @($env:ATAJO_EN) } else { @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs')) }
foreach ($s in $sitios) {
  if (-not $s -or -not (Test-Path -LiteralPath $s)) { continue }
  foreach ($n in $env:ATAJO_NOMBRES.Split('|')) {
    $r = Join-Path $s ($n + '.lnk')
    $abre = if (Test-Path -LiteralPath $r) { $w.CreateShortcut($r).TargetPath } else { '' }
    if ($abre -like '*\\Atajo.cmd' -and -not (Test-Path -LiteralPath $abre)) { $abre = $env:ATAJO_INICIAR } # la carpeta ya no está ahí: se usa para esta
    if ($env:ATAJO_QUITAR) { if ($abre -eq $env:ATAJO_INICIAR) { Remove-Item -LiteralPath $r; $r }; continue }
    if ($abre -and $abre -ne $env:ATAJO_INICIAR) { continue }
    $l = $w.CreateShortcut($r)
    $l.TargetPath = $env:ATAJO_INICIAR
    $l.WorkingDirectory = $env:ATAJO_CARPETA
    $l.IconLocation = $env:ATAJO_DIBUJO
    $l.Description = $env:ATAJO_DICE
    $l.Save()
    $r
    break
  }
}`;

/** Cómo se puede llamar, en orden: si «Atajo» ya abre otra cosa, lleva el nombre de su carpeta. */
const nombres = (raiz) => ['Atajo', ...['', ' 2', ' 3', ' 4'].map((n) => `Atajo (${path.basename(raiz)}${n})`)];

// Windows guarda en el ícono la ruta larga: si la carpeta llega en nombre corto (C:\Users\MARTAO~1), hay que compararla en largo.
// Solo en ese caso: con un disco de red, la ruta «de verdad» empieza por \\ y la consola no abre ahí.
const enLargo = (raiz) => {
  try {
    return /~\d/.test(raiz) ? fs.realpathSync.native(raiz) : raiz;
  } catch {
    return raiz;
  }
};

function enWindows(corta, { en, quitar }) {
  const raiz = enLargo(corta);
  const r = spawnSync(deWindows('powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', EN_WINDOWS], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 30_000,
    env: {
      ...process.env,
      ATAJO_EN: en ?? '',
      ATAJO_QUITAR: quitar ? '1' : '',
      ATAJO_NOMBRES: nombres(raiz).join('|'),
      ATAJO_CARPETA: raiz,
      ATAJO_INICIAR: path.join(raiz, 'Atajo.cmd'),
      ATAJO_DIBUJO: path.join(raiz, 'plantillas', 'icono', 'atajo.ico'),
      ATAJO_DICE: di('Abrir Atajo', 'Open Atajo'),
    },
  });
  if (r.error || r.status !== 0)
    throw new Error(
      di(
        `Windows no dejó crearlo: ${(r.error?.message ?? r.stderr).trim().split('\n')[0]}`,
        `Windows wouldn't create it: ${(r.error?.message ?? r.stderr).trim().split('\n')[0]}`,
      ),
    );
  return r.stdout.split(/\r?\n/).filter(Boolean);
}

/** El escritorio de Linux puede llamarse Desktop o Escritorio: lo dice user-dirs.dirs. */
function escritorio(casa) {
  let dicho = '';
  try {
    dicho =
      /^XDG_DESKTOP_DIR="?([^"\n]+)"?/m
        .exec(fs.readFileSync(path.join(casa, '.config', 'user-dirs.dirs'), 'utf8'))?.[1]
        .replace('$HOME', casa) ?? '';
  } catch {
    /* no lo tiene */
  }
  return [dicho, path.join(casa, 'Desktop'), path.join(casa, 'Escritorio')].find((x) => x && fs.existsSync(x)) ?? '';
}

/** Lo que va en el ícono de Mac y de Linux. */
export function contenido(sistema, raiz) {
  const iniciar = path.posix.join(raiz, 'scripts/iniciar.sh');
  if (sistema === 'darwin')
    return `#!/bin/sh\n# Abre Atajo. Lo puso scripts/icono.mjs\nexec /bin/sh '${iniciar.replace(/'/g, "'\\''")}'\n`;
  const citado = iniciar
    .replace(/[\\"`$]/g, '\\$&')
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '%%');
  return `[Desktop Entry]\nType=Application\nName=Atajo\nComment=Abrir Atajo\nExec=/bin/sh "${citado}"\nIcon=${path.posix.join(raiz, 'plantillas/icono/atajo.png')}\nTerminal=true\nCategories=Office;\n`;
}

/** Lo contrario: qué programa abre un ícono de estos. Vacío si no lo puso Atajo. */
function aDondeAbre(sistema, texto) {
  const [, citado] =
    (sistema === 'darwin'
      ? /^exec \/bin\/sh '(.+\/scripts\/iniciar\.sh)'$/m
      : /^Exec=\/bin\/sh "(.+\/scripts\/iniciar\.sh)"$/m
    ).exec(texto) ?? [];
  if (!citado) return '';
  const iniciar =
    sistema === 'darwin'
      ? citado.replaceAll("'\\''", "'")
      : citado
          .replace(/%%/g, '%')
          .replace(/\\\\/g, '\\')
          .replace(/\\([\\"`$])/g, '$1');
  return texto === contenido(sistema, iniciar.replace(/\/scripts\/iniciar\.sh$/, '')) ? iniciar : '';
}

function enUnix(raiz, { en, quitar }, sistema = process.platform, casa = os.homedir()) {
  const ext = sistema === 'darwin' ? '.command' : '.desktop';
  const sitios = en
    ? [en]
    : [escritorio(casa), sistema === 'darwin' ? '' : path.join(casa, '.local', 'share', 'applications')].filter(
        Boolean,
      );
  const hechos = [];
  for (const s of sitios) {
    for (const nombre of nombres(raiz)) {
      const ruta = path.join(s, `${nombre}${ext}`);
      const hay = fs.existsSync(ruta) ? fs.readFileSync(ruta, 'utf8') : '';
      const abre = aDondeAbre(sistema, hay);
      const suyo = hay === contenido(sistema, raiz) || (abre !== '' && !fs.existsSync(abre)); // la carpeta ya no está ahí: se usa para esta
      if (quitar) {
        if (suyo) {
          fs.rmSync(ruta);
          hechos.push(ruta);
        }
        continue;
      }
      if (hay && !suyo) continue;
      fs.mkdirSync(s, { recursive: true });
      fs.writeFileSync(ruta, contenido(sistema, raiz), { mode: 0o755 });
      fs.chmodSync(ruta, 0o755);
      if (sistema !== 'darwin') spawnSync('gio', ['set', ruta, 'metadata::trusted', 'true'], { stdio: 'ignore' }); // GNOME lo pide para abrirlo con doble clic
      hechos.push(ruta);
      break;
    }
  }
  return hechos;
}

/** En las pruebas no se toca el escritorio de nadie: el "ícono" queda dentro de .atajo/. */
function deMentira(raiz) {
  simulado('Pondría el ícono de Atajo en el escritorio');
  const ruta = path.join(raiz, '.atajo', 'Atajo.prueba');
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, '');
  return [ruta];
}

/** Pone o quita los íconos. Devuelve las rutas que tocó y las recuerda en .atajo/icono.json, para no volver a ofrecerlo. */
export function icono(raiz, opciones = {}) {
  const poner =
    !opciones.en && process.env.ATAJO_ABRIR_SIMULAR ? deMentira : process.platform === 'win32' ? enWindows : enUnix;
  const hechos = poner(raiz, opciones);
  const nota = path.join(raiz, '.atajo', 'icono.json');
  if (opciones.quitar) for (const x of [nota, DONDE(raiz)]) fs.rmSync(x, { force: true });
  else {
    fs.mkdirSync(path.dirname(nota), { recursive: true });
    fs.writeFileSync(nota, `${JSON.stringify(hechos)}\n`, 'utf8');
    fs.writeFileSync(DONDE(raiz), JSON.stringify({ raiz, en: opciones.en }), 'utf8');
  }
  return hechos;
}

const DONDE = (raiz) => path.join(raiz, '.atajo', 'icono-abre.json');
/** Si la carpeta se movió o cambió de nombre, el ícono que ya había pedido vuelve a abrirla. Lo llama el que abre Atajo. */
export function seguirLaCarpeta(raiz) {
  let antes;
  try {
    antes = JSON.parse(fs.readFileSync(DONDE(raiz), 'utf8'));
  } catch {
    return false;
  }
  if (
    !antes.raiz ||
    path.resolve(antes.raiz) === path.resolve(raiz) ||
    fs.existsSync(path.join(antes.raiz, 'kit.json'))
  )
    return false; // sigue ahí, o esta es una copia
  if (antes.en && !fs.existsSync(antes.en)) return false;
  icono(raiz, { en: antes.en });
  return true;
}

function principal() {
  encontrarRaiz([process.cwd()]); // para que hasta un error en las opciones salga en su idioma
  const { banderas } = leerArgumentos(process.argv.slice(2), { sinValor: ['quitar'], conValor: ['en'] });
  const raiz = encontrarRaiz([process.cwd()]);
  if (!raiz) throw new Error(di('no encontré la carpeta de Atajo', "I couldn't find the Atajo folder"));
  pedirPantalla();
  if (banderas.en && !fs.existsSync(banderas.en))
    throw new Error(di(`no existe ${banderas.en}`, `${banderas.en} doesn't exist`));
  const hechos = icono(fs.realpathSync(raiz), {
    en: banderas.en && path.resolve(banderas.en),
    quitar: banderas.quitar,
  });
  if (banderas.quitar)
    return console.log(
      hechos.length
        ? di(`Quitado: ${hechos.join(', ')}`, `Removed: ${hechos.join(', ')}`)
        : di('No había un ícono de esta carpeta.', 'There was no icon for this folder.'),
    );
  if (!hechos.length) throw new Error(di('no encontré el escritorio', "I couldn't find the desktop"));
  const nombre = path.basename(hechos[0], path.extname(hechos[0]));
  const donde = banderas.en
    ? di(`en ${banderas.en}`, `in ${banderas.en}`)
    : process.platform === 'win32'
      ? di('en el escritorio y en el menú de inicio', 'on the desktop and in the Start menu')
      : di('en el escritorio', 'on the desktop');
  return console.log(di(`Listo: quedó el ícono «${nombre}» ${donde}.`, `Done: the «${nombre}» icon is ${donde}.`));
}

if (esEjecucionDirecta(import.meta.url)) {
  try {
    principal();
  } catch (e) {
    console.error(di(`No pude: ${e.message}`, `I couldn't: ${e.message}`));
    process.exit(1);
  }
}
