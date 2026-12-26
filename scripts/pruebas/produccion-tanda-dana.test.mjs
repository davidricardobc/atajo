// Pruebas de scripts/lib/produccion/tanda.mjs: una tanda que daña producción, o que se corta a la mitad. Vuelve completa
// a la versión sana. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { conTienda, escribir, SANA } from './tienda.mjs';
import { conTres, contesta, estados, hacerLosTres } from './tanda-ayuda.mjs';
import { guardarFirma } from '../lib/firmas.mjs';
import { empezar, revisar, subir } from '../lib/produccion.mjs';

test('juntos dañan producción: vuelve completa, todos se revisan otra vez y desde ahí van de a uno', () =>
  conTienda(
    async (t) => {
      contesta(t, hacerLosTres(t, { malo: 2, mal: 'ROMPE' }), ['pasa', 'pasa', 'pasa']); // sin copia: solo se ve en vivo
      const r = await subir(t.raiz, 3);
      assert.deepEqual([r.juntos, r.sigueMal], [[1, 2, 3], undefined]);
      assert.deepEqual([t.enVivo(), t.enRemoto()], [SANA, SANA]);
      assert.deepEqual(estados(t), ['falta', 'falta', 'falta']);
      assert.ok(t.lista().lista.every((c) => !c.revisado && !c.hoja && !c.intentos.length && !c.con));
      assert.match((await subir(t.raiz, 3)).no, /van de a uno: sube primero el 1/);

      const uno = revisarSolo(t, 1);
      assert.match(fs.readFileSync(uno.hoja, 'utf8'), /Antes falló: .*500/);
      contesta(t, [uno], ['pasa']);
      const primero = await subir(t.raiz, 1);
      assert.ok(primero.arriba, primero.no ?? primero.mal);
      const dos = t.hacer(2, { 'pagina.txt': `${SANA}renglón 1\nrenglón 2\n` }, '');
      contesta(t, [dos], ['pasa']);
      assert.ok((await subir(t.raiz, 2)).arriba);
      assert.equal(t.enVivo(), `${SANA}renglón 1\nrenglón 2\n`);
    },
    conTres({ copia: false }),
  ));
function revisarSolo(t, n) {
  empezar(t.raiz, n);
  return revisar(t.raiz, n);
}

test('se cortó a la mitad: al correrlo otra vez termina la tanda completa, saliendo o volviendo', () =>
  conTienda(
    async (t) => {
      const firma = path.join(t.raiz, '.atajo', 'firmas', 'produccion.json');
      escribir(
        t.base,
        'retratar.mjs',
        `import fs from 'node:fs';\nfs.copyFileSync(${JSON.stringify(firma)}, '../retrato.json');\n`,
      );
      /** Como si el programa hubiera muerto justo antes de la última publicación. */
      const seCorto = () => {
        const f = JSON.parse(fs.readFileSync(path.join(t.base, 'retrato.json'), 'utf8'));
        guardarFirma(t.raiz, 'produccion', { ...f, pid: 2 ** 30 });
        return f.lista[2];
      };
      contesta(t, hacerLosTres(t), ['pasa', 'pasa', 'pasa']);
      assert.ok((await subir(t.raiz, 3)).arriba);
      assert.deepEqual([seCorto().con.length, estados(t)], [2, ['falta', 'falta', 'subiendo']]);
      escribir(t.publicado, 'pagina.txt', SANA); // estaba en la rama, y no alcanzó a salir
      const r = await subir(t.raiz, 3);
      assert.deepEqual([Boolean(r.arriba), r.salieron], [true, [1, 2]], r.no ?? r.mal);
      assert.deepEqual([estados(t), t.git('rev-list', '--count', 'main')], [['arriba', 'arriba', 'arriba'], '4']);
      assert.match(t.enVivo(), /renglón 3/);

      await t.firma(['Cuatro', 'Cinco', 'Seis']); // otra lista, que sí daña: se corta mientras vuelve
      contesta(t, hacerLosTres(t, { malo: 2, mal: 'ROMPE' }), ['pasa', 'pasa', 'pasa']);
      const sana = t.enVivo();
      assert.deepEqual((await subir(t.raiz, 3)).juntos, [1, 2, 3]);
      assert.ok(seCorto().volviendo);
      assert.deepEqual((await subir(t.raiz, 3)).juntos, [1, 2, 3]);
      assert.deepEqual([t.enVivo(), estados(t), t.lista().emergencia], [sana, ['falta', 'falta', 'falta'], undefined]);
    },
    conTres({ copia: false, pide: { desplegar: 'node ../retratar.mjs && node publicar.mjs' } }),
  ));
