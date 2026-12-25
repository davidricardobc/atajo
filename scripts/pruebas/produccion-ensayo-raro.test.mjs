// Pruebas del ensayo en una copia: por dónde podría llegar a producción algo que no lo pasó. Un corte a la mitad, un comando que hace otra
// cosa, una copia que no es copia. Lo demás está en produccion-ensayo-tiempo.test.mjs. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { conTienda, escribir, hasta, SANA, tambien } from './tienda.mjs';
import { guardarFirma, leerFirma } from '../lib/firmas.mjs';
import { alEmpezar, alOirla, empezar, subir } from '../lib/produccion.mjs';

const vivo = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const CON = { copia: true };

for (const conRemoto of [true, false]) {
  test(`se cortó ensayando${conRemoto ? '' : ', en un proyecto sin remoto'}: el cambio no queda en la rama de producción ni se va con el siguiente`, () =>
    conTienda(async ({ raiz, base, hacer, enVivo, enLaCopia, ensayos, publicaciones, git, lista, firma }) => {
      if (!conRemoto) {
        git('remote', 'remove', 'origin');
        await firma();
      }
      const antes = git('rev-parse', 'main');
      hacer(1, { 'uno.txt': 'el uno\n', 'pagina.txt': `${SANA}FALLA\n` });
      // Producción avanza: lo que se ensaya ya no es igual a la rama, y se ensaya suelto. Es el caso más enredado para volver
      git('switch', '-q', 'main');
      escribir(path.join(base, 'tienda'), 'otro.txt', 'de otra persona\n');
      git('add', '-A');
      git('commit', '-qm', 'otro');
      if (conRemoto) git('push', '-q', 'origin', 'main');
      const avanzo = git('rev-parse', 'main');
      assert.notEqual(avanzo, antes);
      const bueno = fs.readFileSync(path.join(base, 'ensayar.mjs'), 'utf8');
      tambien(
        base,
        "fs.writeFileSync('../ensayando.txt', String(process.pid)); await new Promise((si) => setTimeout(si, 60000));",
      );
      const programa = spawn(
        process.execPath,
        [fileURLToPath(new URL('../produccion.mjs', import.meta.url)), 'subir', '1', '--raiz', raiz],
        { stdio: 'ignore' },
      );
      const marca = path.join(base, 'ensayando.txt');
      assert.ok(await hasta(() => fs.existsSync(marca) && fs.readFileSync(marca, 'utf8')), 'llegó a ensayar');
      assert.equal(git('rev-parse', 'main'), avanzo, 'mientras se ensaya, la rama de producción está donde estaba');
      assert.match(alEmpezar(raiz, 's1'), /El 1 se está probando en este momento: todavía no ha salido/);
      assert.throws(() => empezar(raiz, 2), /van de a uno/);
      assert.match(
        (await alOirla(raiz, { prompt: 'para', session_id: 's1' })).dice,
        /El 1 se estaba probando: termina la prueba y no sale/,
      );
      await alOirla(raiz, { prompt: 'sigue', session_id: 's1' });
      const [comando, cerrado] = [
        Number(fs.readFileSync(marca, 'utf8')),
        new Promise((si) => {
          programa.on('close', si);
        }),
      ];
      programa.kill('SIGKILL');
      await cerrado;
      try {
        process.kill(comando, 'SIGKILL');
      } catch {
        /* se fue con él */
      }
      await hasta(() => !vivo(comando));
      fs.writeFileSync(path.join(base, 'ensayar.mjs'), bueno);

      assert.deepEqual([lista().sube, lista().lista[0].estado, git('branch', '--show-current')], [1, 'falta', '']);
      // Lo primero que se hace después es el otro cambio: sale solo, sin el que no pasó
      hacer(2, { 'dos.txt': 'el dos\n' });
      assert.ok((await subir(raiz, 2)).arriba);
      assert.equal(git('ls-tree', '--name-only', 'main', 'uno.txt'), '');
      assert.doesNotMatch(enVivo(), /FALLA/);
      const van = publicaciones();
      const r = await subir(raiz, 1);
      assert.ok(r.ensayo, r.no ?? r.arriba);
      assert.match(enLaCopia(), /FALLA/);
      assert.equal(publicaciones(), van);
      assert.equal(ensayos().length, 3);
      assert.equal(enVivo(), SANA);
    }, CON));
}

test('un comando de ensayar que se queda pegado se corta a su tiempo, con todo lo que abrió', () =>
  conTienda(async ({ raiz, base, hacer, publicaciones }) => {
    hacer(1, { 'pagina.txt': `${SANA}Botón\n` });
    tambien(
      base,
      "const { spawn } = await import('node:child_process'); const hijo = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'inherit' }); fs.writeFileSync('../pids.txt', process.pid + ' ' + hijo.pid); setInterval(() => {}, 1000);",
    );
    process.env.ATAJO_ENSAYO_TOPE = '15000';
    const empieza = Date.now();
    let r;
    try {
      r = await subir(raiz, 1);
    } finally {
      delete process.env.ATAJO_ENSAYO_TOPE;
    }
    assert.ok(r.ensayo, r.no);
    assert.match(r.mal, /^el comando de ensayar falló\n[^]*Se pasó de 15 minutos y lo paré/);
    assert.ok(Date.now() - empieza < 180_000);
    const pids = fs.readFileSync(path.join(base, 'pids.txt'), 'utf8').split(' ').map(Number);
    assert.equal(pids.length, 2);
    assert.ok(await hasta(() => !pids.some(vivo), 15_000), 'no quedó nada corriendo');
    assert.equal(publicaciones(), 0);
  }, CON));

test('si el comando falla, no dice dónde quedó o la copia manda a producción, no pasó', () =>
  conTienda(async ({ raiz, base, sana, hacer, enVivo, publicaciones }) => {
    const [ruta, bueno] = [path.join(base, 'ensayar.mjs'), fs.readFileSync(path.join(base, 'ensayar.mjs'), 'utf8')];
    const prueba = async (n, texto) => {
      hacer(n, { 'pagina.txt': `${SANA}${texto}\n` });
      return subir(raiz, n);
    };
    tambien(base, "console.error('clave: sk-" + 'a1b2c3d4'.repeat(4) + "'); process.exit(3);"); // la copia contesta bien, pero el comando dijo que no
    let r = await prueba(1, 'uno');
    assert.ok(r.ensayo, r.no);
    assert.match(r.mal, /^el comando de ensayar falló\n/);
    assert.doesNotMatch(r.mal, /sk-/, 'un renglón con una clave no se copia');
    fs.writeFileSync(ruta, "console.log('listo');\n");
    r = await prueba(1, 'dos');
    assert.match(
      r.mal,
      /^el comando de ensayar no dijo en qué dirección quedó la copia[^]*\nLo que dijo el comando:\nlisto$/,
    );
    // La copia contesta «Carrito», pero porque manda a la tienda de verdad
    fs.writeFileSync(ruta, bueno);
    r = await prueba(1, `MANDA ${sana[0].url}`);
    assert.match(r.mal, /no se queda en la copia: manda a 127\.0\.0\.1:\d+/);
    assert.ok(r.apartada);
    assert.equal(publicaciones(), 0);
    assert.equal(enVivo(), SANA);
  }, CON));

test('un comando de ensayar que en realidad sube a producción: se para la lista, no se repite', () =>
  conTienda(
    async ({ raiz, base, carpeta, hacer, publicaciones, ensayos, git }) => {
      // El propio cambio vuelve «npm run copia» el comando de producción
      hacer(1, {
        'package.json': JSON.stringify({ scripts: { test: 'node prueba.mjs', copia: 'node publicar.mjs' } }),
      });
      let r = await subir(raiz, 1);
      assert.match(r.espera, /el comando de ensayar va a producción \(es el mismo comando de producción\)/);
      assert.equal(publicaciones(), 0);
      assert.equal(git('branch', '--show-current'), 'atajo/1-poner-el-boton');
      // Y este empuja a la rama de producción por su cuenta
      const f = leerFirma(raiz, 'produccion');
      delete f.ensayoNo;
      guardarFirma(raiz, 'produccion', { ...f, ensayar: 'node ../ensayar.mjs' });
      tambien(base, "execSync('git push -q origin HEAD:main');");
      hacer(2, { 'pagina.txt': `${SANA}Título\n` });
      r = await subir(raiz, 2);
      assert.match(r.espera, /subió el cambio a main, que es producción\. Hay que firmar otra vez/);
      assert.equal(publicaciones(), 0);
      empezar(raiz, 2);
      assert.match((await subir(raiz, 2)).espera, /Hay que firmar otra vez/);
      assert.equal(ensayos().length, 1, 'no se corre otra vez');
      assert.ok(carpeta);
    },
    {
      pide: { ensayar: 'npm run copia' },
      antesDeFirmar: ({ carpeta, git }) => {
        escribir(
          carpeta,
          'package.json',
          JSON.stringify({ scripts: { test: 'node prueba.mjs', copia: 'node ../ensayar.mjs' } }),
        );
        git('commit', '-qam', 'copia');
        git('push', '-q', 'origin', 'main');
      },
    },
  ));

test('si producción avanzó desde la revisión, se ensaya lo que de verdad va a salir', () =>
  conTienda(async ({ raiz, carpeta, hacer, enLaCopia, enVivo, ensayos, git }) => {
    const { commit } = hacer(1, { 'nota.txt': 'uno\n' });
    git('switch', '-q', 'main');
    escribir(carpeta, 'pagina.txt', `${SANA}De otra persona\n`);
    git('commit', '-qam', 'otro');
    git('push', '-q', 'origin', 'main');
    assert.ok((await subir(raiz, 1)).arriba);
    assert.match(enLaCopia(), /De otra persona/);
    assert.match(enVivo(), /De otra persona/);
    assert.equal(ensayos()[0].rama, 'suelto', 'nunca desde la rama de producción');
    assert.notEqual(ensayos()[0].commit, commit);
    assert.equal(ensayos()[0].commit, git('rev-parse', 'main'), 'el mismo commit que salió');
  }, CON));
