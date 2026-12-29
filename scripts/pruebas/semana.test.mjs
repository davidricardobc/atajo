// Pruebas de scripts/lib/semana.mjs: lo que la persona tiene entre manos, como se le diría.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { crearKit, borrarKit } from './ayuda.mjs';
import { comoSeDice, leerCuanto, leerListas, leerMetas, leerSemana, leerSenal, loPrimero } from '../lib/semana.mjs';

test('una línea se dice sin viñeta, sin marcas y sin la fecha en que entró, pero con la que importa', () => {
  assert.equal(comoSeDice('1. **Llamar al técnico**, miércoles 23 (2026-12-22)'), 'Llamar al técnico, miércoles 23');
  assert.equal(comoSeDice('- [ ] Pagar la harina (del plan, 2026-12-22).'), 'Pagar la harina');
  assert.equal(comoSeDice('- Escribir la prioridad 1'), 'Escribir la prioridad 1');
  assert.equal(comoSeDice('- Entregar el (2026-12-26) al cliente'), 'Entregar el (2026-12-26) al cliente');
});

test('de una señal salen la medida y cuánto va, con o sin plata; sin conteo no se inventa', () => {
  assert.deepEqual(leerSenal('de 6 a 12 al mes. Va 6 de 12'), {
    medida: 'de 6 a 12 al mes',
    van: '6',
    total: '12',
    lleva: 6,
    son: 12,
    parte: 0.5,
    pasos: 0,
  });
  assert.deepEqual(leerSenal('van $1.200.000 de $3.000.000'), {
    medida: '',
    van: '$1.200.000',
    total: '$3.000.000',
    lleva: 1200000,
    son: 3000000,
    parte: 0.4,
    pasos: 0,
  });
  assert.deepEqual(leerSenal('por definir'), { medida: '', van: '', total: '', lleva: 0, son: 0, parte: 0, pasos: 0 });
  assert.deepEqual(
    leerSenal('entregarla al director. Avances: 3'),
    { medida: 'entregarla al director', van: '', total: '', lleva: 0, son: 0, parte: 0, pasos: 3 },
    'sin número, los pasos que ha dado',
  );
  assert.deepEqual(
    [leerSenal('por definir con la persona. Avances: 1').medida, leerSenal('to be agreed. Steps so far: 2').pasos],
    ['', 2],
  );
  assert.equal(leerSenal('Va 15 de 12').parte, 1, 'pasarse es llegar');
  assert.equal(leerSenal('que vuelva 1 de cada 3').van, '', 'no todo lo que trae "de" es un avance');
});

test('los decimales y los porcentajes se leen como son, y no se dan por logrados', () => {
  assert.deepEqual(
    [leerSenal('Va 1,5 de 10'), leerSenal('So far 2.5 of 10')].map((x) => [x.lleva, x.son, x.parte]),
    [
      [1.5, 10, 0.15],
      [2.5, 10, 0.25],
    ],
  );
  assert.deepEqual(leerSenal('ahorrar para la moto. Va 45% de 100%'), {
    medida: 'ahorrar para la moto',
    van: '45%',
    total: '100%',
    lleva: 45,
    son: 100,
    parte: 0.45,
    pasos: 0,
  });
});

test('cuánto suma se escribe como se dice, un menos resta, y lo que no se entiende no se adivina', () => {
  const casos = {
    '450.000': 450000,
    '$ 450.000 pesos': 450000,
    '1 200 000': 1200000,
    '1.200.000,50': 1200000.5,
    '2,5': 2.5,
    2.5: 2.5,
    '10%': 10,
    'dos millones y medio': 2500000,
    '2 millones 500 mil': 2500000,
    'medio millón': 500000,
    '200 mil': 200000,
    '50k': 50000,
    '3 y medio': 3.5,
    '2 and a half million': 2500000,
    'half a million': 500000,
    '-50.000': -50000,
    '-$50.000': -50000,
    'menos 3': -3,
  };
  for (const [dice, son] of Object.entries(casos)) assert.equal(leerCuanto(dice), son, dice);
  for (const dice of ['', 'nada', '0', 'y', '3 4', '12a', '2,5,1', '2 millones doscientos'])
    assert.equal(leerCuanto(dice), null, dice);
});

test('lo que sigue: entre dos con fecha, la más cercana; sin fecha, solo le gana lo de hoy; y lo que puso de primero manda', () => {
  const x = (escrito, faltan) => ({ escrito, ...(faltan === undefined ? {} : { dia: { faltan } }) });
  const sigue = (lista, puesta) => loPrimero(lista, puesta)?.escrito;
  assert.equal(sigue([x('martes', 4), x('sin día'), x('sábado', 1), x('lunes', 3)]), 'sábado');
  assert.equal(sigue([x('martes', 4), x('sin día'), x('sábado', 1)], 'martes'), 'martes', 'lo puso ella');
  assert.equal(sigue([x('sin día'), x('mañana', 1)]), 'sin día', 'el orden de su lista manda');
  assert.equal(sigue([x('sin día'), x('mañana', 1), x('hoy', 0)]), 'hoy');
  assert.equal(sigue([x('ayer', -1), x('mañana', 1)]), 'ayer', 'lo que se pasó no se esconde');
  assert.equal(sigue([x('ayer', -1), x('hoy', 0)]), 'hoy');
  assert.equal(sigue([x('uno', 2), x('otro', 2)]), 'uno', 'el mismo día: el que está antes');
  assert.equal(sigue([]), undefined);
});

test('la semana trae cada cosa en su lista, en su orden y sin los ejemplos de la plantilla', () => {
  const raiz = crearKit();
  const poner = (rel, texto) => {
    const r = path.join(raiz, 'mis-cosas', rel);
    fs.mkdirSync(path.dirname(r), { recursive: true });
    fs.writeFileSync(r, texto);
  };
  try {
    poner(
      'bitacora/pendientes.md',
      '# Pendientes\n\n## Cola\n\n1. Pagar la harina\n2. Llamar al técnico\n\n## Del usuario\n\n- Pasar las fotos\n\n## Parqueadero\n\n- Nada por ahora.\n',
    );
    poner('bitacora/ahora.md', '# Ahora\n\n## Espera decisión\n\n- ¿Subo el precio de la torta?\n');
    poner(
      'perfil/prioridades.md',
      '# Prioridades\n\n## Prioridad 1: Vender más tortas\n\n- Fecha límite: 2027-03-22\n- Señal de éxito: de 6 a 12 al mes. Va 6 de 12\n',
    );
    const s = leerSemana(raiz);
    assert.deepEqual(
      [s.cola, s.suyas, s.despues, s.decide],
      [['Pagar la harina', 'Llamar al técnico'], ['Pasar las fotos'], [], ['¿Subo el precio de la torta?']],
    );
    assert.deepEqual(s.metas, [
      {
        n: 1,
        titulo: 'Vender más tortas',
        hasta: '2027-03-22',
        paso: '',
        lograda: '',
        medida: 'de 6 a 12 al mes',
        van: '6',
        total: '12',
        lleva: 6,
        son: 12,
        parte: 0.5,
        pasos: 0,
      },
    ]);
  } finally {
    borrarKit(raiz);
  }
});

test('la lista que dejó la 0.5.1 se lee como la diría hoy, y con el día que es', () => {
  // salida de un primer día de verdad con esa versión
  const raiz = crearKit();
  try {
    const poner = (rel, texto) => {
      const r = path.join(raiz, 'mis-cosas', rel);
      fs.mkdirSync(path.dirname(r), { recursive: true });
      fs.writeFileSync(r, texto);
    };
    poner(
      'bitacora/pendientes.md',
      [
        '# Pendientes',
        '',
        '## Cola',
        '',
        '1. Mandar la cotización de Paula: martes 2026-12-22, plazo antes del viernes 25, P1 (2026-12-21)',
        '2. Cobrar a la clínica $640.000 (cifra al 2026-12-21): martes 2026-12-22, P2 (2026-12-21)',
        '3. Empaques de pan tajado (2026-12-21). Prioridad 1.',
        '4. Candidata para `/leveling`: contestar precios por WhatsApp (2026-12-21)',
        '5. Terminar `/arranque` parte 2 (voz, canales, autonomía) (2026-12-21)',
        '',
      ].join('\n'),
    );
    poner(
      'bitacora/ahora.md',
      '# Ahora\n\n## Espera decisión de Liliana\n\n- Confirmar las señales de éxito (`perfil/prioridades.md`)\n',
    );
    poner(
      'perfil/prioridades.md',
      '# Prioridades\n\n## Prioridad 1\n\n- Qué: no trabajar los domingos.\n- Señal de éxito (medible): cero domingos desde el 2027-01-10 (propuesta, sin confirmar).\n',
    );
    const { cola, decide } = leerListas(raiz, new Date('2026-12-24T09:00'));
    assert.deepEqual(
      cola.map((x) => x.texto),
      [
        'Mandar la cotización de Paula: martes 22 de diciembre, plazo antes del viernes 25',
        'Cobrar a la clínica $640.000 (cifra al 21 de diciembre): martes 22 de diciembre',
        'Empaques de pan tajado',
        'Dejar de hacer a mano: contestar precios por WhatsApp',
        'Contarle a Atajo cómo escribo, con un mensaje mío de ejemplo',
      ],
    );
    assert.deepEqual(
      cola.slice(0, 2).map((x) => x.dia?.faltan),
      [-2, -2],
      'la cifra es del lunes; el cobro, del martes',
    );
    assert.deepEqual(
      decide.map((x) => x.texto),
      ['Confirmar las señales de éxito'],
    );
    assert.deepEqual(
      leerMetas(raiz).map((m) => [m.titulo, m.medida.replace(/ de 2027$/, '')]), // el año sale solo si es otro
      [['No trabajar los domingos', 'cero domingos desde el 10 de enero']],
    );
  } finally {
    borrarKit(raiz);
  }
});
