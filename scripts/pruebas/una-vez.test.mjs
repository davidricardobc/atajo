// Prueba del cuidado del doble clic, que comparten las páginas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Es un archivo del navegador: Node 18 no lo reconoce como módulo por su nombre
const { andando, unaVez } = await import(
  `data:text/javascript,${encodeURIComponent(fs.readFileSync(new URL('../../plantillas/una-vez.js', import.meta.url), 'utf8'))}`
);

const espera = (ms) =>
  new Promise((r) => {
    setTimeout(r, ms);
  });

test('un doble clic hace la cosa una sola vez, y después se puede volver a usar', async () => {
  let veces = 0;
  const clic = () =>
    unaVez(async () => {
      veces += 1;
      await espera(20);
      return 'hecho';
    });
  assert.deepEqual(await Promise.all([clic(), clic()]), ['hecho', false]);
  assert.equal(await clic(), false, 'el segundo clic llega cuando el pedido ya volvió');
  await espera(750);
  assert.equal(andando(), false);
  assert.equal(await clic(), 'hecho');
  assert.equal(veces, 2);
});

test('si demora, sigue ocupada hasta que termine; y si falla, no se queda trabada', async () => {
  await espera(750);
  const lento = unaVez(async () => {
    await espera(900);
    throw new Error('sin conexión');
  });
  await espera(800);
  assert.equal(andando(), true);
  assert.equal(await unaVez(() => 'otra'), false);
  await assert.rejects(lento, /sin conexión/);
  await espera(0);
  assert.equal(await unaVez(() => 'otra'), 'otra');
});
