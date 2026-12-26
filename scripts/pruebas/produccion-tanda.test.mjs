// Pruebas de scripts/lib/produccion/tanda.mjs: varios cambios se hacen uno encima del otro, los lee el guardián de una,
// y salen juntos, cada uno en su commit. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { conTienda, SANA } from './tienda.mjs';
import { conTres, contesta, estados, hacerLosTres } from './tanda-ayuda.mjs';
import { subir, volver } from '../lib/produccion.mjs';

test('tres cambios: un ensayo, una publicación y tres commits, y cada uno se puede quitar', () =>
  conTienda(async (t) => {
    const hojas = hacerLosTres(t);
    assert.deepEqual(
      hojas[2].porLeer.map((x) => x.n),
      [1, 2, 3],
      'el encargo lleva los tres',
    );
    const segunda = fs.readFileSync(hojas[1].hoja, 'utf8');
    assert.match(segunda, /\+renglón 2/);
    assert.doesNotMatch(segunda, /\+renglón 1/, 'cada hoja trae solo lo suyo');
    assert.equal(contesta(t, hojas, ['pasa', 'pasa', 'pasa']).pasa, true);
    assert.deepEqual(t.lista().lista[1].revisado.avisos, ['algo del 2'], 'lo que dijo de cada uno queda en el suyo');

    const r = await subir(t.raiz, 3);
    assert.deepEqual([Boolean(r.arriba), r.salieron], [true, [1, 2]], r.no ?? r.mal);
    assert.deepEqual(estados(t), ['arriba', 'arriba', 'arriba']);
    assert.deepEqual([t.ensayos().length, t.publicaciones()], [1, 1]);
    assert.deepEqual(t.git('log', '-3', '--format=%s', 'main').split('\n'), ['El tres', 'El dos', 'El uno']);
    assert.equal(t.enRemoto(), t.enVivo());

    const fuera = await volver(t.raiz, 3);
    assert.equal(fuera.salio, 'quitar', fuera.no);
    assert.equal(t.enVivo(), `${SANA}renglón 1\nrenglón 2\n`);
  }, conTres()));

test('el guardián devuelve el del medio: sale el de abajo, y al corregirlo sale con el de encima, que no se lee otra vez', () =>
  conTienda(async (t) => {
    const hojas = hacerLosTres(t);
    contesta(t, hojas, ['pasa', 'no pasa', 'pasa']);
    const r = await subir(t.raiz, 3);
    assert.deepEqual([r.n, r.salieron], [2, [1]]);
    assert.match(r.no, /el guardián dijo que no pasa/);
    assert.deepEqual([t.enVivo(), estados(t)], [`${SANA}renglón 1\n`, ['arriba', 'falta', 'falta']]);

    const otra = t.hacer(2, { 'pagina.txt': `${SANA}renglón 1\nrenglón 2\n`, 'nota.txt': 'corregido\n' }, '');
    assert.deepEqual([otra.porLeer.map((x) => x.n), otra.hasta], [[2], 3]);
    contesta(t, [otra], ['pasa']);
    const fin = await subir(t.raiz, 3);
    assert.deepEqual([Boolean(fin.arriba), fin.salieron], [true, [2]], fin.no ?? fin.mal);
    assert.equal(t.enVivo(), `${SANA}renglón 1\nrenglón 2\nrenglón 3\n`);
  }, conTres()));

test('al guardián le falta uno: se apuntan los que dijo y se le pide ese; y sin abrir una hoja no cuenta ninguno', () =>
  conTienda(async (t) => {
    const hojas = hacerLosTres(t);
    assert.match(contesta(t, hojas, ['pasa', 'pasa', 'pasa'], hojas.slice(0, 2)).falta, /sin abrir la hoja/);
    assert.ok(t.lista().lista.every((c) => !c.revisado));
    const { falta } = contesta(t, hojas, ['pasa', 'pasa'], hojas);
    assert.match(falta, new RegExp(`Te falta el veredicto de ${hojas[2].commit.slice(0, 7)}`));
    assert.deepEqual(
      t.lista().lista.map((c) => Boolean(c.revisado?.pasa)),
      [true, true, false],
    );
  }, conTres()));

test('en un equipo cada cambio es su propio PR: ninguno va encima de otro', () =>
  conTienda(
    async (t) => {
      t.hacer(1, { 'uno.txt': 'uno\n' }, '');
      const dos = t.hacer(2, { 'dos.txt': 'dos\n' }, '');
      assert.deepEqual([dos.archivos, dos.porLeer.map((x) => x.n), dos.otro], [['dos.txt'], [2], undefined]);
      assert.equal(t.lista().lista[1].sobre, undefined);
    },
    conTres({ github: {} }),
  ));
