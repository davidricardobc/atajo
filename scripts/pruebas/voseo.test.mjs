// Pruebas de lo que se ve en pantalla cuando a la persona se le habla de vos.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deVos } from '../lib/voseo.mjs';
import { TEXTOS } from '../lib/tablero-textos.mjs';
import { TEXTOS_CELULAR } from '../lib/celular.mjs';

const planas = (x) =>
  typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(planas) : [];

test('de tú a vos cambian los verbos y nada más', () => {
  for (const [tu, vos] of [
    ['¿Qué necesitas? Dilo con tus palabras', '¿Qué necesitás? Decilo con tus palabras'],
    ['Contéstale, o pídele otra cosa', 'Contestale, o pedile otra cosa'],
    ['Te toca a ti', 'Te toca a vos'],
    [
      'No pude abrir la ventana. Abre Atajo y escribe /remote-control.',
      'No pude abrir la ventana. Abrí Atajo y escribí /remote-control.',
    ],
    [
      'Se abre con el texto puesto. Nada sale hasta que tú le des enviar.',
      'Se abre con el texto puesto. Nada sale hasta que vos le des enviar.',
    ],
    ['Escribe lo que necesites, con tus palabras.', 'Escribí lo que necesites, con tus palabras.'],
    ['Claude lee lo que le escribes', 'Claude lee lo que le escribís'],
    ['WhatsApp puede bloquear a quien les escribe a muchos', 'WhatsApp puede bloquear a quien les escribe a muchos'],
    ['Eres tú', 'Sos vos'],
    ['partidos y tilde', 'partidos y tilde'],
  ])
    assert.equal(deVos(tu), vos);
  assert.deepEqual(deVos({ habla: 'es', van: 3, l: ['Pégalo'] }), { habla: 'vos', van: 3, l: ['Pegalo'] });
});

test('en las páginas no queda ninguna orden de tú: un texto nuevo sin su par se nota aquí', () => {
  const quedan = [...planas(deVos(TEXTOS.es)), ...planas(deVos(TEXTOS_CELULAR.es))]
    .flatMap((t) => t.match(/\p{L}+/gu) ?? [])
    .filter(
      (p) =>
        /[áéíóú]\p{L}*[^áéíóúaeiou]\p{L}*(?:le|lo|la|me|te)$/iu.test(p) && !/(?:ándo|iéndo|ár|ér|ír)\p{L}+$/iu.test(p),
    );
  assert.deepEqual([...new Set(quedan)].sort(), ['Mandátelo', 'Recordámelo'], 'esas dos sí llevan tilde de vos');
});
