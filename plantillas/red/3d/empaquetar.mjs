#!/usr/bin/env node
// Une el motor 3D y three.js en un solo archivo: ../plantilla/red3d.min.js. Solo para quien mantiene el kit.
// Uso (en esta carpeta):  npm install && node empaquetar.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const aqui = dirname(fileURLToPath(import.meta.url));
/** Huella de las fuentes: queda en la primera línea del paquete y una prueba del kit revisa que esté al día. */
const huella = createHash('sha256')
  .update(
    ['entrada.js', 'equipo.js', 'red3d.js']
      .map((f) => readFileSync(join(aqui, f), 'utf8').replace(/\r\n/g, '\n'))
      .join('\n'),
  )
  .digest('hex')
  .slice(0, 16);
const licencia = readFileSync(join(aqui, 'LICENCIA-three.txt'), 'utf8').replace(/\r\n/g, '\n').trim();
const r = await build({
  entryPoints: [join(aqui, 'entrada.js')],
  bundle: true,
  format: 'iife',
  minify: true,
  write: false,
  target: 'es2020',
  legalComments: 'none',
  charset: 'utf8',
  banner: {
    js: `/* Atajo, red 3D. Generado por plantillas/red/3d/empaquetar.mjs: no editar a mano. fuente:${huella}\n\nIncluye three.js:\n${licencia}\n*/`,
  },
});
const salida = join(aqui, '..', 'plantilla', 'red3d.min.js');
writeFileSync(salida, r.outputFiles[0].text);
console.log(`Paquete: ${(r.outputFiles[0].text.length / 1024).toFixed(0)} KB en ${salida} (fuente ${huella})`);
