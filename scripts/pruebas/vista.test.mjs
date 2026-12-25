import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { carpetaTemporal, borrarKit, correr, RAIZ_SCRIPTS } from './ayuda.mjs';
import { repasar } from '../vista.mjs';
import { cambiaron, marcarVista } from '../lib/vista.mjs';
import { copiarCarpeta, escribirEncima } from '../lib/comun.mjs';

const KIT = path.resolve(RAIZ_SCRIPTS, '..');
const DEL_PROGRAMA = ['.claude', 'scripts', 'plantillas', 'CLAUDE.md', 'AGENTS.md', 'kit.json', 'README.md'];
const DE_LA_PERSONA = ['mis-cosas', 'bandeja', 'entregas', 'LEEME.txt', 'lo que yo puse aquí.txt'];

/** Una carpeta como la que abre la persona. */
function carpeta() {
  const raiz = carpetaTemporal(true);
  for (const x of [
    'kit.json',
    'CLAUDE.md',
    'AGENTS.md',
    'README.md',
    'LEEME.txt',
    'Atajo.cmd',
    '.claude/skills',
    '.agents/skills',
    'idiomas',
    'plantillas/datos',
    'plantillas/manual.plantilla.md',
  ])
    copiarCarpeta(path.join(KIT, x), path.join(raiz, x));
  for (const x of ['scripts', 'mis-cosas', 'bandeja', 'entregas']) fs.mkdirSync(path.join(raiz, x));
  fs.writeFileSync(path.join(raiz, 'lo que yo puse aquí.txt'), 'mío\n');
  return raiz;
}

/** Lo que no se ve al abrir la carpeta, en el sistema de quien corre la prueba. */
function escondidos(raiz) {
  const todo = fs.readdirSync(raiz);
  if (process.platform === 'win32')
    return todo.filter((x) =>
      /^[A-Z ]*H/.test(spawnSync('attrib', [path.join(raiz, x)], { encoding: 'latin1' }).stdout.slice(0, 12)),
    );
  if (process.platform === 'darwin')
    return todo.filter(
      (x) =>
        x.startsWith('.') ||
        /\bhidden\b/.test(spawnSync('ls', ['-ldO', path.join(raiz, x)], { encoding: 'utf8' }).stdout),
    );
  const lista = path.join(raiz, '.hidden');
  return [
    ...todo.filter((x) => x.startsWith('.')),
    ...(fs.existsSync(lista) ? fs.readFileSync(lista, 'utf8').trim().split('\n') : []),
  ];
}

test('al abrir la carpeta se ve lo de la persona; el programa queda escondido y no se mueve', () => {
  const raiz = carpeta();
  try {
    const antes = fs.readdirSync(raiz);
    const r = correr('vista.mjs', { raiz });
    assert.equal(r.codigo, 0, r.error);
    assert.equal(r.salida, '', 'lo corren el ícono y los instaladores: no dice nada');
    const no = escondidos(raiz);
    for (const x of DEL_PROGRAMA) assert.ok(no.includes(x), `${x} se ve`);
    for (const x of DE_LA_PERSONA) assert.ok(!no.includes(x), `${x} no se ve`);
    assert.equal(no.includes('Atajo.cmd'), process.platform !== 'win32', 'Atajo.cmd solo sirve en Windows');
    assert.deepEqual(
      fs.readdirSync(raiz).filter((x) => x !== '.atajo' && x !== '.hidden'),
      antes,
    );
  } finally {
    borrarKit(raiz);
  }
});

test('si pide verlo todo, así se queda; y se puede volver a la vista sencilla', async () => {
  const raiz = carpeta();
  try {
    correr('vista.mjs', { raiz });
    const r = correr('vista.mjs', { raiz, argumentos: ['todo'] });
    assert.match(r.salida, /ya se ven los archivos del programa/);
    assert.ok(!escondidos(raiz).includes('scripts'));
    assert.equal(await repasar(raiz), false, 'el ícono no lo vuelve a esconder');
    marcarVista(raiz, 's1');
    assert.equal(await repasar(raiz), false, 'y después de conversar, tampoco');
    assert.ok(!escondidos(raiz).includes('scripts'));
    assert.match(correr('vista.mjs', { raiz, argumentos: ['sencilla'] }).salida, /solo se ve lo suyo/);
    assert.ok(escondidos(raiz).includes('scripts'));
    marcarVista(raiz, 's1');
    assert.equal(await repasar(raiz), false, 'conversar no hace que el ícono repase todo cada vez que abre');
    assert.equal(
      cambiaron(raiz, 's1', new Date(Date.now() + 864e5)),
      true,
      'y esconder no borra lo que Claude ya había visto',
    );
    assert.equal(correr('vista.mjs', { raiz, argumentos: ['otra'] }).codigo, 1);
  } finally {
    borrarKit(raiz);
  }
});

test('se repasa solo si algo cambió: lo que trae una actualización también se esconde', async () => {
  const raiz = carpeta();
  try {
    assert.equal(await repasar(raiz), true);
    assert.equal(await repasar(raiz), false);
    fs.writeFileSync(path.join(raiz, 'scripts', 'otro.mjs'), '// nuevo\n');
    assert.equal(await repasar(raiz), false, 'lo que cambia dentro de una carpeta no importa');
    // Como lo deja el zip en Windows: el mismo archivo, escrito encima y otra vez a la vista
    escribirEncima(path.join(raiz, 'kit.json'), '{ "nombre": "Atajo" }\n');
    if (process.platform === 'win32') spawnSync('attrib', ['-h', path.join(raiz, 'kit.json')]);
    assert.equal(await repasar(raiz), true);
    assert.ok(escondidos(raiz).includes('kit.json'));
    // Como lo deja git: pone uno nuevo, que ya no está escondido, en el lugar del viejo
    const nuevo = path.join(raiz, 'nuevo.tmp');
    fs.writeFileSync(nuevo, '# Nuevo\n');
    fs.rmSync(path.join(raiz, 'README.md'));
    fs.renameSync(nuevo, path.join(raiz, 'README.md'));
    assert.equal(await repasar(raiz), true);
    assert.ok(escondidos(raiz).includes('README.md'));
    // El instalador, dos veces con la misma versión: el zip deja los archivos iguales, con su fecha, pero a la vista
    if (process.platform === 'win32') {
      spawnSync('attrib', ['-h', path.join(raiz, 'README.md')]);
      assert.equal(await repasar(raiz), false, 'el ícono no lo puede ver');
      assert.equal(correr('vista.mjs', { raiz }).codigo, 0);
      assert.ok(escondidos(raiz).includes('README.md'), 'el instalador sí lo esconde');
    }
  } finally {
    borrarKit(raiz);
  }
});

test('con el programa escondido se puede cambiar de idioma, y el LEEME cambia con él', () => {
  const raiz = carpeta();
  try {
    correr('vista.mjs', { raiz });
    const manual = fs.readFileSync(path.join(raiz, 'CLAUDE.md'), 'utf8');
    const leeme = fs.readFileSync(path.join(raiz, 'LEEME.txt'), 'utf8');
    const r = correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.equal(r.codigo, 0, r.error);
    assert.match(fs.readFileSync(path.join(raiz, 'CLAUDE.md'), 'utf8'), /^# Atajo: operating manual/);
    assert.match(fs.readFileSync(path.join(raiz, 'Start here.txt'), 'utf8'), /my-stuff/);
    assert.ok(!fs.existsSync(path.join(raiz, 'LEEME.txt')));
    assert.ok(!escondidos(raiz).includes('Start here.txt'));
    correr('idioma.mjs', { raiz, argumentos: ['en'] }); // dos veces deja lo mismo
    correr('idioma.mjs', { raiz, argumentos: ['es'] });
    assert.equal(fs.readFileSync(path.join(raiz, 'CLAUDE.md'), 'utf8'), manual);
    assert.equal(fs.readFileSync(path.join(raiz, 'LEEME.txt'), 'utf8'), leeme);
    assert.ok(
      !fs.existsSync(path.join(raiz, 'Start here.txt')) && !fs.existsSync(path.join(raiz, '.atajo', 'idioma-es')),
    );
  } finally {
    borrarKit(raiz);
  }
});
