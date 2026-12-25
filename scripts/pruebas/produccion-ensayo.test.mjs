// Pruebas del ensayo en una copia (scripts/lib/produccion.mjs y ensayo.mjs): lo que sale, lo que no y cómo se firma. La tienda de práctica
// y su copia están en tienda.mjs. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { escribioFirmo } from './ayuda.mjs';
import { conTienda, escribir, SANA } from './tienda.mjs';
import { firmar, guardarFirma, leerFirma } from '../lib/firmas.mjs';
import { alEmpezar, comoVa, estaListo, proponer, queSigue, subir } from '../lib/produccion.mjs';

/** Corre un programa del kit sin esperarlo de frente: las tiendas contestan desde este mismo proceso. */
const consola = (programa, raiz, argumentos) =>
  new Promise((si) => {
    execFile(
      process.execPath,
      [fileURLToPath(new URL(`../${programa}`, import.meta.url)), ...argumentos, '--raiz', raiz],
      { env: { ...process.env, CLAUDE_CODE_SESSION_ID: 's1' } },
      (e, sale, error) => si({ codigo: e?.code ?? 0, texto: sale || error }),
    );
  });

test('la copia está sana: el cambio sale, y se ensayó lo mismo que se revisó, sin mover la rama de producción', () =>
  conTienda(
    async ({ raiz, hacer, enVivo, enRemoto, enLaCopia, ensayos, publicaciones, git }) => {
      const antes = git('rev-parse', 'main');
      const { commit } = hacer(1, { 'pagina.txt': `${SANA}Botón\n` });
      const r = await subir(raiz, 1);
      assert.ok(r.arriba, r.no ?? r.mal);
      assert.deepEqual(ensayos(), [{ commit, rama: 'atajo/1-poner-el-boton', main: antes }]);
      for (const donde of [enLaCopia(), enVivo(), enRemoto()]) assert.match(donde, /Botón/);
      assert.equal(publicaciones(), 1);
      assert.equal(git('rev-list', '--count', 'main'), '2', 'un solo commit, como siempre');
      assert.equal(git('branch', '--show-current'), 'main');
    },
    { copia: true },
  ));

test('la copia se daña: producción no se toca, se corrige y sale', () =>
  conTienda(
    async ({ raiz, hacer, enVivo, enRemoto, publicaciones, git, lista, urlCopia }) => {
      const antes = git('rev-parse', 'main');
      hacer(1, { 'pagina.txt': `${SANA}Botón ROMPE\n` });
      const r = await subir(raiz, 1);
      assert.ok(r.ensayo);
      assert.equal(r.van, 1);
      assert.equal(r.suPagina, '');
      assert.ok(r.mal.startsWith(`${urlCopia}/ contestó 500`), r.mal);
      assert.match(r.mal, /Lo que dijo el comando:\n[^]*Quedó en http/);
      assert.equal(publicaciones(), 0, 'ni se llamó el comando que publica');
      assert.deepEqual(
        [git('rev-parse', 'main'), git('rev-parse', 'origin/main'), enVivo(), enRemoto()],
        [antes, antes, SANA, SANA],
      );
      assert.deepEqual([git('branch', '--show-current'), git('status', '--porcelain')], ['atajo/1-poner-el-boton', '']);
      assert.match(comoVa(raiz), /1\. Poner el botón · falta · no pasó el ensayo una vez\n/);
      assert.doesNotMatch(comoVa(raiz), /la dañó/);
      assert.match(
        queSigue(raiz, 's1'),
        /Sigue con el 1: «Poner el botón», que antes falló así: en el ensayo, http.*500/,
      );
      assert.match(alEmpezar(raiz, 's1'), /no pasó el ensayo una vez/);
      const [diario] = fs.readdirSync(path.join(raiz, 'mis-cosas/bitacora/diario')).slice(-1);
      assert.match(
        fs.readFileSync(path.join(raiz, 'mis-cosas/bitacora/diario', diario), 'utf8'),
        /Ensayo \(tienda\): Poner el botón · no pasó \(intento 1\), y producción no se tocó\./,
      );
      assert.ok(
        !fs.existsSync(path.join(raiz, 'mis-cosas/bitacora/aprobaciones.md')) ||
          !/Poner el botón/.test(fs.readFileSync(path.join(raiz, 'mis-cosas/bitacora/aprobaciones.md'), 'utf8')),
        'no subió: no va en lo que subió',
      );

      assert.match((await subir(raiz, 1)).no, /falta que lo revise/, 'lo corregido se revisa otra vez');
      const { hoja } = hacer(1, { 'pagina.txt': `${SANA}Botón\n` });
      assert.match(fs.readFileSync(hoja, 'utf8'), /- Antes falló: en el ensayo, http.*500/);
      assert.ok((await subir(raiz, 1)).arriba);
      assert.match(enVivo(), /Botón/);
      assert.equal(lista().lista[0].intentos.length, 1);
    },
    { copia: true },
  ));

test('tres ensayos malos: queda apartado y sigue el próximo. Si además dañó producción, se cuenta aparte', () =>
  conTienda(
    async ({ raiz, hacer, enVivo, publicaciones, base }) => {
      for (const i of [1, 2, 3]) {
        hacer(1, { 'pagina.txt': `${SANA}FALLA ${i}\n` });
        const r = await subir(raiz, 1);
        assert.ok(r.ensayo);
        assert.deepEqual([r.van, r.apartada], [i, i === 3]);
      }
      assert.equal(publicaciones(), 0);
      assert.match(comoVa(raiz), /1\. Poner el botón · apartada: no pasó el ensayo 3 veces; la última: http/);
      assert.match(queSigue(raiz, 's1'), /falta uno .* Sigue con el 2/);
      // En la copia se ve bien y en producción no: pasa cuando no son iguales
      const ensayar = path.join(base, 'ensayar.mjs');
      const siempreBien = fs.readFileSync(ensayar, 'utf8');
      hacer(2, { 'pagina.txt': `${SANA}FALLA\n` });
      assert.equal((await subir(raiz, 2)).van, 1);
      fs.writeFileSync(
        ensayar,
        siempreBien.replace(
          "fs.copyFileSync('pagina.txt', '../copia/pagina.txt')",
          "fs.writeFileSync('../copia/pagina.txt', 'Carrito')",
        ),
      );
      for (const van of [2, 3]) {
        hacer(2, { 'pagina.txt': `${SANA}ROMPE ${van}\n` });
        const r = await subir(raiz, 2);
        assert.ok(!r.ensayo);
        assert.deepEqual([r.van, r.ensayos, r.apartada], [van, 1, van === 3]);
      }
      assert.equal(enVivo(), SANA);
      assert.match(
        comoVa(raiz),
        /2\. Cambiar el título · apartada: no pasó el ensayo una vez y dañó producción 2 veces; lo último: http/,
      );
    },
    { copia: true },
  ));

test('la copia no puede ser producción: ni al proponer ni en lo que imprime el comando', () =>
  conTienda(
    async ({ raiz, carpeta, sana, hacer, enVivo, enRemoto, publicaciones, ensayos, lista }) => {
      const falta = async (pide) =>
        (
          await estaListo(carpeta, {
            sana,
            desplegar: 'node publicar.mjs',
            pruebas: 'node prueba.mjs',
            ensayar: 'node ../ensayar.mjs',
            ...pide,
          })
        ).falta.join('\n');
      const puerto = new URL(sana[0].url).port;
      for (const copia of [sana[0].url, `http://localhost:${puerto}/copia`])
        assert.match(await falta({ copia }), /es la misma dirección de producción: tiene que ser otra/);
      assert.equal(
        (
          await proponer(raiz, carpeta, ['x'], {
            sana,
            desplegar: 'node publicar.mjs',
            pruebas: 'node prueba.mjs',
            ensayar: 'node ../ensayar.mjs',
            copia: sana[0].url,
            sesion: 's1',
          })
        ).bloque,
        undefined,
      );
      assert.equal(leerFirma(raiz, 'pendiente'), null, 'no queda nada por firmar');
      assert.match(
        await falta({ ensayar: 'node publicar.mjs' }),
        /el ensayo no puede ir a producción: es el mismo comando/,
      );
      assert.match(await falta({ ensayar: 'npx vercel --prod' }), /«npx vercel --prod» sale a producción/);
      assert.match(
        await falta({ ensayar: '', copia: 'https://copia.dev' }),
        /necesita el comando que pone el cambio ahí/,
      );
      assert.match(await falta({ sana: [{ url: sana[0].url }] }), /no hay cómo reconocer la copia/);
      assert.equal(await falta({}), '');
      // El comando firmado dice que quedó en la misma página de producción
      hacer(1, { 'pagina.txt': `${SANA}Botón\n` });
      const r = await subir(raiz, 1);
      assert.match(r.espera, /la copia resultó ser la misma dirección de producción \(http.*Hay que firmar otra vez/);
      assert.deepEqual([publicaciones(), enVivo(), enRemoto()], [0, SANA, SANA]);
      assert.equal(lista().lista[0].estado, 'espera');
      // Con esa firma no se vuelve a correr: ni ese ni los demás
      hacer(2, { 'pagina.txt': `${SANA}Título\n` });
      assert.match((await subir(raiz, 2)).espera, /misma dirección de producción/);
      assert.equal(ensayos().length, 0);
      assert.equal(publicaciones(), 0);
    },
    {
      pide: { ensayar: "node -e \"console.log(require('fs').readFileSync('../suya.txt', 'utf8'))\"" },
      antesDeFirmar: ({ base, sana }) => fs.writeFileSync(path.join(base, 'suya.txt'), `Quedó en ${sana[0].url}`),
    },
  ));

test('sin copia, y con una firma vieja guardada en disco, se porta como antes', () =>
  conTienda(async ({ raiz, hacer, enVivo, ensayos, publicaciones, lista }) => {
    const vieja = lista();
    for (const k of ['ensayar', 'copia']) {
      assert.equal(vieja[k], '');
      delete vieja[k];
    }
    guardarFirma(raiz, 'produccion', vieja);
    assert.match(comoVa(raiz), /1\. Poner el botón · falta\n/);
    hacer(1, { 'pagina.txt': `${SANA}ROMPE\n` });
    const mal = await subir(raiz, 1);
    assert.equal(mal.van, 1);
    assert.ok(!mal.ensayo);
    assert.equal(publicaciones(), 2, 'subió y volvió');
    assert.match(comoVa(raiz), /falta · la dañó una vez y volvió\n/);
    hacer(1, { 'pagina.txt': `${SANA}Botón\n` });
    assert.ok((await subir(raiz, 1)).arriba);
    assert.match(enVivo(), /Botón/);
    assert.equal(ensayos().length, 0);
  }));

test('lo que se firma dice los pasos y con qué se ensaya; la consola lo cuenta, en los dos idiomas', () =>
  conTienda(
    async ({ raiz, carpeta, firma, sana, hacer, git, urlCopia }) => {
      assert.match(
        await firma(),
        /\nCada cambio: prueba, revisión, ensayo en una copia, producción\nSe prueba con: node prueba\.mjs\nSe ensaya con: node \.\.\/ensayar\.mjs\nLa copia se abre en: la dirección que diga ese comando\nSube con: .*\nEstá sana si: .*\nSi no pasa el ensayo: no sale, y tu página sigue igual\nSi un cambio la daña: /,
      );
      assert.match(await firma(undefined, { copia: urlCopia }), new RegExp(`\\nLa copia se abre en: ${urlCopia}\\n`));
      const con = ['--sana', sana[0].url, '--dice', 'Carrito', '--desplegar', 'node publicar.mjs'];
      let r = await consola('firma.mjs', raiz, ['listo', carpeta, ...con]);
      assert.equal(r.codigo, 0);
      assert.match(
        r.texto,
        /^Se puede llevar hasta producción\..*\nNo pude ver si la rama está protegida: el repositorio no está en GitHub\. Si la trabaja más gente, va por PR \(--por-pr\)\.\nNo hay dónde ensayar: cada cambio saldría directo a producción\. Podría ser así: --ensayar .*\nAntes de proponerlo, confirma que esa copia no escribe en la base de datos de producción\.\n$/,
      );
      r = await consola('firma.mjs', raiz, ['listo', carpeta]);
      assert.equal(r.codigo, 1);
      assert.match(r.texto, /^Todavía no se puede firmar[^]*\nNo hay dónde ensayar/);
      assert.match(
        (await consola('firma.mjs', raiz, ['listo', carpeta, ...con, '--ensayar', 'node ../ensayar.mjs'])).texto,
        /\nSe ensaya con: node \.\.\/ensayar\.mjs\n$/,
      );
      assert.match(
        (await consola('firma.mjs', raiz, ['listo', carpeta, ...con, '--ensayar', 'x', '--copia', 'copia.dev'])).texto,
        /«copia\.dev» no es una dirección/,
      );

      hacer(1, { 'pagina.txt': `${SANA}FALLA\n` });
      r = await consola('produccion.mjs', raiz, ['subir', '1']);
      assert.equal(r.codigo, 1);
      assert.match(
        r.texto,
        /^El 1 no pasó el ensayo: http\S+ contestó 500[^]*\nTu página sigue igual\. Corrígelo en su rama, .*\(intento 2 de 3\)\.\n$/,
      );

      escribir(raiz, '.claude/skills/kickoff/SKILL.md', '---\nname: kickoff\n---\n'); // con esto, el kit está en inglés
      r = await consola('firma.mjs', raiz, [
        'production',
        carpeta,
        'The button',
        ...con,
        '--ensayar',
        'node ../ensayar.mjs',
      ]);
      // Volver a proponer exige estar en la rama de producción
      assert.match(r.texto, /move it to main/);
      git('switch', '-q', 'main');
      assert.match(
        (await consola('firma.mjs', raiz, ['production', carpeta, 'The button', ...con])).texto,
        /\nEach change: test, review, production\n[^]*\nNo copy to rehearse on: each change goes straight to production\n/,
      );
      r = await consola('firma.mjs', raiz, [
        'production',
        carpeta,
        'The button',
        ...con,
        '--ensayar',
        'node ../ensayar.mjs',
      ]);
      assert.match(
        r.texto,
        /^Show them this now.*end your turn there\. Nothing gets built.*before they type "I sign":\n\n/,
        'la firma va antes de construir',
      );
      assert.match(
        r.texto,
        /\nEach change: test, review, rehearsal on a copy, production\n[^]*\nRehearsed with: node \.\.\/ensayar\.mjs\nThe copy opens at: the address that command gives\n[^]*\nIf it doesn't pass the rehearsal: it doesn't go out, and your page stays the same\n/,
      );
      assert.match(
        (await consola('firma.mjs', raiz, ['ready', carpeta, ...con])).texto,
        /\nThere's nowhere to rehearse: each change would go straight to production\. It could be like this: --ensayar/,
      );
      assert.match(
        (await consola('produccion.mjs', raiz, ['status'])).texto,
        /· to do · didn't pass the rehearsal once\n/,
      );
      assert.equal(
        firmar(raiz, { sesion: 's1', palabras: 'firmo', conversacion: escribioFirmo() }, { entrada: 'cli' }).clase,
        'produccion',
      );
      hacer(1, { 'pagina.txt': `${SANA}FALLA otra\n` });
      assert.match(
        (await consola('produccion.mjs', raiz, ['ship', '1'])).texto,
        /^1 didn't pass the rehearsal: http\S+ answered 500[^]*What the command said:[^]*\nYour page is the same as before\. Fix it .*\(attempt 2 of 3\)\.\n$/,
      );
    },
    { copia: true },
  ));
