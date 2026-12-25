// Practicar. La sirve scripts/tablero.mjs; no corre sola. Lo que anota va a su archivo en este computador: aquí no se llama a Claude.
// Todo entra a la página como texto (textContent), nunca como HTML: lo que diga una pregunta no se ejecuta.
import { unaVez } from '/una-vez.js';

const $ = (id) => document.getElementById(id);
const llenar = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k]);
const llave = /^#[\w-]{20,}$/.test(location.hash) ? location.hash.slice(1) : sessionStorage.getItem('llave') || '';
sessionStorage.setItem('llave', llave);
const materia = new URLSearchParams(location.search).get('m') ?? '';
if (location.hash.length > 20) history.replaceState(null, '', location.pathname + location.search);

let d = null; // lo que mandó el programa
let t = null; // cómo se dice
let cola = []; // lo que falta, en orden; la primera es la que se ve
let atras = []; // las que ya marcó, para volver
let vista = 'pregunta'; // pregunta, respuesta, arreglo o fin
let deMas = false; // practica otras: no cambia ninguna fecha
const suyas = new Map(); // cómo le fue con las de más
let cambio = 0; // cuándo cambió lo que se toca: un doble clic no puede caer en el botón que llegó a ese mismo sitio
let marcando = false;
let traida = 0;
const conCalma = (hacer) => (e) => {
  if (!e.detail || performance.now() - cambio > 450) hacer();
};

function h(tag, atributos = {}, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos)) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...hijos.flat().filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
  return el;
}
function i(nombre) {
  const [svg, use] = ['svg', 'use'].map((x) => document.createElementNS('http://www.w3.org/2000/svg', x));
  svg.setAttribute('class', 'i');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `#i-${nombre}`);
  svg.append(use);
  return svg;
}
const boton = (dice, onclick, clase) => h('button', { type: 'button', class: clase, onclick }, dice);
const conMayuscula = (x) => `${x[0]?.toUpperCase() ?? ''}${x.slice(1)}`;

async function pedir(que) {
  let r;
  try {
    r = await fetch('/api/practicar', {
      method: 'POST',
      headers: { 'X-Atajo-Llave': llave, 'Content-Type': 'application/json' },
      body: JSON.stringify({ materia: d?.id ?? materia, ...que }),
    });
  } catch {
    throw new Error(t?.dormida ?? 'Atajo');
  }
  const leido = await r.json().catch(() => ({ error: String(r.status) }));
  if (r.ok) return leido;
  throw Object.assign(
    new Error(
      r.status === 403
        ? (t?.dormida ?? leido.error)
        : leido.error === 'cambio'
          ? t.cambio
          : t
            ? llenar(t.error, { x: leido.error })
            : leido.error,
    ),
    { cambio: r.status === 409 },
  );
}

// ---------- Avisos ----------

let reloj = 0;
const callar = () => {
  clearTimeout(reloj);
  $('aviso').hidden = true;
};
function avisar(dice, { alDeshacer = null, fijo = false } = {}) {
  callar();
  const [p, b] = $('aviso').children;
  p.textContent = dice;
  b.hidden = !alDeshacer;
  if (alDeshacer) {
    b.textContent = t.deshacer;
    b.onclick = () => {
      callar();
      alDeshacer();
    };
  }
  $('aviso').hidden = false;
  if (!fijo) reloj = setTimeout(callar, alDeshacer ? 12000 : 6000);
}
const intentar = async (hacer) => {
  try {
    await hacer();
  } catch (e) {
    if (e.cambio) await traer().catch(() => {});
    avisar(e.message, { fijo: !e.cambio });
  }
};
const conError = (hacer) => unaVez(() => intentar(hacer));

// ---------- Lo que se ve ----------

function arriba() {
  $('materia').textContent = d.nombre;
  $('cuando').textContent = d.cuando;
  const [van, son] = [atras.length, atras.length + cola.length];
  $('avance').firstElementChild.style.setProperty('--va', son ? van / son : 1);
  $('quedan').textContent = vista === 'fin' ? '' : llenar(t.quedan[cola.length > 1 ? 1 : 0], { n: cola.length });
  $('anterior').hidden = vista === 'arreglo' || !atras.length;
}
/** Lo de abajo, siempre en el mismo sitio. */
function manos(...botones) {
  cambio = performance.now();
  $('manos').hidden = !botones.length;
  $('manos').replaceChildren(h('div', { class: botones.length > 2 && 'tres' }, botones));
}
const tamano = (x) => (x.length > 230 || x.includes('\n') ? 'muy-larga' : x.length > 95 ? 'larga' : '');

function pintar({ entra = false } = {}) {
  callar();
  const p = cola[0];
  if (!p) {
    fin();
    return;
  }
  if (vista === 'fin') vista = 'pregunta';
  arriba();
  const titulo = h(
    'h1',
    { tabindex: -1, class: [tamano(p.pregunta), entra && 'llega'].filter(Boolean).join(' ') },
    p.pregunta,
  );
  $('hoja').className = '';
  $('hoja').replaceChildren(titulo);
  if (vista === 'pregunta') {
    manos(
      h(
        'button',
        { type: 'button', class: 'principal', 'aria-keyshortcuts': 'Space', onclick: conCalma(destapar) },
        t.ver,
        h('kbd', { 'aria-hidden': 'true' }, t.espacio),
      ),
    );
    scrollTo(0, 0);
    titulo.focus({ preventScroll: true });
  } else responder(false);
}

function responder(sale = true) {
  const p = cola[0];
  const cita =
    p.cita && h('blockquote', { class: 'renglon' }, h('p', {}, p.cita[0], h('mark', {}, p.cita[1]), p.cita[2]));
  const de = [p.archivo, p.sitio].filter(Boolean).join(', ');
  const bloque = h(
    'section',
    { class: `respuesta${sale ? ' sale' : ''}${cita ? '' : ' sin-cita'}`, tabindex: -1, 'aria-label': t.respuesta },
    h('p', { class: 'dice' }, p.respuesta),
    cita,
    h(
      'div',
      { class: 'pie' },
      de &&
        (p.hay
          ? h(
              'button',
              { type: 'button', class: 'enlace', title: llenar(t.abrir, { x: p.archivo }), onclick: () => abrir(p) },
              de,
            )
          : h('span', {}, de)),
      h('button', { type: 'button', class: 'enlace menor', onclick: arreglar }, t.mal),
    ),
  );
  $('hoja').append(bloque);
  manos(
    ...['no', 'medias', 'si'].map((como, k) =>
      h(
        'button',
        { type: 'button', 'data-como': como, 'aria-keyshortcuts': k + 1, onclick: conCalma(() => marcar(como)) },
        i(como),
        t[como],
        h('kbd', { 'aria-hidden': 'true' }, String(k + 1)),
      ),
    ),
  );
  bloque.focus({ preventScroll: true });
}
function destapar() {
  if (vista !== 'pregunta' || !cola.length) return;
  vista = 'respuesta';
  responder();
}

/** Con el teclado se va rápido: aquí solo se espera a que la anterior quede guardada. */
async function marcar(como) {
  if (vista !== 'respuesta' || marcando) return;
  marcando = true;
  await intentar(() => anotar(como));
  marcando = false;
}
async function anotar(como) {
  const p = cola[0];
  $('manos').querySelector(`[data-como="${como}"]`)?.classList.add('tocado');
  let otraVez = false;
  if (deMas) {
    if (!suyas.has(p.n)) suyas.set(p.n, como);
  } else ({ otraVez } = await pedir({ accion: 'marca', n: p.n, como }));
  cola.shift();
  if (otraVez) cola.push(p);
  atras.push({ p, otraVez });
  vista = 'pregunta';
  if (!cola.length && !deMas) await traer({ alFin: true });
  else pintar({ entra: true });
}

/** Volver a la que acaba de marcar: queda como estaba, por si se le fue el dedo. */
const anterior = () =>
  conError(async () => {
    const x = atras.at(-1);
    if (!x || vista === 'arreglo') return;
    if (deMas) suyas.delete(x.p.n);
    else await pedir({ accion: 'deshacer' });
    atras.pop();
    if (x.otraVez) cola.splice(cola.lastIndexOf(x.p), 1);
    cola.unshift(x.p);
    vista = 'respuesta';
    pintar();
  });

const abrir = (p) =>
  conError(async () => {
    avisar(llenar(t.abriendo, { x: p.archivo }));
    const r = await pedir({ accion: 'abrir', n: p.n });
    if (r.no_esta || r.corre) avisar(r.corre ? t.corre : t.no_esta);
  });

// ---------- «Esta pregunta está mal» ----------

function arreglar() {
  const p = cola[0];
  vista = 'arreglo';
  const [q, r] = [h('textarea', { rows: 2, value: p.pregunta }), h('textarea', { rows: 4, value: p.respuesta })];
  const dejar = () => {
    vista = 'respuesta';
    pintar();
  };
  const guardar = () =>
    conError(async () => {
      const { queda } = await pedir({ accion: 'corregir', n: p.n, pregunta: q.value, respuesta: r.value });
      Object.assign(p, queda);
      dejar();
      avisar(t.corregida, {
        alDeshacer: () =>
          conError(async () => {
            Object.assign(p, (await pedir({ accion: 'deshacer' })).queda);
            pintar();
          }),
      });
    });
  const quitar = () =>
    conError(async () => {
      await pedir({ accion: 'quitar', n: p.n });
      const estaba = [...cola];
      cola = cola.filter((x) => x !== p);
      const volvio = atras.filter((x) => x.p === p);
      atras = atras.filter((x) => x.p !== p);
      vista = 'pregunta';
      if (!cola.length && !deMas) await traer({ alFin: true });
      else pintar({ entra: true });
      avisar(t.quitada, {
        alDeshacer: () =>
          conError(async () => {
            await pedir({ accion: 'deshacer' });
            cola = estaba;
            atras.push(...volvio);
            vista = 'respuesta';
            pintar();
          }),
      });
    });
  callar();
  arriba();
  $('hoja').replaceChildren(
    h(
      'form',
      {
        class: 'arreglo',
        onsubmit: (e) => {
          e.preventDefault();
          guardar();
        },
        onkeydown: (e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            dejar();
          }
        },
      },
      h('label', {}, t.pregunta, q),
      h('label', {}, t.respuesta, r),
      h(
        'div',
        { class: 'botones' },
        h('button', { type: 'submit', class: 'principal' }, t.guardar),
        boton(t.quitar, quitar),
        boton(t.dejar, dejar),
      ),
    ),
  );
  manos();
  q.focus();
}

// ---------- Al terminar ----------

const salir = () => {
  location.href = '/';
};
const practicarMas = () =>
  conError(async () => {
    deMas = true;
    suyas.clear();
    atras = [];
    await traer();
  });

function fin() {
  vista = 'fin';
  arriba();
  const hechas = deMas ? [...suyas.values()] : d.hoy.como;
  const supo = hechas.filter((x) => x === 'si').length;
  const paso = d.faltan !== null && d.faltan < 0;
  const ultimo = d.faltan === 1; // mañana es el examen: nada «vuelve»
  const [titulo, ayuda] = !d.son
    ? [t.vacia, t.vacia_ayuda]
    : hechas.length
      ? [t.listo, '']
      : paso
        ? [llenar(t.paso, { x: d.llama }), t.paso_ayuda]
        : d.faltan === 0
          ? [llenar(t.hoy_es, { x: d.llama }), t.hoy_ayuda]
          : [t.completo, ''];
  const manana = deMas || ultimo ? [] : d.hoy.manana;
  const nota = [
    ayuda,
    deMas && hechas.length ? t.de_mas_fin : '',
    ultimo && hechas.length
      ? llenar(t.examen_manana, { x: conMayuscula(d.cuando) })
      : !deMas && d.sigue && !(manana.length && /^(?:mañana|tomorrow)$/.test(d.sigue))
        ? llenar(t.sigue, { x: d.sigue })
        : '',
    !deMas && d.sinVer ? llenar(t.sin_ver, { n: d.sinVer }) : '',
  ].filter(Boolean);
  $('hoja').className = 'fin llega';
  $('hoja').replaceChildren(
    h('h1', { tabindex: -1 }, titulo),
    hechas.length &&
      h(
        'p',
        { class: 'cuenta' },
        supo === hechas.length
          ? llenar(t.todas[supo > 1 ? 1 : 0], { n: supo })
          : llenar(t.supiste, { si: supo, n: hechas.length }),
      ),
    hechas.length &&
      h(
        'ul',
        { class: 'bolas', 'aria-hidden': 'true' },
        hechas.map((como) => h('li', {}, i(como))),
      ),
    ...(manana.length
      ? [
          h(
            'section',
            { class: 'vuelven' },
            h('h2', {}, t.manana[manana.length > 1 ? 1 : 0]),
            h(
              'ul',
              {},
              manana.slice(0, 4).map((x) => h('li', {}, x)),
              manana.length > 4 && h('li', { class: 'mas' }, llenar(t.mas, { n: manana.length - 4 })),
            ),
          ),
        ]
      : []),
    ...nota.map((x) => h('p', { class: 'nota' }, x)),
  );
  manos(
    ...[
      boton(t.salir, salir, 'principal'),
      d.son > 0 && !paso && boton(d.faltan === 0 ? t.flojas : t.de_mas, practicarMas),
    ].filter(Boolean),
  );
  scrollTo(0, 0);
  $('hoja').querySelector('h1').focus({ preventScroll: true });
}

/** Lo de ahora. `alFin`: ya contestó todo; solo se trae la cuenta. */
async function traer({ alFin = false } = {}) {
  d = await pedir({ accion: 'ver', como: deMas ? 'mas' : 'hoy' });
  t = d.textos;
  traida = Date.now();
  document.documentElement.lang = d.idioma;
  document.title = `${d.nombre} · Atajo`;
  $('salir').replaceChildren(i('cerrar'));
  $('salir').title = t.salir;
  $('salir').setAttribute('aria-label', t.salir);
  $('anterior').replaceChildren(i('atras'), t.anterior);
  $('anterior').title = t.anterior;
  $('hoja').hidden = false;
  cola = d.cola;
  if (!alFin) atras = [];
  vista = 'pregunta';
  pintar({ entra: true });
}

// Una pestaña que quedó abierta desde ayer trae lo de hoy al volver a ella
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && t && ['fin', 'pregunta'].includes(vista) && Date.now() - traida > 30 * 60_000) {
    deMas = false;
    conError(() => traer());
  }
});
$('salir').addEventListener('click', salir);
$('anterior').addEventListener('click', anterior);
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || !t || vista === 'arreglo') return;
  const enBoton = e.target.closest?.('button, a, textarea, input');
  if ((e.key === ' ' || e.key === 'Enter') && !enBoton && vista === 'pregunta') {
    e.preventDefault();
    destapar();
  } else if (e.key === ' ' && !enBoton && vista === 'respuesta')
    e.preventDefault(); // la página no brinca
  else if (vista === 'respuesta' && /^[123]$/.test(e.key)) {
    e.preventDefault();
    marcar(['no', 'medias', 'si'][e.key - 1]);
  } else if (e.key === 'ArrowLeft' && !$('anterior').hidden) {
    e.preventDefault();
    anterior();
  } else if (e.key === 'Escape') salir();
});

traer().catch((e) => {
  $('hoja').hidden = false;
  $('hoja').replaceChildren(h('p', { class: 'dice' }, e.message));
});
