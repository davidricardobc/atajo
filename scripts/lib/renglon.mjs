// Una fila de una tabla, dicha como la diría su dueña. "189 · 2 · Familia Cárcamo · 9 5555 0496 · 4 · 2027-01-13 · 112500" es un
// renglón de Excel; "Familia Cárcamo (entrada) · Cabaña 2 · Personas 4 · Saldo 112.500 · la señora se llama Rosa" se entiende de una
// mirada. Para Claude van todas las celdas, cada una con su título: sin él, nadie sabe si 4 son personas o noches.

import { enUnaLinea, plano } from './comun.mjs';
import { sinIso } from './fechas.mjs';
import { di } from './idiomas.mjs';
import { conMiles, esCodigo, leerFecha } from './numeros.mjs';

export const SEMANA = [
  'domingo sunday sun',
  'lunes monday mon',
  'martes tuesday tue tues',
  'miercoles wednesday wed',
  'jueves thursday thu thur thurs',
  'viernes friday fri',
  'sabado saturday sat',
].map((x) => x.split(' '));
export const LA_HORA = /^(?=.*[:apm])\d{1,2}(?:[:.]\d{2})?\s*(?:[ap]\.?\s?m\.?)?$/i;
/** «8-12», «8 a 12», «8am to 1:30»: la entrada y la salida en una sola casilla. */
export const LAS_HORAS =
  /^(?:de\s+|from\s+)?(\d{1,2}(?::[0-5]\d)?\s?(?:[ap]\.?\s?m\.?)?)\s*(?:-|–|—|a|to|hasta|until)\s*(\d{1,2}(?::[0-5]\d)?\s?(?:[ap]\.?\s?m\.?)?)$/i;
const DE_HORARIO = /(?<!\p{L})(?:horas?|horarios?|turnos?|jornada|times?|shifts?|schedule|hours?)(?!\p{L})/iu;
export const DE_ESTADO =
  /(?<!\p{L})(?:pag(?:o|ó|ad[oa]s?)|estado|status|paid|hech[oa]|list[oa]|done|entregad[oa]s?|delivered|cobrad[oa]s?|cumplid[oa]|state)(?!\p{L})/iu;
/** La fecha en que algo entró o se terminó: no dice para cuándo es. */
export const DESDE_CUANDO =
  /(?<!\p{L})(?:reported|created|opened|registered|received|issued|added|responded|completed|reportad[oa]|cread[oa]|registr\p{L}+|recibid[oa]|ingres(?:o|ó|ad[oa])|solicitad[oa]|emisi[oó]n|emitid[oa]|completad[oa]|terminad[oa])(?!\p{L})/iu;
const LO_QUE_DEBE =
  /(?<!\p{L})(?:saldos?|deben?|falta|resta|restante|pendientes?|por (?:cobrar|pagar)|left|balance|owe[ds]?|outstanding)(?!\p{L})/iu;
const DE_PLATA =
  /(?<!\p{L})(?:total|valor|monto|precio|tarifa|costo|importe|cuota|abonos?|anticipo|pagado|amount|price|rate|cost|fee|deposit|paid|due)(?!\p{L})/iu;
const NUMERO_DE_FILA =
  /^(?:n[°º.]?|#|no\.?|n[uú]m(?:ero)?\.?|id|folio|ref(?:erencia)?\.?|c[oó]digo|code|job|ticket|cons(?:ecutivo)?\.?)$/iu;
const SOLO_CUENTA = /^(?:[ií]tem|fila|row|l[ií]nea|line|orden|order|(?:columna|column) \d+)?$/iu;
const COMO_CODIGO = /^[A-Z]{1,5}[-\s]?\d{2,}[A-Z]?$/;
const DE_QUIEN =
  /(?<!\p{L})(?:nombre|cliente|paciente|hu[eé]sped|invitad[oa]|propietari[oa]|inquilin[oa]|proveedor|qui[eé]n|name|client|customer|patient|guest|tenant|who|vendor|bill|cuenta|concepto|servicio|tarea|task|asunto|evento|event)(?!\p{L})/iu;
const SIN_DECIR = /^(?:fechas?|d[ií]as?|dates?|days?|cu[aá]ndo|when|(?:columna|column) \d+)?$/iu;
const DE_SALIDA = /(?<!\p{L})(?:out|end|to|until|finish|fin|hasta|salida|sale|termina)(?!\p{L})/iu;
const SIN_TITULO = /^(?:columna|column) \d+$/i;
const SI_O_NO = /^(?:s[ií]|no|yes|x)$/i;
const CUANTAS = 4; // cosas al lado de quién o qué: con más, ya no se lee de una mirada
const CABEN = 120;

const limpia = (t) => enUnaLinea(String(t)).replace(/\s+/g, ' ').replace(/[`<>]/g, ' ').trim();
export const corto = (t, tope = 150) => {
  const l = limpia(t);
  return l.length > tope ? `${l.slice(0, tope - 1)}…` : l;
};
const enPalabraEntera = (t, tope) => {
  const l = limpia(t);
  return l.length <= tope ? l : `${l.slice(0, l.lastIndexOf(' ', tope - 1)).replace(/[,;:.(]+$/, '')}…`;
};
const legible = (titulo) => limpia(titulo.replace(/_/g, ' '));
/** "Fecha de entrega" → "entrega"; "fecha" o "día" no dicen nada que no diga ya el día. */
export const queDia = (titulo) => {
  const t = legible(titulo)
    .replace(/^(?:fecha(?:\s+del?)?(?:\s+la)?|date)\s+(?=\S)/iu, '')
    .replace(/\s+date$/iu, '');
  return SIN_DECIR.test(t) ? '' : t.toLowerCase();
};

/** "2:30 pm" → "14:30". Sin a. m. ni p. m., de la 1 a las 5 es por la tarde: nadie pone una cita a las 3 de la mañana. */
export function enReloj(t = '') {
  const [, h, min = '00', m] = /(\d{1,2})(?:[:.](\d{2}))?\s*([ap])?/i.exec(t) ?? [];
  if (!h) return '';
  const n = m
    ? (Number(h) % 12) + (/p/i.test(m) ? 12 : 0)
    : Number(h) < 6 && Number(h) > 0
      ? Number(h) + 12
      : Number(h) % 24;
  return `${String(n).padStart(2, '0')}:${min}`;
}

const MIRA = 200; // filas: con esas se sabe qué trae una columna, y en una tabla de miles no se nota la espera
/** Qué trae cada columna, mirándolas todas: de una celda sola no se sabe si "4" es la cuarta fila o son cuatro personas. */
export function deQueSon(titulos, todos, leer, k) {
  const cada = Math.ceil((todos.length - MIRA) / MIRA);
  const datos = todos.length <= 2 * MIRA ? todos : todos.filter((_, i) => i < MIRA || (i - MIRA) % cada === 0);
  return titulos.map((titulo, j) => {
    const celdas = datos
      .map((f) => String(f[j] ?? '').trim())
      .filter((t) => t && !SEMANA.some((d) => d.includes(plano(t))));
    const cifras = celdas.map((t) => leer(t, j));
    const casiTodas = (si) => celdas.length > 0 && celdas.filter(si).length * 5 >= celdas.length * 4;
    const seguidas =
      cifras.length > 2 &&
      cifras.slice(0, MIRA).every((c, i) => c && c.tipo !== 'fecha' && (!i || c.v === cifras[i - 1].v + 1)); // un día por fila no es un código
    if (j === k || !celdas.length) return { tipo: '' };
    if (
      NUMERO_DE_FILA.test(titulo.trim()) ||
      (esCodigo(titulo, cifras) && casiTodas((t) => /\d/.test(t))) || // "cuenta" puede ser la del banco o la de la luz
      casiTodas((t) => COMO_CODIGO.test(t) || t.includes('@'))
    )
      return { tipo: 'codigo' };
    if (seguidas) return { tipo: 'codigo', nombra: !SOLO_CUENTA.test(titulo.trim()), peso: 2.1 }; // 33, 34, 35 debajo de «función» o de «mesa» sí dicen cuál es
    if (DE_ESTADO.test(titulo) && !casiTodas((t) => leer(t, j))) return { tipo: 'estado', peso: 3 };
    if (casiTodas((t) => LA_HORA.test(t))) return { tipo: 'hora' };
    if (DE_HORARIO.test(titulo) && casiTodas((t) => LAS_HORAS.test(t))) return { tipo: 'texto', peso: 2.4 }; // «8-12» en «turno» no es el 8 de diciembre
    if (casiTodas((t) => leerFecha(t) || leer.fecha?.(t, j)))
      return DESDE_CUANDO.test(titulo) ? { tipo: '' } : { tipo: 'fecha', peso: 2.6 };
    const plata = DE_PLATA.test(titulo) || LO_QUE_DEBE.test(titulo) || cifras.some((c) => c?.tipo === 'dinero');
    if (casiTodas((t) => leer(t, j)))
      return {
        tipo: 'numero',
        plata,
        debe: LO_QUE_DEBE.test(titulo),
        peso: LO_QUE_DEBE.test(titulo) ? 0 : plata ? 2.8 : 2.2,
      };
    return { tipo: 'texto', peso: 2 - new Set(celdas).size / celdas.length }; // lo que se repite en muchas filas (el oficio, el lugar) dice menos
  });
}

/**
 * Prepara una tabla y devuelve decir(fila) → { texto, quien, clave, completo }: el renglón para ella, de quién es y las palabras con
 * que se compara con su lista, y todas las celdas con su título para Claude. `k`: la columna que dice el día. `deExcel`: sus números
 * vienen siempre con punto, los escriba como los escriba ella. `frase`: de una celda larga, la frase que se dice. decir(fila, nota):
 * esa celda va siempre.
 */
export function renglones(
  titulos,
  datos,
  leer,
  k,
  { nombre = '', deExcel = false, ahora = new Date(), frase = (t) => t } = {},
) {
  const son = deQueSon(titulos, datos, leer, k);
  const quienes = [...son.keys()]
    .filter((j) => son[j].tipo === 'texto')
    .sort((a, b) => DE_QUIEN.test(titulos[b]) - DE_QUIEN.test(titulos[a]) || a - b);
  const plata = (t, j) => {
    const c = leer(t, j);
    return !c || c.miles || c.signo || c.tipo === 'porcentaje' || Math.abs(c.v) < (son[j].plata ? 1000 : 10_000)
      ? t
      : conMiles(c.v, c.decimales, deExcel ? undefined : leer.decimal(j));
  };
  const que = queDia(titulos[k] ?? '');
  const rotulo = (j) => (SIN_TITULO.test(titulos[j]) ? '' : legible(titulos[j]));
  return (fila, nota) => {
    const celdas = fila
      .map((c, j) => ({ t: String(c ?? '').trim(), j }))
      .filter(({ t, j }) => t && j !== k && !SEMANA.some((d) => d.includes(plano(t))));
    const horas = celdas.filter(({ t }) => LA_HORA.test(t));
    const quien = quienes
      .map((j) => celdas.find((c) => c.j === j))
      .find((c) => c && c.t.length > 1 && !horas.includes(c));
    const cifras = celdas.filter(({ t, j }) => son[j]?.tipo === 'numero' && leer(t, j)?.v);
    const dice = ({ t, j }) => {
      const { tipo, plata: esPlata, debe } = son[j];
      if (SI_O_NO.test(t)) return `${rotulo(j)}: ${t}`;
      if (tipo === 'fecha') return `${rotulo(j)} ${sinIso(leer.fecha(t, j) || t, di('es', 'en'), ahora)}`.trim();
      if (horas.some((x) => x.j === j)) return `${rotulo(j)} ${t}`.trim();
      if (tipo === 'codigo') return `${rotulo(j)} ${t}`;
      if (tipo !== 'numero' || !leer(t, j))
        return t === nota ? enPalabraEntera(frase(t), 110) : enPalabraEntera(t.length > 70 ? frase(t) : t, 70);
      return esPlata && !debe && cifras.length === 1 ? plata(t, j) : `${rotulo(j)} ${plata(t, j)}`.trim();
    };
    // Entrada y salida son de cuándo a cuándo; "función 19:00, llamado 18:25" son dos horas distintas
    const deA =
      horas.length === 2 && (DE_SALIDA.test(titulos[horas[1].j]) || enReloj(horas[1].t) > enReloj(horas[0].t));
    const suelta = deA ? undefined : horas[1];
    const peso = (c) => (c.t === nota ? -1 : c === suelta ? 2.5 : son[c.j].peso);
    let van = celdas
      .filter(
        (c) =>
          c === suelta ||
          (c !== quien &&
            !horas.includes(c) &&
            (son[c.j]?.nombra || !['codigo', '', 'hora'].includes(son[c.j]?.tipo ?? '')) &&
            (c.t.length > 1 || son[c.j].tipo !== 'texto') &&
            (son[c.j].tipo !== 'numero' || leer(c.t, c.j)?.v !== 0)),
      )
      .sort((a, b) => peso(a) - peso(b) || a.j - b.j)
      .slice(0, CUANTAS);
    const inicio = deA ? di(`${horas[0].t} a ${horas[1].t}`, `${horas[0].t} to ${horas[1].t}`) : (horas[0]?.t ?? '');
    const armar = () =>
      [
        inicio,
        `${quien ? enPalabraEntera(quien.t, 70) : nombre}${que && ` (${que})`}`,
        ...[...van].sort((a, b) => a.j - b.j).map(dice),
      ]
        .filter(Boolean)
        .join(' · ');
    while (van.length > 1 && armar().length > CABEN) van = van.slice(0, -1);
    return {
      hora: horas[0]?.t,
      texto: armar(),
      quien: quien?.t ?? '',
      clave: [quien, ...van.filter((c) => son[c.j].tipo === 'texto')]
        .filter(Boolean)
        .map((c) => c.t)
        .join(' '),
      completo: corto(
        `${que && `[${que}] `}${celdas.map(({ t, j }) => (rotulo(j) ? `${rotulo(j)}: ${t}` : t)).join(' · ')}`,
        280,
      ),
    };
  };
}

const ANULADA =
  /(?:^|[([]\s*)(?:cancelad[oa]s?|anulad[oa]s?|cancell?ed|suspendid[oa]s?|void(?:ed)?)\s*(?:[)\],;:]|[\s.!]*$)/iu;
/** ¿Esa fila ya no va? Lo dice aunque no sea en la columna del estado: "cancelado", o "consultorio (cancelado)", escrito donde va el lugar. */
export const seAnulo = (fila) => fila.some((c) => ANULADA.test(String(c ?? '').trim()));
/** ¿Ya no debe nada? Solo cuenta en las tablas de pagos: quien llega mañana con todo pagado, llega igual. */
export const sinDeber = (titulos, fila, leer, k) =>
  /(?<!\p{L})(?:pag\p{L}*|venc\p{L}*|due|cobr\p{L}*|cuota|pay\p{L}*|paid)(?!\p{L})/iu.test(titulos[k]) &&
  titulos.some((t, j) => LO_QUE_DEBE.test(t) && leer(fila[j], j)?.v === 0);
