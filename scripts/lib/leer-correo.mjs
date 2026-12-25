// Un correo guardado (.eml), una página guardada en un solo archivo (.mht) y una invitación al calendario (.ics), como los leería una
// persona. Solo lee: no baja imágenes, no abre enlaces y no corre nada.

import { di } from './idiomas.mjs';
import { deHtml } from './xml.mjs';

/** Bytes a texto con el nombre de codificación que diga el correo. Si dice mal, se prueba con las dos de siempre. */
export function enLetras(datos, como = '') {
  const cual = como
    .trim()
    .toLowerCase()
    .replace(/^["']|["']$/g, '');
  try {
    if (cual && !/^(?:us-ascii|utf-?8|iso-8859-1)$/.test(cual)) return new TextDecoder(cual).decode(datos);
  } catch {
    /* no la conoce */
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(datos);
  } catch {
    return new TextDecoder('windows-1252').decode(datos);
  }
}
const deQ = (t) =>
  Buffer.from(
    t.replace(/=\r?\n/g, '').replace(/=([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))),
    'latin1',
  );

/** Un renglón de la cabeza de un correo: "=?UTF-8?Q?Cotizaci=C3=B3n?=" es «Cotización». Una letra puede venir partida entre dos pedazos. */
function enClaro(t) {
  const junto = t.replace(/(=\?[^?]+\?[bq]\?[^?]*\?=)\s+(?==\?[^?]+\?[bq]\?)/gi, '$1');
  const dicho = junto.replace(/(?:=\?[^?]+\?[bq]\?[^?]*\?=)+/gi, (todo) => {
    const trozos = [...todo.matchAll(/=\?([^?*]+)[^?]*\?([bq])\?([^?]*)\?=/gi)].map(([, como, forma, x]) => ({
      como: como.toLowerCase(),
      datos: /b/i.test(forma) ? Buffer.from(x, 'base64') : deQ(x.replace(/_/g, ' ')),
    }));
    const grupos = trozos.reduce((l, x) => {
      if (l.at(-1)?.como === x.como) l.at(-1).datos.push(x.datos);
      else l.push({ como: x.como, datos: [x.datos] });
      return l;
    }, []);
    return grupos.map((g) => enLetras(Buffer.concat(g.datos), g.como)).join('');
  });
  return (dicho === junto && /[\u0080-\u00ff]/.test(dicho) ? enLetras(Buffer.from(dicho, 'latin1')) : dicho)
    .replace(/\s+/g, ' ')
    .trim();
}

/** El valor y lo que va detrás: `text/plain; charset=utf-8; name="a.pdf"`. Un nombre largo viene por partes (name*0=, name*1=). */
function campo(t = '') {
  const [valor, ...resto] = t.slice(0, 5000).split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  const partes = {};
  for (const x of resto) {
    const m = /^\s*([\w-]+)(?:\*(\d+))?(\*)?\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([\s\S]*?))\s*$/.exec(x);
    if (m)
      (partes[m[1].toLowerCase()] ??= []).push({
        n: Number(m[2] ?? 0),
        codigo: Boolean(m[3]),
        v: (m[4] ?? m[5]).replace(/\\(.)/g, '$1'),
      });
  }
  const de = (nombre) => {
    const l = partes[nombre]?.sort((a, b) => a.n - b.n);
    if (!l) return '';
    const todo = l.map((x) => x.v).join('');
    if (!l[0].codigo) return enClaro(todo);
    const m = /^([^']*)'[^']*'([\s\S]*)$/.exec(todo);
    return enLetras(
      Buffer.from(
        (m?.[2] ?? todo).replace(/%([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))),
        'latin1',
      ),
      m?.[1],
    );
  };
  return { valor: valor.trim().toLowerCase(), de };
}

const HONDO = 10;
const PARTES = 300;
/** Los pedazos de un correo, en orden: [{ tipo, nombre, lugar, aparte, id, datos, como }]. La cabeza del principal va en `cabeza`. */
export function pedazosDe(datos) {
  const [l, principal] = [[], {}];
  const andar = (t, hondo, alterna) => {
    const m = /^\r?\n/.exec(t) ?? /\r?\n\r?\n/.exec(t); // un pedazo sin cabeza empieza con el renglón vacío
    const [arriba, cuerpo] = m ? [t.slice(0, m.index), t.slice(m.index + m[0].length)] : [t, ''];
    const cabeza = {};
    for (const r of arriba.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
      const x = /^([\w-]+)\s*:\s*([\s\S]*)$/.exec(r);
      if (x) cabeza[x[1].toLowerCase()] ??= x[2];
    }
    if (!hondo) Object.assign(principal, cabeza);
    const tipo = campo(cabeza['content-type'] ?? 'text/plain');
    const borde =
      tipo.valor.startsWith('multipart/') &&
      (tipo.de('boundary') || /^--([^\s-][^\r\n]{0,200})\r?$/m.exec(cuerpo)?.[1].trimEnd());
    if (borde && hondo < HONDO) {
      const [raya, grupo] = [`--${borde}`, /alternative/.test(tipo.valor) ? {} : null];
      const dentro = `\n${cuerpo}`.split(`\n${raya}`).slice(1);
      for (const p of dentro) {
        if (p.startsWith('--') || l.length > PARTES) break;
        andar(p.replace(/^[ \t]*\r?\n/, '').replace(/\r$/, ''), hondo + 1, grupo ?? alterna);
      }
      return;
    }
    const forma = (cabeza['content-transfer-encoding'] ?? '').trim().toLowerCase();
    const queda = campo(cabeza['content-disposition']);
    l.push({
      tipo: tipo.valor,
      nombre: queda.de('filename') || tipo.de('name'),
      lugar: cabeza['content-location'] ?? '',
      aparte: queda.valor === 'attachment',
      id: cabeza['content-id'],
      alterna,
      como: tipo.de('charset'),
      datos:
        forma === 'base64'
          ? Buffer.from(cuerpo.replace(/[^A-Za-z0-9+/=]/g, ''), 'base64')
          : forma === 'quoted-printable'
            ? deQ(cuerpo)
            : Buffer.from(cuerpo, 'latin1'),
    });
  };
  andar(datos.toString('latin1').replace(/^(?:\xef\xbb\xbf|\s+|From [^\n]*\n)+/, ''), 0, null);
  return { cabeza: principal, pedazos: l };
}

const SIN_INTERES =
  /^(?:message\/(?:delivery-status|external-body|partial)|text\/(?:rfc822-headers|x-amp-html|(?:x-)?watch-html)|application\/(?:pgp-|(?:x-)?pkcs7-))/; // avisos entre máquinas y firmas
/** Un .eml: { asunto, de, para, copia, fecha, texto, html, adjuntos: [{ nombre, datos, enElTexto }] }. */
export function correoDeEml(datos) {
  const { cabeza, pedazos } = pedazosDe(datos);
  if (!['from', 'to', 'subject', 'date', 'received'].some((x) => cabeza[x]))
    throw new Error(di('no parece un correo', "it doesn't look like an email"));
  const [textos, paginas, adjuntos] = [[], [], []];
  for (const p of pedazos) {
    if (SIN_INTERES.test(p.tipo)) continue;
    const esTexto = /^text\/(?:plain|html)$/.test(p.tipo) && !p.aparte && !p.nombre;
    if (esTexto) (p.tipo === 'text/html' ? paginas : textos).push(enLetras(p.datos, p.como));
    else if (p.tipo === 'message/rfc822') {
      let dentro = '';
      try {
        dentro = pedazosDe(p.datos).cabeza.subject ?? '';
      } catch {
        /* sin asunto */
      }
      adjuntos.push({
        nombre: p.nombre || `${enClaro(dentro).slice(0, 60) || di('correo', 'email')}.eml`,
        datos: p.datos,
      });
    } else if (p.nombre || p.datos.length)
      adjuntos.push({
        nombre:
          p.nombre ||
          (/calendar/.test(p.tipo)
            ? di('invitación.ics', 'invitation.ics')
            : `${di('adjunto', 'attachment')}.${p.tipo.split('/')[1]?.replace(/^x-|\W.*$/g, '') || 'bin'}`),
        datos: p.datos,
        enElTexto: !p.aparte && /^image\//.test(p.tipo),
      });
  }
  const cuando = Date.parse((cabeza.date ?? '').replace(/\([^)]*\)/g, ''));
  return {
    asunto: enClaro(cabeza.subject ?? ''),
    de: enClaro(cabeza.from ?? ''),
    para: enClaro(cabeza.to ?? ''),
    copia: enClaro(cabeza.cc ?? ''),
    fecha: Number.isNaN(cuando) ? null : new Date(cuando),
    texto: textos.join('\n\n').trim(),
    html: paginas.join('\n'),
    adjuntos,
  };
}

const dos = (n) => String(n).padStart(2, '0');
const enReloj = (d) =>
  `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}:${dos(d.getMinutes())}`;
/** Un enlace de trescientas letras no lo lee nadie: queda de qué página es. */
const sinEnlacesLargos = (t) =>
  t
    .replace(/<?\b(https?:\/\/[^\s/<>"')\]]+)(\/[^\s<>"')\]]*)>?/g, (todo, sitio) =>
      todo.length > 150 ? `${sitio}/…` : todo,
    )
    .replace(/\[cid:[^\]]{0,300}\]/g, '');

/** El correo como se lee: de quién, para quién, cuándo y qué dice. html puede venir en bytes. */
export function correoComoTexto({ asunto, de, correo = '', para, copia, fecha, texto, html }) {
  const pagina = html?.length
    ? deHtml(
        typeof html === 'string'
          ? html
          : enLetras(html, /charset\s*=\s*["']?([\w-]+)/i.exec(html.toString('latin1', 0, 2000))?.[1]),
        { deCorreo: true },
      )
    : '';
  const escrito = texto
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const cuerpo = sinEnlacesLargos(escrito.length < pagina.length / 4 ? pagina : escrito || pagina); // algunos traen el texto vacío, o solo «ábralo en su navegador»
  const arriba = [
    asunto && `${di('Asunto', 'Subject')}: ${asunto}`,
    de && `${di('De', 'From')}: ${de}${correo && !de.includes(correo) ? ` <${correo}>` : ''}`,
    para && `${di('Para', 'To')}: ${para}`,
    copia && `${di('Copia', 'Cc')}: ${copia}`,
    fecha && `${di('Enviado', 'Sent')}: ${enReloj(fecha)}`,
  ]
    .filter(Boolean)
    .join('\n');
  return [arriba, cuerpo].filter(Boolean).join('\n\n');
}
const CITA =
  /^(?:>|-{3,} ?(?:original message|mensaje original|forwarded message|mensaje reenviado)|_{10,}$|(?:El|On)\b.{6,200}(?:escribi[oó]|wrote):?\s*$|(?:De|From):.*\n(?:Enviado|Fecha|Sent|Date)\b.*:)/im;
/** Lo que dice el correo sin su cabeza ni los de antes que trae debajo. */
export function loNuevoDe(texto) {
  const corte = texto.indexOf('\n\n');
  const cuerpo = corte < 0 ? texto : texto.slice(corte + 2);
  const m = CITA.exec(cuerpo);
  return m && m.index > 0 ? cuerpo.slice(0, m.index) : cuerpo;
}

// ---------- Calendario ----------

/** La hora de un .ics en la de este computador: "20261228T200000Z", o con su zona. Una zona que no se conoce se deja escrita. */
function cuandoDice(valor, zona) {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d*(Z)?)?/.exec(valor);
  if (!m) return { dice: valor };
  const [, a, mes, d, h, min, z] = m;
  if (h === undefined) return { dice: `${a}-${mes}-${d}` };
  const tal = Date.UTC(a, mes - 1, d, h, min);
  if (z) return { dice: enReloj(new Date(tal)) };
  if (zona) {
    try {
      const alla = (t) => {
        const p = Object.fromEntries(
          new Intl.DateTimeFormat('en-US', {
            timeZone: zona,
            hourCycle: 'h23',
            year: 'numeric',
            month: 'numeric',
            day: 'numeric',
            hour: 'numeric',
            minute: 'numeric',
          })
            .formatToParts(t)
            .map((x) => [x.type, Number(x.value)]),
        );
        return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
      };
      const primero = tal - (alla(tal) - tal);
      return { dice: enReloj(new Date(tal - (alla(primero) - primero))) };
    } catch {
      return { dice: `${a}-${mes}-${d} ${h}:${min} (${zona})` };
    }
  }
  return { dice: `${a}-${mes}-${d} ${h}:${min}` };
}
const DIAS_ICS = {
  MO: ['lunes', 'Monday'],
  TU: ['martes', 'Tuesday'],
  WE: ['miércoles', 'Wednesday'],
  TH: ['jueves', 'Thursday'],
  FR: ['viernes', 'Friday'],
  SA: ['sábado', 'Saturday'],
  SU: ['domingo', 'Sunday'],
};
const CADA = {
  DAILY: ['cada día', 'every day'],
  WEEKLY: ['cada semana', 'every week'],
  MONTHLY: ['cada mes', 'every month'],
  YEARLY: ['cada año', 'every year'],
};
const EN_ORDEN = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
/** ¿Lo que se repite cae ese día? "Los martes y jueves", "cada 15 días", "el segundo sábado del mes". */
function caeEl(ev, dia) {
  const desde = ev.desde.slice(0, 10);
  if (dia < desde || ev.menos.includes(dia)) return false;
  const { FREQ: cada, INTERVAL: de = 1, BYDAY: dias, BYMONTHDAY: fechas, UNTIL: hasta, COUNT: veces } = ev.regla;
  if (dia === desde || (!cada && ev.hasta.length === 10 && dia <= ev.hasta)) return true; // la primera vez cuenta siempre, y de unas vacaciones también los días del medio
  if (!cada) return false;
  if (hasta && dia > cuandoDice(hasta).dice.slice(0, 10)) return false;
  const [d, e] = [dia, desde].map((x) => new Date(`${x}T00:00:00Z`));
  const [van, semana, suyos] = [Math.round((d - e) / 864e5), EN_ORDEN[d.getUTCDay()], dias?.split(',') ?? []];
  const meses = (d.getUTCFullYear() - e.getUTCFullYear()) * 12 + d.getUTCMonth() - e.getUTCMonth();
  const lunes = (x) => Math.floor((x / 864e5 + 3) / 7); // en qué semana cae, contando desde el lunes
  const esa = () =>
    suyos.some((x) => {
      const n = parseInt(x, 10);
      const delMes = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      return (
        x.endsWith(semana) &&
        (!n || (n > 0 ? Math.ceil(d.getUTCDate() / 7) === n : Math.ceil((delMes - d.getUTCDate() + 1) / 7) === -n))
      );
    });
  const vuelta = { DAILY: van / de, WEEKLY: (lunes(d) - lunes(e)) / de, MONTHLY: meses / de, YEARLY: meses / 12 / de }[
    cada
  ];
  if (!Number.isInteger(vuelta)) return false;
  const puesto = (x) => (x + 6) % 7; // el lunes es el primero de la semana
  const van7 = suyos.map((x) => puesto(EN_ORDEN.indexOf(x))); // con dos días por semana, cuántas veces van antes de esta
  const van1 =
    cada !== 'WEEKLY' || !suyos.length
      ? vuelta
      : van7.filter((x) => x < puesto(d.getUTCDay()) && (vuelta || x >= puesto(e.getUTCDay()))).length +
        (vuelta && van7.filter((x) => x >= puesto(e.getUTCDay())).length + (vuelta - 1) * suyos.length);
  if (veces && van1 >= Number(veces)) return false;
  if (cada === 'DAILY') return !suyos.length || suyos.includes(semana);
  if (cada === 'WEEKLY') return suyos.length ? suyos.includes(semana) : semana === EN_ORDEN[e.getUTCDay()];
  return suyos.length
    ? esa()
    : fechas
      ? fechas.split(',').includes(String(d.getUTCDate()))
      : d.getUTCDate() === e.getUTCDate();
}
/** Una sola cita, con la misma forma que las de un .ics: la invitación que guarda Outlook. */
export function unaCita({ que, desde, hasta, donde = '' }) {
  const deTodoElDia = hasta && enReloj(desde).endsWith('00:00') && enReloj(hasta).endsWith('00:00') && hasta > desde;
  const [a, b] = deTodoElDia
    ? [enReloj(desde).slice(0, 10), enReloj(new Date(hasta - 1)).slice(0, 10)]
    : [enReloj(desde), hasta ? enReloj(hasta) : ''];
  const suya = { que, desde: a, hasta: b, donde, invita: '', nota: '', regla: {}, menos: [], cancelado: false };
  return { ...suya, caeEl: (dia) => caeEl(suya, dia) };
}
/** Los eventos de un calendario (.ics), en la hora de este computador: [{ que, desde, hasta, regla, menos, donde, invita, nota, cancelado, caeEl(dia) }]. */
export function eventosDe(texto) {
  const [eventos, abiertos] = [[], []];
  let ev = null;
  for (const r of texto.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const m = /^([\w-]+)((?:;[\w-]+=(?:"[^"]*"|[^":;][^:;]*|))*):([\s\S]*)$/.exec(r);
    if (!m) continue;
    const nombre = m[1].toUpperCase();
    if (nombre === 'BEGIN') {
      abiertos.push(m[3]);
      if (/^V(?:EVENT|TODO)$/i.test(m[3])) ev = { EXDATE: [] };
      continue;
    }
    if (nombre === 'END') {
      abiertos.pop();
      if (ev && /^V(?:EVENT|TODO)$/i.test(m[3])) {
        eventos.push(ev);
        ev = null;
      }
      continue;
    }
    if (!ev || !/^V(?:EVENT|TODO)$/i.test(abiertos.at(-1))) continue; // la alarma y la zona van adentro, y traen sus propias fechas
    const campo = {
      v: m[3]
        .replace(/\\n/gi, '\n')
        .replace(/\\([,;\\])/g, '$1')
        .trim(),
      de: (a) => new RegExp(`;${a}="?([^";:]+)`, 'i').exec(m[2])?.[1],
    };
    if (nombre === 'EXDATE')
      ev.EXDATE.push(...campo.v.split(',').map((v) => cuandoDice(v, campo.de('TZID')).dice.slice(0, 10)));
    else ev[nombre] ??= campo;
  }
  const fecha = (x) => (x ? cuandoDice(x.v, x.de('TZID')).dice : '');
  // Al mover una sola de las que se repiten, llega aparte: ese día no vale la de siempre
  const movidas = new Map();
  for (const e of eventos)
    if (e['RECURRENCE-ID'])
      movidas.set(e.UID?.v, [...(movidas.get(e.UID?.v) ?? []), fecha(e['RECURRENCE-ID']).slice(0, 10)]);
  return eventos
    .filter((e) => e.DTSTART || e.DUE)
    .map((e) => {
      const [desde, fin] = [fecha(e.DTSTART ?? e.DUE), fecha(e.DTEND)];
      const [quien, correo, nota] = [
        e.ORGANIZER?.de('CN') ?? '',
        (e.ORGANIZER?.v ?? '').replace(/^mailto:/i, ''),
        e.DESCRIPTION?.v ?? '',
      ];
      const suyo = {
        que: e.SUMMARY?.v.replace(/\s+/g, ' ') || di('Sin título', 'Untitled'),
        desde,
        donde: e.LOCATION?.v.replace(/\s+/g, ' ') ?? '',
        cancelado: /CANCELLED/i.test(e.STATUS?.v ?? ''),
        hasta:
          desde.length === 10 && fin.length === 10 ? new Date(Date.parse(fin) - 864e5).toISOString().slice(0, 10) : fin, // uno de todo el día termina, para el calendario, el día siguiente
        regla: Object.fromEntries(
          (e.RRULE?.v ?? '')
            .split(';')
            .filter(Boolean)
            .map((x) => x.split('=')),
        ),
        menos: [...e.EXDATE, ...(e.RRULE ? (movidas.get(e.UID?.v) ?? []) : [])],
        invita: `${quien || correo}${quien && correo && quien !== correo ? ` <${correo}>` : ''}`,
        nota: sinEnlacesLargos(/<\w+[^<>]*>/.test(nota) ? deHtml(nota, { deCorreo: true }) : nota).trim(),
      };
      return { ...suyo, caeEl: (dia) => !suyo.cancelado && caeEl(suyo, dia) };
    });
}
const seRepite = ({ FREQ, INTERVAL, BYDAY, UNTIL, COUNT }) =>
  CADA[FREQ]
    ? `${di(...CADA[FREQ])}${INTERVAL > 1 ? di(` (de a ${INTERVAL})`, ` (every ${INTERVAL})`) : ''}${
        BYDAY
          ? `: ${BYDAY.split(',')
              .map((d) => `${di(...(DIAS_ICS[d.slice(-2)] ?? [d, d]))}${d.length > 2 ? ` (${d.slice(0, -2)})` : ''}`)
              .join(', ')}`
          : ''
      }${UNTIL ? di(`, hasta el ${cuandoDice(UNTIL).dice.slice(0, 10)}`, `, until ${cuandoDice(UNTIL).dice.slice(0, 10)}`) : ''}${COUNT ? di(`, ${COUNT} veces`, `, ${COUNT} times`) : ''}`
    : '';
/** Un evento como texto: qué, cuándo, dónde y quién invita. */
export function comoCita(e) {
  const fin =
    !e.hasta || e.hasta === e.desde ? '' : e.hasta.slice(0, 10) === e.desde.slice(0, 10) ? e.hasta.slice(11) : e.hasta;
  return [
    `${e.cancelado ? di('(cancelado) ', '(cancelled) ') : ''}${e.que}: ${e.desde}${fin ? di(` a ${fin}`, ` to ${fin}`) : ''}`,
    seRepite(e.regla) && `${di('Se repite', 'Repeats')}: ${seRepite(e.regla)}`,
    e.donde && `${di('Dónde', 'Where')}: ${e.donde}`,
    e.invita && `${di('Invita', 'Organizer')}: ${e.invita}`,
    e.nota,
  ]
    .filter(Boolean)
    .join('\n');
}
/** Un calendario como texto: primero lo que viene y después lo que ya pasó, lo último de primero. '' si no trae nada. */
export function deIcs(texto, hoy = new Date()) {
  const dia = enReloj(hoy).slice(0, 10);
  const viene = (e) =>
    e.regla.FREQ
      ? !e.regla.UNTIL || cuandoDice(e.regla.UNTIL).dice.slice(0, 10) >= dia
      : (e.hasta || e.desde).slice(0, 10) >= dia;
  const todos = eventosDe(texto).sort((a, b) => a.desde.localeCompare(b.desde));
  const [vienen, pasaron] = [todos.filter(viene), todos.filter((e) => !viene(e)).reverse()];
  return [
    ...vienen.map(comoCita),
    ...(pasaron.length
      ? [...(vienen.length ? [`${di('Ya pasaron', 'Already past')}:`] : []), ...pasaron.map(comoCita)]
      : []),
  ].join('\n\n');
}
