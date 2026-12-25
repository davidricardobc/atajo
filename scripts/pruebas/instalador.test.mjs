// La ventana para instalar con doble clic en Windows: sus textos y cómo se ve. Aquí nunca se abre: se le toman fotos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { borrarKit, carpetaTemporal, RAIZ_SCRIPTS } from './ayuda.mjs';

const KIT = path.join(RAIZ_SCRIPTS, '..');
const lee = (f) => fs.readFileSync(path.join(KIT, f), 'utf8');
const TEXTOS = JSON.parse(lee('plantillas/instalador/textos.json'));

test('dice lo mismo en los dos idiomas, con los mismos datos y sin rayas largas', () => {
  assert.deepEqual(Object.keys(TEXTOS.en), Object.keys(TEXTOS.es));
  const datos = (t) => (JSON.stringify(t).match(/\{\w+\}/g) ?? []).sort();
  for (const [k, t] of Object.entries(TEXTOS.es)) {
    assert.deepEqual(datos(TEXTOS.en[k]), datos(t), k);
    assert.doesNotMatch(JSON.stringify([t, TEXTOS.en[k]]), /[—–]/, k);
  }
  assert.equal(TEXTOS.en.ejemplos.length, TEXTOS.es.ejemplos.length);
  for (const e of [...TEXTOS.es.ejemplos, ...TEXTOS.en.ejemplos]) assert.equal(e.length, 4);
});

test('todo lo que dice está en sus textos, y todo lo que hay se usa', () => {
  const guion = lee('scripts/instalador.ps1');
  const dicho = new Set([...guion.matchAll(/'([a-z]+(?:_[a-z0-9]+)*)'/g)].map((m) => m[1]));
  const armado = /^(?:(?:nuevo|ya|aldia|falta)_(?:titulo|dice)|mal_\w+|cerrar|minimizar)$/;
  assert.deepEqual(
    Object.keys(TEXTOS.es).filter((k) => !dicho.has(k) && !armado.test(k) && !guion.includes(`['${k}']`)),
    [],
  );
});

test('Windows: cada pantalla cabe, en los dos idiomas', { skip: process.platform !== 'win32' }, () => {
  const fotos = carpetaTemporal();
  try {
    const r = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        path.join(KIT, 'scripts/instalador.ps1'),
        '-Foto',
        fotos,
        '-Temas',
        'claro',
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 120_000 },
    );
    assert.equal(r.status, 0, r.stderr);
    const filas = fs
      .readFileSync(path.join(fotos, 'medidas.txt'), 'utf8')
      .trim()
      .split(/\r?\n/)
      .map((l) => l.split('\t'));
    assert.equal(filas.length, 36);
    for (const [que, necesita, tiene, lado] of filas) {
      assert.ok(+necesita > 40 && +necesita <= +tiene, `${que}: necesita ${necesita} y tiene ${tiene}`);
      assert.ok(+lado > 100 && +lado <= 430, `${que}: lo de la derecha mide ${lado}`);
      assert.ok(fs.statSync(path.join(fotos, `${que}.png`)).size > 10_000, que);
    }
  } finally {
    borrarKit(fotos);
  }
});
