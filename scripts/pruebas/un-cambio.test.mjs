// docs/one-change.md cuenta la función que sube un cambio con los nombres en inglés. Si el código cambia y la página no,
// esto lo dice. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const leer = (ruta) => fs.readFileSync(path.join(KIT, ruta), 'utf8');
const EN_EL_CODIGO = {
  shipIt: 'subirlo',
  root: 'raiz',
  sig: 'f',
  change: 'c',
  branch: 'pedida',
  pending: 'pendiente',
  notItsTurn: 'noLeToca',
  finishWhatWasCut: 'terminarLoCortado',
  reviewed: 'revisado',
  whatWasReviewed: 'loRevisado',
  waits: 'espera',
  wait: 'esperar',
  wayOut: 'salida',
  rehearse: 'ensayar',
  rehearsalNo: 'ensayoNo',
  broken: 'mala',
  alreadyBroken: 'yaEstabaMala',
  bringUpToDate: 'alDia',
  joined: 'junto',
  join: 'juntar',
  ship: 'sube',
  result: 'prueba',
  run: 'correr',
  tests: 'pruebas',
  folder: 'carpeta',
  extra: 'mas',
  testsFailed: 'noPasoLasPruebas',
  notReady: 'noPaso',
  without: 'sinEl',
  waitForTheReviewer: 'esperarAlGuardian',
  doesNotShip: 'noSale',
  reviewedBranch: 'rama',
  byPr: 'porPr',
  leaveItInAPr: 'dejarEnUnPr',
  refused: 'noSubio',
  toTheRemote: 'alRemoto',
  deployAndLook: 'desplegarYMirar',
};
const sinNotas = (codigo) =>
  codigo
    .replace(/\/\*\*.*?\*\//gs, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

test('lo que se lee en inglés es el código de subirlo, con los nombres traducidos', () => {
  const [, contado] = /```js\n(.*?)```/s.exec(leer('docs/one-change.md'));
  const [real] = /^async function subirlo.*?^}/ms.exec(leer('scripts/lib/produccion.mjs'));
  const traducido = sinNotas(contado).replace(/[A-Za-z]+/g, (palabra) => EN_EL_CODIGO[palabra] ?? palabra);
  assert.equal(traducido, sinNotas(real));
});

test('las funciones y las pruebas que nombran las dos páginas existen', () => {
  const codigo = ['firmas.mjs', 'produccion.mjs', ...fs.readdirSync(path.join(KIT, 'scripts/lib/produccion'))]
    .map((x) =>
      leer(fs.existsSync(path.join(KIT, 'scripts/lib', x)) ? `scripts/lib/${x}` : `scripts/lib/produccion/${x}`),
    )
    .join('\n');
  for (const pagina of ['docs/one-change.md', 'docs/un-cambio.md']) {
    const texto = leer(pagina).replace(/```.*?```/gs, '');
    const nombres = [...texto.matchAll(/(?<!\[)`([a-z]+(?:[A-Z][a-z]*)+)`/g)].map((m) => m[1]);
    assert.ok(nombres.length > 10, pagina);
    for (const n of nombres) assert.match(codigo, new RegExp(`(?:function|const) ${n}\\b`), `${pagina}: ${n}`);
    for (const [, prueba] of texto.matchAll(/\]\(\.\.\/(scripts\/pruebas\/[\w-]+\.test\.mjs)\)/g))
      assert.ok(leer(prueba));
  }
});
