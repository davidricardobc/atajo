// Pruebas de scripts/lib/dia.mjs: el día en un solo texto, y el cuadro para llevarlo en el celular.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { crearKit, borrarKit, correr } from './ayuda.mjs';
import { elDia } from '../lib/dia.mjs';
import { hablarComo } from '../lib/idiomas.mjs';
import { escuchar } from '../lib/servidor-local.mjs';
import { crearServidor } from '../lib/tablero-servidor.mjs';

const HOY = new Date(2026, 11, 23, 9);
function conLista(cola, hacerlo) {
  const raiz = fs.realpathSync(crearKit());
  const poner = (rel, t) => {
    const r = path.join(raiz, 'mis-cosas', rel);
    fs.mkdirSync(path.dirname(r), { recursive: true });
    fs.writeFileSync(r, t);
  };
  poner(
    'bitacora/pendientes.md',
    `# Pendientes\n\n## Cola\n\n${cola.map((x, k) => `${k + 1}. ${x}`).join('\n')}\n\n## Del usuario\n\n- Cobrarle a doña Lucía (2026-12-21)\n`,
  );
  poner('mensajes/precios.md', '# Precios de tortas\n\n¡Hola, [nombre]! La de 20 vale $95.000.\n');
  const fin = () => {
    hablarComo(false);
    borrarKit(raiz);
  };
  try {
    const r = hacerlo(raiz);
    if (r?.then) return r.finally(fin);
    fin();
    return r;
  } catch (e) {
    fin();
    throw e;
  }
}

test('primero lo de hoy, lo de mañana y lo vencido; lo demás, en su orden y con su día', () =>
  conLista(
    [
      'Llamar al técnico (2026-12-21)',
      'Pagar la harina, el jueves 24 (2026-12-21)',
      'Entregar la torta, el miércoles 23 a las 4 (2026-12-21)',
      'Pagar la luz, el martes 22 (2026-12-21)',
      'Entregar 60 empanadas, el martes 29 (2026-12-21)',
    ],
    (raiz) => {
      assert.deepEqual(elDia(raiz, undefined, HOY), {
        titulo: 'Miércoles 23 de diciembre',
        texto: [
          '*Miércoles 23 de diciembre*',
          '- *Hoy:* Entregar la torta, a las 4',
          '- *Mañana:* Pagar la harina',
          '- *Se venció:* Pagar la luz',
          '- Llamar al técnico',
          '- Entregar 60 empanadas, el martes 29',
          '- Cobrarle a doña Lucía',
        ].join('\n'),
      });
      hablarComo(true);
      assert.match(
        elDia(raiz, undefined, HOY).texto,
        /^\*Wednesday, December 23\*\n- \*Today:\* Entregar la torta, a las 4\n- \*Tomorrow:\*/,
      );
    },
  ));

test('si no cabe en un cuadro, deja las últimas por fuera y dice cuántas; nada se corta a la mitad', () =>
  conLista(
    Array.from({ length: 40 }, (_, k) => `Llamar a la señora número ${k + 1} para confirmarle la cita (2026-12-21)`),
    (raiz) => {
      const { texto } = elDia(raiz, (t) => `https://wa.me/?text=${encodeURIComponent(t)}`, HOY);
      const lineas = texto.split('\n');
      const y = Number(/^- Y (\d+) más en el tablero$/.exec(lineas.at(-1))[1]);
      assert.equal(lineas.length - 2 + y, 41);
      assert.ok(lineas.slice(1, -1).every((l) => /cita$/.test(l)) && lineas.length > 8, `caben ${lineas.length - 2}`);
    },
  ));

test('sin nada pendiente no hay qué llevar', () => {
  const raiz = fs.realpathSync(crearKit());
  try {
    fs.writeFileSync(path.join(raiz, 'mis-cosas/bitacora/pendientes.md'), '# Pendientes\n\n## Cola\n');
    assert.equal(elDia(raiz, undefined, HOY).texto, '');
  } finally {
    borrarKit(raiz);
  }
});

test('desde la página: el cuadro del día y el de cada mensaje suyo, por WhatsApp y por correo', async () =>
  conLista(['Llamar al técnico (2026-12-21)'], async (raiz) => {
    const servidor = crearServidor({ raiz, llave: 'k'.repeat(24) });
    const base = `http://127.0.0.1:${await escuchar(servidor, 0)}`;
    const pedir = async (datos) => {
      const r = await fetch(`${base}/api/dia`, {
        method: 'POST',
        headers: { Origin: base, 'X-Atajo-Llave': 'k'.repeat(24), 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      });
      return { codigo: r.status, ...(await r.json()) };
    };
    try {
      const dia = await pedir({});
      assert.deepEqual(
        [
          dia.codigo,
          /- Llamar al técnico\n- Cobrarle a doña Lucía$/.test(dia.texto),
          dia.whatsapp.lado > 20,
          dia.correo.lado > 20,
        ],
        [200, true, true, true],
      );
      const { mensajes } = await (
        await fetch(`${base}/api/tablero`, { headers: { 'X-Atajo-Llave': 'k'.repeat(24) } })
      ).json();
      const suyo = await pedir({ id: mensajes[0].id });
      assert.deepEqual(
        [suyo.titulo, suyo.texto, suyo.whatsapp.lado > 20],
        ['Precios de tortas', '¡Hola, [nombre]! La de 20 vale $95.000.', true],
        'va como plantilla: el dato lo llena allá',
      );
      assert.equal((await pedir({ id: 'otro' })).codigo, 409);
    } finally {
      servidor.close();
      servidor.closeAllConnections?.();
    }
  }));

test('desde la conversación, preparar.mjs dia abre la página con el cuadro', () =>
  conLista(['Llamar al técnico (2026-12-21)'], (raiz) => {
    const r = correr('preparar.mjs', { raiz, argumentos: ['dia'], entorno: { ATAJO_ABRIR_SIMULAR: '1' } });
    assert.equal(r.codigo, 0, r.error);
    assert.match(r.salida, /celular\.html/);
    assert.match(r.salida, /su propio chat/);
    assert.match(fs.readFileSync(path.join(raiz, '.atajo/celular.html'), 'utf8'), /Llamar al técnico/);
  }));
