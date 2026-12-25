// Pruebas del ensayo en una copia: lo que cambia mientras se ensaya, y lo que venía de antes (producción mala, un estado viejo en disco,
// una copia que sigue mostrando la versión anterior). Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { conTienda, escribir, hasta, SANA, tambien } from './tienda.mjs';
import { guardarFirma } from '../lib/firmas.mjs';
import { alOirla, comoVa, subir } from '../lib/produccion.mjs';

const CON = { copia: true };

test('mientras se ensaya todavía es tiempo de parar: «para», una firma que se acaba o producción que se daña', () =>
  conTienda(async ({ raiz, base, publicado, hacer, publicaciones, git, lista }) => {
    const antes = git('rev-parse', 'main');
    const [ruta, bueno] = [path.join(base, 'ensayar.mjs'), fs.readFileSync(path.join(base, 'ensayar.mjs'), 'utf8')];
    hacer(1, { 'pagina.txt': `${SANA}Botón\n` });
    const durante = async (haz) => {
      fs.rmSync(path.join(base, 'ensayos.txt'), { force: true });
      const subida = subir(raiz, 1);
      assert.ok(await hasta(() => fs.existsSync(path.join(base, 'ensayos.txt'))));
      await haz();
      return subida;
    };
    tambien(base, 'await new Promise((si) => setTimeout(si, 1500));');
    let r = await durante(async () =>
      assert.match((await alOirla(raiz, { prompt: 'para', session_id: 's1' })).dice, /quedó en pausa/),
    );
    assert.match(r.no, /pasó las pruebas, pero la persona pidió parar: no salió/);
    await alOirla(raiz, { prompt: 'sigue', session_id: 's1' });
    r = await durante(() => escribir(publicado, 'pagina.txt', 'ROMPE Carrito'));
    assert.match(
      r.no,
      /^OJO: tu página no está sana: .*500.*Pasó mientras se ensayaba, y no se subió nada\. Mira si la copia comparte algo/,
    );
    escribir(publicado, 'pagina.txt', SANA);
    fs.writeFileSync(ruta, bueno);
    tambien(base, "fs.appendFileSync('prueba.mjs', '// tocado');");
    r = await subir(raiz, 1);
    assert.match(r.no, /el comando dejó archivos cambiados: M prueba\.mjs/);
    git('checkout', '-q', '--', 'prueba.mjs');
    fs.writeFileSync(ruta, bueno);
    tambien(base, "execSync('git commit -q --allow-empty -m otro');");
    assert.match((await subir(raiz, 1)).no, /las ramas cambiaron mientras se ensayaba/);
    git('reset', '-q', '--hard', 'HEAD^');
    fs.writeFileSync(ruta, bueno);
    tambien(base, 'await new Promise((si) => setTimeout(si, 3000));');
    const f = lista();
    guardarFirma(raiz, 'produccion', { ...f, hasta: Date.now() + 2500 });
    assert.match((await subir(raiz, 1)).no, /la firma se (?:acabó mientras tanto: no salió|venció)/);
    assert.deepEqual(
      [publicaciones(), git('rev-parse', 'main'), git('rev-parse', 'origin/main'), lista().lista[0].intentos.length],
      [0, antes, antes, 0],
      'nada salió, y nada de esto es culpa del cambio',
    );
    guardarFirma(raiz, 'produccion', { ...lista(), hasta: Date.now() + 3600_000 });
    fs.writeFileSync(ruta, bueno);
    assert.ok((await subir(raiz, 1)).arriba, 'con lo mismo, cuando todo está bien, sale');
  }, CON));

test('lo que recupera producción también se ensaya, y no se aparta', () =>
  conTienda(async ({ raiz, base, hacer, enVivo }) => {
    const [ruta, bueno] = [path.join(base, 'ensayar.mjs'), fs.readFileSync(path.join(base, 'ensayar.mjs'), 'utf8')];
    fs.writeFileSync(
      ruta,
      bueno.replace(
        "fs.copyFileSync('pagina.txt', '../copia/pagina.txt')",
        "fs.writeFileSync('../copia/pagina.txt', 'Carrito')",
      ),
    );
    hacer(1, { 'pagina.txt': `${SANA}ROMPE NOVUELVE\n` });
    assert.ok((await subir(raiz, 1)).sigueMal);
    fs.writeFileSync(ruta, bueno);
    for (const i of [1, 2, 3]) {
      hacer(1, { 'pagina.txt': `${SANA}FALLA RECUPERA ${i}\n` });
      const r = await subir(raiz, 1);
      assert.ok(r.ensayo, r.no);
      assert.equal(r.apartada, false);
      assert.match(r.suPagina, /sigue mala desde antes/);
    }
    assert.match(comoVa(raiz), /OJO: producción quedó mala con el 1/);
    hacer(1, { 'pagina.txt': `${SANA}Botón RECUPERA\n` });
    assert.ok((await subir(raiz, 1)).arriba);
    assert.match(enVivo(), /Botón RECUPERA/);
  }, CON));

test('un estado viejo en disco no se salta el ensayo', () =>
  conTienda(async ({ raiz, hacer, git, lista, publicaciones, ensayos, enVivo }) => {
    hacer(1, { 'pagina.txt': `${SANA}FALLA\n` });
    const antes = git('rev-parse', 'main');
    const corte = (mas) => {
      git('switch', '-q', 'main');
      git('merge', '-q', '--squash', 'atajo/1-poner-el-boton');
      git('commit', '-qm', 'Poner el botón');
      const f = lista();
      Object.assign(f.lista[0], { antes, ...mas(git('rev-parse', 'HEAD')) });
      guardarFirma(raiz, 'produccion', { ...f, sube: 1, pid: 2 ** 30, desde: Date.now() });
    };
    // Se cortó corriendo las pruebas, y se cortó antes del push
    for (const mas of [() => ({}), (subio) => ({ estado: 'subiendo', subio })]) {
      corte(mas);
      const r = await subir(raiz, 1);
      assert.ok(r.ensayo, r.no ?? r.arriba);
      assert.deepEqual(
        [git('rev-parse', 'main'), git('rev-parse', 'origin/main'), publicaciones(), enVivo()],
        [antes, antes, 0, SANA],
      );
      hacer(1, { 'pagina.txt': `${SANA}FALLA otra vez\n` });
    }
    assert.equal(ensayos().length, 2);
  }, CON));

test('si la firma trae una página que dice el commit, la copia también lo tiene que decir', () =>
  conTienda(async ({ raiz, base, sana, hacer, lista, publicaciones, ensayos }) => {
    // La copia contesta bien, pero sigue mostrando la versión de antes: con eso no se sabe nada de este cambio
    guardarFirma(raiz, 'produccion', { ...lista(), sale: `${sana[0].url}version` });
    hacer(1, { 'pagina.txt': `${SANA}Botón\n` });
    let r = await subir(raiz, 1);
    assert.ok(r.ensayo, r.no);
    assert.match(r.mal, /en 15 minutos no salió la versión nueva/);
    assert.equal(publicaciones(), 0);
    // Aquí la copia y producción dicen la suya
    fs.appendFileSync(
      path.join(base, 'ensayar.mjs'),
      "\nfs.appendFileSync('../copia/pagina.txt', git('rev-parse HEAD'));\n",
    );
    guardarFirma(raiz, 'produccion', { ...lista(), desplegar: 'node ../publicar-con-version.mjs' });
    escribir(
      base,
      'publicar-con-version.mjs',
      "import fs from 'node:fs';\nimport { execSync } from 'node:child_process';\nfs.writeFileSync('../publicado/pagina.txt', fs.readFileSync('pagina.txt', 'utf8') + execSync('git rev-parse HEAD'));\n",
    );
    hacer(1, { 'pagina.txt': `${SANA}Botón mejor\n` });
    r = await subir(raiz, 1);
    assert.ok(r.arriba, r.no ?? r.mal);
    assert.equal(ensayos().length, 2);
  }, CON));
