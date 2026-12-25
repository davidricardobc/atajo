#!/usr/bin/env node
// Vuelve un borrador un archivo de verdad (Word, PDF o Excel), lo deja en entregas/ con buen nombre y lo abre.
// No necesita Office ni internet.
//
// Uso:
//   node scripts/entregar.mjs mis-cosas/clientes/optica-claro/contrato.md            Word
//   node scripts/entregar.mjs mis-cosas/proyectos/ventas/diciembre.csv               Excel
//   node scripts/entregar.mjs <borrador.md> --como pdf        también 'word,pdf' o excel (las tablas del borrador)
//        [--estilo apa]                                       un trabajo en normas APA: portada, letra, doble espacio, referencias
//        [--estilo cartel]                                    una hoja para pegar en la puerta o la nevera, con la letra más grande que quepa
//        [--letra grande]                                     el mismo documento, para quien ve poco
//        [--para 'Óptica Claro'] [--que 'contrato']           si no, salen de la carpeta y del nombre del borrador
//        [--sin-abrir]
//   node scripts/entregar.mjs ajustes --pie 'Camila Rojas · 300 123 4567' --logo bandeja/logo.png --color '#0e7c5b'
//                                                             cómo salen de ahí en adelante (--hoja carta o a4, --estilo apa o normal, --letra grande o normal)
//                                                             Sin decirle nada, abajo van su nombre y la fecha; con --pie '' no va ninguno
//
// - El nombre es el que vería quien lo recibe: «Cotización almuerzos - Inmobiliaria Otún.pdf». Si el borrador cambió, la versión de
//   antes pasa a entregas/anteriores/ y la nueva se queda con el nombre. Si la de antes está abierta en Word, o la persona la cambió
//   a mano, no se mueve, y la nueva dice «(versión 2)».
// - Lo que siga a <!-- solo para ti --> en el borrador no sale. Lo que esté [entre corchetes] sale en amarillo y se avisa.
// - Si una fila dice "Total" y no cuadra con lo que tiene encima, avisa. También si la persona cambió a mano la versión anterior.
// - Solo lee borradores de la carpeta de Atajo, y solo escribe en entregas/.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  encontrarRaiz,
  leerArgumentos,
  leerKit,
  leerTexto,
  cambiarAjustes,
  escribirSiCambio,
  deAUno,
  fechaHoy,
  rutaRelativa,
  lineaFirma,
  esEjecucionDirecta,
} from './lib/comun.mjs';
import { lugar, porDentro, rutaDe } from './lib/lugares.mjs';
import { esDeRed } from './lib/consola.mjs';
import { hojaDeAqui, region } from './lib/region.mjs';
import { nombreEsSecreto } from './lib/secretos.mjs';
import { VERDE, leerDocumento, soloTexto } from './lib/documento.mjs';
import { revisarDocumento, revisarTablas } from './lib/numeros.mjs';
import { comoCalcula } from './lib/consulta.mjs';
import { descifrar } from './lib/leer-doc.mjs';
import { aDocx, HOJAS, medida } from './lib/docx.mjs';
import { enApa } from './lib/apa.mjs';
import { aLaMedida } from './lib/cartel.mjs';
import { aPagina, comoCabe } from './lib/documento-html.mjs';
import { aXlsx, formulasDudosas, leerCsv } from './lib/xlsx.mjs';
import { conTotales, resolverTablas } from './lib/totales.mjs';
import { imprimirPdf } from './lib/imprimir.mjs';
import { esQuieta } from './lib/pagina-quieta.mjs';
import { abrirYa, enLaNube } from './lib/abrir.mjs';
import { leerPersona } from './lib/persona.mjs';
import { comoArchivo, comoSeLee, comoSeLlama, comoTitulo, paraNombre, tituloIngles } from './lib/nombres.mjs';
import { di } from './lib/idiomas.mjs';
import { dejarRastro } from './lib/rastro.mjs';

const TIPOS = { word: 'docx', pdf: 'pdf', excel: 'xlsx' };
const LETRA_GRANDE = 18 / 11; // 18 puntos: lo que se recomienda para quien ve poco
const NOMBRES = { docx: 'Word', pdf: 'PDF', xlsx: 'Excel' };

/** Un archivo de adentro de la carpeta de Atajo, siguiendo los enlaces, o un error que se entiende. */
export function deAdentro(raiz, archivo, extensiones) {
  const ruta = path.resolve(raiz, archivo);
  if (nombreEsSecreto(ruta))
    throw new Error(
      di('ese archivo guarda claves: no se convierte', "that file holds passwords or keys: I won't convert it"),
    );
  const lejos = esDeRed(ruta) && !esDeRed(path.resolve(raiz)); // a otro computador de la red no se va ni a mirar si está
  if (lejos || !fs.existsSync(ruta) || !fs.statSync(ruta).isFile())
    throw new Error(di(`no encuentro ${archivo}`, `I can't find ${archivo}`));
  const rel = path.relative(fs.realpathSync(raiz), fs.realpathSync(ruta));
  if (rel.startsWith('..') || path.isAbsolute(rel))
    throw new Error(
      di(
        `${archivo} está fuera de la carpeta de Atajo: cópialo primero a ${lugar(raiz, 'bandeja')}/`,
        `${archivo} is outside the Atajo folder: copy it to ${lugar(raiz, 'bandeja')}/ first`,
      ),
    );
  if (!extensiones.includes(path.extname(ruta).toLowerCase()))
    throw new Error(
      di(
        `de "${path.extname(ruta) || 'sin extensión'}" no sé: usa ${extensiones.join(', ')}`,
        `I don't handle "${path.extname(ruta) || 'no extension'}": use ${extensiones.join(', ')}`,
      ),
    );
  return ruta;
}

const tipoDeImagen = (ruta) =>
  ({ '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.gif': 'gif' })[path.extname(ruta).toLowerCase()];
function leerImagen(ruta) {
  const tipo = tipoDeImagen(ruta);
  const datos = tipo && fs.existsSync(ruta) ? fs.readFileSync(ruta) : null;
  return datos && medida(datos) ? { datos, tipo } : null;
}
const logoDe = (raiz) =>
  ['png', 'jpg', 'jpeg', 'gif'].map((x) => rutaDe(raiz, `perfil/logo.${x}`)).find((x) => fs.existsSync(x));

/** ¿El texto está en inglés? Para "Page 1 of 2". */
const enIngles = (t) =>
  (t.match(/\b(?:the|and|of|for|with|you|your|is|to)\b/gi)?.length ?? 0) >
  (t.match(/\b(?:el|la|los|las|de|que|para|con|en|y)\b/gi)?.length ?? 0);

/** De quién y qué es, según dónde está el borrador: clientes/optica-claro/propuesta-v2.md → ['optica-claro', 'propuesta', 2] */
export function deDonde(raiz, ruta) {
  const pedazos = porDentro(rutaRelativa(raiz, ruta)).split('/');
  const base = pedazos
    .at(-1)
    .replace(/\.[^.]+$/, '')
    .replace(/^\d{4}-\d{2}-\d{2}-/, '');
  const version = Number(/-v(\d{1,3})$/.exec(base)?.[1] ?? 0);
  const para = ['clientes', 'proyectos'].includes(pedazos[0]) && pedazos.length > 2 ? pedazos[1] : '';
  return [para, base.replace(/-v\d{1,3}$/, ''), version];
}

const REGISTRO = (raiz) => path.join(raiz, '.atajo', 'entregas.json');
function leerRegistro(raiz) {
  try {
    return JSON.parse(leerTexto(REGISTRO(raiz))) ?? {};
  } catch {
    return {};
  }
}
function guardarRegistro(raiz, hechas) {
  fs.mkdirSync(path.dirname(REGISTRO(raiz)), { recursive: true });
  escribirSiCambio(REGISTRO(raiz), `${JSON.stringify(hechas, null, 1)}\n`);
}
const huellaDe = (datos) => crypto.createHash('sha1').update(datos).digest('hex');

/** Lo que la persona cambió a mano después de recibirlo: rehacerlo desde el borrador viejo le borraría sus cambios. */
function cambiadasAMano(raiz, asunto) {
  const { archivos = {} } = leerRegistro(raiz)[asunto] ?? {};
  return Object.entries(archivos)
    .filter(([nombre, huella]) => {
      try {
        return huellaDe(fs.readFileSync(path.join(rutaDe(raiz, 'entregas'), nombre))) !== huella;
      } catch {
        return false;
      }
    })
    .map(([nombre]) => nombre);
}

const sinExt = (f) => f.slice(0, -path.extname(f).length || undefined);
const CON_VERSION = /^(.*) \((?:versión|version) (\d+)\)$/u;
const conVersion = (nombre, v) => (CON_VERSION.test(nombre) ? nombre : `${nombre} (${di('versión', 'version')} ${v})`);
const deAntes = (asunto) => new RegExp(`^\\d{4}-\\d{2}-\\d{2}-${asunto}-v(\\d+)$`); // como salían hasta la 0.5: 2026-12-04-optica-contrato-v1
const hayEn = (carpeta) => (fs.existsSync(carpeta) ? fs.readdirSync(carpeta) : []);
const igual = (a, b) => a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase();

/** Qué versión es: la misma si el borrador no cambió, la siguiente si cambió. Mira también la carpeta: el registro se puede perder. */
function queVersion(raiz, asunto, nombre, huella, desde) {
  const ultima = leerRegistro(raiz)[asunto];
  if (ultima?.huella === huella) return { v: ultima.v, base: ultima.base, dia: ultima.dia ?? ultima.base.slice(0, 10) };
  const enDisco = [...hayEn(rutaDe(raiz, 'entregas')), ...hayEn(rutaDe(raiz, 'entregas/anteriores'))]
    .map(sinExt)
    .map((s) => {
      const [, limpio, n] = CON_VERSION.exec(s) ?? [];
      return Number(deAntes(asunto).exec(s)?.[1] ?? (limpio && igual(limpio, nombre) ? n : igual(s, nombre) ? 1 : 0));
    });
  const hay = Math.max(0, ultima?.v ?? 0, ...enDisco);
  return { v: hay ? hay + 1 : Math.max(1, desde), dia: fechaHoy() };
}

/** Las versiones de antes pasan a anteriores/. La que esté abierta en Word o la que la persona cambió a mano se queda. Devuelve cuántas pasaron. */
function guardarAnteriores(raiz, asunto, v, aMano) {
  const [carpeta, otra] = [rutaDe(raiz, 'entregas'), rutaDe(raiz, 'entregas/anteriores')];
  const ultima = leerRegistro(raiz)[asunto];
  const viejas = hayEn(carpeta).filter(
    (f) =>
      !aMano.includes(f) && (f in (ultima?.archivos ?? {}) || Number(deAntes(asunto).exec(sinExt(f))?.[1] ?? v) < v),
  );
  return viejas.filter((f) => {
    const [nombre, ext] = [
      deAntes(asunto).test(sinExt(f)) ? sinExt(f) : conVersion(sinExt(f), ultima.v),
      path.extname(f),
    ];
    let a = path.join(otra, `${nombre}${ext}`);
    for (let n = 2; fs.existsSync(a); n++) a = path.join(otra, `${nombre} ${n}${ext}`);
    try {
      fs.mkdirSync(otra, { recursive: true });
      fs.renameSync(path.join(carpeta, f), a);
      return true;
    } catch {
      return false;
    }
  }).length;
}

/** El nombre con que lo ve quien lo recibe: «Cotización almuerzos - Inmobiliaria Otún», con las tildes del documento. */
function comoSale({ asunto, a, q, para, que, cliente, ingles }, texto) {
  const dicho = (x, corto) => (x && x !== corto && paraNombre(x) === corto ? x.trim() : '');
  const enSuIdioma = ingles ? tituloIngles : (x) => x;
  const cosa = dicho(que, q) ? comoTitulo(que, texto) : enSuIdioma(comoSeLee(q, texto));
  const quien = a && (dicho(para, a) || (cliente ? comoSeLlama(a, texto) : enSuIdioma(comoSeLee(a, texto))));
  return comoArchivo(asunto === q ? cosa : asunto === a ? quien : `${cosa} - ${quien}`).replace(CON_VERSION, '$1');
}

/** Las tablas de un borrador como hojas de Excel, cada una con el título que tiene encima. */
function hojasDe(doc) {
  const hojas = [];
  let nombre = '';
  for (const b of doc.bloques) {
    if (b.t === 'titulo') nombre = soloTexto(b.en);
    if (b.t === 'tabla' && !b.firmas)
      hojas.push({ nombre: nombre || doc.titulo, filas: b.filas.map((f) => f.map((en) => soloTexto(en).trim())) });
  }
  return hojas;
}

/** Hace los archivos. Devuelve { archivos, avisos, titulo }: rutas dentro de Atajo y lo que hay que contarle a la persona. */
export function entregar(raiz, archivo, { como = '', para, que, estilo, letra } = {}) {
  const ruta = deAdentro(raiz, archivo, ['.md', '.txt', '.csv', '.html']);
  const extension = path.extname(ruta).toLowerCase();
  const pedidos = (como || (extension === '.csv' ? 'excel' : extension === '.html' ? 'pdf' : 'word'))
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  const tipos = [...new Set(pedidos.map((x) => TIPOS[x] ?? (Object.values(TIPOS).includes(x) ? x : null)))];
  if (tipos.includes(null))
    throw new Error(
      di(`--como puede ser word, pdf o excel, no "${como}"`, `--como can be word, pdf, or excel, not "${como}"`),
    );
  if (extension === '.csv' && tipos.some((t) => t !== 'xlsx'))
    throw new Error(
      di(
        'un .csv sale en Excel. Para Word o PDF, pon la tabla en un borrador .md',
        'a .csv comes out in Excel. For Word or PDF, put the table in a .md draft',
      ),
    );
  if (
    extension === '.html' &&
    (tipos.some((t) => t !== 'pdf') || porDentro(rutaRelativa(raiz, ruta)).startsWith('bandeja/'))
  )
    throw new Error(
      di(
        'una página .html de Atajo sale en PDF. Para Word, escribe el borrador en .md',
        'an Atajo .html page comes out as PDF. For Word, write the draft in .md',
      ),
    );

  const kit = leerKit(raiz);
  const ajustes = kit.documentos ?? {};
  const logo = logoDe(raiz);
  const texto = descifrar(fs.readFileSync(ruta)); // lo que guarda Excel o el Bloc de notas no siempre es UTF-8
  if (extension === '.html' && !esQuieta(texto))
    throw new Error(
      di(
        'esa página corre un programa o trae algo de otra parte. Déjala solo con texto, estilos adentro e imágenes en data:, o escribe el borrador en .md',
        'that page runs a program or pulls in something from elsewhere. Keep it to text, styles inside the page and data: images, or write the draft in .md',
      ),
    );
  if (estilo !== undefined && !['apa', 'cartel', 'normal'].includes(estilo))
    throw new Error(di('--estilo puede ser apa, cartel o normal', '--estilo can be apa, cartel (a sign) or normal'));
  if (letra !== undefined && !['grande', 'normal'].includes(letra))
    throw new Error(di('--letra puede ser grande o normal', '--letra can be grande (large) or normal'));
  const apa = (estilo ?? ajustes.estilo) === 'apa';
  const grande = !apa && estilo !== 'cartel' && (letra ?? ajustes.letra) === 'grande';
  const suColor = /^#?[0-9a-f]{6}$/i.test(ajustes.color ?? '') ? ajustes.color.replace('#', '') : '';
  const ajuste = {
    hoja: ajustes.hoja === 'a4' || ajustes.hoja === 'carta' ? ajustes.hoja : hojaDeAqui(),
    color: suColor || VERDE,
  };
  // La huella es la de siempre: actualizar Atajo no le saca una versión nueva al mismo borrador
  const huella = huellaDe(
    JSON.stringify([
      texto,
      { ...ajuste, color: suColor || '1f2937', pie: [ajustes.pie, lineaFirma(kit)].filter(Boolean).join(' · ') },
      ...(apa ? ['apa'] : estilo === 'cartel' ? ['cartel'] : grande ? ['grande'] : []),
      logo ? fs.statSync(logo).mtimeMs : 0,
    ]),
  );
  const [dePara, deQue, version] = deDonde(raiz, ruta);
  const [a, q] = [paraNombre(para ?? dePara), paraNombre(que ?? deQue) || 'documento'];
  const cabe = (x, y) => x.split('-').every((p) => y.split('-').includes(p)); // sin repetir: carta-colegios + carta-presentacion-colegios, publisher-quote + quote
  const asunto = !a || cabe(a, q) ? q : cabe(q, a) ? a : `${a}-${q}`;

  const leido = extension === '.csv' || extension === '.html' ? null : leerDocumento(texto);
  const { doc, avisos: deApa } = leido && apa ? enApa(leido) : { doc: leido, avisos: [] };
  const filas = extension === '.csv' ? leerCsv(texto) : null;
  if (doc && !doc.bloques.length) throw new Error(di('el borrador está vacío', 'the draft is empty'));
  const hojas = (filas ? [{ nombre: que ?? deQue.replace(/-/g, ' '), filas }] : doc ? hojasDe(doc) : []).map((h) => ({
    ...h,
    filas: conTotales(h.filas).filas,
  }));
  const cuentas = doc ? resolverTablas(doc) : { vacias: [], sueltas: [] }; // en un Word o un PDF no hay fórmulas: van las cifras
  if (tipos.includes('xlsx') && !hojas.length)
    throw new Error(di('ese borrador no tiene tablas para pasar a Excel', 'that draft has no tables to put in Excel'));

  const cartel =
    doc && estilo === 'cartel'
      ? aLaMedida(
          doc,
          HOJAS[ajuste.hoja].map((x) => x / 20),
        )
      : null;

  const ingles = doc && enIngles(texto);
  const { nombre, conocida } = leerPersona(raiz);
  const opciones = {
    ...ajuste,
    apa,
    cartel,
    escala: grande ? LETRA_GRANDE : 1,
    logo: logo ? leerImagen(logo) : null,
    autor: conocida ? nombre : '',
    titulo: doc?.titulo ?? deQue,
    idioma: region(ingles ? 'en' : 'es'),
    dice: ingles ? { pagina: 'Page', de: 'of' } : { pagina: 'Página', de: 'de' },
    imagen: (r) => {
      try {
        return /^[a-z][\w+.-]*:/i.test(r) && !/^[a-z]:[\\/]/i.test(r)
          ? null
          : leerImagen(
              deAdentro(raiz, path.resolve(path.dirname(ruta), decodeURI(r)), ['.png', '.jpg', '.jpeg', '.gif']),
            );
      } catch {
        return null;
      }
    },
  };

  const deCliente = porDentro(rutaRelativa(raiz, ruta)).startsWith('clientes/') && Boolean(dePara);
  const nombreFinal = comoSale(
    { asunto, a, q, para, que, cliente: deCliente || Boolean(para), ingles: doc ? ingles : di(false, true) },
    texto,
  );
  const aMano = cambiadasAMano(raiz, asunto);
  const cual = queVersion(raiz, asunto, nombreFinal, huella, version);
  const dia =
    ajustes.pie === ''
      ? ''
      : new Date(`${cual.dia}T12:00`).toLocaleDateString(opciones.idioma, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
  opciones.pie = cartel
    ? (ajustes.pie ?? '')
    : [ajustes.pie ?? opciones.autor, dia, lineaFirma(kit)].filter(Boolean).join(' · ');
  const titulo = comoTitulo(doc?.titulo || (que ?? deQue).replace(/-/g, ' '), texto);
  const suyo = para ? comoSeLlama(paraNombre(para), `${para}\n${texto}`) : deCliente ? comoSeLlama(dePara, texto) : '';
  const carpeta = rutaDe(raiz, 'entregas');
  const esta = (tipo) => Boolean(cual.base) && fs.existsSync(path.join(carpeta, `${cual.base}.${tipo}`));
  const avisos = cual.base
    ? []
    : aMano
        .map((x) => `${lugar(raiz, 'entregas')}/${x}`)
        .map((en) =>
          di(
            `Ojo: ${en} se cambió a mano después de hacerlo. Léelo (node scripts/bandeja.mjs leer '${en}'), pasa esos cambios al borrador y hazlo de nuevo, para que no se pierdan.`,
            `Heads up: ${en} was changed by hand after it was made. Read it (node scripts/bandeja.mjs leer '${en}'), move those changes into the draft, and make it again so they don't get lost.`,
          ),
        );
  // Se hacen aparte y pasan a su puesto cuando están completos: si algo falla a mitad de camino, lo de antes sigue donde estaba
  fs.mkdirSync(path.join(raiz, '.atajo'), { recursive: true });
  const aparte = fs.mkdtempSync(path.join(raiz, '.atajo', 'haciendo-'));
  let archivos = [];
  try {
    const hechos = new Map();
    const hacer = (tipo) => {
      if (hechos.has(tipo)) return;
      const salida = path.join(aparte, `documento.${tipo}`);
      if (esta(tipo)) hechos.set(tipo, '');
      else if (tipo !== 'pdf') {
        fs.writeFileSync(salida, tipo === 'docx' ? aDocx(doc, opciones) : aXlsx(hojas, opciones));
        hechos.set(tipo, salida);
      } else if (imprimirPdf(doc ? aPagina(doc, opciones) : texto, salida)) hechos.set(tipo, salida);
      else {
        if (!doc)
          throw new Error(
            di(
              'no encontré un navegador para hacer el PDF: abre la página e imprímela en PDF',
              "I couldn't find a browser to make the PDF: open the page and print it to PDF",
            ),
          );
        avisos.push(
          di(
            'No encontré Edge ni Chrome para hacer el PDF: quedó en Word, y desde ahí se guarda como PDF.',
            "I couldn't find Edge or Chrome to make the PDF: it came out in Word, and you can save it as PDF from there.",
          ),
        );
        hacer('docx');
      }
    };
    tipos.forEach(hacer);
    archivos = deAUno(raiz, () => {
      fs.mkdirSync(carpeta, { recursive: true });
      const ahora = queVersion(raiz, asunto, nombreFinal, huella, version); // otra sesión pudo sacar el mismo mientras tanto
      let { base, v } = ahora;
      if (!base) {
        if (guardarAnteriores(raiz, asunto, v, aMano))
          avisos.push(
            di(
              `La versión anterior pasó a ${lugar(raiz, 'entregas/anteriores')}/: la buena es esta.`,
              `The previous version moved to ${lugar(raiz, 'entregas/anteriores')}/: this is the current one.`,
            ),
          );
        const tomado = (x) => hayEn(carpeta).some((n) => igual(sinExt(n), x));
        base = nombreFinal;
        while (tomado(base)) {
          v = Math.max(2, base === nombreFinal ? v : v + 1);
          base = conVersion(nombreFinal, v);
        }
        if (base !== nombreFinal)
          avisos.push(
            di(
              `Ya había un «${nombreFinal}» que no moví (lo cambió a mano o está abierto): este se llama «${base}».`,
              `There was already a "${nombreFinal}" that I didn't move (changed by hand, or open): this one is called "${base}".`,
            ),
          );
      }
      const rutas = [...hechos].map(([tipo, de]) => {
        const a = path.join(carpeta, `${base}.${tipo}`);
        if (de && !fs.existsSync(a))
          try {
            fs.renameSync(de, a);
          } catch {
            fs.copyFileSync(de, a, fs.constants.COPYFILE_EXCL);
          } // de un disco a otro, o con el antivirus mirándolo
        return a;
      });
      const hechas = leerRegistro(raiz);
      hechas[asunto] = {
        base,
        v,
        dia: ahora.dia,
        huella,
        titulo, // para mostrarla en el tablero
        nombre: comoSeLee(asunto, texto), // si otra se titula igual: dos cartas con el mismo membrete
        para: suyo && !cabe(paraNombre(suyo), paraNombre(titulo)) ? suyo : undefined, // dos «Cotización» de clientes distintos no se ven iguales
        de: rutaRelativa(raiz, ruta), // el borrador: si pide un cambio, Claude ya sabe dónde se hace
        archivos: {
          ...Object.fromEntries(rutas.map((x) => [path.basename(x), huellaDe(fs.readFileSync(x))])),
          ...(ahora.base && hechas[asunto]?.archivos),
        },
      };
      guardarRegistro(raiz, hechas);
      return rutas;
    });
  } finally {
    try {
      fs.rmSync(aparte, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch {
      /* queda en .atajo/ */
    }
  }
  avisos.push(...deApa);
  if (doc?.faltan.length)
    avisos.push(
      di(
        `Falta llenar, va en amarillo: ${doc.faltan.slice(0, 8).join(', ')}${doc.faltan.length > 8 ? ` y ${doc.faltan.length - 8} más` : ''}.`,
        `Still to fill in, highlighted in yellow: ${doc.faltan.slice(0, 8).join(', ')}${doc.faltan.length > 8 ? ` and ${doc.faltan.length - 8} more` : ''}.`,
      ),
    );
  if (doc?.corte)
    avisos.push(
      di(
        `Lo que sigue a «${doc.corte}» no salió: lo tomé como notas para la persona. Si sí iba, quita esa marca y hazlo de nuevo.`,
        `What comes after «${doc.corte}» was left out: I took it as notes for the person. If it should be there, remove that mark and make it again.`,
      ),
    );
  if (cartel?.sobra)
    avisos.push(
      di(
        'Tiene mucho texto para un cartel de una hoja: acórtalo, o hazlo con --letra grande.',
        "That's a lot of text for a one page sign: shorten it, or make it with --letra grande.",
      ),
    );
  if (
    doc &&
    !cartel &&
    tipos.includes('pdf') &&
    comoCabe(doc, ajuste.hoja, apa, apa ? 12 : 10.5 * opciones.escala).apretada
  )
    avisos.push(
      di(
        'Una tabla tiene demasiadas columnas para una hoja: en el PDF está completa, pero muy apretada. Ofrécele el Excel, o partirla en dos.',
        'One table has too many columns for a page: the PDF has all of it, but very cramped. Offer the Excel, or splitting it in two.',
      ),
    );
  const { sumas, dudas } = doc ? revisarDocumento(doc) : filas ? revisarTablas([filas]) : { sumas: [], dudas: [] };
  if (tipos.includes('xlsx'))
    for (const d of [...dudas, ...formulasDudosas(hojas.map((h) => h.filas))])
      avisos.push(di(`Ojo: ${d}.`, `Check this: ${d}.`));
  const enExcel = archivos.find((x) => x.endsWith('.xlsx'));
  const totales = enExcel ? comoCalcula(enExcel, { soloTotales: true }) : [];
  if (totales.length)
    avisos.push(
      di(
        `Los totales quedaron con fórmula: ${totales.slice(0, 5).join('; ')}${totales.length > 5 ? '…' : ''}.`,
        `The totals are formulas: ${totales.slice(0, 5).join('; ')}${totales.length > 5 ? '…' : ''}.`,
      ),
    );
  avisos.push(...cuentas.vacias, ...(tipos.some((x) => x !== 'xlsx') ? cuentas.sueltas : []));
  for (const m of sumas)
    avisos.push(
      di(
        `Ojo con la suma: ${m}. Arréglalo en el borrador antes de mandarlo.`,
        `Check the total: ${m}. Fix it in the draft before sending it.`,
      ),
    );
  return { archivos, avisos, titulo };
}

/** Guarda cómo salen los documentos de ahí en adelante. */
function ajustar(raiz, { pie, color, logo, hoja, estilo, letra }) {
  const dice = [];
  if (color !== undefined && !/^#?[0-9a-f]{6}$/i.test(color))
    throw new Error(di('el color va así: #0e7c5b', 'the color goes like this: #0e7c5b'));
  if (hoja !== undefined && !['carta', 'a4'].includes(hoja))
    throw new Error(di('--hoja puede ser carta o a4', '--hoja can be carta (letter) or a4'));
  if (estilo !== undefined && !['apa', 'normal'].includes(estilo))
    throw new Error(di('--estilo puede ser apa o normal', '--estilo can be apa or normal'));
  if (letra !== undefined && !['grande', 'normal'].includes(letra))
    throw new Error(di('--letra puede ser grande o normal', '--letra can be grande (large) or normal'));
  if (logo !== undefined) {
    const de = deAdentro(raiz, logo, ['.png', '.jpg', '.jpeg', '.gif']);
    if (!leerImagen(de))
      throw new Error(
        di('no pude leer ese logo: usa un PNG o un JPG', "I couldn't read that logo: use a PNG or a JPG"),
      );
    const a = rutaDe(raiz, `perfil/logo${path.extname(de).toLowerCase()}`);
    const antes = logoDe(raiz);
    if (antes && antes !== a) fs.renameSync(antes, `${antes}.anterior`);
    fs.copyFileSync(de, a);
    dice.push(di('el logo', 'logo'));
  }
  const documentos = {};
  if (pie !== undefined) {
    documentos.pie = pie.trim();
    dice.push(di('el pie de página', 'footer'));
  }
  if (color !== undefined) {
    documentos.color = `#${color.replace('#', '').toLowerCase()}`;
    dice.push(di('el color', 'color'));
  }
  if (hoja !== undefined) {
    documentos.hoja = hoja;
    dice.push(di('el tamaño de la hoja', 'paper size'));
  }
  if (estilo !== undefined) {
    documentos.estilo = estilo;
    dice.push(di('el estilo', 'style'));
  }
  if (letra !== undefined) {
    documentos.letra = letra;
    dice.push(di('el tamaño de la letra', 'letter size'));
  }
  if (!dice.length)
    throw new Error(
      di(
        'dime qué cambiar: --pie, --logo, --color, --hoja, --estilo o --letra',
        'tell me what to change: --pie, --logo, --color, --hoja, --estilo, or --letra',
      ),
    );
  cambiarAjustes(raiz, (a) => ({ ...a, documentos: { ...a.documentos, ...documentos } }));
  return di(
    `Guardado: ${dice.join(', ')}. Así salen los documentos de aquí en adelante.`,
    `Saved: ${dice.join(', ')}. Documents will look like this from now on.`,
  );
}

async function principal() {
  encontrarRaiz([process.cwd()]); // para que hasta un error en las opciones salga en su idioma
  const { banderas, posicionales } = leerArgumentos(process.argv.slice(2), {
    sinValor: ['sin-abrir'],
    conValor: ['como', 'para', 'que', 'pie', 'color', 'logo', 'hoja', 'estilo', 'letra'],
  });
  const raiz = encontrarRaiz([process.cwd()]);
  if (!raiz) throw new Error(di('no encontré la carpeta de Atajo', "I couldn't find the Atajo folder"));
  const [archivo] = posicionales;
  if (archivo === 'ajustes') return console.log(deAUno(raiz, () => ajustar(raiz, banderas)));
  if (!archivo)
    throw new Error(
      di(
        'falta el borrador. Uso: node scripts/entregar.mjs <borrador.md> --como pdf',
        'the draft is missing. Use: node scripts/entregar.mjs <draft.md> --como pdf',
      ),
    );
  const primera = !fs.existsSync(path.join(raiz, '.atajo', 'entregas.json'));
  const { archivos, avisos, titulo } = entregar(raiz, archivo, banderas);
  dejarRastro(
    raiz,
    di(
      `Quedó listo «${titulo}»: ${archivos.map((a) => rutaRelativa(raiz, a)).join(', ')}`,
      `Ready, "${titulo}": ${archivos.map((a) => rutaRelativa(raiz, a)).join(', ')}`,
    ),
  );
  for (const a of archivos)
    console.log(
      di(
        `Listo: ${rutaRelativa(raiz, a)} (${NOMBRES[path.extname(a).slice(1)]})`,
        `Ready: ${rutaRelativa(raiz, a)} (${NOMBRES[path.extname(a).slice(1)]})`,
      ),
    );
  for (const a of avisos) console.log(a);
  if (enLaNube()) {
    const { elSuyo, enlaceDe } = await import('./lib/nube.mjs');
    const va = elSuyo(raiz);
    if (va)
      console.log(
        di(
          `Dale este enlace, que abre cuando termine tu respuesta: ${enlaceDe(va.repo, rutaRelativa(raiz, archivos[0]))}`,
          `Give them this link, which opens once your answer ends: ${enlaceDe(va.repo, rutaRelativa(raiz, archivos[0]))}`,
        ),
      );
  }
  if (!banderas['sin-abrir'] && (await abrirYa(archivos[0])) && process.env.ATAJO_ABRIR_SIMULAR !== '1')
    console.log(di('Se está abriendo en su computador.', "It's opening on their computer."));
  console.log(di('(Ya quedó en el diario.)', '(Already in the diary.)'));
  if (primera && !leerKit(raiz).documentos && !['apa', 'cartel'].includes(banderas.estilo))
    console.log(
      di(
        "Abajo ya van su nombre y la fecha. Ofrécele una vez ponerle también su teléfono, su logo y su color: node scripts/entregar.mjs ajustes --pie 'Nombre · teléfono' --logo bandeja/logo.png --color '#0e7c5b'",
        `Their name and the date are already at the bottom. Offer once to add their phone, logo and color too: node scripts/entregar.mjs ajustes --pie 'Name · phone' --logo ${lugar(raiz, 'bandeja')}/logo.png --color '#0e7c5b'`,
      ),
    );
  return undefined;
}

if (esEjecucionDirecta(import.meta.url))
  principal().catch((e) => {
    console.error(di(`No pude: ${e.message}`, `I couldn't: ${e.message}`));
    process.exit(1);
  });
