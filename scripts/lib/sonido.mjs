// Una nota de voz, lista para oírla: de cuánto es, pasada a WAV y cortada en pedazos. Sin instalar nada: lo hace lo que ya trae el
// computador. Windows no abre el .opus de WhatsApp, pero sí lo que va adentro: basta con cambiarle la caja.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { deWindows } from './abrir.mjs';
import { di } from './idiomas.mjs';

export const DE_VOZ = [
  '.opus',
  '.ogg',
  '.oga',
  '.m4a',
  '.mp3',
  '.wav',
  '.aac',
  '.amr',
  '.3gp',
  '.wma',
  '.flac',
  '.caf',
  '.aif',
  '.aiff',
];
export const DE_VIDEO = ['.mp4', '.mov', '.m4v', '.avi', '.mkv', '.webm', '.wmv', '.mpg', '.mpeg', '.3g2'];
/** 95 → "1:35" */
export const reloj = (seg) => {
  const s = Math.max(1, Math.round(seg));
  return `${s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// ---------- La caja de WhatsApp (Ogg) ----------

const milesimas = (toc) => {
  const c = toc >> 3;
  return c < 12 ? [10, 20, 40, 60][c & 3] : c < 16 ? [10, 20][c & 1] : [2.5, 5, 10, 20][c & 3];
};
/** Cuánto dura un paquete de Opus, en milésimas de segundo. */
const dura = (p) => (p.length ? milesimas(p[0]) * [1, 2, 2, (p[1] ?? 1) & 63][p[0] & 3] : 0);
/** Los paquetes de un Ogg, en orden: las páginas parten uno largo en varias. */
function* paquetes(b) {
  let va = [];
  for (let i = 0; i + 27 <= b.length && b.toString('latin1', i, i + 4) === 'OggS';) {
    const n = b[i + 26];
    let k = i + 27 + n;
    for (let j = 0; j < n; j++) {
      const pesa = b[i + 27 + j];
      va.push(b.subarray(k, k + pesa));
      k += pesa;
      if (pesa < 255) {
        yield va.length === 1 ? va[0] : Buffer.concat(va);
        va = [];
      }
    }
    i = k;
  }
}
/** Los paquetes de una nota en Opus: { cabeza, voz }. null si por dentro no es eso. */
function deOpus(b) {
  if (b.toString('latin1', 0, 4) !== 'OggS') return null;
  const [cabeza, , ...voz] = paquetes(b);
  return cabeza?.toString('latin1', 0, 8) === 'OpusHead' && voz.length
    ? { cabeza, voz: voz.filter((p) => p.length) }
    : null;
}

const entero = (n) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(Math.round(n)));
  let i = 0;
  while (i < 7 && !b[i]) i++;
  return b.subarray(i);
};
const conComa = (n) => {
  const b = Buffer.alloc(8);
  b.writeDoubleBE(n);
  return b;
};
const parte = (id, ...adentro) => {
  const datos = Buffer.concat(adentro);
  const pesa = Buffer.alloc(8);
  pesa.writeBigUInt64BE(BigInt(datos.length));
  pesa[0] = 1;
  return Buffer.concat([Buffer.from(id, 'hex'), pesa, datos]);
};
/** La misma nota en una caja webm, sin tocar el sonido. null si no viene en Opus. */
export function enWebm(b) {
  const o = deOpus(b);
  if (!o) return null;
  const pistas = parte(
    '1654ae6b',
    parte(
      'ae',
      parte('d7', entero(1)),
      parte('73c5', entero(1)),
      parte('83', entero(2)),
      parte('86', Buffer.from('A_OPUS')),
      parte('63a2', o.cabeza),
      parte('56aa', entero((o.cabeza.readUInt16LE(10) / 48000) * 1e9)),
      parte('56bb', entero(8e7)),
      parte('e1', parte('b5', conComa(48000)), parte('9f', entero(o.cabeza[9] || 1))),
    ),
  );
  const tramos = [];
  let [t, desde, bloques] = [0, 0, []];
  const cerrar = () => {
    if (bloques.length) tramos.push(parte('1f43b675', parte('e7', entero(desde)), ...bloques));
    [desde, bloques] = [Math.round(t), []];
  };
  for (const p of o.voz) {
    if (t - desde > 5000) cerrar();
    const va = Buffer.from([0x81, 0, 0, 0x80]);
    va.writeInt16BE(Math.round(t) - desde, 1);
    bloques.push(parte('a3', va, p));
    t += dura(p);
  }
  cerrar();
  const cabeza = parte(
    '1a45dfa3',
    parte('4286', entero(1)),
    parte('42f7', entero(1)),
    parte('42f2', entero(4)),
    parte('42f3', entero(8)),
    parte('4282', Buffer.from('webm')),
    parte('4287', entero(4)),
    parte('4285', entero(2)),
  );
  return Buffer.concat([
    cabeza,
    parte(
      '18538067',
      parte(
        '1549a966',
        parte('2ad7b1', entero(1e6)),
        parte('4489', conComa(t)),
        parte('4d80', Buffer.from('Atajo')),
        parte('5741', Buffer.from('Atajo')),
      ),
      pistas,
      ...tramos,
    ),
  ]);
}
/** Un .m4a, un .mp4 o un .mov va por cajas, y en una dice cuánto dura. De un video de un giga solo se leen esas cabezas. */
function deCajas(ruta) {
  const f = fs.openSync(ruta, 'r');
  try {
    const [pesa, b] = [fs.fstatSync(f).size, Buffer.alloc(16)];
    for (let i = 0, n = 0; i + 8 < pesa && n < 200; n++) {
      fs.readSync(f, b, 0, 16, i);
      const [largo, tipo] = [b.readUInt32BE(0), b.toString('latin1', 4, 8)];
      const mide = largo === 1 ? Number(b.readBigUInt64BE(8)) : largo || pesa - i;
      if (tipo === 'moov') {
        const m = Buffer.alloc(Math.min(mide, 4096));
        fs.readSync(f, m, 0, m.length, i);
        const k = m.indexOf('mvhd', 0, 'latin1');
        if (k < 0) return 0;
        const [escala, dice] =
          m[k + 4] === 1
            ? [m.readUInt32BE(k + 24), Number(m.readBigUInt64BE(k + 28))]
            : [m.readUInt32BE(k + 16), m.readUInt32BE(k + 20)];
        return escala ? dice / escala : 0;
      }
      if (mide < 8) return 0;
      i += mide;
    }
    return 0;
  } finally {
    fs.closeSync(f);
  }
}
/** Cuántos segundos dura, si se puede saber sin abrirla con otro programa. 0 si no. */
export function duracionDe(ruta) {
  try {
    if (/\.(?:m4a|m4v|mp4|mov|3gp|3g2)$/i.test(ruta)) return deCajas(ruta);
    if (fs.statSync(ruta).size > 5e7) return 0;
    const b = fs.readFileSync(ruta);
    const o = deOpus(b);
    if (o) return o.voz.reduce((s, p) => s + dura(p), 0) / 1000;
    return b.toString('latin1', 0, 4) === 'RIFF' ? (b.length - 44) / (b.readUInt32LE(28) || 1) : 0;
  } catch {
    return 0;
  }
}

// ---------- A WAV de 16.000 muestras ----------

const POR_SEGUNDO = 16000;
const cabezaWav = (n) => {
  const b = Buffer.alloc(44);
  b.write('RIFF', 0, 'latin1');
  b.writeUInt32LE(36 + n, 4);
  b.write('WAVEfmt ', 8, 'latin1');
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(POR_SEGUNDO, 24);
  b.writeUInt32LE(POR_SEGUNDO * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36, 'latin1');
  b.writeUInt32LE(n, 40);
  return b;
};
const enOrden = (crudo) => new Int16Array(new Uint8Array(crudo.subarray(0, crudo.length & ~1)).buffer);
/** Un WAV corriente, a 16.000 muestras y un solo canal, sin otro programa. null si viene de otra forma. */
function deWav(b) {
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WAVE') return null;
  let [como, i] = [null, 12];
  for (
    ;
    i + 8 <= b.length && b.toString('latin1', i, i + 4) !== 'data';
    i += 8 + b.readUInt32LE(i + 4) + (b.readUInt32LE(i + 4) & 1)
  )
    if (b.toString('latin1', i, i + 4) === 'fmt ')
      como = {
        que: b.readUInt16LE(i + 8),
        canales: b.readUInt16LE(i + 10),
        cada: b.readUInt32LE(i + 12),
        bits: b.readUInt16LE(i + 22),
      };
  if (!como || i + 8 > b.length || ![1, 0xfffe].includes(como.que) || como.bits !== 16 || !como.canales || !como.cada)
    return null;
  const m = enOrden(b.subarray(i + 8, Math.min(b.length, i + 8 + (b.readUInt32LE(i + 4) || b.length))));
  const [van, paso] = [Math.floor(m.length / como.canales), como.cada / POR_SEGUNDO];
  const sale = new Int16Array(Math.floor(van / paso));
  for (let k = 0; k < sale.length; k++) {
    // el promedio de las que caen en esa muestra
    const [de, a] = [Math.floor(k * paso), Math.max(Math.floor(k * paso) + 1, Math.floor((k + 1) * paso))];
    let s = 0;
    for (let j = de * como.canales; j < a * como.canales; j++) s += m[j];
    sale[k] = s / ((a - de) * como.canales);
  }
  const crudo = Buffer.from(sale.buffer);
  return Buffer.concat([cabezaWav(crudo.length), crudo]);
}

// Windows lo hace con lo mismo que usa su reproductor de música
const EN_WINDOWS = `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]; $null=[Windows.Storage.StorageFolder,Windows.Storage,ContentType=WindowsRuntime]; $null=[Windows.Media.Transcoding.MediaTranscoder,Windows.Media.Transcoding,ContentType=WindowsRuntime]; $null=[Windows.Media.MediaProperties.MediaEncodingProfile,Windows.Media.MediaProperties,ContentType=WindowsRuntime]
$m=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$una=($m | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]; $con=($m | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncActionWithProgress\`1' })[0]
function Espera($op,$tipo){ $t=$una.MakeGenericMethod($tipo).Invoke($null,@($op)); $t.Wait(); $t.Result }
$de=Espera ([Windows.Storage.StorageFile]::GetFileFromPathAsync($env:ATAJO_DE)) ([Windows.Storage.StorageFile])
$en=Espera ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync((Split-Path $env:ATAJO_A))) ([Windows.Storage.StorageFolder])
$a=Espera ($en.CreateFileAsync((Split-Path $env:ATAJO_A -Leaf),[Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])
$como=[Windows.Media.MediaProperties.MediaEncodingProfile]::CreateWav([Windows.Media.MediaProperties.AudioEncodingQuality]::Low); $como.Audio=[Windows.Media.MediaProperties.AudioEncodingProperties]::CreatePcm(16000,1,16)
$p=Espera ((New-Object Windows.Media.Transcoding.MediaTranscoder).PrepareFileTranscodeAsync($de,$a,$como)) ([Windows.Media.Transcoding.PrepareTranscodeResult])
if(-not $p.CanTranscode){ [Console]::Error.WriteLine($p.FailureReason); exit 3 }
$con.MakeGenericMethod([double]).Invoke($null,@($p.TranscodeAsync())).Wait()`;
const EN_OTROS = [
  ['afconvert', (de, a) => ['-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1', de, a]],
  ['ffmpeg', (de, a) => ['-v', 'error', '-y', '-i', de, '-vn', '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', a]],
  [
    'gst-launch-1.0',
    (de, a) => [
      '-q',
      'filesrc',
      `location=${de}`,
      '!',
      'decodebin',
      '!',
      'audioconvert',
      '!',
      'audioresample',
      '!',
      'audio/x-raw,rate=16000,channels=1,format=S16LE',
      '!',
      'wavenc',
      '!',
      'filesink',
      `location=${a}`,
    ],
  ],
];
/** Los Windows «N», que se venden en Europa, y los de servidor vienen sin la pieza que abre sonidos y videos. */
export const sinSonido = () => process.platform === 'win32' && !fs.existsSync(deWindows('mfplat.dll'));
/** Deja <en>/sonido.wav y devuelve su ruta. De un video, lo que suena. Lanza si este computador no sabe abrir ese sonido. */
export function aWav(ruta, en) {
  const [ext, a] = [path.extname(ruta).toLowerCase(), path.join(en, 'sonido.wav')];
  let de = ruta;
  if (fs.statSync(ruta).size < 5e7) {
    // uno grande se abre donde está
    const datos = fs.readFileSync(ruta);
    const listo = deWav(datos);
    if (listo) {
      fs.writeFileSync(a, listo);
      return a;
    }
    const enCaja = process.platform === 'win32' ? enWebm(datos) : null;
    de = path.join(en, `nota${enCaja ? '.webm' : ext}`);
    fs.writeFileSync(de, enCaja ?? datos);
  }
  const opciones = { encoding: 'utf8', windowsHide: true, timeout: 600_000, stdio: ['ignore', 'ignore', 'pipe'] };
  let hay = process.platform === 'win32';
  if (hay)
    spawnSync(
      deWindows('powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(EN_WINDOWS, 'utf16le').toString('base64')],
      { ...opciones, env: { ...process.env, ATAJO_DE: de, ATAJO_A: a } },
    );
  else
    for (const [programa, con] of EN_OTROS) {
      const r = spawnSync(programa, con(de, a), opciones);
      hay ||= !r.error;
      if (r.status === 0) break;
    }
  if (fs.existsSync(a) && fs.statSync(a).size > 100) return a;
  throw new Error(
    !hay
      ? di(
          'para abrir ese sonido en este computador hace falta ffmpeg, que es gratis: sudo apt install ffmpeg',
          'opening that sound on this computer needs ffmpeg, which is free: sudo apt install ffmpeg',
        )
      : sinSonido()
        ? di(
            'a este Windows le falta la pieza que abre sonidos, y es gratis: en Configuración busca «Características opcionales» y agrega «Media Feature Pack»',
            "this Windows is missing the piece that opens sounds, and it's free: in Settings look for Optional features and add Media Feature Pack",
          )
        : DE_VIDEO.includes(ext)
          ? di(
              'ese video no trae sonido, o este computador no lo sabe abrir',
              "that video has no sound, or this computer can't open it",
            )
          : di(
              'no pude abrir ese sonido: que la vuelva a mandar por WhatsApp, o en .m4a o .mp3',
              "I couldn't open that sound: have them send it again on WhatsApp, or as .m4a or .mp3",
            ),
  );
}

// ---------- Por pedazos ----------

const [CORTO, LARGO] = [12, 26]; // segundos: con más, la memoria que pide se dispara
/** Los pedazos de un WAV, cortados donde nadie habla: [{ desde, wav }], y cuánto dura todo. Los que van en silencio no salen. */
export function pedazos(ruta) {
  const b = fs.readFileSync(ruta);
  const i = b.indexOf('data', 12, 'latin1');
  if (i < 0) throw new Error(di('ese sonido llegó dañado', 'that sound came damaged'));
  const m = enOrden(b.subarray(i + 8, Math.min(b.length, i + 8 + (b.readUInt32LE(i + 4) || b.length))));
  const CADA = POR_SEGUNDO / 10; // una décima de segundo
  const fuerza = Array.from({ length: Math.ceil(m.length / CADA) }, (_, k) => {
    let s = 0;
    const van = m.subarray(k * CADA, (k + 1) * CADA);
    for (const x of van) s += x * x;
    return Math.sqrt(s / van.length);
  });
  const l = [];
  for (let k = 0; k < fuerza.length;) {
    let fin = fuerza.length;
    if (fin - k > LARGO * 10) {
      // la décima más callada, con la de al lado: así no parte una palabra
      let menos = Infinity;
      for (let j = k + CORTO * 10; j < k + LARGO * 10; j++) {
        const f = fuerza[j - 1] + 2 * fuerza[j] + fuerza[j + 1];
        if (f <= menos) [menos, fin] = [f, j];
      }
    }
    if (fuerza.slice(k, fin).some((f) => f > 60)) {
      const de = m.subarray(k * CADA, fin * CADA);
      const crudo = Buffer.from(de.buffer, de.byteOffset, de.byteLength);
      l.push({ desde: k / 10, wav: Buffer.concat([cabezaWav(crudo.length), crudo]) });
    }
    k = fin;
  }
  return { l, dura: m.length / POR_SEGUNDO };
}
