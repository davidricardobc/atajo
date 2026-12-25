// Pruebas de scripts/lib/produccion.mjs: los cambios que no salen bien ni a la tercera. La tienda de práctica está en tienda.mjs.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { conTienda, escribir } from './tienda.mjs';
import { leerFirma } from '../lib/firmas.mjs';
import { comoVa, empezar, queSigue, vigilar, subir, volver } from '../lib/produccion.mjs';

test('al dañarse, Claude recibe lo que contestó la página y lo que quedó en el registro, que después ya no están', () =>
  conTienda(
    async ({ raiz, hacer, enVivo, lista }) => {
      hacer(1, { 'pagina.txt': '<h1>ROMPE</h1><style>h1{}</style> La lista pasa de 40 productos\nCarrito\n' });
      const r = await subir(raiz, 1);
      assert.match(
        r.mal,
        /^http\S+ contestó 500\. Lo que dice: «ROMPE La lista pasa de 40 productos Carrito»\nEl registro:\n[^]*pasa de 40/,
      );
      assert.doesNotMatch(r.mal, /sk-|contraseña/, 'un renglón con una clave no se copia');
      assert.equal(r.mal.match(/ERROR/g).length, 1, 'el mismo error con otra hora se cuenta una vez');
      assert.equal(enVivo(), 'Tienda de Ana\nCarrito\n', 'ya volvió');
      const leer = (rel) => fs.readFileSync(path.join(raiz, 'mis-cosas/bitacora', rel), 'utf8');
      assert.match(
        leer('aprobaciones.md'),
        /\| Subir a producción · Poner el botón · [0-9a-f]{7} \| .* \| ya se devolvió \| dañó producción y volvió a la versión sana \(intento 1\) \|/,
      );
      assert.match(
        leer(`diario/${fs.readdirSync(path.join(raiz, 'mis-cosas/bitacora/diario')).at(-1)}`),
        /\n- \d\d:\d\d · Producción \(tienda\): Poner el botón · dañó/,
      );
      assert.match(queSigue(raiz, 's1'), /antes falló así: .*pasa de 40 productos/);
      hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nMostrar más\n' });
      assert.match(
        fs.readFileSync(lista().lista[0].hoja, 'utf8'),
        /- Antes falló: .*pasa de 40 productos/,
        'el guardián también lo sabe',
      );
    },
    {
      pide: {
        registro: `node -e "console.log(require('fs').readFileSync('../publicado/pagina.txt', 'utf8') + '10:01 ERROR GET /\\n10:02 ERROR GET /\\ncontraseña: abc123xyz')"`,
      },
    },
  ));

test('a la tercera lo aparta y la lista sigue', () =>
  conTienda(async ({ raiz, hacer, enVivo }) => {
    for (const i of [1, 2, 3]) {
      hacer(1, { 'pagina.txt': `Tienda de Ana\nCarrito\nROMPE ${i}\n` });
      const r = await subir(raiz, 1);
      assert.equal(r.van, i);
      assert.equal(Boolean(r.apartada), i === 3);
    }
    assert.match(queSigue(raiz, 's1'), /falta uno de lo que firmó\. Sigue con el 2/);
    hacer(2, { 'pagina.txt': 'Tienda de Ana, desde 1998\nCarrito\n' });
    assert.ok((await subir(raiz, 2)).arriba);
    assert.equal(enVivo(), 'Tienda de Ana, desde 1998\nCarrito\n');
    assert.equal(queSigue(raiz, 's1'), '', 'ya no queda nada');
    assert.ok(leerFirma(raiz, 'produccion').cerrada);
    assert.match(
      comoVa(raiz),
      /1 de 2 en producción\. Lista cerrada\.[\s\S]*1\. Poner el botón · apartada: dañó producción 3 veces/,
    );
  }));

test('si ni al volver queda sana, nada más sube hasta recuperarla', () =>
  conTienda(async ({ raiz, hacer, enVivo }) => {
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nROMPE NOVUELVE\n' });
    const r = await subir(raiz, 1);
    assert.match(r.sigueMal, /contestó 500/);
    assert.match(comoVa(raiz), /OJO: producción quedó mala con el 1/);
    hacer(2, { 'pagina.txt': 'Tienda de Ana, desde 1998\nCarrito\n' });
    assert.match((await subir(raiz, 2)).no, /primero hay que recuperarla/);
    for (let i = 0; i < 5; i++)
      assert.match(queSigue(raiz, 's1'), /producción sigue mala desde el 1\. No pares/, 'esto no se aparta');
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nBotón RECUPERA\n' });
    assert.ok((await subir(raiz, 1)).arriba);
    assert.match(enVivo(), /RECUPERA/);
    assert.equal(leerFirma(raiz, 'produccion').emergencia, undefined);
  }));

test('producción mala desde antes: no la toca. Y uno que ya subió se puede devolver', () =>
  conTienda(async ({ raiz, hacer, enVivo, publicado }) => {
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nBotón\n' });
    escribir(publicado, 'pagina.txt', 'ROMPE Carrito');
    assert.match((await subir(raiz, 1)).no, /ya está mala antes de tocarla: .*500/);
    escribir(publicado, 'pagina.txt', 'Tienda de Ana\nCarrito\n');
    assert.ok((await subir(raiz, 1)).arriba);
    // Se dañó un rato después: se devuelve, se corrige y sube otra vez
    escribir(publicado, 'pagina.txt', 'ROMPE Carrito');
    assert.equal((await volver(raiz, 1, { corregir: true })).van, 1);
    assert.equal(enVivo(), 'Tienda de Ana\nCarrito\n');
    assert.match((await volver(raiz, 1)).no, /no está arriba/);
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nBotón mejor\n' });
    assert.ok((await subir(raiz, 1)).arriba);
    // La persona pide quitarlo: no se vuelve a intentar
    assert.ok((await volver(raiz, 1)).apartada);
    assert.equal(enVivo(), 'Tienda de Ana\nCarrito\n');
    assert.match(comoVa(raiz), /1\. Poner el botón · apartada: se quitó después de subir/);
    assert.throws(
      () => empezar(raiz, 1),
      /el 1 ya está: apartada/,
      'ella pidió quitarlo: para volver a ponerlo hace falta otra firma',
    );
    assert.equal(await vigilar(raiz), '');
    escribir(publicado, 'pagina.txt', 'ROMPE Carrito');
    assert.match(await vigilar(raiz, 5), /500/);
  }));
