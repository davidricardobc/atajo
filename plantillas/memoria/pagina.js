// Página de /memoria. La sirve scripts/memoria.mjs; no corre sola.
// Todo entra al DOM como texto (textContent), nunca como HTML: las notas pueden traer pedazos de páginas web.
import { unaVez } from '/una-vez.js';

const $ = (id) => document.getElementById(id);
let datos = null;
const abiertas = new Map(); // las que está corrigiendo, con lo que va escribiendo: buscar o abrir otra no se lo lleva

// La llave viene en la dirección que abre Atajo, después del #. Se guarda mientras la pestaña siga abierta, para poder recargar.
const llave = /^#[\w-]{20,}$/.test(location.hash) ? location.hash.slice(1) : sessionStorage.getItem('llave') || '';
sessionStorage.setItem('llave', llave);
if (location.hash.length > 20) history.replaceState(null, '', location.pathname);

function h(tag, atributos = {}, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos)) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, String(v));
  }
  el.append(...hijos.filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
const llenar = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k]);
const cortar = (t, n) => (t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, '')}…`);
/** 2026-11-12 -> "12 de noviembre" (con el año, si no es este). */
function enPalabras(fecha) {
  const [a, m, d] = fecha.split('-').map(Number);
  if (!d) return fecha;
  const conAnio = a === new Date().getFullYear() ? {} : { year: 'numeric' };
  return new Intl.DateTimeFormat(datos.idioma, { day: 'numeric', month: 'long', ...conAnio }).format(
    new Date(a, m - 1, d),
  );
}
const plano = (t) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

let reloj = null;
function avisar(texto, { error = false, deshacer = false } = {}) {
  clearTimeout(reloj);
  $('aviso-texto').textContent = texto;
  $('aviso').className = `aviso${error ? ' error' : ''}`;
  $('deshacer').hidden = !deshacer;
  $('aviso').hidden = false;
  if (!deshacer)
    reloj = setTimeout(() => {
      $('aviso').hidden = true;
    }, 6000);
}

async function pedir(cuerpo) {
  let r;
  try {
    r = await fetch('/api/memoria', {
      headers: { 'X-Atajo-Llave': llave, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
      ...(cuerpo ? { method: 'POST', body: JSON.stringify(cuerpo) } : {}),
    });
  } catch {
    throw new Error(datos ? datos.textos.sin_conexion : 'sin conexión');
  }
  const leido = await r.json().catch(() => ({ error: String(r.status) }));
  if (!r.ok) throw Object.assign(new Error(leido.error || String(r.status)), { codigo: r.status });
  return leido;
}

const hacer = (accion, id, extra = {}) =>
  unaVez(async () => {
    const orden = [...document.querySelectorAll('.cosa')].map((e) => e.dataset.id);
    try {
      datos = await pedir({ accion, id, ...extra });
      abiertas.delete(id);
      pintar();
      const deArchivo = ['mostrar', 'no-leer', 'si-leer'].includes(accion); // eso se devuelve con su botón
      avisar(
        [
          datos.textos.hecho[accion],
          datos.queda?.length && llenar(datos.textos.queda, { donde: datos.queda.join(', ') }),
        ]
          .filter(Boolean)
          .join(' '),
        { deshacer: datos.deshacer > 0 && !deArchivo },
      );
      // El foco pasa a la cosa que quedó en ese lugar, no al principio de la página.
      const quedan = [...document.querySelectorAll('.cosa')];
      const sigue = quedan[Math.min(Math.max(0, orden.indexOf(id)), quedan.length - 1)];
      (sigue?.querySelector('button') || $('grupos')).focus({ preventScroll: true });
    } catch (e) {
      const cambio = e.codigo === 409 && accion !== 'deshacer';
      try {
        datos = await pedir();
        if (!abiertas.size) pintar();
      } catch {
        /* se avisa igual */
      }
      avisar(cambio ? datos.textos.cambio : llenar(datos.textos.error, { porque: e.message }), {
        error: true,
        deshacer: datos.deshacer > 0,
      });
    }
  });

function formulario(c) {
  const T = datos.textos;
  const va = abiertas.get(c.id);
  const texto = h('textarea', {
    id: `t-${c.id}`,
    rows: 3,
    value: va.texto,
    oninput: (e) => {
      va.texto = e.target.value;
    },
  });
  const detalle = c.detalle
    ? h('textarea', {
        id: `d-${c.id}`,
        rows: 9,
        value: va.detalle,
        oninput: (e) => {
          va.detalle = e.target.value;
        },
      })
    : null;
  const guardar = () => hacer('corregir', c.id, { texto: texto.value, ...(detalle ? { detalle: detalle.value } : {}) });
  const cancelar = () => {
    abiertas.delete(c.id);
    pintar();
    document.querySelector(`[data-id="${c.id}"] button`)?.focus();
  };
  return h(
    'div',
    {
      onkeydown: (e) => {
        if (e.key === 'Escape') cancelar();
        else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) guardar();
      },
    },
    h('label', { for: texto.id }, T.texto),
    texto,
    detalle && h('label', { for: detalle.id }, T.detalle),
    detalle,
    c.archivo && h('p', { class: 'donde' }, llenar(T.esta_en, { donde: c.archivo })),
    h(
      'div',
      { class: 'botones' },
      h('button', { type: 'button', class: 'principal', onclick: guardar }, T.guardar),
      h('button', { type: 'button', onclick: cancelar }, T.cancelar),
    ),
  );
}

// La 0.5 escribía la fecha dentro del texto: «Liliana Prado (2026-12-21)». Ya se dice debajo, y si es otra, va en palabras
const sinSuFecha = (c) =>
  c.texto.replace(/\s*\((\d{4}-\d{2}-\d{2})\)(\.?)$/, (x, dia, punto) =>
    dia === c.fecha ? punto : ` (${enPalabras(dia)})${punto}`,
  );

function tarjeta(c) {
  const T = datos.textos;
  if (abiertas.has(c.id))
    return h('li', { class: 'cosa abierta', 'data-id': c.id }, c.titulo && h('h3', {}, c.titulo), formulario(c));
  const ir = (e) => {
    e.preventDefault();
    const otra = document.querySelector(`[data-id="${c.parecida.id}"]`);
    if (!otra) return;
    otra.scrollIntoView({ block: 'center' });
    otra.classList.add('senalada');
    setTimeout(() => otra.classList.remove('senalada'), 2500);
  };
  return h(
    'li',
    { class: 'cosa', 'data-id': c.id },
    h(
      'div',
      {},
      c.titulo && h('h3', {}, c.titulo),
      h('p', {}, sinSuFecha(c)),
      c.detalle &&
        plano(c.detalle) !== plano(c.texto) &&
        h('details', {}, h('summary', {}, c.ver || T.ver), h('p', {}, c.detalle)),
      c.parecida &&
        h(
          'p',
          { class: 'parecida' },
          `${T.parecida} `,
          h('a', { href: '#', onclick: ir }, cortar(c.parecida.texto, 90)),
        ),
      h(
        'div',
        { class: 'pie-cosa' },
        c.veces > 1 && h('span', { class: 'repetida' }, llenar(T.veces, { n: c.veces })),
        c.fallos > 0 && h('span', { class: 'repetida' }, llenar(T.fallos, { n: c.fallos })),
        c.fecha && h('span', { title: c.archivo }, llenar(T.desde, { fecha: enPalabras(c.fecha) })),
      ),
    ),
    h(
      'div',
      { class: 'botones' },
      ...c.puede.map((a) =>
        h(
          'button',
          {
            type: 'button',
            class: a,
            'aria-label': `${T.acciones[a]}: ${cortar(c.titulo || c.texto, 80)}`,
            onclick:
              a === 'corregir'
                ? () => {
                    abiertas.set(c.id, { texto: c.texto, detalle: c.detalle });
                    pintar();
                    document.getElementById(`t-${c.id}`).focus();
                  }
                : () => hacer(a, c.id),
          },
          T.acciones[a],
        ),
      ),
    ),
  );
}

function pintar() {
  const T = datos.textos;
  document.documentElement.lang = datos.idioma;
  document.title = datos.titulo;
  $('titulo').textContent = datos.titulo;
  $('cuenta').textContent = llenar(T.cuenta, { n: datos.total });
  $('buscar').placeholder = T.buscar;
  $('buscar').setAttribute('aria-label', T.buscar);
  $('deshacer').textContent = T.deshacer;
  const busca = plano($('buscar').value.trim());
  const pasa = (c) => abiertas.has(c.id) || !busca || plano(`${c.titulo} ${c.texto} ${c.detalle}`).includes(busca);
  const grupos = datos.grupos.map((g) => ({ ...g, cosas: g.cosas.filter(pasa) })).filter((g) => g.cosas.length);
  $('indice').replaceChildren(
    ...grupos.map((g) => h('a', { href: `#${g.id}` }, g.titulo, h('span', {}, String(g.cosas.length)))),
  );
  $('grupos').replaceChildren(
    ...(grupos.length
      ? grupos.map((g) =>
          h(
            'section',
            { id: g.id, class: g.id, 'aria-labelledby': `h-${g.id}` },
            h('h2', { id: `h-${g.id}` }, g.titulo),
            h('p', { class: 'ayuda' }, g.ayuda),
            h('ul', {}, ...g.cosas.map(tarjeta)),
          ),
        )
      : [h('p', { class: 'vacio' }, busca ? T.nada : T.vacio)]),
  );
  $('pie').replaceChildren(...[datos.ademas, ...T.pie].filter(Boolean).map((t) => h('p', {}, t)));
}

$('buscar').addEventListener('input', () => {
  if (datos) pintar();
});
$('deshacer').addEventListener('click', () => hacer('deshacer', ''));
try {
  datos = await pedir();
  pintar();
} catch (e) {
  $('titulo').textContent = e.message;
}
