// La pantalla de practicar: solo acepta lo suyo, habla como la persona, no llama a Claude y se usa entera con el teclado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { guardar, laMateria } from '../lib/estudiar.mjs';
import { hablarComo } from '../lib/idiomas.mjs';
import { TEXTOS_PRACTICAR } from '../lib/practicar.mjs';
import { crearServidor } from '../lib/tablero-servidor.mjs';
import { deVos } from '../lib/voseo.mjs';
import { borrarKit, crearKit } from './ayuda.mjs';
import { abrirNavegador, hayNavegador } from './navegar.mjs';

const APUNTES =
  'La glucólisis ocurre en el citosol.\nDeja una ganancia neta de 2 ATP.\nEl ciclo de Krebs ocurre en la matriz mitocondrial.\n';
const pregunta = (p, r, c) => `## ${p}\n${r}\n> ${c}\nde: bandeja/apuntes.txt\n`;
const BORRADOR = [
  pregunta('¿Dónde ocurre la glucólisis?', 'En el citosol.', 'La glucólisis ocurre en el citosol.'),
  pregunta('¿Cuántos ATP netos deja?', '2 ATP.', 'Deja una ganancia neta de 2 ATP.'),
  pregunta(
    '¿Dónde ocurre el ciclo de Krebs?',
    'En la matriz mitocondrial.',
    'El ciclo de Krebs ocurre en la matriz mitocondrial.',
  ),
].join('\n');
const LLAVE = 'k'.repeat(24);

/** Un kit con tres preguntas y su página prendida: hacer({ raiz, base, id, pedir }). */
async function conPagina(hacer) {
  const raiz = crearKit();
  const s = crearServidor({ raiz, llave: LLAVE });
  try {
    const poner = (rel, t) => {
      const r = path.join(raiz, rel);
      fs.mkdirSync(path.dirname(r), { recursive: true });
      fs.writeFileSync(r, t);
      return r;
    };
    poner('bandeja/apuntes.txt', APUNTES);
    const { m } = guardar(raiz, poner('mis-cosas/estudio/borrador.md', BORRADOR), { materia: 'Bioquímica' });
    await new Promise((r) => {
      s.listen(0, '127.0.0.1', r);
    });
    const base = `http://127.0.0.1:${s.address().port}`;
    const pedir = async (datos, cabezas = {}, ruta = '/api/practicar') => {
      const r = await fetch(`${base}${ruta}`, {
        method: 'POST',
        headers: { Origin: base, 'X-Atajo-Llave': LLAVE, 'Content-Type': 'application/json', ...cabezas },
        body: JSON.stringify(datos),
      });
      return { codigo: r.status, ...(await r.json().catch(() => ({}))) };
    };
    await hacer({ raiz, base, id: m.id, pedir });
  } finally {
    s.closeAllConnections?.();
    await new Promise((r) => {
      s.close(r);
    });
    borrarKit(raiz);
  }
}
const suyas = (raiz) => laMateria(raiz, 'Bioquímica').preguntas;

test('la página solo acepta lo suyo: con su llave, desde ella misma, y por el número de la pregunta', () =>
  conPagina(async ({ raiz, base, id, pedir }) => {
    const marca = { accion: 'marca', materia: id, n: 1, como: 'si' };
    assert.equal((await pedir(marca, { 'X-Atajo-Llave': 'x'.repeat(24) })).codigo, 403, 'sin la llave, no');
    assert.equal((await pedir(marca, { Origin: 'https://otra.example' })).codigo, 403, 'desde otra página, no');
    assert.equal((await fetch(`${base}/api/practicar`)).ok, false, 'con una dirección escrita, tampoco');
    assert.ok(
      suyas(raiz).every((p) => !p.e),
      'y nada de eso anotó nada',
    );

    assert.equal((await pedir({ accion: 'ver', materia: '../../bandeja' })).codigo, 404);
    assert.equal((await pedir({ accion: 'marca', materia: id, n: 99, como: 'si' })).codigo, 409);
    assert.equal((await pedir({ accion: 'abrir', materia: id, n: 99, ruta: 'C:/Windows/win.ini' })).codigo, 409);
    assert.ok((await pedir({ ...marca, como: 'perfecto' })).codigo >= 400);
    assert.ok((await pedir({ accion: 'borrar', materia: id })).codigo >= 400);
    assert.ok(suyas(raiz).every((p) => !p.e));

    const r = await fetch(`${base}/practicar?m=${id}`);
    assert.deepEqual([r.status, /unsafe/.test(r.headers.get('content-security-policy'))], [200, false]);
    assert.doesNotMatch(await r.text(), /glucólisis/, 'sin la llave la página llega vacía');
  }));

test('marcar, corregir, quitar y deshacer dejan el archivo como estaba', () =>
  conPagina(async ({ raiz, id, pedir }) => {
    const v = await pedir({ accion: 'ver', materia: id });
    assert.deepEqual(
      [v.nombre, v.cola.length, v.cola[0].cita, v.cola[0].hay],
      ['Bioquímica', 3, ['La glucólisis ocurre en el ', 'citosol', '.'], true],
    );
    const era = fs.readFileSync(laMateria(raiz, id).ruta, 'utf8');
    await pedir({
      accion: 'corregir',
      materia: id,
      n: 1,
      pregunta: '¿En qué parte de la célula ocurre la glucólisis?',
      respuesta: 'En el citosol.',
    });
    assert.match(suyas(raiz)[0].pregunta, /En qué parte/);
    await pedir({ accion: 'quitar', materia: id, n: 2 });
    assert.equal(suyas(raiz).length, 2);
    await pedir({ accion: 'marca', materia: id, n: 1, como: 'no' });
    assert.equal(suyas(raiz)[0].e.fue, 'no');
    for (let k = 0; k < 3; k++) assert.equal((await pedir({ accion: 'deshacer', materia: id })).codigo, 200);
    assert.equal(fs.readFileSync(laMateria(raiz, id).ruta, 'utf8'), era);
    assert.ok(suyas(raiz).every((p) => !p.e));
    assert.equal((await pedir({ accion: 'deshacer', materia: id })).codigo, 409, 'ya no hay qué devolver');
  }));

test('desde la semana: su renglón, y «practicar» escrito en la caja, sin conversación', () =>
  conPagina(async ({ raiz, id, pedir }) => {
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas', 'perfil', 'quien-soy.md'),
      '# Quién soy\n\n- **Nombre completo:** Valentina Rojas\n- **Cómo me llama:** Valentina\n- **En una frase:** estudio enfermería\n',
    );
    for (const texto of ['practicar bioquímica', 'Practicar.', 'study bioquimica']) {
      const r = await pedir({ texto, caja: true }, {}, '/api/hablar');
      assert.deepEqual([r.practicar, r.charla], [id, null], texto);
    }
    const r = await pedir({ accion: 'agregar', texto: 'Imprimir la guía' }, {}, '/api/hacer');
    assert.deepEqual(
      r.estudio.map((x) => [x.nombre, x.hoy, x.minutos]),
      [['Bioquímica', 3, 2]],
    );
  }));

test('los mismos textos en los dos idiomas, y de usted no se tutea', () => {
  const huecos = (x) => (JSON.stringify(x).match(/\{\w+\}/g) ?? []).sort().join();
  for (const [k, v] of Object.entries(TEXTOS_PRACTICAR.es))
    for (const como of ['usted', 'en']) assert.equal(huecos(TEXTOS_PRACTICAR[como][k]), huecos(v), `${como}: ${k}`);
  assert.deepEqual(Object.keys(TEXTOS_PRACTICAR.en).sort(), Object.keys(TEXTOS_PRACTICAR.es).sort());
  assert.doesNotMatch(
    JSON.stringify(Object.values(TEXTOS_PRACTICAR.usted)),
    /\b(?:tú|tu|tus|ti|te|dile|pídele|supiste)\b/i,
  );
  const v = deVos(TEXTOS_PRACTICAR.es);
  assert.deepEqual(
    [v.manana[0], v.vacia_ayuda.slice(0, 15), v.sin_ver.split('. ')[1], v.examen_manana],
    ['Esta vuelve mañana', 'Pedile a Atajo ', 'Decile a Atajo cuáles van primero.', '{x}. Con esto llegás repasado.'],
  );
});

test('en inglés, la pantalla llega en inglés', () =>
  conPagina(async ({ raiz, id, pedir }) => {
    fs.mkdirSync(path.join(raiz, '.claude', 'skills', 'kickoff'), { recursive: true });
    fs.writeFileSync(path.join(raiz, '.claude', 'skills', 'kickoff', 'SKILL.md'), '');
    try {
      hablarComo(true);
      const v = await pedir({ accion: 'ver', materia: id });
      assert.deepEqual([v.idioma, v.textos.si, v.nombre], ['en', 'Knew it', 'Bioquímica']);
    } finally {
      hablarComo(false);
    }
  }));

test('practicar no llama a Claude: ni el programa ni nada de lo que usa sabe hacerlo', () => {
  const vistos = new Set();
  const mirar = (ruta) => {
    if (vistos.has(ruta)) return;
    vistos.add(ruta);
    for (const [, de] of fs.readFileSync(ruta, 'utf8').matchAll(/^(?:import|export)\b[^;]*?from '(\.[^']+)'/gm))
      mirar(path.resolve(path.dirname(ruta), de));
  };
  for (const x of ['practicar.mjs', 'estudiar.mjs', 'repaso.mjs', 'fuente.mjs'])
    mirar(
      path.resolve(
        import.meta.dirname ?? path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')),
        '..',
        'lib',
        x,
      ),
    );
  assert.ok(vistos.size > 6);
  assert.deepEqual(
    [...vistos].map((x) => path.basename(x)).filter((x) => /charla|claude|encargos|produccion/.test(x)),
    [],
  );
});

test(
  'una sesión completa con el teclado, y todo queda anotado',
  { skip: !hayNavegador() && 'no hay navegador para probarla' },
  () =>
    conPagina(async ({ raiz, base, id }) => {
      const n = await abrirNavegador({ quieto: true });
      try {
        await n.ir(`${base}/practicar?m=${id}#${LLAVE}`);
        const titulo = () => n.js("document.querySelector('h1')?.textContent ?? ''");
        const dondeEsta = () => n.js("Math.round(document.querySelector('h1').getBoundingClientRect().top)");
        await n.hasta("document.querySelector('#manos button')");
        assert.equal(await titulo(), '¿Dónde ocurre la glucólisis?');
        assert.equal(
          await n.js("document.body.textContent.includes('citosol')"),
          false,
          'la respuesta no está antes de pedirla',
        );

        const antes = await dondeEsta();
        await n.tecla(' ');
        await n.hasta("document.querySelector('.respuesta')");
        assert.deepEqual(
          [await n.js("document.querySelector('mark').textContent"), await dondeEsta()],
          ['citosol', antes],
          'la pregunta no se mueve',
        );
        await n.tecla('3');
        await n.hasta("document.querySelector('h1').textContent.includes('ATP')");

        await n.tecla('ArrowLeft'); // se equivocó de tecla: vuelve y marca otra vez
        await n.hasta("document.querySelector('h1').textContent.includes('glucólisis')");
        if (!(await n.js("Boolean(document.querySelector('.respuesta'))"))) {
          await n.tecla('Enter');
          await n.hasta("document.querySelector('.respuesta')");
        }
        await n.tecla('1');
        await n.hasta("document.querySelector('h1').textContent.includes('ATP')");
        for (const cual of ['ATP', 'Krebs', 'glucólisis']) {
          // la que no supo vuelve al final
          await n.hasta(
            `document.querySelector('h1').textContent.includes('${cual}') && !document.querySelector('.respuesta')`,
          );
          await n.tecla('Enter');
          await n.hasta("document.querySelector('.respuesta')");
          await n.tecla('3');
        }
        await n.hasta("document.querySelector('.fin')");
        assert.match(await n.js("document.querySelector('.fin').textContent"), /Listo por hoy.*Supiste 2 de 3/);
        assert.deepEqual(
          suyas(raiz).map((p) => p.e.fue),
          ['no', 'si', 'si'],
        );
        assert.ok(
          n.llamadas.length > 3 && n.llamadas.every((x) => x.startsWith(base) || /^(?:data|blob):/.test(x)),
          'todo salió de este computador',
        );
        assert.ok(!fs.existsSync(path.join(raiz, '.atajo', 'charla.json')));

        await n.tecla('Escape');
        await n.hasta("location.pathname === '/' && document.querySelector('#estudio .listo')");
        assert.match(await n.js("document.querySelector('#estudio').textContent"), /Bioquímica.*listo por hoy/);
      } finally {
        await n.cerrar();
      }
    }),
);
