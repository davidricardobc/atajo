// Leer y armar archivos zip, sin dependencias. Word, Excel, PowerPoint y el chat que exporta WhatsApp son zip por dentro.

import fs from 'node:fs';
import zlib from 'node:zlib';
import { di } from './idiomas.mjs';

const TABLA = new Int32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
/** El de siempre de los zip. Con `antes` sigue la cuenta de un archivo que se lee por pedazos. Node 22 lo trae hecho, y es más rápido. */
export const crc32 = zlib.crc32
  ? (datos, antes = 0) => zlib.crc32(datos, antes)
  : (datos, antes = 0) => {
      let c = ~antes;
      for (const b of datos) c = TABLA[(c ^ b) & 0xff] ^ (c >>> 8);
      return (c ^ -1) >>> 0;
    };

/** La fecha y la hora como las guarda un zip: dos números de 16 bits. */
function fechaZip(d) {
  const año = Math.min(Math.max(d.getFullYear(), 1980), 2107);
  return [
    (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    ((año - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  ];
}

const fechaDeZip = (hora, dia) =>
  new Date(1980 + (dia >> 9), ((dia >> 5) & 15) - 1, dia & 31, hora >> 11, (hora >> 5) & 63, (hora & 31) * 2);

/** Arma un zip. archivos: [{ nombre, datos }], con datos en texto o Buffer. Devuelve un Buffer. */
export function crearZip(archivos, fecha = new Date()) {
  const [hora, dia] = fechaZip(fecha);
  const partes = [];
  const indice = [];
  let donde = 0;
  for (const { nombre, datos } of archivos) {
    const crudo = Buffer.isBuffer(datos) ? datos : Buffer.from(datos, 'utf8');
    const apretado = zlib.deflateRawSync(crudo, { level: 9 });
    const [metodo, cuerpo] = apretado.length < crudo.length ? [8, apretado] : [0, crudo];
    const n = Buffer.from(nombre, 'utf8');
    const comun = Buffer.alloc(26); // lo que va igual en cada archivo y en el índice
    comun.writeUInt16LE(20, 0);
    comun.writeUInt16LE(0x0800, 2);
    comun.writeUInt16LE(metodo, 4); // 0x0800: nombres en UTF-8
    comun.writeUInt16LE(hora, 6);
    comun.writeUInt16LE(dia, 8);
    comun.writeUInt32LE(crc32(crudo), 10);
    comun.writeUInt32LE(cuerpo.length, 14);
    comun.writeUInt32LE(crudo.length, 18);
    comun.writeUInt16LE(n.length, 22);
    partes.push(Buffer.from('PK\x03\x04', 'latin1'), comun, n, cuerpo);
    const cola = Buffer.alloc(14);
    cola.writeUInt32LE(donde, 10);
    indice.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), comun, cola, n);
    donde += 30 + n.length + cuerpo.length;
  }
  const directorio = Buffer.concat(indice);
  const fin = Buffer.alloc(22);
  fin.write('PK\x05\x06', 0, 'latin1');
  fin.writeUInt16LE(archivos.length, 8);
  fin.writeUInt16LE(archivos.length, 10);
  fin.writeUInt32LE(directorio.length, 12);
  fin.writeUInt32LE(donde, 16);
  return Buffer.concat([...partes, directorio, fin]);
}

const EN_MEMORIA = 32 * 1024 * 1024;
const YA_APRETADO = /\.(?:docx|xlsx|pptx|zip|pdf|jpe?g|png|gif|webp|heic|mp[34]|mov|m4a|ogg|opus)$/i;
export const TOPE_ZIP = 0xf0000000; // casi 4 GB: hasta ahí llega el formato de siempre

/**
 * Arma un zip en el disco archivo por archivo, sin cargarlos todos: sirve para una copia grande. No pisa: si `destino` ya
 * existe, falla. archivos: [{ nombre, ruta }] o [{ nombre, datos }]. Cada uno conserva su fecha.
 */
export function escribirZip(destino, archivos) {
  const f = fs.openSync(destino, 'wx');
  const indice = [];
  let donde = 0;
  const poner = (b, en) => {
    let k = 0;
    while (k < b.length) k += fs.writeSync(f, b, k, b.length - k, en === undefined ? donde + k : en + k);
    if (en === undefined) donde += b.length;
  };
  try {
    for (const { nombre, ruta, datos } of archivos) {
      const s = ruta ? fs.statSync(ruta) : null;
      const n = Buffer.from(nombre, 'utf8');
      const desde = donde;
      donde += 30 + n.length; // la cabeza va cuando ya se sepa cuánto pesó
      let [metodo, crc, ocupa, tamano] = [0, 0, 0, 0];
      if (!s || s.size <= EN_MEMORIA) {
        const crudo = s ? fs.readFileSync(ruta) : Buffer.from(datos);
        const apretado = YA_APRETADO.test(nombre) ? crudo : zlib.deflateRawSync(crudo);
        const cuerpo = apretado.length < crudo.length ? apretado : crudo;
        [metodo, crc, ocupa, tamano] = [cuerpo === crudo ? 0 : 8, crc32(crudo), cuerpo.length, crudo.length];
        poner(cuerpo);
      } else {
        const g = fs.openSync(ruta, 'r');
        try {
          const b = Buffer.allocUnsafe(1024 * 1024);
          for (let k; (k = fs.readSync(g, b, 0, b.length, null)) > 0;) {
            crc = crc32(b.subarray(0, k), crc);
            tamano += k;
            poner(b.subarray(0, k));
          }
        } finally {
          fs.closeSync(g);
        }
        ocupa = tamano;
      }
      if (donde > 0xffffffff) throw new Error(di('la copia pasa de 4 GB', 'the backup is over 4 GB'));
      const [hora, dia] = fechaZip(s ? s.mtime : new Date());
      const comun = Buffer.alloc(26);
      comun.writeUInt16LE(20, 0);
      comun.writeUInt16LE(0x0800, 2);
      comun.writeUInt16LE(metodo, 4);
      comun.writeUInt16LE(hora, 6);
      comun.writeUInt16LE(dia, 8);
      comun.writeUInt32LE(crc, 10);
      comun.writeUInt32LE(ocupa, 14);
      comun.writeUInt32LE(tamano, 18);
      comun.writeUInt16LE(n.length, 22);
      poner(Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), comun, n]), desde);
      const cola = Buffer.alloc(14);
      cola.writeUInt32LE(desde, 10);
      indice.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), comun, cola, n]));
    }
    const directorio = Buffer.concat(indice);
    const fin = Buffer.alloc(22);
    fin.write('PK\x05\x06', 0, 'latin1');
    fin.writeUInt16LE(indice.length, 8);
    fin.writeUInt16LE(indice.length, 10);
    fin.writeUInt32LE(directorio.length, 12);
    fin.writeUInt32LE(donde, 16);
    poner(directorio);
    poner(fin);
  } catch (e) {
    fs.closeSync(f);
    fs.rmSync(destino, { force: true });
    throw e;
  }
  fs.closeSync(f);
}

/**
 * Abre un zip del disco sin cargarlo entero (un chat con fotos puede pesar mucho). Devuelve
 * { nombres: [{ nombre, tamano }], tiene(nombre), leer(nombre), texto(nombre), cerrar() }.
 * Nada se saca al disco: los nombres de adentro solo se usan para buscar, nunca como rutas.
 */
export function abrirZip(ruta, { tope = 200 * 1024 * 1024 } = {}) {
  const f = fs.openSync(ruta, 'r');
  const cerrar = () => {
    try {
      fs.closeSync(f);
    } catch {
      /* ya estaba cerrado */
    }
  };
  const pedazo = (desde, largo) => {
    const b = Buffer.alloc(largo);
    return b.subarray(0, fs.readSync(f, b, 0, largo, desde));
  };
  try {
    const total = fs.fstatSync(f).size;
    const cola = pedazo(Math.max(0, total - 65557), Math.min(total, 65557));
    const fin = cola.lastIndexOf('PK\x05\x06', undefined, 'latin1');
    if (fin === -1)
      throw new Error(di('no es un archivo comprimido, o está incompleto', "it isn't a zip file, or it's incomplete"));
    const [largo, desde] = [cola.readUInt32LE(fin + 12), cola.readUInt32LE(fin + 16)];
    if (desde === 0xffffffff || largo > 64 * 1024 * 1024)
      throw new Error(
        di('el archivo comprimido es demasiado grande para leerlo aquí', 'the zip file is too big to read here'),
      );
    const indice = pedazo(desde, largo);
    const adentro = new Map();
    for (let p = 0; p + 46 <= indice.length && indice.readUInt32LE(p) === 0x02014b50;) {
      const [n, extra, nota] = [indice.readUInt16LE(p + 28), indice.readUInt16LE(p + 30), indice.readUInt16LE(p + 32)];
      const nombre = indice
        .toString(indice.readUInt16LE(p + 8) & 0x0800 ? 'utf8' : 'latin1', p + 46, p + 46 + n)
        .replace(/\\/g, '/');
      adentro.set(nombre, {
        nombre,
        metodo: indice.readUInt16LE(p + 10),
        cuando: fechaDeZip(indice.readUInt16LE(p + 12), indice.readUInt16LE(p + 14)),
        crc: indice.readUInt32LE(p + 16),
        ocupa: indice.readUInt32LE(p + 20),
        tamano: indice.readUInt32LE(p + 24),
        en: indice.readUInt32LE(p + 42),
        clave: !!(indice.readUInt16LE(p + 8) & 1),
      });
      p += 46 + n + extra + nota;
    }
    const leer = (nombre) => {
      const x = adentro.get(nombre);
      if (!x) return null;
      if (x.clave) throw new Error(di('el archivo comprimido tiene contraseña', 'the zip file has a password'));
      if (x.tamano > tope || x.ocupa > tope)
        throw new Error(di(`"${nombre}" es demasiado grande para leerlo aquí`, `"${nombre}" is too big to read here`));
      const cabeza = pedazo(x.en, 30);
      const cuerpo = pedazo(x.en + 30 + cabeza.readUInt16LE(26) + cabeza.readUInt16LE(28), x.ocupa);
      if (x.metodo === 0) return cuerpo;
      if (x.metodo !== 8)
        throw new Error(
          di(`no conozco la forma en que está comprimido "${nombre}"`, `I don't know how "${nombre}" was compressed`),
        );
      return zlib.inflateRawSync(cuerpo, { maxOutputLength: tope }); // lo que dice que pesa puede ser mentira
    };
    /** Lo escribe en `destino` (que no exista) y comprueba que llegó completo. Uno enorme y sin apretar pasa por pedazos. */
    const sacar = (nombre, destino) => {
      const x = adentro.get(nombre);
      const g = fs.openSync(destino, 'wx');
      let crc = 0;
      try {
        if (x.metodo === 0 && !x.clave) {
          const cabeza = pedazo(x.en, 30);
          let p = x.en + 30 + cabeza.readUInt16LE(26) + cabeza.readUInt16LE(28);
          for (let falta = x.ocupa; falta > 0;) {
            const b = pedazo(p, Math.min(falta, 1024 * 1024));
            if (!b.length) break;
            crc = crc32(b, crc);
            fs.writeSync(g, b);
            p += b.length;
            falta -= b.length;
          }
        } else {
          const b = leer(nombre);
          crc = crc32(b);
          fs.writeSync(g, b);
        }
        if (crc !== x.crc)
          throw new Error(
            di(`"${nombre}" está dañado dentro del archivo comprimido`, `"${nombre}" is damaged inside the zip file`),
          );
      } catch (e) {
        fs.closeSync(g);
        fs.rmSync(destino, { force: true });
        throw e;
      }
      fs.closeSync(g);
      fs.utimesSync(destino, x.cuando, x.cuando);
    };
    return {
      nombres: [...adentro.values()].map(({ nombre, tamano, crc, cuando }) => ({ nombre, tamano, crc, cuando })),
      sacar,
      tiene: (n) => adentro.has(n),
      leer,
      texto: (n) =>
        leer(n)
          ?.toString('utf8')
          .replace(/^\uFEFF/, '') ?? '',
      cerrar,
    };
  } catch (e) {
    cerrar();
    throw e;
  }
}
