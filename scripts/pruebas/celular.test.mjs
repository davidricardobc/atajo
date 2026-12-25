// Pruebas del cuadro QR y de lo que se pasa al celular. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { qr } from '../lib/qr.mjs';
import { cuadro } from '../lib/celular.mjs';
import { comoEvento, cuando, enGoogleCalendar } from '../preparar.mjs';
import { crearKit, borrarKit, RAIZ_SCRIPTS } from './ayuda.mjs';

const HUELLAS = [
  [1, '4f0f9bbef061'],
  [7, '69c10e302c88'],
  [8, 'cd25dad43b5f'],
  [13, '05119f9138c2'],
  [25, '2c4bde89606e'],
];
const huella = (m) =>
  crypto
    .createHash('sha1')
    .update(m.map((f) => f.map((x) => (x ? 1 : 0)).join('')).join('\n'))
    .digest('hex')
    .slice(0, 12);

test('el cuadro sale igual a los que leyó un lector de verdad, en los tamaños que se usan', () => {
  // El 23-dic-2026, ZXing leyó 87 de 87 (versiones 1 a 40, niveles L y M). Estas son las huellas de cinco de ellos.
  const base = `https://wa.me/573001234567?text=${encodeURIComponent('¡Hola, doña Inés! 🎂 La torta de 20 porciones vale $95.000. ¿Para qué día la necesita? ')}`;
  const texto = (n) => base.repeat(Math.ceil(n / base.length)).slice(0, n);
  const hechos = [
    ['M', 5],
    ['M', 122],
    ['L', 180],
    ['M', 331],
    ['M', 997],
  ].map(([nivel, n]) => {
    const m = qr(texto(n), { nivel });
    return [(m.length - 17) / 4, huella(m)];
  });
  assert.deepEqual(hechos, HUELLAS);
  assert.throws(() => cuadro(texto(1400)), /muy largo/);
  assert.equal(cuadro('hola').lado, 29);
});

const preparar = (raiz, ...a) => {
  const r = spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'preparar.mjs'), ...a], {
    cwd: raiz,
    encoding: 'utf8',
    env: { ...process.env, ATAJO_ABRIR_SIMULAR: '1' },
  });
  return {
    codigo: r.status,
    salida: r.stdout,
    error: r.stderr,
    pagina: () => fs.readFileSync(path.join(raiz, '.atajo/celular.html'), 'utf8'),
  };
};
const conKit = (hacer) => {
  const raiz = crearKit({ conEspacio: true });
  try {
    return hacer(raiz);
  } finally {
    borrarKit(raiz);
  }
};

test('--celular muestra una página con el cuadro del mensaje, sin abrir WhatsApp aquí ni programas en la página', () =>
  conKit((raiz) => {
    const r = preparar(raiz, 'whatsapp', '--texto', '¡Hola! Vale $95.000 <b>ya</b>', '--celular');
    assert.equal(r.codigo, 0, r.error);
    assert.match(r.salida, /^Abriría: file:.*celular\.html\nAbrí una página con un cuadro\..*No se ha enviado\.$/m);
    assert.doesNotMatch(r.salida, /wa\.me/);
    const html = r.pagina();
    assert.ok(html.includes(cuadro(`https://wa.me/?text=${encodeURIComponent('¡Hola! Vale $95.000 <b>ya</b>')}`).d));
    assert.match(html, /<blockquote>¡Hola! Vale \$95\.000 &lt;b&gt;ya&lt;\/b&gt;<\/blockquote>/);
    assert.match(html, /default-src 'none'/);
    assert.doesNotMatch(html, /<script|https?:\/\//);
    assert.match(
      preparar(raiz, 'whatsapp', '--a', '300 123 4567', '--texto', 'x'.repeat(1500), '--celular').error,
      /muy largo/,
    );
    assert.match(preparar(raiz, 'copiar', '--texto', 'x', '--celular').error, /whatsapp/);
  }));

test('un recordatorio trae dos cuadros: el de Android y el que lee la cámara de un iPhone', () =>
  conKit((raiz) => {
    const año = new Date().getFullYear() + 1;
    const e = {
      que: 'Pagar la harina',
      ...cuando(`${año}-01-05 08:00`),
      donde: undefined,
      nota: undefined,
      repite: undefined,
    };
    const r = preparar(raiz, 'calendario', '--que', 'Pagar la harina', '--cuando', `${año}-01-05 08:00`, '--celular');
    assert.match(r.salida, /para «Pagar la harina»: \w+ 5 de enero de \d+, 8:00.*Guardar allá\.\n$/);
    const html = r.pagina();
    assert.ok(html.includes(cuadro(enGoogleCalendar(e)).d));
    assert.ok(html.includes(cuadro(comoEvento(e)).d));
    assert.equal(
      comoEvento(e),
      `BEGIN:VEVENT\nSUMMARY:Pagar la harina\nDTSTART:${año}0105T080000\nDTEND:${año}0105T083000\nEND:VEVENT`,
    );
    assert.match(html, /id="a" checked/);
    const varias = preparar(
      raiz,
      'calendario',
      '--que',
      'Pagar',
      '--cuando',
      `${año}-01-05`,
      '--que',
      'Entregar',
      '--cuando',
      `${año}-01-09 08:00`,
      '--celular',
    );
    assert.match(varias.salida, /2 cuadros, uno tras otro: «Pagar»: .*; «Entregar»: /);
    assert.equal(varias.pagina().match(/<main class="p\d">/g).length, 2);
    assert.match(varias.pagina(), /<label class="sigue" for="p1">/);
    assert.equal(
      preparar(
        raiz,
        'calendario',
        '--que',
        'Pagar',
        '--cuando',
        `${año}-01-05`,
        '--que',
        'Entregar',
        '--cuando',
        `${año}-01-09`,
        '--aqui',
      ).salida.match(/^Abriría: https:\/\/calendar/gm).length,
      2,
    );
    // Lo dijo una vez y queda: desde ahí todo sale al celular, salvo lo que pida ver aquí
    assert.equal(preparar(raiz, 'ajustes', '--celular', 'iphone').codigo, 0);
    assert.match(preparar(raiz, 'calendario', '--que', 'x', '--cuando', `${año}-01-05`).pagina(), /id="b" checked/);
    assert.match(preparar(raiz, 'whatsapp', '--texto', 'Hola').salida, /celular\.html/);
    assert.match(
      preparar(raiz, 'whatsapp', '--texto', 'Hola', '--aqui').salida,
      /Abriría: https:\/\/wa\.me\/\?text=Hola/,
    );
    assert.equal(preparar(raiz, 'ajustes', '--aqui').codigo, 0);
    assert.match(preparar(raiz, 'whatsapp', '--texto', 'Hola').salida, /Abriría: https:.*solo en el celular: node/s);
  }));
