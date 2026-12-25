// Un cuadro QR sin internet ni programas de otros, para pasar algo del computador al celular: la persona apunta la cámara
// y se abre su WhatsApp o su calendario con todo escrito. Lo que dice el cuadro no pasa por ningún servidor.
//
// Norma ISO/IEC 18004: modo de bytes, versiones 1 a 40, corrección L o M. Devuelve una matriz de true (negro) y false.
// La prueba (scripts/pruebas/qr.test.mjs) lo lee de vuelta, le daña una parte y comprueba que se corrige.

import { di } from './idiomas.mjs';

// Por versión (1 a 40): cuántos bytes de corrección lleva cada bloque y en cuántos bloques se parte.
const POR_BLOQUE = {
  L: [
    7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30,
    30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
  ],
  M: [
    10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28,
    28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28,
  ],
};
const BLOQUES = {
  L: [
    1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19,
    20, 21, 22, 24, 25,
  ],
  M: [
    1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33,
    35, 37, 38, 40, 43, 45, 47, 49,
  ],
};
const NIVEL = { L: 1, M: 0 };

/** Los módulos que quedan para datos y corrección, después de los dibujos fijos. */
function libres(v) {
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const guias = Math.floor(v / 7) + 2;
    n -= (25 * guias - 10) * guias - 55;
    if (v >= 7) n -= 36;
  }
  return n;
}
const bytesDeDatos = (v, nivel) => Math.floor(libres(v) / 8) - POR_BLOQUE[nivel][v - 1] * BLOQUES[nivel][v - 1];

// ---------- Corrección de errores (Reed-Solomon sobre GF(256), polinomio 0x11D) ----------

const [EXP, LOG] = [new Uint8Array(512), new Uint8Array(256)];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x = (x << 1) ^ (x & 0x80 ? 0x11d : 0);
}
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const por = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function generador(grado) {
  let g = [1];
  for (let i = 0; i < grado; i++) {
    const n = new Array(g.length + 1).fill(0);
    g.forEach((c, k) => {
      n[k] ^= c;
      n[k + 1] ^= por(c, EXP[i]);
    });
    g = n;
  }
  return g.slice(1);
}
function correccion(datos, gen) {
  const resto = new Array(gen.length).fill(0);
  for (const d of datos) {
    const f = d ^ resto.shift();
    resto.push(0);
    gen.forEach((c, k) => {
      resto[k] ^= por(c, f);
    });
  }
  return resto;
}

/** Los bytes del mensaje ya con cabecera, relleno, corrección y en el orden en que se dibujan. */
function armar(bytes, v, nivel) {
  const caben = bytesDeDatos(v, nivel);
  const bits = [];
  const poner = (valor, largo) => {
    for (let i = largo - 1; i >= 0; i--) bits.push((valor >>> i) & 1);
  };
  poner(0b0100, 4);
  poner(bytes.length, v < 10 ? 8 : 16);
  for (const b of bytes) poner(b, 8);
  poner(0, Math.min(4, caben * 8 - bits.length));
  poner(0, (8 - (bits.length % 8)) % 8);
  const datos = [];
  for (let i = 0; i < bits.length; i += 8) datos.push(bits.slice(i, i + 8).reduce((s, b) => (s << 1) | b, 0));
  for (let relleno = 0xec; datos.length < caben; relleno ^= 0xec ^ 0x11) datos.push(relleno);

  const cuantos = BLOQUES[nivel][v - 1];
  const gen = generador(POR_BLOQUE[nivel][v - 1]);
  const corto = Math.floor(caben / cuantos);
  const largos = caben % cuantos;
  const bloques = [];
  for (let i = 0, k = 0; i < cuantos; i++) {
    const n = corto + (i >= cuantos - largos ? 1 : 0);
    const d = datos.slice(k, k + n);
    k += n;
    bloques.push({ d, c: correccion(d, gen) });
  }
  const salida = [];
  for (let i = 0; i <= corto; i++) for (const b of bloques) if (i < b.d.length) salida.push(b.d[i]);
  for (let i = 0; i < gen.length; i++) for (const b of bloques) salida.push(b.c[i]);
  return salida;
}

// ---------- Dibujo ----------

function guiasDe(v) {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2;
  const paso = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
  return [6, ...Array.from({ length: n - 1 }, (_, i) => v * 4 + 10 - (n - 2 - i) * paso)];
}
const MASCARAS = [
  (x, y) => (x + y) % 2,
  (x, y) => y % 2,
  (x) => x % 3,
  (x, y) => (x + y) % 3,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
  (x, y) => ((x * y) % 2) + ((x * y) % 3),
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2,
];

/** Cuánto le costaría a una cámara leerlo: rachas largas, cuadros de un color, dibujos que parecen una esquina y desbalance. */
function costo(m) {
  const n = m.length;
  let total = 0;
  let negros = 0;
  const ESQUINA = [1, 0, 1, 1, 1, 0, 1];
  for (const ver of [(i, j) => m[i][j], (i, j) => m[j][i]]) {
    for (let i = 0; i < n; i++) {
      for (let j = 0, racha = 1; j < n; j++, racha++) {
        if (j + 1 < n && ver(i, j) === ver(i, j + 1)) continue;
        if (racha >= 5) total += racha - 2;
        racha = 0;
      }
      for (let j = 0; j + 7 <= n; j++) {
        if (!ESQUINA.every((b, k) => ver(i, j + k) === !!b)) continue;
        const claro = (a, b) => {
          for (let k = a; k < b; k++) if (k >= 0 && k < n && ver(i, k)) return false;
          return true;
        };
        if (claro(j - 4, j) || claro(j + 7, j + 11)) total += 40;
      }
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (m[y][x]) negros++;
      if (y + 1 < n && x + 1 < n && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1])
        total += 3;
    }
  }
  return total + 10 * Math.floor(Math.abs((negros * 20) / (n * n) - 10));
}

/** El texto como matriz de true y false. Lanza un error si no cabe en `hasta` (con más de 25 versiones, un celular ya sufre). */
export function qr(texto, { nivel = 'M', hasta = 40 } = {}) {
  const bytes = [...Buffer.from(texto, 'utf8')];
  let v = 1;
  let n = nivel;
  const cabe = () => bytes.length + (v < 10 ? 2 : 3) <= bytesDeDatos(v, n);
  while (v <= hasta && !cabe()) v++;
  if (v > hasta && n === 'M') {
    n = 'L';
    for (v = 1; v <= hasta && !cabe();) v++;
  }
  if (v > hasta) throw new Error(di('es muy largo para un cuadro QR', "it's too long for a QR code"));

  const lado = v * 4 + 17;
  const m = Array.from({ length: lado }, () => new Array(lado).fill(false));
  const fijo = Array.from({ length: lado }, () => new Array(lado).fill(false));
  const poner = (x, y, negro) => {
    if (x < 0 || y < 0 || x >= lado || y >= lado) return;
    m[y][x] = !!negro;
    fijo[y][x] = true;
  };

  for (let i = 0; i < lado; i++) {
    poner(6, i, i % 2 === 0);
    poner(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [lado - 4, 3],
    [3, lado - 4],
  ]) {
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const r = Math.max(Math.abs(dx), Math.abs(dy));
        poner(cx + dx, cy + dy, r !== 2 && r !== 4);
      }
  }
  const guias = guiasDe(v);
  guias.forEach((y, i) =>
    guias.forEach((x, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === guias.length - 1) || (i === guias.length - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) poner(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }),
  );
  const formato = (mascara) => {
    const dato = (NIVEL[n] << 3) | mascara;
    let resto = dato;
    for (let i = 0; i < 10; i++) resto = (resto << 1) ^ ((resto >>> 9) * 0x537);
    const b = ((dato << 10) | resto) ^ 0x5412;
    const bit = (i) => (b >>> i) & 1;
    for (let i = 0; i <= 5; i++) poner(8, i, bit(i));
    poner(8, 7, bit(6));
    poner(8, 8, bit(7));
    poner(7, 8, bit(8));
    for (let i = 9; i < 15; i++) poner(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) poner(lado - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) poner(8, lado - 15 + i, bit(i));
    poner(8, lado - 8, true);
  };
  formato(0);
  if (v >= 7) {
    let resto = v;
    for (let i = 0; i < 12; i++) resto = (resto << 1) ^ ((resto >>> 11) * 0x1f25);
    const b = (v << 12) | resto;
    for (let i = 0; i < 18; i++) {
      const [x, y] = [lado - 11 + (i % 3), Math.floor(i / 3)];
      poner(x, y, (b >>> i) & 1);
      poner(y, x, (b >>> i) & 1);
    }
  }

  const datos = armar(bytes, v, n);
  let k = 0;
  for (let der = lado - 1; der >= 1; der -= 2) {
    if (der === 6) der = 5;
    for (let i = 0; i < lado; i++) {
      const y = ((der + 1) & 2) === 0 ? lado - 1 - i : i;
      for (const x of [der, der - 1]) {
        if (fijo[y][x]) continue;
        if (k < datos.length * 8) m[y][x] = !!((datos[k >>> 3] >>> (7 - (k & 7))) & 1);
        k++;
      }
    }
  }

  const con = (mascara) =>
    m.map((fila, y) => fila.map((negro, x) => (fijo[y][x] ? negro : negro !== (MASCARAS[mascara](x, y) === 0))));
  let mejor = null;
  for (let mascara = 0; mascara < 8; mascara++) {
    formato(mascara);
    const hecho = con(mascara);
    const c = costo(hecho);
    if (!mejor || c < mejor.c) mejor = { c, hecho };
  }
  return mejor.hecho;
}

/** La misma matriz como un trazo de SVG, con el borde blanco de 4 que necesita la cámara: { lado, d }. */
export function comoTrazo(matriz) {
  const d = [];
  matriz.forEach((fila, y) => {
    for (let x = 0; x < fila.length; x++) {
      if (!fila[x]) continue;
      let largo = 1;
      while (fila[x + largo]) largo++;
      d.push(`M${x + 4} ${y + 4}h${largo}v1h-${largo}z`);
      x += largo;
    }
  });
  return { lado: matriz.length + 8, d: d.join('') };
}
