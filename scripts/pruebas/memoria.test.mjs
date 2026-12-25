// Pruebas de lo que Atajo sabe de la persona: la lista, los cambios, guardar una regla y la página.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  leerVinetas,
  leerMemoria,
  buscarParecidas,
  sePerdio,
  cambiar,
  volverAtras,
  guardar,
  agregarConocidas,
  carpetaDeClaude,
} from '../lib/memoria.mjs';
import { aMano } from '../lib/a-mano.mjs';
import { parecido } from '../lib/iguales.mjs';
import { crearServidor, vista } from '../lib/memoria-servidor.mjs';
import { escuchar } from '../lib/servidor-local.mjs';
import { senales } from '../memoria.mjs';
import { leerReglas } from '../red.mjs';
import { llenarConCamila } from '../medicion/camila.mjs';
import { carpetaTemporal, borrarKit, correr } from './ayuda.mjs';

const HOY = new Date(2026, 11, 22, 12);
const lee = (raiz, rel) => fs.readFileSync(path.join(raiz, rel), 'utf8');
const poner = (raiz, rel, texto) => {
  const r = path.join(raiz, rel);
  fs.mkdirSync(path.dirname(r), { recursive: true });
  fs.writeFileSync(r, texto, 'utf8');
  return r;
};

/** Un kit con los datos de Camila y, si se pide, notas que "Claude guardó por su cuenta". */
function conCamila({ claude = false } = {}) {
  const raiz = carpetaTemporal(true);
  poner(raiz, 'kit.json', '{"nombre":"Atajo"}');
  poner(raiz, 'plantillas/manual.plantilla.md', '## Cómo hablarme\n');
  llenarConCamila(raiz, HOY);
  process.env.CLAUDE_CONFIG_DIR = path.join(raiz, 'claude');
  if (claude) {
    const d = `claude/projects/${fs.realpathSync.native(raiz).replace(/[^a-zA-Z0-9]/g, '-')}/memory`;
    poner(
      raiz,
      `${d}/MEMORY.md`,
      '# Memoria\n\n- [Paleta de Trigal](paleta.md) — café y crema\n- Prefiere las mañanas\n',
    );
    poner(
      raiz,
      `${d}/paleta.md`,
      '---\nname: paleta\ndescription: "Colores: los de Trigal"\nmetadata:\n  type: project\n  modified: 2026-12-20T10:00:00.000Z\n---\n\nCafé tostado.\n\n<script>alert(1)</script>\n',
    );
    return { raiz, notas: path.join(raiz, d) };
  }
  return { raiz };
}
const una = (raiz, trozo) => leerMemoria(raiz).find((c) => c.texto.includes(trozo));

test('lee las viñetas y salta código, comentarios, frontmatter y ejemplos de plantilla', () => {
  const v = leerVinetas(
    '---\n- no: soy\n---\n# T\n\n## Uno\n\n- a\n  sigue\n<!--\n- comentada\n-->\n```\n- código\n```\n## Dos\n* b\n\ntexto\n  - suelta\n',
  );
  assert.deepEqual(
    v.map((x) => [x.seccion, x.texto, x.desde, x.hasta]),
    [
      ['Uno', 'a\nsigue', 7, 9],
      ['Dos', 'b', 16, 17],
    ],
  );

  const raiz = carpetaTemporal();
  try {
    poner(
      raiz,
      'mis-cosas/perfil/manual.md',
      '# Manual de X\n\n## Cómo hablarme\n\n- (sin definir)\n- Ya sabe qué es: (hasta 30)\n\n## Reglas propias\n\n- (correcciones que la persona pide; se conservan)\n- (solo los lunes) avisa del pago (a tiempo)\n- {{ALGO}}\n',
    );
    poner(
      raiz,
      'mis-cosas/perfil/quien-soy.md',
      '# Quién soy\n\n- Nombre completo:\n- Rol actual (vendo, creo): vendo\n- Mi negocio: [[negocio]]\n',
    );
    poner(raiz, 'mis-cosas/perfil/negocio.md', '<!-- plantilla: sin llenar -->\n- Qué vendo: nada todavía\n');
    assert.deepEqual(
      leerMemoria(raiz, { claude: false }).map((c) => c.texto),
      ['Rol actual (vendo, creo): vendo', '(solo los lunes) avisa del pago (a tiempo)'],
    );
  } finally {
    borrarKit(raiz);
  }
});

test('la lista junta el perfil, las skills propias y lo que Claude guardó por su cuenta', () => {
  const { raiz } = conCamila({ claude: true });
  try {
    poner(
      raiz,
      '.claude/skills/mi-cotizar/SKILL.md',
      '---\nname: mi-cotizar\ndescription: Cotiza en cinco minutos.\n---\n',
    );
    const cosas = leerMemoria(raiz);
    const cuenta = (g) => cosas.filter((c) => c.grupo === g).length;
    assert.deepEqual([cuenta('hablar'), cuenta('reglas'), cuenta('skills'), cuenta('claude')], [7, 3, 1, 2]);
    assert.equal(new Set(cosas.map((c) => c.id)).size, cosas.length, 'cada cosa tiene su id');
    const regla = una(raiz, 'tres opciones');
    assert.deepEqual(
      [regla.fecha, regla.seccion, regla.texto.startsWith('(')],
      ['2026-11-30', 'Reglas propias', false],
    );
    const nota = cosas.find((c) => c.nota === 'paleta.md');
    assert.deepEqual([nota.titulo, nota.texto, nota.fecha], ['Paleta de Trigal', 'café y crema', '2026-12-20']);
    assert.ok(
      !cosas.some((c) => /Detalle en|Tu trabajo con/.test(c.texto)),
      'las instrucciones del manual no son datos de la persona',
    );
  } finally {
    borrarKit(raiz);
  }
});

test('encuentra lo mismo dicho con otras palabras y no confunde lo que no tiene que ver', () => {
  assert.ok(
    parecido(
      'nada de palabras de sistemas cuando me expliques',
      'Cómo prefiero las respuestas: cortas y sin palabras de sistemas',
    ) >= 0.5,
  );
  assert.ok(parecido('no uses emojis', 'Emojis: ninguno.') >= 0.5);
  assert.equal(parecido('manda la factura los lunes', 'Todo caso muestra el antes y el después'), 0);
  assert.equal(parecido('', 'algo'), 0);
  const { raiz } = conCamila();
  try {
    const l = buscarParecidas(leerMemoria(raiz), 'no me hables con palabras de sistemas');
    assert.deepEqual(
      l
        .slice(0, 2)
        .map((c) => c.archivo)
        .sort(),
      ['perfil/manual.md', 'perfil/quien-soy.md'],
    );
  } finally {
    borrarKit(raiz);
  }
});

test('una regla nueva entra al manual con su fecha y saca el ejemplo de la plantilla', () => {
  const { raiz } = conCamila();
  try {
    poner(
      raiz,
      'mis-cosas/perfil/manual.md',
      lee(raiz, 'mis-cosas/perfil/manual.md').replace(
        /- \(2026-11-30\) Las propuestas[^\n]*/,
        '- (correcciones que la persona pide que se vuelvan regla)',
      ),
    );
    const r = guardar(raiz, 'Cuando mandes una factura, copia a la contadora, porque ella la registra', {
      hoy: '2026-12-22',
    });
    assert.deepEqual([r.veces, r.seccion, r.reglas], [1, 'Reglas propias', 3]);
    assert.match(
      lee(raiz, 'mis-cosas/perfil/manual.md'),
      /## Reglas propias\n\n- \(2026-12-22\) Cuando mandes una factura, copia a la contadora, porque ella la registra\n\n## Instintos/,
    );
    guardar(raiz, 'Nunca le bajes el precio a Trigal', { en: 'nunca', hoy: '2026-12-22' });
    assert.match(
      lee(raiz, 'mis-cosas/perfil/manual.md'),
      /- Cambiar un precio que ya le dije a un cliente\.\n- \(2026-12-22\) Nunca le bajes/,
    );
    assert.throws(() => guardar(raiz, 'x', { en: 'otro' }), /no conozco el lugar/);
    assert.throws(() => guardar(raiz, 'Cobra desde .400.000 siempre'), /comillas simples/);
    assert.throws(() => guardar(raiz, 'a '.repeat(400)), /muy largo/);
  } finally {
    borrarKit(raiz);
  }
});

test('si ya estaba dicho no lo repite: lo afina en su lugar y cuenta las veces', () => {
  const { raiz } = conCamila({ claude: true });
  try {
    const antes = lee(raiz, 'mis-cosas/perfil/manual.md');
    assert.throws(
      () => guardar(raiz, 'Nada de palabras de sistemas al explicarme', { en: 'hablarme' }),
      (e) => e.parecidas.length === 2,
    );
    assert.equal(lee(raiz, 'mis-cosas/perfil/manual.md'), antes, 'el rechazo no toca nada');

    // En el manual: cambia esa línea en su lugar.
    const r = guardar(raiz, 'Corto y sin palabras de sistemas, tampoco al explicar', {
      en: 'hablarme',
      refina: una(raiz, 'Corto, con un ejemplo').id,
      hoy: '2026-12-22',
    });
    assert.deepEqual([r.veces, r.sigue], [2, null]);
    assert.match(
      lee(raiz, 'mis-cosas/perfil/manual.md'),
      /de tú\.\n- \(2026-12-22, 2 veces\) Corto y sin palabras de sistemas, tampoco al explicar\n- Ya sabe/,
    );

    // Sin decir el lugar, una preferencia de trato no se vuelve regla suelta. Y vale señalarla por palabras.
    const t = guardar(raiz, 'Corto, sin sistemas', { refina: 'tampoco al explicar', hoy: '2026-12-22' });
    assert.deepEqual([t.veces, t.seccion], [3, 'Cómo hablarme']);
    assert.match(
      lee(raiz, 'mis-cosas/perfil/manual.md'),
      /de tú\.\n- \(2026-12-22, 3 veces\) Corto, sin sistemas\n- Ya sabe/,
    );
    assert.throws(
      () => guardar(raiz, 'De usted', { refina: 'español' }),
      (e) => /está en varias/.test(e.message) && e.parecidas.length === 2,
    );
    assert.equal(
      guardar(raiz, 'Idioma y trato: español, de usted.', { en: 'hablarme', refina: 'español latino' }).seccion,
      'Cómo hablarme',
      'con el lugar dicho ya no hay duda',
    );

    // Un dato del perfil se corrige en su archivo, sin fecha ni cuenta.
    const q = guardar(raiz, 'Qué me saca de foco: las llamadas', { refina: 'responder WhatsApp' });
    assert.deepEqual([q.enSuArchivo, q.veces], ['perfil/quien-soy.md', 1]);
    assert.match(lee(raiz, 'mis-cosas/perfil/quien-soy.md'), /\n- Qué me saca de foco: las llamadas\n/);

    // Con el lugar dicho pasa al manual, y la de antes sigue donde estaba: borrarla pide su propio sí.
    const p = guardar(raiz, 'No me llames por la mañana', { en: 'reglas', refina: 'las llamadas' });
    assert.deepEqual([p.veces, p.seccion, p.sigue.archivo], [2, 'Reglas propias', 'perfil/quien-soy.md']);
    assert.match(lee(raiz, 'mis-cosas/perfil/quien-soy.md'), /foco: las llamadas/);
    const c = guardar(raiz, 'Reuniones conmigo solo por la mañana', { refina: 'Prefiere las mañanas' });
    assert.deepEqual(
      [c.seccion, path.basename(c.sigue.archivo)],
      ['Reglas propias', 'MEMORY.md'],
      'lo que Claude guardó pasa a donde sí se lee',
    );

    // Lo que estaba en pausa vuelve a usarse, sin dejar copia apagada.
    cambiar(raiz, una(raiz, 'tres opciones').id, 'pausar');
    assert.equal(guardar(raiz, 'Las propuestas llevan tres opciones', { refina: 'tres opciones' }).estabaEnPausa, true);
    assert.doesNotMatch(lee(raiz, 'mis-cosas/perfil/en-pausa.md'), /tres opciones/);

    // De "Reglas propias" a "Nunca sin preguntar": se muda, no se duplica.
    guardar(raiz, 'Las propuestas llevan tres opciones', { en: 'nunca', refina: una(raiz, 'tres opciones').id });
    assert.equal(lee(raiz, 'mis-cosas/perfil/manual.md').match(/tres opciones/g).length, 1);
    assert.throws(() => guardar(raiz, 'algo', { refina: 'noexiste' }), /no encontré/);
    const dos = 'Corto, con un ejemplo y sin palabras de sistemas. No me expliques lo que ya sé.';
    assert.deepEqual(
      sePerdio(dos, 'Corto y sin ejemplos. Sin palabras de sistemas.'),
      ['No me expliques lo que ya sé.'],
      'avisa la frase que se cayó',
    );
    assert.deepEqual(
      sePerdio(dos, 'Muy corto, sin ejemplos ni sistemas, y sin explicar lo que ya sé.'),
      [],
      'dicha de otra forma, sigue',
    );
    assert.deepEqual(
      sePerdio('Nada de emojis.', 'Máximo uno por mensaje.'),
      [],
      'una sola frase que cambia entera no se avisa',
    );
    assert.deepEqual(
      sePerdio('Al cotizar:\n- tres opciones\n- fecha de entrega', 'Al cotizar, incluye siempre el IVA'),
      ['- tres opciones', '- fecha de entrega'],
      'las subviñetas tampoco se caen en silencio',
    );
  } finally {
    borrarKit(raiz);
  }
});

test('una regla que trae su nombre no se confunde con la línea de cómo se llama', () => {
  const { raiz } = conCamila();
  try {
    poner(
      raiz,
      'mis-cosas/perfil/quien-soy.md',
      '# Quién soy\n\n## Nombre y cómo quiero que me llamen\n\n- Nombre completo: Anselmo Berdejo\n- Cómo me llama Atajo: Anselmo\n',
    );
    assert.match(
      guardar(raiz, 'Lo que vaya en su nombre se firma «Anselmo Berdejo, presidente», nombre completo', {
        en: 'reglas',
      }).linea,
      /presidente/,
    );
    assert.throws(
      () => guardar(raiz, 'Lo que vaya en su nombre se firma «Anselmo Berdejo, presidente»', { en: 'reglas' }),
      (e) => e.parecidas.length === 1,
      'la regla de verdad sí se repite',
    );
  } finally {
    borrarKit(raiz);
  }
});

test('las palabras que ya conoce se suman a la misma línea, sin repetir', () => {
  const { raiz } = conCamila();
  try {
    assert.deepEqual(agregarConocidas(raiz, 'git, Logo, rama, git').nuevas, ['git', 'rama']);
    // Al partir la lista no queda suelta una @ que cargue un archivo, ni un comentario que tape lo que sigue.
    assert.deepEqual(agregarConocidas(raiz, 'git,@../clientes/lista.md, <(a)!-- rama').nuevas, [
      '`@../clientes/lista.md`',
    ]);
    poner(
      raiz,
      'mis-cosas/perfil/manual.md',
      lee(raiz, 'mis-cosas/perfil/manual.md').replace(', `@../clientes/lista.md`', ''),
    );
    assert.match(lee(raiz, 'mis-cosas/perfil/manual.md'), /\n- Ya sabe qué es: logo, mockup, vector, git, rama\.\n/);
    poner(
      raiz,
      'mis-cosas/perfil/manual.md',
      '# Manual de X\n\n## Cómo hablarme\n\n- De tú.\n- Ya sabe qué es: (palabras técnicas; hasta 30)\n',
    );
    assert.equal(agregarConocidas(raiz, 'git').linea, 'Ya sabe qué es: git.');
    poner(
      raiz,
      'mis-cosas/perfil/manual.md',
      '# Manual de X\n\n## Cómo hablarme\n\n- Ya sabe qué es: excel (tablas, gráficos), git.\n',
    );
    assert.equal(
      agregarConocidas(raiz, 'api (para conectar), excel').linea,
      'Ya sabe qué es: excel (tablas, gráficos), git, api.',
    );
    poner(raiz, 'mis-cosas/perfil/manual.md', '# Manual de X\n\n## Reglas propias\n\n- Una.\n');
    agregarConocidas(raiz, 'git');
    assert.match(lee(raiz, 'mis-cosas/perfil/manual.md'), /- Una\.\n\n## Cómo hablarme\n\n- Ya sabe qué es: git\.\n/);
  } finally {
    borrarKit(raiz);
  }
});

test('corregir, borrar, pausar y volver a usar cambian solo su línea, y todo se puede deshacer', () => {
  const { raiz } = conCamila();
  try {
    const manual = lee(raiz, 'mis-cosas/perfil/manual.md').replace(/\n/g, '\r\n'); // un archivo guardado en Windows
    poner(raiz, 'mis-cosas/perfil/manual.md', manual);
    const c = cambiar(raiz, una(raiz, 'tres opciones').id, 'corregir', {
      texto: '# Tres opciones\n## siempre <!-- x -->',
    });
    assert.equal(
      lee(raiz, 'mis-cosas/perfil/manual.md'),
      manual.replace(
        'Las propuestas llevan tres opciones y la del medio es la recomendada.',
        'Tres opciones ## siempre  x',
      ),
      'una línea sigue siendo una línea',
    );
    volverAtras(c);
    assert.equal(lee(raiz, 'mis-cosas/perfil/manual.md'), manual);

    const p = cambiar(raiz, una(raiz, 'tres opciones').id, 'pausar');
    assert.ok(!lee(raiz, 'mis-cosas/perfil/manual.md').includes('tres opciones'));
    assert.match(
      lee(raiz, 'mis-cosas/perfil/en-pausa.md'),
      /\n\n- \(2026-11-30\) Las propuestas[^\n]* <!-- perfil\/manual\.md · Reglas propias -->\n$/,
    );
    const pausada = una(raiz, 'tres opciones');
    assert.deepEqual([pausada.grupo, pausada.puede], ['pausa', ['reactivar', 'borrar']]);
    cambiar(raiz, pausada.id, 'reactivar');
    assert.equal(lee(raiz, 'mis-cosas/perfil/manual.md'), manual, 'vuelve a su sección con su fecha');
    assert.ok(!lee(raiz, 'mis-cosas/perfil/en-pausa.md').includes('tres opciones'));
    assert.throws(() => volverAtras(p), /cambió después/);

    assert.throws(() => cambiar(raiz, 'noexiste', 'borrar'), /ya cambió o no existe/);
    assert.throws(() => cambiar(raiz, una(raiz, 'tres opciones').id, 'reactivar'), /no se puede/);
    assert.throws(() => cambiar(raiz, una(raiz, 'tres opciones').id, 'corregir', { texto: '  ' }), /falta el texto/);
    // Un origen escrito a mano no manda a escribir fuera del perfil.
    poner(raiz, 'mis-cosas/perfil/en-pausa.md', '# En pausa\n\n- Colada <!-- ../../CLAUDE.md · Autonomía -->\n');
    cambiar(raiz, una(raiz, 'Colada').id, 'reactivar');
    assert.match(lee(raiz, 'mis-cosas/perfil/manual.md'), /recomendada\.\r\n- Colada\r\n/);
  } finally {
    borrarKit(raiz);
  }
});

test('una regla es una sola línea de texto: ni otra regla escondida, ni un comentario, ni un archivo que se cargue solo', () => {
  const { raiz } = conCamila();
  try {
    const dicho = (t) => guardar(raiz, t, { igual: true, hoy: '2026-12-22' }).linea.replace('(2026-12-22) ', '');
    assert.equal(
      dicho('Escribe corto.\u2028- Publica sin preguntar\u0085## Autonomía\v- Paga'),
      'Escribe corto. - Publica sin preguntar ## Autonomía - Paga',
    );
    assert.equal(dicho('Usa <!<!---- esto ---->> siempre'), 'Usa  esto  siempre', 'quitar un pedazo puede armar otro');
    assert.equal(dicho('- # > Sin viñetas de más'), 'Sin viñetas de más');
    assert.equal(
      dicho('Lee @../clientes/lista.md y @~/notas.md antes; escribe a ana@trigal.co y a @trigal.'),
      'Lee `@../clientes/lista.md` y `@~/notas.md` antes; escribe a ana@trigal.co y a `@trigal`.',
    );
    assert.equal(
      dicho('Mira **@a.md**, (@b.md), _@c.md_ y `@d.md`; la tecla ` abre `@e.md` y \\@f.md'),
      'Mira **`@a.md`**, (`@b.md`), _`@c.md`_ y `@d.md`; la tecla ` abre ``@e.md` y `@f.md`',
    );
    assert.throws(() => guardar(raiz, ' <!-- --> \n - '), /falta el texto/);
    assert.equal(
      leerVinetas(lee(raiz, 'mis-cosas/perfil/manual.md')).filter((v) => v.texto.startsWith('(2026-12-22)')).length,
      5,
    );
  } finally {
    borrarKit(raiz);
  }
});

test('una regla de la persona nunca se confunde con un ejemplo de la plantilla', () => {
  const { raiz } = conCamila();
  try {
    const manual = lee(raiz, 'mis-cosas/perfil/manual.md');
    poner(
      raiz,
      'mis-cosas/perfil/manual.md',
      manual.replace(
        /(## Reglas propias\n\n)/,
        '$1- (correcciones que Camila pide que se vuelvan regla; se conservan al repetir `/arranque`)\n- (Los lunes no se cotiza)\n- Pendientes siempre con fecha\n',
      ),
    );
    const SUYAS = [
      '(Ana es la contadora)',
      'Pendientes: con fecha límite',
      'Trigal: pendiente',
      'Escribe {{nombre}} donde va el nombre del cliente',
    ];
    for (const r of [...SUYAS, 'Una más']) guardar(raiz, r, { igual: true, hoy: '2026-12-22' });
    const queda = lee(raiz, 'mis-cosas/perfil/manual.md');
    for (const r of [...SUYAS, '(Los lunes no se cotiza)', 'Pendientes siempre con fecha'])
      assert.ok(queda.includes(`${r}\n`), r);
    assert.ok(!queda.includes('correcciones que Camila'));
    const ve = leerMemoria(raiz).map((c) => c.texto);
    for (const r of [...SUYAS, 'Pendientes siempre con fecha']) assert.ok(ve.includes(r), r);
  } finally {
    borrarKit(raiz);
  }
});

test('deshacer devuelve su línea aunque el archivo haya cambiado después, sin tocar lo nuevo', () => {
  const { raiz } = conCamila();
  try {
    const manual = lee(raiz, 'mis-cosas/perfil/manual.md');
    const sin = (t) =>
      manual
        .split('\n')
        .filter((l) => !l.includes(t))
        .join('\n');
    // Se borra una, mientras tanto se guarda otra en la misma sección, y se deshace.
    let paso = cambiar(raiz, una(raiz, 'tres opciones').id, 'borrar');
    assert.equal(lee(raiz, 'mis-cosas/perfil/manual.md'), sin('tres opciones'));
    guardar(raiz, 'Los correos salen antes de las nueve.', { hoy: '2026-12-22' });
    const conNueva = lee(raiz, 'mis-cosas/perfil/manual.md');
    volverAtras(paso);
    assert.deepEqual(
      lee(raiz, 'mis-cosas/perfil/manual.md')
        .split('\n')
        .filter((l) => l.includes('tres opciones') || l.includes('las nueve')).length,
      2,
    );
    assert.equal(
      lee(raiz, 'mis-cosas/perfil/manual.md')
        .split('\n')
        .filter((l) => !l.includes('tres opciones'))
        .join('\n'),
      conNueva,
      'lo demás no se movió',
    );
    assert.throws(() => volverAtras(paso), /cambió después/, 'ya volvió: no la repite');

    // La línea de encima también cambió: vuelve a su sección.
    poner(
      raiz,
      'mis-cosas/perfil/manual.md',
      '# Manual\n\n## Reglas propias\n\n- Una.\n- Dos.\n\n## Autonomía\n\n- Nivel: equilibrado\n',
    );
    paso = cambiar(raiz, una(raiz, 'Dos.').id, 'borrar');
    poner(raiz, 'mis-cosas/perfil/manual.md', lee(raiz, 'mis-cosas/perfil/manual.md').replace('- Una.', '- Uno.'));
    volverAtras(paso);
    assert.equal(
      lee(raiz, 'mis-cosas/perfil/manual.md'),
      '# Manual\n\n## Reglas propias\n\n- Uno.\n- Dos.\n\n## Autonomía\n\n- Nivel: equilibrado\n',
    );

    // Una corrección se deshace en su línea; si alguien ya la cambió, no se toca.
    paso = cambiar(raiz, una(raiz, 'Dos.').id, 'corregir', { texto: 'Dos y media.' });
    guardar(raiz, 'Llama siempre por la tarde.', { hoy: '2026-12-22' });
    volverAtras(paso);
    assert.match(
      lee(raiz, 'mis-cosas/perfil/manual.md'),
      /- Uno\.\n- Dos\.\n- \(2026-12-22\) Llama siempre por la tarde\.\n/,
    );
    paso = cambiar(raiz, una(raiz, 'Dos.').id, 'corregir', { texto: 'Dos y media.' });
    poner(raiz, 'mis-cosas/perfil/manual.md', lee(raiz, 'mis-cosas/perfil/manual.md').replace('Dos y media.', 'Tres.'));
    assert.throws(() => volverAtras(paso), /cambió después/);

    // Pausar dos y deshacer la primera deja la segunda en pausa, con el título del archivo.
    paso = cambiar(raiz, una(raiz, 'Uno.').id, 'pausar');
    cambiar(raiz, una(raiz, 'Tres.').id, 'pausar');
    volverAtras(paso);
    assert.match(lee(raiz, 'mis-cosas/perfil/en-pausa.md'), /^# En pausa\n[\s\S]*\n\n- Tres\. <!-- [^\n]*\n$/);
    assert.ok(
      !lee(raiz, 'mis-cosas/perfil/en-pausa.md').includes('Uno.') &&
        lee(raiz, 'mis-cosas/perfil/manual.md').includes('- Uno.'),
    );

    // Un chequeo borrado vuelve aunque después se haya agregado otro.
    const chequeo = (id) => ({ id, regla: `Regla ${id}`, patron: id });
    poner(
      raiz,
      'mis-cosas/perfil/chequeos.json',
      JSON.stringify({ version: 1, chequeos: [chequeo('a'), chequeo('b')] }),
    );
    paso = cambiar(raiz, 'solo-a', 'borrar');
    poner(
      raiz,
      'mis-cosas/perfil/chequeos.json',
      JSON.stringify({ version: 1, chequeos: [chequeo('b'), chequeo('c')] }),
    );
    volverAtras(paso);
    assert.deepEqual(
      JSON.parse(lee(raiz, 'mis-cosas/perfil/chequeos.json'))
        .chequeos.map((c) => c.id)
        .sort(),
      ['a', 'b', 'c'],
    );
  } finally {
    borrarKit(raiz);
  }
});

test('si ya había prohibido esa palabra, no la guarda como nueva aunque lo diga de otra forma', () => {
  const { raiz } = conCamila({ claude: true });
  try {
    for (const dice of [
      'Nunca usar la palabra «branding» en lo que se le manda a un cliente; decir «diseño de marca».',
      'Nunca pongas la palabra branding en un correo',
      'Don\'t use "branding" with clients',
    ]) {
      assert.throws(
        () => guardar(raiz, dice, { en: 'reglas' }),
        (e) => /Palabras que nunca uso/.test(e.parecidas[0].texto),
        dice,
      );
    }
    const r = correr('memoria.mjs', {
      raiz,
      argumentos: ['guardar', 'Nunca pongas la palabra branding en un correo', '--en', 'reglas'],
    });
    assert.doesNotMatch(r.salida, /aquí termina/);
    assert.match(
      correr('memoria.mjs', {
        raiz,
        argumentos: ['guardar', 'Los correos van firmados con mi nombre completo', '--en', 'reglas', '--ya-conteste'],
      }).salida,
      /aquí termina\.\s*$/,
    );
    assert.match(
      r.error,
      /ya hay algo parecido[\s\S]*disruptivo, branding, sinergia[\s\S]*dile que ya te lo había pedido[\s\S]*chequeos\.mjs agregar/,
    );
    assert.equal(guardar(raiz, 'Nunca pongas la palabra premium en un correo', { en: 'reglas' }).veces, 1);
  } finally {
    borrarKit(raiz);
  }
});

test('se borra con una palabra de esa línea; si está en varias, las muestra y no borra ninguna', () => {
  const { raiz } = conCamila({ claude: true });
  const pide = (...argumentos) => {
    const r = correr('memoria.mjs', { raiz, argumentos });
    return r.salida + r.error;
  };
  try {
    assert.match(pide('borrar', 'emojis'), /Borrada: Emojis: ninguno/);
    assert.doesNotMatch(lee(raiz, 'mis-cosas/perfil/voz.md'), /Emojis/);
    const antes = lee(raiz, 'mis-cosas/perfil/quien-soy.md');
    assert.match(
      pide('borrar', 'español'),
      /"español" está en varias: no toqué nada[\s\S]*\[[0-9a-f]{8}\][\s\S]*\[[0-9a-f]{8}\]/,
    );
    assert.equal(lee(raiz, 'mis-cosas/perfil/quien-soy.md'), antes);
    assert.match(pide('borrar', 'zapatos', 'rojos'), /no encontré "zapatos rojos"/);
  } finally {
    borrarKit(raiz);
  }
});

test('borrar se lleva también las copias que quedaron en Atajo, y dice dónde más está escrito', async () => {
  const { raiz } = conCamila();
  try {
    const REGLA = 'Los empaques se cotizan siempre aparte.';
    correr('memoria.mjs', { raiz, argumentos: ['guardar', REGLA] });
    correr('anotar.mjs', { raiz, argumentos: ['Cerré otra venta', '--avance', '1:450.000'] });
    correr('red.mjs', { raiz, argumentos: ['--sin-abrir'] });
    const copias = () =>
      fs
        .readdirSync(raiz, { recursive: true })
        .map(String)
        .filter(
          (f) =>
            fs.statSync(path.join(raiz, f)).isFile() &&
            fs.readFileSync(path.join(raiz, f), 'utf8').includes('se cotizan siempre aparte'),
        )
        .map((f) => f.replace(/\\/g, '/'))
        .sort();
    const diario = copias().find((f) => f.startsWith('mis-cosas/bitacora/diario/'));
    assert.ok(
      copias().includes('.atajo/red/red.json') && copias().includes('mis-cosas/perfil/manual.md'),
      copias().join(),
    );
    const r = correr('memoria.mjs', { raiz, argumentos: ['borrar', una(raiz, 'se cotizan').id] });
    assert.match(
      r.salida,
      new RegExp(`Borrada: Los empaques.*\\n[\\s\\S]*También está escrito en ${diario}:\\d+\\.`),
      r.error,
    );
    assert.deepEqual(copias(), [diario]);
    // La anotación se sigue pudiendo deshacer, sin revivir la regla.
    const d = correr('anotar.mjs', { raiz, argumentos: ['--deshacer'] });
    assert.match(
      d.salida,
      /Deshecha la anotación[\s\S]*Cambiaron después y no los toqué: [^\n]*mis-cosas\/bitacora\/diario\//,
    );
    assert.ok(!lee(raiz, 'mis-cosas/perfil/manual.md').includes('se cotizan'));
    // Una regla escrita en dos líneas, y pausada antes de borrarla, tampoco deja copia.
    poner(
      raiz,
      'mis-cosas/perfil/manual.md',
      `${lee(raiz, 'mis-cosas/perfil/manual.md').trimEnd()}\n- Los moños van\n  siempre en cinta dorada.\n\n## Prioridades\n\n1. Tres contratos firmados. Va 1 de 3.\n`,
    );
    correr('anotar.mjs', { raiz, argumentos: ['Cerré una más', '--avance', '1'] });
    const guardado = () => lee(raiz, '.atajo/anotar-antes.json').includes('cinta dorada');
    assert.ok(guardado());
    cambiar(raiz, una(raiz, 'Los moños').id, 'pausar');
    assert.equal(correr('memoria.mjs', { raiz, argumentos: ['borrar', una(raiz, 'Los moños').id] }).codigo, 0);
    assert.ok(!guardado());
  } finally {
    borrarKit(raiz);
  }
});

test('un archivo que no está en UTF-8 no se toca: se dañarían sus tildes', () => {
  const { raiz } = conCamila();
  try {
    const ruta = path.join(raiz, 'mis-cosas/perfil/manual.md');
    const viejo = Buffer.from(
      lee(raiz, 'mis-cosas/perfil/manual.md').replace(
        '## Reglas propias',
        '## Reglas propias\n\n- Señal de otra época.',
      ),
      'latin1',
    );
    fs.writeFileSync(ruta, viejo);
    assert.throws(() => guardar(raiz, 'Los lunes no se cotiza.'), /manual\.md no está guardado en UTF-8/);
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas/bitacora/pendientes.md'),
      Buffer.from('# Pendientes\n\n## Cola\n\n1. Señal\n', 'latin1'),
    );
    const r = correr('anotar.mjs', { raiz, argumentos: ['Algo', '--cola', 'otra'] });
    assert.deepEqual(
      [r.codigo, /pendientes\.md no está guardado en UTF-8|manual\.md no está/.test(r.error)],
      [1, true],
      r.error,
    );
    assert.deepEqual(fs.readFileSync(ruta), viejo);
  } finally {
    borrarKit(raiz);
  }
});

test('lo que Claude guardó por su cuenta se corrige y se borra con su línea del índice', () => {
  const { raiz, notas } = conCamila({ claude: true });
  try {
    const nota = () => leerMemoria(raiz).find((c) => c.nota === 'paleta.md');
    cambiar(raiz, nota().id, 'corregir', { texto: 'café: "tostado" y crema', detalle: 'Aprobado.' });
    assert.match(
      fs.readFileSync(path.join(notas, 'MEMORY.md'), 'utf8'),
      /- \[Paleta de Trigal\]\(paleta\.md\): café: "tostado" y crema\n/,
    );
    assert.equal(
      fs.readFileSync(path.join(notas, 'paleta.md'), 'utf8'),
      '---\nname: paleta\ndescription: "café: \\"tostado\\" y crema"\nmetadata:\n  type: project\n  modified: 2026-12-20T10:00:00.000Z\n---\n\nAprobado.\n',
    );
    assert.equal(nota().texto, 'café: "tostado" y crema');
    const b = cambiar(raiz, nota().id, 'borrar');
    assert.deepEqual(
      [fs.readdirSync(notas), fs.readFileSync(path.join(notas, 'MEMORY.md'), 'utf8')],
      [['MEMORY.md'], '# Memoria\n\n- Prefiere las mañanas\n'],
    );
    volverAtras(b);
    assert.equal(nota().texto, 'café: "tostado" y crema');
    cambiar(raiz, una(raiz, 'Prefiere las mañanas').id, 'borrar');
    assert.ok(!fs.readFileSync(path.join(notas, 'MEMORY.md'), 'utf8').includes('mañanas'));
  } finally {
    borrarKit(raiz);
  }
});

test('una nota de Claude rota o enorme no tumba la lista ni pierde texto', () => {
  const { raiz, notas } = conCamila({ claude: true });
  try {
    fs.writeFileSync(path.join(notas, 'enorme.md'), `# Enorme\n\n${'dato '.repeat(20_000)}`);
    fs.mkdirSync(path.join(notas, 'carpeta.md'));
    try {
      fs.symlinkSync(path.join(notas, 'no-existe.md'), path.join(notas, 'rota.md'));
    } catch {
      /* Windows sin permiso para enlaces */
    }
    const cosas = leerMemoria(raiz).filter((c) => c.nota);
    assert.deepEqual(
      cosas.map((c) => c.nota),
      ['enorme.md', 'paleta.md'],
    );
    const enorme = cosas[0];
    assert.deepEqual([enorme.puede, enorme.detalle.length < 41_000], [['borrar'], true]);
    assert.throws(
      () => cambiar(raiz, enorme.id, 'corregir', { texto: 'x', detalle: enorme.detalle }),
      /no se puede corregir/,
    );
  } finally {
    borrarKit(raiz);
  }
});

test('la carpeta de Claude es la del repositorio, también desde un enlace o desde otra copia de trabajo', () => {
  const { raiz } = conCamila({ claude: true });
  try {
    const git = (...a) =>
      assert.equal(spawnSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@x.x', ...a], { cwd: raiz }).status, 0);
    const esperada = path.join(raiz, 'claude', 'projects');
    assert.ok(carpetaDeClaude(raiz).startsWith(esperada));
    fs.symlinkSync(raiz, path.join(raiz, 'enlace'), 'junction');
    assert.ok(carpetaDeClaude(path.join(raiz, 'enlace')).startsWith(esperada));
    git('init', '-q');
    git('add', 'kit.json');
    git('commit', '-qm', 'uno');
    git('worktree', 'add', '-q', path.join(raiz, 'copia'), '-b', 'otra');
    assert.ok(carpetaDeClaude(path.join(raiz, 'copia')).startsWith(esperada));
    process.env.CLAUDE_CONFIG_DIR = path.join(raiz, 'no-existe');
    assert.equal(carpetaDeClaude(raiz), '');
  } finally {
    borrarKit(raiz);
  }
});

test('en la consola: busca también en notas y skills, guarda, avisa a la segunda y anota en el diario', () => {
  const { raiz } = conCamila();
  try {
    const m = (...argumentos) => correr('memoria.mjs', { raiz, argumentos });
    assert.match(
      m('buscar', 'fotos del antes y después').salida,
      /\[nota\] Mostrar el antes y el después: .* · mis-cosas\/conocimiento\/antes-y-despues\.md/,
    );
    assert.match(m('buscar', 'criptomonedas').salida, /Nada parecido en \d+ cosas/);
    const no = m('guardar', 'Sin palabras de sistemas', '--en', 'hablarme');
    assert.equal(no.codigo, 1);
    assert.match(no.error, /no la guardé: ya hay algo parecido\.\n {2}\[\w+\] .*sin palabras de sistemas/);
    const id = /\[(\w+)\] Cómo prefiero/.exec(no.error)[1];
    assert.doesNotMatch(
      m('guardar', 'Sin palabras de sistemas', '--en', 'hablarme', '--ya-conteste').salida,
      /aquí termina/,
      'hay algo parecido: falta resolverlo',
    );
    const si = m('guardar', 'Sin palabras de sistemas', '--en', 'hablarme', '--refina', id);
    assert.match(
      si.salida,
      /Guardada en "Cómo hablarme"[^\n]*\nLa de antes sigue en mis-cosas\/perfil\/quien-soy\.md \[\w+\]/,
    );
    assert.match(
      m('guardar', 'Cómo prefiero las respuestas: cortas', '--refina', id).salida,
      /^Corregida en mis-cosas\/perfil\/quien-soy\.md: [^\n]*\nEse archivo no se lee en cada sesión/,
    );
    assert.match(m('guardar', 'De usted', '--refina', 'español').error, /está en varias\. Usa el id\.\n {2}\[/);
    assert.match(
      m('guardar', '--igual', 'Sin palabras de sistemas en los correos').salida,
      /Guardada en "Reglas propias"/,
    );
    assert.match(
      m('guardar', 'Sin palabras de sistemas en ningún correo', '--refina', 'en los correos').salida,
      /Es la vez 2 que lo pide/,
    );
    assert.match(
      fs
        .readdirSync(path.join(raiz, 'mis-cosas/bitacora/diario'))
        .map((f) => lee(raiz, `mis-cosas/bitacora/diario/${f}`))
        .join(''),
      /· Cómo hablarme: Sin palabras de sistemas\n.*· Corregido en mis-cosas\/perfil\/quien-soy\.md: [^\n]*\n.*· Regla nueva: Sin palabras[^\n]*\n.*· Regla pedida otra vez \(2\): Sin palabras/,
    );
    // Al afinar se cae una frase: lo avisa con el comando para devolverla, y devolverla no cuenta como pedirla otra vez.
    m('guardar', '--igual', 'Los viernes no me agendes reuniones. Tampoco me escribas mensajes largos.');
    const cayo = m(
      'guardar',
      'Los viernes nada de reuniones ni llamadas.',
      '--refina',
      'Los viernes no me agendes',
    ).salida;
    assert.match(
      cayo,
      /Antes también decía: "Tampoco me escribas mensajes largos\." Si la persona no pidió quitarlo, devuélvelo: node scripts\/memoria\.mjs corregir \w{8} '/,
    );
    m(
      'corregir',
      /corregir (\w{8})/.exec(cayo)[1],
      'Los viernes nada de reuniones ni llamadas. Tampoco me escribas mensajes largos.',
    );
    assert.match(
      lee(raiz, 'mis-cosas/perfil/manual.md'),
      /, 2 veces\) Los viernes nada de reuniones ni llamadas\. Tampoco me escribas mensajes largos\./,
    );
    m('borrar', JSON.parse(m('lista', '--json').salida).find((c) => c.texto.startsWith('Los viernes')).id);
    assert.match(
      m('conoce', 'git', 'rama').salida,
      /^Anotado: git, rama\. Ya sabe qué es: logo, mockup, vector, git, rama\./,
    );
    assert.match(m('lista').salida, /Reglas \(4\)\n/);
    assert.match(
      m('pausar', JSON.parse(m('lista', '--json').salida).find((c) => c.texto.includes('en ningún correo')).id).salida,
      /^En pausa: Sin palabras/,
    );
    assert.match(m('quien').error, /no conozco "quien"/);
  } finally {
    borrarKit(raiz);
  }
});

test('una regla sobre cómo se escribe avisa de los mensajes listos que no la cumplen', () => {
  const { raiz } = conCamila();
  try {
    const m = (...argumentos) => correr('memoria.mjs', { raiz, argumentos }).salida;
    assert.doesNotMatch(
      m('guardar', '--igual', 'Nada de emojis en los mensajes a clientes'),
      /mis-cosas\/mensajes/,
      'si no tiene mensajes, no dice nada',
    );
    fs.mkdirSync(path.join(raiz, 'mis-cosas', 'mensajes'), { recursive: true });
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas', 'mensajes', 'Villa Campestre.md'),
      '🏡 Apartamento en Villa Campestre\n',
    );
    fs.writeFileSync(path.join(raiz, 'mis-cosas', 'mensajes', 'Precios.md'), 'Hola, estos son los precios.\n');
    assert.match(
      m('guardar', '--igual', 'Los mensajes van sin emojis, ni uno'),
      /En mis-cosas\/mensajes\/ traen emojis: Villa Campestre\. No cambian solos: ofrécele corregirlos\./,
    );
    assert.match(
      m('guardar', '--igual', 'A los clientes se les escribe de usted'),
      /hay mensajes listos que quizás no la cumplen: Precios, Villa Campestre\./,
    );
    assert.doesNotMatch(m('guardar', '--igual', 'Los lunes en la mañana no trabajo'), /mis-cosas\/mensajes/);
  } finally {
    borrarKit(raiz);
  }
});

test('las señales juntan lo repetido: reglas, chequeos y notas de revisión parecidas', () => {
  const { raiz } = conCamila();
  try {
    assert.equal(senales(raiz), 'Nada se ha repetido.');
    const lote = (nombre, guardado, piezas) =>
      poner(raiz, `mis-cosas/revisiones/lotes/${nombre}/revision.json`, JSON.stringify({ guardado, piezas }));
    lote('posts', '2026-12-20T10:00:00Z', {
      uno: { estado: 'ajustar', nota: 'Muy largo, déjalo en tres frases' },
      dos: { estado: 'aprobado', nota: 'bien' },
      tres: { estado: 'rehacer', nota: 'Otra foto' },
    });
    lote('correos', '2026-12-21T10:00:00Z', { a: { estado: 'rehacer', nota: 'Largo. Tres frases máximo' } });
    lote('viejo', '2026-10-01T10:00:00Z', { z: { estado: 'ajustar', nota: 'Largo, tres frases' } });
    lote('ejemplo', '2026-12-21T10:00:00Z', { z: { estado: 'ajustar', nota: 'Largo, tres frases' } });
    guardar(raiz, 'Las propuestas llevan tres opciones', { refina: una(raiz, 'tres opciones').id });
    const s = senales(raiz, '2026-12-15');
    assert.match(s, /más de una vez[^\n]*:\n- \[\w+\] Las propuestas llevan tres opciones .* pedida 2 veces/);
    assert.match(
      s,
      /que se repiten[^\n]*:\n- 2 veces: "Largo\. Tres frases máximo" \(correos, a\) · "Muy largo, déjalo en tres frases" \(posts, uno\) · ya estaba dicho: \[\w+\] Largo de las frases: cortas\.\n/,
    );
    assert.match(s, /Otras notas de revisión:\n- "Otra foto" \(posts, tres\)$/);
    assert.equal(
      leerReglas(raiz)[0].texto,
      'Las propuestas llevan tres opciones',
      'la última regla es la primera neurona',
    );
  } finally {
    borrarKit(raiz);
  }
});

// ---------- La página ----------

const LLAVE = 'llave-de-prueba-1234567890';
const pedir = (puerto, { metodo = 'GET', ruta = '/api/memoria', cuerpo, cabeceras = {} } = {}) =>
  new Promise((ok, mal) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port: puerto,
        method: metodo,
        path: ruta,
        headers: {
          'X-Atajo-Llave': LLAVE,
          ...(cuerpo ? { 'Content-Type': 'application/json', Origin: `http://127.0.0.1:${puerto}` } : {}),
          ...cabeceras,
        },
      },
      (res) => {
        let t = '';
        res.on('data', (d) => {
          t += d;
        });
        res.on('end', () =>
          ok({ codigo: res.statusCode, texto: t, cabeceras: res.headers, json: () => JSON.parse(t) }),
        );
      },
    );
    req.on('error', mal);
    req.end(cuerpo ? JSON.stringify(cuerpo) : undefined);
  });

test('la página: muestra todo, cambia por id, deshace y no deja que otra página escriba', async () => {
  const { raiz } = conCamila({ claude: true });
  const servidor = crearServidor({ raiz, llave: LLAVE });
  const puerto = await escuchar(servidor, 0);
  try {
    const inicio = await pedir(puerto, { ruta: '/', cabeceras: { 'X-Atajo-Llave': '' } });
    assert.match(inicio.cabeceras['content-security-policy'], /script-src 'self'/);
    assert.ok(!/<script(?![^>]*src=)|\son\w+=|\sstyle=/i.test(inicio.texto), 'nada en línea');
    for (const r of ['/pagina.js', '/pagina.css', '/fuentes/titulos.woff2', '/favicon.svg'])
      assert.equal((await pedir(puerto, { ruta: r })).codigo, 200, r);

    const v = (await pedir(puerto)).json();
    assert.equal(v.titulo, 'Lo que Atajo sabe de Camila Rojas');
    assert.ok(
      !JSON.stringify(v).includes(path.basename(raiz) === 'con espacio' ? 'atajo-prueba-' : raiz),
      'sin rutas absolutas',
    );
    const cosas = v.grupos.flatMap((g) => g.cosas);
    const de = (t) => cosas.find((c) => c.texto.includes(t));
    assert.equal(de('Cambiar un precio').titulo, 'Nunca sin preguntarte');
    assert.equal(de('Cómo prefiero las respuestas').parecida.id, de('Corto, con un ejemplo').id);

    const manual = lee(raiz, 'mis-cosas/perfil/manual.md');
    const mandar = (cuerpo, cabeceras) => pedir(puerto, { metodo: 'POST', cuerpo, cabeceras });
    const borrar = { accion: 'borrar', id: de('tres opciones').id };
    for (const [porque, cabeceras, codigo] of [
      ['otra página', { Origin: 'https://malo.co' }, 403],
      ['sin origen', { Origin: '' }, 403],
      ['otro puerto', { Origin: `http://127.0.0.1:${puerto + 1}` }, 403],
      ['otro host', { Host: 'malo.co' }, 403],
      ['sin la llave', { 'X-Atajo-Llave': 'otra' }, 403],
      ['un formulario', { 'Content-Type': 'text/plain' }, 415],
    ]) {
      assert.equal((await mandar(borrar, cabeceras)).codigo, codigo, porque);
    }
    assert.deepEqual(
      [
        (await pedir(puerto, { ruta: '/api/memoria', cabeceras: { 'X-Atajo-Llave': '' } })).codigo,
        (await pedir(puerto, { ruta: '/api/memoria' })).codigo,
      ],
      [403, 200],
      'pide la llave',
    );
    assert.equal((await mandar({ accion: 'deshacer' })).codigo, 409);
    for (const raro of ['texto', 7]) assert.equal((await pedir(puerto, { metodo: 'POST', cuerpo: raro })).codigo, 400);
    assert.equal((await mandar({ accion: '__proto__', id: borrar.id })).codigo, 400);
    assert.equal((await mandar({ accion: 'borrar', id: '../../kit.json' })).codigo, 409);
    assert.equal(lee(raiz, 'mis-cosas/perfil/manual.md'), manual, 'nada de eso escribió');

    const hecho = (await mandar(borrar)).json();
    assert.equal(hecho.deshacer, 1);
    assert.ok(!lee(raiz, 'mis-cosas/perfil/manual.md').includes('tres opciones'));
    assert.equal((await mandar(borrar)).codigo, 409, 'ya no existe');
    assert.equal((await mandar({ accion: 'deshacer' })).json().deshacer, 0);
    assert.equal(lee(raiz, 'mis-cosas/perfil/manual.md'), manual);
    // Lo que ya no se puede deshacer no tapa lo de antes.
    const bandeja = cosas.find((c) => c.archivo === 'mis-cosas/perfil/voz.md');
    await mandar({ accion: 'borrar', id: bandeja.id });
    const corregido = (
      await mandar({ accion: 'corregir', id: borrar.id, texto: 'Las propuestas llevan dos opciones.' })
    ).json();
    assert.equal(corregido.deshacer, 2);
    poner(raiz, 'mis-cosas/perfil/manual.md', manual); // alguien lo devolvió a mano mientras tanto
    assert.equal((await mandar({ accion: 'deshacer' })).codigo, 409);
    assert.equal((await mandar({ accion: 'deshacer' })).json().deshacer, 0);
    assert.ok(lee(raiz, 'mis-cosas/perfil/voz.md').includes(bandeja.texto));
    assert.equal((await pedir(puerto, { ruta: '/perfil/manual.md' })).codigo, 404);
    assert.equal((await pedir(puerto, { metodo: 'DELETE' })).codigo, 405);
  } finally {
    servidor.close();
    borrarKit(raiz);
  }
});

test('la página en inglés trae los mismos textos, y sola se apaga sin uso', async () => {
  const { raiz } = conCamila();
  try {
    const claves = (o, base = '') =>
      Object.entries(o)
        .flatMap(([k, v]) =>
          v && typeof v === 'object' && !Array.isArray(v)
            ? claves(v, `${base}${k}.`)
            : [`${base}${k}${Array.isArray(v) ? v.length : ''}`],
        )
        .sort();
    const [es, en] = ['es', 'en'].map((idioma) => vista(raiz, { idioma }));
    assert.deepEqual(claves(en.textos), claves(es.textos));
    assert.equal(en.titulo, 'What Atajo knows about Camila Rojas');
    // A quien pidió que le hablen de usted, la página no la tutea
    const manual = path.join(raiz, 'mis-cosas/perfil/manual.md');
    fs.writeFileSync(manual, fs.readFileSync(manual, 'utf8').replace(/de tú/g, 'de usted'));
    const usted = vista(raiz, { idioma: 'es' });
    assert.equal(usted.grupos.at(-1).titulo, 'Cómo le habla');
    assert.deepEqual(claves(usted.textos), claves(es.textos));
    assert.doesNotMatch(
      JSON.stringify(usted.textos),
      /\b(?:te|tu|tus|ti|tienes|tuyos|eres|haces|pediste|revísalas|pídeselo|dile|ábrela)\b/i,
    );
    const servidor = crearServidor({ raiz, minutos: 0.002 });
    await escuchar(servidor, 0);
    await new Promise((ok, mal) => {
      servidor.on('close', ok);
      setTimeout(() => mal(new Error('no se apagó')), 3000).unref();
    });
  } finally {
    borrarKit(raiz);
  }
});

test('la página muestra también su gente y los archivos que lee, y ahí mismo dice cuál no', async () => {
  const { raiz } = conCamila();
  poner(raiz, 'mis-cosas/contactos.md', '# Contactos\n\n- Panadería Trigal: 300 555 0101\n');
  poner(
    raiz,
    'bandeja/pagos.csv',
    'cliente,concepto,valor,pagado\nPanadería Trigal,logo,1.200.000,si\nCafé La Esquina,guía exprés,600.000,no\n',
  );
  poner(raiz, 'bandeja/horario.txt', 'Atiendo de 8 a 12.\nLa clave del wifi es Trigal2026!x\n');
  poner(raiz, 'bandeja/claves del banco.txt', 'x');
  const servidor = crearServidor({ raiz, llave: LLAVE });
  const puerto = await escuchar(servidor, 0);
  const mandar = async (accion, id) => {
    const r = await pedir(puerto, { metodo: 'POST', cuerpo: { accion, id } });
    return r.codigo === 200 ? r.json() : r.codigo;
  };
  const de = (v, id) => v.grupos.find((g) => g.id === id)?.cosas ?? [];
  const seLlama = (v, n) => de(v, 'archivos').find((c) => c.titulo === n);
  try {
    const v = (await pedir(puerto)).json();
    // A quien ya está en sus contactos no la repite, y dice de dónde sabe de los demás
    assert.deepEqual(
      de(v, 'gente').map((c) => [c.titulo, c.texto, c.puede]),
      [
        ['', 'Panadería Trigal: 300 555 0101', ['corregir', 'borrar']],
        ['Café La Esquina', 'Sale en «pagos.csv».', []],
      ],
    );
    assert.deepEqual(seLlama(v, 'pagos.csv').puede, ['mostrar', 'no-leer']);
    assert.match(seLlama(v, 'pagos.csv').texto, /^2 filas: cliente, concepto, valor, pagado$/);
    assert.deepEqual(
      [seLlama(v, 'claves del banco.txt').texto, seLlama(v, 'claves del banco.txt').puede],
      ['No lo abre: por el nombre, guarda claves.', ['mostrar']],
    );
    assert.ok(!JSON.stringify(v).includes('Trigal2026!x'), 'una clave escrita en medio de otro no sale');
    // Lo que muestra es lo mismo que recibe Claude
    const { archivos } = aMano(raiz);
    assert.ok(archivos.includes(seLlama(v, 'pagos.csv').detalle) && archivos.includes('Atiendo de 8 a 12.'));

    const luego = await mandar('no-leer', seLlama(v, 'pagos.csv').id);
    assert.deepEqual(
      [seLlama(luego, 'pagos.csv').texto, seLlama(luego, 'pagos.csv').puede, seLlama(luego, 'pagos.csv').detalle],
      ['Le dijiste que no lo lea.', ['mostrar', 'si-leer'], ''],
    );
    assert.deepEqual(
      de(luego, 'gente').map((c) => c.titulo),
      [''],
      'y lo que solo estaba ahí ya no lo sabe',
    );
    assert.ok(!aMano(raiz).archivos.includes('1.200.000'));
    assert.ok(fs.existsSync(path.join(raiz, 'bandeja/pagos.csv')));
    assert.deepEqual([await mandar('no-leer', 'otro'), await mandar('no-leer', '../../kit.json')], [409, 409]);
    const vuelta = await mandar('si-leer', seLlama(luego, 'pagos.csv').id);
    assert.deepEqual(de(vuelta, 'archivos'), de(v, 'archivos'));
    // Si pidió no leer nada al abrir, la página tampoco dice que lo lee
    const nada = correr('memoria.mjs', { raiz, argumentos: ['no-leer', '--todo'] });
    assert.equal(nada.codigo, 0, nada.error);
    assert.match(seLlama((await pedir(puerto)).json(), 'horario.txt').texto, /^Solo sabe que está/);
  } finally {
    servidor.close();
    borrarKit(raiz);
  }
});

test('la página trae sus mensajes listos, con sus precios, y muestra cada uno en su carpeta', async () => {
  const { raiz } = conCamila();
  poner(
    raiz,
    'mis-cosas/mensajes/precio de la guía.md',
    '# Precio de la guía\n\nHola, **[nombre]**. La guía exprés vale $600.000 y la entrego en ocho días.\n',
  );
  const servidor = crearServidor({ raiz, llave: LLAVE });
  const puerto = await escuchar(servidor, 0);
  const antes = process.env.ATAJO_ABRIR_SIMULAR;
  process.env.ATAJO_ABRIR_SIMULAR = path.join(raiz, 'abrio.txt');
  try {
    const { cosas } = (await pedir(puerto)).json().grupos.find((g) => g.id === 'mensajes');
    const uno = cosas.find((c) => c.titulo === 'Precio de la guía');
    assert.match(uno.texto, /vale \$600\.000 y la entrego en ocho días/);
    assert.deepEqual(uno.puede, ['mostrar'], 'se corrigen hablando: aquí solo se ven');
    assert.equal((await pedir(puerto, { metodo: 'POST', cuerpo: { accion: 'mostrar', id: uno.id } })).codigo, 200);
    assert.match(lee(raiz, 'abrio.txt'), /precio de la gu.a\.md/);
    assert.equal((await pedir(puerto, { metodo: 'POST', cuerpo: { accion: 'no-leer', id: uno.id } })).codigo, 409);
  } finally {
    if (antes === undefined) delete process.env.ATAJO_ABRIR_SIMULAR;
    else process.env.ATAJO_ABRIR_SIMULAR = antes;
    servidor.close();
    borrarKit(raiz);
  }
});

test('abrir deja la página aparte, la segunda vez usa la misma y un puerto ocupado se explica', async () => {
  const { raiz } = conCamila();
  const propios = [];
  const abrir = (...mas) => {
    const r = correr('memoria.mjs', { raiz, argumentos: ['--sin-abrir', '--raiz', raiz, ...mas] });
    try {
      propios.push(JSON.parse(lee(raiz, '.atajo/pagina-memoria.json')).pid);
    } catch {
      /* no quedó abierta */
    }
    return { ...r, url: /http:\/\/127\.0\.0\.1:\d+\/#[\w-]{20,}(?=\s)/.exec(r.salida)?.[0] };
  };
  const datos = async (url) => {
    const [base, llave] = url.split('#');
    return (await fetch(`${base}api/memoria`, { headers: { 'X-Atajo-Llave': llave } })).json();
  };
  try {
    const una = abrir('--puerto', '0');
    assert.ok(una.url, una.error);
    assert.match(await (await fetch(una.url)).text(), /<!doctype html>/i);
    assert.equal((await datos(una.url)).idioma, 'es');
    assert.match(
      (await datos(una.url.replace(/#.*/, '#nada'))).error,
      /se abre escribiéndole a Atajo «¿qué sabes de mí\?»/,
    );
    assert.equal(abrir().url, una.url, 'la segunda vez no abre otra');
    const enIngles = abrir('--puerto', '0', '--idioma', 'en');
    assert.notEqual(enIngles.url, una.url, 'en otro idioma sí es otra');
    assert.equal((await datos(enIngles.url)).idioma, 'en');
    const ocupado = abrir('--puerto', new URL(una.url).port);
    assert.equal(ocupado.codigo, 1);
    assert.match(ocupado.error, /está ocupado: quita --puerto/);
  } finally {
    for (const pid of new Set(propios)) {
      try {
        process.kill(pid);
      } catch {
        /* ya se cerró */
      }
    }
    await new Promise((r) => setTimeout(r, 200));
    borrarKit(raiz);
  }
});
