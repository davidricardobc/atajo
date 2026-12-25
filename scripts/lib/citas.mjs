// Qué dicen unos archivos para hoy y para mañana: una cita, un turno, quien llega, una cuenta que vence. Y lo que se pasó y
// sigue sin marcar.
//
// Cada quien lo escribe a su manera: una fila de Excel, "vie 8 3pm podólogo", la fecha encima y las cosas debajo, o la cita en
// la celda de las notas. Y no todo lo que trae fecha es algo por hacer: ni el título de la lista de precios ni "actualizado el 4".

import path from 'node:path';
import { DE_TEXTO as SUELTO } from './bandeja.mjs';
import { fechaHoy, plano } from './comun.mjs';
import { diaEscrito, enElMes, enIso, sinCuando, sinDiaDelante } from './fechas.mjs';
import { conTitulos } from './leer-doc.mjs';
import { esTotal, lector } from './numeros.mjs';
import { di } from './idiomas.mjs';
import { conRelojO } from './reloj.mjs';
import {
  corto,
  DE_ESTADO,
  DESDE_CUANDO,
  enReloj,
  LA_HORA,
  queDia,
  renglones,
  seAnulo,
  SEMANA,
  sinDeber,
} from './renglon.mjs';

const DIA = 864e5;
const CON_BARRAS = /(?<![\d/])(\d{1,2})\/(\d{1,2})\/(?:20)?\d\d(?![\d/])/g;
/** En "01/08/2027", ¿va primero el mes? Si otra fecha de ese archivo lo deja claro, eso; si no, como se acostumbra donde vive la persona. */
const mesPrimeroEn = (texto) => {
  const hay = [...texto.matchAll(CON_BARRAS)];
  return hay.some((m) => m[1] > 12) ? false : hay.some((m) => m[2] > 12) ? true : undefined;
};
const YA_ESTA =
  /^(?:s[ií]|yes|y|x|✓|✔|ok|pag(?:ad[oa]s?|ó)|paid|auto\s?pay|autom[aá]tic[oa]|d[eé]bito autom[aá]tico|hech[oa]s?|list[oa]s?|done|entregad[oa]s?|cerrad[oa]s?|cancelad[oa]s?|anulad[oa]s?|cancell?ed|closed|delivered|complet(?:e|ed|ad[oa]))(?!\p{L})/iu;
const FALTA =
  /^(?:no|pendientes?|debe|deben|unpaid|pending|open|abiert[oa]s?|falta|sin pagar|por (?:pagar|cobrar|hacer|entregar))(?!\p{L})/iu;
const PARA_CUANDO =
  /(?<!\p{L})(?:venc\p{L}*|due|entregas?|l[ií]mite|deadline|cita|turno|plazo|expir\p{L}*|cu[aá]ndo|when|pr[oó]xim\p{L}*|next|appointment|hasta|until|pagar|pago)(?!\p{L})/iu;
const DE_VENTA = /(?<!\p{L})(?:total|valor|precio|vent|vendid|cantidad|amount|price|sale|sold|qty|quantity)/iu;
// Las ventas, los fiados, la caja, el extracto del banco: su «fecha» dice cuándo pasó, no para cuándo es
const DE_LO_QUE_PASO =
  /(?<!\p{L})(?:ventas?|vendid\p{L}*|gastos?|fiad\p{L}*|extractos?|movimientos?|caja|cuentas|libro|compras|donaci\p{L}*|ingresos|egresos|historial|registro|sales|sold|expenses|ledger|statement|transactions?|donations?|purchases|cash|log|history)(?!\p{L})/iu;
const DE_LO_QUE_VIENE =
  /(?<!\p{L})(?:por (?:pagar|cobrar|entregar|hacer)|pedidos?|encargos?|reservas?|agenda|citas?|turnos?|calendario|cronograma|programaci[oó]n|entregas|orders?|bookings?|schedule|appointments?|upcoming|payable)(?!\p{L})/iu;
const ENTRA = /^(?:entradas?|entra|ingresos?|haber|cr[eé]ditos?|in|credits?|(?:money|paid) in)$/iu;
const SALE = /^(?:salidas?|sale|egresos?|debe|d[eé]bitos?|out|debits?|(?:money|paid) out)$/iu;
const DIA_DEL_MES = /(?<!\p{L})(?:d[ií]a|day|venc\p{L}*|due|pago|corte)(?!\p{L})/iu;
const QUEDO_PARA =
  /(?<!\p{L})(?:citas?|visitas?|turnos?|reuni[oó]n|agendad[oa]|programad[oa]|reservad[oa]|llega|viene|entrega|recoge|instala|inspecci[oó]n|llamar|booked|appointment|visit|inspection|meeting|scheduled|arrives|delivery|pick ?up|call)(?!\p{L})/iu;

/** De un texto largo, la frase que trae el día. */
const laFrase = (t, tiene, cabe = 150) =>
  t.length <= cabe ? t : (t.split(/(?<=[.!?])\s+(?=[\p{Lu}¿¡])/u).find((x) => x.length > 12 && tiene(x)) ?? t);

/** Las filas de una tabla que son para hoy o para mañana, y las que se pasaron y siguen sin marcar: [{ faltan, hora, texto, clave, completo }]. */
function deLaTabla(filas, hoy, { nombre, deExcel, escrito = hoy }) {
  const { titulos, cuerpo } = conTitulos(filas);
  const leer = lector(cuerpo, titulos);
  const datos = cuerpo.filter((f) => !esTotal(f, cuerpo));
  const estados = titulos.flatMap((t, k) => (DE_ESTADO.test(t) ? [k] : []));
  const estadoDe = (f) => estados.map((j) => String(f[j] ?? '').trim());
  const yaNoVa = (f) => estadoDe(f).some((x) => YA_ESTA.test(x)) || seAnulo(f);
  const deMes = (t, k) => {
    // "renta, día 5": el 5 de este mes
    const n =
      /^\d{1,2}$/.test(t) &&
      DIA_DEL_MES.test(titulos[k]) &&
      datos.every((f) => /^(?:\d{1,2})?$/.test(String(f[k] ?? '').trim()))
        ? Number(t)
        : 0;
    return n >= 1 && n <= 31 ? fechaHoy(new Date(hoy.getFullYear(), hoy.getMonth(), n)) : '';
  };
  const cuanto = (dia) => Math.round((Date.parse(`${dia}T00:00Z`) - Date.parse(`${fechaHoy(hoy)}T00:00Z`)) / DIA);
  const enPalabras = (t) =>
    t.length <= 40 && /\d/.test(t) && /\p{L}{3}/u.test(t) && !sinCuando(t)
      ? (diaEscrito(t, hoy, escrito)?.dia ?? '')
      : ''; // "Tuesday 5 January"
  const cerca = (t) => {
    const d = diaEscrito(t, hoy, hoy);
    return d && (d.faltan === 0 || d.faltan === 1) ? d : null;
  };
  const decirDe = (k) =>
    renglones(titulos, datos, leer, k, { nombre, deExcel, ahora: hoy, frase: (t) => laFrase(t, cerca, 70) });
  // La cita también puede estar en la celda de las notas: "inspección agendada para el jueves 7, 2 p. m."
  const enNotas = datos.map((f) => {
    const nota = yaNoVa(f)
      ? undefined
      : f.find((c) => typeof c === 'string' && c.length > 14 && c.length < 300 && /\d/.test(c) && QUEDO_PARA.test(c));
    const d = nota && cerca(nota);
    return d ? { ...d, nota: nota.trim() } : null;
  });
  const deCifras = (k) => {
    const l = datos.map((f) => String(f[k] ?? '').trim()).filter(Boolean);
    return l.length > 0 && l.every((t) => !LA_HORA.test(t) && leer(t, k));
  };
  const registro =
    (DE_LO_QUE_PASO.test(nombre) && !DE_LO_QUE_VIENE.test(nombre)) ||
    [ENTRA, SALE].every((r) => titulos.some((t, k) => r.test(t.trim()) && deCifras(k)));
  const conFecha = titulos.flatMap((titulo, k) => {
    const dias = datos.map((f) => {
      const t = String(f[k] ?? '').trim();
      return leer.fecha(t, k) || deMes(t, k) || enPalabras(t);
    });
    // Una lista de ventas ya hechas también trae la fecha de hoy, y no es algo por hacer. Las citas del día sí: tienen hora y no se cobran por fila
    const citas = () =>
      !titulos.some((t) => DE_VENTA.test(t)) &&
      titulos.some((_, j) => datos.filter((f) => LA_HORA.test(String(f[j] ?? '').trim())).length * 2 > datos.length);
    const porVenir = () => dias.some((d) => d && (cuanto(d) > 0 || d > fechaHoy(escrito))); // se escribió antes de que pasara: es un plan, también en su último día
    if (!dias.some(Boolean) || DESDE_CUANDO.test(titulo) || !(PARA_CUANDO.test(titulo) || porVenir() || citas()))
      return [];
    const decir = decirDe(k);
    return datos.flatMap((f, i) => {
      const faltan = dias[i] ? cuanto(dias[i]) : NaN;
      const falta = estadoDe(f).some((x) => FALTA.test(x));
      if (
        !(faltan <= 1) ||
        faltan < -45 ||
        yaNoVa(f) ||
        (!falta && (faltan < 0 || (registro && !queDia(titulo)))) ||
        sinDeber(titulos, f, leer, k)
      )
        return [];
      const enNota = enNotas[i]?.dia === dias[i] ? enNotas[i] : null; // la misma cita en la columna y en la nota sale una vez
      if (enNota) enNota.dicha = true;
      const { hora, ...dicho } = decir(f, enNota?.nota);
      return [{ faltan, dia: dias[i], hora: enReloj(hora) || enNota?.hora || '', ...dicho }];
    });
  });
  const decir = decirDe(-1);
  return [
    ...conFecha,
    ...enNotas.flatMap((n, i) => {
      if (!n || n.dicha) return [];
      const { hora, ...dicho } = decir(datos[i], n.nota);
      return [{ faltan: n.faltan, dia: n.dia, hora: n.hora, ...dicho }];
    }),
  ];
}

const DE_TABLA = /^\s*\|.*\|\s*$/;
/** Las tablas que trae un Word o una nota, como filas, y el texto sin ellas. */
function sacarTablas(texto) {
  const lineas = texto.split(/\r?\n/);
  const tablas = [];
  for (let i = 0; i < lineas.length; i++) {
    let fin = i;
    while (DE_TABLA.test(lineas[fin] ?? '')) fin++;
    const filas = lineas
      .slice(i, fin)
      .map((l) =>
        l
          .trim()
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim()),
      )
      .filter((f) => !f.every((c) => /^:?-{2,}:?$/.test(c)));
    if (filas.length > 2 && filas.some((f, k) => k && f.some((c) => diaEscrito(c)))) {
      tablas.push(filas);
      lineas.fill('', i, fin);
    }
    i = Math.max(i, fin - 1);
  }
  return { tablas, texto: lineas.join('\n') };
}

const UN_DIA = SEMANA.flat().join('|');
const VARIOS = new RegExp(
  `\\b(?:(los|todos los|cada(?: dos| segundo)?|every(?: other| second)?|each)\\s+)?((?:${UN_DIA})s?(?:(?:\\s*[,/&]\\s*|\\s+(?:y|and|e)\\s+|\\s+)(?:${UN_DIA})s?)*)\\b`,
  'g',
);
const DE_A = new RegExp(`\\b(${UN_DIA})\\s*(?:-|–|a|al|to|through|thru)\\s*(${UN_DIA})\\b`, 'g');
const cualDia = (p) => SEMANA.findIndex((d) => d.includes(p) || d.includes(p.replace(/s$/, '')));
/** ¿Ese renglón dice algo que pasa todas las semanas ese día? "los martes", "de lunes a viernes", "Mon Wed Fri", "Fridays". */
export function seRepite(renglon, dia) {
  const t = plano(renglon);
  for (const [, a, b] of t.matchAll(DE_A)) {
    const [x, y] = [cualDia(a), cualDia(b)];
    if (x <= y ? dia >= x && dia <= y : dia >= x || dia <= y) return true;
  }
  for (const [, siempre, lista] of t.matchAll(VARIOS)) {
    const palabras = lista.split(/[^a-z]+/).filter((p) => p && !/^(?:y|and|e)$/.test(p));
    const enPlural = palabras.filter((p) => /days$|^(?:sabados|domingos)$/.test(p));
    if (
      (siempre || enPlural.length || palabras.length > 1) &&
      (siempre || palabras.length > 1 ? palabras : enPlural).some((p) => cualDia(p) === dia)
    )
      return true;
  }
  return false;
}

// Trae fecha y no es algo por hacer: de cuándo es la lista, lo que se tachó, lo que apenas se está preguntando
const DE_CUANDO_ES =
  /(?<!\p{L})(?:actualizad[oa]s?|modificad[oa]s?|impres[oa]|elaborad[oa]|expedid[oa]|vigentes?|versi[oó]n|corte|semana|updated|revised|printed|issued|version|as of|dated|week)\s*:?\s*(?:(?:el|al?|del?|desde|on|of|from)\s+)*(?=\p{L}*\.?,?\s*\d|\d)/iu;
const NO_VA =
  /^\s*(?:[-*]\s*)?(?:\[[xX]\]|[✓✔☑]|~~)|(?<!\p{L})(?:cancelad[oa]|anulad[oa]|cancell?ed|aplazad[oa]|postponed)(?!\p{L})/iu;
const TAL_VEZ =
  /(?<!\p{L})(?:podr[ií]an?|pregunt(?:a|an|[oó]|aron)|propon\p{L}+|propuso|en (?:lugar|vez) de|could|would|might|instead of|whether)(?!\p{L})/iu;
const EMPIEZA_POR_HACER =
  /^[\p{L}]*[aeiáéí]r(?:le|les|lo|la|los|las|me|nos|se)?(?=\s)|^(?:call|pay|send|buy|pick|bring|take|meet|finish|submit|write|email|book|order|return|visit|get|go|turn|drop)\b/iu;
const DE_UNA_CARTA =
  /^\p{Lu}[\p{L} .]{2,28},\s+(?:el\s+)?(?:\d{1,2}(?:\s+de)?\s+\p{L}+|\p{L}+\s+\d{1,2},?)\s+(?:del?\s+)?20\d\d\.?$/u;
const DE_UN_PLAZO =
  /(?<!\p{L})(?:venc\p{L}*|due|entregas?|l[ií]mite|deadline|cita|turno|appointment|agendad[oa]|programad[oa]|reservad[oa]|booked|scheduled|inspecci[oó]n|inspection)(?!\p{L})/iu;
const UNA_CASILLA = /^\s*(?:[-*]\s*)?(?:\[ ?\]|[☐□])/;
/** Lo escribió hoy mismo y habla de hoy: ¿es algo por hacer, o es que cuenta cómo van las cosas ("hoy no existe", "revisado el 8")? */
const esPorHacer = (l, limpio) => {
  const t = sinDiaDelante(limpio);
  return (
    UNA_CASILLA.test(l) ||
    EMPIEZA_POR_HACER.test(t.replace(/^(?:hoy|today)[\s,:]+/i, '')) ||
    (!/(?<!\p{L})(?:hoy|today)(?!\p{L})/iu.test(limpio) && (t !== limpio || DE_UN_PLAZO.test(limpio)))
  );
};
const SIN_NADA = /^(?:libre|descanso|cerrado|off|free|closed)?$/;
const UN_CAMPO = /^\s*[-*]?\s*\p{L}[\p{L} ]{2,28}:\s*\S/u;

const EN_24_HORAS = /(?<![\d:./])(?:1[3-9]|2[0-3]):[0-5]\d(?!\d)/;
const EN_MAYUSCULAS = (t) => /\p{Lu}{4}/u.test(t) && t === t.toUpperCase();
/** "JANUARY DISTRIBUTION" → "January distribution": un título dentro de un renglón no grita. */
const comoTitulo = (t) =>
  EN_MAYUSCULAS(t)
    ? `${t[0]}${t.slice(1).toLowerCase()}`.replace(
        /(?<!\p{L})(?:january|february|march|april|june|july|august|september|october|november|december|(?:mon|tues|wednes|thurs|fri|satur|sun)day)(?!\p{L})/gu,
        (x) => x[0].toUpperCase() + x.slice(1),
      )
    : t;

const ENTRE_FRASES = /(?<=\p{L}{3}|\d|\))[.!?]+\s+(?=[\p{Lu}¿¡"«])/u;

/** Los renglones de un texto que son para hoy, para mañana o para todas las semanas ese día. `papel`: un Word, no una nota: ahí se dice de cuál sale. */
function delTexto(texto, hoy, escrito, nombre, papel = false) {
  const orden = { mesPrimero: mesPrimeroEn(texto), en24: EN_24_HORAS.test(texto) };
  const manana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1);
  const deHoyMismo = fechaHoy(escrito) === fechaHoy(hoy);
  const lineas = texto.split(/\r?\n/).slice(0, 800);
  const primera = lineas.findIndex((l) => l.trim());
  const cuando = (t) => {
    const d = diaEscrito(t, hoy, escrito, orden);
    return d && (d.faltan === 0 || d.faltan === 1) ? d : null;
  };
  /** De qué es un renglón que solo dice la hora: el título que tiene encima o, si no tiene, el archivo. */
  const deQueEs = (i) => {
    const t = lineas
      .slice(0, i)
      .map((x) => x.trim())
      .filter(Boolean)
      .reverse()
      .slice(0, 12)
      .find((x) => x.length <= 60 && (/^#/.test(x) || EN_MAYUSCULAS(x)) && !diaEscrito(x, hoy, escrito, orden));
    return t ? comoTitulo(t.replace(/^[\s#*]+|[\s:*]+$/g, '')) : nombre;
  };
  const delRenglon = (l, i, suelta = false) => {
    if (l.length > 900 || NO_VA.test(l) || TAL_VEZ.test(l)) return [];
    const limpio = l
      .replace(/^[\s>#*|-]+/, '')
      .replace(/^(?:\d{1,2}[.)]\s+(?=\p{L})|\[ ?\]\s*|[☐□]\s*)/u, '')
      .replace(/[\s|]+$/, '')
      .replace(/\s*\|\s*/g, ' · ');
    if (limpio.trim().length < 5) return [];
    const deEse = (t) => (papel ? `${nombre}: ${t}` : t);
    const delMes = enElMes(limpio, hoy); // "la junta es cada segundo viernes del mes"
    if (delMes?.siempre || delMes?.suelto)
      return [
        [0, hoy],
        [1, manana],
      ].flatMap(([faltan, x]) =>
        enIso(enElMes(limpio, x).d) === fechaHoy(x)
          ? [
              {
                faltan,
                dia: fechaHoy(x),
                hora: cuando(limpio)?.hora ?? '',
                texto: corto(deEse(laFrase(limpio, (y) => enElMes(y, hoy)))),
              },
            ]
          : [],
      );
    const cuales = [0, 1, 2, 3, 4, 5, 6].filter((k) => seRepite(limpio, k)); // "lunes, miércoles y viernes" no es solo este lunes
    if (cuales.length) {
      if (cuales.length > 2 && !/\d/.test(limpio)) return []; // "atiendo de lunes a viernes" no dice nada de hoy
      const dice = corto(deEse(laFrase(limpio, (x) => seRepite(x, cuales[0]))));
      return [
        [0, hoy],
        [1, manana],
      ].flatMap(([faltan, x]) =>
        cuales.includes(x.getDay()) ? [{ faltan, dia: fechaHoy(x), hora: '', texto: dice, veces: cuales.length }] : [],
      );
    }
    const d = cuando(limpio);
    const frases = d || suelta ? [] : limpio.split(ENTRE_FRASES); // "Mañana paso a las 3. El resto se lo pago el 15 de enero": cada fecha es de su frase
    if (frases.length > 1) return frases.flatMap((x) => delRenglon(x, i, true));
    if (!d || DE_CUANDO_ES.test(limpio) || DE_UNA_CARTA.test(limpio)) return [];
    const debajo = () => {
      const fin = lineas.findIndex(
        (x, j) =>
          j > i && (!x.trim() || /^\s*#/.test(x) || (diaEscrito(x, hoy, escrito, orden) && !/^\s*[-*•]/.test(x))),
      );
      return lineas
        .slice(i + 1, fin === -1 ? i + 13 : fin)
        .map((x) => x.replace(/^[\s>*•|-]+/, '').trim())
        .filter(Boolean);
    };
    const solo = SIN_NADA.test(sinCuando(limpio));
    if (suelta && solo) return [];
    const van = (texto_, hora = d.hora) => [
      {
        faltan: d.faltan,
        dia: d.dia,
        hora,
        texto: corto(texto_, 170),
        completo: corto(limpio === texto_ ? texto_ : `${limpio.replace(/:$/, '')}: ${texto_}`, 280),
      },
    ];
    if (/:$/.test(limpio) || (solo && !d.hora && !/libre|descanso|cerrado|off|free|closed/i.test(limpio))) {
      // el día encima y las cosas debajo
      const l2 = debajo();
      const hora = l2.map((x) => cuando(`${limpio} ${x}`)?.hora).find(Boolean) ?? '';
      const deUnPapel = /20\d\d/.test(limpio) && !/^\s*[-*•]/.test(lineas[i + 1] ?? ''); // una carta o una cuenta: la fecha, y debajo a quién va
      if (!l2.length || (!hora && (deUnPapel || l2.filter((x) => UN_CAMPO.test(x)).length * 2 > l2.length))) return [];
      return van(solo ? l2.join(', ') : `${limpio} ${l2.join(', ')}`, d.hora || (l2.length < 3 ? hora : ''));
    }
    const deCampo = /^(?:fecha|date|d[ií]a|day|cu[aá]ndo|when)\b[^:]{0,20}:/iu.test(limpio);
    if (deCampo) {
      // "Fecha: 8 de enero" es de una cita si al lado dice la hora; si no, es la fecha del papel
      const cerca = lineas
        .slice(Math.max(0, i - 2), i + 5)
        .filter((x) => x !== l && UN_CAMPO.test(x))
        .map((x) => x.replace(/^[\s>*•-]+/, '').trim());
      const hora =
        d.hora ||
        cerca
          .filter((x) => /^(?:hora|time|a las)\b/i.test(x))
          .map((x) => cuando(`${limpio} ${x}`)?.hora)
          .find(Boolean);
      return hora ? van(`${nombre}: ${cerca.join(' · ')}`, hora) : [];
    }
    const titulo =
      (!suelta && i === primera && lineas.filter((x) => x.trim()).length > 3) ||
      /^\s*#/.test(l) ||
      EN_MAYUSCULAS(limpio);
    if (
      !d.hora &&
      ((titulo && !EMPIEZA_POR_HACER.test(limpio)) || (deHoyMismo && d.faltan === 0 && !esPorHacer(l, limpio)))
    )
      return [];
    const frase = laFrase(limpio, cuando);
    const dice = sinDiaDelante(frase) || frase;
    const sinQue = solo || !sinCuando(dice.replace(/([ap])\.\s?m\.?/gi, '$1m').split(/(?<=\p{L}{3}|\d)\.\s+|[(;]/u)[0]); // "9 to noon. Crew there at 7:30." no dice de qué es
    return van(sinQue ? `${deQueEs(i)}: ${dice}` : deEse(dice), cuando(frase)?.hora ?? d.hora);
  };
  return lineas.flatMap((l, i) => delRenglon(l, i));
}

// ---------- Un PDF: la factura, la circular del colegio, la cita médica ----------

// Un PDF está lleno de fechas que no son para hacer nada: la de la lectura, la de cada movimiento, la del periodo. Solo cuentan
// un plazo o una cita; y de un cobro, una sola línea, con lo que hay que pagar.
const PLAZO =
  /(?<!\p{L})(?:venc\p{L}*|l[ií]mite|plazo|a m[aá]s tardar|pague|p[aá]guese|antes del?|due|overdue|deadline|pay by|payable by|no later than|on or before|please pay|must be (?:received|paid)|expires?|caduca)(?!\p{L})/iu;
const PASA_ESE_DIA =
  /(?<!\p{L})(?:hasta|cierr[ae]|cierran|entregas?|entregar\p{L}*|se recibe|cita|turno|reuni[oó]n|asamblea|audiencia|examen|parcial|inscripci\p{L}+|matr[ií]culas?|reservas?|check-?in|check-?out|vuelo|salida|llegada|instalaci[oó]n|inspecci[oó]n|visita|pagar?|termina|finaliza|until|ends|clos(?:es|ing)|deliver\p{L}*|appointment|meeting|hearing|exam|enrol\p{L}*|booking|flight|depart\p{L}*|arriv\p{L}*|install\p{L}*|inspection|visit|(?:by|before) (?:\p{L}+,? )?(?=\p{L}{3,9}\.? \d|\d))(?!\p{L})/iu;
const YA_FUE =
  /(?<!\p{L})(?:recibid[oa]s?|realizad[oa]s?|efectuad[oa]s?|aplicad[oa]s?|le[ií]d[oa]|lecturas?|facturad[oa]|factura(?:ci[oó]n)?|emisi[oó]n|emitid[oa]|expedici[oó]n|generad[oa]|per[ií]odo|movimientos?|saldo anterior|[uú]ltimo pago|firmad[oa]|readings?|issued?|(?:invoice|bill|billing|statement|service) (?:date|period)|billed|previous balance|last payment|period|signed|posted)(?!\p{L})/iu;
const YA_PAGO = /(?<!\p{L})(?:payments? received|pagos? (?:recibid|aplicad|realizad)\p{L}+)(?!\p{L})/iu;
const CON_VIGENCIA =
  /vigen|v[aá]lid|contrat|promoci|inscripci|matr[ií]cula|convocatoria|abiert|open|offer|lease|\bterm\b|agreement/iu; // «desde … hasta …» de eso sí se acaba; el de un extracto, no
const A_PAGAR =
  /(?<!\p{L})(?:(?:total|valor|monto|importe|saldo|neto|cantidad)(?: total)? a pagar|pago total|total factura|(?:total )?(?:amount|balance|payment) due|amount payable|total due|please pay|total to pay)(?!\p{L})/iu;
const PLATA =
  /(?:(?:US|COP|MXN|ARS|CLP|PEN|USD|EUR|S\/|Bs)\.? ?)?[$€£₡₲]? ?\d{1,3}(?:[.,\u00a0 ']\d{3})+(?:[.,]\d{2})?(?!\d)|[$€£₡₲] ?\d+(?:[.,]\d{2})?(?!\d)|(?<![\d.,/-])\d+[.,]\d{2}(?![\d.,/-])/u;
/** Lo que hay que pagar según ese papel, escrito como está: en el mismo renglón, o debajo de su título. */
function loQueCobra(lineas) {
  for (const [i, l] of lineas.entries()) {
    const m = A_PAGAR.exec(l);
    if (!m) continue;
    const [suyas, abajo] = [l, lineas[i + 1] || lineas[i + 2] || ''].map((x) => x.split(/ {3,}/));
    const cerca =
      PLATA.exec(l.slice(m.index + m[0].length)) ??
      PLATA.exec(
        suyas.length === abajo.length ? (abajo[suyas.findIndex((x) => A_PAGAR.test(x))] ?? '') : abajo.join(' '),
      );
    if (cerca) return cerca[0].trim();
  }
  return '';
}
/** Los renglones de un párrafo, juntos: en un PDF la frase se parte donde se acaba la hoja. Lo que va en columnas queda aparte. */
function frasesDe(texto) {
  const l = [];
  let ancho = 0;
  for (const x of texto.split(/\r?\n/).slice(0, 3000)) {
    const t = x.trim();
    const sigue =
      l.length &&
      ancho > 55 &&
      t &&
      !/ {3}/.test(t) &&
      !/ {3}/.test(l.at(-1)) &&
      !/[.:;!?]$/.test(l.at(-1)) &&
      !/^(?:[-•*]|\d{1,2}[.)] )/.test(t);
    if (sigue) l[l.length - 1] += ` ${t}`;
    else l.push(t);
    ancho = t.length;
  }
  return l;
}
function delPdf(texto, hoy, escrito, nombre) {
  const orden = { mesPrimero: mesPrimeroEn(texto), en24: EN_24_HORAS.test(texto) };
  const cuando = (t) => {
    const d = diaEscrito(t, hoy, escrito, orden);
    return d && (d.faltan === 0 || d.faltan === 1) ? d : null;
  };
  const lineas = frasesDe(texto);
  const van = [];
  for (const [i, l] of lineas.entries()) {
    if (NO_VA.test(l)) continue;
    const celdas = l.split(/ {3,}/);
    const arriba = (lineas[i - 1] || lineas[i - 2] || '').split(/ {3,}/);
    for (const [k, celda] of celdas.entries())
      for (const larga of celda.split(/(?<=\p{L}{3}[.;])\s+(?=[\p{Lu}¿¡\d])|(?<=\d{2}\.)\s+(?=[\p{Lu}¿¡])/u)) {
        const frase = larga.slice(0, 1500);
        // De una frase con dos fechas («empieza el 1 de enero y termina el 31 de diciembre»), el pedazo donde está la que importa
        const trozo = cuando(frase) ? frase : frase.split(/,\s+|(?=\s(?:y|and|hasta|until|al|to)\s)/iu).find(cuando);
        if (!trozo) continue;
        const d = cuando(trozo);
        if (
          (trozo !== frase
            ? /^\s*(?:hasta|until|al|to)\b/iu.test(trozo)
            : /^(?:hasta|until)\b/iu.test(frase) && /\d/.test(celdas[k - 1] ?? '')) &&
          !CON_VIGENCIA.test(l)
        )
          continue;
        // «Fecha límite de pago   28/12/2026», o el título encima y la fecha debajo
        const suelta = !/\p{L}{4}/u.test(sinCuando(frase));
        const esTitulo = (t) => /\p{L}{3}/u.test(t ?? '') && !/\d|\.\s/.test(t) && t.length < 60;
        const titulo = !suelta
          ? ''
          : ([celdas[k - 1], arriba.length === celdas.length ? arriba[k] : ''].find(esTitulo) ?? '');
        if (/^(?:fecha|date|d[ií]a|day)\b/iu.test(titulo || frase) && !PLAZO.test(titulo || frase)) {
          // «Fecha: 8 de enero» es de una cita si al lado dice la hora
          const cerca = lineas.slice(Math.max(0, i - 4), i + 5).flatMap((x) => {
            const c = x.split(/ {3,}/);
            return c.length % 2 ? c : c.flatMap((y, j) => (j % 2 ? [] : [`${y.replace(/\s*:$/, '')}: ${c[j + 1]}`]));
          });
          const hora =
            d.hora ||
            cerca
              .filter((x) => /^(?:hora|time)\b/iu.test(x))
              .map((x) => cuando(`${frase} ${x}`)?.hora)
              .find(Boolean);
          if (hora)
            van.push({
              ...d,
              hora,
              plazo: false,
              frase:
                cerca
                  .filter((x) => UN_CAMPO.test(x) && !/^(?:fecha|date|d[ií]a|day|hora|time)\b/iu.test(x))
                  .slice(0, 4)
                  .join(' · ') || frase,
            });
          continue;
        }
        const dice = `${titulo} ${trozo}`.trim();
        const plazo = PLAZO.test(dice);
        const esFrase = (frase.match(/\p{L}{3,}/gu) ?? []).length > 3;
        if (
          TAL_VEZ.test(dice) ||
          YA_PAGO.test(dice) ||
          (!plazo && (YA_FUE.test(dice) || !(PASA_ESE_DIA.test(dice) || (d.hora && esFrase))))
        )
          continue;
        van.push({ ...d, plazo, frase: titulo ? `${titulo.replace(/\s*:$/, '')}: ${frase}` : frase });
      }
  }
  const [cobro, l] = [loQueCobra(lineas), []];
  // Una factura dice tres veces hasta cuándo se paga: sale una, la más corta
  for (const x of van.sort(
    (a, b) => b.plazo - a.plazo || (b.hora ? 1 : 0) - (a.hora ? 1 : 0) || a.frase.length - b.frase.length,
  ))
    if (!l.some((y) => y.dia === x.dia && (x.plazo || y.frase === x.frase))) l.push(x);
  return l.slice(0, 4).map((x) => {
    const suma =
      x.plazo && cobro && !x.frase.includes(cobro) && !montos(x.frase).length
        ? di(` · a pagar ${cobro}`, ` · to pay ${cobro}`)
        : '';
    return {
      faltan: x.faltan,
      dia: x.dia,
      hora: x.hora,
      texto: corto(`${nombre}: ${x.frase}`, 170 - suma.length) + suma,
    };
  });
}

/** Lo de hoy y mañana de un calendario (.ics), también lo que se repite. */
const delCalendario = (eventos, hoy) =>
  [0, 1].flatMap((faltan) => {
    const dia = fechaHoy(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + faltan, 12));
    return eventos
      .filter((e) => e.caeEl(dia))
      .map((e) => ({
        faltan,
        dia,
        hora: e.desde.slice(11),
        texto: corto(`${e.que}${e.donde ? ` · ${e.donde}` : ''}`, 170),
      }));
  });

const PAPELES = ['.docx', '.pptx', '.rtf', '.odt'];
const DE_LA_NUEVA =
  /(?<!\p{L})(?:revisad[oa]|revised|corregid[oa]|corrected|actualizad[oa]|updated|definitiv[oa]|final|nuev[oa]|new)(?!\p{L})/iu;
const senas = (x) =>
  new Set(
    plano(x.texto)
      .replace(/\d{1,2}(?:[:.]\d{2})?\s*[ap]\.?\s?m\b\.?|\d{1,2}:\d{2}/g, ' ')
      .match(/[\p{L}\d]{2,}/gu) ?? [],
  );
const dentroDe = (a, b) => [...a].every((p) => b.has(p));
/**
 * La misma lista guardada dos veces, o el horario de antes y el corregido: cada cosa sale una vez, de la más nueva. Si las dos dicen
 * distinta hora se dice, y si no se sabe cuál es la nueva salen las dos.
 */
function sinRepetir(todas) {
  const quedan = [];
  for (const x of todas.map((y) => ({ ...y, senas: senas(y) }))) {
    const k = quedan.findIndex(
      (y) =>
        y.dia === x.dia &&
        y.parte !== x.parte &&
        [x, y].every((z) => z.senas.size) &&
        (dentroDe(x.senas, y.senas) || dentroDe(y.senas, x.senas)),
    );
    const y = quedan[k];
    const [a, b] = y ? [x, y].map((z) => Math.min(z.senas.size, 2)) : [];
    if (
      !y ||
      (y.hora !== x.hora &&
        !(y.hora && x.hora && Math.min(a, b) > 1 && [...x.senas].some((p) => /\d/.test(p) && y.senas.has(p))))
    ) {
      quedan.push(x);
      continue;
    }
    if (y.hora === x.hora) {
      if (x.senas.size > y.senas.size) quedan[k] = x;
      continue;
    }
    const [nueva, vieja] =
      DE_LA_NUEVA.test(x.de) !== DE_LA_NUEVA.test(y.de)
        ? DE_LA_NUEVA.test(x.de)
          ? [x, y]
          : [y, x]
        : Math.abs(x.escrito - y.escrito) > 6e4
          ? x.escrito > y.escrito
            ? [x, y]
            : [y, x]
          : [];
    if (!nueva) {
      quedan.push(x);
      continue;
    }
    const dice = di(
      ` («${path.parse(vieja.de).name}» dice ${vieja.hora})`,
      ` ("${path.parse(vieja.de).name}" says ${vieja.hora})`,
    );
    quedan[k] = { ...nueva, texto: `${nueva.texto}${dice}`, completo: `${nueva.completo ?? nueva.texto}${dice}` };
  }
  return quedan.map(({ senas: _, ...x }) => x);
}

const POR_PAPEL = 60_000; // letras: lo de un correo o una factura está al principio
const DICHO = [
  [/(?<!\p{L})(?:pasado mañana|day after tomorrow)(?!\p{L})/iu, 2],
  [/(?<!(?:la|esta|una|cada|this)\s)(?<!\p{L})(?:mañana|tomorrow)(?!\p{L})/iu, 1],
];
/** «Mañana viene el plomero», escrito ayer, es para hoy: sin decir cuándo se escribió, confunde. */
function conCuando(x, hoy) {
  const van = DICHO.find(([r]) => r.test(x.texto))?.[1];
  if (van === undefined || van === x.faltan) return x;
  const dia = fechaHoy(new Date(x.escrito));
  if (Date.parse(dia) + van * DIA !== Date.parse(x.dia)) return x;
  const dice =
    Date.parse(dia) + DIA === Date.parse(fechaHoy(hoy))
      ? di(' (escrito ayer)', ' (written yesterday)')
      : di(` (escrito el ${dia})`, ` (written on ${dia})`);
  return { ...x, texto: `${x.texto}${dice}`, ...(x.completo && { completo: `${x.completo}${dice}` }) };
}
const montos = (t) =>
  (t.match(/(?:[$€£₡₲Q]|S\/)\s?\d[\d.,]*\d|\d{1,3}(?:[.,]\d{3})+/g) ?? []).map((n) =>
    n.replace(/[.,]\d{2}$/, '').replace(/\D/g, ''),
  );
/** En un mismo correo o .zip: la factura en .xml y la misma en PDF, o la invitación y el texto que la cuenta. Dos facturas que vencen el mismo día no. */
function esLaMisma(a, b) {
  if (a.dia !== b.dia || a.hora !== b.hora) return false;
  const [x, y] = [montos(a.texto), montos(b.texto)];
  return Boolean(a.hora) || !x.length || !y.length || x.some((n) => y.includes(n));
}

/** De unos archivos ya abiertos, lo que dicen para hoy y para mañana, por hora: [{ faltan, dia, hora, texto, completo, de, ruta }]. */
export function citasDe(lista, hoy) {
  return sinRepetir(
    lista
      .filter((x) => x.texto && !x.chat)
      .flatMap((x) =>
        conRelojO(1500, [], () => {
          const nombre = path.basename(x.rel, x.ext).replace(/[_-]+/g, ' ').trim();
          const [escrito, deExcel] = [new Date(x.escrito), !SUELTO.includes(x.ext)];
          if (x.ext === '.pdf' || x.papeles) {
            // Un correo, una factura o un .zip traen papeles: cada uno con su nombre y su día
            const dichas = (x.papeles ?? [{ texto: x.texto }]).flatMap((p, k) => {
              const suyo = p.fechado ? new Date(p.fechado) : escrito;
              return (
                p.eventos
                  ? delCalendario(p.eventos, hoy)
                  : delPdf(p.texto.slice(0, POR_PAPEL), hoy, suyo, corto(p.titulo || nombre, 70))
              ).map((y) => ({ ...y, k, escrito: suyo.getTime() }));
            });
            return dichas
              .filter((y, i) => !dichas.slice(0, i).some((z) => z.k !== y.k && esLaMisma(y, z)))
              .map(({ k, ...y }) => ({ ...y, de: path.basename(x.rel), ruta: x.ruta, parte: `${x.ruta}#${k}` }));
          }
          const { tablas, texto } = x.hojas ? { tablas: x.hojas.map((h) => h.filas), texto: '' } : sacarTablas(x.texto);
          const l = [
            ...tablas.map((filas) => deLaTabla(filas, hoy, { nombre, deExcel: deExcel && Boolean(x.hojas), escrito })),
            delTexto(texto, hoy, escrito, nombre, PAPELES.includes(x.ext)),
          ];
          return l.flatMap((cada, k) =>
            cada.map((y) => ({
              ...y,
              de: path.basename(x.rel),
              ruta: x.ruta,
              parte: `${x.ruta}#${k}`,
              escrito: x.escrito,
            })),
          );
        }),
      ),
  )
    .map((x) => conCuando(x, hoy))
    .map(({ parte, escrito, ...x }) => x)
    .sort((a, b) => a.faltan - b.faltan || (a.hora || '99').localeCompare(b.hora || '99'));
}
