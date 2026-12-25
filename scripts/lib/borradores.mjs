// Lo que Atajo le escribe a la persona para mandarle a alguien (un correo, un mensaje) queda guardado solo.
// Sin esto, el correo de ayer no estaba en ninguna parte: al otro día no aparecía y se ofrecía a escribirlo otra vez.
//
// - Un texto para otra persona viene en la respuesta como cita (> …). Puede empezar con "Para: Luis" y "Asunto: …".
// - Lo guarda el hook de cierre (cierre.mjs): no gasta tokens ni le pregunta nada a nadie.
// - Quedan los últimos en mis-cosas/bitacora/borradores.md, un archivo que ella puede abrir, corregir y borrar.
// - "Ponlo más corto" reemplaza al de antes; lo mismo para otra persona es otro borrador.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { deAUno, escribirSiCambio, fechaHoy, horaAhora, leerTexto, plano } from './comun.mjs';
import { loQueCambio } from './cobros.mjs';
import { comoTexto, leerDocumento, soloTexto } from './documento.mjs';
import { di } from './idiomas.mjs';
import { lugar, orden, rutaDe } from './lugares.mjs';

const QUEDAN = 40;
const DIA = 86400000;
const MISMO_RATO = 3 * 3600_000; // en ese rato, uno parecido es una versión nueva del mismo
const CABEZA = {
  es: '# Lo que Atajo te escribió para mandar\n\nSe guarda solo, lo más nuevo primero. Quedan los últimos 40. Puedes borrar lo que quieras.\n',
  en: '# What Atajo wrote for you to send\n\nSaved automatically, newest first. The last 40 stay. Delete anything you like.\n',
};
const SOBRE = /^\s*(para|to|asunto|subject|de|from|cc)\s*:\s*(.*)$/i;
const QUE_ES = { para: 'para', to: 'para', asunto: 'asunto', subject: 'asunto' };
const archivo = (raiz) => rutaDe(raiz, 'bitacora/borradores.md');

// "¡Hola, doña Rosa!" ya dice para quién es, aunque no traiga sobre
const SALUDO_A =
  /^[¡\s*_]*(?:[Hh]ola|[Bb]uen[oa]s? (?:d[ií]as?|tardes?|noches?)|[Qq]uerid[oa]|[Ee]stimad[oa]|[Aa]preciad[oa]|[Ff]eliz \p{L}+|[Hh]i|[Hh]ello|[Dd]ear|[Hh]ey|[Hh]appy \p{L}+)[,\s]+((?:(?:don|doña|señora?|señorita|doctora?|profesora?|profe|ingenier[oa]|sra?\.?|dra?\.?|[Mm]rs?\.?|[Mm]s\.?|[Dd]r\.?)\s+)?\p{Lu}\p{Ll}+(?:\s+\p{Lu}\p{Ll}+)?)(?=[\s,.:!;]|$)/u;
const NO_ES_NOMBRE =
  /^(?:Buen[oa]s?|Gracias|Les?|Te|Me|Mi|Se|Soy|Somos|Un[oa]?|El|La|Los|Las|Es|Esta|Este|Qué|Cómo|Cuál|Ya|Espero|Quería|Good|Thanks?|Hope|Just|My|We|The|This|It|You|I)$/;
const aQuienSaluda = (texto) => {
  const [, a] = SALUDO_A.exec(texto) ?? [];
  return a && !NO_ES_NOMBRE.test(a.split(/\s+/)[0]) ? a : '';
};

/** Un renglón que solo es el sobre ("Para: Rosa", "Asunto: …"), con la carta después. La página lo muestra con ella, no dos veces. */
const renglones = (en) =>
  en
    .reduce(
      (r, x) => {
        if (x.salto) r.push([]);
        else r.at(-1).push(x);
        return r;
      },
      [[]],
    )
    .map(soloTexto);
export const esSobre = (b) =>
  b?.t === 'parrafo' && renglones(b.en).every((x) => QUE_ES[SOBRE.exec(x)?.[1].toLowerCase()] && x.trim().length < 160);

/** Un texto para otra persona: { para, asunto, bloques, texto }. Lo que va en el sobre no se copia con la carta. `previos`: lo que venía antes. */
export function recado(b, previos = []) {
  const sobre = { para: '', asunto: '' };
  const anotar = (linea) => {
    const m = SOBRE.exec(linea);
    if (m && QUE_ES[m[1].toLowerCase()]) sobre[QUE_ES[m[1].toLowerCase()]] = m[2].trim();
    return Boolean(m);
  };
  for (let k = previos.length - 1; esSobre(previos[k]); k -= 1) renglones(previos[k].en).forEach(anotar);
  if (b.t === 'codigo') {
    const lineas = b.texto.split('\n');
    while (lineas.length && (anotar(lineas[0]) || (!lineas[0].trim() && (sobre.para || sobre.asunto)))) lineas.shift();
    const texto = lineas.join('\n').trim();
    return { ...sobre, para: sobre.para || aQuienSaluda(texto), bloques: [{ ...b, texto }], texto };
  }
  const bloques = [...b.bloques];
  while (bloques[0]?.t === 'parrafo') {
    const { en } = bloques[0];
    const corte = en.findIndex((x) => x.salto);
    if (!anotar(soloTexto(corte < 0 ? en : en.slice(0, corte)))) break;
    if (corte < 0) bloques.shift();
    else bloques[0] = { ...bloques[0], en: en.slice(corte + 1) };
  }
  const texto = comoTexto(bloques, { deWhatsapp: !sobre.asunto });
  return { ...sobre, para: sobre.para || aQuienSaluda(texto), bloques, texto };
}

const palabras = (t) => t.split(/\s+/).filter(Boolean).length;
const SALUDA =
  /^[¡\s]*(?:hola|buen[oa]s|querid[oa]s?|estimad[oa]s?|apreciad[oa]s?|se[ñn]or(?:a|es)?|do(?:n|[ñn]a)|hi|hello|dear|hey|good (?:morning|afternoon|evening))(?!\p{L})/iu;

/** El saludo con que empieza, hasta su signo: «¡Hola, buenos días! », «Hi, ». */
const SALUDO =
  /^[¡\s]*(?:(?:hola|buen[oa]s? (?:d[ií]as?|tardes?|noches?)|buenas|hi|hello|hey|good (?:morning|afternoon|evening))(?:\s+(?:a tod[oa]s|there|all|everyone))?(?!\p{L})[\s,.!¡:]*)+/iu;

/** Los que vienen en una respuesta. En un cuadro de código, solo si de verdad le habla a alguien. */
export function recadosDe(respuesta) {
  const { bloques } = leerDocumento(String(respuesta ?? ''));
  return bloques.flatMap((b, k) => {
    if (b.t !== 'cita' && b.t !== 'codigo') return [];
    const r = recado(b, bloques.slice(0, k));
    if (palabras(r.texto) < 6 || (b.t === 'codigo' && !r.para && !r.asunto && !SALUDA.test(r.texto))) return [];
    return [{ para: r.para, asunto: r.asunto, texto: r.texto }];
  });
}

const deCuales = (t) =>
  new Set(
    plano(t)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((p) => p.length > 2),
  );
/** Cuánto de uno está en el otro, de 0 a 1. */
export function parecido(a, b) {
  const [x, y] = [deCuales(a), deCuales(b)];
  const chico = Math.min(x.size, y.size);
  return chico ? [...x].filter((p) => y.has(p)).length / chico : 0;
}

/** Los guardados, lo más nuevo primero: { id, cuando, para, asunto, texto }. */
export function leerBorradores(raiz) {
  let todo = '';
  try {
    todo = leerTexto(archivo(raiz)).replaceAll('\r\n', '\n');
  } catch {
    return [];
  }
  return todo
    .split(/^(?=## \d{4}-\d{2}-\d{2} \d{2}:\d{2}[ \t]*$)/m)
    .slice(1)
    .map((pedazo) => {
      const [, a, m, d, hh, mm] = /^## (\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(pedazo).map(Number);
      const lineas = pedazo.split('\n').slice(1);
      const sobre = { para: '', asunto: '' };
      while (lineas.length && !lineas[0].trim()) lineas.shift();
      for (let x; (x = SOBRE.exec(lineas[0] ?? '')) && QUE_ES[x[1].toLowerCase()];) {
        sobre[QUE_ES[x[1].toLowerCase()]] = x[2].trim();
        lineas.shift();
      }
      const texto = lineas.join('\n').trim();
      return {
        id: crypto.createHash('sha1').update(`${sobre.para}|${texto}`).digest('hex').slice(0, 12),
        cuando: new Date(a, m - 1, d, hh, mm).getTime(),
        ...sobre,
        texto,
      };
    })
    .filter((x) => x.texto);
}

const enIngles = (raiz) => orden(raiz) === 'en';
function escribir(raiz, lista) {
  const [para, asunto] = enIngles(raiz) ? ['To', 'Subject'] : ['Para', 'Asunto'];
  const uno = (x) => {
    const f = new Date(x.cuando);
    return [
      `## ${fechaHoy(f)} ${horaAhora(f)}`,
      [x.para && `${para}: ${x.para}`, x.asunto && `${asunto}: ${x.asunto}`].filter(Boolean).join('\n'),
      x.texto,
    ]
      .filter(Boolean)
      .join('\n\n');
  };
  fs.mkdirSync(path.dirname(archivo(raiz)), { recursive: true });
  escribirSiCambio(
    archivo(raiz),
    `${CABEZA[enIngles(raiz) ? 'en' : 'es']}\n${lista.slice(0, QUEDAN).map(uno).join('\n\n')}\n`,
  );
}

/** Guarda lo que venga en la respuesta. `aprobados`: los que ya tiene en sus mensajes no se repiten aquí. */
export function guardarBorradores(raiz, respuesta, { ahora = new Date(), aprobados = [] } = {}) {
  const nuevos = recadosDe(respuesta).filter((r) => !aprobados.some((t) => parecido(t, r.texto) > 0.9));
  if (!nuevos.length) return 0;
  return deAUno(raiz, () => {
    const antes = leerBorradores(raiz);
    const quedan = antes.filter(
      (x) =>
        !nuevos.some(
          (r) =>
            plano(r.para) === plano(x.para) &&
            (r.texto === x.texto || (ahora - x.cuando < MISMO_RATO && parecido(x.texto, r.texto) >= 0.6)),
        ),
    );
    escribir(raiz, [...nuevos.map((r) => ({ ...r, cuando: ahora.getTime() })), ...quedan]);
    return nuevos.length;
  });
}

const SE_PRESENTA = /^(?:this is|it's|soy|somos|habla|les? habla|les? escribe|le escribo|my name)(?!\p{L})/iu;
/** Uno que no dice para quién es se reconoce por lo que dice, no por el saludo: «We don't give out information about anyone». */
export function alGrano(texto, tope = 60) {
  const frases = texto
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?…])\s+/)
    .map((f) => f.replace(SALUDO, ''));
  const dice = (frases.find((f) => f.split(' ').length > 2 && !SE_PRESENTA.test(f)) ?? frases[0])
    .replace(/[.\s]+$/, '')
    .replace(/^\p{Ll}/u, (x) => x.toUpperCase());
  return dice.length > tope ? `${dice.slice(0, dice.lastIndexOf(' ', tope)).replace(/[,;:.]$/, '')}…` : dice;
}

/** Cómo se llama uno, para reconocerlo en una línea. */
export const nombreDe = (x, tope = 48) => {
  const dice = x.asunto || x.texto.replace(/\s+/g, ' ');
  const corto = dice.length > tope ? `${dice.slice(0, dice.lastIndexOf(' ', tope)).replace(/[,;:.]$/, '')}…` : dice;
  return x.para ? `${x.para}: ${corto}` : corto;
};

/** Para el inicio de la conversación: que sepa que ya lo escribió y dónde está. */
export function loUltimoEscrito(raiz, ahora = new Date()) {
  const hoy = new Date(ahora).setHours(0, 0, 0, 0);
  const l = leerBorradores(raiz)
    .filter((x) => ahora - x.cuando < 6 * DIA)
    .slice(0, 4);
  const cuando = (x) =>
    [di('hoy', 'today'), di('ayer', 'yesterday')][Math.round((hoy - new Date(x.cuando).setHours(0, 0, 0, 0)) / DIA)] ??
    fechaHoy(new Date(x.cuando));
  const cuales = l
    .map((x) => {
      const ojo = loQueCambio(raiz, x);
      return `«${nombreDe(x)}» (${cuando(x)}${ojo ? `. ${di('OJO', 'HEADS UP')}: ${ojo.replace(/\.$/, '')}` : ''})`;
    })
    .join(', ');
  const donde = `\`${lugar(raiz, 'bitacora/borradores.md')}\``;
  return l.length
    ? di(
        `Textos que le escribiste hace poco, completos en ${donde}: ${cuales}. Si vuelve sobre uno, léelo ahí y muéstraselo: no lo escribas otra vez ni se lo pidas.`,
        `Things you wrote for them lately, in full in ${donde}: ${cuales}. If they come back to one, read it there and show it: don't write it again or ask them for it.`,
      )
    : '';
}
