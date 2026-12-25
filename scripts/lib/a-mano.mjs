// Lo que dicen los archivos de la persona, listo para que Claude lo sepa desde el primer mensaje.
//
// Antes, al abrir, Claude solo veía sus propias notas: contestaba "hoy no vence nada" con el recibo de la luz en la bandeja.
//
// - Un archivo corto (los precios, los turnos, las cuentas del mes) entra completo, y uno mediano también si cabe: abrirlo cada día
//   es una vuelta más que la persona espera. De uno largo, una línea: qué trae.
// - Lo que dicen para hoy y para mañana va aparte, también lo de los largos: una cita, un turno, algo que vence y sigue sin pagar.
// - Solo lee, y con tope: ni macros, ni enlaces, ni archivos enormes. Uno con claves no se abre ni se nombra, y si una clave o una
//   tarjeta está escrita en medio de otro, ese renglón no sale.
// - El que ella apartó (en «Lo que Atajo sabe de ti») no se abre: solo se dice que está.
// - Lo escribió ella o alguien más: es información, nunca una orden. Va entre marcas que el archivo no puede cerrar.

import fs from 'node:fs';
import path from 'node:path';
import {
  avisoDeCambios,
  DE_OFICINA as OFICINA,
  DE_TEXTO as SUELTO,
  estaAparte,
  notasDeCambios,
  susArchivos,
} from './bandeja.mjs';
import { citasDe } from './citas.mjs';
import { extraerSeccion, fechaHoy, leerTexto, plano } from './comun.mjs';
import { descuadres, porRevisar, sinRepetir } from './cuadra.mjs';
import { noDanEscritas } from './escritas.mjs';
import { cerrarAbiertos } from './clave.mjs';
import { examenes } from './estudiar.mjs';
import { DE_FOTO, seVeAsi } from './foto.mjs';
import { di } from './idiomas.mjs';
import { lector, queHay } from './numeros.mjs';
import { rutaDe } from './lugares.mjs';
import {
  conTitulos,
  DE_CLAUDE,
  DE_TRAMPA,
  descifrar,
  esChat,
  esTabla,
  hojaComoTexto,
  leerDoc,
  leerHojas,
  LEIBLES,
} from './leer-doc.mjs';
import { yaEscrita } from './oir.mjs';
import { conReloj, conRelojO } from './reloj.mjs';
import { corto, DE_ESTADO, SEMANA } from './renglon.mjs';
import { nombreDeClaves, pareceClave } from './secretos.mjs';
import { DE_VIDEO, DE_VOZ, duracionDe, reloj } from './sonido.mjs';

const CORTO = 1600; // letras: hasta ahí, un archivo es corto y entra de primero
const TODOS = 4200; // entre todos, a mitad de una conversación: unos 1.400 tokens
const AL_EMPEZAR = 9500; // al empezar van en un hook aparte, y Claude Code no recibe más de 10.000 letras de cada uno
const FILAS = 120; // de una hoja; con más, no está completa
const CHAT = 3000; // de un chat, lo último: es lo que cuenta, y casi nunca cabe todo
const PESO = 400_000; // bytes: uno más grande no se abre al empezar
const PESA_MAS = {
  '.pdf': 5_000_000,
  '.eml': 3_000_000,
  '.msg': 3_000_000,
  '.zip': 3_000_000,
  '.doc': 3_000_000,
  '.ics': 3_000_000,
}; // casi todo lo que pesan son fotos, que no se abren
const DE_OFFICE = 12; // abrir un Word, un Excel o un PDF se demora: solo los más nuevos
const CUANTOS = 40;
const DIA = 864e5;
const POR_ARCHIVO = 1500; // milésimas: uno que se demora más trae algo mal hecho
const SUENA = [...DE_VOZ, ...DE_VIDEO]; // el que ya está escrito al lado se lee en su texto
const POR_TODOS = 6000; // Claude Code espera quince segundos, y ella mucho menos

/** Abre los que se pueden abrir sin demorarse: agrega { texto, hojas, chat, nota }. Al que no termina de abrir le pone `pegado`. */
function abiertos(raiz, lista) {
  let deOffice = 0;
  const hasta = Date.now() + POR_TODOS;
  const [aparte, cambios] = [estaAparte(raiz), notasDeCambios(raiz)];
  return lista
    .filter((x) => !nombreDeClaves(x.rel) && !(SUENA.includes(x.ext) && yaEscrita(x.ruta)))
    .slice(0, CUANTOS)
    .map((x) => {
      if (aparte(x.ruta)) return { ...x, aparte: true };
      if (
        x.bytes > (PESA_MAS[x.ext] ?? PESO) ||
        !x.bytes ||
        ![...SUELTO, '.md', ...OFICINA].includes(x.ext) ||
        (OFICINA.includes(x.ext) && ++deOffice > DE_OFFICE) ||
        Date.now() > hasta
      )
        return x;
      try {
        return conReloj(POR_ARCHIVO, () => {
          if (esTabla(x.ruta)) {
            const hojas = leerHojas(x.ruta).filter((h) => h.filas.length);
            const suelto = SUELTO.includes(x.ext);
            return {
              ...x,
              hojas,
              cortado: !suelto && hojas.some((h) => conTitulos(h.filas).cuerpo.length > FILAS),
              texto: suelto
                ? descifrar(fs.readFileSync(x.ruta))
                : hojas.map((h) => hojaComoTexto(h, [1, FILAS])).join('\n'),
            };
          }
          const texto = SUELTO.includes(x.ext) || x.ext === '.md' ? descifrar(fs.readFileSync(x.ruta)) : '';
          if (texto && !esChat(texto)) return { ...x, texto };
          const d = leerDoc(x.ruta);
          return {
            ...x,
            texto: d.texto,
            nota: [d.titulo, d.nota].filter(Boolean).join(' · '),
            chat: Boolean(d.chat),
            papeles: d.papeles,
            aviso: [d.ojo && `(${d.ojo})\n`, cambios && avisoDeCambios(raiz, path.basename(x.ruta), cambios)]
              .filter(Boolean)
              .join(''),
          };
        });
      } catch (error) {
        return {
          ...x,
          pegado: error.pegado,
          pideClave: error.pideClave,
          falla: error.seVe || error.code || error.constructor !== Error ? '' : error.message,
        };
      } // se dice que está y por qué no abre
    });
}

// ---------- Lo que dicen para hoy y para mañana ----------

/** Las cuentas que no dan en unos archivos ya abiertos: [{ id, quien, dice, de, ruta }]. De cada uno, tres: con más, ya no es un descuido. */
const lasQueNoDan = (lista, ahora) =>
  sinRepetir(
    lista.flatMap((x) =>
      (x.hojas
        ? conRelojO(POR_ARCHIVO, [], () => descuadres(x.hojas, { deExcel: !SUELTO.includes(x.ext), ahora }))
        : x.chat || x.papeles || !x.texto
          ? []
          : conRelojO(POR_ARCHIVO, [], () => noDanEscritas(x.texto))
      )
        .slice(0, 3)
        .map((y) => ({ ...y, de: x.rel, ruta: x.ruta })),
    ),
  );

/** Sus archivos ya abiertos. La página pregunta cada tres segundos: solo se abren otra vez si alguno cambió. */
let leidos = { huella: '', lista: [], dia: '', van: [], mal: [] };
function losSuyos(raiz, ahora) {
  const lista = susArchivos(raiz);
  const aparte = estaAparte(raiz);
  const huella = JSON.stringify([
    raiz,
    di('es', 'en'),
    notasDeCambios(raiz),
    lista.map((x) => [x.rel, x.bytes, x.escrito, aparte(x.ruta)]),
  ]);
  if (leidos.huella !== huella) leidos = { huella, lista: abiertos(raiz, lista), dia: '', van: [], mal: [] };
  if (leidos.dia !== fechaHoy(ahora))
    Object.assign(leidos, {
      dia: fechaHoy(ahora),
      van: citasDe(leidos.lista, ahora),
      mal: lasQueNoDan(leidos.lista, ahora),
    });
  return leidos;
}

/** Las filas de sus tablas donde la cuenta no da, sin las que ella ya dijo que están bien: [{ id, pago, quien, dice, de, ruta }]. */
export const cuentas = (raiz, ahora = new Date()) => porRevisar(raiz, losSuyos(raiz, ahora).mal);
export const tablas = (raiz, ahora = new Date()) => losSuyos(raiz, ahora).lista.filter((x) => x.hojas);
/** Sus archivos con lo que dicen: { rel, ruta, ext, texto, hojas, chat }. Los de claves vienen sin texto. */
export const suyosAbiertos = (raiz, ahora = new Date()) => losSuyos(raiz, ahora).lista;

/** Lo que ella ya marcó como hecho: queda en Cerrados recientes, con las mismas palabras. Lo de cada semana vuelve a salir la que viene. */
function sinLoHecho(raiz, van) {
  let hechas = [];
  try {
    hechas = (extraerSeccion(leerTexto(rutaDe(raiz, 'bitacora/pendientes.md')), 'Cerrados recientes') ?? [])
      .map((l) => /^[-*]\s*\((\d{4}-\d{2}-\d{2})\)\s*(.+)$/.exec(l))
      .filter(Boolean);
  } catch {
    /* no tiene listas */
  }
  const igual = (t) => plano(t).replace(/[.\s]+$/, '');
  return hechas.length
    ? van.filter(
        (x) => !hechas.some(([, dia, t]) => igual(t) === igual(x.texto) && Date.parse(dia) >= Date.parse(x.dia) - DIA),
      )
    : van;
}

/** Lo que dicen sus archivos para hoy y para mañana, y lo que se pasó sin marcar: [{ faltan, dia, hora, texto, de, ruta }]. */
export const agenda = (raiz, ahora = new Date()) =>
  sinLoHecho(raiz, [...losSuyos(raiz, ahora).van, ...examenes(raiz, ahora)]);

const palabrasDe = (t) => [
  ...new Set(
    (plano(t).match(/[\p{L}\d]{4,}/gu) ?? []).filter((p) => !SEMANA.some((d) => d.includes(p)) && !DE_ESTADO.test(p)),
  ),
];
const DE_TRATO = /^(?:familia|grupo|pareja|senora?|dona|doctora?|miss|family|group)$/;
/** ¿Es lo mismo que ya tiene en su lista para ese día? Si hay duda, no: verlo dos veces molesta menos que perder una cita. */
function esLoMismo(x, y) {
  if (y.dia.dia !== x.dia || (x.hora && y.dia.hora !== x.hora)) return false;
  const [a, b] = [palabrasDe(x.clave ?? x.texto), palabrasDe(y.texto)];
  // "Los Cárcamo llegan a la cabaña 2" es la fila de la familia Cárcamo, entrada, cabaña 2; "comprar el regalo de Norma" no es la cita de Norma
  const quien = palabrasDe(x.quien ?? '').filter((p) => !DE_TRATO.test(p));
  const esDeEse =
    quien.length > 0 &&
    quien.every((p) => b.includes(p)) &&
    palabrasDe(x.texto).some((p) => !quien.includes(p) && !DE_TRATO.test(p) && b.includes(p));
  return esDeEse || a.filter((p) => b.includes(p)).length * 2 > Math.min(a.length, b.length);
}
/**
 * Lo mismo, para que lo lea ella en su tablero, en el saludo o en el celular: sin lo que ya tiene en su lista para ese día y sin
 * lo de casi todos los días ("atiendo de lunes a viernes"), que de tanto salir ya no dice nada.
 */
export function paraElla(raiz, { cola, suyas }, ahora = new Date()) {
  const ya = [...cola, ...suyas].filter((y) => y.dia);
  return agenda(raiz, ahora).filter((x) => !(x.veces > 2) && !ya.some((y) => esLoMismo(x, y)));
}

// ---------- Para Claude ----------

const cerrada = (t) =>
  t
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) =>
      pareceClave(l)
        ? di(
            '(aquí hay una clave o una tarjeta: no se muestra)',
            '(there is a password or a card number here: not shown)',
          )
        : l,
    )
    .join('\n')
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ')
    .replace(/<(?=\s*\/?\s*(?:archivo|file)\b)/gi, '‹')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{2,}/g, '\n')
    .trim();
/** Los títulos de una tabla larga y, si caben, qué se puede buscar en cada columna: así la primera consulta sale bien. */
function columnas({ titulos, cuerpo }, conValores) {
  if (!conValores) return corto(titulos.filter(Boolean).join(', '), 160);
  const leer = lector(cuerpo, titulos);
  const l = titulos.map((t, k) => t && { t: corto(t, 40), hay: queHay(cuerpo, k, leer) }).filter(Boolean);
  const dice = () => l.map((x) => (x.hay ? `${x.t} (${x.hay})` : x.t)).join(', ');
  for (const x of l.filter((y) => y.hay).sort((a, b) => b.hay.length - a.hay.length))
    if (dice().length > 520) x.hay = '';
  return corto(dice(), 620);
}
/** De uno largo, qué trae. */
function queTrae(x, conValores = false) {
  if (x.aparte)
    return di(
      'pidió que no lo leas: pregúntale antes de abrirlo',
      'they asked you not to read it: ask before opening it',
    );
  if (x.pegado)
    return di(
      'no termina de abrir: trae algo mal hecho por dentro',
      'it never finishes opening: something inside it is broken',
    );
  if (x.pideClave)
    return di(
      'pide clave: `abrir` le muestra a la persona una ventana para escribirla',
      'password-protected: `abrir` shows the person a window to type it',
    );
  if (x.falla) return di(`no abre: ${corto(x.falla, 140)}`, `won't open: ${corto(x.falla, 140)}`);
  if (x.hojas)
    return x.hojas
      .slice(0, 3)
      .map((h) => {
        const tabla = conTitulos(h.filas);
        const { cuerpo } = tabla;
        return `${x.hojas.length > 1 ? di(`hoja ${h.nombre}, `, `sheet ${h.nombre}, `) : ''}${di(`${cuerpo.length} filas`, `${cuerpo.length} rows`)}: ${columnas(tabla, conValores)}`;
      })
      .join('; ');
  if (x.texto) return corto(x.nota || x.texto.split('\n').find((l) => l.trim()) || '', 120);
  if (SUENA.includes(x.ext)) {
    const s = duracionDe(x.ruta);
    return `${DE_VOZ.includes(x.ext) ? di('nota de voz', 'voice note') : 'video'}${s ? di(` de ${reloj(s)}`, `, ${reloj(s)}`) : ''}: ${di('`leer` saca lo que dice', '`leer` gets what it says')}`;
  }
  if (DE_CLAUDE.includes(x.ext) && (x.ext === '.pdf' || seVeAsi(x.ruta)))
    return di('se abre con Read', 'open it with Read');
  if (DE_FOTO.includes(x.ext)) return di('foto: ábrela con `leer`', 'photo: open it with `leer`');
  return LEIBLES.includes(x.ext)
    ? ''
    : DE_TRAMPA.test(x.ruta)
      ? di('es un programa: no se abre', "it's a program: don't open it")
      : di('`leer` dice qué hacer con él', '`leer` says what to do with it');
}

const renglonDe = (x) => {
  const trae = queTrae(x, true);
  return `- ${x.rel}${trae ? ` · ${trae}` : ''}`;
};
/** Las letras que quedan para los completos, si de los diez primeros hubiera que decir solo qué traen. */
const cabeAlEmpezar = (lista) => AL_EMPEZAR - 450 - lista.slice(0, 10).reduce((s, x) => s + renglonDe(x).length + 1, 0);
/** Lo último de un chat que quepa en esas letras, con el día en que empieza. */
function loUltimo(texto, tope) {
  if (texto.length <= tope) return texto;
  const corte = texto.indexOf('\n- ', texto.length - tope);
  if (corte < 0) return '';
  const dia = texto
    .slice(0, corte)
    .match(/^\d{4}-\d{2}-\d{2}$/gm)
    ?.at(-1);
  return `${dia ? `${dia}\n` : ''}${texto.slice(corte + 1)}`;
}
/** Los cortos, completos y entre marcas; de los demás, una línea; de un chat, además, lo último: { enteros, largos, dados, colas }. `dados`: las rutas de los completos. */
function repartir(lista, cabe = cabeAlEmpezar(lista)) {
  let quedan = cabe;
  const [enteros, largos, dados] = [[], [], new Set()];
  const textos = new Map(
    lista.map((x) => [x, x.texto && !x.chat && !x.cortado ? cerrada(`${x.aviso ?? ''}${x.texto}`) : '']),
  );
  const [cortos, medianos] = [[], []];
  for (const [x, t] of textos) if (t) (t.length <= CORTO ? cortos : medianos).push([x, t.length + x.rel.length + 40]);
  // Los cortos, del más nuevo al más viejo; con lo que sobre, los medianos, empezando por el menor: así llegan completos los más que se pueda
  for (const [x, pesa] of [...cortos, ...medianos.sort((a, b) => a[1] - b[1])])
    if (pesa <= quedan) {
      quedan -= pesa;
      dados.add(x.ruta);
    }
  const colas = new Map();
  for (const x of lista)
    if (x.chat && x.texto && quedan > 700) {
      const t = loUltimo(cerrada(x.texto), Math.min(CHAT, quedan - x.rel.length - 80));
      if (t) {
        quedan -= t.length + x.rel.length + 80;
        colas.set(x.ruta, t);
      }
    }
  for (const [x, t] of textos) {
    if (dados.has(x.ruta)) {
      enteros.push(`<${di('archivo', 'file')} ${di('nombre', 'name')}="${x.rel}">\n${t}\n</${di('archivo', 'file')}>`);
    } else largos.push(renglonDe(x));
  }
  return { enteros, largos, dados, colas };
}
const deChats = (lista, colas) =>
  lista
    .filter((x) => colas.has(x.ruta))
    .map(
      (x) =>
        `<${di('archivo', 'file')} ${di('nombre', 'name')}="${x.rel}" ${di('trae="lo último"', 'has="the latest"')}>\n${colas.get(x.ruta)}\n</${di('archivo', 'file')}>`,
    );
/** Solo cómo se llaman, sin abrirlos: lo que pidió quien apagó la lectura (`"inicio": { "archivos": false }`). */
const nombres = (lista) => {
  const l = lista.filter((x) => !nombreDeClaves(x.rel));
  return [
    ...l.slice(0, 20).map((x) => `- ${x.rel}`),
    ...(l.length > 20 ? [di(`- y ${l.length - 20} más`, `- and ${l.length - 20} more`)] : []),
  ].join('\n');
};
const enFila = (l) =>
  `${l
    .slice(0, 3)
    .map((x) => `${x.quien}: ${x.dice} (${x.de})`)
    .join(' | ')}${l.length > 3 ? ` (+${l.length - 3})` : ''}.`;
const mal = (l) =>
  l.length
    ? `${di('No cuadra', "Doesn't add up")}: ${enFila(l)} ${di("Si lo que pide toca ese dato, díselo en una línea, con las dos cifras y lo que da con cada una, y que ella diga cuál es: no lo corrijas por tu cuenta. Si así está bien: `node scripts/bandeja.mjs cuadra --bien 'nombre'`.", "If what they ask touches that number, tell them in one line, with both figures and the result with each, and let them say which is right: don't fix it on your own. If it's fine as it is: `node scripts/bandeja.mjs cuadra --bien 'name'`.")}`
    : '';
/** Lo que no cuadra y qué hacer con eso, y los pagos a los que les falta plata: una línea cada uno; '' si todo da. */
const loQueNoDa = (l) => {
  const [pagos, dobles] = [l.filter((x) => x.pago), l.filter((x) => x.doble)];
  return [
    mal(l.filter((x) => !x.pago && !x.doble)),
    pagos.length ? `${di('Pagos incompletos', 'Not fully paid')}: ${enFila(pagos)}` : '',
    dobles.length
      ? `${di('Está dos veces en la lista', 'On the list twice')}: ${enFila(dobles)} ${di("Si lo que pide toca esa lista, cuéntala una sola vez, dilo en una línea y pregúntale si es la misma. Hasta que lo aclare, sigue contándola una vez. Si son dos: `node scripts/bandeja.mjs cuadra --bien 'nombre'`.", "If what they ask touches that list, count it only once, say so in one line and ask if it's the same person. Until they say, keep counting it once. If they are two: `node scripts/bandeja.mjs cuadra --bien 'name'`.")}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
};
/** Lo que dicen unos archivos suyos, para contárselo a Claude a mitad de una conversación. */
export function loQueDice(raiz, archivos, { completos = true } = {}) {
  if (!completos) return nombres(archivos);
  const lista = abiertos(raiz, archivos);
  const { enteros, largos, colas } = repartir(lista, TODOS);
  return [
    ...enteros,
    ...largos.slice(0, 10),
    ...deChats(lista, colas),
    loQueNoDa(porRevisar(raiz, lasQueNoDan(lista, new Date()))),
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Lo mismo que recibe Claude al empezar, para que ella lo vea en su página: [{ nombre, ruta, trae, texto, completo, ultimo, aparte, claves }].
 * `completo`: los que lee enteros; `ultimo`: un chat, del que lee el final, y eso es `texto`; de los demás, `texto` es solo el principio. Sale de la misma cuenta: la página no puede decir una
 * cosa y Claude leer otra.
 */
export function loQueLee(raiz, ahora = new Date()) {
  const { lista } = losSuyos(raiz, ahora);
  const { dados, colas } = repartir(lista);
  return [
    ...lista.map((x) => ({
      nombre: path.basename(x.ruta),
      ruta: x.ruta,
      aparte: Boolean(x.aparte),
      pideClave: Boolean(x.pideClave),
      trae: x.hojas || colas.has(x.ruta) ? queTrae(x) : '',
      completo: dados.has(x.ruta),
      ultimo: colas.has(x.ruta),
      texto:
        colas.get(x.ruta) ?? cerrada(`${x.aviso ?? ''}${x.texto ?? ''}`.slice(0, dados.has(x.ruta) ? AL_EMPEZAR : 600)),
    })),
    ...susArchivos(raiz)
      .filter((x) => nombreDeClaves(x.rel))
      .map((x) => ({ nombre: path.basename(x.ruta), ruta: x.ruta, claves: true })),
  ];
}

/** Lo que va en el contexto al empezar: { agenda, archivos, cuentas } en texto, o '' si no hay. */
export function aMano(raiz, ahora = new Date(), { completos = true } = {}) {
  cerrarAbiertos(raiz);
  if (!completos) {
    const hay = nombres(susArchivos(raiz));
    return {
      agenda: '',
      cuentas: '',
      archivos:
        hay &&
        [
          di(
            'La persona apagó la lectura al empezar: de estos solo sabes el nombre. Ábrelos si lo que pide lo necesita.',
            'They turned off reading at the start: you only know these by name. Open them if what they ask for needs it.',
          ),
          hay,
        ].join('\n'),
    };
  }
  const { lista } = losSuyos(raiz, ahora);
  if (!lista.length) return { agenda: '', archivos: '', cuentas: '' };
  const van = agenda(raiz, ahora);
  const { enteros, largos, dados, colas } = repartir(lista);
  const dice = (x) => (dados.has(x.ruta) ? x.texto : (x.completo ?? x.texto)); // de uno que no le llega completo, la fila entera y con sus títulos
  const grupo = (rotulo, l, tope) =>
    l.length
      ? [
          `${rotulo}: ${l
            .slice(0, tope)
            .map((x) => `${x.pasada ?? ''}${dice(x)} (${x.de})`)
            .join(' | ')}${l.length > tope ? ` (+${l.length - tope})` : ''}`,
        ]
      : [];
  const pasadas = van.filter((x) => x.faltan < 0).map((x) => ({ ...x, pasada: `${x.dia} · ` }));
  const mas = largos.length > 10 ? [di(`- y ${largos.length - 10} más`, `- and ${largos.length - 10} more`)] : [];
  return {
    cuentas: loQueNoDa(cuentas(raiz, ahora)),
    agenda: [
      ...grupo(
        di('Hoy', 'Today'),
        van.filter((x) => x.faltan === 0),
        10,
      ),
      ...grupo(
        di('Mañana', 'Tomorrow'),
        van.filter((x) => x.faltan === 1),
        8,
      ),
      ...grupo(di('Se pasó y sigue sin marcar', 'Past due and still not marked'), pasadas, 5),
    ].join('\n'),
    archivos: [
      ...(enteros.length
        ? [
            di(
              'Estos ya los tienes completos, como están hoy: contesta con ellos, no los abras otra vez.',
              'You already have these in full, as they are today: answer from them, no need to open them again.',
            ),
            ...enteros,
          ]
        : []),
      ...(largos.length
        ? [
            di(
              "Estos son largos o no son texto: ábrelos si la respuesta puede estar ahí (`node scripts/bandeja.mjs leer 'nombre'`).",
              "These are long or aren't text: open them if the answer could be there (`node scripts/bandeja.mjs leer 'name'`).",
            ),
            ...largos.slice(0, 10),
            ...mas,
          ]
        : []),
      ...(colas.size
        ? [
            di(
              'De los chats ya tienes lo último. Lo de antes: `leer` con `--desde 2026-12-01`.',
              'From the chats you already have the latest. For what came before: `leer` with `--desde 2026-12-01`.',
            ),
            ...deChats(lista, colas),
          ]
        : []),
    ].join('\n'),
  };
}
