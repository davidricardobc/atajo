// La página del tablero. Las defensas comunes (solo 127.0.0.1, Host, Origin, CSP) están en servidor-local.mjs. Las de aquí:
// - Ver y cambiar pide la llave que trae la dirección que abre Atajo.
// - Nada llega como ruta: se abre o se cambia por id, de una lista que arma el servidor.
// - Un mensaje, un correo o un recordatorio se abre escrito y sin enviar: el clic es de la persona.
// - Lo que ella le escribe a Atajo viaja en un archivo, nunca en un comando (hablar.mjs).

import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ponerIdioma } from '../idioma.mjs';
import { ajustar, armar, enCorreo, enWhatsapp, recordarContactos } from '../preparar.mjs';
import { abrirYa, lanzar, mostrarEnCarpeta, simulado } from './abrir.mjs';
import { comoNota, leerNota, unHallado, verArchivos } from './buscador.mjs';
import { TEXTOS_CELULAR, cuadro } from './celular.mjs';
import { KIT } from './comun.mjs';
import { aSuNombre, leerContactos, quienEs } from './contactos.mjs';
import { ultimaCopia } from './copia.mjs';
import { elDia } from './dia.mjs';
import {
  dijoQueNo,
  elEncargo,
  elResultado,
  hacerYa,
  marcar,
  paraSuTablero,
  pausar,
  ponerseAlDia,
  quitar,
} from './encargos.mjs';
import { laMateria } from './estudiar.mjs';
import { dejarEnBandeja } from './escoger.mjs';
import { aLaVista, armarFila, corregirFila, pasar, quitarFila, verFila } from './fila.mjs';
import { borrarLoHablado, claudeConCuenta, claudeSinEstrenar, hablar, pasarAlCelular, terminar } from './hablar.mjs';
import { leerCharla, pedirVerla } from './charla.mjs';
import { rutaDe } from './lugares.mjs';
import { yaEsta } from './hecho.mjs';
import { notaSuelta } from './nota-suelta.mjs';
import { apagarSinUso, huella } from './pagina-local.mjs';
import { archivoQuieto } from './pagina-quieta.mjs';
import { comoLeHablo, enSuTrato } from './persona.mjs';
import { crearPracticar } from './practicar.mjs';
import { region } from './region.mjs';
import { leerListas, sinEmpezar } from './semana.mjs';
import { crearServidorLocal, enviarJson, estaticosDe, PLANTILLAS } from './servidor-local.mjs';
import { alAbrir, estado, hacer, mensajes, unArchivo, unaEntrega, usarMensaje } from './tablero.mjs';
import { TEXTOS, textosPara } from './tablero-textos.mjs';
import { di, hablarComo } from './idiomas.mjs';

const FECHAS = fileURLToPath(new URL('./fechas.mjs', import.meta.url));
const MAX_ARCHIVO = 50 * 1024 * 1024;
const fallo = (codigo, mensaje) => Object.assign(new Error(mensaje), { codigo });

/** Buenos días, tardes o noches, y la fecha, como se le diría a esa persona. */
export function saludar(como, ahora = new Date()) {
  const h = ahora.getHours();
  const { saludo } = TEXTOS[como];
  const donde = region(como === 'en' ? 'en' : 'es');
  const fecha = ahora.toLocaleDateString(donde, { weekday: 'long', day: 'numeric', month: 'long' });
  return {
    region: donde,
    saludo: saludo[h < 5 ? 0 : h < 12 ? 1 : h < 19 ? 2 : 3],
    fecha: como === 'en' ? fecha : `${fecha[0].toUpperCase()}${fecha.slice(1).replace(',', '')}`,
  };
}

/** Sin el idioma ni el trato: la página los toma cada vez, así que la que está abierta sirve igual si cambian. */
export const huellaDelTablero = (raiz) =>
  huella(raiz, '', [
    'scripts/anotar.mjs',
    'scripts/preparar.mjs',
    'scripts/lib/semana.mjs',
    'scripts/lib/a-mano.mjs',
    'scripts/lib/citas.mjs',
    'scripts/lib/cuadra.mjs',
    'scripts/lib/repetidas.mjs',
    'scripts/lib/renglon.mjs',
    'scripts/lib/region.mjs',
    'scripts/lib/vista.mjs',
    'scripts/lib/fechas.mjs',
    'scripts/lib/nota-suelta.mjs',
    'scripts/lib/tablero.mjs',
    'scripts/lib/tablero-textos.mjs',
    'scripts/lib/tablero-servidor.mjs',
    'scripts/lib/buscador.mjs',
    'scripts/lib/buscar.mjs',
    'scripts/lib/dia.mjs',
    'scripts/lib/encargos.mjs',
    'scripts/lib/cuando.mjs',
    'scripts/lib/fila.mjs',
    'scripts/lib/hecho.mjs',
    'scripts/lib/hablar.mjs',
    'scripts/lib/charla.mjs',
    'scripts/lib/borradores.mjs',
    'scripts/lib/contactos.mjs',
    'scripts/lib/seguir.mjs',
    'scripts/lib/copia.mjs',
    'scripts/lib/estudiar.mjs',
    'scripts/lib/fuente.mjs',
    'scripts/lib/repaso.mjs',
    'scripts/lib/practicar.mjs',
  ]);

/** Corre la copia de seguridad aparte, para que la página siga viva mientras tanto. Si no se puede, falla con lo que dijo. */
function correrCopia(raiz, orden) {
  return new Promise((listo, falla) => {
    const hijo = spawn(
      process.execPath,
      [path.join(KIT, 'scripts', 'copia.mjs'), orden, '--sin-abrir', '--raiz', raiz],
      { cwd: raiz, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] },
    );
    let dijo = '';
    hijo.stderr.on('data', (t) => {
      dijo += t;
    });
    hijo.on('error', falla);
    hijo.on('close', (codigo) =>
      codigo === 0
        ? listo()
        : falla(
            new Error(
              dijo
                .replace(/^(?:No pude|I couldn't): /, '')
                .trim()
                .split('\n')[0] || di('no se pudo hacer la copia', "the backup couldn't be made"),
            ),
          ),
    );
  });
}

const DE_PRACTICAR = Object.fromEntries(
  [
    ['/practicar', 'html', 'text/html'],
    ['/practicar.css', 'css', 'text/css'],
    ['/practicar.js', 'js', 'text/javascript'],
  ].map(([ruta, ext, tipo]) => [
    ruta,
    [path.join(PLANTILLAS, 'tablero', `practicar.${ext}`), `${tipo}; charset=utf-8`],
  ]),
);
/** «Practicar bioquímica», escrito en la caja: abre la página, sin conversación ni tokens. Si no es una materia suya, es para Claude. */
const A_PRACTICAR = /^(?:practicar|practiquemos|repasar|estudiar|practice|study|review)(?:\s+(.+?))?[.!\s]*$/i;
function quePractica(raiz, texto) {
  const m = A_PRACTICAR.exec(String(texto).trim());
  try {
    return m ? laMateria(raiz, m[1] ?? '').id : '';
  } catch {
    return '';
  }
}

const LA_APP = cuadro('https://claude.ai/mobile');

/** Crea el servidor de la página (sin escuchar todavía). */
export function crearServidor({ raiz, minutos = 600, llave = crypto.randomBytes(18).toString('base64url') }) {
  let mirado = 0;
  /** Lo que Atajo hace solo. Cada diez minutos, además, se fija en si algo se pasó: el computador pudo estar apagado a esa hora. */
  const deSolo = () => {
    if (Date.now() - mirado > 600_000) {
      mirado = Date.now();
      ponerseAlDia(raiz).catch(() => {
        /* a la próxima */
      });
    }
    return paraSuTablero(raiz);
  };
  const vista = () => {
    const como = comoLeHablo(raiz);
    const c = enSuTrato(raiz, TEXTOS_CELULAR);
    const visto = estado(raiz);
    const solo = deSolo();
    const primera = !fs.existsSync(path.join(raiz, '.atajo', 'sesion.json'));
    return {
      ...visto,
      version: `${visto.version}-${crypto.createHash('sha1').update(JSON.stringify(solo)).digest('hex').slice(0, 8)}`,
      solo,
      charla: leerCharla(raiz),
      primera,
      estrena: primera && claudeSinEstrenar(),
      con_cuenta: primera && claudeConCuenta(),
      idioma: como === 'en' ? 'en' : 'es',
      textos: visto.nuevo ? textosPara(como, true) : enSuTrato(raiz, TEXTOS),
      camara: {
        pasos: c.pasos.map((p) => p.replace(/<[^>]+>/g, '')),
        android: c.android,
        iphone: c.iphone,
        app: LA_APP,
      },
      ...saludar(como),
    };
  };
  const programa = (nombre) => {
    if (simulado(`Abriría: ${nombre}`)) return true;
    return lanzar(process.execPath, [path.join(KIT, 'scripts', nombre)], {
      cwd: os.tmpdir(),
      env: { ...process.env, CLAUDE_PROJECT_DIR: raiz },
      windowsHide: true,
    });
  };

  const servidor = crearServidorLocal({
    estaticos: { ...estaticosDe('tablero'), ...DE_PRACTICAR, '/fechas.js': [FECHAS, 'text/javascript; charset=utf-8'] },
    llave: { valor: llave, falta: TEXTOS[comoLeHablo(raiz)].sin_llave, quien: huellaDelTablero(raiz) },
    publicar: {
      '/api/hacer': (datos) => {
        const hecho = hacer(raiz, datos);
        return { ...vista(), ...hecho };
      },
      // Lo que escribe en la caja grande. "Anótame…" y "recuérdame…" quedan anotados aquí mismo, y "ya entregué el informe" sale de
      // la lista si es claro cuál es: sin conversación ni tokens. Si Atajo le acaba de preguntar algo, esa es su respuesta: va para él
      '/api/hablar': async ({ texto, caja, sigue, ya }) => {
        const suya = caja && !sinEmpezar(raiz);
        const nota = suya ? notaSuelta(texto) : null;
        if (nota) {
          const hecho = hacer(raiz, { accion: 'agregar', texto: nota.cosas });
          return { ...vista(), ...hecho, anotadas: nota.cosas.length, avisar: nota.avisar };
        }
        const cosa =
          suya && !(sigue && leerCharla(raiz)?.pregunto)
            ? yaEsta(
                texto,
                ['cola', 'suyas'].flatMap((k) => leerListas(raiz)[k]),
              )
            : null;
        if (cosa) {
          const hecho = hacer(raiz, { accion: 'hecho', id: cosa.id });
          return { ...vista(), ...hecho, cerrada: cosa.texto };
        }
        const practicar = suya && !(sigue && leerCharla(raiz)?.pregunto) ? quePractica(raiz, texto) : '';
        if (practicar) return { ...vista(), practicar };
        const llego = await hablar(raiz, texto, { sigue: sigue === true, ya: ya === true });
        return { ...vista(), ...llego };
      },
      '/api/terminar': () => {
        terminar(raiz);
        return vista();
      },
      '/api/borrar-hablado': async () => {
        await borrarLoHablado(raiz);
        return vista();
      },
      // Antes de la primera respuesta, con un botón. Después se lo pide a Atajo: hay una conversación abierta en el otro idioma
      '/api/idioma': ({ a }) => {
        if (!['en', 'es'].includes(a)) throw fallo(400, di('solo español o inglés', 'only Spanish or English'));
        if (!sinEmpezar(raiz) || leerCharla(raiz))
          throw fallo(400, di('pídeselo a Atajo en la conversación', 'ask Atajo for it in the conversation'));
        ponerIdioma(raiz, a);
        return vista();
      },
      '/api/ventana': () => {
        pedirVerla(raiz);
        return {};
      },
      '/api/uso': ({ id }) => {
        usarMensaje(raiz, id);
        return vista();
      },
      '/api/enviar': async ({ orden, texto, a, asunto, que, cuando, celular }) => {
        if (!['whatsapp', 'correo', 'calendario'].includes(orden))
          throw fallo(400, di('solo WhatsApp, correo o calendario', 'only WhatsApp, email, or calendar'));
        // De quien no se sabe el número o el correo, se abre igual con el texto puesto: la persona lo escoge allá
        const gente =
          a && orden !== 'calendario'
            ? (orden === 'correo' ? String(a).split(/[,;]/) : [String(a)])
                .filter((x) => x.trim())
                .map((x) => ({ x, ...quienEs(raiz, x, orden === 'correo' ? 'correo' : 'celular') }))
            : [];
        const escoge = gente
          .filter((g) => g.falta)
          .map((g) => g.x.trim())
          .join(', ');
        const van = gente
          .filter((g) => !g.falta)
          .map((g) => g.x)
          .join(',');
        let p;
        try {
          p = armar(
            raiz,
            orden,
            orden === 'calendario'
              ? { que: String(que ?? ''), cuando: String(cuando ?? '') }
              : {
                  texto: gente.length === 1 ? aSuNombre(String(texto ?? ''), gente[0].nombre) : String(texto ?? ''),
                  ...(van ? { a: van } : {}),
                  ...(asunto ? { asunto: String(asunto).slice(0, 200) } : {}),
                },
          );
        } catch (e) {
          throw fallo(400, e.message);
        }
        if (celular) {
          recordarContactos(raiz, [p]);
          try {
            return {
              cuadro: cuadro(p.alla.destino),
              ...(p.alla.dos ? { dos: cuadro(p.alla.dos) } : {}),
              abre: p.alla.abre,
              texto: p.alla.texto,
              escoge,
            };
          } catch (e) {
            throw fallo(400, e.message);
          }
        }
        if (!(await abrirYa(p.destino())))
          throw fallo(500, di('no pude abrir el navegador', "I couldn't open the browser"));
        recordarContactos(raiz, [p]);
        return { donde: p.donde, largo: p.largo === true, escoge };
      },
      // El mismo mensaje para varias personas, uno por uno. Al terminar queda anotado a quiénes les mandó, y se cierra el pendiente de donde salió
      '/api/fila': ({ accion, id, k, va, texto, todos, ...x }) => {
        if (accion === 'armar') {
          const { fila, guardar } = armarFila(raiz, {
            ...x,
            texto,
            gente: [x.gente ?? []].flat().map((a) => ({ a: String(a) })),
          });
          recordarContactos(raiz, [{ guardar }]);
          return { ...vista(), fila: aLaVista(fila) };
        }
        if (accion === 'corregir')
          return { fila: aLaVista(corregirFila(raiz, { id, k, texto, todos: todos === true }).fila) };
        if (accion === 'ver') return { fila: aLaVista(verFila(raiz, id)) };
        if (accion === 'pasar') {
          const { fila, termino } = pasar(raiz, { id, k, va });
          if (!termino) return { ...vista(), fila: aLaVista(fila) };
        } else if (accion !== 'quitar')
          throw fallo(400, di('no sé qué hacer con esa fila', "I don't know what to do with that line"));
        const { fila, quienes } = quitarFila(raiz, id);
        const hecho = quienes.length
          ? hacer(raiz, {
              accion: 'enviado',
              a: quienes,
              orden: fila.orden,
              texto: fila.titulo,
              id: accion === 'pasar' ? fila.cierra : '',
            })
          : {};
        return { ...vista(), ...hecho, quienes };
      },
      // El día, o un mensaje suyo, para que se lo mande a su propio chat o a su correo. Va tal cual, aunque le falte un [nombre]: es para tenerlo allá
      '/api/dia': ({ id }) => {
        const m = id
          ? (mensajes(raiz).find((x) => x.id === id) ??
            (() => {
              throw fallo(409, 'cambio');
            })())
          : null;
        const { titulo, texto } = m ?? elDia(raiz, (t) => enCorreo('programa', '', '', t));
        if (!texto) return { titulo, texto };
        try {
          return {
            titulo,
            texto,
            whatsapp: cuadro(enWhatsapp('', texto)),
            correo: cuadro(enCorreo('programa', '', titulo, texto)),
          };
        } catch (e) {
          throw fallo(400, e.message);
        }
      },
      '/api/practicar': crearPracticar(raiz),
      '/api/buscar': ({ texto }) => verArchivos(raiz, texto),
      '/api/leer': ({ id }) => leerNota(raiz, id),
      '/api/abrir': async ({ id, archivo, hallado, carpeta, que, si }) => {
        if (archivo || hallado || id) {
          const ruta = archivo ? unArchivo(raiz, archivo) : hallado ? unHallado(raiz, hallado) : unaEntrega(raiz, id);
          if (!carpeta && si !== true && !archivoQuieto(ruta)) return { corre: true }; // que ella diga si la abre
          await (carpeta || /\.\w+m$/i.test(ruta) ? mostrarEnCarpeta(ruta) : abrirYa(ruta)); // uno con macros se le señala: que lo abra ella
        } else if (['bandeja', 'entregas'].includes(que)) await abrirYa(rutaDe(raiz, que));
        else if (que === 'mis-cosas') await abrirYa(path.dirname(rutaDe(raiz, 'perfil')));
        else if (que === 'memoria' || que === 'red') await programa(`${que}.mjs`);
        else throw fallo(400, di('no sé qué abrir', "I don't know what to open"));
        return {};
      },
      // Lo que hace solo. Nada de esto pide firma: ponerlo a andar, o cambiarlo, sí, y eso es en la conversación
      '/api/solo': async ({ accion, id, ids }) => {
        if (accion === 'salio') {
          marcar(raiz, Object.fromEntries([ids].flat().map((x) => [String(x), ['salio']])));
          return vista();
        }
        if (accion === 'leyo') {
          marcar(raiz, { [String(id)]: ['salio', 'leyo'] });
          return vista();
        }
        if (accion === 'leer') {
          const x = elResultado(raiz, String(id));
          if (!x) throw fallo(400, di('ya no está en su carpeta', "it's not in its folder anymore"));
          const nota = comoNota(raiz, x.ruta);
          marcar(raiz, { [String(id)]: ['salio', 'leyo'] });
          return { ...vista(), nota: { ...nota, nombre: x.nombre, idea: x.idea } };
        }
        let e;
        try {
          e = elEncargo(raiz, String(id));
        } catch {
          throw fallo(409, 'cambio');
        }
        if (accion === 'no') {
          const dijo = dijoQueNo(raiz, e);
          return { ...vista(), dijo };
        }
        if (accion === 'ya') await hacerYa(raiz, e);
        else if (accion === 'quitar') quitar(raiz, e);
        else if (accion === 'pausar' || accion === 'seguir') pausar(raiz, e, accion === 'pausar');
        else throw fallo(400, di('no sé qué hacer con eso', "I don't know what to do with that"));
        return vista();
      },
      '/api/copia': async ({ que }) => {
        if (!['hacer', 'semanal', 'manual'].includes(que))
          throw fallo(400, di('no sé qué copia', "I don't know which backup"));
        await correrCopia(raiz, que);
        const hecha = ultimaCopia(raiz);
        if (que === 'hacer' && hecha) await mostrarEnCarpeta(hecha.ruta);
        return vista();
      },
      '/api/celular': async () => ({ abrio: await pasarAlCelular(raiz) }),
      '/api/ajustes': ({ abrir, calendario }) => {
        if (calendario === undefined) alAbrir(raiz, abrir);
        else
          try {
            ajustar(raiz, { calendario: String(calendario) });
          } catch (e) {
            throw fallo(400, e.message);
          }
        return vista();
      },
    },
    recibir: {
      '/api/soltar': {
        max: MAX_ARCHIVO,
        hacer: (datos, nombre) => {
          let queda;
          try {
            queda = dejarEnBandeja(raiz, nombre, datos);
          } catch (e) {
            throw fallo(400, e.message);
          }
          return { ...vista(), queda };
        },
      },
    },
    leer(ruta, res) {
      if (ruta === '/api/tablero') enviarJson(res, 200, vista());
      else if (ruta === '/api/contactos')
        enviarJson(res, 200, {
          gente: leerContactos(raiz).map(({ nombre, celular, correo }) => ({ nombre, celular, correo })),
        });
      else return false;
      return true;
    },
  });
  servidor.prependListener('request', () => hablarComo(raiz)); // puede cambiar de idioma con la página abierta
  apagarSinUso(servidor, minutos);
  return Object.assign(servidor, { llave });
}
