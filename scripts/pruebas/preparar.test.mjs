// Pruebas de scripts/preparar.mjs: deja listo, nunca envía. Siempre en modo simulado, no abre ni copia nada.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { crearKit, borrarKit, RAIZ_SCRIPTS } from './ayuda.mjs';
import { enWhatsapp, enCorreo, enGoogleCalendar, comoIcs, cuando } from '../preparar.mjs';
import { comoTexto, leerDocumento } from '../lib/documento.mjs';
import { numero } from '../lib/telefono.mjs';

const preparar = (raiz, ...argumentos) => {
  const r = spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'preparar.mjs'), ...argumentos], {
    cwd: raiz,
    encoding: 'utf8',
    env: { ...process.env, ATAJO_ABRIR_SIMULAR: '1', TZ: 'America/Bogota' },
  });
  return { codigo: r.status, salida: r.stdout, error: r.stderr };
};
const conKit = (hacer) => {
  const raiz = crearKit({ conEspacio: true });
  try {
    return hacer(raiz, (rel, t) => {
      const r = path.join(raiz, rel);
      fs.mkdirSync(path.dirname(r), { recursive: true });
      fs.writeFileSync(r, t);
      return rel;
    });
  } finally {
    borrarKit(raiz);
  }
};
const adonde = (salida) => new URL(/Abriría: (\S+)/.exec(salida)[1]);

test('un teléfono queda con su indicativo, venga como venga', () => {
  for (const [t, da] of [
    ['300 123 4567', '573001234567'],
    ['+57 (300) 123-4567', '573001234567'],
    ['0057 300 1234567', '573001234567'],
    ['573001234567', '573001234567'],
    ['+34 600 11 22 33', '34600112233'],
    ['0300 123 4567', '573001234567'],
  ])
    assert.equal(numero(t, '57'), da, t);
  for (const t of ['Ana', '123', '']) assert.throws(() => numero(t, '57'));
  assert.throws(() => numero('300 123 4567', ''), /con su indicativo/);
});

test('las direcciones van siempre a los mismos sitios y con el texto escapado', () => {
  const malo = 'Hola & <b>?\n#x&to=otro@malo.example';
  for (const [d, sitio] of [
    [enWhatsapp('573001234567', malo), 'wa.me'],
    [enCorreo('gmail', 'a@b.co', malo, malo), 'mail.google.com'],
    [enCorreo('outlook', 'a@b.co', malo, malo), 'outlook.live.com'],
    [enGoogleCalendar({ que: malo, ...cuando('2027-01-05 10:00') }), 'calendar.google.com'],
  ]) {
    const u = new URL(d);
    assert.equal(u.host, sitio);
    assert.ok([...u.searchParams.values()].includes(malo), sitio);
    assert.equal(u.searchParams.getAll('to').filter((x) => x !== 'a@b.co').length, 0);
  }
  assert.match(enCorreo('programa', 'a@b.co', 'Hola', 'uno\ndos'), /^mailto:a@b\.co\?subject=Hola&body=uno%0D%0Ados$/);
  assert.equal(enWhatsapp('', ''), 'https://web.whatsapp.com/');
});

test('de un archivo sale el mensaje limpio: sin título, sin marcas y sin lo que es solo para la persona', () =>
  conKit((raiz, poner) => {
    const md = poner(
      'mis-cosas/clientes/optica/mensaje.md',
      '# Mensaje para Lucía\n\nHola, **Lucía**.\n\n- uno\n- dos\n\n<!-- solo para ti -->\n\nDebe 700.000\n',
    );
    const w = preparar(raiz, 'whatsapp', '--a', '+57 300 123 4567', '--de', md);
    assert.equal(adonde(w.salida).searchParams.get('text'), 'Hola, *Lucía*.\n\n- uno\n- dos');
    assert.match(w.salida, /para \+573001234567\. No se ha enviado: falta que la persona le dé Enviar/);
    assert.equal(
      adonde(
        preparar(raiz, 'correo', '--a', 'lucia@optica.co', '--asunto', 'Avisos', '--de', md).salida,
      ).searchParams.get('body'),
      'Hola, Lucía.\n\n- uno\n- dos',
    );
    assert.equal(comoTexto(leerDocumento('| Qué | Valor |\n|---|---|\n| Fotos | $ 100 |').bloques), '- Fotos · $ 100');
  }));

test('lo que se repite cae siempre bien: el último día del mes, y la misma hora aunque el reloj cambie en verano', () => {
  const e = (dia, repite) => ({ que: 'Pagar', ...cuando(`${dia} 10:00`), repite });
  const regla = (dia, repite) => /RRULE:(\S+)/.exec(comoIcs(e(dia, repite)))[1];
  assert.deepEqual(
    [regla('2026-12-28', 'mes'), regla('2026-12-29', 'mes'), regla('2026-12-30', 'mes'), regla('2026-12-31', 'mes')],
    [
      'FREQ=MONTHLY',
      'FREQ=MONTHLY;BYMONTHDAY=28,29;BYSETPOS=-1',
      'FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1',
      'FREQ=MONTHLY;BYMONTHDAY=-1',
    ],
  );
  assert.deepEqual(
    [regla('2028-02-29', 'ano'), regla('2027-02-28', 'ano'), regla('2026-12-31', 'semana')],
    ['FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1', 'FREQ=YEARLY', 'FREQ=WEEKLY'],
  );
  assert.match(decodeURIComponent(enGoogleCalendar(e('2026-12-31', 'mes'))), /recur=RRULE:FREQ=MONTHLY;BYMONTHDAY=-1/);
  const enZona = (TZ) => {
    const r = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { comoIcs, cuando } from ${JSON.stringify(pathToFileURL(path.join(RAIZ_SCRIPTS, 'preparar.mjs')).href)}; for (const repite of ['semana', undefined]) console.log(/DTSTART:(\\S+)/.exec(comoIcs({ que: 'x', ...cuando('2026-12-28 10:00'), repite }))[1]);`,
      ],
      { env: { ...process.env, TZ }, encoding: 'utf8' },
    );
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim().split(/\r?\n/);
  };
  assert.deepEqual(
    enZona('America/New_York'),
    ['20261228T100000', '20261228T150000Z'],
    'cada lunes a las 10 es a las 10 también en verano',
  );
  assert.deepEqual(enZona('America/Bogota'), ['20261228T150000Z', '20261228T150000Z']);
});

test('si falta un dato, o el archivo es de afuera, no abre nada', () =>
  conKit((raiz, poner) => {
    const afuera = path.join(path.dirname(raiz), 'ajeno.md');
    fs.writeFileSync(afuera, 'ajeno');
    poner('.env', 'CLAVE=1');
    for (const [argumentos, dice] of [
      [['whatsapp', '--texto', 'Hola [nombre]'], /falta llenar \[nombre\]/],
      [['whatsapp', '--de', afuera], /fuera de la carpeta/],
      [['copiar', '--de', '.env'], /claves/],
      [['correo', '--a', 'no-es-correo', '--texto', 'x'], /no tengo a no-es-correo/],
      [['correo', '--a', 'a@b', '--texto', 'x'], /no es un correo/],
      [['whatsapp'], /falta el mensaje/],
      [['sms', '--texto', 'x'], /no conozco/],
      [['calendario', '--que', 'x', '--cuando', '2027-02-30 10:00'], /no existe/],
      [['calendario', '--que', 'x', '--cuando', '2020-01-01 10:00'], /ya pasó/],
      [['calendario', '--que', 'x', '--cuando', 'mañana'], /falta el día/],
    ]) {
      const r = preparar(raiz, ...argumentos);
      assert.equal(r.codigo, 1, argumentos.join(' '));
      assert.match(r.error, dice);
      assert.doesNotMatch(r.salida, /Abriría|Copiaría/);
    }
  }));

test('un mensaje largo queda copiado; un archivo para adjuntar, señalado en su carpeta', () =>
  conKit((raiz, poner) => {
    const largo = 'Una frase con tildes, así. '.repeat(120).trim();
    const r = preparar(
      raiz,
      'whatsapp',
      '--a',
      '+573001234567',
      '--texto',
      largo,
      '--con',
      poner('entregas/x.pdf', 'x'),
    );
    assert.match(r.salida, /Copiaría: Una frase/);
    assert.equal(adonde(r.salida).href, 'https://wa.me/573001234567');
    assert.match(r.salida, /pegarlo ahí con Ctrl\+V/);
    assert.match(r.salida, /Mostraría: .*x\.pdf[\s\S]*falta que lo arrastre/);
    const solo = preparar(raiz, 'whatsapp', '--a', '+573001234567', '--texto', 'Hola', '--sin-abrir').salida;
    assert.doesNotMatch(solo, /Abriría/);
    assert.match(solo, /^https:\/\/wa\.me\/573001234567\?text=Hola$/m);
  }));

test('calendario: dice el día de la semana, y como archivo lo entiende cualquier calendario', () =>
  conKit((raiz) => {
    const año = new Date().getFullYear() + 1;
    const g = preparar(
      raiz,
      'calendario',
      '--que',
      'Llamar a la contadora',
      '--cuando',
      `${año}-03-01 15:30`,
      '--repite',
      'mes',
    );
    assert.match(
      g.salida,
      new RegExp(`(lunes|martes|miércoles|jueves|viernes|sábado|domingo) 1 de marzo de ${año}, 3:30.*cada mes`),
    );
    assert.equal(adonde(g.salida).searchParams.get('dates'), `${año}0301T153000/${año}0301T160000`);
    assert.equal(preparar(raiz, 'ajustes', '--calendario', 'archivo').codigo, 0);
    assert.match(
      preparar(raiz, 'calendario', '--que', 'Pagar arriendo', '--cuando', `${año}-03-01`).salida,
      /todo el día/,
    );
    const ics = fs.readFileSync(path.join(raiz, '.atajo/calendario', `${año}0301-pagar-arriendo.ics`), 'utf8');
    assert.match(ics, new RegExp(`DTSTART;VALUE=DATE:${año}0301\\r\\nDTEND;VALUE=DATE:${año}0302\\r\\n`));
    const uno = comoIcs({
      que: `Reunión, larga; con "todos" ${'ñ'.repeat(60)}`,
      ...cuando('2027-01-05 10:00'),
      nota: 'uno\ndos',
    });
    assert.match(uno, /BEGIN:VALARM\r\nACTION:DISPLAY/);
    assert.match(uno.replace(/\r\n /g, ''), /SUMMARY:Reunión\\, larga\\; con "todos" ñ{60}\r\nDESCRIPTION:uno\\ndos/);
    assert.ok(
      uno.split('\r\n').every((l) => Buffer.byteLength(l) <= 75),
      'ninguna línea pasa de 75 bytes',
    );
  }));
