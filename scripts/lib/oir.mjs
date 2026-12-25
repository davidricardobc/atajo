// Oír una nota de voz sin que salga del computador.
//
// - Lo que oye es whisper.cpp con el modelo Parakeet de NVIDIA. No viene con Atajo: se baja una sola vez, si la persona dice que sí
//   (unos 365 MB, de su página oficial). Va anotada la huella de cada archivo: si lo que llega no es eso mismo, no se usa.
// - Queda por fuera de la carpeta de Atajo, en la de programas de la persona, para que sirva aunque tenga varias o la cambie de sitio.
// - Lo que dice la nota queda escrito al lado, en un .txt: ella lo puede abrir, y de ahí en adelante es un archivo suyo como los demás.

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { enLaNube } from './abrir.mjs';
import { enBandeja } from './bandeja.mjs';
import { fechaHoy } from './comun.mjs';
import { di } from './idiomas.mjs';
import { aWav, DE_VIDEO, DE_VOZ, duracionDe, pedazos, reloj } from './sonido.mjs';
import { abrirZip } from './zip.mjs';

export const PESA = 365; // MB, entre los dos archivos
const PROGRAMA = 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/';
const PIEZAS = {
  'win32-x64': {
    de: `${PROGRAMA}whisper-bin-x64.zip`,
    huella: 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b',
    pesa: 9168428,
  },
  'win32-arm64': {
    de: `${PROGRAMA}whisper-bin-win-cpu-arm64.zip`,
    huella: '4e522946827dcbc517d3cd7ee8d6cfe760e8143076924ac8513622694aa3ccfd',
    pesa: 4379517,
  },
  'linux-x64': {
    de: `${PROGRAMA}whisper-bin-ubuntu-x64.tar.gz`,
    huella: 'a6199027fe5b4239c84171d2bca4c0ff44ec86a515494d5a39b237b212d429bd',
    pesa: 10413708,
  },
  'linux-arm64': {
    de: `${PROGRAMA}whisper-bin-ubuntu-arm64.tar.gz`,
    huella: 'da2e86ac058e1db0281167355428665b82c0d92e4506d186a3894bec55ceefef',
    pesa: 4623550,
  },
};
const MODELO = {
  de: 'https://huggingface.co/ggml-org/parakeet-GGUF/resolve/35156454d1a39de06863303dd209fd2bed6ee079/ggml-parakeet-tdt-0.6b-v3-q4_0.bin',
  huella: 'aa7fe2f5fb47d863ca23e8b1d490632d63a2599f515268b6d6bd656158dad45e',
  pesa: 355615679,
};
const pieza = () => PIEZAS[`${process.platform}-${process.arch}`];

/** Dónde queda, y lo que hay ahí. */
export const suCarpeta = () =>
  process.env.ATAJO_OIDO ||
  (process.platform === 'win32'
    ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Atajo', 'oido')
    : path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'atajo', 'oido'));
const programa = () => path.join(suCarpeta(), 'programa', `parakeet-cli${process.platform === 'win32' ? '.exe' : ''}`);
const modelo = () => path.join(suCarpeta(), 'voz.bin');
const enCurso = () => path.join(suCarpeta(), 'bajando.json');
export const sabeOir = () => fs.existsSync(programa()) && fs.existsSync(modelo());
/** En qué va la descarga: { va: 0 a 100 }, { error } o null si no hay ninguna. Una que no avanza hace dos minutos ya se cayó. */
export function descarga() {
  try {
    const x = JSON.parse(fs.readFileSync(enCurso(), 'utf8'));
    return x.error || Date.now() - x.cuando < 120_000
      ? x
      : { error: di('se cortó a mitad de camino', 'it stopped halfway') };
  } catch {
    return null;
  }
}
const anotar = (x) => {
  fs.mkdirSync(suCarpeta(), { recursive: true });
  fs.writeFileSync(enCurso(), JSON.stringify({ ...x, cuando: Date.now() }));
};

/** Por qué este computador no puede aprender a oír. '' si sí puede. */
export function porQueNo() {
  if (enLaNube())
    return di(
      'esta sesión está en la nube y esa máquina se borra al terminar: las notas de voz se oyen en su computador',
      'this session is in the cloud and that machine is wiped when it ends: voice notes are heard on their computer',
    );
  if (!pieza())
    return process.platform === 'darwin'
      ? di('en Mac todavía no sé oír', "I can't listen on a Mac yet")
      : di('en este computador no sé oír', "I can't listen on this computer");
  if (process.platform !== 'win32') return '';
  // Le faltan a un Windows recién estrenado; los pone casi cualquier programa: Office, Zoom, una impresora
  const faltan = ['msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll', 'vcomp140.dll'].filter(
    (x) => !fs.existsSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', x)),
  );
  return faltan.length
    ? di(
        `a este Windows le falta una pieza gratis de Microsoft (Visual C++): se baja de https://aka.ms/vs/17/release/vc_redist.${process.arch}.exe, se abre y se oprime Instalar. Después, otra vez «poner»`,
        `this Windows is missing a free Microsoft component (Visual C++): download https://aka.ms/vs/17/release/vc_redist.${process.arch}.exe, open it and press Install. Then run "poner" again`,
      )
    : '';
}

// ---------- Aprender y olvidar ----------

const huellaDe = async (ruta) => {
  const h = crypto.createHash('sha256');
  for await (const x of fs.createReadStream(ruta)) h.update(x);
  return h.digest('hex');
};
/** Baja un archivo y comprueba que sea ese. Si se corta, sigue donde iba. avance(bytes nuevos). */
export async function bajar({ de, huella, pesa }, a, avance = () => {}) {
  const medio = `${a}.medio`;
  for (let intento = 0; ; intento++) {
    let ya = fs.existsSync(medio) ? fs.statSync(medio).size : 0;
    if (ya > pesa) {
      fs.rmSync(medio);
      ya = 0;
    }
    try {
      if (ya < pesa) {
        const r = await fetch(de, {
          headers: ya ? { Range: `bytes=${ya}-` } : {},
          signal: AbortSignal.timeout(3_600_000),
        });
        if (!r.ok) throw new Error(`${new URL(de).host}: ${r.status}`);
        const sigue = ya > 0 && r.status === 206;
        const f = fs.openSync(medio, sigue ? 'a' : 'w');
        try {
          if (!sigue) ya = 0;
          for await (const x of r.body) {
            fs.writeSync(f, x);
            ya += x.length;
            avance(ya);
          }
        } finally {
          fs.closeSync(f);
        }
      }
      if ((await huellaDe(medio)) === huella) {
        fs.renameSync(medio, a);
        return a;
      }
      if (fs.statSync(medio).size < pesa) throw new Error(di('se cortó', 'it was cut off'));
      fs.rmSync(medio); // completo, pero no es lo que tenía que llegar
      throw Object.assign(
        new Error(
          di(
            'lo que llegó no es el archivo oficial, y no lo voy a usar',
            "what arrived isn't the official file, so I won't use it",
          ),
        ),
        { definitivo: true },
      );
    } catch (error) {
      if (error.definitivo || intento >= 4) throw error;
      await new Promise((r) => setTimeout(r, 1500 * 2 ** intento));
    }
  }
}
/** Lo baja y lo deja listo. Se puede cortar y volver a empezar: sigue donde iba. */
export async function poner() {
  const no = porQueNo();
  if (no) throw new Error(no);
  if (sabeOir()) return;
  const [mia, casa] = [pieza(), suCarpeta()];
  fs.mkdirSync(casa, { recursive: true });
  const libre = fs.statfsSync ? (({ bavail, bsize }) => bavail * bsize)(fs.statfsSync(casa)) : Infinity;
  if (libre < 1e9)
    throw new Error(
      di(
        'casi no queda espacio en el disco: necesito 1 GB libre',
        "there's almost no space on the disk: I need 1 GB free",
      ),
    );
  let [antes, ultimo] = [0, 0];
  const avance = (n) => {
    if (Date.now() - ultimo > 700) {
      ultimo = Date.now();
      anotar({ va: Math.min(99, Math.floor(((antes + n) / (mia.pesa + MODELO.pesa)) * 100)) });
    }
  };
  try {
    anotar({ va: 0 });
    if (!fs.existsSync(programa())) {
      const caja = await bajar(mia, path.join(casa, path.basename(mia.de)), avance);
      const [nuevo, fin] = [path.join(casa, 'programa.nuevo'), path.dirname(programa())];
      fs.rmSync(nuevo, { recursive: true, force: true });
      fs.mkdirSync(nuevo, { recursive: true });
      if (caja.endsWith('.zip')) {
        const z = abrirZip(caja);
        try {
          for (const { nombre } of z.nombres)
            if (/(?:^|\/)(?:parakeet-cli\.exe|(?:ggml|parakeet)[\w-]*\.dll)$/.test(nombre))
              z.sacar(nombre, path.join(nuevo, path.basename(nombre)));
        } finally {
          z.cerrar();
        }
      } else {
        const r = spawnSync('tar', ['-xzf', caja, '-C', nuevo, '--strip-components=1'], { encoding: 'utf8' });
        if (r.status !== 0) throw new Error(r.stderr || 'tar');
      }
      fs.rmSync(fin, { recursive: true, force: true });
      fs.renameSync(nuevo, fin);
      fs.rmSync(caja);
    }
    antes = mia.pesa;
    if (!fs.existsSync(modelo())) await bajar(MODELO, modelo(), avance);
    fs.rmSync(enCurso(), { force: true });
  } catch (error) {
    anotar({ error: error.message });
    throw error;
  }
}
/** Borra solo lo que puso: la carpeta se va si no queda nada más en ella. */
export function quitar() {
  const casa = suCarpeta();
  let hijos = [];
  try {
    hijos = fs.readdirSync(casa);
  } catch {
    return false;
  }
  const suyos = hijos.filter((x) =>
    /^(?:programa(?:\.nuevo)?|voz\.bin(?:\.medio)?|whisper-bin-[\w.-]+|bajando\.json|fallo\.json|ritmo\.txt|oyendo-\w+)$/.test(
      x,
    ),
  );
  for (const x of suyos)
    fs.rmSync(path.join(casa, x), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  if (suyos.length === hijos.length) fs.rmdirSync(casa);
  return suyos.length > 0;
}
/** Lo sigue haciendo aparte: ni la descarga ni una nota larga la tienen esperando. */
export function aparte(raiz, ...que) {
  spawn(process.execPath, [fileURLToPath(new URL('../oir.mjs', import.meta.url)), ...que, '--raiz', raiz], {
    cwd: raiz,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  }).unref();
}

// ---------- Oír ----------

/** Dónde queda escrito lo que dice una nota: al lado, con su mismo nombre. */
export const loEscrito = (ruta) => {
  const base = ruta.slice(0, -path.extname(ruta).length);
  return (
    [`${base} (lo que dice).txt`, `${base} (what it says).txt`].find((x) => fs.existsSync(x)) ??
    `${base} (${di('lo que dice', 'what it says')}).txt`
  );
};
export const yaEscrita = (ruta) => fs.existsSync(loEscrito(ruta));
/** De un texto de esos, la nota de donde salió. '' si no es uno, o si la nota ya no está. */
export function suNota(ruta) {
  const base = /^(.+) \((?:lo que dice|what it says)\)\.txt$/.exec(path.basename(ruta))?.[1];
  return base
    ? ([...DE_VOZ, ...DE_VIDEO]
        .flatMap((x) => [x, x.toUpperCase()])
        .map((x) => path.join(path.dirname(ruta), `${base}${x}`))
        .find((x) => fs.existsSync(x)) ?? '')
    : '';
}

/** Cuánto se demora por cada segundo de la nota: lo que se demoró la última vez en este computador. */
const ritmo = () => {
  try {
    return Number(fs.readFileSync(path.join(suCarpeta(), 'ritmo.txt'), 'utf8')) || 0.6;
  } catch {
    return 0.6;
  }
};
const esVideo = (ruta) => DE_VIDEO.includes(path.extname(ruta).toLowerCase());
export const seDemora = (ruta) =>
  Math.ceil(4 + (duracionDe(ruta) || fs.statSync(ruta).size / (esVideo(ruta) ? 250_000 : 4000)) * ritmo());

/** De qué día es la nota: «el viernes» es el de esa semana, aunque se oiga un mes después. WhatsApp lo pone en el nombre. */
export function cuandoFue(ruta) {
  const suya = fs.statSync(ruta).mtime;
  const [, a, m, d] = /(?<!\d)(20\d\d)-?([01]\d)-?([0-3]\d)(?!\d)/.exec(path.basename(ruta)) ?? [];
  const dia = a && new Date(Number(a), Number(m) - 1, Number(d), 12);
  return dia &&
    dia.getMonth() === Number(m) - 1 &&
    dia.getTime() < Date.now() + 864e5 &&
    fechaHoy(dia) !== fechaHoy(suya)
    ? dia
    : suya;
}

// Una larga se oye aparte: aquí queda cuál es y, si no se pudo, por qué
const HORA = 36e5;
const enSuCarpeta = () => {
  try {
    return fs
      .readdirSync(suCarpeta())
      .filter((x) => /^oyendo-/.test(x))
      .map((x) => path.join(suCarpeta(), x));
  } catch {
    return [];
  }
};
const cualOye = (en) => {
  try {
    return leerJson(path.join(en, 'cual.json'));
  } catch {
    return {};
  }
};
const leerJson = (r) => JSON.parse(fs.readFileSync(r, 'utf8'));
const yaLaOye = (ruta) =>
  enSuCarpeta().some((en) => cualOye(en).ruta === ruta && Date.now() - fs.statSync(en).birthtimeMs < 3 * HORA);
const FALLO = () => path.join(suCarpeta(), 'fallo.json');
export function oirAparte(ruta) {
  try {
    oir(ruta);
  } catch (error) {
    fs.writeFileSync(FALLO(), JSON.stringify({ ruta, error: error.message }));
    throw error;
  }
}
/** Por qué no se pudo oír esa aparte. Se dice una vez. */
function porQueFallo(ruta) {
  try {
    const x = leerJson(FALLO());
    if (x.ruta !== ruta) return '';
    fs.rmSync(FALLO());
    return x.error;
  } catch {
    return '';
  }
}

/** Oye la nota y deja escrito lo que dice. Devuelve la ruta de lo escrito. */
export function oir(ruta) {
  const casa = suCarpeta();
  for (const x of enSuCarpeta())
    if (Date.now() - fs.statSync(x).birthtimeMs > 6 * HORA) fs.rmSync(x, { recursive: true, force: true }); // el computador se apagó a mitad de camino
  const en = fs.mkdtempSync(path.join(casa, 'oyendo-'));
  try {
    fs.writeFileSync(path.join(en, 'cual.json'), JSON.stringify({ ruta }));
    const [t0, { l, dura }] = [Date.now(), pedazos(aWav(ruta, en))];
    l.forEach((x, i) => fs.writeFileSync(path.join(en, `${String(i).padStart(4, '0')}.wav`), x.wav));
    const lineas = [];
    // Con rutas cortas y sin tildes: el programa no abre una carpeta que se llame José. De a veinte, para no pasarse del largo de una orden
    for (let i = 0; i < l.length; i += 20) {
      const van = l.slice(i, i + 20);
      const [con, ...antes] = process.env.ATAJO_OIDO_PRUEBA
        ? [process.execPath, process.env.ATAJO_OIDO_PRUEBA]
        : [programa()]; // para las pruebas, uno de mentiras
      const r = spawnSync(
        con,
        [
          ...antes,
          '-m',
          path.join('..', path.basename(modelo())),
          '-t',
          String(Math.max(2, Math.min(8, Math.ceil(os.cpus().length / 2)))),
          ...van.map((_, j) => `${String(i + j).padStart(4, '0')}.wav`),
        ],
        { cwd: en, encoding: 'utf8', windowsHide: true, maxBuffer: 5e7, timeout: 3_600_000 },
      );
      if (r.status !== 0)
        throw new Error(
          di(
            `el programa que oye no arrancó aquí (${r.error?.code ?? r.status}). Un antivirus o el control de aplicaciones de Windows lo pueden estar parando`,
            `the listening program didn't start here (${r.error?.code ?? r.status}). An antivirus or Windows app control may be stopping it`,
          ),
        );
      const dice = r.stdout.split(/\r?\n/).map((x) => x.trim());
      const llenas = dice.filter(Boolean);
      van.forEach((x, j) => {
        const t = llenas.length === van.length ? llenas[j] : dice[j];
        if (t) lineas.push({ desde: x.desde, t });
      });
      if (llenas.length > van.length)
        lineas.push(...llenas.slice(van.length).map((t) => ({ desde: van.at(-1).desde, t })));
    }
    if (dura > 5) fs.writeFileSync(path.join(casa, 'ritmo.txt'), String(((Date.now() - t0) / 1000 / dura).toFixed(2)));
    // En una larga, de qué minuto es cada parte. Ni ahí ni en la cabeza va una hora ni una fecha: se leerían como una cita suya
    const minuto = (x) => Math.floor((x?.desde ?? 0) / 60);
    const texto =
      dura > 90
        ? lineas
            .map(
              (x, i) =>
                `${minuto(x) > minuto(lineas[i - 1]) ? di(`(minuto ${minuto(x)}) `, `(minute ${minuto(x)}) `) : ''}${x.t}`,
            )
            .join('\n')
        : lineas.map((x) => x.t).join(' ');
    const largo =
      dura < 59.5
        ? di(`${Math.max(1, Math.round(dura))} segundos`, `${Math.max(1, Math.round(dura))} seconds`)
        : di(
            `${Math.round(dura / 60)} minuto${dura < 90 ? '' : 's'}`,
            `${Math.round(dura / 60)} minute${dura < 90 ? '' : 's'}`,
          );
    const cabeza = `${esVideo(ruta) ? di(`Lo que se dice en un video de ${largo}.`, `What is said in a video, ${largo} long.`) : di(`Lo que dice una nota de voz de ${largo}.`, `What a voice note says, ${largo} long.`)} ${di('Lo escribió el computador: puede fallar en un nombre o una cifra.', 'Written by the computer: it can get a name or a figure wrong.')}${esVideo(ruta) ? di(' Lo que se ve no está aquí: si importa, sirve un pantallazo de ese momento.', " What it shows isn't here: if it matters, a screenshot of that moment helps.") : ''}`;
    const [a, cuando] = [loEscrito(ruta), cuandoFue(ruta)];
    const aMedias = path.join(path.dirname(a), `~$${path.basename(a)}`); // con ese nombre nadie la mira: aparece cuando ya está completa
    fs.writeFileSync(
      aMedias,
      `${cabeza}\n\n${texto || di('(No se oye a nadie hablar.)', '(Nobody can be heard speaking.)')}\n`,
    );
    fs.utimesSync(aMedias, cuando, cuando);
    fs.renameSync(aMedias, a);
    return a;
  } finally {
    fs.rmSync(en, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

/** Lo que hay que hacer con una nota de voz: { escrita } con la ruta de lo que dice, o { dile } con lo que Claude le cuenta a la persona. */
export function alOido(raiz, ruta) {
  if (yaEscrita(ruta)) return { escrita: loEscrito(ruta) };
  const [como, largo] = [path.basename(ruta), duracionDe(ruta)];
  if (sabeOir()) {
    const fallo = porQueFallo(ruta);
    if (fallo) throw new Error(fallo);
    if (yaLaOye(ruta))
      return {
        dile: di(
          `Sigo oyéndola. Apenas termine queda escrita al lado, en «${path.basename(loEscrito(ruta))}».`,
          `Still listening to it. As soon as it's done it'll be written down next to it, in "${path.basename(loEscrito(ruta))}".`,
        ),
      };
    const tarda = seDemora(ruta);
    if (tarda <= 80) return { escrita: oir(ruta) };
    aparte(raiz, 'escribe', ruta);
    return {
      dile: di(
        `Ya la estoy oyendo${largo ? `: dura ${reloj(largo)}` : ''}. En unos ${Math.ceil(tarda / 60)} minutos queda escrita al lado, en «${path.basename(loEscrito(ruta))}». Díselo, y sigan con otra cosa.`,
        `I'm listening to it now${largo ? `: it's ${reloj(largo)} long` : ''}. In about ${Math.ceil(tarda / 60)} minutes it'll be written down next to it, in "${path.basename(loEscrito(ruta))}". Tell them, and carry on with something else.`,
      ),
    };
  }
  const [baja, no] = [descarga(), porQueNo()];
  if (baja && !baja.error)
    return {
      dile: di(
        `Estoy aprendiendo a oír: la descarga va en ${baja.va}%. Apenas termine, escribo sola las notas que haya en la bandeja.`,
        `I'm still learning to listen: the download is at ${baja.va}%. As soon as it's done I'll write down the notes in the inbox by myself.`,
      ),
    };
  const deWhatsapp = esVideo(ruta)
    ? di(
        'que te cuente lo que importa, o que mande un pantallazo de ese momento',
        'they tell you what matters, or send a screenshot of that moment',
      )
    : di(
        'si es de WhatsApp, que la escriba el celular: dejar oprimida la nota, «Transcribir», y pegar aquí lo que salga',
        'if it came by WhatsApp, the phone can write it down: press and hold the note, "Transcribe", and paste it here',
      );
  const que = di(
    `«${como}» es ${esVideo(ruta) ? 'un video' : 'una nota de voz'}${largo ? ` de ${reloj(largo)}` : ''}`,
    `"${como}" is a ${largo ? `${reloj(largo)} ` : ''}${esVideo(ruta) ? 'video' : 'voice note'}`,
  );
  if (no)
    return {
      dile: di(`${que}, y ${no}. La otra salida: ${deWhatsapp}.`, `${que}, and ${no}. The other way: ${deWhatsapp}.`),
    };
  return {
    dile: di(
      `${que}, y todavía no sé oír.${baja ? ` Lo intenté y ${baja.error}.` : ''} Cuéntale corto las dos salidas y que escoja. Una: que yo aprenda, gratis; es una descarga de ${PESA} MB, una sola vez, y el sonido nunca sale de su computador. La otra: ${deWhatsapp}. Si quiere que aprendas: node scripts/oir.mjs poner`,
      `${que}, and I can't listen yet.${baja ? ` I tried and ${baja.error}.` : ''} Tell them both ways briefly and let them choose. One: I learn to, for free; it's a single ${PESA} MB download, and the sound never leaves their computer. The other: ${deWhatsapp}. If they want you to learn: node scripts/oir.mjs poner`,
    ),
  };
}
/** Las notas de la bandeja que nadie ha escrito, las más nuevas primero. */
export const sinEscribir = (raiz) =>
  enBandeja(raiz).filter((x) => DE_VOZ.includes(path.extname(x.ruta).toLowerCase()) && !yaEscrita(x.ruta));
