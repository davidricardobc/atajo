#!/usr/bin/env node
// Deja a la vista lo de la persona: sus tres carpetas, Atajo y LEEME. El programa queda ahí mismo, escondido, para que
// no estorbe. Lo corren el ícono y los instaladores; quien clona el repositorio y no abre el ícono lo ve todo.
//
// Uso:
//   node scripts/vista.mjs            esconde el programa, si no pidió verlo
//   node scripts/vista.mjs todo       lo muestra, y así se queda
//   node scripts/vista.mjs sencilla   lo vuelve a esconder
//
// Windows: el atributo de oculto. Mac: chflags hidden. Linux: un archivo .hidden, que leen los exploradores de archivos.
// No se mueve ni se borra nada, y git y Node trabajan igual con lo escondido. Una actualización pone archivos nuevos en el
// lugar de los viejos, y esos sí se ven: por eso se repasa cuando alguno cambió.
// Sin dependencias. Node 18 o superior.

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { encontrarRaiz, esEjecucionDirecta, leerArgumentos, leerTexto } from './lib/comun.mjs';
import { di } from './lib/idiomas.mjs';
import { prender } from './lib/prender.mjs';

/** Lo del programa, por su nombre. Una lista fija: algo que la persona ponga aquí nunca se esconde. */
const PROGRAMA = [
  '.agents',
  '.atajo',
  '.claude',
  '.claude-plugin',
  '.git',
  '.gitattributes',
  '.github',
  '.gitignore',
  '.ignore',
  'docs',
  'guias',
  'idiomas',
  'plantillas',
  'scripts',
  'AGENTS.md',
  'CHANGELOG.md',
  'CLAUDE.md',
  'LICENSE',
  'README.en.md',
  'README.es.md',
  'README.md',
  'kit.json',
];

const NOTA = (raiz) => path.join(raiz, '.atajo', 'vista.json');
const leerNota = (raiz) => {
  try {
    return JSON.parse(leerTexto(NOTA(raiz)));
  } catch {
    return {};
  }
};

const correr = (programa, argumentos, raiz) =>
  new Promise((listo) => {
    const hijo = spawn(programa, argumentos, { cwd: raiz, windowsHide: true, stdio: 'ignore' });
    hijo.on('error', () => listo(false));
    hijo.on('close', (codigo) => listo(codigo === 0));
  });

/** Lo del programa que hay en la carpeta. Atajo.cmd solo sirve en Windows. */
const suyos = (raiz, sistema = process.platform) =>
  [...PROGRAMA, ...(sistema === 'win32' ? [] : ['Atajo.cmd'])].filter((x) => fs.existsSync(path.join(raiz, x)));

/**
 * Cambia si alguno es nuevo (git pone otro archivo) o se escribió encima (el zip), porque así vuelve a verse. La fecha en
 * que nació no sirve: Windows se la pasa al que llega con el mismo nombre. La de una carpeta cambia con lo de adentro.
 */
const huella = (raiz) =>
  suyos(raiz)
    .map((x) => {
      const s = fs.statSync(path.join(raiz, x), { bigint: true });
      return `${x} ${s.ino}${s.isDirectory() ? '' : ` ${s.mtimeMs}`}`;
    })
    .join('\n');

/** Esconde el programa, o lo muestra. Devuelve si se pudo. */
export async function poner(raiz, { esconder = true, sistema = process.platform } = {}) {
  const lista = suyos(raiz, sistema);
  if (sistema === 'win32') {
    const attrib = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'attrib.exe');
    return (await Promise.all(lista.map((x) => correr(attrib, [esconder ? '+h' : '-h', x], raiz)))).every(Boolean);
  }
  if (sistema === 'darwin') return correr('/usr/bin/chflags', [esconder ? 'hidden' : 'nohidden', ...lista], raiz);
  const archivo = path.join(raiz, '.hidden');
  if (esconder) fs.writeFileSync(archivo, `${lista.filter((x) => !x.startsWith('.')).join('\n')}\n`, 'utf8');
  else fs.rmSync(archivo, { force: true });
  return true;
}

/** Lo que hacen el ícono y los instaladores, si no pidió verlo todo. El ícono, solo si algo cambió: así abre rápido. */
export async function repasar(raiz, { siempre = false } = {}) {
  prender(raiz); // si llegó hasta aquí, hay Node
  const nota = leerNota(raiz);
  fs.mkdirSync(path.dirname(NOTA(raiz)), { recursive: true }); // también se esconde
  if (nota.vista === 'todo' || (!siempre && nota.huella === huella(raiz))) return false;
  if (!(await poner(raiz))) return false;
  anotar(raiz, { vista: 'sencilla', huella: huella(raiz) });
  return true;
}

function anotar(raiz, nota) {
  fs.mkdirSync(path.dirname(NOTA(raiz)), { recursive: true });
  fs.writeFileSync(NOTA(raiz), `${JSON.stringify(nota)}\n`, 'utf8');
}

async function principal() {
  encontrarRaiz([process.cwd()]);
  const {
    banderas,
    posicionales: [cual],
  } = leerArgumentos(process.argv.slice(2));
  const raiz = encontrarRaiz([banderas.raiz]);
  if (!raiz) throw new Error(di('no encontré la carpeta de Atajo', "I couldn't find the Atajo folder"));
  if (cual !== undefined && cual !== 'todo' && cual !== 'sencilla')
    throw new Error(di('escoge todo o sencilla', 'pick todo (everything) or sencilla (simple)'));
  if (cual === undefined) {
    await repasar(raiz, { siempre: true });
    return;
  }
  if (!(await poner(raiz, { esconder: cual === 'sencilla' })))
    throw new Error(di('no se dejó cambiar', "it wouldn't change"));
  if (cual === 'todo') anotar(raiz, { vista: 'todo' });
  else {
    fs.rmSync(NOTA(raiz), { force: true });
    await repasar(raiz);
  }
  console.log(
    cual === 'todo'
      ? di(
          'Listo: en la carpeta de Atajo ya se ven los archivos del programa.',
          "Done: the program's files now show in the Atajo folder.",
        )
      : di(
          'Listo: en la carpeta de Atajo solo se ve lo suyo. El programa sigue ahí, escondido.',
          "Done: the Atajo folder only shows what's theirs. The program is still there, hidden.",
        ),
  );
}

if (esEjecucionDirecta(import.meta.url))
  principal().catch((e) => {
    console.error(di(`No pude: ${e.message}`, `I couldn't: ${e.message}`));
    process.exitCode = 1;
  });
