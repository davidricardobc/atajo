// Pruebas de scripts/lib/produccion.mjs: el repo tiene sus reglas para guardar (commitlint, pre-commit, una firma GPG)
// y rechaza el commit que junta el cambio. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { conTienda, escribir, SANA, tambien } from './tienda.mjs';
import { guardarFirma } from '../lib/firmas.mjs';
import { empezar, subir } from '../lib/produccion.mjs';

const RAMA = 'atajo/1-poner-el-boton';
const BOTON = { 'pagina.txt': `${SANA}Botón\n` };

/** Un gancho de git en la tienda. Lo escribe sh, que git trae también en Windows. */
function gancho(carpeta, nombre, ...renglones) {
  const rel = `.git/hooks/${nombre}`;
  escribir(carpeta, rel, `#!/bin/sh\n${renglones.join('\n')}\n`);
  fs.chmodSync(path.join(carpeta, rel), 0o755);
}
const COMMITLINT = [
  `head -1 "$1" | grep -qE '^(feat|fix): ' && exit 0`,
  'echo "subject may not be empty: usa feat: o fix:" >&2',
  'exit 1',
];

/** Como si no se hubiera intentado: en la rama del cambio, sin nada en el índice, y producción quieta. */
function quedoComoEstaba({ git, enVivo, enRemoto, lista }) {
  assert.equal(git('branch', '--show-current'), RAMA);
  assert.equal(git('diff', '--cached', '--name-only'), '');
  assert.equal(git('rev-list', '--count', 'main'), '1');
  assert.deepEqual([enVivo(), enRemoto()], [SANA, SANA]);
  assert.equal(lista().lista[0].estado, 'falta');
}

test('commitlint rechaza la frase firmada: vuelve a su rama, dice por qué y sube con el mensaje que pide el repo', () =>
  conTienda(async (t) => {
    const { raiz, carpeta, hacer, git, enVivo } = t;
    hacer(1, BOTON);
    gancho(carpeta, 'commit-msg', ...COMMITLINT);
    const { no } = await subir(raiz, 1);
    quedoComoEstaba(t);
    assert.match(no, /usa feat: o fix:/);
    assert.match(no, /subir 1 --mensaje/);
    assert.equal(git('status', '--porcelain'), '');

    assert.match((await subir(raiz, 1, { mensaje: 'agrega el botón' })).no, /usa feat: o fix:/);
    quedoComoEstaba(t);

    const r = await subir(raiz, 1, { mensaje: 'feat: agrega el botón' });
    assert.ok(r.arriba, r.no ?? r.mal);
    assert.match(enVivo(), /Botón/);
    assert.equal(git('log', '-1', '--format=%s', 'main'), 'feat: agrega el botón');
    assert.match(git('log', '-1', '--format=%b', 'main'), /^Subido por Atajo con la firma del .+ Revisado en /);
  }));

test('un pre-commit que rechaza, o una firma GPG que falla, tampoco deja nada a medias', () =>
  conTienda(async (t) => {
    const { raiz, carpeta, hacer, git } = t;
    hacer(1, BOTON);
    gancho(carpeta, 'pre-commit', 'echo "eslint: 1 error en pagina.txt" >&2', 'exit 1');
    assert.match((await subir(raiz, 1)).no, /no aceptó el commit: «eslint: 1 error en pagina\.txt»/);
    quedoComoEstaba(t);

    // El que arregla el archivo y pide guardarlo otra vez: lo que cambió no se pierde, y no estorba para seguir
    gancho(carpeta, 'pre-commit', 'echo "con formato" >> pagina.txt', 'echo "files were modified" >&2', 'exit 1');
    assert.match((await subir(raiz, 1)).no, /files were modified[^]+están en git stash list, como «Atajo: /);
    quedoComoEstaba(t);
    assert.equal(git('status', '--porcelain'), '');
    assert.match(git('show', 'stash@{0}:pagina.txt'), /Botón\ncon formato/);

    fs.rmSync(path.join(carpeta, '.git/hooks/pre-commit'));
    git('config', 'commit.gpgsign', 'true');
    git('config', 'gpg.program', 'no-hay-gpg');
    assert.match((await subir(raiz, 1)).no, /no aceptó el commit: «[^»]*no-hay-gpg/);
    quedoComoEstaba(t);
    git('config', 'commit.gpgsign', 'false');
    assert.ok((await subir(raiz, 1)).arriba);
  }));

test('lo que un gancho cambia al guardar no lo vio el guardián: no sale', () =>
  conTienda(async (t) => {
    const { raiz, carpeta, hacer, git, enVivo } = t;
    hacer(1, BOTON);
    const FORMATO = 'grep -q formato pagina.txt || { echo "con formato" >> pagina.txt; git add pagina.txt; }';
    gancho(carpeta, 'pre-commit', FORMATO);
    const { no } = await subir(raiz, 1);
    assert.match(no, /le cambió archivos al guardarlo \(pagina\.txt\), y eso no lo vio el guardián/);
    quedoComoEstaba(t);
    const como = /\((git diff [^)]+)\)/.exec(no)[1].split(' ').slice(1);
    assert.match(git(...como), /\+con formato/);
    // En la rama corre el mismo gancho: lo que se revisa ya trae el formato, y sube
    hacer(1, { 'pagina.txt': `${SANA}Botón nuevo\n` });
    const r = await subir(raiz, 1);
    assert.ok(r.arriba, r.no);
    assert.match(enVivo(), /Botón nuevo\ncon formato/);
  }));

test('con reglas para los commits también se guarda el avance, se vuelve a la versión sana y se retoma un corte', () =>
  conTienda(async (t) => {
    const { raiz, carpeta, hacer, git, enVivo, lista } = t;
    gancho(carpeta, 'commit-msg', ...COMMITLINT);
    assert.throws(() => hacer(1, BOTON), /usa feat: o fix:[^]+ revisar 1 --guardar/);
    fs.rmSync(path.join(carpeta, '.git/hooks/commit-msg'));
    hacer(1, { 'pagina.txt': `${SANA}ROMPE\n` });
    gancho(carpeta, 'commit-msg', ...COMMITLINT);
    const danada = await subir(raiz, 1, { mensaje: 'feat: agrega el botón' });
    assert.match(danada.mal, /500/);
    assert.equal(danada.sigueMal, undefined, 'volver no espera a commitlint');
    assert.equal(enVivo(), SANA);

    fs.rmSync(path.join(carpeta, '.git/hooks/commit-msg'));
    hacer(1, BOTON);
    gancho(carpeta, 'commit-msg', ...COMMITLINT);
    // Se cortó probando, con el commit ya hecho y el título que pidió el repo
    const antes = git('rev-parse', 'main');
    git('switch', '-q', '--detach', 'main');
    git('merge', '-q', '--squash', RAMA);
    git('commit', '-qm', 'feat: agrega el botón', '-m', 'Subido por Atajo con la firma del 2026-12-25.');
    const f = lista();
    Object.assign(f.lista[0], { antes });
    guardarFirma(raiz, 'produccion', { ...f, sube: 1, pid: 2 ** 30, desde: Date.now() });
    empezar(raiz, 1);
    assert.equal(git('branch', '--show-current'), RAMA);
    const r = await subir(raiz, 1); // el mensaje quedó guardado
    assert.ok(r.arriba, r.no ?? r.mal);
    assert.equal(git('log', '-1', '--format=%s', 'main'), 'feat: agrega el botón');
  }));

test('si la rama de producción se mueve mientras se prueba, también vuelve a la rama del cambio', () =>
  conTienda(
    async (t) => {
      const { raiz, base, hacer, git, enVivo } = t;
      hacer(1, BOTON);
      escribir(
        base,
        'mover.mjs',
        `import { execSync } from 'node:child_process';
const git = (x) => execSync('git ' + x, { encoding: 'utf8' }).trim();
git('update-ref refs/heads/main ' + git('commit-tree main: -p main -m otro'));
`,
      );
      assert.match((await subir(raiz, 1)).no, /la rama main cambió mientras tanto/);
      assert.deepEqual([git('branch', '--show-current'), git('status', '--porcelain')], [RAMA, '']);
      assert.equal(enVivo(), SANA);
    },
    {
      pide: { pruebas: 'node ../mover.mjs' },
      antesDeFirmar: ({ base }) => escribir(base, 'mover.mjs', ''),
    },
  ));

test('un ensayo que deja cambiado un archivo que no cabe en la rama del cambio no lo deja suelto', () =>
  conTienda(
    async (t) => {
      const { raiz, base, carpeta, hacer, git } = t;
      hacer(1, BOTON);
      git('switch', '-q', 'main');
      escribir(carpeta, 'pagina.txt', SANA.replace('Ana', 'Ana y Luis'));
      git('commit', '-qam', 'otro');
      git('push', '-q', 'origin', 'main');
      git('switch', '-q', RAMA);
      tambien(base, "fs.appendFileSync('pagina.txt', 'sobra');");
      assert.match((await subir(raiz, 1)).no, /dejó archivos cambiados[^]+están en git stash list/);
      assert.deepEqual([git('branch', '--show-current'), git('status', '--porcelain')], [RAMA, '']);
    },
    { copia: true },
  ));

test('por PR, el título es el mensaje que pide el repo', () =>
  conTienda(
    async ({ raiz, hacer, gitHub }) => {
      hacer(1, BOTON);
      const r = await subir(raiz, 1, { mensaje: 'feat: agrega el botón\n\nCon más detalle.' });
      assert.ok(r.pr, r.no);
      assert.equal(gitHub().prs[0].titulo, 'feat: agrega el botón');
      assert.match(gitHub().prs[0].cuerpo, /Poner el botón/);
    },
    { github: {} },
  ));
