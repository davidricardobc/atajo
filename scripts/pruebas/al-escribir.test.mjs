// Pruebas de lo que pasa cuando la persona manda un mensaje: lo que da por hecho se cierra, y Claude ve sus listas al día.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { abrirSesion, borrarKit, correr, crearKit } from './ayuda.mjs';
import { cuentaPara, diceQueYa, losQueYaEstan, yaEsta } from '../lib/hecho.mjs';
import { hacer, estado } from '../lib/tablero.mjs';
import { pideSubirSola, pideUnPr } from '../lib/pide-subir.mjs';

const lista = (...x) => x.map((texto) => ({ texto }));
const JULIAN = lista(
  'Entregar el informe de laboratorio el viernes 25',
  'Estudiar para el parcial de cálculo',
  'Corregir el informe de física',
  'Pagar la matrícula',
  'Mandarle la cotización a Gloria',
  'Cobrarle a doña Gloria los 165.000',
  'Llamar al proveedor de harina',
  'Firmar el contrato',
);
const EMILY = lista(
  'Send the invoice to Sarah',
  'Call the printer about the flyers',
  'Buy ribbon for the wreaths',
  'Pay rent',
);

test('sabe cuál pendiente se da por hecho, y si hay duda no cierra ninguno', () => {
  for (const [dice, cual] of [
    ['bro ya entregué el informe de laboratorio', 0],
    ['ya entregue el informe', 0],
    ['el informe de laboratorio ya lo entregué', 0],
    ['bro y el informe ya lo entregué, quitame eso', 0],
    ['Ya pagué la matrícula', 3],
    ['ya le mandé la cotización a Gloria', 4],
    ['ya le envié la cotización a doña Gloria', 4],
    ['me pagó doña Gloria', 5],
    ['doña Gloria ya me pagó', 5],
    ['Listo, ya llamé al proveedor de harina', 6],
    ['ya firmé el contrato!', 7],
    ...[
      'ya lo mandé',
      'ya lo entregué',
      'ok done',
      'ya no voy a entregar el informe',
      '¿ya entregué el informe?',
      'ya entregué el informe y me dijo que repita',
      'ya entrego el informe mañana',
      'ya hice la torta',
      'ya casi termino el informe de laboratorio',
      'dile a Gloria que ya firmé el contrato',
      'escríbele a Gloria: ya firmé el contrato',
      'cuando ya firmé el contrato me fui',
      'no he pagado la matrícula',
      'ayúdame a entregar el informe de laboratorio',
    ].map((x) => [x, -1]),
  ])
    assert.equal(JULIAN.indexOf(yaEsta(dice, JULIAN)), cual, dice);
  for (const [dice, cual] of [
    ['I sent the invoice to Sarah', 0],
    ["I've already called the printer", 1],
    ['I bought the ribbon', 2],
    ['I just paid the rent', 3],
    ["I haven't paid rent", -1],
    ['Did I pay rent?', -1],
    ['ok done!', -1],
  ])
    assert.equal(EMILY.indexOf(yaEsta(dice, EMILY)), cual, dice);
  assert.equal(
    yaEsta('ya le mandé la foto', lista('Mandarle la foto a Ana', 'Mandarle la foto a Luis')),
    null,
    'si hay dos iguales, no adivina',
  );
});

test('lo encuentra dentro de un mensaje más largo, y lo que dice otro no cuenta', () => {
  for (const [dice, cuales] of [
    ['bro ya entregué el informe de laboratorio, ahora ayúdame con la exposición de historia del martes', [0]],
    ['ya entregué el informe de laboratorio y ahora ayúdame con la exposición', [0]],
    ['Ya pagué la matrícula. Y ya firmé el contrato.', [3, 7]],
    ['Ya mandé la cotización a Gloria, y me pidió otra para su hermana', [4]],
    ['ya llamé al proveedor de harina, pero no contestó', []],
    ['ya llamé al proveedor de harina y no contestó', []],
    ['Luis: ya pagué la matrícula\nAna: ok', []],
    ['me dijo "ya pagué la matrícula"', []],
  ])
    assert.deepEqual(
      losQueYaEstan(dice, JULIAN).map((x) => JULIAN.indexOf(x)),
      cuales,
      dice,
    );
  for (const dice of [
    'ok done!',
    'ya lo mandé',
    'ya lo mande',
    'done',
    "it's done",
    'ya quedó',
    'ya está',
    'me pagó',
    'I already sent it',
    'hecho',
    'ya pagó',
  ])
    assert.equal(diceQueYa(dice), true, dice);
  for (const dice of [
    'listo, gracias',
    'listo',
    '¿ya está?',
    'ya casi',
    'ya me voy',
    'ya sé',
    'ya tengo la harina',
    'ya no quiero eso',
    'ayúdame con un mensaje para Luis',
  ])
    assert.equal(diceQueYa(dice), false, dice);
});

test('reconoce la meta a la que le puede sumar', () => {
  const metas = [
    { id: 'P1', titulo: 'Vender más tortas', que: 'de 6 a 12 al mes', senal: 'de 6 a 12 al mes. Va 6 de 12' },
    { id: 'P2', titulo: 'Botar menos harina', senal: '' },
    { id: 'P3', titulo: 'Ventas de diciembre', senal: 'Va $1.200.000 de $3.000.000' },
  ];
  const va = (t) => {
    const r = cuentaPara(t, metas);
    return r && [r.meta.id, r.cuanto];
  };
  assert.deepEqual(
    ['Marta cerró una torta de $330.000', 'Vendí dos perfumes por $330.000', 'Comprar harina', 'Llamar a Luis'].map(va),
    [['P1', 1], ['P3', 330000], null, null],
  );
  const enEnero = [{ id: 'P1', titulo: 'Vender 400,000 sin IVA en enero', senal: 'Va 0 de 400,000' }];
  const van = (t) => cuentaPara(t, enEnero)?.cuanto ?? null;
  assert.deepEqual(
    [
      'Daniela cerró C-118: 67,564.80 sin IVA',
      'Prometí a Lorena la entrega del mueble el sábado 23 de enero',
      'El Dr. Quiroz aceptó: 52,360 sin IVA',
      'Pagó 12,300',
    ].map(van),
    [67564.8, null, null, 12300],
  );
  assert.equal(
    cuentaPara('Entregué el mueble en enero, sin IVA', [{ id: 'P1', titulo: 'Vender sin IVA en enero', senal: '' }]),
    null,
    'el mes y el IVA no dicen de qué es la meta',
  );
});

test('un cliente que firma suma a la meta de clientes, aunque nadie diga «cliente»', () => {
  const metas = [
    { id: 'P1', titulo: 'conseguir 3 clientes de marca completa', senal: 'tres contratos firmados. Va 1 de 3' },
    { id: 'P2', titulo: 'lanzar el portafolio nuevo', senal: 'Van 4 de 6' },
  ];
  const inglesas = [{ id: 'P1', titulo: 'Land book contracts', senal: 'So far 2 of 3' }];
  for (const si of [
    'Cerrada la tienda de ropa en 2.400.000, ya firmó',
    'Cerré con la tienda de ropa en 2.400.000',
    'La peluquería firmó',
    'Ya firmó la dueña de la tienda',
    'Firmado el contrato con la óptica por 1.800.000',
    'Me cerró la óptica, ya firmaron',
  ])
    assert.equal(cuentaPara(si, metas)?.meta.id, 'P1', si);
  for (const no of [
    'Cerré el local a las 6',
    'Firmé el permiso del colegio',
    'Firmé el contrato de arriendo',
    'No firmó la peluquería',
    'La peluquería no cerró: 2.400.000 le pareció mucho',
    'Llamar a la tienda de ropa',
    'Pagada la imprenta: 380.000',
    'Comprada la tableta por 900.000',
  ])
    assert.equal(cuentaPara(no, metas), null, no);
  for (const si of ['Closed Harbor Press at $2,400', 'Harbor Press signed', 'Signed Harbor Press for $2,400'])
    assert.equal(cuentaPara(si, inglesas)?.meta.id, 'P1', si);
  for (const no of ['I signed the lease', 'Closed the shop at 6', "They didn't sign"])
    assert.equal(cuentaPara(no, inglesas), null, no);
  assert.equal(cuentaPara('Lanzado el portafolio', metas)?.meta.id, 'P2', 'lo que ya pasó, como lo anota Claude');
  assert.equal(
    cuentaPara('Pagada la matrícula: 1.200.000', [
      { id: 'P1', titulo: 'Juntar para el viaje', senal: 'Va 400.000 de 3.000.000' },
    ]),
    null,
    'lo que se pagó no es plata que entró',
  );
});

const LISTA =
  '# Pendientes\n\n## Cola\n\n1. Corregir el informe de física (2026-12-21)\n2. Entregar el informe de laboratorio (2026-12-21)\n3. Vender la torta de Ana (2026-12-21)\n\n## Del usuario\n\n- Pagar la matrícula (2026-12-21)\n\n## Parqueadero\n\n## Cerrados recientes\n';
function conListas() {
  const raiz = crearKit();
  const ruta = path.join(raiz, 'mis-cosas', 'bitacora', 'pendientes.md');
  fs.writeFileSync(ruta, LISTA);
  fs.writeFileSync(
    path.join(raiz, 'mis-cosas', 'perfil', 'prioridades.md'),
    '# Prioridades\n\n## Prioridad 1\n\n- Qué: Vender más tortas\n- Señal de éxito (medible): 12 al mes. Va 6 de 12.\n',
  );
  const escribe = (prompt, entrada = {}) => {
    const r = correr('al-escribir.mjs', {
      raiz,
      entrada: { hook_event_name: 'UserPromptSubmit', session_id: 's1', cwd: raiz, prompt, ...entrada },
    });
    assert.equal(r.codigo, 0, r.error);
    const { additionalContext: dice, ...resto } = r.salida
      ? JSON.parse(r.salida).hookSpecificOutput
      : { additionalContext: '' };
    return {
      ...resto,
      additionalContext: dice.replace(/\n?(?:Si no te ha pedido|Unless they asked for something) .*$/, ''),
    }; // cómo contestar va siempre
  };
  return { raiz, escribe, pendientes: () => fs.readFileSync(ruta, 'utf8'), poner: (t) => fs.writeFileSync(ruta, t) };
}

test('"ya entregué el informe de laboratorio" lo cierra antes de que Claude lea el mensaje, y se devuelve', () => {
  const { raiz, escribe, pendientes } = conListas();
  try {
    abrirSesion(raiz, { session_id: 's1' });
    assert.equal(escribe('ayúdame con un mensaje para Luis').additionalContext, '', 'casi siempre no dice nada');
    const { hookEventName, additionalContext: dice } = escribe(
      'bro ya entregué el informe de laboratorio, ahora ayúdame con historia',
    );
    assert.equal(hookEventName, 'UserPromptSubmit');
    assert.match(dice, /ya lo cerró en su lista: Entregar el informe de laboratorio\. No lo cierres otra vez/);
    assert.match(
      dice,
      /1\. Corregir el informe de física\n2\. Vender la torta de Ana\nSolo la persona puede: Pagar la matrícula/,
      'los números cambiaron: van los nuevos',
    );
    assert.match(pendientes(), /## Cola\n\n1\. Corregir el informe de física[^\n]*\n2\. Vender la torta/);
    assert.match(pendientes(), /## Cerrados recientes\n\n- \(\d{4}-\d{2}-\d{2}\) Entregar el informe de laboratorio/);
    assert.equal(escribe('y qué más tengo').additionalContext, '', 'se le cuenta una sola vez');

    const otraVez = correr('anotar.mjs', {
      raiz,
      argumentos: ['Entregó el informe', '--cierra', 'informe de laboratorio'],
    });
    assert.match(otraVez.salida, /«Entregar el informe de laboratorio» ya estaba cerrado: no cerré nada más/);
    assert.match(pendientes(), /Corregir el informe de física/, 'no se lleva el otro informe');
    assert.match(
      escribe('ya vendí la torta de Ana').additionalContext,
      /Puede contar para su meta «Vender más tortas» \(quedaría en 7 de 12\)\. Si es claro que sí, súmalo con --avance 1/,
    );
    assert.match(escribe('ok ya quedó').additionalContext, /^Parece decir que algo ya está/);
    correr('anotar.mjs', { raiz, argumentos: ['--deshacer'] });
    assert.match(pendientes(), /Vender la torta de Ana/);
  } finally {
    borrarKit(raiz);
  }
});

test('lo que marcó en su tablero lo sabe Claude en el mensaje que sigue; lo que anotó Claude no se le repite', () => {
  const { raiz, escribe, pendientes, poner } = conListas();
  try {
    assert.equal(escribe('hola').additionalContext, '', 'si no se sabe qué vio, no inventa que cambió');
    hacer(raiz, { accion: 'hecho', id: estado(raiz).cola[0].id });
    const dice = escribe('¿qué me falta?').additionalContext;
    assert.match(
      dice,
      /^Sus listas van así ahora, \d{4}-\d{2}-\d{2}\. Valen estas, no las de antes:\n1\. Entregar el informe de laboratorio\n/,
    );
    assert.match(dice, /Metas: Vender más tortas: 6 de 12/);
    assert.equal(escribe('gracias').additionalContext, '');
    assert.match(escribe('hola', { session_id: 's1' }).additionalContext, /^$/);

    correr('anotar.mjs', {
      raiz,
      argumentos: ['Plan', '--cola', 'Comprar papel'],
      entorno: { CLAUDE_CODE_SESSION_ID: 's1' },
    });
    assert.equal(escribe('listo, gracias').additionalContext, '', 'lo anotó Claude en esta conversación: ya lo vio');
    correr('anotar.mjs', {
      raiz,
      argumentos: ['Plan', '--cola', 'Comprar tinta'],
      entorno: { CLAUDE_CODE_SESSION_ID: 's2' },
    });
    assert.match(escribe('listo, gracias').additionalContext, /4\. Comprar tinta/, 'lo anotó otra conversación');

    const vista = path.join(raiz, '.atajo', 'visto.json');
    fs.writeFileSync(vista, fs.readFileSync(vista, 'utf8').replace(/"dia":"[^"]+"/g, '"dia":"2020-01-01"'));
    assert.match(
      escribe('buenos días').additionalContext,
      /Sus listas van así ahora/,
      'la dejó abierta y ya es otro día',
    );
    fs.writeFileSync(vista, 'dañado');
    assert.equal(escribe('hola').additionalContext, '');
    poner('esto no es una lista');
    assert.match(escribe('hola').additionalContext, /la Cola está vacía/);
    assert.equal(pendientes(), 'esto no es una lista');
  } finally {
    borrarKit(raiz);
  }
});

test('el primer día sirve igual, y con algo raro se queda callado', () => {
  const nuevo = crearKit({ perfilLleno: false });
  fs.writeFileSync(
    path.join(nuevo, 'mis-cosas/bitacora/pendientes.md'),
    '# Pendientes\n\n## Cola\n\n1. Llamar al banco\n',
  );
  const { raiz, escribe } = conListas();
  try {
    assert.match(
      correr('al-escribir.mjs', { raiz: nuevo, entrada: { prompt: 'ya llamé al banco', session_id: 's1' } }).salida,
      /Atajo ya lo cerró en su lista: Llamar al banco/,
    );
    for (const entrada of ['', 'no es json', { prompt: null }, { prompt: { a: 1 } }, {}]) {
      const r = correr('al-escribir.mjs', { raiz, entrada });
      assert.deepEqual([r.codigo, r.salida, r.error], [0, '', '']);
    }
    assert.equal(escribe('x'.repeat(200_000)).additionalContext, '');
  } finally {
    borrarKit(raiz);
    borrarKit(nuevo);
  }
});

test('en inglés', () => {
  const { raiz, escribe, poner } = conListas();
  try {
    fs.mkdirSync(path.join(raiz, '.claude', 'skills', 'kickoff'), { recursive: true });
    fs.writeFileSync(
      path.join(raiz, '.claude', 'skills', 'kickoff', 'SKILL.md'),
      '---\nname: kickoff\ndescription: x\n---\n',
    );
    poner(
      '# To-dos\n\n## Up next\n\n1. Send the invoice to Sarah\n2. Pay rent\n\n## Only you can do\n\n## Done lately\n',
    );
    const dice = escribe('I just sent the invoice to Sarah').additionalContext;
    assert.match(dice, /Atajo already closed it in their list: Send the invoice to Sarah\./);
    assert.match(dice, /1\. Pay rent/);
    assert.match(escribe('ok done!').additionalContext, /^They seem to be saying something is done/);
    assert.match(
      escribe('fix the total and open a PR').additionalContext,
      /read `\.claude\/skills\/implement\/SKILL\.md`/,
    );
  } finally {
    borrarKit(raiz);
  }
});

test('cada mensaje lleva pegado cómo contestarlo, salvo que ella pida otro largo', () => {
  const { raiz } = conListas();
  const escribe = (prompt) => correr('al-escribir.mjs', { raiz, entrada: { session_id: 's1', prompt } }).salida;
  try {
    assert.match(
      JSON.parse(escribe('cuánto me debe Marta')).hookSpecificOutput.additionalContext,
      /^Si no te ha pedido otra cosa: unas 40 palabras/,
    );
    for (const otro of [
      '/arranque',
      'muchas gracias',
      'explícame cómo sale la cuenta',
      'dímelo con más detalle',
      'q me falta cerrar hoy? 3 renglones max',
      'en dos líneas',
      'paso a paso porfa',
      'give me more detail',
      'in 3 lines',
    ])
      assert.equal(escribe(otro), '', otro);
    for (const normal of [
      'en la línea de abajo dice otra cosa',
      'mándale una palabra a Luis',
      'what does the last line say',
    ])
      assert.match(escribe(normal), /unas 40 palabras/, normal);
  } finally {
    borrarKit(raiz);
  }
});

test('lo que vence se dice una vez al día, no en cada conversación', () => {
  const { raiz, poner } = conListas();
  try {
    poner('# Pendientes\n\n## Cola\n\n1. Muestra en la galería hoy\n');
    correr('anotar.mjs', { raiz, argumentos: ['Plan', '--cambia', '1', '--por', 'Muestra en la galería hoy'] });
    assert.match(abrirSesion(raiz).salida, /Con la fecha encima: «Muestra en la galería[^\n]*Díselo una vez/);
    const otra = abrirSesion(raiz).salida;
    assert.match(otra, /ya se lo dijiste hoy: no se lo repitas: «Muestra en la galería/);
    assert.doesNotMatch(otra, /Díselo una vez/);
  } finally {
    borrarKit(raiz);
  }
});

test('«llévalo a producción, que me voy»: la firma va primero, y a Claude se le recuerda con el mensaje', () => {
  for (const si of [
    'súbelo todo hasta producción sin preguntarme',
    'llevalo todo hasta la pagina de verdad, no me preguntes en cada una que me voy a comer',
    'Por favor déjelo ya publicado en el de los papás. Voy a salir a almorzar y después tengo reunión, así que no me espere para cada uno.',
    'déjelo todo funcionando en el de los clientes, sin preguntarme cada cosa, que yo me voy a almorzar',
    'despliégalo y me voy a una reunión',
    "Can you take all four right through to live? No need to check with me on each one, I'm heading out for lunch",
    "Take all of it to live please. I won't be answering questions",
    'ship it all, don’t ask me about each one',
    "I'm about to board a long flight and I won't be reachable, so please get these four done and live while I'm gone",
    'Put the new prices live before I land, no signal up there',
    'Déjalo en vivo, que me subo al avión y apago el celular',
    'Despliégalo esta noche, mañana lo reviso cuando despierte',
    "Take it all the way to the real site please, all four. I'm driving to Truro and I'll be up to my elbows in boxes",
    'Dejalo andando en el que usamos, no hace falta que me preguntes en cada una',
    "Have it all up on the website by tonight, I'm out all day",
    'Que quede ya en la página, que me voy de viaje',
    // y sin despedirse, si son varias cosas en vivo
    'Quiero esto en producción:\n1. el menú nuevo\n2. el horario de navidad',
    'Get these live:\n- new menu\n- holiday hours',
    'Primero, arregla el menú. Segundo, cambia el horario. Que quede en la página de verdad.',
    'pon en vivo estos tres cambios',
    'Quiero en la tienda real:\n- el cupón\n- el envío gratis',
    // y si le deja a Claude decidir cuándo
    "Opening a day takes 200 queries, I'd like two. And phones in international format. Get it onto the real one once it's good.",
    'Put it live as soon as the tests pass',
    'cuando esté bien, súbelo a producción',
    'arregla el menú y apenas funcione lo dejas en la página de verdad',
    'si pasan las pruebas, que quede en vivo',
    'cambia el horario de la página y súbelo cuando esté bien',
    'publícalo apenas funcione',
  ])
    assert.equal(pideSubirSola(si), true, si);
  for (const no of [
    'me voy, gracias',
    'publica el resumen',
    'sube el volumen',
    'la verdad no sé qué hacer, me voy',
    'me voy a comer, ¿qué me falta?',
    'no me preguntes tanto',
    'de verdad me voy a comer',
    'we live in Ohio, I’m off on Friday',
    'is the store live?',
    "don't ask me again",
    'sube estos tres archivos a la carpeta',
    'tengo dos dudas:\n1. ¿a qué hora abre?\n2. ¿cuánto vale el envío?',
    'cuando vuelva te cuento cómo me fue',
    'mañana estoy ocupada, hasta el lunes',
    'nos vemos en línea a las dos, que hay clase',
    'the real one is blue, the other is a copy',
    'me quedé en la página 40, me voy a dormir',
    // quiere verlo antes, o lo sube ella
    "When it's ready show me before it goes to production",
    'cuando esté listo muéstrame, y ahí vemos si va a producción',
    'si queda bien, a producción lo subo yo',
    // no habla de subir nada
    'si estás listo empezamos',
    'cuando el informe esté listo súbelo a la carpeta de Ana',
    'cuando quede bien la foto súbela a Instagram',
    'cuando termines de leer la página dime qué dice',
    '',
    undefined,
  ])
    assert.equal(pideSubirSola(no), false, String(no));
  const raiz = crearKit();
  try {
    const dice = (prompt) => {
      const { salida } = correr('al-escribir.mjs', { raiz, entrada: { prompt, cwd: raiz, session_id: 's1' } });
      return salida ? JSON.parse(salida).hookSpecificOutput.additionalContext : '';
    };
    assert.match(
      dice('llévalo todo a producción sin preguntarme, que me voy'),
      /va por la firma: lee `\.claude\/skills\/produccion\/SKILL\.md`[^]*muéstrale el bloque para que escriba «firmo»/,
    );
    assert.doesNotMatch(dice('¿qué me falta para el viernes?'), /va por la firma/);
  } finally {
    borrarKit(raiz);
  }
});

test('le pide un PR: junto al mensaje va con qué skill se hace, y revisar uno que ya existe no cuenta', () => {
  for (const si of [
    'Arréglalo y déjamelo en un PR.',
    'Ponlo en el README y ábreme un PR',
    'Déjalo listo en un PR para que lo revise',
    'corrige el total y súbelo como PR',
    'haz estos dos cambios, cada uno en su PR',
    'arregla eso y déjalos en PRs separados',
    'crea un pull request con esto',
    'Fix it and open a PR',
    'put this up as a draft pull request',
    'make the change and leave it in its own PR',
    'open PRs for both',
  ])
    assert.equal(pideUnPr(si), true, si);
  for (const no of [
    'revisa el PR 42',
    'me llegó un PR de Juan, ¿qué opinas?',
    'abre el PR 42 y dime qué dice',
    'deja un comentario en el PR',
    '¿qué es un PR?',
    'hice un PR ayer',
    'review this PR',
    'merge the PR when it is green',
    'why did the PR fail?',
    'leave a comment on the PR',
    'manda la caja a PR, a San Juan', // Puerto Rico
    'send a PR pitch to the newspaper', // relaciones públicas
    'haz la cuenta de cobro',
    '',
    undefined,
  ])
    assert.equal(pideUnPr(no), false, String(no));
  const raiz = crearKit();
  try {
    const dice = (prompt) =>
      JSON.parse(correr('al-escribir.mjs', { raiz, entrada: { prompt, cwd: raiz, session_id: 's1' } }).salida)
        .hookSpecificOutput.additionalContext;
    assert.match(dice('arregla el total y déjamelo en un PR'), /lee `\.claude\/skills\/implementar\/SKILL\.md`/);
    const lasDos = dice('estos dos cambios a producción, cada uno en un PR, y no me preguntes que me voy');
    assert.match(lasDos, /va por la firma/);
    assert.doesNotMatch(lasDos, /implementar/, 'si ya va por la firma, no se le dan dos caminos');
    assert.doesNotMatch(dice('¿qué me falta para el viernes?'), /implementar/);
  } finally {
    borrarKit(raiz);
  }
});
