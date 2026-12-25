// El tablero. Lo sirve scripts/tablero.mjs; no corre solo.
// Todo entra a la página como texto (textContent), nunca como HTML: lo que dice un mensaje o un pendiente no se ejecuta.
import { fechaDe, fechasEn, festivo, sinElDia } from '/fechas.js';
import { andando, unaVez } from '/una-vez.js';

const $ = (id) => document.getElementById(id);
const llenar = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k]).replace(/(?<=\. m)\.\./g, '.'); // "9:00 a. m." ya trae su punto
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
let d = null; // lo que se ve
let t = null; // cómo se dice
let nuevas = new Set(); // lo que entró a sus listas con el último cambio
let abierta = ''; // la cosa que está desplegada
const todas = {}; // cuáles listas se ven completas
let porPintar = false;
let dormida = false;

// La llave viene en la dirección que abre Atajo, después del #. Se guarda mientras la pestaña siga abierta, para poder recargar.
const llave = /^#[\w-]{20,}$/.test(location.hash) ? location.hash.slice(1) : sessionStorage.getItem('llave') || '';
sessionStorage.setItem('llave', llave);
if (location.hash.length > 20) history.replaceState(null, '', location.pathname);

function h(tag, atributos = {}, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos)) {
    if (k.startsWith('aria-')) {
      el.setAttribute(k, String(v));
      continue;
    }
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...hijos.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
function s(tag, atributos = {}, ...hijos) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  el.append(...hijos.filter(Boolean));
  return el;
}
const i = (nombre) => s('svg', { class: 'i', 'aria-hidden': 'true' }, s('use', { href: `#i-${nombre}` }));
const boton = (dice, onclick, clase = '') => h('button', { type: 'button', class: clase || false, onclick }, dice);
/** El mismo botón, diciéndole a quien no ve la pantalla de qué cosa es ("Copiar: Recordar un pago"). */
const de = (cosa, b) => {
  b.setAttribute('aria-label', `${b.textContent}: ${cosa}`);
  return b;
};

// ---------- Hablar con el computador ----------

async function pedir(ruta, cuerpo, archivo) {
  const cabeceras = {
    'X-Atajo-Llave': llave,
    ...(archivo
      ? { 'Content-Type': 'application/octet-stream', 'X-Atajo-Nombre': encodeURIComponent(archivo.name) }
      : cuerpo
        ? { 'Content-Type': 'application/json' }
        : {}),
  };
  let r;
  try {
    r = await fetch(ruta, {
      headers: cabeceras,
      ...(cuerpo || archivo ? { method: 'POST', body: archivo ?? JSON.stringify(cuerpo) } : {}),
    });
  } catch {
    throw Object.assign(new Error('dormida'), { codigo: 0 });
  }
  const leido = await r.json().catch(() => ({ error: String(r.status) }));
  if (r.status === 403 && t) throw Object.assign(new Error('dormida'), { codigo: 403 }); // el tablero arrancó de nuevo, y su llave es otra
  if (!r.ok) throw Object.assign(new Error(leido.error || String(r.status)), { codigo: r.status });
  return leido;
}

let reloj = null;
let encimaDelAviso = false;
const callar = () => {
  const ahi = $('aviso').contains(document.activeElement);
  $('aviso').hidden = true;
  if (ahi) {
    document.activeElement.blur();
    volver();
  }
  $('debajo').hidden = false;
};
/** Sale debajo de la caja, en su puesto, sin tapar nada. Ese puesto ya no se encoge: así lo de abajo no brinca cuando el aviso se va
 * y la persona estaba por tocar algo. Si la caja no está a la vista, sale abajo en la pantalla: arriba tapaba el saludo y el menú. */
function colocar() {
  const caja = $('pedir').getBoundingClientRect();
  const cabe = caja.height > 0 && caja.bottom > 40 && caja.bottom + 64 < innerHeight;
  const guardar = () => {
    $('puesto').style.minHeight = `${$('puesto').offsetHeight}px`;
  };
  if (cabe) {
    guardar();
    $('puesto').prepend($('aviso'));
    requestAnimationFrame(guardar);
  } else document.body.append($('aviso'));
  $('aviso').classList.toggle('suelto', !cabe);
  $('debajo').hidden = cabe;
}
/** Un aviso corto. Con botones ([dice, qué hace]) espera más; y mientras la persona lo tenga debajo del cursor, no se va. */
function avisar(
  texto,
  { error = false, deshacer = '', fijo = false, botones = [], dura = deshacer ? 15000 : 7000 } = {},
) {
  clearTimeout(reloj);
  callar();
  $('aviso-texto').textContent = texto;
  $('aviso').className = `aviso${error ? ' error' : ''}`;
  const lleva = deshacer
    ? [...botones, [t.deshacer, () => hacer({ accion: 'deshacer', id: deshacer }, t.deshecho, { sinDeshacer: true })]]
    : botones;
  $('aviso-botones').replaceChildren(
    ...lleva.map(([dice, alClic]) =>
      boton(dice, () => {
        if (!andando()) {
          callar();
          alClic();
        }
      }),
    ),
  );
  $('callar').hidden = !botones.length;
  requestAnimationFrame(() => {
    colocar();
    $('aviso').hidden = false;
  });
  const irse = () => {
    if (encimaDelAviso) reloj = setTimeout(irse, 1500);
    else callar();
  };
  if (!fijo) reloj = setTimeout(irse, dura);
}
$('callar').addEventListener('click', callar);
for (const [cuando, esta] of [
  ['pointerenter', true],
  ['pointerleave', false],
  ['focusin', true],
  ['focusout', false],
])
  $('aviso').addEventListener(cuando, () => {
    encimaDelAviso = esta;
  });
/** Lo justo para saber de cuál se habla. */
const corto = (x, tope = 64) =>
  x.length <= tope
    ? x
    : `${x.slice(0, x.lastIndexOf(' ', tope)).replace(/(?:\s+(?:a|al|de|del|en|y|o|con|para|por|el|la|los|las|un|una|que|to|of|for|and|or|the|an|in|on|at|with|by|is))?[\s,;:.(–-]*$/i, '')}…`;
const POR_HACER =
  /^(?:\p{L}*[aeiáéí]r(?:l[eo]s?|las?|me|nos|se)?|call|pay|send|buy|pick|bring|take|meet|finish|submit|write|email|book|order|return|visit|get|go|drop)\s/iu;
/** En un renglón, y que se entienda: de una fila, las partes que caben; de un texto, lo que hay que hacer, hasta donde termina una idea. */
function enBreve(x, tope) {
  if (x.length <= tope) return x;
  const partes = x.split(' · ');
  if (partes.length > 1 && partes[0].length <= tope)
    return partes
      .slice(1)
      .reduce(
        ([dice, sigue], p) => (sigue && `${dice} · ${p}`.length <= tope ? [`${dice} · ${p}`, true] : [dice, false]),
        [partes[0], true],
      )[0];
  const [, de = '', todo = x] = /^([^:.]{3,40}:\s)(.+)$/s.exec(x) ?? [];
  const frase = todo.split(/(?<=[.!?])\s+(?=[\p{Lu}¿¡])/u).find((p) => POR_HACER.test(p) && fechaDe(p).dicho) ?? todo;
  const hasta = `${frase} `.slice(0, tope - de.length + 1).search(/[,;:(–][^,;:(–]*$/);
  const idea = frase.length <= tope - de.length ? frase : frase.slice(0, Math.max(0, hasta)).trim();
  const conDia = de && !fechaDe(idea).dicho && frase.split(/[,;]\s+/).find((p) => p.length > 8 && fechaDe(p).dicho); // de un contrato, la parte que vence
  return !conDia && (idea.match(/\p{L}{4,}/gu) ?? []).length > 1
    ? `${de}${idea.replace(/\.$/, '')}`
    : corto(`${de}${conDia || frase}`, tope);
}
const conMayuscula = (x) => `${x[0]?.toUpperCase() ?? ''}${x.slice(1)}`;
function fallar(e) {
  if (e.message === 'dormida') {
    dormida = true;
    avisar(t?.dormida ?? 'Atajo', { error: true, fijo: true });
    return;
  }
  if (e.message === 'cambio' || e.message === 'despues') {
    avisar(e.message === 'cambio' ? t.cambio : t.despues_no, { error: true });
    mirar();
    return;
  }
  avisar(
    e.codigo === 403 || !t
      ? e.message
      : e.codigo === 400
        ? `${conMayuscula(e.message)}.`
        : llenar(t.error, { x: e.message }),
    { error: true, fijo: e.codigo === 403 },
  );
}

const hacer = (...que) => unaVez(() => anotar(...que));
/** Lo que acaba de hacer puede sumarle a una meta: se le pregunta ahí mismo, con el número en que quedaría. */
const avisarSiCuenta = (dice, { anotacion, cuenta: c }) =>
  avisar(`${dice} ${llenar(c.queda ? t.cuenta : t.cuenta_sin, { x: corto(c.titulo, 40), queda: c.queda })}`, {
    deshacer: anotacion,
    dura: 25000,
    botones: [[t.cuenta_si, () => hacer({ accion: 'avance', n: c.n, cuanto: c.cuanto })]],
  });
/** `dice`: lo que se avisa al quedar, o una función que lo arma con lo que llegó. */
async function anotar(orden, dice, { sinDeshacer = false } = {}) {
  try {
    const n = await pedir('/api/hacer', orden);
    abierta = '';
    recibir(n);
    const m = ['avance', 'lograda'].includes(orden.accion) && d.metas[orden.n - 1];
    const como = { deshacer: sinDeshacer ? '' : n.anotacion };
    if (n.cuenta) avisarSiCuenta(dice, n);
    else
      avisar(
        !m
          ? typeof dice === 'function'
            ? dice()
            : dice
          : n.llego
            ? llenar(t.llego, { x: m.titulo })
            : m.van
              ? llenar(t.sumado, m)
              : llenar(t.avanzaste, { x: m.titulo }),
        como,
      );
    return n.anotacion || true;
  } catch (e) {
    fallar(e);
    return false;
  }
}

/**
 * Le lleva el texto a Atajo, y la respuesta sale en esta página. Desde la caja, sigue la conversación que esté a la vista; y si
 * solo es para anotar ("anótame…"), queda en la lista y ya.
 */
const hablar = (texto, { caja = false, ya = false } = {}) =>
  unaVez(async () => {
    try {
      const r = await pedir('/api/hablar', {
        texto,
        caja,
        ya,
        sigue: (caja || ya) && Boolean(d.charla) && !enUnRenglon(),
      });
      if (r.practicar) practicar(r.practicar);
      else if (r.anotadas) {
        recibir(r);
        const nuevas = d.cola.slice(-r.anotadas);
        if (r.avisar) recordar(nuevas[0], true);
        else
          avisar(llenar(t.agregado, { x: nuevas.map((x) => corto(x.texto, nuevas.length > 1 ? 34 : 64)).join('; ') }), {
            deshacer: r.anotacion,
          });
      } else if (r.cerrada) {
        recibir(r);
        const dice = llenar(t.anotado, { x: corto(r.cerrada) });
        if (r.cuenta) avisarSiCuenta(dice, r);
        else avisar(dice, { deshacer: r.anotacion });
      } else if (r.abrio) {
        const ocupado = r.aqui && !ya && d.charla?.viva && d.charla.estado !== 'lista' && d.charla.estado !== 'fallo';
        esperada = { pregunta: texto, desde: Date.now(), habia: d.charla?.desde ?? 0 };
        recibir(r);
        if (ocupado) avisar(t.ocupado, { dura: 12000, botones: [[t.ya, () => hablar(texto, { ya: true })]] });
        verCharla();
      } else await noAbrio(texto);
      return true;
    } catch (e) {
      fallar(e);
      return false;
    }
  });
const abrir = (que, nombre) =>
  unaVez(async () => {
    if (nombre) avisar(llenar(t.abriendo, { x: nombre }));
    try {
      const r = await pedir('/api/abrir', que);
      if (r.corre) avisar(t.corre, { dura: 20000, botones: [[t.abrirla, () => abrir({ ...que, si: true }, nombre)]] });
    } catch (e) {
      fallar(e);
    }
  });

/** Lo hecho se va, y lo que sigue toma su lugar. */
const marcar = (cosa, el) =>
  unaVez(async () => {
    el.classList.add('sale');
    if (!quieto.matches)
      await new Promise((r) => {
        setTimeout(r, 420);
      });
    if (!(await anotar({ accion: 'hecho', id: cosa.id }, llenar(t.anotado, { x: corto(cosa.texto) }))))
      el.classList.remove('sale');
  });

/** '2026-12-29' → "martes 29". */
const enDia = (dia) =>
  `${new Intl.DateTimeFormat(d.idioma, { weekday: 'long' }).format(new Date(`${dia}T12:00`))} ${Number(dia.slice(8))}`;
/** Para cuándo es: "hoy", "mañana", "martes 29", "era ayer" o, si ya pasó hace más, "era el 2 de diciembre". Nada si falta mucho o si el texto lo dice igual en la mitad. */
function paraCuando({ dia, texto }, siempre = false) {
  if (!dia || dia.faltan > 7) return null;
  if (dia.faltan < -14) return { dice: llenar(t.era_el, { x: enPalabras(dia.dia) }), ya: true };
  const cerca = Math.abs(dia.faltan) < 2;
  const dice = cerca
    ? new Intl.RelativeTimeFormat(d.idioma, { numeric: 'auto' }).format(dia.faltan, 'day')
    : enDia(dia.dia);
  if (
    !siempre &&
    !cerca &&
    dia.faltan > 0 &&
    sinElDia(texto) === texto &&
    texto.toLowerCase().includes(dice.toLowerCase())
  )
    return null;
  return { dice: dia.faltan < 0 ? llenar(t.era, { x: dice }) : dice, ya: dia.faltan <= 0 };
}
const etiqueta = (x, siempre) => {
  const c = paraCuando(x, siempre);
  return c && h('small', { class: `dia${c.ya ? ' ya' : ''}` }, c.dice);
};
/** Como se lee: si el día ya va en la etiqueta, no se repite. */
const comoVa = (x) => conMayuscula(paraCuando(x) && !x.siempre ? sinElDia(x.texto) : x.texto);

// ---------- Lo que sigue ----------

/** Lo de hoy, lo de mañana y después lo que se venció, de lo más nuevo a lo más viejo: lo viejo no tapa lo que todavía alcanza a hacer. */
const urgencia = ({ dia }) => (dia.faltan >= 0 ? dia.faltan : 1 - dia.faltan);
/** Lo que se vence hoy o mañana y no es lo primero de la lista: que no se le pase. */
const encimaDe = (de) =>
  [...d.cola, ...d.suyas]
    .filter((x) => x.id !== de?.id && x.dia?.faltan <= 1 && x.dia.faltan >= -14)
    .sort((a, b) => urgencia(a) - urgencia(b))
    .slice(0, 2);
/** Lo que sigue, de un estado del tablero: lo de hoy primero (lo escoge semana.mjs, para que el saludo diga lo mismo). */
const loQueSigue = (x = d) => [...x.cola, ...x.suyas, ...x.agenda].find((c) => c.id === x.sigue);
/** Debajo del saludo, lo que cambia cada día: lo de hoy y mañana, sin repetir lo que sigue. Si no hay nada, lo próximo que tiene fecha. */
function loDelDia() {
  const de = loQueSigue();
  const dice = (x) => h('span', { class: 'vence' }, etiqueta(x, true), ' ', enBreve(comoVa(x), 58)); // aquí va en breve: el día se dice aunque esté en el texto
  const cerca = [...encimaDe(de), ...d.agenda.filter((x) => x.dia.faltan === 0 && x.id !== de?.id)].slice(0, 2);
  if (cerca.length) return cerca.map(dice);
  const proximo = [...d.cola, ...d.suyas]
    .filter((x) => x.id !== de?.id && x.dia?.faltan > 1 && x.dia.faltan <= 7)
    .sort((a, b) => a.dia.faltan - b.dia.faltan)[0];
  return [
    !(de?.dia?.faltan < 0) && h('span', {}, de?.dia?.faltan === 0 ? t.hoy_sola : t.hoy_nada),
    proximo && dice(proximo),
  ].filter(Boolean);
}
function foco() {
  const de = loQueSigue();
  if (de && !d.nuevo && abierta === `cambiar-${de.id}`)
    return h('div', {}, h('p', { class: 'que' }, t.sigue), cambio(de));
  const hoja = (que, titulo, nota, ...botones) =>
    h(
      'div',
      { class: 'entra' },
      h(
        'p',
        { class: 'que' },
        que,
        de &&
          !d.nuevo && [
            ' ',
            etiqueta(de),
            ' ',
            de.de
              ? suArchivo(de)
              : h(
                  'button',
                  {
                    type: 'button',
                    class: 'enlace',
                    'aria-label': `${t.cambiar}: ${de.texto}`,
                    onclick: () => corregir(de),
                  },
                  t.cambiar,
                ),
          ],
      ),
      h('h2', { class: titulo.length > 68 ? 'largo' : false }, titulo),
      [nota]
        .flat()
        .filter(Boolean)
        .map((n) => h('p', { class: 'nota' }, n)),
      botones.length > 0 && h('div', { class: 'botones' }, botones),
    );
  if (d.nuevo) {
    return hoja(
      t.que_es,
      t.nuevo_titulo,
      [t.nuevo_ayuda, d.primera && t.nuevo_ventana],
      boton(t.nuevo_boton, () => hablar(t.nuevo_pide), 'principal'),
    );
  }
  if (!de)
    return hoja(
      t.sigue,
      t.al_dia,
      t.al_dia_ayuda,
      boton(t.planear, () => hablar(t.planear_pide), 'principal'),
    );
  const hechoYa = (dice, clase) => boton(dice, () => marcar(de, el), clase);
  const el = hoja(
    d.suyas.includes(de) ? t.suyas : t.sigue,
    comoVa(de),
    de.notas.join(' · '),
    ...(de.otro
      ? [
          boton(
            de.otro.varios ? t.escribirles : llenar(t.escribirle_a, { x: de.otro.a }),
            () => escribirle(de),
            'principal',
          ),
          hechoYa(contesto(de)),
        ]
      : [hechoYa(t.hecho, 'principal'), boton(t.ayuda, () => hablar(llenar(t.ayuda_pide, { x: de.texto })))]),
    boton(t.recuerda, () => recordar(de)),
  );
  el.dataset.id = de.id;
  return el;
}

// ---------- Lo que Atajo hace solo ----------

/** Lo que se hace con algo programado. Devuelve lo que llegó, para lo que haga falta después. */
async function conSolo(accion, id, dice) {
  const n = await pedir('/api/solo', { accion, id });
  abierta = '';
  recibir(n);
  if (dice) avisar(dice);
  return n;
}
const leerSolo = (id) =>
  conError(async () => {
    const { nota } = await conSolo('leer', id);
    const estaNo = conError(async () => {
      const { dijo } = await conSolo('no', id);
      cerrar();
      avisar(dijo);
    });
    ventana(
      nota.nombre,
      h(
        'div',
        { class: 'nota-entera dijo' },
        nota.bloques.map((b) => parte(b)),
      ),
      h(
        'div',
        { class: 'botones' },
        boton(
          t.solo_seguir,
          () => {
            cerrar();
            ponerEnCaja(llenar(t.solo_sobre, { x: nota.nombre }));
          },
          'principal',
        ),
        nota.idea && boton(t.solo_esta_no, estaNo),
        boton(t.solo_copiar, () => copiar(nota.texto)),
        boton(t.cerrar, cerrar),
      ),
    );
  })();
/** Arriba de todo, lo que quedó listo mientras no estaba. Se va cuando lo lee o cuando dice que ya lo vio. */
function pintarListos() {
  const l = d.nuevo ? [] : d.solo.listos;
  $('listos').hidden = !l.length;
  $('listos').replaceChildren(
    ...l.map((x) =>
      h(
        'div',
        { class: `listo${x.hay ? '' : ' no'}` },
        i(x.hay ? 'hecho' : 'reloj'),
        h(
          'p',
          {},
          h('b', {}, llenar(x.hay ? t.solo_listo : t.solo_no, { x: x.nombre })),
          ' ',
          h('small', {}, [conMayuscula(x.hay ? x.cuando : x.porque), x.pausa].filter(Boolean).join('. ')),
        ),
        x.hay
          ? de(
              x.nombre,
              boton(t.solo_leer, () => leerSolo(x.id), 'principal'),
            )
          : de(
              x.nombre,
              boton(
                t.solo_arreglar,
                conError(async () => {
                  await conSolo('leyo', x.id);
                  hablar(llenar(t.solo_arreglar_pide, { x: x.nombre, y: x.porque }));
                }),
                'principal',
              ),
            ),
        h(
          'button',
          {
            type: 'button',
            class: 'solo',
            title: t.solo_visto,
            'aria-label': `${t.solo_visto}: ${x.nombre}`,
            onclick: conError(() => conSolo('leyo', x.id)),
          },
          i('cerrar'),
        ),
      ),
    ),
  );
}
const practicar = (id) => {
  location.href = `/practicar?m=${encodeURIComponent(id)}`;
};
/** Lo que estudia: un renglón por materia, con el examen, cuántas preguntas tocan hoy y cuánto toman. Practicar abre su propia pantalla. */
function pintarEstudio() {
  const l = d.nuevo ? [] : d.estudio;
  const cuantas = (x) =>
    !x.hoy
      ? llenar(x.sigue ? t.estudio_ya : t.estudio_fin, { x: x.sigue })
      : llenar(x.hoy === 1 ? t.estudio_una : t.estudio_hoy, {
          n: x.hoy,
          m: x.minutos === 1 ? t.estudio_minuto : llenar(t.estudio_minutos, { n: x.minutos }),
        });
  $('estudio').hidden = !l.length;
  $('estudio').replaceChildren(
    ...l.map((x) =>
      h(
        'div',
        { class: 'listo estudia' },
        i(x.hoy ? 'estudio' : 'hecho'),
        h(
          'p',
          {},
          h('b', {}, x.nombre),
          ' ',
          h('small', {}, x.cuando && h('span', {}, x.cuando), h('span', {}, cuantas(x))),
        ),
        x.hoy > 0 &&
          de(
            x.nombre,
            boton(t.estudio_practicar, () => practicar(x.id), 'principal'),
          ),
      ),
    ),
  );
}
/** Ya lo tiene a la vista: el saludo de la conversación no se lo cuenta otra vez. Si está en otra pestaña, se le avisa ahí. */
function yaLeSalio() {
  const l = d.nuevo ? [] : d.solo.listos.filter((x) => !x.salio);
  if (!l.length) return;
  if (document.hidden) document.title = `● ${llenar(l[0].hay ? t.solo_listo : t.solo_no, { x: l[0].nombre })}`;
  else
    pedir('/api/solo', { accion: 'salio', ids: l.map((x) => x.id) }).catch(() => {
      /* con la próxima mirada */
    });
}
const quitarSolo = (e) =>
  ventana(
    llenar(t.solo_quitar_titulo, { x: e.nombre }),
    h('p', {}, t.solo_quitar_seguro),
    h(
      'div',
      { class: 'botones' },
      boton(
        t.solo_quitar_si,
        conError(async () => {
          await conSolo('quitar', e.id);
          cerrar();
          avisar(llenar(t.solo_quitado, { x: e.nombre }));
        }),
        'principal',
      ),
      boton(t.solo_quitar_no, cerrar),
    ),
  );
/** Lo programado: cada uno en un renglón, y al tocarlo, lo que hace y lo que se puede hacer con él. */
function programado() {
  const uno = (e) => {
    const esta = abierta === `solo-${e.id}`;
    const hace = (dice, onclick) => de(e.nombre, boton(dice, onclick));
    return h(
      'li',
      { class: 'cosa', 'data-id': `solo-${e.id}` },
      i('reloj'),
      h(
        'div',
        {},
        h(
          'button',
          {
            type: 'button',
            class: 'abre',
            'aria-expanded': esta,
            onclick: () => {
              abierta = esta ? '' : `solo-${e.id}`;
              pintarListas(d.metas);
            },
          },
          h(
            'span',
            {},
            e.nombre,
            h(
              'small',
              { class: `a-que-hora${e.pausa ? ' ojo' : ''}` },
              e.haciendo ? t.solo_haciendo : e.pausa || conMayuscula(e.cuando),
            ),
          ),
          i('mas'),
        ),
        esta && [
          h('p', { class: 'ayudita encargo' }, e.pide),
          e.sigue && h('p', { class: 'ayudita' }, llenar(t.solo_sigue, { x: e.sigue })),
          h(
            'div',
            { class: 'hace' },
            e.ultima?.hay && hace(t.solo_ultimo, () => leerSolo(e.id)),
            !e.haciendo &&
              hace(
                t.solo_ya,
                conError(() => conSolo('ya', e.id, t.solo_empezo)),
              ),
            e.pausa
              ? hace(
                  t.solo_continuar,
                  conError(() => conSolo('seguir', e.id, llenar(t.solo_anda, { x: e.nombre }))),
                )
              : hace(
                  t.solo_pausar,
                  conError(() => conSolo('pausar', e.id, llenar(t.solo_pausado, { x: e.nombre }))),
                ),
            hace(t.cambiar, () => ponerEnCaja(llenar(t.solo_cambiar_pide, { x: e.nombre }))),
            hace(t.solo_quitar, () => quitarSolo(e)),
          ),
        ],
      ),
    );
  };
  return (
    d.solo.van.length > 0 &&
    seccion(
      t.solo,
      '',
      h('ul', {}, d.solo.van.map(uno)),
      boton(t.solo_otro, () => ponerEnCaja(t.solo_otro_pide), 'todas'),
    )
  );
}

// ---------- Lo que quiere lograr ----------

function enPalabras(fecha) {
  const [a, m, dia] = fecha.split('-').map(Number);
  return dia
    ? new Intl.DateTimeFormat(d.region, {
        day: 'numeric',
        month: 'long',
        ...(a === new Date().getFullYear() ? {} : { year: 'numeric' }),
      }).format(new Date(a, m - 1, dia))
    : fecha;
}
/** "De aquí a marzo": la fecha exacta no le dice nada si no la escogió ella. */
function deAquiA(fecha) {
  const [a, m] = fecha.split('-').map(Number);
  const mes = new Date(a, m - 1, 1);
  return m
    ? llenar(t.hasta_mes, {
        mes: new Intl.DateTimeFormat(d.idioma, {
          month: 'long',
          ...((mes - Date.now()) / 86400000 > 300 ? { year: 'numeric' } : {}),
        }).format(mes),
      })
    : llenar(t.hasta, { fecha });
}
const mismaFecha = () => d.metas.length > 1 && d.metas.every((m) => m.hasta === d.metas[0].hasta) && d.metas[0].hasta; // se dice una vez, no en cada meta
const cuenta = (m) => m.van !== '' && m.son > 0;
/** De a uno, si son pocos y enteros: "Va 3 de 10", pero no "Va 1,5 de 10". */
const enteros = (m) => m.son <= 14 && [m.lleva, m.son].every(Number.isInteger);
const lograda = (m) => Boolean(m.lograda) || (cuenta(m) && m.lleva >= m.son);
/** Una meta con número es un camino: cada punto, un paso que ya dio; el último, la meta. Si son muchos, van diez y se llena lo que lleva. */
function camino(m, previa) {
  const son = m.son <= 14 && Number.isInteger(m.son) ? m.son : 10;
  const lleno = (x) => x.parte * son;
  const tramos = Array.from({ length: son }, () => h('i'));
  const poner = (x) =>
    tramos.forEach((el, k) => {
      const va = Math.max(0, Math.min(1, lleno(x) - k + 1e-9));
      el.style.setProperty('--va', `${Math.round(va * 100)}%`);
      el.style.setProperty('--tras', previa ? Math.max(0, k - Math.floor(lleno(previa))) : 0);
      el.classList.toggle('si', va >= 1);
    });
  poner(previa ?? m);
  if (previa) requestAnimationFrame(() => requestAnimationFrame(() => poner(m)));
  return h('div', { class: 'camino', 'aria-hidden': 'true' }, tramos);
}
/** Abre o cierra el renglón de una meta, y deja ahí el cursor. */
function abrirMeta(cual) {
  abierta = cual;
  pintarListas();
  if (cual) document.querySelector('.logro input')?.focus();
}
const conEscape = (cerrarla) => ({
  onkeydown: (e) => {
    if (e.key === 'Escape') cerrarla();
  },
});
/** Lo que se hace con una meta que tiene número: sumarle. */
function sumarle(m) {
  const cual = `meta-${m.n}`;
  if (enteros(m))
    return de(
      m.titulo,
      boton(t.suma_uno, () => hacer({ accion: 'avance', n: m.n, cuanto: 1 })),
    );
  return de(m.titulo, abierta === cual ? boton(t.cerrar, () => abrirMeta('')) : boton(t.sumar, () => abrirMeta(cual)));
}
/** Una meta sin número avanza de a un paso, y se ve cuál sigue. Si no tiene, lo escribe ella o lo propone Atajo. */
function suPaso(m) {
  const cual = `paso-${m.n}`;
  if (m.paso && abierta !== cual)
    return [
      de(
        m.paso,
        boton(t.paso_ya, async () => {
          if (await hacer({ accion: 'avance', n: m.n })) abrirMeta(cual);
        }),
      ),
      de(
        m.paso,
        boton(t.ayuda_corta, () => hablar(llenar(t.ayuda_pide, { x: m.paso }))),
      ),
    ];
  return abierta === cual
    ? [
        boton(t.paso_idea, () => hablar(llenar(t.paso_pide, { x: m.titulo })), 'enlace'),
        boton(t.cerrar, () => abrirMeta('')),
      ]
    : [
        de(
          m.titulo,
          boton(t.paso_poner, () => abrirMeta(cual)),
        ),
        m.pasos > 0 &&
          de(
            m.titulo,
            boton(t.ya_la_logre, () => hacer({ accion: 'lograda', n: m.n })),
          ),
      ];
}
/** Cada meta, tres renglones: cuál es, por dónde va y qué se hace. Así quedan parejas. */
function logro(m, previa) {
  const lista = lograda(m);
  const lleva = lista
    ? [i('hecho'), m.lograda ? llenar(t.lograda_el, { x: enPalabras(m.lograda) }) : t.lograda]
    : cuenta(m)
      ? llenar(t.de, m)
      : m.pasos
        ? llenar(t.pasos_dados[m.pasos > 1 ? 1 : 0], { n: m.pasos })
        : '';
  const nota = [
    !cuenta(m) && m.medida && conMayuscula(m.medida),
    !mismaFecha() && !lista && m.hasta && llenar(t.hasta, { fecha: enPalabras(m.hasta) }),
  ]
    .filter(Boolean)
    .join(' · ');
  const va = cuenta(m)
    ? camino(m, previa)
    : !lista &&
      h(
        'p',
        { class: 'paso' },
        m.paso
          ? [
              `${t.paso_sigue} `,
              h(
                'button',
                {
                  type: 'button',
                  class: 'abre',
                  title: t.cambiar,
                  'aria-label': `${t.cambiar}: ${m.paso}`,
                  onclick: () => abrirMeta(`paso-${m.n}`),
                },
                m.paso,
              ),
            ]
          : t.paso_falta,
      );
  const campo =
    abierta === `meta-${m.n}`
      ? renglon(
          abierta,
          t.suma_ej,
          t.sumar,
          (cuanto) => hacer({ accion: 'avance', n: m.n, cuanto }),
          conEscape(() => abrirMeta('')),
        )
      : abierta === `paso-${m.n}` &&
        renglon(abierta, t.paso_ej, t.guardar, (texto) => hacer({ accion: 'paso', n: m.n, texto }, t.paso_puesto), {
          value: m.paso,
          ...conEscape(() => abrirMeta('')),
        });
  const hace = lista
    ? de(
        m.titulo,
        boton(t.cual_sigue, () => hablar(llenar(t.cual_sigue_pide, { x: m.titulo }))),
      )
    : cuenta(m)
      ? sumarle(m)
      : suPaso(m);
  return h(
    'li',
    { class: `logro${previa ? ' subio' : ''}${lista ? ' lista' : ''}` },
    h('p', {}, h('b', {}, m.titulo), nota && h('small', {}, nota)),
    va,
    campo,
    h('div', { class: 'hace' }, lleva && abierta !== `paso-${m.n}` && h('span', { class: 'cuenta' }, lleva), hace),
  );
}
/** El primer día, el camino son las cuatro preguntas: qué se va a preguntar, y en cuál va. */
const pasos = () =>
  h(
    'ol',
    { class: 'pasos' },
    t.pasos.map((x, k) =>
      h(
        'li',
        {
          class: k < prendidas ? 'si' : k === prendidas && conversando() ? 'va' : false,
          'aria-current': k === prendidas && conversando() ? 'step' : 'false',
        },
        x,
      ),
    ),
    h('li', { class: 'fin' }, t.pasos_fin),
  );
function pintarLogros(previas) {
  $('logros').hidden = d.nuevo || !d.metas.length;
  if ($('logros').hidden) return;
  const l = todas.metas ? d.metas : d.metas.slice(0, 3);
  $('logros').replaceChildren(
    h('h3', {}, t.metas, mismaFecha() && h('small', {}, deAquiA(d.metas[0].hasta))),
    h(
      'ul',
      { class: `son-${Math.min(3, l.length)}` },
      l.map((m) => {
        const p = previas.find((x) => x.titulo === m.titulo);
        return logro(m, p && (p.van !== m.van || p.pasos !== m.pasos || p.lograda !== m.lograda) ? p : null);
      }),
    ),
    ...(d.metas.length > 3 ? [verTodo('metas', llenar(t.todas, { n: d.metas.length }))] : []),
  );
}

// ---------- Lo que contesta Atajo ----------

let esperada = null; // lo que se acaba de mandar: se ve de una vez, sin esperar a que la ventana avise
let charlaVista = '';
let laCaja = null; // si la caja es para contestar
let enLaVentana = false; // lo que falta se contesta en la ventana de Claude Code, no aquí
let guardada = 0; // lo que contestó antes de que abriera la página: queda en un renglón, y la caja libre para lo de ahora
const enUnRenglon = () => Boolean(guardada && d.charla?.estado === 'lista' && d.charla.cuando === guardada);
const conversando = () => Boolean(esperada || (d.charla && !enUnRenglon()));

/** Un trozo de texto con su estilo. Todo entra como texto: lo que diga la respuesta no se ejecuta. */
function trozo(x) {
  if (x.salto) return h('br');
  if (x.raya || !x.texto) return x.raya ? '____' : null;
  const dentro = x.b
    ? h('b', {}, x.texto)
    : x.i
      ? h('i', {}, x.texto)
      : x.t
        ? h('s', {}, x.texto)
        : x.c
          ? h('code', {}, x.texto)
          : x.falta
            ? h('mark', {}, x.texto)
            : x.texto;
  return /^(?:https?:|mailto:|tel:)/i.test(x.url ?? '')
    ? h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer' }, dentro)
    : dentro;
}
const SU_NOMBRE = /\[(?:(?:su|tu|el|first|their|your)\s+)?(?:nombre|name)\]/giu; // igual que en contactos.mjs: si se sabe a quién va, se llena solo
const sinLlenar = (texto, conNombre = false) =>
  /\[[^\]\n]{2,60}\]/.exec(conNombre ? texto.replace(SU_NOMBRE, '') : texto)?.[0];
/** Un texto para otra persona: aparte, con lo que se hace con él. Si se sabe a quién va, mandárselo es un solo clic. */
function carta(b) {
  const { para, asunto, texto, a } = b;
  const orden = a?.por ?? 'whatsapp';
  const directo =
    a &&
    !sinLlenar(texto) &&
    (d.celular && orden === 'whatsapp'
      ? boton(
          t.al_celular,
          conError(async () =>
            cuadro(await pedir('/api/enviar', { orden, texto, a: a.nombre, celular: true }), () =>
              yaEnvio({ orden, a: a.nombre }, queEs({ asunto, texto })),
            ),
          ),
          'principal',
        )
      : boton(
          llenar(t.mandar_a[orden], { x: a.nombre }),
          conError(() => abrirEscrito({ orden, texto, a: a.nombre, ...(orden === 'correo' ? { asunto } : {}) })),
          'principal',
        ));
  return h(
    'div',
    { class: 'recado' },
    (para || asunto) &&
      h(
        'p',
        { class: 'sobre' },
        para && h('span', {}, `${t.para}: `, h('b', {}, para)),
        asunto && h('span', {}, `${t.asunto}: `, h('b', {}, asunto)),
      ),
    h('div', { class: 'dice-asi' }, b.t === 'codigo' ? texto : b.bloques.map((x) => parte(x))),
    h(
      'div',
      { class: 'botones' },
      directo,
      boton(t.copiar, () => copiar(texto), directo ? '' : 'principal'),
      !directo && boton(t.mandar, () => verMensaje({ titulo: t.mensaje, texto, asunto, a: para })),
    ),
    armada === d.charla?.pregunta && h('p', { class: 'chico' }, t.tu_envias),
  );
}
function parte(b) {
  if (b.t === 'titulo') return h('h4', {}, b.en.map(trozo));
  if (b.t === 'parrafo') return h('p', {}, b.en.map(trozo));
  if (b.t === 'lista')
    return h(
      b.orden ? 'ol' : 'ul',
      b.orden && b.desde !== 1 ? { start: b.desde } : {},
      b.items.map((it) =>
        h(
          'li',
          {},
          it.en.map(trozo),
          it.bloques.map((x) => parte(x)),
        ),
      ),
    );
  if (b.t === 'tabla')
    return h(
      'div',
      { class: 'tabla' },
      h(
        'table',
        {},
        b.filas.map((f, k) =>
          h(
            'tr',
            {},
            f.map((c, j) =>
              h(b.titulos && k === 0 ? 'th' : 'td', { class: b.lados[j] === 'derecha' ? 'der' : false }, c.map(trozo)),
            ),
          ),
        ),
      ),
    );
  if (b.t === 'linea') return h('hr');
  return b.t === 'codigo' || b.t === 'cita' ? carta(b) : null;
}

/** Que se vean la respuesta y la caja, si la persona no está haciendo otra cosa en la página. Se mueve lo justo; si no cabe, desde el principio. */
function verCharla() {
  if ($('ventana').open || !['BODY', 'TEXTAREA', 'BUTTON'].includes(document.activeElement?.tagName ?? 'BODY')) return;
  const [arriba, abajo] = [
    $('charla').getBoundingClientRect().top,
    ($('pedir').hidden ? $('charla') : $('pedir')).getBoundingClientRect().bottom,
  ];
  if (arriba >= 0 && abajo <= innerHeight - 8) return;
  scrollBy({
    top: arriba < 0 || abajo - arriba > innerHeight - 44 ? arriba - 20 : abajo - innerHeight + 24,
    behavior: quieto.matches ? 'auto' : 'smooth',
  });
}
/** En una conversación, la caja es para contestar. El primer día solo aparece ahí: antes, lo único que hay que tocar es Empezar. */
function cajaComo(enCharla) {
  $('necesito').placeholder = llevo.length ? t.adjunto_ej : enCharla ? t.contestar : t.pregunta_ej;
  $('hablar').replaceChildren(enCharla ? t.enviar : t.hablar, i('enviar'));
  $('pedir').hidden = enLaVentana || (d.nuevo && !enCharla);
  $('ideas').hidden = enCharla || d.nuevo || d.dias > 2;
  $('foco').classList.toggle('sola', $('pedir').hidden && !enCharla);
  $('foco').classList.toggle('andando', d.nuevo && enCharla); // ya empezó: arriba quedan solo los pasos, y todo lo demás es para la conversación
  if (d.nuevo) {
    $('sigue').replaceChildren(foco());
    pintarListas();
  }
}
async function noAbrio(texto) {
  await navigator.clipboard.writeText(texto).catch(() => {});
  avisar(t.sin_ventana, { fijo: true });
}

/** La pregunta de Claude Code como sale en la ventana: viene marcado el No, y hay que dejar la marca en el Yes. */
const laPregunta = () =>
  h(
    'div',
    { class: 'consola' },
    h('p', { lang: 'en' }, t.confia[0]),
    ...['❯', '↓'].map((marca, k) =>
      h(
        'p',
        { class: k && 'si' },
        h('span', { 'aria-hidden': 'true' }, marca),
        h('b', { lang: 'en' }, t.confia[k + 1]),
        h('i', {}, t.confia_marca[k]),
      ),
    ),
  );
/** "La flecha [↓]": lo que va entre corchetes es una tecla. */
const conTeclas = (x) => x.split(/\[([^\]]+)\]/).map((y, k) => (k % 2 ? h('kbd', {}, y) : y));
/** Con un Claude Code recién instalado salen otras tres pantallas antes: se le dicen todas, en orden, con las palabras que va a ver. Al pasarlas, queda solo la última. */
const susPantallas = () => [
  h('p', {}, h('b', {}, conTeclas(d.con_cuenta ? t.estrena_tres : t.estrena))),
  h(
    'ol',
    { class: 'pantallas' },
    t.estrena_pasos
      .filter((_, i) => i !== 1 || !d.con_cuenta)
      .map(([sale, que]) => h('li', {}, h('b', { lang: 'en' }, sale), h('span', {}, conTeclas(que)))),
  ),
  h(
    'div',
    { class: 'ultima' },
    h('p', { class: 'dice' }, t.estrena_ultima),
    laPregunta(),
    h('p', { class: 'dice' }, t.confia_dice),
  ),
];

let anoto = null; // { de: la pregunta, x: lo que quedó anotado }: se dice en la misma hoja, sin taparle nada
let armada = ''; // la respuesta con que terminó el primer día: a su lado va la semana, para que no tenga que buscarla
const asiQuedo = () =>
  h(
    'div',
    { class: 'quedo' },
    h('h4', {}, t.asi_quedo),
    h(
      'ul',
      {},
      [...d.cola, ...d.suyas]
        .slice(0, 6)
        .map((x) => h('li', {}, h('i', { class: 'bola' }), h('span', {}, comoVa(x)), etiqueta(x))),
    ),
  );
/** La tarjeta con lo que se le pidió y lo que contestó. Se pinta solo si cambió algo. */
function pintarCharla() {
  let c = d.charla;
  // La ventana se demora un par de segundos en avisar: mientras tanto, lo que se acaba de mandar
  if (esperada && (c?.viva || c?.estado === 'cerro') && c.desde > esperada.habia) esperada = null;
  if (esperada && !c?.viva && Date.now() - esperada.desde > 30000) {
    noAbrio(esperada.pregunta);
    esperada = null;
  }
  if (esperada)
    c = {
      viva: true,
      arranco: !d.primera,
      pregunta: esperada.pregunta,
      desde: esperada.desde,
      estado: 'pensando',
      bloques: c?.bloques ?? [],
      deAntes: true,
    };
  const tarda = c?.estado === 'pensando' && Date.now() - c.desde > (c.arranco ? 45000 : 14000);
  // Claude Code pregunta algo antes de empezar: la primera vez, si confía en la carpeta
  if (c?.estado === 'pensando' && !c.arranco && (d.primera || tarda)) c = { ...c, estado: 'espera' };
  const quedo = c && anoto?.de === c.pregunta ? anoto.x : ''; // lo que anotó en esta vuelta
  const semanaAqui = c?.estado === 'lista' && armada !== '' && armada === c.pregunta && d.cola.length > 0;
  const renglonSolo = Boolean(c) && !conversando();
  const firma = c
    ? JSON.stringify([
        d.estrena,
        c.pregunta,
        c.estado,
        c.deAntes,
        c.cuando,
        c.hace,
        tarda,
        t.habla,
        quedo,
        semanaAqui && d.version,
        renglonSolo,
      ])
    : '';
  if (firma === charlaVista) return;
  const confia = Boolean(c) && d.primera && ['espera', 'cerro'].includes(c.estado); // se le muestra tal cual la va a ver, y qué se oprime
  const cambia = laCaja !== conversando() || confia !== enLaVentana;
  enLaVentana = confia;
  laCaja = conversando();
  if (cambia) cajaComo(laCaja);
  const contesto = c && charlaVista && c.estado === 'lista' && !c.deAntes;
  charlaVista = firma;
  $('charla').hidden = !c;
  if (cambia && confia) requestAnimationFrame(verCharla);
  $('charla').classList.toggle('en-un-renglon', renglonSolo);
  if (!c) {
    $('charla').replaceChildren();
    return;
  }
  const terminar = h(
    'button',
    {
      type: 'button',
      class: 'solo',
      title: t.terminar,
      'aria-label': t.terminar,
      onclick: async () => {
        esperada = null;
        try {
          recibir(await pedir('/api/terminar', {}));
          d.charla = null;
          pintarCharla();
          avisar(t.termino);
        } catch (e) {
          fallar(e);
        }
      },
    },
    i('cerrar'),
  );
  if (renglonSolo) {
    const que = c.pregunta || (c.bloques[0]?.en ?? []).map((x) => x.texto ?? '').join('');
    $('charla').replaceChildren(
      h(
        'div',
        { class: 'arriba' },
        h('span', {}, t.lo_ultimo),
        h('p', { class: 'tu' }, corto(que.replace(/\s+/g, ' '), 72)),
        boton(
          t.ver_lo_ultimo,
          () => {
            guardada = 0;
            pintarCharla();
            verCharla();
          },
          'enlace',
        ),
        terminar,
      ),
    );
    return;
  }
  const dijo = c.bloques.map(parte).filter(Boolean);
  const cerro =
    c.estado === 'cerro' &&
    h(
      'p',
      { class: 'estado espera', role: 'status' },
      h('span', {}, d.primera ? t.se_cerro : t.se_cerro_otra),
      boton(t.abrir_otra, () => hablar(c.pregunta)),
    );
  const estados = {
    permiso: t.permiso,
    fallo: t.fallo,
    espera: t.pregunta_algo,
    pensando: t.hace[c.hace] ?? (tarda ? t.pensando_tarda : t.pensando_ayuda),
  };
  $('charla').replaceChildren(
    ...[
      h('div', { class: 'arriba' }, c.pregunta ? h('p', { class: 'tu' }, corto(c.pregunta, 220)) : h('span'), terminar),
      dijo.length > 0 &&
        h(
          'div',
          { class: semanaAqui ? 'con-semana' : false },
          h('div', { class: `dijo${c.deAntes ? ' de-antes' : ''}` }, dijo),
          semanaAqui && asiQuedo(),
        ),
      c.larga &&
        h(
          'p',
          { class: 'estado' },
          h('span', {}, t.larga),
          c.viva && !esperada && boton(t.ver_ventana, () => pedir('/api/ventana', {}).catch(fallar)),
        ),
      quedo && h('p', { class: 'anoto' }, i('hecho'), h('span', {}, llenar(t.anoto, { x: quedo }))),
      cerro,
      confia &&
        h(
          'div',
          { class: 'confia' },
          d.estrena
            ? susPantallas()
            : [
                !cerro && h('p', {}, h('b', {}, t.primera)),
                laPregunta(),
                !cerro && h('p', { class: 'dice' }, t.confia_dice),
                h(
                  'ol',
                  {},
                  t.confia_pasos.map((x) => h('li', {}, conTeclas(x))),
                ),
              ],
          !cerro &&
            h(
              'p',
              { class: 'ayudita' },
              d.estrena ? t.estrena_plan : t.confia_cuenta,
              ' ',
              c.viva && !esperada && boton(t.ver_ventana, () => pedir('/api/ventana', {}).catch(fallar), 'enlace'),
            ),
        ),
      c.estado !== 'lista' &&
        !confia &&
        !cerro &&
        h(
          'p',
          { class: `estado ${c.estado}`, role: 'status' },
          c.estado === 'pensando' && [
            h('b', {}, t.pensando),
            h('span', { class: 'puntitos', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
          ],
          h('span', {}, estados[c.estado]),
          c.viva &&
            !esperada &&
            (c.estado !== 'pensando' || tarda) &&
            boton(t.ver_ventana, () => pedir('/api/ventana', {}).catch(fallar)),
        ),
    ].filter(Boolean),
  );
  if (contesto) {
    requestAnimationFrame(verCharla);
    if (d.nuevo) $('necesito').focus({ preventScroll: true });
    $('contesto').textContent = t.contesto;
    if (document.hidden) document.title = `● ${t.contesto}`;
  } else $('contesto').textContent = '';
}

// ---------- Las listas ----------

const seccion = (titulo, ayuda, ...hijos) =>
  h('section', {}, h('h3', {}, titulo), ayuda && h('p', { class: 'ayudita' }, ayuda), hijos.flat());

/** Un pendiente se corrige en su sitio, y el día también: se escribe como se dice. */
const cambio = (x) =>
  h(
    'div',
    { class: 'cambio' },
    renglon(
      `cambiar-${x.id}`,
      t.cambiar_ej,
      t.guardar,
      (texto) => hacer({ accion: 'cambiar', id: x.id, texto }, llenar(t.cambiado, { x: corto(texto) })),
      {
        value: x.texto,
        onkeydown: (e) => {
          if (e.key === 'Escape') corregir(null);
        },
      },
    ),
    h('p', { class: 'ayudita' }, t.cambiar_ayuda),
    h(
      'div',
      { class: 'hace' },
      boton(t.cerrar, () => corregir(null)),
    ),
  );
function corregir(x) {
  abierta = x ? `cambiar-${x.id}` : '';
  sinPerder(() => {
    $('sigue').replaceChildren(foco());
    pintarListas(d.metas);
  });
  const campo = x && document.querySelector('.cambio input');
  campo?.focus();
  campo?.setSelectionRange(x.texto.length, x.texto.length);
}

/** De qué archivo suyo salió: al tocarlo, se abre. */
const suArchivo = (x) =>
  h(
    'button',
    {
      type: 'button',
      class: 'enlace de-archivo',
      title: llenar(t.agenda_ver, { x: x.de }),
      onclick: () => abrir({ archivo: x.id }, x.de),
    },
    x.de,
  );
const contesto = (x) => (x.otro.varios ? t.ya_contestaron : t.ya_contesto);
const ES_AVISO = /^(?:Recordatorio puesto|Reminder set):/;
/** Un pendiente, un renglón. Al tocarlo sale lo que se puede hacer con él. `suya`: solo ella lo puede hacer. */
function cosa(x, { subir = false, suya = false, sinArchivo = false } = {}) {
  if (abierta === `cambiar-${x.id}`)
    return h('li', { class: 'cosa', 'data-id': x.id }, h('span', { class: 'bola' }), cambio(x));
  const el = h('li', { class: `cosa${nuevas.has(x.id) ? ' nueva' : ''}`, 'data-id': x.id });
  const hace = (dice, onclick) => h('button', { type: 'button', 'aria-label': `${dice}: ${x.texto}`, onclick }, dice);
  const yaEsta = x.otro ? contesto(x) : t.hecho;
  const esta = abierta === `ver-${x.id}`;
  const avisa = x.notas.some((n) => ES_AVISO.test(n));
  el.append(
    h(
      'button',
      {
        type: 'button',
        class: 'redondo',
        'aria-label': `${yaEsta}: ${x.texto}`,
        title: yaEsta,
        onclick: () => marcar(x, el),
      },
      i('hecho'),
    ),
    h(
      'div',
      {},
      h(
        'button',
        {
          type: 'button',
          class: 'abre',
          'aria-expanded': esta,
          onclick: () => {
            abierta = esta ? '' : `ver-${x.id}`;
            pintarListas(d.metas);
          },
        },
        h(
          'span',
          {},
          comoVa(x),
          ' ',
          etiqueta(x),
          avisa &&
            h('i', { class: 'avisa', title: t.tiene_aviso }, i('campana'), h('span', { class: 'sr' }, t.tiene_aviso)),
          suya && h('small', { class: 'solo-ella' }, t.solo_tu),
        ),
        i('mas'),
      ),
      x.de && !sinArchivo && suArchivo(x),
      esta && [
        x.notas.length > 0 && h('p', { class: 'ayudita' }, x.notas.join(' · ')),
        h(
          'div',
          { class: 'hace' },
          x.otro
            ? hace(x.otro.varios ? t.escribirles : t.escribirle, () => escribirle(x))
            : hace(t.ayuda_corta, () => hablar(llenar(t.ayuda_pide, { x: x.texto }))),
          hace(t.recuerda, () => recordar(x)),
          !x.de && hace(t.cambiar, () => corregir(x)),
          subir &&
            hace(t.primero, () => hacer({ accion: 'primero', id: x.id }, llenar(t.subido, { x: corto(x.texto) }))),
        ),
      ],
    ),
  );
  return el;
}

/** Si no se pudo, lo escrito vuelve a su campo, aunque entretanto se haya repintado. */
const devolver = (campo, dicho) => {
  const este = campo.isConnected ? campo : (document.querySelector(`[data-campo="${campo.dataset.campo}"]`) ?? campo);
  este.value = dicho;
  este.focus({ preventScroll: true });
};
/** Un renglón para escribir algo corto. Con Enter o con el botón. `cual` lo distingue de los demás: con eso, al repintar conserva lo escrito. */
function renglon(cual, ejemplo, dice, hacerlo, atributos = {}) {
  const campo = h('input', {
    type: 'text',
    'data-campo': cual,
    placeholder: ejemplo,
    'aria-label': ejemplo,
    autocomplete: 'off',
    onblur: () =>
      setTimeout(() => {
        if (porPintar)
          sinPerder(() => {
            $('sigue').replaceChildren(foco());
            pintarListas();
          });
      }, 200),
    ...atributos,
  });
  return h(
    'form',
    {
      class: 'renglon',
      onsubmit: async (e) => {
        e.preventDefault();
        const dicho = campo.value.trim();
        if (!dicho) {
          campo.focus();
          return;
        }
        campo.value = '';
        if (!(await hacerlo(dicho))) devolver(campo, dicho);
      },
    },
    campo,
    h('button', { type: 'submit' }, dice),
  );
}

/** Pega una lista (de WhatsApp, de un correo): cada renglón queda como un pendiente, y con un solo Deshacer se quitan todos. */
async function pegarLista(e) {
  const pegado = e.clipboardData.getData('text');
  if (!/\S[^\S\n]*\n\s*\S/.test(pegado)) return;
  e.preventDefault();
  const campo = e.target;
  const lista = campo.value.slice(0, campo.selectionStart) + pegado + campo.value.slice(campo.selectionEnd);
  const habia = d.cola.length;
  campo.value = '';
  if (!(await hacer({ accion: 'agregar', lista }, () => llenar(t.agregadas, { n: d.cola.length - habia }))))
    devolver(campo, lista.replace(/\s*\n\s*/g, '; '));
}
function semana() {
  const [cola, suyas] = [d.cola, d.suyas].map((l) => l.filter((x) => x.id !== d.sigue)); // esa está arriba, en lo que sigue
  const son = cola.length + suyas.length;
  return seccion(
    son ? t.semana : t.anota,
    '',
    renglon(
      'agregar',
      t.agregar_ej,
      t.agregar,
      (texto) => hacer({ accion: 'agregar', texto }, llenar(t.agregado, { x: corto(texto) })),
      { onpaste: pegarLista },
    ),
    son > 0 &&
      h(
        'ul',
        {},
        cola.map((x) => cosa(x, { subir: true })),
        suyas.map((x) => cosa(x, { suya: true })),
      ),
    d.despues.length > 0 && [
      boton(
        llenar(t.despues, { n: d.despues.length }),
        () => {
          todas.despues = !todas.despues;
          pintarListas();
        },
        'todas',
      ),
      todas.despues &&
        h(
          'ul',
          { class: 'luego' },
          d.despues.map((x) => h('li', {}, conMayuscula(x))),
        ),
    ],
  );
}

/** Si todo sale del mismo archivo, se nombra una sola vez, arriba. */
const deUnSolo = (l) => l.length > 1 && l.every((x) => x.de === l[0].de) && suArchivo(l[0]);
/** Lo que ya dicen sus archivos para hoy y mañana: una cita, un turno, una cuenta sin pagar. Se marca como hecho igual que lo demás. */
function agenda() {
  const l = d.agenda.filter((x) => x.id !== d.sigue);
  const uno = deUnSolo(l);
  return (
    l.length > 0 &&
    seccion(
      t.agenda,
      uno,
      h(
        'ul',
        {},
        l.slice(0, todas.agenda ? 40 : 6).map((x) => cosa(x, { sinArchivo: Boolean(uno) })),
      ),
      l.length > 6 && verTodo('agenda', llenar(t.todas, { n: l.length })),
    )
  );
}

/** Una cuenta que no da en una tabla suya. Cuál de los dos datos es el bueno lo sabe ella: lo mira con Atajo, o dice que así es. */
const cuadra = () =>
  d.cuentas.length > 0 &&
  seccion(
    t.cuadra,
    deUnSolo(d.cuentas),
    h(
      'ul',
      {},
      d.cuentas.slice(0, todas.cuentas ? 20 : 3).map((x) =>
        h(
          'li',
          { class: 'cosa', 'data-id': x.id },
          h('span', { class: 'pregunta' }),
          h(
            'div',
            {},
            h('div', {}, conMayuscula(x.texto)),
            !deUnSolo(d.cuentas) && suArchivo(x),
            h(
              'div',
              { class: 'adentro' },
              h(
                'div',
                { class: 'botones' },
                boton(t.cuadra_ver, () =>
                  hablar(
                    llenar(x.pago ? t.cuadra_pago : x.doble ? t.cuadra_doble : t.cuadra_pide, { de: x.de, x: x.texto }),
                  ),
                ),
                boton(t.cuadra_bien, () => hacer({ accion: 'esta-bien', id: x.id }, t.cuadra_listo)),
              ),
            ),
          ),
        ),
      ),
    ),
    d.cuentas.length > 3 && verTodo('cuentas', llenar(t.todas, { n: d.cuentas.length })),
  );

const decide = () =>
  d.decide.length > 0 &&
  seccion(
    t.decide,
    '',
    h(
      'ul',
      {},
      d.decide.map((x) => {
        const esta = abierta === x.id;
        return h(
          'li',
          { class: 'cosa', 'data-id': x.id },
          h('span', { class: 'pregunta' }),
          h(
            'div',
            {},
            h('div', {}, conMayuscula(x.texto)),
            esta
              ? renglon(`decide-${x.id}`, t.decide_ej, t.guardar, (texto) =>
                  hacer({ accion: 'decidido', id: x.id, texto }, t.decidido),
                )
              : h(
                  'div',
                  { class: 'adentro' },
                  h(
                    'div',
                    { class: 'botones' },
                    boton(t.decidir, () => {
                      abierta = x.id;
                      pintarListas();
                      document.querySelector(`[data-id="${x.id}"] input`)?.focus();
                    }),
                    boton(t.pensarlo, () => hablar(llenar(t.pensarlo_pide, { x: x.texto }))),
                  ),
                ),
          ),
        );
      }),
    ),
  );

const puestos = new Map(); // el orden con que llegaron: usar uno no se los cambia de lugar mientras mira
function enSuPuesto(l) {
  const primera = !puestos.size;
  l.forEach((m, k) => {
    if (!puestos.has(m.id)) puestos.set(m.id, primera ? k : -puestos.size);
  });
  return [...l].sort((a, b) => puestos.get(a.id) - puestos.get(b.id));
}
const verTodo = (cual, dice) =>
  boton(
    todas[cual] ? t.menos : dice,
    () => {
      todas[cual] = !todas[cual];
      pintarListas(d.metas);
    },
    'todas',
  );
const seUso = (m) => {
  if (m.id) pedir('/api/uso', { id: m.id }).catch(() => {});
};
const copiarEse = async (m) => {
  if (await copiar(m.texto)) seUso(m);
};
/** Al celular de una vez, con la cámara. Si le falta un dato, primero se llena. */
const alCelular = (m) =>
  sinLlenar(m.texto)
    ? verMensaje(m, true)
    : conError(async () => {
        const lleva = {
          orden: m.asunto ? 'correo' : 'whatsapp',
          texto: m.texto,
          a: m.a ?? '',
          ...(m.asunto ? { asunto: m.asunto } : {}),
        };
        const r = await pedir('/api/enviar', { ...lleva, celular: true });
        seUso(m);
        cuadro(r, () => yaEnvio(lleva, queEs(lleva, m.que ?? m.titulo)));
      })();
/**
 * Un mensaje: con un clic en el texto se ve todo y se cambia; con el otro, queda copiado; con el del celular, sale el cuadro para la cámara.
 * El que quedó viejo dice por qué y no trae esos dos: mandarlo sin mirar es quedar mal.
 */
const unMensaje = (m) =>
  h(
    'li',
    { class: 'linea' },
    h(
      'button',
      { type: 'button', class: 'abre', title: t.ver, onclick: () => verMensaje(m) },
      h('b', {}, m.titulo, m.cuando && h('i', {}, m.cuando)),
      m.ojo && h('small', { class: 'ojo' }, m.ojo),
      h('small', {}, [m.sobre, m.texto.replace(/\s*\n\s*/g, ' ')].filter(Boolean).join(' · ')),
    ),
    !m.ojo &&
      de(
        m.titulo,
        boton(t.copiar, () => copiarEse(m), 'copia-esto'),
      ),
    !m.ojo &&
      h(
        'button',
        {
          type: 'button',
          class: 'solo',
          title: t.al_celular,
          'aria-label': `${t.al_celular}: ${m.titulo}`,
          onclick: () => alCelular(m),
        },
        i('celular'),
      ),
  );
/** Los que Atajo le escribió esta semana: no hay que volver a pedirlos. Primero, para quién es: dos agradecimientos con el mismo asunto no son el mismo. */
const comoMensaje = (x) => ({
  titulo: x.quien ? `${t.para} ${x.quien}` : x.asunto || x.dice || t.mensaje,
  sobre: x.quien && x.asunto,
  que: x.asunto || '',
  texto: x.texto,
  asunto: x.asunto,
  a: x.para,
  borrador: x.id,
  cuando: cuando(x.cuando),
  ojo: x.ojo,
});
const vigentes = () => d.escritos.filter((x) => !x.ojo); // un cobro a quien ya pagó no se ofrece arriba
const ARRIBA = 3; // los que caben al lado de lo que sigue
/** Al lado de lo que sigue, lo que más manda: a un clic y sin bajar. Si todavía no tiene mensajes suyos, los que Atajo le acaba de escribir. */
function pintarLado() {
  if (d.nuevo) {
    $('lado').hidden = false;
    $('lado').replaceChildren(pasos());
    return;
  }
  const suyos = enSuPuesto(d.mensajes);
  const l = (suyos.length ? suyos : vigentes().map(comoMensaje)).slice(0, ARRIBA);
  $('lado').hidden = false;
  $('lado').replaceChildren(
    h(
      'p',
      { class: 'que' },
      !suyos.length && l.length ? t.escritos : suyos.some((m) => m.usado) ? t.mas_mandas : t.mensajes,
    ),
    ...(l.length
      ? [h('ul', {}, l.map(unMensaje))]
      : [
          h('p', { class: 'nota' }, t.mensajes_vacio),
          h(
            'div',
            { class: 'botones' },
            boton(t.escribir_uno, () => ponerEnCaja(t.ideas[0][1])),
          ),
        ]),
  );
}
function mensajes() {
  const l = enSuPuesto(d.mensajes).slice(ARRIBA);
  return (
    l.length > 0 &&
    seccion(
      t.mas_mensajes,
      '',
      h('ul', {}, l.slice(0, todas.mensajes ? l.length : 4).map(unMensaje)),
      l.length > 4 && verTodo('mensajes', llenar(t.todas, { n: l.length })),
    )
  );
}
function escritos() {
  const l = d.mensajes.length ? d.escritos : [...vigentes().slice(ARRIBA), ...d.escritos.filter((x) => x.ojo)];
  return (
    l.length > 0 &&
    seccion(
      d.mensajes.length ? t.escritos : t.mas_escritos,
      '',
      h(
        'ul',
        {},
        l.slice(0, todas.escritos ? 8 : 3).map((x) => unMensaje(comoMensaje(x))),
      ),
      l.length > 3 && verTodo('escritos', llenar(t.todas, { n: l.length })),
    )
  );
}

function cuando(ms) {
  const dias = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 86400000);
  return dias < 7
    ? new Intl.RelativeTimeFormat(d.idioma, { numeric: 'auto' }).format(-dias, 'day')
    : new Intl.DateTimeFormat(d.region, { day: 'numeric', month: 'short' }).format(ms);
}
/** El tipo de un documento. Si salió en Word y en PDF, cada uno se abre desde su etiqueta. */
function tiposDe(e) {
  const clase = (x) => `tipo ${x.tipo.toLowerCase()}`;
  return e.otros
    ? h(
        'span',
        { class: 'tipos' },
        [e, ...e.otros].map((x) =>
          h(
            'button',
            {
              type: 'button',
              class: clase(x),
              title: llenar(t.abrir_en, { x: x.tipo }),
              'aria-label': `${llenar(t.abrir_en, { x: x.tipo })}: ${e.titulo}`,
              onclick: () => abrir({ id: x.id }, e.titulo),
            },
            x.tipo,
          ),
        ),
      )
    : h('span', { class: clase(e) }, e.tipo);
}
function entregas() {
  const l = todas.entregas ? d.entregas : d.entregas.slice(0, 4);
  return seccion(
    t.entregas,
    l.length ? '' : t.entregas_vacio,
    l.length > 0 &&
      h(
        'ul',
        {},
        l.map((e) =>
          h(
            'li',
            { class: 'linea' },
            tiposDe(e),
            h(
              'button',
              { type: 'button', class: 'abre', onclick: () => abrir({ id: e.id }, e.titulo) },
              h('b', {}, e.titulo),
              h(
                'small',
                {},
                [
                  e.para && llenar(t.entrega_para, { x: e.para }),
                  cuando(e.cuando),
                  e.version > 1 && llenar(t.version, { n: e.version }),
                ]
                  .filter(Boolean)
                  .join(' · '),
              ),
            ),
            h(
              'button',
              {
                type: 'button',
                class: 'solo',
                title: t.carpeta,
                'aria-label': `${t.carpeta}: ${e.titulo}`,
                onclick: () => abrir({ id: e.id, carpeta: true }),
              },
              i('carpeta'),
            ),
          ),
        ),
      ),
    d.entregas.length > 4 && verTodo('entregas', llenar(t.todas, { n: d.entregas.length })),
  );
}

/** Lo que dejó y nadie ha leído. Lo que va con el mensaje de ahora ya se ve en la caja. */
function bandeja() {
  const l = d.bandeja.filter((x) => !llevo.includes(x.nombre)).slice(0, 4);
  return (
    l.length > 0 &&
    seccion(
      t.bandeja,
      '',
      h(
        'ul',
        {},
        l.map((x) =>
          h(
            'li',
            { class: 'linea' },
            x.programa
              ? h('div', { class: 'abre' }, h('b', {}, x.nombre), h('small', { class: 'ojo' }, t.es_programa))
              : [
                  h('b', { class: 'abre' }, x.nombre),
                  de(
                    x.nombre,
                    boton(t.leer, () => hablar(llenar(t.leer_pide, { x: x.nombre }))),
                  ),
                ],
          ),
        ),
      ),
    )
  );
}

/** A los tres días ya hay algo que perder: se le ofrece una sola vez que la copia se haga sola. */
const ofrecerCopia = () =>
  d.copia.ofrecer &&
  seccion(
    t.copia_ofrece,
    t.copia_porque,
    h(
      'div',
      { class: 'botones' },
      boton(t.copia_dale, () => copia('semanal', t.copia_si), 'principal'),
      boton(t.copia_no_gracias, () => copia('manual', t.copia_otro_dia)),
    ),
  );

/** Lo que se ha hecho, en un renglón: cuántas cosas van esta semana y, si quiere verlo, lo que quedó anotado hoy. */
const loDeHoy = () =>
  (d.hoy.length > 0 || d.hechas > 0) &&
  h(
    'section',
    { class: 'hoy' },
    h(
      'p',
      {},
      d.hechas > 0 && `${llenar(t.hechas[d.hechas > 1 ? 1 : 0], { n: d.hechas })} `,
      d.hoy.length > 0 &&
        h(
          'button',
          {
            type: 'button',
            class: 'enlace',
            'aria-expanded': Boolean(todas.hoy),
            onclick: () => {
              todas.hoy = !todas.hoy;
              pintarListas(d.metas);
            },
          },
          llenar(t.hoy, { n: d.hoy.length }),
        ),
    ),
    todas.hoy &&
      d.hoy.length > 0 &&
      h(
        'ul',
        {},
        d.hoy.map((x) => h('li', {}, h('time', {}, x.hora), h('span', {}, x.texto))),
      ),
  );

// ---------- Sus archivos ----------

/** Un renglón con lo que buscó resaltado. Las palabras que coinciden las dice el servidor, sin tildes ni puntos de miles. */
const marcado = (texto, marcas) =>
  texto
    .split(/([\p{L}\p{N}]+(?:[.,]\d{3}(?!\d))*)/u)
    .map((x, k) =>
      k % 2 && marcas.includes(x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[.,]/g, ''))
        ? h('mark', {}, x)
        : x,
    );
/** Lo que escribió Atajo se lee aquí; lo demás se abre con su programa. */
async function verNota(x, dicho) {
  const n = await pedir('/api/leer', { id: x.id });
  ventana(
    n.nombre,
    h(
      'div',
      { class: 'nota-entera' },
      n.bloques.map((b) => parte(b)),
    ),
    h(
      'div',
      { class: 'botones' },
      boton(t.copiar, () => copiar(n.texto)),
      boton(t.volver, () => buscador(dicho)),
    ),
  );
}
const hallado = (x, dicho) =>
  h(
    'li',
    { class: 'linea hallado' },
    h('span', { class: `tipo de-${x.tipo.toLowerCase()}` }, x.tipo),
    h(
      'button',
      {
        type: 'button',
        class: 'abre',
        onclick: x.aqui ? conError(() => verNota(x, dicho)) : () => abrir({ hallado: x.id }, x.nombre),
      },
      h('b', {}, x.nombre),
      h('small', {}, [x.casa, cuando(x.cuando)].filter(Boolean).join(' · ')),
      x.en.map((r) =>
        h(
          'span',
          { class: 'dice-ahi' },
          r.donde && h('i', {}, `${conMayuscula(r.donde)}: `),
          marcado(r.texto, r.marcas),
        ),
      ),
      x.mas > 0 && h('small', {}, llenar(t.busca_renglones, { n: x.mas })),
    ),
    !x.aqui &&
      h(
        'button',
        {
          type: 'button',
          class: 'solo',
          title: t.carpeta,
          'aria-label': `${t.carpeta}: ${x.nombre}`,
          onclick: () => abrir({ hallado: x.id, carpeta: true }),
        },
        i('carpeta'),
      ),
  );

let vuelta = 0; // la búsqueda que va: lo que llegue de una anterior no se pinta
/** Lo último que tocó y, al escribir, en qué archivo está eso y qué dice. */
function buscador(dicho = '') {
  let espera = 0;
  const caja = h('input', {
    type: 'search',
    value: dicho,
    placeholder: t.busca_ej,
    'aria-label': t.busca_ej,
    autocomplete: 'off',
    spellcheck: 'false',
  });
  const como = h('p', { class: 'nota', role: 'status' });
  const lista = h('ul', { class: 'hallados' });
  const preguntar = boton(
    t.busca_preguntar,
    () => {
      cerrar();
      ponerEnCaja(llenar(t.busca_pide, { x: caja.value.trim() }));
    },
    'enlace',
  );
  const buscar = async () => {
    const esta = ++vuelta;
    const pide = caja.value.trim();
    try {
      const r = await pedir('/api/buscar', { texto: pide.length > 1 ? pide : '' });
      if (esta !== vuelta || !lista.isConnected) return;
      const n = r.hallados.length + r.mas;
      como.textContent =
        pide.length < 2
          ? t.busca_ultimos
          : ({ nada: llenar(t.busca_nada, { n: r.mirados }), parecido: t.busca_parecido, algunas: t.busca_algunas }[
              r.como
            ] ?? llenar(t.busca_van[n > 1 ? 1 : 0], { n }));
      if (r.cerrados.length)
        como.textContent += ` ${llenar(t.busca_claves, { x: r.cerrados.map((x) => `«${x}»`).join(', ') })}`;
      lista.replaceChildren(
        ...r.hallados.map((x) => hallado(x, pide)),
        ...(r.mas ? [h('li', { class: 'nota' }, llenar(t.busca_mas, { n: r.mas }))] : []),
      );
      preguntar.hidden = pide.length < 2;
    } catch (e) {
      cerrar();
      fallar(e);
    }
  };
  caja.addEventListener('input', () => {
    clearTimeout(espera);
    espera = setTimeout(buscar, 140);
  });
  preguntar.hidden = true;
  ventana(
    t.carpetas,
    caja,
    como,
    lista,
    h(
      'div',
      { class: 'botones' },
      boton(t.cerrar, cerrar),
      preguntar,
      boton(t.busca_carpeta, () => abrir({ que: 'mis-cosas' }, t.carpetas.toLowerCase()), 'enlace'),
    ),
  );
  // Con el teclado: Enter o la flecha bajan a lo que encontró, y las flechas van de uno a otro
  const ir = (k) => {
    const l = [...lista.querySelectorAll('.abre')];
    (k < 0 ? caja : l[Math.min(k, l.length - 1)])?.focus();
  };
  caja.addEventListener('keydown', (e) => {
    if (['Enter', 'ArrowDown'].includes(e.key) && !e.isComposing) {
      e.preventDefault();
      ir(0);
    }
  });
  lista.addEventListener('keydown', (e) => {
    const k = [...lista.querySelectorAll('.abre')].indexOf(document.activeElement);
    if (k >= 0 && /^Arrow(?:Up|Down)$/.test(e.key)) {
      e.preventDefault();
      ir(k + (e.key === 'ArrowUp' ? -1 : 1));
    }
  });
  caja.focus();
  buscar();
}
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && d && !d.nuevo && !$('ventana').open) {
    e.preventDefault();
    buscador();
  }
});

// ---------- Mandar, recordar y dejar archivos ----------

async function copiar(texto) {
  if (!String(texto ?? '').trim()) {
    avisar(t.nada_copiar, { error: true });
    return false;
  }
  const falta = sinLlenar(texto);
  try {
    await navigator.clipboard.writeText(texto);
    avisar(falta ? `${t.copiado} ${llenar(t.falta, { x: falta })}` : t.copiado, falta ? { dura: 12000 } : {});
    return true;
  } catch (e) {
    fallar(e);
    return false;
  }
}

let alAbrirse = '';
const loEscrito = () =>
  JSON.stringify([...$('ventana').querySelectorAll('input:not([type=search]), textarea')].map((x) => x.value));
function ventana(titulo, ...hijos) {
  const v = $('ventana');
  v.replaceChildren(h('h2', {}, titulo), ...hijos.flat().filter(Boolean));
  if (!v.open) v.showModal();
  alAbrirse = loEscrito();
}
const cerrar = () => $('ventana').close();
/** Lo que falló se dice donde está mirando: en el cuadro, si está abierto. */
const conError = (hacerlo) => () =>
  unaVez(async () => {
    try {
      await hacerlo();
    } catch (e) {
      if (e.codigo !== 400 || !$('ventana').open) {
        cerrar();
        fallar(e);
        return;
      }
      $('ventana').querySelector('.mal')?.remove();
      $('ventana').append(h('p', { class: 'mal', role: 'alert' }, `${conMayuscula(e.message)}.`));
    }
  });

/** Dentro de tantos días, sin caer en domingo ni en festivo. */
const dentroDe = (n) => {
  const { dia } = fechaDe(`in ${n} days`);
  const c = new Date(`${dia}T12:00`);
  return c.getDay() === 0 || festivo(c) ? dentroDe(n + 1) : dia;
};
/** Ya lo envió: queda escrito. Si se sabe a quién, puede dejar de una vez el día en que pregunta si no le han contestado. */
async function yaEnvio({ orden, a = '' }, que, id) {
  const anotacion = await hacer({ accion: 'enviado', orden, a, texto: que, id }, t.enviado);
  const quien = a.replace(/[\s(]*\+?\d[\d\s().-]{5,}\d|\S+@\S+/g, '').trim();
  if (!anotacion || !quien || /[,;]/.test(quien)) return;
  avisar(llenar(t.si_no_contesta, { x: quien }), {
    deshacer: anotacion,
    dura: 40000,
    botones: [dentroDe(2), dentroDe(7)].map((dia) => [
      enDia(dia),
      () => hacer({ accion: 'seguir', orden, a, texto: que, cuando: dia }, llenar(t.te_sale, { dia: enDia(dia) })),
    ]),
  });
}

/** Abre WhatsApp o el correo con el texto puesto. El clic de enviar es de ella: el aviso la espera hasta que diga si lo envió, y queda anotado. */
async function abrirEscrito(lleva, titulo, id) {
  const r = await pedir('/api/enviar', lleva);
  if (r.largo) await navigator.clipboard.writeText(lleva.texto).catch(() => {});
  const que = queEs(lleva, titulo);
  avisar(llenar(r.largo ? t.muy_largo : r.escoge ? t.abrio_escoge : t.abrio, { x: r.donde, a: r.escoge }), {
    fijo: true,
    botones: [
      [t.ya_envie, () => yaEnvio(lleva, que, id)],
      [t.otra_vez, conError(() => abrirEscrito(lleva, titulo, id))],
    ],
  });
}
const queEs = ({ asunto, texto }, titulo) => titulo || asunto || corto(texto.replace(/\s+/g, ' '), 60);
/** El segundo mensaje, ya escrito: lo mira, lo cambia si quiere y lo manda. */
const escribirle = (x) =>
  x.otro.varios
    ? escogerGente({ ...x.otro, cierra: x.id })
    : verMensaje({ titulo: llenar(t.escribirle_a, { x: x.otro.a }), ...x.otro, cierra: x.id });

/** Ver un mensaje, cambiarlo y mandarlo. Con asunto es un correo; sin él, la persona escoge por dónde. `marca`: el dato que falta queda señalado. */
function verMensaje(m, marca = false) {
  const esCorreo = Boolean(m.asunto);
  const texto = h('textarea', {
    value: m.texto,
    'aria-label': m.titulo,
    oninput: () => $('ventana').querySelector('.mal')?.remove(),
  });
  const a = h('input', { type: 'text', autocomplete: 'off', list: 'gente', value: m.a ?? '' });
  const asunto = h('input', { type: 'text', autocomplete: 'off', value: m.asunto ?? '' });
  const gente = h('datalist', { id: 'gente' });
  pedir('/api/contactos').then(
    (r) =>
      gente.replaceChildren(
        ...r.gente
          .filter((c) => (esCorreo ? c.correo : c.celular || c.correo))
          .map((c) => h('option', { value: c.nombre }, (!esCorreo && c.celular) || c.correo)),
      ),
    () => {},
  );
  const senalar = () => {
    const falta = sinLlenar(texto.value, a.value.trim() !== '');
    if (falta) {
      const k = texto.value.indexOf(falta);
      texto.focus();
      texto.setSelectionRange(k, k + falta.length);
    }
    return falta;
  };
  const datos = (orden) => {
    const falta = senalar();
    if (falta) {
      throw Object.assign(new Error(llenar(t.falta, { x: falta }).replace(/\.$/, '')), { codigo: 400 });
    }
    return {
      orden,
      texto: texto.value,
      a: a.value.trim(),
      ...(orden === 'correo' ? { asunto: asunto.value.trim() } : {}),
    };
  };
  const suTitulo = m.titulo === t.mensaje || m.cierra ? '' : (m.que ?? m.titulo);
  const enElCelular = boton(
    t.al_celular,
    conError(async () => {
      const lleva = datos(esCorreo ? 'correo' : 'whatsapp');
      const r = await pedir('/api/enviar', { ...lleva, celular: true });
      seUso(m);
      cuadro(r, () => yaEnvio(lleva, queEs(lleva, suTitulo), m.cierra));
    }),
    d.celular && !esCorreo ? 'principal' : '',
  );
  const mandar = (orden, dice, clase) =>
    boton(
      dice,
      conError(async () => {
        await abrirEscrito(datos(orden), suTitulo, m.cierra);
        seUso(m);
        cerrar();
      }),
      clase,
    );
  const directo = m.cierra && !esCorreo && !d.celular; // ya se sabe a quién: mandarlo va primero
  const [porWhatsapp, porCorreo] = [
    mandar('whatsapp', t.whatsapp, directo && 'principal'),
    mandar('correo', t.correo, esCorreo && 'principal'),
  ];
  const copia = boton(
    t.copiar,
    async () => {
      if (await copiar(texto.value)) {
        seUso(m);
        cerrar();
      }
    },
    d.celular || esCorreo || directo ? '' : 'principal',
  );
  const por = d.idioma === 'en' && !directo ? [porCorreo, porWhatsapp] : [porWhatsapp, porCorreo];
  ventana(
    m.titulo,
    m.ojo && h('p', { class: 'dice' }, h('span', {}, m.ojo)),
    esCorreo && h('label', {}, t.asunto, asunto),
    texto,
    h('label', {}, esCorreo ? t.a_quien_correo : t.a_quien, a),
    gente,
    h(
      'div',
      { class: 'botones' },
      esCorreo
        ? [porCorreo, copia, enElCelular]
        : d.celular
          ? [enElCelular, copia, ...por]
          : directo
            ? [...por, copia, enElCelular]
            : [copia, ...por, enElCelular],
      boton(t.cerrar, cerrar),
    ),
    h('p', { class: 'chico' }, t.tu_envias),
  );
  if (marca) senalar();
  if (!m.cierra)
    $('ventana').append(
      h(
        'div',
        { class: 'dejar' },
        boton(
          t.varios,
          () => escogerGente({ ...m, titulo: suTitulo, texto: texto.value, asunto: asunto.value.trim() }),
          'enlace',
        ),
      ),
    );
  if (!m.borrador) return;
  const listo = h(
    'div',
    { class: 'dejar' },
    boton(
      t.dejar_listo,
      () => {
        listo.replaceChildren(
          renglon('nombre', t.como_se_llama, t.guardar, async (nombre) => {
            cerrar();
            return hacer(
              { accion: 'dejar-listo', id: m.borrador, texto: nombre },
              llenar(t.quedo_listo, { x: nombre }),
            );
          }),
        );
        listo.querySelector('input').focus();
      },
      'enlace',
    ),
  );
  $('ventana').append(listo);
}

// ---------- El mismo mensaje para varias personas ----------

const plano = (x) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** "¡Hola!" puede ser "¡Hola, Ana!": si el mensaje saluda sin nombre, se ofrece ponérselo a cada uno. */
const SALUDO =
  /^(\s*¡?\s*(?:hola|buen(?:[oa]s)?\s+(?:d[ií]as?|tardes|noches)|hi|hello|hey|good\s+(?:morning|afternoon|evening)))(?=\s*[!,.:\n])/iu;
const saludaSinNombre = (x) => SALUDO.test(x) && x.search(SU_NOMBRE) < 0;
/** A quiénes: se marcan los que ya tiene, y otros van escritos, uno por renglón. `m`: { id, titulo, texto, asunto, orden, varios: los que ya van marcados, cierra }. */
const escogerGente = (m) =>
  conError(async () => {
    const fijo = m.orden || (m.asunto && 'correo'); // si ya se sabe por dónde, no se pregunta
    const orden = fijo || m.por || (d.idioma === 'en' ? 'correo' : 'whatsapp');
    const medio = orden === 'correo' ? 'correo' : 'celular';
    const gente = (await pedir('/api/contactos')).gente.filter((c) => c[medio]);
    const antes = (m.varios ?? []).filter((x) => !gente.some((c) => c.nombre === x)); // los que ya no están en sus contactos
    const filas = gente.map((c) => {
      const va = h('input', { type: 'checkbox', checked: m.varios?.includes(c.nombre), onchange: () => contar() });
      return {
        va,
        quien: c.nombre,
        a: `${c.nombre} ${c[medio]}`,
        busca: plano(c.nombre),
        li: h('li', {}, h('label', {}, va, h('span', {}, c.nombre), h('small', {}, c[medio]))),
      };
    });
    const asunto =
      orden === 'correo' && !m.asunto && h('input', { type: 'text', autocomplete: 'off', value: m.id ? m.titulo : '' });
    const otros = h('textarea', {
      rows: 2,
      value: [...antes, m.otros].filter(Boolean).join('\n'),
      placeholder: t.varios_ej[medio],
      oninput: () => contar(),
    });
    const saluda = saludaSinNombre(m.texto) && h('input', { type: 'checkbox', checked: !m.sinSaludo });
    const escogidos = () => [
      ...filas.filter((f) => f.va.checked).map((f) => f.a),
      ...otros.value
        .split(/\n/)
        .map((x) => x.trim())
        .filter(Boolean),
    ];
    const buscar =
      gente.length > 8 &&
      h('input', {
        type: 'search',
        placeholder: t.varios_buscar,
        'aria-label': t.varios_buscar,
        oninput: () => {
          for (const f of filas) f.li.hidden = !f.busca.includes(plano(buscar.value.trim()));
        },
      });
    const todos =
      gente.length > 2 &&
      boton(
        t.varios_todos,
        () => {
          const ven = filas.filter((f) => !f.li.hidden);
          const si = !ven.every((f) => f.va.checked);
          for (const f of ven) f.va.checked = si;
          contar();
        },
        'enlace',
      );
    const empezar = boton(
      '',
      conError(async () => {
        const r = await pedir('/api/fila', {
          accion: 'armar',
          orden,
          titulo: m.titulo ?? '',
          asunto: m.asunto || (asunto && asunto.value.trim()) || '',
          texto: saluda && saluda.checked ? m.texto.replace(SALUDO, '$1, [nombre]') : m.texto,
          cierra: m.cierra ?? '',
          gente: escogidos(),
        });
        yaVista(r.fila.id);
        recibir(r);
        if (m.id) seUso(m);
        await verFila(r.fila);
      }),
      'principal',
    );
    const contar = () => {
      const n = escogidos().length;
      empezar.textContent = n > 1 ? llenar(t.varios_empezar, { n }) : t.empezar;
      empezar.disabled = !n;
    };
    const cambiar = (por) =>
      escogerGente({
        ...m,
        por,
        varios: filas.filter((f) => f.va.checked).map((f) => f.quien),
        otros: otros.value,
        sinSaludo: saluda && !saluda.checked,
      });
    ventana(
      t.varios_titulo,
      h('p', { class: 'ayudita antes' }, t.varios_ayuda),
      !fijo && porDonde(orden, cambiar),
      gente.length > 0 && h('div', { class: 'busca' }, buscar, todos),
      gente.length > 0 &&
        h(
          'ul',
          { class: 'gente' },
          filas.map((f) => f.li),
        ),
      h('label', {}, gente.length ? t.varios_otros[medio] : t.varios_pega[medio], otros),
      asunto && h('label', { class: 'su-asunto' }, t.asunto, asunto),
      saluda && h('label', { class: 'casilla' }, saluda, h('span', {}, t.varios_saluda)),
      h('div', { class: 'botones' }, empezar, boton(t.cerrar, cerrar)),
      orden === 'whatsapp' && h('p', { class: 'chico' }, t.varios_ojo),
    );
    contar();
  })();

let alla = null; // si los va abriendo aquí o los pasa al celular: con escogerlo una vez basta
const suNombre = (x) => x.saludo || corto(x.nombre, 24);
/** Uno por uno: "2 de 7 · Ana Torres", con su mensaje puesto. `abierto`: ya se le abrió el chat y falta que diga si lo envió. */
async function verFila(f, { abierto = false, dice = '' } = {}) {
  const k = f.gente.findIndex((x) => !x.va);
  const x = f.gente[k];
  const sigue = f.gente.find((y, j) => j > k && !y.va);
  const enCelular = alla ?? Boolean(f.celular || d.celular);
  const lleva = (de, texto) => ({
    orden: f.orden,
    texto,
    a: de.a || de.nombre,
    ...(f.asunto ? { asunto: f.asunto } : {}),
  });
  let r = null;
  if (enCelular && !sinLlenar(x.texto))
    try {
      r = await pedir('/api/enviar', { ...lleva(x, x.texto), celular: true });
    } catch (e) {
      if (e.codigo !== 400) throw e;
      dice = `${conMayuscula(e.message)}.`;
    }

  const texto = h('textarea', {
    class: 'suyo',
    value: x.texto,
    'aria-label': t.mensaje,
    oninput: () => {
      cambios.hidden = texto.value.trim() === x.texto;
    },
  });
  const guardar = (todos) => async () => {
    const n = await pedir('/api/fila', { accion: 'corregir', id: f.id, k, texto: texto.value, todos });
    await verFila(n.fila, {
      abierto,
      dice: todos ? (x.saludo && texto.value.includes(x.saludo) ? t.fila_quedo_nombre : t.fila_quedo) : '',
    });
  };
  const cambios = h(
    'p',
    { hidden: true },
    sigue && !f.distintos && boton(t.fila_todos, conError(guardar(true)), 'enlace'),
    enCelular && [' ', boton(t.fila_este, conError(guardar(false)), 'enlace')],
  );
  /** Abre su chat y devuelve lo que hay que decir. */
  const abrirEl = async (de, dicho) => {
    const n = await pedir('/api/enviar', lleva(de, dicho));
    if (n.largo) await navigator.clipboard.writeText(dicho).catch(() => {});
    return llenar(n.largo ? t.muy_largo : n.escoge ? t.abrio_escoge : t.abrio, { x: n.donde, a: n.escoge });
  };
  const abrirEste = conError(async () => {
    const falta = sinLlenar(texto.value);
    if (falta) {
      const p = texto.value.indexOf(falta);
      texto.focus();
      texto.setSelectionRange(p, p + falta.length);
      throw Object.assign(new Error(llenar(t.falta, { x: falta }).replace(/\.$/, '')), { codigo: 400 });
    }
    const n =
      texto.value.trim() === x.texto
        ? { fila: f }
        : await pedir('/api/fila', { accion: 'corregir', id: f.id, k, texto: texto.value });
    await verFila(n.fila, { abierto: true, dice: await abrirEl(x, texto.value) });
  });
  const pasa = (va, abre = false) =>
    conError(async () => {
      const n = await pedir('/api/fila', { accion: 'pasar', id: f.id, k, va });
      recibir(n);
      if (n.quienes) {
        cerrar();
        terminoLaFila(n, f);
        return;
      }
      const y = n.fila.gente.find((z) => !z.va);
      if (abre && !sinLlenar(y.texto)) await verFila(n.fila, { abierto: true, dice: await abrirEl(y, y.texto) });
      else await verFila(n.fila);
    });
  const donde = (dice_, es) =>
    h(
      'button',
      {
        type: 'button',
        'aria-pressed': enCelular === es,
        onclick: conError(async () => {
          alla = es;
          await verFila(f);
        }),
      },
      dice_,
    );
  const enviado = boton(
    !sigue ? t.fila_fin : llenar(enCelular ? t.fila_sigue_alla : t.fila_sigue, { x: suNombre(sigue ?? x) }),
    pasa('enviado', !enCelular),
    'principal',
  );
  const van = f.gente.filter((y) => y.va).length;
  ventana(
    x.nombre,
    h('p', { class: 'ayudita antes' }, `${llenar(t.van, { k: van + 1, n: f.gente.length })} · ${f.titulo}`),
    h(
      'div',
      { class: 'avanza', 'aria-hidden': 'true' },
      f.gente.map((y) => h('i', { class: y.va === 'enviado' ? 'si' : y.va ? 'no' : y === x ? 'va' : false })),
    ),
    h('div', { class: 'cual' }, donde(t.fila_aqui, false), donde(t.fila_alla, true)),
    r ? h('div', { class: 'mando' }, dibujo(r.cuadro), h('div', {}, texto, cambios)) : [texto, cambios],
    h(
      'p',
      { class: 'ayudita', role: 'status' },
      dice ||
        (r
          ? x.a
            ? t.fila_camara
            : t.fila_camara_sin
          : !x.a && t.fila_sin[f.orden === 'correo' ? 'correo' : 'celular']),
      !r && abierto && [' ', boton(t.otra_vez, abrirEste, 'enlace')],
    ),
    h(
      'div',
      { class: 'botones' },
      r || abierto ? enviado : boton(llenar(t.fila_abrir[f.orden], { x: suNombre(x) }), abrirEste, 'principal'),
      boton(llenar(t.fila_saltar, { x: suNombre(x) }), pasa('saltado')),
      boton(t.fila_luego, cerrar),
    ),
  );
  $('ventana').querySelector('.principal').focus();
}
const abrirFila = (id) => conError(async () => verFila((await pedir('/api/fila', { accion: 'ver', id })).fila))();
/** Ya no falta nadie: quedó anotado a quiénes, y puede dejar de una vez qué día les pregunta si no contestan. */
function terminoLaFila({ quienes, anotacion }, f) {
  if (!quienes.length) {
    avisar(t.fila_nadie);
    return;
  }
  const x =
    quienes.length === 1
      ? quienes[0]
      : quienes.length > 3
        ? llenar(t.personas, { n: quienes.length })
        : new Intl.ListFormat(d.idioma, { type: 'conjunction' }).format(quienes);
  avisar(llenar(quienes.length === 1 ? t.si_no_contesta : t.fila_lista, { x }), {
    deshacer: anotacion,
    dura: 40000,
    botones: [dentroDe(2), dentroDe(7)].map((dia) => [
      enDia(dia),
      () =>
        hacer(
          { accion: 'seguir', orden: f.orden, a: quienes, texto: f.titulo, cuando: dia },
          llenar(t.te_sale, { dia: enDia(dia) }),
        ),
    ]),
  });
}
/** Las que quedaron a medias: siguen donde iban. */
const aMedias = () =>
  d.filas.length > 0 &&
  seccion(
    t.fila_pendiente,
    '',
    h(
      'ul',
      {},
      d.filas.map((f) =>
        h(
          'li',
          { class: 'linea' },
          h('div', { class: 'abre' }, h('b', {}, f.titulo), h('small', {}, llenar(t.fila_van, f))),
          de(
            f.titulo,
            boton(t.fila_seguir, () => abrirFila(f.id)),
          ),
          de(
            f.titulo,
            boton(
              t.fila_no,
              conError(async () => {
                recibir(await pedir('/api/fila', { accion: 'quitar', id: f.id }));
                avisar(t.fila_quitada);
              }),
            ),
          ),
        ),
      ),
    ),
  );
/** La que Claude acaba de armar sale sola, una vez. */
const vistas = new Set(JSON.parse(sessionStorage.getItem('filas') || '[]'));
const yaVista = (id) => {
  vistas.add(id);
  sessionStorage.setItem('filas', JSON.stringify([...vistas]));
};
function filaNueva() {
  const f = d.filas.find((x) => Date.now() - x.creada < 120000 && !vistas.has(x.id));
  if (!f) return;
  yaVista(f.id);
  if (!$('ventana').open) abrirFila(f.id);
}

/** Abre su calendario con el recordatorio escrito. Falta que le dé Guardar: hasta que lo diga, aquí no se da por puesto. */
async function ponerlo(x, lleva) {
  await pedir('/api/enviar', lleva);
  cerrar();
  avisar(llenar(t.abrio_cal, { x: t.calendarios[d.calendario] }), {
    fijo: true,
    botones: [
      [t.ya_guarde, () => hacer({ accion: 'recordado', id: x.id, cuando: lleva.cuando }, t.recordado)],
      [t.otra_vez, conError(() => ponerlo(x, lleva))],
    ],
  });
}
function recordar(x, recien = false) {
  const f =
    x.dia?.faltan > 0
      ? { dia: x.dia.dia, hora: x.dia.hora || '09:00' }
      : fechaDe(x.dia?.faltan === 0 ? `hoy ${x.dia.hora && `a las ${x.dia.hora}`}` : x.dia ? '' : x.texto);
  const enPalabrasTodo = () => {
    const [a, m, n] = dia.value.split('-').map(Number);
    if (!n) {
      dice.textContent = '';
      return;
    }
    const [hh, mm] = (hora.value || '0:0').split(':').map(Number);
    const c = new Date(a, m - 1, n, hh, mm);
    const elDia = c.toLocaleDateString(d.region, { weekday: 'long', day: 'numeric', month: 'long' });
    dice.textContent = conMayuscula(
      [
        d.idioma === 'en' ? elDia : elDia.replace(',', ''),
        hora.value && c.toLocaleTimeString(d.region, { hour: 'numeric', minute: '2-digit' }),
      ]
        .filter(Boolean)
        .join(', '),
    );
    if (festivo(c)) dice.append(h('span', {}, ` ${llenar(t.festivo, { x: festivo(c) })}`));
  };
  const [dia, hora] = [
    ['date', f.dia],
    ['time', f.hora],
  ].map(([type, value]) => h('input', { type, value, oninput: enPalabrasTodo }));
  const dice = h('p', { class: 'dice', role: 'status' });
  enPalabrasTodo();
  const datos = () => ({
    orden: 'calendario',
    que: conMayuscula(sinElDia(x.texto)),
    cuando: `${dia.value}${hora.value ? ` ${hora.value}` : ''}`,
  });
  const poner = boton(
    llenar(t.poner, { x: t.calendarios[d.calendario] }),
    conError(() => ponerlo(x, datos())),
    d.celular ? '' : 'principal',
  );
  const cual = h(
    'select',
    {
      onchange: conError(async () => {
        recibir(await pedir('/api/ajustes', { calendario: cual.value }));
        poner.textContent = llenar(t.poner, { x: t.calendarios[d.calendario] });
      }),
    },
    h('option', { value: 'google', selected: d.calendario === 'google' }, t.calendarios.google),
    h('option', { value: 'archivo', selected: d.calendario === 'archivo' }, t.otro_calendario),
  );
  ventana(
    t.cuando,
    recien && h('p', { class: 'ayudita' }, t.ya_en_lista),
    h('p', {}, conMayuscula(x.texto)),
    h('div', { class: 'dos' }, h('label', {}, t.dia, dia), h('label', {}, t.hora, hora)),
    dice,
    h(
      'p',
      { class: 'ayudita antes' },
      t.solo_linea,
      ' ',
      h('label', { class: 'cual-calendario' }, `${t.mi_calendario} `, cual),
    ),
    h(
      'div',
      { class: 'botones' },
      poner,
      boton(
        t.al_celular,
        conError(async () => cuadro(await pedir('/api/enviar', { ...datos(), celular: true }))),
        d.celular ? 'principal' : '',
      ),
      boton(t.cerrar, cerrar),
    ),
  );
}

const dibujo = ({ lado, d: trazo }) =>
  h(
    'div',
    { class: 'cuadro' },
    s(
      'svg',
      { viewBox: `0 0 ${lado} ${lado}`, 'shape-rendering': 'crispEdges', role: 'img', 'aria-label': 'QR' },
      s('path', { d: trazo, fill: '#000' }),
    ),
  );
/** El cuadro para la cámara. Un recordatorio trae dos: el de Android y el del iPhone. `alEnviar`: si es un mensaje, para decir que ya salió. */
function cuadro(r, alEnviar, iphone = d.celular === 'iphone') {
  const cual = (dice, es) =>
    h('button', { type: 'button', 'aria-pressed': iphone === es, onclick: () => cuadro(r, alEnviar, es) }, dice);
  ventana(
    t.celular_titulo,
    dibujo(iphone && r.dos ? r.dos : r.cuadro),
    r.dos && h('div', { class: 'cual' }, cual(d.camara.android, false), cual(d.camara.iphone, true)),
    h(
      'ol',
      {},
      d.camara.pasos.map((x) => h('li', {}, x)),
    ),
    h('p', { class: 'ayudita' }, r.escoge ? llenar(t.abre_escoge, { a: r.escoge }) : r.abre),
    h('p', { class: 'lleva' }, r.texto),
    h(
      'div',
      { class: 'botones' },
      alEnviar &&
        boton(t.ya_envie, () => {
          cerrar();
          alEnviar();
        }),
      boton(t.cerrar, cerrar),
    ),
  );
}

/** Los pasos con la cámara, y por dónde le llega: su WhatsApp o su correo. */
const porDonde = (por, cambiar) =>
  h(
    'div',
    { class: 'cual' },
    [
      ['whatsapp', 'WhatsApp'],
      ['correo', t.por_correo],
    ].map(([es, dice]) =>
      h('button', { type: 'button', 'aria-pressed': por === es, onclick: () => cambiar(es) }, dice),
    ),
  );
const suCuadro = (r, por, pasos, cambiar) =>
  h(
    'div',
    { class: 'mando' },
    dibujo(r[por]),
    h(
      'div',
      {},
      h(
        'ol',
        {},
        pasos.map((x) => h('li', {}, x)),
      ),
      porDonde(por, cambiar),
    ),
  );
let porAhi = ''; // por dónde lo quiso la última vez
/** El día en el celular, con un solo cuadro. Se lo manda ella a su propio chat; sus mensajes listos se pasan una vez y desde ahí los reenvía. */
const llevarDia = conError(async () => verDia(await pedir('/api/dia', {})));
function verDia(r) {
  const por = porAhi || (d.idioma === 'en' ? 'correo' : 'whatsapp');
  const suyos = enSuPuesto(d.mensajes);
  ventana(
    t.dia_titulo,
    r.texto
      ? [
          suCuadro(r, por, t.dia_pasos[por], (es) => {
            porAhi = es;
            verDia(r);
          }),
          h('p', { class: 'lleva' }, r.texto.replace(/(?<!\S)\*|\*(?!\S)/g, '')),
        ]
      : h('p', {}, t.dia_vacio),
    h(
      'div',
      { class: 'botones' },
      suyos.length > 0 &&
        boton(llenar(t.dia_mensajes[suyos.length > 1 ? 1 : 0], { n: suyos.length }), () => pasarMensaje(suyos, 0)),
      boton(t.cerrar, cerrar, 'principal'),
    ),
    h('p', { class: 'chico' }, boton(t.dia_mas, mando, 'enlace')),
  );
}
/** Sus mensajes listos, uno por uno. */
const pasarMensaje = (l, k) => conError(async () => verPase(l, k, await pedir('/api/dia', { id: l[k].id })))();
function verPase(l, k, r) {
  const por = porAhi || (d.idioma === 'en' ? 'correo' : 'whatsapp');
  ventana(
    r.titulo,
    l.length > 1 && h('p', { class: 'ayudita antes' }, llenar(t.van, { k: k + 1, n: l.length })),
    suCuadro(r, por, t.pase_pasos[por], (es) => {
      porAhi = es;
      verPase(l, k, r);
    }),
    h('p', { class: 'lleva' }, r.texto),
    h(
      'div',
      { class: 'botones' },
      k < l.length - 1 && boton(t.siguiente, () => pasarMensaje(l, k + 1), 'principal'),
      k > 0 && boton(t.anterior, () => pasarMensaje(l, k - 1)),
      boton(t.cerrar, cerrar, k < l.length - 1 ? '' : 'principal'),
    ),
  );
}

/** Escribirle desde el celular: con la app de Claude, que contesta desde este computador. */
function mando() {
  ventana(
    t.mando_titulo,
    h('p', { class: 'ayudita' }, t.mando_ayuda),
    h(
      'div',
      { class: 'mando' },
      dibujo(d.camara.app),
      h(
        'ol',
        {},
        t.mando_pasos.map((x) => h('li', {}, x)),
      ),
    ),
    h(
      'div',
      { class: 'botones' },
      boton(
        t.mando_abrir,
        conError(async () => {
          const { abrio } = await pedir('/api/celular', {});
          cerrar();
          avisar(abrio ? t.mando_listo : t.mando_no, { fijo: true });
        }),
        'principal',
      ),
      boton(t.cerrar, cerrar),
    ),
    h('p', { class: 'chico' }, t.mando_pie),
  );
}

/** Dónde queda lo que escribe, quién lo lee y cómo se borra. */
const borrarHablado = () =>
  ventana(
    t.borrar_hablado,
    h('p', {}, t.borrar_seguro),
    h(
      'div',
      { class: 'botones' },
      boton(
        t.borrar_si,
        conError(async () => {
          recibir(await pedir('/api/borrar-hablado', {}));
          cerrar();
          avisar(t.borrado, { dura: 12000 });
        }),
        'principal',
      ),
      boton(t.borrar_no, quienLee),
    ),
  );
function quienLee() {
  ventana(
    t.quien_lee,
    h(
      'dl',
      { class: 'lee' },
      t.lee.flatMap(([que, dice, borra]) => [
        h('dt', {}, que),
        h('dd', {}, dice, borra && !d.primera && h('span', { class: 'borra' }, boton(t.borrar_hablado, borrarHablado))),
      ]),
    ),
    h(
      'div',
      { class: 'botones' },
      boton(t.cerrar, cerrar, 'principal'),
      h(
        'a',
        {
          class: 'enlace',
          href: 'https://claude.ai/settings/data-privacy-controls',
          target: '_blank',
          rel: 'noopener noreferrer',
        },
        t.lee_ajuste,
      ),
    ),
  );
}

const llevo = []; // los archivos que van con lo que está escribiendo
function pintarLlevo() {
  $('llevan').hidden = !llevo.length;
  $('llevan').replaceChildren(
    ...llevo.map((x) =>
      h(
        'li',
        {},
        i('clip'),
        h('span', {}, x),
        h(
          'button',
          {
            type: 'button',
            class: 'solo',
            'aria-label': llenar(t.quitar, { x }),
            onclick: () => {
              llevo.splice(llevo.indexOf(x), 1);
              callar();
              pintarLlevo();
              pintarListas();
              $('necesito').focus();
            },
          },
          i('cerrar'),
        ),
      ),
    ),
  );
  $('necesito').placeholder = llevo.length ? t.adjunto_ej : conversando() ? t.contestar : t.pregunta_ej;
}
async function dejar(archivos) {
  for (const f of archivos) {
    if (f.size > 50 * 1024 * 1024) {
      avisar(llenar(t.muy_grande, { x: f.name }), { error: true });
      continue;
    }
    try {
      const n = await pedir('/api/soltar', null, f);
      if (!llevo.includes(n.queda)) llevo.push(n.queda);
      recibir(n);
      avisar(llenar(t.quedo, { x: n.queda }));
    } catch (e) {
      fallar(e);
    }
  }
  pintarLlevo();
  if (llevo.length && !$('pedir').hidden) $('necesito').focus();
}
let encima = 0;
const traeArchivos = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
addEventListener('dragenter', (e) => {
  if (traeArchivos(e) && ++encima === 1) $('soltar').hidden = false;
});
addEventListener('dragleave', (e) => {
  if (traeArchivos(e) && --encima <= 0) {
    encima = 0;
    $('soltar').hidden = true;
  }
});
addEventListener('dragover', (e) => {
  if (traeArchivos(e)) e.preventDefault();
});
addEventListener('drop', (e) => {
  if (!traeArchivos(e)) return;
  e.preventDefault();
  encima = 0;
  $('soltar').hidden = true;
  dejar([...e.dataTransfer.files]);
});

// ---------- Pintar ----------

/** Lo que se puede tocar en lo que se repinta, y cómo se llama cada cosa. */
const tocables = () => [
  ...document.querySelectorAll(
    '#calma button, #listos button, #estudio button, #sigue button, #lado button, #vistazo button, #logros button, #logros input, #columnas button, #columnas input',
  ),
];
const seLlama = (x) => x.dataset.campo ?? x.getAttribute('aria-label') ?? x.textContent;
let iba = null; // dónde va: { llama, puesto }. Con el mouse no: después de un clic, la barra espaciadora baja la página y no vuelve a oprimir
addEventListener(
  'pointerdown',
  () => {
    iba = null;
  },
  true,
);
addEventListener('focusin', (e) => {
  if (e.target.closest('#aviso, #ventana')) return;
  const puesto = e.target.matches(':focus-visible') ? tocables().indexOf(e.target) : -1;
  iba = puesto === -1 ? null : { llama: seLlama(e.target), puesto };
});
/** El foco vuelve a lo mismo o, si ya no está, a lo que quedó en su lugar: quien usa el teclado no empieza otra vez desde arriba. */
function volver() {
  if (!iba || document.activeElement !== document.body) return;
  const hay = tocables();
  (hay.find((x) => seLlama(x) === iba.llama) ?? hay[Math.min(iba.puesto, hay.length - 1)])?.focus({
    preventScroll: true,
  });
}
let repintando = false;
/** Repinta sin que se pierda lo que está escribiendo, en cualquier campo, ni dónde iba. */
function sinPerder(pintar) {
  if (repintando) {
    pintar();
    return;
  }
  repintando = true;
  const campos = () => tocables().filter((x) => x.dataset.campo);
  const escrito = new Map(campos().map((x) => [x.dataset.campo, [x.value, x.selectionStart, x.selectionEnd]]));
  try {
    pintar();
  } finally {
    repintando = false;
  }
  for (const x of campos()) {
    const [dice, de, a] = escrito.get(x.dataset.campo) ?? [];
    if (dice !== undefined && dice !== x.value) x.value = dice;
    if (dice) x.setSelectionRange(de, a);
  }
  volver();
}

let oficio = 0;
/** El primer día no hay nada que mostrar: se ve cómo va a quedar, con cosas de lo suyo. */
const vistazo = () => [
  h(
    'div',
    { class: 'cual si-es' },
    h('h3', {}, t.vistazo),
    t.oficios.map(([dice], k) =>
      h(
        'button',
        {
          type: 'button',
          'aria-pressed': k === oficio,
          onclick: () => {
            oficio = k;
            pintarListas();
          },
        },
        dice,
      ),
    ),
  ),
  h(
    'div',
    { class: 'muestras' },
    t.vistazo_cosas.map(([titulo, dice], j) =>
      h(
        'div',
        { class: 'muestra' },
        h('h4', {}, titulo),
        h('p', {}, dice),
        h(
          'ul',
          { 'aria-hidden': 'true' },
          t.oficios[oficio][1][j].map(([de, x, al]) =>
            h(
              'li',
              {},
              de === ''
                ? h('i', { class: 'bola' })
                : de !== 'b' && h('span', { class: `tipo ${de}` }, conMayuscula(de)),
              h('span', {}, x),
              al && h('small', { class: 'al' }, al),
            ),
          ),
        ),
      ),
    ),
  ),
];
const pintarListas = (previas = []) =>
  sinPerder(() => {
    porPintar = false;
    pintarArriba();
    pintarListos();
    pintarEstudio();
    pintarLado();
    pintarLogros(previas);
    $('columnas').hidden = d.nuevo;
    $('vistazo').hidden = !d.nuevo || conversando();
    if (d.nuevo) {
      $('vistazo').replaceChildren(...vistazo());
      return;
    }
    $('haciendo').replaceChildren(...[aMedias(), agenda(), cuadra(), decide(), semana(), loDeHoy()].filter(Boolean));
    $('a-la-mano').replaceChildren(
      ...[bandeja(), escritos(), mensajes(), entregas(), programado(), ofrecerCopia()].filter(Boolean),
    );
  });
const escribiendo = () => {
  const e = document.activeElement;
  return e?.matches('#columnas input, #foco input, #logros input') && e.value.trim() !== '';
};

/** El primer día, antes de contestar nada, se puede pasar todo al otro idioma. */
function otroIdioma() {
  const [dice, a] = t.otro_idioma;
  const b = boton(dice, async () => {
    b.disabled = true;
    try {
      recibir(await pedir('/api/idioma', { a }));
      $('enlaces').firstChild?.focus();
    } catch (e) {
      b.disabled = false;
      fallar(e);
    }
  });
  b.lang = a;
  return b;
}

const suPrivacidad = () =>
  h('button', { type: 'button', class: 'enlace', 'aria-label': t.quien_lee, onclick: quienLee }, t.quien_mas);
/** Debajo del saludo, lo que cambia cada día. Quién lee lo que escribe se dice completo la primera semana, junto a la caja; después queda a un clic. */
function pintarArriba() {
  const completa = [i('candado'), t.calma, ' ', suPrivacidad()];
  const empieza = d.nuevo || d.dias < 8;
  $('calma').replaceChildren(
    ...(d.nuevo
      ? completa
      : [...loDelDia(), !empieza && h('span', { class: 'candado' }, i('candado'), suPrivacidad())].filter(Boolean)),
  );
  $('privado').hidden = d.nuevo || !empieza;
  if (!$('privado').hidden) $('privado').replaceChildren(...completa);
}
/** Deja escrito el comienzo de un pedido, para que ella lo termine. */
function ponerEnCaja(pide) {
  const c = $('necesito');
  c.value = pide;
  crecer();
  c.focus();
  c.setSelectionRange(pide.length, pide.length);
}

function fijos() {
  document.documentElement.lang = d.idioma;
  document.title = `${t.pagina} · Atajo`;
  $('necesito-dice').textContent = t.pregunta;
  cajaComo(conversando());
  $('soltar').firstChild.textContent = t.soltar;
  $('adjuntar').replaceChildren(i('clip'), h('span', {}, t.adjuntar));
  pintarLlevo();
  // Lo que más tiempo le quita, dicho con sus palabras, va de primero y completo
  const ideas = [
    ...(d.quita ? [[conMayuscula(d.quita), llenar(t.quita_pide, { x: d.quita }), 'suya']] : []),
    ...t.ideas.filter((_, k) => !d.quita || k !== 2),
  ];
  $('ideas').replaceChildren(...ideas.map(([dice, pide, clase]) => boton(dice, () => ponerEnCaja(pide), clase)));
  $('enlaces').replaceChildren(
    ...(d.nuevo
      ? [otroIdioma()]
      : [
          h('button', { type: 'button', class: 'lleva-dia', onclick: llevarDia }, i('celular'), t.dia_boton),
          boton(t.memoria, () => abrir({ que: 'memoria' }, t.memoria.toLowerCase())),
          h('button', { type: 'button', class: 'con-lupa', onclick: () => buscador() }, i('lupa'), t.carpetas),
        ]),
  );
  $('callar').replaceChildren(i('cerrar'));
  $('callar').title = t.dejar_asi;
  $('callar').setAttribute('aria-label', t.dejar_asi);
}

async function copia(que, dice) {
  avisar(que === 'manual' ? '…' : t.copia_haciendo, { fijo: true });
  try {
    recibir(await pedir('/api/copia', { que }));
    if (que === 'hacer' && d.copia.claves)
      avisar(`${dice} ${llenar(t.copia_claves, { x: d.copia.claves })}`, { fijo: true });
    else avisar(dice);
  } catch (e) {
    fallar(e);
    pie();
  }
}
/** Abajo: la copia de seguridad (si no se le está ofreciendo arriba) y qué abre el ícono; el primer día, traer la de otro computador. */
function pie() {
  const cual = h(
    'select',
    { onchange: () => pedir('/api/ajustes', { abrir: cual.value }).then(recibir, fallar) },
    [
      ['tablero', t.al_abrir_tablero],
      ['conversacion', t.al_abrir_conversacion],
    ].map(([v, dice]) => h('option', { value: v, selected: d.alAbrir === v }, dice)),
  );
  const sola = h('input', {
    type: 'checkbox',
    checked: d.copia.sola,
    onchange: () => copia(sola.checked ? 'semanal' : 'manual', sola.checked ? t.copia_si : t.copia_no),
  });
  $('pie').replaceChildren(
    ...(d.nuevo
      ? [
          h(
            'p',
            {},
            t.nuevo_traer_ayuda,
            ' ',
            boton(t.nuevo_traer, () => hablar(t.nuevo_traer_pide), 'enlace'),
          ),
        ]
      : [
          !d.copia.ofrecer &&
            h(
              'div',
              { class: 'copia' },
              h('span', {}, t.copia, ' ', h('b', {}, d.copia.cuando ? cuando(d.copia.cuando) : t.copia_nunca)),
              boton(t.copia_hacer, () => copia('hacer', t.copia_lista)),
              h('label', {}, sola, t.copia_sola),
            ),
          d.alAbrir === 'conversacion' && h('label', {}, t.al_abrir, cual),
          boton(t.red, () => abrir({ que: 'red' }, t.red.toLowerCase()), 'enlace'),
        ]
    ).filter(Boolean),
  );
}

let prendidas = -1;
/** El primer día el camino se prende con cada respuesta: si va en la «3 de 4», ya contestó dos. */
function prender() {
  const va = Number(/(?<!\d)([1-4]) (?:de|of) 4(?!\d)/.exec(JSON.stringify(d.charla?.bloques ?? ''))?.[1] ?? 0);
  const son = va ? va - 1 + (d.charla.deAntes ? 1 : 0) : Math.max(0, prendidas);
  if (son === prendidas) return;
  prendidas = son;
  pintarLado();
}

/** Llega lo de ahora: se pinta solo si cambió algo. */
function recibir(n) {
  const antes = d;
  d = n;
  fechasEn(d.idioma === 'en');
  t = n.textos;
  if (!antes || antes.textos.habla !== t.habla || antes.quita !== n.quita) fijos();
  const abajo = (x) => JSON.stringify([x.copia, x.alAbrir, x.textos.habla]);
  if (!antes || abajo(antes) !== abajo(n)) pie();
  $('saludo').textContent = `${n.saludo}${n.nombre ? `, ${n.nombre}` : ''}`;
  $('fecha').textContent = n.fecha;
  if (antes?.nuevo && !n.nuevo && n.charla) armada = n.charla.pregunta;
  if (!antes && !n.nuevo && n.charla?.estado === 'lista' && Date.now() - n.charla.cuando > 180000)
    guardada = n.charla.cuando;
  pintarCharla();
  if (n.nuevo) prender();
  $('pie').hidden = $('enlaces').hidden = n.nuevo && conversando();
  filaNueva();
  yaLeSalio();
  if (antes?.version === n.version && antes.textos.habla === t.habla) return;
  // Lo que acaba de entrar a una lista se nota un momento: se ve dónde quedó
  const ids = (x) => [...x.cola, ...x.suyas, ...x.agenda].map((c) => c.id);
  if (antes && !antes.nuevo) {
    const de = new Set(ids(antes));
    nuevas = new Set(ids(n).filter((x) => !de.has(x)));
  }
  const conSuDia = (c) => `${c?.id}:${c?.dia?.faltan}`; // "mañana" pasa a ser "hoy" con la página abierta
  const que = (x) => [loQueSigue(x), ...[...x.cola, ...x.suyas].filter((c) => c.dia?.faltan <= 1)].map(conSuDia).join();
  $('espera')?.remove();
  $('todo').hidden = false;
  if (escribiendo()) {
    porPintar = true;
    return;
  }
  if (
    !antes ||
    que(antes) !== que(n) ||
    antes.textos.habla !== t.habla ||
    !$('sigue').firstChild ||
    $('sigue').querySelector('.sale, .cambio')
  )
    sinPerder(() => {
      $('sigue').replaceChildren(foco());
      pintarListas(antes?.metas);
    });
  else pintarListas(antes?.metas);
}

let turno = 0;
async function mirar() {
  clearTimeout(turno);
  try {
    const n = await pedir('/api/tablero');
    const empezaba = d?.nuevo; // al terminar las cuatro preguntas se llena toda la página: eso ya lo cuenta la respuesta
    const nuevo =
      d &&
      n.version !== d.version &&
      n.hoy[0] &&
      (n.hoy[0].texto !== d.hoy[0]?.texto || n.hoy[0].hora !== d.hoy[0]?.hora)
        ? n.hoy[0].texto
        : '';
    recibir(n);
    if (dormida) {
      dormida = false;
      callar();
    }
    if (!nuevo) {
      /* nada que contar */
    } else if (d.charla?.viva) {
      if (!empezaba) {
        anoto = { de: d.charla.pregunta, x: nuevo };
        pintarCharla();
      }
    } else avisar(llenar(t.anoto, { x: nuevo }));
  } catch (e) {
    $('espera')?.remove();
    if (!dormida) fallar(e);
    if (e.codigo === 403) return;
  }
  const espera = esperada || ['pensando', 'permiso'].includes(d?.charla?.estado);
  turno = setTimeout(mirar, espera ? 1000 : document.hidden ? 45000 : 3000);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    if (t) document.title = `${t.pagina} · Atajo`;
    mirar();
  }
});

function crecer() {
  const c = $('necesito');
  c.style.height = 'auto';
  c.style.height = `${Math.min(190, c.scrollHeight)}px`;
}
$('necesito').addEventListener('input', crecer);
$('necesito').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $('pedir').requestSubmit();
  }
});
$('pedir').addEventListener('submit', async (e) => {
  e.preventDefault();
  const c = $('necesito');
  const dicho = c.value.trim();
  if (!dicho && !llevo.length) {
    c.focus();
    return;
  }
  const archivos = llevo.map((x) => `«${x}»`).join(', ');
  if (
    !(await hablar(
      !llevo.length
        ? dicho
        : dicho
          ? `${dicho}\n\n${llenar(t.adjunto_dice, { x: archivos })}`
          : llenar(t.leer_pide, { x: llevo.join('», «') }),
      { caja: true },
    ))
  )
    return;
  c.value = '';
  llevo.length = 0;
  crecer();
  pintarLlevo();
});
$('adjuntar').addEventListener('click', () => $('archivos').click());
$('archivos').addEventListener('change', (e) => {
  dejar([...e.target.files]);
  e.target.value = '';
});
$('ventana').addEventListener('close', () => setTimeout(volver)); // después de que el navegador intente lo suyo
// Un clic afuera lo cierra, si empezó afuera (y no al seleccionar un texto) y no se pierde nada de lo que escribió
let empezo = null;
addEventListener(
  'pointerdown',
  (e) => {
    empezo = e.target;
  },
  true,
);
$('ventana').addEventListener('click', (e) => {
  if (e.target === $('ventana') && empezo === $('ventana') && loEscrito() === alAbrirse) cerrar();
});

mirar();
