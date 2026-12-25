// La red de Atajo en 3D: entrar a un cerebro. three.js empaquetado con esbuild, sin internet.
// Es la fuente de ../plantilla/red3d.min.js: después de tocar este archivo corre "node empaquetar.mjs" (ver LEEME.md).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { aPlana } from './equipo.js';

THREE.ColorManagement.enabled = false; // los colores se escriben tal cual se ven

/* ---------- Datos y utilidades (igual que la 2D) ---------- */
const RED = window.RED || {};
// Los textos están en español; si la red es de alguien que habla inglés, construir.mjs trae los de textos-en.json.
const EN = window.TEXTOS || {},
  T = (es, v = {}) => (EN[es] ?? es).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
function traducir() {
  const suelto = (t) => {
    const s = t.trim();
    return EN[s] ? t.replace(s, () => EN[s]) : t;
  };
  const textos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (textos.nextNode())
    if (!/^(?:SCRIPT|STYLE)$/.test(textos.currentNode.parentNode.nodeName))
      textos.currentNode.data = suelto(textos.currentNode.data);
  for (const e of document.querySelectorAll('[aria-label],[placeholder]'))
    for (const a of ['aria-label', 'placeholder']) if (e.hasAttribute(a)) e.setAttribute(a, suelto(e.getAttribute(a)));
}
if (window.TEXTOS) traducir();
const Q = new URLSearchParams(location.search);
const QUIETO = Q.has('quieto') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const LIMPIO = Q.has('limpio'),
  MURAL = Q.has('recorrido');
const raizDoc = document.documentElement;
let PROY = Q.has('proyector');
if (QUIETO) raizDoc.classList.add('quieto');
if (LIMPIO) raizDoc.classList.add('limpio');
if (PROY) raizDoc.classList.add('proyector');
const TAU = Math.PI * 2;
// Aspecto: membrana azul translúcida, núcleo de color por tipo, impulsos ámbar
const FONDO = new THREE.Color('#0a1d36');
const MEMBRANA = '#a6cff5',
  AMBAR = '#ffb04a';
const TIPOS = {
  // c: color del núcleo (y de la leyenda)
  persona: { c: '#ffc24d', uno: 'Persona', varios: 'Persona' },
  prioridad: { c: '#ff7aa8', uno: 'Prioridad', varios: 'Prioridades' },
  proyecto: { c: '#ff9a3c', uno: 'Proyecto', varios: 'Proyectos' },
  cliente: { c: '#d4f25a', uno: 'Contacto', varios: 'Contactos' },
  pendiente: { c: '#6ea8ff', uno: 'Por hacer', varios: 'Por hacer' },
  documento: { c: '#dfe9ff', uno: 'Documento', varios: 'Documentos' },
  decision: { c: '#ff6f5e', uno: 'Decisión', varios: 'Decisiones' },
  aprendizaje: { c: '#3ddc97', uno: 'Aprendizaje', varios: 'Aprendizajes' },
  skill: { c: '#5fd8ff', uno: 'Habilidad', varios: 'Habilidades' },
  agente: { c: '#b892ff', uno: 'Ayudante', varios: 'Ayudantes' },
  herramienta: { c: '#9fe6d8', uno: 'Herramienta', varios: 'Herramientas' },
  idea: { c: '#fff3d1', uno: 'Idea nueva', varios: 'Ideas nuevas' },
};
const CENTRO = new Set(['proyecto', 'cliente']); // los que llevan lo suyo alrededor: teclas, recorrido y su propio rincón
const MOTOR = new Set(['skill', 'agente', 'herramienta']); // lo que es de Atajo y no de la persona
// Radio del soma, ramas y profundidad de las dendritas por tipo
const RADIO = {
  persona: () => 7.5,
  prioridad: () => 4.6,
  proyecto: (n) => 2.5 + n.peso * 0.26,
  cliente: (n) => 2.3 + n.peso * 0.24,
  pendiente: () => 2.1,
  documento: (n) => 1.5 + n.peso * 0.14,
  agente: (n) => 2 + n.peso * 0.13,
  skill: () => 1.4,
  decision: () => 2,
  aprendizaje: () => 2,
  idea: () => 3.6,
  herramienta: () => 1.8,
};
const RAMAS = {
  persona: [11, 3],
  prioridad: [8, 3],
  proyecto: [7, 3],
  cliente: [7, 3],
  pendiente: [5, 2],
  documento: [5, 2],
  agente: [6, 3],
  skill: [4, 2],
  decision: [5, 2],
  aprendizaje: [5, 2],
  idea: [7, 3],
  herramienta: [4, 2],
};
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const suave = (t) => t * t * (3 - 2 * t);
const ida = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function semilla(s) {
  let h = 2166136261;
  for (const ch of String(s)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const alAzar = (R) => {
  const z = R() * 2 - 1,
    a = R() * TAU,
    s = Math.sqrt(1 - z * z);
  return V(Math.cos(a) * s, z, Math.sin(a) * s);
};
function aEnlace(n) {
  if (n.url && /^(https?|file):\/\//i.test(n.url)) return n.url;
  return aArchivo(n.ruta);
}
function aArchivo(ruta) {
  if (!ruta) return '';
  const r = String(ruta).replace(/\\/g, '/');
  const cod = (p) =>
    p
      .split('/')
      .map((x) => encodeURIComponent(x).replace(/%3A/gi, ':'))
      .join('/');
  if (/^[a-zA-Z]:\//.test(r)) return 'file:///' + cod(r);
  if (r.startsWith('/')) return 'file://' + cod(r);
  if (/^[a-z]+:/i.test(r)) return '';
  return cod(r);
}

const porId = new Map();
const nodos = (RED.nodos || []).filter((d) => d && d.id != null).map((d) => ({ ...d, id: String(d.id) }));
if (!nodos.some((n) => n.tipo === 'persona'))
  nodos.unshift({ id: 'yo', tipo: 'persona', nombre: (RED.persona || {}).nombre || 'Yo', frase: '' });
for (const n of nodos) prepararNodo(n);
function prepararNodo(n) {
  n.t = TIPOS[n.tipo] ? n.tipo : 'aprendizaje';
  n.nombre = String(n.nombre || n.id);
  n.peso = clamp(+n.peso || 5, 1, 10);
  n.col = TIPOS[n.t].c;
  n.vec = [];
  n.enl = [];
  n.alfa = 1;
  n.meta = 1;
  n.flash = 0;
  n.vis = QUIETO ? 1 : 0;
  n.nace = 0;
  n.nivel = +n.nivel === 2 ? 2 : 1;
  n.r = RADIO[n.t](n) * (n.nivel === 2 ? (n.destacar ? 0.85 : 0.6) : 1);
  porId.set(n.id, n);
  n.temas = ((RED.temas || {})[n.id] || []).join(' ');
}
const yo = nodos.find((n) => n.t === 'persona');
yo.rol = (RED.persona || {}).rol || '';
if (!yo.frase) yo.frase = yo.rol;
const sinNombre = ['Tú', 'You'].includes(yo.nombre);
const enlaces = [];
{
  const vistos = new Set();
  for (const e of RED.enlaces || []) {
    const o = porId.get(String(e.de)),
      d = porId.get(String(e.a));
    if (!o || !d || o === d) continue;
    const k = o.id < d.id ? o.id + '|' + d.id : d.id + '|' + o.id;
    if (vistos.has(k)) continue;
    vistos.add(k);
    enlaces.push({ o, d, tipo: e.tipo || '' });
  }
  for (const n of nodos)
    if (n !== yo && !enlaces.some((e) => e.o === n || e.d === n)) enlaces.push({ o: yo, d: n, tipo: '' });
}
for (const e of enlaces) {
  e.o.vec.push(e.d);
  e.d.vec.push(e.o);
  e.o.enl.push(e);
  e.d.enl.push(e);
  e.alfa = 1;
  e.meta = 1;
}
const otro = (e, n) => (e.o === n ? e.d : e.o);
const enlaceEntre = (a, b) => a.enl.find((e) => otro(e, a) === b);
function camino(a, b) {
  if (a === b) return [a];
  const prev = new Map([[a, null]]),
    cola = [a];
  while (cola.length) {
    const n = cola.shift();
    for (const v of n.vec) {
      if (prev.has(v)) continue;
      prev.set(v, n);
      if (v === b) {
        const c = [b];
        let x = n;
        while (x) {
          c.unshift(x);
          x = prev.get(x);
        }
        return c;
      }
      cola.push(v);
    }
  }
  return [b];
}
const centros = nodos.filter((n) => CENTRO.has(n.t) && n.nivel === 1); // teclas y recorrido: solo el primer nivel
const principales = [...centros].sort((a, b) => b.peso - a.peso).slice(0, 9);
principales.forEach((n, i) => {
  n.tecla = i + 1;
});
let ruta = Array.isArray(RED.recorrido) ? RED.recorrido.map((id) => porId.get(String(id))).filter(Boolean) : [];
if (!ruta.length) ruta = principales.length ? principales : nodos.filter((n) => n.t === 'prioridad');

/* ---------- Disposición en 3D: lóbulos por tipo y un poco de física ---------- */
function disponer() {
  const R = semilla('disposicion-3d'),
    prios = nodos.filter((n) => n.t === 'prioridad');
  // una red pequeña se acomoda más cerca, para que no se vea vacía
  const cuantas = nodos.filter((n) => n.nivel === 1 && !MOTOR.has(n.t)).length,
    F = clamp(0.6 + cuantas / 60, 0.66, 1);
  const dirDe = new Map();
  prios.forEach((n, i) => {
    const a = (i / prios.length) * TAU + 0.4;
    const d = V(Math.cos(a), i % 2 ? 0.35 : -0.25, Math.sin(a)).normalize();
    dirDe.set(n, d);
    n.ancla = d.clone().multiplyScalar(52 * Math.max(F, 0.85));
  });
  const lobulo = {
    herramienta: V(-0.75, -0.3, -0.6).normalize(),
    agente: V(-0.25, -0.8, 0.55).normalize(),
    decision: V(0.5, 0.75, -0.45).normalize(),
    aprendizaje: V(-0.6, 0.7, -0.4).normalize(),
    skill: V(0.1, 0.55, 0.9).normalize(),
    documento: V(0.8, -0.42, 0.5).normalize(),
    pendiente: V(-0.7, -0.3, 0.72).normalize(),
  };
  const sueltos = centros.filter((n) => !n.vec.some((v) => v.t === 'prioridad'));
  // si casi ninguna skill cuelga de un proyecto (un Atajo nuevo), hacen una corona pareja alrededor en vez de irse todas a un lado
  const corona = nodos.filter((n) => n.t === 'skill' && n.nivel === 1 && n.vec.every((v) => v === yo));
  let iS = 0;
  const alLado = [];
  for (const n of nodos) {
    if (n === yo) {
      n.ancla = V();
      continue;
    }
    if (n.t === 'prioridad' || n.nivel === 2) continue;
    if (!CENTRO.has(n.t) && !MOTOR.has(n.t) && n.vec.some((v) => CENTRO.has(v.t) && v.nivel === 1)) {
      alLado.push(n);
      continue;
    }
    const p = n.vec.find((v) => v.t === 'prioridad');
    let d;
    const iC = corona.length >= 10 ? corona.indexOf(n) : -1;
    if (iC >= 0) {
      const y = 1 - (2 * (iC + 0.5)) / corona.length,
        r = Math.sqrt(1 - y * y),
        a = iC * 2.39996 + 0.3;
      n.ancla = V(r * Math.cos(a) * 1.2, y * 0.8, r * Math.sin(a) * 1.2).multiplyScalar((138 + R() * 14) * F);
      continue;
    }
    if (p && dirDe.has(p))
      d = dirDe
        .get(p)
        .clone()
        .add(alAzar(R).multiplyScalar(n.t === 'skill' ? 0.55 : 0.5))
        .normalize();
    else if (CENTRO.has(n.t)) {
      const k = iS++ / Math.max(1, sueltos.length),
        a = k * TAU * 1.0 + 1.2;
      d = V(Math.cos(a), Math.sin(k * 9.1) * 0.55, Math.sin(a)).normalize();
    } else
      d = (lobulo[n.vec.some((v) => v.t === 'agente') ? 'agente' : n.t] || alAzar(R))
        .clone()
        .add(alAzar(R).multiplyScalar(0.45))
        .normalize();
    const rad =
      {
        proyecto: 108 + R() * 20,
        cliente: 102 + R() * 20,
        documento: 100 + R() * 14,
        pendiente: 92 + R() * 14,
        agente: 88 + R() * 16,
        skill: 145 + R() * 16,
        decision: 120,
        aprendizaje: 120,
      }[n.t] || 110;
    n.ancla = d.multiplyScalar((n.t === 'agente' && n.peso >= 9 ? 62 : rad) * F);
  }
  // lo de cada quien queda a su lado; lo que habla de varios, en medio de ellos
  for (const n of alLado) {
    const vs = n.vec.filter((v) => CENTRO.has(v.t) && v.ancla),
      c = V();
    for (const v of vs) c.add(v.ancla);
    c.divideScalar(vs.length || 1);
    if (vs.length === 1) n.ancla = c.setLength(c.length() + 20 + R() * 14).add(alAzar(R).multiplyScalar(24));
    else
      n.ancla = (c.length() < 14 ? alAzar(R) : c)
        .setLength(clamp(c.length(), 58, 96) * Math.max(F, 0.85))
        .add(alAzar(R).multiplyScalar(12));
  }
  // segundo nivel: junto a las neuronas que toca, un poco más afuera
  for (let vuelta = 0; vuelta < 3; vuelta++)
    for (const n of nodos) {
      if (n.nivel !== 2) continue;
      if (n.destacar) {
        n.ancla = V(-0.15, -0.35, -1).normalize().multiplyScalar(58);
        continue;
      }
      const vs = n.vec.filter((v) => v.ancla && (v.nivel === 1 || vuelta > 0) && !v.destacar);
      if (!vs.length) vs.push(...n.vec.filter((v) => v.ancla && v !== yo));
      if (!vs.length) {
        if (vuelta === 2 && !n.ancla)
          n.ancla = (lobulo[n.t] || alAzar(R))
            .clone()
            .add(alAzar(R).multiplyScalar(0.5))
            .normalize()
            .multiplyScalar(135 * F);
        continue;
      }
      const c = V();
      for (const v of vs) c.add(v.ancla);
      c.divideScalar(vs.length);
      n.ancla = c
        .clone()
        .normalize()
        .multiplyScalar(c.length() + 30 + R() * 22)
        .add(alAzar(R).multiplyScalar(16));
    }
  for (const n of nodos) if (!n.ancla) n.ancla = alAzar(R).multiplyScalar(150 * F);
  // sin la corona de habilidades, la red se abre a lo ancho: aprovecha la pantalla y queda más cerca
  if (RED.motor === false)
    for (const n of nodos)
      if (!MOTOR.has(n.t)) {
        n.ancla.x *= 0.98;
        n.ancla.z *= 0.98;
        n.ancla.y *= 0.6;
      }
  for (const n of nodos) n.pos = n.ancla.clone();
  for (let it = 0; it < 420; it++) {
    for (let i = 0; i < nodos.length; i++)
      for (let j = i + 1; j < nodos.length; j++) {
        const a = nodos[i],
          b = nodos[j],
          d = b.pos.clone().sub(a.pos),
          L = d.length() || 0.01,
          min = (a.r + b.r) * 2.6 + 16;
        if (L < min) {
          d.multiplyScalar(((min - L) / L) * 0.5);
          if (a !== yo) a.pos.sub(d);
          if (b !== yo) b.pos.add(d);
        }
      }
    for (const e of enlaces) {
      if (e.o === yo || e.d === yo) continue;
      const d = e.d.pos.clone().sub(e.o.pos),
        L = d.length() || 0.01,
        rest = 34 + (e.o.r + e.d.r) * 3;
      d.multiplyScalar(((L - rest) / L) * 0.02);
      e.o.pos.add(d);
      e.d.pos.sub(d);
    }
    for (const n of nodos) if (n !== yo) n.pos.lerp(n.ancla, 0.035);
  }
}

/* ---------- Ruido para el soma y la corteza de respaldo ---------- */
const hash3 = (i, j, k) => {
  const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
function ruido(x, y, z) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    zi = Math.floor(z),
    xf = x - xi,
    yf = y - yi,
    zf = z - zi;
  const u = suave(xf),
    v = suave(yf),
    w = suave(zf);
  let r = 0;
  for (let a = 0; a < 2; a++)
    for (let b = 0; b < 2; b++)
      for (let c = 0; c < 2; c++)
        r += hash3(xi + a, yi + b, zi + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
  return r;
}

/* ---------- Motor ---------- */
const lienzo = $('#lienzo'),
  noSePudo = () => {
    $('#sin3d').hidden = false;
    $('#cargando').hidden = $('#saltar').hidden = true;
  };
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  if (!aPlana('sin-webgl')) noSePudo();
  throw e;
}
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor('#061428', 1);
const escena = new THREE.Scene();
const camara = new THREE.PerspectiveCamera(50, 1, 0.5, 12000);
let calidad = Q.get('calidad') === 'baja' ? 'baja' : 'alta';
const calidadForzada = Q.has('calidad');
let composer = null,
  bloom = null;
const NIEBLA = 0.00125;
const U = { uT: { value: 0 }, uNiebla: { value: NIEBLA }, uFondo: { value: FONDO } };

const GLSL_NIEBLA = 'float niebla(float d){ return exp(-uNiebla*uNiebla*d*d); }';
// Membrana del soma: vidrio azul con borde brillante; se ve el núcleo por dentro (se suma a la luz)
const matSoma = (col) =>
  new THREE.ShaderMaterial({
    uniforms: {
      uT: U.uT,
      uNiebla: U.uNiebla,
      uCol: { value: new THREE.Color(col) },
      uMem: { value: new THREE.Color(MEMBRANA) },
      uAlfa: { value: 1 },
      uFlash: { value: 0 },
      uEsc: { value: 1 },
    },
    vertexShader: `uniform float uEsc; varying vec3 vN; varying vec3 vV; varying float vD; varying vec3 vP;
    void main(){ vec4 mv = modelViewMatrix*vec4(position*uEsc,1.); vN = normalize(normalMatrix*normal + vec3(1e-5)); vV = -mv.xyz; vD = -mv.z; vP = position; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uCol; uniform vec3 uMem; uniform float uAlfa; uniform float uFlash; uniform float uNiebla; varying vec3 vN; varying vec3 vV; varying float vD; varying vec3 vP; ${GLSL_NIEBLA}
    void main(){ vec3 N = normalize(vN + vec3(1e-5)), Vv = normalize(vV); float nv = abs(dot(N,Vv)); float fr = pow(clamp(1.-nv, 0., 1.), 2.3);
      float luz = max(dot(N, normalize(vec3(-.35,.8,.5))), 0.);
      float grano = .85 + .15*sin(vP.x*9.)*sin(vP.y*8.3)*sin(vP.z*7.7);
      vec3 c = uMem*(.16 + .22*luz)*grano + uMem*fr*.55 + vec3(.9,.95,1.)*pow(luz,24.)*.18;
      c += (uCol*.5 + uMem*.5)*uFlash*.3*(.2 + fr);
      float f = niebla(vD); gl_FragColor = vec4(c*f, uAlfa*f*(.16 + .7*fr)); }`,
    transparent: true,
    depthWrite: true,
  });
// Núcleo: esfera de color por tipo, con nucléolo oscuro, que brilla a través de la membrana
const matNucleo = (col) =>
  new THREE.ShaderMaterial({
    uniforms: {
      uNiebla: U.uNiebla,
      uFondo: U.uFondo,
      uCol: { value: new THREE.Color(col) },
      uAlfa: { value: 1 },
      uFlash: { value: 0 },
    },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vD; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal + vec3(1e-5)); vV = -mv.xyz; vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uCol; uniform vec3 uFondo; uniform float uAlfa; uniform float uFlash; uniform float uNiebla; varying vec3 vN; varying vec3 vV; varying float vD; ${GLSL_NIEBLA}
    void main(){ float nv = abs(dot(normalize(vN + vec3(1e-5)), normalize(vV))); float fr = pow(clamp(1.-nv, 0., 1.), 2.);
      vec3 c = uCol*(.42 + .28*nv) + mix(uCol, vec3(1.), .4)*fr*.35;
      c *= 1. - .38*smoothstep(.72, .97, nv); c += vec3(1.,.9,.7)*uFlash*.25;
      c = mix(uFondo, c, niebla(vD)); gl_FragColor = vec4(c, uAlfa); }`,
    transparent: true,
  });
// Mielina: cápsulas de vidrio a lo largo del axón (instancias); aU permite que crezcan
const matMielina = () =>
  new THREE.ShaderMaterial({
    uniforms: {
      uNiebla: U.uNiebla,
      uMem: { value: new THREE.Color(MEMBRANA) },
      uAlfa: { value: 1 },
      uCrece: { value: 1 },
    },
    vertexShader: `attribute float aU; varying float vU; varying vec3 vN; varying vec3 vV; varying float vD;
    void main(){ vU = aU; vec4 mv = modelViewMatrix*instanceMatrix*vec4(position,1.); vN = normalize(normalMatrix*mat3(instanceMatrix)*normal + vec3(1e-5)); vV = -mv.xyz; vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uMem; uniform float uAlfa; uniform float uCrece; uniform float uNiebla; varying float vU; varying vec3 vN; varying vec3 vV; varying float vD; ${GLSL_NIEBLA}
    void main(){ if (vU > uCrece) discard; float nv = abs(dot(normalize(vN + vec3(1e-5)), normalize(vV))); float fr = pow(clamp(1.-nv, 0., 1.), 2.6);
      vec3 c = uMem*(.02 + .6*fr) + vec3(.85,.93,1.)*pow(clamp(1.-nv, 0., 1.), 9.)*.25;
      gl_FragColor = vec4(c*niebla(vD), uAlfa); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
// Dendritas: se mecen, se afinan y se apagan hacia la punta; uCrece las hace brotar
const matRama = (col) =>
  new THREE.ShaderMaterial({
    uniforms: {
      uT: U.uT,
      uNiebla: U.uNiebla,
      uCol: { value: new THREE.Color(col) },
      uAlfa: { value: 1 },
      uMece: { value: 1 },
      uCrece: { value: 1 },
      uFlash: { value: 0 },
    },
    vertexShader: `uniform float uT; uniform float uMece; attribute float aPunta; varying float vP; varying vec3 vN; varying vec3 vV; varying float vD;
    void main(){ vec3 p = position; float w = aPunta*aPunta*uMece;
      p += w*vec3(sin(uT*.9 + position.y*.35 + position.z*.2), sin(uT*.7 + position.x*.3 + 1.7), sin(uT*.8 + position.z*.33 + 3.1));
      vec4 mv = modelViewMatrix*vec4(p,1.); vP = aPunta; vN = normalize(normalMatrix*normal + vec3(1e-5)); vV = -mv.xyz; vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uCol; uniform float uAlfa; uniform float uCrece; uniform float uFlash; uniform float uNiebla; varying float vP; varying vec3 vN; varying vec3 vV; varying float vD; ${GLSL_NIEBLA}
    void main(){ if (vP > uCrece) discard; float fr = pow(clamp(1.-abs(dot(normalize(vN + vec3(1e-5)), normalize(vV))), 0., 1.), 1.4);
      float borde = smoothstep(uCrece, uCrece - .08, vP);
      vec3 c = uCol*(.05 + .5*fr)*(1. - vP*.45) * (1. + uFlash*.35);
      gl_FragColor = vec4(c*niebla(vD)*borde*smoothstep(0., .06, vP), uAlfa*(.95 - vP*.5)); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
// Axón: color de origen a destino, anillos tenues (nodos de Ranvier), uCrece lo hace crecer
const matAxon = (a, b, largo) =>
  new THREE.ShaderMaterial({
    uniforms: {
      uNiebla: U.uNiebla,
      uA: { value: new THREE.Color(a) },
      uB: { value: new THREE.Color(b) },
      uAlfa: { value: 1 },
      uCrece: { value: 1 },
      uLargo: { value: largo },
    },
    vertexShader: `varying float vU; varying vec3 vN; varying vec3 vV; varying float vD;
    void main(){ vU = uv.x; vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal + vec3(1e-5)); vV = -mv.xyz; vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uA; uniform vec3 uB; uniform float uAlfa; uniform float uCrece; uniform float uLargo; uniform float uNiebla; varying float vU; varying vec3 vN; varying vec3 vV; varying float vD; ${GLSL_NIEBLA}
    void main(){ if (vU > uCrece) discard; float fr = pow(clamp(1.-abs(dot(normalize(vN + vec3(1e-5)), normalize(vV))), 0., 1.), 1.3);
      vec3 c = mix(uA, uB, smoothstep(.15, .85, vU))*(.05 + .45*fr);
      gl_FragColor = vec4(c*niebla(vD), uAlfa*(.5 + .5*fr)); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
// Puntos de luz suaves: halos, tejido lejano, polvo e impulsos
// aPunta + uMece: los puntos se mecen igual que las dendritas (espinas); uTitila: chispas que titilan
function matPuntos(extra = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uT: U.uT,
      uNiebla: U.uNiebla,
      uEscala: { value: 500 },
      uNitidez: { value: extra.nitidez || 4 },
      uMece: { value: 0 },
      uTitila: { value: extra.titila || 0 },
      uAlfaG: { value: 1 },
      uCerca: { value: extra.cerca || 6 },
    },
    vertexShader: `attribute float aTam; attribute float aAlfa; attribute vec3 aCol; attribute float aPunta; uniform float uEscala; uniform float uNiebla; uniform float uT; uniform float uMece; uniform float uTitila; uniform float uAlfaG; uniform float uCerca; varying vec3 vC; varying float vA; ${GLSL_NIEBLA}
      void main(){ vec3 p = position; float w = aPunta*aPunta*uMece;
        p += w*vec3(sin(uT*.9 + position.y*.35 + position.z*.2), sin(uT*.7 + position.x*.3 + 1.7), sin(uT*.8 + position.z*.33 + 3.1));
        vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; float d = -mv.z;
        float tw = mix(1., .25 + .75*pow(.5 + .5*sin(uT*2.3 + position.x*3.7 + position.y*5.1 + position.z*2.9), 3.), uTitila);
        gl_PointSize = clamp(aTam*uEscala/max(d,1.), 0., 256.); vC = aCol; vA = aAlfa*uAlfaG*tw*niebla(d)*smoothstep(uCerca*.2,uCerca,d); }`,
    fragmentShader: `uniform float uNitidez; varying vec3 vC; varying float vA;
      void main(){ vec2 q = gl_PointCoord*2.-1.; float r2 = dot(q,q); if (r2 > 1.) discard; float a = exp(-r2*uNitidez) * (1.-r2);
        gl_FragColor = vec4(vC + vec3(.6)*exp(-r2*28.), a*vA); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
const matsPuntos = [];
function nubePuntos(n, nitidez, titila = 0) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aTam', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aAlfa', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aPunta', new THREE.BufferAttribute(new Float32Array(n), 1));
  const m = matPuntos({ nitidez, titila });
  matsPuntos.push(m);
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  return p;
}

/* ---------- Neuronas: soma irregular y dendritas que se ramifican ---------- */
function tubo(acc, pts, radios, p0, p1) {
  // p0..p1: valor de aPunta al inicio y al final
  const LADOS = 6,
    base = acc.pos.length / 3;
  let normal = null;
  for (let i = 0; i < pts.length; i++) {
    const t = pts[Math.min(i + 1, pts.length - 1)]
      .clone()
      .sub(pts[Math.max(i - 1, 0)])
      .normalize();
    if (!normal) {
      normal = Math.abs(t.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0);
    }
    const b = V().crossVectors(t, normal).normalize();
    normal = V().crossVectors(b, t).normalize();
    for (let k = 0; k < LADOS; k++) {
      const a = (k / LADOS) * TAU,
        dir = normal.clone().multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
      const q = pts[i].clone().addScaledVector(dir, radios[i]);
      acc.pos.push(q.x, q.y, q.z);
      acc.nor.push(dir.x, dir.y, dir.z);
      acc.pun.push(lerp(p0, p1, i / (pts.length - 1)));
    }
  }
  for (let i = 0; i < pts.length - 1; i++)
    for (let k = 0; k < LADOS; k++) {
      const a = base + i * LADOS + k,
        b = base + i * LADOS + ((k + 1) % LADOS),
        c = a + LADOS,
        d = b + LADOS;
      acc.idx.push(a, c, b, b, c, d);
    }
}
function arbol(n, R, opts = {}) {
  const r = n.r,
    [nPrim, prof] = opts.ramas || RAMAS[n.t];
  const eje = opts.eje || V(R() - 0.5, 0.7 + R() * 0.3, R() - 0.5).normalize();
  const acc = { pos: [], nor: [], pun: [], idx: [], esp: [], chis: [] },
    caminos = [],
    conos = [];
  const LMAX = r * 6.5 * (opts.largo || 1);
  function crecer(p0, dir, largo, rad, nivel, previo, d0) {
    const seg = 7,
      paso = largo / seg,
      pts = [p0.clone()],
      radios = [rad],
      d = dir.clone(),
      p = p0.clone();
    for (let s = 1; s <= seg; s++) {
      d.add(alAzar(R).multiplyScalar(0.32)).normalize();
      p.addScaledVector(d, paso);
      pts.push(p.clone());
      radios.push(rad * (1 - (0.55 * s) / seg));
    }
    const d1 = d0 + (largo / LMAX) * 0.55;
    tubo(acc, pts, radios, Math.min(d0, 1), Math.min(d1, 1));
    // espinas: botoncitos sobre la rama; algunas son sinapsis con una chispa dorada
    for (let s = 1; s <= seg; s++)
      for (let k = 0; k < 2; k++) {
        if (R() > 0.75) continue;
        const q = pts[s]
            .clone()
            .lerp(pts[s - 1], R())
            .addScaledVector(alAzar(R), radios[s] * 1.35 + r * 0.04),
          pu = Math.min(lerp(d0, d1, s / seg), 1);
        if (R() < 0.16) acc.chis.push(q.x, q.y, q.z, pu);
        else acc.esp.push(q.x, q.y, q.z, pu);
      }
    const camino = previo.concat(pts.slice(1));
    if (nivel < prof && R() < (nivel === 0 ? 1 : 0.8)) {
      const hijos = 2 + (R() < 0.25 ? 1 : 0);
      for (let h = 0; h < hijos; h++) {
        const nd = d.clone().add(alAzar(R).multiplyScalar(0.75)).normalize();
        crecer(p, nd, largo * (0.6 + R() * 0.2), radios[seg] * 1.05, nivel + 1, camino, d1);
      }
    } else caminos.push(camino);
  }
  for (let k = 0; k < nPrim; k++) {
    let dir;
    if (k === 0) dir = eje.clone();
    else {
      do {
        dir = alAzar(R);
      } while (dir.dot(eje) > 0.35);
    }
    const largo = r * (k === 0 ? 4.6 : 2.6 + R() * 1.4) * (opts.largo || 1);
    conos.push(k === 0 ? { dir, alto: 0.8, ancho: 0.32 } : { dir, alto: 0.6, ancho: 0.25 });
    crecer(dir.clone().multiplyScalar(r * 1.15), dir, largo, r * (k === 0 ? 0.3 : 0.22), 0, [V()], 0);
  }
  // el axón: una rama larga y fina que sale por abajo
  if (!opts.sinAxon) {
    const ad = eje.clone().negate().add(alAzar(R).multiplyScalar(0.3)).normalize();
    conos.push({ dir: ad, alto: 0.5, ancho: 0.2 });
    crecer(ad.clone().multiplyScalar(r * 1.1), ad, r * 5.5, r * 0.14, prof, [V()], 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.nor, 3));
  g.setAttribute('aPunta', new THREE.Float32BufferAttribute(acc.pun, 1));
  g.setIndex(acc.idx);
  g.computeBoundingSphere();
  return { g, caminos, conos, esp: acc.esp, chis: acc.chis };
}
// Puntos que viven dentro de una neurona: espinas, chispas de sinapsis y organelos
function puntosNeurona(lista, col, tam, alfa, titila) {
  const n = lista.length / 4,
    p = nubePuntos(n, titila ? 5 : 7, titila),
    a = p.geometry.attributes,
    c = new THREE.Color(col);
  for (let i = 0; i < n; i++) {
    a.position.setXYZ(i, lista[i * 4], lista[i * 4 + 1], lista[i * 4 + 2]);
    a.aPunta.setX(i, lista[i * 4 + 3]);
    a.aCol.setXYZ(i, c.r, c.g, c.b);
    a.aTam.setX(i, tam * (0.7 + Math.random() * 0.6));
    a.aAlfa.setX(i, alfa);
  }
  return p;
}
const esferas = {};
function esferaBase(d) {
  // esfera de triángulos parejos con los vértices compartidos: así la luz no marca facetas
  if (!esferas[d]) {
    const g = new THREE.IcosahedronGeometry(1, d);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    esferas[d] = mergeVertices(g, 1e-4);
  }
  return esferas[d].clone();
}
// El soma se estira en un cono hacia cada rama (ancho en radianes, alto en radios), como en una neurona real
function geoSoma(r, conos, R) {
  const g = esferaBase(r > 2.3 ? 11 : 6),
    p = g.attributes.position,
    d = V(),
    s = R() * 50;
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    let k = 1 + 0.16 * (ruido(d.x * 2.2 + s, d.y * 2.2, d.z * 2.2) - 0.5);
    for (const c of conos) k += c.alto * Math.exp((-2 * (1 - d.dot(c.dir))) / (c.ancho * c.ancho));
    p.setXYZ(i, d.x * r * k, d.y * r * k, d.z * r * k);
  }
  g.computeVertexNormals();
  return g;
}
const geoNeuronas = []; // modelos propios de la persona, si puso alguno (soma en el origen y radio 1)
function crearNeurona(n) {
  const R = semilla('neurona-' + n.id),
    grupo = new THREE.Group();
  grupo.position.copy(n.pos);
  // los modelos se reparten entre todas las neuronas (la persona, siempre con el primero) para que no se vean clonadas
  let h = 0;
  for (const ch of n.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const geoH = geoNeuronas.length && n.nivel === 1 ? geoNeuronas[n === yo ? 0 : h % geoNeuronas.length] : null;
  const heroe = !!geoH;
  const { g, caminos, conos, esp, chis } = arbol(
    n,
    R,
    heroe ? { ramas: [Math.max(4, RAMAS[n.t][0] - 2), RAMAS[n.t][1]], largo: 1.1 } : {},
  );
  n.matSoma = matSoma(n.col);
  n.matRama = matRama(new THREE.Color(MEMBRANA).lerp(new THREE.Color(n.col), 0.12));
  n.matNucleo = matNucleo(n.col);
  n.soma = new THREE.Mesh(geoSoma(n.r, conos, R), n.matSoma);
  n.ramas = new THREE.Mesh(g, n.matRama);
  n.ramas.frustumCulled = false;
  n.nucleo = new THREE.Mesh(new THREE.SphereGeometry(n.r * 0.42, 28, 20), n.matNucleo);
  n.nucleo.position.copy(alAzar(R).multiplyScalar(n.r * 0.12));
  // organelos: gránulos ámbar dentro del soma
  const org = [];
  for (let i = 0; i < 22; i++) {
    const q = alAzar(R).multiplyScalar(n.r * (0.45 + R() * 0.4));
    org.push(q.x, q.y, q.z, 0);
  }
  n.espinas = puntosNeurona(esp, MEMBRANA, 0.32 + n.r * 0.05, 0.55, 0);
  n.chispas = puntosNeurona(chis, '#ffc46b', 0.55 + n.r * 0.06, 0.95, 1);
  n.organelos = puntosNeurona(org, AMBAR, n.r * 0.16, 0.8, 0);
  n.nucleo.renderOrder = 1;
  n.soma.renderOrder = 2;
  n.organelos.renderOrder = 3; // el núcleo primero: se ve a través de la membrana
  grupo.add(n.nucleo, n.ramas, n.soma, n.espinas, n.chispas, n.organelos);
  if (heroe) {
    // modelo propio: soma y ramas gruesas con detalle real, alineado con el eje de la neurona
    // el soma del modelo mide n.r; si el árbol completo queda muy grande, se limita a unas 7 veces el soma
    const k = Math.min(n.r, (n.r * 7) / geoH.boundingSphere.radius) * (0.92 + R() * 0.16),
      m = new THREE.Mesh(geoH, n.matSoma);
    m.scale.setScalar(k);
    m.userData.k = k;
    n.kNuc = k / n.r;
    m.quaternion.setFromUnitVectors(V(0, 1, 0), alAzar(R));
    m.rotateY(R() * TAU);
    m.renderOrder = 2;
    grupo.add(m);
    n.heroe = m;
    n.soma.visible = false;
  }
  n.caminos = caminos
    .map((c) => c.map((p) => p.clone().add(n.pos)))
    .sort((a, b) => b.length - a.length)
    .slice(0, 14);
  n.grupo = grupo;
  escena.add(grupo);
}

/* ---------- Axones curvos ---------- */
function crearAxon(e) {
  const a = e.o.pos,
    b = e.d.pos,
    R = semilla(e.o.id + '>' + e.d.id),
    L = a.distanceTo(b);
  const lado = alAzar(R).multiplyScalar(L * 0.16),
    fuera = a
      .clone()
      .add(b)
      .multiplyScalar(0.5)
      .normalize()
      .multiplyScalar(L * 0.08);
  const c1 = a.clone().lerp(b, 0.3).add(lado).add(fuera),
    c2 = a.clone().lerp(b, 0.7).add(lado.clone().multiplyScalar(-0.6)).add(fuera);
  const curva = new THREE.CubicBezierCurve3(a.clone(), c1, c2, b.clone());
  const fuerte = (e.o.t === 'prioridad' && e.d.t === 'proyecto') || (e.d.t === 'prioridad' && e.o.t === 'proyecto');
  const rad = e.o === yo || e.d === yo ? 0.32 : fuerte ? 0.34 : e.o.t === 'skill' || e.d.t === 'skill' ? 0.12 : 0.2;
  const mem = new THREE.Color(MEMBRANA);
  e.mat = matAxon(
    mem.clone().lerp(new THREE.Color(e.o.col), 0.22),
    mem.clone().lerp(new THREE.Color(e.d.col), 0.22),
    L,
  );
  e.malla = new THREE.Mesh(new THREE.TubeGeometry(curva, Math.max(24, Math.round(L / 2.5)), rad, 6, false), e.mat);
  e.pts = curva.getSpacedPoints(80);
  e.largo = L;
  e.w = rad;
  e.grupo = new THREE.Group();
  e.grupo.add(e.malla);
  // mielina: cápsulas de vidrio con huecos (nodos de Ranvier), desde que sale del soma hasta antes del terminal
  const u0 = (e.o.r * 2.4) / L,
    u1 = 1 - (e.d.r * 3.2 + 4) / L,
    largoC = 4.2,
    hueco = 1.1;
  const cuantas =
    e.o.t === 'skill' || e.d.t === 'skill' ? 0 : Math.max(0, Math.floor(((u1 - u0) * L) / (largoC + hueco)));
  e.matMie = matMielina();
  e.matBot = matMielina();
  if (cuantas) {
    const geo = new THREE.CapsuleGeometry(rad * 2.3, largoC, 4, 10),
      im = new THREE.InstancedMesh(geo, e.matMie, cuantas),
      us = new Float32Array(cuantas),
      m4 = new THREE.Matrix4(),
      q = new THREE.Quaternion();
    for (let i = 0; i < cuantas; i++) {
      const u = u0 + ((i + 0.5) * (largoC + hueco)) / L;
      us[i] = u;
      q.setFromUnitVectors(V(0, 1, 0), curva.getTangentAt(clamp(u, 0, 1)).normalize());
      m4.compose(curva.getPointAt(clamp(u, 0, 1)), q, V(1, 1, 1));
      im.setMatrixAt(i, m4);
    }
    geo.setAttribute('aU', new THREE.InstancedBufferAttribute(us, 1));
    im.frustumCulled = false;
    e.grupo.add(im);
  }
  // terminal: tres botones sinápticos de vidrio con vesículas ámbar que titilan
  const fin = curva.getPointAt(Math.max(u1, 0.5) + (1 - Math.max(u1, 0.5)) * 0.35),
    tan = curva.getTangentAt(0.97).normalize(),
    Rb = semilla('boton' + e.o.id + e.d.id);
  const ves = [],
    m4 = new THREE.Matrix4();
  if (geoBoton) {
    // terminal propio: tallo y cuatro botones, alineado con el axón
    const k = rad * 9 + 2.2,
      ib = new THREE.InstancedMesh(geoBoton, e.matBot, 1),
      q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), tan);
    m4.compose(fin, q, V(k, k, k));
    ib.setMatrixAt(0, m4);
    ib.frustumCulled = false;
    e.grupo.add(ib);
    const cabeza = fin.clone().addScaledVector(tan, k * 0.45);
    for (let j = 0; j < 22; j++) {
      const v = cabeza.clone().addScaledVector(alAzar(Rb), k * 0.5 * Math.sqrt(Rb()));
      ves.push(v.x, v.y, v.z, 0);
    }
    e.vesiculas = puntosNeurona(ves, AMBAR, 0.45 + rad * 0.8, 0.95, 1);
    e.grupo.add(e.vesiculas);
    escena.add(e.grupo);
    return;
  }
  const gb = new THREE.SphereGeometry(rad * 2.6 + 0.25, 14, 10),
    ib = new THREE.InstancedMesh(gb, e.matBot, 3);
  for (let i = 0; i < 3; i++) {
    const c = fin
      .clone()
      .addScaledVector(tan, (rad * 3 + 0.6) * (i === 0 ? 1.6 : 0.9))
      .addScaledVector(alAzar(Rb), (rad * 3 + 0.6) * (i ? 1.4 : 0.2));
    m4.makeTranslation(c.x, c.y, c.z);
    ib.setMatrixAt(i, m4);
    for (let j = 0; j < 7; j++) {
      const v = c.clone().addScaledVector(alAzar(Rb), (rad * 2.6 + 0.25) * 0.6 * Rb());
      ves.push(v.x, v.y, v.z, 0);
    }
  }
  gb.setAttribute('aU', new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 1));
  ib.frustumCulled = false;
  e.vesiculas = puntosNeurona(ves, AMBAR, 0.45 + rad * 0.8, 0.95, 1);
  e.grupo.add(ib, e.vesiculas);
  escena.add(e.grupo);
}

function crecerAxon(e, v) {
  e.mat.uniforms.uCrece.value = v;
  e.matMie.uniforms.uCrece.value = v;
  e.matBot.uniforms.uCrece.value = v;
}

/* ---------- Corteza, fondo y tejido ---------- */
let corteza = null,
  polvoRef = null,
  geoBoton = null;
const matCorteza = new THREE.ShaderMaterial({
  uniforms: {
    uOp: { value: 1 },
    uCisura: { value: 0 },
    uC1: { value: new THREE.Color('#2f66a8') },
    uC2: { value: new THREE.Color('#d6e9ff') },
  },
  // uCisura: el largo del cerebro forjado; apaga el fondo de la ranura entre hemisferios, que en el vidrio se vería como un óvalo
  vertexShader: `uniform float uCisura; attribute float aHueco; varying float vH; varying float vF; varying vec3 vN; varying vec3 vV; void main(){ vH = aHueco;
    vF = uCisura > 0. ? max(.06, max(smoothstep(.01, .045, abs(position.z)/uCisura), smoothstep(-.1, -.2, position.y/uCisura))) : 1.; vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal + vec3(1e-5)); vV = -mv.xyz; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform float uOp; uniform vec3 uC1; uniform vec3 uC2; varying float vH; varying float vF; varying vec3 vN; varying vec3 vV;
    void main(){ vec3 N = normalize(vN + vec3(1e-5)); float nv = abs(dot(N, normalize(vV))); float fr = pow(clamp(1.-nv, 0., 1.), 2.4);
      float luz = max(dot(N, normalize(vec3(.4,.75,.55))), 0.);
      vec3 c = mix(uC1, uC2, fr)*(.015 + .5*fr) + uC1*luz*.12;
      c += uC2*pow(smoothstep(.04, .34, vH), 1.4)*(.07 + .2*nv); // los surcos, dibujados con luz
      gl_FragColor = vec4(c*uOp*vF, 1.); }`,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.FrontSide,
});
const TAM_CEREBRO = 1150,
  GIRO_CEREBRO = Math.PI / 2 + 0.35; // el largo del cerebro y hacia dónde mira en la entrada
/** Qué tan hundido está cada vértice frente a sus vecinos: positivo en los surcos. */
function ponerHuecos(g) {
  if (!g.index) g = mergeVertices(g);
  g.computeVertexNormals();
  const p = g.attributes.position.array,
    n = g.attributes.normal.array,
    ix = g.index.array,
    nV = p.length / 3,
    s = new Float32Array(nV * 3),
    k = new Uint16Array(nV),
    h = new Float32Array(nV);
  let L = 0;
  for (let i = 0; i < ix.length; i++) {
    const a = ix[i] * 3,
      b = ix[i % 3 === 2 ? i - 2 : i + 1] * 3;
    for (let e = 0; e < 3; e++) s[a + e] += p[b + e];
    k[ix[i]]++;
    L += Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]);
  }
  L /= ix.length;
  for (let i = 0; i < nV; i++) {
    let d = 0;
    for (let e = 0; e < 3; e++) d += (s[i * 3 + e] / (k[i] || 1) - p[i * 3 + e]) * n[i * 3 + e];
    h[i] = d / L;
  }
  g.setAttribute('aHueco', new THREE.BufferAttribute(h, 1));
  return g;
}
// El cerebro que forja cerebro.mjs: posiciones y triángulos por diferencias, en planos de bytes con gzip
async function leerCerebro(b64) {
  const z = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const b = new Uint8Array(
      await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
    ),
    dv = new DataView(b.buffer);
  const nV = dv.getUint32(4, true),
    nT = dv.getUint32(8, true),
    escala = dv.getFloat32(12, true) * TAM_CEREBRO,
    p = new Float32Array(nV * 3),
    ix = new Uint32Array(nT * 3);
  let o = 16;
  const plano = (n) => {
    const v = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const x = b[o + i] | (b[o + i + n] << 8) | (b[o + i + 2 * n] << 16);
      v[i] = (x >>> 1) ^ -(x & 1);
    }
    o += n * 3;
    return v;
  };
  for (let e = 0; e < 3; e++) {
    const v = plano(nV);
    let a = 0;
    for (let i = 0; i < nV; i++) {
      a += v[i];
      p[i * 3 + e] = a * escala;
    }
  }
  for (let e = 0; e < 3; e++) {
    const v = plano(nT);
    let a = 0;
    for (let i = 0; i < nT; i++) {
      if (!e) {
        a += v[i];
        ix[i * 3] = a;
      } else ix[i * 3 + e] = ix[i * 3] + v[i];
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setIndex(new THREE.BufferAttribute(ix, 1));
  return ponerHuecos(g);
}
// Respaldo si el navegador no sabe descomprimir: una corteza sencilla
function cortezaSencilla() {
  const g = new THREE.SphereGeometry(1, 220, 160),
    p = g.attributes.position,
    d = V();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i);
    const k =
        1 +
        0.05 * (1 - Math.abs(2 * ruido(d.x * 6, d.y * 6, d.z * 6) - 1)) +
        0.025 * (1 - Math.abs(2 * ruido(d.x * 13 + 5, d.y * 13, d.z * 13) - 1)),
      y = d.y < -0.3 ? d.y * 0.8 : d.y;
    p.setXYZ(i, d.x * k * 0.5, y * k * 0.38, d.z * k * 0.4);
  }
  g.scale(TAM_CEREBRO, TAM_CEREBRO, TAM_CEREBRO);
  return ponerHuecos(g);
}
function ponerCorteza(geo) {
  corteza = new THREE.Mesh(geo, matCorteza);
  corteza.renderOrder = -1;
  corteza.rotation.y = GIRO_CEREBRO;
  escena.add(corteza);
}
async function cargarGlb(b64, centrar = true) {
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const gltf = await new GLTFLoader().parseAsync(bin.buffer, '');
  let geo = null;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (o.isMesh && !geo) {
      geo = o.geometry.clone();
      geo.applyMatrix4(o.matrixWorld);
    }
  });
  if (!geo) throw new Error('GLB sin malla');
  geo.deleteAttribute('uv');
  geo.computeBoundingBox();
  if (centrar) {
    const c = V();
    geo.boundingBox.getCenter(c);
    geo.translate(-c.x, -c.y, -c.z);
  }
  if (!geo.attributes.normal) geo.computeVertexNormals();
  return geo;
}

const EJE_Y = V(0, 1, 0);
function fondoYTejido() {
  // cielo: un tinte de tejido muy oscuro, sin niebla
  const cielo = new THREE.Mesh(
    new THREE.SphereGeometry(6000, 32, 16),
    new THREE.ShaderMaterial({
      vertexShader:
        'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:
        'varying vec3 vP; void main(){ float h = vP.y*.5+.5; float luz = pow(max(dot(vP, normalize(vec3(-.5,.6,.4))), 0.), 3.); vec3 c = mix(vec3(.018,.05,.11), vec3(.05,.12,.23), smoothstep(.1,.9,h)) + vec3(.07,.15,.26)*luz; gl_FragColor = vec4(c,1.); }',
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  cielo.renderOrder = -2;
  escena.add(cielo);
  // tejido: cientos de neuronas pequeñas, tenues y desenfocadas, que no son datos
  const R = semilla('tejido'),
    PAL = ['#8fbfee', '#a6cff5', '#7aa6e8', '#6f8fe0', '#a99cf0', '#b7a4f5', '#5fb8d8', '#9cc9f0'];
  const N = calidad === 'baja' ? 380 : 650,
    lineas = [],
    colores = [];
  const somas = nubePuntos(N + 520, 3.2),
    sp = somas.geometry.attributes;
  somas.material.uniforms.uCerca.value = 70;
  const lejos = (p) => nodos.every((n) => n.pos.distanceToSquared(p) > (n.r * 6 + 10) ** 2);
  let i = 0;
  while (i < N) {
    const p = V((R() * 2 - 1) * 510, (R() * 2 - 1) * 300, (R() * 2 - 1) * 400);
    if ((p.x / 510) ** 2 + (p.y / 300) ** 2 + (p.z / 400) ** 2 > 1) continue;
    p.y += 40;
    p.applyAxisAngle(EJE_Y, GIRO_CEREBRO);
    if (!lejos(p)) continue;
    const col = new THREE.Color(PAL[Math.floor(R() * PAL.length)]),
      luz = 0.16 + R() * 0.22,
      r = 1 + R() * 2.2;
    sp.position.setXYZ(i, p.x, p.y, p.z);
    const nu = R() < 0.7 ? new THREE.Color(AMBAR) : new THREE.Color('#c79bff');
    sp.aCol.setXYZ(i, nu.r * 0.8, nu.g * 0.8, nu.b * 0.8);
    sp.aTam.setX(i, r * 1.7);
    sp.aAlfa.setX(i, 0.22 + R() * 0.25);
    const ramas = 4 + Math.floor(R() * 4);
    for (let k = 0; k < ramas; k++) {
      const rama = (q0, d0, largo, nivel) => {
        let q = q0.clone();
        const d = d0.clone();
        for (let s = 0; s < 4; s++) {
          d.add(alAzar(R).multiplyScalar(0.4)).normalize();
          const q2 = q.clone().addScaledVector(d, largo / 4);
          lineas.push(q.x, q.y, q.z, q2.x, q2.y, q2.z);
          const f = luz * (1 - (nivel * 4 + s) / 14);
          colores.push(col.r * f, col.g * f, col.b * f, col.r * f * 0.8, col.g * f * 0.8, col.b * f * 0.8);
          q = q2;
        }
        if (nivel < 2)
          for (let h = 0; h < 2; h++)
            rama(q, d.clone().add(alAzar(R).multiplyScalar(0.8)).normalize(), largo * 0.65, nivel + 1);
      };
      rama(p, alAzar(R), r * (6 + R() * 8), 0);
    }
    i++;
  }
  // desenfoque: manchas grandes y suaves cerca y lejos (bokeh)
  for (let j = 0; j < 520; j++) {
    const p = alAzar(R).multiplyScalar(60 + R() * 520),
      col = new THREE.Color(R() < 0.25 ? AMBAR : PAL[Math.floor(R() * PAL.length)]);
    sp.position.setXYZ(N + j, p.x, p.y * 0.8, p.z);
    sp.aCol.setXYZ(N + j, col.r * 0.45, col.g * 0.45, col.b * 0.45);
    sp.aTam.setX(N + j, 8 + R() * 26);
    sp.aAlfa.setX(N + j, 0.07 + R() * 0.12);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(lineas, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colores, 3));
  const fibras = new THREE.LineSegments(
    g,
    new THREE.ShaderMaterial({
      uniforms: { uNiebla: U.uNiebla },
      vertexShader: `attribute vec3 color; varying vec3 vC; varying float vF; uniform float uNiebla; ${GLSL_NIEBLA} void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vC = color; vF = niebla(-mv.z); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: 'varying vec3 vC; varying float vF; void main(){ gl_FragColor = vec4(vC*vF, 1.); }',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  fibras.frustumCulled = false;
  escena.add(fibras, somas);
  // polvo fino
  const polvo = nubePuntos(2400, 6),
    pp = polvo.geometry.attributes;
  for (let j = 0; j < 2400; j++) {
    const p = alAzar(R).multiplyScalar(Math.pow(R(), 0.6) * 560);
    pp.position.setXYZ(j, p.x, p.y * 0.8, p.z);
    pp.aCol.setXYZ(j, 0.6, 0.78, 1);
    pp.aTam.setX(j, 0.5 + R() * 0.9);
    pp.aAlfa.setX(j, 0.25 + R() * 0.4);
  }
  escena.add(polvo);
  polvoRef = polvo;
  polvo.visible = calidad !== 'baja';
}

/* ---------- Halos de los somas e impulsos ---------- */
let halos, impulsos;
const MAXP = 160,
  ESTELA = 9,
  pulsos = [];
const MAXH = 200;
function crearHalos() {
  halos = nubePuntos(MAXH, 3.4);
  escena.add(halos);
}
function pintarHalos() {
  const a = halos.geometry.attributes;
  let i = 0;
  for (const n of nodos) {
    if (i >= MAXH) break;
    const c = new THREE.Color(MEMBRANA).lerp(new THREE.Color(n.col), 0.72);
    a.position.setXYZ(i, n.pos.x, n.pos.y, n.pos.z);
    a.aCol.setXYZ(i, c.r, c.g, c.b);
    const lejos = suave(clamp((camara.position.distanceTo(n.pos) - 70) / 260, 0, 1)); // de lejos cada neurona se lee como una luz
    a.aTam.setX(i, n.r * (n === yo ? 6 : 5) * (1 + lejos * 0.6 + n.flash * 0.4) * (n.escala ?? 1));
    a.aAlfa.setX(i, (0.08 + lejos * 0.42 + n.flash * 0.18) * n.alfa * n.vis);
    i++;
  }
  for (; i < MAXH; i++) a.aAlfa.setX(i, 0);
  a.position.needsUpdate = a.aCol.needsUpdate = a.aTam.needsUpdate = a.aAlfa.needsUpdate = true;
}
function crearImpulsos() {
  impulsos = nubePuntos(MAXP * ESTELA, 3);
  escena.add(impulsos);
}
function trayecto(pts) {
  const acum = [0];
  for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  return { pts, acum, largo: acum[acum.length - 1] };
}
function puntoEn(tr, s, out) {
  s = clamp(s, 0, tr.largo);
  let lo = 0,
    hi = tr.acum.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (tr.acum[m] < s) lo = m;
    else hi = m;
  }
  const seg = tr.acum[hi] - tr.acum[lo] || 1;
  return out.copy(tr.pts[lo]).lerp(tr.pts[hi], (s - tr.acum[lo]) / seg);
}
// p: { tr, dir (1 ida, -1 vuelta), t, dur, col, tam, llega (nodo), fin }
function lanzar(tr, dir, col, opts = {}) {
  if (pulsos.length >= MAXP || QUIETO) return;
  pulsos.push({
    tr,
    dir,
    t: -(opts.demora || 0),
    dur: opts.dur || clamp(tr.largo / 70, 0.5, 2.2),
    col: new THREE.Color(col),
    tam: opts.tam || 2.2,
    llega: opts.llega,
    fin: opts.fin,
    alfa: opts.alfa ?? 1,
  });
}
function pulsoAxon(e, desde, opts = {}) {
  if (!e.tr) e.tr = trayecto(e.pts);
  const dir = e.o === desde ? 1 : -1,
    hacia = otro(e, desde);
  lanzar(e.tr, dir, opts.col || AMBAR, {
    ...opts,
    tam: (opts.fuerte ? 1.3 : 0.8) + e.w * 2.2,
    llega: hacia,
    alfa: (opts.alfa ?? 1) * clamp(e.alfa * 1.6, 0.25, 1),
  });
}
function pulsoDendrita(n, haciaFuera, demora = 0) {
  // por las dendritas: hacia el soma (entrada) o hacia afuera
  if (!n.caminos || !n.caminos.length) return;
  const c = n.caminos[Math.floor(Math.random() * n.caminos.length)];
  if (!c.tr) c.tr = trayecto(c);
  lanzar(c.tr, haciaFuera ? 1 : -1, '#ffc46b', {
    dur: 0.55 + Math.random() * 0.4,
    tam: 0.5 + n.r * 0.12,
    demora,
    alfa: 0.85 * n.alfa,
    llega: haciaFuera ? null : n,
  });
}
function recibir(n, fuerte) {
  n.flash = Math.max(n.flash, fuerte ? 1 : 0.55);
  n.latido = 1;
  if (Math.random() < 0.55) for (let i = 0; i < 2; i++) pulsoDendrita(n, true, i * 0.08);
}
function disparar(n, profundidad, vino) {
  // una cascada: la neurona dispara por todos sus axones
  for (const e of n.enl) {
    const v = otro(e, n);
    if (v === vino) continue;
    pulsoAxon(e, n, { fin: profundidad > 0 && Math.random() < 0.5 ? () => disparar(v, profundidad - 1, n) : null });
  }
}
function viajar(lista) {
  // un impulso fuerte recorre un camino de neuronas
  let demora = 0;
  for (let i = 0; i < lista.length - 1; i++) {
    const e = enlaceEntre(lista[i], lista[i + 1]);
    if (!e) continue;
    pulsoAxon(e, lista[i], { fuerte: true, demora, col: '#ffd27a' });
    demora += clamp(e.largo / 70, 0.5, 2.2) * 0.9;
  }
}
const _q = V();
function pintarImpulsos(dt) {
  const a = impulsos.geometry.attributes;
  let k = 0;
  for (let i = pulsos.length - 1; i >= 0; i--) {
    const p = pulsos[i];
    p.t += dt;
    if (p.t < 0) continue;
    if (p.t >= p.dur) {
      pulsos.splice(i, 1);
      if (p.llega) recibir(p.llega, p.tam > 3);
      if (p.fin) p.fin();
      continue;
    }
    const fr = p.fijo != null ? p.fijo : clamp(p.t / p.dur, 0, 1),
      s0 = (p.dir > 0 ? fr : 1 - fr) * p.tr.largo;
    for (let j = 0; j < ESTELA && k < MAXP * ESTELA; j++, k++) {
      puntoEn(p.tr, s0 - p.dir * j * p.tam * 0.9, _q);
      a.position.setXYZ(k, _q.x, _q.y, _q.z);
      const f = 1 - j / ESTELA;
      a.aCol.setXYZ(
        k,
        lerp(p.col.r, 1, j === 0 ? 0.3 : 0),
        lerp(p.col.g, 1, j === 0 ? 0.3 : 0),
        lerp(p.col.b, 1, j === 0 ? 0.3 : 0),
      );
      a.aTam.setX(k, p.tam * (j === 0 ? 1.5 : 1.2 * f + 0.25));
      a.aAlfa.setX(k, p.alfa * f * (j === 0 ? 1 : 0.7));
    }
  }
  for (; k < MAXP * ESTELA; k++) a.aAlfa.setX(k, 0);
  a.position.needsUpdate = a.aCol.needsUpdate = a.aTam.needsUpdate = a.aAlfa.needsUpdate = true;
}

/* ---------- Cámara: órbita suave y vuelos de neurona a neurona ---------- */
const orb = { tgt: V(), dist: 400, th: 0.9, ph: 1.2 },
  meta = { tgt: V(), dist: 400, th: 0.9, ph: 1.2 };
let vuelo = null,
  casa = { tgt: V(), dist: 400, th: 0.9, ph: 1.18 },
  desvio = 0,
  desvioMeta = 0,
  interaccion = 0;
function medirCasa() {
  const vf = (camara.fov * Math.PI) / 360,
    hf = Math.atan(Math.tan(vf) * camara.aspect),
    s = Math.sin(casa.ph),
    co = Math.cos(casa.ph);
  let Rn = 0,
    D = 0; // encuadre: mandan las principales. Lo más cerca que se puede sin que ninguna se salga al girar
  for (const n of nodos) {
    if (n.nivel !== 1) continue;
    const m = n.r * 3,
      y = n.pos.y - 4,
      ro = Math.hypot(n.pos.x, n.pos.z);
    Rn = Math.max(Rn, n.pos.length() + n.r * 4 + 6);
    D = Math.max(D, Math.hypot((ro + m) / (Math.tan(hf) * 0.84), ro * s)); // a los lados
    for (const z of [ro, -ro]) D = Math.max(D, (Math.abs(y * s - z * co) + m) / (Math.tan(vf) * 0.72) + y * co + z * s); // arriba y abajo: ahí van el título y los filtros
  }
  casa.dist = Math.min(D, (Rn / Math.sin(Math.min(vf, hf))) * 0.92) * (guarda.visto ? 1 : 0.87);
  casa.tgt = V(0, 4, 0);
}
function angulos(dir) {
  return { th: Math.atan2(dir.z, dir.x), ph: Math.acos(clamp(dir.y, -1, 1)) };
}
const angCerca = (a, b) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a));
function volar(dest, dur) {
  const d = {
    tgt: dest.tgt.clone(),
    dist: dest.dist,
    th: angCerca(orb.th, dest.th),
    ph: clamp(dest.ph, 0.25, Math.PI - 0.25),
  };
  const viaje = orb.tgt.distanceTo(d.tgt);
  if (QUIETO) {
    Object.assign(orb, { ...d, tgt: d.tgt.clone() });
    Object.assign(meta, { ...d, tgt: d.tgt.clone() });
    vuelo = null;
    return;
  }
  vuelo = {
    de: { tgt: orb.tgt.clone(), dist: orb.dist, th: orb.th, ph: orb.ph },
    a: d,
    t: 0,
    dur: dur || clamp(1.1 + viaje / 160, 1.2, 2.6),
    arco: Math.min(viaje * 0.35, 140),
  };
}
function marcoDe(n) {
  if (n === yo) return { tgt: n.pos.clone(), dist: 62, th: orb.th, ph: clamp(orb.ph, 0.9, 1.4) };
  // de lado: la neurona al frente y el camino hacia el centro a un costado, no detrás
  const rad = n.pos.clone().normalize(),
    tan = V()
      .crossVectors(rad, V(0, 1, 0))
      .normalize();
  const dir = rad
      .multiplyScalar(0.55)
      .addScaledVector(tan, 0.8)
      .add(V(0, 0.3, 0))
      .normalize(),
    a = angulos(dir);
  return { tgt: n.pos.clone(), dist: clamp(n.r * 7 + 14, 26, 60), th: a.th, ph: a.ph };
}
function marcoDeLista(lista) {
  const c = V();
  for (const n of lista) c.add(n.pos);
  c.divideScalar(lista.length || 1);
  let R = 10;
  for (const n of lista) R = Math.max(R, n.pos.distanceTo(c) + n.r * 3);
  const vf = (camara.fov * Math.PI) / 360,
    a = angulos(
      c.lengthSq() > 1
        ? c
            .clone()
            .normalize()
            .add(V(0, 0.3, 0))
            .normalize()
        : V(Math.cos(orb.th), 0.3, Math.sin(orb.th)).normalize(),
    );
  return { tgt: c, dist: Math.max(40, (R / Math.sin(vf)) * 0.95), th: a.th, ph: a.ph };
}
function moverCamara(dt) {
  if (vuelo) {
    vuelo.t += dt;
    const u = clamp(vuelo.t / vuelo.dur, 0, 1),
      e = ida(u),
      de = vuelo.de,
      a = vuelo.a;
    orb.tgt.copy(de.tgt).lerp(a.tgt, e);
    orb.dist = lerp(de.dist, a.dist, e) + Math.sin(Math.PI * u) * vuelo.arco;
    orb.th = lerp(de.th, a.th, e);
    orb.ph = lerp(de.ph, a.ph, e);
    if (u >= 1) {
      vuelo = null;
      meta.tgt.copy(a.tgt);
      meta.dist = a.dist;
      meta.th = a.th;
      meta.ph = a.ph;
    }
  } else {
    const k = 1 - Math.exp(-dt * 5);
    if (!sel && !QUIETO && !tour.on && interaccion <= 0 && !intro.on && !arrastre) meta.th += dt * 0.035; // la red gira despacio
    orb.tgt.lerp(meta.tgt, k);
    orb.dist = lerp(orb.dist, meta.dist, k);
    orb.th = lerp(orb.th, meta.th, k);
    orb.ph = lerp(orb.ph, meta.ph, k);
  }
  interaccion -= dt;
  const s = Math.sin(orb.ph);
  camara.position.set(
    orb.tgt.x + orb.dist * s * Math.cos(orb.th),
    orb.tgt.y + orb.dist * Math.cos(orb.ph),
    orb.tgt.z + orb.dist * s * Math.sin(orb.th),
  );
  camara.lookAt(orb.tgt);
  desvio = lerp(desvio, desvioMeta, 1 - Math.exp(-dt * 6));
  if (Math.abs(desvio) > 0.5) camara.setViewOffset(VW, VH, desvio, 0, VW, VH);
  else camara.clearViewOffset();
}

/* ---------- Estado de la interfaz ---------- */
let VW = 1,
  VH = 1,
  sel = null,
  hov = null,
  foc = null,
  filtro = null,
  busq = null,
  S = null,
  tarjetaAbierta = false,
  fin = false,
  finT = 0;
const intro = { on: !QUIETO && !Q.has('sinentrada'), t: 0, dur: 5.2, cuadros: 0 };
function refrescar() {
  const act = sel || hov;
  S = null;
  if (act) {
    S = new Set([act, ...act.vec]);
    if (sel && sel.via) sel.via.forEach((n) => S.add(n));
  } else if (busq) S = new Set(busq);
  else if (filtro) S = new Set(nodos.filter((n) => n.t === filtro || n === yo));
  for (const n of nodos) n.meta = !S || S.has(n) ? 1 : sel ? 0.1 : hov ? 0.3 : 0.12;
  for (const e of enlaces) {
    let on = !S || (S.has(e.o) && S.has(e.d));
    if (on && act)
      on = e.o === act || e.d === act || (sel && sel.via && sel.via.includes(e.o) && sel.via.includes(e.d));
    e.meta = on ? 1 : 0.06;
  }
}

/* ---------- Rótulos HTML sobre el 3D ---------- */
const capaRot = $('#rotulos');
function crearRotulo(n) {
  const d = document.createElement('div');
  d.className = 'rot ' + n.t;
  d.style.setProperty('--c', n.col);
  d.hidden = true;
  const i = document.createElement('i');
  i.className = 'punto';
  if (n === yo) {
    const b = document.createElement('span');
    b.textContent = n.nombre;
    const s = document.createElement('small');
    s.textContent = n.rol || '';
    d.append(b, s);
  } else {
    d.append(i);
    if (n.tecla) {
      const k = document.createElement('kbd');
      k.textContent = n.tecla;
      d.append(k);
    }
    d.append(n.nombre);
  }
  d.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (intro.on) return;
    seleccionar(n);
  });
  d.addEventListener('pointermove', () => {
    if (hov !== n && !arrastre) {
      hov = n;
      refrescar();
    }
  });
  d.addEventListener('pointerleave', () => {
    if (hov === n) {
      hov = null;
      refrescar();
    }
  });
  capaRot.append(d);
  n.rot = d;
  n.rw = 0;
}
const RANGO = {
  persona: 0,
  prioridad: 1,
  proyecto: 2,
  cliente: 2,
  pendiente: 3,
  documento: 3.5,
  agente: 3,
  idea: 1,
  decision: 4,
  aprendizaje: 4,
  skill: 5,
  herramienta: 5,
};
const _v = V();
let verTodo = false,
  saltos = 0;
// Rótulos con fundido suave: nunca entran ni salen de golpe (antes parpadeaban como bloques oscuros al girar)
function pintarRotulos(dt) {
  const cajas = [],
    lista = [],
    tanF = Math.tan((camara.fov * Math.PI) / 360),
    k = Math.min(0.2, 1 - Math.exp(-(dt || 0.016) * 9)); // un cuadro lento no hace saltar el fundido
  for (const n of nodos) {
    if (!n.rot) continue;
    n.rotA = n.rotA || 0;
    n.rotMeta = 0;
    _v.copy(n.pos).applyMatrix4(camara.matrixWorldInverse);
    const prof = -_v.z;
    if (prof < 2 || n.vis < 0.6) continue;
    _v.copy(n.pos).project(camara);
    if (Math.abs(_v.x) > 1.15 || Math.abs(_v.y) > 1.15) continue;
    const enS = S && S.has(n),
      destacado = n === sel || n === hov || n === foc;
    let a = n.alfa;
    const discreto = n.t === 'skill' || (n.nivel === 2 && !n.destacar);
    if (discreto && !destacado && !verTodo && !(enS && (sel || hov || filtro === n.t || busq)) && prof > 130) a = 0;
    if (S && !enS) a = Math.min(a, sel ? 0 : 0.3);
    a *= clamp((900 - prof) / 300, 0, 1);
    if (a < 0.05) continue;
    const rpx = (n.r * (VH / 2)) / (prof * tanF),
      x = ((_v.x + 1) / 2) * VW,
      y = ((1 - _v.y) / 2) * VH;
    // quien ya se ve tiene prioridad: así un rótulo no entra y sale en cada cuadro
    lista.push({
      n,
      x,
      y: n === yo ? y - rpx * 1.1 - 8 : y + rpx * 1.25 + 6,
      arriba: n === yo,
      a,
      prof,
      orden: destacado ? -1 : RANGO[n.t] + (n.nivel === 2 ? 3 : 0) + (enS ? -0.5 : 0) - (n.rotA > 0.5 ? 0.4 : 0),
    });
  }
  lista.sort((p, q) => p.orden - q.orden || p.prof - q.prof);
  for (const it of lista) {
    const n = it.n,
      d = n.rot;
    if (!n.rw) {
      const antes = d.hidden;
      d.style.opacity = '0';
      d.hidden = false;
      n.rw = d.offsetWidth;
      n.rh = d.offsetHeight;
      d.hidden = antes;
    }
    const w = n.rw,
      h = n.rh,
      x = clamp(it.x - w / 2, 8, VW - w - 8),
      y = it.arriba ? it.y - h : it.y;
    const choca =
      it.orden >= 0 && cajas.some((c) => x < c.x + c.w + 4 && x + w + 4 > c.x && y < c.y + c.h + 2 && y + h + 2 > c.y);
    if (choca) continue;
    cajas.push({ x, y, w, h });
    n.rotMeta = it.a;
    n.rotX = x;
    n.rotY = y;
  }
  for (const n of nodos) {
    if (!n.rot) continue;
    const antes = n.rotA;
    n.rotA += (n.rotMeta - n.rotA) * (QUIETO ? 1 : k);
    if (!QUIETO && n.rotA - antes > 0.45) saltos++;
    const d = n.rot;
    if (n.rotA < 0.02 && !n.rotMeta) {
      if (!d.hidden) d.hidden = true;
      continue;
    }
    if (n.rotX == null) continue;
    if (d.hidden) d.hidden = false;
    d.style.transform = `translate3d(${n.rotX.toFixed(1)}px,${n.rotY.toFixed(1)}px,0)`;
    d.style.opacity = n.rotA.toFixed(3);
    d.classList.toggle('activo', n === sel || n === hov);
  }
}
function medirRotulos() {
  for (const n of nodos) if (n.rot) n.rw = 0;
}

/* ---------- Tarjeta (igual que la 2D) ---------- */
const tarjeta = $('#tarjeta');
function chip(n, de) {
  const b = document.createElement('button');
  b.type = 'button';
  b.style.setProperty('--c', n.col);
  const i = document.createElement('i'),
    e = de && enlaceEntre(de, n);
  let v = null;
  i.className = 'punto';
  if (e && e.tipo) {
    v = document.createElement('small');
    v.textContent = T(e.tipo);
  }
  if (v && e.o === de) b.append(v, i, n.nombre);
  else if (v) b.append(i, n.nombre, v);
  else b.append(i, n.nombre);
  b.addEventListener('click', () => seleccionar(n));
  return b;
}
const esLocal = (u) => /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?([\/?#]|$)/i.test(u || '');
const puedeSondear = location.protocol === 'file:' || esLocal(location.href);
const demo = { url: '', estado: '', reloj: 0, turno: 0 };
function pintarDemo(toque) {
  const p = $('#t-estado');
  p.hidden = !demo.url;
  $('#abrir').classList.toggle('espera', demo.estado === 'no');
  if (!demo.url) return;
  p.className = 't-estado' + (demo.estado ? ' ' + demo.estado : '');
  $('#t-aviso').textContent = T(
    demo.estado === 'si'
      ? 'Demo local encendida.'
      : demo.estado === 'no'
        ? 'Demo local apagada. Enciende su servidor y vuelve a dar clic.'
        : 'Demo local: revisando si está encendida…',
  );
  if (toque) {
    void p.offsetWidth;
    p.classList.add('toque');
  }
}
async function sondear() {
  const url = demo.url,
    turno = ++demo.turno;
  if (!url) return '';
  let r = 'no';
  const corte = new AbortController(),
    t = setTimeout(() => corte.abort(), 3000);
  try {
    await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: corte.signal });
    r = 'si';
  } catch (_) {
    /* apagada */
  }
  clearTimeout(t);
  if (turno === demo.turno && url === demo.url) {
    demo.estado = r;
    pintarDemo();
  }
  return r;
}
function vigilarDemo(destino) {
  clearInterval(demo.reloj);
  demo.turno++;
  demo.estado = '';
  demo.url = puedeSondear && esLocal(destino) ? destino : '';
  pintarDemo();
  if (demo.url) {
    sondear();
    demo.reloj = setInterval(() => {
      if (tarjetaAbierta && !document.hidden) sondear();
    }, 4000);
  }
}
function abrirTarjeta(n) {
  tarjeta.style.setProperty('--c', n.col);
  $('#t-tipo').textContent = T(TIPOS[n.t].uno);
  const tk = $('#t-tecla');
  tk.hidden = !n.tecla;
  tk.textContent = n.tecla || '';
  tk.title = T('La tecla {x} te trae aquí', { x: n.tecla });
  $('#t-nombre').textContent = n.nombre;
  $('#t-frase').textContent = n.frase || '';
  $('#t-frase').hidden = !n.frase;
  const caja = $('#t-img');
  caja.hidden = !n.imagen;
  if (n.imagen) {
    $('#t-foto').src = n.imagen;
    $('#t-foto').alt = T('Vista de {x}', { x: n.nombre });
  }
  const vec = $('#t-vec');
  vec.replaceChildren();
  const orden = [...n.vec].sort((a, b) => (a.t === 'skill') - (b.t === 'skill') || b.r - a.r),
    ver = orden.slice(0, 9);
  if (ver.length) {
    const s = document.createElement('span');
    s.textContent = T('Conecta con');
    vec.append(s, ...ver.map((v) => chip(v, n)));
  }
  if (orden.length > ver.length) {
    const m = document.createElement('button');
    m.type = 'button';
    m.disabled = true;
    m.textContent = '+' + (orden.length - ver.length);
    vec.append(m);
  }
  const destino = aEnlace(n),
    acc = $('#t-acc');
  acc.hidden = !destino;
  if (destino) {
    $('#abrir').href = destino;
    $('#t-dest').textContent =
      n.url && destino === n.url
        ? n.url.replace(/^https?:\/\//, '').replace(/\/$/, '')
        : n.t === 'documento'
          ? String(n.ruta).split(/[\\/]/).pop()
          : n.ruta;
    const carpeta = n.url && destino === n.url ? aArchivo(n.ruta) : '';
    $('#otro').hidden = !carpeta;
    if (carpeta) $('#otro').href = carpeta;
  }
  vigilarDemo(destino);
  $('#t-idea').hidden = n.t !== 'idea';
  $('#t-solos').hidden = !n.solos;
  if (tarjeta.dataset.de !== n.id) {
    tarjeta.classList.remove('cambia');
    void tarjeta.offsetWidth;
    tarjeta.classList.add('cambia');
    tarjeta.dataset.de = n.id;
  }
  tarjeta.scrollTop = 0;
  tarjeta.classList.add('abierta');
  tarjetaAbierta = true;
  desvioMeta = VW > 820 ? (tarjeta.offsetWidth + parseFloat(getComputedStyle(tarjeta).right)) / 2 : 0;
}
function cerrarTarjeta() {
  tarjeta.classList.remove('abierta');
  tarjetaAbierta = false;
  tarjeta.dataset.de = '';
  vigilarDemo('');
  desvioMeta = 0;
}
function seleccionar(n, enRecorrido) {
  if (!n) return;
  if (intro.on) saltarIntro();
  if (MOTOR.has(n.t) && !guarda.visto) verMotor(true);
  if (tour.on && !enRecorrido) pararTour(true);
  salirFin();
  alternarAyuda(false);
  const antes = sel;
  sel = n;
  hov = null;
  n.via = camino(yo, n);
  abrirTarjeta(n);
  refrescar();
  volar(marcoDe(n));
  viajar(camino(antes && antes !== n ? antes : yo, n));
  n.flash = 1;
  tLatido = 2.2;
}
function soltar() {
  salirFin();
  if (sel && sel !== yo) viajar(camino(sel, yo));
  sel = null;
  cerrarTarjeta();
  refrescar();
  if (filtro) volar(marcoDeLista(nodos.filter((n) => n.t === filtro)));
  else volar(casa);
}

/* ---------- Filtros (también son la leyenda) y buscador ---------- */
const barraFiltros = $('#filtros');
function pintarFiltros() {
  const hacer = (tipo, texto, cuantos, col) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.tipo = tipo || '';
    b.setAttribute('aria-pressed', String(filtro === tipo));
    if (col) {
      b.style.setProperty('--c', col);
      const i = document.createElement('i');
      i.className = 'punto';
      b.append(i);
    }
    b.append(texto);
    if (cuantos) {
      const s = document.createElement('small');
      s.textContent = cuantos;
      b.append(s);
    }
    b.addEventListener('click', () => {
      filtrar(tipo);
      b.blur();
    });
    return b;
  };
  barraFiltros.replaceChildren(hacer(null, T('Todo'), nodos.length));
  for (const [tipo, t] of Object.entries(TIPOS)) {
    const c = nodos.filter((n) => n.t === tipo).length;
    if (!c || tipo === 'persona') continue;
    barraFiltros.append(hacer(tipo, T(t.varios), c, t.c));
  }
  if (guarda.boton) {
    const b = document.createElement('button'),
      s = document.createElement('small');
    b.type = 'button';
    b.className = 'motor';
    b.setAttribute('aria-pressed', String(guarda.visto));
    s.textContent = guarda.nodos.length;
    b.append(T('Cómo trabaja Atajo'), s);
    b.addEventListener('click', () => {
      verMotor(!guarda.visto);
      b.blur();
    });
    barraFiltros.append(b);
  }
  acomodarPie();
}
function marcarFiltros() {
  for (const b of barraFiltros.querySelectorAll('[data-tipo]'))
    b.setAttribute('aria-pressed', String((b.dataset.tipo || null) === filtro));
}
function filtrar(tipo) {
  if (tour.on) pararTour(true);
  salirFin();
  filtro = tipo && filtro !== tipo ? tipo : null;
  sel = null;
  cerrarTarjeta();
  limpiarBusqueda();
  refrescar();
  marcarFiltros();
  if (filtro) volar(marcoDeLista(nodos.filter((n) => n.t === filtro)));
  else volar(casa);
}
const campo = $('#campo'),
  hallazgos = $('#hallazgos');
let encontrados = [];
function limpiarBusqueda() {
  campo.value = '';
  busq = null;
  encontrados = [];
  hallazgos.hidden = true;
}
campo.addEventListener('input', () => {
  const q = norm(campo.value.trim());
  if (tour.on) pararTour(true);
  salirFin();
  if (!q) {
    limpiarBusqueda();
    refrescar();
    if (!sel) volar(casa);
    return;
  }
  encontrados = nodos.filter((n) => norm(n.nombre + ' ' + (n.frase || '') + ' ' + T(TIPOS[n.t].uno)).includes(q));
  encontrados.sort((a, b) => norm(b.nombre).includes(q) - norm(a.nombre).includes(q) || b.r - a.r);
  if (sel) {
    sel = null;
    cerrarTarjeta();
  }
  busq = new Set(encontrados);
  hallazgos.replaceChildren();
  hallazgos.hidden = false;
  if (!encontrados.length) {
    const li = document.createElement('li');
    li.className = 'nada';
    li.textContent = T('Nada con ese nombre');
    hallazgos.append(li);
  }
  for (const n of encontrados.slice(0, 6)) {
    const li = document.createElement('li'),
      b = document.createElement('button'),
      i = document.createElement('i'),
      s = document.createElement('small');
    b.type = 'button';
    i.className = 'punto';
    i.style.setProperty('--c', n.col);
    s.textContent = T(TIPOS[n.t].uno);
    b.append(i, n.nombre, s);
    if (n === encontrados[0]) li.className = 'primero';
    b.addEventListener('click', () => {
      limpiarBusqueda();
      seleccionar(n);
    });
    li.append(b);
    hallazgos.append(li);
  }
  refrescar();
  if (encontrados.length) volar(marcoDeLista(encontrados));
});

/* ---------- Recorrido ---------- */
const tour = { on: false, pausa: false, i: -1, t: 0, dur: clamp(+(Q.get('paso') || RED.paso) || 8, 2, 120) };
const barraTour = $('#recorrido');
function pintarTour() {
  barraTour.hidden = !tour.on;
  barraTour.classList.toggle('pausa', tour.pausa);
  $('#paso').textContent =
    T(tour.pausa ? 'En pausa' : 'Recorrido') + ' · ' + T('{i} de {n}', { i: tour.i + 1, n: ruta.length });
}
function iniciarTour() {
  if (!ruta.length) return;
  if (intro.on) saltarIntro();
  alternarAyuda(false);
  filtro = null;
  limpiarBusqueda();
  marcarFiltros();
  tour.on = true;
  tour.pausa = false;
  tour.i = sel ? ruta.indexOf(sel) : -1;
  pasoTour(1);
}
function pasoTour(d) {
  const antes = sel || yo,
    total = ruta.length + 1;
  tour.i = (tour.i + d + total) % total;
  tour.t = 0;
  if (tour.i >= ruta.length) {
    if (sel && sel !== yo) viajar(camino(sel, yo));
    sel = null;
    cerrarTarjeta();
    tour.on = false;
    tour.pausa = false;
    tour.i = -1;
    refrescar();
    entrarFin(true);
  } else {
    const n = ruta[tour.i];
    viajar(camino(antes, n));
    seleccionar(n, true);
  }
  pintarTour();
}
function pararTour(sinMover) {
  tour.on = false;
  tour.pausa = false;
  pintarTour();
  if (!sinMover) soltar();
}
function entrarFin(conIdea) {
  fin = true;
  finT = 0;
  raizDoc.classList.add('fin');
  alternarAyuda(false);
  volar(casa, 2.4);
  const dMax = Math.max(1, ...nodos.map((n) => n.pos.length()));
  for (const n of nodos) n.ola = 0.8 + (n.pos.length() / dMax) * 1.6;
  if (conIdea && !QUIETO)
    setTimeout(() => {
      if (fin) nacer(null, { quieta: true });
    }, 3600);
}
function salirFin() {
  if (!fin) return;
  fin = false;
  raizDoc.classList.remove('fin');
}
$('#abrir').addEventListener('click', async (ev) => {
  if (tour.on) {
    tour.pausa = true;
    pintarTour();
  }
  if (!demo.url || demo.estado === 'si') return;
  ev.preventDefault();
  const url = demo.url,
    r = await sondear();
  if (r === 'si' && url === demo.url) window.open(url, '_blank', 'noopener');
  else if (url === demo.url) pintarDemo(true);
});
$('#cerrar').addEventListener('click', () => {
  if (tour.on) pararTour();
  else soltar();
});
$('#quitar').addEventListener('click', () => quitarIdea(sel));
function alternarTodo(v) {
  verTodo = v == null ? !verTodo : v;
  $('#vertodo').setAttribute('aria-pressed', String(verTodo));
  avisar(T(verTodo ? 'Todas las neuronas con nombre' : 'Solo los nombres principales'), 1.8);
}
$('#vertodo').addEventListener('click', () => {
  alternarTodo();
  $('#vertodo').blur();
});

/* ---------- Ayuda y modo proyector ---------- */
const panelTeclas = $('#teclas'),
  botonTeclas = $('#masTeclas');
let ayudaAbierta = false;
function alternarAyuda(v) {
  ayudaAbierta = v == null ? !ayudaAbierta : v;
  panelTeclas.classList.toggle('abierta', ayudaAbierta);
  botonTeclas.setAttribute('aria-expanded', String(ayudaAbierta));
}
botonTeclas.addEventListener('click', () => {
  alternarAyuda();
  botonTeclas.blur();
});
function proyector(v) {
  PROY = v == null ? !PROY : v;
  raizDoc.classList.toggle('proyector', PROY);
  requestAnimationFrame(() => {
    medirRotulos();
    if (tarjetaAbierta)
      desvioMeta = VW > 820 ? (tarjeta.offsetWidth + parseFloat(getComputedStyle(tarjeta).right)) / 2 : 0;
  });
}
let reloj = 0;
function avisar(txt, seg = 3.2) {
  const a = $('#aviso');
  a.textContent = txt;
  a.classList.add('ver');
  clearTimeout(reloj);
  reloj = setTimeout(() => a.classList.remove('ver'), seg * 1000);
}

/* ---------- Neurogénesis: nace una neurona y busca sus conexiones ---------- */
const EJEMPLOS =
  Array.isArray(RED.ideas) && RED.ideas.length
    ? RED.ideas.map(String)
    : ['Un curso corto', 'Un canal de recetas', 'Una tienda en línea'].map((x) => T(x));
let nIdeas = 0;
const nacimientos = [];
const VACIAS = new Set(
  'son fue era hay les nos ver dos tres para por con que una uno unos unas los las del como cada esta este estos estas todo toda todos mas muy sin sobre entre desde hasta hacia pero sus mis tus nuestro nuestra donde cuando quien cual idea ideas nuevo nueva hacer tener poder algo cosa cosas the and for with'.split(
    ' ',
  ),
);
const raizDe = (p) => {
  p = p.replace(
    /(amiento|imiento|aciones|mente|ciones|cion|sion|idad|ados|idos|ando|endo|ales|ores|ares|es|as|os|s|a|o|e)$/,
    '',
  );
  return p.length >= 4 ? p : null;
};
const palabrasDe = (t) =>
  norm(t)
    .split(/[^a-z0-9ñ]+/)
    .filter((p) => p.length >= 3 && !VACIAS.has(p))
    .map((p) => (p.length <= 4 ? p : raizDe(p)))
    .filter(Boolean);
// Afinidad con sentido: solo palabras con significado comparadas por raíz. Nombre y temas pesan 3, la frase 1.
// Hace falta al menos 3 puntos (una coincidencia en nombre o temas): prefiere no unir a unir mal.
function afines(nombre, n) {
  const mias = [...new Set(palabrasDe(nombre))];
  if (!mias.length) return [];
  const atajo = porId.get('atajo');
  const puntos = nodos
    .filter((v) => v !== n && v !== yo && v !== atajo && v.t !== 'idea')
    .map((v) => {
      const fuerte = new Set(palabrasDe(v.nombre + ' ' + (v.temas || ''))),
        debil = new Set(palabrasDe(v.frase || ''));
      let s2 = 0;
      for (const p of mias) {
        if (fuerte.has(p)) s2 += 3;
        else if (debil.has(p)) s2 += 1;
      }
      return { v, s: s2 + (v.nivel === 1 ? 0.2 : 0) + v.peso * 0.01 };
    })
    .filter((x) => x.s >= 3)
    .sort((a, b) => b.s - a.s);
  return puntos.slice(0, 2).map((x) => x.v);
}
function lugarLibre() {
  const R = semilla('idea-' + nIdeas);
  let mejor = null,
    dm = -1;
  for (let i = 0; i < 60; i++) {
    const p = alAzar(R).multiplyScalar(70 + R() * 45);
    p.y *= 0.7;
    const d = Math.min(...nodos.map((n) => n.pos.distanceTo(p) - n.r * 3));
    if (d > dm) {
      dm = d;
      mejor = p;
    }
  }
  return mejor;
}
function nacer(nombre, opts = {}) {
  if (intro.on) saltarIntro();
  nombre = String(nombre || EJEMPLOS[nIdeas % EJEMPLOS.length])
    .trim()
    .slice(0, 48);
  const n = {
    id: 'idea-' + ++nIdeas,
    tipo: 'idea',
    nombre,
    frase: sinNombre
      ? T('Una idea que nació en pantalla. Buscó primero a ti y después a lo que se le parece.')
      : T('Una idea que nació en pantalla. Buscó primero a {x} y después a lo que se le parece.', { x: yo.nombre }),
  };
  prepararNodo(n);
  n.pos = lugarLibre();
  n.vis = 1;
  n.escala = 0.001;
  nodos.push(n);
  crearNeurona(n);
  n.matRama.uniforms.uCrece.value = 0;
  n.soma.scale.setScalar(0.001);
  if (n.heroe) n.heroe.visible = false;
  crearRotulo(n);
  refrescar();
  const af = afines(nombre, n),
    atajo = porId.get('atajo');
  n.solos = !af.length;
  const objetivos = [yo, ...(atajo ? [atajo] : []), ...af];
  const nac = { n, t: 0, objetivos, enl: [], tantea: [], hecho: false, avisos: 0 };
  // filamentos que tantean el espacio
  const R = semilla(n.id);
  for (let i = 0; i < 7; i++) {
    const pts = [n.pos.clone()],
      d = alAzar(R),
      p = n.pos.clone();
    for (let s = 0; s < 24; s++) {
      d.add(alAzar(R).multiplyScalar(0.35)).normalize();
      p.addScaledVector(d, 0.9 + R() * 0.6);
      pts.push(p.clone());
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    g.setDrawRange(0, 0);
    const l = new THREE.Line(
      g,
      new THREE.LineBasicMaterial({
        color: '#fff3d1',
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    escena.add(l);
    nac.tantea.push({ l, n: pts.length, ini: 0.5 + R() * 0.6 });
  }
  nacimientos.push(nac);
  if (!opts.quieta) {
    if (tour.on) pararTour(true);
    salirFin();
    sel = null;
    cerrarTarjeta();
    const m = marcoDeLista([n, yo]);
    m.dist = Math.max(m.dist * 1.15, 90);
    volar(m, 1.8);
  }
  avisar(T('Nace una idea: {x}', { x: nombre }), 3);
  return n;
}
const retiros = [];
function quitarIdea(n) {
  if (!n || n.t !== 'idea' || n.quitando) return;
  n.quitando = true;
  const i = nacimientos.findIndex((x) => x.n === n);
  if (i >= 0) {
    for (const f of nacimientos[i].tantea) escena.remove(f.l);
    nacimientos.splice(i, 1);
  }
  for (const e of n.enl)
    if (e.cono) {
      const j = pulsos.indexOf(e.cono);
      if (j >= 0) pulsos.splice(j, 1);
      e.cono = null;
    }
  if (sel === n) {
    sel = null;
    cerrarTarjeta();
  }
  if (hov === n) hov = null;
  retiros.push({ n, t: 0 });
  refrescar();
  avisar(T('Idea quitada: {x}', { x: n.nombre }), 2.4);
}
function retirar(dt) {
  for (let i = retiros.length - 1; i >= 0; i--) {
    const r = retiros[i],
      n = r.n;
    r.t += QUIETO ? 99 : dt;
    const u = clamp(r.t / 1.1, 0, 1),
      q = 1 - suave(u);
    for (const e of n.enl) crecerAxon(e, Math.min(e.mat.uniforms.uCrece.value, q));
    n.matRama.uniforms.uCrece.value = Math.min(n.matRama.uniforms.uCrece.value, q);
    n.escala = Math.max(0.001, q);
    n.soma.scale.setScalar(n.escala);
    if (n.heroe) n.heroe.scale.setScalar(n.heroe.userData.k * n.escala);
    if (u < 1) continue;
    escena.remove(n.grupo);
    for (const e of [...n.enl]) {
      escena.remove(e.grupo);
      const v = otro(e, n);
      v.vec = v.vec.filter((x) => x !== n);
      v.enl = v.enl.filter((x) => x !== e);
      const j = enlaces.indexOf(e);
      if (j >= 0) enlaces.splice(j, 1);
    }
    for (let j = pulsos.length - 1; j >= 0; j--)
      if (pulsos[j].llega === n || n.enl.some((e) => e.tr === pulsos[j].tr)) pulsos.splice(j, 1);
    nodos.splice(nodos.indexOf(n), 1);
    porId.delete(n.id);
    n.rot.remove();
    retiros.splice(i, 1);
    pintarFiltros();
    refrescar();
  }
}
function crecerNacimientos(dt) {
  for (let i = nacimientos.length - 1; i >= 0; i--) {
    const nc = nacimientos[i],
      n = nc.n;
    nc.t += QUIETO ? 99 : dt;
    const t = nc.t;
    // brota el soma
    const s = clamp(t / 0.9, 0, 1),
      el = s >= 1 ? 1 : 1 - Math.pow(2, -9 * s) * Math.cos(s * 9);
    n.soma.scale.setScalar(Math.max(0.001, el));
    n.escala = Math.max(0.001, el);
    if (s > 0.2 && t < 1) n.flash = 1 - s * 0.5;
    if (n.heroe && t > 0.6) {
      n.heroe.visible = true;
      n.heroe.scale.setScalar(n.heroe.userData.k * clamp((t - 0.6) / 0.8, 0.01, 1));
    }
    n.matRama.uniforms.uCrece.value = clamp((t - 0.3) / 1.8, 0, 1);
    // los filamentos tantean y se retraen
    for (const f of nc.tantea) {
      const u = clamp((t - f.ini) / 1.4, 0, 1),
        v = clamp((t - 3.2) / 1, 0, 1);
      f.l.geometry.setDrawRange(0, Math.round(f.n * suave(u) * (1 - v)));
      f.l.material.opacity = 0.8 * (1 - v);
    }
    // el primer axón busca a la persona; después a los afines
    nc.objetivos.forEach((obj, k) => {
      const ini = k === 0 ? 1.8 : 3.9 + (k - 1) * 0.35,
        durG = k === 0 ? 1.8 : 1.5;
      if (t >= ini && !nc.enl[k]) {
        const e = { o: n, d: obj, tipo: k === 0 ? 'nace de' : 'se une a', alfa: 1, meta: 1 };
        crearAxon(e);
        crecerAxon(e, 0);
        enlaces.push(e);
        n.vec.push(obj);
        obj.vec.push(n);
        n.enl.push(e);
        obj.enl.push(e);
        nc.enl[k] = e;
      }
      const e = nc.enl[k];
      if (!e) return;
      const u = clamp((t - ini) / durG, 0, 1);
      crecerAxon(e, suave(u));
      if (u < 1) {
        // cono de crecimiento: una luz en la punta
        if (!e.tr) e.tr = trayecto(e.pts);
        if (!e.cono) {
          e.cono = { tr: e.tr, dir: 1, t: 0, dur: 1e9, col: new THREE.Color('#fff3d1'), tam: 3.2, alfa: 1 };
          pulsos.push(e.cono);
        }
        e.cono.t = 0;
        e.cono.fijo = suave(u);
      } else if (!e.unido) {
        e.unido = true;
        if (e.cono) {
          const i2 = pulsos.indexOf(e.cono);
          if (i2 >= 0) pulsos.splice(i2, 1);
          e.cono = null;
        }
        pulsoAxon(e, n, { fuerte: true, col: '#ffe2a8' });
        obj.flash = 1;
        if (k === 0) avisar(sinNombre ? T('La idea te encontró') : T('La idea encontró a {x}', { x: yo.nombre }), 2.6);
      }
    });
    if (nc.enl.length === nc.objetivos.length && nc.enl.every((e) => e && e.unido) && !nc.hecho) {
      nc.hecho = true;
      const afs = nc.objetivos.slice(nc.objetivos[1] && nc.objetivos[1].id === 'atajo' ? 2 : 1).map((v) => v.nombre);
      avisar(
        afs.length ? T('Se conectó con {x}', { x: afs.join(T(' y ')) }) : T('Todavía no se conecta con nada más'),
        3.4,
      );
      setTimeout(() => disparar(n, 1, null), 900);
      for (const f of nc.tantea) escena.remove(f.l);
      pintarFiltros();
      nacimientos.splice(i, 1);
      refrescar();
    }
  }
}

/* ---------- «Cómo trabaja Atajo»: sus habilidades y ayudantes esperan guardados y brotan con un botón ---------- */
const guarda = { nodos: [], enlaces: [], visto: true, boton: false, t: 0, dir: 0 };
const sacar = (lista, x) => {
  const i = lista.indexOf(x);
  if (i >= 0) lista.splice(i, 1);
};
const delMotor = () => enlaces.filter((e) => MOTOR.has(e.o.t) || MOTOR.has(e.d.t));
function recogerMotor() {
  guarda.enlaces = delMotor();
  for (const e of guarda.enlaces) {
    for (const n of [e.o, e.d]) {
      sacar(n.vec, otro(e, n));
      sacar(n.enl, e);
    }
    sacar(enlaces, e);
    if (!e.grupo) continue;
    e.grupo.visible = false;
    for (let j = pulsos.length - 1; j >= 0; j--) if (pulsos[j].tr === e.tr) pulsos.splice(j, 1);
  }
  for (const n of guarda.nodos) {
    sacar(nodos, n);
    if (n.grupo) {
      n.grupo.visible = false;
      n.rot.hidden = true;
      n.rotA = 0;
    }
  }
}
function verMotor(v) {
  if (v === guarda.visto || !guarda.nodos.length) return;
  guarda.visto = v;
  guarda.t = 0;
  guarda.dir = v ? 1 : -1;
  if (tour.on) pararTour(true);
  salirFin();
  if (v) {
    for (const n of guarda.nodos)
      if (!nodos.includes(n)) {
        if (!n.grupo) {
          crearNeurona(n);
          crearRotulo(n);
        }
        n.vis = 0;
        n.alfa = n.meta = 1;
        nodos.push(n);
      }
    for (const e of guarda.enlaces)
      if (!enlaces.includes(e)) {
        e.o.vec.push(e.d);
        e.d.vec.push(e.o);
        e.o.enl.push(e);
        e.d.enl.push(e);
        if (!e.grupo) crearAxon(e);
        e.grupo.visible = true;
        crecerAxon(e, 0);
        enlaces.push(e);
      }
  } else {
    if (sel && MOTOR.has(sel.t)) {
      sel = null;
      cerrarTarjeta();
    }
    if (hov && MOTOR.has(hov.t)) hov = null;
    if (MOTOR.has(filtro)) filtro = null;
  }
  brotar(0);
  alCambiarMotor();
  if (v) avisar(T('Así trabaja Atajo por dentro'), 2.6);
}
function alCambiarMotor() {
  medirCasa();
  pintarFiltros();
  marcarFiltros();
  contar();
  refrescar();
  if (!sel && !filtro) volar(casa, 1.6);
}
function brotar(dt) {
  if (!guarda.dir) return;
  guarda.t += QUIETO ? 99 : dt;
  let listo = true;
  guarda.nodos.forEach((n, i) => {
    const u = clamp((guarda.t - i * 0.02) / 0.7, 0, 1);
    if (u < 1) listo = false;
    n.vis = guarda.dir > 0 ? Math.max(n.vis, u) : Math.min(n.vis, 1 - u);
    n.matRama.uniforms.uCrece.value = n.vis;
  });
  for (const e of delMotor()) crecerAxon(e, suave(Math.min(...[e.o, e.d].map((n) => (MOTOR.has(n.t) ? n.vis : 1)))));
  if (!listo) return;
  const seFueron = guarda.dir < 0;
  guarda.dir = 0;
  if (seFueron) {
    recogerMotor();
    alCambiarMotor();
  }
}

/* ---------- Entrada al cerebro ---------- */
function saltarIntro() {
  if (!intro.on) return;
  intro.t = intro.dur;
}
function pasoIntro(dt) {
  const ahora = performance.now();
  if (++intro.cuadros === 4) intro.ini = ahora; // los primeros cuadros preparan la tarjeta gráfica: no cuentan
  const real = intro.ini ? (ahora - intro.ini) / 1000 : 0;
  if (real > 1.6 && (intro.cuadros - 4) / real < 14 && !intro.lenta) {
    intro.lenta = true;
    if (!calidadForzada) ponerCalidad('baja');
    saltarIntro();
  } // equipo lento: la entrada no se queda pegada
  intro.t += dt;
  const u = clamp(intro.t / intro.dur, 0, 1),
    e = ida(u);
  // de afuera del cerebro hasta adentro de la red, girando
  orb.tgt.set(0, lerp(-40, casa.tgt.y, e), 0);
  orb.dist = lerp(2000, casa.dist, e);
  orb.th = lerp(casa.th - 1.25, casa.th, e);
  orb.ph = lerp(1.0, casa.ph, e);
  for (const n of nodos) n.vis = clamp((intro.t - 1.6 - (n.pos.length() / 150) * 1.6) / 0.8, 0, 1);
  for (const e2 of enlaces)
    crecerAxon(e2, clamp((intro.t - 1.9 - (Math.min(e2.o.pos.length(), e2.d.pos.length()) / 150) * 1.6) / 1.1, 0, 1));
  if (u >= 1) terminarIntro();
}
function terminarIntro() {
  intro.on = false;
  raizDoc.classList.remove('entrada');
  for (const n of nodos) {
    n.vis = 1;
    if (n.t !== 'idea') n.matRama.uniforms.uCrece.value = 1;
  }
  for (const e of enlaces) if (!e.cono && e.o.t !== 'idea') crecerAxon(e, 1);
  Object.assign(meta, { tgt: casa.tgt.clone(), dist: casa.dist, th: casa.th, ph: casa.ph });
  Object.assign(orb, { ...meta, tgt: meta.tgt.clone() });
  disparar(yo, 1, null);
  medidor.desde = performance.now() + (intro.lenta ? 300 : 1500);
}

/* ---------- Calidad y cuadros por segundo ---------- */
const medidor = { cuadros: 0, desde: 0, fps: 0, bajos: 0, hist: [] };
function ponerCalidad(c) {
  calidad = c;
  const dpr = c === 'baja' ? Math.min(devicePixelRatio || 1, 1) * 0.75 : Math.min(devicePixelRatio || 1, 1.75);
  if (polvoRef) polvoRef.visible = c !== 'baja';
  renderer.setPixelRatio(dpr);
  renderer.setSize(VW, VH, false);
  if (c === 'alta') {
    if (!composer) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(escena, camara));
      bloom = new UnrealBloomPass(new THREE.Vector2(VW, VH), 0.5, 0.45, 0.5);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
    }
    composer.setPixelRatio(dpr);
    composer.setSize(VW, VH);
  }
  for (const m of matsPuntos) m.uniforms.uEscala.value = (VH * dpr) / (2 * Math.tan((camara.fov * Math.PI) / 360));
}
function medirFps(ahora) {
  if (!medidor.desde || ahora < medidor.desde) {
    medidor.cuadros = 0;
    return;
  }
  medidor.cuadros++;
  const pas = ahora - medidor.desde;
  if (pas >= 2000) {
    medidor.fps = (medidor.cuadros * 1000) / pas;
    medidor.hist.push(Math.round(medidor.fps));
    if (medidor.hist.length > 30) medidor.hist.shift();
    medidor.cuadros = 0;
    medidor.desde = ahora;
    if (calidad === 'alta' && !calidadForzada && medidor.fps < 28) {
      if (++medidor.bajos >= 2) {
        medidor.bajos = 0;
        ponerCalidad('baja');
        avisar(T('Calidad baja: más fluida en este equipo'), 3);
      }
    } else if (calidad === 'baja' && medidor.fps < 12) {
      if (++medidor.bajos >= 2) aPlana('lento');
    } else medidor.bajos = 0;
  }
}
document.addEventListener('visibilitychange', () => {
  if (medidor.desde) medidor.desde = performance.now() + 800;
}); // volver de otra pestaña no cuenta como lentitud
// Abajo caben los filtros y las ayudas; si se cruzan, las ayudas de teclado pasan al panel de "?"
function acomodarPie() {
  const raiz = document.documentElement,
    a = $('#ayuda');
  raiz.classList.remove('apretado');
  if (!a.offsetWidth) return;
  const A = a.getBoundingClientRect(),
    choca = [...$('#filtros').querySelectorAll('button')].some((b) => {
      const r = b.getBoundingClientRect();
      return r.right > A.left - 14 && r.bottom > A.top;
    });
  raiz.classList.toggle('apretado', choca);
}
function medir() {
  VW = innerWidth;
  VH = innerHeight;
  camara.aspect = VW / VH;
  camara.updateProjectionMatrix();
  medirCasa();
  ponerCalidad(calidad);
  medirRotulos();
  acomodarPie();
  if (tarjetaAbierta)
    desvioMeta = VW > 820 ? (tarjeta.offsetWidth + parseFloat(getComputedStyle(tarjeta).right)) / 2 : 0;
}

/* ---------- Cuadro ---------- */
let tPrev = 0,
  tAmb = 1.2,
  tChispa = 0,
  tDend = 0,
  tLatido = 0;
function cuadro(ms) {
  const t = ms / 1000,
    dt = clamp(t - tPrev, 0, 0.1);
  tPrev = t;
  U.uT.value = t;
  if (intro.on) pasoIntro(dt);
  moverCamara(dt);
  // la corteza se ve desde afuera y se vuelve una membrana tenue al entrar
  const dc = camara.position.length();
  if (corteza) {
    const afuera = suave(clamp((dc - 380) / 700, 0, 1));
    matCorteza.uniforms.uOp.value = 0.35 + 0.65 * afuera;
    matCorteza.side = dc > 520 ? THREE.FrontSide : THREE.BackSide;
  }
  U.uNiebla.value = NIEBLA * (intro.on ? lerp(1, 0.55, clamp((dc - 500) / 1500, 0, 1)) : 1);
  const ka = QUIETO ? 1 : 1 - Math.exp(-dt * 7);
  for (const n of nodos) {
    n.alfa += (n.meta - n.alfa) * ka;
    n.flash *= Math.exp(-dt * 2.4);
    n.latido = (n.latido || 0) * Math.exp(-dt * 6);
    if (n.ola > 0 && (n.ola -= dt) <= 0) {
      n.flash = 1;
      n.latido = 1;
      pulsoDendrita(n, true);
    }
    const v = n.vis,
      vivo = v > 0.001;
    n.grupo.visible = vivo;
    if (!vivo) continue;
    const late = QUIETO ? 0 : Math.sin(t * 1.3 + n.r * 7) * 0.015 + n.latido * 0.09;
    n.matSoma.uniforms.uAlfa.value = clamp(n.alfa * Math.min(1, v * 1.4), 0, 1);
    n.matSoma.uniforms.uFlash.value = n.flash;
    n.matSoma.uniforms.uEsc.value = 1 + late;
    if (n.heroe)
      n.heroe.scale.setScalar(
        n.heroe.userData.k * (1 + late * 0.5) * (n.t === 'idea' ? clamp(n.escala ?? 1, 0.01, 1) : 1),
      );
    n.matRama.uniforms.uAlfa.value = n.alfa * v;
    n.matRama.uniforms.uFlash.value = n.flash;
    n.matRama.uniforms.uMece.value = QUIETO ? 0 : n.r * 0.1;
    n.matNucleo.uniforms.uAlfa.value = clamp(n.alfa * Math.min(1, v * 1.4), 0, 1);
    n.matNucleo.uniforms.uFlash.value = n.flash;
    n.nucleo.scale.setScalar((n.escala ?? 1) * (1 + late * 1.5) * (n.kNuc || 1));
    const crece = n.matRama.uniforms.uCrece.value;
    for (const pu of [n.espinas, n.chispas]) {
      pu.material.uniforms.uMece.value = n.matRama.uniforms.uMece.value;
      pu.material.uniforms.uAlfaG.value = n.alfa * v * crece;
    }
    n.organelos.material.uniforms.uAlfaG.value = n.alfa * v * (n.escala ?? 1);
    if (!n.esIdeaCreciendo && n.t !== 'idea' && intro.on) n.matRama.uniforms.uCrece.value = v;
  }
  for (const e of enlaces) {
    e.alfa += (e.meta - e.alfa) * ka;
    const al = e.alfa * Math.min(e.o.alfa + 0.3, e.d.alfa + 0.3, 1);
    e.mat.uniforms.uAlfa.value = al;
    e.matMie.uniforms.uAlfa.value = al * 0.9;
    e.matBot.uniforms.uAlfa.value = al;
    e.vesiculas.material.uniforms.uAlfaG.value = al * (e.mat.uniforms.uCrece.value >= 1 ? 1 : 0);
  }
  crecerNacimientos(dt);
  retirar(dt);
  brotar(dt);
  // actividad espontánea: el cerebro está vivo
  if (!QUIETO && !intro.on) {
    tAmb -= dt;
    if (tAmb <= 0) {
      tAmb = 2.2 + Math.random() * 1.6;
      disparar(yo, 0, null);
    }
    tChispa -= dt;
    if (tChispa <= 0) {
      tChispa = 0.25 + Math.random() * 0.4;
      const e = enlaces[Math.floor(Math.random() * enlaces.length)];
      if (e && e.mat.uniforms.uCrece.value >= 1) pulsoAxon(e, Math.random() < 0.5 ? e.o : e.d, { alfa: 0.8 });
    }
    tDend -= dt;
    if (tDend <= 0) {
      tDend = 0.2 + Math.random() * 0.3;
      const n = nodos[Math.floor(Math.random() * nodos.length)];
      pulsoDendrita(n, false);
    }
    const act = hov || sel;
    if (act) {
      tLatido -= dt;
      if (tLatido <= 0) {
        tLatido = hov ? 1.1 : 2.3;
        act.enl.forEach((e, i) => pulsoAxon(e, act, { demora: i * 0.04, alfa: 1 }));
        for (let i = 0; i < 4; i++) pulsoDendrita(act, true, i * 0.1);
      }
    }
  }
  if (tour.on && !tour.pausa) {
    tour.t += dt;
    $('#avance').style.width = clamp((tour.t / tour.dur) * 100, 0, 100) + '%';
    if (tour.t >= tour.dur) pasoTour(1);
  }
  if (fin && MURAL) {
    finT += dt;
    if (finT > 14) iniciarTour();
  }
  pintarHalos();
  pintarImpulsos(dt);
  if (calidad === 'alta' && composer) composer.render();
  else renderer.render(escena, camara);
  pintarRotulos(dt);
  medirFps(performance.now());
  requestAnimationFrame(cuadro);
}

/* ---------- Ratón, rueda y teclado ---------- */
const ray = new THREE.Raycaster(),
  _m = new THREE.Vector2();
function bajo(px, py) {
  _m.set((px / VW) * 2 - 1, -(py / VH) * 2 + 1);
  ray.setFromCamera(_m, camara);
  let mejor = null,
    dm = 1e9;
  for (const n of nodos) {
    if (n.vis < 0.5 || n.alfa < 0.2) continue;
    const tol = n.r * 1.7 + 1.2;
    if (ray.ray.distanceSqToPoint(n.pos) <= tol * tol) {
      const d = ray.ray.origin.distanceTo(n.pos);
      if (d < dm) {
        dm = d;
        mejor = n;
      }
    }
  }
  return mejor;
}
let arrastre = null;
lienzo.addEventListener('pointerdown', (ev) => {
  alternarAyuda(false);
  arrastre = { x: ev.clientX, y: ev.clientY, movio: false };
  lienzo.setPointerCapture(ev.pointerId);
});
lienzo.addEventListener('pointermove', (ev) => {
  if (arrastre) {
    const dx = ev.clientX - arrastre.x,
      dy = ev.clientY - arrastre.y;
    if (!arrastre.movio && Math.hypot(dx, dy) > 6) {
      arrastre.movio = true;
      lienzo.classList.add('agarra');
      if (tour.on) {
        tour.pausa = true;
        pintarTour();
      }
      if (intro.on) saltarIntro();
    }
    if (arrastre.movio) {
      if (vuelo) {
        Object.assign(meta, { ...orb, tgt: orb.tgt.clone() });
        vuelo = null;
      }
      meta.th += (ev.clientX - (arrastre.ux ?? arrastre.x)) * 0.005;
      meta.ph = clamp(meta.ph - (ev.clientY - (arrastre.uy ?? arrastre.y)) * 0.005, 0.2, Math.PI - 0.2);
      arrastre.ux = ev.clientX;
      arrastre.uy = ev.clientY;
      interaccion = 4;
    }
    return;
  }
  if (ev.pointerType === 'touch' || intro.on) return;
  const n = bajo(ev.clientX, ev.clientY) || foc;
  if (n !== hov) {
    hov = n;
    tLatido = 0;
    lienzo.classList.toggle('mano', !!n);
    refrescar();
  }
});
lienzo.addEventListener('pointerup', (ev) => {
  const a = arrastre;
  arrastre = null;
  lienzo.classList.remove('agarra');
  if (!a || a.movio) return;
  if (intro.on) {
    saltarIntro();
    return;
  }
  const n = bajo(ev.clientX, ev.clientY);
  if (n) seleccionar(n);
  else if (sel) {
    if (tour.on) pararTour();
    else soltar();
  } else if (fin) {
    salirFin();
    volar(casa);
  }
  campo.blur();
});
lienzo.addEventListener('pointerleave', () => {
  if (hov && hov !== foc) {
    hov = null;
    lienzo.classList.remove('mano');
    refrescar();
  }
});
lienzo.addEventListener(
  'wheel',
  (ev) => {
    ev.preventDefault();
    if (intro.on) {
      saltarIntro();
      return;
    }
    if (vuelo) {
      Object.assign(meta, { ...orb, tgt: orb.tgt.clone() });
      vuelo = null;
    }
    meta.dist = clamp(meta.dist * Math.exp(ev.deltaY * 0.0012), 14, casa.dist * 2);
    interaccion = 4;
  },
  { passive: false },
);
lienzo.addEventListener('dblclick', (ev) => {
  if (!bajo(ev.clientX, ev.clientY)) {
    filtro = null;
    soltar();
  }
});
const cajaIdea = $('#idea'),
  campoIdea = $('#idea-nombre');
function abrirIdea() {
  if (intro.on) saltarIntro();
  cajaIdea.hidden = false;
  campoIdea.value = '';
  campoIdea.focus();
}
function cerrarIdea() {
  cajaIdea.hidden = true;
  campoIdea.blur();
}
$('#nueva').addEventListener('click', () => {
  if (cajaIdea.hidden) abrirIdea();
  else cerrarIdea();
});
cajaIdea.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const v = campoIdea.value.trim();
  cerrarIdea();
  nacer(v || null);
});
addEventListener('keydown', (ev) => {
  if (intro.on && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
    saltarIntro();
    if (ev.key === ' ') ev.preventDefault();
    return;
  }
  const enCampo = ev.target === campo,
    enIdea = ev.target === campoIdea;
  if (enIdea) {
    if (ev.key === 'Escape') cerrarIdea();
    return;
  }
  if (ev.key === 'Escape') {
    if (ayudaAbierta) alternarAyuda(false);
    else if (fin) {
      salirFin();
      volar(casa);
    } else if (tour.on) pararTour();
    else if (enCampo && campo.value) {
      limpiarBusqueda();
      refrescar();
      volar(casa);
    } else if (sel) soltar();
    else if (filtro) filtrar(null);
    else volar(casa);
    campo.blur();
    return;
  }
  if (enCampo) {
    if (ev.key === 'Enter' && encontrados.length) {
      const n = encontrados[0];
      limpiarBusqueda();
      campo.blur();
      seleccionar(n);
    }
    return;
  }
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const enBoton = ev.target instanceof Element && ev.target.matches('button, a') && ev.target.matches(':focus-visible');
  if (ev.key === ' ') {
    if (enBoton) return;
    ev.preventDefault();
    if (!tour.on) iniciarTour();
    else {
      tour.pausa = !tour.pausa;
      pintarTour();
    }
  } else if (/^[1-9]$/.test(ev.key)) {
    const n = principales[+ev.key - 1];
    if (n) seleccionar(n);
  } else if (ev.key === '0' || ev.key === 'Home') {
    if (tour.on) pararTour(true);
    filtro = null;
    marcarFiltros();
    soltar();
  } else if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
    const d = ev.key === 'ArrowRight' ? 1 : -1;
    if (tour.on) pasoTour(d);
    else if (ruta.length) {
      const i = sel ? ruta.indexOf(sel) : d > 0 ? -1 : 0;
      seleccionar(ruta[(i + d + ruta.length) % ruta.length]);
    }
  } else if (ev.key === '/') {
    ev.preventDefault();
    salirFin();
    alternarAyuda(false);
    campo.focus();
  } else if (ev.key === '?' || ev.key === 'h' || ev.key === 'H') {
    if (fin) {
      salirFin();
      volar(casa);
    }
    alternarAyuda();
  } else if (ev.key === 'p' || ev.key === 'P') proyector();
  else if (ev.key === 'n' || ev.key === 'N') {
    ev.preventDefault();
    abrirIdea();
  } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && tarjetaAbierta && sel && sel.t === 'idea') {
    ev.preventDefault();
    quitarIdea(sel);
  } else if (ev.key === 'v' || ev.key === 'V') alternarTodo();
  else if (ev.key === 'f' || ev.key === 'F') {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  }
});

/* ---------- Arranque ---------- */
/** Cuántas neuronas hay a la vista: el cierre del recorrido y la lista para quien no ve el dibujo. */
function contar() {
  $('#c-total').textContent = T('{n} neuronas conectadas', { n: nodos.length });
  $('#c-cifras').replaceChildren();
  $('#indice').replaceChildren();
  for (const [tipo, t] of Object.entries(TIPOS)) {
    const c = nodos.filter((n) => n.t === tipo).length;
    if (!c || tipo === 'persona') continue;
    const s = document.createElement('span'),
      i = document.createElement('i');
    i.className = 'punto';
    i.style.setProperty('--c', t.c);
    s.append(i, c + ' ' + T(c === 1 ? t.uno : t.varios));
    $('#c-cifras').append(s);
  }
  for (const n of nodos) {
    const li = document.createElement('li'),
      b = document.createElement('button');
    b.type = 'button';
    b.textContent = T(TIPOS[n.t].uno) + ': ' + n.nombre;
    b.addEventListener('click', () => seleccionar(n));
    b.addEventListener('focus', () => {
      if (!b.matches(':focus-visible')) return;
      foc = hov = n;
      tLatido = 0;
      refrescar();
    });
    b.addEventListener('blur', () => {
      if (foc !== n) return;
      foc = null;
      if (hov === n) hov = null;
      refrescar();
    });
    li.append(b);
    $('#indice').append(li);
  }
}
async function iniciar() {
  document.title = RED.titulo || document.title;
  $('#titulo').textContent = RED.titulo || T('Mi red');
  $('#quien').textContent = yo.nombre + (yo.rol ? ' · ' + yo.rol : '');
  // Red pequeña: una línea dice qué se ve y cómo crece ("nota" en el JSON la cambia; vacía la quita)
  const nota =
    typeof RED.nota === 'string'
      ? RED.nota
      : nodos.filter((n) => n.nivel === 1 && !MOTOR.has(n.t)).length <= 10
        ? T(
            'Tú al centro; alrededor, tus metas, tu gente y tus documentos. Cada cosa que trabajas aquí suma una neurona.',
          )
        : '';
  $('#nota').textContent = nota;
  $('#nota').hidden = !nota;
  $('#a-plana').hidden = !window.PLANA;
  if (window.PLANA) $('#a-plana').href = window.PLANA;
  const nP = principales.length;
  $('#a-rango').textContent = $('#t-rango').textContent = nP > 1 ? T('1 a {n}', { n: nP }) : '1';
  $('#a-num').hidden = $('#t-num').hidden = $('#t-numd').hidden = !nP;
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('800 24px "Bricolage Grotesque"'),
        document.fonts.load('600 16px "Geist Mono"'),
      ]),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch (_) {
    /* fuente del sistema */
  }
  disponer();
  guarda.nodos = nodos.filter((n) => MOTOR.has(n.t));
  guarda.boton = RED.motor === false && guarda.nodos.length > 0;
  if (guarda.boton && !Q.has('todo')) {
    recogerMotor();
    guarda.visto = false;
  } // la red ya tiene vida propia: lo de Atajo espera su botón
  // modelos propios (opcional): viajan dentro del HTML; si alguno no carga, esa pieza sale por código
  const MOD = window.MODELOS || {},
    propio = async (que, hacer) => {
      try {
        return await hacer();
      } catch (e) {
        console.warn('Modelo propio sin cargar (' + que + '): se dibuja por código.', e.message);
        return null;
      }
    };
  for (const b64 of MOD.neuronas || []) {
    const g = await propio('neurona', () => cargarGlb(b64, false));
    if (g) {
      g.computeBoundingSphere();
      geoNeuronas.push(g);
    }
  }
  if (MOD.boton)
    geoBoton = await propio('boton', async () => {
      const g = await cargarGlb(MOD.boton);
      g.computeBoundingSphere();
      const k = 1 / g.boundingSphere.radius;
      g.scale(k, k, k);
      g.computeBoundingBox();
      g.translate(0, -g.boundingBox.min.y, 0);
      g.setAttribute('aU', new THREE.InstancedBufferAttribute(new Float32Array([1]), 1));
      return g;
    });
  for (const n of nodos) crearNeurona(n);
  for (const e of enlaces) crearAxon(e);
  fondoYTejido();
  crearHalos();
  crearImpulsos();
  const deModelo =
    MOD.cerebro &&
    (await propio('cerebro', async () => {
      // el eje largo (frente a nuca) queda en X
      const g = await cargarGlb(MOD.cerebro);
      g.computeBoundingBox();
      const s = g.boundingBox.getSize(V());
      if (s.z > s.x) g.rotateY(Math.PI / 2);
      const k = TAM_CEREBRO / Math.max(s.x, s.y, s.z);
      g.scale(k, k, k);
      return ponerHuecos(g);
    }));
  let forjado = null;
  if (!deModelo && window.CEREBRO)
    try {
      forjado = await leerCerebro(window.CEREBRO);
    } catch (e) {
      console.warn('El cerebro no se pudo leer: se usa la corteza sencilla.', e.message);
    }
  matCorteza.uniforms.uCisura.value = !deModelo && forjado ? TAM_CEREBRO : 0;
  ponerCorteza(deModelo || forjado || cortezaSencilla());
  medir();
  for (const n of nodos) crearRotulo(n);
  pintarFiltros();
  refrescar();
  Object.assign(meta, { tgt: casa.tgt.clone(), dist: casa.dist, th: casa.th, ph: casa.ph });
  Object.assign(orb, { ...meta, tgt: meta.tgt.clone() });
  raizDoc.classList.toggle('entrada', intro.on);
  if (intro.on) {
    for (const e of enlaces) crecerAxon(e, 0);
  } else {
    for (const n of nodos) n.vis = 1;
    medidor.desde = performance.now() + 1500;
  }
  contar();
  addEventListener('resize', medir);
  window.__red = {
    lista: true,
    principales: principales.map((n) => n.id),
    ruta: ruta.map((n) => n.id),
    get estado() {
      return {
        sel: sel && sel.id,
        hov: hov && hov.id,
        filtro,
        recorrido: tour.on,
        pausa: tour.pausa,
        paso: tour.i,
        fin,
        proyector: PROY,
        ayuda: ayudaAbierta,
        demo: demo.estado,
        intro: intro.on,
        calidad,
        fps: Math.round(medidor.fps),
        historial: medidor.hist.slice(),
        ideas: nIdeas,
        naciendo: nacimientos.length,
        retirando: retiros.length,
        verTodo,
        segundo: nodos.filter((n) => n.nivel === 2).length,
        neuronas: nodos.length,
        enlaces: enlaces.length,
        motor: guarda.visto,
        conBoton: guarda.boton,
        brotando: guarda.dir !== 0,
        pulsos: pulsos.length,
        cerebro: deModelo ? 'modelo' : forjado ? 'forjado' : 'sencillo',
        modelos: geoNeuronas.length,
      };
    },
    pos(id) {
      const n = porId.get(id);
      if (!n) return null;
      _v.copy(n.pos).project(camara);
      return { x: ((_v.x + 1) / 2) * VW, y: ((1 - _v.y) / 2) * VH };
    },
    quieta() {
      return !vuelo && !intro.on && orb.tgt.distanceTo(meta.tgt) < 0.3 && Math.abs(orb.dist - meta.dist) < 0.5;
    },
    seleccionar(id) {
      seleccionar(porId.get(id));
    },
    saltarIntro,
    verMotor,
    quitar: (id) => quitarIdea(porId.get(id)),
    get saltos() {
      return saltos;
    },
    verTodo: (v) => alternarTodo(v),
    existe: (id) => porId.has(id),
    vecinos: (id) => (porId.get(id) || { vec: [] }).vec.map((v) => v.id),
    nacer: (nombre) => nacer(nombre).id,
    calidad: (c) => ponerCalidad(c),
    afines: (nombre) => afines(nombre, {}).map((n) => n.id),
  };
  requestAnimationFrame((ms) => {
    cuadro(ms);
    raizDoc.classList.add('lista');
  }); // con el primer cuadro ya dibujado se va el letrero de carga
}
iniciar().catch((e) => {
  console.error(e);
  if (!aPlana('error')) noSePudo();
});
