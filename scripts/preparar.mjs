#!/usr/bin/env node
// Deja listo lo que la persona manda con un clic: un WhatsApp, un correo, un evento del calendario o un texto copiado.
// Aquí nada se envía. Se abre con el texto puesto y ella lee, corrige y le da enviar o guardar.
//
// Uso:
//   node scripts/preparar.mjs whatsapp --a '300 123 4567' --texto 'Hola, don Gustavo…'      (o --de <mensaje.md>)
//   node scripts/preparar.mjs correo --a 'ana@ejemplo.com' --asunto 'Cotización' --de <mensaje.md>
//   node scripts/preparar.mjs calendario --que 'Llamar a la contadora' --cuando '2026-12-26 10:00'
//        [--minutos 30] [--donde 'Calle 1'] [--nota 'pedirle los extractos'] [--repite dia|semana|mes|año]
//   node scripts/preparar.mjs copiar --de <mensaje.md>                                    queda copiado, para pegar
//        --celular                          muestra un cuadro: la persona le apunta la cámara y se le abre allá, ya escrito
//        --aqui                             lo abre en este computador, aunque ella lo tenga siempre en el celular
//        Varias de una vez: se repiten las opciones (--que … --cuando … --que … --cuando …)
//        A varias personas: --a 'Luis' --a 'Ana' --texto '¡Hola, [nombre]! …' [--titulo 'Precios nuevos'] [--cierra 1]. Quedan en fila en
//        su tablero, cada una con su nombre; al terminar sale anotado a quiénes y se cierra ese pendiente de la Cola
//        --con 'entregas/Cotización.pdf'   además abre la carpeta con ese archivo señalado, para arrastrarlo
//        --sin-abrir                        solo muestra la dirección. Si ella está escribiendo desde el celular, es lo que hace siempre
//        --a también es un nombre que ya tenga ('Luis'). Con 'Luis 300 123 4567' queda guardado para la próxima
//   node scripts/preparar.mjs dia                                         el día en el celular: un cuadro con lo de hoy, para su propio chat
//   node scripts/preparar.mjs contactos ['Luis']                           a quién tiene guardado, o los que se llaman así
//        --trae bandeja/contactos.vcf       pasa los que exportó del celular, de contacts.google.com o de Outlook (.vcf o .csv)
//   node scripts/preparar.mjs ajustes [--correo gmail|outlook|programa] [--calendario google|archivo] [--indicativo 57]
//        --celular android|iphone           desde ahora, siempre al celular     --aqui   desde ahora, en este computador
//
// - Solo abre WhatsApp, Gmail, Outlook, Google Calendar o el programa de correo. No acepta otra dirección.
// - De un .md sale el texto sin marcas: sin el primer título y sin lo que siga a <!-- solo para ti -->.
// - Si el texto todavía trae algo [entre corchetes], no abre nada: es un dato que falta. [nombre] se llena solo con el de cada quien.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import {
  encontrarRaiz,
  leerArgumentos,
  leerKit,
  leerTexto,
  cambiarAjustes,
  deAUno,
  diaSemana,
  esEjecucionDirecta,
  revisarMonto,
} from './lib/comun.mjs';
import { lugar } from './lib/lugares.mjs';
import { abrirYa, desdeElCelular, deWindows, mostrarEnCarpeta, simulado } from './lib/abrir.mjs';
import {
  SU_NOMBRE,
  aQuien,
  aSuNombre,
  buscarContacto,
  guardarContacto,
  leerContactos,
  traerContactos,
} from './lib/contactos.mjs';
import { comoTexto, leerDocumento } from './lib/documento.mjs';
import { paginaCelular } from './lib/celular.mjs';
import { elDia } from './lib/dia.mjs';
import { armarFila } from './lib/fila.mjs';
import { comoLeHablo, enSuTrato } from './lib/persona.mjs';
import { region } from './lib/region.mjs';
import { leerListas } from './lib/semana.mjs';
import { variosNombres } from './lib/seguir.mjs';
import { deAdentro } from './entregar.mjs';
import { paraNombre } from './lib/nombres.mjs';
import { numero } from './lib/telefono.mjs';
import { di } from './lib/idiomas.mjs';
import { festivo } from './lib/fechas.mjs';

const CABE = 1900; // más larga que esto, Windows corta la dirección
const unCorreo = (c) => {
  if (!/^[^\s@?&<>"]+@[^\s@?&<>"]+\.[^\s@?&<>".]{2,}$/.test(c))
    throw new Error(di(`"${c}" no es un correo`, `"${c}" isn't an email address`));
  return c;
};
/** A quién va, por nombre, por número o por correo: [{ nombre, valor, guardar }]. */
function destinatarios(raiz, orden, a, indicativo) {
  if (!String(a ?? '').trim()) return [];
  if (orden === 'whatsapp') {
    const q = aQuien(raiz, a, 'celular');
    return [{ ...q, valor: numero(q.valor, indicativo) }];
  }
  const sueltos = String(a)
    .split(/[,;\s]+/)
    .filter(Boolean);
  return sueltos.every((x) => x.includes('@'))
    ? sueltos.map((x) => ({ nombre: '', valor: unCorreo(x), guardar: null }))
    : String(a)
        .split(/[,;]/)
        .filter((x) => x.trim())
        .map((x) => {
          const q = aQuien(raiz, x, 'correo');
          return { ...q, valor: unCorreo(q.valor) };
        });
}
const conDatos = (base, datos) =>
  `${base}${base.includes('?') ? '&' : '?'}${Object.entries(datos)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&')}`;

export const enWhatsapp = (a, texto) =>
  a || texto ? conDatos(`https://wa.me/${a}`, { text: texto }).replace(/\?$/, '') : 'https://web.whatsapp.com/';
export function enCorreo(programa, para, asunto, cuerpo) {
  if (programa === 'gmail')
    return conDatos('https://mail.google.com/mail/?view=cm&fs=1', { to: para, su: asunto, body: cuerpo });
  if (programa === 'outlook')
    return conDatos('https://outlook.live.com/mail/0/deeplink/compose', { to: para, subject: asunto, body: cuerpo });
  return conDatos(`mailto:${encodeURIComponent(para).replace(/%40/g, '@').replace(/%2C/g, ',')}`, {
    subject: asunto,
    body: cuerpo.replace(/\n/g, '\r\n'),
  }).replace(/\?$/, '');
}

// ---------- Calendario ----------

const dos = (n) => String(n).padStart(2, '0');
const local = (d) =>
  `${d.getFullYear()}${dos(d.getMonth() + 1)}${dos(d.getDate())}T${dos(d.getHours())}${dos(d.getMinutes())}00`;
const REPITE = { dia: 'DAILY', semana: 'WEEKLY', mes: 'MONTHLY', ano: 'YEARLY' };
/** Cada cuánto se repite. Un 31, o un 29 de febrero, no lo tienen todos los meses o años: es el último día. */
function regla(repite, desde) {
  const dia = desde.getDate();
  const ultimo =
    repite === 'mes' && dia > 28
      ? dia === 31
        ? ';BYMONTHDAY=-1'
        : `;BYMONTHDAY=28,29${dia === 30 ? ',30' : ''};BYSETPOS=-1`
      : repite === 'ano' && dia === 29 && desde.getMonth() === 1
        ? ';BYMONTH=2;BYMONTHDAY=-1'
        : '';
  return `RRULE:FREQ=${REPITE[repite]}${ultimo}`;
}

/** '2026-12-26 10:00' o '2026-12-26' (todo el día) → { desde, hasta, todoElDia }. Un 31 de febrero no pasa. */
export function cuando(texto, minutos = 30) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(String(texto ?? '').trim());
  if (!m)
    throw new Error(
      di(
        'falta el día, o no está completo. Va así: 2026-12-26 10:00, con la hora de 0 a 23',
        'the day is missing or incomplete. It goes like this: 2026-12-26 10:00, with the hour from 0 to 23',
      ),
    );
  const n = m.slice(1).map((x) => Number(x ?? 0));
  const desde = new Date(n[0], n[1] - 1, n[2], n[3], n[4]);
  if (desde.getMonth() !== n[1] - 1 || desde.getDate() !== n[2] || n[3] > 23 || n[4] > 59)
    throw new Error(di(`esa fecha no existe: ${texto}`, `that date doesn't exist: ${texto}`));
  if (!(minutos > 0 && minutos <= 1440))
    throw new Error(di('--minutos es cuánto dura, de 1 a 1440', '--minutos is how long it lasts, from 1 to 1440'));
  return m[4] === undefined
    ? { desde, hasta: new Date(n[0], n[1] - 1, n[2] + 1), todoElDia: true }
    : { desde, hasta: new Date(desde.getTime() + minutos * 60_000), todoElDia: false };
}

export function enGoogleCalendar({ que, desde, hasta, todoElDia, donde, nota, repite }) {
  const [a, b] = [desde, hasta].map((d) => (todoElDia ? local(d).slice(0, 8) : local(d)));
  return conDatos('https://calendar.google.com/calendar/render?action=TEMPLATE', {
    text: que,
    dates: `${a}/${b}`,
    ctz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    location: donde,
    details: nota,
    recur: repite && regla(repite, desde),
  });
}

/** El mismo evento como archivo .ics, que entienden Outlook, Apple y los demás. Avisa media hora antes, o a las 9 si es de todo el día. */
export function comoIcs({ que, desde, hasta, todoElDia, donde, nota, repite }, ahora = new Date()) {
  const limpio = (t) => String(t).replace(/\\/g, '\\\\').replace(/[;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  const utc = (d) => d.toISOString().replace(/[-:]|\.\d+/g, '');
  // Donde el reloj cambia en verano, "cada lunes a las 10" se correría una hora: ahí va la hora del reloj y no la universal
  const deReloj =
    repite &&
    new Date(desde.getFullYear(), 0, 1).getTimezoneOffset() !== new Date(desde.getFullYear(), 6, 1).getTimezoneOffset();
  const fecha = (nombre, d) =>
    todoElDia ? `${nombre};VALUE=DATE:${local(d).slice(0, 8)}` : `${nombre}:${deReloj ? local(d) : utc(d)}`;
  const lineas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Atajo//ES',
    'BEGIN:VEVENT',
    `UID:${utc(ahora)}-${paraNombre(que, 30)}@atajo`,
    `DTSTAMP:${utc(ahora)}`,
    fecha('DTSTART', desde),
    fecha('DTEND', hasta),
    `SUMMARY:${limpio(que)}`,
    donde && `LOCATION:${limpio(donde)}`,
    nota && `DESCRIPTION:${limpio(nota)}`,
    repite && regla(repite, desde),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${limpio(que)}`,
    `TRIGGER:${todoElDia ? 'PT9H' : '-PT30M'}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);
  // Una línea no puede pasar de 75 bytes: se parte y la que sigue empieza con un espacio
  return `${lineas
    .map((l) => {
      const partes = [];
      let esta = '';
      for (const c of l) {
        if (Buffer.byteLength(esta + c) > (partes.length ? 73 : 74)) {
          partes.push(esta);
          esta = '';
        }
        esta += c;
      }
      return [...partes, esta].join('\r\n ');
    })
    .join('\r\n')}\r\n`;
}

/** El evento solo, corto, como lo lee la cámara de un iPhone. */
export function comoEvento(e) {
  const fecha = (d) => (e.todoElDia ? local(d).slice(0, 8) : local(d));
  const limpio = (t) => String(t).replace(/\\/g, '\\\\').replace(/[;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  return [
    'BEGIN:VEVENT',
    `SUMMARY:${limpio(e.que)}`,
    `DTSTART:${fecha(e.desde)}`,
    `DTEND:${fecha(e.hasta)}`,
    e.donde && `LOCATION:${limpio(e.donde)}`,
    e.nota && `DESCRIPTION:${limpio(e.nota)}`,
    e.repite && regla(e.repite, e.desde),
    'END:VEVENT',
  ]
    .filter(Boolean)
    .join('\n');
}

// ---------- Copiar ----------

/** Deja el texto en el portapapeles. false si el computador no tiene con qué. */
function copiar(texto) {
  if (simulado(`Copiaría: ${texto}`)) return true;
  const probar = (programa, args, entrada, extra) => {
    const r = spawnSync(programa, args, {
      input: entrada,
      stdio: ['pipe', 'ignore', 'ignore'],
      windowsHide: true,
      timeout: 10_000,
      ...extra,
    });
    return !r.error && r.status === 0;
  };
  // En Windows viaja en base64: así no se dañan las tildes ni los emojis
  if (process.platform === 'win32')
    return probar(
      deWindows('powershell.exe'),
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Set-Clipboard -Value ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd())))',
      ],
      Buffer.from(texto, 'utf8').toString('base64'),
    );
  if (process.platform === 'darwin')
    return probar('pbcopy', [], texto, { env: { ...process.env, LANG: 'en_US.UTF-8' } });
  return [
    ['wl-copy', []],
    ['xclip', ['-selection', 'clipboard']],
    ['xsel', ['-b', '-i']],
  ].some(([p, a]) => probar(p, a, texto));
}

/** El texto que se va a mandar, de --texto o de un archivo, ya sin marcas. `conNombre`: se sabe a quién va, así que [nombre] no falta. */
function elTexto(raiz, { texto, de }, deWhatsapp, conNombre = false) {
  if (texto !== undefined && de !== undefined)
    throw new Error(di('usa --texto o --de, no los dos', 'use --texto or --de, not both'));
  if (texto === undefined && de === undefined) return '';
  const doc = leerDocumento(de === undefined ? texto : leerTexto(deAdentro(raiz, de, ['.md', '.txt'])));
  const faltan = doc.faltan.filter((x) => !conNombre || x.replace(SU_NOMBRE, '').trim());
  if (faltan.length)
    throw new Error(
      di(
        `todavía falta llenar ${faltan.slice(0, 5).join(', ')}. No abrí nada`,
        `there's still something to fill in: ${faltan.slice(0, 5).join(', ')}. I didn't open anything`,
      ),
    );
  const [primero, ...resto] = doc.bloques;
  return comoTexto(primero?.t === 'titulo' && primero.nivel === 1 && resto.length ? resto : doc.bloques, {
    deWhatsapp,
  });
}

export function ajustar(raiz, { correo, calendario, indicativo, celular, aqui }) {
  const dice = [];
  const nuevos = {};
  if (correo !== undefined) {
    if (!['gmail', 'outlook', 'programa'].includes(correo))
      throw new Error(
        di('--correo puede ser gmail, outlook o programa', '--correo can be gmail, outlook, or programa'),
      );
    nuevos.correo = correo;
    dice.push(di('el correo', 'email'));
  }
  if (calendario !== undefined) {
    if (!['google', 'archivo'].includes(calendario))
      throw new Error(di('--calendario puede ser google o archivo', '--calendario can be google or archivo'));
    nuevos.calendario = calendario;
    dice.push(di('el calendario', 'calendar'));
  }
  if (celular !== undefined) {
    if (!['android', 'iphone'].includes(celular))
      throw new Error(di('--celular puede ser android o iphone', '--celular can be android or iphone'));
    nuevos.celular = celular;
    dice.push(
      di(
        'desde ahora, mensajes y recordatorios salen al celular',
        'from now on, messages and reminders go to the phone',
      ),
    );
  }
  if (aqui) {
    nuevos.celular = undefined;
    dice.push(
      di(
        'desde ahora, mensajes y recordatorios se abren en este computador',
        'from now on, messages and reminders open on this computer',
      ),
    );
  }
  if (indicativo !== undefined) {
    if (!/^\+?\d{1,4}$/.test(indicativo))
      throw new Error(di('--indicativo va así: 57', '--indicativo goes like this: 1'));
    nuevos.indicativo = indicativo.replace('+', '');
    dice.push(di('el indicativo', 'country code'));
  }
  if (!dice.length)
    throw new Error(
      di(
        'dime qué cambiar: --correo, --calendario, --celular, --aqui o --indicativo',
        'tell me what to change: --correo, --calendario, --celular, --aqui, or --indicativo',
      ),
    );
  cambiarAjustes(raiz, (a) => ({ ...a, enviar: { ...a.enviar, ...nuevos } }));
  return di(`Guardado: ${dice.join(', ')}.`, `Saved: ${dice.join(', ')}.`);
}

const ABRE = {
  calendario: {
    es: 'Se abre tu calendario con esto. Dale Guardar y te avisa ahí:',
    usted: 'Se abre su calendario con esto. Dele Guardar y le avisa ahí:',
    en: 'Your calendar opens with this. Tap Save and it reminds you there:',
  },
  correo: {
    es: 'Se abre tu correo con esto escrito. No se envía solo:',
    usted: 'Se abre su correo con esto escrito. No se envía solo:',
    en: "Your mail opens with this written. It isn't sent by itself:",
  },
  chat: {
    es: 'Se abre tu WhatsApp en el chat de +#, con esto escrito. No se envía solo:',
    usted: 'Se abre su WhatsApp en el chat de +#, con esto escrito. No se envía solo:',
    en: "WhatsApp opens in the chat with +#, with this written. It isn't sent by itself:",
  },
  whatsapp: {
    es: 'Se abre tu WhatsApp con esto escrito. Escoge a quién, o a ti para tenerlo a la mano:',
    usted: 'Se abre su WhatsApp con esto escrito. Escoja a quién, o a usted para tenerlo a la mano:',
    en: 'WhatsApp opens with this written. Choose who gets it, or yourself to keep it at hand:',
  },
};

/** Arma lo que se va a abrir, sin abrirlo: { destino() en este computador, alla: lo que va en el cuadro del celular, dice }. */
export function armar(raiz, orden, opciones) {
  const { correo = 'gmail', calendario = 'google', indicativo } = leerKit(raiz).enviar ?? {};
  const como = comoLeHablo(raiz);
  if (orden === 'calendario') {
    if (!opciones.que) throw new Error(di("falta --que 'Llamar a…'", "--que 'Call…' is missing"));
    const repite = opciones.repite
      ?.normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    if (repite && !REPITE[repite])
      throw new Error(di('--repite puede ser dia, semana, mes o año', '--repite can be dia, semana, mes, or año'));
    const e = {
      que: opciones.que,
      ...cuando(opciones.cuando, Number(opciones.minutos ?? 30)),
      donde: opciones.donde,
      nota: opciones.nota,
      repite,
    };
    const hora = e.todoElDia
      ? di('todo el día', 'all day')
      : e.desde.toLocaleTimeString(region(), { hour: 'numeric', minute: '2-digit' });
    const fecha = di(
      `${diaSemana(e.desde)} ${e.desde.getDate()} de ${e.desde.toLocaleDateString('es-CO', { month: 'long' })} de ${e.desde.getFullYear()}, ${hora}`,
      `${e.desde.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}, ${hora}`,
    );
    if (e.hasta < new Date()) throw new Error(di(`esa fecha ya pasó: ${fecha}`, `that date has passed: ${fecha}`));
    const enSuIdioma =
      como === 'en'
        ? `${e.desde.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}${e.todoElDia ? '' : `, ${e.desde.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`}`
        : fecha;
    const destino = () => {
      if (calendario !== 'archivo') return enGoogleCalendar(e);
      const ruta = path.join(raiz, '.atajo', 'calendario', `${local(e.desde).slice(0, 8)}-${paraNombre(e.que)}.ics`);
      fs.mkdirSync(path.dirname(ruta), { recursive: true });
      fs.writeFileSync(ruta, comoIcs(e), 'utf8');
      return pathToFileURL(ruta).href;
    };
    return {
      destino,
      alla: {
        destino: enGoogleCalendar(e),
        dos: comoEvento(e),
        texto: `${e.que}\n${enSuIdioma}`,
        abre: enSuTrato(raiz, ABRE.calendario),
      },
      donde: calendario === 'archivo' ? di('su calendario', 'their calendar') : 'Google Calendar',
      que: `«${e.que}»: ${fecha}${repite ? di(`, cada ${repite === 'ano' ? 'año' : repite === 'dia' ? 'día' : repite}`, `, every ${{ dia: 'day', semana: 'week', mes: 'month', ano: 'year' }[repite]}`) : ''}`,
    };
  }
  if (orden === 'copiar') {
    const texto = elTexto(raiz, opciones, false);
    if (!texto) throw new Error(di('falta el mensaje', 'the message is missing'));
    return { texto };
  }
  const plantilla = elTexto(raiz, opciones, orden === 'whatsapp', Boolean(String(opciones.a ?? '').trim()));
  if (!plantilla && orden !== 'correo') throw new Error(di('falta el mensaje', 'the message is missing'));
  const quienes = destinatarios(raiz, orden, opciones.a, indicativo);
  const texto = quienes.length ? aSuNombre(plantilla, quienes.length === 1 ? quienes[0].nombre : '') : plantilla;
  const a = quienes.map((x) => x.valor).join(',');
  const dicho = quienes
    .map((x) => {
      const v = orden === 'whatsapp' ? `+${x.valor}` : x.valor;
      return x.nombre ? `${x.nombre} (${v})` : v;
    })
    .join(', ');
  const asunto = opciones.asunto ?? '';
  const conTexto = (t) => (orden === 'whatsapp' ? enWhatsapp(a, t) : enCorreo(correo, a, asunto, t));
  const largo = conTexto(texto).length > CABE;
  return {
    texto,
    a,
    largo,
    guardar: quienes.map((x) => x.guardar).filter(Boolean),
    destino: () => conTexto(largo ? '' : texto),
    alla: {
      destino: orden === 'whatsapp' ? enWhatsapp(a, texto) : enCorreo('programa', a, asunto, texto),
      texto,
      abre: enSuTrato(raiz, ABRE[orden === 'whatsapp' && a ? 'chat' : orden]).replace('#', a),
    },
    donde:
      orden === 'whatsapp'
        ? 'WhatsApp'
        : { gmail: 'Gmail', outlook: 'Outlook', programa: di('su programa de correo', 'their mail app') }[correo],
    que: a
      ? di(`, para ${dicho}`, `, for ${dicho}`)
      : di(', sin destinatario: ella lo escoge', ', with no recipient: the person picks one'),
  };
}

/** Varias cosas en un solo comando: cada vez que una opción se repite, empieza otra. */
function porPartes(argv, conValor) {
  const partes = [[]];
  const vistas = new Set();
  for (let i = 0; i < argv.length; i++) {
    const nombre = argv[i].startsWith('--') ? argv[i].slice(2).split('=')[0] : '';
    if (conValor.includes(nombre) && vistas.has(nombre)) {
      partes.push([]);
      vistas.clear();
    }
    if (nombre) vistas.add(nombre);
    partes.at(-1).push(argv[i]);
    if (conValor.includes(nombre) && !argv[i].includes('=') && i + 1 < argv.length) partes.at(-1).push(argv[++i]);
  }
  return partes;
}

/** Lo que se le da con el nombre queda guardado: no se vuelve a pedir. Devuelve la línea que lo cuenta. */
export function recordarContactos(raiz, cosas) {
  const hechos = cosas.flatMap((x) => x.guardar ?? []).map((c) => deAUno(raiz, () => guardarContacto(raiz, c)));
  const nuevos = hechos.flatMap((h) => [...h.nuevos, ...h.cambiaron, ...h.tocayos]);
  const antes = hechos
    .flatMap((h) => h.antes)
    .map((x) =>
      di(
        ` ${x.nombre} tenía ${x.dato}: quedó anotado al lado. Díselo, por si es otra persona con ese nombre.`,
        ` ${x.nombre} had ${x.dato}: it's noted next to the new one. Tell them, in case it's someone else with that name.`,
      ),
    )
    .join('');
  return nuevos.length
    ? `${di(` Quedó guardado en sus contactos: ${nuevos.join(', ')}.`, ` Saved to their contacts: ${nuevos.join(', ')}.`)}${antes}`
    : '';
}

/** 'contactos', 'contactos Luis' o 'contactos --trae archivo'. */
function contactos(raiz, quien, trae) {
  const donde = lugar(raiz, 'contactos.md');
  if (trae) {
    const r = deAUno(raiz, () => traerContactos(raiz, deAdentro(raiz, trae, ['.vcf', '.csv', '.xlsx', '.xls'])));
    return di(
      `Pasé ${r.nuevos.length} contacto${r.nuevos.length === 1 ? '' : 's'} a ${donde}${r.cambiaron.length ? `; a ${r.cambiaron.length} les completé lo que faltaba` : ''}${r.iguales ? `; ${r.iguales} ya estaban` : ''}. ${r.tocayos.length ? `Con el mismo nombre y otro dato quedaron aparte: ${[...new Set(r.tocayos)].slice(0, 8).join(', ')}. ` : ''}Desde ahora sirve decir el nombre: --a 'Luis'.`,
      `I added ${r.nuevos.length} contact${r.nuevos.length === 1 ? '' : 's'} to ${donde}${r.cambiaron.length ? `; I filled in what was missing for ${r.cambiaron.length}` : ''}${r.iguales ? `; ${r.iguales} ${r.iguales === 1 ? 'was' : 'were'} already there` : ''}. ${r.tocayos.length ? `Same name but different details, kept apart: ${[...new Set(r.tocayos)].slice(0, 8).join(', ')}. ` : ''}From now on, just the name works: --a 'Luis'.`,
    );
  }
  const todos = leerContactos(raiz);
  if (!todos.length)
    return di(
      "Todavía no hay contactos. Uno se guarda al usarlo con su nombre: --a 'Luis 300 123 4567'. Para pasarlos todos: en contacts.google.com, Exportar; o en el celular, la app de contactos, Exportar. Ese archivo va a la bandeja y se trae con --trae.",
      "There are no contacts yet. One gets saved when you use it with a name: --a 'Luis 305 123 4567'. To bring them all: in contacts.google.com, Export; or on the phone, the contacts app, Export. That file goes in the inbox and you bring it in with --trae.",
    );
  const hay = quien ? buscarContacto(todos, quien) : todos;
  if (!hay.length)
    return di(
      `Nadie se llama así entre ${todos.length}. Prueba con otra parte del nombre.`,
      `No one by that name among ${todos.length}. Try another part of the name.`,
    );
  return `${quien ? '' : di(`Hay ${todos.length}, en ${donde}.\n`, `There are ${todos.length}, in ${donde}.\n`)}${hay
    .slice(0, 15)
    .map((c) => [c.nombre, c.celular, c.correo, c.nota].filter(Boolean).join(' · '))
    .join(
      '\n',
    )}${hay.length > 15 ? di(`\ny ${hay.length - 15} más: busca por el nombre`, `\nand ${hay.length - 15} more: search by name`) : ''}`;
}

/** Un cuadro con lo de hoy: le apunta la cámara y se lo manda a su propio chat. */
async function llevarElDia(raiz) {
  const { texto } = elDia(raiz, (t) => enWhatsapp('', t));
  if (!texto)
    return console.log(
      di('No tiene nada pendiente: no hay qué llevar.', 'There is nothing on their list to take along.'),
    );
  if (desdeElCelular())
    return console.log(
      `${di('Está escribiendo desde el celular: muéstrale esto en un bloque, para que lo copie.', "They're writing from their phone: show them this in a block, to copy.")}\n${texto}`,
    );
  const como = comoLeHablo(raiz);
  if (
    !(await abrirYa(
      paginaCelular(raiz, [{ destino: enWhatsapp('', texto), abre: enSuTrato(raiz, ABRE.whatsapp), texto }], { como }),
    ))
  )
    throw new Error(di('no pude abrir la página con el cuadro', "I couldn't open the page with the square"));
  return console.log(
    di(
      'Abrí una página con un cuadro. Falta que la persona le apunte la cámara del celular, toque el enlace y se lo mande a su propio chat. Dile que lo deje fijado.',
      'I opened a page with a square. Next, the person points their phone camera at it, taps the link and sends it to their own chat. Tell them to pin it.',
    ),
  );
}

/** A varias personas: quedan en fila en su tablero, cada una con su mensaje. Si el texto es distinto para cada quien, va el de cada una. */
async function enFila(raiz, orden, cadaUna, { titulo, cierra, celular }) {
  const textos = cadaUna.map((x) => elTexto(raiz, x, orden === 'whatsapp', true));
  const iguales = textos.every((x) => x === textos[0]);
  const deLaCola =
    cierra &&
    (leerListas(raiz).cola.find((x) => x.numero === String(cierra).trim()) ??
      (() => {
        throw new Error(di(`no hay un pendiente ${cierra} en la Cola`, `there is no item ${cierra} in Up next`));
      })());
  const { fila, guardar, faltan } = armarFila(raiz, {
    orden,
    titulo,
    asunto: cadaUna[0].asunto,
    cierra: deLaCola?.id,
    celular,
    texto: textos[0],
    gente: cadaUna.map((x, k) => ({ a: x.a, ...(iguales ? {} : { texto: textos[k] }) })),
  });
  const guardados = recordarContactos(raiz, [{ guardar }]);
  const abierto = process.env.ATAJO_CHARLA || (await abrirYa(await (await import('./tablero.mjs')).direccion(raiz)));
  const sin = faltan.length
    ? di(
        ` No tengo ${orden === 'correo' ? 'el correo' : 'el celular'} de ${faltan.join(', ')}: se abre igual y la persona escoge a quién.`,
        ` I don't have ${orden === 'correo' ? 'an email address' : 'a phone number'} for ${faltan.join(', ')}: it opens anyway and the person picks who gets it.`,
      )
    : '';
  return `${di(
    `Quedaron en fila en su tablero, «${fila.titulo}»: ${variosNombres(
      fila.gente.map((x) => x.nombre),
      6,
    )}. ${abierto ? 'Ya lo tiene a la vista' : 'No pude abrirlo solo: que abra el ícono de Atajo'}. Falta que le dé Enviar a cada uno; ahí va contando, y al terminar queda anotado a quiénes. Todavía no se ha enviado nada.`,
    `They're lined up on the board, "${fila.titulo}": ${variosNombres(
      fila.gente.map((x) => x.nombre),
      6,
    )}. ${abierto ? "It's in front of them" : "I couldn't open it: have them open the Atajo icon"}. The person still needs to tap Send on each one; the board keeps count, and when they finish it notes who got it. Nothing has been sent yet.`,
  )}${sin}${guardados}`;
}

/** Para Claude, en su momento: que no se pierda a quién no contestó. Ese día el tablero ya trae el segundo mensaje. */
function siNoContesta({ a, que }, orden) {
  if (!a) return '';
  const d = new Date();
  do d.setDate(d.getDate() + (d.getTime() < Date.now() + 2 * 86400000 ? 3 : 1));
  while (d.getDay() === 0 || festivo(d));
  const quien = que.replace(/^, (?:para|for) /, '').replace(/\s*\([^()]*\)$/, '');
  const dia = (idioma) =>
    d.toLocaleDateString(idioma, { weekday: 'long', month: 'long', day: 'numeric' }).replace(',', '');
  const cosa = orden === 'correo' ? ['correo', 'email'] : ['mensaje', 'message'];
  return di(
    ` Si espera respuesta, ofrécele dejar en su lista «Preguntarle a ${quien} si vio mi ${cosa[0]}, el ${dia('es')}»: ese día su tablero trae el segundo ${cosa[0]} escrito.`,
    ` If they expect an answer, offer to note "Check in with ${quien} about my ${cosa[1]}, ${dia('en-US')}": that day the board has the follow-up written.`,
  );
}

async function principal() {
  encontrarRaiz([process.cwd()]); // para que hasta un error en las opciones salga en su idioma
  const deAjustes = process.argv[2] === 'ajustes'; // ahí --celular dice cuál tiene
  const conValor = [
    ...(deAjustes ? ['celular'] : []),
    'a',
    'texto',
    'de',
    'asunto',
    'con',
    'que',
    'cuando',
    'minutos',
    'donde',
    'nota',
    'repite',
    'correo',
    'calendario',
    'indicativo',
    'trae',
    'titulo',
    'cierra',
  ];
  const leidas = porPartes(process.argv.slice(2), conValor).map((x) =>
    leerArgumentos(x, { sinValor: ['sin-abrir', 'aqui', ...(deAjustes ? [] : ['celular'])], conValor }),
  );
  process.argv.slice(2).forEach(revisarMonto);
  const { posicionales } = leidas[0];
  const cadaUna = leidas.map((x) => x.banderas);
  const banderas = Object.assign({}, ...[...cadaUna].reverse()); // lo que vale para todas: --celular, --aqui, --sin-abrir
  const raiz = encontrarRaiz([process.cwd()]);
  if (!raiz) throw new Error(di('no encontré la carpeta de Atajo', "I couldn't find the Atajo folder"));
  const [orden] = posicionales;
  if (orden === 'ajustes') return console.log(deAUno(raiz, () => ajustar(raiz, banderas)));
  if (orden === 'contactos') return console.log(contactos(raiz, posicionales[1], banderas.trae));
  if (orden === 'dia') return llevarElDia(raiz);
  if (!['whatsapp', 'correo', 'calendario', 'copiar'].includes(orden))
    throw new Error(
      orden
        ? di(
            `no conozco "${orden}". Hay: whatsapp, correo, calendario, copiar, dia, contactos y ajustes`,
            `I don't know "${orden}". There's: whatsapp, correo, calendario, copiar, dia, contactos, and ajustes`,
          )
        : di(
            'dime qué preparar: whatsapp, correo, calendario o copiar',
            'tell me what to set up: whatsapp, correo, calendario, or copiar',
          ),
    );
  if (banderas.celular && orden === 'copiar')
    throw new Error(
      di(
        'para pasar un mensaje al celular: node scripts/preparar.mjs whatsapp --texto … --celular',
        'to send a message to the phone: node scripts/preparar.mjs whatsapp --texto … --celular',
      ),
    );

  const { enviar = {} } = leerKit(raiz);
  // El mismo mensaje para varias personas se escribe una vez: --a 'Luis' --a 'Ana' --texto …
  const conMensaje = cadaUna.find((x) => x.texto !== undefined || x.de !== undefined);
  if (['whatsapp', 'correo'].includes(orden))
    for (const x of cadaUna)
      if (x.texto === undefined && x.de === undefined && conMensaje) {
        x.texto = conMensaje.texto;
        x.de = conMensaje.de;
        x.asunto ??= conMensaje.asunto;
      }
  const alla = desdeElCelular(); // está escribiendo desde el celular: se le da el enlace para tocar
  if (alla) {
    if (orden === 'copiar')
      throw new Error(
        di(
          'está escribiendo desde el celular: muéstrale el texto en un bloque, para que lo copie allá',
          'the person is writing from their phone: show them the text in a block so they can copy it there',
        ),
      );
    banderas['sin-abrir'] = true;
  }
  const alCelular =
    orden !== 'copiar' && !banderas.aqui && !banderas['sin-abrir'] && (banderas.celular || Boolean(enviar.celular));
  const con =
    banderas.con === undefined
      ? ''
      : deAdentro(raiz, banderas.con, [
          '.pdf',
          '.docx',
          '.doc',
          '.xlsx',
          '.xls',
          '.pptx',
          '.ppt',
          '.xml',
          '.png',
          '.jpg',
          '.jpeg',
          '.gif',
          '.webp',
          '.csv',
          '.zip',
          '.mp4',
          '.html',
        ]);
  if (cadaUna.length > 1 && (orden === 'copiar' || con))
    throw new Error(
      con
        ? di('con un archivo para adjuntar, de a uno', 'with a file to attach, one at a time')
        : di('de a uno: lo segundo borra lo primero', 'one at a time: the second one erases the first'),
    );
  if (cadaUna.length > 1 && orden !== 'calendario' && !banderas['sin-abrir'])
    return console.log(await enFila(raiz, orden, cadaUna, banderas));
  const todas = cadaUna.map((x) => armar(raiz, orden, x));
  const [p] = todas;
  const guardados = recordarContactos(raiz, todas);

  if (alCelular) {
    if (
      !(await abrirYa(
        paginaCelular(
          raiz,
          todas.map((x) => x.alla),
          { como: comoLeHablo(raiz), primero: enviar.celular },
        ),
      ))
    )
      throw new Error(
        di(
          'no pude abrir la página con el cuadro. Con --aqui se abre en este computador',
          "I couldn't open the page with the square. With --aqui it opens on this computer",
        ),
      );
    if (todas.length > 1)
      return console.log(
        di(
          `Abrí una página con ${todas.length} cuadros, uno tras otro${
            orden === 'calendario'
              ? `: ${todas
                  .map((x) => x.que)
                  .join('; ')
                  .replace(/\.$/, '')}`
              : ''
          }. En cada uno, la persona le apunta la cámara del celular, toca el enlace y ${orden === 'calendario' ? 'le da Guardar allá' : 'escoge a quién, o su propio chat'}; después, Siguiente. ${orden === 'calendario' ? 'Hasta ahí no queda puesto' : 'No se ha enviado'}.${guardados}`,
          `I opened a page with ${todas.length} squares, one after another${
            orden === 'calendario'
              ? `: ${todas
                  .map((x) => x.que)
                  .join('; ')
                  .replace(/\.$/, '')}`
              : ''
          }. For each one, the person points their phone camera at it, taps the link, and ${orden === 'calendario' ? 'taps Save there' : 'picks who gets it, or their own chat'}; then Next. ${orden === 'calendario' ? 'Nothing is on the calendar until then' : 'Nothing has been sent'}.${guardados}`,
        ),
      );
    const despues =
      orden === 'calendario'
        ? di(
            `para ${p.que}. Falta que la persona le apunte la cámara del celular, toque el enlace y le dé Guardar allá`,
            `for ${p.que}. Next, the person points their phone camera at it, taps the link, and taps Save there`,
          )
        : di(
            `${p.a ? p.que.slice(2) : ''}. Falta que la persona le apunte la cámara del celular y toque el enlace: se le abre ${orden === 'whatsapp' ? 'WhatsApp' : 'el correo'} allá con el mensaje escrito${p.a ? '' : ', y escoge a quién (o a su propio chat, para tenerlo a la mano)'}. No se ha enviado`,
            `${p.a ? p.que.slice(2) : ''}. Next, the person points their phone camera at it and taps the link: ${orden === 'whatsapp' ? 'WhatsApp' : 'their mail'} opens there with the message written${p.a ? '' : ', and they pick who gets it (or their own chat, to keep it handy)'}. Nothing has been sent`,
          );
    return console.log(
      `${di(`Abrí una página con un cuadro ${despues}.`, `I opened a page with a square ${despues}.`)}${con ? di(' El archivo no pasa por el cuadro: para adjuntarlo hay que abrirlo en este computador, con --aqui.', " The file doesn't go through the square: to attach it, open this on this computer with --aqui.") : ''}${orden === 'calendario' ? '' : siNoContesta(p, orden)}${guardados}`
        .replace('cuadro .', 'cuadro.')
        .replace('square .', 'square.')
        .replace('m.. ', 'm. '),
    );
  }

  if (todas.length > 1) {
    const abiertas = [];
    for (const x of todas) if (banderas['sin-abrir'] || (await abrirYa(x.destino()))) abiertas.push(x);
    const cual = (x) =>
      orden === 'calendario' ? x.que : x.a ? x.que.replace(/^, (?:para|for) /, '') : `«${x.texto.slice(0, 40)}…»`;
    const cuantas = banderas['sin-abrir']
      ? di(`Quedaron ${abiertas.length} listas`, `${abiertas.length} are ready`)
      : di(`Abrí ${p.donde} ${abiertas.length} veces`, `I opened ${p.donde} ${abiertas.length} times`);
    const falta = di(
      `Falta que la persona ${orden === 'calendario' ? 'le dé Guardar' : 'le dé Enviar'} en cada una.`,
      `The person still needs to tap ${orden === 'calendario' ? 'Save' : 'Send'} on each one.`,
    );
    const paraTocar = alla
      ? di(
          'Dale cada enlace con su nombre, para que lo toque:\n',
          'Give them each link with its name, so they can tap it:\n',
        )
      : '';
    return console.log(
      `${cuantas}: ${abiertas.map(cual).join('; ')}. ${falta}${guardados}${banderas['sin-abrir'] ? `\n${paraTocar}${todas.map((x) => `${alla ? `${cual(x)}: ` : ''}${x.destino()}`).join('\n')}` : ''}`,
    );
  }
  let dice = '';
  if (orden === 'copiar') {
    if (!copiar(p.texto))
      throw new Error(
        di(
          'este computador no deja copiar desde aquí. Muéstrale el texto en un bloque, para que lo copie',
          "this computer won't let me copy from here. Show the person the text in a block so they can copy it",
        ),
      );
    return console.log(
      di(
        'Quedó copiado. Falta que la persona lo pegue donde quiera (Ctrl+V).',
        'Copied. The person just needs to paste it wherever they want (Ctrl+V).',
      ),
    );
  }
  if (orden === 'calendario')
    dice = di(
      `${banderas['sin-abrir'] ? 'Quedó listo' : `Abrí ${p.donde} con`} ${p.que}. Falta que la persona le dé Guardar${p.donde === 'Google Calendar' ? '. Si tiene Google Calendar en el celular, ahí también le avisa' : ''}.`,
      `${banderas['sin-abrir'] ? "It's ready:" : `I opened ${p.donde} with`} ${p.que}. The person still needs to tap Save${p.donde === 'Google Calendar' ? ". If they have Google Calendar on their phone, it'll remind them there too" : ''}.`,
    ).replace('m.. ', 'm. ');
  else {
    if (p.largo && !copiar(p.texto))
      throw new Error(
        di(
          'el mensaje es muy largo para abrirlo ya escrito. Muéstraselo en un bloque, para que lo copie',
          'the message is too long to open already written. Show it in a block so the person can copy it',
        ),
      );
    dice = di(
      `${banderas['sin-abrir'] ? `Quedó listo para ${p.donde}` : `Abrí ${p.donde}`}${p.que}. ${p.largo ? 'El mensaje es largo: quedó copiado, para pegarlo ahí con Ctrl+V. ' : ''}No se ha enviado: falta que la persona le dé Enviar.`,
      `${banderas['sin-abrir'] ? `It's ready for ${p.donde}` : `I opened ${p.donde}`}${p.que}. ${p.largo ? 'The message is long, so I copied it: paste it there with Ctrl+V. ' : ''}It hasn't been sent: the person still needs to tap Send.`,
    );
    if (orden === 'correo' && !enviar.correo)
      dice += di(
        ' Si no usa Gmail: node scripts/preparar.mjs ajustes --correo outlook (o programa).',
        " If they don't use Gmail: node scripts/preparar.mjs ajustes --correo outlook (or programa).",
      );
    if (orden === 'whatsapp' && !banderas.aqui && !banderas['sin-abrir'])
      dice += di(
        ' Si tiene WhatsApp solo en el celular: node scripts/preparar.mjs ajustes --celular android (o iphone).',
        ' If they only have WhatsApp on their phone: node scripts/preparar.mjs ajustes --celular android (or iphone).',
      );
    if (!alla) dice += siNoContesta(p, orden);
  }
  dice += guardados;
  const destino = p.destino();
  if (banderas['sin-abrir'])
    dice += `\n${alla ? di('Está en el celular: dale este enlace para que lo toque:\n', 'The person is on their phone: give them this link to tap:\n') : ''}${destino}`;
  else if (!(await abrirYa(destino)))
    dice = di(
      `No pude abrirlo solo. Que la persona toque esta dirección:\n${destino}`,
      `I couldn't open it by myself. Have the person tap this address:\n${destino}`,
    );
  if (con && !banderas['sin-abrir'] && (await mostrarEnCarpeta(con)))
    dice += di(
      `\nTambién abrí la carpeta con ${path.basename(con)} señalado: falta que lo arrastre al mensaje.`,
      `\nI also opened the folder with ${path.basename(con)} highlighted: they just need to drag it into the message.`,
    );
  return console.log(dice);
}

if (esEjecucionDirecta(import.meta.url))
  principal().catch((e) => {
    console.error(di(`No pude: ${e.message}`, `I couldn't: ${e.message}`));
    process.exit(1);
  });
