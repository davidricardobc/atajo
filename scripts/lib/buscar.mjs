// Buscar algo en todo lo de la persona: los nombres y lo que dicen sus archivos, también dentro de Word, Excel y chats.
//
// Con la búsqueda de siempre, Claude miraba sus notas y decía "no lo tengo" con el dato en un Excel de la bandeja. Aquí un comando
// mira todo de una vez, sin mirar tildes ni mayúsculas, y si nada dice eso, muestra lo que se le parece ("Patek", "Patel").

import fs from 'node:fs';
import path from 'node:path';
import { DE_OFICINA, DE_TEXTO, rutasSueltas, sinAparte, susArchivos } from './bandeja.mjs';
import { enUnaLinea, fechaHoy, KIT, leerTexto, listarArchivos, plano, rutaRelativa } from './comun.mjs';
import { DE_FOTO } from './foto.mjs';
import { cuandoFue, esHablado, leerHablado } from './hablado.mjs';
import { di } from './idiomas.mjs';
import {
  conTitulos,
  dePagina,
  descifrar,
  esChat,
  esTabla,
  hojaComoTexto,
  leerDoc,
  leerHojas,
  LEIBLES,
} from './leer-doc.mjs';
import { esIndice, porDentro, rutaDe } from './lugares.mjs';
import { conReloj } from './reloj.mjs';
import { nombreDeClaves, nombreEsSecreto, pareceClave } from './secretos.mjs';
import { DE_VIDEO, DE_VOZ } from './sonido.mjs';

const CARPETAS = [
  'bandeja',
  'clientes',
  'proyectos',
  'conocimiento',
  'estudio',
  'mensajes',
  'perfil',
  'bitacora',
  'decisiones',
  'entrevistas',
  'entregas',
  'archivo',
];
const PESO = 3_000_000; // bytes: uno más grande no se abre
const CUANTOS = 400; // archivos, los más nuevos
const POR_ARCHIVO = 4; // renglones
const EN_TOTAL = 40;
const LARGO = 220;
const DE_CHARLA = [140, 420]; // de lo que hablaron: la pregunta y la respuesta van juntas

/** Lo que una nota trae de fábrica no lo dijo la persona: ni se busca ni se le muestra. */
const fabricas = new Map();
export function deFabrica(rel) {
  if (!fabricas.has(rel)) {
    fabricas.set(
      rel,
      new Set(
        [
          ['plantillas', 'datos'],
          ['idiomas', 'en', 'datos'],
        ].flatMap((de) => {
          try {
            return leerTexto(path.join(KIT, ...de, ...rel.split('/')))
              .split(/\r?\n/)
              .map((l) => l.trim())
              .filter(Boolean);
          } catch {
            return [];
          }
        }),
      ),
    );
  }
  return fabricas.get(rel);
}

/** Los renglones de un archivo, como los leería una persona: [{ donde, texto }]. De una tabla, con el nombre de cada columna. */
function renglones(ruta, ext, sobra = new Set()) {
  if (esTabla(ruta)) {
    return leerHojas(ruta).flatMap((h, _, todas) => {
      const { titulos = [], desde = 0 } = conTitulos(h.filas) ?? {};
      const hoja = todas.length > 1 && h.nombre ? `${h.nombre}, ` : '';
      return h.filas
        .slice(desde)
        .map((f, i) => ({
          donde: `${hoja}${di('fila', 'row')} ${h.renglones?.[i + desde] ?? i + desde + 1}`,
          texto: f
            .map((c, k) => (String(c ?? '').trim() ? `${titulos[k] ? `${titulos[k]}: ` : ''}${String(c).trim()}` : ''))
            .filter(Boolean)
            .join(' · '),
        }))
        .filter((x) => x.texto);
    });
  }
  const texto =
    DE_OFICINA.includes(ext) || (LEIBLES.includes(ext) && !DE_TEXTO.includes(ext) && ext !== '.md')
      ? leerDoc(ruta).texto
      : descifrar(fs.readFileSync(ruta));
  let pagina = 1;
  return texto
    .split(/\r?\n/)
    .map((l, i) => {
      if (ext !== '.pdf') return { donde: `${di('renglón', 'line')} ${i + 1}`, texto: enUnaLinea(l) };
      if (l === dePagina(pagina + 1)) {
        pagina++;
        return { texto: '' };
      }
      return { donde: `${di('pág.', 'page')} ${pagina}`, texto: enUnaLinea(l) };
    })
    .filter((x) => x.texto && !sobra.has(x.texto));
}

/** "67,564.80" y "67564.80" son la misma cifra. */
const sinMiles = (t) => t.replace(/(?<=\d)[.,](?=\d{3}(?!\d))/g, '');
const enPalabras = (t) =>
  sinMiles(plano(t))
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
/** Un celular se escribe junto o por partes: se busca junto, y en cada renglón vale de las dos formas. */
const POR_PARTES = /(?<!\d)\d{2,4}(?:[ -]\d{2,4}){2,3}(?!\d)/g;
const juntos = (t) => (t.match(POR_PARTES) ?? []).map((x) => x.replace(/\D/g, ''));
const VACIAS = new Set(
  'a al con cuando cual cuanto de del donde el en es esta la las lo los me mi mis para por que se su sus tengo un una y the of my to for is in on at what when where who how much and an do i'.split(
    ' ',
  ),
);
/** Una letra cambiada, puesta de más o de menos: "patek" y "patel". Solo en palabras de cuatro letras o más. */
export function casi(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1 || /\d/.test(a + b)) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return (
    x.slice(1) === y.slice(1) ||
    x === y.slice(1) ||
    x.slice(1) === y ||
    (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
  );
}

/** Lo que Atajo anotó va después de lo que ella tiene: si no dicen lo mismo, vale lo de ella. */
const ES_NOTA = /^(?:bitacora|decisiones|entrevistas|archivo)\//;

const POR_NOMBRE = [...DE_FOTO, ...DE_VOZ, ...DE_VIDEO]; // no se abren: se buscan por cómo se llaman
const SE_BUSCA = [...new Set([...DE_TEXTO, ...DE_OFICINA, ...LEIBLES, '.md', ...POR_NOMBRE])];
const NO_CUENTAN = /^(?:\.|~\$)|^(?:leeme|readme)\.(?:txt|md)$/i;
/** Todo lo suyo donde se puede buscar, lo más nuevo primero: [{ ruta, rel, bytes, cuando, dia }]. Los que guardan claves no salen. */
export function losArchivos(raiz) {
  const todos = [
    ...CARPETAS.flatMap((c) => listarArchivos(rutaDe(raiz, c), { extensiones: SE_BUSCA })),
    ...rutasSueltas(raiz, SE_BUSCA),
  ]
    .map((ruta) => ({ ruta, rel: rutaRelativa(raiz, ruta) }))
    .filter(({ ruta, rel }) => !NO_CUENTAN.test(path.basename(ruta)) && !nombreEsSecreto(ruta) && !esIndice(rel))
    .map((x) => {
      const s = fs.statSync(x.ruta);
      return {
        ...x,
        bytes: s.size,
        cuando: Math.max(s.mtimeMs, s.birthtimeMs || 0),
        escrito: s.mtimeMs,
        dia: fechaHoy(s.mtime),
      };
    })
    .sort((a, b) => b.escrito - a.escrito);
  // Quinientas fotos del celular no le quitan el lugar a los documentos
  const van = [true, false].flatMap((foto) =>
    todos.filter((x) => POR_NOMBRE.includes(path.extname(x.ruta).toLowerCase()) === foto).slice(0, CUANTOS),
  );
  return van.sort((a, b) => b.escrito - a.escrito);
}

/** Lo que dice cada archivo. La página busca con cada letra: el que no ha cambiado no se vuelve a abrir. */
const yaLeidos = new Map();
function leido({ ruta, rel, bytes, escrito }) {
  const sello = `${escrito}|${bytes}`;
  const ya = yaLeidos.get(ruta);
  if (ya?.sello === sello) return ya;
  const ext = path.extname(ruta).toLowerCase();
  const cerrado = nombreDeClaves(ruta); // «claves del banco.txt»: cuenta que está, y no se abre
  let l = [];
  try {
    if (esHablado(porDentro(rel)))
      l = leerHablado(ruta)
        .reverse()
        .map((x) => ({ donde: cuandoFue(x), texto: `${x.dijo} ${x.contesto}`, charla: [x.dijo, x.contesto] })); // lo último, primero
    else if (!cerrado && bytes <= PESO && LEIBLES.includes(ext))
      l = conReloj(4000, () => renglones(ruta, ext, deFabrica(rel)));
  } catch {
    /* dañado o con clave: queda su nombre */
  }
  // El nombre cuenta con el de su carpeta: clientes/hotel/cotizacion.csv es «cotización hotel»
  const nuevo = {
    sello,
    cerrado,
    l: l.map((x) => ({ ...x, tiene: [...enPalabras(x.texto), ...juntos(x.texto)] })),
    suNombre: enPalabras(porDentro(rel).split('/').slice(1).join(' ').slice(0, -ext.length)),
  };
  if (yaLeidos.size > CUANTOS * 3) yaLeidos.clear();
  if (bytes < 400_000) yaLeidos.set(ruta, nuevo);
  return nuevo;
}

/**
 * { hallados: [{ rel, dia, cuando, nombre, en: [{ donde, texto, marcas }], cuantos, puntos }], parecido, aMedias, mirados, otros }.
 * Primero lo que mejor coincide. `parecido`: nada decía eso tal cual. `otros`: nombres casi iguales a uno de los que pidió, que son
 * otra persona. `cerrados`: los que guardan claves, que no se abrieron. `marcas`: las palabras del renglón que coincidieron. Con
 * `escribiendo`, la última palabra puede ir a medias.
 */
export function buscarEnTodo(raiz, dicho, { escribiendo = false } = {}) {
  const pide = [...new Set(enPalabras(String(dicho).replace(POR_PARTES, (x) => x.replace(/\D/g, ''))))].filter(
    (p, _, l) => !VACIAS.has(p) || l.length === 1,
  );
  if (!pide.length) return { hallados: [], parecido: false, mirados: 0 };
  const vaPor = escribiendo && /[\p{L}\p{N}]$/u.test(dicho) ? pide.at(-1) : '';
  const todos = losArchivos(raiz);
  const leidos = (escribiendo ? todos : sinAparte(raiz, todos)).map((x) => ({
    rel: x.rel,
    dia: x.dia,
    cuando: x.cuando,
    ...leido(x),
  }));
  const mirar = (vale) =>
    leidos
      .map((f) => {
        const cuantas = (tiene) => pide.filter((p) => tiene.some((x) => vale(p, x))).length;
        const [delNombre, en] = [
          cuantas(f.suNombre),
          f.l.map((x) => ({ ...x, n: cuantas(x.tiene) })).filter((x) => x.n),
        ];
        // Un renglón con todo lo que pidió vale más que un archivo donde sale todo, pero en renglones distintos
        const mejor = Math.max(0, ...en.map((x) => x.n));
        const alguna = new Set([
          ...pide.filter((p) => f.suNombre.some((x) => vale(p, x))),
          ...pide.filter((p) => en.some((x) => x.tiene.some((y) => vale(p, y)))),
        ]).size;
        return {
          rel: f.rel,
          dia: f.dia,
          cuando: f.cuando,
          nombre: delNombre === pide.length,
          puntos: Math.max(mejor, delNombre) * 10 + alguna,
          alguna,
          mejor,
          cuantos: en.filter((x) => x.n === mejor).length,
          en: en
            .filter((x) => x.n === mejor)
            .slice(0, POR_ARCHIVO)
            .map(({ donde, texto, charla, tiene }) => {
              const marcas = [...new Set(tiene.filter((x) => pide.some((p) => vale(p, x))))];
              return pareceClave(texto)
                ? {
                    donde,
                    texto: di(
                      '(aquí hay una clave o una tarjeta: no se muestra)',
                      '(there is a password or a card number here: not shown)',
                    ),
                    marcas: [],
                  }
                : {
                    donde,
                    texto: charla
                      ? `«${recortar(charla[0], marcas, DE_CHARLA[0])}» → ${recortar(charla[1], marcas, DE_CHARLA[1])}`
                      : recortar(texto, marcas),
                    marcas,
                  };
            }),
        };
      })
      .filter((f) => f.puntos && f.alguna >= Math.ceil(pide.length / 2))
      .sort(
        (a, b) =>
          b.puntos - a.puntos || b.nombre - a.nombre || ES_NOTA.test(porDentro(a.rel)) - ES_NOTA.test(porDentro(b.rel)),
      );
  const enteras = mirar(
    (p, x) =>
      x === p ||
      ((p.length > 3 || (p === vaPor && p.length > 1)) && x.startsWith(p)) ||
      (p.length > 4 && x.length > 4 && p.startsWith(x) && p.length - x.length < 3),
  ); // tortas, torta; factura, facturas
  const completas = enteras.filter((f) => f.alguna === pide.length);
  const parecidas = completas.length ? [] : mirar(casi).filter((f) => f.alguna === pide.length);
  const casiIguales = (x) => pide.some((p) => p !== x && !p.startsWith(x) && !x.startsWith(p) && casi(p, x));
  const otros = !parecidas.length
    ? [
        ...new Set(
          leidos.flatMap((f) =>
            f.l.filter((x) => x.tiene.some(casiIguales)).flatMap((x) => x.texto.match(/\p{Lu}\p{Ll}{3,}/gu) ?? []),
          ),
        ),
      ]
        .filter((x) => casiIguales(plano(x)))
        .slice(0, 3)
    : [];
  return {
    hallados: completas.length ? completas : parecidas.length ? parecidas : enteras,
    parecido: !completas.length && parecidas.length > 0,
    aMedias: !completas.length && !parecidas.length,
    mirados: leidos.length,
    otros,
    cerrados: completas.length
      ? []
      : leidos
          .filter((x) => x.cerrado)
          .map((x) => path.posix.basename(x.rel))
          .slice(0, 3),
  };
}

/** De un renglón largo, el pedazo donde está lo que se pidió. */
function recortar(texto, marcas, largo = LARGO) {
  if (texto.length <= largo) return texto;
  const primera = [...texto.matchAll(/[\p{L}\p{N}]+(?:[.,]\d{3}(?!\d))*/gu)].find((m) =>
    marcas.includes(sinMiles(plano(m[0]))),
  );
  const en = Math.max(0, (primera?.index ?? 0) - 60);
  return `${en ? '…' : ''}${texto.slice(en, en + largo).trim()}${en + largo < texto.length ? '…' : ''}`;
}

/** Lo mismo, en texto para Claude. */
export function buscarComoTexto(raiz, dicho) {
  const { hallados, parecido, aMedias, mirados, otros, cerrados = [] } = buscarEnTodo(raiz, dicho);
  const sinAbrir = cerrados.length
    ? di(
        `Sin abrir, porque guarda claves: ${cerrados.map((x) => `«${x}»`).join(', ')}. Si es eso, dile en qué archivo mirar.`,
        `Not opened, it holds passwords: ${cerrados.map((x) => `"${x}"`).join(', ')}. If that is it, tell them which file to look in.`,
      )
    : '';
  if (!hallados.length)
    return [
      di(
        `Nada dice eso en ${mirados} archivos. Prueba con otra palabra, o con una sola.`,
        `Nothing says that in ${mirados} files. Try another word, or just one.`,
      ),
      sinAbrir,
    ]
      .filter(Boolean)
      .join('\n');
  let quedan = EN_TOTAL;
  const l = [];
  const loTieneElla = hallados.some((f) => !ES_NOTA.test(porDentro(f.rel)));
  for (const f of hallados) {
    if (quedan <= 0) break;
    if (esHablado(porDentro(f.rel))) {
      const en = f.en.slice(0, loTieneElla ? 2 : POR_ARCHIVO);
      l.push(
        `${di('Lo que hablaron', 'What you talked about')} (${f.rel})${loTieneElla ? di('. Si un archivo suyo dice otra cosa, vale el archivo', '. If one of their files says something else, the file is right') : ''}:`,
        ...en.map((x) => `  ${x.donde}: ${x.texto}`),
      );
      quedan -= 1 + en.length;
      continue;
    }
    l.push(
      `${f.rel} (${f.dia})${f.nombre && !f.en.length ? di(' · por el nombre', ' · by its name') : ''}`,
      ...f.en.map((x) => `  ${x.donde}: ${x.texto}`),
      ...(f.cuantos > f.en.length
        ? [`  ${di(`y ${f.cuantos - f.en.length} más`, `and ${f.cuantos - f.en.length} more`)}`]
        : []),
    );
    quedan -= 1 + f.en.length;
  }
  const cabeza = parecido
    ? di(
        'Nadie lo escribió así. Esto se le parece: confírmalo antes de darlo por cierto.',
        'Nothing is spelled that way. This is close: confirm it before you take it as fact.',
      )
    : aMedias
      ? di(
          'Ningún archivo tiene todas esas palabras. Estos tienen algunas:',
          'No file has all of those words. These have some:',
        )
      : '';
  return [
    cabeza,
    ...l,
    otros.length
      ? di(
          `Ojo: en sus archivos también sale ${otros.map((x) => `«${x}»`).join(', ')}, que se escribe casi igual. Asegúrate de cuál es.`,
          `Careful: their files also mention ${otros.map((x) => `"${x}"`).join(', ')}, spelled almost the same. Make sure which one it is.`,
        )
      : '',
    sinAbrir,
  ]
    .filter(Boolean)
    .join('\n');
}

const PLATA = /(?:[$€£₲₡]|(?<!\p{L})(?:us|usd|cop|clp|mxn|eur|gbp|pyg|crc|uyu|ars|pen|kes|aud|cad|nzd|gs)\.?)\s?$/iu;
/** Las cifras que en un archivo podrían decir otra cosa: un precio, un total, un celular. Una fecha, una hora, un código, un porcentaje o «7 personas» no. */
function cifrasDe(texto, todas = false) {
  const t = sinMiles(texto).replace(POR_PARTES, (x) =>
    /^(?:\d{4}-\d\d-\d\d|\d\d?-\d\d?-\d{2,4})$/.test(x) ? x : x.replace(/\D/g, ''),
  );
  return [...t.matchAll(/(?<![\p{L}\d#/:.-])\d+(?:[.,]\d+)?(?![\d/:-]|\s?[ap]\.?\s?m(?!\p{L}))/giu)].flatMap((m) => {
    const n = Number(m[0].replace(',', '.'));
    const vale =
      todas ||
      PLATA.test(t.slice(0, m.index)) ||
      (!/^\s?%/.test(t.slice(m.index + m[0].length)) &&
        (/[.,]\d\d$/.test(m[0]) ? n >= 24 : n >= 32 && !(n >= 1900 && n < 2100)));
    return vale ? [n] : [];
  });
}

const DE_CUANDO =
  /^(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|june|july|august|september|october|november|december)$/;
// Lo que ya pasó no se corrige: un movimiento del banco o de la caja, ni el correo que mandó otro
const DEL_LIBRO =
  /(?=.*(?:saldo|balance)\s*:)(?=.*(?:withdrawals?|deposits?|entra|entr[oó]|ingresos?|sale|sali[oó]|egresos?|salidas?|entradas?|retiros?|cargos?)\s*:)/iu;
const ES_CORREO = (t) =>
  (t.slice(0, 800).match(/^(?:de|from|para|to|asunto|subject|enviado|sent|fecha|date)\s*:/gim) ?? []).length > 1;
const UNA_MISMA = (a, b) =>
  a === b ||
  (Math.min(a.length, b.length) > 4 && Math.abs(a.length - b.length) < 3 && (a.startsWith(b) || b.startsWith(a))); // torta y tortas; «corte» y «Norte» no
/**
 * Si uno de sus archivos ya habla de lo que se acaba de guardar como dato, y con otra cifra, se corrige allá: un dato en dos partes
 * termina diciendo dos cosas. Si ya dicen lo mismo no hay nada que hacer, y si la palabra sale en más de dos renglones es de todos.
 * El renglón tiene que traer una cifra que se pueda comparar y, si el dato nombra un código (C-118), ese código.
 */
export function avisoDeDosPartes(raiz, datos) {
  const avisos = datos
    .flatMap((dicho) => {
      const [, de = '', que = ''] = /^([^:]{2,48}):\s(.*)$/s.exec(dicho) ?? [];
      const tema = enPalabras(de).find((p) => p.length > 3 && !VACIAS.has(p) && !DE_CUANDO.test(p));
      const codigos = de.match(/\p{L}{1,4}-?\d{2,}/gu) ?? [];
      const [cifra] = cifrasDe(que);
      if (!tema || cifra === undefined) return [];
      return sinAparte(raiz, susArchivos(raiz))
        .filter((x) => x.bytes < 400_000 && (DE_TEXTO.includes(x.ext) || esTabla(x.ruta)))
        .slice(0, 30)
        .flatMap((x) => {
          try {
            if (x.ext === '.txt') {
              const t = descifrar(fs.readFileSync(x.ruta));
              if (esChat(t) || ES_CORREO(t)) return [];
            } // lo que alguien escribió ese día no se corrige
            const suyos = renglones(x.ruta, x.ext).filter((r) => enPalabras(r.texto).some((p) => UNA_MISMA(p, tema)));
            return suyos.length > 2
              ? []
              : suyos
                  .filter(
                    (r) =>
                      !DEL_LIBRO.test(r.texto) &&
                      cifrasDe(r.texto).length &&
                      !cifrasDe(r.texto, true).includes(cifra) &&
                      codigos.every((c) => plano(r.texto).includes(plano(c))),
                  )
                  .map((r) => `${x.rel}, ${r.donde}: «${r.texto.slice(0, 140)}»`);
          } catch {
            return [];
          }
        });
    })
    .slice(0, 4);
  return avisos.length
    ? `${di('Un archivo suyo ya habla de eso', 'One of their files already covers that')}: ${avisos.join('; ')}. ${di('Si es lo mismo, corrígelo allá ya (node scripts/bandeja.mjs corregir) y dile en qué archivo quedó.', 'If it is the same thing, fix it there now (node scripts/bandeja.mjs corregir) and tell them which file you fixed.')}`
    : '';
}
