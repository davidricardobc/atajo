// Saca el texto de un PDF sin instalar nada: la factura de la luz, un extracto, un contrato, un certificado. Con eso Atajo lo busca
// por dentro, ve qué vence y lo tiene a mano al empezar, sin gastar una vuelta en abrirlo.
//
// - El texto sale como se ve en la hoja: de arriba a abajo, cada renglón de izquierda a derecha, y tres espacios donde hay una columna.
// - También lo que alguien llenó o escribió encima (un formulario, una nota), con una X en las casillas marcadas.
// - Una foto o una página escaneada no trae letras, y hay fuentes que no dicen cuál es cada una: eso lo mira Claude con Read. Aquí
//   solo se dice. Nunca se entrega un texto que no parezca texto.
// - Los que piden clave se abren con la que escriba la persona (clave.mjs). Los que solo traen permisos (no copiar, no imprimir) se leen, como en cualquier visor.
// - Lo escribió alguien más y puede venir dañado o con trampas: nada se ejecuta, y hay tope de páginas, de tamaño y de tiempo.

import zlib from 'node:zlib';
import { createCipheriv, createDecipheriv, createHash } from 'node:crypto';

const PAGINAS = 150;
const INFLADO = 60_000_000; // bytes, ya descomprimido
const TIEMPO = 6000; // ms: con lo que haya leído hasta ahí, basta

// ---------- Las piezas de un PDF ----------

class Ref {
  constructor(n) {
    this.n = n;
  }
}
class Texto {
  constructor(s) {
    this.s = s;
  }
}
class Orden {
  constructor(op) {
    this.op = op;
  }
}
const esDic = (x) =>
  x !== null &&
  typeof x === 'object' &&
  !Array.isArray(x) &&
  !(x instanceof Ref) &&
  !(x instanceof Texto) &&
  !(x instanceof Orden);
const [CIERRA_LISTA, CIERRA_DIC] = [new Orden(']'), new Orden('>>')];

const BLANCO = new Uint8Array(256);
const CORTA = new Uint8Array(256); // blancos y ( ) < > [ ] { } / %
for (const c of [0, 9, 10, 12, 13, 32]) {
  BLANCO[c] = 1;
  CORTA[c] = 1;
}
for (const c of '()<>[]{}/%') CORTA[c.charCodeAt(0)] = 1;
const ESCAPES = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };

/** Lee una por una las piezas desde `i`. El texto viene con una letra por byte. */
class Lector {
  constructor(s, i = 0) {
    this.s = s;
    this.i = i;
  }

  saltar() {
    const { s } = this;
    for (;;) {
      const c = s.charCodeAt(this.i);
      if (BLANCO[c]) this.i++;
      else if (c === 37) {
        while (this.i < s.length && s.charCodeAt(this.i) !== 10 && s.charCodeAt(this.i) !== 13) this.i++;
      } else return;
    }
  }

  /** Un valor, una orden o undefined si se acabó. */
  valor(hondo = 0) {
    this.saltar();
    const { s } = this;
    if (this.i >= s.length) return undefined;
    const c = s[this.i];
    if (c === '/') return this.nombre();
    if (c === '(') return this.parentesis();
    if (c === '<') return s[this.i + 1] === '<' ? this.diccionario(hondo) : this.hexadecimal();
    if (c === '[') {
      this.i++;
      const l = [];
      for (;;) {
        const v = this.valor(hondo + 1);
        if (v === undefined || v === CIERRA_LISTA) return l;
        if (hondo < 60 && v !== CIERRA_DIC) l.push(v);
      }
    }
    if (c === ']') {
      this.i++;
      return CIERRA_LISTA;
    }
    if (c === '>') {
      this.i += s[this.i + 1] === '>' ? 2 : 1;
      return CIERRA_DIC;
    }
    if (c === '{' || c === '}' || c === ')') {
      this.i++;
      return new Orden(c);
    }
    const desde = this.i;
    while (this.i < s.length && !CORTA[s.charCodeAt(this.i)]) this.i++;
    const p = s.slice(desde, this.i);
    if (/^[-+]*\d*\.?\d*(?:-\d*)?$/.test(p) && /\d/.test(p)) {
      const n = Number.parseFloat(p.replace(/^[-+]*(?=[-+])/, ''));
      if (Number.isInteger(n) && n >= 0) {
        // ¿es una referencia? 12 0 R
        const r = /[\0\t\n\f\r ]+\d+[\0\t\n\f\r ]+R(?![\w])/y;
        r.lastIndex = this.i;
        if (r.test(s)) {
          this.i = r.lastIndex;
          return new Ref(n);
        }
      }
      return Number.isFinite(n) ? n : 0;
    }
    return p === 'true' ? true : p === 'false' ? false : p === 'null' ? null : new Orden(p);
  }

  nombre() {
    const desde = ++this.i;
    while (this.i < this.s.length && !CORTA[this.s.charCodeAt(this.i)]) this.i++;
    return `/${this.s.slice(desde, this.i).replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(Number.parseInt(h, 16)))}`;
  }

  parentesis() {
    const { s } = this;
    const partes = [];
    let abiertos = 1;
    let desde = ++this.i;
    while (this.i < s.length) {
      const c = s[this.i];
      if (c === '\\') {
        partes.push(s.slice(desde, this.i));
        const x = s[this.i + 1] ?? '';
        const octal = /^[0-7]{1,3}/.exec(s.slice(this.i + 1, this.i + 4))?.[0];
        if (octal) {
          partes.push(String.fromCharCode(Number.parseInt(octal, 8) & 255));
          this.i += 1 + octal.length;
        } else if (x === '\r' || x === '\n') this.i += s[this.i + 1] === '\r' && s[this.i + 2] === '\n' ? 3 : 2;
        else {
          partes.push(ESCAPES[x] ?? x);
          this.i += 2;
        }
        desde = this.i;
        continue;
      }
      if (c === '(') abiertos++;
      else if (c === ')' && --abiertos === 0) break;
      this.i++;
    }
    partes.push(s.slice(desde, this.i));
    this.i++;
    return new Texto(partes.join(''));
  }

  hexadecimal() {
    const fin = this.s.indexOf('>', this.i);
    const h = this.s.slice(this.i + 1, fin < 0 ? this.s.length : fin).replace(/[^0-9a-f]/gi, '');
    this.i = fin < 0 ? this.s.length : fin + 1;
    return new Texto(Buffer.from(h.length % 2 ? `${h}0` : h, 'hex').latin1Slice());
  }

  diccionario(hondo) {
    this.i += 2;
    const d = Object.create(null);
    for (;;) {
      const k = this.valor(hondo + 1);
      if (k === undefined || k === CIERRA_DIC) return d;
      if (typeof k !== 'string') continue;
      const v = this.valor(hondo + 1);
      if (v === undefined || v === CIERRA_DIC) return d;
      if (hondo < 60) d[k.slice(1)] = v;
    }
  }
}

// ---------- Lo comprimido ----------

const conTope = { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength: INFLADO }; // cortado a la mitad, sirve lo que haya
function inflar(d) {
  try {
    return zlib.inflateSync(d, conTope);
  } catch {
    /* sin su cabeza, o dañado */
  }
  try {
    return zlib.inflateRawSync(d.subarray(2), conTope);
  } catch {
    return Buffer.alloc(0);
  }
}
/** Algunos guardan cada renglón como la diferencia con el de arriba. */
function sinPredictor(d, p) {
  if (!p || !(p.Predictor > 1)) return d;
  const bytes = Math.max(1, Math.ceil(((p.Colors ?? 1) * (p.BitsPerComponent ?? 8)) / 8));
  const ancho = Math.ceil(((p.Colors ?? 1) * (p.BitsPerComponent ?? 8) * (p.Columns ?? 1)) / 8);
  if (p.Predictor < 10) return d;
  const filas = Math.floor(d.length / (ancho + 1));
  const sale = Buffer.alloc(filas * ancho);
  for (let f = 0; f < filas; f++) {
    const [tipo, de, a] = [d[f * (ancho + 1)], f * (ancho + 1) + 1, f * ancho];
    for (let k = 0; k < ancho; k++) {
      const [izq, arriba, esquina] = [
        k >= bytes ? sale[a + k - bytes] : 0,
        f ? sale[a + k - ancho] : 0,
        f && k >= bytes ? sale[a + k - ancho - bytes] : 0,
      ];
      const recta = izq + arriba - esquina;
      const [x, y, z] = [Math.abs(recta - izq), Math.abs(recta - arriba), Math.abs(recta - esquina)];
      sale[a + k] =
        d[de + k] + [0, izq, arriba, (izq + arriba) >> 1, x <= y && x <= z ? izq : y <= z ? arriba : esquina][tipo] ||
        0;
    }
  }
  return sale;
}
function de85(d) {
  const sale = [];
  let grupo = [];
  for (const c of d) {
    if (c === 126) break;
    if (c === 122 && !grupo.length) {
      sale.push(0, 0, 0, 0);
      continue;
    }
    if (c < 33 || c > 117) continue;
    grupo.push(c - 33);
    if (grupo.length === 5) {
      const n = grupo.reduce((a, b) => a * 85 + b, 0);
      sale.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
      grupo = [];
    }
  }
  if (grupo.length > 1) {
    const faltan = 5 - grupo.length;
    const n = [...grupo, ...Array(faltan).fill(84)].reduce((a, b) => a * 85 + b, 0);
    sale.push(...[(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255].slice(0, 4 - faltan));
  }
  return Buffer.from(sale);
}
/** La compresión de los PDF viejos. */
function deLzw(d, temprano = 1) {
  const sale = [];
  let [tabla, bits, buf, hay, antes] = [null, 9, 0, 0, null];
  const nueva = () => {
    tabla = Array.from({ length: 258 }, (_, k) => (k < 256 ? [k] : []));
    bits = 9;
    antes = null;
  };
  nueva();
  for (const b of d) {
    buf = ((buf << 8) | b) & 0xffffff;
    hay += 8;
    if (hay < bits) continue;
    const c = (buf >> (hay - bits)) & ((1 << bits) - 1);
    hay -= bits;
    if (c === 256) {
      nueva();
      continue;
    }
    if (c === 257) break;
    const va = tabla[c] ?? (antes ? [...antes, antes[0]] : []);
    for (const x of va) sale.push(x);
    if (antes && tabla.length < 4096) tabla.push([...antes, va[0]]);
    antes = va;
    if (tabla.length + temprano >= 1 << bits && bits < 12) bits++;
    if (sale.length > INFLADO) break;
  }
  return Buffer.from(sale);
}

// ---------- Los que traen permisos ----------

const RELLENO = Buffer.from('28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a', 'hex');
const md5 = (...x) => {
  const h = createHash('md5');
  for (const y of x) h.update(y);
  return h.digest();
};
function rc4(llave, d) {
  const s = Uint8Array.from({ length: 256 }, (_, k) => k);
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + s[i] + llave[i % llave.length]) & 255;
    [s[i], s[j]] = [s[j], s[i]];
  }
  const sale = Buffer.alloc(d.length);
  for (let k = 0, i = 0, j = 0; k < d.length; k++) {
    i = (i + 1) & 255;
    j = (j + s[i]) & 255;
    [s[i], s[j]] = [s[j], s[i]];
    sale[k] = d[k] ^ s[(s[i] + s[j]) & 255];
  }
  return sale;
}
function aes(llave, d, iv, relleno = true) {
  const [de, datos] = iv ? [iv, d] : [d.subarray(0, 16), d.subarray(16)];
  if (de.length < 16 || !datos.length) return Buffer.alloc(0);
  const c = createDecipheriv(`aes-${llave.length * 8}-cbc`, llave, de).setAutoPadding(false);
  const sale = Buffer.concat([c.update(datos.subarray(0, datos.length - (datos.length % 16))), c.final()]);
  const sobra = sale.at(-1);
  return relleno && sobra > 0 && sobra <= 16 ? sale.subarray(0, sale.length - sobra) : sale;
}
/** Con qué se abre: con la clave que se le dé, o sin ninguna. null: esa no es, o la pide. */
function cerradura(e, id, dicha) {
  const b = (x) => Buffer.from(x?.s ?? '', 'latin1');
  const [R, V, O, U] = [e.R ?? 2, e.V ?? 1, b(e.O), b(e.U)];
  const filtro = V >= 4 ? e.CF?.[String(e.StmF ?? '/StdCF').slice(1)] : null;
  const con = V >= 4 ? String(filtro?.CFM ?? '/None') : '/V2';
  if (e.Filter !== '/Standard') return null;
  if (V >= 5) {
    const p = Buffer.from(dicha.normalize('NFKC'), 'utf8').subarray(0, 127);
    const hash = (sal) => {
      let k = createHash('sha256').update(p).update(sal).digest();
      if (R < 6) return k;
      for (let n = 0, ultimo = 0; n < 64 || ultimo > n - 32; n++) {
        const c = createCipheriv('aes-128-cbc', k.subarray(0, 16), k.subarray(16, 32))
          .setAutoPadding(false)
          .update(Buffer.concat(Array(64).fill(Buffer.concat([p, k]))));
        ultimo = c.at(-1);
        const resto = c.subarray(0, 16).reduce((a, x) => a + x, 0) % 3;
        k = createHash(['sha256', 'sha384', 'sha512'][resto]).update(c).digest();
      }
      return k.subarray(0, 32);
    };
    if (!hash(U.subarray(32, 40)).equals(U.subarray(0, 32))) return null;
    const llave = aes(hash(U.subarray(40, 48)), b(e.UE).subarray(0, 32), Buffer.alloc(16), false);
    return (d) => aes(llave, d);
  }
  const largo =
    R === 2
      ? 5
      : Math.min(
          16,
          Math.max(
            5,
            (filtro?.Length > 40 ? filtro.Length / 8 : filtro?.Length) || (V === 4 ? 16 : (e.Length ?? 40) / 8),
          ),
        );
  const permisos = Buffer.alloc(4);
  permisos.writeInt32LE((e.P ?? 0) | 0);
  let llave = md5(
    Buffer.concat([Buffer.from(dicha, 'latin1'), RELLENO]).subarray(0, 32),
    O.subarray(0, 32),
    permisos,
    id,
    ...(R >= 4 && e.EncryptMetadata === false ? [Buffer.from('ffffffff', 'hex')] : []),
  );
  if (R >= 3) for (let k = 0; k < 50; k++) llave = md5(llave.subarray(0, largo));
  llave = llave.subarray(0, largo);
  let dice = R === 2 ? rc4(llave, RELLENO) : rc4(llave, md5(RELLENO, id));
  if (R >= 3)
    for (let k = 1; k < 20; k++)
      dice = rc4(
        llave.map((x) => x ^ k),
        dice,
      );
  if (!dice.subarray(0, 16).equals(U.subarray(0, 16))) return null;
  if (con === '/None') return (d) => d;
  return (d, num, gen) => {
    const suya = md5(
      llave,
      Buffer.from([num & 255, (num >> 8) & 255, (num >> 16) & 255, gen & 255, (gen >> 8) & 255]),
      ...(con === '/AESV2' ? [Buffer.from('sAlT')] : []),
    ).subarray(0, Math.min(16, largo + 5));
    return con === '/AESV2' ? aes(suya, d) : rc4(suya, d);
  };
}

// ---------- El documento ----------

/** Todo lo que hay en el archivo, por su número. No se confía en el índice que trae: muchos vienen dañados. */
function abrir(datos, dicha) {
  const s = datos.latin1Slice();
  const [orden, porNumero, cabos] = [[], new Map(), Object.create(null)];
  const busca = /obj|trailer(?=[\0\t\n\f\r ]*<<)/g;
  for (let m; (m = busca.exec(s));) {
    if (m[0] === 'obj') {
      m = /(\d{1,10})[\0\t\n\f\r ]+(\d{1,5})[\0\t\n\f\r ]*$/.exec(s.slice(Math.max(0, m.index - 30), m.index));
      if (!m) continue;
    }
    const l = new Lector(s, busca.lastIndex);
    const v = l.valor();
    busca.lastIndex = Math.max(busca.lastIndex, Math.min(l.i, s.length));
    if (!m[1]) {
      if (esDic(v)) Object.assign(cabos, v);
      continue;
    }
    const o = { num: Number(m[1]), gen: Number(m[2]), v };
    const entra = /[\0\t\n\f\r ]*stream(?:\r\n|\n|\r)?/y;
    entra.lastIndex = l.i;
    if (esDic(v) && entra.test(s)) {
      o.de = entra.lastIndex;
      const n = v.Length;
      o.a =
        typeof n === 'number' && /^[\0\t\n\f\r ]*endstream/.test(s.slice(o.de + n, o.de + n + 24))
          ? o.de + n
          : s.indexOf('endstream', o.de);
      if (o.a < 0) o.a = s.length;
      busca.lastIndex = o.a;
      if (v.Type === '/XRef')
        Object.assign(
          cabos,
          Object.fromEntries(['Root', 'Encrypt', 'ID'].filter((k) => v[k] !== undefined).map((k) => [k, v[k]])),
        );
    }
    orden.push(o);
    porNumero.set(o.num, o);
  }
  const objeto = (x) => (x instanceof Ref ? porNumero.get(x.n) : undefined);
  const de = (x, hondo = 0) => (x instanceof Ref ? (hondo < 20 ? de(porNumero.get(x.n)?.v, hondo + 1) : undefined) : x);
  const lista = (x) => {
    const v = de(x);
    return (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]).map((y) => de(y));
  };
  const plano = (d) =>
    Object.fromEntries(Object.entries(de(d) ?? {}).map(([k, v]) => [k, esDic(de(v)) ? plano(v) : de(v)]));

  let abre = (d) => d;
  let clave = false;
  if (cabos.Encrypt) {
    const e = plano(cabos.Encrypt);
    let llave = null;
    try {
      llave = cerradura(e, Buffer.from(lista(cabos.ID)[0]?.s ?? '', 'latin1'), dicha);
    } catch {
      /* una que no se conoce */
    }
    clave = !llave;
    abre = llave ?? abre;
    if (cabos.Encrypt instanceof Ref) porNumero.delete(cabos.Encrypt.n);
  }
  let inflado = 0;
  const contenido = (o) => {
    if (!o || o.de === undefined) return null;
    if (o.listo !== undefined) return o.listo;
    let d = datos.subarray(o.de, o.a);
    if (cabos.Encrypt && o.v.Type !== '/XRef') d = abre(d, o.num, o.gen);
    const parametros = lista(o.v.DecodeParms ?? o.v.DP);
    for (const [k, f] of lista(o.v.Filter ?? o.v.F).entries()) {
      const p = esDic(parametros[k]) ? plano(parametros[k]) : null;
      if (f === '/FlateDecode' || f === '/Fl') d = sinPredictor(inflar(d), p);
      else if (f === '/LZWDecode' || f === '/LZW') d = sinPredictor(deLzw(d, p?.EarlyChange ?? 1), p);
      else if (f === '/BrotliDecode') d = sinPredictor(zlib.brotliDecompressSync(d, { maxOutputLength: INFLADO }), p);
      else if (f === '/ASCII85Decode' || f === '/A85') d = de85(d);
      else if (f === '/ASCIIHexDecode' || f === '/AHx')
        d = Buffer.from(
          d
            .latin1Slice()
            .split('>')[0]
            .replace(/[^0-9a-f]/gi, ''),
          'hex',
        );
      else if (f !== '/Crypt') {
        d = null;
        break;
      } // una imagen
    }
    inflado += d?.length ?? 0;
    if (inflado > INFLADO * 2) d = null;
    return (o.listo = d);
  };
  // Los de adentro de otro: vienen comprimidos juntos. Se ponen en el orden del archivo, para que valga lo último
  if (!clave) {
    porNumero.clear();
    for (const o of orden) {
      if (o.v?.Type !== '/ObjStm') {
        porNumero.set(o.num, o);
        continue;
      }
      porNumero.set(o.num, o);
      const t = contenido(o)?.latin1Slice() ?? '';
      const cabeza = new Lector(t);
      const [n, primero] = [Math.min(de(o.v.N) ?? 0, 100_000), de(o.v.First) ?? 0];
      const van = Array.from({ length: n }, () => [cabeza.valor(), cabeza.valor()]);
      for (const [num, donde] of van)
        if (typeof num === 'number' && typeof donde === 'number')
          porNumero.set(num, { num, gen: 0, v: new Lector(t, primero + donde).valor(), adentro: true });
    }
    if (cabos.Encrypt instanceof Ref) porNumero.delete(cabos.Encrypt.n);
  }
  return {
    cabos,
    clave,
    porNumero,
    objeto,
    de,
    lista,
    contenido,
    fuentes: new Map(),
    abre: (o, x) =>
      cabos.Encrypt && !clave && !o?.adentro && o ? abre(Buffer.from(x, 'latin1'), o.num, o.gen).latin1Slice() : x,
  };
}

/** Las páginas, en su orden: [{ dic, recursos, contenidos, giro }]. */
function paginasDe(pdf) {
  const { cabos, de, lista, porNumero } = pdf;
  const [van, vistos] = [[], new Set()];
  const bajar = (x, recursos, giro, hondo) => {
    const n = de(x);
    if (!esDic(n) || vistos.has(n) || hondo > 40 || van.length >= PAGINAS) return;
    vistos.add(n);
    const [suyos, gira] = [de(n.Resources) ?? recursos, de(n.Rotate) ?? giro];
    if (n.Kids) {
      const k = de(n.Kids);
      if (Array.isArray(k)) for (const y of k) bajar(y, suyos, gira, hondo + 1);
    } else van.push({ dic: n, recursos: suyos, giro: gira });
  };
  bajar(de(cabos.Root)?.Pages, undefined, 0, 0);
  if (!van.length)
    for (const o of porNumero.values())
      if (o.v?.Type === '/Page' && van.length < PAGINAS)
        van.push({ dic: o.v, recursos: de(o.v.Resources) ?? de(de(o.v.Parent)?.Resources), giro: de(o.v.Rotate) }); // sin índice: en el orden en que estén
  return van.map((p) => ({
    ...p,
    contenidos: lista(p.dic.Contents).length
      ? Array.isArray(de(p.dic.Contents))
        ? de(p.dic.Contents)
        : [p.dic.Contents]
      : [],
  }));
}

// ---------- Las letras ----------

const WIN = new TextDecoder('windows-1252');
const DE_WIN = Array.from({ length: 256 }, (_, k) => (k < 32 ? '' : WIN.decode(Uint8Array.of(k))));
const DE_MAC = [
  ...'ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»… ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ',
];
const mac = (k) => (k < 128 ? DE_WIN[k] : (DE_MAC[k - 128] ?? ''));
const ACENTOS = {
  acute: '\u0301',
  grave: '\u0300',
  circumflex: '\u0302',
  dieresis: '\u0308',
  tilde: '\u0303',
  cedilla: '\u0327',
  ring: '\u030a',
  caron: '\u030c',
  ogonek: '\u0328',
  macron: '\u0304',
};
const SIGNOS = {
  space: ' ',
  exclam: '!',
  quotedbl: '"',
  numbersign: '#',
  dollar: '$',
  percent: '%',
  ampersand: '&',
  quotesingle: "'",
  quoteright: '’',
  quoteleft: '‘',
  parenleft: '(',
  parenright: ')',
  asterisk: '*',
  plus: '+',
  comma: ',',
  hyphen: '-',
  minus: '−',
  period: '.',
  slash: '/',
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  colon: ':',
  semicolon: ';',
  less: '<',
  equal: '=',
  greater: '>',
  question: '?',
  at: '@',
  bracketleft: '[',
  backslash: '\\',
  bracketright: ']',
  asciicircum: '^',
  underscore: '_',
  grave: '`',
  braceleft: '{',
  bar: '|',
  braceright: '}',
  asciitilde: '~',
  exclamdown: '¡',
  questiondown: '¿',
  cent: '¢',
  sterling: '£',
  yen: '¥',
  Euro: '€',
  euro: '€',
  section: '§',
  copyright: '©',
  registered: '®',
  trademark: '™',
  degree: '°',
  plusminus: '±',
  multiply: '×',
  divide: '÷',
  mu: 'µ',
  paragraph: '¶',
  periodcentered: '·',
  middot: '·',
  bullet: '•',
  ellipsis: '…',
  endash: '–',
  emdash: '—',
  quotedblleft: '“',
  quotedblright: '”',
  quotesinglbase: '‚',
  quotedblbase: '„',
  guillemotleft: '«',
  guillemotright: '»',
  guilsinglleft: '‹',
  guilsinglright: '›',
  ordfeminine: 'ª',
  ordmasculine: 'º',
  onehalf: '½',
  onequarter: '¼',
  threequarters: '¾',
  onesuperior: '¹',
  twosuperior: '²',
  threesuperior: '³',
  fi: 'fi',
  fl: 'fl',
  ff: 'ff',
  ffi: 'ffi',
  ffl: 'ffl',
  germandbls: 'ß',
  AE: 'Æ',
  ae: 'æ',
  OE: 'Œ',
  oe: 'œ',
  Oslash: 'Ø',
  oslash: 'ø',
  dotlessi: 'ı',
  Lslash: 'Ł',
  lslash: 'ł',
  Eth: 'Ð',
  eth: 'ð',
  Thorn: 'Þ',
  thorn: 'þ',
  nbspace: ' ',
  nonbreakingspace: ' ',
  softhyphen: '',
  sfthyphen: '',
  fraction: '⁄',
  florin: 'ƒ',
  currency: '¤',
  brokenbar: '¦',
  logicalnot: '¬',
  dagger: '†',
  daggerdbl: '‡',
  perthousand: '‰',
  acute: '´',
  dieresis: '¨',
  cedilla: '¸',
  circumflex: 'ˆ',
  tilde: '˜',
  macron: '¯',
  ring: '˚',
  checkbox: '☐',
  checkmark: '✓',
};
/** El nombre de una letra dentro de una fuente («ntilde», «uni00F1») y la letra que es. undefined si no se sabe. */
function letraDe(nombre) {
  const n = nombre.replace(/^\//, '').replace(/\..+$/, '');
  if (n.length === 1) return n;
  if (Object.hasOwn(SIGNOS, n)) return SIGNOS[n];
  const u = /^(?:uni([0-9A-F]{4})+|u([0-9A-F]{4,6}))$/.exec(n);
  if (u)
    return u[2]
      ? String.fromCodePoint(Math.min(Number.parseInt(u[2], 16), 0x10ffff))
      : n
          .slice(3)
          .match(/.{4}/g)
          .map((h) => String.fromCharCode(Number.parseInt(h, 16)))
          .join('');
  const a = /^([A-Za-z])(acute|grave|circumflex|dieresis|tilde|cedilla|ring|caron|ogonek|macron)$/.exec(n);
  return a ? `${a[1]}${ACENTOS[a[2]]}`.normalize('NFC') : undefined;
}

const numeroDe = (s) => {
  let n = 0;
  for (let k = 0; k < s.length; k++) n = n * 256 + s.charCodeAt(k);
  return n;
};
const deUtf16 = (s) => {
  if (s.length === 1) return s;
  const b = Buffer.from(s.length % 2 ? s.slice(0, -1) : s, 'latin1').swap16();
  return b.toString('utf16le');
};
/** Qué letra es cada código, según el mapa que trae la fuente. { mapa, largos }: la llave junta el código y cuántos bytes ocupa. */
function leerMapa(texto) {
  const [mapa, largos] = [new Map(), new Set()];
  const l = new Lector(texto);
  const pon = (largo, codigo, letra) => {
    if (mapa.size < 70_000) mapa.set(largo * 0x1000000 + codigo, letra);
  };
  let pila = [];
  for (let v; (v = l.valor()) !== undefined;) {
    if (!(v instanceof Orden)) {
      pila.push(v);
      continue;
    }
    const es = (x) => x instanceof Texto;
    if (v.op === 'endcodespacerange') for (const x of pila) if (es(x)) largos.add(x.s.length);
    if (v.op === 'endbfchar')
      for (let k = 0; k + 1 < pila.length; k += 2)
        if (es(pila[k]) && es(pila[k + 1])) pon(pila[k].s.length, numeroDe(pila[k].s), deUtf16(pila[k + 1].s));
    if (v.op === 'endbfrange') {
      for (let k = 0; k + 2 < pila.length; k += 3) {
        const [a, b, c] = pila.slice(k, k + 3);
        if (!es(a) || !es(b)) continue;
        const [desde, hasta] = [numeroDe(a.s), Math.min(numeroDe(b.s), numeroDe(a.s) + 65_535)];
        const letra = es(c) ? deUtf16(c.s) : '';
        for (let n = desde; n <= hasta; n++) {
          if (Array.isArray(c)) {
            if (es(c[n - desde])) pon(a.s.length, n, deUtf16(c[n - desde].s));
          } else if (letra)
            pon(
              a.s.length,
              n,
              letra.slice(0, -1) + String.fromCharCode(letra.charCodeAt(letra.length - 1) + n - desde),
            );
        }
      }
    }
    pila = [];
  }
  return { mapa, largos };
}

/** Lo que mide una letra si la fuente no lo dice (las catorce de siempre), en milésimas. */
const aOjo = (t, fija) =>
  fija ? 600 : /[ .,:;'|!ijlItf]/.test(t) ? 278 : /[A-ZÁÉÍÓÚÑ]/.test(t) ? 680 : /[mwMW]/.test(t) ? 850 : 540;

/** Una fuente: parte(texto) da { t, ancho, espacio } por cada letra. `t` es null si no hay cómo saber cuál es. */
function fuenteDe(pdf, dic) {
  const { de, lista, objeto, contenido } = pdf;
  const f = de(dic) ?? {};
  const crudo = contenido(objeto(f.ToUnicode));
  const { mapa, largos } = crudo ? leerMapa(crudo.latin1Slice()) : { mapa: new Map(), largos: new Set() };
  if (f.Subtype === '/Type0') {
    const hija = lista(f.DescendantFonts)[0] ?? {};
    const anchos = new Map();
    const w = lista(hija.W);
    for (let k = 0; k < w.length;) {
      const [a, b] = [w[k], w[k + 1]];
      if (Array.isArray(b)) {
        b.forEach((x, n) => anchos.set(a + n, de(x)));
        k += 2;
      } else {
        for (let n = Math.max(0, a); n <= Math.min(b, 65_535); n++) anchos.set(n, w[k + 2]);
        k += 3;
      }
    }
    const porDefecto = de(hija.DW) ?? 1000;
    const largo = largos.size === 1 && !/^\/Identity|^\/Uni/.test(String(de(f.Encoding))) ? [...largos][0] : 2;
    return (s) => {
      const l = [];
      for (let k = 0; k + largo <= s.length; k += largo) {
        const c = numeroDe(s.slice(k, k + largo));
        l.push({
          t: mapa.get(largo * 0x1000000 + c) ?? null,
          ancho: (anchos.get(c) ?? porDefecto) / 1000,
          espacio: false,
        });
      }
      return l;
    };
  }
  const cod = de(f.Encoding);
  const base = String(esDic(cod) ? (de(cod.BaseEncoding) ?? '') : (cod ?? ''));
  const letras = Array.from({ length: 256 }, (_, k) => (base === '/MacRomanEncoding' ? mac(k) : DE_WIN[k]));
  const simbolos = /Symbol|Dingbats/i.test(String(de(f.BaseFont)));
  if (simbolos && !mapa.size) letras.fill(null, 33);
  if (esDic(cod)) {
    let k = 0;
    for (const x of lista(cod.Differences)) {
      if (typeof x === 'number') k = x;
      else if (typeof x === 'string') letras[k++ & 255] = letraDe(x) ?? null;
    }
  }
  const [primero, anchos] = [de(f.FirstChar) ?? 0, lista(f.Widths)];
  const escala = f.Subtype === '/Type3' ? Math.abs(lista(f.FontMatrix)[0] ?? 0.001) : 0.001;
  const fija = /Courier|Mono/i.test(String(de(f.BaseFont)));
  const falta = de(de(f.FontDescriptor)?.MissingWidth);
  return (s) =>
    Array.from(s, (_, k) => {
      const c = s.charCodeAt(k);
      const t = mapa.get(0x1000000 + c) ?? letras[c];
      const a = anchos[c - primero];
      return {
        t,
        ancho: typeof a === 'number' ? a * escala : (falta ?? aOjo(t ?? 'x', fija)) / 1000,
        espacio: c === 32,
      };
    });
}

// ---------- La hoja ----------

const por = (a, b) => [
  a[0] * b[0] + a[1] * b[2],
  a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2],
  a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4],
  a[4] * b[1] + a[5] * b[3] + b[5],
];
const IGUAL = [1, 0, 0, 1, 0, 0];
const GIROS = [IGUAL, [0, -1, 1, 0, 0, 0], [-1, 0, 0, -1, 0, 0], [0, 1, -1, 0, 0, 0]]; // 0, 90, 180 y 270 grados a la derecha
const seis = (l) => (l.length === 6 && l.every((x) => typeof x === 'number') ? l : IGUAL);

/** El texto de un campo o de una nota, que no va con fuente. */
const deCampo = (s) =>
  s.startsWith('\xfe\xff')
    ? deUtf16(s.slice(2))
    : s.startsWith('\xef\xbb\xbf')
      ? Buffer.from(s.slice(3), 'latin1').toString('utf8')
      : WIN.decode(Buffer.from(s, 'latin1'));

/** Los pedazos de texto de una página, cada uno en su sitio: { x, fin, y, alto, t, acostado }. Aparte, los comentarios que le dejaron. */
function pedazosDe(pdf, hoja, hasta, giro) {
  const { de, lista, objeto, contenido, fuentes } = pdf;
  const [van, comentarios, hacia] = [[], [], [0, 0, 0, 0]]; // hacia: cuántas letras van derechas, subiendo, de cabeza y bajando
  const laFuente = (x) => {
    const llave = x instanceof Ref ? x.n : x;
    if (!fuentes.has(llave)) {
      let f = null;
      try {
        f = fuenteDe(pdf, x);
      } catch {
        /* una fuente dañada no tumba la página */
      }
      if (f) Object.assign(f, { vistas: '', letras: 0, sinSaber: 0 });
      fuentes.set(llave, f);
    }
    return fuentes.get(llave);
  };
  const dibujar = (texto, rec, inicial, hondo) => {
    const l = new Lector(texto);
    let e = { m: inicial, fuente: null, tam: 1, tc: 0, tw: 0, th: 1, tl: 0, ts: 0 };
    const pila = [];
    let [tm, linea, o, va, vueltas] = [IGUAL, IGUAL, [], null, 0];
    const cortar = () => {
      if (va?.t.trim()) van.push(va);
      va = null;
    };
    const poner = (s) => {
      if (!e.fuente) return;
      for (const { t, ancho, espacio } of e.fuente(s)) {
        const en = por(tm, e.m);
        const m = por([e.tam * e.th, 0, 0, e.tam, 0, e.ts], en);
        const [alto, acostado] = [Math.hypot(m[2], m[3]) || 1, Math.abs(m[1]) > Math.abs(m[0]) * 0.2 || m[0] < 0];
        const [x, y, fin] = [m[4], m[5], m[4] + ancho * e.tam * e.th * en[0]];
        const letra = t ?? '';
        if (letra.trim() || t === null) {
          e.fuente.letras++;
          hacia[Math.abs(m[1]) > Math.abs(m[0]) ? (m[1] > 0 ? 1 : 3) : m[0] < 0 ? 2 : 0]++;
        }
        if (t === null) e.fuente.sinSaber++;
        else if (e.fuente.vistas.length < 4000) e.fuente.vistas += letra;
        // La negrilla de mentiras: la misma letra otra vez en el mismo sitio. Si no, sigue el mismo pedazo si queda pegada a la anterior
        if (va && letra && va.ultima === letra && Math.hypot(x - va.ux, y - va.uy) < alto * 0.12) {
          tm = por([1, 0, 0, 1, (ancho * e.tam + e.tc + (espacio ? e.tw : 0)) * e.th, 0], tm);
          continue;
        }
        if (
          va &&
          !acostado &&
          !va.acostado &&
          Math.abs(va.y - y) < alto * 0.2 &&
          x - va.fin < alto * 0.18 &&
          x - va.fin > -alto * 0.5
        ) {
          va.t += letra;
          va.fin = Math.max(va.fin, fin);
        } else if (acostado && va?.acostado && Math.hypot(x - va.ux, y - va.uy) < alto * 1.3) va.t += letra;
        else {
          cortar();
          va = { x, fin, y, alto, t: letra, acostado };
        }
        [va.ux, va.uy, va.ultima] = [x, y, letra];
        tm = por([1, 0, 0, 1, (ancho * e.tam + e.tc + (espacio ? e.tw : 0)) * e.th, 0], tm);
      }
    };
    const renglon = (x, y) => {
      linea = por([1, 0, 0, 1, x, y], linea);
      tm = linea;
    };
    for (let v; (v = l.valor()) !== undefined;) {
      if (!(v instanceof Orden)) {
        if (o.length < 200) o.push(v);
        continue;
      }
      if (++vueltas % 4096 === 0 && Date.now() > hasta) break;
      const [a, b, c] = o;
      switch (v.op) {
        case 'q':
          if (pila.length < 500) pila.push({ ...e });
          break;
        case 'Q':
          if (pila.length) e = pila.pop();
          break;
        case 'cm':
          e.m = por(seis(o), e.m);
          break;
        case 'BT':
          tm = IGUAL;
          linea = IGUAL;
          break;
        case 'ET':
          cortar();
          break;
        case 'Tf': {
          const suya = de(rec?.Font)?.[String(a).slice(1)];
          e.fuente = (suya && laFuente(suya)) || laFuente(CORRIENTE);
          e.tam = typeof b === 'number' ? b : 1;
          break;
        }
        case 'Tc':
          e.tc = a || 0;
          break;
        case 'Tw':
          e.tw = a || 0;
          break;
        case 'Tz':
          e.th = (a || 100) / 100;
          break;
        case 'TL':
          e.tl = a || 0;
          break;
        case 'Ts':
          e.ts = a || 0;
          break;
        case 'Td':
          renglon(a || 0, b || 0);
          break;
        case 'TD':
          e.tl = -(b || 0);
          renglon(a || 0, b || 0);
          break;
        case 'Tm':
          linea = seis(o);
          tm = linea;
          break;
        case 'T*':
          renglon(0, -e.tl);
          break;
        case 'Tj':
          if (a instanceof Texto) poner(a.s);
          break;
        case "'":
          renglon(0, -e.tl);
          if (a instanceof Texto) poner(a.s);
          break;
        case '"':
          e.tw = a || 0;
          e.tc = b || 0;
          renglon(0, -e.tl);
          if (c instanceof Texto) poner(c.s);
          break;
        case 'TJ':
          for (const x of Array.isArray(a) ? a : []) {
            if (x instanceof Texto) poner(x.s);
            else if (typeof x === 'number') tm = por([1, 0, 0, 1, (-x / 1000) * e.tam * e.th, 0], tm);
          }
          break;
        case 'Do': {
          cortar();
          const x = objeto(de(rec?.XObject)?.[String(a).slice(1)]);
          if (x?.v?.Subtype === '/Form') forma(x, e.m, rec, hondo + 1);
          break;
        }
        case 'ID': {
          // una imagen metida ahí mismo: se salta
          const fin = /[\0\t\n\f\r ]EI(?=[\0\t\n\f\r ]|$)/g;
          fin.lastIndex = l.i;
          l.i = fin.test(texto) ? fin.lastIndex : texto.length;
          break;
        }
        default:
      }
      o = [];
    }
    cortar();
  };
  const forma = (x, m, rec, hondo) => {
    const suyo = hondo < 9 && Date.now() < hasta && contenido(x);
    if (suyo) dibujar(suyo.latin1Slice(), de(x.v.Resources) ?? rec, por(seis(lista(x.v.Matrix)), m), hondo);
  };

  dibujar(hoja.contenidos.map((c) => contenido(objeto(c))?.latin1Slice() ?? '').join('\n'), hoja.recursos, giro, 0);

  // Lo que se le puso encima: lo que llenó en un formulario, un texto, un sello, un comentario
  const encima = de(hoja.dic.Annots);
  for (const x of (Array.isArray(encima) ? encima : []).slice(0, 3000)) {
    const a = de(x);
    if (!esDic(a) || (de(a.F) ?? 0) & 2 || ['/Popup', '/Link'].includes(a.Subtype) || Date.now() > hasta) continue;
    const sube = (k) => {
      let [n, o] = [a, objeto(x)];
      for (let h = 0; h < 10 && n; h++) {
        if (n[k] !== undefined) return [de(n[k]), n[k] instanceof Ref ? objeto(n[k]) : o];
        o = objeto(n.Parent);
        n = de(n.Parent);
      }
      return [];
    };
    const rect = lista(a.Rect);
    const enSuSitio = rect.length === 4 && rect.every((n) => typeof n === 'number');
    const [x0, y0, x1, y1] = enSuSitio
      ? [Math.min(rect[0], rect[2]), Math.min(rect[1], rect[3]), Math.max(rect[0], rect[2]), Math.max(rect[1], rect[3])]
      : [0, 0, 0, 0];
    const escribir = (t) => {
      const alto = Math.min(12, y1 - y0 || 10);
      t.split(/\r\n?|\n/).forEach((r, k, l) => {
        const [px, py] = por(
          [1, 0, 0, 1, x0, l.length > 1 ? y1 - alto * 1.2 * (k + 1) : (y0 + y1) / 2 - alto * 0.3],
          giro,
        ).slice(4);
        if (r.trim()) van.push({ x: px, fin: px + r.length * alto * 0.45, y: py, alto, t: r, acostado: false });
      });
    };
    const casilla = a.Subtype === '/Widget';
    const [tipo] = casilla ? sube('FT') : [];
    if (tipo === '/Btn') {
      if (enSuSitio && a.AS && de(a.AS) !== '/Off') escribir('X');
      continue;
    }
    if (casilla && (sube('Ff')[0] ?? 0) & 8192) continue; // una contraseña
    const antes = van.length;
    let ap = de(a.AP)?.N;
    if (!objeto(ap)?.v?.BBox && esDic(de(ap))) ap = de(ap)[String(de(a.AS) ?? '').slice(1)];
    const visto = objeto(ap);
    if (enSuSitio && visto?.de !== undefined) {
      // se ve como quedó dibujado, puesto en su sitio
      const [m, caja] = [seis(lista(visto.v.Matrix)), lista(visto.v.BBox)];
      const puntas = [
        [0, 1],
        [2, 1],
        [0, 3],
        [2, 3],
      ].map(([i, j]) => por([1, 0, 0, 1, caja[i] || 0, caja[j] || 0], m).slice(4));
      const [xs, ys] = [puntas.map((p) => p[0]), puntas.map((p) => p[1])];
      const [ax, ay] = [Math.min(...xs), Math.min(...ys)];
      const [ex, ey] = [(x1 - x0) / (Math.max(...xs) - ax || 1), (y1 - y0) / (Math.max(...ys) - ay || 1)];
      forma(visto, por([ex, 0, 0, ey, x0 - ax * ex, y0 - ay * ey], giro), undefined, 1);
    }
    const dice = (v, o) =>
      [v]
        .flat()
        .map((y) => de(y))
        .filter((y) => y instanceof Texto)
        .map((y) => deCampo(pdf.abre(o, y.s)))
        .join(', ')
        .trim();
    if (casilla) {
      if (van.length === antes && enSuSitio) escribir(dice(...sube('V')));
      continue;
    }
    const nota = dice(a.Contents, a.Contents instanceof Ref ? objeto(a.Contents) : objeto(x));
    if (!nota) continue;
    if (a.Subtype !== '/FreeText')
      comentarios.push(`[${[dice(a.T, objeto(x)), nota.replace(/\s*[\r\n]+\s*/g, ' / ')].filter(Boolean).join(': ')}]`);
    else if (van.length === antes && enSuSitio) escribir(nota);
  }
  return { van, comentarios, hacia };
}
const CORRIENTE = Object.assign(Object.create(null), { Subtype: '/Type1', BaseFont: '/Helvetica' }); // la que se usa si la suya no aparece

/** Los pedazos que van a la misma altura, de arriba a abajo: [{ y, alto, p }]. */
function porAltura(pedazos) {
  const renglones = [];
  for (const p of [...pedazos].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const r = renglones.at(-1);
    if (r && Math.abs(r.y - p.y) <= Math.min(r.alto, p.alto) * 0.45) r.p.push(p);
    else renglones.push({ y: p.y, alto: p.alto, p: [p] });
  }
  for (const r of renglones) r.p.sort((a, b) => a.x - b.x);
  return renglones;
}

/**
 * Dos columnas de texto corrido se leen primero una y después la otra: [[pedazos]], en su orden. Una tabla también tiene columnas y
 * no se parte: ahí lo que va junto es la fila. Se distinguen porque en el texto corrido casi todo renglón es largo y son letras.
 */
function enColumnas(pedazos, hondo = 0) {
  if (hondo > 3 || pedazos.length < 12) return [pedazos];
  const renglones = porAltura(pedazos);
  // Lo que va seguido en cada renglón, sin un hueco de columna
  const tramos = renglones.map((r) =>
    r.p.reduce((l, p) => {
      const u = l.at(-1);
      if (u && p.x - u.fin <= p.alto * 1.4) {
        u.fin = Math.max(u.fin, p.fin);
        u.t += p.t;
      } else l.push({ x: p.x, fin: p.fin, t: p.t, alto: p.alto });
      return l;
    }, []),
  );
  const largo = (l) => l.map((x) => x.t.replace(/[^\p{L}]/gu, '').length).sort((a, b) => a - b)[l.length >> 1] ?? 0;
  const empiezan = new Map();
  for (const x of tramos.flat())
    if (x.t.length > 20) {
      const k = Math.round(x.x / 6);
      empiezan.set(k, (empiezan.get(k) ?? 0) + 1);
    }
  for (const [k] of [...empiezan]
    .filter(([, n]) => n >= 5)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)) {
    const corte = k * 6 - 5;
    let mejor = null;
    for (let i = 0, desde = 0; i <= tramos.length; i++) {
      if (i < tramos.length && !tramos[i].some((x) => x.x < corte && x.fin > corte)) continue;
      const [izq, der] = [[], []];
      for (const x of tramos.slice(desde, i).flat()) (x.x < corte ? izq : der).push(x);
      if (
        Math.min(izq.length, der.length) >= 5 &&
        Math.min(largo(izq), largo(der)) >= 22 &&
        izq.length + der.length <= (i - desde) * 2.1 &&
        i - desde > (mejor ? mejor[1] - mejor[0] : 0)
      )
        mejor = [desde, i];
      desde = i + 1;
    }
    if (!mejor) continue;
    const de = (a, b) => renglones.slice(a, b).flatMap((r) => r.p);
    const banda = de(...mejor);
    return [de(0, mejor[0]), banda.filter((p) => p.x < corte), banda.filter((p) => p.x >= corte), de(mejor[1])]
      .filter((l) => l.length)
      .flatMap((l) => enColumnas(l, hondo + 1));
  }
  return [pedazos];
}

/** De los pedazos, los renglones como se ven. */
function enRenglones(pedazos) {
  const renglones = porAltura(pedazos);
  const saltos = renglones
    .slice(1)
    .map((r, k) => renglones[k].y - r.y)
    .sort((a, b) => a - b);
  const deSiempre = saltos[saltos.length >> 1] ?? 0; // en una tabla con aire, no se deja un renglón en blanco entre fila y fila
  const sale = [];
  for (const [k, r] of renglones.entries()) {
    let t = '';
    let antes = null;
    for (const p of r.p) {
      if (antes && p.t === antes.t && Math.abs(p.x - antes.x) < p.alto * 0.3) continue; // la negrilla de mentiras: el mismo texto dos veces
      const hueco = antes ? p.x - antes.fin : 0;
      t += antes
        ? hueco > p.alto * 1.4
          ? '   '
          : hueco > p.alto * 0.12 && !/\s$/.test(t) && !/^\s/.test(p.t)
            ? ' '
            : ''
        : '';
      t += p.t;
      antes = p;
    }
    const arriba = renglones[k - 1];
    if (arriba && arriba.y - r.y > Math.max(Math.max(arriba.alto, r.alto) * 1.9, deSiempre * 1.35)) sale.push('');
    sale.push(t.trimEnd());
  }
  return sale;
}

/** Las ligaduras y los espacios raros, como se escriben. */
const comoSeEscribe = (t) =>
  t
    .replace(/[\ufb00-\ufb06]/g, (c) => c.normalize('NFKC'))
    .replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, ' ')
    .replace(/[\u00ad\u200b-\u200d\ufeff\u0000-\u0008\u000b-\u001f]/g, '');

/** ¿Son palabras de algún idioma? Hay fuentes que dicen una letra por otra: «Factura» sale «Idfwxud» o «G;=NOL;». */
function pareceTexto(t) {
  if ((t.match(/[\u0590-\u08ff]/g) ?? []).length > t.length * 0.2) return false; // los que se escriben al revés saldrían volteados
  const l = [
    ...new Set(
      t
        .normalize('NFD')
        .toLowerCase()
        .match(/[a-z\u0300-\u036f]{3,}/g) ?? [],
    ),
  ]
    .join('')
    .replace(/[^a-z]/g, '');
  if (l.length < 100) return true; // muy poco para saber
  if (l.replace(/[^eaoinsrt]/g, '').length < l.length * 0.45) return false; // en español, inglés, portugués, francés o alemán van de 60 a 68 de cada 100
  return (t.match(/\p{L}[;=?><@#\\^~|]\p{L}/gu) ?? []).length < (t.match(/\p{L}{2,}/gu) ?? []).length * 0.25;
}

/**
 * El texto de un PDF: { paginas: [texto], total, clave, foto, otro }. `total`: cuántas tiene. `clave`: la pide para abrirse, o la dicha no es.
 * `foto`: no trae letras, o no hay cómo saber cuáles son. `otro`: se llama .pdf, pero por dentro no es un PDF. Nunca lanza por un archivo dañado: devuelve lo que alcance a leer.
 */
export function leerPdf(datos, dicha = '') {
  const nada = { paginas: [], total: 0, clave: false, foto: false };
  if (!datos.subarray(0, 1024).latin1Slice().includes('%PDF-')) return { ...nada, otro: true };
  const hasta = Date.now() + TIEMPO;
  let pdf;
  try {
    pdf = abrir(datos, dicha);
  } catch {
    return { ...nada, foto: true };
  }
  if (pdf.clave) return { ...nada, clave: true };
  const hojas = paginasDe(pdf);
  const paginas = [];
  for (const h of hojas) {
    if (Date.now() > hasta) break;
    let r = { van: [], comentarios: [], hacia: [0] };
    const giro = ((Math.round((Number(h.giro) || 0) / 90) % 4) + 4) % 4;
    try {
      r = pedazosDe(pdf, h, hasta, GIROS[giro]);
      const mayor = r.hacia.indexOf(Math.max(...r.hacia));
      if (mayor && r.hacia[mayor] > r.hacia[0] * 2) r = pedazosDe(pdf, h, hasta, GIROS[(giro + mayor) % 4]); // una tabla acostada en una hoja parada
    } catch {
      /* esa página no se pudo: siguen las demás */
    }
    const [derechos, acostados] = [
      r.van.filter((p) => !p.acostado),
      r.van
        .filter((p) => p.acostado)
        .map((p) => p.t.trim())
        .filter((t) => t.length > 2),
    ];
    const texto = enColumnas(derechos)
      .map((l) => enRenglones(l).join('\n'))
      .join('\n\n');
    paginas.push(
      comoSeEscribe([texto, ...acostados, ...r.comentarios].join('\n'))
        .replace(/\n{3,}/g, '\n\n')
        .trim(),
    );
  }
  let [letras, sinSaber] = [0, 0];
  for (const f of pdf.fuentes.values())
    if (f) {
      letras += f.letras;
      sinSaber += pareceTexto(f.vistas) ? f.sinSaber : f.letras;
    }
  const foto = !paginas.some((p) => /[\p{L}\d]{2}/u.test(p)) || sinSaber > letras * 0.15;
  return { paginas: foto ? [] : paginas, total: hojas.length, clave: false, foto };
}
