// Pruebas de cada cuánto se repite algo (lib/cuando.mjs) y de cómo se le dice al reloj de cada sistema (lib/despertador.mjs).
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { borrarKit, carpetaTemporal, crearKit } from './ayuda.mjs';
import { alReloj, decirCuando, leerCuando, proxima, ultima } from '../lib/cuando.mjs';
import {
  esDeAqui,
  leerReloj,
  paraCron,
  paraMac,
  paraSystemd,
  paraWindows,
  ponerReloj,
  quitarReloj,
} from '../lib/despertador.mjs';
import { hablarComo } from '../lib/idiomas.mjs';

const enIngles = (hacer) => {
  hablarComo(true);
  try {
    return hacer();
  } finally {
    hablarComo(false);
  }
};
const c = (dias, horas = '8') => leerCuando({ dias, horas });
const JUEVES = new Date(2026, 11, 24, 15, 0); // Nochebuena

test('entiende los días y las horas como se escriben, y los dice como se habla', () => {
  hablarComo(false);
  for (const [dias, horas, dice] of [
    ['lunes', '8:00', 'cada lunes a las 8:00 a. m.'],
    ['cada lunes', '8 am', 'cada lunes a las 8:00 a. m.'],
    ['los lunes y jueves', '7:30, 2 pm', 'los lunes y jueves a las 7:30 a. m. y 2:00 p. m.'],
    ['lunes a sábado', '1 p. m.', 'de lunes a sábado a la 1:00 p. m.'],
    ['sábado y domingo', '10', 'los sábados y domingos a las 10:00 a. m.'],
    ['todos los días', '18:00', 'todos los días a las 6:00 p. m.'],
    ['hábiles', '7', 'los días hábiles a las 7:00 a. m.'],
    ['1, 15', 'mediodía', 'el 1 y el 15 de cada mes a las 12:00 p. m.'],
    ['el último de cada mes', '17', 'el último día de cada mes a las 5:00 p. m.'],
    ['2027-01-03', '9', 'el domingo 3 de enero a las 9:00 a. m.'],
  ])
    assert.equal(decirCuando(c(dias, horas)), dice, dias);
  enIngles(() => {
    for (const [dias, horas, dice] of [
      ['every monday', 'at 8 am', 'every Monday at 8:00 AM'],
      ['mon, thu', '7:30 and 2pm', 'every Monday and Thursday at 7:30 AM and 2:00 PM'],
      ['monday to friday', '9', 'Monday to Friday at 9:00 AM'],
      ['everyday', 'noon', 'every day at 12:00 PM'],
      ['workdays', '7', 'every working day at 7:00 AM'],
      ['1st and 15th', '13:00', 'on the 1st and the 15th of each month at 1:00 PM'],
      ['last', '5 pm', 'on the last day of each month at 5:00 PM'],
    ])
      assert.equal(decirCuando(c(dias, horas)), dice, dias);
  });
  for (const [dias, horas, no] of [
    ['cuando sea', '8', /no entendí el día «cuando sea»/],
    ['lunes', 'temprano', /no entendí la hora «temprano»/],
    ['lunes', '25:00', /no entendí la hora/],
    ['lunes', '13 pm', /no entendí la hora/],
    ['lunes, 15', '8', /de la semana o del mes/],
    ['32', '8', /no entendí el día/],
    ['', '8', /falta cuándo/],
    ['lunes', '1,2,3,4,5,6,7', /más de seis veces/],
  ]) {
    assert.throws(() => c(dias, horas), no, `${dias} ${horas}`);
  }
});

test('la última vez que tocaba y la próxima: hoy, festivos, meses cortos y una sola vez', () => {
  const dia = (d) => d && `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${d.getMinutes()}`;
  const par = (q, ahora = JUEVES) => [dia(ultima(q, ahora)), dia(proxima(q, ahora))];
  assert.deepEqual(par(c('lunes')), ['2026-12-21 8:0', '2026-12-28 8:0']);
  assert.deepEqual(par(c('jueves', '8, 16')), ['2026-12-24 8:0', '2026-12-24 16:0']);
  assert.deepEqual(par(c('jueves', '15')), ['2026-12-24 15:0', '2026-12-31 15:0'], 'a la hora en punto, ya tocó');
  assert.deepEqual(par(c('último')), ['2026-11-30 8:0', '2026-12-31 8:0']);
  assert.deepEqual(
    par(c('31'), new Date(2027, 1, 10)),
    ['2027-1-31 8:0', '2027-2-28 8:0'],
    'un mes de 28 días también tiene último',
  );
  assert.deepEqual(
    par(c('2027-01-03')),
    [undefined, '2027-1-3 8:0'].map((x) => x ?? null),
  );
  assert.deepEqual(par(c('2026-12-20')), ['2026-12-20 8:0', null]);
  const [, habil] = par(c('hábiles'));
  assert.ok(['2026-12-25 8:0', '2026-12-28 8:0'].includes(habil), habil);
  assert.deepEqual(
    alReloj(c('último', '17:30')),
    [{ hora: 17, minuto: 30, mes: [28, 29, 30, 31] }],
    'el reloj suena de sobra, y ultima() decide',
  );
});

test('así se lo dice a cada sistema, con una carpeta de nombre raro', () => {
  const orden = [
    'C:\\Program Files\\nodejs\\node.exe',
    "C:\\Users\\José & Ana\\it's 100%\\cada.mjs",
    'tocan',
    '--raiz',
    'C:\\Ana\\',
  ];
  const relojes = [
    ...alReloj(c('lunes, jueves', '7:05')),
    ...alReloj(c('1, 15')),
    ...alReloj(c('2027-01-03', '14:30')),
  ];
  const w = paraWindows({ orden, relojes, ahora: JUEVES });
  assert.match(
    w,
    /<StartBoundary>2026-12-24T07:05:00<\/StartBoundary><EndBoundary>2027-03-26T23:59:59<\/EndBoundary><Enabled>true<\/Enabled><ScheduleByWeek><DaysOfWeek><Monday \/><Thursday \/><\/DaysOfWeek>/,
  );
  assert.match(w, /<DaysOfMonth><Day>1<\/Day><Day>15<\/Day><\/DaysOfMonth>/);
  assert.match(w, /<TimeTrigger><StartBoundary>2027-01-03T14:30:00/);
  assert.match(
    w,
    /conhost\.exe<\/Command><Arguments>--headless &quot;C:\\Program Files\\nodejs\\node\.exe&quot; &quot;C:\\Users\\José &amp; Ana\\it's 100%\\cada\.mjs&quot; &quot;tocan&quot; &quot;--raiz&quot; &quot;C:\\Ana\\\\&quot;<\/Arguments>/,
  );
  assert.match(
    w,
    /<DeleteExpiredTaskAfter>P1D/,
    'si alguien borra la carpeta sin quitarla, se va sola a los tres meses',
  );
  assert.match(
    paraWindows({ orden, relojes: alReloj(c('2027-08-01')), ahora: JUEVES }),
    /2027-08-01T08:00:00<\/StartBoundary><EndBoundary>2027-08-31T/,
    'una fecha más lejos no se vence antes de llegar',
  );
  assert.match(w, /<StartWhenAvailable>true/);
  assert.match(w, /<RunLevel>LeastPrivilege/);
  assert.match(w, /<DisallowStartIfOnBatteries>false/);
  const etiqueta = 'co.atajo.x';
  const m = paraMac({ etiqueta, orden, relojes });
  assert.match(m, /<string>C:\\Users\\José &amp; Ana\\it's 100%\\cada\.mjs<\/string>/);
  assert.equal(m.match(/<key>Hour<\/key>/g).length, 5, 'dos días de la semana, dos del mes y una fecha');
  assert.match(
    m,
    /<key>Month<\/key><integer>1<\/integer><key>Day<\/key><integer>3<\/integer><key>Hour<\/key><integer>14<\/integer>/,
  );
  const s = paraSystemd({ orden, relojes });
  assert.match(
    s.reloj,
    /OnCalendar=Mon,Thu \*-\*-\* 07:05:00\nOnCalendar=\*-\*-1,15 08:00:00\nOnCalendar=2027-01-03 14:30:00\nPersistent=true/,
  );
  assert.match(
    s.servicio,
    /ExecStart="C:\\\\Program Files\\\\nodejs\\\\node\.exe" "C:\\\\Users\\\\José & Ana\\\\it's 100%%\\\\cada\.mjs"/,
  );
  assert.deepEqual(paraCron({ etiqueta, orden: ["/x/it's 5%", 'tocan'], relojes }), [
    "5 7 * * 1,4 '/x/it'\\''s 5\\%' 'tocan' > /dev/null 2>&1 # co.atajo.x",
    "0 8 1,15 * * '/x/it'\\''s 5\\%' 'tocan' > /dev/null 2>&1 # co.atajo.x",
    "30 14 3 1 * '/x/it'\\''s 5\\%' 'tocan' > /dev/null 2>&1 # co.atajo.x",
    "@reboot '/x/it'\\''s 5\\%' 'tocan' > /dev/null 2>&1 # co.atajo.x",
  ]);
});

test('una entrada por carpeta: se cambia encima, no se repite si está igual, y se quita completa en los cuatro sistemas', () => {
  for (const sistema of ['windows', 'mac', 'systemd', 'cron']) {
    const [raiz, casa] = [crearKit(), carpetaTemporal()];
    Object.assign(process.env, { ATAJO_RELOJ_DE_PRUEBA: casa, ATAJO_RELOJ_SISTEMA: sistema });
    try {
      const ordenes = () =>
        fs
          .readFileSync(path.join(casa, 'ordenes.txt'), 'utf8')
          .trim()
          .split('\n')
          .map((l) => JSON.parse(l));
      assert.equal(esDeAqui(raiz), false);
      assert.deepEqual(ponerReloj(raiz, alReloj(c('lunes')), JUEVES), { como: sistema });
      const antes = ordenes().length;
      const { id } = leerReloj(raiz);
      ponerReloj(raiz, alReloj(c('lunes')), JUEVES);
      assert.equal(ordenes().length, antes, 'ya estaba así');
      ponerReloj(raiz, alReloj(c('lunes')), new Date(2027, 0, 4, 9));
      assert.ok(ordenes().length > antes, 'cada mes se pone otra vez, para que no se venza');
      ponerReloj(raiz, alReloj(c('martes')), new Date(2027, 0, 4, 9));
      assert.ok(ordenes().length > antes);
      assert.equal(leerReloj(raiz).id, id);
      assert.equal(esDeAqui(raiz), true);
      // La copia de la carpeta trae la nota: no toca el reloj de la otra ni hace lo de ella
      const copia = crearKit();
      fs.mkdirSync(path.join(copia, '.atajo'));
      fs.copyFileSync(path.join(raiz, '.atajo', 'reloj.json'), path.join(copia, '.atajo', 'reloj.json')); // cpSync se cae con tildes en la ruta (Node 24 en Windows)
      assert.equal(esDeAqui(copia), false);
      const van = ordenes().length;
      quitarReloj(copia);
      assert.equal(ordenes().length, van);
      assert.ok(leerReloj(raiz));
      quitarReloj(raiz);
      assert.equal(leerReloj(raiz), null);
      assert.match(
        JSON.stringify(ordenes().slice(van)),
        {
          windows: /schtasks\.exe","\/delete","\/tn","Atajo /,
          mac: /launchctl","bootout"/,
          systemd: /"disable","--now"/,
          cron: /crontab","-"/,
        }[sistema],
      );
      const quedan = fs.readdirSync(casa, { recursive: true }).filter((x) => /\.(?:plist|timer|service)$/.test(x));
      assert.deepEqual(quedan, [], sistema);
      borrarKit(copia);
    } finally {
      delete process.env.ATAJO_RELOJ_DE_PRUEBA;
      delete process.env.ATAJO_RELOJ_SISTEMA;
      borrarKit(raiz);
    }
  }
});
