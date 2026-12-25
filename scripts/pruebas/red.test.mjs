// Pruebas de scripts/red.mjs. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { carpetaTemporal, RAIZ_SCRIPTS } from './ayuda.mjs';
import { leerRed, leerDecisiones, leerProyectos, leerSkills } from '../red.mjs';
import { leerPrioridades } from '../lib/persona.mjs';
import { aContrato, fraseSkill, recortar, rolCorto, titular } from '../lib/red-pagina.mjs';
import { deQuienHabla, deUnPendiente, sinDatos } from '../lib/red-persona.mjs';

function kitDePrueba({ lleno = true } = {}) {
  const raiz = carpetaTemporal(true);
  const escribir = (rel, contenido) => {
    fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
    fs.writeFileSync(path.join(raiz, rel), contenido, 'utf8');
  };
  escribir('kit.json', JSON.stringify({ nombre: 'Atajo', version: '0.3.0' }));
  escribir(
    '.claude/skills/retomar/SKILL.md',
    '---\nname: retomar\ndescription: Usa esta skill cuando la persona vuelva. Dice en qué iba.\n---\n',
  );
  if (!lleno) {
    escribir('mis-cosas/perfil/quien-soy.md', '<!-- plantilla: sin llenar -->\n# Quién soy\n- Nombre completo:\n');
    escribir('mis-cosas/perfil/prioridades.md', '<!-- plantilla: sin llenar -->\n## Prioridad 1\n- Qué:\n');
    return raiz;
  }
  escribir(
    'mis-cosas/perfil/quien-soy.md',
    '# Quién soy\n- Nombre completo: Ana Ruiz (ficticia)\n- En una frase: vendo pan de masa madre.\n',
  );
  escribir(
    'mis-cosas/perfil/prioridades.md',
    '# Prioridades\n## Prioridad 1: abrir el segundo local\n- Qué: local en Chapinero.\n- Fecha límite: 2027-02-01.\n- Señal de éxito (medible): local abierto.\n\n## Prioridad 2\n- Qué: vender por WhatsApp.\n- Fecha límite: 2027-01-15\n',
  );
  escribir(
    'mis-cosas/proyectos/indice.md',
    '| Proyecto | Cuándo usarlo | Ruta |\n|---|---|---|\n| (ejemplo) Tienda | x | y |\n| Web de la panadería | ventas | https://pan.example |\n',
  );
  escribir(
    'mis-cosas/decisiones/registro.md',
    '# Registro\n```\n## AAAA-MM-DD · Título corto\n```\n## 2026-10-06 · Instalar Atajo\n- x\n## 2026-11-01 · Subir precios\n- y\n',
  );
  escribir(
    'mis-cosas/bitacora/ahora.md',
    '# Ahora\n## Frentes abiertos\n\n- **Local nuevo (P1)**: último paso: visita. Siguiente: contrato.\n',
  );
  escribir(
    'mis-cosas/bitacora/pendientes.md',
    '# Pendientes\n## Cola\n\n1. Firmar el contrato · P1 · lunes (2026-11-10)\n2. Fotos del pan (2026-11-11)\n\n## Parqueadero\n\n- (ideas sin prioridad hoy)\n- Abrir un canal de recetas (2026-11-12).\n',
  );
  return raiz;
}

test('lee persona, prioridades, proyectos, decisiones, frentes, Cola y skills', () => {
  const raiz = kitDePrueba();
  try {
    const red = leerRed(raiz, new Date('2026-11-17T12:00:00Z'));
    assert.deepEqual(red.persona, {
      nombre: 'Ana Ruiz',
      titulo: 'Red de Ana Ruiz',
      frase: 'vendo pan de masa madre',
      conocida: true,
    });
    assert.deepEqual(
      red.prioridades.map((p) => [p.id, p.titulo, p.fecha]),
      [
        ['P1', 'abrir el segundo local', '2027-02-01'],
        ['P2', 'vender por WhatsApp', '2027-01-15'],
      ],
    );
    assert.equal(red.prioridades[0].senal, 'local abierto');
    assert.deepEqual(red.proyectos, [{ nombre: 'Web de la panadería', para: 'ventas', donde: 'https://pan.example' }]);
    assert.deepEqual(
      red.decisiones,
      [{ fecha: '2026-11-01', titulo: 'Subir precios' }],
      'sin la del bloque de código ni "Instalar Atajo"',
    );
    assert.deepEqual(red.bitacora.frentes[0], {
      nombre: 'Local nuevo',
      prioridad: 'P1',
      detalle: 'último paso: visita. Siguiente: contrato.',
    });
    assert.equal(red.bitacora.cola[0].texto, 'Firmar el contrato · P1 · lunes');
    assert.deepEqual(red.bitacora.parqueadero, ['Abrir un canal de recetas']);
    assert.deepEqual(red.skills, [{ nombre: 'retomar', descripcion: 'la persona vuelva.' }]);
    assert.deepEqual(red.aprendizajes, []);
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('con el perfil sin llenar no inventa nada', () => {
  const raiz = kitDePrueba({ lleno: false });
  try {
    const red = leerRed(raiz);
    assert.equal(red.persona.nombre, 'Tú');
    assert.equal(red.persona.titulo, 'Tu red');
    assert.deepEqual(leerPrioridades(raiz), []);
    assert.deepEqual(leerProyectos(raiz), []);
    assert.deepEqual(leerDecisiones(raiz), []);
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

// Lo que dejó escrito un primer día de verdad con la 0.5.1
test('la red de quien viene de la 0.5 no muestra como suyo lo que escribió el kit, ni sus marcas', () => {
  const raiz = kitDePrueba();
  const escribir = (rel, contenido) => {
    fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
    fs.writeFileSync(path.join(raiz, rel), contenido, 'utf8');
  };
  try {
    escribir(
      'mis-cosas/perfil/quien-soy.md',
      '# Quién soy\n\n- Nombre completo: Liliana Prado (2026-12-21)\n- En una frase, como se lo dirías a alguien en un ascensor: tengo una floristería en Manizales (2026-12-21).\n',
    );
    escribir(
      'mis-cosas/perfil/prioridades.md',
      '# Prioridades\n\n## Prioridad 1\n\n- Qué: no trabajar los domingos.\n- Fecha límite: 2027-03-21\n- Señal de éxito (medible): cero domingos trabajados desde el 2027-01-10, con las fechas especiales por decidir (propuesta, sin confirmar).\n',
    );
    escribir(
      'mis-cosas/bitacora/ahora.md',
      '# Ahora\n\n## Frentes abiertos\n\n- **Arranque**: cerrada la parte 1 (parte 2 pendiente, al final de la Cola).\n- **Matrimonio de Paula** (P1): sin empezar.\n',
    );
    escribir(
      'mis-cosas/bitacora/pendientes.md',
      '# Pendientes\n\n## Cola\n\n1. Comprar cintas: lunes 2026-12-21, P3 (2026-12-21)\n2. Candidata para `/leveling`: contestar precios por WhatsApp (2026-12-21)\n3. Terminar `/arranque` parte 2 (voz, canales, autonomía) (2026-12-21)\n',
    );
    escribir(
      'mis-cosas/decisiones/registro.md',
      '# Registro\n\n## 2026-10-06 · Instalar Atajo\n\n- x\n\n## 2026-12-21 · Arranque de Atajo\n\n- y\n',
    );
    escribir(
      'mis-cosas/conocimiento/aprendizajes.md',
      '# Aprendizajes\n\n## Lecciones\n\n- **2026-10-06 · continuidad:** el archivo manda, no la memoria del modelo. Cómo aplicarla: actualizar [[ahora]]. Fuente: diseño de Atajo.\n',
    );
    const { nodos } = aContrato(leerRed(raiz));
    const de = (tipo) => nodos.filter((n) => n.tipo === tipo).map((n) => n.nombre);
    assert.deepEqual(
      de('proyecto'),
      ['Web de la panadería', 'Matrimonio de Paula'],
      'el arranque no es un proyecto suyo',
    );
    assert.deepEqual(de('pendiente'), [
      'Comprar cintas',
      'Contestar precios por WhatsApp',
      'Contarle a Atajo cómo escribo',
    ]);
    assert.deepEqual([de('decision'), de('aprendizaje')], [[], []]);
    assert.equal(nodos.find((n) => n.tipo === 'persona').frase, 'Tengo una floristería en Manizales.');
    assert.match(
      nodos.find((n) => n.tipo === 'prioridad').frase,
      /^Cero domingos trabajados desde el 10 de enero(?: de 2027)?, con las fechas especiales por decidir\. Para el 21 de marzo\.$/,
    );
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('el contrato tiene tipos válidos, la persona al centro y cada frente cuelga de su prioridad', () => {
  const raiz = kitDePrueba();
  try {
    const c = aContrato(leerRed(raiz));
    const tipos = [
      'persona',
      'prioridad',
      'proyecto',
      'cliente',
      'pendiente',
      'documento',
      'decision',
      'aprendizaje',
      'skill',
      'agente',
      'herramienta',
    ];
    assert.ok(c.nodos.every((n) => tipos.includes(n.tipo)));
    assert.equal(new Set(c.nodos.map((n) => n.id)).size, c.nodos.length, 'ids únicos');
    assert.deepEqual(c.persona, { nombre: 'Ana Ruiz', rol: 'vendo pan de masa madre' });
    const frente = c.nodos.find((n) => n.nombre === 'Local nuevo');
    assert.ok(c.enlaces.some((e) => e.de === frente.id && e.a === 'p1'));
    const web = c.nodos.find((n) => n.nombre === 'Web de la panadería');
    assert.equal(web.url, 'https://pan.example');
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('rol sin cortes a mitad de idea, Cola como neuronas (máximo 5) y una línea por skill', () => {
  assert.equal(
    rolCorto('hago tortas por encargo en Medellín para cumpleaños y bodas'),
    'hago tortas por encargo en Medellín',
  );
  assert.equal(
    rolCorto('hago tortas por encargo en el barrio de mi casa'),
    'hago tortas por encargo',
    'no termina en "en el"',
  );
  assert.equal(
    rolCorto('estudio el último semestre de administración y vendo tortas'),
    'estudio el último semestre de administración',
  );
  assert.equal(rolCorto(''), 'Hecho con Atajo');
  assert.equal(recortar('Entregar el capítulo 2 de la tesis', 5), 'Entregar el capítulo 2');
  assert.doesNotMatch(rolCorto('soy diseñadora de marca para pymes de la ciudad de Bogotá'), /…/);
  const raiz = kitDePrueba();
  try {
    const cola = Array.from(
      { length: 7 },
      (_, i) => `${i + 1}. Tarea número ${i + 1} con detalle · P1 · lunes (2026-11-18)`,
    ).join('\n');
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas', 'bitacora', 'pendientes.md'),
      `# Pendientes\n## Cola\n\n${cola}\n`,
      'utf8',
    );
    fs.mkdirSync(path.join(raiz, '.claude', 'skills', 'mi-cotizar'), { recursive: true });
    fs.writeFileSync(
      path.join(raiz, '.claude', 'skills', 'mi-cotizar', 'SKILL.md'),
      '---\nname: mi-cotizar\ndescription: Arma la cotización de tortas con precios, sabores, tamaños, domicilio y condiciones de pago. Usar cuando...\n---\n',
      'utf8',
    );
    const c = aContrato(leerRed(raiz));
    const tareas = c.nodos.filter((n) => n.id.startsWith('t'));
    assert.equal(tareas.length, 5, 'máximo 5 tareas de la Cola');
    assert.equal(tareas[0].nombre, 'Tarea número 1 con detalle');
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas', 'bitacora', 'pendientes.md'),
      '# Pendientes\n## Cola\n\n1. Cobrarle el mural a la panadería, el jueves 24 de diciembre\n',
      'utf8',
    );
    assert.equal(
      aContrato(leerRed(raiz)).nodos.find((n) => n.id === 't1').nombre,
      'Cobrarle el mural a la panadería',
      'el día no se corta a la mitad',
    );
    assert.equal(recortar('Elegir 5 empresas y mandar la hoja de vida', 6), 'Elegir 5 empresas');
    assert.equal(recortar('Comprar insumos para las 3 tortas del sábado', 5), 'Comprar insumos');
    assert.ok(
      c.enlaces.some((e) => e.de === tareas[0].id && e.a === 'p1'),
      'la tarea cuelga de su prioridad',
    );
    for (const s of c.nodos.filter((n) => n.tipo === 'skill')) {
      assert.ok(s.frase.split(/\s+/).length <= 9, `frase larga en ${s.nombre}: ${s.frase}`);
      assert.doesNotMatch(s.frase, /…/);
    }
    assert.equal(c.nodos.find((n) => n.nombre === '/retomar').frase, 'En qué ibas y el siguiente paso.');
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('la pieza del kit trae el cierre, la ayuda de teclas, el modo proyector y el aviso de demo local, y avisa de rutas que no existen', () => {
  const raiz = kitDePrueba();
  try {
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas', 'proyectos', 'indice.md'),
      '| Proyecto | Cuándo usarlo | Ruta |\n|---|---|---|\n| Recetario | recetas | C:\\no-existe\\recetario |\n',
      'utf8',
    );
    const r = spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'red.mjs'), '--raiz', raiz, '--sin-abrir'], {
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /no existe en este computador/, 'avisa de la ruta local que no está');
    const html = fs.readFileSync(path.join(raiz, '.atajo', 'red', 'index.html'), 'utf8');
    for (const id of ['cierre', 'teclas', 'nota', 't-estado'])
      assert.match(html, new RegExp(`id="${id}"`), `falta #${id}`);
    assert.match(html, /html\.proyector/, 'modo proyector');
    assert.match(html, /suma una neurona/, 'la línea que explica cómo crece una red pequeña');
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('el comando arma .atajo/red/red.json y .atajo/red/index.html con la pieza del kit, sin abrir el navegador', () => {
  const raiz = kitDePrueba();
  try {
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas', 'perfil', 'quien-soy.md'),
      '# Quién soy\n- Nombre completo: Ana <script>\n- En una frase: vendo pan.\n',
      'utf8',
    );
    const r = spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'red.mjs'), '--raiz', raiz, '--sin-abrir'], {
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /neuronas/);
    const html = fs.readFileSync(path.join(raiz, '.atajo', 'red', 'index.html'), 'utf8');
    assert.doesNotMatch(html, /\/\*__RED__\*\//, 'los datos quedaron inyectados');
    assert.doesNotMatch(html, /Ana <script>/, 'el nombre va escapado');
    assert.doesNotMatch(html, /(src|href)=["']https?:/i, 'sin recursos de internet');
    assert.equal(
      JSON.parse(fs.readFileSync(path.join(raiz, '.atajo', 'red', 'red.json'), 'utf8')).persona.nombre,
      'Ana <script>',
    );
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

/* ---------- La red en 3D ---------- */
const KIT = path.join(RAIZ_SCRIPTS, '..');
const PIEZA = path.join(KIT, 'plantillas', 'red');
const correr = (raiz, ...mas) =>
  spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'red.mjs'), '--raiz', raiz, '--sin-abrir', ...mas], {
    encoding: 'utf8',
  });
const datosDe = (html) => JSON.parse(/window\.RED = ([\s\S]*?);<\/script>/.exec(html)[1]);

test('el mismo comando arma la red en 3D y la plana, enlazadas entre sí, sin internet y con peso razonable', () => {
  const raiz = kitDePrueba();
  try {
    const r = correr(raiz);
    assert.equal(r.status, 0, r.stderr);
    const tres = fs.readFileSync(path.join(raiz, '.atajo', 'red', '3d.html'), 'utf8');
    const plana = fs.readFileSync(path.join(raiz, '.atajo', 'red', 'index.html'), 'utf8');
    for (const [nombre, html] of [
      ['3d.html', tres],
      ['index.html', plana],
    ]) {
      assert.doesNotMatch(
        html,
        /\/\*__[A-Z0-9]+__\*\/|<!--__[A-Z]+__-->|__TITULO__|__DE_QUIEN__|__FAVICON__/,
        `${nombre}: quedó un hueco de la plantilla sin llenar`,
      );
      assert.doesNotMatch(html, /(src|href)=["']https?:/i, `${nombre}: sin recursos de internet`);
    }
    assert.match(tres, /window\.PLANA = "index\.html"/, 'la 3D sabe a dónde pasar si el equipo no puede');
    assert.match(plana, /window\.TRESD = "3d\.html"/, 'la plana sabe volver a la 3D');
    assert.match(tres, /three\.js[\s\S]{0,200}MIT/i, 'la licencia de three.js viaja en la página');
    assert.ok(
      Buffer.byteLength(tres) < 1.6 * 1048576,
      `3d.html pesa ${(Buffer.byteLength(tres) / 1048576).toFixed(2)} MB`,
    );
    assert.equal(datosDe(tres).persona.nombre, 'Ana Ruiz');
    assert.match(tres, /id="saltar"><strong>Red de Ana Ruiz<\/strong>/, 'dice de quién es mientras entra');
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('agentes y herramientas entran a la red; el segundo plano solo sale en 3D', () => {
  const raiz = kitDePrueba();
  try {
    fs.mkdirSync(path.join(raiz, '.claude', 'agents'), { recursive: true });
    fs.mkdirSync(path.join(raiz, '.claude', 'skills', 'equipo'), { recursive: true });
    fs.writeFileSync(
      path.join(raiz, '.claude', 'skills', 'equipo', 'SKILL.md'),
      '---\nname: equipo\ndescription: Reparte.\n---\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(raiz, '.claude', 'agents', 'revisor.md'),
      '---\nname: revisor\ndescription: Revisa. Lo lanza el orquestador.\nmodel: haiku\n---\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(raiz, '.claude', 'agents', 'mi-pastelera.md'),
      '---\nname: mi-pastelera\ndescription: Calcula cantidades de harina para cada pedido. Usar siempre.\n---\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas', 'conexiones.md'),
      '# Conexiones\n## Herramientas y servicios\n\n| Herramienta | Para qué la usas | Qué puede leer el agente |\n|---|---|---|\n| (ejemplo) Drive | x | y |\n| WhatsApp | hablar con clientes | nada |\n\n## Carpetas fuera del kit\n\n| Carpeta | Ruta |\n|---|---|\n| Fotos | C:/fotos |\n',
      'utf8',
    );
    const c = aContrato(leerRed(raiz));
    const agentes = c.nodos.filter((n) => n.tipo === 'agente');
    assert.deepEqual(
      agentes.map((n) => n.nombre),
      ['Mi pastelera', 'Revisor'],
    );
    assert.equal(agentes[0].frase, 'Calcula cantidades de harina para cada pedido.');
    const equipo = c.nodos.find((n) => n.nombre === '/equipo');
    assert.ok(
      agentes.every((a) => c.enlaces.some((e) => e.de === equipo.id && e.a === a.id)),
      'cada agente cuelga de /equipo',
    );
    assert.deepEqual(
      c.nodos.filter((n) => n.tipo === 'herramienta').map((n) => [n.nombre, n.frase, n.nivel]),
      [['WhatsApp', 'Hablar con clientes.', 2]],
      'sin el ejemplo ni las carpetas',
    );
    assert.equal(correr(raiz).status, 0);
    const nombres = (f) =>
      datosDe(fs.readFileSync(path.join(raiz, '.atajo', 'red', f), 'utf8')).nodos.map((n) => n.nombre);
    assert.ok(nombres('3d.html').includes('WhatsApp') && nombres('3d.html').includes('Revisor'));
    assert.ok(!nombres('index.html').includes('WhatsApp') && nombres('index.html').includes('Local nuevo'));
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('las skills propias van primero y ninguna se pierde; desde la 25 pasan al segundo plano', () => {
  const m = {
    persona: { nombre: 'Ana', titulo: 'Red', frase: '' },
    prioridades: [],
    proyectos: [],
    decisiones: [],
    bitacora: { frentes: [], cola: [] },
  };
  m.skills = [
    ...Array.from({ length: 26 }, (_, i) => ({ nombre: `del-kit-${i}`, descripcion: 'x' })),
    { nombre: 'mi-cotizar', descripcion: 'Cotiza.' },
  ];
  const skills = aContrato(m).nodos.filter((n) => n.tipo === 'skill');
  assert.equal(skills.length, 27);
  assert.equal(skills[0].nombre, '/mi-cotizar');
  assert.deepEqual(
    skills.map((s) => s.nivel || 1),
    [...Array(24).fill(1), 2, 2, 2],
  );
});

test('cada skill y cada agente del kit tiene su frase corta, también con el inglés activo', () => {
  const mapa = JSON.parse(fs.readFileSync(path.join(KIT, 'idiomas', 'en', 'mapa.json'), 'utf8')).skills;
  const red = leerRed(KIT);
  const delKit = Object.keys(mapa);
  assert.ok(delKit.length >= 24);
  for (const es of delKit) {
    const frase = fraseSkill({ nombre: es, descripcion: '' });
    assert.ok(frase, `falta la frase de /${es} en FRASES_SKILLS (scripts/lib/red-pagina.mjs)`);
    assert.ok(frase.split(/\s+/).length <= 9, `frase larga en /${es}: ${frase}`);
  }
  for (const a of red.agentes.filter((x) => !x.nombre.startsWith('mi-')))
    assert.ok(
      aContrato(red).nodos.find((n) => n.tipo === 'agente' && n.nombre.toLowerCase() === a.nombre)?.frase,
      `sin frase: ${a.nombre}`,
    );
  const raiz = kitDePrueba();
  try {
    fs.mkdirSync(path.join(raiz, 'idiomas', 'en'), { recursive: true });
    fs.writeFileSync(path.join(raiz, 'idiomas', 'en', 'mapa.json'), JSON.stringify({ skills: mapa }), 'utf8');
    fs.renameSync(path.join(raiz, '.claude', 'skills', 'retomar'), path.join(raiz, '.claude', 'skills', 'pickup'));
    assert.deepEqual(
      leerSkills(raiz).map((s) => [s.nombre, fraseSkill(s)]),
      [['pickup', 'En qué ibas y el siguiente paso.']],
    );
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('en inglés no queda nada en español: cada texto de la red tiene su par', () => {
  const de = path.resolve(RAIZ_SCRIPTS, '..', 'plantillas', 'red');
  const EN = JSON.parse(fs.readFileSync(path.join(de, 'textos-en.json'), 'utf8'));
  const faltan = [];
  for (const f of [
    'plantilla/red.html',
    'plantilla/red3d.html',
    ...fs
      .readdirSync(path.join(de, '3d'))
      .filter((x) => x.endsWith('.js'))
      .map((x) => `3d/${x}`),
  ]) {
    const t = fs.readFileSync(path.join(de, f), 'utf8');
    const dichos = [...t.matchAll(/(?<![\w$.])T\((['"`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2]);
    if (f.endsWith('.html')) {
      const cuerpo = t.slice(t.indexOf('<body')).replace(/<(script|style)[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, '');
      dichos.push(
        ...cuerpo
          .replace(/<[^>]+>/g, '\n')
          .split('\n')
          .map((x) => x.trim())
          .filter((x) => /\p{L}{2,}/u.test(x)),
        ...[...cuerpo.matchAll(/(?:aria-label|placeholder)="([^"]*)"/g)].map((m) => m[1]),
      );
    }
    dichos.push(
      ...[...t.matchAll(/(T\()?TIPOS\[[^\]]+\]\.(?:uno|varios)/g)]
        .filter((m) => !m[1])
        .map((m) => `${m[0]} va sin T()`),
    );
    faltan.push(
      ...dichos.filter((x) => !(x in EN) && !['Esc', '· Atajo', '__DE_QUIEN__'].includes(x)).map((x) => `${f}: ${x}`),
    );
  }
  assert.deepEqual(faltan, []);
});

/* ---------- La red es de la persona ---------- */

/** El kit de prueba, con gente: una carpeta de cliente, una tabla de fiados, un documento terminado y datos anotados. */
function kitConGente() {
  const raiz = kitDePrueba();
  const escribir = (rel, contenido) => {
    fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
    fs.writeFileSync(path.join(raiz, rel), contenido, 'utf8');
  };
  escribir(
    'mis-cosas/clientes/notaria-tercera/cuenta-de-cobro.md',
    '# Cuenta de cobro\n\nPara: Notaría Tercera\n\nValor: $ 480.000. Celular 310 555 1234.\n',
  );
  escribir(
    'entregas/2027-01-05-notaria-tercera-cuenta-de-cobro-v1.txt',
    'Cuenta de cobro para la Notaría Tercera por $ 480.000',
  );
  escribir(
    '.atajo/entregas.json',
    JSON.stringify({
      uno: {
        base: '2027-01-05-notaria-tercera-cuenta-de-cobro-v1',
        v: 1,
        titulo: 'CUENTA DE COBRO',
        de: 'mis-cosas/clientes/notaria-tercera/cuenta-de-cobro.md',
      },
    }),
  );
  escribir(
    'bandeja/Fiados y cobros.csv',
    'Cliente,Fecha,Debe\nNotaría Tercera,2027-01-04,480000\nElevaciones Torrubia,2027-01-04,120000\nBanco,2027-01-05,9000\n',
  );
  escribir(
    'mis-cosas/bitacora/pendientes.md',
    '# Pendientes\n## Cola\n\n1. Cobrar $ 480.000 a la Notaría Tercera: al 310 555 1234\n2. Firmar con Torrubia antes del viernes 8\n3. Comprar harina\n',
  );
  escribir(
    'mis-cosas/conocimiento/datos.md',
    '# Datos\n\n- (2027-01-04) Notaría Tercera: solo WhatsApp, después de las 5\n- (2027-01-04) Mi mamá está enferma desde Navidad\n- (2027-01-04) Cuota del congelador: vence el viernes 8 de enero\n',
  );
  return raiz;
}

test('su gente queda al centro de lo suyo: los documentos, los pendientes, las tablas y los datos que la nombran', () => {
  const raiz = kitConGente();
  try {
    const c = aContrato(leerRed(raiz)),
      de = (nombre) => c.nodos.find((n) => n.nombre === nombre);
    const notaria = de('Notaría Tercera'),
      torrubia = de('Elevaciones Torrubia');
    assert.equal(notaria?.tipo, 'cliente', c.nodos.map((n) => n.nombre).join(' | '));
    assert.equal(notaria.frase, 'Sale en 1 documento, 1 archivo tuyo y 1 pendiente.');
    assert.equal(torrubia?.tipo, 'cliente');
    assert.ok(!de('Banco'), 'un banco cualquiera no es gente suya');
    const unido = (a, b) =>
      assert.ok(
        c.enlaces.some((e) => e.de === de(a)?.id && e.a === b.id),
        `${a} → ${b.nombre}: ${JSON.stringify(c.nodos.filter((n) => n.tipo !== 'skill').map((n) => [n.id, n.nombre]))}`,
      );
    unido('Cuenta de cobro', notaria);
    unido('Fiados y cobros', notaria);
    unido('Solo WhatsApp', notaria);
    unido('Fiados y cobros', torrubia);
    unido('Firmar con Torrubia antes del viernes 8', torrubia); // por el apellido de la empresa, que nadie más lleva
    assert.equal(de('Cuenta de cobro').frase, 'Terminado el 5 de enero, para Notaría Tercera.');
    assert.ok(
      c.enlaces.some((e) => e.de === 'yo' && e.a === notaria.id),
      'cada contacto cuelga de la persona',
    );
    assert.ok(de('Cuota del congelador'));
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('ni la cédula ni la cuenta salen en la red, y no queda la etiqueta sola', () => {
  assert.deepEqual(
    [
      'La dueña es Laura Méndez, C.C. 1.000.000.000',
      'Mi cuenta para consignar: ahorros 123-456789-00 del Banco Ejemplo, a nombre de Camila Rojas, C.C. 1.234.567.890',
      'Ferretería El Tornillo, NIT 900.123.456-7, paga a 30 días',
      'Renovar la cédula antes de viajar',
    ].map(sinDatos),
    [
      'La dueña es Laura Méndez',
      'Mi cuenta para consignar: ahorros del Banco Ejemplo, a nombre de Camila Rojas',
      'Ferretería El Tornillo, paga a 30 días',
      'Renovar la cédula antes de viajar',
    ],
  );
});

test('cuenta las suyas como la página, y dice qué se sumó desde la última vez', () => {
  const raiz = kitDePrueba();
  try {
    const red = (...a) =>
      spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'red.mjs'), '--raiz', raiz, '--sin-abrir', ...a], {
        encoding: 'utf8',
      }).stdout;
    const cuantas = (dice) => Number(/: (\d+) neuronas/.exec(dice)[1]);
    const primera = red();
    assert.match(primera, /(?:Alrededor|Detrás de un botón), otras \d+ de cómo trabaja Atajo\./);
    assert.doesNotMatch(primera, /skill \d|agente \d|Lo nuevo/, 'la primera vez no hay con qué comparar');
    const nodos = JSON.parse(fs.readFileSync(path.join(raiz, '.atajo', 'red', 'red.json'), 'utf8')).nodos;
    assert.equal(cuantas(primera), nodos.filter((n) => !['skill', 'agente', 'herramienta'].includes(n.tipo)).length);
    assert.doesNotMatch(red(), /Lo nuevo/, 'si no cambió nada, no se inventa');
    fs.mkdirSync(path.join(raiz, 'mis-cosas', 'clientes', 'Hotel Mirador'), { recursive: true });
    const despues = red();
    assert.match(despues, /Lo nuevo desde la última vez: Hotel Mirador/);
    assert.equal(cuantas(despues), cuantas(primera) + 1);
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('la red se puede proyectar: ni plata, ni celulares, ni la salud de nadie', () => {
  const raiz = kitConGente();
  try {
    assert.equal(correr(raiz).status, 0);
    for (const f of ['red.json', 'index.html', '3d.html']) {
      const t = fs.readFileSync(path.join(raiz, '.atajo', 'red', f), 'utf8'),
        suyo = f === 'red.json' ? t : JSON.stringify(datosDe(t));
      assert.doesNotMatch(suyo, /480|310 ?555|enferma/, f);
    }
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
  assert.equal(
    sinDatos('Aceptan 6.420,00 € y proponen 30 % a la firma (1.926,00 €) y el resto al terminar'),
    'Aceptan y proponen 30 % a la firma y el resto al terminar',
  );
  assert.equal(sinDatos('Preparar 45 almuerzos para el viernes 8'), 'Preparar 45 almuerzos para el viernes 8');
});

test('cuando la red ya es de la persona, lo de Atajo espera detrás de un botón; si apenas empieza, sale a la vista', () => {
  const llena = kitConGente(),
    nueva = kitDePrueba({ lleno: false });
  try {
    const datos = (raiz, f) => datosDe(fs.readFileSync(path.join(raiz, '.atajo', 'red', f), 'utf8')),
      tipos = (d) => new Set(d.nodos.map((n) => n.tipo));
    for (const raiz of [llena, nueva]) assert.equal(correr(raiz).status, 0);
    assert.equal(datos(llena, '3d.html').motor, false);
    assert.ok(
      tipos(datos(llena, '3d.html')).has('skill') && !tipos(datos(llena, 'index.html')).has('skill'),
      'la plana no trae lo guardado',
    );
    assert.equal(datos(nueva, '3d.html').motor, true);
    assert.ok(tipos(datos(nueva, 'index.html')).has('skill'));
    // y el JSON manda
    const json = path.join(llena, '.atajo', 'red', 'red.json');
    fs.writeFileSync(json, JSON.stringify({ ...JSON.parse(fs.readFileSync(json, 'utf8')), motor: true }), 'utf8');
    assert.equal(spawnSync(process.execPath, [path.join(PIEZA, 'construir.mjs'), json, path.dirname(json)]).status, 0);
    assert.ok(tipos(datos(llena, 'index.html')).has('skill'));
  } finally {
    for (const raiz of [llena, nueva]) fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('un trabajo abierto que se llama como un contacto es el mismo: sale una sola vez, con su último paso', () => {
  const raiz = kitConGente();
  try {
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas', 'bitacora', 'ahora.md'),
      '# Ahora\n## Frentes abiertos\n\n- **Notaría Tercera (P1)**: último paso: aceptó 45 almuerzos. Siguiente: mandar la cuenta.\n',
      'utf8',
    );
    const c = aContrato(leerRed(raiz)),
      suyos = c.nodos.filter((n) => n.nombre === 'Notaría Tercera');
    assert.equal(suyos.length, 1);
    assert.equal(suyos[0].tipo, 'cliente');
    assert.match(suyos[0].frase, /^Último paso: aceptó 45 almuerzos\. Siguiente: mandar la cuenta\. Sale en /);
    assert.ok(
      c.enlaces.some((e) => e.de === suyos[0].id && e.a === 'p1'),
      'y sigue colgando de su meta',
    );
    assert.ok(c.enlaces.every((e) => c.nodos.some((n) => n.id === e.de) && c.nodos.some((n) => n.id === e.a)));
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('de qué se trata una frase, y de quién habla', () => {
  assert.equal(titular('Cuota del congelador: vence el viernes 8 de enero'), 'Cuota del congelador');
  assert.equal(
    titular('En todo lo que se escriba en su nombre: importes siempre con dos decimales y el símbolo detrás'),
    'Importes siempre con dos decimales',
  );
  assert.equal(
    titular('A mis clientes les escribo sin emojis (caritas ni nada parecido) y firmo: Marleny'),
    'A mis clientes les escribo sin emojis',
  );
  const gente = ['Arq. Daniela Montes', 'Lorena Padilla', 'Lorenzo Padilla', 'Taller Los Mejía'];
  assert.deepEqual(deQuienHabla('Cobrar C-118 a Daniela', gente), ['Arq. Daniela Montes']);
  assert.deepEqual(deQuienHabla('Llamar a Padilla', gente), [], 'hay dos: no adivina');
  assert.deepEqual(
    deQuienHabla('Llevar la moto al Taller de la esquina', gente),
    [],
    'un taller cualquiera no es el de los Mejía',
  );
});

test('su gente sale también de sus pendientes; ante la duda, nadie', () => {
  for (const [pendiente, quien] of [
    ['Pagarle la harina a don Gustavo, el martes 29', ['don Gustavo']],
    ['Cobrarle la mitad a doña Lucía', ['doña Lucía']],
    ['Aclarar con Raúl Aceves la comisión de diciembre: él dice 3,900', ['Raúl Aceves']],
    ['Mandar a Inmobiliaria Otún la cotización corregida (45 almuerzos)', ['Inmobiliaria Otún']],
    ['Hablar con el profesor Andrés Mejía del grado', ['profesor Andrés Mejía']],
    ['Ask Gail to add the short cases to the Jan 7 truck', ['Gail']],
    ['Write to Mrs. Patel about the porch', ['Mrs. Patel']],
    ['Llamar al técnico de la nevera', []],
    ['Enviar a Medellín el pedido', []],
    ['Pagar el arriendo a Enero', []],
    ['Confirmar con Excel los totales', []],
    ['Llevar a Luna al veterinario', []],
    ['Pick up hall key from parish office by Friday Jan 8, 3 pm', []],
    ['Comprar el regalo de grado de la sobrina', []],
  ])
    assert.deepEqual(deUnPendiente(pendiente), quien, pendiente);
});

test('modelos propios en .atajo/red/modelos: entran si son GLB; si no, avisa y la red sale igual', () => {
  const raiz = kitDePrueba();
  try {
    fs.mkdirSync(path.join(raiz, '.atajo', 'red', 'modelos', 'neuronas'), { recursive: true });
    fs.writeFileSync(path.join(raiz, '.atajo', 'red', 'modelos', 'cerebro.glb'), 'glTF de prueba');
    fs.writeFileSync(path.join(raiz, '.atajo', 'red', 'modelos', 'neuronas', 'una.glb'), 'esto es texto');
    const r = correr(raiz);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /con 1 modelos? propios?/);
    assert.match(r.stdout, /una\.glb no es un GLB/);
    const html = fs.readFileSync(path.join(raiz, '.atajo', 'red', '3d.html'), 'utf8');
    assert.ok(html.includes(Buffer.from('glTF de prueba').toString('base64')));
    assert.doesNotMatch(
      html,
      new RegExp(raiz.split(path.sep).pop()),
      'la ruta de este computador no queda en la página',
    );
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('--ejemplo arma la red de una persona ficticia sin tocar la propia', () => {
  const raiz = kitDePrueba();
  try {
    const r = correr(raiz, '--ejemplo');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Camila Rojas/);
    assert.ok(fs.existsSync(path.join(raiz, '.atajo', 'red', 'ejemplo', '3d.html')));
    assert.ok(!fs.existsSync(path.join(raiz, '.atajo', 'red', 'red.json')));
    fs.mkdirSync(path.join(raiz, '.claude', 'skills', 'kickoff'), { recursive: true });
    fs.writeFileSync(
      path.join(raiz, '.claude', 'skills', 'kickoff', 'SKILL.md'),
      '---\nname: kickoff\ndescription: x\n---\n',
      'utf8',
    );
    assert.match(correr(raiz, '--ejemplo').stdout, /Emily Hart/, 'con el inglés activo, la persona también es otra');
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('sin la pieza 3D queda la plana, y no sobrevive una 3D con datos viejos', () => {
  const raiz = kitDePrueba();
  try {
    assert.equal(correr(raiz).status, 0);
    const r = spawnSync(
      process.execPath,
      [
        path.join(PIEZA, 'construir.mjs'),
        path.join(raiz, '.atajo', 'red', 'red.json'),
        path.join(raiz, '.atajo', 'red'),
        '--sin-3d',
      ],
      { encoding: 'utf8' },
    );
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!fs.existsSync(path.join(raiz, '.atajo', 'red', '3d.html')));
    const plana = fs.readFileSync(path.join(raiz, '.atajo', 'red', 'index.html'), 'utf8');
    assert.match(plana, /window\.TRESD = "";/);
    assert.match(
      plana,
      /window\.TEXTOS = \{"Prioridad":"Meta","Prioridades":"Metas"\};/,
      'a la persona se le dice meta, como en el tablero',
    );
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

test('el motor empaquetado corresponde a su código fuente', () => {
  const fuente = createHash('sha256')
    .update(
      ['entrada.js', 'equipo.js', 'red3d.js']
        .map((f) => fs.readFileSync(path.join(PIEZA, '3d', f), 'utf8').replace(/\r\n/g, '\n'))
        .join('\n'),
    )
    .digest('hex')
    .slice(0, 16);
  const paquete = fs.readFileSync(path.join(PIEZA, 'plantilla', 'red3d.min.js'), 'utf8');
  assert.ok(
    paquete.slice(0, 2000).includes(`fuente:${fuente}`),
    'cambió plantillas/red/3d/: corre "node empaquetar.mjs" en esa carpeta',
  );
});

test('el cerebro del kit se lee entero y sus triángulos apuntan a vértices que existen', () => {
  const b = gunzipSync(fs.readFileSync(path.join(PIEZA, 'plantilla', 'cerebro.bin')));
  assert.equal(b.toString('latin1', 0, 4), 'ATJ1');
  const nV = b.readUInt32LE(4),
    nT = b.readUInt32LE(8),
    escala = b.readFloatLE(12);
  assert.equal(b.length, 16 + (nV + nT) * 9);
  const plano = (n, donde) =>
    Array.from({ length: n }, (_, i) => {
      const x = b[donde + i] | (b[donde + i + n] << 8) | (b[donde + i + 2 * n] << 16);
      return (x >>> 1) ^ -(x & 1);
    });
  for (let e = 0; e < 3; e++) {
    let a = 0,
      min = 9,
      max = -9;
    for (const d of plano(nV, 16 + e * nV * 3)) {
      a += d;
      min = Math.min(min, a * escala);
      max = Math.max(max, a * escala);
    }
    assert.ok(min > -0.7 && max < 0.7 && max - min > 0.5, `eje ${e}: de ${min.toFixed(2)} a ${max.toFixed(2)}`);
  }
  const desde = 16 + nV * 9,
    uno = [];
  let a = 0;
  for (const d of plano(nT, desde)) {
    a += d;
    uno.push(a);
  }
  for (let e = 1; e < 3; e++)
    plano(nT, desde + e * nT * 3).forEach((d, i) => {
      const v = uno[i] + d;
      if (v < 0 || v >= nV) assert.fail(`triángulo ${i} apunta al vértice ${v} de ${nV}`);
    });
  assert.ok(uno.every((v) => v >= 0 && v < nV));
});
