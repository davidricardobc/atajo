// Lo que hace que la red sea de ella y no de Atajo: su gente, sus documentos y sus archivos, y en cuáles sale cada quien.
//
// - Nadie tiene que llenar nada: la gente sale de sus carpetas de clientes, de sus contactos, de sus tablas, de a quién le escribe, de
//   sus pendientes («Pagarle la harina a don Gustavo») y de sus notas cortas («pechuga: don Hernán»).
// - Dos cosas se unen si una nombra a la otra. Así, con un clic en un cliente se ve todo lo suyo.
// - La página se puede proyectar: ni plata, ni celulares, ni correos, ni pacientes. Lo que tenga claves no se abre.

import fs from 'node:fs';
import path from 'node:path';
import { suyosAbiertos } from './a-mano.mjs';
import { leerBorradores } from './borradores.mjs';
import { plano } from './comun.mjs';
import { leerContactos, separar } from './contactos.mjs';
import { conTitulos, leerDoc } from './leer-doc.mjs';
import { rutaDe } from './lugares.mjs';
import { comoSeLlama, paraNombre } from './nombres.mjs';
import { esTotal, lector } from './numeros.mjs';
import { leerPersona } from './persona.mjs';
import { conReloj } from './reloj.mjs';
import { deQueSon } from './renglon.mjs';
import { leerListas } from './semana.mjs';
import { entregas } from './tablero.mjs';

const [GENTE, PAPELES, ARCHIVOS] = [14, 8, 8];
/** La columna que trae gente con la que ella trata. La de los pacientes, no: es un dato delicado y la red se muestra. */
const DE_GENTE =
  /(?<!\p{L})(?:clientes?|comprador(?:es|as?)?|alumn[oa]s?|estudiantes?|inquilin[oa]s?|arrendatari[oa]s?|hu[eé]sped(?:es)?|proveedor(?:es|as?)?|empresas?|customers?|clients?|buyers?|students?|tenants?|guests?|vendors?|suppliers?|company)(?!\p{L})/iu;
const CORTESIA = new Set(
  'don dona senor senora sr sra srta doctor doctora dr dra profe mr mrs ms miss el la los las the de del y e and en of for para'.split(
    ' ',
  ),
);
const PLATA =
  /(?:[$€£₡₲₱]\s?|(?<!\p{L})(?:US\$?|COP|MXN|S\/|USD|KSh|Gs\.?)\s?)\d[\d.,]*(?:\s?(?:mil|millones|k|COP|USD))?|\d[\d.,]*\s?(?:[€£₡₲₱]|(?:pesos|soles|euros?|d[oó]lares|dollars|pounds|bucks|COP|USD|EUR|MXN)(?!\p{L}))|(?<![\d.,/-])\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?(?![\d.,]*\d)(?:\s?(?:pesos|COP|USD|soles|euros?|d[oó]lares|dollars))?/giu;

export const palabrasDe = (t) =>
  plano(t)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((p) => p.length > 1 && !CORTESIA.has(p));
const CEDULA =
  /[,;(\s]*(?<!\p{L})(?:C\.?\s?C\.?|NIT|DNI|RUT|RUC|RFC|CURP|c[eé]dula)\s*(?::|n[°º.o]*|es)?\s*\d[\d.\s-]{5,}[\dkK](?!\d)/giu;
/** Sin plata, cédulas, celulares ni correos: lo que queda se puede ver desde el fondo de un salón. */
export const sinDatos = (t) =>
  String(t ?? '')
    .replace(CEDULA, ' ')
    .replace(PLATA, ' ')
    .replace(/\S+@\S+\.\S+/g, ' ')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, ' ')
    .replace(/[([]\s*[,;:·\s]*[)\]]/g, ' ')
    .replace(/\s+(?:de|por|en|a|of|for|at|to)\s*(?=[,.;:)]|$)/giu, '')
    .replace(/\s+([,.;:)])/g, '$1')
    .replace(/([,;:])(?:\s*[,;:])+/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/[\s,;:·-]+$/, '')
    .trim();

/** Lo de la salud de alguien no se proyecta, aunque Atajo lo tenga anotado. */
export const DE_SALUD =
  /(?<!\p{L})(?:enferm\p{L}*|al[eé]rgi\p{L}*|diagn[oó]stic\p{L}*|medicament\p{L}*|medicina\p{L}*|remedios?|pastillas?|pacientes?|embaraz\p{L}*|diabet\p{L}*|c[aá]ncer|mareos?|maread[oa]s?|presi[oó]n (?:alta|arterial|baja)|hospitaliz\p{L}*|discapacidad\p{L}*|terapias?|depresi[oó]n|sick\p{L}*|ill(?:ness)?|allerg\p{L}*|diagnos\p{L}*|medications?|meds|medicines?|pills?|patients?|pregnan\p{L}*|diabetes|cancer|dizz\p{L}*|blood pressure|disabilit\p{L}*|therapy|depress\p{L}*)(?!\p{L})/iu;

/** ¿Ese texto nombra a esa persona? Todas las palabras de su nombre, enteras. */
export const laNombra = (nombre, palabras) => {
  const l = palabrasDe(nombre);
  return l.length > 0 && l.every((p) => palabras.has(p));
};
/** Las que no dicen de quién se habla: «el taller», «la notaría». */
const DE_CUALQUIERA = new Set(
  'banco taller notaria ferreteria consultorio hotel inmobiliaria constructora seguros colegio escuela restaurante tienda grupo comunidad municipio edificio clinica hospital oficina empresa cliente proveedor papeleria panaderia farmacia parroquia universidad bank school clinic office store shop group company garage restaurant church parents team'.split(
    ' ',
  ),
);
/** Lo que se escribe de afán dice «Firmar con Torrubia» por «Elevaciones Torrubia, S.L.»: basta un nombre propio que nadie más de la lista lleve. */
export const deQuienHabla = (texto, gente) => {
  const todas = new Set(palabrasDe(texto)),
    propias = new Set(palabrasDe((String(texto).match(/(?<!\p{L})\p{Lu}[\p{L}\p{N}]+/gu) ?? []).join(' ')));
  return gente.filter(
    (g) =>
      laNombra(g, todas) ||
      palabrasDe(g).some(
        (p) =>
          p.length > 3 &&
          propias.has(p) &&
          !DE_CUALQUIERA.has(p) &&
          gente.filter((x) => palabrasDe(x).includes(p)).length === 1,
      ),
  );
};

/** Dónde sale alguien: { archivos, papeles, pendientes }. `dichos`: los textos de sus pendientes. */
export const dondeSale = ({ archivos, papeles }, dichos, nombre, gente) => ({
  archivos: archivos.filter((x) => laNombra(nombre, x.palabras)).map((x) => path.basename(x.ruta)),
  papeles: [...new Set(papeles.filter((x) => laNombra(nombre, x.palabras)).map((x) => x.nombre))],
  pendientes: dichos.filter((t) => deQuienHabla(t, gente).includes(nombre)).length,
});

// ---------- La que solo sale en un pendiente ----------
const PROPIO = String.raw`\p{Lu}[\p{L}'’-]+(?:\s+(?:(?:de|del|de la|y)\s+)?\p{Lu}[\p{L}'’-]+){0,3}`;
const TRATO = String.raw`(?:[Dd]on|[Dd]oña|[Ss]eñor(?:a|ita)?|[Ss]ra?\.|[Pp]rofe(?:sora?)?|[Dd]octora?|[Dd]ra?\.|[Ii]ng\.|[Aa]rq\.|[Ll]ic\.|[Tt][ií][oa]|Mrs?\.?|Ms\.?|Miss|Dr\.?|Aunt|Uncle)`;
const CON_TRATO = new RegExp(String.raw`(?<!\p{L})(${TRATO}\s+${PROPIO})`, 'gu');
/** A quien se llama o se le cobra es alguien. Lo que se manda puede ir a una ciudad: ahí se pide nombre y apellido. */
const HABLARLE =
  /(?<!\p{L})(?:llam|escrib|cobr|avis|confirm|respond|contest|pag|pregunt|recu?[eé]?rd|visit|reclam|aclar|habl|reun|cit|felicit|agradec|call|email|text|ask|tell|remind|pay|thank|invoice|meet|message|write|reply|chase|bill|visit|talk)\p{L}*/iu;
const MANDARLE = /(?<!\p{L})(?:mand|envi|entreg|llev|pas|send|deliver|ship)\p{L}*/iu;
const PARA_QUIEN = new RegExp(
  String.raw`(?<!\p{L})(?:a|con|to|with)\s+(?:la\s+|las\s+|los\s+|the\s+)?(${PROPIO})|(?<=^|\.\s)(?:Call|Email|Text|Ask|Tell|Remind|Pay|Thank|Invoice|Meet|Message|Visit)\s+(${PROPIO})`,
  'gu',
);
const NO_ES_ALGUIEN =
  /^(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|enero|febrero|marzo|abril|mayo|junio|julio|agosto|sep?tiembre|octubre|noviembre|diciembre|navidad|excel|word|whatsapp|gmail|google|instagram|facebook|canva|zoom|internet|iva|(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|june|july|august|september|october|november|december|christmas|easter|atajo|claude)$/iu;
const MES_CORTO = /^(?:jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|ene|abr|ago|dic)$/i; // «the Jan 7 truck»
/** «pechuga: don Hernán, Avícola El Roble» → [«don Hernán»]. */
const quienesConTrato = (t) => [...new Set([...t.matchAll(CON_TRATO)].map((m) => m[1]))];
/** «Cobrarle la mitad a doña Lucía» → [«doña Lucía»]; «Ask Gail to add the cases» → [«Gail»]. Ante la duda, nadie. */
export function deUnPendiente(texto) {
  const t = String(texto).replace(/\([^)]*\)/g, ' ');
  const conTrato = quienesConTrato(t);
  const resto = conTrato.reduce((r, x) => r.replace(x, ' '), t);
  const [habla, manda] = [HABLARLE.test(resto), MANDARLE.test(resto)];
  const otros =
    habla || manda
      ? [...resto.matchAll(PARA_QUIEN)]
          .filter((m) => !(MES_CORTO.test(m[1] ?? '') && /^\s*\d/.test(resto.slice(m.index + m[0].length))))
          .map((m) => m[1] ?? m[2])
          .filter((x) => (habla || /\s/.test(x)) && !x.split(/\s+/).every((p) => NO_ES_ALGUIEN.test(p)))
      : [];
  return [...conTrato, ...otros];
}

const carpetas = (raiz) => {
  try {
    return fs
      .readdirSync(rutaDe(raiz, 'clientes'), { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
  } catch {
    return [];
  }
};
const textoDe = (ruta) => {
  try {
    return /\.(?:docx?|xlsx?|csv|txt|md)$/i.test(ruta) ? conReloj(2000, () => leerDoc(ruta).texto) : '';
  } catch {
    return '';
  }
};

/** Los nombres de una tabla que tenga una columna de clientes, alumnos, proveedores… */
function deTablas(hojas = []) {
  return hojas
    .flatMap((h) => {
      try {
        const { titulos, cuerpo } = conTitulos(h.filas);
        if (!cuerpo?.length || cuerpo.length > 3000) return [];
        const datos = cuerpo.filter((f) => !esTotal(f, cuerpo));
        const son = deQueSon(titulos, datos, lector(cuerpo, titulos), -1);
        const j = titulos.findIndex((t, k) => DE_GENTE.test(t) && son[k].tipo === 'texto');
        return j < 0 ? [] : datos.map((f) => String(f[j] ?? '').trim());
      } catch {
        return [];
      }
    })
    .filter((t) => t.length > 2 && t.length < 45 && /\p{L}{2}/u.test(t) && !/[@\d]{4}/.test(t));
}

/**
 * { gente: [{ nombre, fuerza }], papeles: [{ nombre, para, cuando, ruta, palabras }], archivos: [{ nombre, ruta, palabras }] }. `palabras` es para
 * saber a quién nombra cada cosa: no sale en la página.
 */
export function leerSuMundo(raiz) {
  const suyos = suyosAbiertos(raiz).filter((x) => x.texto || x.hojas);
  const hechas = entregas(raiz);
  // Uno que se hizo dos veces es uno solo
  const papeles = hechas
    .filter(
      (x, i) =>
        hechas.findIndex((y) => plano(y.titulo) === plano(x.titulo) && plano(y.para ?? '') === plano(x.para ?? '')) ===
        i,
    )
    .slice(0, PAPELES)
    .map((x) => {
      const texto =
        [x, ...x.otros, ...hechas.filter((y) => y.titulo === x.titulo).flatMap((y) => [y, ...y.otros])]
          .map((y) => textoDe(y.ruta))
          .find(Boolean) ?? '';
      return { nombre: sinDatos(x.titulo), para: x.para ?? '', cuando: x.cuando, ruta: x.ruta, texto };
    });
  const todo = [...papeles.map((x) => `${x.para} ${x.texto}`), ...suyos.map((x) => x.texto ?? '')]
    .join('\n')
    .slice(0, 400_000);
  const archivos = suyos.slice(0, ARCHIVOS).map((x) => ({
    nombre: sinDatos(
      path
        .basename(x.ruta, path.extname(x.ruta))
        .replace(/^\d{4}-\d{2}-\d{2}-/, '')
        .replace(/[-_\s]+/g, ' ')
        .trim()
        .replace(/^\p{Ll}/u, (c) => c.toUpperCase()),
    ),
    ruta: x.ruta,
    texto: x.texto ?? '',
  }));

  const ella = palabrasDe(leerPersona(raiz).nombre);
  const cuantas = new Map();
  const suma = (nombre, fuerza) => {
    const visto = sinDatos(nombre)
      .replace(/\s*\([^)]*\)/g, '')
      .slice(0, 40)
      .trim();
    const l = palabrasDe(visto);
    const conTildes = plano(visto) === visto.toLowerCase() ? comoSeLlama(paraNombre(visto), todo) : visto;
    const limpio = plano(conTildes) === plano(visto) ? conTildes : visto;
    if (
      !l.length ||
      l.join('').length < 3 ||
      l.every((p) => DE_CUALQUIERA.has(p)) ||
      !/(?<!\p{L})\p{Lu}/u.test(visto) || // «el comprador» no es un nombre
      (ella.length && l.every((p) => ella.includes(p)))
    )
      return;
    // «Notaría Tercera» y «Notaria Tercera de Pereira» son la misma: se queda el nombre más corto
    const igual = [...cuantas.values()].find((x) => l.every((p) => x.l.includes(p)) || x.l.every((p) => l.includes(p)));
    if (!igual) cuantas.set(l.join(' '), { nombre: limpio.replace(/^\p{Ll}/u, (x) => x.toUpperCase()), l, fuerza });
    else {
      igual.fuerza += fuerza;
      if (
        plano(igual.nombre) === igual.nombre.toLowerCase() &&
        plano(limpio) !== limpio.toLowerCase() &&
        l.length === igual.l.length
      )
        igual.nombre = limpio;
    } // con tildes
  };
  for (const c of carpetas(raiz)) suma(comoSeLlama(c, todo), 6);
  for (const x of papeles) if (x.para) suma(x.para, 4);
  for (const x of leerBorradores(raiz))
    for (const n of x.para.split(/\s*[,;]\s*(?=\p{Lu})/u).slice(0, 3)) suma(separar(n).nombre, 3);
  const { cola, suyas, decide } = leerListas(raiz);
  for (const x of [...cola, ...suyas, ...decide]) for (const n of deUnPendiente(x.texto)) suma(n, 3);
  for (const x of leerContactos(raiz)) suma(x.nombre, 2);
  for (const x of suyos)
    for (const n of new Set([
      ...deTablas(x.hojas),
      ...(!x.chat && !x.papeles && !x.hojas && x.texto?.length < 4000 ? quienesConTrato(x.texto) : []),
    ]))
      suma(n, 1); // en sus notas cortas, «don Hernán» es su proveedor

  const conPalabras = ({ texto, ...x }) => ({
    ...x,
    palabras: new Set(palabrasDe(`${x.nombre} ${x.para ?? ''} ${texto}`)),
  });
  return {
    gente: [...cuantas.values()]
      .sort((a, b) => b.fuerza - a.fuerza)
      .slice(0, GENTE)
      .map(({ nombre, fuerza }) => ({ nombre, fuerza })),
    papeles: papeles.map(conPalabras),
    archivos: archivos.map(conPalabras),
  };
}
