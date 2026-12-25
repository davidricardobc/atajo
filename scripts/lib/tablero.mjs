// El tablero: lo que la persona tiene entre manos en una sola página, y lo que puede hacer con un clic.
// Lee sus archivos y anota con el mismo programa que usa Claude (anotar.mjs): los dos ven siempre lo mismo.
//
// - Se cambia por id, nunca por ruta ni por texto: el id sale de lo que está escrito. Si cambió por fuera, no se toca.
// - Deshacer solo devuelve lo último que se hizo desde aquí, y solo si nadie anotó después.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { anotar, deshacer, sumarMeta, ultimaAnotacion } from '../anotar.mjs';
import { cuentas, paraElla, suyosAbiertos } from './a-mano.mjs';
import {
  cambiarAjustes,
  crearDatosFaltantes,
  deAUno,
  enUnaLinea,
  extraerSeccion,
  fechaHoy,
  leerAjustes,
  leerKit,
  leerTexto,
} from './comun.mjs';
import { alGrano, leerBorradores, parecido } from './borradores.mjs';
import { loQueCambio } from './cobros.mjs';
import { paraLaSemana } from './estudiar.mjs';
import { darPorBuenas, yaNoSonBuenas, yaRevisado } from './cuadra.mjs';
import { comoTexto, leerDocumento } from './documento.mjs';
import { sinElDia } from './fechas.mjs';
import { di, enLista, hablarComo } from './idiomas.mjs';
import { DE_TRAMPA, leerDoc } from './leer-doc.mjs';
import { lugar, rutaDe } from './lugares.mjs';
import { cuentaPara } from './hecho.mjs';
import { leerFilas, resumenDe } from './fila.mjs';
import { comoDocumento, comoSeLlama, comoTitulo } from './nombres.mjs';
import { leerPrioridades, trato } from './persona.mjs';
import { separar } from './contactos.mjs';
import { ultimaCopia } from './copia.mjs';
import { region } from './region.mjs';
import { conReloj } from './reloj.mjs';
import { paraPreguntar } from './seguir.mjs';
import { comoSeDice, leerCuanto, leerListas, leerMetas, loPrimero, puestaHoy, sinEmpezar } from './semana.mjs';
import { sinVer } from './vista.mjs';

const idDe = (...partes) => crypto.createHash('sha1').update(partes.join('|')).digest('hex').slice(0, 12);
const fallo = (codigo, mensaje) => Object.assign(new Error(mensaje), { codigo });
const hijos = (carpeta) => {
  try {
    return fs.readdirSync(carpeta, { withFileTypes: true });
  } catch {
    return [];
  }
};
const NO_CUENTA = /^(?:\.|~\$)|^(?:leeme|readme)\.(?:txt|md)$|^(?:desktop\.ini|thumbs\.db)$/i;

const rutaUsos = (raiz) => path.join(raiz, '.atajo', 'usos.json');
const leerUsos = (raiz) => {
  try {
    return JSON.parse(leerTexto(rutaUsos(raiz))) ?? {};
  } catch {
    return {};
  }
};

/** Los mensajes que ya aprobó, listos para mandar. Primero los que más usa, y entre iguales, el más nuevo. */
export function mensajes(raiz) {
  const base = rutaDe(raiz, 'mensajes');
  const usos = leerUsos(raiz);
  return hijos(base)
    .filter((e) => e.isFile() && /\.md$/i.test(e.name) && !NO_CUENTA.test(e.name))
    .map((e) => {
      const ruta = path.join(base, e.name);
      const { titulo, bloques } = leerDocumento(leerTexto(ruta));
      const cuerpo = bloques[0]?.t === 'titulo' && bloques[0].nivel === 1 ? bloques.slice(1) : bloques;
      return {
        id: idDe('mensaje', e.name),
        archivo: e.name,
        usos: Number(usos[e.name]) || 0,
        titulo: titulo || e.name.replace(/\.md$/i, '').replace(/-/g, ' '),
        texto: comoTexto(cuerpo, { deWhatsapp: true }),
        t: fs.statSync(ruta).mtimeMs,
      };
    })
    .filter((m) => m.texto)
    .sort((a, b) => b.usos - a.usos || b.t - a.t);
}

/** Lo que Atajo le escribió esta semana y todavía no está entre sus mensajes de siempre. Un cobro a quien ya pagó va de último, y lo dice. */
function escritos(raiz, aprobados, ahora = Date.now()) {
  return leerBorradores(raiz)
    .filter((x) => ahora - x.cuando < 7 * 86400000 && !aprobados.some((m) => parecido(m.texto, x.texto) > 0.9))
    .slice(0, 8)
    .map((x) => ({
      ...x,
      quien: x.para && (separar(x.para).nombre || x.para),
      ...(!x.para && !x.asunto && { dice: alGrano(x.texto) }),
      ojo: loQueCambio(raiz, x),
    })) // «Rosa, 300 555 0143»: a la vista, el nombre; el número sirve para mandárselo
    .sort((a, b) => Boolean(a.ojo) - Boolean(b.ojo));
}

/** Lo copió o lo mandó: la próxima vez sale más arriba. */
export function usarMensaje(raiz, id) {
  const m = mensajes(raiz).find((x) => x.id === id);
  if (!m) return;
  fs.mkdirSync(path.dirname(rutaUsos(raiz)), { recursive: true });
  fs.writeFileSync(rutaUsos(raiz), `${JSON.stringify({ ...leerUsos(raiz), [m.archivo]: m.usos + 1 })}\n`, 'utf8');
}

/** Lo que más tiempo le quita, como lo dijo al empezar. */
const loQueQuita = (raiz) => {
  try {
    return String(JSON.parse(leerTexto(path.join(raiz, '.atajo', 'arranque.json'))).quita ?? '').slice(0, 60);
  } catch {
    return '';
  }
};

const TIPOS = {
  '.docx': 'Word',
  '.doc': 'Word',
  '.pdf': 'PDF',
  '.xlsx': 'Excel',
  '.xls': 'Excel',
  '.pptx': 'PowerPoint',
  '.ppt': 'PowerPoint',
  '.html': 'HTML',
  '.png': 'PNG',
  '.jpg': 'JPG',
  '.jpeg': 'JPG',
  '.csv': 'CSV',
  '.txt': 'TXT',
  '.md': 'TXT',
  '.mp4': 'MP4',
  '.mp3': 'MP3',
};

/** Los documentos de antes de guardar para quién eran: lo dice la carpeta de donde salieron. */
function deSuCarpeta(raiz, de = '') {
  const quien = /(?:^|\/)(?:clientes|clients)\/([^/]+)\//.exec(de)?.[1];
  if (!quien) return undefined;
  let texto = '';
  try {
    texto = leerTexto(path.join(raiz, de));
  } catch {
    /* ya no está: sin tildes */
  }
  return comoSeLlama(quien, texto);
}

/**
 * Uno que no hizo esta versión de Atajo solo tiene el nombre de su archivo, sin tildes. Su título sale de lo que dice adentro, y queda
 * en .atajo/titulos.json: se lee una sola vez, y todas las páginas lo llaman igual. De a pocos: quien tiene doscientos no espera.
 */
function leerTitulos(raiz, lista) {
  if (!lista.length) return;
  const donde = path.join(raiz, '.atajo', 'titulos.json');
  let sabe = {};
  try {
    sabe = JSON.parse(leerTexto(donde)) ?? {};
  } catch {
    /* todavía ninguno */
  }
  const texto = (ruta) => {
    try {
      const dice = /\.(?:docx?|xlsx?|csv|txt|md)$/i.test(ruta) ? conReloj(2000, () => leerDoc(ruta).texto) : '';
      return /\.csv$/i.test(ruta) ? dice.replace(/^## .*$/m, '') : dice; // el lector encabeza una tabla suelta con el nombre del archivo
    } catch {
      return '';
    }
  };
  let leidos = 0;
  const quedan = {};
  for (const x of lista) {
    const llave = `${path.basename(x.ruta)}|${Math.round(x.cuando)}`;
    if (!sabe[llave] && leidos < 8) {
      sabe[llave] = comoDocumento(x.nombre, [x, ...x.otros].map((y) => texto(y.ruta)).find(Boolean));
      leidos += 1;
    }
    if (sabe[llave]) {
      quedan[llave] = sabe[llave];
      x.titulo = sabe[llave];
    }
  }
  if (leidos)
    try {
      fs.mkdirSync(path.dirname(donde), { recursive: true });
      fs.writeFileSync(donde, `${JSON.stringify(quedan)}\n`, 'utf8');
    } catch {
      /* sin anotarlo, se vuelve a leer */
    }
}

/**
 * Lo terminado, lo más nuevo primero, con el título del documento. El mismo en Word y en PDF es uno solo: `ruta` es el último que
 * salió, y en `otros` va el resto.
 */
export function entregas(raiz) {
  let hechas = {};
  try {
    hechas = JSON.parse(leerTexto(path.join(raiz, '.atajo', 'entregas.json')));
  } catch {
    /* todavía ninguna */
  }
  const sabe = new Map(Object.values(hechas).map((x) => [x.base, x]));
  const base = rutaDe(raiz, 'entregas');
  const l = hijos(base)
    .filter((e) => e.isFile() && !NO_CUENTA.test(e.name) && TIPOS[path.extname(e.name).toLowerCase()])
    .map((e) => {
      const ruta = path.join(base, e.name);
      const ext = path.extname(e.name);
      const sinExt = e.name.slice(0, -ext.length);
      const corto = sinExt.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/-v\d+$| \((?:versión|version) \d+\)$/u, '');
      const nombre =
        sabe.get(sinExt)?.nombre ||
        (corto.includes(' ') ? corto : corto.replace(/-/g, ' ')).replace(/^\p{Ll}/u, (x) => x.toUpperCase());
      const para = sabe.get(sinExt)?.para || deSuCarpeta(raiz, sabe.get(sinExt)?.de);
      return {
        id: idDe('entrega', e.name),
        titulo: comoTitulo(sabe.get(sinExt)?.titulo || nombre),
        sinTitulo: !sabe.get(sinExt)?.titulo,
        nombre,
        para,
        tipo: TIPOS[ext.toLowerCase()],
        version: sabe.get(sinExt)?.v ?? Number(/(?:-v| \((?:versión|version) )(\d+)\)?$/u.exec(sinExt)?.[1] ?? 1),
        cuando: fs.statSync(ruta).mtimeMs,
        ruta,
        sinExt,
      };
    })
    .sort((a, b) => b.cuando - a.cuando);
  const juntos = new Map();
  for (const { sinExt, ...x } of l)
    if (juntos.has(sinExt)) juntos.get(sinExt).otros.push({ id: x.id, tipo: x.tipo, ruta: x.ruta });
    else juntos.set(sinExt, { ...x, otros: [] });
  const cada = [...juntos.values()];
  leerTitulos(
    raiz,
    cada.filter((x) => x.sinTitulo),
  );
  // Dos cartas con el mismo membrete no se ven iguales
  return cada.map(({ nombre, sinTitulo, ...x }) =>
    cada.some((y) => y.titulo === x.titulo && y.para === x.para && y.nombre !== nombre) ? { ...x, titulo: nombre } : x,
  );
}

/** Lo que se anotó hoy, lo último primero. */
function hoy(raiz) {
  let texto = '';
  try {
    texto = leerTexto(rutaDe(raiz, `bitacora/diario/${fechaHoy()}.md`));
  } catch {
    /* todavía nada */
  }
  return texto
    .split(/\r?\n/)
    .map((l) => /^- (\d{1,2}:\d{2})\s*·\s*(.+)$/.exec(l))
    .filter((m) => m && !/^(?:Pasa de |Nota de "|Moved from |Note on ")/.test(m[2]))
    .map((m) => ({ hora: m[1], texto: m[2] }))
    .reverse()
    .slice(0, 12);
}

/** Hace cuántos días empezó: lo dice la primera página de su diario, que viaja con sus cosas si cambia de computador. */
function diasDeUso(raiz) {
  const primero = hijos(rutaDe(raiz, 'bitacora/diario'))
    .map((e) => /^\d{4}-\d{2}-\d{2}(?=\.md$)/.exec(e.name)?.[0])
    .filter(Boolean)
    .sort()[0];
  return primero
    ? Math.max(0, Math.round((new Date(`${fechaHoy()}T12:00`) - new Date(`${primero}T12:00`)) / 86400000))
    : 0;
}

/** Cuántas cosas ha terminado desde el lunes: las de Cerrados recientes y las que de ahí ya pasaron al diario. */
function hechasEstaSemana(raiz, ahora = new Date()) {
  const dias = Array.from({ length: ((ahora.getDay() + 6) % 7) + 1 }, (_, k) =>
    fechaHoy(new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - k)),
  );
  const leer = (rel) => {
    try {
      return leerTexto(rutaDe(raiz, rel));
    } catch {
      return '';
    }
  };
  const [cerradas, diario] = [
    (extraerSeccion(leer('bitacora/pendientes.md'), 'Cerrados recientes') ?? []).join('\n'),
    dias.map((d) => leer(`bitacora/diario/${d}.md`)).join('\n'),
  ];
  return [
    ...cerradas.matchAll(/^[-*]\s*\((\d{4}-\d{2}-\d{2})\)/gm),
    ...diario.matchAll(/· (?:Pasa de Cerrados recientes|Moved from Done lately): \((\d{4}-\d{2}-\d{2})\)/g),
  ].filter((m) => dias.includes(m[1])).length;
}

/** Lo que dicen sus archivos para hoy y mañana: una cita, un turno, una cuenta sin pagar. */
const deArchivos = (raiz, listas = leerListas(raiz)) =>
  paraElla(raiz, listas).map((x) => ({ ...x, id: idDe('agenda', x.ruta, x.texto, x.dia) }));

/** Todo lo que muestra la página. `version` cambia si cambió algo de lo que se ve. */
export function estado(raiz) {
  const listas = leerListas(raiz);
  const ver = (l) => l.map(({ id, texto, notas, dia, otro }) => ({ id, texto, notas, dia, ...(otro && { otro }) }));
  const aprobados = mensajes(raiz);
  const suyos = deArchivos(raiz, listas);
  const visto = {
    nuevo: sinEmpezar(raiz),
    nombre: trato(raiz).nombre,
    sigue:
      (loPrimero([...listas.cola, ...listas.suyas], puestaHoy(raiz)) ?? suyos.find((x) => x.faltan === 0) ?? suyos[0])
        ?.id ?? '',
    cola: ver(listas.cola),
    suyas: ver(listas.suyas),
    decide: ver(listas.decide),
    despues: listas.despues.map((x) => x.texto),
    metas: leerMetas(raiz),
    mensajes: aprobados.map(({ id, titulo, texto, usos }) => ({ id, titulo, texto, usado: usos > 0 })),
    escritos: escritos(raiz, aprobados),
    entregas: entregas(raiz).map(({ ruta, otros, ...e }) => ({
      ...e,
      ...(otros.length && { otros: otros.map(({ id, tipo }) => ({ id, tipo })) }),
    })),
    agenda: suyos.map(({ id, texto, de, dia, faltan, hora, veces }) => ({
      id,
      texto,
      de,
      dia: { dia, faltan, hora },
      notas: [],
      ...(veces && { siempre: true }),
    })),
    cuentas: cuentas(raiz)
      .slice(0, 20)
      .map(({ id, quien, dice, ruta, pago, doble }) => ({
        id,
        texto: `${quien}: ${dice}`,
        de: path.basename(ruta),
        ...(pago && { pago }),
        ...(doble && { doble }),
      })),
    estudio: paraLaSemana(raiz),
    filas: leerFilas(raiz).map(resumenDe),
    bandeja: sinVer(
      raiz,
      Date.now(),
      new Set(
        suyosAbiertos(raiz)
          .filter((x) => x.ext === '.pdf' && !x.texto)
          .map((x) => x.ruta),
      ),
    )
      .slice(0, 20)
      .map((x) => ({ id: idDe('bandeja', x.nombre), nombre: x.nombre, programa: DE_TRAMPA.test(x.nombre) })),
    hoy: hoy(raiz),
    dias: diasDeUso(raiz),
    hechas: hechasEstaSemana(raiz),
    alAbrir: leerKit(raiz).abrir === 'conversacion' ? 'conversacion' : 'tablero',
    celular: leerKit(raiz).enviar?.celular ?? '',
    calendario: leerKit(raiz).enviar?.calendario === 'archivo' ? 'archivo' : 'google',
    quita: loQueQuita(raiz),
    copia: {
      cuando: Date.parse(ultimaCopia(raiz)?.cuando ?? '') || 0,
      sola: leerKit(raiz).copia === 'semanal',
      ofrecer: diasDeUso(raiz) >= 3 && !ultimaCopia(raiz) && !leerAjustes(raiz).ajustes.copia,
      claves: (ultimaCopia(raiz)?.claves ?? []).slice(0, 3).join(', '),
    },
  };
  return { version: idDe(JSON.stringify(visto)), ...visto };
}

export const unaEntrega = (raiz, id) =>
  entregas(raiz)
    .flatMap((x) => [x, ...x.otros])
    .find((x) => x.id === id)?.ruta ??
  (() => {
    throw fallo(409, 'cambio');
  })();
/** El archivo de donde salió un renglón de la agenda o una cuenta que no da. Solo esos: la página no puede pedir otro. */
export const unArchivo = (raiz, id) =>
  [...deArchivos(raiz), ...cuentas(raiz)].find((x) => x.id === id)?.ruta ??
  (() => {
    throw fallo(409, 'cambio');
  })();

const cifra = (t) =>
  leerCuanto(t ?? 1) ??
  (() => {
    throw fallo(
      400,
      di(
        'no entendí cuánto. Va en números: 450.000, 2,5 o 2 millones. Con un menos adelante, resta',
        "I didn't get how much. Write it in numbers: 450,000, 2.5 or 2 million. With a minus in front, it subtracts",
      ),
    );
  })();
/** Lo que escribe la persona en la página: en una línea y sin que se confunda con una opción. Si no cabe, se le dice: nada se corta callado. */
const TOPE = 2000;
const dicho = (t, tope = TOPE) => {
  const l = enUnaLinea(String(t ?? ''))
    .replace(/^[-–—\s]+/, '')
    .trim();
  if (!l) throw fallo(400, di('escribe algo primero', 'write something first'));
  if (l.length > tope)
    throw fallo(
      400,
      di(
        `caben ${tope.toLocaleString(region())} letras y van ${l.length.toLocaleString(region())}. No se guardó nada: va más corto`,
        `there's room for ${tope.toLocaleString(region())} characters and this has ${l.length.toLocaleString(region())}. Nothing was saved: make it shorter`,
      ),
    );
  return l;
};
/** Para contar qué pasó, basta el comienzo. */
const resumido = (t, tope = 90) => {
  const l = dicho(t, Infinity);
  return l.length > tope ? `${l.slice(0, tope - 1).trimEnd()}…` : l;
};
/** Una lista pegada: cada renglón es una cosa, sin su viñeta, su número, su casilla ni el "[9:41, 23/12/2026] Ana:" que pone WhatsApp al copiar. */
const porRenglones = (t) =>
  String(t)
    .split(/\r?\n/)
    .map((l) =>
      comoSeDice(
        l
          .trim()
          .replace(/^\[[^\]\n]*\d{1,2}:\d{2}[^\]\n]*\]\s*[^:\n]{1,60}:\s*/, '')
          .replace(/^(?:[•·▪◦‣✓✔☐☑□✅👉]\uFE0F?|[-*–—]|\d+[.)-])\s*(?=\D)/u, ''),
      ),
    )
    .filter((l) => /[\p{L}\p{N}]/u.test(l));

/** A quién, sin su número ni su correo: "Ana 300 123 4567" → "Ana". Si son varios, todos. */
const aNombre = (a) =>
  Array.isArray(a) ? enLista(a.map((x) => resumido(x, 80))) : resumido(separar(a).nombre || a, 80);

/** "2026-12-29 09:00" → "martes 29 de diciembre, 9:00 a. m." */
function enPalabras(cuando) {
  const [, a, m, d, hh, mm] = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?$/.exec(String(cuando)) ?? [];
  if (!a) throw fallo(400, di('falta el día', 'the day is missing'));
  const f = new Date(Number(a), Number(m) - 1, Number(d), Number(hh ?? 0), Number(mm ?? 0));
  const dia = f.toLocaleDateString(region(), { weekday: 'long', day: 'numeric', month: 'long' });
  return [
    di(dia.replace(',', ''), dia),
    hh && f.toLocaleTimeString(region(), { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' '),
  ]
    .filter(Boolean)
    .join(', ');
}

/** { n, titulo, cuanto, queda }: "¿Cuenta para «Vender más tortas»? Quedaría en 7 de 12". Lo decide ella. */
function paraCualMeta(raiz, texto) {
  const va = cuentaPara(texto, leerPrioridades(raiz));
  return (
    va && {
      n: Number(va.meta.id.slice(1)),
      titulo: va.meta.titulo,
      cuanto: va.cuanto,
      queda: sumarMeta(va.meta.senal ?? '', va.cuanto)?.meta.replace(/^(?:van?|so far)\s+/i, '') ?? '',
    }
  );
}

/**
 * Hace una cosa y devuelve { anotacion, llego, cuenta }: con el id de la anotación se puede deshacer.
 * accion: hecho, primero, agregar (uno o varios; `lista`, lo que pegó, un pendiente por renglón), cambiar (el texto o el día), avance, decidido, dejar-listo (un texto que va a
 * usar otra vez), paso (lo que sigue para que avance una meta), lograda (esa meta ya se logró), deshacer; y lo que solo la persona sabe si pasó: enviado (le dio enviar; con id, cierra el pendiente de volver a
 * escribirle) y recordado (lo guardó en su calendario). seguir: qué día pregunta si no le han contestado. esta-bien: una cuenta que no da
 * y ella dice que así es.
 */
export function hacer(raiz, { accion, id, texto, lista, n, cuanto, a, orden, cuando }) {
  hablarComo(raiz);
  return deAUno(raiz, () => {
    if (accion === 'deshacer') {
      if (!id) throw fallo(400, di('no hay nada para deshacer', 'there is nothing to undo'));
      try {
        deshacer(raiz, { solo: String(id) });
      } catch {
        throw fallo(409, 'despues');
      }
      yaNoSonBuenas(raiz, String(id));
      return {};
    }
    crearDatosFaltantes(raiz);
    const listas = leerListas(raiz);
    const buscar = (...cuales) =>
      cuales.flatMap((k) => listas[k]).find((x) => x.id === id) ??
      (() => {
        throw fallo(409, 'cambio');
      })();
    const o = { que: [], frentes: [] };
    let llego = false;
    let cuenta = null; // la meta a la que puede sumarle lo que acaba de hacer
    let buena = null;
    const deUnArchivo = ['hecho', 'recordado'].includes(accion) && deArchivos(raiz, listas).find((x) => x.id === id); // lo dice un archivo suyo: no está en ninguna lista
    if (accion === 'hecho') {
      const x = deUnArchivo || buscar('cola', 'suyas');
      o.que = [`${di('Hecho', 'Done')}: ${x.texto}`];
      o[deUnArchivo ? 'hechas' : 'cierra'] = [x.escrito ?? x.texto];
      cuenta = paraCualMeta(raiz, x.texto);
    } else if (accion === 'primero') {
      const x = buscar('cola');
      o.que = [`${di('Ahora va primero', 'Now goes first')}: ${x.texto}`];
      o.arriba = [x.numero];
    } else if (accion === 'agregar') {
      const van = lista ? porRenglones(lista) : [texto].flat();
      if (van.length > 50)
        throw fallo(
          400,
          di(`van ${van.length} cosas, y de una vez caben 50`, `that's ${van.length} things, and 50 fit at a time`),
        );
      o.cola = (van.length ? van : ['']).map((t) => dicho(t));
      o.que = [`${di('Por hacer', 'To do')}: ${o.cola.join('; ')}`];
    } else if (accion === 'decidido') {
      const x = buscar('decide');
      const t = dicho(texto);
      Object.assign(o, {
        que: [`${di('Decidido', 'Decided')}: ${x.texto} ${t}`],
        decidido: [x.escrito],
        decision: [`${x.texto.replace(/[.:]$/, '')}: ${t}`],
      });
    } else if (accion === 'dejar-listo') {
      const x =
        escritos(raiz, []).find((b) => b.id === id) ??
        (() => {
          throw fallo(409, 'cambio');
        })();
      const titulo = dicho(texto, 60);
      Object.assign(o, {
        que: [`${di('Mensaje listo', 'Message ready')}: ${titulo}`],
        mensajes: [{ titulo, texto: x.texto }],
      });
    } else if (accion === 'cambiar') {
      const x = buscar('cola', 'suyas');
      const t = dicho(texto);
      if (t === x.texto) return {};
      Object.assign(o, {
        que: [`${di('Cambió', 'Changed')}: ${x.texto} → ${t}`],
        cambia: [{ cual: x.escrito, por: t }],
      });
    } else if (accion === 'esta-bien') {
      buena =
        cuentas(raiz).find((x) => x.id === id) ??
        (() => {
          throw fallo(409, 'cambio');
        })();
      o.que = [yaRevisado(buena)];
    } else if (accion === 'recordado') {
      const x = deUnArchivo || buscar('cola', 'suyas');
      const aviso = enPalabras(cuando);
      Object.assign(o, {
        que: [`${di('Recordatorio puesto', 'Reminder set')}: ${sinElDia(x.texto)} (${aviso})`],
        ...(x.escrito && { cambia: [{ cual: x.escrito, aviso }] }),
      });
    } else if (accion === 'enviado') {
      const quien = a ? di(` a ${aNombre(a)}`, ` to ${aNombre(a)}`) : '';
      const era = id && [...listas.cola, ...listas.suyas].find((x) => x.id === id);
      if (era) o.cierra = [era.escrito];
      o.que = [
        `${di('Enviado', 'Sent')}${quien}${orden === 'correo' ? di(' por correo', ' by email') : orden === 'whatsapp' ? di(' por WhatsApp', ' on WhatsApp') : ''}: ${resumido(texto)}`,
      ];
    } else if (accion === 'seguir') {
      const { linea, nota } = paraPreguntar(
        { a: Array.isArray(a) ? a.map((x) => resumido(x, 80)) : aNombre(a), orden, texto: resumido(texto) },
        enPalabras(cuando),
        fechaHoy(),
      );
      Object.assign(o, { que: [`${di('Por hacer', 'To do')}: ${linea}`], cola: [linea], nota });
    } else if (accion === 'avance') {
      const meta = leerMetas(raiz)[Number(n) - 1];
      if (!meta) throw fallo(409, 'cambio');
      const suma = meta.van ? cifra(cuanto) : 1; // sin número, cada vez es un avance
      const cuantos = Math.abs(suma);
      const escrita = String(cuantos).replace('.', di(',', '.'));
      if (meta.van && ![meta.van, meta.total, escrita].every((x) => sumarMeta(`Va ${x} de ${x}`)))
        throw fallo(
          400,
          di(
            'esa cuenta la lleva Atajo: basta con escribirle cuánto avanzó',
            'Atajo keeps count of that one: just write to it how much was done',
          ),
        );
      o.que = [
        `${di('Avance', 'Progress')}: ${meta.titulo}${!meta.van && meta.paso ? `, ${meta.paso}` : ''}${meta.van ? `, ${cuantos.toLocaleString(region())} ${suma < 0 ? di('menos', 'less') : di('más', 'more')}` : ''}`,
      ];
      o.avance = [`${Number(n)}:${suma < 0 ? '-' : ''}${escrita}`];
      llego = Boolean(meta.van) && meta.lleva + suma >= meta.son;
    } else if (accion === 'paso' || accion === 'lograda') {
      const meta =
        leerMetas(raiz)[Number(n) - 1] ??
        (() => {
          throw fallo(409, 'cambio');
        })();
      llego = accion === 'lograda';
      const t = llego ? '' : dicho(texto, 200);
      Object.assign(
        o,
        llego
          ? { que: [`${di('Meta lograda', 'Goal reached')}: ${meta.titulo}`], lograda: [String(meta.n)] }
          : {
              que: [`${di('Lo que sigue para', 'What comes next for')} ${meta.titulo}: ${t}`],
              paso: [`${meta.n}: ${t}`],
            },
      );
    } else throw fallo(400, di(`no conozco "${accion}"`, `there is no "${accion}"`));
    const antes = ultimaAnotacion(raiz);
    anotar(raiz, o);
    const anotacion = ultimaAnotacion(raiz);
    if (buena) darPorBuenas(raiz, [buena], anotacion);
    return { anotacion: anotacion === antes ? '' : anotacion, llego, cuenta };
  });
}

/** Qué se abre con el ícono: este tablero o la conversación. */
export function alAbrir(raiz, que) {
  if (!['tablero', 'conversacion'].includes(que))
    throw fallo(400, di('puede ser tablero o conversacion', 'it can be tablero or conversacion'));
  cambiarAjustes(raiz, (a) => ({ ...a, abrir: que }));
}

export const dondeQueda = (raiz) => lugar(raiz, 'perfil').split('/')[0];
