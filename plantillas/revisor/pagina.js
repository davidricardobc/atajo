// Página del revisor de Atajo. La sirve scripts/revisor.mjs; no corre sola.
// Todo texto del lote entra al DOM como texto (textContent) o pasa por /md.js, que escapa antes de dar formato.
import { aHtml, enLinea } from '/md.js';
import { unaVez } from '/una-vez.js';

const ESTADOS = ['aprobado', 'ajustar', 'rehacer'];
const FILTROS = ['pendientes', 'pregunta', 'rehacer', 'ajustar', 'aprobado', 'todas'];
const $ = (id) => document.getElementById(id);

let T = null;
let lote = { titulo: '', grupos: [], problemas: [] };
let piezas = [];
let rev = { nota_general: '', piezas: {} };
let filtro = 'todas';
let visibles = [];
let actual = null;

/** Crea un elemento. Los textos van como texto; "html" solo recibe lo que arma /md.js. */
function h(tag, atributos = {}, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos)) {
    if (v === false || v === null || v === undefined) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const hijo of hijos.flat(Infinity)) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    el.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
  return el;
}

const f = (plantilla, valores = {}) =>
  String(plantilla).replace(/\{(\w+)\}/g, (_, k) => (k in valores ? String(valores[k]) : `{${k}}`));
const estadoDe = (id) => (rev.piezas[id] && rev.piezas[id].estado) || '';
/** La marca de una pieza, para cambiarla: queda entre lo que falta mandar. */
function marcaDe(id) {
  if (!rev.piezas[id]) rev.piezas[id] = { estado: '', nota: '', respuesta: '' };
  porMandar.piezas[id] = rev.piezas[id];
  return rev.piezas[id];
}
const urlArchivo = (p) => `/archivo/${encodeURIComponent(p.id)}`;

// ---------- Guardar: un envío a la vez, y solo lo que cambió aquí. Así, con el lote abierto en dos pestañas, una no borra lo de la otra ----------
let porMandar = { piezas: {} };
const hayAlgo = () => porMandar.nota_general !== undefined || Object.keys(porMandar.piezas).length > 0;
const juntar = (a, b) => ({ ...a, ...b, piezas: { ...a.piezas, ...b.piezas } });
let enVuelo = false;
let otraVez = false;
let reloj = null;

function avisar(texto, clase = '') {
  const el = $('guardado');
  el.textContent = texto;
  el.className = `guardado ${clase}`.trim();
}

function guardar(inmediato) {
  clearTimeout(reloj);
  avisar(T.guardando);
  if (inmediato) enviar();
  else reloj = setTimeout(enviar, 500);
}

async function enviar() {
  clearTimeout(reloj);
  reloj = null;
  if (enVuelo) {
    otraVez = true;
    return;
  }
  enVuelo = true;
  otraVez = false;
  const van = porMandar;
  porMandar = { piezas: {} };
  try {
    const r = await fetch('/api/revision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(van),
    });
    if (!r.ok) throw new Error(String(r.status));
    const marcas = () => piezas.map((p) => estadoDe(p.id)).join();
    const habia = marcas();
    rev = juntar((await r.json()).revision, porMandar);
    if (marcas() !== habia) pintarLista(); // lo que se marcó en otra pestaña
    avisar(
      f(T.guardado, {
        hora: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      }),
    );
    if (todoRevisado()) avisar(T.todo_revisado, 'listo');
  } catch {
    porMandar = juntar(van, porMandar);
    avisar(T.error_guardar, 'error');
  } finally {
    enVuelo = false;
    if (otraVez) enviar();
  }
}

// Si se cierra la pestaña con una nota a medio guardar, se manda igual.
window.addEventListener('pagehide', () => {
  if (!hayAlgo()) return;
  fetch('/api/revision', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(porMandar),
  });
});

// ---------- Lista ----------
function pasa(p) {
  const e = estadoDe(p.id);
  if (filtro === 'pendientes') return !e;
  if (filtro === 'pregunta') return !!p.pregunta;
  if (ESTADOS.includes(filtro)) return e === filtro;
  return true;
}

const todoRevisado = () => piezas.length > 0 && piezas.every((p) => estadoDe(p.id));

function pintarFiltros() {
  $('filtros').replaceChildren(
    ...FILTROS.map((clave) =>
      h('button', {
        type: 'button',
        'aria-pressed': String(clave === filtro),
        text: T.filtros[clave],
        onclick: () => {
          filtro = clave;
          pintarFiltros();
          pintarLista();
          if (visibles.length && !visibles.includes(actual)) abrir(visibles[0]);
        },
      }),
    ),
  );
}

function pintarLista() {
  visibles = piezas.filter(pasa).map((p) => p.id);
  const cont = $('grupos');
  cont.replaceChildren();
  for (const g of lote.grupos) {
    const enFiltro = g.piezas.filter(pasa);
    if (!enFiltro.length) continue;
    const hechas = g.piezas.filter((p) => estadoDe(p.id)).length;
    const pendientes = g.piezas.length - hechas;
    const cabeza = h(
      'div',
      { class: 'grupo' },
      h('h2', { text: g.nombre }),
      h('span', { class: 'grupo-cuenta', text: `${hechas}/${g.piezas.length}` }),
      pendientes
        ? h('button', {
            type: 'button',
            class: 'aprobar-grupo',
            title: f(T.aprobar_grupo_ayuda, { n: pendientes }),
            'aria-label': `${f(T.aprobar_grupo_ayuda, { n: pendientes })}: ${g.nombre}`,
            text: f(T.aprobar_grupo, { n: pendientes }),
            onclick: () => unaVez(() => aprobarGrupo(g.nombre)),
          })
        : null,
    );
    const lista = h(
      'ul',
      {},
      enFiltro.map((p) => {
        const e = estadoDe(p.id);
        return h(
          'li',
          {},
          h(
            'button',
            {
              type: 'button',
              class: 'item',
              dataset: { id: p.id },
              'aria-current': p.id === actual ? 'true' : false,
              onclick: () => abrir(p.id),
            },
            h('span', { class: `punto${e ? ` p-${e}` : ''}`, 'aria-hidden': 'true' }),
            h('span', { class: 'item-titulo', text: p.titulo }),
            p.pregunta ? h('span', { class: 'q', 'aria-hidden': 'true', text: '?' }) : null,
            h('span', {
              class: 'sr',
              text: [p.pregunta ? T.pregunta : '', e ? T.estados[e] : T.filtros.pendientes].filter(Boolean).join(', '),
            }),
          ),
        );
      }),
    );
    cont.append(h('section', { class: 'bloque', 'aria-label': g.nombre }, cabeza, lista));
  }
  if (!visibles.length) cont.append(h('p', { class: 'vacio', text: piezas.length ? T.vacio_filtro : T.vacio_lote }));
  pintarAvance();
}

function pintarAvance() {
  const c = { aprobado: 0, ajustar: 0, rehacer: 0 };
  for (const p of piezas) {
    const e = estadoDe(p.id);
    if (e) c[e]++;
  }
  const total = piezas.length || 1;
  const hechas = c.aprobado + c.ajustar + c.rehacer;
  const barra = $('barra');
  barra.querySelector('.b-aprobado').style.width = `${(100 * c.aprobado) / total}%`;
  barra.querySelector('.b-ajustar').style.width = `${(100 * c.ajustar) / total}%`;
  barra.querySelector('.b-rehacer').style.width = `${(100 * c.rehacer) / total}%`;
  barra.setAttribute('aria-valuenow', String(hechas));
  barra.setAttribute('aria-valuemax', String(piezas.length));
  const cuenta = f(T.cuenta, { hechas, total: piezas.length, ...c });
  barra.setAttribute('aria-label', `${T.avance}: ${cuenta}`);
  $('cuenta').textContent = cuenta;
}

// ---------- Pieza ----------
function visor(p) {
  const src = urlArchivo(p);
  const aparte = h('a', { class: 'aparte', href: src, target: '_blank', rel: 'noopener', text: T.abrir_aparte });
  switch (p.tipo) {
    case 'imagen':
      return h('figure', { class: 'visor' }, h('img', { src, alt: p.titulo }), aparte);
    case 'video':
      return h('div', { class: 'visor' }, h('video', { src, controls: true, preload: 'metadata' }));
    case 'audio':
      return h('div', { class: 'visor' }, h('audio', { src, controls: true, preload: 'metadata' }));
    case 'pdf':
      return h('div', { class: 'visor' }, h('iframe', { src: `${src}#view=FitH`, title: p.titulo }), aparte);
    case 'pagina':
      return h('div', { class: 'visor' }, h('iframe', { src, title: p.titulo, sandbox: '' }), aparte);
    default:
      return null;
  }
}

function abrir(id) {
  const p = piezas.find((x) => x.id === id);
  if (!p) {
    $('doc').replaceChildren(h('p', { class: 'vacio', text: T.vacio_lote }));
    $('panel').replaceChildren();
    return;
  }
  actual = id;
  history.replaceState(null, '', `#${encodeURIComponent(id)}`);
  for (const b of document.querySelectorAll('.item')) {
    if (b.dataset.id === id) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  }
  const sel = document.querySelector('.item[aria-current="true"]');
  if (sel) sel.scrollIntoView({ block: 'nearest' });

  const i = piezas.indexOf(p);
  const partes = [
    h('p', { class: 'meta', text: `${p.grupo} · ${f(T.pieza_n, { i: i + 1, total: piezas.length })}` }),
    h('h2', { class: 'titulo-pieza', text: p.titulo }),
  ];
  if (p.antes || p.despues) {
    partes.push(
      h(
        'div',
        { class: 'comparar' },
        h(
          'section',
          { class: 'antes' },
          h('h3', { text: T.antes }),
          h('div', { class: 'contenido', html: aHtml(p.antes || '', p.alertas) }),
        ),
        h(
          'section',
          { class: 'despues' },
          h('h3', { text: T.despues }),
          h('div', { class: 'contenido', html: aHtml(p.despues || '', p.alertas) }),
        ),
      ),
    );
  }
  const vista = visor(p);
  if (vista) partes.push(vista);
  if (p.texto) partes.push(h('div', { class: 'contenido', html: aHtml(p.texto, p.alertas) }));
  if (!vista && !p.texto && !p.antes && !p.despues) partes.push(h('p', { class: 'vacio', text: T.sin_vista }));
  $('doc').replaceChildren(...partes);
  $('pieza').scrollTop = 0;
  pintarPanel(p);
}

function pintarPanel(p) {
  const m = rev.piezas[p.id] || {};
  const partes = [];
  if (p.contexto)
    partes.push(
      h(
        'section',
        { class: 'tarjeta' },
        h('h3', { text: T.contexto }),
        h('div', { html: aHtml(p.contexto, p.alertas) }),
      ),
    );
  if (p.alertas && p.alertas.length) {
    partes.push(
      h(
        'section',
        { class: 'tarjeta' },
        h('h3', { text: T.alertas }),
        h(
          'ul',
          { class: 'alertas-lista' },
          p.alertas.map((a) => h('li', { text: a })),
        ),
      ),
    );
  }
  if (p.pregunta) {
    const opciones = p.pregunta.opciones || [];
    const libre = opciones.includes(m.respuesta) ? '' : m.respuesta || '';
    partes.push(
      h(
        'section',
        { class: 'pregunta', 'aria-labelledby': 'pregunta-texto' },
        h('h3', { text: T.pregunta }),
        h('p', { class: 'texto', id: 'pregunta-texto', html: enLinea(p.pregunta.texto) }),
        opciones.length
          ? h(
              'div',
              { class: 'opciones' },
              opciones.map((o, k) =>
                h('button', {
                  type: 'button',
                  'aria-pressed': String(m.respuesta === o),
                  dataset: { opcion: String(k) },
                  text: o,
                  onclick: () => unaVez(() => responder(p, o, k)),
                }),
              ),
            )
          : null,
        h('label', { class: 'sr', for: 'libre', text: opciones.length ? T.otra_respuesta : T.tu_respuesta }),
        h('input', {
          type: 'text',
          id: 'libre',
          value: libre,
          placeholder: opciones.length ? T.otra_respuesta : T.tu_respuesta,
          autocomplete: 'off',
        }),
      ),
    );
  }
  partes.push(
    h(
      'section',
      { 'aria-label': T.marca },
      h(
        'div',
        { class: 'estados', role: 'group', 'aria-label': T.marca },
        ESTADOS.map((e, k) =>
          h(
            'button',
            {
              type: 'button',
              class: `e-${e}`,
              'aria-pressed': String(m.estado === e),
              'aria-keyshortcuts': String(k + 1),
              dataset: { estado: e },
              onclick: () => unaVez(() => marcar(e, true)), // sin esto, el segundo clic aprueba la pieza siguiente sin que la vea
            },
            h('kbd', { text: String(k + 1) }),
            T.estados[e],
          ),
        ),
      ),
    ),
  );
  partes.push(
    h(
      'div',
      {},
      h('label', { class: 'campo', for: 'nota', text: T.nota }),
      h('textarea', { id: 'nota', rows: '5', placeholder: T.nota_ayuda, 'aria-keyshortcuts': 'n' }),
    ),
  );
  partes.push(
    h(
      'div',
      { class: 'mover' },
      h('button', { type: 'button', text: `← ${T.anterior}`, onclick: () => paso(-1) }),
      h('button', { type: 'button', text: `${T.siguiente} →`, onclick: () => paso(1) }),
    ),
  );
  if (p.origen) partes.push(h('p', { class: 'origen' }, `${T.origen}: `, p.origen));
  partes.push(
    h(
      'section',
      { 'aria-label': T.atajos },
      h('h3', { text: T.atajos }),
      h(
        'dl',
        { class: 'atajos' },
        T.teclas.map(([tecla, que]) => [h('dt', {}, h('kbd', { text: tecla })), h('dd', { text: que })]),
      ),
    ),
  );
  $('panel').replaceChildren(...partes);

  const nota = $('nota');
  nota.value = m.nota || '';
  nota.addEventListener('input', () => {
    marcaDe(p.id).nota = nota.value;
    guardar(false);
  });
  const campo = $('libre');
  if (campo) {
    campo.addEventListener('input', () => {
      marcaDe(p.id).respuesta = campo.value;
      for (const b of document.querySelectorAll('.opciones button')) b.setAttribute('aria-pressed', 'false');
      guardar(false);
    });
  }
}

// ---------- Acciones ----------
function siguientePendiente(desde) {
  const orden = piezas.map((p) => p.id);
  const k = orden.indexOf(desde);
  const rotado = [...orden.slice(k + 1), ...orden.slice(0, k + 1)];
  return rotado.find((id) => !estadoDe(id) && visibles.includes(id)) || rotado.find((id) => !estadoDe(id)) || null;
}

function marcar(estado, desdeBoton = false) {
  if (!actual) return;
  const m = marcaDe(actual);
  m.estado = m.estado === estado ? '' : estado;
  guardar(true);
  pintarLista();
  const pideNota = m.estado && m.estado !== 'aprobado' && !(m.nota || '').trim();
  const sigue = m.estado && !pideNota ? siguientePendiente(actual) : null;
  abrir(sigue || actual);
  if (pideNota) $('nota').focus();
  else if (desdeBoton) document.querySelector(`.estados [data-estado="${estado}"]`)?.focus();
}

function responder(p, opcion, k) {
  const m = marcaDe(p.id);
  m.respuesta = m.respuesta === opcion ? '' : opcion;
  guardar(true);
  pintarLista();
  pintarPanel(p);
  document.querySelector(`.opciones [data-opcion="${k}"]`)?.focus();
}

function aprobarGrupo(nombre) {
  const g = lote.grupos.find((x) => x.nombre === nombre);
  const pendientes = g ? g.piezas.filter((p) => !estadoDe(p.id)) : [];
  if (!pendientes.length || !window.confirm(f(T.confirmar_grupo, { n: pendientes.length, grupo: nombre }))) return;
  for (const p of pendientes) marcaDe(p.id).estado = 'aprobado';
  guardar(true);
  pintarLista();
  abrir(estadoDe(actual) && !visibles.includes(actual) ? siguientePendiente(actual) || actual : actual);
}

function paso(d) {
  const orden = piezas.map((p) => p.id);
  const lista = visibles.length ? visibles : orden;
  if (lista.includes(actual)) {
    const k = lista.indexOf(actual) + d;
    if (k >= 0 && k < lista.length) abrir(lista[k]);
    return;
  }
  const k = orden.indexOf(actual);
  const candidatos = d > 0 ? orden.slice(k + 1) : orden.slice(0, Math.max(k, 0)).reverse();
  const sig = candidatos.find((id) => lista.includes(id));
  if (sig) abrir(sig);
}

function abrirGeneral() {
  $('nota-general').value = rev.nota_general || '';
  $('general').showModal();
  $('nota-general').focus();
}

function resumenTexto() {
  const salida = [`${T.revision} · ${lote.titulo}`];
  if ((rev.nota_general || '').trim()) salida.push(`${T.nota_general}: ${rev.nota_general.trim()}`);
  for (const p of piezas) {
    const m = rev.piezas[p.id];
    if (!m || !(m.estado || (m.nota || '').trim() || (m.respuesta || '').trim())) continue;
    let linea = `- [${m.estado ? T.estados[m.estado] : '-'}] ${p.grupo} · ${p.titulo}`;
    if ((m.respuesta || '').trim()) linea += ` | ${T.pregunta}: ${m.respuesta.trim()}`;
    if ((m.nota || '').trim()) linea += ` | ${T.nota}: ${m.nota.trim()}`;
    salida.push(linea);
  }
  return salida.join('\n');
}

async function copiar() {
  const texto = resumenTexto();
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    const area = h('textarea', { class: 'sr' });
    area.value = texto;
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  avisar(T.copiado);
}

document.addEventListener('keydown', (e) => {
  const campo = e.target.closest && e.target.closest('input, textarea, select, [contenteditable]');
  if (campo) {
    if (e.key === 'Escape' && !e.target.closest('dialog')) {
      e.preventDefault();
      e.target.blur();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.id === 'nota') {
      e.preventDefault();
      enviar();
      const sigue = siguientePendiente(actual);
      if (sigue) abrir(sigue);
      else e.target.blur();
    }
    return;
  }
  if ($('general').open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest && e.target.closest('video, audio')) return;
  if (['1', '2', '3'].includes(e.key)) {
    e.preventDefault();
    marcar(ESTADOS[Number(e.key) - 1]);
  } else if (e.key === 'ArrowRight' || e.key === 'j') {
    e.preventDefault();
    paso(1);
  } else if (e.key === 'ArrowLeft' || e.key === 'k') {
    e.preventDefault();
    paso(-1);
  } else if (e.key === 'n') {
    e.preventDefault();
    $('nota')?.focus();
  } else if (e.key === 'g') {
    e.preventDefault();
    abrirGeneral();
  }
});

// ---------- Arranque ----------
function pintarTextosFijos() {
  document.documentElement.lang = lote.idioma || 'es';
  document.title = `${T.revision} · ${lote.titulo}`;
  $('etiqueta').textContent = T.revision;
  $('titulo').textContent = lote.titulo;
  $('titulo').title = lote.titulo;
  $('btn-general').textContent = T.nota_general;
  $('btn-copiar').textContent = T.copiar;
  $('lista').setAttribute('aria-label', T.piezas);
  $('filtros').setAttribute('aria-label', T.filtrar);
  $('general-titulo').textContent = T.nota_general;
  $('general-etiqueta').textContent = T.nota_general;
  $('general-ayuda').textContent = T.nota_general_ayuda;
  $('cerrar-general').textContent = T.listo;
}

function pintarAvisos() {
  const caja = $('avisos');
  caja.replaceChildren();
  if (!lote.problemas || !lote.problemas.length) return;
  caja.append(
    h(
      'details',
      { class: 'avisos' },
      h('summary', { text: `${T.avisos} (${lote.problemas.length})` }),
      h(
        'ul',
        {},
        lote.problemas.map((t) => h('li', { text: t })),
      ),
    ),
  );
}

async function cargar() {
  let datos;
  try {
    const r = await fetch('/api/lote', { cache: 'no-store' });
    datos = await r.json();
    if (!r.ok) throw new Error(datos.error || String(r.status));
  } catch (error) {
    $('titulo').textContent = 'Error';
    $('doc').replaceChildren(h('p', { class: 'vacio', text: String(error.message || error) }));
    return;
  }
  T = datos.textos;
  lote = datos;
  piezas = lote.grupos.flatMap((g) => g.piezas);
  rev = datos.revision || { nota_general: '', piezas: {} };
  rev.piezas = rev.piezas || {};
  pintarTextosFijos();
  filtro = piezas.some((p) => !estadoDe(p.id)) ? 'pendientes' : 'todas';
  pintarFiltros();
  pintarLista();
  pintarAvisos();
  if (todoRevisado()) avisar(T.todo_revisado, 'listo');
  let pedido = '';
  try {
    pedido = decodeURIComponent(location.hash.slice(1));
  } catch {
    /* ancla rota: se empieza por la primera */
  }
  const inicio = piezas.find((p) => p.id === pedido) ? pedido : visibles[0] || (piezas[0] && piezas[0].id);
  if (inicio) abrir(inicio);
  else abrir(null);
}

$('btn-general').addEventListener('click', abrirGeneral);
$('btn-copiar').addEventListener('click', copiar);
$('cerrar-general').addEventListener('click', () => $('general').close());
$('nota-general').addEventListener('input', () => {
  porMandar.nota_general = rev.nota_general = $('nota-general').value;
  guardar(false);
});
$('general').addEventListener('close', () => {
  if (T && hayAlgo()) guardar(true);
});
cargar();
