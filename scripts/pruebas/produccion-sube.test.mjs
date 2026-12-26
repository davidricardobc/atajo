// Pruebas de scripts/lib/produccion.mjs: subir un cambio, dañarla, volver y corregir. La tienda de práctica está en tienda.mjs.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { conTienda, escribir } from './tienda.mjs';
import { apuntarVeredicto, comoVa, queSigue, subir, volver } from '../lib/produccion.mjs';

test('un cambio revisado sube, queda sana y deja su rastro', () =>
  conTienda(async ({ raiz, hacer, enVivo, enRemoto, git, lista }) => {
    const { hoja } = hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nBotón\n' });
    const dice = fs.readFileSync(hoja, 'utf8');
    assert.match(dice, /# Poner el botón/);
    assert.match(dice, /^\+Botón$/m);
    const r = await subir(raiz, 1);
    assert.ok(r.arriba, r.no ?? r.mal);
    assert.equal(r.sigue.n, 2);
    for (const donde of [enVivo(), enRemoto()]) assert.match(donde, /Botón/);
    assert.match(
      git('log', '-1', '--format=%B'),
      /^Poner el botón\n\nSubido por Atajo con la firma del \d{4}-\d\d-\d\d\. Revisado en [0-9a-f]{7}\./,
    );
    assert.equal(git('rev-list', '--count', 'main'), '2', 'un solo commit por cambio');
    const si = fs.readFileSync(path.join(raiz, 'mis-cosas/bitacora/aprobaciones.md'), 'utf8');
    assert.match(
      si,
      /\| Subir a producción · Poner el botón · [0-9a-f]{7} \| tienda: http.* \| «firmo» \(lista firmada el .*\) \| node scripts\/produccion\.mjs volver 1 \| quedó sana \|/,
    );
    assert.doesNotMatch(si, /^\| \| \|/m, 'la fila vacía de la plantilla se va');
    assert.equal(lista().lista[0].estado, 'arriba');
    assert.match(comoVa(raiz), /1 de 2 en producción/);
    assert.match((await subir(raiz, 1)).no, /ya está/);
  }));

test('lo que el guardián avisa sin frenar le llega a la persona cuando el cambio ya salió', () =>
  conTienda(async ({ raiz, hacer, lista }) => {
    const dijo = [
      'Pasa. No encontré nada que frene.',
      '- Revisé la página y las pruebas. Aviso que no va solo en su renglón.',
      '- **Aviso:** el cupón no se vence: sigue sirviendo hasta que lo quiten.',
      'Heads-up: the lavender shows as a shade plant.',
      ...[3, 4].map((n) => `Aviso: el número ${n}`),
    ].join('\n');
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nBotón\n' }, 'pasa', dijo);
    assert.deepEqual(lista().lista[0].revisado.avisos, [
      'el cupón no se vence: sigue sirviendo hasta que lo quiten.',
      'the lavender shows as a shade plant.',
      'el número 3',
    ]);
    assert.doesNotMatch(comoVa(raiz), /Aviso del revisor/, 'todavía no ha salido');
    assert.ok((await subir(raiz, 1)).arriba);
    assert.match(
      comoVa(raiz),
      /1\. Poner el botón · arriba y sana.*\n {3}Aviso del revisor: el cupón no se vence.*\n {3}Aviso del revisor: the lav/,
    );
  }));

test('sin la revisión de ese commit exacto, no sube', () =>
  conTienda(async ({ raiz, hacer, carpeta, enVivo, lista }) => {
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nUno\n' }, '');
    assert.match((await subir(raiz, 1)).no, /el guardián no contestó en diez minutos, y sin él no sale/);
    const sha = lista().lista[0].commit;
    // Quien no abrió la hoja, no es el guardián o habla de otro commit, no cuenta
    const dice = (last_assistant_message) =>
      apuntarVeredicto(raiz, { agent_type: 'guardian', last_assistant_message, agent_transcript_path: 'no-existe' });
    assert.match(
      dice(`VEREDICTO ${sha.slice(0, 7)}: pasa`).falta,
      /sin abrir la hoja\. Léela completa y repítelo: .*cambio-1-/,
    );
    assert.match(dice('Todo se ve bien.').falta, /Falta tu veredicto/);
    assert.match(dice('VEREDICTO 1234567: pasa').falta, /con el commit que dice la hoja/);
    assert.equal(lista().lista[0].revisado, undefined);
    assert.equal(
      apuntarVeredicto(raiz, {
        agent_type: 'constructor',
        last_assistant_message: `VEREDICTO ${sha.slice(0, 7)}: pasa`,
      }),
      null,
    );
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nDos\n' }, 'no pasa');
    assert.match((await subir(raiz, 1)).no, /dijo que no pasa/);
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nTres\n' });
    escribir(carpeta, 'pagina.txt', 'Tienda de Ana\nCarrito\nCuatro\n');
    assert.match((await subir(raiz, 1)).no, /cambios sin guardar/);
    spawnSync('git', ['-C', carpeta, 'commit', '-qam', 'a última hora']);
    assert.match((await subir(raiz, 1)).no, /en su última versión/);
    assert.doesNotMatch(enVivo(), /Uno|Dos|Tres|Cuatro/);
  }));

test('si un cambio tumba producción, vuelve a la versión sana, se corrige y sube al segundo intento', () =>
  conTienda(async ({ raiz, hacer, enVivo, enRemoto, git, lista }) => {
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nBotón ROMPE\n', 'otro.txt': 'algo más\n' });
    const mal = await subir(raiz, 1);
    assert.match(mal.mal, /contestó 500/);
    assert.equal(mal.van, 1);
    for (const donde of [enVivo(), enRemoto()])
      assert.equal(donde, 'Tienda de Ana\nCarrito\n', 'producción quedó como estaba');
    assert.equal(git('branch', '--show-current'), 'atajo/1-poner-el-boton', 'queda en su rama, para corregir');
    assert.match(
      queSigue(raiz, 's1'),
      /faltan 2 de lo que firmó\. Sigue con el 1: «Poner el botón», que antes falló así: .*500/,
    );
    assert.match((await subir(raiz, 1)).no, /falta que lo revise/, 'lo corregido se revisa otra vez');
    const { hoja } = hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nBotón\n' });
    assert.match(fs.readFileSync(hoja, 'utf8'), /Antes falló: .*500/);
    const bien = await subir(raiz, 1);
    assert.ok(bien.arriba, bien.no ?? bien.mal);
    assert.equal(enVivo(), 'Tienda de Ana\nCarrito\nBotón\n');
    assert.equal(
      spawnSync('git', ['-C', lista().carpeta, 'show', 'main:otro.txt'], { encoding: 'utf8' }).stdout,
      'algo más\n',
      'lo que venía bien del primer intento también llega',
    );
    assert.match(
      fs.readFileSync(path.join(raiz, 'mis-cosas/bitacora/aprobaciones.md'), 'utf8'),
      /volvió a la versión sana \(intento 1\)[\s\S]*quedó sana al intento 2/,
    );
  }));
