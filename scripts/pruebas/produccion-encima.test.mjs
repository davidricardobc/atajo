// Pruebas de scripts/lib/produccion.mjs: sacar uno que ya está en vivo cuando otros van encima. Si producción está sana no es un
// daño ni se toca; si está dañada, se vuelve completa a la versión de antes. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { conTienda, escribir, SANA } from './tienda.mjs';
import { guardarFirma } from '../lib/firmas.mjs';
import { comoVa, empezar, queSigue, subir, volver } from '../lib/produccion.mjs';

const cosas = ['Poner el botón', 'Cambiar el título', 'Mostrar el teléfono'];
const DANO = /dañó|broke|mala con/;
/** Todo lo que quedó escrito: la lista, las aprobaciones y el diario. */
const loEscrito = (raiz) => {
  const bitacora = path.join(raiz, 'mis-cosas/bitacora');
  const diario = fs.readdirSync(path.join(bitacora, 'diario')).map((x) => path.join('diario', x));
  return [
    comoVa(raiz),
    ...['aprobaciones.md', ...diario].map((x) => fs.readFileSync(path.join(bitacora, x), 'utf8')),
  ].join('\n');
};
const subeTodo = async ({ raiz, hacer }, textos) => {
  for (const [i, texto] of textos.entries()) {
    hacer(i + 1, { 'pagina.txt': texto });
    const r = await subir(raiz, i + 1);
    assert.ok(r.arriba, r.no ?? r.mal);
  }
};
/** Los tres en el mismo renglón: sacar el primero choca con los otros dos. */
const ENCIMA = [`${SANA}Botón\n`, `${SANA}Botón y título\n`, `${SANA}Botón y título y teléfono\n`];

test('sana, y sale limpio: sale para mejorarlo, no es un daño, y lo demás sigue arriba', () =>
  conTienda(
    async (t) => {
      const { raiz, git, hacer, enVivo, lista } = t;
      hacer(1, { 'boton.txt': 'Botón\n' });
      assert.ok((await subir(raiz, 1)).arriba);
      hacer(2, { 'pagina.txt': `${SANA}Título\n` });
      assert.ok((await subir(raiz, 2)).arriba);
      hacer(3, { 'telefono.txt': '300\n' });
      assert.ok((await subir(raiz, 3)).arriba);
      assert.equal(queSigue(raiz, 's1'), '');
      assert.ok(lista().cerrada.sola, 'ya no quedaba nada');
      const r = await promisify(execFile)(
        process.execPath,
        [fileURLToPath(new URL('../produccion.mjs', import.meta.url)), 'volver', '1', '--corregir', '--raiz', raiz],
        { encoding: 'utf8' },
      );
      assert.match(r.stdout, /^El 1 salió para mejorarlo\. Producción está sana y lo demás sigue arriba\./);
      assert.doesNotMatch(r.stdout + loEscrito(raiz), DANO);
      assert.deepEqual(
        [lista().lista[0].estado, lista().lista[0].intentos, lista().emergencia],
        ['falta', [], undefined],
      );
      assert.match(enVivo(), /Título/);
      assert.match(git('ls-tree', '--name-only', 'main'), /telefono/);
      assert.doesNotMatch(git('ls-tree', '--name-only', 'main'), /boton/);
      hacer(1, { 'boton.txt': 'Botón mejor\n' });
      assert.ok((await subir(raiz, 1)).arriba, 'y vuelve a subir, aunque la lista se había cerrado sola');
      assert.match(comoVa(raiz), /3 de 3 en producción/);
      assert.doesNotMatch(loEscrito(raiz), DANO);
    },
    { cosas },
  ));

test('sana, y otros van encima: no se toca nada, y se arregla hacia adelante', () =>
  conTienda(
    async (t) => {
      const { raiz, git, enVivo, enRemoto, publicaciones, lista, hacer, ensayos } = t;
      await subeTodo(t, ENCIMA);
      const como = () => [
        git('branch', '--show-current'),
        git('status', '--porcelain'),
        git('rev-parse', 'main'),
        enVivo(),
        enRemoto(),
        publicaciones(),
      ];
      const antes = como();
      for (const corregir of [true, false]) {
        const r = await volver(raiz, 1, { corregir });
        assert.match(
          r.no,
          /^el 2 y el 3 van encima del 1, y sacarlo solo choca con eso\. Producción está sana y no se tocó\. .*empezar 1 abre una rama desde lo que está en vivo/,
        );
        assert.deepEqual(como(), antes);
        assert.equal(fs.existsSync(path.join(t.carpeta, '.git', 'REVERT_HEAD')), false);
      }
      assert.doesNotMatch(loEscrito(raiz), DANO);
      assert.match(comoVa(raiz), /3 de 3 en producción/);
      assert.equal(lista().emergencia, undefined);
      assert.equal(queSigue(raiz, 's1'), '');
      const vieja = lista().lista[0].rama;
      const c = empezar(raiz, 1);
      assert.equal(c.rama, `${vieja}-2`);
      assert.equal(git('rev-parse', 'HEAD'), git('rev-parse', 'main'), 'desde lo que está en vivo');
      assert.match(
        comoVa(raiz),
        /3 de 3 en producción[^]*1\. Poner el botón · falta · su versión de antes sigue arriba/,
      );
      assert.throws(() => empezar(raiz, 2), /el 2 ya está/, 'los demás no se reabren');
      // Si lo nuevo no pasa el ensayo, lo que hay en vivo sigue igual: la versión de antes del 1, con el 2 y el 3
      hacer(1, { 'pagina.txt': `${ENCIMA[2]}ROMPE\n` });
      assert.ok((await subir(raiz, 1)).ensayo, 'la copia lo ve antes');
      assert.equal(enVivo(), ENCIMA[2]);
      hacer(1, { 'pagina.txt': `${SANA}Botón mejor y título y teléfono\n` });
      const van = ensayos().length;
      assert.ok((await subir(raiz, 1)).arriba);
      assert.equal(ensayos().length, van + 1, 'se ensaya como cualquier otro');
      assert.match(enVivo(), /Botón mejor y título y teléfono/);
      assert.match(comoVa(raiz), /1\. Poner el botón · arriba y sana/);
    },
    { cosas, copia: true },
  ));

test('dañada, y otros van encima: vuelve completa a la versión de antes, que estaba sana', () =>
  conTienda(
    async (t) => {
      const { raiz, git, publicado, enVivo, enRemoto, lista, hacer } = t;
      await subeTodo(t, ENCIMA);
      const [punta, previa] = [git('rev-parse', 'main'), git('rev-parse', 'main~3')];
      escribir(publicado, 'pagina.txt', 'ROMPE Carrito');
      const r = await volver(raiz, 1, { corregir: true });
      assert.match(r.mal, /500/);
      assert.equal(r.sigueMal, undefined);
      assert.deepEqual([r.van, r.salen], [1, [2, 3]]);
      assert.deepEqual([enVivo(), enRemoto()], [SANA, SANA]);
      assert.equal(git('rev-parse', 'main^'), punta, 'un commit nuevo hacia adelante: la historia sigue');
      assert.equal(git('diff', previa, 'main'), '');
      assert.deepEqual(
        lista().lista.map((x) => x.estado),
        ['falta', 'falta', 'falta'],
      );
      assert.equal(lista().emergencia, undefined);
      assert.match(loEscrito(raiz), /intento 1\)\. Con él salieron el 2 y el 3/);
      // Si se corta después de ponerla, al retomar no la pone dos veces
      const f = lista();
      Object.assign(f.lista[0], {
        estado: 'subiendo',
        subio: punta,
        volviendo: { detalle: 'x', entera: { a: previa, salen: [2, 3] } },
      });
      guardarFirma(raiz, 'produccion', f);
      const cabeza = git('rev-parse', 'main');
      assert.equal((await subir(raiz, 1)).sigueMal, undefined);
      assert.equal(git('rev-parse', 'main'), cabeza);
      // Y todo vuelve a subir, en orden
      hacer(1, { 'pagina.txt': `${SANA}Botón mejor\n` });
      assert.ok((await subir(raiz, 1)).arriba);
      assert.match((hacer(2, {}), (await subir(raiz, 2)).no), /choca con lo que ya está en producción/);
    },
    { cosas },
  ));

test('dañada, y encima hay algo de otra persona: no se le quita, y ahí sí es la alarma', () =>
  conTienda(
    async (t) => {
      const { raiz, carpeta, git, publicado, lista } = t;
      await subeTodo(t, ENCIMA.slice(0, 1));
      git('switch', '-q', 'main');
      escribir(carpeta, 'pagina.txt', `${SANA}Botón de Luis\n`);
      git('commit', '-qam', 'Lo de Luis');
      git('push', '-q', 'origin', 'main');
      const punta = git('rev-parse', 'main');
      escribir(publicado, 'pagina.txt', 'ROMPE Carrito');
      const r = await volver(raiz, 1, { corregir: true });
      assert.match(r.sigueMal, /no pude deshacer el commit/);
      assert.equal(lista().emergencia, 1);
      assert.equal(git('rev-parse', 'main'), punta);
      assert.equal(git('status', '--porcelain'), '');
    },
    { cosas },
  ));
