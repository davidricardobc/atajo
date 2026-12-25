// Las notas de voz: se cambian de caja, se cortan donde nadie habla, se oyen y quedan escritas al lado. El programa que oye es de mentiras.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { borrarKit, carpetaTemporal, correr, crearKit } from './ayuda.mjs';
import { bajar, cuandoFue, porQueNo } from '../lib/oir.mjs';
import { aWav, duracionDe, enWebm, pedazos, reloj, sinSonido } from '../lib/sonido.mjs';

// Un segundo y dos décimas de un pito, como lo guarda WhatsApp: Opus en una caja Ogg
const NOTA = Buffer.from(
  'T2dnUwACAAAAAAAAAAAAAAAAAAAAAAIotXIBE09wdXNIZWFkAQE4AYC7AAAAAABPZ2dTAAAAAAAAAAAAAAAAAAABAAAASZW+VAEuT3B1c1RhZ3MGAAAAZmZtcGVnAQAAABQAAABlbmNvZGVyPUxhdmMgbGlib3B1c09nZ1MAAEC/AAAAAAAAAAAAAAIAAACoN6LNETElOyslKzYkJzQmJjkrJywuGOC4pLwQ573FzHzzzQ9wHubADOvCKgFEE/MNv8X6+LNxLxqKx9rgpxEW7AkqGjza5Rjm/FE5hfMCcEWIziY89fjovNUqGPf13URTKIXCNPSE5p9fmNAY5lyVhkS0bBgGeSiGAbxsrqM66Samz75hen4oq6D1a6UddFDsq3JA2S4vb7eiNsZl2lOiroIYVlkDwBjnX0PZQlZuywlV6tnXpSNoq3qRrbQe4BOdXj00be+FcXWtNCu/K7OU+j0Yxz8iW77NKguhHdAVJSBVaUOpZl3xuhSKzVw1siJTcb36H8GwGCvW+Mbv1SXGqz6K8XHQpVMCuuOSVr/wEzLfMeezORwtCne/ap8CTykxQBjnKVkTj5uiChGG6xJOTLiQq1tqhtYjcuDHtdPBVP7df8tX2vMixRqUopk68Dam3+nr39eigBjHo4uw9LULlmt8V9z5FjYNV2mxMe4MLHSKqa3WF8zs2MfnZhgMsxtdd26pgZNpLsfyFlO23RoItNETGjZCuVcqiP4jURDTVpHeYBjmzwY13tLxHx6Okc+PahTH3sJ2AMZKcFnV+YBIJ1uzBgXyTpGhbQ+S6HoyL1Id/upH3PsY56msQbSR3iRjGmqLQLaX+NbPvJj3OkdBqSCGKVv/0aoY5KnGCBgNx76X6mzmRu9XFmp94QmCnwNJ+PJGSAUiBSLJ8IX+sYmdAE+AGGv9JFH/Q0XZXG0tjRRhFPUu9r/qdIEV7K3oqF0eFcMZq0dEwCAukFJkz3onWZtBWI763IC2v20EGOdzK90lOUPCysMxlhzdt48ed2XQNNlGvHLFIWVtslZkBC1UXzSLYNhx0BiHSqekHjYjo2VpHzboV3sUW44xiJl2h6fW6aC003e8CnW5w/Zh0xgr1vjG8Gju+rpG0hBFjjFtBrwYgF11HHpyyc84dCGMtyiCr+B7BqSm0XY3GOcpWROPm6IKEaRLCKN244DEDfDqI5y1msJ5/lQrpIeG8Sekmn3j6kK76z2hlk9nZ1MABDjiAAAAAAAAAAAAAAMAAACL0QTsBCgoMCEYx6OLrwnLs92nil66X6sbI5JJSJz2h6WAefS3iLb2etlgN5T9cU+EGAyf4h3yzYjdSg3z5iei59WUlJffVOEYjTaJuHZlPEuw7dg91MNOXBjmzwY13tLxHx1tEedS6w2AdESom0b3E3m2f2hodWxJD8k/XxIdxMGzz2/y6wVCShgBjCNgdKTujc6q1mVURk5PxQGNBvYZ8JoA2TO1fSD2SA==',
  'base64',
);

/** Un WAV con estos tramos: [segundos, qué tan duro]. */
function wav(tramos, { cada = 16000, canales = 1 } = {}) {
  const m = tramos
    .flatMap(([seg, duro]) =>
      Array.from({ length: Math.round(seg * cada) }, (_, i) =>
        Math.round(duro * Math.sin((i * 2 * Math.PI * 220) / cada)),
      ),
    )
    .flatMap((x) => Array(canales).fill(x));
  const [b, datos] = [Buffer.alloc(44), Buffer.from(new Int16Array(m).buffer)];
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + datos.length, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(canales, 22);
  b.writeUInt32LE(cada, 24);
  b.writeUInt32LE(cada * 2 * canales, 28);
  b.writeUInt16LE(2 * canales, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(datos.length, 40);
  return Buffer.concat([b, datos]);
}
/** Una carpeta donde parece que ya aprendió a oír, y un programa que dice lo que oye: cuánto dura cada pedazo. */
function oido(dice = '(n, i) => `Pedazo ${i + 1}.`') {
  const casa = carpetaTemporal();
  fs.mkdirSync(path.join(casa, 'programa'));
  for (const x of [`programa/parakeet-cli${process.platform === 'win32' ? '.exe' : ''}`, 'voz.bin'])
    fs.writeFileSync(path.join(casa, x), 'x');
  const falso = path.join(casa, 'falso.mjs');
  fs.writeFileSync(
    falso,
    `import fs from 'node:fs';\nconst van = process.argv.slice(2).filter((x) => /^\\d{4}\\.wav$/.test(x));\nconst dice = ${dice};\nif (!fs.existsSync(process.argv[process.argv.indexOf('-m') + 1])) process.exit(7);\nvan.forEach((n, i) => { if (!fs.existsSync(n)) process.exit(8); console.log(dice(n, i)); });\n`,
  );
  return { casa, entorno: { ATAJO_OIDO: casa, ATAJO_OIDO_PRUEBA: falso } };
}
const enBandeja = (raiz, nombre, datos) => {
  const r = path.join(raiz, 'bandeja', nombre);
  fs.mkdirSync(path.dirname(r), { recursive: true });
  fs.writeFileSync(r, datos);
  return r;
};

test('una nota de WhatsApp: cuánto dura, y la misma en otra caja', (t) => {
  const casa = carpetaTemporal();
  t.after(() => borrarKit(casa));
  const nota = path.join(casa, 'PTT-20261223-WA0004.opus');
  fs.writeFileSync(nota, NOTA);
  assert.ok(Math.abs(duracionDe(nota) - 1.2) < 0.1, String(duracionDe(nota)));
  const caja = enWebm(NOTA);
  assert.equal(caja.readUInt32BE(0), 0x1a45dfa3);
  assert.ok(caja.includes('A_OPUS') && caja.includes('OpusHead'));
  assert.ok(caja.length > NOTA.length * 0.7 && caja.length < NOTA.length * 2);
  assert.equal(enWebm(Buffer.from('OggS')), null);
  assert.equal(enWebm(Buffer.from('ID3 una canción')), null);
  assert.deepEqual([reloj(0.3), reloj(59.7), reloj(95), reloj(3725)], ['0:01', '1:00', '1:35', '1:02:05']);
  for (let i = 0; i < NOTA.length; i += 7) {
    const b = Buffer.from(NOTA);
    b[i] ^= 0xff;
    enWebm(b);
    fs.writeFileSync(nota, b.subarray(0, NOTA.length - i));
    assert.ok(duracionDe(nota) >= 0);
  } // dañada o a medias: no se cae
});

test(
  'Windows la abre de verdad, con lo que ya trae',
  { skip: process.platform !== 'win32' || (sinSonido() && 'este Windows viene sin la pieza que abre sonidos') },
  (t) => {
    const casa = carpetaTemporal();
    t.after(() => borrarKit(casa));
    const nota = path.join(casa, 'PTT-1.opus');
    fs.writeFileSync(nota, NOTA);
    const { l, dura } = pedazos(aWav(nota, casa));
    assert.ok(dura > 1 && dura < 1.5, String(dura));
    assert.equal(l.length, 1);
  },
);

test('una larga se corta donde nadie habla, y lo que va en silencio no se oye', (t) => {
  const casa = carpetaTemporal();
  t.after(() => borrarKit(casa));
  const larga = path.join(casa, 'larga.wav');
  fs.writeFileSync(
    larga,
    wav([
      [18, 9000],
      [0.4, 0],
      [20, 9000],
      [0.4, 0],
      [9, 9000],
      [30, 0],
    ]),
  );
  const { l, dura } = pedazos(aWav(larga, casa));
  assert.ok(Math.abs(dura - 77.8) < 0.1);
  assert.deepEqual(
    l.map((x) => Math.round(x.desde)),
    [0, 18, 39],
  );
  for (const x of l) assert.ok((x.wav.length - 44) / 32000 <= 26.05);
  const estereo = path.join(casa, 'estereo.wav');
  fs.writeFileSync(estereo, wav([[2, 9000]], { cada: 44100, canales: 2 }));
  assert.ok(Math.abs(pedazos(aWav(estereo, casa)).dura - 2) < 0.02);
});

test('leer una nota deja escrito al lado lo que dice, y al abrir Claude ya lo sabe', (t) => {
  const [raiz, { casa, entorno }] = [
    crearKit(),
    oido('() => "Hola, el viernes a las 3 de la tarde paso por las mesas y le llevo 250.000."'),
  ];
  t.after(() => {
    borrarKit(raiz);
    borrarKit(casa);
  });
  enBandeja(raiz, 'PTT-20261223-WA0007.wav', wav([[3, 9000]]));
  const r = correr('bandeja.mjs', { raiz, argumentos: ['leer', 'WA0007'], entorno });
  assert.equal(r.codigo, 0, r.error);
  assert.match(r.salida, /250\.000/);
  assert.match(r.salida, /nota de voz de 3 segundos.*puede fallar/s);
  const escrita = path.join(raiz, 'bandeja', 'PTT-20261223-WA0007 (lo que dice).txt');
  assert.match(fs.readFileSync(escrita, 'utf8'), /el viernes a las 3/);
  assert.equal(fs.statSync(escrita).mtime.getDate(), 23, '«el viernes» es el de la semana de la nota');
  assert.deepEqual(
    fs.readdirSync(casa).filter((x) => /^oyendo-/.test(x)),
    [],
  );
  fs.writeFileSync(entorno.ATAJO_OIDO_PRUEBA, 'process.exit(1)'); // la segunda vez ya no la oye: la lee
  assert.match(
    correr('bandeja.mjs', { raiz, argumentos: ['leer', 'PTT-20261223-WA0007.wav'], entorno }).salida,
    /250\.000/,
  );
  const abre = correr('sesion-inicio.mjs', { raiz, argumentos: ['--archivos'], entrada: {}, entorno }).salida;
  assert.match(abre, /250\.000/);
  assert.doesNotMatch(abre, /WA0007\.wav/);
});

test('la nota y lo que dice se guardan juntas, y juntas vuelven', (t) => {
  const [raiz, { casa, entorno }] = [crearKit(), oido()];
  t.after(() => {
    borrarKit(raiz);
    borrarKit(casa);
  });
  enBandeja(raiz, 'nota.wav', wav([[2, 9000]]));
  correr('bandeja.mjs', { raiz, argumentos: ['leer', 'nota.wav'], entorno });
  assert.equal(
    correr('bandeja.mjs', {
      raiz,
      argumentos: ['pasar', 'nota.wav', '--a', 'clientes/rosa', '--como', 'pedido'],
      entorno,
    }).codigo,
    0,
  );
  const suya = path.join(raiz, 'mis-cosas', 'clientes', 'rosa');
  assert.deepEqual(fs.readdirSync(suya).sort(), ['pedido (lo que dice).txt', 'pedido.wav']);
  assert.deepEqual(fs.readdirSync(path.join(raiz, 'bandeja')), []);
  correr('bandeja.mjs', { raiz, argumentos: ['deshacer'], entorno });
  assert.deepEqual(fs.readdirSync(path.join(raiz, 'bandeja')).sort(), ['nota (lo que dice).txt', 'nota.wav']);
});

test('una de varios minutos dice de qué minuto es cada parte, y ninguna parece una hora', (t) => {
  const [raiz, { casa, entorno }] = [crearKit(), oido()];
  t.after(() => {
    borrarKit(raiz);
    borrarKit(casa);
  });
  enBandeja(
    raiz,
    'reunión.wav',
    wav(
      Array.from({ length: 8 }, () => [
        [19, 9000],
        [0.5, 0],
      ]).flat(),
    ),
  );
  fs.writeFileSync(path.join(casa, 'ritmo.txt'), '0.1');
  const { salida } = correr('bandeja.mjs', { raiz, argumentos: ['leer', 'reunión'], entorno });
  assert.match(salida, /de 3 minutos/);
  assert.match(salida, /\(minuto 1\) Pedazo \d/);
  assert.match(salida, /\(minuto 2\) Pedazo \d/);
  assert.doesNotMatch(salida, /\d:\d\d/);
});

test('una que se demora se oye aparte: no la tiene esperando, no la oye dos veces, y si no pudo lo dice', async (t) => {
  const [raiz, { casa, entorno }] = [crearKit(), oido()];
  t.after(() => {
    borrarKit(raiz);
    borrarKit(casa);
  });
  enBandeja(raiz, 'clase.wav', wav([[3, 9000]]));
  const lee = () => correr('bandeja.mjs', { raiz, argumentos: ['leer', 'clase'], entorno });
  fs.writeFileSync(path.join(casa, 'ritmo.txt'), '60');
  fs.mkdirSync(path.join(casa, 'oyendo-abc'));
  fs.writeFileSync(
    path.join(casa, 'oyendo-abc', 'cual.json'),
    JSON.stringify({ ruta: path.join(raiz, 'bandeja', 'clase.wav') }),
  );
  assert.match(lee().salida, /Sigo oyéndola/);
  fs.rmSync(path.join(casa, 'oyendo-abc'), { recursive: true });
  assert.match(lee().salida, /Ya la estoy oyendo: dura 0:03\. En unos 4 minutos/);
  const escrita = path.join(raiz, 'bandeja', 'clase (lo que dice).txt');
  for (let i = 0; i < 100 && !fs.existsSync(escrita); i++) await new Promise((r) => setTimeout(r, 100));
  assert.match(lee().salida, /Pedazo 1/);
  fs.rmSync(escrita);
  fs.writeFileSync(path.join(casa, 'ritmo.txt'), '60');
  fs.writeFileSync(entorno.ATAJO_OIDO_PRUEBA, 'process.exit(1)');
  lee();
  for (let i = 0; i < 100 && !fs.existsSync(path.join(casa, 'fallo.json')); i++)
    await new Promise((r) => setTimeout(r, 100));
  const r = lee();
  assert.equal(r.codigo, 1);
  assert.match(r.error, /no arrancó aquí/);
});

test('si no sabe oír, da las dos salidas y no baja nada', (t) => {
  const [raiz, casa] = [crearKit(), carpetaTemporal()];
  t.after(() => {
    borrarKit(raiz);
    borrarKit(casa);
  });
  const entorno = { ATAJO_OIDO: path.join(casa, 'nada') };
  enBandeja(raiz, 'PTT-20261223-WA0004.opus', NOTA);
  enBandeja(raiz, 'fiesta.mp4', 'x');
  const r = correr('bandeja.mjs', { raiz, argumentos: ['leer', 'PTT-20261223-WA0004.opus'], entorno });
  assert.equal(r.codigo, 0, r.error);
  assert.match(r.salida, /nota de voz de 0:01/);
  assert.match(r.salida, /«Transcribir»/);
  if (!porQueNo()) assert.match(r.salida, /365 MB, una sola vez.*node scripts\/oir\.mjs poner/s);
  assert.match(
    correr('bandeja.mjs', { raiz, argumentos: ['leer', 'fiesta.mp4'], entorno }).salida,
    /es un video.*pantallazo/s,
  );
  assert.equal(fs.existsSync(entorno.ATAJO_OIDO), false);
  assert.match(
    correr('sesion-inicio.mjs', { raiz, argumentos: ['--archivos'], entrada: {}, entorno }).salida,
    /PTT-20261223-WA0004\.opus · nota de voz de 0:01/,
  );
  assert.match(correr('oir.mjs', { raiz, argumentos: ['quitar'], entorno }).salida, /No había nada/);
});

test('quitarlo borra solo lo suyo, y oye solo lo que está en su carpeta', (t) => {
  const [raiz, { casa, entorno }] = [crearKit(), oido()];
  t.after(() => {
    borrarKit(raiz);
    borrarKit(casa);
  });
  const ajena = path.join(casa, 'mis fotos');
  fs.mkdirSync(ajena);
  fs.writeFileSync(path.join(casa, 'voz.bin.medio'), 'x');
  const afuera = path.join(casa, 'ajena.wav');
  fs.writeFileSync(afuera, wav([[1, 9000]]));
  const r = correr('oir.mjs', { raiz, argumentos: ['escribe', afuera], entorno });
  assert.equal(r.codigo, 1);
  assert.match(r.error, /fuera de la carpeta/);
  assert.match(correr('oir.mjs', { raiz, argumentos: ['quitar'], entorno }).salida, /borré el programa/);
  assert.deepEqual(fs.readdirSync(casa).sort(), ['ajena.wav', 'falso.mjs', 'mis fotos']);
});

test('una descarga que se corta sigue donde iba, y una que no es la oficial no se usa', async (t) => {
  const casa = carpetaTemporal();
  const todo = crypto.randomBytes(300_000);
  const pedidos = [];
  const servidor = http.createServer((q, s) => {
    const desde = Number(/bytes=(\d+)-/.exec(q.headers.range ?? '')?.[1] ?? 0);
    pedidos.push(desde);
    s.writeHead(desde ? 206 : 200, { 'content-length': todo.length - desde });
    if (pedidos.length === 1) {
      s.write(todo.subarray(0, 120_000), () => s.destroy());
      return;
    }
    s.end(todo.subarray(desde));
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  t.after(() => {
    servidor.close();
    borrarKit(casa);
  });
  const pieza = {
    de: `http://127.0.0.1:${servidor.address().port}/voz.bin`,
    pesa: todo.length,
    huella: crypto.createHash('sha256').update(todo).digest('hex'),
  };
  const a = path.join(casa, 'voz.bin');
  await bajar(pieza, a);
  assert.ok(fs.readFileSync(a).equals(todo));
  assert.ok(pedidos.length >= 2 && pedidos[1] > 0 && pedidos[1] <= 120_000, String(pedidos));
  await assert.rejects(
    bajar({ ...pieza, huella: 'f'.repeat(64) }, path.join(casa, 'otro.bin')),
    /no es el archivo oficial/,
  );
  assert.deepEqual(fs.readdirSync(casa), ['voz.bin']);
});

test('de qué día es una nota', (t) => {
  const casa = carpetaTemporal();
  t.after(() => borrarKit(casa));
  const de = (nombre, mtime) => {
    const r = path.join(casa, nombre);
    fs.writeFileSync(r, 'x');
    fs.utimesSync(r, new Date(mtime), new Date(mtime));
    const c = cuandoFue(r);
    return `${c.getFullYear()}-${c.getMonth() + 1}-${c.getDate()}`;
  };
  assert.equal(de('PTT-20250114-WA0007.opus', '2025-02-20T10:00:00'), '2025-1-14');
  assert.equal(de('WhatsApp Ptt 2025-01-14 at 10.15.32 AM.ogg', '2025-02-20T10:00:00'), '2025-1-14');
  assert.equal(de('Nueva grabación 12.m4a', '2025-02-20T10:00:00'), '2025-2-20');
  assert.equal(de('20259999-1.m4a', '2025-02-20T10:00:00'), '2025-2-20');
  assert.equal(de('PTT-20991231-WA0007.opus', '2025-02-20T10:00:00'), '2025-2-20');
});
