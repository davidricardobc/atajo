// La plata que entró y se devolvió: la transferencia rechazada, el cheque sin fondos, la compra reversada.
//
// En un extracto son dos renglones, a veces lejos uno del otro. Quien busca «los pagos de Ewan» ve el que entró, no ve el que lo
// devolvió, y da por pagado lo que no quedó. Aquí se junta cada devolución con lo que devuelve.
//
// - Mismo valor en sentido contrario, después, y con el nombre de los dos. Sin nombre, solo si no hay otro con quien confundirlo.
// - Ante la duda, callado.

import { plano } from './comun.mjs';
import { sinIso } from './fechas.mjs';
import { di } from './idiomas.mjs';
import { esTotal, lector } from './numeros.mjs';
import { corto, deQueSon } from './renglon.mjs';

const VOLVIO =
  /(?<!\p{L})(?:devuelt[oa]s?|devoluci[oó]n(?:es)?|rechazad[oa]s?|rechazos?|revers(?:o|a|os|as|i[oó]n(?:es)?|ad[oa]s?)|revertid[oa]s?|retornad[oa]s?|sin fondos|fondos insuficientes|contracargos?|returned|return(?:s| item| chq| cheque| check)?|revers(?:al|als|ed)|refund(?:ed|s)?|bounced|nsf|insufficient funds|unpaid|rejected|chargebacks?)(?!\p{L})/iu;
/** «REVERTIDO» solo, en su casilla, es el estado de ese mismo pago; «Devolución» o «RETURNED ITEM E KENNEDY» es otro renglón, que devuelve uno. */
const ES_SU_ESTADO =
  /^(?:devuelt|rechazad|reversad|revertid|retornad)[oa]s?$|^(?:returned|reversed|refunded|bounced|rejected|unpaid)$/i;
// Lo que dice cualquier renglón de un extracto y no de quién es
const DE_TODOS = new Set(
  'transferencia transferencias transf transfer transfers etransfer tef pago pagos payment payments deposito depositos deposit deposits item items envio recibido recibida recibo received sent from para por con del desde hacia the and compra compras purchase cheque cheques chq check checks tarjeta card debito debit credito credit abono cargo cuenta account cta ref referencia reference banco bank interac nequi daviplata bancolombia pse ach wire zelle venmo paypal online web internet movil mobile app pos qr llave bre breb fecha valor concepto fee comision cuota cuotas 1ra 2da 3ra 4ta 1era primera segunda tercera fondos insuficientes insufficient funds inexistente motivo reason'.split(
    ' ',
  ),
);
const LADO = [
  /^(?:c|cr|cre|cr[eé]dito|credit|abono|entrada|ingreso|in|haber)$/i,
  /^(?:d|db|de|deb|d[eé]bito|debit|cargo|salida|egreso|out|debe)$/i,
];
const DIAS = 90; // una compra se devuelve en semanas; una transferencia, en días
const POCOS = 15;
const DIA = 864e5;

/** [{ fila, vuelta, k, v }]: `vuelta` devolvió los `v` de `fila`, que están en la columna `k`. `cuerpo`: las filas sin los títulos. */
export function devueltos({ titulos, cuerpo }, leer = lector(cuerpo, titulos)) {
  const dice = (f) => f.filter((c) => /\p{L}{3}/u.test(String(c ?? ''))).join(' ');
  const vueltas = [...cuerpo.keys()].filter(
    (i) =>
      VOLVIO.test(dice(cuerpo[i])) &&
      !cuerpo[i].some((c) => ES_SU_ESTADO.test(String(c ?? '').trim())) &&
      !esTotal(cuerpo[i], cuerpo),
  );
  if (!vueltas.length || vueltas.length > 300 || vueltas.length * 2 > cuerpo.length) return []; // una lista de devoluciones no es un extracto
  const son = deQueSon(titulos, cuerpo, leer, -1);
  const cifras = titulos.flatMap((_, k) => (son[k].tipo === 'numero' ? [k] : []));
  const kFecha = titulos.findIndex((_, k) => son[k].tipo === 'fecha');
  const dia = (f) => {
    const x = kFecha < 0 ? '' : leer.fecha(String(f[kFecha] ?? ''), kFecha);
    return x ? Date.parse(`${x}T00:00Z`) / DIA : null;
  };
  const v = (f, k) => leer(f[k], k)?.v || 0;
  const kLado = titulos.findIndex(
    (_, k) =>
      son[k].tipo === 'texto' &&
      cuerpo.every((f) => !String(f[k] ?? '').trim() || LADO.some((r) => r.test(String(f[k]).trim()))),
  );
  const palabras = (f) =>
    new Set(
      plano(dice(f))
        .split(/[^\p{L}\d]+/u)
        .filter((p) => p.length > 2 && !DE_TODOS.has(p) && !VOLVIO.test(p) && (!/^\d+$/.test(p) || p.length > 3)),
    );
  const deCuanto = new Map(); // cada valor, en qué filas está: buscar fila por fila sería muy lento en un extracto de años
  for (const [i, f] of cuerpo.entries())
    for (const k of cifras) {
      const x = Math.abs(v(f, k));
      if (!x) continue;
      if (!deCuanto.has(x)) deCuanto.set(x, []);
      deCuanto.get(x).push({ i, k });
    }
  const usadas = new Set(vueltas);
  const salen = [];
  for (const r of vueltas) {
    const [suya, cuando, nombres] = [cuerpo[r], dia(cuerpo[r]), palabras(cuerpo[r])];
    const hay = cifras.flatMap((j) =>
      (deCuanto.get(Math.abs(v(suya, j))) ?? []).flatMap(({ i, k }) => {
        const f = cuerpo[i];
        if (usadas.has(i) || i === r) return [];
        const [a, b] = [v(f, k), v(suya, j)];
        const alReves =
          k === j
            ? a === -b ||
              (kLado >= 0 &&
                a === b &&
                LADO.findIndex((x) => x.test(String(f[kLado]).trim())) !==
                  LADO.findIndex((x) => x.test(String(suya[kLado]).trim())))
            : a === b && !v(suya, k) && !v(f, j);
        const sinSaber = k === j && a === b && kLado < 0 && cifras.length < 3 && cuerpo.every((x) => v(x, k) >= 0); // una sola columna, sin signo: el sentido lo dice el texto
        if (!alReves && !sinSaber) return [];
        const cuanto = cuando === null || dia(f) === null ? null : cuando - dia(f);
        if (cuanto !== null && (cuanto < 0 || cuanto > DIAS)) return [];
        const suyas = palabras(f);
        const [comunes, numeros] = [
          [...suyas].filter((p) => nombres.has(p)),
          [suyas, nombres].map((x) => [...x].filter((p) => /^\d+$/.test(p))),
        ];
        if (numeros.every((x) => x.length) && !comunes.some((p) => /^\d+$/.test(p))) return []; // el cheque 0123 no es el 0124
        const esEse = comunes.length > 1 || (comunes.length === 1 && Math.min(suyas.size, nombres.size) === 1); // Ana Ruiz no es Ana Pérez
        return esEse || (!sinSaber && !nombres.size && cuanto !== null && cuanto <= POCOS)
          ? [{ i, k, v: a, comunes: esEse ? comunes.length : 0, lejos: cuanto ?? Math.abs(i - r) }]
          : [];
      }),
    );
    const conNombre = hay.filter((x) => x.comunes);
    const van = conNombre.length
      ? conNombre.sort((a, b) => b.comunes - a.comunes || a.lejos - b.lejos)
      : hay.length === 1
        ? hay
        : [];
    if (!van.length) continue;
    usadas.add(van[0].i);
    salen.push({ fila: cuerpo[van[0].i], vuelta: suya, k: van[0].k, v: van[0].v });
  }
  return salen;
}

/** Un par, dicho: «E-TRANSFER FROM E KENNEDY», 500.00 del 16 de febrero de 2026: se devolvió el 18 («RETURNED ITEM E KENNEDY»). */
export function comoVolvio({ fila, vuelta, k }, { titulos, cuerpo }, leer, ahora = new Date()) {
  const son = deQueSon(titulos, cuerpo, leer, -1);
  const kFecha = titulos.findIndex((_, j) => son[j].tipo === 'fecha');
  const el = (f) => {
    const x = kFecha < 0 ? '' : leer.fecha(String(f[kFecha] ?? ''), kFecha);
    return x && sinIso(x, di('es', 'en'), ahora);
  };
  const que = (f) =>
    corto(f.filter((c, j) => son[j].tipo !== 'fecha' && /\p{L}{3}/u.test(String(c ?? ''))).join(', '), 60);
  const [a, b] = [el(fila), el(vuelta)];
  return di(
    `«${que(fila)}», ${String(fila[k]).trim()}${a && ` del ${a}`}: se devolvió${b && ` el ${b}`} («${que(vuelta)}»)`,
    `"${que(fila)}", ${String(fila[k]).trim()}${a && ` on ${a}`}: it was returned${b && ` on ${b}`} ("${que(vuelta)}")`,
  );
}
