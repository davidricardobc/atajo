import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { copiarCarpeta } from '../lib/comun.mjs';
import { carpetaTemporal, crearKit, borrarKit, correr, RAIZ_SCRIPTS } from './ayuda.mjs';

import { idiomaActivo, leerMapa, repararIdioma } from '../idioma.mjs';
import { revisarJsonYVersiones } from '../verificar.mjs';
import { lugar, porDentro } from '../lib/lugares.mjs';

const MARCA = "Reply in the user's language.";

function escribir(raiz, rel, contenido) {
  const ruta = path.join(raiz, ...rel.split('/'));
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, contenido, 'utf8');
}

function leer(raiz, rel) {
  return fs.readFileSync(path.join(raiz, ...rel.split('/')), 'utf8');
}

function existe(raiz, rel) {
  return fs.existsSync(path.join(raiz, ...rel.split('/')));
}

/** Kit de prueba con dos pares (uno con el mismo nombre en los dos idiomas), uno sin traducir y una skill propia. */
function kitConIdiomas() {
  const raiz = crearKit();
  escribir(
    raiz,
    'idiomas/en/mapa.json',
    JSON.stringify({
      idioma: 'en',
      marca: MARCA,
      skills: { retomar: 'pickup', codex: 'codex', arranque: 'kickoff' },
      guias: {},
    }),
  );
  escribir(raiz, '.claude/skills/codex/SKILL.md', '---\nname: codex\ndescription: prueba\n---\n# Codex en español\n');
  escribir(
    raiz,
    'idiomas/en/skills/pickup/SKILL.md',
    `---\nname: pickup\ndescription: test\n---\n# Pickup\n\n${MARCA}\n`,
  );
  escribir(raiz, 'idiomas/en/skills/pickup/apoyo.md', '# Support file\n');
  escribir(
    raiz,
    'idiomas/en/skills/codex/SKILL.md',
    `---\nname: codex\ndescription: test\n---\n# Codex in English\n\n${MARCA}\n`,
  );
  escribir(raiz, '.claude/skills/mi-propia/SKILL.md', '---\nname: mi-propia\ndescription: mía\n---\n# Mía\n');
  escribir(raiz, '.agents/skills/mi-propia/SKILL.md', '---\nname: mi-propia\ndescription: mía\n---\n# Mía\n');
  escribir(raiz, 'mis-cosas/perfil/manual.md', '# Mi manual\n');
  // La copia para Codex arranca al día, como en un kit real.
  for (const s of ['retomar', 'codex', 'arranque']) {
    copiarCarpeta(path.join(raiz, '.claude', 'skills', s), path.join(raiz, '.agents', 'skills', s));
  }
  return raiz;
}

function foto(raiz) {
  const salida = {};
  const recorrer = (carpeta) => {
    if (!fs.existsSync(carpeta)) return;
    for (const e of fs.readdirSync(carpeta, { withFileTypes: true })) {
      const completa = path.join(carpeta, e.name);
      if (e.isDirectory()) recorrer(completa);
      else salida[path.relative(raiz, completa).split(path.sep).join('/')] = fs.readFileSync(completa, 'utf8');
    }
  };
  for (const c of ['.claude', '.agents', '.atajo/idioma-es', 'perfil']) recorrer(path.join(raiz, c));
  return salida;
}

test('ida al inglés: pone las skills en inglés, guarda las de español y deja la que no tiene traducción', () => {
  const raiz = kitConIdiomas();
  try {
    const r = correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.equal(r.codigo, 0, r.error);
    assert.match(r.salida, /now speaks English \(2 skills switched, 0 already were\)/);
    assert.match(r.salida, /Still in Spanish \(no English version yet\): arranque/);
    assert.equal(r.salida.trim().split('\n').length, 2);
    for (const base of ['.claude/skills', '.agents/skills']) {
      assert.ok(existe(raiz, `${base}/pickup/SKILL.md`));
      assert.ok(existe(raiz, `${base}/pickup/apoyo.md`), 'los archivos de apoyo viajan con la skill');
      assert.ok(!existe(raiz, `${base}/retomar`), 'la de español sale de la carpeta activa');
      assert.match(leer(raiz, `${base}/codex/SKILL.md`), /Codex in English/);
      assert.ok(existe(raiz, `${base}/arranque/SKILL.md`), 'sin traducción, sigue en español');
    }
    assert.match(leer(raiz, '.atajo/idioma-es/retomar/SKILL.md'), /# Retomar/);
    assert.match(leer(raiz, '.atajo/idioma-es/codex/SKILL.md'), /Codex en español/);
    assert.equal(idiomaActivo(raiz), 'mixto');
  } finally {
    borrarKit(raiz);
  }
});

test('es idempotente: correr dos veces en inglés no cambia nada más', () => {
  const raiz = kitConIdiomas();
  try {
    correr('idioma.mjs', { raiz, argumentos: ['en'] });
    const antes = foto(raiz);
    const r = correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.equal(r.codigo, 0, r.error);
    assert.match(r.salida, /\(0 skills switched, 2 already were\)/);
    assert.deepEqual(foto(raiz), antes);
  } finally {
    borrarKit(raiz);
  }
});

test('vuelta al español: deja todo como estaba y es idempotente', () => {
  const raiz = kitConIdiomas();
  try {
    const original = foto(raiz);
    correr('idioma.mjs', { raiz, argumentos: ['en'] });
    const r = correr('idioma.mjs', { raiz, argumentos: ['es'] });
    assert.equal(r.codigo, 0, r.error);
    assert.match(r.salida, /otra vez en español \(2 skills cambiadas, 1 ya estaban\)/);
    assert.deepEqual(foto(raiz), original);
    assert.ok(!existe(raiz, '.atajo/idioma-es'), 'sin nada guardado, la carpeta se va');
    assert.equal(idiomaActivo(raiz), 'es');
    const otra = correr('idioma.mjs', { raiz, argumentos: ['es'] });
    assert.match(otra.salida, /\(0 skills cambiadas, 3 ya estaban\)/);
    assert.deepEqual(foto(raiz), original);
  } finally {
    borrarKit(raiz);
  }
});

test('nunca toca las skills mi- ni lo que dicen los datos de la persona', () => {
  const raiz = kitConIdiomas();
  try {
    const propia = leer(raiz, '.claude/skills/mi-propia/SKILL.md');
    const manual = leer(raiz, 'mis-cosas/perfil/manual.md');
    correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.equal(leer(raiz, '.claude/skills/mi-propia/SKILL.md'), propia);
    assert.equal(leer(raiz, '.agents/skills/mi-propia/SKILL.md'), propia);
    correr('idioma.mjs', { raiz, argumentos: ['es'] });
    assert.equal(leer(raiz, '.claude/skills/mi-propia/SKILL.md'), propia);
    assert.equal(leer(raiz, 'mis-cosas/perfil/manual.md'), manual);
    assert.ok(!existe(raiz, '.atajo/idioma-es/mi-propia'));
  } finally {
    borrarKit(raiz);
  }
});

/** Un kit como el que se baja, sin lo que no hace falta para esto. */
function kitDeVerdad() {
  const raiz = carpetaTemporal();
  const de = path.resolve(RAIZ_SCRIPTS, '..');
  for (const x of [
    'kit.json',
    'CLAUDE.md',
    'AGENTS.md',
    '.claude-plugin',
    '.claude/skills',
    '.agents/skills',
    'idiomas',
    'plantillas/datos',
    'plantillas/manual.plantilla.md',
  ]) {
    copiarCarpeta(path.join(de, x), path.join(raiz, x));
  }
  return raiz;
}
/** Lo de la persona: { cómo se llama por dentro: lo que dice }. */
function loSuyo(raiz) {
  const todo = {};
  const recorrer = (rel) => {
    const ruta = path.join(raiz, rel);
    if (!fs.existsSync(ruta)) return;
    if (fs.statSync(ruta).isDirectory()) for (const x of fs.readdirSync(ruta)) recorrer(`${rel}/${x}`);
    else todo[porDentro(rel)] = leer(raiz, rel);
  };
  for (const c of ['mis-cosas', 'bandeja', 'entregas', 'my-stuff', 'inbox', 'deliverables']) recorrer(c);
  return todo;
}

test('al inglés y de vuelta: cambia el nombre de cada carpeta y no se pierde nada de lo que escribió', () => {
  const raiz = kitDeVerdad();
  try {
    correr('sesion-inicio.mjs', { raiz, argumentos: ['--solo-datos'] });
    correr('perfil.mjs', {
      raiz,
      argumentos: [
        '--nombre',
        'Ana Ruiz',
        '--oficio',
        'vende postres',
        '--trato',
        'usted',
        '--meta',
        'Conseguir 3 clientes',
        '--va',
        '1 de 3',
        '--semana',
        'Llamar a Luis',
      ],
    });
    escribir(raiz, 'mis-cosas/clientes/optica/propuesta-v1.md', '# Propuesta\n');
    escribir(raiz, 'mis-cosas/conocimiento/hornos.md', '# Hornos\n\nVer [[quien-soy]] y [[prioridades]].\n');
    escribir(raiz, 'mis-cosas/perfil/voz.md', '# Mi voz\n\nHola, ¿cómo va todo?\n');
    escribir(raiz, 'entregas/anteriores/2026-12-01-optica-contrato-v1.docx', 'PK');
    escribir(raiz, 'bandeja/menú de la semana.pdf', '%PDF');
    correr('indice.mjs', { raiz });
    const antes = loSuyo(raiz);

    const r = correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.equal(r.codigo, 0, r.error);
    for (const x of [
      'mis-cosas',
      'bandeja',
      'entregas',
      'my-stuff/perfil',
      'my-stuff/profile/quien-soy.md',
      'deliverables/anteriores',
    ])
      assert.ok(!existe(raiz, x), `${x} sigue en español`);
    assert.match(leer(raiz, 'CLAUDE.md'), /^# Atajo: operating manual/);
    assert.match(
      leer(raiz, 'AGENTS.md'),
      /Before your first answer, read all of that file, `my-stuff\/journal\/now\.md`/,
    );
    assert.match(leer(raiz, 'my-stuff/profile/about-me.md'), /Ana Ruiz/);
    assert.match(
      leer(raiz, 'my-stuff/profile/business.md'),
      /^# My business or work/m,
      'una plantilla sin tocar queda en inglés',
    );
    assert.match(leer(raiz, 'inbox/README.txt'), /INBOX/);
    assert.ok(!existe(raiz, 'inbox/LEEME.txt'));
    assert.match(leer(raiz, 'my-stuff/knowledge/index.md'), /^# Knowledge index/);
    assert.doesNotMatch(
      leer(raiz, 'my-stuff/knowledge/index.md').split('## Broken links')[1].split('\n## ')[0],
      /quien-soy|prioridades/,
      'los enlaces de antes siguen sirviendo',
    );
    const enIngles = loSuyo(raiz);
    for (const [cual, dice] of Object.entries(antes))
      if (/optica|hornos|voz|menú|quien-soy|manual|pendientes|diario/.test(cual))
        assert.equal(enIngles[cual], dice, cual);

    // Y los programas siguen encontrando lo que estaba en español
    const plan = correr('perfil.mjs', { raiz });
    assert.match(plan.salida, /Your week.*\n[\s\S]*Conseguir 3 clientes[\s\S]*Llamar a Luis/);
    const nota = correr('anotar.mjs', {
      raiz,
      argumentos: ['Luis dijo que sí', '--cierra', 'Llamar a Luis', '--avance', '1'],
    });
    assert.match(nota.salida, /Closed: Llamar a Luis/);
    assert.match(nota.salida, /Van 2 de 3/);
    correr('anotar.mjs', { raiz, argumentos: ['--deshacer'] });

    const v = correr('idioma.mjs', { raiz, argumentos: ['es'] });
    assert.equal(v.codigo, 0, v.error);
    for (const x of ['my-stuff', 'inbox', 'deliverables', '.atajo/idioma-es'])
      assert.ok(!existe(raiz, x), `${x} quedó`);
    const quitarIndice = (t) => Object.fromEntries(Object.entries(t).filter(([k]) => !/indice|LEEME/.test(k)));
    assert.deepEqual(quitarIndice(loSuyo(raiz)), quitarIndice(antes));
    for (const x of ['CLAUDE.md', 'AGENTS.md'])
      assert.equal(leer(raiz, x), fs.readFileSync(path.resolve(RAIZ_SCRIPTS, '..', x), 'utf8'), x);
  } finally {
    borrarKit(raiz);
  }
});

test('en inglés, regresar a la versión vieja deja todo con los nombres que ella conoce', () => {
  const raiz = kitDeVerdad();
  try {
    correr('idioma.mjs', { raiz, argumentos: ['en'] });
    correr('perfil.mjs', { raiz, argumentos: ['--nombre', 'Emily Carter', '--semana', 'Send 3 sketches'] });
    escribir(raiz, 'my-stuff/clients/bakery/notes.md', '# Bakery\n');
    const r = correr('mudanza.mjs', { raiz, argumentos: ['--volver'] });
    assert.equal(r.codigo, 0, r.error);
    assert.match(r.salida, /^Your things are loose[\s\S]*idioma\.mjs en brings your skills back to English/);
    for (const x of [
      'perfil/quien-soy.md',
      'perfil/manual.md',
      'bitacora/ahora.md',
      'bitacora/pendientes.md',
      'decisiones/registro.md',
      'clientes/bakery/notes.md',
      'conexiones.md',
      '.claude/skills/arranque/SKILL.md',
    ])
      assert.ok(existe(raiz, x), `falta ${x}`);
    for (const x of ['my-stuff', 'mis-cosas/perfil', '.claude/skills/kickoff'])
      assert.ok(!existe(raiz, x), `${x} quedó`);
    assert.match(
      leer(raiz, 'perfil/quien-soy.md') + leer(raiz, 'bitacora/pendientes.md'),
      /Emily Carter[\s\S]*Send 3 sketches/,
    );
  } finally {
    borrarKit(raiz);
  }
});

test('un kit nuevo en inglés no tiene ni un nombre ni un título en español', () => {
  const raiz = kitDeVerdad();
  try {
    correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.deepEqual(
      revisarJsonYVersiones(raiz).filter((x) => /SKILL\.md/.test(x)),
      [],
      'verificar no da por perdidas las skills que están guardadas en español',
    );
    const r = correr('perfil.mjs', {
      raiz,
      argumentos: [
        '--nombre',
        'Emily Carter',
        '--oficio',
        'freelance illustrator',
        '--meta',
        'Land book contracts',
        '--va',
        '0 of 2',
        '--semana',
        'Send 3 sketches',
        '--despues',
        'Redo the logo',
        '--quita-tiempo',
        'Shipping emails',
        '--nunca',
        'Email a customer without me knowing',
        '--autonomia',
        'independent',
      ],
    });
    assert.equal(r.codigo, 0, r.error);
    correr('anotar.mjs', {
      raiz,
      argumentos: [
        'The publisher loved the sketches',
        '--cierra',
        '1',
        '--avance',
        '1',
        '--cola',
        'Send the contract',
        '--usuario',
        'Sign it',
        '--espera',
        'Which paper',
        '--decision',
        'Print on cotton paper',
        '--porque',
        'it lasts',
        '--parqueadero',
        'Sell prints',
        '--frente',
        'Book one',
        '--siguiente',
        'wait for the contract',
      ],
    });
    const ESPANOL =
      /\b(?:Cola|Parqueadero|Frentes|Pendientes|Diario|Prioridad(?:es)?|Trimestre|Fecha|Siguiente|último paso|Decisión|Por qué|hasta|nivel|Nada|Anotado|Hecho|mis-cosas|perfil|bitacora|clientes|conocimiento|entregas|bandeja|LEEME)\b/;
    for (const [cual, dice] of Object.entries(loSuyo(raiz))) {
      const rel = lugar(raiz, cual);
      assert.doesNotMatch(
        rel,
        /perfil|bitacora|decisiones|clientes|conocimiento|proyectos|revisiones|LEEME|indice/,
        rel,
      );
      const linea = dice.split('\n').find((l) => ESPANOL.test(l.replace(/node scripts\/\w+\.mjs/g, '')));
      assert.equal(linea, undefined, `${rel}: ${linea}`);
    }
  } finally {
    borrarKit(raiz);
  }
});

test('si quedó a medias, al abrir se termina de cambiar', () => {
  const raiz = kitDeVerdad();
  try {
    correr('sesion-inicio.mjs', { raiz, argumentos: ['--solo-datos'] });
    escribir(raiz, 'mis-cosas/clientes/optica/notas.md', '# Notas\n');
    correr('idioma.mjs', { raiz, argumentos: ['en', '--solo-kit'] });
    assert.ok(existe(raiz, 'mis-cosas'), 'con --solo-kit las carpetas se quedan quietas');
    correr('sesion-inicio.mjs', { raiz, argumentos: ['--solo-datos'] });
    assert.ok(!existe(raiz, 'mis-cosas'));
    assert.match(leer(raiz, 'my-stuff/clients/optica/notas.md'), /# Notas/);
  } finally {
    borrarKit(raiz);
  }
});

test('no pisa una carpeta con el nombre en inglés que no es del kit', () => {
  const raiz = kitConIdiomas();
  try {
    escribir(raiz, '.claude/skills/pickup/SKILL.md', '---\nname: pickup\ndescription: hecha a mano\n---\n# Mía\n');
    const r = correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.match(r.salida, /Not touched .*: pickup/);
    assert.match(leer(raiz, '.claude/skills/pickup/SKILL.md'), /hecha a mano/);
    assert.ok(existe(raiz, '.claude/skills/retomar/SKILL.md'), 'su par en español se queda');
  } finally {
    borrarKit(raiz);
  }
});

test('tras una actualización que trae el español de nuevo, volver a inglés guarda la versión nueva', () => {
  const raiz = kitConIdiomas();
  try {
    correr('idioma.mjs', { raiz, argumentos: ['en'] });
    // Simula una actualización desde el zip: el kit vuelve a traer retomar en español, más nueva.
    escribir(raiz, '.claude/skills/retomar/SKILL.md', '---\nname: retomar\ndescription: prueba\n---\n# Retomar v2\n');
    correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.ok(!existe(raiz, '.claude/skills/retomar'));
    assert.match(leer(raiz, '.atajo/idioma-es/retomar/SKILL.md'), /Retomar v2/);
    correr('idioma.mjs', { raiz, argumentos: ['es'] });
    assert.match(leer(raiz, '.claude/skills/retomar/SKILL.md'), /Retomar v2/);
    assert.match(leer(raiz, '.agents/skills/retomar/SKILL.md'), /Retomar v2/);
  } finally {
    borrarKit(raiz);
  }
});

test('si le copian encima una versión nueva, o una actualización se corta, vuelve sola al inglés', () => {
  const raiz = kitConIdiomas();
  try {
    escribir(raiz, 'idiomas/en/CLAUDE.md', '# Atajo: operating manual\n');
    escribir(
      raiz,
      'idiomas/en/skills/kickoff/SKILL.md',
      `---\nname: kickoff\ndescription: test\n---\n# Kickoff\n\n${MARCA}\n`,
    );
    escribir(raiz, 'CLAUDE.md', '# Atajo: manual operativo\n');
    assert.equal(repararIdioma(raiz), false, 'en español no hay nada que reparar');
    correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.equal(repararIdioma(raiz), false);
    // Encima, el contenido del zip: viene en español
    escribir(raiz, 'CLAUDE.md', '# Atajo: manual operativo\nnuevo\n');
    escribir(raiz, '.claude/skills/arranque/SKILL.md', '---\nname: arranque\ndescription: nueva\n---\n');
    assert.equal(repararIdioma(raiz), true);
    assert.match(leer(raiz, 'CLAUDE.md'), /operating manual/);
    assert.equal(existe(raiz, '.claude/skills/arranque'), false);
    assert.ok(existe(raiz, '.claude/skills/kickoff/SKILL.md'));
    // El instalador se cortó justo después de volver al español
    escribir(raiz, '.atajo/en-ingles', '');
    correr('idioma.mjs', { raiz, argumentos: ['es', '--solo-kit'] });
    assert.ok(existe(raiz, '.claude/skills/arranque/SKILL.md'));
    assert.equal(repararIdioma(raiz), true);
    assert.match(leer(raiz, 'CLAUDE.md'), /operating manual/);
    assert.equal(existe(raiz, '.atajo/en-ingles'), false);
    // Y si pide el español, se queda en español
    correr('idioma.mjs', { raiz, argumentos: ['es'] });
    assert.equal(repararIdioma(raiz), false);
  } finally {
    borrarKit(raiz);
  }
});

test('sin argumento dice en qué idioma está, y con uno desconocido falla', () => {
  const raiz = kitConIdiomas();
  try {
    assert.match(correr('idioma.mjs', { raiz }).salida, /^Atajo está en español\./);
    correr('idioma.mjs', { raiz, argumentos: ['en'] });
    assert.match(
      correr('idioma.mjs', { raiz }).salida,
      /half English/,
      'a este kit de prueba le falta una skill en inglés',
    );
    const malo = correr('idioma.mjs', { raiz, argumentos: ['fr'] });
    assert.equal(malo.codigo, 1);
    assert.match(malo.error, /solo en o es, no "fr" \(only en or es\)/);
  } finally {
    borrarKit(raiz);
  }
});

test('el mapa real del kit es válido y cada skill en español tiene su par', () => {
  const raiz = path.resolve(RAIZ_SCRIPTS, '..');
  const mapa = leerMapa(raiz, 'en');
  const espanol = fs
    .readdirSync(path.join(raiz, '.claude', 'skills'), { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('mi-'))
    .map((e) => e.name)
    .filter((n) => !fs.readFileSync(path.join(raiz, '.claude', 'skills', n, 'SKILL.md'), 'utf8').includes(mapa.marca));
  for (const nombre of espanol) assert.ok(mapa.skills[nombre], `${nombre} no está en idiomas/en/mapa.json`);
  assert.equal(
    new Set(Object.values(mapa.skills)).size,
    Object.keys(mapa.skills).length,
    'dos skills con el mismo nombre en inglés',
  );
});

// Quien no habla español no puede seguir una instrucción que le nombra una carpeta que en su Atajo se llama distinto.
test('lo que viene en inglés no nombra carpetas ni títulos en español, y lo que cita existe', () => {
  const kit = path.resolve(RAIZ_SCRIPTS, '..');
  const en = path.join(kit, 'idiomas', 'en');
  const EN_ESPANOL =
    /(?<![\w/-])(?:mis-cosas|bandeja|entregas|bitacora|perfil)\/|\b(?:Cola|Parqueadero|Frentes abiertos|Del usuario|Cerrados recientes|Espera decisión|Última actualización|Si se corta aquí|Reglas propias|Cómo hablarme|Prioridades del trimestre|Señal de éxito|Rumbo|Alcance|En curso|Arranque|Recomendada)\b/;
  const fallas = [];
  for (const rel of fs
    .readdirSync(en, { recursive: true })
    .map((x) => x.replaceAll('\\', '/'))
    .filter((x) => /\.(?:md|txt)$/.test(x))) {
    fs.readFileSync(path.join(en, rel), 'utf8')
      .split(/\r?\n/)
      .forEach((linea, i) => {
        const [malo] = EN_ESPANOL.exec(linea) ?? [];
        if (malo) fallas.push(`${rel}:${i + 1} dice "${malo}"`);
        for (const [cita] of linea.matchAll(/(?<![\w/.-])(?:idiomas\/en|scripts|plantillas)\/[\w./-]*[\w]/g)) {
          if (!/^scripts\/(?:pruebas\/)?mi-|\/mi-?$/.test(cita) && !fs.existsSync(path.join(kit, cita)))
            fallas.push(`${rel}:${i + 1} cita ${cita}, que no existe`);
        }
      });
  }
  assert.deepEqual(fallas, []);
});
