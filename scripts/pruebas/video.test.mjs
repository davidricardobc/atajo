// Pruebas de los scripts de la skill /video (scripts/video). Correr con: node --test "scripts/pruebas/*.test.mjs"
// Generan un clip sintético de 6 s con ffmpeg (patrón de prueba y un tono con un silencio de 2,5 a 3,7 s)
// en el directorio temporal del sistema y lo borran al terminar. Sin ffmpeg, las pruebas que lo usan se saltan.
// La prueba real de whisper corre solo si existen las variables WHISPER_CPP y WHISPER_MODELO.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { carpetaTemporal, RAIZ_SCRIPTS } from './ayuda.mjs';

import { buscarHerramienta, sondear, duracion, leerRangos } from '../video/herramientas.mjs';
import { revisarToma, rotacionDe } from '../video/revisar-toma.mjs';
import { proponerPartes, propuesta, armarToma } from '../video/pausas.mjs';
import { medirEnergia, puntoDeCorte } from '../video/energia.mjs';
import { elegirTiempos, leerGrados } from '../video/cuadros.mjs';
import { medir } from '../video/audio.mjs';
import { palabrasDeWhisper, frases } from '../video/transcribir.mjs';
import { armarLinea, pegarASilencios, leerEscenas, costo } from '../video/linea-de-tiempo.mjs';
import { revisarProyecto } from '../video/requisitos.mjs';

const CARPETA = path.join(RAIZ_SCRIPTS, 'video');
const SCRIPTS = [
  'requisitos',
  'revisar-toma',
  'pausas',
  'energia',
  'cuadros',
  'audio',
  'transcribir',
  'linea-de-tiempo',
];
const FFMPEG = buscarHerramienta('ffmpeg');
const HAY_FFMPEG = Boolean(FFMPEG && buscarHerramienta('ffprobe'));
const conFfmpeg = {
  skip: HAY_FFMPEG ? false : 'ffmpeg y ffprobe no están en el PATH: instala ffmpeg para correr estas pruebas',
};
const HAY_WHISPER = Boolean(process.env.WHISPER_CPP && process.env.WHISPER_MODELO);

let dir;
let clip;

function generarClip(destino) {
  const base = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=360x640:rate=30:duration=6',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:sample_rate=48000:duration=6',
    '-filter_complex',
    "[1:a]volume=0:enable='between(t,2.5,3.7)'[a]",
    '-map',
    '0:v',
    '-map',
    '[a]',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-shortest',
  ];
  for (const video of [
    ['-c:v', 'libx264', '-preset', 'ultrafast'],
    ['-c:v', 'mpeg4'],
  ]) {
    const r = spawnSync(FFMPEG, [...base, ...video, destino], { encoding: 'utf8', windowsHide: true });
    if (r.status === 0) return;
  }
  throw new Error('no pude generar el clip sintético con ffmpeg');
}

function correr(script, args = [], env = process.env) {
  const r = spawnSync(process.execPath, [path.join(CARPETA, `${script}.mjs`), ...args], {
    encoding: 'utf8',
    cwd: dir,
    env,
    windowsHide: true,
  });
  return { codigo: r.status, salida: r.stdout || '', error: r.stderr || '' };
}

/** Entorno sin ffmpeg en el PATH ni variables de rutas propias. */
function entornoSin(...prefijos) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (/^path$/i.test(k) || prefijos.some((p) => k.toUpperCase().startsWith(p))) continue;
    env[k] = v;
  }
  const vacia = path.join(dir, 'path-vacio');
  fs.mkdirSync(vacia, { recursive: true });
  env.PATH = vacia;
  return env;
}

const cerca = (valor, esperado, tolerancia, texto) =>
  assert.ok(Math.abs(valor - esperado) <= tolerancia, `${texto}: ${valor} y se esperaba ${esperado} ± ${tolerancia}`);

before(() => {
  dir = carpetaTemporal();
  if (!HAY_FFMPEG) return;
  clip = path.join(dir, 'clip.mp4');
  generarClip(clip);
});

after(() => {
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
});

// ---------- Sin ffmpeg ----------

test('cada script responde a --ayuda sin necesitar ffmpeg', () => {
  for (const s of SCRIPTS) {
    const r = correr(s, ['--ayuda'], entornoSin('ATAJO_FF'));
    assert.equal(r.codigo, 0, `${s}: ${r.error}`);
    assert.match(r.salida, /Uso:/, `${s} no explica su uso`);
  }
});

test('sin ffmpeg en el PATH, los scripts fallan con un mensaje claro', () => {
  const falso = path.join(dir, 'existe.mp4');
  fs.writeFileSync(falso, 'no es un video');
  const env = entornoSin('ATAJO_FF', 'WHISPER');
  for (const s of ['revisar-toma', 'pausas', 'cuadros']) {
    const r = correr(s, [falso], env);
    assert.equal(r.codigo, 1, `${s} debería fallar`);
    assert.match(r.error, /No encontré ffprobe en el PATH/, s);
    assert.match(r.error, /ATAJO_FFPROBE/, s);
  }
  const req = correr('requisitos', [], env);
  assert.equal(req.codigo, 1);
  assert.match(req.salida, /\[falta\] No encontré ffmpeg/);
  assert.match(req.salida, /\[sin revisar\] whisper/);
});

test('proponerPartes deja la pausa justa a cada lado y quita los cortes pedidos', () => {
  const silencios = [
    { inicio: 0, fin: 0.5 },
    { inicio: 4, fin: 5 },
    { inicio: 6, fin: 6.2 },
    { inicio: 9.6, fin: 10 },
  ];
  assert.deepEqual(proponerPartes(10, silencios), [
    { inicio: 0.38, fin: 4.12 },
    { inicio: 4.88, fin: 9.72 },
  ]);
  assert.deepEqual(proponerPartes(10, silencios, { cortes: [[2, 3]] }), [
    { inicio: 0.38, fin: 2 },
    { inicio: 3, fin: 4.12 },
    { inicio: 4.88, fin: 9.72 },
  ]);
  assert.deepEqual(leerRangos('1-2.5, 3.1-4'), [
    [1, 2.5],
    [3.1, 4],
  ]);
  assert.throws(() => leerRangos('5-2'), /fin debe ser mayor/);
});

test('elegirTiempos y leerGrados', () => {
  assert.deepEqual(elegirTiempos(10, { cantidad: 4 }), [1.25, 3.75, 6.25, 8.75]);
  assert.deepEqual(elegirTiempos(10, { cada: 4 }), [0, 4, 8]);
  assert.deepEqual(elegirTiempos(10, { tiempos: [2, 50] }), [2, 9.9]);
  assert.deepEqual(leerGrados('# comentario\nfrio | eq=saturation=0.8\n\neq=gamma=1.1\n'), [
    { nombre: 'frio', filtro: 'eq=saturation=0.8' },
    { nombre: 'grado-2', filtro: 'eq=gamma=1.1' },
  ]);
});

test('rotacionDe lee la matriz de giro y la etiqueta vieja', () => {
  assert.equal(rotacionDe({ side_data_list: [{ rotation: -90 }] }), 270);
  assert.equal(rotacionDe({ tags: { rotate: '90' } }), 90);
  assert.equal(rotacionDe({}), 0);
});

test('palabrasDeWhisper pega la puntuación suelta y quita etiquetas', () => {
  const json = {
    transcription: [
      { offsets: { from: 0, to: 400 }, text: ' Hola' },
      { offsets: { from: 400, to: 450 }, text: ',' },
      { offsets: { from: 450, to: 480 }, text: ' [MÚSICA]' },
      { offsets: { from: 500, to: 900 }, text: ' mundo.' },
      { offsets: { from: 900, to: 1300 }, text: ' Sigue' },
    ],
  };
  const palabras = palabrasDeWhisper(json);
  assert.deepEqual(palabras, [
    { texto: 'Hola,', inicio: 0, fin: 0.45 },
    { texto: 'mundo.', inicio: 0.5, fin: 0.9 },
    { texto: 'Sigue', inicio: 0.9, fin: 1.3 },
  ]);
  assert.deepEqual(frases(palabras), [
    { inicio: 0, texto: 'Hola, mundo.' },
    { inicio: 0.9, texto: 'Sigue' },
  ]);
});

test('transcribir sin whisper falla con un mensaje claro', () => {
  const toma = path.join(dir, 'toma-sin-whisper.mp4');
  fs.writeFileSync(toma, 'no es un video');
  const r = correr('transcribir', [toma, '--salida', path.join(dir, 'p.json')], entornoSin('WHISPER'));
  assert.equal(r.codigo, 1);
  assert.match(r.error, /falta el ejecutable de whisper/);
  assert.match(r.error, /WHISPER_CPP/);
});

test('linea de tiempo: texto corregido con los tiempos oídos, interpolación y escenas', () => {
  const escenas = [
    { id: 'gancho', texto: 'Hola, esto es una prueba.' },
    { id: 'metodo', texto: 'Cortamos las pausas largas.' },
  ];
  const oidas = [
    { texto: 'Ola,', inicio: 0.2, fin: 0.5 },
    { texto: 'esto', inicio: 0.6, fin: 0.8 },
    { texto: 'es', inicio: 0.8, fin: 0.9 },
    { texto: 'una', inicio: 0.9, fin: 1.0 },
    { texto: 'prueba.', inicio: 1.0, fin: 1.5 },
    { texto: 'cortamos', inicio: 2.0, fin: 2.4 },
    { texto: 'pausas', inicio: 2.7, fin: 3.1 },
    { texto: 'largas.', inicio: 3.1, fin: 3.6 },
  ];
  const l = armarLinea(escenas, oidas, { total: 4 });
  assert.equal(l.palabras.length, 9);
  assert.equal(l.palabras[0].texto, 'Hola,');
  assert.equal(l.palabras[0].inicio, 0.2, 'una palabra parecida toma el tiempo de lo oído');
  const las = l.palabras[6];
  assert.equal(las.texto, 'las');
  assert.ok(
    las.inicio >= 2.4 && las.fin <= 2.7,
    `la palabra que no se oyó se interpola entre sus vecinas: ${JSON.stringify(las)}`,
  );
  assert.deepEqual(l.escenas, [
    { id: 'gancho', inicio: 0, fin: 1.85 },
    { id: 'metodo', inicio: 1.85, fin: 4 },
  ]);
  cerca(l.coincidencia, 7 / 9, 0.001, 'coincidencia');
  assert.equal(costo('Prueba.', 'prueba'), 0);
  assert.throws(
    () =>
      leerEscenas([
        { id: 'a', texto: 'x' },
        { id: 'a', texto: 'y' },
      ]),
    /repetido/,
  );
});

test('pegarASilencios mueve el inicio al final del silencio y el fin a su comienzo', () => {
  const silencios = [{ inicio: 1, fin: 2 }];
  const [a, b] = pegarASilencios(
    [
      { texto: 'antes', inicio: 0.5, fin: 1.4 },
      { texto: 'despues', inicio: 1.6, fin: 2.5 },
    ],
    silencios,
  );
  assert.equal(a.fin, 1);
  assert.equal(b.inicio, 2);
});

/** Proyecto de Remotion falso con lo mínimo que revisa requisitos.mjs. */
function proyectoBueno() {
  const bueno = path.join(dir, 'proyecto-bueno');
  if (fs.existsSync(bueno)) return bueno;
  fs.mkdirSync(path.join(bueno, 'src'), { recursive: true });
  fs.mkdirSync(path.join(bueno, 'public'));
  fs.mkdirSync(path.join(bueno, 'node_modules', 'remotion'), { recursive: true });
  fs.writeFileSync(
    path.join(bueno, 'package.json'),
    JSON.stringify({ dependencies: { remotion: '4.0.0', '@remotion/cli': '4.0.0' } }),
  );
  fs.writeFileSync(path.join(bueno, 'node_modules', 'remotion', 'package.json'), JSON.stringify({ version: '4.0.0' }));
  fs.writeFileSync(path.join(bueno, 'src', 'index.ts'), '');
  return bueno;
}

test('revisarProyecto reconoce un proyecto de Remotion y dice qué le falta a otro', () => {
  assert.deepEqual(revisarProyecto(proyectoBueno()), { faltan: [], version: '4.0.0' });
  const vacio = path.join(dir, 'proyecto-vacio');
  fs.mkdirSync(vacio);
  assert.match(revisarProyecto(vacio).faltan[0], /no tiene package\.json/);
});

// ---------- Con ffmpeg y el clip sintético ----------

test('revisar-toma: duración, orientación, audio y rotación', conFfmpeg, (t) => {
  const r = revisarToma(clip);
  cerca(r.duracion, 6, 0.1, 'duración');
  assert.equal(r.video.orientacion, 'vertical');
  assert.equal(r.video.ancho, 360);
  assert.equal(r.video.rotacion, 0);
  assert.equal(r.audio.codec, 'aac');
  assert.deepEqual(r.avisos, []);
  const cli = correr('revisar-toma', [clip, '--json']);
  assert.equal(cli.codigo, 0, cli.error);
  assert.equal(JSON.parse(cli.salida).video.alto, 640);

  const girado = path.join(dir, 'girado.mp4');
  const g = spawnSync(
    FFMPEG,
    ['-hide_banner', '-loglevel', 'error', '-y', '-display_rotation:v:0', '90', '-i', clip, '-c', 'copy', girado],
    { encoding: 'utf8' },
  );
  if (g.status !== 0) {
    t.diagnostic('este ffmpeg no acepta -display_rotation: se salta la parte de rotación');
    return;
  }
  const rg = revisarToma(girado);
  assert.equal(rg.video.rotacion, 90);
  assert.equal(rg.video.orientacion, 'horizontal');
  assert.ok(rg.avisos.some((a) => /rotación de 90/.test(a)));
});

test('pausas: encuentra el silencio, propone el recorte y arma la toma limpia', conFfmpeg, () => {
  const p = propuesta(clip);
  assert.equal(p.silencios.length, 1);
  cerca(p.silencios[0].inicio, 2.5, 0.15, 'inicio del silencio');
  cerca(p.silencios[0].fin, 3.7, 0.15, 'fin del silencio');
  cerca(p.duracionFinal, 6 - (p.silencios[0].dura - 0.24), 0.02, 'duración propuesta');
  const conCorte = propuesta(clip, { cortes: [[0.5, 1]] });
  cerca(p.duracionFinal - conCorte.duracionFinal, 0.5, 0.01, 'el corte pedido');

  const salida = path.join(dir, 'limpia.mp4');
  const json = path.join(dir, 'propuesta.json');
  const r = correr('pausas', [clip, '--json', json, '--aplicar', salida, '--fps', '30']);
  assert.equal(r.codigo, 0, r.error);
  assert.match(r.salida, /Toma limpia:/);
  assert.equal(JSON.parse(fs.readFileSync(json, 'utf8')).partes.length, 2);
  cerca(duracion(salida), p.duracionFinal, 0.15, 'duración de la toma limpia');
  const tipos = sondear(salida)
    .streams.map((s) => s.codec_type)
    .sort();
  assert.deepEqual(tipos, ['audio', 'video']);

  // Con muchos cortes el filtro va en un archivo: se fuerza ese camino.
  const porArchivo = path.join(dir, 'limpia-archivo.mp4');
  armarToma(clip, porArchivo, p.partes, { limiteEnLinea: 0, grado: 'eq=saturation=0' });
  cerca(duracion(porArchivo), p.duracionFinal, 0.15, 'duración con el filtro en archivo');
});

test('energia: mide silencio en la pausa y voz fuera de ella', conFfmpeg, () => {
  const enPausa = medirEnergia(clip, 3.1, { ventana: 0.3 });
  assert.ok(enPausa.length >= 10, `pocas medidas: ${enPausa.length}`);
  assert.ok(
    enPausa.every((m) => m.db < -50),
    'en la pausa todo debería estar en silencio',
  );
  const conTono = medirEnergia(clip, 1, { ventana: 0.3 });
  assert.ok(
    conTono.every((m) => m.db > -30),
    'con el tono la energía es alta',
  );
  const corte = puntoDeCorte(medirEnergia(clip, 2.5, { ventana: 0.3 }), 2.5);
  assert.ok(corte.t >= 2.45 && corte.t <= 2.65, `el punto de corte debería caer al empezar el silencio: ${corte.t}`);
  const cli = correr('energia', [clip, '2.5', '--ventana', '0.2']);
  assert.equal(cli.codigo, 0, cli.error);
  assert.match(cli.salida, /Punto más silencioso/);
});

test('cuadros: hoja de contacto con zonas y comparación de grados', conFfmpeg, () => {
  const salida = path.join(dir, 'cuadros');
  const r = correr('cuadros', [
    clip,
    '--tiempos',
    '1,2,4,5',
    '--columnas',
    '2',
    '--ancho',
    '180',
    '--zonas',
    '--salida',
    salida,
  ]);
  assert.equal(r.codigo, 0, r.error);
  const pngs = fs.readdirSync(salida).filter((f) => /^cuadro-\d{3}\.png$/.test(f));
  assert.equal(pngs.length, 4);
  const hoja = sondear(path.join(salida, 'hoja.png')).streams[0];
  assert.deepEqual([hoja.width, hoja.height], [180 * 2 + 4, 320 * 2 + 4]);

  const grados = path.join(dir, 'grados.txt');
  fs.writeFileSync(grados, 'gris | eq=saturation=0\nclaro | eq=brightness=0.1\n');
  const comp = path.join(dir, 'color');
  const c = correr('cuadros', [clip, '--tiempos', '1,4', '--ancho', '180', '--grados', grados, '--salida', comp]);
  assert.equal(c.codigo, 0, c.error);
  const imagen = sondear(path.join(comp, 'comparacion.png')).streams[0];
  assert.deepEqual(
    [imagen.width, imagen.height],
    [180 * 3 + 8, 320 * 2 + 4],
    'tres columnas (original y dos grados) y dos filas',
  );
  assert.equal(JSON.parse(fs.readFileSync(path.join(comp, 'cuadros.json'), 'utf8')).cuadros[1].grado, 'gris');
});

test('audio: deja la voz cerca de -14 LUFS y copia el video', conFfmpeg, () => {
  const antes = medir(clip);
  assert.ok(antes.integrado < -18, `el clip de prueba arranca bajo: ${antes.integrado}`);
  const salida = path.join(dir, 'normal.mp4');
  const r = correr('audio', [clip, salida]);
  assert.equal(r.codigo, 0, r.error);
  assert.match(r.salida, /Después:/);
  cerca(medir(salida).integrado, -14, 1, 'volumen integrado de la salida');
  const video = sondear(salida).streams.find((s) => s.codec_type === 'video');
  const original = sondear(clip).streams.find((s) => s.codec_type === 'video');
  assert.equal(video.codec_name, original.codec_name, 'el video se copia sin recodificar');
  const wav = path.join(dir, 'voz.wav');
  assert.equal(correr('audio', [clip, wav, '--limpiar']).codigo, 0);
  cerca(medir(wav).integrado, -14, 1, 'volumen del wav');
  assert.match(correr('audio', [clip, '--medir']).salida, /Volumen: -\d/);
});

test('linea-de-tiempo con la toma ajusta las palabras al silencio real', conFfmpeg, () => {
  const escenas = path.join(dir, 'escenas.json');
  const palabras = path.join(dir, 'palabras.json');
  const salida = path.join(dir, 'public', 'linea-de-tiempo.json');
  fs.writeFileSync(
    escenas,
    JSON.stringify([
      { id: 'uno', texto: 'Antes de la pausa.' },
      { id: 'dos', texto: 'Después.' },
    ]),
  );
  fs.writeFileSync(
    palabras,
    JSON.stringify([
      { texto: 'Antes', inicio: 0.3, fin: 0.8 },
      { texto: 'de', inicio: 0.8, fin: 1 },
      { texto: 'la', inicio: 1, fin: 1.2 },
      { texto: 'pausa.', inicio: 1.2, fin: 2.9 },
      { texto: 'Después.', inicio: 3.2, fin: 4.2 },
    ]),
  );
  const r = correr('linea-de-tiempo', [
    '--escenas',
    escenas,
    '--palabras',
    palabras,
    '--toma',
    clip,
    '--salida',
    salida,
  ]);
  assert.equal(r.codigo, 0, r.error);
  const l = JSON.parse(fs.readFileSync(salida, 'utf8'));
  cerca(l.duracion, 6, 0.1, 'duración tomada de la toma');
  const pausa = l.palabras[3];
  const despues = l.palabras[4];
  cerca(pausa.fin, 2.5, 0.15, '"pausa." termina donde empieza el silencio');
  cerca(despues.inicio, 3.7, 0.15, '"Después." empieza donde acaba el silencio');
  assert.equal(l.escenas[1].id, 'dos');
  assert.equal(l.coincidencia, 1);
});

test('requisitos con ffmpeg y un proyecto de Remotion válido', conFfmpeg, () => {
  const env = { ...process.env };
  delete env.WHISPER_CPP;
  delete env.WHISPER_MODELO;
  const r = correr('requisitos', ['--proyecto', proyectoBueno()], env);
  assert.equal(r.codigo, 0, r.salida + r.error);
  assert.match(r.salida, /\[ok\] ffmpeg version/);
  assert.match(r.salida, /\[ok\] proyecto de Remotion 4\.0\.0/);
  const malo = correr('requisitos', ['--proyecto', path.join(dir, 'no-existe')], env);
  assert.equal(malo.codigo, 1);
  assert.match(malo.salida, /\[falta\] Remotion: no existe la carpeta/);
});

test(
  'transcribir con whisper.cpp real',
  {
    skip:
      !HAY_FFMPEG || !HAY_WHISPER
        ? 'pon WHISPER_CPP y WHISPER_MODELO (y ten ffmpeg) para correr la transcripción real'
        : false,
  },
  () => {
    const salida = path.join(dir, 'palabras-whisper.json');
    const r = correr('transcribir', [clip, '--salida', salida]);
    assert.equal(r.codigo, 0, r.error);
    assert.ok(Array.isArray(JSON.parse(fs.readFileSync(salida, 'utf8'))));
  },
);
