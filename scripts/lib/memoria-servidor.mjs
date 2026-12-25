// La página de /memoria: todo lo que Atajo sabe de la persona, con botones para corregir, pausar o borrar.
//
// Las defensas comunes (solo 127.0.0.1, Host, Origin, CSP) están en servidor-local.mjs. Las de aquí:
// - Se cambia por id, nunca por ruta: el servidor busca la cosa en la lista y sabe en qué archivo está.
// - El id sale del texto: si el archivo cambió mientras la página estaba abierta, no se toca nada.
// - Sus archivos no se tocan desde aquí: se señalan en su carpeta, o ella dice cuál no quiere que se lea.
// - Lo borrado se guarda solo en la memoria de este proceso, para Deshacer. Al cerrar la página no queda copia (olvido.mjs).
// - Los datos piden la llave que trae la dirección que abre Atajo.
// - Se apaga sola tras una hora sin uso.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { esLaMisma, GRUPOS, MANUAL, SECCIONES, leerMemoria, cambiar, volverAtras } from './memoria.mjs';
import { raices, repite } from './iguales.mjs';
import { olvidar } from './olvido.mjs';
import { crearServidorLocal, enviarJson, estaticosDe } from './servidor-local.mjs';
import { apagarSinUso, huella } from './pagina-local.mjs';
import { loQueLee } from './a-mano.mjs';
import { mostrarEnCarpeta } from './abrir.mjs';
import { apartar } from './bandeja.mjs';
import { deAUno, enUnaLinea, leerKit, leerTexto } from './comun.mjs';
import { di, hablarComo } from './idiomas.mjs';
import { lugar, rutaDe } from './lugares.mjs';
import { datosDe, enSuTrato, quienEs } from './persona.mjs';
import { dondeSale, leerSuMundo, palabrasDe } from './red-persona.mjs';
import { corto } from './renglon.mjs';
import { leerListas } from './semana.mjs';
import { mensajes } from './tablero.mjs';

const MAX_DESHACER = 50;

const TEXTOS = {
  es: {
    titulo: 'Lo que Atajo sabe de ti',
    titulo_de: 'Lo que Atajo sabe de {nombre}',
    cuenta: '{n} cosas',
    buscar: 'Buscar',
    nada: 'Nada con esas palabras.',
    vacio: 'Todavía no sabe nada de ti. Escríbele «empecemos» y vuelve.',
    deshacer: 'Deshacer',
    error: 'No se pudo: {porque}',
    cambio: 'Eso cambió por fuera mientras mirabas. Aquí ya está lo de ahora.',
    sin_conexion: 'La página se cerró. Para abrirla otra vez, escríbele «¿qué sabes de mí?».',
    sin_llave: 'Esta página se abre escribiéndole a Atajo «¿qué sabes de mí?».',
    queda: 'También está escrito en {donde}.',
    acciones: {
      corregir: 'Corregir',
      pausar: 'Pausar',
      borrar: 'Borrar',
      reactivar: 'Volver a usar',
      mostrar: 'Ver en la carpeta',
      'no-leer': 'Que no lo lea',
      'si-leer': 'Que lo lea otra vez',
    },
    guardar: 'Guardar',
    cancelar: 'Cancelar',
    hecho: {
      corregir: 'Corregido.',
      pausar: 'En pausa: ya no la usa.',
      borrar: 'Borrado.',
      reactivar: 'De vuelta: la usa otra vez.',
      deshacer: 'Quedó como estaba.',
      mostrar: 'Te lo señalé en su carpeta.',
      'no-leer': 'Listo: no lo lee más. Sigue en tu carpeta.',
      'si-leer': 'Listo: lo lee otra vez.',
    },
    sale: 'Sale en {x}.',
    pendientes: ['1 cosa por hacer', '{n} cosas por hacer'],
    carpeta: 'Tiene su carpeta.',
    aparte: 'Le dijiste que no lo lea.',
    con_claves: 'No lo abre: por el nombre, guarda claves.',
    pide_clave: 'Pide clave. Cuando le preguntes por él, sale una ventana para que la escribas.',
    lo_ultimo: 'Lee lo último:',
    por_nombre: 'Solo sabe que está: le pediste no leer tus archivos al empezar.',
    cuando_toca: 'Lo abre si lo que pides está ahí.',
    nunca: 'Nunca sin preguntarte',
    texto: 'Texto',
    detalle: 'Detalle (lo lee cuando lo necesita)',
    ver: 'Ver completa',
    ver_archivo: 'Ver lo que lee',
    esta_en: 'Está escrito en {donde}.',
    desde: 'desde el {fecha}',
    veces: 'la pediste {n} veces',
    fallos: 'no se cumplió {n} veces, y se avisó',
    parecida: 'Dice casi lo mismo que otra:',
    grupos: {
      hablar: ['Cómo te habla', 'Cómo quieres las respuestas y cómo escribe por ti.'],
      reglas: ['Reglas que le diste', 'Las lee cada vez que abres. Pocas y claras se cumplen mejor.'],
      solas: ['Reglas que se revisan solas', 'Un programa mira si se cumplieron, sin gastar de tu plan.'],
      persona: ['Quién eres y qué haces', 'Si cambió algo grande, escríbele «refresca mi perfil».'],
      datos: [
        'Lo que hoy es así',
        'Precios, fechas y otras cosas que cambian. Las tiene en cuenta en cada conversación.',
      ],
      gente: [
        'Tu gente',
        'Sale de tus contactos, de tus pendientes, de las carpetas de tus clientes y de tus archivos.',
      ],
      mensajes: ['Tus mensajes listos', 'Los que mandas seguido. Si cambia un precio, díselo y los corrige.'],
      archivos: ['Tus archivos que lee', 'No guarda copia de lo que dicen: si cambias un precio ahí, ya lo sabe.'],
      skills: ['Lo que le enseñaste a hacer', 'Lo armaste con Atajo. Para cambiarlo, pídeselo.'],
      claude: [
        'Lo que Claude guardó por su cuenta',
        'Notas que Claude Code toma solo, sin preguntarte. Revísalas de vez en cuando.',
      ],
      pausa: ['En pausa', 'Atajo no lee ni usa nada de esto.'],
    },
    ademas: 'Aparte tienes {x}. Son archivos tuyos: están en la carpeta {donde}.',
    aparte_hay: {
      notas: ['1 nota suelta', '{n} notas sueltas'],
      dias: ['1 día de diario', '{n} días de diario'],
      decisiones: ['1 decisión', '{n} decisiones'],
    },
    pie: [
      'Lo que cambies vale desde la próxima conversación. Para la que ya está abierta, escríbele «vuelve a leer mi manual».',
      'Borrar aquí no toca tu diario ni lo que hablaron: Atajo lo guarda en tu carpeta, y Claude Code, unos 30 días en tu computador.',
      'Esta página no manda nada a internet. Cuando conversas, lo que haga falta de aquí viaja a Claude para que te conteste.',
    ],
  },
  en: {
    titulo: 'What Atajo knows about you',
    titulo_de: 'What Atajo knows about {nombre}',
    cuenta: '{n} things',
    buscar: 'Search',
    nada: 'Nothing with those words.',
    vacio: 'It knows nothing about you yet. Write "let\'s start" to it and come back.',
    deshacer: 'Undo',
    error: 'That did not work: {porque}',
    cambio: 'That changed somewhere else while you were looking. This is what it says now.',
    sin_conexion: 'The page was closed. To open it again, ask Atajo "what do you know about me?".',
    sin_llave: 'To open this page, ask Atajo "what do you know about me?".',
    queda: 'It is also written in {donde}.',
    acciones: {
      corregir: 'Edit',
      pausar: 'Pause',
      borrar: 'Delete',
      reactivar: 'Use again',
      mostrar: 'Show in folder',
      'no-leer': "Don't read it",
      'si-leer': 'Read it again',
    },
    guardar: 'Save',
    cancelar: 'Cancel',
    hecho: {
      corregir: 'Saved.',
      pausar: 'Paused: no longer in use.',
      borrar: 'Deleted.',
      reactivar: 'Back in use.',
      deshacer: 'Back to how it was.',
      mostrar: "It's selected in its folder.",
      'no-leer': "Done: it won't read it. It's still in your folder.",
      'si-leer': 'Done: it reads it again.',
    },
    sale: 'Shows up in {x}.',
    pendientes: ['1 thing to do', '{n} things to do'],
    carpeta: 'Has a folder.',
    aparte: 'You told it not to read this one.',
    con_claves: "It doesn't open it: by its name, it holds passwords.",
    pide_clave: 'Password-protected. When you ask about it, a window comes up so you can type it.',
    lo_ultimo: 'It reads the latest:',
    por_nombre: "It only knows it's there: you asked it not to read your files at the start.",
    cuando_toca: 'It opens it if what you ask for is in there.',
    nunca: 'Never without asking you',
    texto: 'Text',
    detalle: 'Details (read only when needed)',
    ver: 'See all of it',
    ver_archivo: 'See what it reads',
    esta_en: 'It is written in {donde}.',
    desde: 'since {fecha}',
    veces: 'you asked {n} times',
    fallos: 'missed {n} times, and flagged',
    parecida: 'Says almost the same as another one:',
    grupos: {
      hablar: ['How it talks to you', 'How you like your answers and how it writes for you.'],
      reglas: ['Rules you gave it', 'It reads them every time you open it. A few clear ones work better.'],
      solas: ['Rules that check themselves', 'A program checks whether they were followed, without using your plan.'],
      persona: ['Who you are and what you do', 'If something big changed, write "refresh my profile".'],
      datos: [
        "What's true today",
        'Prices, dates and other things that change. It keeps them in mind in every conversation.',
      ],
      gente: ['Your people', "From your contacts, your to-do list, your clients' folders and your files."],
      mensajes: ['Your ready-made messages', 'The ones you send often. If a price changes, tell it and it fixes them.'],
      archivos: [
        'Your files it reads',
        'It keeps no copy of what they say: change a price there and it already knows.',
      ],
      skills: ['What you taught it to do', 'You built it with Atajo. To change it, just ask.'],
      claude: [
        'What Claude saved on its own',
        'Notes Claude Code takes by itself, without asking. Check them now and then.',
      ],
      pausa: ['Paused', 'Atajo does not read or use any of this.'],
    },
    ademas: 'You also have {x}. They are your files: they live in the {donde} folder.',
    aparte_hay: {
      notas: ['1 loose note', '{n} loose notes'],
      dias: ['1 day of journal', '{n} days of journal'],
      decisiones: ['1 decision', '{n} decisions'],
    },
    pie: [
      'Changes apply from the next conversation. In the one already open, write "read my manual again".',
      'Deleting here does not touch your journal or what you talked about: Atajo keeps it in your folder, and Claude Code keeps it on your computer for about 30 days.',
      'This page sends nothing online. When you chat, whatever is needed from here goes to Claude so it can answer you.',
    ],
  },
};
// A quien se le habla de usted, esta página también. Lo que no cambia sale del español de siempre
TEXTOS.usted = {
  ...TEXTOS.es,
  titulo: 'Lo que Atajo sabe de usted',
  vacio: 'Todavía no sabe nada de usted. Escríbale «empecemos» y vuelva.',
  cambio: 'Eso cambió por fuera mientras miraba. Aquí ya está lo de ahora.',
  sin_conexion: 'La página se cerró. Para abrirla otra vez, escríbale «¿qué sabe de mí?».',
  sin_llave: 'Esta página se abre escribiéndole a Atajo «¿qué sabe de mí?».',
  nunca: 'Nunca sin preguntarle',
  veces: 'la pidió {n} veces',
  hecho: {
    ...TEXTOS.es.hecho,
    mostrar: 'Se lo señalé en su carpeta.',
    'no-leer': 'Listo: no lo lee más. Sigue en su carpeta.',
  },
  aparte: 'Usted le dijo que no lo lea.',
  pide_clave: 'Pide clave. Cuando le pregunte por él, sale una ventana para que la escriba.',
  por_nombre: 'Solo sabe que está: usted le pidió no leer sus archivos al empezar.',
  cuando_toca: 'Lo abre si lo que usted pide está ahí.',
  grupos: {
    ...TEXTOS.es.grupos,
    hablar: ['Cómo le habla', 'Cómo quiere las respuestas y cómo escribe por usted.'],
    reglas: ['Reglas que le dio', 'Las lee cada vez que usted abre. Pocas y claras se cumplen mejor.'],
    solas: ['Reglas que se revisan solas', 'Un programa mira si se cumplieron, sin gastar de su plan.'],
    persona: ['Quién es y qué hace', 'Si cambió algo grande, escríbale «refresque mi perfil».'],
    gente: ['Su gente', 'Sale de sus contactos, de sus pendientes, de las carpetas de sus clientes y de sus archivos.'],
    mensajes: ['Sus mensajes listos', 'Los que manda seguido. Si cambia un precio, dígaselo y los corrige.'],
    archivos: ['Sus archivos que lee', 'No guarda copia de lo que dicen: si usted cambia un precio ahí, ya lo sabe.'],
    skills: ['Lo que le enseñó a hacer', 'Lo armó con Atajo. Para cambiarlo, pídaselo.'],
    claude: [
      'Lo que Claude guardó por su cuenta',
      'Notas que Claude Code toma solo, sin preguntarle. Revíselas de vez en cuando.',
    ],
  },
  ademas: 'Aparte tiene {x}. Son archivos suyos: están en la carpeta {donde}.',
  pie: [
    'Lo que cambie vale desde la próxima conversación. Para la que ya está abierta, escríbale «vuelva a leer mi manual».',
    'Borrar aquí no toca su diario ni lo que hablaron: Atajo lo guarda en su carpeta, y Claude Code, unos 30 días en su computador.',
    'Esta página no manda nada a internet. Cuando usted conversa, lo que haga falta de aquí viaja a Claude para que le conteste.',
  ],
};
const textosPara = (raiz, idioma) => (idioma === 'en' ? TEXTOS.en : enSuTrato(raiz, { ...TEXTOS, en: TEXTOS.es }));
const llenar = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k]);

const contar = (carpeta, filtro) => {
  try {
    return fs.readdirSync(carpeta).filter(filtro).length;
  } catch {
    return 0;
  }
};
const esNota = (f) =>
  f.endsWith('.md') && !/^(?:indice.*|index.*|aprendizajes|lessons|datos|facts|README)\.md$/i.test(f); // los datos ya salen arriba

const enLista = (l, idioma) => new Intl.ListFormat(idioma, { type: 'conjunction' }).format(l);
const idDe = (...partes) => crypto.createHash('sha1').update(partes.join('|')).digest('hex').slice(0, 12);
const idDeArchivo = (x) => idDe('archivo', x.ruta);

/** Su gente que no está en sus contactos: quién es y en qué cosas de ella sale. */
function suGente(raiz, t, idioma, contactos) {
  const mundo = leerSuMundo(raiz);
  const nombres = mundo.gente.map((x) => x.nombre);
  const listas = leerListas(raiz);
  const dichos = [...listas.cola, ...listas.suyas].map((x) => x.texto);
  const yaEsta = (n) =>
    contactos.some((c) => {
      const suyo = palabrasDe(c);
      return palabrasDe(n).every((p) => suyo.includes(p));
    });
  return nombres
    .filter((n) => !yaEsta(n))
    .map((nombre) => {
      const { archivos, papeles, pendientes } = dondeSale(mundo, dichos, nombre, nombres);
      const en = [...archivos.slice(0, 2), ...papeles.slice(0, 2)].map((x) => (idioma === 'en' ? `“${x}”` : `«${x}»`));
      return {
        id: idDe('gente', nombre),
        titulo: nombre,
        texto:
          en.length || pendientes
            ? llenar(t.sale, {
                x: enLista(
                  [...en, pendientes && llenar(t.pendientes[pendientes > 1 ? 1 : 0], { n: pendientes })].filter(
                    Boolean,
                  ),
                  idioma,
                ),
              })
            : t.carpeta,
        puede: [],
      };
    });
}

/** Los textos que ya aprobó para mandar: ahí están sus precios. */
const suMensaje = (raiz, m) => ({
  id: idDe('mensaje', m.archivo),
  ruta: path.join(rutaDe(raiz, 'mensajes'), m.archivo),
});
const susMensajes = (raiz) =>
  mensajes(raiz)
    .slice(0, 20)
    .map((m) => {
      const dice = enUnaLinea(m.texto);
      return {
        id: suMensaje(raiz, m).id,
        titulo: m.titulo,
        texto: corto(dice, 170),
        detalle: dice.length > 170 ? m.texto : '',
        puede: ['mostrar'],
      };
    });

/** Los archivos que lee, con lo mismo que recibe Claude: los cortos completos, y de los largos, qué traen. */
function susArchivos(raiz, t) {
  const completos = leerKit(raiz).inicio.archivos !== false;
  return loQueLee(raiz)
    .slice(0, 40)
    .map((x) => {
      const empieza = (x.texto ?? '')
        .split('\n')
        .filter((l) => !/^[\s|:-]*$/.test(l))
        .map((l) => enUnaLinea(l.replace(/^#+\s+|^\s*\||\|\s*$/g, '').replace(/\s*\|\s*/g, ', ')))
        .join(' · ');
      const dice = x.claves
        ? t.con_claves
        : x.aparte
          ? t.aparte
          : !completos
            ? t.por_nombre
            : x.pideClave
              ? t.pide_clave
              : x.trae || corto(empieza, 150) || t.cuando_toca;
      return {
        id: idDeArchivo(x),
        titulo: x.nombre,
        texto: dice,
        detalle:
          completos && (x.ultimo || (x.completo && (x.trae || empieza.length > 150)))
            ? `${x.ultimo ? `${t.lo_ultimo}\n\n` : ''}${x.texto.trim()}`
            : '',
        ver: t.ver_archivo,
        puede: x.claves ? ['mostrar'] : ['mostrar', x.aparte ? 'si-leer' : 'no-leer'],
      };
    });
}

/** Lo que ve la página: los grupos con sus cosas, sin rutas absolutas ni detalles internos. */
export function vista(raiz, { idioma = 'es', deshacer = 0 } = {}) {
  const t = textosPara(raiz, idioma);
  hablarComo(idioma === 'en');
  let quien = '';
  try {
    quien = quienEs(datosDe(leerTexto(rutaDe(raiz, 'perfil/quien-soy.md'))));
  } catch {
    /* sin perfil */
  }
  const cosas = leerMemoria(raiz).filter((c) => c.archivo !== MANUAL || c.texto !== quien); // esa línea sale del perfil, y ahí se corrige
  const corta = (archivo) =>
    path.isAbsolute(archivo) ? `~/.claude/…/memory/${path.basename(archivo)}` : lugar(raiz, archivo);
  const comparables = new Map(
    cosas
      .filter((c) => ['hablar', 'reglas', 'persona', 'datos', 'claude'].includes(c.grupo))
      .map((c) => [c, raices(c.texto)]),
  );
  const gemela = (c) =>
    comparables.has(c) && [...comparables].find(([o, suyas]) => o !== c && repite(comparables.get(c), suyas))?.[0];
  let nombre = '';
  let decisiones = 0;
  try {
    nombre = /^# (?:Manual de|Guide to) (.+)$/m.exec(leerTexto(rutaDe(raiz, 'perfil/manual.md')))?.[1].trim() || '';
  } catch {
    /* sin perfil */
  }
  try {
    decisiones = (leerTexto(rutaDe(raiz, 'decisiones/registro.md')).match(/^## \d{4}-/gm) || []).length;
  } catch {
    /* sin decisiones */
  }
  const deMas = { gente: [], mensajes: [], archivos: [] };
  try {
    deMas.gente = suGente(
      raiz,
      t,
      idioma,
      cosas.filter((c) => c.grupo === 'gente').map((c) => c.texto),
    );
  } catch {
    /* un archivo suyo que no se deja leer no daña la página */
  }
  try {
    deMas.mensajes = susMensajes(raiz);
  } catch {
    /* lo mismo */
  }
  try {
    deMas.archivos = susArchivos(raiz, t);
  } catch {
    /* lo mismo */
  }
  const hay = {
    notas: contar(rutaDe(raiz, 'conocimiento'), esNota),
    dias: contar(rutaDe(raiz, 'bitacora/diario'), (f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f)),
    decisiones,
  };
  const aparte = Object.entries(hay)
    .filter(([, n]) => n)
    .map(([k, n]) => llenar(t.aparte_hay[k][n > 1 ? 1 : 0], { n }));
  const sinMas = { titulo: '', detalle: '', fecha: '', veces: 1, fallos: 0, archivo: '' };
  return {
    idioma,
    textos: t,
    deshacer,
    total:
      cosas.filter((c) => c.grupo !== 'pausa').length +
      deMas.gente.length +
      deMas.mensajes.length +
      deMas.archivos.length,
    titulo: nombre ? llenar(t.titulo_de, { nombre }) : t.titulo,
    ademas: aparte.length
      ? llenar(t.ademas, { x: enLista(aparte, idioma), donde: lugar(raiz, 'perfil').split('/')[0] })
      : '',
    grupos: GRUPOS.map((id) => ({
      id,
      titulo: t.grupos[id][0],
      ayuda: t.grupos[id][1],
      cosas: cosas
        .filter((c) => c.grupo === id)
        .map((c) => {
          const otra = gemela(c);
          return {
            id: c.id,
            titulo: c.titulo || (c.seccion && esLaMisma(c.seccion, SECCIONES.nunca) ? t.nunca : ''),
            texto: c.texto,
            detalle: c.detalle || '',
            fecha: c.fecha,
            veces: c.veces,
            fallos: c.fallos || 0,
            archivo: corta(c.archivo),
            puede: c.puede,
            ...(otra ? { parecida: { id: otra.id, texto: otra.titulo || otra.texto } } : {}),
          };
        })
        .concat((deMas[id] ?? []).map((x) => ({ ...sinMas, ...x }))),
    })).filter((g) => g.cosas.length),
  };
}

export const huellaDeMemoria = (raiz, idioma) =>
  huella(raiz, idioma, [
    'scripts/lib/memoria.mjs',
    'scripts/lib/persona.mjs',
    'scripts/lib/a-mano.mjs',
    'scripts/lib/memoria-servidor.mjs',
    'plantillas/memoria/pagina.js',
  ]);

/** Crea el servidor de la página (sin escuchar todavía). Su `llave` va en la dirección, después del #: esa parte el navegador no se la manda a nadie. */
export function crearServidor({
  raiz,
  idioma = 'es',
  minutos = 60,
  llave = crypto.randomBytes(18).toString('base64url'),
}) {
  const pasos = [];
  const servidor = crearServidorLocal({
    estaticos: estaticosDe('memoria'),
    llave: { valor: llave, falta: textosPara(raiz, idioma).sin_llave, quien: huellaDeMemoria(raiz, idioma) },
    publicar: {
      '/api/memoria': async ({ accion, id, texto, detalle }) => {
        let queda = [];
        hablarComo(idioma === 'en');
        if (['mostrar', 'no-leer', 'si-leer'].includes(accion)) {
          const x =
            loQueLee(raiz).find((y) => idDeArchivo(y) === id) ??
            (accion === 'mostrar' &&
              mensajes(raiz)
                .map((m) => suMensaje(raiz, m))
                .find((y) => y.id === id));
          if (!x) throw Object.assign(new Error(di('ese archivo ya no está', 'that file is gone')), { codigo: 409 });
          if (accion === 'mostrar') await mostrarEnCarpeta(x.ruta);
          else deAUno(raiz, () => apartar(raiz, x.nombre, accion === 'no-leer'));
        } else if (accion === 'deshacer') {
          if (!pasos.length)
            throw Object.assign(new Error(di('no hay nada para deshacer', 'there is nothing to undo')), {
              codigo: 409,
            });
          deAUno(raiz, () => volverAtras(pasos.pop())); // sale de la lista aunque no se pueda: si no, tampoco dejaría deshacer los de antes
        } else {
          const hecho = deAUno(raiz, () => cambiar(raiz, String(id), String(accion), { texto, detalle }));
          pasos.push(hecho);
          if (pasos.length > MAX_DESHACER) pasos.shift();
          if (accion === 'borrar') queda = await olvidar(raiz, hecho);
        }
        return { ...vista(raiz, { idioma, deshacer: pasos.length }), queda };
      },
    },
    leer(ruta, res) {
      if (ruta === '/api/memoria') enviarJson(res, 200, vista(raiz, { idioma, deshacer: pasos.length }));
      else return false;
      return true;
    },
  });
  apagarSinUso(servidor, minutos);
  return Object.assign(servidor, { llave });
}
