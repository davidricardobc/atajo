#!/usr/bin/env node
// Prueba en navegador de la red 3D del kit, con la persona ficticia de ../ejemplo. Solo para quien mantiene Atajo.
// Revisa la entrada, las teclas, la tarjeta, el buscador, el recorrido, una idea nueva y el paso a la versión plana
// cuando el equipo no puede con el 3D. Cero errores de JavaScript y cero pedidos a internet.
//
// Uso:  node probar.mjs [--navegador=msedge|chrome] [--sin-gpu]
//   --sin-gpu  salta la parte que pide tarjeta gráfica (para un servidor de integración)
// Necesita Playwright. Si está instalado en otra carpeta: PLAYWRIGHT_DESDE=/ruta/a/ese/package.json
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url)),
  args = process.argv.slice(2);
const canal = (args.find((a) => a.startsWith('--navegador=')) || '=msedge').split('=')[1];
let chromium;
try {
  ({ chromium } = createRequire(process.env.PLAYWRIGHT_DESDE || import.meta.url)('playwright'));
} catch {
  console.log('Falta Playwright: npm install --no-save playwright (o PLAYWRIGHT_DESDE=/ruta/package.json).');
  process.exit(2);
}

let fallas = 0;
const lineas = [];
const ok = (c, t, x = '') => {
  lineas.push((c ? '  ok     ' : '  FALLA  ') + t + (x !== '' ? '  [' + x + ']' : ''));
  if (!c) fallas++;
};
const tmp = mkdtempSync(join(tmpdir(), 'atajo-red3d-'));
const construir = (json, carpeta) => {
  const r = spawnSync(process.execPath, [join(aqui, '..', 'construir.mjs'), json, join(tmp, carpeta)], {
    encoding: 'utf8',
  });
  if (r.status) throw new Error(r.stderr);
  return pathToFileURL(join(tmp, carpeta, '3d.html')).href;
};
const jsonEjemplo = join(aqui, '..', 'ejemplo', 'ejemplo.json'),
  red = JSON.parse(readFileSync(jsonEjemplo, 'utf8'));
const url = construir(jsonEjemplo, 'ejemplo');

const CON_GPU = ['--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])],
  SIN_GPU = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  SIN_WEBGL = ['--disable-3d-apis'];
async function conNavegador(banderas, hacer) {
  const nav = await chromium.launch({ channel: canal, args: banderas });
  const nueva = async () => {
    const p = await nav.newPage({ viewport: { width: 1366, height: 768 } });
    p.errores = [];
    p.internet = [];
    p.on('pageerror', (e) => p.errores.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') p.errores.push(m.text());
    });
    p.on('request', (r) => {
      if (!/^(file|data|blob|about):/.test(r.url())) p.internet.push(r.url());
    });
    p.est = () => p.evaluate(() => window.__red.estado);
    p.lista = () => p.waitForFunction(() => window.__red && window.__red.lista, null, { timeout: 30000 });
    p.quieta = () => p.waitForFunction(() => window.__red.quieta(), null, { timeout: 15000 });
    p.nacida = () => p.waitForFunction(() => window.__red.estado.naciendo === 0, null, { timeout: 15000 });
    return p;
  };
  try {
    await hacer(nueva);
  } finally {
    await nav.close();
  }
}

const conGpu = () =>
  conNavegador(CON_GPU, async (nueva) => {
    const p = await nueva();
    await p.goto(url);
    await p.lista();
    let s = await p.est();
    ok(s.intro && s.cerebro === 'forjado', 'arranca afuera del cerebro forjado', s.cerebro);
    await p.waitForTimeout(500);
    await p.keyboard.press('x');
    await p.waitForFunction(() => !window.__red.estado.intro, null, { timeout: 4000 }).catch(() => {});
    ok(!(await p.est()).intro, 'cualquier tecla salta la entrada');
    await p.quieta();
    const { principales, ruta } = await p.evaluate(() => ({
      principales: window.__red.principales,
      ruta: window.__red.ruta,
    }));
    const mal = [];
    for (let i = 0; i < principales.length; i++) {
      await p.keyboard.press(String(i + 1));
      const n = red.nodos.find((x) => x.id === principales[i]);
      if ((await p.est()).sel !== n.id || (await p.textContent('#t-nombre')) !== n.nombre) mal.push(n.nombre);
    }
    ok(
      principales.length === 9 && principales.includes('c1') && !mal.length,
      'las teclas 1 a 9 abren los proyectos y los contactos de más peso',
      mal.join(', '),
    );
    await p.keyboard.press('0');
    await p.quieta();
    ok((await p.est()).sel === null, '0 vuelve a la vista general');
    await p.keyboard.press('/');
    await p.keyboard.type('panader');
    await p.keyboard.press('Enter');
    ok(['panaderia', 'c1'].includes((await p.est()).sel), '/ busca y Enter abre el primero');
    await p.keyboard.press('Escape');
    await p.quieta();
    await p.keyboard.press(' ');
    ok((await p.est()).sel === ruta[0], 'Espacio arranca el recorrido');
    await p.keyboard.press('ArrowRight');
    ok((await p.est()).sel === ruta[1], 'la flecha pasa a la siguiente parada');
    await p.keyboard.press('Escape');
    await p.quieta();
    await p.keyboard.press('?');
    ok((await p.est()).ayuda && (await p.isVisible('#a-plana')), '? abre la ayuda, con el paso a la versión plana');
    await p.keyboard.press('?');
    await p.keyboard.press('p');
    ok((await p.est()).proyector, 'P agranda la letra');
    await p.keyboard.press('p');
    // lo de Atajo espera detrás de su botón, brota y se vuelve a guardar
    const suyas = red.nodos.filter((n) => !['skill', 'agente', 'herramienta'].includes(n.tipo)).length + 1,
      brotada = () => p.waitForFunction(() => !window.__red.estado.brotando, null, { timeout: 15000 });
    s = await p.est();
    ok(
      !s.motor && s.neuronas === suyas && !(await p.isVisible('#filtros button[data-tipo="skill"]')),
      'al abrir se ve lo de la persona, no lo de Atajo',
      s.neuronas + ' neuronas',
    );
    await p.click('#filtros .motor');
    await brotada();
    s = await p.est();
    ok(
      s.motor && s.neuronas === red.nodos.length + 1,
      '«Cómo trabaja Atajo» muestra el resto',
      s.neuronas + ' neuronas',
    );
    await p.click('#filtros button[data-tipo="herramienta"]');
    ok((await p.est()).filtro === 'herramienta', 'las herramientas tienen su filtro');
    await p.keyboard.press('Escape');
    await p.click('#filtros .motor');
    await p.click('#filtros .motor');
    await brotada();
    ok((await p.est()).neuronas === red.nodos.length + 1, 'dos clics seguidos no la dañan');
    await p.click('#filtros .motor');
    await brotada();
    s = await p.est();
    ok(!s.motor && s.neuronas === suyas, 'y se guarda otra vez', s.neuronas + ' neuronas');
    await p.quieta();
    const antes = (await p.est()).neuronas;
    await p.keyboard.press('n');
    await p.keyboard.type('Cotización para otra panadería');
    await p.keyboard.press('Enter');
    await p.waitForTimeout(300);
    await p.nacida();
    s = await p.est();
    const id = 'idea-' + s.ideas,
      vec = await p.evaluate((x) => window.__red.vecinos(x), id);
    ok(
      s.neuronas === antes + 1 && vec.includes('panaderia'),
      'una idea nueva nace y se une a lo que se le parece',
      vec.join(', '),
    );
    await p.evaluate((x) => window.__red.seleccionar(x), id);
    await p.waitForTimeout(300);
    ok(!/David|Atajo/.test(await p.textContent('#tarjeta')), 'su tarjeta no trae nombres de nadie más');
    await p.keyboard.press('Delete');
    await p.waitForFunction((x) => !window.__red.existe(x), id, { timeout: 5000 }).catch(() => {});
    ok((await p.est()).neuronas === antes, 'Supr la quita');
    ok((await p.evaluate(() => window.__red.saltos)) === 0, 'ningún rótulo aparece de golpe');
    s = await p.est();
    ok(s.fps >= 24, 'se mueve fluida', s.fps + ' cuadros por segundo, calidad ' + s.calidad);
    await p.keyboard.press('?');
    await p.click('#a-plana');
    await p.waitForURL(/index\.html$/);
    await p.lista();
    await p.keyboard.press('?');
    ok(await p.isVisible('#a-3d'), 'de la 3D se pasa a la plana, y la plana trae el camino de vuelta');
    ok(
      !p.errores.length && !p.internet.length,
      'sin errores ni pedidos a internet',
      [...p.errores, ...p.internet].slice(0, 3).join(' | '),
    );

    // un Atajo recién instalado: la persona sola con sus skills
    const vacia = join(tmp, 'vacia.json');
    writeFileSync(
      vacia,
      JSON.stringify({
        titulo: 'Tu red',
        persona: { nombre: 'Tú', rol: 'Hecho con Atajo' },
        nodos: Array.from({ length: 24 }, (_, i) => ({ id: 's' + i, tipo: 'skill', nombre: '/skill-' + i })),
        enlaces: [],
      }),
    );
    const v = await nueva();
    await v.goto(construir(vacia, 'vacia') + '?sinentrada');
    await v.lista();
    ok(
      (await v.isVisible('#nota')) && !v.errores.length,
      'una red recién instalada abre y explica cómo crece',
      v.errores[0] || '',
    );
    // modelos propios dañados: la red sale igual, con lo que se dibuja por código
    mkdirSync(join(tmp, 'modelos', 'neuronas'), { recursive: true });
    for (const f of ['cerebro.glb', 'boton.glb', 'neuronas/a.glb'])
      writeFileSync(join(tmp, 'modelos', f), 'glTF, pero dañado');
    const m = await nueva();
    await m.goto(construir(vacia, 'danados') + '?sinentrada');
    await m.lista();
    ok(
      !m.errores.length && (await m.est()).cerebro === 'forjado' && (await m.est()).modelos === 0,
      'con modelos propios dañados usa los del kit',
    );
  });
const sinGpu = () =>
  conNavegador(SIN_GPU, async (nueva) => {
    const p = await nueva();
    await p.goto(url);
    await p.waitForURL(/index\.html\?.*desde3d=sin-gpu/, { timeout: 15000 }).catch(() => {});
    ok(/desde3d=sin-gpu/.test(p.url()), 'sin tarjeta gráfica pasa sola a la plana', p.url().split('/').pop());
    await p.lista();
    ok((await p.isVisible('#desde3d')) && /despacio/.test(await p.textContent('#d-porque')), 'y dice por qué');
    await p.click('#a-3d-aviso');
    await p.lista();
    ok(/3d\.html\?3d$/.test(p.url()), 'si la persona insiste, se queda en 3D', p.url().split('/').pop());
    ok(!p.errores.length, 'sin errores', p.errores[0] || '');
  });
const sinWebgl = () =>
  conNavegador(SIN_WEBGL, async (nueva) => {
    const p = await nueva();
    await p.goto(url);
    await p.waitForURL(/desde3d=sin-webgl/, { timeout: 15000 }).catch(() => {});
    ok(/index\.html\?.*desde3d=sin-webgl/.test(p.url()), 'sin WebGL pasa a la plana', p.url().split('/').pop());
    await p.goto(url + '?3d');
    await p.waitForSelector('#sin3d:not([hidden])', { timeout: 10000 }).catch(() => {});
    ok(await p.isVisible('#sin3d'), 'y forzando el 3D explica que no se puede');
  });

const partes = args.includes('--sin-gpu') ? [sinGpu, sinWebgl] : [conGpu, sinGpu, sinWebgl];
try {
  for (const parte of partes) {
    await parte().catch((e) => ok(false, 'la prueba se cayó', e.message.split('\n')[0]));
    console.log(lineas.splice(0).join('\n'));
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(fallas ? `\n${fallas} fallas en ${canal}` : `\nTodo bien en ${canal}`);
process.exit(fallas ? 1 : 0);
