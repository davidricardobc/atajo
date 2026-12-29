#!/usr/bin/env node
// Llena el perfil de la persona con un solo comando y arma el plan de su semana. Lo usa /arranque.
// Antes eran unas catorce lecturas y ediciones: la persona esperaba, y a veces le salía un permiso que no entendía.
//
// Uso (comillas simples; solo lo que la persona dijo, que lo demás se queda como está). Ninguna opción es obligatoria: si de paso
// contó a qué se dedica, basta con --oficio.
//   node scripts/perfil.mjs --nombre 'Marta Ospina' --oficio 'panadería en Envigado' [opciones]
//     --llamar 'doña Marta'           cómo se le dice; si no, su primer nombre
//     --trato usted|tu|vos            cómo se le habla
//     --meta 'Vender más tortas'      hasta tres. Reemplaza las de antes, que quedan en el diario
//       --va '1 de 4'                 después de su --meta, si se cuenta ('$0 de $3.000.000'): así cada avance se suma solo
//       --medida 'de 6 a 12 al mes'   si dio un número que no está en la meta
//       --hasta 2027-03-22            si no, el día que diga la meta («antes del 22 de enero») o tres meses desde hoy
//     --otra-meta 'Juntar la matrícula'   la suma a las que ya tiene, sin tocarlas; lleva lo mismo detrás
//     --semana 'Pagar la harina, hoy martes'   una tarea; se repite, en orden
//     --despues 'Cambiar el logo'              lo que no entra esta semana; se repite
//     --quita-tiempo 'Contestar precios'       lo que más se repite: queda abierto para resolverlo primero
//     --nunca 'Escribirle a un cliente'        lo que no se hace sin preguntarle; se repite
//     --autonomia prudente|equilibrado|autonomo   (en inglés: careful, balanced, independent)
//   node scripts/perfil.mjs           muestra cómo está, sin cambiar nada
//
// Repetirlo el mismo día corrige: las tareas que puso antes se cambian por las nuevas y las que anotó la persona se quedan.

import fs from 'node:fs';
import path from 'node:path';
import {
  argumentos,
  ayudaSiLaPiden,
  cambiarAjustes,
  crearDatosFaltantes,
  deAUno,
  encontrarRaiz,
  enSeccion,
  enUnaLinea,
  esEjecucionDirecta,
  extraerSeccion,
  fechaHoy,
  leerKit,
  leerParaEscribir,
  leerTexto,
  MARCA_PLANTILLA,
  nada,
  opcionDesconocida,
  plano,
  revisarMonto,
  sinPuntoFinal,
  yaContesto,
  aquiTermina,
} from './lib/comun.mjs';
import { diaDe, fijarDia, sinIso } from './lib/fechas.mjs';
import { cualquiera, di, enIngles, hablarComo, rotuloPara } from './lib/idiomas.mjs';
import { lugar, rutaDe } from './lib/lugares.mjs';
import { autonomia, enTresMeses, manualNuevo, NIVELES, nombreDeNivel, quienEsHoy, tratoDicho } from './lib/manual.mjs';
import { guardar, MANUAL } from './lib/memoria.mjs';
import { conNombre, enSuTrato, leerPersona, leerPrioridades, trato } from './lib/persona.mjs';
import { leerSemana } from './lib/semana.mjs';
import { anotar } from './anotar.mjs';

const UNICAS = ['nombre', 'llamar', 'oficio', 'trato', 'quita-tiempo', 'autonomia', 'raiz'];
const VARIAS = ['semana', 'despues', 'nunca'];
const DE_META = ['medida', 'va', 'hasta'];
const sinPunto = (t) => sinPuntoFinal(enUnaLinea(t));

export function leerOpciones(argv) {
  const o = { metas: [] };
  for (let i = 0; i < argv.length; i++) {
    const [, nombre, pegado] = /^--([^=]*)(?:=([\s\S]*))?$/.exec(argv[i]) ?? [];
    if (nombre === undefined)
      throw new Error(
        di(
          `"${argv[i]}" va suelto: ¿le falta su opción (--semana, --meta…)?`,
          `"${argv[i]}" is on its own: is its option missing (--semana, --meta…)?`,
        ),
      );
    if (![...UNICAS, ...VARIAS, ...DE_META, 'meta', 'otra-meta'].includes(nombre))
      throw opcionDesconocida(nombre, ['meta', 'otra-meta', ...UNICAS, ...VARIAS, ...DE_META]);
    const valor = pegado ?? argv[++i];
    if (!valor || valor.startsWith('--'))
      throw new Error(di(`--${nombre} necesita un texto`, `--${nombre} needs a text`));
    revisarMonto(valor);
    if (nombre === 'meta' || nombre === 'otra-meta') {
      o.metas.push({ que: sinPunto(valor) });
      o.suma ||= nombre === 'otra-meta';
    } else if (DE_META.includes(nombre)) {
      if (!o.metas.length)
        throw new Error(di(`--${nombre} va después de su --meta`, `--${nombre} goes after its --meta`));
      o.metas.at(-1)[nombre] = sinPunto(valor);
    } else if (VARIAS.includes(nombre)) (o[nombre] ??= []).push(sinPunto(valor));
    else o[nombre] = nombre === 'raiz' ? valor : sinPunto(valor);
  }
  if (o.metas.length > 3)
    throw new Error(
      di(
        'son hasta tres metas: deja las que más importan y las demás van con --despues',
        'three goals at most: keep the ones that matter most and put the rest under --despues',
      ),
    );
  for (const m of o.metas) {
    m.va ??= seCuenta(m);
    if (m.va) m.va = m.va.replace(/^(?:van?|so far)\s+/i, '');
    if (m.va && !/^\$?\s?[\d.,]+\s+(?:de|of)\s+\$?\s?[\d.,]+$/i.test(m.va))
      throw new Error(
        di(
          `--va se escribe como '6 de 12' o '$0 de $3.000.000', no "${m.va}"`,
          `--va is written like '6 of 12' or '$0 of $3,000', not "${m.va}"`,
        ),
      );
    if (m.hasta && !/^\d{4}-\d{2}-\d{2}$/.test(m.hasta))
      throw new Error(
        di(
          `--hasta es una fecha como 2027-03-22, no "${m.hasta}"`,
          `--hasta is a date like 2027-03-22, not "${m.hasta}"`,
        ),
      );
  }
  if (o.trato && !/^(?:usted|t[uú]|vos)$/i.test(o.trato))
    throw new Error(di('--trato es usted, tu o vos', '--trato is only for Spanish: usted, tu or vos'));
  if (o.autonomia) {
    const dijo = plano(o.autonomia);
    o.autonomia = Object.keys(NIVELES).find((n) => n === dijo || NIVELES[n][0] === dijo);
    if (!o.autonomia)
      throw new Error(
        di(
          `--autonomia es ${Object.keys(NIVELES).join(', ')}`,
          `--autonomia is ${Object.values(NIVELES)
            .map(([n]) => n)
            .join(', ')}`,
        ),
      );
  }
  return o;
}

/** Cambia el texto de un archivo de la persona, le quita la marca de plantilla y respeta su fin de línea. */
function cambiar(raiz, rel, hacer) {
  const ruta = rutaDe(raiz, rel);
  const crudo = fs.existsSync(ruta) ? leerParaEscribir(ruta) : '';
  const antes = crudo.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
  const nuevo = `${hacer(antes.replace(`${MARCA_PLANTILLA}\n`, ''))
    .replace(/^(actualizado|updated):.*$/m, `$1: ${fechaHoy()}`)
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd()}\n`;
  if (nuevo === antes) return;
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, crudo.includes('\r\n') ? nuevo.replaceAll('\n', '\r\n') : nuevo, 'utf8');
}

/** Pone el valor de "- Clave: …"; si la línea no está, la agrega a esa sección. */
function conCampo(texto, clave, valor, seccion) {
  const linea = new RegExp(`^(\\s*-\\s*${cualquiera(clave)}[^:\\n]*:).*$`, 'im');
  return linea.test(texto)
    ? texto.replace(linea, (_, a) => `${a} ${valor}`)
    : enSeccion(texto, seccion, (c) => [...c, `- ${rotuloPara(texto, clave)}: ${valor}`]);
}

/** «Vender 400,000 en enero» ya trae su cuenta: empieza en cero y cada venta suma, aunque nadie haya puesto --va. */
function seCuenta(m) {
  const dicho = `${m.que} ${m.medida ?? ''}`;
  const cifras = [...dicho.matchAll(/(?<![\d.,])(\$?\s?)(\d{1,3}(?:[.,]\d{3})+)(?![.,]?\d)/g)];
  if (
    cifras.length !== 1 ||
    !/(?<!\p{L})(?:vend\p{L}*|ventas?|factur\p{L}*|sell\p{L}*|sales?|revenue)(?!\p{L})/iu.test(dicho)
  )
    return undefined;
  const [, signo, cifra] = cifras[0];
  return `${signo.trim()}0 de ${signo.trim()}${cifra}`;
}
const conConteo = (m) =>
  [m.medida, m.va && `${di('Va', 'So far')} ${m.va.replace(/\s(?:of|de)\s/i, di(' de ', ' of '))}`]
    .filter(Boolean)
    .join('. ') || di('por definir con la persona', 'to be agreed');
const ES_META = new RegExp(`^## ${cualquiera('Prioridad')}\\s*\\d`, 'i');

/** Escribe las metas y devuelve la lista completa. Con `suma`, las pone después de las que ya hay, sin tocarlas; `siguen`: las que no ha logrado. */
function escribirMetas(raiz, metas, hasta, { suma = false, siguen = [] } = {}) {
  cambiar(raiz, 'perfil/prioridades.md', (t) => {
    const r = (rotulo) => rotuloPara(t, rotulo);
    const partes = t.split(/^(?=## )/m);
    const van = suma ? partes.filter((p) => ES_META.test(p)).length : 0;
    const puestas = metas
      .map(
        (m, i) =>
          `## ${r('Prioridad')} ${van + i + 1}\n\n- ${r('Qué')}: ${m.que}\n- ${r('Fecha límite')}: ${m.hasta}\n- ${r('Señal de éxito')}: ${conConteo(m)}\n`,
      )
      .join('\n');
    const i = suma ? partes.findLastIndex((p) => ES_META.test(p)) + 1 : partes.findIndex((p) => ES_META.test(p));
    const quedan = suma ? partes : partes.filter((p) => !ES_META.test(p));
    quedan.splice(i === -1 ? quedan.length : i, 0, `${puestas}\n`);
    return quedan
      .join('')
      .replace(
        new RegExp(`^${cualquiera('Trimestre')}: .*$`, 'm'),
        di(`Trimestre: desde ${fechaHoy()} hasta ${hasta}.`, `Quarter: from ${fechaHoy()} to ${hasta}.`),
      );
  });
  return [...siguen.map((m) => ({ que: m.titulo, hasta: m.fecha, medida: m.senal })), ...metas]
    .map(
      (m, i) =>
        `${i + 1}. ${m.que} · ${di('fecha', 'due')}: ${m.hasta} · ${di('señal de éxito', 'sign of success')}: ${conConteo(m)}`,
    )
    .join('\n');
}

function escribirManual(raiz, o, metas, hasta) {
  const ruta = rutaDe(raiz, MANUAL);
  if (!fs.existsSync(ruta) || leerTexto(ruta).includes(MARCA_PLANTILLA)) {
    const nuevo = manualNuevo(raiz, { dicho: o.trato, nivel: o.autonomia, metas, hasta });
    cambiar(raiz, MANUAL, () => nuevo);
    return;
  }
  const { nombre, conocida } = leerPersona(raiz);
  cambiar(raiz, MANUAL, (t) => {
    let n = t;
    const seHabla = new RegExp(`^- ${cualquiera('Idioma y trato')}:.*$`, 'm');
    const linea = `- ${rotuloPara(n, 'Idioma y trato')}: ${tratoDicho(o.trato)}.`;
    if (o.nombre || o.llamar || o.oficio)
      n = enSeccion(conocida ? conNombre(n, nombre) : n, 'Quién es la persona', (c) => [
        `- ${quienEsHoy(raiz)}`,
        ...c.slice(1),
      ]);
    if (o.trato) n = seHabla.test(n) ? n.replace(seHabla, linea) : enSeccion(n, 'Cómo hablarme', (c) => [linea, ...c]);
    if (metas)
      n = enSeccion(n, 'Prioridades del trimestre', () => [metas]).replace(
        new RegExp(`^(## ${cualquiera('Prioridades del trimestre')}).*$`, 'm'),
        `$1 (${di('hasta', 'until')} ${hasta})`,
      );
    if (o.autonomia)
      n = enSeccion(n, 'Autonomía', () => autonomia(o.autonomia)).replace(
        new RegExp(`^(## ${cualquiera('Autonomía')}).*$`, 'm'),
        `$1: ${di('nivel ', '')}${nombreDeNivel(o.autonomia)}`,
      );
    return n;
  });
}

const rutaPuesto = (raiz) => path.join(raiz, '.atajo', 'arranque.json');
const leerPuesto = (raiz) => {
  try {
    return JSON.parse(leerTexto(rutaPuesto(raiz)));
  } catch {
    return {};
  }
};

function escribirSemana(raiz, o, ahora) {
  const antes = leerPuesto(raiz);
  const deHoy = antes.dia === fechaHoy(ahora) ? antes : {};
  const sinFecha = (l) => plano(l.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '').replace(/\s*\(\d{4}-\d{2}-\d{2}\)\s*$/, ''));
  const comoQuedo = (t) => plano(sinIso(fijarDia(t, ahora), enIngles(raiz) ? 'en' : 'es', ahora)); // "mañana" quedó como "el jueves 24"
  const sobra = new Set(
    [...(o.semana ? (deHoy.semana ?? []) : []), ...(o.despues ? (deHoy.despues ?? []) : [])].map(comoQuedo),
  );
  cambiar(raiz, 'bitacora/pendientes.md', (t) => {
    let n = t;
    for (const s of ['Cola', 'Parqueadero'])
      if (extraerSeccion(n, s))
        n = enSeccion(n, s, (c) =>
          c.filter((l) => !sobra.has(sinFecha(l)) && !/^\d+[.)]\s+(?:Correr|Run) `\/\w+`/.test(l)),
        );
    return n;
  });
  if (o['quita-tiempo'] && deHoy.quita && deHoy.quita !== o['quita-tiempo']) {
    cambiar(raiz, 'bitacora/ahora.md', (t) =>
      enSeccion(t, 'Frentes abiertos', (c) => c.filter((l) => !l.includes(`**${deHoy.quita}**`))),
    );
  }
  anotar(
    raiz,
    {
      que: [
        deHoy.dia
          ? di('Corregido el plan de la semana', "This week's plan, corrected")
          : di('Plan de la semana listo', "This week's plan is ready"),
      ],
      frentes: o['quita-tiempo']
        ? [
            {
              nombre: o['quita-tiempo'],
              siguiente: di(
                'pedir lo que falte y dejarlo listo para usar',
                "ask for whatever's missing and leave it ready to use",
              ),
            },
          ]
        : [],
      cola: o.semana,
      parqueadero: o.despues,
    },
    ahora,
  );
  // Sin frentes todavía, que no quede el de la instalación
  cambiar(raiz, 'bitacora/ahora.md', (t) =>
    enSeccion(t, 'Frentes abiertos', (c) => {
      const l = c.filter((x) => !/\*\*(?:Instalación de|Installing) Atajo\*\*/.test(x));
      return l.length ? l : [nada()];
    }),
  );
  fs.writeFileSync(
    rutaPuesto(raiz),
    `${JSON.stringify({ dia: fechaHoy(ahora), semana: o.semana ?? deHoy.semana, despues: o.despues ?? deHoy.despues, quita: o['quita-tiempo'] ?? deHoy.quita })}\n`,
    'utf8',
  );
}

/** El plan de la semana, para mostrarlo tal cual. Sale de los archivos: es lo que quedó escrito. */
export function plan(raiz, ahora = new Date()) {
  const en = enIngles(raiz);
  const { nombre, usted } = trato(raiz);
  const dia = (f, conSemana) =>
    f
      .toLocaleDateString(en ? 'en-US' : 'es-CO', {
        ...(conSemana ? { weekday: 'long' } : {}),
        day: 'numeric',
        month: 'long',
      })
      .replace(/^(\p{L}+), (\d)/u, en ? '$1, $2' : '$1 $2');
  const { cola, despues: luego, metas } = leerSemana(raiz);
  const hasta = metas
    .map((m) => m.hasta)
    .filter((f) => /^\d{4}-/.test(f))
    .sort()
    .at(-1);
  const lista = (l, tope) =>
    [
      ...l.slice(0, tope).map((x, i) => `${i + 1}. ${x}`),
      ...(l.length > tope ? [en ? `(and ${l.length - tope} more)` : `(y ${l.length - tope} más)`] : []),
    ].join('\n');
  const palabras = (t) =>
    (plano(t).match(/[\p{L}\p{N}.,]+/gu) ?? [])
      .map((x) => x.replace(/[.,]+$/, ''))
      .filter((x) => x.length > 2 || /\d/.test(x));
  const conMedida = ({ titulo, medida, van, total }) => {
    const dichas = palabras(titulo);
    const aporta = palabras(medida).some((x) => !dichas.includes(x));
    const yaDice = aporta ? [...dichas, ...palabras(medida)] : dichas;
    return `${titulo}${aporta ? `: ${medida}` : ''}${van && /[1-9]/.test(van) && !palabras(`${van} ${total}`).every((x) => yaDice.includes(x)) ? (en ? ` (${van} of ${total} so far)` : ` (${enSuTrato(raiz, { es: 'llevas', usted: 'lleva' })} ${van} de ${total})`) : ''}`;
  };
  const suya = usted ? 'Su' : 'Tu';
  return [
    `**${en ? 'Your week' : `${suya} semana`}${nombre ? `, ${nombre}` : ''}** · ${dia(ahora, true)}`,
    metas.length &&
      `**${en ? 'What you want to achieve' : `Lo que ${enSuTrato(raiz, { es: 'quieres', usted: 'quiere' })} lograr`}**${hasta ? (en ? ` (by ${dia(new Date(`${hasta}T12:00`))})` : ` (de aquí al ${dia(new Date(`${hasta}T12:00`))})`) : ''}\n${lista(metas.map(conMedida), 3)}`,
    cola.length && `**${en ? 'This week' : 'Esta semana'}**\n${lista(cola, 5)}`,
    luego.length && `**${en ? 'For later' : 'Para después'}:** ${luego.slice(0, 4).join('; ')}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** Escribe lo que venga en `o` y devuelve el plan. */
export function llenar(raiz, o, ahora = new Date()) {
  hablarComo(raiz);
  crearDatosFaltantes(raiz);
  const deAntes = o.metas.length ? leerPrioridades(raiz) : [];
  const siguen = o.suma
    ? deAntes.filter((m) => !m.lograda && !o.metas.some((x) => plano(x.que) === plano(m.titulo)))
    : [];
  if (siguen.length + o.metas.length > 3)
    throw new Error(
      di(
        `son hasta tres metas, y ya tiene: ${siguen.map((m) => m.titulo).join('; ')}. Pregúntale cuál sale y manda las que quedan, cada una con --meta`,
        `three goals at most, and they already have: ${siguen.map((m) => m.titulo).join('; ')}. Ask which one goes and send the ones that stay, each with --meta`,
      ),
    );
  for (const m of o.metas) {
    const d = diaDe(m.que, '', ahora);
    m.hasta ??= d?.faltan > 0 ? d.dia : enTresMeses(ahora);
  }
  const hasta =
    [...siguen.map((m) => m.fecha), ...o.metas.map((m) => m.hasta)]
      .filter((f) => /^\d{4}-/.test(f))
      .sort()
      .at(-1) ?? enTresMeses(ahora);
  if (o.nombre || o.llamar || o.oficio) {
    cambiar(raiz, 'perfil/quien-soy.md', (t) => {
      let n = t;
      if (o.nombre) n = conCampo(n, 'Nombre completo', o.nombre, 'Nombre y cómo quiero que me llamen');
      if (o.llamar || o.nombre)
        n = conCampo(n, 'Cómo me llama', o.llamar ?? o.nombre.split(/\s+/)[0], 'Nombre y cómo quiero que me llamen');
      if (o.oficio) n = conCampo(n, 'En una frase', o.oficio, 'A qué me dedico');
      return n;
    });
  }
  const metas = o.metas.length
    ? escribirMetas(raiz, o.metas, hasta, { suma: o.suma && deAntes.length > 0, siguen })
    : '';
  if (metas || ['nombre', 'llamar', 'oficio', 'trato', 'autonomia'].some((k) => o[k]))
    escribirManual(raiz, o, metas, hasta);
  if (o.autonomia) cambiarAjustes(raiz, (a) => ({ ...a, autonomia: o.autonomia }));
  for (const regla of o.nunca ?? []) {
    try {
      guardar(raiz, regla, { en: 'nunca' });
    } catch (e) {
      if (!e.parecidas) throw e;
    } // si ya estaba dicha, no se repite
  }
  if (o.semana || o.despues || o['quita-tiempo'] || (o.metas.length && !o.suma)) escribirSemana(raiz, o, ahora);
  if (o.suma) {
    anotar(
      raiz,
      { que: [`${di('Meta nueva', 'New goal')}: ${o.metas.map((m) => m.que).join('; ')}`], frentes: [] },
      ahora,
    );
    return `${di('Sus metas', 'Their goals')}:\n${metas}`;
  }
  const cambiaron = deAntes.filter((m) => !o.metas.some((x) => plano(x.que) === plano(m.titulo)));
  if (cambiaron.length && leerPuesto(raiz).dia)
    anotar(
      raiz,
      {
        que: [
          `${di('Metas de antes', 'Goals before this')}: ${cambiaron.map((m) => `${m.titulo} (${m.senal || di('sin medida', 'no measure')})`).join('; ')}`,
        ],
        frentes: [],
      },
      ahora,
    );
  return plan(raiz, ahora);
}

/** ¿Ya puso el ícono? Lo anota scripts/icono.mjs. */
const tieneIcono = (raiz) => {
  try {
    return JSON.parse(leerTexto(path.join(raiz, '.atajo', 'icono.json'))).some((r) => fs.existsSync(r));
  } catch {
    return false;
  }
};

if (esEjecucionDirecta(import.meta.url)) {
  try {
    ayudaSiLaPiden();
    encontrarRaiz(); // para que hasta un error en las opciones salga en su idioma
    const contesto = yaContesto();
    const o = leerOpciones(argumentos());
    const raiz = encontrarRaiz([o.raiz]);
    if (!raiz) throw new Error('no encontré kit.json hacia arriba');
    if (process.argv.length > (o.raiz ? 4 : 2)) console.log(deAUno(raiz, () => llenar(raiz, o)));
    else {
      const t = trato(raiz);
      const nivel = NIVELES[leerKit(raiz).autonomia]
        ? nombreDeNivel(leerKit(raiz).autonomia)
        : nombreDeNivel('equilibrado');
      console.log(
        `${plan(raiz)}\n\n${di(`Nombre: ${leerPersona(raiz).nombre} (${t.nombre}). Trato: ${t.usted ? 'usted' : t.vos ? 'vos' : 'tú'}. Autonomía: ${nivel}. Lo demás está en`, `Name: ${leerPersona(raiz).nombre} (${t.nombre}). Autonomy: ${nivel}. The rest is in`)} ${lugar(raiz, 'perfil')}/.`,
      );
    }
    const armoSuSemana = o.semana || (o.metas.length > 0 && !o.suma);
    if (process.env.ATAJO_CHARLA && armoSuSemana)
      console.log(
        `\n${di('(Para ti: esto ya le salió en su página. No lo repitas: di en una línea que su semana quedó ahí, el aviso que importe si lo hay, y arranca con lo que más tiempo le quita pidiéndole lo que falta.)', "(For you: this is already on their page. Don't repeat it: say in one line that their week is there, plus the one warning that matters if there is one, and get going on what eats up most of their time by asking for what is missing.)")}`,
      );
    if (contesto && !armoSuSemana && process.argv.length > 2) console.log(aquiTermina());
    else if (!tieneIcono(raiz))
      console.log(
        `\n${di('(Para ti: no tiene el ícono de Atajo en el escritorio. Ofréceselo al despedirte.)', "(For you: they don't have the Atajo icon on their desktop. Offer it when you say goodbye.)")}`,
      );
  } catch (error) {
    console.error(di(`Atajo: no guardé nada: ${error.message}`, `Atajo: nothing was saved: ${error.message}`));
    process.exitCode = 1;
  }
}
