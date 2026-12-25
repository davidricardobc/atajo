// Estudiar con lo suyo: cuándo vuelve cada pregunta, que ninguna entre sin su renglón, y que lo que ella corrige a mano valga.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { decidir } from '../guardia.mjs';
import {
  corregirPregunta,
  elRepaso,
  enFecha,
  examenes,
  guardar,
  laMateria,
  marcar,
  paraLaSemana,
  quitarPregunta,
  ponerPregunta,
} from '../lib/estudiar.mjs';
import { cifrasDeMas, lectorDeFuentes, comoSitio, partirFuente, resaltar } from '../lib/fuente.mjs';
import { buscarEnTodo } from '../lib/buscar.mjs';
import { agenda } from '../lib/a-mano.mjs';
import { hablarComo } from '../lib/idiomas.mjs';
import { deMas, faltan, firme, loDeHoy, minutos, sumarDias, trasContestar } from '../lib/repaso.mjs';
import { crearZip } from '../lib/zip.mjs';
import { borrarKit, correr, crearKit, trabajo } from './ayuda.mjs';

const dia = (n) => sumarDias('2027-01-01', n - 1); // el día 10 es el 10 de enero
const HOY = dia(10);
const alSitio = (raiz, rel, datos) => {
  const r = path.join(raiz, rel);
  fs.mkdirSync(path.dirname(r), { recursive: true });
  fs.writeFileSync(r, datos);
  return r;
};

/** Una presentación, un Word y un PDF de mentiras, con lo justo que leen los lectores del kit. */
const deSlides = (laminas) =>
  crearZip([
    {
      nombre: 'ppt/presentation.xml',
      datos: `<p:presentation><p:sldIdLst>${laminas.map((_, k) => `<p:sldId id="${k + 1}" r:id="rId${k + 1}"/>`).join('')}</p:sldIdLst></p:presentation>`,
    },
    {
      nombre: 'ppt/_rels/presentation.xml.rels',
      datos: `<Relationships>${laminas.map((_, k) => `<Relationship Id="rId${k + 1}" Type="http://x/slide" Target="slides/slide${k + 1}.xml"/>`).join('')}</Relationships>`,
    },
    ...laminas.map((l, k) => ({
      nombre: `ppt/slides/slide${k + 1}.xml`,
      datos: `<p:sld>${l.map((t) => `<a:p><a:r><a:t>${t.replace('\n', '</a:t></a:r><a:br><a:rPr/></a:br><a:r><a:t>')}</a:t></a:r></a:p>`).join('')}</p:sld>`,
    })),
  ]);
const deWord = (parrafos) =>
  crearZip([
    {
      nombre: '_rels/.rels',
      datos:
        '<Relationships><Relationship Id="r" Type="http://x/officeDocument" Target="word/document.xml"/></Relationships>',
    },
    {
      nombre: 'word/document.xml',
      datos: `<w:document><w:body>${parrafos.map(([t, estilo]) => `<w:p>${estilo ? `<w:pPr><w:pStyle w:val="${estilo}"/></w:pPr>` : ''}<w:r><w:t>${t}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`,
    },
  ]);
function dePdf(paginas) {
  const l = [
    '<</Type /Catalog /Pages 2 0 R>>',
    `<</Type /Pages /Kids [${paginas.map((_, k) => `${4 + k * 2} 0 R`).join(' ')}] /Count ${paginas.length}>>`,
    '<</Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding>>',
  ];
  for (const [k, renglones] of paginas.entries()) {
    const c = `BT /F1 10 Tf ${renglones.map((t, j) => `1 0 0 1 50 ${700 - j * 14} Tm (${t}) Tj`).join(' ')} ET`;
    l.push(
      `<</Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources <</Font <</F1 3 0 R>>>> /Contents ${5 + k * 2} 0 R>>`,
      `<</Length ${c.length}>>\nstream\n${c}\nendstream`,
    );
  }
  return Buffer.from(
    `%PDF-1.7\n${l.map((o, k) => `${k + 1} 0 obj\n${o}\nendobj\n`).join('')}trailer\n<</Root 1 0 R>>\n%%EOF`,
    'latin1',
  );
}

const CLASE = [
  ['Respiración celular'],
  ['Glucólisis', 'Deja una ganancia neta de 2 ATP.'],
  ['Control', 'La PFK-1 es el principal punto de control de la glucólisis.', 'El cambio es de\n-7,3 kcal por mol'],
];
const BORRADOR = `## ¿Qué enzima marca el ritmo de la glucólisis?
La fosfofructocinasa 1 (PFK-1).
> La PFK-1 es el principal punto de control de la glucólisis.
de: bandeja/Respiración celular.pptx
tema: Glucólisis

## ¿Cuántos ATP netos deja la glucólisis?
2 ATP.
> Deja una ganancia neta de 2 ATP
de: bandeja/Respiración celular.pptx
tema: Balance
`;
function conMateria(hacer, { borrador = BORRADOR, examen = '2027-01-15' } = {}) {
  const raiz = crearKit();
  try {
    alSitio(raiz, 'bandeja/Respiración celular.pptx', deSlides(CLASE));
    const x = guardar(raiz, alSitio(raiz, 'mis-cosas/estudio/borrador.md', borrador), {
      materia: 'Bioquímica',
      examen,
      llama: 'parcial',
    });
    return hacer(raiz, x);
  } finally {
    borrarKit(raiz);
  }
}

// ---------- El repaso: los ocho casos de la investigación ----------

const en = (caja, prox, mas = {}) => ({
  caja,
  prox,
  vez: dia(1),
  primera: dia(1),
  ultima: 'si',
  vueltas: 0,
  si: [],
  ...mas,
});
const lista = (cuantas, e) => Array.from({ length: cuantas }, (_, k) => ({ n: k + 1, tema: '', e }));

test('1 a 4: saberla la aleja, a medias se queda, no saberla la trae mañana y al final de la sesión', () => {
  const D = (n) => ({ hoy: HOY, D: n });
  const [uno, dos, tres, cuatro] = [
    trasContestar(undefined, 'si', D(14)),
    trasContestar(en(2, HOY), 'si', D(14)),
    trasContestar(en(3, HOY), 'medias', D(42)),
    trasContestar(en(4, HOY), 'no', D(20)),
  ];
  assert.deepEqual(
    [uno, dos, tres, cuatro].map((e) => [e.caja, e.prox]),
    [
      [1, dia(11)],
      [3, dia(16)],
      [3, dia(13)],
      [1, dia(11)],
    ],
  );
  assert.deepEqual(
    loDeHoy([{ n: 1, tema: '', e: cuatro }], D(20)).otraVez.map((q) => q.n),
    [1],
  );
});

test('5 y 6: las nuevas se reparten hasta el examen, y si no caben se dice cuántas', () => {
  const [cien, muchas] = [loDeHoy(lista(100), { hoy: HOY, D: 11 }), loDeHoy(lista(300), { hoy: HOY, D: 6 })];
  assert.deepEqual([cien.nuevas.length, cien.sinVer, muchas.nuevas.length, muchas.sinVer], [10, 0, 20, 200]);
});

test('7: un día saltado no se cobra', () => {
  const [hoy, vieja] = [dia(13), en(2, dia(10))];
  assert.equal(loDeHoy([{ n: 1, tema: '', e: vieja }], { hoy, D: 7 }).repaso.length, 1);
  const e = trasContestar(vieja, 'si', { hoy, D: 7 });
  assert.deepEqual([e.caja, e.prox], [3, dia(16)]);
});

test('8: el día antes, las que ya vio, las más flojas primero, y ninguna nueva', () => {
  const l = [
    { n: 1, tema: '', e: en(4, dia(20)) },
    { n: 2, tema: '', e: en(1, dia(20)) },
    { n: 3, tema: '', e: en(2, dia(20)) },
    ...lista(5).map((q) => ({ ...q, n: q.n + 3 })),
  ];
  const x = loDeHoy(l, { hoy: HOY, D: 1 });
  assert.deepEqual([x.repaso.map((q) => q.e.caja), x.nuevas.length, x.sigue], [[1, 2, 4], 0, '']);
  assert.equal(loDeHoy(lista(30), { hoy: HOY, D: 1 }).nuevas.length, 20, 'si nunca vio ninguna, hasta 20');
  assert.deepEqual(
    [loDeHoy(l, { hoy: HOY, D: 0 }).repaso.length, loDeHoy(l, { hoy: HOY, D: -2 }).nuevas.length],
    [0, 0],
  );
});

test('cuenta la primera respuesta del día; lo que falló vuelve hasta tres veces, y practicar de más no cambia nada', () => {
  const ctx = { hoy: HOY, D: 14 };
  let e = trasContestar(en(3, HOY), 'no', ctx);
  for (let k = 0; k < 3; k++) {
    assert.equal(loDeHoy([{ n: 1, e }], ctx).otraVez.length, 1, `vuelta ${k + 1}`);
    e = trasContestar(e, 'no', ctx);
  }
  assert.equal(loDeHoy([{ n: 1, e }], ctx).otraVez.length, 0);
  assert.deepEqual([e.caja, e.prox], [1, dia(11)]);
  const supo = trasContestar(trasContestar(en(3, HOY), 'no', ctx), 'si', ctx);
  assert.deepEqual([supo.caja, supo.prox, loDeHoy([{ n: 1, e: supo }], ctx).otraVez.length], [1, dia(11), 0]);
  const otra = en(3, dia(15));
  assert.equal(trasContestar(otra, 'no', { ...ctx, toca: false }), otra);
});

test('volver a abrir la página no trae más nuevas ese día, y los temas parecidos no van seguidos', () => {
  const l = lista(30).map((q) => ({ ...q, tema: q.n <= 15 ? 'a' : 'b' }));
  const ctx = { hoy: HOY, D: 4 };
  const primeras = loDeHoy(l, ctx).nuevas;
  assert.equal(primeras.length, 10);
  for (const q of primeras) q.e = trasContestar(undefined, 'si', ctx);
  assert.equal(loDeHoy(l, ctx).nuevas.length, 0);
  const temas = loDeHoy(
    [1, 2, 3, 4].map((n) => ({ n, tema: n < 3 ? 'a' : 'b', e: en(1, HOY) })),
    ctx,
  ).repaso.map((q) => q.tema);
  assert.deepEqual(temas, ['a', 'b', 'a', 'b']);
});

test('el tope es de sesenta al día, firme pide la última caja o tres días, y ocho preguntas son unos seis minutos', () => {
  assert.equal(loDeHoy(lista(90, en(1, HOY)), { hoy: HOY, D: 9 }).repaso.length, 60);
  assert.deepEqual(
    [firme(en(4, HOY)), firme(en(2, HOY, { si: ['a', 'b', 'c'] })), firme(en(3, HOY)), firme(undefined)],
    [true, true, false, false],
  );
  assert.equal(minutos(8), 6);
  assert.equal(faltan('2027-03-13', '2027-03-15'), 2);
  assert.deepEqual(
    deMas([{ n: 1, e: en(3, HOY) }, { n: 2, e: en(1, HOY) }, { n: 3 }]).map((q) => q.n),
    [2, 1],
  );
});

// ---------- El renglón ----------

test('una cita que no está en el archivo se rechaza, y dice cuál y por qué; las demás entran con su sitio', () =>
  conMateria(
    (raiz, x) => {
      assert.deepEqual(
        x.guardadas.map((p) => p.fuente),
        ['bandeja/Respiración celular.pptx, diapositiva 3'],
      );
      assert.equal(x.malas.length, 1);
      assert.match(x.malas[0].porque, /no está en Respiración celular\.pptx/);
    },
    { borrador: BORRADOR.replace('2 ATP\nde', '4 ATP\nde') },
  ));

test('sin renglón, sin archivo o con un archivo que no existe, no entra', () =>
  conMateria(
    (raiz, { malas, guardadas }) => {
      assert.equal(guardadas.length, 0);
      assert.deepEqual(
        malas.map((x) =>
          /renglón del material/.test(x.porque)
            ? 'cita'
            : /de qué archivo/.test(x.porque)
              ? 'de'
              : /no encontré/.test(x.porque)
                ? 'falta'
                : /muy corto/.test(x.porque)
                  ? 'corto'
                  : x.porque,
        ),
        ['cita', 'de', 'falta', 'corto'],
      );
    },
    {
      borrador:
        '## ¿Una?\nSí.\nde: bandeja/Respiración celular.pptx\n\n## ¿Dos?\nSí.\n> La PFK-1 es el principal punto\n\n## ¿Tres?\nSí.\n> La PFK-1 es el principal punto\nde: bandeja/otra.pptx\n\n## ¿Cuatro?\nSí.\n> punto\nde: bandeja/Respiración celular.pptx',
    },
  ));

test('el sitio sale bien en PDF, PowerPoint, Word, texto y una grabación, y ni tildes ni saltos estorban', () => {
  const raiz = crearKit();
  try {
    alSitio(
      raiz,
      'bandeja/a.pdf',
      dePdf([
        ['Portada del curso'],
        ['La enzima lactato deshidro-', 'genasa sube con el da\xf1o', 'en los tejidos'],
        ['Fin'],
      ]),
    );
    alSitio(raiz, 'bandeja/b.pptx', deSlides(CLASE));
    alSitio(
      raiz,
      'bandeja/c.docx',
      deWord([['Apuntes', 'Heading1'], ['Balance', 'Heading2'], ['Una glucosa rinde 38 ATP en total.']]),
    );
    alSitio(raiz, 'bandeja/d.txt', 'uno\ndos\nEl oxígeno es el aceptor final\n');
    alSitio(raiz, 'bandeja/clase.m4a', 'x');
    alSitio(
      raiz,
      'bandeja/clase (lo que dice).txt',
      'Lo que dice una nota de voz de 12 minutos.\n\n(minuto 0) Buenos días.\n(minuto 7) El hígado guarda glucógeno\npara unas horas.\n',
    );
    alSitio(raiz, 'bandeja/e.md', '# Tema\n\n## Hígado\n\n- Guarda **glucógeno** para unas horas\n');
    const lee = lectorDeFuentes(raiz);
    const sitio = (de, cita) => {
      const x = lee(`bandeja/${de}`).buscar(cita);
      return x && comoSitio(x.sitio);
    };
    assert.equal(sitio('a.pdf', 'la enzima LACTATO deshidrogenasa sube con el dano en los tejidos'), 'página 2');
    assert.equal(sitio('b.pptx', 'la pfk-1 es el principal\npunto de control de la glucolisis'), 'diapositiva 3');
    assert.equal(sitio('c.docx', '«Una glucosa rinde 38 ATP en total»'), '«Balance»');
    assert.equal(sitio('d.txt', 'el oxigeno es el aceptor final'), 'renglón 3');
    assert.equal(sitio('clase.m4a', 'El hígado guarda glucógeno para unas horas'), 'minuto 7');
    assert.equal(sitio('e.md', 'Guarda glucógeno para unas horas'), '«Hígado»');
  } finally {
    borrarKit(raiz);
  }
});

test('una cifra a medias no es la misma cifra', () => {
  const raiz = crearKit();
  try {
    alSitio(raiz, 'bandeja/b.pptx', deSlides(CLASE));
    alSitio(raiz, 'bandeja/x.txt', 'Rinde 130,5 ATP en el total del día\n');
    const lee = lectorDeFuentes(raiz);
    assert.equal(lee('bandeja/b.pptx').buscar('7,3 kcal por mol'), null, 'le falta el menos');
    assert.ok(lee('bandeja/b.pptx').buscar('-7,3 kcal por mol'));
    assert.equal(lee('bandeja/x.txt').buscar('30,5 ATP en el total'), null);
    assert.equal(lee('bandeja/x.txt').buscar('Rinde 130 ATP en el total'), null);
    assert.equal(lee('bandeja/x.txt').buscar('Rinde 130 y algo más en el total'), null);
    assert.deepEqual(cifrasDeMas('De 30 a 32 ATP', 'rinde de 30 a 38'), ['32']);
  } finally {
    borrarKit(raiz);
  }
});

test('se resalta lo que responde: lo que la respuesta repite, o lo que venga marcado', () => {
  assert.deepEqual(resaltar('La PFK-1 es el principal punto de control.', 'La fosfofructocinasa 1 (PFK-1).'), [
    'La ',
    'PFK-1',
    ' es el principal punto de control.',
  ]);
  assert.equal(resaltar('Una glucosa rinde de 30 a 32 ATP.', 'De 30 a 32 ATP')[1], '30 a 32 ATP');
  assert.equal(resaltar('El oxígeno es ==el aceptor final== de electrones', 'x')[1], 'el aceptor final');
  assert.equal(resaltar('Nada de eso', 'otra cosa')[1], 'Nada de eso', 'si no repite nada, va todo');
  assert.deepEqual(partirFuente('bandeja/a, b.pptx, diapositiva 14'), {
    ruta: 'bandeja/a, b.pptx',
    sitio: { que: 'lamina', n: 14 },
  });
});

// ---------- Lo que ella tiene ----------

test('lo que corrige a mano se respeta, también si se vuelve a guardar el mismo borrador', () =>
  conMateria((raiz, { m }) => {
    marcar(raiz, m.id, 1, 'si', new Date('2027-01-08T10:00'));
    fs.writeFileSync(
      m.ruta,
      `${fs.readFileSync(m.ruta, 'utf8').replace('La fosfofructocinasa 1 (PFK-1).', 'La PFK-1, con mis palabras.\n# no es un título')}\n## ¿Una mía, sin número?\nSí.\n`,
    );
    const otra = guardar(raiz, alSitio(raiz, 'b.md', BORRADOR), { materia: 'bioquimica' });
    assert.deepEqual([otra.guardadas.length, otra.ya.length], [0, 2]);
    const ahora = laMateria(raiz, 'bioq');
    assert.match(ahora.preguntas[0].respuesta, /con mis palabras/);
    assert.equal(ahora.preguntas[0].e.caja, 1, 'el avance sigue');
    assert.deepEqual(
      ahora.preguntas.map((p) => p.n),
      [1, 2, 3],
    );
    assert.match(fs.readFileSync(m.ruta, 'utf8'), /## 3\. ¿Una mía, sin número\?/);
  }));

test('quitar y corregir se pueden devolver, y el número de una que se fue no se vuelve a usar', () =>
  conMateria((raiz, { m }) => {
    marcar(raiz, m.id, 1, 'si', new Date('2027-01-08T10:00'));
    const antes = fs.readFileSync(m.ruta, 'utf8');
    const era = quitarPregunta(raiz, m.id, 1);
    assert.equal(laMateria(raiz).preguntas.length, 1);
    ponerPregunta(raiz, m.id, era);
    assert.equal(fs.readFileSync(m.ruta, 'utf8'), antes);
    assert.equal(laMateria(raiz).preguntas[0].e.caja, 1);
    corregirPregunta(raiz, m.id, 1, { pregunta: '## ¿Cuál?', respuesta: '> 5 y sube\nde: nadie' });
    const [p] = laMateria(raiz).preguntas;
    assert.deepEqual(
      [p.pregunta, p.respuesta, p.fuente],
      ['¿Cuál?', '> 5 y sube\nde: nadie', 'bandeja/Respiración celular.pptx, diapositiva 3'],
    );
  }));

test('si el archivo de origen se movió, la pregunta sigue sirviendo', () =>
  conMateria((raiz, { m }) => {
    fs.rmSync(path.join(raiz, 'bandeja/Respiración celular.pptx'));
    assert.equal(elRepaso(laMateria(raiz, m.nombre), new Date('2027-01-13T10:00')).cola.length, 2);
  }));

test('sale en su semana con el día del examen, y el examen entre lo de hoy y mañana', () =>
  conMateria((raiz) => {
    const [x] = paraLaSemana(raiz, new Date('2027-01-11T09:00'));
    assert.deepEqual([x.nombre, x.cuando, x.hoy, x.minutos], ['Bioquímica', 'parcial el viernes', 1, 1]);
    assert.equal(paraLaSemana(raiz, new Date('2027-01-16T09:00')).length, 0, 'pasó el examen: ya no sale');
    assert.equal(examenes(raiz, new Date('2027-01-12T09:00')).length, 0);
    assert.ok(
      agenda(raiz, new Date('2027-01-14T09:00')).some((y) => y.texto === 'Parcial de Bioquímica' && y.faltan === 1),
    );
    assert.match(enFecha('2027-01-15'), /^viernes,? 15 de enero$/);
  }));

test('se busca con lo demás, y doscientas preguntas se leen con menos de un segundo de trabajo', () =>
  conMateria((raiz, { m }) => {
    assert.ok(
      buscarEnTodo(raiz, 'fosfofructocinasa').hallados.some(
        (x) => x.rel === 'mis-cosas/estudio/bioquimica/preguntas.md',
      ),
    );
    fs.appendFileSync(
      m.ruta,
      Array.from(
        { length: 200 },
        (_, k) =>
          `\n## ${k + 3}. ¿Pregunta ${k}?\nRespuesta ${k}.\n> Un renglón ${k}\nde: bandeja/Respiración celular.pptx, diapositiva 2\n`,
      ).join(''),
    );
    const { sale, ms } = trabajo(() => {
      const { length } = laMateria(raiz).preguntas;
      paraLaSemana(raiz);
      return length;
    });
    assert.equal(sale, 202);
    assert.ok(ms < 1000, `${ms} ms`);
  }));

// ---------- Las órdenes ----------

const orden = (raiz, ...argumentos) => {
  const r = correr('estudiar.mjs', { raiz, argumentos });
  return { ...r, dice: `${r.salida}${r.error}` };
};

test('las órdenes, en los dos idiomas: guardar, lista, hoy, marca, examen y quitar', () => {
  const raiz = crearKit();
  try {
    const examen = sumarDias(new Date().toLocaleDateString('sv'), 6);
    alSitio(raiz, 'bandeja/Respiración celular.pptx', deSlides(CLASE));
    alSitio(raiz, 'mis-cosas/estudio/borrador.md', BORRADOR);
    assert.match(
      orden(raiz, 'guardar', 'mis-cosas/estudio/borrador.md', '--materia', 'Bioquímica', '--examen', examen).dice,
      /Quedaron 2 preguntas en Bioquímica[\s\S]*Respiración celular\.pptx \(2\)/,
    );
    assert.equal(
      fs.existsSync(path.join(raiz, 'mis-cosas/estudio/borrador.md')),
      false,
      'el borrador ya no hace falta',
    );
    assert.match(orden(raiz, 'lista').dice, /Bioquímica · examen el .* · hoy 1 pregunta, un minuto · firmes: 0 de 2/);
    assert.match(orden(raiz, 'hoy', 'bioquimica').dice, /1\. ¿Qué enzima[\s\S]*diapositiva 3/);
    assert.match(orden(raiz, 'marca', 'bioquímica', '1', '--si').dice, /1: vuelve mañana\. Por hoy está completo\./);
    assert.match(orden(raiz, 'mark', 'bio', '9', '--yes').dice, /no hay una pregunta 9/);
    assert.match(orden(raiz, 'exam', 'bio', '2027-02-31').dice, /la fecha va así/);
    assert.match(orden(raiz, 'examen', 'bio', sumarDias(examen, 3)).dice, /Bioquímica · examen el/);
    assert.match(orden(raiz, 'remove', 'bio', '2').dice, /Quitada: «¿Cuántos ATP/);
    assert.match(orden(raiz, 'quitar', 'bio').dice, /Quitada Bioquímica, con sus 1 pregunta/);
    alSitio(raiz, '.claude/skills/kickoff/SKILL.md', 'x');
    assert.match(orden(raiz, 'list').dice, /nothing to study yet/);
  } finally {
    hablarComo(false);
    borrarKit(raiz);
  }
});

test('la guardia pregunta antes de quitar una materia completa; lo demás, no', () => {
  const de = (command) =>
    decidir({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd: process.cwd() });
  for (const c of [
    "node scripts/estudiar.mjs quitar 'bioquímica'",
    'node scripts/estudiar.mjs remove biochem',
    'node scripts/estudiar.mjs --raiz . quitar bio',
  ])
    assert.equal(de(c)?.permissionDecision, 'ask', c);
  for (const c of [
    "node scripts/estudiar.mjs quitar 'bioquímica' 7",
    'node scripts/estudiar.mjs lista',
    "node scripts/estudiar.mjs marca 'quitar' 3 --si",
  ])
    assert.equal(de(c), null, c);
});
