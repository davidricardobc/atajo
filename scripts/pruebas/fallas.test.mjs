import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { borrarKit, correr, crearKit } from './ayuda.mjs';
import { apuntarFalla, dondeLasFallas } from '../lib/fallas.mjs';

test('lo que falla por dentro queda escrito, sin crecer sin fin y sin frenar nada', () => {
  const raiz = crearKit();
  try {
    apuntarFalla(raiz, 'cierre, la nube', new Error('no hay internet'), new Date('2026-12-25T10:00:00Z'));
    const escrito = () => fs.readFileSync(dondeLasFallas(raiz), 'utf8');
    assert.match(escrito(), /^2026-12-25T10:00:00\.000Z cierre, la nube: Error: no hay internet\n/);
    for (let i = 0; i < 1200; i++) apuntarFalla(raiz, `otra ${i}`, 'x'.repeat(300));
    assert.ok(escrito().length < 210_000, `quedó en ${escrito().length}`);
    assert.match(escrito(), /otra 1199: x/);
    assert.match(escrito(), /^\d{4}-\d\d-\d\dT/); // al recortarlo no queda un renglón partido
    fs.rmSync(dondeLasFallas(raiz));
    fs.mkdirSync(dondeLasFallas(raiz)); // donde iría el archivo hay una carpeta
    apuntarFalla(raiz, 'algo', new Error('x'));
    apuntarFalla(null, 'algo', new Error('x'));
  } finally {
    borrarKit(raiz);
  }
});

test('si no se pudo guardar un «firmo», la persona se entera ahí mismo', () => {
  const raiz = crearKit();
  try {
    const firmas = path.join(raiz, '.atajo', 'firmas');
    fs.mkdirSync(firmas, { recursive: true });
    fs.writeFileSync(
      path.join(firmas, 'pendiente.json'),
      JSON.stringify({ clase: 'produccion', sesion: 's1', creada: Date.now() }),
    ); // dañada: le falta la lista
    const { salida } = correr('al-escribir.mjs', { raiz, entrada: { prompt: 'firmo', session_id: 's1', cwd: raiz } });
    const { systemMessage, hookSpecificOutput } = JSON.parse(salida);
    assert.match(systemMessage, /no pudo guardar lo que acabas de escribir[^]*Escríbelo otra vez/);
    assert.match(hookSpecificOutput.additionalContext, /no quedó guardado/);
    assert.match(fs.readFileSync(dondeLasFallas(raiz), 'utf8'), /al-escribir, firmas: TypeError/);
  } finally {
    borrarKit(raiz);
  }
});
