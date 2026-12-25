// Pruebas de scripts/lib/produccion.mjs: se corta con el cambio ya en la rama de producción. Estar en la rama no es
// estar desplegado, y haber empezado a volver no es haber vuelto. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { conTienda, escribir, SANA } from './tienda.mjs';
import { guardarFirma } from '../lib/firmas.mjs';
import { comoVa, subir, volver } from '../lib/produccion.mjs';

/** Mientras publica, guarda cómo quedó la firma en ese momento: es lo que habría en disco si se corta justo ahí. */
const PUBLICA_Y_RETRATA = { desplegar: 'node ../retratar.mjs && node publicar.mjs' };
const retratar = ({ raiz, base }) => {
  const firma = JSON.stringify(path.join(raiz, '.atajo', 'firmas', 'produccion.json'));
  escribir(
    base,
    'retratar.mjs',
    `import fs from 'node:fs';\nfs.copyFileSync(${firma}, '../retrato-' + fs.readdirSync('..').filter((x) => x.startsWith('retrato-')).length + '.json');\n`,
  );
};
const CON = { pide: PUBLICA_Y_RETRATA, antesDeFirmar: retratar };
/** Vuelve a ese momento, como si el programa hubiera muerto ahí. */
const seCorto = (raiz, base, cual) =>
  guardarFirma(raiz, 'produccion', {
    ...JSON.parse(fs.readFileSync(path.join(base, `retrato-${cual}.json`), 'utf8')),
    pid: 2 ** 30,
  });

test('se cortó entre el push y el despliegue: al retomar lo despliega, no lo da por arriba', () =>
  conTienda(async ({ raiz, base, publicado, hacer, enVivo, enRemoto, publicaciones, git, lista }) => {
    hacer(1, { 'pagina.txt': `${SANA}Botón\n` });
    assert.ok((await subir(raiz, 1)).arriba);
    for (const sinSaber of [false, true]) {
      // y con lo que dejó en disco una versión anterior, que no apuntaba en qué paso iba
      seCorto(raiz, base, 0);
      escribir(publicado, 'pagina.txt', SANA); // no alcanzó a salir
      const f = lista();
      if (sinSaber) {
        delete f.lista[0].paso;
        guardarFirma(raiz, 'produccion', f);
      } else assert.match(comoVa(raiz), /1\. .* · a medias: está en la rama de producción y falta desplegarlo/);
      assert.match(enRemoto(), /Botón/);
      const van = publicaciones();
      const r = await subir(raiz, 1);
      assert.ok(r.arriba, r.no ?? r.mal);
      assert.equal(publicaciones(), van + 1);
      assert.match(enVivo(), /Botón/);
      assert.equal(git('rev-list', '--count', 'main'), '2', 'sin otro commit');
    }
  }, CON));

test('si al retomar alguien ya subió algo encima, no se despliega lo que nadie ensayó junto', () =>
  conTienda(async ({ raiz, base, carpeta, publicado, hacer, enVivo, publicaciones, git, lista }) => {
    hacer(1, { 'pagina.txt': `${SANA}Botón\n` });
    assert.ok((await subir(raiz, 1)).arriba);
    seCorto(raiz, base, 0);
    escribir(publicado, 'pagina.txt', SANA);
    escribir(carpeta, 'otro.txt', 'x');
    git('add', '-A');
    git('commit', '-qm', 'otro');
    git('push', '-q', 'origin', 'main');
    const van = publicaciones();
    assert.match((await subir(raiz, 1)).espera, /quedó en main sin desplegar, y alguien subió algo encima/);
    assert.equal(publicaciones(), van);
    assert.equal(enVivo(), SANA);
    assert.equal(lista().lista[0].estado, 'espera');
  }, CON));

test('se cortó volviendo a la versión sana: al retomar termina de volver, una sola vez', () =>
  conTienda(async ({ raiz, base, publicado, hacer, enVivo, enRemoto, git, lista }) => {
    hacer(1, { 'pagina.txt': `${SANA}ROMPE\n` });
    assert.equal((await subir(raiz, 1)).van, 1);
    // El segundo retrato es del despliegue que devuelve: el commit que lo deshace ya estaba en la rama
    seCorto(raiz, base, 1);
    assert.match(comoVa(raiz), /volviendo a la versión de antes/);
    escribir(publicado, 'pagina.txt', `${SANA}ROMPE\n`);
    git('switch', '-q', 'main');
    const antes = git('rev-parse', 'main');
    const r = await subir(raiz, 1);
    assert.match(r.mal, /500/);
    assert.equal(r.van, 1, 'es el mismo daño, no otro');
    assert.equal(git('rev-parse', 'main'), antes, 'no lo deshace dos veces');
    assert.deepEqual([enVivo(), enRemoto()], [SANA, SANA]);
    assert.equal(lista().lista[0].estado, 'falta');
    // Lo mismo, quitando uno que ya estaba arriba, y con la lista cerrada
    hacer(1, { 'pagina.txt': `${SANA}Botón\n` });
    assert.ok((await subir(raiz, 1)).arriba);
    await volver(raiz, 1);
    const ultimo = fs.readdirSync(base).filter((x) => x.startsWith('retrato-')).length - 1;
    seCorto(raiz, base, ultimo);
    guardarFirma(raiz, 'produccion', { ...lista(), cerrada: { cuando: Date.now(), porque: '' } });
    escribir(publicado, 'pagina.txt', `${SANA}Botón\n`);
    assert.ok((await volver(raiz, 1)).apartada);
    assert.equal(enVivo(), SANA);
  }, CON));
