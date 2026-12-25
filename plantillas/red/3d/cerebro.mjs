#!/usr/bin/env node
// Forja el cerebro de la entrada de la red 3D. Todo sale de este código: ni modelos ni escaneos de terceros.
//
//   1. Forma: lóbulos, cerebelo y tronco como elipsoides unidos (un campo de distancia).
//   2. Malla: "surface nets" sobre una rejilla fina.
//   3. Pliegues: un patrón de Turing (se activa cerca, se inhibe lejos) corre sobre la malla y marca los surcos.
//   4. Archivo: posiciones y triángulos por diferencias, en planos de bytes con gzip. Lo lee leerCerebro() en red3d.js.
//
// Uso (solo quien mantiene el kit):  node cerebro.mjs [salida.bin] [--celda 0.0085]
// La semilla es fija: el mismo código da siempre el mismo cerebro. Sin dependencias.
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const iCelda = args.indexOf('--celda');
const H = iCelda >= 0 ? +args[iCelda + 1] : 0.0085;
const salida =
  args.find((a, i) => !a.startsWith('--') && (iCelda < 0 || i !== iCelda + 1)) ||
  join(dirname(fileURLToPath(import.meta.url)), '..', 'plantilla', 'cerebro.bin');

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const escalon = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
let azar = 20261222;
const R = () => {
  azar = (azar + 0x6d2b79f5) | 0;
  let t = azar;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/* ---------- 1. Forma ---------- */
// x: frente (+) a nuca (-) · y: arriba · z: lado. El largo del cerebro es casi 1.
const unir = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return b + (a - b) * h - k * h * (1 - h);
};
const cortar = (a, b, k) => -unir(-a, -b, k);
function elipsoide(x, y, z, cx, cy, cz, rx, ry, rz, giro = 0) {
  x -= cx;
  y -= cy;
  z -= cz;
  if (giro) {
    const c = Math.cos(giro),
      s = Math.sin(giro),
      x2 = x * c + y * s;
    y = -x * s + y * c;
    x = x2;
  }
  const a = Math.hypot(x / rx, y / ry, z / rz),
    b = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return b < 1e-9 ? -Math.min(rx, ry, rz) : (a * (a - 1)) / b;
}
function hemisferio(x, y, z) {
  let d = elipsoide(x, y, z, 0.205, 0.06, 0.1, 0.28, 0.235, 0.23); // frontal
  d = unir(d, elipsoide(x, y, z, 0.27, -0.045, 0.085, 0.185, 0.1, 0.165), 0.07); // base del frontal
  d = unir(d, elipsoide(x, y, z, -0.075, 0.098, 0.105, 0.31, 0.248, 0.272), 0.12); // parietal
  d = unir(d, elipsoide(x, y, z, -0.32, 0, 0.085, 0.183, 0.178, 0.19), 0.1); // occipital
  // temporal: separado del frontal por una cisura honda que se cierra hacia atrás
  const k = 0.01 + 0.085 * escalon(-0.02, -0.22, x);
  d = unir(d, elipsoide(x, y, z, 0.025, -0.178, 0.238, 0.25, 0.088, 0.118, 0.2), k);
  return unir(cortar(d, 0.0125 - z, 0.02), d + 0.05, 0.02); // la ranura entre los dos hemisferios, de poca hondura
}
function cerebelo(x, y, z) {
  return elipsoide(x, y, z, -0.285, -0.262, 0.095, 0.16, 0.102, 0.158);
}
function tronco(x, y, z) {
  const ax = -0.07,
    ay = -0.14,
    bx = -0.15,
    by = -0.5;
  const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1);
  const d = Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t, z) - (0.066 - 0.02 * t);
  return unir(d, elipsoide(x, y, z, -0.06, -0.265, 0, 0.075, 0.08, 0.088), 0.035);
}
// distancia a todo el cerebro y qué parte manda en ese punto (0 corteza, 1 cerebelo, 2 tronco)
function forma(x, y, z) {
  const w = Math.abs(z),
    h = hemisferio(x, y, w),
    c = cerebelo(x, y, w),
    t = tronco(x, y, z);
  const abajo = unir(c, t, 0.02);
  return { d: unir(h, abajo, 0.01), parte: h <= abajo ? 0 : c <= t ? 1 : 2 };
}

/* ---------- 2. Malla (surface nets) ---------- */
function mallar() {
  const min = [-0.54, -0.59, -0.43],
    n = [Math.ceil(1.08 / H), Math.ceil(0.96 / H), Math.ceil(0.86 / H)];
  const [nx, ny, nz] = n,
    paso = [1, nx + 1, (nx + 1) * (ny + 1)],
    campo = new Float32Array((nx + 1) * (ny + 1) * (nz + 1));
  for (let k = 0, i = 0; k <= nz; k++)
    for (let j = 0; j <= ny; j++)
      for (let l = 0; l <= nx; l++, i++) campo[i] = forma(min[0] + l * H, min[1] + j * H, min[2] + k * H).d;
  const donde = new Int32Array(campo.length).fill(-1),
    pos = [],
    tri = [];
  const ARISTAS = [];
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) ARISTAS.push([a, a | b]);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let l = 0; l < nx; l++) {
        const i = l + j * paso[1] + k * paso[2],
          v = [];
        for (let e = 0; e < 8; e++) v.push(campo[i + (e & 1) + ((e >> 1) & 1) * paso[1] + ((e >> 2) & 1) * paso[2]]);
        const dentro = v.filter((q) => q < 0).length;
        if (!dentro || dentro === 8) continue;
        const p = [0, 0, 0];
        let cruces = 0;
        for (const [a, b] of ARISTAS) {
          if (v[a] < 0 === v[b] < 0) continue;
          const t = v[a] / (v[a] - v[b]);
          cruces++;
          for (let e = 0; e < 3; e++) {
            const va = (a >> e) & 1,
              vb = (b >> e) & 1;
            p[e] += va + (vb - va) * t;
          }
        }
        donde[i] = pos.length / 3;
        pos.push(min[0] + (l + p[0] / cruces) * H, min[1] + (j + p[1] / cruces) * H, min[2] + (k + p[2] / cruces) * H);
      }
  // cada arista de la rejilla que cruza la superficie une cuatro celdas
  for (let k = 1; k < nz; k++)
    for (let j = 1; j < ny; j++)
      for (let l = 1; l < nx; l++) {
        const i = l + j * paso[1] + k * paso[2],
          a = campo[i] < 0;
        for (let e = 0; e < 3; e++) {
          if (a === campo[i + paso[e]] < 0) continue;
          const u = paso[(e + 1) % 3],
            w = paso[(e + 2) % 3],
            q = [donde[i - u - w], donde[i - w], donde[i], donde[i - u]];
          if (q.some((x) => x < 0)) continue;
          if (a) tri.push(q[0], q[1], q[2], q[0], q[2], q[3]);
          else tri.push(q[0], q[2], q[1], q[0], q[3], q[2]);
        }
      }
  return { pos: Float32Array.from(pos), tri: Uint32Array.from(tri) };
}
function vecinos(nV, tri) {
  const v = Array.from({ length: nV }, () => new Set());
  for (let i = 0; i < tri.length; i += 3)
    for (let e = 0; e < 3; e++) {
      const a = tri[i + e],
        b = tri[i + ((e + 1) % 3)];
      v[a].add(b);
      v[b].add(a);
    }
  const ini = new Uint32Array(nV + 1);
  for (let i = 0; i < nV; i++) ini[i + 1] = ini[i] + v[i].size;
  const lista = new Uint32Array(ini[nV]);
  let q = 0;
  for (const s of v) for (const x of s) lista[q++] = x;
  return { ini, lista };
}
const difuminar = (u, V, vueltas, fuerza = 0.7) => {
  let a = u,
    b = new Float32Array(u.length);
  for (let it = 0; it < vueltas; it++) {
    for (let i = 0; i < a.length; i++) {
      let s = 0;
      for (let k = V.ini[i]; k < V.ini[i + 1]; k++) s += a[V.lista[k]];
      b[i] = a[i] + (s / (V.ini[i + 1] - V.ini[i]) - a[i]) * fuerza;
    }
    [a, b] = [b, a === u ? new Float32Array(u.length) : a];
  }
  return a;
};
function normales(pos, tri) {
  const n = new Float32Array(pos.length);
  for (let i = 0; i < tri.length; i += 3) {
    const [a, b, c] = [tri[i] * 3, tri[i + 1] * 3, tri[i + 2] * 3];
    const ux = pos[b] - pos[a],
      uy = pos[b + 1] - pos[a + 1],
      uz = pos[b + 2] - pos[a + 2],
      vx = pos[c] - pos[a],
      vy = pos[c + 1] - pos[a + 1],
      vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    for (const q of [a, b, c]) {
      n[q] += nx;
      n[q + 1] += ny;
      n[q + 2] += nz;
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const L = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= L;
    n[i + 1] /= L;
    n[i + 2] /= L;
  }
  return n;
}
function alisar(pos, V, vueltas) {
  for (let e = 0; e < 3; e++) {
    const c = new Float32Array(pos.length / 3);
    for (let i = 0; i < c.length; i++) c[i] = pos[i * 3 + e];
    const s = difuminar(c, V, vueltas, 0.5);
    for (let i = 0; i < c.length; i++) pos[i * 3 + e] = s[i];
  }
}

/* ---------- 3. Pliegues ---------- */
const { pos, tri } = mallar(),
  nV = pos.length / 3,
  V = vecinos(nV, tri);
alisar(pos, V, 3);
const N = normales(pos, tri);
// el patrón: ruido que se activa a corta distancia y se frena a media distancia hasta volverse laberinto
let u = Float32Array.from({ length: nV }, () => R() * 2 - 1);
const pasos = (v) => Math.max(1, Math.round(v * (0.0095 / H) ** 2)); // el ancho del pliegue no depende de la celda
for (let it = 0; it < 70; it++) {
  const a = difuminar(u, V, pasos(3)),
    b = difuminar(a, V, pasos(11));
  for (let i = 0; i < nV; i++) u[i] = Math.tanh((a[i] - b[i]) * 9 + 0.22);
} // el .22 ensancha los lomos y angosta los surcos
u = difuminar(u, V, pasos(3));
{
  // contraste parejo: todos los surcos quedan igual de hondos y no se cortan a la mitad
  const m = difuminar(u, V, pasos(26)),
    d2 = u.map((v, i) => (v - m[i]) ** 2),
    s = difuminar(d2, V, pasos(26));
  for (let i = 0; i < nV; i++) u[i] = (u[i] - m[i]) / Math.sqrt(s[i] + 1e-4);
}
{
  const orden = Float32Array.from(u).sort(),
    bajo = orden[Math.floor(nV * 0.02)],
    alto = orden[Math.floor(nV * 0.98)];
  for (let i = 0; i < nV; i++) u[i] = clamp((u[i] - bajo) / (alto - bajo), 0, 1);
}
const HONDO = 0.02,
  final = new Float32Array(pos.length);
for (let i = 0; i < nV; i++) {
  const x = pos[i * 3],
    y = pos[i * 3 + 1],
    z = pos[i * 3 + 2],
    w = Math.abs(z),
    h = hemisferio(x, y, w),
    abajo = Math.min(cerebelo(x, y, w), tronco(x, y, z));
  const enCorteza = escalon(0.012, -0.012, h - abajo),
    enCerebelo = (1 - enCorteza) * escalon(0.02, -0.01, cerebelo(x, y, w) - tronco(x, y, z));
  const interna = escalon(0.03, 0.012, w); // la ranura entre hemisferios va casi lisa
  const s = 1 - u[i],
    surco = 1 - Math.sqrt(Math.max(0, 1 - s * s)),
    lomo = u[i]; // lomos redondos que se tocan en un surco angosto
  let dentro = enCorteza * (1 - 0.75 * interna) * (HONDO * surco - 0.006 * lomo);
  // cerebelo: láminas finas y casi paralelas
  const lamina = 0.5 + 0.5 * Math.cos(((y + 0.262 + 0.3 * w * w + 0.1 * (x + 0.285) ** 2) * Math.PI * 2) / 0.034);
  dentro += enCerebelo * 0.009 * lamina * lamina;
  for (let e = 0; e < 3; e++) final[i * 3 + e] = pos[i * 3 + e] - N[i * 3 + e] * dentro;
}
alisar(final, V, 1);

/* ---------- 4. Archivo ---------- */
// cabecera: "ATJ1", vértices, triángulos (uint32), escala (float32); luego planos de bytes con diferencias en zigzag
const q = new Int32Array(final.length),
  escala = 1 / 8000;
for (let i = 0; i < q.length; i++) q[i] = Math.round(final[i] / escala);
const zz = (v) => (v << 1) ^ (v >> 31),
  planos = [];
const plano = (vals) => {
  const b = Buffer.alloc(vals.length * 3);
  vals.forEach((v, i) => {
    b[i] = v & 255;
    b[i + vals.length] = (v >> 8) & 255;
    b[i + vals.length * 2] = (v >> 16) & 255;
  });
  planos.push(b);
};
for (let e = 0; e < 3; e++) {
  let antes = 0;
  const v = new Array(nV);
  for (let i = 0; i < nV; i++) {
    v[i] = zz(q[i * 3 + e] - antes);
    antes = q[i * 3 + e];
  }
  plano(v);
}
for (let e = 0; e < 3; e++) {
  let antes = 0;
  const v = new Array(tri.length / 3);
  for (let i = 0; i < v.length; i++) {
    const t = tri[i * 3 + e] - (e ? tri[i * 3] : antes);
    if (!e) antes = tri[i * 3];
    v[i] = zz(t);
  }
  plano(v);
}
const cab = Buffer.alloc(16);
cab.write('ATJ1', 0, 'latin1');
cab.writeUInt32LE(nV, 4);
cab.writeUInt32LE(tri.length / 3, 8);
cab.writeFloatLE(escala, 12);
const bin = gzipSync(Buffer.concat([cab, ...planos]), { level: 9 });
bin[9] = 255; // el sistema operativo que anota gzip: siempre el mismo, para que el archivo salga idéntico en cualquier equipo
writeFileSync(salida, bin);
console.log(`Cerebro: ${nV} vértices, ${tri.length / 3} triángulos, ${(bin.length / 1024).toFixed(0)} KB en ${salida}`);
