// ¿Un mensaje que ya está escrito sigue siendo verdad? El lunes le escribió a la ferretería por los almuerzos; el miércoles pagaron y ella
// lo anotó en su tabla. El viernes ese mensaje no se le ofrece: con un clic quedaría mal con un cliente.
//
// - Los que cobran se comparan con las tablas de ella que cambiaron después. Lo que debe cada quien sale de la columna del saldo, de lo
//   que vale menos lo que abonó, o de lo que diga el estado.
// - Los demás, con lo que se anotó después: si de esa misma persona y ese mismo asunto quedó otra cifra, se le dice cuál.
// - Ante la duda, callado: el mensaje queda como estaba.

import path from 'node:path';
import { sinAparte, susArchivos } from './bandeja.mjs';
import { fechaHoy, horaAhora, leerTexto, plano } from './comun.mjs';
import { separar } from './contactos.mjs';
import { di } from './idiomas.mjs';
import { conTitulos, esTabla, leerHojas } from './leer-doc.mjs';
import { rutaDe } from './lugares.mjs';
import { esTotal, lector } from './numeros.mjs';
import { region } from './region.mjs';
import { corto, deQueSon } from './renglon.mjs';
import { aNumero } from './semana.mjs';

const COBRA =
  /(?<!\p{L})(?:(?<!(?<!\p{L})no (?:se )?(?:(?:l[aeo]s?|te) )?)cobr\p{L}+|deb(?:e|en|es|ías?|iendo)|saldos?|pagos? pendientes?|pendientes?[^.\n]{0,40}(?:pag\p{L}+|cancelar)|recordar\p{L}*[^.\n]{0,60}(?:pag\p{L}+|cuota|factura|cuenta|saldo)|me (?:pued\p{L}+|podr[ií]a\p{L}*)[^.\n]{0,20}(?:pagar|cancelar|abonar|consignar)|owe[ds]?|outstanding|overdue|past due|unpaid|balance|payments? (?:is |are )?due|remind\p{L}*[^.\n]{0,60}(?:payment|invoice|pay|balance))(?!\p{L})/iu;
const FALTA =
  /(?<!\p{L})(?:saldos?|deben?|falta|resta|restante|pendientes?|por cobrar|balance|owe[ds]?|outstanding|due)(?!\p{L})/iu;
const ENTRO =
  /(?<!\p{L})(?:abon\p{L}+|pag(?:o|os|ó|ad\p{L}+)|anticipos?|recibid\p{L}+|paid|deposits?|received|payments?)(?!\p{L})/iu;
const YA = /^(?:(?:ya )?pag(?:ad[oa]s?|[oó])|cancelad[oa]s?|al d[ií]a|paid(?: in full)?|settled)[\s.!]*$/iu;
const SI = /^(?:s[ií]|x|ok|listo|completo|yes|y|✓|✔|✅)$/iu;
const NO = /(?<!\p{L})(?:no|deb\p{L}+|pendiente|parcial|vencid\p{L}+|unpaid|owe[ds]?|due|overdue|partial)(?!\p{L})/iu;
const CORTESIA = new Set(
  'don dona senor senora sr sra srta doctor doctora dr dra profe mr mrs ms miss el la los las the de del y and'.split(
    ' ',
  ),
);

const nombres = (t) =>
  plano(t)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((p) => p.length > 1 && !CORTESIA.has(p));
const todasEn = (a, b) => a.length > 0 && a.every((p) => b.includes(p));

/** Lo que dice una tabla de cada quien: [{ quienes, vale, debe }], con `debe` null si no se sabe. */
function cuentasDe(ruta) {
  return leerHojas(ruta).flatMap((h) => {
    const { titulos, cuerpo } = conTitulos(h.filas);
    if (!cuerpo?.length || cuerpo.length > 5000) return [];
    const leer = lector(cuerpo, titulos);
    const datos = cuerpo.filter((f) => !esTotal(f, cuerpo));
    const son = deQueSon(titulos, datos, leer, -1);
    const [textos, estados, cifras] = ['texto', 'estado', 'numero'].map((tipo) =>
      [...son.keys()].filter((j) => son[j].tipo === tipo),
    );
    const debe = cifras.find((j) => FALTA.test(titulos[j]));
    const entro = cifras.filter((j) => ENTRO.test(titulos[j]) && !FALTA.test(titulos[j]));
    const vale = cifras.filter((j) => son[j].plata && j !== debe && !entro.includes(j)).at(-1); // cantidad, valor de uno, total: el último
    const [celda, cifra] = [
      (f, j) => String(f[j] ?? '').trim(),
      (f, j) => (j === undefined ? null : (leer(f[j], j)?.v ?? null)),
    ];
    const falta = (f) => {
      const dice = estados
        .map((j) => [celda(f, j), ENTRO.test(titulos[j]) || /cobr/i.test(titulos[j])])
        .filter(([t]) => t);
      if (dice.some(([t, dePago]) => YA.test(t) || (dePago && SI.test(t)))) return 0;
      if (cifra(f, debe) !== null) return cifra(f, debe);
      if (entro.length && cifra(f, vale) !== null)
        return cifra(f, vale) - entro.reduce((s, j) => s + (cifra(f, j) ?? 0), 0);
      return dice.some(([t]) => NO.test(t)) ? (cifra(f, vale) ?? Infinity) : null;
    };
    return datos
      .map((f) => ({
        quienes: textos.map((j) => nombres(celda(f, j))).filter((x) => x.length),
        vale: cifra(f, vale),
        debe: falta(f),
      }))
      .filter((x) => x.quienes.length && x.debe !== null);
  });
}

const leidas = new Map(); // el tablero pregunta a cada rato: la tabla que no ha cambiado no se vuelve a abrir
function cuentasGuardadas({ ruta, bytes, escrito }) {
  const sello = `${escrito}|${bytes}`;
  if (leidas.get(ruta)?.sello !== sello) {
    let l = [];
    try {
      l = cuentasDe(ruta);
    } catch {
      /* dañada o en otro formato */
    }
    leidas.set(ruta, { sello, l });
  }
  return leidas.get(ruta).l;
}

const montos = (t) =>
  [...t.matchAll(/\d{1,3}(?:[.,\s]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?/g)].map(([x]) =>
    aNumero(x.replace(/\s/g, '')),
  );
/** De un mensaje que cobra, lo que cambió desde que se escribió: { debe, de } (debe 0: ya pagó), o null si sigue igual o no se sabe. */
export function yaCambio(raiz, { para, texto, cuando }) {
  const quien = nombres(separar(para ?? '').nombre || para || '');
  if (!quien.length || !COBRA.test(texto)) return null;
  const dichos = montos(texto);
  const nombra = (x, v) => v !== null && dichos.some((m) => Math.abs(m - v) < 0.01);
  for (const x of sinAparte(raiz, susArchivos(raiz))
    .filter((a) => esTabla(a.ruta) && a.escrito > cuando && a.bytes < 2e6)
    .slice(0, 30)) {
    const suyas = cuentasGuardadas(x).filter((c) =>
      c.quienes.some((q) => todasEn(quien, q) || (q.length > 1 && todasEn(q, quien))),
    );
    if (!suyas.length) continue;
    const deben = suyas.filter((c) => c.debe > 0.5);
    const de = path.parse(x.ruta).name;
    if (
      !deben.length ||
      (suyas.some((c) => c.debe <= 0.5 && nombra(c, c.vale)) &&
        !deben.some((c) => nombra(c, c.vale) || nombra(c, c.debe)))
    )
      return { debe: 0, de };
    const abono = deben.find((c) => c.vale !== null && c.debe < c.vale && nombra(c, c.vale) && !nombra(c, c.debe));
    if (abono && deben.length === 1) return { debe: abono.debe, de };
  }
  return null;
}

const PLATA =
  /(?:[$€£]\s?|(?<!\p{L})(?:USD|COP|MXN|S\/)\s?)(\d[\d.,]*\d|\d)|(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+)(?![\d.,]*\d)/gu;
const plata = (t) => [...t.matchAll(PLATA)].map(([, a, b]) => aNumero(a ?? b)).filter((n) => n > 0);
const deQueHabla = (t) =>
  new Set(
    plano(t)
      .split(/[^\p{L}]+/u)
      .filter((p) => p.length > 4),
  );
const leer = (raiz, rel) => {
  try {
    return leerTexto(rutaDe(raiz, rel));
  } catch {
    return '';
  }
};

/** Lo que se anotó después de ese mensaje, de la misma persona y del mismo asunto, con otra cifra. '' si no hay. */
export function anotadoDespues(raiz, { para, asunto = '', texto, cuando }) {
  const quien = nombres(separar(para ?? '').nombre || para || '');
  const suyas = plata(`${asunto} ${texto}`);
  if (!quien.length || !suyas.length) return '';
  const [dia, hora] = [fechaHoy(new Date(cuando)), horaAhora(new Date(cuando))];
  const habla = deQueHabla(`${asunto} ${texto}`);
  const hechos = leer(raiz, 'bitacora/ahora.md')
    .split('\n')
    .flatMap((l) => {
      const [, d, h, t] = /^- (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) · (.+)$/.exec(l) ?? [];
      return d && `${d} ${h}` > `${dia} ${hora}` ? [t] : [];
    });
  const cola = leer(raiz, 'bitacora/pendientes.md')
    .split('\n')
    .flatMap((l) => {
      const [, t, d] = /^(?:\d+\.|-) (.+?) \((\d{4}-\d{2}-\d{2})\)\s*$/.exec(l) ?? [];
      return d && d > dia ? [t] : [];
    });
  return (
    [...cola, ...hechos].find((t) => {
      const [cifras, dice] = [plata(t), nombres(t)];
      return (
        cifras.length > 0 &&
        todasEn(quien, dice) &&
        !cifras.some((n) => suyas.some((m) => Math.abs(m - n) < 0.01)) &&
        [...deQueHabla(t)].some((p) => habla.has(p) && !quien.includes(p))
      );
    }) ?? ''
  );
}

/** Lo mismo, dicho para ella. '' si no hay nada que avisar. */
export function loQueCambio(raiz, borrador) {
  const x = yaCambio(raiz, borrador);
  const despues = x ? '' : corto(anotadoDespues(raiz, borrador), 110);
  if (despues) return di(`Quedó viejo: después se anotó «${despues}»`, `Out of date: you noted "${despues}" after it`);
  if (!x) return '';
  const cuanto = x.debe.toLocaleString(region(), { maximumFractionDigits: 2 });
  return x.debe
    ? di(`Ahora debe ${cuanto}, según «${x.de}».`, `Now owes ${cuanto}, per "${x.de}".`)
    : di(`Ya pagó, según «${x.de}».`, `Already paid, per "${x.de}".`);
}
