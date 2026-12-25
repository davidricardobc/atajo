// Una foto que Claude pueda ver. Claude ve PNG, JPG, GIF y WebP; de un celular y de un escáner también salen HEIC, TIFF, BMP y JFIF.
// La pasa a JPG lo que ya trae el computador: en Windows, sus lectores de imágenes; en Mac, sips. La original no se toca.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { deWindows } from './abrir.mjs';
import { di } from './idiomas.mjs';

export const DE_FOTO = [
  '.png',
  '.jpg',
  '.jpeg',
  '.jfif',
  '.jpe',
  '.gif',
  '.webp',
  '.heic',
  '.heif',
  '.avif',
  '.bmp',
  '.tif',
  '.tiff',
];
const LADO = 2400; // píxeles: más no le sirven a Claude, y tarda en mandarlos
const HOJAS = 20; // un escáner deja varias en un solo .tif

/** Qué imagen es de verdad, por cómo empieza: una que diga .jpg puede ser HEIC por dentro. '' si no es una imagen. */
export function queImagen(ruta) {
  const b = Buffer.alloc(16);
  try {
    const f = fs.openSync(ruta, 'r');
    try {
      fs.readSync(f, b, 0, 16, 0);
    } finally {
      fs.closeSync(f);
    }
  } catch {
    return '';
  }
  const t = b.toString('latin1');
  if (/^\x89PNG/.test(t)) return '.png';
  if (/^\xff\xd8\xff/.test(t)) return '.jpg';
  if (/^GIF8[79]a/.test(t)) return '.gif';
  if (/^RIFF[^]{4}WEBP/.test(t)) return '.webp';
  if (/^BM/.test(t)) return '.bmp';
  if (/^(?:II\*\0|MM\0\*)/.test(t)) return '.tif';
  const marca = /^[^]{4}ftyp([^]{4})/.exec(t)?.[1] ?? '';
  return /^avi[fs]$/.test(marca) ? '.avif' : /^(?:hei[cmxs]|hev[cmxs]|mif1|msf1)$/.test(marca) ? '.heic' : '';
}
const VE = ['.png', '.jpg', '.gif', '.webp'];
/** ¿Claude la ve tal como está? */
export const seVeAsi = (ruta) => {
  const es = queImagen(ruta);
  return VE.includes(es) && path.extname(ruta).toLowerCase().replace('.jpeg', '.jpg') === es;
};

const EN_WINDOWS = `$ErrorActionPreference='Stop'; Add-Type -AssemblyName PresentationCore,WindowsBase
$f=[IO.File]::OpenRead($env:ATAJO_DE); try {
$d=[Windows.Media.Imaging.BitmapDecoder]::Create($f,'PreservePixelFormat','OnLoad'); $n=0
foreach($c in $d.Frames){ if($n -ge ${HOJAS}){break}; $n++; $k=[Math]::Min(1,${LADO}/[Math]::Max($c.PixelWidth,$c.PixelHeight))
$v=New-Object Windows.Media.Imaging.TransformedBitmap($c,(New-Object Windows.Media.ScaleTransform($k,$k)))
$e=New-Object Windows.Media.Imaging.JpegBitmapEncoder; $e.QualityLevel=88; $e.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($v))
$s=[IO.File]::Create((Join-Path $env:ATAJO_A ('{0:00}.jpg' -f $n))); try{$e.Save($s)}finally{$s.Close()} }
} finally { $f.Close() }`;
const EN_OTROS = [
  ['sips', (de, a) => ['-s', 'format', 'jpeg', '-Z', String(LADO), de, '--out', path.join(a, '01.jpg')]],
  ['heif-convert', (de, a) => ['-q', '88', de, path.join(a, '01.jpg')]],
  ['magick', (de, a) => [de, '-auto-orient', '-resize', `${LADO}x${LADO}>`, path.join(a, '%02d.jpg')]],
  ['convert', (de, a) => [de, '-auto-orient', '-resize', `${LADO}x${LADO}>`, path.join(a, '%02d.jpg')]],
  ['ffmpeg', (de, a) => ['-v', 'error', '-y', '-i', de, '-frames:v', '1', path.join(a, '01.jpg')]],
];
/** Deja la foto en la carpeta `en` como Claude la ve: las rutas, una por hoja. Lanza, con la salida que le queda a la persona, si no se puede. */
export function paraVer(ruta, en) {
  const es = queImagen(ruta);
  fs.rmSync(en, { recursive: true, force: true });
  fs.mkdirSync(en, { recursive: true });
  if (VE.includes(es)) {
    const a = path.join(en, `01${es}`);
    fs.copyFileSync(ruta, a);
    return [a];
  } // lo que pasa es que dice llamarse otra cosa
  if (!es)
    throw new Error(
      di(
        'no es una foto, o llegó dañada: que la vuelva a mandar',
        "it isn't a photo, or it arrived damaged: have them send it again",
      ),
    );
  const de = path.join(en, `original${es}`);
  fs.copyFileSync(ruta, de);
  const opciones = { windowsHide: true, timeout: 60_000, stdio: 'ignore' };
  if (process.platform === 'win32')
    spawnSync(
      deWindows('powershell.exe'),
      [
        '-NoProfile',
        '-NonInteractive',
        '-STA',
        '-EncodedCommand',
        Buffer.from(EN_WINDOWS, 'utf16le').toString('base64'),
      ],
      { ...opciones, env: { ...process.env, ATAJO_DE: de, ATAJO_A: en } },
    );
  else for (const [programa, con] of EN_OTROS) if (spawnSync(programa, con(de, en), opciones).status === 0) break;
  fs.rmSync(de, { force: true });
  const l = fs
    .readdirSync(en)
    .filter((x) => /\.jpg$/.test(x) && fs.statSync(path.join(en, x)).size > 100)
    .sort()
    .map((x) => path.join(en, x));
  if (l.length) return l;
  fs.rmSync(en, { recursive: true, force: true });
  throw new Error(
    es === '.heic'
      ? di(
          'es una foto de iPhone (HEIC) y este computador no trae con qué abrirla. Que se la mande por WhatsApp desde el celular: así llega en JPG. Para que las próximas ya salgan bien: en el iPhone, Ajustes, Cámara, Formatos, «El más compatible»',
          'it\'s an iPhone photo (HEIC) and this computer has nothing to open it with. Have them send it to themselves on WhatsApp from the phone: it arrives as a JPG. So the next ones come out right: on the iPhone, Settings, Camera, Formats, "Most Compatible"',
        )
      : di(
          `es una foto en ${es.slice(1).toUpperCase()} y este computador no trae con qué abrirla. Que la persona la abra y la guarde como JPG, o que le tome un pantallazo`,
          `it's a ${es.slice(1).toUpperCase()} photo and this computer has nothing to open it with. Have the person open it and save it as a JPG, or take a screenshot of it`,
        ),
  );
}
