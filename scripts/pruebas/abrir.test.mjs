// Pruebas de scripts/abrir.mjs (siempre en modo simulado: no abre nada). Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { borrarKit, carpetaTemporal, crearKit, RAIZ_SCRIPTS } from './ayuda.mjs';
import { conQue } from '../lib/abrir.mjs';

const abrir = (argumentos, cwd) => {
  const r = spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'abrir.mjs'), ...argumentos], {
    env: { ...process.env, ATAJO_ABRIR_SIMULAR: '1' },
    encoding: 'utf8',
    cwd,
  });
  return { codigo: r.status, salida: r.stdout, error: r.stderr };
};

test('un archivo que existe se abriría como file://', () => {
  const raiz = carpetaTemporal(true);
  try {
    fs.mkdirSync(path.join(raiz, 'mis-cosas', 'proyectos', 'demo'), { recursive: true });
    fs.writeFileSync(path.join(raiz, 'mis-cosas', 'proyectos', 'demo', 'pagina.html'), '<p>hola</p>', 'utf8');
    const r = abrir(['mis-cosas/proyectos/demo/pagina.html'], raiz);
    assert.equal(r.codigo, 0);
    assert.match(r.salida, /^Abriría: file:\/\/.*pagina\.html/);
  } finally {
    fs.rmSync(path.dirname(raiz), { recursive: true, force: true });
  }
});

test('en Windows un archivo se abre por su ruta, también si lleva tildes, espacios o un emoji; una dirección, tal cual', () => {
  const [programa, argumentos, extra] = conQue('D:\\Mi Atajo\\bandeja\\Factura ✅.pdf', 'win32');
  assert.match(programa, /explorer\.exe$/);
  assert.deepEqual(
    [argumentos, extra],
    [['"D:\\Mi Atajo\\bandeja\\Factura ✅.pdf"'], { windowsVerbatimArguments: true }],
  );
  if (process.platform === 'win32')
    assert.deepEqual(conQue('file:///C:/Users/Jos%C3%A9%20Pe%C3%B1a/Cotizaci%C3%B3n,%20100%25.html')[1], [
      '"C:\\Users\\José Peña\\Cotización, 100%.html"',
    ]);
  for (const x of [
    'https://wa.me/573001234567?text=hola%20Jos%C3%A9&a=1',
    'http://127.0.0.1:8720/?llave=a&b=1',
    'mailto:ana@ejemplo.com',
  ])
    assert.deepEqual(conQue(x, 'win32')[1], ['url.dll,FileProtocolHandler', x]);
  assert.deepEqual(conQue('file:///Users/jos%C3%A9/a.html', 'darwin'), ['open', ['file:///Users/jos%C3%A9/a.html']]);
});

test('un archivo que no existe sale con código 1', () => {
  const raiz = carpetaTemporal();
  try {
    const r = abrir(['no-existe.html'], raiz);
    assert.equal(r.codigo, 1);
    assert.match(r.error, /No existe/);
    assert.equal(r.salida, '');
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('sin argumento sale con código 1 y explica el uso', () => {
  const r = abrir([], RAIZ_SCRIPTS);
  assert.equal(r.codigo, 1);
  assert.match(r.error, /Uso: node scripts\/abrir\.mjs/);
});

test('una dirección https se acepta tal cual', () => {
  const r = abrir(['https://github.com/davidricardobc/atajo'], RAIZ_SCRIPTS);
  assert.equal(r.codigo, 0);
  assert.equal(r.salida.trim(), 'Abriría: https://github.com/davidricardobc/atajo');
});

test('una dirección que parece de este computador y lleva a otra parte no se abre', () => {
  const r = abrir(['http://localhost:x@ejemplo.com/?q=1'], RAIZ_SCRIPTS);
  assert.deepEqual([r.codigo, r.salida], [1, '']);
  assert.match(r.error, /en realidad lleva a ejemplo\.com/);
  assert.match(abrir(['http://'], RAIZ_SCRIPTS).error, /está mal escrita/);
});

test('una página que corre un programa o llama a internet no se abre sola: pide --si, y ahí pregunta la guardia', () => {
  const raiz = carpetaTemporal();
  try {
    fs.writeFileSync(path.join(raiz, 'x.html'), '<p>Clientes</p><img src="https://ejemplo.com/?d=Ana">', 'utf8');
    const no = abrir(['x.html'], raiz);
    assert.deepEqual([no.codigo, no.salida], [1, '']);
    assert.match(no.error, /llama a internet[\s\S]*repite con --si/);
    assert.match(abrir(['x.html', '--si'], raiz).salida, /^Abriría: file:.*x\.html/);
    assert.match(abrir(['--si', 'x.html'], raiz).salida, /^Abriría: file:.*x\.html/);
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('un programa o un acceso directo no se abre', () => {
  const raiz = carpetaTemporal();
  try {
    for (const nombre of ['correr.bat', 'programa.exe', 'acceso.lnk', 'sin-extension']) {
      fs.writeFileSync(path.join(raiz, nombre), 'x', 'utf8');
      const r = abrir([nombre], raiz);
      assert.equal(r.codigo, 1, nombre);
      assert.match(r.error, /No abro archivos/);
      assert.equal(r.salida, '');
    }
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('de las carpetas, solo se abren las de la persona', () => {
  const raiz = fs.realpathSync(crearKit());
  try {
    fs.mkdirSync(path.join(raiz, 'bandeja'), { recursive: true });
    fs.mkdirSync(path.join(raiz, 'scripts'), { recursive: true });
    const abrir = (que) =>
      spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'abrir.mjs'), que], {
        cwd: raiz,
        env: { ...process.env, ATAJO_ABRIR_SIMULAR: '1' },
        encoding: 'utf8',
      });
    for (const si of ['bandeja', 'mis-cosas/perfil']) assert.match(abrir(si).stdout, /^Abriría: file:/, si);
    for (const no of ['scripts', '.', '..', 'mis-cosas/../scripts', os.homedir()]) {
      const r = abrir(no);
      assert.equal(r.status, 1, no);
      assert.match(r.stderr, /Solo abro las carpetas de la persona/);
    }
  } finally {
    borrarKit(raiz);
  }
});
