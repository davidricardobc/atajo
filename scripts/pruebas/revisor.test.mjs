// Pruebas de scripts/revisor.mjs y sus partes en scripts/lib/revisor-*.mjs.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { copiarCarpeta } from '../lib/comun.mjs';
import { carpetaTemporal, RAIZ_SCRIPTS } from './ayuda.mjs';
import { crearServidor } from '../lib/revisor-servidor.mjs';
import { escuchar, hostPermitido, origenPermitido } from '../lib/servidor-local.mjs';
import {
  guardarRevision,
  leerRevision,
  normalizarLote,
  partirMarkdown,
  rutaDentro,
  resumenMd,
  leerLote,
} from '../lib/revisor-lote.mjs';
import { aHtml, enLinea } from '../lib/revisor-md.mjs';
import { idiomaDeLaPagina } from '../revisor.mjs';

const KIT = path.resolve(RAIZ_SCRIPTS, '..');
const EJEMPLO = path.join(KIT, 'plantillas', 'revisor', 'ejemplo');
const SECRETO = 'CLAVE-QUE-NUNCA-SALE';

/** Petición HTTP con control total de cabeceras (fetch no deja cambiar Host). */
function pedir(puerto, ruta, { metodo = 'GET', cabeceras = {}, cuerpo = null } = {}) {
  return new Promise((resolver, rechazar) => {
    const datos = cuerpo === null ? null : Buffer.from(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo));
    const req = http.request(
      {
        host: '127.0.0.1',
        port: puerto,
        path: ruta,
        method: metodo,
        agent: false,
        headers: { host: `127.0.0.1:${puerto}`, ...(datos ? { 'content-length': datos.length } : {}), ...cabeceras },
      },
      (res) => {
        const partes = [];
        res.on('data', (p) => partes.push(p));
        res.on('end', () =>
          resolver({ estado: res.statusCode, cabeceras: res.headers, cuerpo: Buffer.concat(partes).toString('utf8') }),
        );
      },
    );
    req.on('error', rechazar);
    if (datos) req.write(datos);
    req.end();
  });
}

/** Lote de ejemplo copiado a una carpeta temporal (con espacio), más piezas trampa y un secreto afuera. */
function loteDePrueba() {
  const base = carpetaTemporal(true);
  const carpeta = path.join(base, 'lotes', 'prueba');
  copiarCarpeta(EJEMPLO, carpeta);
  fs.writeFileSync(path.join(base, 'secreto.txt'), SECRETO, 'utf8');
  fs.writeFileSync(path.join(base, 'secreto.png'), SECRETO, 'utf8');
  const lote = JSON.parse(fs.readFileSync(path.join(carpeta, 'lote.json'), 'utf8'));
  lote.grupos.push({
    nombre: 'Trampas',
    piezas: [
      { id: 'fuera-txt', titulo: 'Texto de fuera', archivo: '../../secreto.txt' },
      { id: 'fuera-png', titulo: 'Imagen de fuera', archivo: '../../secreto.png' },
      { id: 'absoluta', titulo: 'Ruta absoluta', archivo: path.join(base, 'secreto.png') },
      { id: 'html', titulo: '<img src=x onerror=alert(1)>', texto: '<script>alert(1)</script> **ojo**' },
    ],
  });
  fs.writeFileSync(path.join(carpeta, 'lote.json'), JSON.stringify(lote, null, 2), 'utf8');
  return { base, carpeta };
}

let servidor;
let puerto;
let carpeta;
let base;

before(async () => {
  ({ base, carpeta } = loteDePrueba());
  servidor = crearServidor({ carpeta, idioma: 'es' });
  puerto = await escuchar(servidor, 0);
});

after(() => {
  servidor.close();
  if (servidor.closeAllConnections) servidor.closeAllConnections();
  fs.rmSync(path.dirname(base), { recursive: true, force: true });
});

const post = (cuerpo, cabeceras = {}) =>
  pedir(puerto, '/api/revision', {
    metodo: 'POST',
    cuerpo,
    cabeceras: { 'content-type': 'application/json', origin: `http://127.0.0.1:${puerto}`, ...cabeceras },
  });

test('escucha solo en 127.0.0.1 y sirve la página con CSP y sin scripts en línea', async () => {
  assert.equal(servidor.address().address, '127.0.0.1');
  const r = await pedir(puerto, '/');
  assert.equal(r.estado, 200);
  assert.match(r.cabeceras['content-type'], /text\/html/);
  assert.match(r.cabeceras['content-security-policy'], /script-src 'self'/);
  assert.match(r.cabeceras['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(r.cabeceras['x-content-type-options'], 'nosniff');
  for (const etiqueta of r.cuerpo.match(/<script\b[^>]*>/g) || [])
    assert.match(etiqueta, /\ssrc="/, 'ningún script en línea');
  assert.doesNotMatch(r.cuerpo, /\son[a-z]+\s*=/i, 'ningún manejador en línea');
  for (const ruta of ['/pagina.js', '/md.js']) {
    const js = await pedir(puerto, ruta);
    assert.equal(js.estado, 200, ruta);
    assert.match(js.cabeceras['content-type'], /javascript/);
  }
  assert.equal((await pedir(puerto, '/pagina.css')).estado, 200);
});

test('carga el lote con las preguntas primero, avisos claros y nada de fuera de la carpeta', async () => {
  const r = await pedir(puerto, '/api/lote');
  assert.equal(r.estado, 200);
  assert.ok(!r.cuerpo.includes(SECRETO), 'el secreto de fuera no viaja');
  const datos = JSON.parse(r.cuerpo);
  for (const p of datos.grupos.flatMap((g) => g.piezas)) {
    if (p.archivo)
      assert.ok(
        !path.isAbsolute(p.archivo) && !p.archivo.includes('..'),
        `la página solo ve rutas del lote: ${p.archivo}`,
      );
  }
  assert.equal(datos.titulo, 'Campaña de diciembre · Café Brújula (negocio ficticio)');
  assert.deepEqual(
    datos.grupos[0].piezas.map((p) => p.id),
    ['precio-combo', 'domicilios-24'],
  );
  assert.equal(datos.textos.estados.aprobado, 'Aprobado');
  const correo = datos.grupos.flatMap((g) => g.piezas).find((p) => p.titulo.startsWith('Viernes'));
  assert.match(correo.texto, /Asunto: tu café de diciembre/, 'un .md del lote se muestra como texto');
  for (const titulo of ['Texto de fuera', 'Imagen de fuera', 'Ruta absoluta']) {
    assert.ok(
      datos.problemas.some((p) => p.startsWith(titulo)),
      `aviso para ${titulo}`,
    );
  }
});

test('con el lote abierto en dos pestañas, cada una manda lo suyo y ninguna borra lo de la otra', () => {
  const lote = leerLote(carpeta, { idioma: 'es' });
  const guardada = path.join(carpeta, 'revision.json');
  fs.rmSync(guardada, { force: true });
  guardarRevision(carpeta, lote, {
    nota_general: 'Más corto.',
    piezas: { 'precio-combo': { estado: 'ajustar', nota: 'Subir a 45' } },
  });
  guardarRevision(carpeta, lote, { piezas: { 'domicilios-24': { estado: 'aprobado' } } });
  const { nota_general: general, piezas } = leerRevision(carpeta);
  assert.deepEqual(
    [general, piezas['precio-combo'].nota, piezas['domicilios-24'].estado],
    ['Más corto.', 'Subir a 45', 'aprobado'],
  );
  guardarRevision(carpeta, lote, { nota_general: '', piezas: { 'precio-combo': { estado: '', nota: '' } } });
  assert.deepEqual(
    [leerRevision(carpeta).nota_general, Object.keys(leerRevision(carpeta).piezas)],
    ['', ['domicilios-24']],
    'y también se puede quitar una marca',
  );
  fs.rmSync(guardada, { force: true });
});

test('guarda las marcas en revision.json y revision.md y las relee', async () => {
  const r = await post({
    nota_general: 'Tono más cercano en todo.',
    piezas: {
      'precio-combo': { estado: 'ajustar', nota: 'Subir a 45 y quitar el 10 %', respuesta: '$45.000' },
      'domicilios-24': { estado: 'aprobado' },
      'no-existe': { estado: 'aprobado' },
      html: { estado: 'borrar-todo' },
    },
  });
  assert.equal(r.estado, 200, r.cuerpo);
  const json = JSON.parse(fs.readFileSync(path.join(carpeta, 'revision.json'), 'utf8'));
  assert.deepEqual(
    Object.keys(json.piezas).sort(),
    ['domicilios-24', 'precio-combo'],
    'solo piezas que existen y marcas válidas',
  );
  const md = fs.readFileSync(path.join(carpeta, 'revision.md'), 'utf8');
  assert.match(md, /^# Revisión · Campaña de diciembre/m);
  assert.match(md, /## Nota general\n\nTono más cercano en todo\./);
  assert.match(md, /## Ajustar \(1\)\n\n- \*\*Preguntas para ti · Precio del combo navideño\*\* \(`precio-combo`\)/);
  assert.match(md, /respuesta: \$45\.000/);
  assert.match(md, /nota: Subir a 45/);
  assert.match(md, /## Aprobado \(1\)/);
  assert.match(md, /## Sin revisar \(\d+\)/);
  assert.ok(md.indexOf('## Ajustar') < md.indexOf('## Aprobado'), 'lo que pide trabajo va primero');
  const releido = JSON.parse((await pedir(puerto, '/api/lote')).cuerpo).revision;
  assert.equal(releido.piezas['precio-combo'].nota, 'Subir a 45 y quitar el 10 %');
  assert.equal(releido.nota_general, 'Tono más cercano en todo.');
});

test('los POST exigen el mismo origen y cuerpo JSON', async () => {
  const antes = fs.existsSync(path.join(carpeta, 'revision.json'))
    ? fs.readFileSync(path.join(carpeta, 'revision.json'), 'utf8')
    : '';
  const malo = { piezas: { 'precio-combo': { estado: 'rehacer' } } };
  assert.equal(
    (
      await pedir(puerto, '/api/revision', {
        metodo: 'POST',
        cuerpo: malo,
        cabeceras: { 'content-type': 'application/json' },
      })
    ).estado,
    403,
    'sin Origin',
  );
  assert.equal((await post(malo, { origin: 'http://evil.example' })).estado, 403, 'otro sitio');
  assert.equal((await post(malo, { origin: `http://127.0.0.1:${puerto + 1}` })).estado, 403, 'otro puerto local');
  assert.equal((await post(malo, { origin: 'null' })).estado, 403, 'origen opaco (iframe en sandbox)');
  assert.equal((await post(JSON.stringify(malo), { 'content-type': 'text/plain' })).estado, 415, 'formulario simple');
  assert.equal((await post('{roto')).estado, 400);
  assert.equal((await pedir(puerto, '/api/revision', { metodo: 'PUT' })).estado, 405);
  const despues = fs.existsSync(path.join(carpeta, 'revision.json'))
    ? fs.readFileSync(path.join(carpeta, 'revision.json'), 'utf8')
    : '';
  assert.equal(despues, antes, 'nada rechazado tocó revision.json');
  assert.ok(origenPermitido(`http://localhost:${puerto}`, puerto));
});

test('rechaza un Host ajeno (rebinding de DNS)', async () => {
  for (const host of [
    'evil.example',
    `evil.example:${puerto}`,
    `127.0.0.1:${puerto + 1}`,
    `127.0.0.1.evil.example:${puerto}`,
  ]) {
    const r = await pedir(puerto, '/api/lote', { cabeceras: { host } });
    assert.equal(r.estado, 403, `Host "${host}"`);
    assert.ok(!r.cuerpo.includes('Café'), 'no entrega datos');
  }
  assert.equal((await pedir(puerto, '/api/lote', { cabeceras: { host: `localhost:${puerto}` } })).estado, 200);
  assert.ok(hostPermitido(`[::1]:${puerto}`, puerto));
  assert.ok(!hostPermitido('127.0.0.1', puerto), 'sin puerto no');
});

test('no sirve nada fuera de la carpeta del lote', async () => {
  const rutas = [
    '/archivo/fuera-png',
    '/archivo/fuera-txt',
    '/archivo/absoluta',
    '/archivo/..%2F..%2Fsecreto.txt',
    '/archivo/../../secreto.txt',
    '/..%2F..%2Fsecreto.txt',
    '/%2e%2e/%2e%2e/secreto.txt',
    '/archivo/%2e%2e%5c%2e%2e%5csecreto.png',
    '/pagina.js/../../secreto.txt',
  ];
  for (const ruta of rutas) {
    const r = await pedir(puerto, ruta);
    assert.equal(r.estado, 404, ruta);
    assert.ok(!r.cuerpo.includes(SECRETO), ruta);
  }
  const datos = JSON.parse((await pedir(puerto, '/api/lote')).cuerpo);
  const afiche = datos.grupos.flatMap((g) => g.piezas).find((p) => p.tipo === 'imagen');
  const r = await pedir(puerto, `/archivo/${afiche.id}`);
  assert.equal(r.estado, 200);
  assert.equal(r.cabeceras['content-type'], 'image/svg+xml');
  assert.match(r.cabeceras['content-security-policy'], /^sandbox/, 'un SVG o una página del lote no corre scripts');
  assert.equal(rutaDentro(carpeta, '../secreto.txt'), null);
  assert.equal(rutaDentro(carpeta, path.join(base, 'secreto.txt')), null);
  assert.equal(rutaDentro(carpeta, 'C:\\Windows\\win.ini'), null);
  assert.equal(rutaDentro(carpeta, '/etc/passwd'), null);
  assert.equal(rutaDentro(carpeta, 'archivos/../../../secreto.txt'), null);
  assert.ok(rutaDentro(carpeta, 'archivos/afiche.svg'));
});

test('todo texto del lote sale escapado y la página no usa eval', () => {
  const ataque = aHtml('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[clic](javascript:alert(1))');
  assert.ok(!/<script|<img|href="javascript/i.test(ataque), ataque);
  assert.match(ataque, /&lt;script&gt;/);
  const comillas = aHtml('[a](https://x.example/"onmouseover=alert(1))');
  assert.ok(!comillas.includes('"onmouseover'), comillas);
  assert.match(aHtml('Costo $21.000 & más', ['$21.000']), /<mark class="alerta">\$21\.000<\/mark> &amp; más/);
  assert.match(
    aHtml('**fuerte** y strong', ['strong']),
    /<strong>fuerte<\/strong> y <mark class="alerta">strong<\/mark>/,
    'una alerta no rompe las etiquetas',
  );
  assert.match(aHtml('Precio [por confirmar]'), /<mark class="pendiente">\[por confirmar\]<\/mark>/);
  assert.doesNotMatch(enLinea('\u0001hola\u0002'), /<mark/, 'las marcas internas no se pueden inyectar');
  assert.match(
    aHtml('[sitio](https://ejemplo.co)'),
    /<a href="https:\/\/ejemplo\.co" target="_blank" rel="noopener noreferrer">sitio<\/a>/,
  );
  const pagina = fs.readFileSync(path.join(KIT, 'plantillas', 'revisor', 'pagina.js'), 'utf8');
  for (const m of pagina.matchAll(/\bhtml:\s*([^\n]+)/g))
    assert.match(m[1], /^(aHtml|enLinea)\(/, `html sin pasar por md.js: ${m[1]}`);
  assert.doesNotMatch(pagina, /\.innerHTML\s*=(?!\s*v;)/, 'innerHTML solo dentro de h()');
  for (const archivo of [
    'scripts/revisor.mjs',
    'scripts/lib/revisor-lote.mjs',
    'scripts/lib/revisor-servidor.mjs',
    'scripts/lib/revisor-md.mjs',
    'plantillas/revisor/pagina.js',
  ]) {
    assert.doesNotMatch(fs.readFileSync(path.join(KIT, archivo), 'utf8'), /\beval\s*\(|new Function\s*\(/, archivo);
  }
});

test('parte un Markdown en piezas por encabezado, sin cortar bloques de código', () => {
  const texto = '# Guía\n\n## Uno\n\nTexto uno.\n\n### Uno A\n\nDetalle.\n\n## Dos\n\n```\n## no es un corte\n```\n';
  const dos = partirMarkdown(texto, { nivel: 2 });
  assert.deepEqual(
    dos.map((p) => p.titulo),
    ['Uno', 'Dos'],
    'sin introducción si solo tiene el título',
  );
  assert.match(dos[0].texto, /### Uno A/, 'con nivel 2 el ### queda dentro');
  assert.match(dos[1].texto, /## no es un corte/);
  const tres = partirMarkdown(`Preámbulo útil.\n\n${texto}`, { nivel: 3, introduccion: 'Intro' });
  assert.deepEqual(
    tres.map((p) => p.titulo),
    ['Intro', 'Uno', 'Uno · Uno A', 'Dos'],
  );
});

test('partir y agregar arman lote.json sin duplicar grupos y copian los archivos al lote', () => {
  const tmp = carpetaTemporal(true);
  try {
    const fuente = path.join(tmp, 'mensajes.md');
    fs.writeFileSync(fuente, '# Mensajes\n\n## Hola\n\nUno.\n\n## Chao\n\nDos.\n', 'utf8');
    const lote = path.join(tmp, 'mi lote');
    const correr = (...a) =>
      spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'revisor.mjs'), ...a], { encoding: 'utf8', cwd: tmp });
    for (let i = 0; i < 2; i++) {
      const r = correr('partir', fuente, '--lote', lote, '--titulo', 'Lote de prueba');
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /2 piezas en el grupo «Mensajes»/);
    }
    const sueltos = path.join(tmp, 'sueltos');
    fs.mkdirSync(sueltos);
    fs.writeFileSync(path.join(sueltos, 'nota.txt'), 'Una nota.', 'utf8');
    fs.writeFileSync(path.join(sueltos, 'foto.png'), 'no es una imagen real', 'utf8');
    fs.writeFileSync(path.join(sueltos, 'programa.exe'), 'x', 'utf8');
    const r = correr('agregar', sueltos, '--lote', lote, '--grupo', 'Archivos');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /no se agregaron: programa\.exe/);
    const crudo = JSON.parse(fs.readFileSync(path.join(lote, 'lote.json'), 'utf8'));
    assert.equal(crudo.titulo, 'Lote de prueba');
    assert.deepEqual(
      crudo.grupos.map((g) => [g.nombre, g.piezas.length]),
      [
        ['Mensajes', 2],
        ['Archivos', 2],
      ],
    );
    assert.ok(fs.existsSync(path.join(lote, 'archivos', 'foto.png')), 'la imagen se copió dentro del lote');
    const v = correr('validar', lote);
    assert.equal(v.status, 0, v.stdout);
    assert.deepEqual(leerLote(lote).problemas, []);
  } finally {
    fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
  }
});

test('el lote de ejemplo del kit no tiene avisos; las preguntas suben aunque vengan al final', () => {
  const ejemplo = leerLote(EJEMPLO);
  assert.deepEqual(ejemplo.problemas, []);
  assert.equal(ejemplo.grupos.flatMap((g) => g.piezas).length, 8);
  const l = normalizarLote(
    {
      titulo: 'Orden',
      grupos: [
        {
          nombre: 'A',
          piezas: [{ titulo: 'Uno' }, { titulo: 'Dos', pregunta: { texto: '¿Sí?', opciones: ['Sí', 'No'] } }],
        },
        { nombre: 'B', piezas: [{ titulo: 'Tres', pregunta: '¿Libre?' }] },
        { nombre: 'C', piezas: [{ titulo: 'Cuatro' }, { titulo: 'Cuatro' }] },
      ],
    },
    EJEMPLO,
  );
  assert.deepEqual(
    l.grupos.map((g) => g.nombre),
    ['A', 'B', 'C'],
  );
  assert.deepEqual(
    l.grupos[0].piezas.map((p) => p.titulo),
    ['Dos', 'Uno'],
  );
  assert.deepEqual(l.grupos[1].piezas[0].pregunta, { texto: '¿Libre?', opciones: [] });
  assert.deepEqual(
    l.grupos[2].piezas.map((p) => p.id),
    ['cuatro', 'cuatro-2'],
    'ids únicos',
  );
  const roto = normalizarLote({ grupos: [{ nombre: 'X', piezas: [null, { texto: 'sin título' }] }] }, EJEMPLO);
  assert.equal(roto.problemas.length, 2);
});

test('idioma: español por defecto, inglés con --idioma en o con las skills en inglés', () => {
  assert.equal(idiomaDeLaPagina(null), 'es');
  assert.equal(idiomaDeLaPagina(null, 'en'), 'en');
  assert.equal(idiomaDeLaPagina(EJEMPLO), 'es', 'sin mapa de idiomas, español');
  const md = resumenMd(
    leerLote(EJEMPLO),
    { nota_general: '', piezas: { 'precio-combo': { estado: 'rehacer', nota: 'otra vez' } } },
    { idioma: 'en' },
  );
  assert.match(md, /^# Review · /);
  assert.match(md, /## Redo \(1\)/);
  assert.match(md, /## Not reviewed \(7\)/);
});

test('el comando abrir levanta el servidor sin abrir el navegador', async () => {
  const hijo = spawn(
    process.execPath,
    [path.join(RAIZ_SCRIPTS, 'revisor.mjs'), 'abrir', carpeta, '--puerto', '0', '--sin-abrir'],
    {
      env: { ...process.env, ATAJO_ABRIR_SIMULAR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  try {
    const url = await new Promise((resolver, rechazar) => {
      let salida = '';
      const reloj = setTimeout(() => rechazar(new Error(`sin URL: ${salida}`)), 10000);
      hijo.stdout.on('data', (d) => {
        salida += d;
        const m = /http:\/\/127\.0\.0\.1:(\d+)\//.exec(salida);
        if (m) {
          clearTimeout(reloj);
          resolver({ puerto: Number(m[1]), salida });
        }
      });
      hijo.on('exit', () => {
        clearTimeout(reloj);
        rechazar(new Error(`terminó: ${salida}`));
      });
    });
    assert.match(url.salida, /8 piezas|12 piezas/);
    assert.doesNotMatch(url.salida, /Abriría/, '--sin-abrir no intenta abrir nada');
    const r = await pedir(url.puerto, '/api/lote');
    assert.equal(r.estado, 200);
  } finally {
    hijo.kill();
  }
});
