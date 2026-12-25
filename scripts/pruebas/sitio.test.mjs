// La página para conocer y bajar Atajo (docs/index.html y docs/en/index.html): que las dos digan lo mismo que el README y que nada quede roto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOCS = path.join(RAIZ, 'docs');
// Lo que se baja para instalar no trae la página: ahí no hay nada que revisar
const aqui = fs.existsSync(path.join(DOCS, 'index.html')) ? {} : { skip: 'esta copia no trae la página' };
const leer = (...p) => fs.readFileSync(path.join(RAIZ, ...p), 'utf8');
const PAGINAS = [
  { lengua: 'es', archivo: 'index.html', leeme: 'README.es.md', carpeta: DOCS },
  { lengua: 'en', archivo: 'en/index.html', leeme: 'README.md', carpeta: path.join(DOCS, 'en') },
];
const todos = (html, re) => [...html.matchAll(re)].map((m) => m[1]);
const visible = (html) =>
  html
    .replace(/<head>[\s\S]*?<\/head>/, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

test('las dos páginas tienen el mismo esqueleto', aqui, () => {
  const esqueleto = (html) =>
    [...html.replace(/<head>[\s\S]*?<\/head>/, '').matchAll(/<([a-z][a-z0-9]*)([^>]*)>/g)]
      .map(([, etiqueta, resto]) => `${etiqueta}.${/class="([^"]*)"/.exec(resto)?.[1] || ''}`)
      .filter((x) => !/^(b|a|p|div\.dijo|div\.dijo despues)\.?$/.test(x));
  const [es, en] = PAGINAS.map((p) => esqueleto(leer('docs', p.archivo)));
  assert.deepEqual(en, es);
});

for (const { lengua, archivo, leeme, carpeta } of PAGINAS) {
  const pagina = () => leer('docs', archivo);

  test(`${archivo}: todo lo que carga está en la carpeta, y no llama a nadie`, aqui, () => {
    const html = pagina();
    const carga = [
      ...todos(html, /<(?:img|script|source)\b[^>]*?\s(?:src|srcset)="([^"]+)"/g),
      ...todos(html, /\sdata-(?:viva|quieta)="([^"]+)"/g),
      ...todos(html, /<link\b(?=[^>]*rel="(?:stylesheet|preload|icon)")[^>]*?href="([^"]+)"/g),
    ];
    assert.ok(carga.length > 10, `solo ${carga.length} archivos`);
    for (const x of carga) {
      assert.doesNotMatch(x, /^(?:https?:)?\/\//, `carga algo de afuera: ${x}`);
      assert.ok(fs.existsSync(path.join(carpeta, x)), `falta ${x}`);
    }
    for (const css of ['sitio.css'])
      for (const x of todos(leer('docs', 'sitio', css), /url\("?([^")]+)"?\)/g))
        assert.ok(fs.existsSync(path.join(DOCS, 'sitio', x)), `falta ${x}`);
    assert.doesNotMatch(
      html,
      /<iframe|<script(?![^>]*src=)|\son[a-z]+="|\sstyle="/,
      'sin programas ni estilos escritos en la página',
    );
    const imagen = /og:image" content="https:\/\/davidricardobc\.github\.io\/atajo\/([^"]+)"/.exec(html)[1];
    assert.ok(
      fs.statSync(path.join(DOCS, imagen)).size < 300 * 1024,
      'la imagen para compartir pesa demasiado para WhatsApp',
    );
  });

  test(`${archivo}: cada enlace de la página llega a algo, y los de afuera son conocidos`, aqui, () => {
    const html = pagina();
    const ids = todos(html, /\sid="([^"]+)"/g);
    assert.equal(new Set(ids).size, ids.length, 'hay un id repetido');
    for (const x of [...todos(html, /\shref="#([^"]+)"/g), ...todos(html, /\saria-(?:controls|labelledby)="([^"]+)"/g)])
      assert.ok(ids.includes(x), `nadie tiene el id ${x}`);
    for (const x of todos(html, /<a\b[^>]*?\shref="(https?:[^"]+)"/g))
      assert.match(
        x,
        /^https:\/\/(?:github\.com\/davidricardobc(?:\/|$)|davidbajonero\.com\/|empireessence\.co\/$|claude\.com\/pricing$|wa\.me\/$)/,
      );
    for (const x of todos(html, /href="https:\/\/github\.com\/davidricardobc\/atajo\/blob\/main\/([^"]+)"/g)) {
      const [ruta, ancla] = decodeURIComponent(x).split('#');
      assert.ok(fs.existsSync(path.join(RAIZ, ruta)), `no existe ${ruta}`);
      if (ancla)
        assert.ok(
          todos(leer(ruta), /^#+ (.+)$/gm).some(
            (t) =>
              t
                .toLowerCase()
                .replace(/[^\p{L}\p{N}\s_-]/gu, '')
                .trim()
                .replace(/\s/g, '-') === ancla,
          ),
          `${ruta} no tiene ${ancla}`,
        );
    }
  });

  test(`${archivo}: cada foto dice qué muestra y aparta su espacio`, aqui, () => {
    for (const img of pagina().match(/<img\b[^>]*>/g)) {
      assert.match(img, /\salt="[^"]{5,}"/, img);
      assert.match(img, /\swidth="\d+" height="\d+"/, img);
    }
    for (const s of pagina().match(/<source\b[^>]*>/g)) assert.match(s, /\swidth="\d+" height="\d+"/, s);
  });

  test(`${archivo}: dice los mismos números, la misma orden y el mismo peso que ${leeme}`, aqui, () => {
    const html = pagina();
    const readme = leer(leeme);
    const texto = visible(html);
    // El número de pruebas es uno solo: el de las dos páginas y el del primer documento que lo diga (el README, la arquitectura en ese idioma o la de inglés)
    const pruebas = /data-pruebas[^>]*>(\d+)</.exec(html)[1];
    assert.equal(
      pruebas,
      /data-pruebas[^>]*>(\d+)</.exec(leer('docs', 'index.html'))[1],
      'las dos páginas no dicen el mismo número de pruebas',
    );
    const loDice = [
      readme,
      leer('docs', lengua === 'es' ? 'arquitectura.md' : 'architecture.md'),
      leer('docs', 'architecture.md'),
    ].find((x) => /\b\d{3,} (?:pruebas|tests)\b/.test(x));
    assert.ok(
      new RegExp(`\\b${pruebas} (?:pruebas|tests)\\b`).test(loDice),
      `la página dice ${pruebas} pruebas y ni ${leeme} ni la arquitectura dicen ese número`,
    );
    assert.doesNotMatch(
      texto,
      /\b89\b[^.]{0,40}\b83\b|\b83\b[^.]{0,40}\b89\b/,
      'la cifra de 89 contra 83 no va en la página',
    );
    // Cuántas veces frena a la persona depende del modo de permisos de su Claude Code: eso se cuenta en docs/medicion.md, donde se dice con cuál se midió
    assert.doesNotMatch(
      texto + readme,
      lengua === 'es' ? /(?:frenó|detuvo) (?:una vez|\d+ veces)/ : /stopped them (?:once|twice|\d+ times)/,
    );
    assert.ok(
      readme.includes(/<code>([^<]+)<\/code>/.exec(html.replace(/<wbr>/g, ''))[1]),
      'la orden para instalar no es la del README',
    );
    const pesa = lengua === 'es' ? /pesa unos (\d+) MB/ : /a zip, about (\d+) MB/;
    assert.equal(pesa.exec(texto)[1], pesa.exec(readme)[1]);
  });

  test(`${archivo}: se lee como Atajo, sin rayas largas ni letra de relleno`, aqui, () => {
    assert.doesNotMatch(visible(pagina()), /[—–]|lorem ipsum/i);
    if (lengua === 'es')
      assert.doesNotMatch(
        visible(pagina()).replace(/«Nada cerca de abejas[^»]*»/, ''),
        /(?<!\p{L})(?:vos|tenés|podés|querés)(?!\p{L})/iu,
      );
  });
}

test('el zip para instalar pesa lo que dice la página, y no trae la página', aqui, (t) => {
  const git = (...a) => spawnSync('git', ['-C', RAIZ, ...a], { maxBuffer: 64 * 1024 * 1024 });
  if (git('rev-parse', '--verify', 'HEAD').status !== 0) return t.skip('esta copia no es un repositorio');
  const zip = git('archive', '--worktree-attributes', '--format=zip', 'HEAD');
  assert.equal(zip.status, 0, String(zip.stderr));
  const dice = Number(/pesa unos (\d+) MB/.exec(leer('README.es.md'))[1]);
  const pesa = zip.stdout.length / 1e6;
  assert.ok(Math.abs(pesa - dice) < 0.6, `pesa ${pesa.toFixed(1)} MB y se dice que ${dice}`);
  for (const x of ['docs/index.html', 'docs/sitio/', 'docs/img/', 'docs/en/'])
    assert.ok(!zip.stdout.includes(Buffer.from(x)), `el zip trae ${x}`);
  return undefined;
});
