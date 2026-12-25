import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { abrirSesion, crearKit, borrarKit, correr, RAIZ_SCRIPTS } from './ayuda.mjs';
import { diaSemana } from '../lib/comun.mjs';
import { armarInicio, mensajesGuardados } from '../lib/inicio.mjs';

function conPlantillasDeDatos(raiz) {
  const escribir = (rel, txt) => {
    const ruta = path.join(raiz, rel);
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, txt, 'utf8');
  };
  escribir('plantillas/datos/mis-cosas/perfil/manual.md', '<!-- plantilla: sin llenar -->\n# Manual\n');
  escribir(
    'plantillas/datos/mis-cosas/perfil/quien-soy.md',
    '<!-- plantilla: sin llenar -->\n# Quién soy (plantilla)\n',
  );
  escribir('plantillas/datos/mis-cosas/decisiones/registro.md', '# Registro\n');
  escribir('plantillas/datos/mis-cosas/conexiones.md', '# Conexiones\n');
  escribir('plantillas/datos/mis-cosas/ajustes.json', '{ "autonomia": "equilibrado" }\n');
  escribir('plantillas/datos/mis-cosas/bitacora/aprobaciones.md', '# Aprobaciones\n');
}

test('dice en qué va y lo que sigue, con el formato de SessionStart y con fecha y hora reales', () => {
  const raiz = crearKit();
  try {
    const r = abrirSesion(raiz, { session_id: 'ses-1' });
    assert.equal(r.codigo, 0);
    assert.match(
      r.salida,
      /^# Atajo · (?:lunes|martes|miércoles|jueves|viernes|sábado|domingo) \d{4}-\d{2}-\d{2} \d{2}:\d{2} · inicio de sesión \(startup\)/,
    );
    assert.match(r.salida, /## En qué va\n- Propuesta: último paso borrador v1; siguiente revisar precios\.\n/);
    assert.doesNotMatch(r.salida, /Espera su decisión|sin llenar|Todavía no sabes/, 'lo vacío no sale');
    assert.match(r.salida, /1\. Revisar precios de la propuesta\./);
    assert.match(r.salida, /pide un sí explícito/);
    assert.ok(r.salida.split('\n').length <= 80, 'no pasa de 80 líneas');
  } finally {
    borrarKit(raiz);
  }
});

test('escribe la marca de sesión en .atajo/sesion.json y una compactación no la reinicia', () => {
  const raiz = crearKit();
  try {
    correr('sesion-inicio.mjs', {
      raiz,
      entrada: { hook_event_name: 'SessionStart', source: 'startup', session_id: 'ses-1' },
    });
    const ruta = path.join(raiz, '.atajo', 'sesion.json');
    assert.ok(fs.existsSync(ruta));
    const marca = JSON.parse(fs.readFileSync(ruta, 'utf8'));
    assert.equal(marca.sesion, 'ses-1');
    assert.equal(marca.origen, 'startup');
    assert.ok(Math.abs(marca.inicio_ms - Date.now()) < 60_000);
    correr('sesion-inicio.mjs', {
      raiz,
      entrada: { hook_event_name: 'SessionStart', source: 'compact', session_id: 'ses-1' },
    });
    const despues = JSON.parse(fs.readFileSync(ruta, 'utf8'));
    assert.equal(despues.inicio_ms, marca.inicio_ms, 'compact conserva el inicio de la sesión');
    correr('sesion-inicio.mjs', {
      raiz,
      entrada: { hook_event_name: 'SessionStart', source: 'resume', session_id: 'ses-2' },
    });
    assert.equal(JSON.parse(fs.readFileSync(ruta, 'utf8')).sesion, 'ses-2', 'resume es una sesión nueva');
  } finally {
    borrarKit(raiz);
  }
});

test('crea los datos que faltan desde plantillas/datos sin pisar los que existen', () => {
  const raiz = crearKit();
  try {
    conPlantillasDeDatos(raiz);
    const propio = path.join(raiz, 'mis-cosas', 'perfil', 'quien-soy.md');
    const antes = fs.readFileSync(propio, 'utf8');
    const r = correr('sesion-inicio.mjs', { raiz, entrada: { hook_event_name: 'SessionStart', source: 'startup' } });
    assert.equal(r.codigo, 0);
    assert.match(r.salida, /Datos creados desde plantillas\/datos/);
    assert.equal(fs.readFileSync(propio, 'utf8'), antes, 'no pisa un archivo existente');
    assert.ok(fs.existsSync(path.join(raiz, 'mis-cosas', 'perfil', 'manual.md')));
    assert.ok(fs.existsSync(path.join(raiz, 'mis-cosas', 'decisiones', 'registro.md')));
    assert.ok(fs.existsSync(path.join(raiz, 'mis-cosas', 'conexiones.md')));
    assert.ok(fs.existsSync(path.join(raiz, 'mis-cosas/ajustes.json')));
    for (const carpeta of [
      'bandeja',
      'entregas',
      ...['entrevistas', 'revisiones', 'clientes', 'proyectos', 'archivo', 'bitacora/diario'].map(
        (c) => `mis-cosas/${c}`,
      ),
    ]) {
      assert.ok(fs.statSync(path.join(raiz, carpeta)).isDirectory(), carpeta);
    }
    // Segunda vez: nada nuevo.
    const r2 = correr('sesion-inicio.mjs', { raiz, argumentos: ['--solo-datos'] });
    assert.match(r2.salida, /ya estaban completos/);
    // Si la persona borra un archivo, vuelve desde la plantilla sin tocar lo demás.
    fs.unlinkSync(path.join(raiz, 'mis-cosas', 'conexiones.md'));
    fs.writeFileSync(path.join(raiz, 'mis-cosas', 'perfil', 'manual.md'), '# Mi manual editado\n');
    const r3 = correr('sesion-inicio.mjs', { raiz, argumentos: ['--solo-datos'] });
    assert.match(r3.salida, /conexiones\.md/);
    assert.equal(fs.readFileSync(path.join(raiz, 'mis-cosas', 'perfil', 'manual.md'), 'utf8'), '# Mi manual editado\n');
  } finally {
    borrarKit(raiz);
  }
});

test('con el perfil sin llenar lleva a las primeras preguntas, sin atravesarse a un encargo', () => {
  const raiz = crearKit({ perfilLleno: false });
  try {
    const abrir = () => correr('sesion-inicio.mjs', { raiz, entrada: { source: 'startup' } }).salida;
    assert.match(
      abrir(),
      /Si trae un encargo, hazlo primero.*`node scripts\/perfil\.mjs --nombre .*dice "empecemos" o no sabe qué hacer, sigue la skill `arranque` sin anunciarla\./,
    );
    assert.doesNotMatch(abrir(), /en inglés/);
    // Un /kickoff solo no trae pistas del idioma: sin decirlo, saludaba en español.
    fs.mkdirSync(path.join(raiz, '.claude/skills/kickoff'), { recursive: true });
    fs.writeFileSync(path.join(raiz, '.claude/skills/kickoff/SKILL.md'), '---\nname: kickoff\n---\n');
    assert.match(
      abrir(),
      /Speak English unless they write to you in another language\.\n.*"let's start".*the `kickoff` skill/,
    );
  } finally {
    borrarKit(raiz);
  }
});

test('sin ahora.md sigue igual, y uno escrito a su manera sale recortado', () => {
  const raiz = crearKit({ conAhora: false });
  try {
    let r = correr('sesion-inicio.mjs', { raiz });
    assert.equal(r.codigo, 0);
    assert.match(r.salida, /## Cola/);
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas', 'bitacora', 'ahora.md'),
      Array.from({ length: 90 }, (_, i) => `línea ${i + 1}`).join('\n'),
    );
    r = correr('sesion-inicio.mjs', { raiz });
    assert.ok(r.salida.split('\n').length <= 80);
    assert.match(r.salida, /línea 30\n\(y 60 líneas más\)/);
  } finally {
    borrarKit(raiz);
  }
});

test('sin kit.json no falla y lo dice; con ruta con espacios funciona', () => {
  const raiz = crearKit();
  fs.unlinkSync(path.join(raiz, 'kit.json'));
  try {
    const r = correr('sesion-inicio.mjs', { raiz });
    assert.equal(r.codigo, 0);
    assert.match(r.salida, /no encontré kit\.json/);
  } finally {
    borrarKit(raiz);
  }
  const conEspacio = crearKit({ conEspacio: true });
  try {
    conPlantillasDeDatos(conEspacio);
    const r = correr('sesion-inicio.mjs', { raiz: conEspacio, entrada: { source: 'startup', cwd: conEspacio } });
    assert.equal(r.codigo, 0);
    assert.match(r.salida, /## En qué va/);
    assert.ok(fs.existsSync(path.join(conEspacio, 'mis-cosas', 'perfil', 'manual.md')));
  } finally {
    borrarKit(conEspacio);
  }
});

/** Corre el script con la entrada abierta y en silencio, como hacen algunas terminales. Devuelve el código o 'colgado'. */
function correrConEntradaAbierta(argumentos, limiteMs) {
  return new Promise((resolver) => {
    const hijo = spawn(process.execPath, [path.join(RAIZ_SCRIPTS, 'sesion-inicio.mjs'), ...argumentos], {
      stdio: ['pipe', 'ignore', 'ignore'],
    });
    const reloj = setTimeout(() => {
      hijo.kill();
      resolver('colgado');
    }, limiteMs);
    hijo.on('exit', (codigo) => {
      clearTimeout(reloj);
      resolver(codigo ?? 'colgado');
    });
  });
}

test('--solo-datos termina de una vez aunque la entrada quede abierta', async () => {
  const raiz = crearKit();
  try {
    conPlantillasDeDatos(raiz);
    assert.equal(await correrConEntradaAbierta(['--raiz', raiz, '--solo-datos'], 15_000), 0);
    assert.ok(fs.existsSync(path.join(raiz, 'mis-cosas', 'conexiones.md')));
  } finally {
    borrarKit(raiz);
  }
});

test('el inicio a mano no se queda colgado si la entrada quedó abierta', async () => {
  const raiz = crearKit();
  try {
    assert.equal(await correrConEntradaAbierta(['--raiz', raiz], 25_000), 0);
  } finally {
    borrarKit(raiz);
  }
});

test('muestra lo que solo la persona puede hacer, sin los ejemplos de la plantilla y con tope', () => {
  const raiz = crearKit();
  const pendientes = path.join(raiz, 'mis-cosas/bitacora/pendientes.md');
  const conSuyas = (lineas) => {
    fs.writeFileSync(
      pendientes,
      `# Pendientes\n\n## Cola\n\n1. Enviar la propuesta.\n\n## Del usuario\n\n${lineas.join('\n')}\n\n## Parqueadero\n\n- Idea de podcast.\n`,
    );
    return abrirSesion(raiz).salida;
  };
  try {
    const salida = conSuyas(['- Cobrar la segunda mitad (2026-12-17).', '- (2026-12-18) Firmar el contrato.']);
    assert.match(
      salida,
      /1\. Enviar la propuesta\.\n## Del usuario \(solo la persona puede hacerlo\)\n- Cobrar la segunda mitad \(2026-12-17\)\.\n- \(2026-12-18\) Firmar el contrato\.\nRegla:/,
    );
    assert.ok(!salida.includes('podcast'), 'el Parqueadero no se carga');
    assert.ok(
      !conSuyas(['- (cosas que solo tú puedes hacer: llamar, pagar, firmar, decidir)']).includes('Del usuario'),
      'el ejemplo de la plantilla no cuenta',
    );
    const muchas = conSuyas(Array.from({ length: 9 }, (_, i) => `- Llamada ${i + 1}.`));
    assert.match(muchas, /- Llamada 6\.\n\(y 3 más en mis-cosas\/bitacora\/pendientes\.md\)\nRegla:/);
  } finally {
    borrarKit(raiz);
  }
});

test('dice qué día de la semana es cada fecha', () => {
  assert.deepEqual(
    ['2026-12-20', '2026-12-22', '2026-12-25', '2026-12-26'].map((d) => diaSemana(new Date(`${d}T12:00:00`))),
    ['domingo', 'martes', 'viernes', 'sábado'],
  );
});

test('de ahora.md solo sale lo que dice algo: ni la explicación, ni lo que trae la plantilla', () => {
  const raiz = crearKit();
  try {
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas/bitacora/ahora.md'),
      '# Ahora: punto de retorno\n\nMáximo 60 líneas. Lo actualiza el kit.\n\n## Frentes abiertos\n\n- **Instalación de Atajo**: último paso: kit instalado y datos creados.\n- **Trigal**: logo.\n\n## Espera decisión\n\n- Nada por ahora.\n\n## Última actualización\n\n- 2026-12-22 10:00 · Ana aprobó el logo\n\n## Si se corta aquí, haz esto primero\n\n- Relevo: `mis-cosas/bitacora/relevo.md`\n- Línea 1 de la Cola: x.\n',
    );
    const { salida } = abrirSesion(raiz);
    assert.match(
      salida,
      /## En qué va\n- \*\*Trigal\*\*: logo\.\n- Relevo: `mis-cosas\/bitacora\/relevo\.md`\nLo último que anotaste: 2026-12-22 10:00 · Ana aprobó el logo\n## Cola/,
    );
    assert.doesNotMatch(salida, /Máximo 60 líneas|Instalación|decisión\n|Línea 1/);
  } finally {
    borrarKit(raiz);
  }
});

test('dice qué mensajes ya aprobó la persona, para mostrar ese mismo y no otro', () => {
  const raiz = crearKit();
  assert.equal(mensajesGuardados(raiz), '', 'sin mensajes, ni una línea');
  fs.mkdirSync(path.join(raiz, 'mis-cosas/mensajes'), { recursive: true });
  for (const n of ['precios-de-tortas.md', 'como-se-aparta.md', 'foto.png'])
    fs.writeFileSync(path.join(raiz, 'mis-cosas/mensajes', n), 'x');
  assert.match(
    armarInicio(raiz),
    /^Mensajes que ya aprobó, en `mis-cosas\/mensajes\/`: como-se-aparta, precios-de-tortas\. Si pide uno, muéstralo tal cual\.$/m,
  );
  borrarKit(raiz);
});

test('a quien viene de la 0.5 le propone el bloque "Cómo hablarme" con lo que ya había dicho, una sola vez', () => {
  const raiz = crearKit();
  const inicio = () => abrirSesion(raiz).salida;
  try {
    assert.ok(!inicio().includes('Cómo hablarme'), 'sin manual no dice nada');
    const manual = path.join(raiz, 'mis-cosas/perfil/manual.md');
    fs.writeFileSync(manual, '# Manual de Ana\n\n## Reglas propias\n\n- Nada de emojis.\n');
    assert.match(inicio(), /A mis-cosas\/perfil\/manual\.md le falta el bloque "Cómo hablarme".* Propón agregarlo, /);
    assert.ok(!inicio().includes('le falta el bloque'), 'la segunda sesión no insiste');
    fs.rmSync(path.join(raiz, '.atajo/hablarme-propuesto'));
    fs.appendFileSync(
      path.join(raiz, 'mis-cosas/perfil/quien-soy.md'),
      '\n- Cómo prefiero las respuestas (cortas, con opciones, con ejemplos): cortas y con un ejemplo\n- Qué me molesta: nada\n',
    );
    assert.match(inicio(), /la persona ya dijo: "cortas y con un ejemplo"\. Propón pasarlo ahí/);
    fs.rmSync(path.join(raiz, '.atajo/hablarme-propuesto'));
    fs.appendFileSync(manual, '\n## Cómo hablarme\n\n- Corto.\n');
    assert.ok(!inicio().includes('le falta el bloque'));
  } finally {
    borrarKit(raiz);
  }
});

test('las plantillas del manual traen "Cómo hablarme" y no quedan variables sin explicar', () => {
  const kit = path.resolve(RAIZ_SCRIPTS, '..');
  for (const f of ['plantillas/manual.plantilla.md', 'plantillas/datos/mis-cosas/perfil/manual.md']) {
    const texto = fs.readFileSync(path.join(kit, f), 'utf8');
    for (const titulo of ['Cómo hablarme', 'Prioridades del trimestre', 'Reglas propias', 'Instintos promovidos'])
      assert.match(texto, new RegExp(`^## ${titulo}`, 'm'), `${f}: ${titulo}`);
    assert.match(texto, /^- Ya sabe qué es:/m);
  }
});
