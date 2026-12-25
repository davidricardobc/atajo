// Pruebas de una lista firmada «por PR»: nada llega a producción, cada cambio queda como un PR con su evidencia.
// El GitHub es de mentira (gh-de-mentira.mjs) y el remoto rechaza cualquier push a la rama de producción.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { conTienda, SANA } from './tienda.mjs';
import { firmar, guardarFirma } from '../lib/firmas.mjs';
import { loQueHizo, loQueImporta } from '../lib/produccion/por-pr.mjs';
import { cuerpoDelPr, paraElEquipo, repoDeGitHub } from '../lib/github.mjs';
import {
  alEmpezar,
  alOirla,
  comoVa,
  empezar,
  estaListo,
  proponer,
  queSigue,
  subir,
  volver,
} from '../lib/produccion.mjs';

const PR = 'https://github.com/ana/tienda/pull/';

test('cada cambio queda en su PR, desde lo último de producción, y la rama de producción no se toca', () =>
  conTienda(
    async (t) => {
      const { raiz, carpeta, hacer, enVivo, enRemoto, publicaciones, empujes, pedidos, gitHub, git, lista } = t;
      const antes = git('rev-parse', 'main');
      const { commit } = hacer(
        1,
        { 'uno.txt': 'el uno\n' },
        'pasa',
        `Miré ${path.join(carpeta, 'uno.txt')} y quien lo usa.\nclave: sk-${'a1b2c3d4'.repeat(4)}`,
        `Puse el botón en ${path.join(carpeta, 'uno.txt')}: 3 de 3.`,
      );
      assert.equal(
        git('log', '-1', '--format=%B', commit),
        'Puse el botón en uno.txt: 3 de 3.',
        'el commit también sale',
      );
      let r = await subir(raiz, 1);
      assert.equal(r.pr, `${PR}1`, r.no);
      assert.equal(r.sigue.n, 2);
      // El revisor lo devuelve una vez: el PR lo cuenta, porque es lo que le dice a la persona que alguien sí miró
      const devuelto = hacer(
        2,
        { 'dos.txt': 'el dos, mal\n' },
        'no pasa',
        `Falla con ${path.join(carpeta, 'dos.txt')} vacío.`,
      );
      assert.match((await subir(raiz, 2)).no, /el guardián dijo que no pasa/);
      hacer(2, { 'dos.txt': 'el dos\n' });
      assert.equal(git('merge-base', 'main', 'atajo/2-cambiar-el-titulo'), antes, 'no va encima del anterior');
      r = await subir(raiz, 2);
      assert.equal(r.pr, `${PR}2`, r.no);

      assert.deepEqual(empujes(), ['refs/heads/atajo/1-poner-el-boton', 'refs/heads/atajo/2-cambiar-el-titulo']);
      assert.deepEqual(
        [git('rev-parse', 'main'), git('rev-parse', 'origin/main'), enVivo(), enRemoto(), publicaciones()],
        [antes, antes, SANA, SANA, 0],
      );
      assert.equal(git('rev-parse', 'origin/atajo/1-poner-el-boton'), commit, 'el commit que se revisó, ese mismo');
      for (const p of pedidos()) {
        assert.match(p.slice(0, 2).join(' '), /^(?:api repos\S+|pr (?:list|create))$/);
        assert.ok(!p.some((x) => /admin|merge|approve|-X|--method/.test(x)), p.join(' '));
      }

      const [uno, dos] = gitHub().prs;
      assert.deepEqual([uno.titulo, uno.rama, uno.base], ['Poner el botón', 'atajo/1-poner-el-boton', 'main']);
      assert.match(
        uno.cuerpo,
        /^Lo preparó un agente y lo revisó otro\. Falta la revisión de una persona\.\n\n## Qué cambia\n\nPoner el botón\n\nEn palabras del agente que lo hizo:\n\n> Puse el botón en uno\.txt: 3 de 3\.\n\n- `uno\.txt`\n/,
      );
      assert.match(
        uno.cuerpo,
        new RegExp(`\`node prueba\\.mjs\` pasa, junto a lo último de \`main\` \\(${antes.slice(0, 7)}\\)`),
      );
      assert.match(uno.cuerpo, /No se ensayó en una copia: este proyecto no tiene una/);
      assert.match(
        uno.cuerpo,
        new RegExp(
          `Pasa, sobre el commit ${commit.slice(0, 7)}\\.\\n\\n\`\`\`text\\nMiré uno\\.txt y quien lo usa\\.\\n\`\`\``,
        ),
        'sin la clave ni las carpetas de este computador',
      );
      assert.match(uno.cuerpo, /## Cómo quitarlo\n\nAntes de unirlo, cierra el PR/);
      assert.doesNotMatch(uno.cuerpo, /sk-|Atajo|Claude/);
      assert.doesNotMatch(dos.cuerpo, /uno\.txt/);
      assert.doesNotMatch(uno.cuerpo, /había devuelto/);
      assert.match(
        dos.cuerpo,
        new RegExp(
          `Pasa, sobre el commit [0-9a-f]{7}\\.[^]+Antes había devuelto el commit ${devuelto.commit.slice(0, 7)}, y esto se corrigió:\\n\\n\`\`\`text\\nFalla con dos\\.txt vacío\\.\\n\`\`\``,
        ),
      );
      assert.match(
        fs.readFileSync(path.join(raiz, 'mis-cosas/bitacora/aprobaciones.md'), 'utf8'),
        /\| Abrir un PR · Poner el botón · [0-9a-f]{7} \| tienda: https:\S+\/pull\/1 \| .* \| gh pr close https:\S+\/pull\/1 \| espera la revisión de una persona \|/,
      );

      // Ya no queda nada: se cierra, y al volver se cuenta en qué van
      assert.equal(queSigue(raiz, 's1'), '');
      assert.ok(lista().cerrada);
      gitHub((x) => {
        x.prs[0].reviewDecision = 'APPROVED';
        x.prs[1].reviewDecision = 'CHANGES_REQUESTED';
      });
      assert.match(
        comoVa(raiz),
        /^tienda: 2 de 2 en revisión, como PR\. Lista cerrada\.\n1\. Poner el botón · en revisión: \S+\/pull\/1 \(aprobado\)\n2\. .*\/pull\/2 \(con cambios pedidos\)\nUn PR con cambios pedidos se corrige en su misma rama/,
      );
      assert.match(alEmpezar(raiz, 'otra'), /^## Los PR que quedaron en revisión\ntienda: 2 de 2/);
      gitHub((x) => {
        x.noContesta = true;
      });
      assert.match(comoVa(raiz), /en revisión: \S+\/pull\/1\n/, 'sin GitHub, el enlace queda');
      assert.match((await volver(raiz, 1)).no, /no está arriba: en revisión/);
      // Le pidieron cambios: se corrige en la misma rama y el mismo PR
      gitHub((x) => {
        delete x.noContesta;
      });
      empezar(raiz, 2);
      hacer(2, { 'dos.txt': 'el dos, mejor\n' });
      r = await subir(raiz, 2);
      assert.equal(r.pr, `${PR}2`, r.no);
      assert.equal(gitHub().prs.length, 2);
      assert.match(gitHub().prs[1].cuerpo, new RegExp(git('rev-parse', '--short=7', 'atajo/2-cambiar-el-titulo')));
    },
    { github: {}, pide: { sana: [] } },
  ));

test('si hay copia, se ensaya igual y el PR dice qué se miró; lo malo no llega a ser un PR', () =>
  conTienda(
    async ({ raiz, hacer, gitHub, empujes, urlCopia, ensayos }) => {
      hacer(1, { 'pagina.txt': `${SANA}FALLA\n` });
      let r = await subir(raiz, 1);
      assert.ok(r.ensayo, r.no);
      assert.deepEqual([empujes(), gitHub().prs], [[], []]);
      hacer(1, { 'pagina.txt': `${SANA}Botón\n` });
      r = await subir(raiz, 1);
      assert.ok(r.pr, r.no);
      assert.equal(ensayos().length, 2);
      assert.match(
        gitHub().prs[0].cuerpo,
        new RegExp(`En una copia, con \`node ../ensayar.mjs\`:\\n\\n- ${urlCopia}/ contesta y dice «Carrito»`),
      );
      // Los demás frenos son los mismos
      assert.throws(() => hacer(2, { '.env': 'X=1\n' }), /lleva una clave/);
    },
    { github: {}, copia: true },
  ));

test('frena por lo mismo, no sube otra rama y termina lo que se cortó', () =>
  conTienda(
    async ({ raiz, carpeta, hacer, empujes, gitHub, git, lista }) => {
      assert.match(hacer(2, { 'migrations/2.sql': 'DROP TABLE clientes;\n' }).espera, /borra datos/);
      hacer(1, { 'pagina.txt': `${SANA}MALA\n` });
      assert.match((await subir(raiz, 1)).no, /las pruebas fallan/);
      hacer(1, { 'pagina.txt': `${SANA}Botón\n` }, 'no pasa');
      assert.match((await subir(raiz, 1)).no, /el guardián dijo que no pasa/);
      await assert.rejects(async () => {
        const x = await subir(raiz, 1, { rama: 'main' });
        throw new Error(x.no);
      }, /guardián|atajo/);
      hacer(1, { 'pagina.txt': `${SANA}Botón ya\n` });
      git('branch', 'otra', 'atajo/1-poner-el-boton');
      assert.match((await subir(raiz, 1, { rama: 'otra' })).no, /por PR solo sube una rama atajo\/…, y esta es «otra»/);
      assert.match((await subir(raiz, 1, { rama: 'main' })).no, /por PR solo sube una rama atajo/);
      assert.deepEqual(empujes(), []);
      // Pidió parar
      await alOirla(raiz, { prompt: 'para', session_id: 's1' });
      assert.match((await subir(raiz, 1)).no, /pidió parar/);
      await alOirla(raiz, { prompt: 'sigue', session_id: 's1' });
      // La rama subió y GitHub no abrió el PR: otra vez, y queda uno solo
      gitHub((x) => {
        x.noAbre = true;
      });
      assert.match((await subir(raiz, 1)).no, /la rama subió, pero el PR no se abrió: .*Córrelo otra vez/);
      assert.equal(lista().lista[0].estado, 'falta');
      gitHub((x) => {
        delete x.noAbre;
      });
      assert.ok((await subir(raiz, 1)).pr);
      // Lo mismo, si se cortó con el PR abierto y sin apuntarlo
      const f = lista();
      Object.assign(f.lista[0], { estado: 'falta' });
      delete f.lista[0].pr;
      guardarFirma(raiz, 'produccion', f);
      assert.equal((await subir(raiz, 1)).pr, `${PR}1`);
      assert.equal(gitHub().prs.length, 1);
      assert.equal(new Set(empujes()).size, 1);
      assert.equal(git('status', '--porcelain'), '');
      assert.ok(carpeta);
    },
    { github: {} },
  ));

test('una rama protegida no se firma para subir directo; sin gh, lo dice y sigue como siempre', () =>
  conTienda(
    async ({ raiz, carpeta, sana, gitHub, git, base, firma }) => {
      const pide = { sana, pruebas: 'node prueba.mjs' };
      const directo = () => estaListo(carpeta, { ...pide, desplegar: 'node publicar.mjs' });
      assert.match((await directo()).falta.join('\n'), /la rama main está protegida: .*--por-pr/);
      assert.ok(
        (await proponer(raiz, carpeta, ['x'], { ...pide, desplegar: 'node publicar.mjs', sesion: 's1' })).falta,
      );
      gitHub((x) => {
        x.protegida = false;
        x.reglas = [{ type: 'pull_request' }];
      });
      assert.match((await directo()).falta.join('\n'), /está protegida/, 'también con las reglas del repositorio');
      gitHub((x) => {
        x.reglas = [{ type: 'deletion' }];
      });
      assert.deepEqual([(await directo()).falta, (await directo()).nota], [[], '']);
      gitHub((x) => {
        x.sinSesion = true;
      });
      assert.deepEqual(
        [(await directo()).falta, (await directo()).nota],
        [[], 'gh no ha iniciado sesión (gh auth login)'],
      );
      const porPr = async (mas) => (await estaListo(carpeta, { ...pide, porPr: true, ...mas })).falta.join('\n');
      assert.match(await porPr(), /no puedo abrir un PR: gh no ha iniciado sesión/);
      gitHub((x) => {
        delete x.sinSesion;
      });
      assert.equal(await porPr(), '');
      assert.equal(await porPr({ sana: [] }), '');
      assert.match(await porPr({ desplegar: 'node publicar.mjs' }), /quita --desplegar/);
      assert.match(await porPr({ sana: [], ensayar: 'node ../ensayar.mjs' }), /no sé cómo ver si está sana/);
      git('config', 'remote.origin.url', '../remoto.git');
      assert.match(await porPr(), /no está en GitHub/);
      assert.equal((await directo()).nota, 'el repositorio no está en GitHub');
      git('config', 'remote.origin.url', 'https://github.com/ana/tienda.git');
      const bloque = await firma(['Poner el botón']);
      assert.match(
        bloque,
        /^CADA CAMBIO COMO UN PR: tienda\n1\. Poner el botón\nNada llega a producción\. Cada cambio queda como un PR, y lo une una persona de tu equipo\n.*\nCada cambio: prueba, revisión, PR\n/,
      );
      assert.match(
        bloque,
        /\nSin copia para ensayar, y el PR lo dice\nSube solo la rama del cambio \(atajo\/…\) a ana\/tienda, y abre el PR hacia main\. Nunca empuja a main\nPor fuera: unir o aprobar un PR, pagar,/,
      );
      assert.doesNotMatch(bloque, /HASTA PRODUCCIÓN|Sube con/);
      assert.equal(firmar(raiz, { sesion: 's1', palabras: 'firmo' }).no !== undefined, true, 'ya se firmó');
      assert.ok(base);
    },
    { github: {}, firma: false },
  ));

test('de qué repositorio es, y lo que no va en el cuerpo', () => {
  for (const u of [
    'https://github.com/ana/tienda.git',
    'git@github.com:ana/tienda.git',
    'ssh://git@github.com/ana/tienda',
    'https://x:y@github.com/ana/tienda/',
  ])
    assert.equal(repoDeGitHub(u), 'ana/tienda', u);
  for (const u of [
    '../remoto.git',
    'https://gitlab.com/ana/tienda.git',
    'https://github.com.malo.dev/ana/tienda',
    '',
    undefined,
  ])
    assert.equal(repoDeGitHub(u), '', String(u));
  assert.equal(
    paraElEquipo('en C:\\Ana\\tienda\\src\\a.js y c:/ana/tienda/b.js\npassword: abc123xyz', ['C:\\Ana\\tienda']),
    'en src\\a.js y b.js',
  );
  // Como las escribe Claude en la consola de Git o en WSL, y la carpeta sola: queda su nombre, no un hueco
  assert.equal(
    paraElEquipo('Miré /c/Ana/tienda/a.js y /mnt/c/Ana/tienda/b.js, en C:\\Ana\\tienda.', ['C:\\Ana\\tienda']),
    'Miré a.js y b.js, en tienda.',
  );
  const [yo, enGit] = [
    os.homedir(),
    os
      .homedir()
      .replace(/^([A-Z]):/i, (_, d) => `/${d}`)
      .replace(/\\/g, '/'),
  ];
  assert.equal(
    paraElEquipo(`en ${yo} hay ${path.join(yo, 'notas.txt')} y ${enGit}/otras.txt. https://ana.com//x`, [null, '/']),
    `en ~ hay ~/notas.txt y ~/otras.txt. https://ana.com//x`,
    'de la carpeta personal no queda ni el nombre de usuario',
  );
  // «npm test && npm run lint»: cuántas pasaron no se pierde entre lo que dice el formato
  const despues = ['> eslint .', 'a.js', 'b.js', 'c.js', 'Listo.'];
  for (const totales of [
    ['ℹ tests 12', 'ℹ pass 12', 'ℹ fail 0'],
    ['Tests:       12 passed, 12 total'],
    ['  12 passing (3s)'],
    ['===== 12 passed in 0.5s ====='],
    ['test result: ok. 12 passed; 0 failed'],
  ])
    assert.equal(
      loQueImporta(['✔ suma (1ms)', ...totales, '', '> lint', ...despues].join('\n')),
      [...totales, ...despues].join('\n'),
    );
  // Lo que midió quien lo hizo está en su commit: llega al PR, sin las firmas del final ni el título repetido
  assert.equal(
    loQueHizo('Va más rápido\n\nDe 137 a 124 ms.\n\nCo-Authored-By: Claude <x@y.com>\n', 'Va rápido'),
    'Va más rápido\n\nDe 137 a 124 ms.',
  );
  assert.equal(loQueHizo('Va rápido\n', 'Va rápido'), '');
  const largo = cuerpoDelPr({
    que: 'x',
    archivos: Array.from({ length: 20 }, (_, i) => `a${i}`),
    rama: 'main',
    base: 'abc',
    prueba: { comando: 'npm test', dijo: '```\nfin' },
    revision: { commit: 'abc', dijo: '' },
  });
  assert.match(largo, /- y 8 más\n/);
  assert.equal(largo.match(/```/g).length, 2, 'lo que imprimió la prueba no se sale de su bloque');
});
