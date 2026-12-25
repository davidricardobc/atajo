// Pruebas de scripts/lib/ensayo.mjs: lo que se sabe de una copia sin tocar nada. Lo que pasa al subir está en produccion-ensayo*.test.mjs.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { carpetaTemporal, correr, RAIZ_SCRIPTS } from './ayuda.mjs';
import { escribir } from './tienda.mjs';
import { comoEnsayar, enLaCopia, esProduccion, mismoSitio, tocaProduccion, ultimaDireccion } from '../lib/ensayo.mjs';

test('la misma dirección escrita de otra forma sigue siendo la misma', () => {
  for (const [a, b] of [
    ['https://tienda.com', 'https://TIENDA.com/carrito?x=1'],
    ['https://tienda.com', 'http://www.tienda.com:80/'],
    ['https://tienda.com', 'https://tienda.com.:443'],
    ['http://127.0.0.1:3000/', 'http://localhost:3000'],
    ['http://[::1]:3000', 'http://0.0.0.0:3000'],
    ['https://tienda.com', 'https://ana:x@tienda.com/'],
  ])
    assert.ok(mismoSitio(a, b), `${a} y ${b}`);
  for (const [a, b] of [
    ['https://tienda.com', 'https://copia.tienda.com'],
    ['http://localhost:3000', 'http://localhost:3001'],
    ['https://tienda.com', 'https://tienda.com:8443'],
    ['https://tienda.com', 'https://tienda.com@copia.dev'],
    ['no es', 'no es'],
    ['', ''],
  ])
    assert.ok(!mismoSitio(a, b), `${a} y ${b}`);
  assert.ok(
    esProduccion('https://api.tienda.com/x', {
      sana: [{ url: 'https://tienda.com' }, { url: 'https://api.tienda.com/salud' }],
    }),
    'vale por cualquiera de las que se firmaron',
  );
  assert.ok(
    esProduccion('https://v.tienda.com', {
      sana: [{ url: 'https://tienda.com' }],
      sale: 'https://v.tienda.com/version',
    }),
  );
});

test('la dirección de la copia es la última que imprimió el comando, limpia', () => {
  const casos = [
    ['Inspect: https://vercel.com/ana/tienda/9x\nhttps://tienda-9x.vercel.app\n', '', 'https://tienda-9x.vercel.app'],
    [
      'https://tienda-9x.vercel.app\n',
      'Preview: https://tienda-9x.vercel.app\nAyuda en https://vercel.com/docs\n',
      'https://tienda-9x.vercel.app',
    ],
    ['', 'Listo: https://copia.dev/a?b=1.', 'https://copia.dev/a?b=1'],
    [
      '\x1b[32mVersion Preview URL: \x1b[4mhttps://1a-tienda.ana.workers.dev\x1b[0m\n',
      '',
      'https://1a-tienda.ana.workers.dev',
    ],
    ['Quedó en (http://localhost:4000).', '', 'http://localhost:4000'],
    ['\x1b]8;;https://copia.dev/\x07ver\x1b]8;;\x07 «https://copia.dev/hoy»', '', 'https://copia.dev/hoy'],
    [
      '{ "status": "ok", "deployment": { "url": "tienda-9x.vercel.app", "inspectorUrl": "https://vercel.com/ana/9x" }, "next": [{ "command": "vercel --prod", "docs": "https://vercel.com/docs" }] }',
      '',
      'https://tienda-9x.vercel.app',
    ],
    [
      '{ "site_url": "https://tienda.com", "url": "https://tienda.com", "deploy_url": "https://9x--tienda.netlify.app" }',
      '',
      'https://9x--tienda.netlify.app',
    ],
    ['listo { sin json } https://copia.dev', '', 'https://copia.dev'],
    ['listo, sin dirección', 'ftp://copia.dev https://', ''],
  ];
  for (const [salida, avisos, da] of casos) assert.equal(ultimaDireccion(salida, avisos), da);
});

test('en la copia se mira la misma página: solo cambia el comienzo', () => {
  assert.equal(
    enLaCopia('https://tienda.com/catalogo?orden=1', 'https://copia.dev'),
    'https://copia.dev/catalogo?orden=1',
  );
  assert.equal(enLaCopia('https://tienda.com/', 'https://copia.dev/pr-7/'), 'https://copia.dev/pr-7/');
  assert.equal(
    enLaCopia('https://tienda.com/tienda/carrito', 'http://localhost:4000/tienda/'),
    'http://localhost:4000/tienda/carrito',
  );
});

test('un comando de ensayar que va a producción se reconoce, aunque venga en un guion del package.json', () => {
  const carpeta = carpetaTemporal();
  escribir(
    carpeta,
    'package.json',
    JSON.stringify({
      scripts: {
        build: 'vite build',
        deploy: 'npm run build && npx vercel deploy --prod',
        copia: 'npm run build && npx vercel deploy',
        vueltas: 'npm run vueltas',
      },
    }),
  );
  const f = {
    carpeta,
    rama: 'main',
    desplegar: 'node  publicar.mjs',
    volver: 'node volver.mjs',
    sana: [{ url: 'https://www.tienda.com' }],
  };
  const van = [
    'node publicar.mjs',
    '  node "publicar.mjs" ',
    'npm test && node publicar.mjs',
    'node volver.mjs',
    'npx vercel --prod',
    'vercel deploy --target=production',
    'vercel deploy --environment production',
    'vercel deploy --temporary',
    'npx vercel@latest promote abc',
    'vercel deploy && vercel alias set abc tienda.com',
    'npm run deploy',
    'pnpm deploy',
    'sh -c "npm run deploy"',
    'npx netlify deploy --prod',
    'netlify deploy -p',
    'npx wrangler deploy',
    'npx wrangler deploy --env production',
    'npx wrangler versions deploy',
    'npx wrangler rollback',
    'npx wrangler pages deploy dist --branch main',
    'npx wrangler pages deploy --branch=main',
    'git push origin HEAD:main',
    'git push origin main',
    'git push --all',
    'firebase deploy',
    'fly deploy',
  ];
  for (const c of van) assert.ok(tocaProduccion(c, f), c);
  const noVan = [
    'npx vercel deploy --yes',
    'npm run copia',
    'vercel deploy && vercel alias set abc copia.tienda.com',
    'npx netlify deploy',
    'npx wrangler versions upload',
    'npx wrangler deploy --env copia',
    'npx wrangler deploy --dry-run',
    'npx wrangler pages deploy --branch ensayo',
    'git push origin HEAD:ensayo',
    'node publicar.mjs --copia',
    'firebase hosting:channel:deploy copia',
    'fly deploy --app tienda-copia',
    './subir.sh pruebas',
    'npm run vueltas',
  ];
  for (const c of noVan) assert.equal(tocaProduccion(c, f), '', c);
});

test('a quien no tiene dónde ensayar se le propone según lo que hay en su proyecto', () => {
  const con = (archivos) => {
    const c = carpetaTemporal();
    for (const [rel, t] of Object.entries(archivos)) escribir(c, rel, t);
    return comoEnsayar(c);
  };
  assert.match(con({ 'vercel.json': '{}' }), /^--ensayar 'npx vercel deploy --yes' .*npx vercel link/);
  assert.doesNotMatch(con({ '.vercel/project.json': '{}' }), /vercel link/);
  assert.match(
    con({ 'wrangler.toml': 'pages_build_output_dir = "dist"' }),
    /'npx wrangler pages deploy --branch ensayo'/,
  );
  assert.match(
    con({ 'wrangler.jsonc': '{ "main": "x.js" }' }),
    /'npx wrangler versions upload' .*misma base de datos de producción/,
  );
  assert.match(con({ 'netlify.toml': '' }), /'npx netlify deploy'/);
  assert.match(con({}), /servidor de pruebas.*--copia/);
  // Lo que se propone tiene que poderse firmar
  for (const archivos of [
    { 'vercel.json': '{}' },
    { 'wrangler.toml': 'pages_build_output_dir = "dist"' },
    { 'wrangler.jsonc': '{}' },
    { 'netlify.toml': '' },
  ])
    assert.equal(
      tocaProduccion(/'(.+?)'/.exec(con(archivos))[1], {
        carpeta: carpetaTemporal(),
        rama: 'main',
        desplegar: '',
        volver: '',
        sana: [{ url: 'https://tienda.com' }],
      }),
      '',
    );
});

test('la guardia: lo firmado corre dentro del programa; a mano, el comando de ensayar pide el sí como cualquier otro', () => {
  const kit = path.dirname(RAIZ_SCRIPTS);
  const guardia = (command) => {
    const r = correr('guardia.mjs', {
      raiz: kit,
      entrada: JSON.stringify({ tool_name: 'Bash', cwd: kit, tool_input: { command } }),
    });
    return r.salida.trim() ? JSON.parse(r.salida).hookSpecificOutput.permissionDecision : 'pasa';
  };
  assert.equal(guardia('node scripts/produccion.mjs subir 1'), 'pasa');
  for (const c of [
    'npx vercel deploy --yes',
    'npx vercel deploy --yes --prod',
    'npx wrangler pages deploy --branch ensayo',
    'npx netlify deploy',
  ])
    assert.equal(guardia(c), 'ask', c);
  assert.equal(
    guardia("node scripts/firma.mjs produccion 'C:/x' 'Uno' --ensayar 'npx vercel deploy --yes'"),
    guardia("node scripts/firma.mjs produccion 'C:/x' 'Uno' --desplegar 'npx vercel deploy --yes'"),
    'proponerla lleva los mismos cuidados que --desplegar',
  );
  assert.equal(
    guardia("sed -i 's/ensayar/nada/' .atajo/firmas/produccion.json"),
    'deny',
    'y nadie le quita el ensayo a una firma',
  );
});
