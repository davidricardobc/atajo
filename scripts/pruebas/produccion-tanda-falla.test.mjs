// Pruebas de scripts/lib/produccion/tanda.mjs: una tanda que no puede salir junta. Sale lo que sí, se sabe cuál no, y
// producción queda sana. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { conTienda, escribir, SANA } from './tienda.mjs';
import { conTres, contesta, estados, hacerLosTres } from './tanda-ayuda.mjs';
import { apartar, empezar, revisar, subir } from '../lib/produccion.mjs';

test('juntos no pasan el ensayo: van de a uno, se sabe cuál es, y producción nunca lo vio', () =>
  conTienda(async (t) => {
    contesta(t, hacerLosTres(t, { malo: 2 }), ['pasa', 'pasa', 'pasa']);
    const r = await subir(t.raiz, 3);
    assert.deepEqual([r.n, r.ensayo, r.salieron], [2, true, [1]]);
    assert.equal(t.enVivo(), `${SANA}renglón 1\n`);
    const [uno, dos, tres] = t.lista().lista;
    assert.deepEqual([uno.estado, dos.intentos.length, tres.intentos.length], ['arriba', 1, 0]);
    assert.equal(t.git('branch', '--show-current'), dos.rama);
  }, conTres()));

test('juntos no pasan las pruebas: tampoco sale el que falla', () =>
  conTienda(async (t) => {
    contesta(t, hacerLosTres(t, { malo: 3, mal: 'MALA' }), ['pasa', 'pasa', 'pasa']);
    const r = await subir(t.raiz, 3);
    assert.deepEqual([r.n, r.salieron], [3, [1, 2]]);
    assert.match(r.no, /las pruebas fallan/);
    assert.equal(t.enVivo(), `${SANA}renglón 1\nrenglón 2\n`);
  }, conTres()));

test('el de abajo se aparta: el de encima se pasa a lo que sí sale, y se revisa otra vez', () =>
  conTienda(async (t) => {
    const uno = t.hacer(1, { 'uno.txt': 'uno\n' }, '');
    const dos = t.hacer(2, { 'dos.txt': 'dos\n' }, '');
    const tres = t.hacer(3, { 'tres.txt': 'tres\n' }, '');
    contesta(t, [uno, dos, tres], ['pasa', 'pasa', 'pasa']);
    apartar(t.raiz, 2, 'falta un dato');
    assert.match((await subir(t.raiz, 3)).no, /se hizo encima del 2, que no va a salir/);
    empezar(t.raiz, 3);
    const otra = revisar(t.raiz, 3, { guardar: 'el tres, sin el dos' });
    assert.deepEqual(otra.archivos, ['tres.txt']);
    contesta(t, [otra], ['pasa']);
    const r = await subir(t.raiz, 3);
    assert.deepEqual([Boolean(r.arriba), r.salieron], [true, [1]], r.no ?? r.mal);
    assert.equal(t.git('ls-tree', '--name-only', 'main').includes('dos.txt'), false);
  }, conTres()));

test('corregir el de abajo choca con los de encima: se pone al día el que no cabe, y cada uno sale en su commit', () =>
  conTienda(async (t) => {
    contesta(t, hacerLosTres(t), ['no pasa', 'pasa', 'pasa']);
    assert.deepEqual([(await subir(t.raiz, 3)).n, t.enVivo()], [1, SANA]);
    const uno = t.hacer(1, { 'pagina.txt': `${SANA}renglón uno\n` }, '');
    assert.equal(uno.choca, 2, 'se sabe antes de mandar nada');
    assert.equal(t.git('branch', '--show-current'), t.lista().lista[0].rama, 'y el proyecto queda donde estaba');

    assert.deepEqual(empezar(t.raiz, 2).choca, ['pagina.txt']);
    assert.throws(() => revisar(t.raiz, 2, { guardar: 'sin arreglar' }), /marcas de un choque en pagina\.txt/);
    escribir(t.carpeta, 'pagina.txt', `${SANA}renglón uno\nrenglón 2\n`);
    const dos = revisar(t.raiz, 2, { guardar: 'el dos' });
    assert.deepEqual([dos.choca, dos.hasta], [undefined, 3], 'el tres cabe tal cual, y no se lee otra vez');
    assert.deepEqual(
      dos.porLeer.map((x) => x.n),
      [1, 2],
    );
    contesta(t, dos.porLeer, ['pasa', 'pasa']);
    const r = await subir(t.raiz, 3);
    assert.deepEqual([Boolean(r.arriba), r.salieron], [true, [1, 2]], r.no ?? r.mal);
    assert.equal(t.enVivo(), `${SANA}renglón uno\nrenglón 2\nrenglón 3\n`);
    assert.deepEqual(t.git('log', '-3', '--format=%s', 'main').split('\n'), ['El tres', 'El dos', 'El uno']);
  }, conTres()));

test('si unió a mano la rama de otro que no ha salido, se reconoce y no sale todo en un solo commit', () =>
  conTienda(async (t) => {
    const uno = t.hacer(1, { 'uno.txt': 'uno\n' }, 'no pasa');
    const dos = t.hacer(2, { 'dos.txt': 'dos\n' }, ''); // el de abajo está devuelto: va directo sobre producción
    assert.equal(t.lista().lista[1].sobre, undefined);
    t.git('merge', '--quiet', '--no-edit', uno.commit);
    assert.deepEqual(
      [revisar(t.raiz, 2).archivos, t.lista().lista[1].sobre, dos.archivos],
      [['dos.txt'], 1, ['dos.txt']],
    );
  }, conTres()));
