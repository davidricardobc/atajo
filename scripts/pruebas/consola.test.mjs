// Pruebas de scripts/lib/consola.mjs, el lector de comandos de la guardia. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { leerComandos, rutaReal, BARRA } from '../lib/consola.mjs';

const palabras = (comando, ps) =>
  leerComandos(comando, ps).map((c) => c.palabras.map((p) => p.replaceAll(BARRA, '\\')));

test('separa los programas y sus palabras como la consola', () => {
  assert.deepEqual(palabras('cd "mis datos" && ls -la; git status | head -3'), [
    ['cd', 'mis datos'],
    ['ls', '-la'],
    ['git', 'status'],
    ['head', '-3'],
  ]);
  assert.deepEqual(palabras("echo 'uno; dos | tres' # esto no 'cuenta\nls"), [['echo', 'uno; dos | tres'], ['ls']]);
  assert.deepEqual(palabras('echo a#b "x \\"y\\" \\$z"'), [['echo', 'a#b', 'x "y" $z']]);
  assert.deepEqual(palabras('a=1 b="dos tres" node x.mjs'), [['a=1', 'b=dos tres', 'node', 'x.mjs']]);
  assert.deepEqual(palabras('uno \\\n  dos\ntres &\ncuatro'), [['uno', 'dos'], ['tres'], ['cuatro']]);
  assert.deepEqual(palabras('cat C:\\datos\\x.md'), [['cat', 'C:\\datos\\x.md']]);
  assert.deepEqual(palabras("printf $'a\\'b' c"), [['printf', "a'b", 'c']]);
  assert.deepEqual(palabras(''), []);
});

test('sabe quién recibe la salida de quién y a qué archivo va', () => {
  const [ls, , cat] = leerComandos('ls .env | sort > lista.txt 2>&1\ncat < notas.md 2> /dev/null');
  const orden = leerComandos('ls .env | sort > lista.txt 2>&1');
  assert.equal(orden[1].recibe, orden[0]);
  assert.equal(ls.recibe, null);
  assert.deepEqual(orden[1].destinos, ['lista.txt']);
  assert.deepEqual([cat.palabras, cat.destinos], [['cat', 'notas.md'], ['/dev/null']]);
  assert.equal(leerComandos('a |\n b')[1].recibe.palabras[0], 'a');
  assert.equal(leerComandos('a || b')[1].recibe, null);
});

test('lo que va en $(…), en comillas invertidas o en un grupo también es un programa', () => {
  const [cat, ls] = leerComandos('cat "$(ls .env)" y');
  assert.deepEqual([cat.palabras, ls.palabras, ls.dentro === cat], [['cat', '', 'y'], ['ls', '.env'], true]);
  assert.deepEqual(palabras('echo "`date`" `pwd`'), [['echo', '', ''], ['date'], ['pwd']]);
  assert.deepEqual(palabras('(cd x; ls) && { git status; }'), [['cd', 'x'], ['ls'], ['git', 'status']]);
  assert.deepEqual(palabras('for f in a b; do cat $f; done'), [
    ['for', 'f', 'in', 'a', 'b'],
    ['do', 'cat', '$f'],
    ['done'],
  ]);
});

test('el texto de un heredoc no es un comando, salvo lo que va en $(…) cuando no lleva comillas', () => {
  const [cat, git] = leerComandos("cat > nota.md <<'FIN'\ngit push\nrm -rf x\nFIN\ngit status");
  assert.deepEqual(
    [cat.palabras, cat.destinos, cat.datos, git.palabras],
    [['cat'], ['nota.md'], 'git push\nrm -rf x\n', ['git', 'status']],
  );
  assert.deepEqual(palabras('cat <<FIN\nhola $(cat .env)\nFIN'), [['cat'], ['cat', '.env']]);
  assert.deepEqual(palabras("cat <<'FIN'\nhola $(cat .env)\nFIN"), [['cat']]);
  assert.deepEqual(palabras('cat <<-FIN\n\tuno\n\tFIN\nls'), [['cat'], ['ls']]);
  assert.deepEqual(
    palabras("cat <<'FIN'\ngit push\nsin cerrar"),
    [['cat'], ['git', 'push'], ['sin', 'cerrar']],
    'sin cierre se lee como comandos',
  );
  assert.deepEqual(palabras('cat <<A; cat <<B\nuno\nA\ndos\nB\nls'), [['cat'], ['cat'], ['ls']]);
});

test('PowerShell tiene sus propias reglas', () => {
  assert.deepEqual(palabras('gc “C:\\mis datos\\x.md” | sls ‘a b’', true), [
    ['gc', 'C:\\mis datos\\x.md'],
    ['sls', 'a b'],
  ]);
  assert.deepEqual(palabras('echo "a `"b`" c" `\n d', true), [['echo', 'a "b" c', 'd']]);
  assert.deepEqual(palabras("$t = @'\ngit push\nit's\n'@\nls", true), [['$t', '=', "git push\nit's"], ['ls']]);
  assert.deepEqual(
    palabras('gci | ? { $_.Name -eq "x" } | % { gc $_ }', true).map((p) => p[0]),
    ['gci', '?', '$_.Name', '%', 'gc'],
  );
  assert.deepEqual(palabras('Test-Path (git push)', true), [['Test-Path'], ['git', 'push']]);
});

test('en PowerShell una lista es un solo valor y una cuenta sigue en la línea de abajo', () => {
  const uno = (comando) => leerComandos(comando, true)[0];
  for (const c of ['gc a, b c', 'gc a ,b c', "gc 'a','b' c", 'gc a, # nota\n  b c', 'gc a,\n\n  b c'])
    assert.deepEqual([uno(c).palabras, [...uno(c).comas]], [['gc', 'a', 'b', 'c'], [1]], c);
  assert.deepEqual(palabras("$x = 'a' +\n  'b'\nls", true), [['$x', '=', 'a', '+', 'b'], ['ls']]);
  assert.deepEqual(
    palabras('git log -f\nls', true),
    [['git', 'log', '-f'], ['ls']],
    'fuera de una cuenta, -f no espera nada',
  );
  assert.deepEqual(palabras("$x='a'; [string]$y = 'b'; $z ='c'", true), [
    ['$x', '=', 'a'],
    ['[string]$y', '=', 'b'],
    ['$z', '=', 'c'],
  ]);
  assert.deepEqual([...uno("'a b' > x").citadas], [0]);
});

test('una ruta entre paréntesis de PowerShell es una palabra más', () => {
  const primero = (comando) => leerComandos(comando, true)[0].palabras;
  assert.deepEqual(primero("ri (Join-Path a 'b c') -Force"), ['ri', 'a/b c', '-Force']);
  assert.deepEqual(primero('ri (Join-Path (Get-Location) (Join-Path a b))'), ['ri', '$PWD/a/b']);
  assert.deepEqual(primero('mi (Get-Item a -ErrorAction Stop).FullName b'), ['mi', 'a', 'b']);
  assert.deepEqual(leerComandos("'x' > (Join-Path a b)", true)[0].destinos, ['a/b']);
  for (const c of [
    'ri (Get-Item a).Name',
    'ri (Get-Date)',
    'ri (Join-Path a, b c)',
    'ri (Get-Item a | select -First 1)',
  ])
    assert.ok(!primero(c).includes('a'), c);
  assert.deepEqual(primero('$x.Add((Join-Path a b))')[0], '$x.Add', 'pegado a una palabra no es otra');
});

test('sabe si un archivo se reemplaza o se le agrega, y qué puede no correr', () => {
  const [eco] = leerComandos('echo a > uno >> dos 2>> tres');
  assert.deepEqual(
    [eco.destinos, [...eco.agregan]],
    [
      ['uno', 'dos', 'tres'],
      [1, 2],
    ],
  );
  assert.deepEqual(
    leerComandos('a && b || c; d | e').map((c) => c.quiza),
    [false, true, true, false, false],
  );
  const [cd, ls, git] = leerComandos('(cd x; ls); git status');
  assert.ok(
    cd.consola === ls.consola && cd.consola !== git.consola,
    'un cd entre paréntesis no cambia la carpeta de afuera',
  );
});

test('las llaves de Bash son varias palabras, salvo entre comillas', () => {
  assert.deepEqual(palabras('cp a.md{,.bak} && cat .{env,x} pre{1,2}/{a,b}'), [
    ['cp', 'a.md', 'a.md.bak'],
    ['cat', '.env', '.x', 'pre1/a', 'pre1/b', 'pre2/a', 'pre2/b'],
  ]);
  assert.deepEqual(palabras("echo '{a,b}' ${x,,} {} {a} && { cat .{c,d}; echo a}; }; ls"), [
    ['echo', '{a,b}', '${x,,}', '{}', '{a}'],
    ['cat', '.c', '.d'],
    ['echo', 'a}'],
    ['ls'],
  ]);
  assert.ok(palabras(`echo ${'{a,b}'.repeat(40)}`)[0].length < 200, 'no se multiplican sin fin');
});

test('lo menos común también se lee como en la consola', () => {
  assert.deepEqual(palabras("cat $'\\x2eenv' $'\\056x' $'a\\nb'"), [['cat', '.env', '.x', 'a\nb']]);
  assert.deepEqual(palabras('echo $(case x in a) uno;; b) dos;; esac) tres; ls').at(0), ['echo', '', 'tres']);
  assert.deepEqual(
    palabras('x=$((1<<2)); y=$[1<<3]; ((z=1<<4))\nls').at(-1),
    ['ls'],
    'el << de una cuenta no abre un heredoc',
  );
  assert.deepEqual(
    palabras('echo a\u00a0#b\nls'),
    [['echo', 'a', '#b'], ['ls']],
    'después de un espacio duro, # no abre un comentario',
  );
  assert.deepEqual(palabras('<# cat .env #> gc x; Remove-Item y –Recurse', true), [
    ['gc', 'x'],
    ['Remove-Item', 'y', '-Recurse'],
  ]);
  const [git] = leerComandos('git check-ignore --stdin < .env');
  assert.deepEqual([...git.entradas], [3]);
  const [eco] = leerComandos('Write-Output $x.key (Get-Item a).key b.key', true);
  assert.deepEqual(
    [...eco.valores].map((j) => eco.palabras[j]),
    ['$x.key', '.key'],
  );
  const [cuenta] = leerComandos('echo [int]$x.key !$y.key a$z', true);
  assert.deepEqual([...cuenta.valores], [1, 2]);
  assert.deepEqual(palabras("$f='.env'; $n+=1; $r=$x.key; $a= 'b'", true), [
    ['$f', '=', '.env'],
    ['$n', '+=', '1'],
    ['$r', '=', '$x.key'],
    ['$a', '=', 'b'],
  ]);
  const grupo = leerComandos("Copy-Item a b -Exclude @('.env', 'x')", true)[1];
  assert.deepEqual([grupo.en, grupo.dentro.palabras[grupo.en - 1]], [4, '-Exclude']);
});

test('nada lo cuelga ni lo tumba', () => {
  for (const c of [
    '"',
    "'",
    '`',
    '$(',
    '((((',
    '))))',
    '<<',
    '<<X',
    '|',
    '&&',
    '>',
    '> >',
    '\\',
    '$',
    '{',
    "echo 'a",
    '@"\n',
    '\u0002',
    'a\u0000b',
    '#',
    '"$(',
    "$'",
    '```',
    '{}'.repeat(300),
    '('.repeat(500),
    '"$('.repeat(60),
  ]) {
    for (const ps of [false, true]) assert.ok(Array.isArray(leerComandos(c, ps)), JSON.stringify(c));
  }
  const inicio = Date.now();
  for (const largo of [
    'a '.repeat(50_000),
    "'x' ".repeat(30_000),
    'echo "$(ls)" '.repeat(5_000),
    '\\'.repeat(100_000),
    '`'.repeat(20_001),
    '"'.repeat(20_001),
    'cat <<A\n'.repeat(2_000),
  ])
    leerComandos(largo);
  assert.ok(Date.now() - inicio < 8_000, `tardó ${Date.now() - inicio} ms`);
});

test('una ruta se resuelve como la vería la consola, y si depende de una variable no se adivina', () => {
  const casa = os.homedir();
  assert.equal(rutaReal('~/.netrc'), path.join(casa, '.netrc'));
  assert.equal(rutaReal('$HOME/x'), path.join(casa, 'x'));
  assert.equal(rutaReal('notas/../x.md', path.resolve('/datos')), path.join(path.resolve('/datos'), 'x.md'));
  assert.equal(rutaReal('$OTRA/x'), null);
  for (const aqui of ['$PWD/x', '${PWD}/x', '$PWD.Path/x'])
    assert.equal(rutaReal(aqui, path.resolve('/datos')), path.join(path.resolve('/datos'), 'x'), aqui);
  assert.equal(rutaReal('$PWD/x', null), null);
  assert.deepEqual(palabras('cp a "$(pwd)/b" $(git rev-parse --show-toplevel)/c "$(pwd; ls)/d"')[0], [
    'cp',
    'a',
    '$PWD/b',
    '${DEL_REPO}/c',
    '/d',
  ]);
  assert.deepEqual(palabras('cp a "$((Get-Location).Path)/b"', true)[0], ['cp', 'a', '$PWD/b']);
  assert.equal(rutaReal('x.md', null), null);
  assert.equal(rutaReal(path.resolve('/datos/x.md'), null), path.resolve('/datos/x.md'));
  if (process.platform === 'win32') assert.equal(rutaReal('/c/datos/x.md').toLowerCase(), 'c:\\datos\\x.md');
});
