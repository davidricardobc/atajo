// El reloj del computador que despierta a Atajo para lo que hace solo: el Programador de tareas en Windows, launchd en Mac, y systemd o cron
// en Linux. Es un despertador y nada más: a la hora corre `cada.mjs tocan`, y ahí se mira qué toca de verdad.
//
// - Una entrada por cada carpeta de Atajo, con todas las horas, sin permisos de administrador. Se llama siempre igual: la nueva queda encima
//   de la de antes, y se quita completa.
// - No prende un computador apagado ni despierta uno suspendido: lo que se pasó se hace apenas vuelve.
// - En Windows corre sin abrir ninguna ventana. Solo lo toca un programa que corre aparte de esa entrada: en Mac, quitarla la detiene.
// - En Windows se vence sola a los tres meses, y se renueva al abrir Atajo: si alguien borra la carpeta sin quitarla, no queda ahí para siempre.
// - Si este computador no deja (una empresa que lo bloquea, un Linux sin systemd ni cron), no es un error: se hace al abrir Atajo.
//
// En las pruebas, ATAJO_RELOJ_DE_PRUEBA=<carpeta>: lo que iba para el computador queda escrito ahí y no se toca nada más.

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { deWindows } from './abrir.mjs';
import { KIT, leerTexto } from './comun.mjs';
import { deIso, enIso, masDias } from './fechas.mjs';
import { di } from './idiomas.mjs';

const NOTA = (raiz) => path.join(raiz, '.atajo', 'reloj.json');
export function leerReloj(raiz) {
  try {
    return JSON.parse(leerTexto(NOTA(raiz)));
  } catch {
    return null;
  }
}

const dos = (n) => String(n).padStart(2, '0');
const xml = (t) => String(t).replace(/[&<>"]/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x]);
const queEs = () =>
  di(
    'Despierta a Atajo para lo que hace solo. Se quita diciéndole: «quita lo programado».',
    'Wakes Atajo up for what it does on its own. To remove it, tell it: "take out what is scheduled".',
  );

// ---------- Cómo se escribe en cada sistema ----------

const EN_WINDOWS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MESES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
/** Los argumentos de un programa de Windows en un solo renglón, cada uno entre comillas. */
const enUnRenglon = (l) => l.map((x) => `"${x.replace(/(\\*)$/, '$1$1')}"`).join(' ');

const DURA = 92; // días
export function paraWindows({ orden, relojes, ahora = new Date() }) {
  const [desde, vence] = [0, DURA].map((n) => enIso(masDias(ahora, n)));
  const suena = ({ hora, minuto, semana, mes, fecha }) => {
    const inicio = `<StartBoundary>${fecha ?? desde}T${dos(hora)}:${dos(minuto)}:00</StartBoundary><EndBoundary>${fecha && fecha > vence ? enIso(masDias(deIso(fecha), 30)) : vence}T23:59:59</EndBoundary><Enabled>true</Enabled>`;
    if (fecha) return `<TimeTrigger>${inicio}</TimeTrigger>`;
    const cada = mes
      ? `<ScheduleByMonth><DaysOfMonth>${mes.map((n) => `<Day>${n}</Day>`).join('')}</DaysOfMonth><Months>${MESES.map((m) => `<${m} />`).join('')}</Months></ScheduleByMonth>`
      : `<ScheduleByWeek><DaysOfWeek>${semana.map((n) => `<${EN_WINDOWS[n]} />`).join('')}</DaysOfWeek><WeeksInterval>1</WeeksInterval></ScheduleByWeek>`;
    return `<CalendarTrigger>${inicio}${cada}</CalendarTrigger>`;
  };
  return `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Author>Atajo</Author><Description>${xml(queEs())}</Description></RegistrationInfo>
  <Triggers>${relojes.map(suena).join('')}</Triggers>
  <Principals><Principal id="Author"><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <DeleteExpiredTaskAfter>P1D</DeleteExpiredTaskAfter>
    <StartWhenAvailable>true</StartWhenAvailable>
    <ExecutionTimeLimit>PT12H</ExecutionTimeLimit>
  </Settings>
  <Actions Context="Author"><Exec><Command>${xml(deWindows('conhost.exe'))}</Command><Arguments>${xml(`--headless ${enUnRenglon(orden)}`)}</Arguments></Exec></Actions>
</Task>
`.replace(/\r?\n/g, '\r\n');
}

const cruzar = (dias, armar) => dias.map(armar).join('');
export function paraMac({ etiqueta, orden, relojes }) {
  const uno = (x) =>
    `<dict>${Object.entries(x)
      .map(([k, v]) => `<key>${k}</key><integer>${v}</integer>`)
      .join('')}</dict>`;
  const suena = ({ hora: Hour, minuto: Minute, semana, mes, fecha }) => {
    if (fecha) {
      const [, Month, Day] = fecha.split('-').map(Number);
      return uno({ Month, Day, Hour, Minute });
    }
    return mes
      ? cruzar(mes, (Day) => uno({ Day, Hour, Minute }))
      : cruzar(semana, (Weekday) => uno({ Weekday, Hour, Minute }));
  };
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<!-- ${xml(queEs())} -->
<plist version="1.0"><dict>
  <key>Label</key><string>${etiqueta}</string>
  <key>ProgramArguments</key><array>${orden.map((x) => `<string>${xml(x)}</string>`).join('')}</array>
  <key>StartCalendarInterval</key><array>${relojes.map(suena).join('')}</array>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Background</string>
</dict></plist>
`;
}

const EN_SYSTEMD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function paraSystemd({ orden, relojes }) {
  const citado = orden
    .map((x) => `"${x.replace(/[\\"]/g, '\\$&').replace(/%/g, '%%').replace(/\$/g, '$$$$')}"`)
    .join(' ');
  const suena = ({ hora, minuto, semana, mes, fecha }) =>
    `OnCalendar=${fecha ?? (mes ? `*-*-${mes.join(',')}` : `${semana.map((n) => EN_SYSTEMD[n]).join(',')} *-*-*`)} ${dos(hora)}:${dos(minuto)}:00`;
  return {
    servicio: `# ${queEs()}\n[Unit]\nDescription=Atajo\n\n[Service]\nType=oneshot\nExecStart=${citado}\n`,
    reloj: `# ${queEs()}\n[Unit]\nDescription=Atajo\n\n[Timer]\n${relojes.map(suena).join('\n')}\nPersistent=true\n\n[Install]\nWantedBy=timers.target\n`,
  };
}

export function paraCron({ etiqueta, orden, relojes }) {
  const citado = orden
    .map((x) => `'${x.replace(/'/g, "'\\''")}'`)
    .join(' ')
    .replace(/%/g, '\\%');
  const suena = ({ hora, minuto, semana, mes, fecha }) => {
    const [dia, m] = fecha ? [Number(fecha.slice(8)), Number(fecha.slice(5, 7))] : [mes ? mes.join(',') : '*', '*'];
    return `${minuto} ${hora} ${dia} ${m} ${semana ? semana.join(',') : '*'}`;
  };
  return [...relojes.map(suena), '@reboot'].map((cuando) => `${cuando} ${citado} > /dev/null 2>&1 # ${etiqueta}`); // cron no se acuerda de lo que se pasó con el computador apagado
}

// ---------- Ponerlo y quitarlo ----------

const dePrueba = () =>
  process.env.ATAJO_RELOJ_DE_PRUEBA ||
  (process.env.ATAJO_ABRIR_SIMULAR ? path.join(os.tmpdir(), `atajo-reloj-${process.pid}`) : '');
/** Corre algo del sistema, o lo anota si es una prueba. { ok, sale, dijo } */
function correr(programa, argumentos, { input } = {}) {
  const prueba = dePrueba();
  if (prueba) {
    fs.mkdirSync(prueba, { recursive: true });
    fs.appendFileSync(
      path.join(prueba, 'ordenes.txt'),
      `${JSON.stringify([path.basename(programa), ...argumentos])}\n`,
    );
    return { ok: true, sale: '', dijo: '' };
  }
  const r = spawnSync(programa, argumentos, { encoding: 'utf8', windowsHide: true, timeout: 8000, input });
  return {
    ok: !r.error && r.status === 0,
    sale: r.stdout ?? '',
    dijo: (r.error?.message ?? (r.stderr || r.stdout || '')).trim().split('\n')[0],
  };
}
const casa = () => dePrueba() || os.homedir();
function escribir(ruta, contenido) {
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, contenido);
  return ruta;
}
const plist = (etiqueta) => path.join(casa(), 'Library', 'LaunchAgents', `${etiqueta}.plist`);
const unidad = (etiqueta, que) =>
  path.join(
    process.env.XDG_CONFIG_HOME && !dePrueba() ? process.env.XDG_CONFIG_HOME : path.join(casa(), '.config'),
    'systemd',
    'user',
    `${etiqueta}.${que}`,
  );
const enMac = () => `gui/${process.getuid?.() ?? 501}`;
/** Las líneas de cron de la persona, sin las de esta carpeta. */
const cronDeElla = (etiqueta) =>
  correr('crontab', ['-l'])
    .sale.split('\n')
    .filter((l) => l && !l.endsWith(`# ${etiqueta}`));

const COMO = {
  windows: {
    poner({ nombre, ...x }, raiz) {
      const de = escribir(
        path.join(dePrueba() || path.join(raiz, '.atajo'), 'reloj.xml'),
        Buffer.from(`\ufeff${paraWindows(x)}`, 'utf16le'),
      );
      try {
        return correr(deWindows('schtasks.exe'), ['/create', '/tn', nombre, '/xml', de, '/f']);
      } finally {
        if (!dePrueba()) fs.rmSync(de, { force: true });
      }
    },
    quitar: ({ nombre }) => correr(deWindows('schtasks.exe'), ['/delete', '/tn', nombre, '/f']),
  },
  mac: {
    poner(x) {
      correr('launchctl', ['bootout', `${enMac()}/${x.etiqueta}`]); // la de antes, si había
      return correr('launchctl', ['bootstrap', enMac(), escribir(plist(x.etiqueta), paraMac(x))]);
    },
    quitar({ etiqueta }) {
      const r = correr('launchctl', ['bootout', `${enMac()}/${etiqueta}`]);
      fs.rmSync(plist(etiqueta), { force: true });
      return r;
    },
  },
  systemd: {
    poner(x) {
      const { servicio, reloj } = paraSystemd(x);
      escribir(unidad(x.etiqueta, 'service'), servicio);
      escribir(unidad(x.etiqueta, 'timer'), reloj);
      const r = correr('systemctl', ['--user', 'daemon-reload']);
      return r.ok ? correr('systemctl', ['--user', 'enable', '--now', `${x.etiqueta}.timer`]) : r;
    },
    quitar({ etiqueta }) {
      const r = correr('systemctl', ['--user', 'disable', '--now', `${etiqueta}.timer`]);
      for (const que of ['service', 'timer']) fs.rmSync(unidad(etiqueta, que), { force: true });
      correr('systemctl', ['--user', 'daemon-reload']);
      return r;
    },
  },
  cron: {
    poner: (x) => correr('crontab', ['-'], { input: `${[...cronDeElla(x.etiqueta), ...paraCron(x)].join('\n')}\n` }),
    quitar: (x) => correr('crontab', ['-'], { input: `${cronDeElla(x.etiqueta).join('\n')}\n` }),
  },
};
/** Con qué cuenta este computador, en orden. */
function deAqui() {
  const pedido = dePrueba() && process.env.ATAJO_RELOJ_SISTEMA;
  if (pedido) return [pedido];
  if (process.platform === 'win32') return ['windows'];
  if (process.platform === 'darwin') return ['mac'];
  return [
    correr('systemctl', ['--user', 'show-environment']).ok && 'systemd',
    !spawnSync('crontab', ['-l'], { stdio: 'ignore', timeout: 5000 }).error && 'cron',
  ].filter(Boolean);
}
const huella = (x) => crypto.createHash('sha1').update(JSON.stringify(x)).digest('hex');
const real = (r) => {
  try {
    return fs.realpathSync.native(r);
  } catch {
    return path.resolve(r);
  }
};
/** La copia de una carpeta trae la nota de la otra: si la de antes sigue ahí, este reloj no es de aquí. */
const esDeOtra = (raiz, nota) =>
  Boolean(nota?.raiz) && real(nota.raiz) !== real(raiz) && fs.existsSync(path.join(nota.raiz, 'kit.json'));
/** true si lo programado corre en este computador y desde esta carpeta. */
export const esDeAqui = (raiz) => {
  const nota = leerReloj(raiz);
  return Boolean(nota) && !esDeOtra(raiz, nota);
};

/**
 * Deja el reloj con estas horas. No hace nada si ya está así. Devuelve { como } con lo que se usó, o { como: '', no } si este computador no
 * dejó: entonces solo se hace al abrir Atajo. Sin horas (todo en pausa, o algo de una sola vez que ya pasó) lo quita del computador, y la nota
 * se queda: lo programado sigue siendo de esta carpeta.
 */
export function ponerReloj(raiz, relojes, ahora = new Date()) {
  const antes = leerReloj(raiz);
  const nota = antes && !esDeOtra(raiz, antes) ? antes : null;
  if (!relojes.length) {
    delComputador(raiz, nota);
    if (nota) escribir(NOTA(raiz), `${JSON.stringify({ ...nota, como: '', huella: '' }, null, 1)}\n`);
    return { como: '' };
  }
  const id = nota?.id ?? huella(real(raiz)).slice(0, 8);
  const orden = [process.execPath, path.join(KIT, 'scripts', 'cada.mjs'), 'tocan', '--raiz', real(raiz)];
  const x = { id, nombre: `Atajo ${id}`, etiqueta: `co.atajo.${id}`, orden, relojes };
  const quedo = huella([orden, relojes, enIso(ahora).slice(0, 7)]); // cada mes se pone otra vez, para que no se venza
  if (nota?.huella === quedo && nota.como) return { como: nota.como };
  let [como, no] = ['', di('este computador no tiene con qué', 'this computer has nothing to do it with')];
  for (const c of deAqui()) {
    let r;
    try {
      r = COMO[c].poner({ ...x, ahora }, raiz);
    } catch (e) {
      r = { ok: false, dijo: e.message };
    }
    if (r.ok) {
      como = c;
      break;
    }
    no = r.dijo;
  }
  // Con qué caminos corre: a esa hora no hay una consola que los traiga
  const entorno = Object.fromEntries(
    ['PATH', 'Path', 'CLAUDE_CONFIG_DIR']
      .filter((k) => process.env[k])
      .map((k) => [k === 'Path' ? 'PATH' : k, process.env[k]]),
  );
  escribir(NOTA(raiz), `${JSON.stringify({ id, raiz: real(raiz), como, huella: quedo, entorno }, null, 1)}\n`);
  return como ? { como } : { como, no };
}

function delComputador(raiz, nota) {
  if (nota?.como && !esDeOtra(raiz, nota))
    COMO[nota.como]?.quitar({ nombre: `Atajo ${nota.id}`, etiqueta: `co.atajo.${nota.id}` });
}
/** Ya no hay nada programado: no queda ni la entrada ni la nota. */
export function quitarReloj(raiz) {
  delComputador(raiz, leerReloj(raiz));
  fs.rmSync(NOTA(raiz), { force: true });
}
