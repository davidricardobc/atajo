// Pruebas de scripts/lib/produccion.mjs: lo que no deja pasar. La tienda de práctica está en tienda.mjs.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { conTienda, escribir } from './tienda.mjs';
import { leerFirma } from '../lib/firmas.mjs';
import { empezar, queSigue, revisar, subir } from '../lib/produccion.mjs';

test('si las pruebas fallan o choca con lo que ya está, no sube nada', () =>
  conTienda(async ({ raiz, hacer, enVivo, git }) => {
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nMALA\n' });
    const antes = git('rev-parse', 'main');
    assert.match((await subir(raiz, 1)).no, /las pruebas fallan[\s\S]*la página está MALA/);
    assert.equal(git('rev-parse', 'main'), antes);
    assert.equal(git('branch', '--show-current'), 'atajo/1-poner-el-boton');
    // El 2 sale del mismo punto y cambia el mismo renglón que el 1
    git('switch', '-q', 'main');
    git('switch', '-q', '-c', 'atajo/2-cambiar-el-titulo');
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nBotón\n' });
    assert.ok((await subir(raiz, 1)).arriba);
    hacer(2, { 'pagina.txt': 'Tienda de Ana\nCarrito\nTítulo\n' });
    assert.match((await subir(raiz, 2)).no, /choca con lo que ya está en producción/);
    assert.equal(git('status', '--porcelain'), '', 'no deja nada a medias');
    assert.equal(git('branch', '--show-current'), 'atajo/2-cambiar-el-titulo');
    assert.equal(enVivo(), 'Tienda de Ana\nCarrito\nBotón\n');
  }));

test('claves, borrado de datos y cambios al despliegue no pasan callados', () =>
  conTienda(async ({ raiz, carpeta, hacer, firma, git, lista }) => {
    assert.throws(() => hacer(1, { 'config.js': `const llave = 'sk-${'a1b2c3d4'.repeat(4)}';\n` }), /lleva una clave/);
    git('switch', '-q', 'main');
    git('branch', '-D', 'atajo/1-poner-el-boton');
    assert.throws(() => hacer(1, { '.env': 'X=1\n' }), /lleva una clave \(\.env\)/);
    git('switch', '-q', 'main');
    git('branch', '-D', 'atajo/1-poner-el-boton');
    assert.match(
      hacer(1, { 'migrations/2.sql': 'ALTER TABLE pedidos ADD nota text;\nDROP TABLE clientes;\n' }).espera,
      /borra datos: «DROP TABLE clientes;»/,
    );
    assert.equal(lista().lista[0].estado, 'espera');
    assert.match(
      hacer(2, { '.github/workflows/publicar.yml': 'on: push\n' }).espera,
      /cambia cómo se despliega \(\.github\/workflows\/publicar\.yml\)/,
    );
    assert.equal(queSigue(raiz, 's1'), '', 'los dos esperan su sí: no hay más que hacer');
    assert.equal(leerFirma(raiz, 'produccion').cerrada, undefined, 'esperar no es terminar');
    git('switch', '-q', 'main');
    assert.match(
      await firma(['Publicar solo'], { tambien: ['despliegue'] }),
      /También puede: cambiar cómo se despliega\n.* Esperan tu sí: borrar datos\.\nReemplaza la lista que ya habías firmado, donde faltaba: Poner el botón y Cambiar el título/,
    );
    assert.match(
      fs.readFileSync(hacer(1, { '.github/workflows/publicar.yml': 'on: push\n' }).hoja, 'utf8'),
      /\n- Borrar datos: no está firmado\. Lo que firmó está en \S.*produccion\.json\n/,
    );
    const pasa = ['SELECT 1;', 'ALTER TABLE pedidos ADD oculto boolean;', 'UPDATE pedidos SET oculto = true;'];
    escribir(carpeta, 'migrations/3.sql', `${pasa.join('\n')}\n`);
    escribir(carpeta, 'carrito.js', "db.run('DELETE FROM carrito WHERE id = ?', id);\nconst truncated = true;\n");
    assert.ok(revisar(raiz, 1, { guardar: 'más' }).hoja);
    const bajada = 'exports.up = (k) => k.schema.createTable("n");\nexports.down = (k) => k.schema.dropTable("n");\n';
    escribir(carpeta, 'migrations/3.js', bajada);
    assert.ok(revisar(raiz, 1, { guardar: 'con su vuelta atrás' }).hoja, 'deshacerla no corre al salir');
    // En una migración no hay borrado chico: con su WHERE también espera
    escribir(carpeta, 'migrations/4.sql', 'DELETE FROM pedidos WHERE id = 3;\n');
    const espera = revisar(raiz, 1, { guardar: 'limpiar' });
    assert.match(espera.espera, /borra datos: «DELETE FROM pedidos WHERE id = 3;»/);
    assert.match(espera.salida, /sin borrar: marcar o esconder .+--tambien datos/);
    git('switch', '-q', 'main');
    assert.match(
      await firma(['Borrar los clientes de prueba, con copia'], { tambien: ['datos'] }),
      /También puede: BORRAR DATOS de producción\n/,
    );
    assert.match(
      fs.readFileSync(hacer(1, { 'migrations/4.sql': 'DROP TABLE clientes;\n' }).hoja, 'utf8'),
      /\n- Borrar datos: ella lo firmó\. Compruébalo en \S.*produccion\.json\n/,
    );
  }));

test('una migración que solo cambió de nombre corre otra vez: también espera', () =>
  conTienda(
    async ({ raiz, carpeta, git }) => {
      empezar(raiz, 1);
      git('mv', 'migrations/1.sql', 'migrations/2.sql');
      assert.match(revisar(raiz, 1, { guardar: 'otra vez' }).espera, /«DELETE FROM pedidos WHERE id = 3;»/);
      assert.equal(git('-C', carpeta, 'diff', '--name-status', 'main').slice(0, 1), 'R', 'git lo ve como el mismo');
    },
    {
      antesDeFirmar({ carpeta, git }) {
        escribir(carpeta, 'migrations/1.sql', 'DELETE FROM pedidos WHERE id = 3;\n');
        git('add', '-A');
        git('commit', '-qm', 'limpia');
        git('push', '-q', 'origin', 'main');
      },
    },
  ));

test('un archivo nuevo que no está en git se avisa: aquí las pruebas lo ven y allá no va a estar', () =>
  conTienda(async ({ raiz, carpeta, hacer }) => {
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nBotón\n' });
    escribir(carpeta, 'ayudante.mjs', 'export const x = 1;\n');
    assert.match((await subir(raiz, 1)).no, /archivos nuevos que no están en git \(ayudante\.mjs\)/);
  }));

test('se usa lo que se firmó: cambiar el proyecto después no cambia los comandos', () =>
  conTienda(
    async ({ raiz, hacer, enVivo }) => {
      hacer(1, {
        'pagina.txt': 'Tienda de Ana\nCarrito\nMALA\n',
        'package.json': JSON.stringify({ scripts: { test: 'node -e 0' } }),
      });
      const r = await subir(raiz, 1);
      assert.doesNotMatch(enVivo(), /MALA/, r.arriba);
    },
    { pide: { pruebas: 'node prueba.mjs' } },
  ));
