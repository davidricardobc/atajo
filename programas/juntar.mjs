// Arma la carpeta que se publica como evidencia: las respuestas de cada prueba, los programas con que se midió y las personas con sus archivos.
//   node comparar/juntar.mjs <salida> <nombre=sello=SEMANA> …      p. ej.  examen=g1=nuevas primera=f1=todas
// Las personas de una prueba solo se copian cuando esa prueba ya corrió: antes, abrirlas dañaría el examen.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, GENTE_EN } from './donde.mjs';

const [salida, ...pruebas] = process.argv.slice(2);
if (!salida || !pruebas.length) throw new Error('falta la salida o las pruebas: node comparar/juntar.mjs <salida> examen=g1=nuevas primera=f1=todas');
const aqui = path.dirname(fileURLToPath(import.meta.url));
const TANDAS = { todas: [1, 2, 3], nuevas: [4, 5] };
const TITULO = { examen: 'El examen final: ocho personas que nadie había visto', primera: 'La comparación grande: catorce personas' };
// Las rutas de este computador no le sirven a nadie
const limpio = (t) => t.replace(/[A-Za-z]:\\\\?CODEX\\[^\s"']*python(?:\.exe)?/gi, 'python').replace(/[A-Za-z]:[\\/]+CODEX[\\/][^\s`"'<>|)\]]*/gi, '…');
const copiar = (de, a) => {
  if (fs.statSync(de).isDirectory()) { fs.mkdirSync(a, { recursive: true }); for (const x of fs.readdirSync(de)) if (!/^(?:__pycache__|node_modules|\.git)$/.test(x)) copiar(path.join(de, x), path.join(a, x)); return; }
  if (/\.(?:mjs|py|md|ps1)$/.test(de)) fs.writeFileSync(a, limpio(fs.readFileSync(de, 'utf8')), 'utf8'); else fs.copyFileSync(de, a);
};

fs.rmSync(salida, { recursive: true, force: true });
fs.mkdirSync(path.join(salida, 'programas'), { recursive: true });
const NO = new Set(['donde.local.json']);
for (const x of fs.readdirSync(aqui)) if (!NO.has(x) && fs.statSync(path.join(aqui, x)).isFile()) copiar(path.join(aqui, x), path.join(salida, 'programas', x));
const tandas = new Set();
const indice = [];
for (const p of pruebas) {
  const [nombre, sello, semana] = p.split('=');
  if (!fs.existsSync(`${BASE}/${sello}/resultados`)) throw new Error(`${sello} no ha corrido`);
  execFileSync(process.execPath, [path.join(aqui, 'evidencia.mjs'), sello, path.join(salida, nombre)], { env: { ...process.env, SEMANA: semana }, stdio: 'inherit' });
  for (const k of TANDAS[semana] ?? [Number(semana)]) tandas.add(k);
  indice.push(`- **[${TITULO[nombre] ?? nombre}](${nombre}/README.md)**`);
}
for (const k of [...tandas].sort()) copiar(path.join(GENTE_EN, k === 1 ? 'semana' : `semana${k}`), path.join(salida, 'gente', k === 1 ? 'semana' : `semana${k}`));
fs.writeFileSync(path.join(salida, 'README.md'), `# La evidencia de Atajo

Todo lo que contestaron los asistentes en las pruebas, sin escoger: también las respuestas malas de Atajo. Cómo se midió y dónde falló está en [docs/medicion.md](https://github.com/davidricardobc/atajo/blob/main/docs/medicion.md).

${indice.join('\n')}
- **[Las personas](gente)**: sus archivos, sus mensajes y lo que se esperaba de cada respuesta, escrito antes de correr nada. Son inventadas: nombres, negocios y teléfonos también.
- **[Los programas](programas)**: con los que se corrió y se calificó.

## Para repetirla

Necesitas Node 20 o más nuevo, Claude Code con tu cuenta y Python 3 con \`openpyxl\`, \`python-docx\` y \`pypdf\` para abrir los documentos que entregan. Gasta cupo de tu plan: ocho personas con un solo asistente, unos USD 7 si se pagara por uso; calificarlas, unos USD 15.

1. En \`programas/\`, crea \`donde.local.json\` con \`{ "base": "carpeta donde quedan los resultados", "gente": "la carpeta gente", "kit": "tu copia de Atajo, con su git" }\`.
2. \`SEMANA=1 node programas/correr.mjs mi-prueba solo,atajo\`
3. \`python programas/extraer.py <base>/mi-prueba/resultados\`
4. \`SEMANA=1 node programas/juzgar.mjs mi-prueba opus\`, después \`sonnet\`, y \`node programas/desempatar.mjs mi-prueba opus\`
5. \`SEMANA=1 node programas/cuadro.mjs mi-prueba --intervalo\`

Los resultados no salen idénticos: Claude no contesta dos veces igual. Por eso el cuadro trae el intervalo.
`, 'utf8');
const todos = []; const andar = (d) => { for (const x of fs.readdirSync(d, { withFileTypes: true })) if (x.isDirectory()) andar(path.join(d, x.name)); else todos.push(path.join(d, x.name)); }; andar(salida);
const malos = todos.filter((f) => path.basename(f) !== "juntar.mjs" && /(?<!david)ricardo|codex[\\/]|claudecode/i.test(fs.readFileSync(f).toString("latin1")));
console.log(todos.length, 'archivos,', (todos.reduce((s, f) => s + fs.statSync(f).size, 0) / 1e6).toFixed(1), 'MB.', malos.length ? `OJO, algo de este computador en: ${malos.slice(0, 8).join(', ')}` : 'Nada de este computador.');
