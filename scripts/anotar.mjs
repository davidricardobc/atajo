#!/usr/bin/env node
// Anota un hito con un solo comando: diario, punto de retorno, Cola y meta de la prioridad.
// Antes eran cuatro archivos editados a mano por el agente: lento, y a veces se quedaba uno sin tocar.
//
// Uso (comillas simples: con comillas dobles la consola se come montos como $2.400.000):
//   node scripts/anotar.mjs 'qué pasó' [opciones]
//     --frente 'nombre'       el frente que avanzó; con --frente-cerrado sale de la lista
//     --siguiente 'paso'      lo que sigue en ese frente
//                             se puede repetir: --frente 'Propuesta X' --frente-cerrado --frente 'Marca X' --siguiente 'arrancar'
//     --cierra 1              saca la línea 1 de la Cola (varias: 1,3) y la pasa a Cerrados recientes
//     --cierra 'palabras'     lo mismo, buscando por texto en la Cola y en Del usuario
//     --cambia 2 --por 'texto'   corrige una línea sin moverla: el texto, el día o los dos (se repiten en pareja)
//     --cola 'tarea'          la agrega al final de la Cola; --primero 'tarea' la pone de primera
//     --nota 'por qué'        lo que hay que saber de esa tarea (va después de su --cola, --primero o --usuario): queda debajo
//     --arriba 3              la línea 3 de la Cola pasa a ser la primera
//     --avance 1              suma uno a la meta de la prioridad 1 ("Va 1 de 3" pasa a "Van 2 de 3"). Si no tiene número, cuenta un avance
//     --avance '1:450.000'    suma esa cantidad ("Va $1.200.000 de $3.000.000")
//     --paso '3: pesar lo que bota'   lo que sigue para que avance la meta 3; con --avance 3, el que tenía ya se dio
//     --lograda 3             la meta 3 ya se logró, aunque no tenga número
//     --usuario 'tarea'       algo que solo la persona puede hacer
//     --espera 'decisión'     algo que espera decisión de la persona
//     --decidido 'palabras'   quita de Espera decisión el punto que hable de eso
//     --decision 'qué' --porque 'razón'   queda en el registro de decisiones, con la fecha
//     --dato 'Pechuga: $16.800'   algo que hoy es así y no está en un archivo suyo: se tiene en cuenta siempre. Reemplaza al que
//                             hable de lo mismo; con --hasta 2027-01-29 deja de valer al otro día
//     --parqueadero 'idea'    idea que hoy no sirve a ninguna prioridad
//     --mensaje 'Torta de 20' --texto '¡Hola! …'   guarda un mensaje que la persona va a usar otra vez (se repiten en pareja)
//     --ya-conteste           en su página: la respuesta va en el mismo mensaje que esta orden, y el turno termina aquí (cierre.mjs)
//   node scripts/anotar.mjs --deshacer      vuelve atrás la última anotación (se puede repetir, hasta cinco)
//   ... --raiz <carpeta>                    si no se corre desde el kit
//
// Todo queda con la fecha y la hora real del computador, y "mañana" se guarda con su día. Lo que no entiende, no lo borra.

import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import {
  argumentos,
  encontrarRaiz,
  fechaHoy,
  horaAhora,
  crearDatosFaltantes,
  escribirEncima,
  esEjecucionDirecta,
  leerKit,
  plano,
  enSeccion,
  enUnaLinea,
  sinPuntoFinal,
  revisarMonto,
  ayudaSiLaPiden,
  leerParaEscribir,
  esLineaDeEjemplo,
  deAUno,
  nada,
  tituloDiario,
  yaContesto,
  aquiTermina,
} from './lib/comun.mjs';
import { cualquiera, di, hablarComo, rotuloPara } from './lib/idiomas.mjs';
import { lugar, rutaDe } from './lib/lugares.mjs';
import { comoLeHablo, leerPrioridades } from './lib/persona.mjs';
import { DATOS, ponerDato } from './lib/datos.mjs';
import { cuentaPara } from './lib/hecho.mjs';
import { marcarListas } from './lib/vista.mjs';
import { paraNombre } from './lib/nombres.mjs';
import { aNumero, partirCola, PASOS, ponerPrimera } from './lib/semana.mjs';
import { diaDe, festivo, fijarDia, sinIso } from './lib/fechas.mjs';

export { partirCola };

const MAX_CERRADOS = 10;
const MAX_DESHACER = 5;
const BANDERAS = ['frente-cerrado', 'deshacer'];
const CON_VALOR = [
  'frente',
  'siguiente',
  'cierra',
  'cola',
  'primero',
  'arriba',
  'avance',
  'paso',
  'lograda',
  'usuario',
  'espera',
  'decidido',
  'decision',
  'porque',
  'parqueadero',
  'raiz',
];

const sinPunto = (t) => sinPuntoFinal(enUnaLinea(t));
const conPunto = (t) => (t.endsWith('.') ? t : `${t}.`); // "9 a. m." ya lo trae
const sinVineta = (l) => l.trim().replace(/^[-*]\s+/, '');
const sinFecha = (t) => t.replace(/\s*\(\d{4}-\d{2}-\d{2}\)/, '');
const huella = (t) => createHash('sha1').update(t).digest('hex');
const enBreve = (t) => t.split(' ').slice(0, 7).join(' ').replaceAll("'", '’'); // para señalar una línea en la consola

export function leerOpciones(argv) {
  argv.forEach(revisarMonto); // solo lo que pasó por la consola: en el tablero, "una broca de .250" está bien escrita
  const o = { que: [], frentes: [] };
  const suelto = {}; // --siguiente o --frente-cerrado escritos antes de su --frente
  let tarea; // la última que se dijo: de ella es la --nota
  const alFrente = (dato) => Object.assign(o.frentes.at(-1) ?? suelto, dato);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) {
      o.que.push(a);
      continue;
    }
    const [, nombre, pegado] = /^--([^=]*)(?:=([\s\S]*))?$/.exec(a);
    if (nombre === 'frente-cerrado') {
      alFrente({ cerrado: true });
      continue;
    }
    if (BANDERAS.includes(nombre)) {
      o[nombre] = true;
      continue;
    }
    if (![...CON_VALOR, 'mensaje', 'texto', 'cambia', 'por', 'dato', 'hasta', 'nota'].includes(nombre))
      throw new Error(di(`no conozco la opción --${nombre}`, `there is no --${nombre} option`));
    const valor = pegado ?? argv[++i];
    if (!valor || valor.startsWith('--'))
      throw new Error(di(`--${nombre} necesita un texto`, `--${nombre} needs a text`));
    if (nombre === 'mensaje') {
      (o.mensajes ??= []).push({ titulo: enUnaLinea(valor) });
      continue;
    }
    if (nombre === 'dato') {
      (o.datos ??= []).push({ texto: valor });
      continue;
    }
    if (nombre === 'hasta') {
      if (!o.datos?.length)
        throw new Error(
          di(
            "--hasta va después de su --dato: --dato 'Vacaciones: del 18 al 29' --hasta 2027-01-29",
            "--hasta goes after its --dato: --dato 'Vacation: 18 to 29' --hasta 2027-01-29",
          ),
        );
      o.datos.at(-1).hasta = valor;
      continue;
    }
    if (nombre === 'nota') {
      if (!tarea)
        throw new Error(
          di(
            "--nota va después de su --cola: --cola 'Cobrar a Luis, el viernes' --nota 'Paga en efectivo'",
            "--nota goes after its --cola: --cola 'Collect from Luis, Friday' --nota 'Pays in cash'",
          ),
        );
      (o.notas ??= {})[tarea] = valor;
      continue;
    }
    if (nombre === 'cambia') {
      (o.cambia ??= []).push({ cual: valor });
      continue;
    }
    if (nombre === 'por') {
      if (!o.cambia?.length || o.cambia.at(-1).por)
        throw new Error(
          di(
            "--por va después de su --cambia, con el texto nuevo: --cambia 2 --por 'Llamar a Luis el viernes'",
            "--por goes after its --cambia, with the new text: --cambia 2 --por 'Call Luis on Friday'",
          ),
        );
      o.cambia.at(-1).por = valor;
      continue;
    }
    if (nombre === 'texto') {
      if (!o.mensajes?.length || o.mensajes.at(-1).texto)
        throw new Error(
          di(
            "--texto va después de su --mensaje 'cómo se llama'",
            "--texto goes after its --mensaje 'what it is called'",
          ),
        );
      o.mensajes.at(-1).texto = valor.trim();
      continue;
    }
    if (nombre === 'frente') o.frentes.push({ nombre: valor, ...(o.frentes.length ? {} : suelto) });
    else if (nombre === 'siguiente') alFrente({ siguiente: valor });
    else (o[nombre] ??= []).push(valor);
    if (['cola', 'primero', 'usuario'].includes(nombre)) tarea = valor;
  }
  if (!o.frentes.length && Object.keys(suelto).length) o.sinFrente = true;
  const sinTexto = o.mensajes?.find((m) => !m.texto);
  if (sinTexto)
    throw new Error(
      di(
        `al mensaje "${sinTexto.titulo}" le falta su --texto`,
        `the message "${sinTexto.titulo}" is missing its --texto`,
      ),
    );
  if (o.cambia?.some((c) => !c.por))
    throw new Error(di("--cambia necesita su --por 'texto nuevo'", "--cambia needs its --por 'new text'"));
  return o;
}

function armarCola(bloques) {
  let k = 0;
  return bloques.flatMap((b) => (b.punto ? [`${++k}. ${b.punto}`, ...b.notas] : [b.suelta]));
}

const dicha = (t) => plano(sinFecha(sinVineta(t))).replace(/\.$/, '');
/** Cuánto coincide un texto con las palabras dadas: de 0 a 1, y 2 si es ese mismo. */
function coincide(texto, palabras) {
  if (dicha(texto) === dicha(palabras)) return 2;
  const buscadas = [
    ...new Set(
      plano(palabras)
        .split(/[^\p{L}\p{N}]+/u)
        .filter((p) => p.length > 3),
    ),
  ];
  return buscadas.length ? buscadas.filter((p) => plano(texto).includes(p)).length / buscadas.length : 0;
}
/** El texto que mejor coincide con las palabras dadas, si coincide al menos la mitad. -1 si ninguno. */
export function masParecido(textos, palabras) {
  const puntaje = textos.map((t) => coincide(t, palabras));
  const mejor = Math.max(0, ...puntaje);
  return mejor >= 0.5 ? puntaje.indexOf(mejor) : -1;
}

// "- **Trigal**: último paso…" o, escrito a mano, "- Trigal: último paso…"
const nombreDeFrente = (l) => /^[-*]\s+(?:\*\*(.+?)\*\*|([^:]{2,60}):)/.exec(l)?.slice(1).find(Boolean) ?? null;

function buscarFrente(lineas, nombre) {
  const n = plano(nombre);
  const nombres = lineas.map((l) => plano(nombreDeFrente(l) ?? ''));
  const exacto = nombres.indexOf(n);
  return exacto !== -1 ? exacto : nombres.findIndex((x) => x && (x.includes(n) || n.includes(x)));
}

const NUMERO = String.raw`\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const CONTEO = new RegExp(
  String.raw`\b(van?|so far)\s+(\$?\s?)(${NUMERO})(\s?%)?\s+(?:de|of)\s+(\$?\s?)(${NUMERO})(\s?%)?(?![\d]|[.,]\d)`,
  'i',
);

/** Suma `cuanto` al conteo de una línea ("Va 1 de 3", "So far 1 of 3"). Devuelve { linea, meta, llego } o null si no hay conteo. */
export function sumarMeta(linea, cuanto = 1) {
  const m = CONTEO.exec(linea);
  if (!m) return null;
  const [, dice, signo, llevaba, por = '', signoDeLaMeta, total, cien = ''] = m;
  const miles = /[.,](?=\d{3}(?!\d))/.exec(`${total} ${llevaba}`)?.[0];
  const van = Math.max(0, Math.round((aNumero(llevaba) + cuanto) * 100) / 100);
  const [entero, decimales] = String(van).split('.');
  const coma = miles ? (miles === '.' ? ',' : '.') : (/[.,]/.exec(total + llevaba)?.[0] ?? di(',', '.'));
  const escrito = `${miles ? entero.replace(/\B(?=(\d{3})+$)/g, miles) : entero}${decimales ? coma + decimales : ''}${por}`;
  const meta = /^so/i.test(dice)
    ? `So far ${signo}${escrito} of ${signoDeLaMeta}${total}${cien}`
    : `${van === 1 ? 'Va' : 'Van'} ${signo}${escrito} de ${signoDeLaMeta}${total}${cien}`;
  return { linea: linea.replace(CONTEO, () => meta), meta, llego: van >= aNumero(total) };
}

const ES_SENAL = new RegExp(
  `^(?:\\s*-\\s*${cualquiera('Señal de éxito')}[^:\\n]*|\\d+\\. .*${cualquiera('señal de éxito')}):`,
  'i',
);
/** Una meta sin número también avanza: cuenta los pasos al final de su señal. Devuelve lo mismo que sumarMeta, o null si esa línea no es la señal. */
export function sumarPaso(linea, cuanto = 1) {
  if (!ES_SENAL.test(linea)) return null;
  const meta = `${di('Avances', 'Steps so far')}: ${Math.max(0, Number(PASOS.exec(linea)?.[1] ?? 0) + Math.sign(cuanto))}`;
  const lo = linea.replace(PASOS, '').trimEnd();
  return { linea: `${lo}${/[:.]$/.test(lo) ? '' : '.'} ${meta}`, meta, llego: false };
}

/** Si no dicen qué pasó pero lo demás ya lo cuenta, sale de ahí: no vale la pena devolver el comando por eso. */
function seEntiende(o) {
  const hecho = (o.cierra ?? []).filter((t) => !/^[\d,\s]+$/.test(t));
  const porHacer = [...(o.primero ?? []), ...(o.cola ?? []), ...(o.usuario ?? [])];
  const cambio = [...(o.cambia ?? []).filter((c) => c.por).map((c) => c.por), ...(o.datos ?? []).map((d) => d.texto)];
  return enUnaLinea(
    [
      hecho.length && `${di('Hecho', 'Done')}: ${hecho.join('; ')}`,
      cambio.length && `${di('Cambió', 'Changed')}: ${cambio.join('; ')}`,
      porHacer.length && `${di('Por hacer', 'To do')}: ${porHacer.join('; ')}`,
    ]
      .filter(Boolean)
      .join('. '),
  );
}

/** Si lo que pasó le puede sumar a una meta y nadie lo sumó, Claude se entera. metas: las de leerPrioridades. */
export function avisoDeMeta(texto, metas) {
  const va = cuentaPara(texto, metas);
  if (!va) return '';
  const queda = sumarMeta(va.meta.senal ?? '', va.cuanto)?.meta.replace(/^(?:van?|so far)\s+/i, '');
  const avance =
    va.cuanto === 1
      ? va.meta.id.slice(1)
      : `'${va.meta.id.slice(1)}:${va.cuanto.toLocaleString(di('es-CO', 'en-US'))}'`;
  return di(
    `puede contar para su meta «${va.meta.titulo}»${queda ? ` (quedaría en ${queda})` : ''}. Si es claro que sí, súmalo con --avance ${avance}; si no, pregúntaselo en una línea`,
    `it may count toward their goal "${va.meta.titulo}"${queda ? ` (that would make it ${queda})` : ''}. If it clearly does, add it with --avance ${avance}; if not, ask in one line`,
  );
}

const AVISO = () => di('Recordatorio puesto', 'Reminder set');
const ES_AVISO = /^\s*[-*]\s*(?:Recordatorio puesto|Reminder set):/i;
/** Pone o quita (sin valor) un dato de una meta: su siguiente paso, o qué día la logró. Con `conserva`, si ya estaba, se queda el que estaba. */
function conDato(texto, meta, rotulo, valor, conserva = false) {
  const es = (l) => new RegExp(`^\\s*-\\s*${cualquiera(rotulo)}[^:\\n]*:`, 'i').test(l);
  return enSeccion(texto, `Prioridad ${meta}`, (cuerpo) =>
    valor && conserva && cuerpo.some(es)
      ? cuerpo
      : [...cuerpo.filter((l) => !es(l)), ...(valor ? [`- ${rotuloPara(texto, rotulo)}: ${valor}`] : [])],
  );
}

/** ¿Esa meta está escrita? Vacía, como viene en la plantilla, no cuenta avances. */
const hayMeta = (texto, x) =>
  new RegExp(
    `^## ${cualquiera('Prioridad')}\\s*${x}(?:\\s*[:·.-]\\s*\\S|\\s*\\n(?:(?!## )[^])*?^\\s*-\\s*${cualquiera('Qué')}:[ \\t]*\\S)`,
    'im',
  ).test(texto);

/**
 * Calcula los textos nuevos sin escribir nada.
 * `textos`: { pendientes, ahora, diario, prioridades, manual }. Devuelve { textos, informe }.
 */
export function calcular(textos, o, ahora = new Date(), idioma = 'es') {
  hablarComo(idioma === 'en');
  const que = enUnaLinea(o.que.join(' ')) || seEntiende(o);
  if (!que)
    throw new Error(
      di(
        "falta decir qué pasó. Ejemplo: node scripts/anotar.mjs 'Trigal aprobó el logo' --frente 'Trigal'",
        "say what happened. Example: node scripts/anotar.mjs 'Hillside approved the logo' --frente 'Hillside'",
      ),
    );
  const todo = [
    que,
    ...o.frentes.flatMap((f) => [f.nombre, f.siguiente ?? '']),
    ...CON_VALOR.filter((k) => k !== 'raiz').flatMap((k) => o[k] || []),
    ...(o.cambia ?? []).map((c) => c.por ?? ''),
  ];

  const hoy = fechaHoy(ahora);
  const hora = horaAhora(ahora);
  const lista = (k) => (o[k] || []).map((t) => sinPunto(t));
  const conDia = (t) => sinIso(fijarDia(t, ahora), idioma, ahora);
  const porHacer = (k) => lista(k).map(conDia);
  const conFecha = (t) => (/\(\d{4}-\d{2}-\d{2}\)/.test(t) ? t : `${t} (${hoy})`);
  /** Las tareas nuevas de una lista, cada una con su nota: el porqué o la condición, que no va en el renglón. */
  const nuevasDe = (k) =>
    (o[k] || []).map((t) => {
      // La que deja la página («Enviado el 2026-12-24: …») va tal cual: con esa fecha se escribe después el segundo mensaje
      const nota = o.notas?.[t] ? conDia(sinPunto(o.notas[t])) : o.nota && sinPunto(o.nota);
      return { punto: conFecha(conDia(sinPunto(t))), notas: nota ? [`   - ${nota}`] : [] };
    });
  const n = { ...textos };
  const avisos = [];
  const informe = { cuando: `${hoy} ${hora}`, cerradas: [], decididas: [], metas: [], cola: [], avisos };
  const alDiario = []; // lo que sale de un archivo y no se quiere perder
  for (const t of [
    ...porHacer('primero'),
    ...porHacer('cola'),
    ...porHacer('usuario'),
    ...(o.cambia ?? []).filter((c) => c.por).map((c) => conDia(sinPunto(c.por))),
  ]) {
    const dia = diaDe(t, hoy, ahora)?.dia;
    const cual = dia && festivo(new Date(`${dia}T12:00`));
    if (cual)
      avisos.push(
        di(`«${t}» cae en festivo (${cual}): díselo`, `"${t}" falls on a public holiday (${cual}): tell them`),
      );
  }

  // Cola y Del usuario: qué se cierra y qué se corrige
  const partir = (seccion) => {
    let b;
    enSeccion(n.pendientes, seccion, (cuerpo) => {
      b = partirCola(cuerpo);
      return cuerpo;
    });
    return b.filter((x) => !esLineaDeEjemplo(x.suelta ?? `- ${x.punto}`));
  };
  let bloques = partir('Cola');
  const suyas = partir('Del usuario');
  const tocadas = new Set();
  const cerradas = new Set();
  const porNumero = (x) => bloques.find((b) => b.punto && b.numero === x);
  const porPalabras = (t) => {
    const todas = [...bloques, ...suyas].filter((b) => b.punto);
    return todas[
      masParecido(
        todas.map((b) => b.punto),
        t,
      )
    ];
  };
  const noEsta = (t) =>
    di(`no encontré "${t}" en la Cola ni en Del usuario`, `"${t}" isn't in "Up next" or "Only you can do"`);
  const deHoy = []; // lo que ya se cerró hoy: pedirlo otra vez no puede cerrar otra cosa parecida
  enSeccion(n.pendientes, 'Cerrados recientes', (cuerpo) => {
    deHoy.push(...cuerpo.filter((l) => l.startsWith(`- (${hoy}) `)).map((l) => l.slice(15)));
    return cuerpo;
  });
  for (const t of lista('cierra')) {
    const numeros = /^[\d,\s]+$/.test(t) && t.split(/[,\s]+/).filter(Boolean);
    for (const x of numeros || [t]) {
      const b = numeros ? porNumero(x) : porPalabras(x);
      const ya =
        !numeros && deHoy.find((t) => coincide(t, x) >= 0.5 && coincide(t, x) > (b ? coincide(b.punto, x) : 0));
      if (ya)
        avisos.push(
          di(
            `«${sinFecha(ya)}» ya estaba cerrado: no cerré nada más`,
            `"${sinFecha(ya)}" was already closed: nothing else was closed`,
          ),
        );
      else if (b) cerradas.add(b).size && tocadas.add(b);
      else
        avisos.push(
          numeros
            ? di(
                `la Cola no tiene línea ${x}: no cerré nada ahí`,
                `"Up next" has no line ${x}: nothing was closed there`,
              )
            : noEsta(x),
        );
    }
  }
  // Una línea se corrige en su puesto, con sus notas. `aviso` es el recordatorio que la persona puso en su calendario
  for (const { cual, por, aviso } of o.cambia ?? []) {
    const b = /^\d+$/.test(cual) ? porNumero(cual) : porPalabras(cual);
    if (!b) {
      avisos.push(noEsta(cual));
      continue;
    }
    if (por) {
      // Corregir una palabra no cambia cuándo entró: de eso depende qué día es "el 24". Si dice otro día, sí entra hoy
      const entro = /\((\d{4}-\d{2}-\d{2})\)/.exec(b.punto)?.[1];
      const queda = conDia(sinPunto(por));
      b.punto =
        entro && diaDe(queda, entro, ahora)?.dia === diaDe(sinFecha(b.punto), entro, ahora)?.dia
          ? `${sinFecha(queda)} (${entro})`
          : conFecha(queda);
    }
    if (aviso) b.notas = [...b.notas.filter((l) => !ES_AVISO.test(l)), `   - ${AVISO()}: ${sinPunto(aviso)}`];
    tocadas.add(b);
  }
  const seToco = (l) => l.some((b) => tocadas.has(b));
  informe.cerradas = [...bloques, ...suyas].filter((b) => cerradas.has(b)).map((b) => b.punto);
  for (const b of cerradas)
    for (const nota of b.notas)
      alDiario.push(`${di('Nota de', 'Note on')} "${sinPunto(sinFecha(b.punto))}": ${sinVineta(nota)}`);

  if (seToco(bloques) || o.primero || o.cola || o.arriba) {
    // La que se agrega aquí mismo también tiene su puesto: «--cola 'Llamar a Ana' --arriba 2», con una sola en la lista, es esa
    const ultima = Math.max(0, ...bloques.map((b) => Number(b.numero) || 0));
    const nuevas = nuevasDe('cola').map((x, i) => ({ ...x, numero: String(ultima + 1 + i) }));
    const sube = lista('arriba')
      .map(
        (x) =>
          [...bloques, ...nuevas].find((b) => b.punto && b.numero === x) ??
          (avisos.push(
            di(`la Cola no tiene línea ${x}: no la subí`, `"Up next" has no line ${x}: nothing was moved up`),
          ),
          null),
      )
      .filter((b) => b && !cerradas.has(b));
    bloques = bloques.filter((b) => !cerradas.has(b) && !sube.includes(b));
    const primero = bloques.findIndex((b) => b.punto);
    bloques.splice(primero === -1 ? bloques.length : primero, 0, ...nuevasDe('primero'), ...sube);
    bloques.push(...nuevas.filter((b) => !sube.includes(b)));
    n.pendientes = enSeccion(n.pendientes, 'Cola', () => armarCola(bloques));
  }
  informe.cola = bloques.filter((b) => b.punto).map((b) => b.punto);

  if (seToco(suyas) || o.usuario) {
    n.pendientes = enSeccion(n.pendientes, 'Del usuario', () => [
      ...suyas.filter((b) => !cerradas.has(b)).flatMap((b) => (b.punto ? [`- ${b.punto}`, ...b.notas] : [b.suelta])),
      ...nuevasDe('usuario').flatMap((b) => [`- ${b.punto}`, ...b.notas]),
    ]);
  }
  if (o.parqueadero) {
    n.pendientes = enSeccion(n.pendientes, 'Parqueadero', (cuerpo) => [
      ...cuerpo.filter((l) => !esLineaDeEjemplo(l)),
      ...porHacer('parqueadero').map((t) => `- ${conFecha(t)}`),
    ]);
  }
  const hechas = [...lista('hechas'), ...informe.cerradas]; // hechas: lo que marcó en su tablero y estaba en un archivo suyo, no en la Cola
  if (hechas.length) {
    n.pendientes = enSeccion(n.pendientes, 'Cerrados recientes', (cuerpo) => {
      const todas = [...hechas.map((t) => `- (${hoy}) ${t}`), ...cuerpo.filter((l) => !esLineaDeEjemplo(l))];
      alDiario.push(
        ...todas
          .slice(MAX_CERRADOS)
          .map((l) => `${di('Pasa de Cerrados recientes', 'Moved from Done lately')}: ${sinVineta(l)}`),
      );
      return todas.slice(0, MAX_CERRADOS);
    });
  }

  // Punto de retorno
  for (const f of o.frentes) {
    const nombre = sinPunto(f.nombre);
    n.ahora = enSeccion(n.ahora, 'Frentes abiertos', (cuerpo) => {
      const k = buscarFrente(cuerpo, nombre);
      if (f.cerrado) {
        if (k === -1)
          avisos.push(
            di(
              `no encontré el frente "${nombre}" para cerrarlo`,
              `"${nombre}" isn't in progress, so there was nothing to close`,
            ),
          );
        const quedan = cuerpo.filter((_, i) => i !== k);
        return quedan.length ? quedan : [nada()];
      }
      const siguiente = f.siguiente ? ` ${di('Siguiente', 'Next')}: ${conPunto(conDia(sinPunto(f.siguiente)))}` : '';
      const linea = `- **${k === -1 ? nombre : nombreDeFrente(cuerpo[k])}**: ${di('último paso', 'last step')}: ${sinPunto(que)} (${hoy}).${siguiente}`;
      return k === -1
        ? [...cuerpo.filter((l) => !esLineaDeEjemplo(l)), linea]
        : cuerpo.map((l, i) => (i === k ? linea : l));
    });
  }
  if (o.sinFrente)
    avisos.push(
      di('--siguiente y --frente-cerrado necesitan --frente', '--siguiente and --frente-cerrado need a --frente'),
    );
  if (o.decidido || o.espera) {
    n.ahora = enSeccion(n.ahora, 'Espera decisión', (cuerpo) => {
      let puntos = cuerpo.filter((l) => !esLineaDeEjemplo(l));
      for (const d of lista('decidido')) {
        const k = masParecido(puntos, d);
        if (k === -1) {
          avisos.push(di(`no encontré "${d}" en Espera decisión`, `"${d}" isn't in "Waiting on your decision"`));
          continue;
        }
        informe.decididas.push(sinVineta(puntos[k]));
        puntos = puntos.filter((_, i) => i !== k);
      }
      puntos.push(...porHacer('espera').map((t) => `- ${conFecha(t)}`));
      return puntos.length ? puntos : [nada()];
    });
  }
  n.ahora = enSeccion(n.ahora, 'Última actualización', () => [`- ${hoy} ${hora} · ${que}`]);
  n.ahora = enSeccion(n.ahora, 'Si se corta aquí', (cuerpo) => {
    // Se conserva el puntero que deja /relevo. Lo demás era el paso de antes: ahora manda la Cola.
    const relevo = cuerpo.filter((l) => /relevo|handoff/i.test(l));
    const viejas = cuerpo.filter(
      (l) => !relevo.includes(l) && !/l[ií]nea 1 de la cola|cola est[aá] vac[ií]a|"up next"/i.test(l),
    );
    alDiario.push(
      ...viejas.map((l) => `${di('Pasa de Si se corta aquí', 'Moved from If this stops here')}: ${sinVineta(l)}`),
    );
    return [
      ...relevo,
      informe.cola.length
        ? `- ${di('Línea 1 de la Cola', 'First in "Up next"')}: ${conPunto(sinPunto(sinFecha(informe.cola[0])))}`
        : di('- La Cola está vacía: pregunta en qué enfocarse.', '- "Up next" is empty: ask what to focus on.'),
    ];
  });

  // Meta de la prioridad. El conteo puede estar también en el manual, que se carga siempre.
  for (const t of lista('avance')) {
    const m = /^(\d+)(?::\s*([+-]?)\$?\s*(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?))?$/.exec(t);
    if (!m)
      throw new Error(
        di(
          `--avance lleva el número de la prioridad (1, 2 o 3) y, si quieres, cuánto suma ('1:450.000'), no "${t}"`,
          `--avance takes the number of the goal (1, 2 or 3) and, if you want, how much to add ('1:450'), not "${t}"`,
        ),
      );
    const cuanto = m[3] === undefined ? 1 : aNumero(m[3]) * (m[2] === '-' ? -1 : 1);
    let hecho = null;
    let como = sumarMeta;
    const sumada = () =>
      enSeccion(n.prioridades, `Prioridad ${m[1]}`, (cuerpo) => {
        const conSenal =
          como === sumarPaso && !cuerpo.some((l) => ES_SENAL.test(l))
            ? [...cuerpo, `- ${di('Señal de éxito', 'Sign of success')}:`]
            : cuerpo;
        return conSenal.map((l) => {
          const suma = hecho ? null : como(l, cuanto);
          if (suma) hecho = suma;
          return suma ? suma.linea : l;
        });
      });
    if (!hayMeta(n.prioridades, m[1])) {
      avisos.push(
        di(
          `no encontré la prioridad ${m[1]} en su perfil: no sumé nada`,
          `goal ${m[1]} isn't in their profile: nothing was added`,
        ),
      );
      continue;
    }
    let conMeta = sumada();
    if (!hecho) {
      // sin número, cuenta un avance
      como = sumarPaso;
      conMeta = sumada();
      avisos.push(
        di(
          `la prioridad ${m[1]} no tiene número y quedó como un avance. Si ya dijo qué sigue, ponlo con --paso '${m[1]}: …'; si se puede contar, termina su señal de éxito con "Va X de Y" en prioridades.md y en manual.md, los dos en su perfil`,
          `goal ${m[1]} has no number, so it was noted as a step. If they already said what comes next, add it with --paso '${m[1]}: …'; if it can be counted, end its sign of success with "So far X of Y" in priorities.md and in manual.md, both in their profile`,
        ),
      );
    }
    n.prioridades = conMeta;
    if (como === sumarPaso) {
      if (cuanto > 0) n.prioridades = conDato(n.prioridades, m[1], 'Siguiente paso');
    } else n.prioridades = conDato(n.prioridades, m[1], 'Lograda', hecho.llego && hoy, true);
    informe.metas.push(`${di('prioridad', 'goal')} ${m[1]}: ${hecho.meta}`);
    if (hecho.llego)
      avisos.push(
        di(
          `la prioridad ${m[1]} llegó a su meta: propón celebrarlo y escoger la siguiente`,
          `goal ${m[1]} is reached: suggest celebrating and picking the next one`,
        ),
      );
    if (n.manual)
      n.manual = n.manual
        .split('\n')
        .map((l) =>
          l.startsWith(`${m[1]}. `)
            ? como === sumarPaso
              ? (como(l, cuanto)?.linea ?? l)
              : l.replace(CONTEO, () => hecho.meta)
            : l,
        )
        .join('\n');
  }

  const laMeta = (cual) => {
    if (hayMeta(n.prioridades, cual)) return true;
    avisos.push(
      di(
        `no encontré la prioridad ${cual} en su perfil: no la cambié`,
        `goal ${cual} isn't in their profile: it wasn't changed`,
      ),
    );
    return false;
  };
  for (const t of lista('paso')) {
    const [, cual, paso] = /^(\d+)\s*:\s*(\S.*)$/.exec(t) ?? [];
    if (!cual)
      throw new Error(
        di(
          `--paso lleva el número de la meta y lo que sigue ('3: pesar lo que bota'), no "${t}"`,
          `--paso takes the number of the goal and what comes next ('3: weigh what gets thrown out'), not "${t}"`,
        ),
      );
    if (laMeta(cual)) n.prioridades = conDato(n.prioridades, cual, 'Siguiente paso', conDia(paso));
  }
  for (const t of lista('lograda'))
    if (laMeta(t)) n.prioridades = conDato(conDato(n.prioridades, t, 'Siguiente paso'), t, 'Lograda', hoy, true);

  // Lo que hoy es así
  for (const d of o.datos ?? []) {
    const r = ponerDato(n.datos ?? '', d.texto, { hasta: d.hasta, ahora, idioma });
    n.datos = r.contenido;
    (informe.datos ??= []).push(
      `${r.texto}${r.antes.length ? di(` (antes decía «${r.antes.join(' · ')}»)`, ` (it used to say "${r.antes.join(' · ')}")`) : ''}`,
    );
    alDiario.push(...r.antes.map((x) => `${di('Ya no es así', 'No longer true')}: ${x}`));
    avisos.push(
      ...r.casi.map((x) =>
        di(
          `sigue guardado «${x}», que habla casi de lo mismo: si ya no es cierto, node scripts/memoria.mjs borrar '${enBreve(x)}'`,
          `"${x}" is still saved, and it's about nearly the same thing: if it's no longer true, node scripts/memoria.mjs borrar '${enBreve(x)}'`,
        ),
      ),
    );
  }

  // Diario: el hito y, debajo, lo que salió de los otros archivos.
  const previo = n.diario ? n.diario.trimEnd() : tituloDiario(hoy);
  n.diario = `${previo}\n${[que.replace(/^-\s*/, ''), ...alDiario].map((l) => `- ${hora} · ${l}`).join('\n')}\n`;

  // Registro de decisiones: solo se agrega
  if (o.porque && !o.decision) avisos.push(di('--porque necesita --decision', '--porque needs a --decision'));
  if (o.decision) {
    const porque = lista('porque');
    const nuevas = lista('decision').map(
      (t, i) =>
        `## ${hoy} · ${t.length > 80 ? `${t.slice(0, 79).replace(/\s+\S*$/, '')}…` : t}\n\n- ${di('Decisión', 'Decision')}: ${conPunto(t)}${porque[i] ? `\n- ${di('Por qué', 'Why')}: ${conPunto(porque[i])}` : ''}`,
    );
    n.registro = `${(n.registro || di('# Registro de decisiones', '# Decision log')).trimEnd()}\n\n${nuevas.join('\n\n')}\n`;
    informe.registradas = lista('decision');
  }

  for (const k of ['pendientes', 'ahora', 'prioridades'])
    if (n[k] !== textos[k]) n[k] = `${n[k].replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
  return { textos: n, informe };
}

const RUTAS = (dia) => ({
  pendientes: 'bitacora/pendientes.md',
  ahora: 'bitacora/ahora.md',
  diario: `bitacora/diario/${dia}.md`,
  prioridades: 'perfil/prioridades.md',
  manual: 'perfil/manual.md',
  registro: 'decisiones/registro.md',
  datos: DATOS,
});
const rutaCopia = (raiz) => path.join(raiz, '.atajo', 'anotar-antes.json');
const leerCrudo = (ruta) => (fs.existsSync(ruta) ? fs.readFileSync(ruta, 'utf8') : null);
function leerCopias(raiz) {
  try {
    return [JSON.parse(leerCrudo(rutaCopia(raiz)) ?? '[]')].flat();
  } catch {
    return [];
  }
}
function guardarCopias(raiz, copias) {
  fs.mkdirSync(path.dirname(rutaCopia(raiz)), { recursive: true });
  fs.writeFileSync(rutaCopia(raiz), `${JSON.stringify(copias.slice(-MAX_DESHACER))}\n`, 'utf8');
}
/** Escribe todos los cambios o ninguno: si un archivo no se deja, los demás vuelven a como estaban. { ruta, antes, salida }; null es que no hay archivo. */
function escribirTodos(raiz, cambios) {
  const poner = (ruta, texto) => {
    if (texto === null) {
      fs.rmSync(rutaDe(raiz, ruta), { force: true });
      return;
    }
    fs.mkdirSync(path.dirname(rutaDe(raiz, ruta)), { recursive: true });
    escribirEncima(rutaDe(raiz, ruta), texto);
  };
  for (const [k, { ruta, salida }] of cambios.entries()) {
    try {
      poner(ruta, salida);
    } catch (e) {
      for (const c of cambios.slice(0, k)) poner(c.ruta, c.antes);
      if (!/^(?:EPERM|EACCES|EBUSY|EROFS)$/.test(e.code)) throw e;
      throw new Error(
        di(
          `${lugar(raiz, ruta)} está abierto en otro programa o es de solo lectura. Al cerrarlo ya se puede`,
          `${lugar(raiz, ruta)} is open in another program or read-only. Close it and it will work`,
        ),
        { cause: e },
      );
    }
  }
}

/** Anota y guarda cómo estaba todo antes, para poder deshacer. Devuelve el informe en texto. */
export function anotar(raiz, o, ahora = new Date()) {
  crearDatosFaltantes(raiz);
  const rutas = RUTAS(fechaHoy(ahora));
  const antes = {};
  const textos = {};
  for (const [k, r] of Object.entries(rutas)) {
    antes[k] = fs.existsSync(rutaDe(raiz, r)) ? leerParaEscribir(rutaDe(raiz, r)) : null;
    textos[k] = (antes[k] ?? '').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
  }
  const { textos: nuevos, informe } = calcular(textos, o, ahora, comoLeHablo(raiz));
  const meta = o.avance ? '' : avisoDeMeta([...o.que, ...informe.cerradas].join('; '), leerPrioridades(raiz));
  if (meta) informe.avisos.push(meta);
  for (const m of o.mensajes ?? []) {
    const k = `mensaje:${m.titulo}`;
    rutas[k] = `mensajes/${paraNombre(m.titulo) || 'mensaje'}.md`;
    antes[k] = fs.existsSync(rutaDe(raiz, rutas[k])) ? leerParaEscribir(rutaDe(raiz, rutas[k])) : null;
    textos[k] = (antes[k] ?? '').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
    nuevos[k] = `# ${m.titulo}\n\n${m.texto.replaceAll('\r\n', '\n')}\n`;
  }
  // Se respeta el fin de línea que ya tenía el archivo.
  const cambian = Object.entries(rutas)
    .filter(([k]) => nuevos[k] !== textos[k])
    .map(([k, r]) => ({
      ruta: r,
      antes: antes[k],
      salida: antes[k]?.includes('\r\n') ? nuevos[k].replaceAll('\n', '\r\n') : nuevos[k],
    }));
  // Al diario otros programas le agregan sus líneas (lib/rastro.mjs): para deshacer se quita lo que puso esta anotación, no lo de ellos
  const agrego = (a) =>
    a.ruta === rutas.diario && a.salida.startsWith(a.antes ?? '')
      ? { agrego: a.salida.slice((a.antes ?? '').length) }
      : {};
  const copia = {
    id: randomUUID(),
    cuando: informe.cuando,
    archivos: cambian.map((a) => ({ ruta: a.ruta, antes: a.antes, despues: huella(a.salida), ...agrego(a) })),
  };
  const copias = leerCopias(raiz);
  guardarCopias(raiz, [...copias, copia]);
  if ((o.primero || o.arriba) && informe.cola[0]) ponerPrimera(raiz, informe.cola[0], ahora); // si no, lo de hoy le pasaría por encima
  try {
    escribirTodos(raiz, cambian);
  } catch (e) {
    guardarCopias(raiz, copias);
    throw e;
  }

  const max = Number(leerKit(raiz).inicio.ahora_max_lineas) || 60;
  const largo = nuevos.ahora.trimEnd().split('\n').length;
  const elNombre = (r) => lugar(raiz, r).split('/').at(-1);
  if (largo > max)
    informe.avisos.push(
      di(
        `ahora.md tiene ${largo} líneas y el límite es ${max}: cierra frentes viejos`,
        `now.md has ${largo} lines and the limit is ${max}: close what is no longer in progress`,
      ),
    );
  const y = informe.cola.length - 5;
  return [
    `${di('Anotado', 'Noted')} ${informe.cuando} ${di('en', 'in')} ${copia.archivos.map((a) => elNombre(a.ruta)).join(', ')}.${informe.metas.length ? ` ${di('Meta', 'Goal')}: ${informe.metas.join('; ')}.` : ''}`,
    informe.cerradas.length && `${di('Cerrado', 'Closed')}: ${informe.cerradas.join(' | ')}`,
    o.mensajes?.length &&
      `${di('Guardado para usarlo otra vez, en', 'Kept to use again, in')} ${lugar(raiz, 'mensajes')}/: ${o.mensajes.map((m) => m.titulo).join(', ')}.`,
    informe.decididas.length &&
      `${di('Ya no espera decisión', 'No longer waiting on a decision')}: ${informe.decididas.join(' | ')}`,
    informe.datos && `${di('Lo tendré en cuenta siempre', "I'll always keep in mind")}: ${informe.datos.join(' | ')}`,
    informe.registradas &&
      `${di('En el registro de decisiones', 'In the decision log')}: ${informe.registradas.join(' | ')}`,
    informe.cola.length
      ? `${di('Cola', 'Up next')}: ${informe.cola
          .slice(0, 5)
          .map((t, k) => `${k + 1}. ${t}`)
          .join(' | ')}${y > 0 ? di(` | y ${y} más`, ` | and ${y} more`) : ''}`
      : di('Cola: vacía.', 'Up next: empty.'),
    informe.avisos.length && `${di('Ojo', 'Note')}: ${informe.avisos.join('; ')}.`,
    di('Si la persona dice "deshazlo"', 'If they say "undo that"') + ': node scripts/anotar.mjs --deshacer',
  ]
    .filter(Boolean)
    .join('\n');
}

/** El id de la última anotación: con él, el tablero deshace solo lo suyo. */
export const ultimaAnotacion = (raiz) => leerCopias(raiz).at(-1)?.id ?? '';

/** Vuelve atrás la última anotación. Un archivo que cambió después no se toca. Con `solo`, únicamente si es esa y se puede deshacer entera. */
export function deshacer(raiz, { solo } = {}) {
  hablarComo(raiz);
  const copias = leerCopias(raiz);
  const copia = copias.pop();
  if (!copia) return di('No hay ninguna anotación para deshacer.', 'There is nothing to undo.');
  if (solo && copia.id !== solo)
    throw new Error(di('después de eso se anotó otra cosa', 'something else was noted after that'));
  const vuelven = [];
  const tocados = [];
  for (const { ruta, antes, despues, agrego } of copia.archivos) {
    const actual = leerCrudo(rutaDe(raiz, ruta));
    if (actual !== null && huella(actual) === despues) vuelven.push({ ruta, antes: actual, salida: antes });
    else if (antes && agrego && actual?.split(agrego).length === 2)
      vuelven.push({ ruta, antes: actual, salida: actual.replace(agrego, () => '') });
    else tocados.push(lugar(raiz, ruta));
  }
  if (solo && tocados.length)
    throw new Error(di(`${tocados.join(', ')} cambió después`, `${tocados.join(', ')} changed afterwards`));
  escribirTodos(raiz, vuelven);
  guardarCopias(raiz, copias);
  const vueltos = vuelven.map((a) => lugar(raiz, a.ruta));
  return [
    vueltos.length
      ? di(
          `Deshecha la anotación de ${copia.cuando}: ${vueltos.join(', ')}.`,
          `Undone, the note from ${copia.cuando}: ${vueltos.join(', ')}.`,
        )
      : di(`No deshice la anotación de ${copia.cuando}.`, `The note from ${copia.cuando} was not undone.`),
    tocados.length &&
      di(
        `Cambiaron después y no los toqué: ${tocados.join(', ')}. Corrígelos a mano.`,
        `These changed afterwards, so they were left alone: ${tocados.join(', ')}. Fix them by hand.`,
      ),
    copias.length &&
      di(
        `Antes de esa hay otra, de ${copias.at(-1).cuando}: se deshace repitiendo el comando.`,
        `There is an earlier one, from ${copias.at(-1).cuando}: run the command again to undo it.`,
      ),
  ]
    .filter(Boolean)
    .join('\n');
}

if (esEjecucionDirecta(import.meta.url)) {
  try {
    ayudaSiLaPiden();
    encontrarRaiz(); // para que hasta un error en las opciones salga en su idioma
    const contesto = yaContesto();
    const o = leerOpciones(argumentos());
    const raiz = encontrarRaiz([o.raiz?.[0]]);
    if (!raiz) throw new Error('no encontré kit.json hacia arriba');
    const dice = deAUno(raiz, () => (o.deshacer ? deshacer(raiz) : anotar(raiz, o)));
    console.log(dice);
    const doble =
      o.datos && !o.deshacer
        ? (await import('./lib/buscar.mjs')).avisoDeDosPartes(
            raiz,
            o.datos.map((d) => d.texto),
          )
        : '';
    if (doble) console.log(doble);
    try {
      marcarListas(raiz);
    } catch {
      /* en el próximo mensaje se le cuentan otra vez */
    }
    if (contesto && !doble && !o.deshacer && !/^(?:Ojo|Note): /m.test(dice)) console.log(aquiTermina()); // con un aviso, todavía hay algo que hacer o que decirle
  } catch (error) {
    console.error(di(`Atajo: no anoté nada: ${error.message}`, `Atajo: nothing was noted: ${error.message}`));
    process.exitCode = 1;
  }
}
