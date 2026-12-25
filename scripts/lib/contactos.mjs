// La gente de la persona: a quién le escribe, y a qué celular o correo. Vive en mis-cosas/contactos.md, un renglón por
// persona, para que ella la vea y la cambie, y no tenga que dictar dos veces el mismo teléfono.
//
// - Busca el programa: Claude pide «Luis» y recibe a Luis, no la lista completa.
// - De un archivo que exportó del celular entra solo lo que sirve para escribirle: nombre, celular y correo.

import fs from 'node:fs';
import path from 'node:path';
import { enUnaLinea, escribirSiCambio, leerKit, leerParaEscribir, leerTexto, plano } from './comun.mjs';
import { descifrar, leerHojas } from './leer-doc.mjs';
import { orden, rutaDe } from './lugares.mjs';
import { di } from './idiomas.mjs';
import { CORREO, deVcf, TELEFONO } from './tarjetas.mjs';
import { sinSignosRaros, telefonoEn } from './telefono.mjs';

const CORTESIA = new Set([
  'don',
  'dona',
  'senor',
  'senora',
  'sr',
  'sra',
  'srta',
  'doctor',
  'doctora',
  'dr',
  'dra',
  'profe',
  'mr',
  'mrs',
  'ms',
]);
const CABEZA = {
  es: '# Contactos\n\nUn renglón por persona: nombre · celular · correo · lo que quieras anotar. Se llena solo cuando le das a Atajo un teléfono o un correo con su nombre. Cámbialo cuando quieras.\n',
  en: '# Contacts\n\nOne line per person: name · phone · email · any note. It fills up when you give Atajo a phone or an email with a name. Change it any time.\n',
};

/** Un nombre en una línea, sin los signos que separan el renglón. */
const nombreLimpio = (t) =>
  enUnaLinea(t ?? '')
    .replace(/[·<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:()-]+|[\s,;:(-]+$/g, '')
    .slice(0, 80)
    .trim();

/** 'Luis Pérez 300 123 4567' o 'Megan <megan@x.com>' → { nombre, celular, correo }. */
export function separar(texto, indicativo) {
  const dicho = sinSignosRaros(texto);
  const correo = CORREO.exec(dicho)?.[0] ?? '';
  const resto = dicho.replace(correo, ' ');
  const celular = telefonoEn(resto, indicativo)
    .replace(/^\((?![^)]*\))/, '')
    .trim(); // «don Hernán (300 555 0143)»: el paréntesis no es del número
  return { nombre: nombreLimpio(resto.replace(celular, ' ').replace(/[()]/g, ' ')), celular, correo };
}

const enRenglon = ({ nombre, celular, correo, nota }) =>
  `- ${[nombre, celular, correo, nota].filter(Boolean).join(' · ')}`;
function deRenglon(linea) {
  const [nombre, ...lo] = linea
    .replace(/^[-*]\s+/, '')
    .split(/\s+·\s+/)
    .map((x) => x.trim());
  const correo = lo.find((x) => CORREO.test(x)) ?? '';
  const celular = lo.find((x) => x !== correo && TELEFONO.test(sinSignosRaros(x)) && !/[a-z]{3}/i.test(x)) ?? '';
  return { nombre, celular, correo, nota: lo.filter((x) => x !== correo && x !== celular).join(' · ') };
}

const archivo = (raiz) => rutaDe(raiz, 'contactos.md');
const leer = (raiz) =>
  fs.existsSync(archivo(raiz))
    ? leerParaEscribir(archivo(raiz))
        .replace(/^\uFEFF/, '')
        .replace(/\r\n/g, '\n')
    : CABEZA[orden(raiz) === 'en' ? 'en' : 'es'];

export function leerContactos(raiz) {
  try {
    return leerTexto(archivo(raiz))
      .split(/\r?\n/)
      .filter((l) => /^[-*]\s+\S/.test(l))
      .map(deRenglon);
  } catch {
    return [];
  }
}

const enPalabras = (t) =>
  plano(t)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
const ARTICULO = new Set(['el', 'la', 'los', 'las', 'al', 'the']);
/** Los que se llaman así. Uno que se llame igual le gana a los que se parecen. "El colegio" encuentra a "Colegio San José". */
export function buscarContacto(contactos, texto) {
  const dicho = enPalabras(texto);
  const hay = losQueDicen(contactos, dicho);
  const sin = dicho.filter((p) => !ARTICULO.has(p));
  // sin el artículo solo se mira el nombre: "el jefe" no es quien tiene anotado "jefe de Ana"
  return hay.length || !sin.length || sin.length === dicho.length
    ? hay
    : losQueDicen(
        contactos.map((c) => ({ ...c, nota: '' })),
        sin,
      );
}
function losQueDicen(contactos, dicho) {
  const pide = dicho.filter((p, i, l) => l.length === 1 || !CORTESIA.has(p));
  if (!pide.length) return [];
  const iguales = contactos.filter(
    (c) =>
      enPalabras(c.nombre)
        .filter((p) => !CORTESIA.has(p))
        .join(' ') === pide.join(' '),
  );
  if (iguales.length) return iguales;
  const terminaEn = (c, p) => /^\d{3,6}$/.test(p) && c.celular.replace(/\D/g, '').endsWith(p); // 'Carlos 2222', si hay dos Carlos
  return contactos.filter((c) => {
    const tiene = enPalabras(`${c.nombre} ${c.nota}`);
    return pide.every((p) => tiene.some((t) => t.startsWith(p)) || terminaEn(c, p));
  });
}

// Un negocio no se saluda por su primera palabra ("¡Hola, Panadería!")
const NEGOCIO =
  /^(?:[\d\W]|(?:el|la|los|las|mi|the|my|hotel|hostal|tienda|almacen|colegio|escuela|universidad|clinica|consultorio|hospital|banco|empresa|grupo|casa|cafe(?:teria)?|restaurante|panaderia|pasteleria|farmacia|drogueria|papeleria|taller|ferreteria|salon|gimnasio|iglesia|fundacion|inmobiliaria|oficina|distribuidora|comercial|edificio|conjunto|notaria|club|bar|estudio|studio|shop|store|school|bank|clinic|dental)$)/;
/** Cómo se le dice al saludar: "Ana Torres" → "Ana"; "Don Luis Pérez" → "don Luis". Si no se sabe (un negocio, "mi jefe"), ''. */
export function comoSaludar(nombre) {
  const [primera = '', segunda = ''] = nombreLimpio(nombre).split(' ');
  const plana = plano(primera).replace(/\.$/, '');
  if (CORTESIA.has(plana))
    return segunda && `${primera.length > 3 || plana === 'don' ? primera.toLowerCase() : primera} ${segunda}`;
  return /^\p{Lu}/u.test(primera) && !NEGOCIO.test(plana) ? primera : '';
}

export const SU_NOMBRE = /\[(?:(?:su|tu|el|first|their|your)\s+)?(?:nombre|name)\]/giu;
/** "¡Hola, [nombre]!" → "¡Hola, Ana!". A un negocio, o si no se sabe el nombre, "¡Hola!". */
export function aSuNombre(texto, nombre) {
  const saludo = comoSaludar(nombre);
  if (saludo) return texto.replace(SU_NOMBRE, () => saludo);
  const sin = texto.replace(new RegExp(`[ \\t]*,?[ \\t]*${SU_NOMBRE.source}`, 'giu'), '');
  return /^[\s,]/.test(sin) && !/^\s/.test(texto) ? sin.replace(/^[\s,]+(.)/u, (_, x) => x.toUpperCase()) : sin;
}

const orden_ = (a, b) => plano(deRenglon(a).nombre).localeCompare(plano(deRenglon(b).nombre), 'es');
/** El mismo dato, aunque uno traiga el indicativo o esté escrito distinto. */
const mismo = (a, b) =>
  /@/.test(a + b) ? plano(a) === plano(b) : a.replace(/\D/g, '').slice(-8) === b.replace(/\D/g, '').slice(-8);
/**
 * Agrega o completa. Lo que la persona escribió aparte en el archivo se queda igual.
 * - `pisar` (se lo dieron con el nombre): el dato nuevo le gana al que había, y el de antes queda anotado al lado.
 * - De un archivo, no: si dos se llaman igual y tienen datos distintos, son dos personas. Al usar el nombre se pregunta cuál.
 */
function poner(raiz, gente, { pisar }) {
  const lineas = leer(raiz).replace(/\s+$/, '').split('\n');
  const hechos = { nuevos: [], cambiaron: [], iguales: 0, tocayos: [], antes: [] };
  const tienen = new Map(); // de cada nombre, sus renglones
  const ubicar = (x) => {
    const k = plano(x.nombre);
    tienen.set(k, [...(tienen.get(k) ?? []), x]);
  };
  lineas.forEach((l, i) => {
    if (/^[-*]\s+\S/.test(l)) ubicar({ i, ...deRenglon(l) });
  });
  for (const dado of gente) {
    const c = { nombre: nombreLimpio(dado.nombre), celular: dado.celular ?? '', correo: dado.correo ?? '' };
    if (!c.nombre || !(c.celular || c.correo)) continue;
    const llamados = tienen.get(plano(c.nombre)) ?? [];
    const trae = ['celular', 'correo'].filter((k) => c[k]);
    const choca = (x) => trae.filter((k) => x[k] && !mismo(x[k], c[k]));
    const hay =
      llamados.find((x) => trae.some((k) => x[k] && mismo(x[k], c[k]))) ??
      (llamados.length === 1 && (pisar || (!choca(llamados[0]).length && /\s/.test(c.nombre))) ? llamados[0] : null);
    if (!hay) {
      ubicar({ i: lineas.length, ...c, nota: '' });
      lineas.push(enRenglon(c));
      hechos[llamados.length ? 'tocayos' : 'nuevos'].push(c.nombre);
      continue;
    }
    const cambia = trae.filter((k) => !hay[k] || (pisar && choca(hay).includes(k)));
    if (!cambia.length) {
      hechos.iguales++;
      continue;
    }
    for (const k of cambia) {
      if (hay[k]) {
        hechos.antes.push({ nombre: hay.nombre, dato: hay[k] });
        hay.nota = [`${di('antes', 'before')} ${hay[k]}`, hay.nota].filter(Boolean).join(' · ');
      }
      hay[k] = c[k];
    }
    lineas[hay.i] = enRenglon(hay);
    hechos.cambiaron.push(hay.nombre);
  }
  if (hechos.nuevos.length || hechos.cambiaron.length || hechos.tocayos.length) {
    const primera = lineas.findIndex((l) => /^[-*]\s+\S/.test(l));
    const gentes = lineas.filter((l) => /^[-*]\s+\S/.test(l)).sort(orden_);
    const resto = lineas.filter((l) => !/^[-*]\s+\S/.test(l));
    const antes = resto.slice(0, primera === -1 ? resto.length : primera);
    escribirSiCambio(
      archivo(raiz),
      `${[...antes, ...(antes.at(-1)?.trim() ? [''] : []), ...gentes, ...resto.slice(antes.length)].join('\n').replace(/\s+$/, '')}\n`,
    );
  }
  return hechos;
}

export const guardarContacto = (raiz, contacto) => poner(raiz, [contacto], { pisar: true });

/** A quién va: 'Luis', '300 123 4567' o 'Luis 300 123 4567'. `medio`: celular o correo. { nombre, valor, guardar }, o { nombre, falta, entre } si no se sabe. */
export function quienEs(raiz, texto, medio) {
  const dado = separar(texto, leerKit(raiz).enviar?.indicativo);
  if (dado[medio])
    return {
      nombre: dado.nombre,
      valor: dado[medio],
      guardar: dado.nombre ? { nombre: dado.nombre, [medio]: dado[medio] } : null,
    };
  const hay = buscarContacto(leerContactos(raiz), texto);
  // Si dos se llaman igual, se distinguen por cómo termina el número
  const distinto = (c) =>
    hay.some((x) => x !== c && plano(x.nombre) === plano(c.nombre))
      ? `${c.nombre} (${c.celular ? c.celular.replace(/\D/g, '').slice(-4) : c.correo})`
      : c.nombre;
  if (hay.length !== 1)
    return { nombre: nombreLimpio(texto), falta: hay.length ? 'cual' : 'persona', entre: hay.map(distinto) };
  return hay[0][medio]
    ? { nombre: hay[0].nombre, valor: hay[0][medio], guardar: null }
    : { nombre: hay[0].nombre, falta: 'dato' };
}

/** Lo mismo para Claude: si no se sabe, el error le dice qué preguntar. */
export function aQuien(raiz, texto, medio) {
  const quien = quienEs(raiz, texto, medio);
  if (!quien.falta) return quien;
  const { nombre, falta, entre } = quien;
  const que = medio === 'celular' ? di('el celular', 'a phone number') : di('el correo', 'an email address');
  const ejemplo =
    medio === 'celular' ? di('300 123 4567', '305 123 4567') : di('nombre@correo.com', 'name@example.com');
  if (falta === 'cual')
    throw new Error(
      di(
        `hay ${entre.length} que se llaman así: ${entre.slice(0, 6).join(', ')}${entre.length > 6 ? '…' : ''}. Pregunta cuál y repite con el nombre completo, o con esas cuatro cifras: --a 'Luis 4567'`,
        `there are ${entre.length} with that name: ${entre.slice(0, 6).join(', ')}${entre.length > 6 ? '…' : ''}. Ask which one and run it again with the full name, or with those four digits: --a 'Luis 4567'`,
      ),
    );
  throw new Error(
    di(
      `${falta === 'dato' ? `de ${nombre} no tengo ${que}` : `no tengo a ${nombre} en sus contactos`}. Pídeselo a la persona y repite con --a '${nombre} ${ejemplo}': queda guardado`,
      `${falta === 'dato' ? `I don't have ${que} for ${nombre}` : `I don't have ${nombre} in their contacts`}. Ask the person for it and run it again with --a '${nombre} ${ejemplo}': it gets saved`,
    ),
  );
}

// ---------- Los que exportó del celular, de Google o de Outlook ----------

/** Las filas de un CSV de Google Contacts o de Outlook, o de una hoja suya con nombre, celular y correo. */
export function deTabla([titulos = [], ...filas]) {
  const t = titulos.map((x) => plano(x));
  const la = (...son) => {
    for (const r of son) {
      const i = t.findIndex((x) => r.test(x));
      if (i !== -1) return i;
    }
    return -1;
  };
  const todas = (r) => t.map((x, i) => (r.test(x) ? i : -1)).filter((i) => i !== -1);
  const completo = la(/^(?:name|nombre completo|nombre y apellidos?|contacto|cliente|full name|display name|file as)$/);
  const pedazos = [
    la(/^(?:first name|given name|nombre|nombres|primer nombre)$/),
    la(/^(?:middle name|additional name|segundo nombre)$/),
    la(/^(?:last name|family name|apellidos?)$/),
  ].filter((i) => i !== -1);
  const empresa = la(/^(?:organization name|organization 1 - name|company|empresa|organizacion)$/);
  const celulares = [
    ...todas(/(?:mobile|movil|celular|whatsapp)/),
    ...todas(/(?:phone|telefono|tel\b).*(?:value|$)/),
  ].filter((i) => !/label|type|tipo/.test(t[i]));
  // Google dice cuál es cuál en la columna de al lado: "Phone 1 - Label" → Mobile
  const esMovil = (f, i) =>
    /mobile|movil|celular|cell|whatsapp|main|principal/.test(
      plano(f[t.indexOf(t[i].replace(/value$/, 'label'))] ?? ''),
    ) && /value$/.test(t[i]);
  const correos = todas(/(?:e-?mail|correo)/).filter((i) => !/label|type|tipo|display/.test(t[i]));
  if (completo === -1 && !pedazos.length)
    throw new Error(di('ese archivo no tiene una columna con el nombre', "that file doesn't have a column with names"));
  const primero = (f, son, vale) => {
    for (const i of son) {
      const v = vale.exec(f[i] ?? '')?.[0].trim();
      if (v) return v;
    }
    return '';
  };
  return filas.map((f) => ({
    nombre: (
      (completo !== -1 && f[completo]) ||
      pedazos
        .map((i) => f[i])
        .filter(Boolean)
        .join(' ') ||
      f[empresa] ||
      ''
    ).trim(),
    celular: primero(f, [...celulares.filter((i) => esMovil(f, i)), ...celulares], TELEFONO),
    correo: primero(f, correos, CORREO),
  }));
}

/** Pasa los de un archivo. No cambia los que ya tiene: solo agrega, o completa lo que faltaba. */
export function traerContactos(raiz, ruta) {
  const gente =
    path.extname(ruta).toLowerCase() === '.vcf'
      ? deVcf(descifrar(fs.readFileSync(ruta)).replace(/^\uFEFF/, ''))
      : deTabla(leerHojas(ruta)[0]?.filas ?? []);
  const sirven = gente.filter((c) => nombreLimpio(c.nombre) && (c.celular || c.correo));
  if (!sirven.length)
    throw new Error(
      di(
        'no encontré a nadie con nombre y celular o correo en ese archivo',
        "I couldn't find anyone with a name and a phone or email in that file",
      ),
    );
  return { ...poner(raiz, sirven, { pisar: false }), sinDatos: gente.length - sirven.length };
}
