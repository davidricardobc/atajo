import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { crearKit, borrarKit, correr, tocar, RAIZ_SCRIPTS } from './ayuda.mjs';
import {
  anotar,
  deshacer,
  leerOpciones,
  masParecido,
  partirCola,
  sumarMeta,
  sumarPaso,
  ultimaAnotacion,
} from '../anotar.mjs';
import { esLineaDeEjemplo, KIT, leerTexto, listarArchivos } from '../lib/comun.mjs';
import { hablarComo } from '../lib/idiomas.mjs';
import { leerListas } from '../lib/semana.mjs';

const AHORA = new Date(2026, 11, 22, 12, 24);

/** Un kit con el caso de siempre: una propuesta por enviar, dos frentes más y una meta de tres clientes. */
function conCaso() {
  const raiz = crearKit();
  const poner = (r, t) => fs.writeFileSync(path.join(raiz, r), t, 'utf8');
  poner(
    'mis-cosas/bitacora/ahora.md',
    `# Ahora: punto de retorno

## Frentes abiertos

- **Tienda de ropa**: último paso: borrador listo (2026-12-20). Siguiente: enviar la propuesta.
- **Panadería Trigal**: último paso: logo aprobado (2026-12-21). Siguiente: empaques.

## Espera decisión de Camila

- Precio de la opción del medio para la tienda de ropa: 2.400.000 o 2.600.000 (2026-12-20).
- Precio del hosting de la tienda en línea (2026-12-19).

## Última actualización

- 2026-12-21 18:10 · Trigal aprobó el logo.

## Si se corta aquí, haz esto primero

- Lee mis-cosas/proyectos/tienda-ropa/relevo.md.
- Línea 1 de la Cola: Enviar la propuesta de la tienda de ropa.
`,
  );
  poner(
    'mis-cosas/bitacora/pendientes.md',
    `# Pendientes

Tres secciones fijas.

## Cola

1. Enviar la propuesta de la tienda de ropa (2026-12-20). Prioridad 1.
   - falta el precio del medio
2. Empaques de Trigal: pan tajado y bolsa (2026-12-21).
   - medidas en mis-cosas/proyectos/trigal/notas.md

## Del usuario

- (cosas que solo tú puedes hacer: llamar, pagar, firmar, decidir)

## Parqueadero

- Idea de podcast (2026-11-02).

## Cerrados recientes

- (los últimos diez cerrados, con fecha; lo más viejo pasa al diario)
`,
  );
  poner(
    'mis-cosas/perfil/prioridades.md',
    '# Prioridades\n\n## Prioridad 1\n\n- Qué: conseguir 3 clientes.\n- Señal de éxito (medible): tres contratos firmados. Va 1 de 3.\n\n## Prioridad 2\n\n- Qué: portafolio.\n- Señal de éxito (medible): seis casos publicados.\n',
  );
  poner(
    'mis-cosas/perfil/manual.md',
    '# Manual\n\n## Prioridades del trimestre\n\n1. Conseguir 3 clientes · señal de éxito: tres contratos. Va 1 de 3.\n2. Portafolio.\n',
  );
  return raiz;
}
const lee = (raiz, r) => fs.readFileSync(path.join(raiz, r), 'utf8');
const conKit = (hacer) => {
  const raiz = crearKit({ conEspacio: true });
  try {
    hacer(raiz);
  } finally {
    borrarKit(raiz);
  }
};
const opciones = (...argv) => leerOpciones(argv);

test('una venta cerrada queda en los cinco lugares con un solo comando', () => {
  const raiz = conCaso();
  try {
    const salida = anotar(
      raiz,
      opciones(
        'Tienda de ropa firmó la marca completa en $2.400.000',
        '--frente',
        'tienda de ropa',
        '--siguiente',
        'arrancar la marca',
        '--cierra',
        '1',
        '--avance',
        '1',
        '--decidido',
        'precio opción del medio tienda de ropa',
        '--cola',
        'Arrancar la marca de la tienda de ropa',
        '--usuario',
        'Cobrar el anticipo',
      ),
      AHORA,
    );
    const pend = lee(raiz, 'mis-cosas/bitacora/pendientes.md');
    assert.match(
      pend,
      /## Cola\n\n1\. Empaques de Trigal: pan tajado y bolsa \(2026-12-21\)\.\n {3}- medidas en mis-cosas\/proyectos\/trigal\/notas\.md\n2\. Arrancar la marca de la tienda de ropa \(2026-12-22\)\n/,
    );
    assert.match(
      pend,
      /## Cerrados recientes\n\n- \(2026-12-22\) Enviar la propuesta de la tienda de ropa \(2026-12-20\)\. Prioridad 1\.\n$/,
    );
    assert.match(pend, /## Del usuario\n\n- Cobrar el anticipo \(2026-12-22\)\n/);
    assert.match(pend, /^# Pendientes\n\nTres secciones fijas\.\n/);
    const ahora = lee(raiz, 'mis-cosas/bitacora/ahora.md');
    assert.match(
      ahora,
      /- \*\*Tienda de ropa\*\*: último paso: Tienda de ropa firmó la marca completa en \$2\.400\.000 \(2026-12-22\)\. Siguiente: arrancar la marca\./,
    );
    assert.match(ahora, /- \*\*Panadería Trigal\*\*: último paso: logo aprobado/);
    assert.ok(!ahora.includes('2.600.000'), 'el precio ya decidido debe salir');
    assert.match(ahora, /Precio del hosting de la tienda en línea/, 'otra decisión parecida se queda');
    assert.match(ahora, /## Última actualización\n\n- 2026-12-22 12:24 · Tienda de ropa firmó/);
    assert.match(
      ahora,
      /- Lee mis-cosas\/proyectos\/tienda-ropa\/relevo\.md\.\n- Línea 1 de la Cola: Empaques de Trigal: pan tajado y bolsa\.\n$/,
      'el puntero del relevo no se pierde',
    );
    assert.match(lee(raiz, 'mis-cosas/perfil/prioridades.md'), /tres contratos firmados\. Van 2 de 3\./);
    assert.match(
      lee(raiz, 'mis-cosas/perfil/manual.md'),
      /1\. Conseguir 3 clientes · señal de éxito: tres contratos\. Van 2 de 3\./,
    );
    assert.match(
      lee(raiz, 'mis-cosas/bitacora/diario/2026-12-22.md'),
      /^# Diario 2026-12-22\n\n- 12:24 · Tienda de ropa firmó la marca completa en \$2\.400\.000\n- 12:24 · Nota de "Enviar la propuesta de la tienda de ropa\. Prioridad 1": falta el precio del medio\n$/,
    );
    assert.match(salida, /Meta: prioridad 1: Van 2 de 3\./);
    assert.match(salida, /Cola: 1\. Empaques de Trigal/);
    assert.ok(!salida.includes('Ojo'), salida);
  } finally {
    borrarKit(raiz);
  }
});

test('deshacer deja todo como estaba y no pisa lo que cambió después', () => {
  const raiz = conCaso();
  try {
    const archivos = [
      'mis-cosas/bitacora/ahora.md',
      'mis-cosas/bitacora/pendientes.md',
      'mis-cosas/perfil/prioridades.md',
      'mis-cosas/perfil/manual.md',
    ];
    const antes = archivos.map((r) => lee(raiz, r));
    anotar(raiz, opciones('Venta', '--cierra', '1', '--avance', '1', '--frente', 'Trigal'), AHORA);
    assert.notDeepEqual(
      archivos.map((r) => lee(raiz, r)),
      antes,
    );
    assert.match(deshacer(raiz), /^Deshecha la anotación de 2026-12-22 12:24/);
    assert.deepEqual(
      archivos.map((r) => lee(raiz, r)),
      antes,
    );
    assert.ok(
      !fs.existsSync(path.join(raiz, 'mis-cosas/bitacora/diario/2026-12-22.md')),
      'el diario que creó también se va',
    );
    assert.match(deshacer(raiz), /No hay ninguna anotación/);

    // Dos anotaciones seguidas se deshacen una por una, y no se guardan más de cinco.
    anotar(raiz, opciones('Una', '--cierra', '1'), AHORA);
    anotar(raiz, opciones('Dos', '--cola', 'Nueva'), AHORA);
    assert.match(deshacer(raiz), /Antes de esa hay otra, de 2026-12-22 12:24/);
    assert.match(lee(raiz, 'mis-cosas/bitacora/diario/2026-12-22.md'), /· Una\n/);
    assert.ok(!deshacer(raiz).includes('Antes de esa'));
    assert.deepEqual(
      archivos.map((r) => lee(raiz, r)),
      antes,
    );
    for (let i = 0; i < 7; i++) anotar(raiz, opciones(`Nota ${i}`), AHORA);
    assert.equal(JSON.parse(lee(raiz, '.atajo/anotar-antes.json')).length, 5);
    for (let i = 0; i < 5; i++) deshacer(raiz);
    assert.match(deshacer(raiz), /No hay ninguna anotación/);

    anotar(raiz, opciones('Otra', '--cierra', '1'), AHORA);
    fs.appendFileSync(path.join(raiz, 'mis-cosas/bitacora/pendientes.md'), '\nescrito a mano\n');
    const r = deshacer(raiz);
    assert.match(r, /no los toqué: mis-cosas\/bitacora\/pendientes\.md/);
    assert.match(lee(raiz, 'mis-cosas/bitacora/pendientes.md'), /escrito a mano/);
  } finally {
    borrarKit(raiz);
  }
});

test('un monto mordido por la consola o una opción mal escrita no anotan nada', () => {
  const raiz = conCaso();
  try {
    const antes = lee(raiz, 'mis-cosas/bitacora/pendientes.md');
    // "cerré en $2.400.000" entre comillas dobles llega así:
    const roto = correr('anotar.mjs', { raiz, argumentos: ['cerré en .400.000', '--cierra', '1'] });
    assert.equal(roto.codigo, 1);
    assert.match(roto.error, /no anoté nada: .*comillas simples/);
    for (const malo of [
      ['x', '--cerrar', '1'],
      ['x', '--cierra'],
      ['x', '--avance', 'uno'],
      ['x', '--avance', '1:mucho'],
      [],
    ]) {
      assert.equal(correr('anotar.mjs', { raiz, argumentos: malo }).codigo, 1, malo.join(' '));
    }
    assert.equal(lee(raiz, 'mis-cosas/bitacora/pendientes.md'), antes);
    assert.ok(
      !fs.existsSync(path.join(raiz, 'mis-cosas/bitacora/diario')) ||
        fs.readdirSync(path.join(raiz, 'mis-cosas/bitacora/diario')).length === 0,
    );
    assert.doesNotThrow(() => anotar(raiz, opciones('subió 3.500 y bajó 0,5 (12.000 en total)'), AHORA));
  } finally {
    borrarKit(raiz);
  }
});

test('si un archivo no se deja escribir no queda nada a medias, y se puede repetir', () => {
  const raiz = conCaso();
  const ahoraMd = path.join(raiz, 'mis-cosas/bitacora/ahora.md');
  try {
    const archivos = [
      'mis-cosas/bitacora/ahora.md',
      'mis-cosas/bitacora/pendientes.md',
      'mis-cosas/perfil/prioridades.md',
    ];
    anotar(raiz, opciones('Primera'), AHORA);
    const antes = archivos.map((r) => lee(raiz, r));
    fs.chmodSync(ahoraMd, 0o444);
    if (process.getuid?.() !== 0) {
      // a un administrador de Linux nada se le niega
      assert.throws(
        () => anotar(raiz, opciones('Segunda', '--cierra', '1', '--avance', '1'), AHORA),
        /ahora\.md está abierto en otro programa o es de solo lectura/,
      );
      assert.deepEqual(
        archivos.map((r) => lee(raiz, r)),
        antes,
        'todo como estaba',
      );
      assert.ok(!lee(raiz, 'mis-cosas/bitacora/diario/2026-12-22.md').includes('Segunda'));
      assert.equal(
        JSON.parse(lee(raiz, '.atajo/anotar-antes.json')).length,
        1,
        'deshacer sigue apuntando a la primera',
      );
    }
    fs.chmodSync(ahoraMd, 0o644);
    anotar(raiz, opciones('Segunda', '--cierra', '1'), AHORA);
    assert.match(deshacer(raiz), /Antes de esa hay otra/);
    assert.deepEqual(
      archivos.map((r) => lee(raiz, r)),
      antes,
    );
  } finally {
    fs.chmodSync(ahoraMd, 0o644);
    borrarKit(raiz);
  }
});

test('desde el tablero se deshace todo o nada: si algo cambió después, lo dice y no toca lo demás', () => {
  const raiz = conCaso();
  try {
    anotar(raiz, opciones('Compra', '--usuario', 'Comprar cinta'), AHORA);
    const diario = lee(raiz, 'mis-cosas/bitacora/diario/2026-12-22.md');
    fs.appendFileSync(path.join(raiz, 'mis-cosas/bitacora/pendientes.md'), '\nescrito a mano\n');
    assert.throws(() => deshacer(raiz, { solo: ultimaAnotacion(raiz) }), /pendientes\.md cambió después/);
    assert.equal(lee(raiz, 'mis-cosas/bitacora/diario/2026-12-22.md'), diario);
    assert.match(lee(raiz, 'mis-cosas/bitacora/pendientes.md'), /Comprar cinta/);
  } finally {
    borrarKit(raiz);
  }
});

test('corregir una palabra no cambia el día: "el 24" sigue siendo el que ya pasó', () => {
  const raiz = conCaso();
  try {
    const ruta = path.join(raiz, 'mis-cosas/bitacora/pendientes.md');
    fs.writeFileSync(
      ruta,
      '# Pendientes\n\n## Cola\n\n1. Pagar la lus el 24 (2026-12-20)\n2. Llamar a Ana (2026-12-19)\n',
    );
    const el26 = new Date(2026, 11, 26, 9);
    anotar(
      raiz,
      opciones(
        'Corrige',
        '--cambia',
        '1',
        '--por',
        'Pagar la luz el 24',
        '--cambia',
        '2',
        '--por',
        'Llamar a Ana María',
      ),
      el26,
    );
    assert.match(
      lee(raiz, 'mis-cosas/bitacora/pendientes.md'),
      /1\. Pagar la luz el 24 \(2026-12-20\)\n2\. Llamar a Ana María \(2026-12-19\)/,
    );
    anotar(raiz, opciones('Aplaza', '--cambia', '1', '--por', 'Pagar la luz el 28'), el26);
    assert.match(lee(raiz, 'mis-cosas/bitacora/pendientes.md'), /1\. Pagar la luz el 28 \(2026-12-26\)/);
  } finally {
    borrarKit(raiz);
  }
});

test('una lista como la escribe la persona también cuenta: de Word, con 1.- o con el título en mayúsculas', () => {
  const raiz = conCaso();
  try {
    const ruta = path.join(raiz, 'mis-cosas/bitacora/pendientes.md');
    fs.writeFileSync(
      ruta,
      '# Pendientes\n\n# COLA\n\n•\tLlamar a Ana\n– Pagar la luz\n1.- Comprar cinta\n- Dos cajas\n\n##Del usuario\n\n1) Firmar\n- (urgente) Pagar el arriendo\n\n## Parqueadero\n\n- (Luis) una idea\n- (ideas sin prioridad hoy; fecha de entrada y fecha para volver a mirarlas)\n',
    );
    const { cola, suyas, despues } = leerListas(raiz, AHORA);
    assert.deepEqual(
      [cola, suyas, despues].map((l) => l.map((x) => x.texto)),
      [
        ['Llamar a Ana', 'Pagar la luz', 'Comprar cinta', 'Dos cajas'],
        ['Firmar', '(urgente) Pagar el arriendo'],
        ['(Luis) una idea'],
      ],
    );
    assert.match(
      anotar(raiz, opciones('Listo', '--cierra', '2', '--usuario', 'Ir al banco', '--parqueadero', 'Otra'), AHORA),
      /Cerrado: Pagar la luz/,
    );
    const queda = lee(raiz, 'mis-cosas/bitacora/pendientes.md');
    assert.match(queda, /# COLA\n\n1\. Llamar a Ana\n2\. Comprar cinta\n3\. Dos cajas\n/);
    assert.match(queda, /- Firmar\n- \(urgente\) Pagar el arriendo\n- Ir al banco/);
    assert.match(queda, /- \(Luis\) una idea\n- Otra/);
    assert.equal(queda.match(/cola/gi).length, 1, 'no se crea otra Cola');
  } finally {
    borrarKit(raiz);
  }
});

test('cada línea de ejemplo de las plantillas se reconoce, y nada más', () => {
  const deEjemplo = ['plantillas/datos', 'plantillas/memoria', 'idiomas/en/datos', 'idiomas/en']
    .map((c) => path.join(KIT, c))
    .flatMap((c) => listarArchivos(c, { extensiones: ['.md'] }))
    .flatMap((r) => leerTexto(r).split(/\r?\n/))
    .filter((l) => /^- \((?!\d{4})/.test(l));
  assert.ok(deEjemplo.length >= 12);
  for (const l of deEjemplo) assert.ok(esLineaDeEjemplo(l), l);
  for (const l of [
    '- (urgente) Pagar la luz',
    '- (Luis) idea',
    '- (2026-12-20) Firmar',
    '- (pendiente) llamar',
    '- (first) call Ana',
    '- Nada que ver con esto',
  ])
    assert.ok(!esLineaDeEjemplo(l), l);
});

test('lo que ya no cabe en Cerrados recientes pasa al diario', () => {
  const raiz = conCaso();
  try {
    const ruta = path.join(raiz, 'mis-cosas/bitacora/pendientes.md');
    const viejos = Array.from(
      { length: 10 },
      (_, k) => `- (2026-12-${String(19 - k).padStart(2, '0')}) cerrado ${k + 1}`,
    );
    fs.writeFileSync(
      ruta,
      lee(raiz, 'mis-cosas/bitacora/pendientes.md').replace(/- \(los últimos diez[^\n]*/, viejos.join('\n')),
    );
    anotar(raiz, opciones('Dos cosas', '--cierra', '1,2'), AHORA);
    const cerrados = lee(raiz, 'mis-cosas/bitacora/pendientes.md').split('## Cerrados recientes')[1];
    assert.equal(cerrados.match(/^- \(/gm).length, 10);
    const diario = lee(raiz, 'mis-cosas/bitacora/diario/2026-12-22.md');
    assert.match(
      diario,
      /Pasa de Cerrados recientes: \(2026-12-11\) cerrado 9\n.*Pasa de Cerrados recientes: \(2026-12-10\) cerrado 10/,
    );
    assert.match(lee(raiz, 'mis-cosas/bitacora/ahora.md'), /La Cola está vacía/);
  } finally {
    borrarKit(raiz);
  }
});

test('avisa en vez de adivinar: línea, frente, decisión o meta que no existen', () => {
  const raiz = conCaso();
  try {
    const prioridades = lee(raiz, 'mis-cosas/perfil/prioridades.md');
    const salida = anotar(
      raiz,
      opciones(
        'Algo',
        '--cierra',
        '9',
        '--cierra',
        'declaración de renta',
        '--frente',
        'Peluquería',
        '--frente-cerrado',
        '--decidido',
        'color de la fachada',
        '--avance',
        '3',
      ),
      AHORA,
    );
    assert.match(salida, /la Cola no tiene línea 9/);
    assert.match(salida, /no encontré "declaración de renta" en la Cola ni en Del usuario/);
    assert.match(salida, /no encontré el frente "Peluquería"/);
    assert.match(salida, /no encontré "color de la fachada"/);
    assert.match(salida, /no encontré la prioridad 3 en su perfil/);
    assert.equal(lee(raiz, 'mis-cosas/perfil/prioridades.md'), prioridades, 'una meta que no está no se inventa');
    const ahora = lee(raiz, 'mis-cosas/bitacora/ahora.md');
    assert.match(ahora, /Tienda de ropa/);
    assert.match(ahora, /2\.600\.000/);
    const llega = anotar(raiz, opciones('Dos ventas', '--avance', '1', '--avance', '1'), AHORA);
    assert.match(llega, /Van 2 de 3; prioridad 1: Van 3 de 3/);
    assert.match(llega, /llegó a su meta/);
  } finally {
    borrarKit(raiz);
  }
});

test('una meta sin número cuenta los avances, y se pueden restar o deshacer', () => {
  const raiz = conCaso();
  try {
    const metas = () => lee(raiz, 'mis-cosas/perfil/prioridades.md');
    const antes = metas();
    assert.match(
      anotar(raiz, opciones('Dos casos publicados', '--avance', '2'), AHORA),
      /Meta: prioridad 2: Avances: 1\.[\s\S]*quedó como un avance/,
    );
    anotar(raiz, opciones('Otro', '--avance', '2:450.000'), AHORA);
    assert.match(
      metas(),
      /## Prioridad 2[\s\S]*Señal de éxito[^\n]*\. Avances: 2\n/,
      'sin número, cualquier cantidad es un paso',
    );
    assert.match(metas(), /Va 1 de 3\./, 'la otra meta sigue igual');
    anotar(raiz, opciones('Uno menos', '--avance', '2:-1'), AHORA);
    assert.match(metas(), /Avances: 1\n/);
    for (let k = 0; k < 3; k++) deshacer(raiz);
    assert.equal(metas(), antes);
  } finally {
    borrarKit(raiz);
  }
  const linea = '- Sign of success (measurable): hand it in.';
  hablarComo(true);
  try {
    assert.equal(sumarPaso(sumarPaso(linea).linea).linea, `${linea} Steps so far: 2`);
  } finally {
    hablarComo(false);
  }
  assert.equal(
    sumarPaso('2. Tesis · fecha: 2027-01-30 · señal de éxito: entregarla').linea,
    '2. Tesis · fecha: 2027-01-30 · señal de éxito: entregarla. Avances: 1',
    'también en el manual',
  );
  assert.equal(sumarPaso('2. Llamar a Luis'), null);
});

test('una línea se corrige en su puesto: el texto, el día o su recordatorio', () => {
  const raiz = conCaso();
  try {
    const pend = () => lee(raiz, 'mis-cosas/bitacora/pendientes.md');
    anotar(raiz, opciones('Algo de ella', '--usuario', 'Firmar el contrato'), AHORA);
    const salida = anotar(
      raiz,
      opciones(
        '--cambia',
        '1',
        '--por',
        'Enviar la propuesta mañana',
        '--cambia',
        'firmar contrato',
        '--por',
        'Firmar el contrato el lunes',
        '--cambia',
        'pagar la luz',
        '--por',
        'x',
      ),
      AHORA,
    );
    assert.match(
      pend(),
      /## Cola\n\n1\. Enviar la propuesta el miércoles 23 \(2026-12-22\)\n {3}- falta el precio del medio\n2\. Empaques/,
      'sigue de primera y con su nota',
    );
    assert.match(pend(), /## Del usuario\n\n- Firmar el contrato el lunes 28 \(2026-12-22\)\n/);
    assert.match(salida, /no encontré "pagar la luz"/);
    assert.match(
      lee(raiz, 'mis-cosas/bitacora/diario/2026-12-22.md'),
      /Cambió: Enviar la propuesta mañana; Firmar el contrato el lunes/,
    );
    const recordar = (aviso) =>
      anotar(raiz, { que: ['Recordatorio'], frentes: [], cambia: [{ cual: 'firmar contrato', aviso }] }, AHORA);
    recordar('lunes 28, 9:00');
    recordar('lunes 28, 8:00');
    assert.match(
      pend(),
      /- Firmar el contrato el lunes 28 \(2026-12-22\)\n {3}- Recordatorio puesto: lunes 28, 8:00\n\n## Parqueadero/,
      'el recordatorio nuevo reemplaza al de antes',
    );
    anotar(raiz, opciones('Firmado', '--cierra', 'firmar contrato'), AHORA);
    assert.match(pend(), /## Del usuario\n\n## Parqueadero/, 'al cerrarla se va con sus notas');
  } finally {
    borrarKit(raiz);
  }
  assert.throws(() => leerOpciones(['x', '--cambia', '1']), /necesita su --por/);
  assert.throws(() => leerOpciones(['x', '--por', 'a']), /va después de su --cambia/);
});

test('una tarea lleva su nota debajo, y otra igual de cerca no se queda con ella', () =>
  conKit((raiz) => {
    const o = opciones(
      'Se cotizó',
      '--cola',
      'Cobrar a Dental Sonrisas 60.737',
      '--nota',
      'Cuenta para enero solo si paga todo',
      '--cola',
      'Llamar a Rosa',
      '--usuario',
      'Firmar el contrato',
      '--nota',
      'En la notaría, con la cédula',
    );
    anotar(raiz, o, AHORA);
    const l = lee(raiz, 'mis-cosas/bitacora/pendientes.md').split('\n');
    const debajo = (t) => l[l.findIndex((x) => x.includes(t)) + 1];
    assert.match(debajo('Cobrar a Dental Sonrisas'), /^ {3}- Cuenta para enero solo si paga todo$/);
    assert.doesNotMatch(debajo('Llamar a Rosa'), /^\s+-/);
    assert.match(debajo('Firmar el contrato'), /En la notaría, con la cédula/);
    assert.throws(() => leerOpciones(['x', '--nota', 'a']), /va después de su --cola/);
  }));

test('al guardar un dato avisa del que habla casi de lo mismo y sigue ahí', () =>
  conKit((raiz) => {
    anotar(raiz, opciones('Se contó', '--dato', 'Entrega del 9, faltan cajas: 5 de verduras y 2 de maní'), AHORA);
    const dice = anotar(
      raiz,
      opciones('Llamó Gail', '--dato', 'Entrega del 9: Gail manda las verduras; faltan 2 de maní'),
      AHORA,
    );
    assert.match(
      dice,
      /sigue guardado «Entrega del 9, faltan cajas[^»]*», que habla casi de lo mismo: si ya no es cierto, node scripts\/memoria\.mjs borrar 'Entrega del 9, faltan cajas/,
    );
    assert.doesNotMatch(
      anotar(raiz, opciones('Subió', '--dato', 'Pechuga: 16.800 la libra'), AHORA),
      /casi de lo mismo/,
    );
  }));

test('respeta el fin de línea de Windows, las viñetas y los archivos que faltan', () => {
  const raiz = conCaso();
  try {
    const pend = path.join(raiz, 'mis-cosas/bitacora/pendientes.md');
    fs.writeFileSync(pend, '# Pendientes\r\n\r\n## Cola\r\n\r\n- Primera\r\n- Segunda\r\n');
    fs.rmSync(path.join(raiz, 'mis-cosas/bitacora/ahora.md'));
    fs.rmSync(path.join(raiz, 'mis-cosas/perfil/prioridades.md'));
    fs.mkdirSync(path.join(raiz, 'plantillas/datos/bitacora'), { recursive: true });
    const salida = anotar(
      raiz,
      opciones('Hecho', '--cierra', '1', '--primero', 'Urgente', '--frente', 'Nuevo', '--avance', '1'),
      AHORA,
    );
    const texto = fs.readFileSync(pend, 'utf8');
    assert.ok(!/[^\r]\n/.test(texto), 'todas las líneas siguen con CRLF');
    assert.match(texto, /## Cola\r\n\r\n1\. Urgente \(2026-12-22\)\r\n2\. Segunda\r\n/);
    assert.match(
      lee(raiz, 'mis-cosas/bitacora/ahora.md'),
      /## Frentes abiertos\n\n- \*\*Nuevo\*\*: último paso: Hecho \(2026-12-22\)\./,
    );
    assert.ok(!fs.existsSync(path.join(raiz, 'mis-cosas/perfil/prioridades.md')));
    assert.match(salida, /no encontré la prioridad 1/);
  } finally {
    borrarKit(raiz);
  }
});

test('cierra por palabras, también lo que solo podía hacer la persona', () => {
  const raiz = conCaso();
  try {
    anotar(
      raiz,
      opciones(
        'Cosas del usuario',
        '--usuario',
        'Pagar el hosting de la tienda en línea',
        '--usuario',
        'Firmar el contrato',
      ),
      AHORA,
    );
    const salida = anotar(
      raiz,
      opciones('Pagó el hosting y salieron los empaques', '--cierra', 'pagar hosting', '--cierra', 'empaques trigal'),
      AHORA,
    );
    assert.match(
      salida,
      /Cerrado: Empaques de Trigal: pan tajado y bolsa \(2026-12-21\)\. \| Pagar el hosting de la tienda en línea \(2026-12-22\)/,
    );
    const pend = lee(raiz, 'mis-cosas/bitacora/pendientes.md');
    assert.match(pend, /## Del usuario\n\n- Firmar el contrato \(2026-12-22\)\n/);
    assert.match(pend, /## Cola\n\n1\. Enviar la propuesta[^\n]*\n {3}- falta el precio del medio\n\n/);
    assert.match(
      lee(raiz, 'mis-cosas/bitacora/diario/2026-12-22.md'),
      /Nota de "Empaques de Trigal: pan tajado y bolsa": medidas en mis-cosas\/proyectos\/trigal\/notas\.md/,
    );
  } finally {
    borrarKit(raiz);
  }
});

test('una propuesta firmada cierra su frente y abre el de la entrega en el mismo comando', () => {
  const raiz = conCaso();
  try {
    const salida = anotar(
      raiz,
      opciones(
        'Firmó la tienda de ropa',
        '--frente',
        'Tienda de ropa',
        '--frente-cerrado',
        '--frente',
        'Marca de la tienda',
        '--siguiente',
        'definir el logo',
        '--usuario',
        'Cobrar la mitad inicial: $1.200.000',
      ),
      AHORA,
    );
    const ahora = lee(raiz, 'mis-cosas/bitacora/ahora.md');
    assert.ok(!/\*\*Tienda de ropa\*\*/.test(ahora));
    assert.match(
      ahora,
      /- \*\*Marca de la tienda\*\*: último paso: Firmó la tienda de ropa \(2026-12-22\)\. Siguiente: definir el logo\./,
    );
    assert.match(
      lee(raiz, 'mis-cosas/bitacora/pendientes.md'),
      /- Cobrar la mitad inicial: \$1\.200\.000 \(2026-12-22\)/,
    );
    assert.deepEqual(
      salida
        .split('\n')
        .filter((l) => l.startsWith('Ojo'))
        .map((l) => /puede contar para su meta «conseguir 3 clientes» \(quedaría en 2 de 3\)/.test(l)),
      [true],
      salida,
    );
  } finally {
    borrarKit(raiz);
  }
});

test('no toca lo que no cambia ni borra subtítulos ni pasos escritos a mano', () => {
  const raiz = conCaso();
  try {
    const pend = path.join(raiz, 'mis-cosas/bitacora/pendientes.md');
    const conSubtitulos = '# Pendientes\n\n## Cola\n\n### Esta semana\n3. Tercera\n### Después\n4. Cuarta\n5. Quinta\n';
    fs.writeFileSync(pend, conSubtitulos);
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas/bitacora/ahora.md'),
      '# Ahora\n\n## Frentes abiertos\n\n- Propuesta: último paso borrador v1; siguiente revisar precios.\n\n## Si se corta aquí, haz esto primero\n\nRevisar precios.\n',
    );
    anotar(raiz, opciones('Precios revisados', '--frente', 'propuesta'), AHORA);
    assert.equal(fs.readFileSync(pend, 'utf8'), conSubtitulos, 'sin cambios en la Cola, el archivo queda igual');
    assert.match(
      lee(raiz, 'mis-cosas/bitacora/ahora.md'),
      /## Frentes abiertos\n\n- \*\*Propuesta\*\*: último paso: Precios revisados \(2026-12-22\)\.\n/,
    );
    assert.match(lee(raiz, 'mis-cosas/bitacora/ahora.md'), /haz esto primero\n\n- Línea 1 de la Cola: Tercera\.\n/);
    assert.match(lee(raiz, 'mis-cosas/bitacora/diario/2026-12-22.md'), /Pasa de Si se corta aquí: Revisar precios\./);
    anotar(raiz, opciones('Lista la tercera', '--cierra', '3', '--cola', 'Sexta'), AHORA);
    assert.match(
      fs.readFileSync(pend, 'utf8'),
      /## Cola\n\n### Esta semana\n### Después\n1\. Cuarta\n2\. Quinta\n3\. Sexta \(2026-12-22\)\n/,
    );
  } finally {
    borrarKit(raiz);
  }
});

test('diez sesiones que anotan en el mismo instante no se pisan', async () => {
  const raiz = crearKit();
  try {
    const turno = path.join(raiz, '.atajo/anotando');
    fs.mkdirSync(turno, { recursive: true });
    tocar(turno, new Date(Date.now() - 60_000)); // la que se cortó a la mitad no estorba
    const todas = Array.from({ length: 10 }, (_, i) => i);
    const env = { ...process.env, CLAUDE_PROJECT_DIR: raiz };
    const anota = (i) =>
      i % 3 ? ['anotar.mjs', `Avance-${i}`, '--cola', `Tarea-${i}`] : ['diario.mjs', `Avance-${i}`];
    const salidas = await Promise.all(
      todas.map(
        (i) =>
          new Promise((ok) => {
            const [script, ...argumentos] = anota(i);
            spawn(process.execPath, [path.join(RAIZ_SCRIPTS, script), ...argumentos], {
              cwd: raiz,
              env,
              stdio: 'ignore',
            }).on('close', ok);
          }),
      ),
    );
    assert.deepEqual(
      salidas,
      todas.map(() => 0),
    );
    const diario = fs
      .readdirSync(path.join(raiz, 'mis-cosas/bitacora/diario'))
      .map((f) => fs.readFileSync(path.join(raiz, 'mis-cosas/bitacora/diario', f), 'utf8'))
      .join('');
    const cola = fs.readFileSync(path.join(raiz, 'mis-cosas/bitacora/pendientes.md'), 'utf8');
    assert.deepEqual(
      todas.filter((i) => !diario.includes(`Avance-${i}\n`)),
      [],
    );
    assert.deepEqual(
      todas.filter((i) => i % 3 && !cola.includes(`Tarea-${i} `)),
      [],
    );
    assert.equal(fs.existsSync(turno), false);
  } finally {
    borrarKit(raiz);
  }
});

test('si lo que se anota cae en festivo, lo avisa; en otro país no', () => {
  const raiz = crearKit();
  try {
    const anota = (que, TZ) => correr('anotar.mjs', { raiz, argumentos: ['--cola', que], entorno: { TZ } }).salida;
    assert.match(
      anota('Entregar la torta el 1 de enero', 'America/Bogota'),
      /«Entregar la torta el 1 de enero» cae en festivo \(Año Nuevo\): díselo/,
    );
    assert.doesNotMatch(anota('Entregar los panes el 1 de enero', 'Europe/Madrid'), /festivo/);
    assert.doesNotMatch(anota('Entregar los postres el 5 de enero', 'America/Bogota'), /festivo/);
    const diario = () =>
      fs.readFileSync(
        path.join(raiz, 'mis-cosas/bitacora/diario', fs.readdirSync(path.join(raiz, 'mis-cosas/bitacora/diario'))[0]),
        'utf8',
      );
    assert.match(
      diario(),
      /Por hacer: Entregar los postres el 5 de enero/,
      'si no dice qué pasó, se entiende por lo demás',
    );
    assert.equal(correr('anotar.mjs', { raiz, argumentos: ['--cierra', 'los postres'] }).codigo, 0);
    assert.match(diario(), /Hecho: los postres/);
    assert.match(
      correr('anotar.mjs', { raiz, argumentos: ['--cierra', '1'] }).error,
      /falta decir qué pasó/,
      'un número solo no cuenta nada',
    );
  } finally {
    borrarKit(raiz);
  }
});

test('sube una tarea al primer puesto, y ahí queda lo que sigue', () => {
  const raiz = conCaso();
  const lee = (r) => fs.readFileSync(path.join(raiz, r), 'utf8');
  const cola = () =>
    partirCola(/## Cola\n([\s\S]*?)(?=\n## |$)/.exec(lee('mis-cosas/bitacora/pendientes.md'))[1].split('\n'))
      .filter((b) => b.punto)
      .map((b) => b.punto.slice(0, 24));
  const antes = cola();
  anotar(raiz, { que: ['Trigal pidió los empaques ya'], frentes: [], arriba: ['2'] }, AHORA);
  assert.deepEqual(cola(), [antes[1], antes[0], ...antes.slice(2)]);
  assert.match(lee('mis-cosas/bitacora/ahora.md'), new RegExp(`Línea 1 de la Cola: ${antes[1].slice(0, 12)}`));
  assert.match(anotar(raiz, { que: ['x'], frentes: [], arriba: ['99'] }, AHORA), /99/, 'avisa si no existe');
  const eran = cola();
  assert.doesNotMatch(
    anotar(raiz, { que: ['x'], frentes: [], cola: ['Escribirle a Daniela'], arriba: [String(eran.length + 1)] }, AHORA),
    /no tiene línea/,
    'la que se acaba de agregar también se sube',
  );
  assert.match(cola()[0], /^Escribirle a Daniela/);
  assert.deepEqual(cola().slice(1), eran);
  borrarKit(raiz);
});

test('un mensaje aprobado se guarda tal cual, y deshacer solo quita lo último que se anotó', () => {
  const raiz = conCaso();
  const o = leerOpciones([
    'Respuestas de precios listas',
    '--mensaje',
    'Precios de tortas',
    '--texto',
    '¡Hola! La de 20 vale $95.000.\n\n¿Para qué día?',
    '--mensaje',
    'Cómo se aparta',
    '--texto',
    'Con la mitad.',
  ]);
  assert.match(anotar(raiz, o, AHORA), /Precios de tortas, Cómo se aparta/);
  assert.equal(
    fs.readFileSync(path.join(raiz, 'mis-cosas/mensajes/precios-de-tortas.md'), 'utf8'),
    '# Precios de tortas\n\n¡Hola! La de 20 vale $95.000.\n\n¿Para qué día?\n',
  );
  assert.ok(fs.existsSync(path.join(raiz, 'mis-cosas/mensajes/como-se-aparta.md')));
  assert.throws(() => leerOpciones(['x', '--mensaje', 'Sin texto']), /le falta su --texto/);
  assert.throws(() => leerOpciones(['x', '--texto', 'suelto']), /va después de su --mensaje/);
  const mia = ultimaAnotacion(raiz);
  anotar(raiz, { que: ['Otra sesión anotó esto'], frentes: [] }, AHORA);
  assert.throws(() => deshacer(raiz, { solo: mia }), /después/);
  deshacer(raiz);
  deshacer(raiz, { solo: mia });
  assert.ok(!fs.existsSync(path.join(raiz, 'mis-cosas/mensajes/precios-de-tortas.md')), 'deshecho');
  borrarKit(raiz);
});

test('si las palabras son exactas gana esa línea, aunque otra se parezca más', () => {
  assert.equal(masParecido(['Llamar a Ana', 'Llamar a Ana por el pago de la torta'], 'Llamar a Ana'), 0);
  assert.equal(masParecido(['Llamar a Ana por el pago de la torta', 'Llamar a Ana'], 'llamar a ana'), 1);
});

test('piezas: puntos de la Cola, decisión más parecida y metas en plata', () => {
  assert.deepEqual(
    partirCola(['nota', '1. a', '   - sub', '- suelta', '1) b']),
    [
      { suelta: 'nota' },
      { numero: '1', punto: 'a', notas: ['   - sub'] },
      { numero: '2', punto: 'suelta', notas: [] },
      { numero: '3', punto: 'b', notas: [] },
    ],
    'si alguno no tiene número, se cuentan en orden',
  );
  assert.deepEqual(
    partirCola(['3. c', '5) e']).map((b) => b.numero),
    ['3', '5'],
  );
  const lineas = ['- Precio del hosting', '- Precio de la opción del medio'];
  assert.equal(masParecido(lineas, 'precio opción medio'), 1);
  assert.equal(masParecido(lineas, 'color del logo nuevo'), -1);
  assert.equal(masParecido(lineas, 'a de'), -1);

  const meta = (l, c) => sumarMeta(l, c)?.meta;
  assert.equal(meta('señal: cerrar 3 clientes. Va 0 de 3.'), 'Va 1 de 3');
  assert.equal(meta('Ventas del mes. Va $1.200.000 de $3.000.000.', 450000), 'Van $1.650.000 de $3.000.000');
  assert.equal(meta('Van 900,000 de 3,000,000', 150000), 'Van 1,050,000 de 3,000,000');
  assert.equal(meta('Van 2 de 3', -1), 'Va 1 de 3');
  assert.equal(sumarMeta('Van 2 de 3').llego, true);
  for (const sin of ['seis casos publicados', 'nueva de 3 pisos', 'Va 1.2.5 de 3'])
    assert.equal(sumarMeta(sin), null, sin);
  assert.equal(meta('Bajar de peso. Va 1,5 de 10 kilos', 2.5), 'Van 4 de 10');
  assert.equal(meta('So far 2.5 of 10', 0.75), 'So far 3.25 of 10');
  assert.equal(meta('Va 45% de 100%', 10), 'Van 55% de 100%');
  assert.equal(meta('Van $1.200.000,50 de $3.000.000', 0.5), 'Van $1.200.001 de $3.000.000');
  assert.deepEqual(leerOpciones(['x', '--frente=Trigal', '--avance', '1:-1']), {
    que: ['x'],
    frentes: [{ nombre: 'Trigal' }],
    avance: ['1:-1'],
  });
  assert.deepEqual(
    leerOpciones(['x', '--siguiente', 'a', '--frente', 'A', '--frente', 'B', '--frente-cerrado']).frentes,
    [
      { nombre: 'A', siguiente: 'a' },
      { nombre: 'B', cerrado: true },
    ],
  );
  assert.equal(leerOpciones(['x', '--siguiente', 'a']).sinFrente, true);
});

test('una decisión queda en el registro con su porqué, y deshacer la quita', () => {
  const raiz = crearKit();
  try {
    const ruta = path.join(raiz, 'mis-cosas/decisiones/registro.md');
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, '# Registro de decisiones\n\n## 2026-11-01 · La de antes\n\n- Decisión: algo.\n');
    const dicho = anotar(
      raiz,
      leerOpciones(['Subió el precio', '--decision', 'Subir la torta de 20 a 100.000', '--porque', 'subió la harina']),
      new Date(2026, 11, 23, 9),
    );
    assert.match(dicho, /En el registro de decisiones: Subir la torta/);
    assert.match(
      fs.readFileSync(ruta, 'utf8'),
      /La de antes[\s\S]*## 2026-12-23 · Subir la torta de 20 a 100\.000\n\n- Decisión: Subir la torta de 20 a 100\.000\.\n- Por qué: subió la harina\.\n$/,
    );
    deshacer(raiz);
    assert.doesNotMatch(fs.readFileSync(ruta, 'utf8'), /Subir la torta/);
  } finally {
    borrarKit(raiz);
  }
});
