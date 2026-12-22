// Pruebas de scripts/red.mjs. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { carpetaTemporal, RAIZ_SCRIPTS } from './ayuda.mjs';
import { leerRed, leerPrioridades, leerDecisiones, leerProyectos, leerSkills } from '../red.mjs';
import { aContrato, fraseSkill, recortar, rolCorto } from '../lib/red-pagina.mjs';

function kitDePrueba({ lleno = true } = {}) {
  const raiz = carpetaTemporal(true);
  const escribir = (rel, contenido) => {
    fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
    fs.writeFileSync(path.join(raiz, rel), contenido, 'utf8');
  };
  escribir('kit.json', JSON.stringify({ nombre: 'Atajo', version: '0.3.0' }));
  escribir('.claude/skills/retomar/SKILL.md', '---\nname: retomar\ndescription: Usa esta skill cuando la persona vuelva. Dice en qué iba.\n---\n');
  if (!lleno) {
    escribir('perfil/quien-soy.md', '<!-- plantilla: sin llenar -->\n# Quién soy\n- Nombre completo:\n');
    escribir('perfil/prioridades.md', '<!-- plantilla: sin llenar -->\n## Prioridad 1\n- Qué:\n');
    return raiz;
  }
  escribir('perfil/quien-soy.md', '# Quién soy\n- Nombre completo: Ana Ruiz (ficticia)\n- En una frase: vendo pan de masa madre.\n');
  escribir('perfil/prioridades.md', '# Prioridades\n## Prioridad 1: abrir el segundo local\n- Qué: local en Chapinero.\n- Fecha límite: 2027-02-01.\n- Señal de éxito (medible): local abierto.\n\n## Prioridad 2\n- Qué: vender por WhatsApp.\n- Fecha límite: 2027-01-15\n');
  escribir('proyectos/indice.md', '| Proyecto | Cuándo usarlo | Ruta |\n|---|---|---|\n| (ejemplo) Tienda | x | y |\n| Web de la panadería | ventas | https://pan.example |\n');
  escribir('decisiones/registro.md', '# Registro\n```\n## AAAA-MM-DD · Título corto\n```\n## 2026-10-06 · Instalar Atajo\n- x\n## 2026-11-01 · Subir precios\n- y\n');
  escribir('bitacora/ahora.md', '# Ahora\n## Frentes abiertos\n\n- **Local nuevo (P1)**: último paso: visita. Siguiente: contrato.\n');
  escribir('bitacora/pendientes.md', '# Pendientes\n## Cola\n\n1. Firmar el contrato · P1 · lunes (2026-11-10)\n2. Fotos del pan (2026-11-11)\n\n## Parqueadero\n\n- (ideas sin prioridad hoy)\n- Abrir un canal de recetas (2026-11-12).\n');
  return raiz;
}

test('lee persona, prioridades, proyectos, decisiones, frentes, Cola y skills', () => {
  const raiz = kitDePrueba();
  try {
    const red = leerRed(raiz, new Date('2026-11-17T12:00:00Z'));
    assert.deepEqual(red.persona, { nombre: 'Ana Ruiz', titulo: 'Red de Ana Ruiz', frase: 'vendo pan de masa madre' });
    assert.deepEqual(red.prioridades.map((p) => [p.id, p.titulo, p.fecha]), [['P1', 'abrir el segundo local', '2027-02-01'], ['P2', 'vender por WhatsApp', '2027-01-15']]);
    assert.equal(red.prioridades[0].senal, 'local abierto');
    assert.deepEqual(red.proyectos, [{ nombre: 'Web de la panadería', para: 'ventas', donde: 'https://pan.example' }]);
    assert.deepEqual(red.decisiones, [{ fecha: '2026-11-01', titulo: 'Subir precios' }], 'sin la del bloque de código ni "Instalar Atajo"');
    assert.deepEqual(red.bitacora.frentes[0], { nombre: 'Local nuevo', prioridad: 'P1', detalle: 'último paso: visita. Siguiente: contrato.' });
    assert.equal(red.bitacora.cola[0].texto, 'Firmar el contrato · P1 · lunes');
    assert.deepEqual(red.bitacora.parqueadero, ['Abrir un canal de recetas']);
    assert.deepEqual(red.skills, [{ nombre: 'retomar', descripcion: 'la persona vuelva.' }]);
    assert.deepEqual(red.aprendizajes, []);
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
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
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});

test('el contrato tiene tipos válidos, la persona al centro y cada frente cuelga de su prioridad', () => {
  const raiz = kitDePrueba();
  try {
    const c = aContrato(leerRed(raiz));
    const tipos = ['persona', 'prioridad', 'proyecto', 'skill', 'agente', 'decision', 'aprendizaje', 'herramienta'];
    assert.ok(c.nodos.every((n) => tipos.includes(n.tipo)));
    assert.equal(new Set(c.nodos.map((n) => n.id)).size, c.nodos.length, 'ids únicos');
    assert.deepEqual(c.persona, { nombre: 'Ana Ruiz', rol: 'vendo pan de masa madre' });
    const frente = c.nodos.find((n) => n.nombre === 'Local nuevo');
    assert.ok(c.enlaces.some((e) => e.de === frente.id && e.a === 'p1'));
    const web = c.nodos.find((n) => n.nombre === 'Web de la panadería');
    assert.equal(web.url, 'https://pan.example');
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});

test('rol sin cortes a mitad de idea, Cola como neuronas (máximo 5) y una línea por skill', () => {
  assert.equal(rolCorto('hago tortas por encargo en Medellín para cumpleaños y bodas'), 'hago tortas por encargo en Medellín');
  assert.equal(rolCorto('hago tortas por encargo en el barrio de mi casa'), 'hago tortas por encargo', 'no termina en "en el"');
  assert.equal(rolCorto('estudio el último semestre de administración y vendo tortas'), 'estudio el último semestre de administración');
  assert.equal(rolCorto(''), 'Hecho con Atajo');
  assert.equal(recortar('Entregar el capítulo 2 de la tesis', 5), 'Entregar el capítulo 2');
  assert.doesNotMatch(rolCorto('soy diseñadora de marca para pymes de la ciudad de Bogotá'), /…/);
  const raiz = kitDePrueba();
  try {
    const cola = Array.from({ length: 7 }, (_, i) => `${i + 1}. Tarea número ${i + 1} con detalle · P1 · lunes (2026-11-18)`).join('\n');
    fs.writeFileSync(path.join(raiz, 'bitacora', 'pendientes.md'), `# Pendientes\n## Cola\n\n${cola}\n`, 'utf8');
    fs.mkdirSync(path.join(raiz, '.claude', 'skills', 'mi-cotizar'), { recursive: true });
    fs.writeFileSync(path.join(raiz, '.claude', 'skills', 'mi-cotizar', 'SKILL.md'), '---\nname: mi-cotizar\ndescription: Arma la cotización de tortas con precios, sabores, tamaños, domicilio y condiciones de pago. Usar cuando...\n---\n', 'utf8');
    const c = aContrato(leerRed(raiz));
    const tareas = c.nodos.filter((n) => n.id.startsWith('t'));
    assert.equal(tareas.length, 5, 'máximo 5 tareas de la Cola');
    assert.equal(tareas[0].nombre, 'Tarea número 1 con detalle');
    assert.equal(recortar('Elegir 5 empresas y mandar la hoja de vida', 6), 'Elegir 5 empresas');
    assert.equal(recortar('Comprar insumos para las 3 tortas del sábado', 5), 'Comprar insumos');
    assert.ok(c.enlaces.some((e) => e.de === tareas[0].id && e.a === 'p1'), 'la tarea cuelga de su prioridad');
    for (const s of c.nodos.filter((n) => n.tipo === 'skill')) {
      assert.ok(s.frase.split(/\s+/).length <= 9, `frase larga en ${s.nombre}: ${s.frase}`);
      assert.doesNotMatch(s.frase, /…/);
    }
    assert.equal(c.nodos.find((n) => n.nombre === '/retomar').frase, 'En qué ibas y el siguiente paso.');
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});

test('la pieza del kit trae el cierre, la ayuda de teclas, el modo proyector y el aviso de demo local, y avisa de rutas que no existen', () => {
  const raiz = kitDePrueba();
  try {
    fs.writeFileSync(path.join(raiz, 'proyectos', 'indice.md'), '| Proyecto | Cuándo usarlo | Ruta |\n|---|---|---|\n| Recetario | recetas | C:\\no-existe\\recetario |\n', 'utf8');
    const r = spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'red.mjs'), '--raiz', raiz, '--sin-abrir'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /no existe en este computador/, 'avisa de la ruta local que no está');
    const html = fs.readFileSync(path.join(raiz, 'red', 'index.html'), 'utf8');
    for (const id of ['cierre', 'teclas', 'nota', 't-estado']) assert.match(html, new RegExp(`id="${id}"`), `falta #${id}`);
    assert.match(html, /html\.proyector/, 'modo proyector');
    assert.match(html, /suma una neurona/, 'la línea que explica cómo crece una red pequeña');
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});

test('el comando arma red/red.json y red/index.html con la pieza del kit, sin abrir el navegador', () => {
  const raiz = kitDePrueba();
  try {
    fs.writeFileSync(path.join(raiz, 'perfil', 'quien-soy.md'), '# Quién soy\n- Nombre completo: Ana <script>\n- En una frase: vendo pan.\n', 'utf8');
    const r = spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'red.mjs'), '--raiz', raiz, '--sin-abrir'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /neuronas/);
    const html = fs.readFileSync(path.join(raiz, 'red', 'index.html'), 'utf8');
    assert.doesNotMatch(html, /\/\*__RED__\*\//, 'los datos quedaron inyectados');
    assert.doesNotMatch(html, /Ana <script>/, 'el nombre va escapado');
    assert.doesNotMatch(html, /(src|href)=["']https?:/i, 'sin recursos de internet');
    assert.equal(JSON.parse(fs.readFileSync(path.join(raiz, 'red', 'red.json'), 'utf8')).persona.nombre, 'Ana <script>');
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});

/* ---------- La red en 3D ---------- */
const KIT = path.join(RAIZ_SCRIPTS, '..');
const PIEZA = path.join(KIT, 'plantillas', 'red');
const correr = (raiz, ...mas) => spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'red.mjs'), '--raiz', raiz, '--sin-abrir', ...mas], { encoding: 'utf8' });
const datosDe = (html) => JSON.parse(/window\.RED = ([\s\S]*?);<\/script>/.exec(html)[1]);

test('el mismo comando arma la red en 3D y la plana, enlazadas entre sí, sin internet y con peso razonable', () => {
  const raiz = kitDePrueba();
  try {
    const r = correr(raiz);
    assert.equal(r.status, 0, r.stderr);
    const tres = fs.readFileSync(path.join(raiz, 'red', '3d.html'), 'utf8');
    const plana = fs.readFileSync(path.join(raiz, 'red', 'index.html'), 'utf8');
    for (const [nombre, html] of [['3d.html', tres], ['index.html', plana]]) {
      assert.doesNotMatch(html, /\/\*__[A-Z0-9]+__\*\/|<!--__[A-Z]+__-->|__TITULO__|__FAVICON__/, `${nombre}: quedó un hueco de la plantilla sin llenar`);
      assert.doesNotMatch(html, /(src|href)=["']https?:/i, `${nombre}: sin recursos de internet`);
    }
    assert.match(tres, /window\.PLANA = "index\.html"/, 'la 3D sabe a dónde pasar si el equipo no puede');
    assert.match(plana, /window\.TRESD = "3d\.html"/, 'la plana sabe volver a la 3D');
    assert.match(tres, /three\.js[\s\S]{0,200}MIT/i, 'la licencia de three.js viaja en la página');
    assert.ok(Buffer.byteLength(tres) < 1.6 * 1048576, `3d.html pesa ${(Buffer.byteLength(tres) / 1048576).toFixed(2)} MB`);
    assert.equal(datosDe(tres).persona.nombre, 'Ana Ruiz');
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});

test('agentes y herramientas entran a la red; el segundo plano solo sale en 3D', () => {
  const raiz = kitDePrueba();
  try {
    fs.mkdirSync(path.join(raiz, '.claude', 'agents'), { recursive: true });
    fs.mkdirSync(path.join(raiz, '.claude', 'skills', 'equipo'), { recursive: true });
    fs.writeFileSync(path.join(raiz, '.claude', 'skills', 'equipo', 'SKILL.md'), '---\nname: equipo\ndescription: Reparte.\n---\n', 'utf8');
    fs.writeFileSync(path.join(raiz, '.claude', 'agents', 'revisor.md'), '---\nname: revisor\ndescription: Revisa. Lo lanza el orquestador.\nmodel: haiku\n---\n', 'utf8');
    fs.writeFileSync(path.join(raiz, '.claude', 'agents', 'mi-pastelera.md'), '---\nname: mi-pastelera\ndescription: Calcula cantidades de harina para cada pedido. Usar siempre.\n---\n', 'utf8');
    fs.writeFileSync(path.join(raiz, 'conexiones.md'), '# Conexiones\n## Herramientas y servicios\n\n| Herramienta | Para qué la usas | Qué puede leer el agente |\n|---|---|---|\n| (ejemplo) Drive | x | y |\n| WhatsApp | hablar con clientes | nada |\n\n## Carpetas fuera del kit\n\n| Carpeta | Ruta |\n|---|---|\n| Fotos | C:/fotos |\n', 'utf8');
    const c = aContrato(leerRed(raiz));
    const agentes = c.nodos.filter((n) => n.tipo === 'agente');
    assert.deepEqual(agentes.map((n) => n.nombre), ['Mi pastelera', 'Revisor']);
    assert.equal(agentes[0].frase, 'Calcula cantidades de harina para cada pedido.');
    const equipo = c.nodos.find((n) => n.nombre === '/equipo');
    assert.ok(agentes.every((a) => c.enlaces.some((e) => e.de === equipo.id && e.a === a.id)), 'cada agente cuelga de /equipo');
    assert.deepEqual(c.nodos.filter((n) => n.tipo === 'herramienta').map((n) => [n.nombre, n.frase, n.nivel]), [['WhatsApp', 'Hablar con clientes.', 2]], 'sin el ejemplo ni las carpetas');
    assert.equal(correr(raiz).status, 0);
    const nombres = (f) => datosDe(fs.readFileSync(path.join(raiz, 'red', f), 'utf8')).nodos.map((n) => n.nombre);
    assert.ok(nombres('3d.html').includes('WhatsApp'));
    assert.ok(!nombres('index.html').includes('WhatsApp') && nombres('index.html').includes('Revisor'));
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});

test('las skills propias van primero y ninguna se pierde; desde la 25 pasan al segundo plano', () => {
  const m = { persona: { nombre: 'Ana', titulo: 'Red', frase: '' }, prioridades: [], proyectos: [], decisiones: [], bitacora: { frentes: [], cola: [] } };
  m.skills = [...Array.from({ length: 26 }, (_, i) => ({ nombre: `del-kit-${i}`, descripcion: 'x' })), { nombre: 'mi-cotizar', descripcion: 'Cotiza.' }];
  const skills = aContrato(m).nodos.filter((n) => n.tipo === 'skill');
  assert.equal(skills.length, 27);
  assert.equal(skills[0].nombre, '/mi-cotizar');
  assert.deepEqual(skills.map((s) => s.nivel || 1), [...Array(24).fill(1), 2, 2, 2]);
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
  for (const a of red.agentes.filter((x) => !x.nombre.startsWith('mi-'))) assert.ok(aContrato(red).nodos.find((n) => n.tipo === 'agente' && n.nombre.toLowerCase() === a.nombre)?.frase, `sin frase: ${a.nombre}`);
  const raiz = kitDePrueba();
  try {
    fs.mkdirSync(path.join(raiz, 'idiomas', 'en'), { recursive: true });
    fs.writeFileSync(path.join(raiz, 'idiomas', 'en', 'mapa.json'), JSON.stringify({ skills: mapa }), 'utf8');
    fs.renameSync(path.join(raiz, '.claude', 'skills', 'retomar'), path.join(raiz, '.claude', 'skills', 'pickup'));
    assert.deepEqual(leerSkills(raiz).map((s) => [s.nombre, fraseSkill(s)]), [['pickup', 'En qué ibas y el siguiente paso.']]);
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});

test('modelos propios en red/modelos: entran si son GLB; si no, avisa y la red sale igual', () => {
  const raiz = kitDePrueba();
  try {
    fs.mkdirSync(path.join(raiz, 'red', 'modelos', 'neuronas'), { recursive: true });
    fs.writeFileSync(path.join(raiz, 'red', 'modelos', 'cerebro.glb'), 'glTF de prueba');
    fs.writeFileSync(path.join(raiz, 'red', 'modelos', 'neuronas', 'una.glb'), 'esto es texto');
    const r = correr(raiz);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /con 1 modelos? propios?/);
    assert.match(r.stdout, /una\.glb no es un GLB/);
    const html = fs.readFileSync(path.join(raiz, 'red', '3d.html'), 'utf8');
    assert.ok(html.includes(Buffer.from('glTF de prueba').toString('base64')));
    assert.doesNotMatch(html, new RegExp(raiz.split(path.sep).pop()), 'la ruta de este computador no queda en la página');
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});

test('--ejemplo arma la red de una persona ficticia sin tocar la propia', () => {
  const raiz = kitDePrueba();
  try {
    const r = correr(raiz, '--ejemplo');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Camila Rojas/);
    assert.ok(fs.existsSync(path.join(raiz, 'red', 'ejemplo', '3d.html')));
    assert.ok(!fs.existsSync(path.join(raiz, 'red', 'red.json')));
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});

test('sin la pieza 3D queda la plana, y no sobrevive una 3D con datos viejos', () => {
  const raiz = kitDePrueba();
  try {
    assert.equal(correr(raiz).status, 0);
    const r = spawnSync(process.execPath, [path.join(PIEZA, 'construir.mjs'), path.join(raiz, 'red', 'red.json'), path.join(raiz, 'red'), '--sin-3d'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!fs.existsSync(path.join(raiz, 'red', '3d.html')));
    assert.match(fs.readFileSync(path.join(raiz, 'red', 'index.html'), 'utf8'), /window\.TRESD = "";/);
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});

test('el motor empaquetado corresponde a su código fuente', () => {
  const fuente = createHash('sha256').update(['entrada.js', 'equipo.js', 'red3d.js'].map((f) => fs.readFileSync(path.join(PIEZA, '3d', f), 'utf8').replace(/\r\n/g, '\n')).join('\n')).digest('hex').slice(0, 16);
  const paquete = fs.readFileSync(path.join(PIEZA, 'plantilla', 'red3d.min.js'), 'utf8');
  assert.ok(paquete.slice(0, 2000).includes(`fuente:${fuente}`), 'cambió plantillas/red/3d/: corre "node empaquetar.mjs" en esa carpeta');
});

test('el cerebro del kit se lee entero y sus triángulos apuntan a vértices que existen', () => {
  const b = gunzipSync(fs.readFileSync(path.join(PIEZA, 'plantilla', 'cerebro.bin')));
  assert.equal(b.toString('latin1', 0, 4), 'ATJ1');
  const nV = b.readUInt32LE(4), nT = b.readUInt32LE(8), escala = b.readFloatLE(12);
  assert.equal(b.length, 16 + (nV + nT) * 9);
  const plano = (n, donde) => Array.from({ length: n }, (_, i) => { const x = b[donde + i] | b[donde + i + n] << 8 | b[donde + i + 2 * n] << 16; return (x >>> 1) ^ -(x & 1); });
  for (let e = 0; e < 3; e++) {
    let a = 0, min = 9, max = -9;
    for (const d of plano(nV, 16 + e * nV * 3)) { a += d; min = Math.min(min, a * escala); max = Math.max(max, a * escala); }
    assert.ok(min > -.7 && max < .7 && max - min > .5, `eje ${e}: de ${min.toFixed(2)} a ${max.toFixed(2)}`);
  }
  const desde = 16 + nV * 9, uno = []; let a = 0;
  for (const d of plano(nT, desde)) { a += d; uno.push(a); }
  for (let e = 1; e < 3; e++) plano(nT, desde + e * nT * 3).forEach((d, i) => { const v = uno[i] + d; if (v < 0 || v >= nV) assert.fail(`triángulo ${i} apunta al vértice ${v} de ${nV}`); });
  assert.ok(uno.every((v) => v >= 0 && v < nV));
});
