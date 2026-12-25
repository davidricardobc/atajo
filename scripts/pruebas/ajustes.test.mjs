// Pruebas de los ajustes de la persona (mis-cosas/ajustes.json): quien los cambia a mano puede dejar un signo de más, y eso no le quita
// lo que había pedido. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { abrirSesion, borrarKit, correr, crearKit } from './ayuda.mjs';
import { cambiarAjustes, jsonAMano, leerAjustes, leerKit, noSeEntienden, recordarAjustes } from '../lib/comun.mjs';
import { apuntar, oir } from '../lib/hablado.mjs';

function conKit(hacer) {
  const raiz = crearKit();
  const ruta = path.join(raiz, 'mis-cosas', 'ajustes.json');
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  try {
    return hacer(
      raiz,
      (texto) => fs.writeFileSync(ruta, texto),
      () => fs.readFileSync(ruta, 'utf8'),
    );
  } finally {
    borrarKit(raiz);
  }
}

test('los errores de quien cambia un ajuste a mano se entienden, y lo que va entre comillas no se toca', () => {
  const bien = { charlas: false, enviar: { correo: 'outlook' } };
  for (const t of [
    '{"charlas": false, "enviar": {"correo": "outlook"}}',
    '{\n  "charlas": false,\n  "enviar": { "correo": "outlook", },\n}\n',
    '{\n  "charlas": false\n  "enviar": { "correo": "outlook" }\n}',
    '{\n  “charlas”: false,\n  “enviar”: { “correo”: “outlook” }\n}',
    '{\n  // no guardar lo que hablamos\n  "charlas": false, /* así */\n  "enviar": { "correo": "outlook" }, // y esto\n}',
  ])
    assert.deepEqual(jsonAMano(t), bien, t);
  assert.deepEqual(jsonAMano('{"pie": "Ana, }, http://x.co // “hola”",}'), { pie: 'Ana, }, http://x.co // “hola”' });
  for (const t of ['', 'hola', '[1]', '{"charlas": ', '{charlas: no}']) assert.equal(jsonAMano(t), null, t);
});

test('con un ajuste que no se entiende vale lo último que se entendió; y si nunca hubo, ni se guarda lo que hablan ni se leen sus archivos', () =>
  conKit((raiz, poner) => {
    assert.deepEqual(leerAjustes(raiz), { ajustes: {}, roto: false }, 'sin archivo no hay nada roto');
    assert.equal(leerKit(raiz).charlas, true);
    poner('{ "charlas" fal');
    assert.deepEqual(
      [leerKit(raiz).charlas, leerKit(raiz).inicio.archivos, leerAjustes(raiz).roto],
      [false, false, true],
      'lo más reservado',
    );
    assert.match(
      correr('sesion-inicio.mjs', { raiz }).salida,
      /No quedó copia de lo que había escogido: mientras tanto no te llegan sus archivos/,
    );
    poner('{ "charlas": false, "copia": "semanal" }');
    recordarAjustes(raiz);
    poner('{ "charlas": false, "copia": "semanal" ');
    assert.deepEqual([leerKit(raiz).charlas, leerKit(raiz).copia], [false, 'semanal'], 'lo que ya había pedido');
    recordarAjustes(raiz);
    assert.equal(leerKit(raiz).copia, 'semanal', 'lo roto no reemplaza a lo bueno');
    assert.deepEqual(noSeEntienden(raiz), ['mis-cosas/ajustes.json']);
  }));

test('al abrir avisa, no guarda lo que hablan y verificar también lo dice', () =>
  conKit((raiz, poner) => {
    poner('{ "charlas": false }');
    abrirSesion(raiz);
    poner('{ "charlas": false, "enviar": { "correo": "gmail" ');
    assert.match(abrirSesion(raiz).salida, /No se entiende `mis-cosas\/ajustes\.json`: le sobra o le falta un signo/);
    oir(raiz, { sesion: 's1', texto: 'Cuánto le quedé debiendo a Rosa' });
    apuntar(raiz, { sesion: 's1', respuesta: 'Le debes 20.000.' });
    assert.ok(!fs.existsSync(path.join(raiz, 'mis-cosas', 'bitacora', 'charlas')), 'no se guardó lo que dijo');
    assert.match(
      correr('verificar.mjs', { raiz, argumentos: ['--raiz', raiz] }).salida,
      /\[falla\] Los ajustes de la persona se entienden\n {2}- mis-cosas\/ajustes\.json/,
    );
    poner('{ "charlas": false }');
    assert.doesNotMatch(abrirSesion(raiz).salida, /No se entiende/);
  }));

test('cambiar un ajuste no pierde los otros, ni el archivo que no se entendía', () =>
  conKit((raiz, poner, lee) => {
    poner('{ "charlas": false, }');
    cambiarAjustes(raiz, (a) => ({ ...a, abrir: 'conversacion' }));
    assert.deepEqual(JSON.parse(lee()), { charlas: false, abrir: 'conversacion' });
    poner('{ "charlas": false, "abrir": "conversacion", "mio": 3 ');
    cambiarAjustes(raiz, (a) => ({ ...a, copia: 'semanal' }));
    assert.deepEqual(
      JSON.parse(lee()),
      { charlas: false, abrir: 'conversacion', copia: 'semanal' },
      'parte de lo último que se entendió',
    );
    const [aparte] = fs.readdirSync(path.join(raiz, '.atajo', 'de-antes'));
    assert.match(fs.readFileSync(path.join(raiz, '.atajo', 'de-antes', aparte), 'utf8'), /"mio": 3/);
  }));

test('un chequeo nuevo no borra los de un archivo que no se entendía', () =>
  conKit((raiz) => {
    const ruta = path.join(raiz, 'mis-cosas', 'perfil', 'chequeos.json');
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, '{ "version": 1, "chequeos": [ { "id": "viejo", "patron": "x", "regla": "nunca x" ');
    const r = correr('chequeos.mjs', {
      raiz,
      argumentos: [
        'agregar',
        'Nunca digas tarifa',
        '--palabras',
        'tarifa',
        '--mal',
        'La tarifa es esta',
        '--mal',
        'Nuestras tarifas',
        '--bien',
        'El precio es este',
        '--bien',
        'Los precios',
      ],
    });
    assert.equal(r.codigo, 0, r.salida + r.error);
    const [aparte] = fs.readdirSync(path.join(raiz, '.atajo', 'de-antes'));
    assert.match(fs.readFileSync(path.join(raiz, '.atajo', 'de-antes', aparte), 'utf8'), /"viejo"/);
  }));
