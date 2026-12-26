// Pruebas de scripts/lib/produccion/solo-texto.mjs: unas palabras las relee quien las cambió; lo demás, el guardián.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conTienda, SANA } from './tienda.mjs';
import { revisar, subir } from '../lib/produccion.mjs';
import { soloTexto } from '../lib/produccion/solo-texto.mjs';

const dif = (de, a, ruta = 'vistas.mjs', titulo = 'index 1..2 100644\n') =>
  `diff --git a/${ruta} b/${ruta}\n${titulo}--- a/${ruta}\n+++ b/${ruta}\n@@ -1 +1 @@\n` +
  [...[de].flat().map((l) => `-${l}`), ...[a].flat().map((l) => `+${l}`)].join('\n');

test('solo palabras: un horario, un título, una frase entre comillas', () => {
  for (const [de, a, ruta] of [
    ['<p>Abierto de 8 a 5</p>', '<p>Abierto de 8 a 6, también los sábados</p>', 'index.html'],
    ['  <h1 class="titulo">Bienvenidos</h1>', '  <h1 class="titulo">Bienvenidos a la tienda</h1>', 'app/pagina.tsx'],
    ["const saludo = 'Hola, qué gusto verte';", "const saludo = 'Hola, qué bueno verte de nuevo';"],
  ])
    assert.equal(soloTexto(dif(de, a, ruta)), true, a);
  const conPrueba = dif('<p>Abierto de 8 a 5</p>', '<p>Abierto de 8 a 6</p>', 'index.html');
  assert.equal(soloTexto(`${conPrueba}\n${dif([], "test('horario', () => {});", 'pruebas/pagina.test.mjs')}`), true);
});

test('lo demás va al guardián: código, plata, promesas, enlaces, consultas, pruebas que se quitan', () => {
  for (const [de, a, ruta] of [
    ['if (total > 5) avisar();', 'if (total > 6) avisar();'],
    ["const rol = 'cliente';", "const rol = 'admin';"],
    ["if (rol === 'admin') ver();", "if (rol === 'cliente') ver();"],
    ['<p>Vale 45.000 pesos, precio de hoy</p>', '<p>Vale 54.000 pesos, precio de hoy</p>', 'index.html'],
    ['<p>Envío gratis en Rionegro</p>', '<p>Envío gratis en todo el país</p>', 'index.html'],
    ['<a href="/pedir">Pedir ya</a>', '<a href="/carrito">Pedir ya</a>', 'index.html'],
    ['<button type="submit">Pedir ya</button>', '<button type="button">Pedir ya</button>', 'index.html'],
    ["lista.ordenar('nombre asc');", "lista.ordenar('nombre desc');"],
    ['<p class="nota visible">Hola</p>', '<p class="nota oculta">Hola</p>', 'index.html'],
    ["db.run('SELECT nombre FROM gente');", "db.run('SELECT nombre FROM clientes');"],
    ['<p>Hola a todos</p>', ['<p>Hola a todos</p>', '<script src="x.js"></script>'], 'index.html'],
    ["test('suma', () => {});", [], 'pruebas/pagina.test.mjs'],
    [
      Array(11).fill('<p>Hola</p>'),
      Array(11).fill('<p>Hola a todos</p>'),
      'index.html', // son muchos
    ],
  ])
    assert.equal(soloTexto(dif(de, a, ruta)), false, String(a));
  assert.equal(soloTexto(dif('<p>Hola</p>', '<p>Chao</p>', 'a.html', 'old mode 100644\nnew mode 100755\n')), false);
  assert.equal(soloTexto('diff --git a/logo.png b/logo.png\nBinary files a/logo.png and b/logo.png differ\n'), false);
  assert.equal(soloTexto(''), false);
});

test('unas palabras salen sin otro agente, y queda dicho; si ya lo devolvieron o falló, va al guardián', () =>
  conTienda(async ({ raiz, hacer, enVivo, git, lista }) => {
    hacer(1, { 'pagina.txt': `${SANA}<p>Abierto de 8 a 5</p>\n` });
    assert.ok((await subir(raiz, 1)).arriba);

    hacer(2, { 'pagina.txt': `${SANA}<p>Abierto de 8 a 6</p>\n` }, '');
    const [, c] = lista().lista;
    assert.equal(c.revisado.commit, c.commit);
    assert.match(c.revisado.dijo, /las releyó quien las cambió, sin otro agente/);
    assert.match(revisar(raiz, 2).dif, /8 a 6/, 'preguntarlo otra vez contesta lo mismo');
    assert.ok((await subir(raiz, 2)).arriba, 'salió sin guardián');
    assert.match(enVivo(), /8 a 6/);
    assert.equal(git('status', '--porcelain'), '');
  }));
