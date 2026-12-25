// Pruebas de scripts/lib/servidor-local.mjs y pagina-local.mjs: un archivo que la persona suelta en una página, y a quién se le da
// la llave. Las demás defensas se prueban en revisor.test.mjs y memoria.test.mjs. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { carpetaTemporal } from './ayuda.mjs';
import { servirAqui, yaAbierta } from '../lib/pagina-local.mjs';
import { crearServidorLocal, escuchar } from '../lib/servidor-local.mjs';

test('soltar un archivo: llega entero y con su nombre, y otra página, otro usuario o uno enorme no pasan', async () => {
  const llegaron = [];
  const servidor = crearServidorLocal({
    estaticos: {},
    llave: { valor: 'secreta', falta: 'ábrela desde Atajo' },
    recibir: {
      '/api/soltar': {
        max: 1000,
        hacer: (datos, nombre) => {
          llegaron.push([nombre, datos]);
          return { bien: nombre };
        },
      },
    },
  });
  const puerto = await escuchar(servidor, 0);
  const soltar = (cuerpo, cambios = {}) =>
    fetch(`http://127.0.0.1:${puerto}/api/soltar`, {
      method: 'POST',
      body: cuerpo,
      headers: {
        Origin: `http://127.0.0.1:${puerto}`,
        'X-Atajo-Llave': 'secreta',
        'X-Atajo-Nombre': encodeURIComponent('cotización #1.pdf'),
        'Content-Type': 'application/octet-stream',
        ...cambios,
      },
    });
  try {
    const crudo = Buffer.from([0, 255, 13, 10, 0, 128]);
    const r = await soltar(crudo);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { bien: 'cotización #1.pdf' });
    assert.ok(llegaron[0][1].equals(crudo), 'byte por byte');
    assert.equal((await soltar(crudo, { Origin: 'http://malo.ejemplo' })).status, 403);
    assert.equal((await soltar(crudo, { 'X-Atajo-Llave': 'otra' })).status, 403);
    assert.equal((await soltar(crudo, { 'Content-Type': 'text/plain' })).status, 415);
    assert.equal((await soltar(crudo, { 'X-Atajo-Nombre': '%E0%A4%A' })).status, 400);
    // Sin fetch: con una subida cortada, Node 18 a veces no termina al salir
    const grande = await new Promise((ok) =>
      http
        .request(
          {
            host: '127.0.0.1',
            port: puerto,
            path: '/api/soltar',
            method: 'POST',
            agent: false,
            headers: {
              Origin: `http://127.0.0.1:${puerto}`,
              'X-Atajo-Llave': 'secreta',
              'X-Atajo-Nombre': 'x.pdf',
              'Content-Type': 'application/octet-stream',
            },
          },
          (r) => {
            r.resume();
            ok(r.statusCode);
          },
        )
        .on('error', () => ok('cortado'))
        .end(Buffer.alloc(1001)),
    );
    assert.notEqual(grande, 200);
    assert.equal(llegaron.length, 1);
  } finally {
    servidor.close();
    servidor.closeAllConnections();
  }
});

test('la llave no se le da a quien conteste en el puerto: tiene que probar que ya la sabe', async () => {
  const raiz = carpetaTemporal();
  const valor = 'k'.repeat(24);
  const buena = Object.assign(
    crearServidorLocal({ estaticos: {}, llave: { valor, falta: 'ábrela desde Atajo', quien: 'esta' } }),
    { llave: valor },
  );
  const oyo = [];
  let contesta = () => '{}';
  const otro = http.createServer(async (q, r) => {
    oyo.push(`${q.url} ${JSON.stringify(q.headers)}`);
    r.end(await contesta(q.url));
  });
  try {
    const url = await servirAqui(raiz, 'prueba', buena, 0, 0);
    const nota = path.join(raiz, '.atajo', 'pagina-prueba.json');
    if (process.platform !== 'win32') assert.equal(fs.statSync(nota).mode & 0o077, 0, 'solo la lee este usuario');
    assert.equal(await yaAbierta(raiz, 'prueba', 'esta'), url);
    assert.equal(await yaAbierta(raiz, 'prueba', 'otra carpeta u otro código'), '');

    // Se cerró, y en su puerto quedó otro programa
    const puerto = await escuchar(otro, 0);
    fs.writeFileSync(nota, JSON.stringify({ url: `http://127.0.0.1:${puerto}/#${valor}` }));
    for (const dice of ['{}', '{"quien":"esta","prueba":"esta"}', 'null', '<html>', 'x'.repeat(9000)]) {
      contesta = () => dice;
      assert.equal(await yaAbierta(raiz, 'prueba', 'esta'), '', dice);
    }
    const real = new URL(url).origin;
    contesta = async (ruta) => (await fetch(real + ruta)).text();
    assert.equal(await yaAbierta(raiz, 'prueba', 'esta'), '', 'tampoco si le pregunta a la de verdad');
    assert.equal(oyo.length, 6);
    assert.ok(!oyo.join('').includes(valor));
  } finally {
    for (const s of [buena, otro]) {
      s.close();
      s.closeAllConnections();
    }
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});
