// La tienda de práctica para probar scripts/lib/produccion.mjs: un proyecto en git con su remoto y su «producción» en este computador,
// que se daña a propósito, y una copia para ensayar. La usan produccion-*.test.mjs, que están partidas para correr a la vez.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { borrarKit, carpetaTemporal, crearKit, escribioFirmo } from './ayuda.mjs';
import { copiarCarpeta } from '../lib/comun.mjs';
import { firmar, leerFirma } from '../lib/firmas.mjs';
import { apuntarVeredicto, empezar, proponer, revisar } from '../lib/produccion.mjs';

process.env.ATAJO_PRODUCCION_RAPIDO = '1';
process.env.CLAUDE_CODE_SESSION_ID = 's1';

export const escribir = (carpeta, rel, t) => {
  const r = path.join(carpeta, rel);
  fs.mkdirSync(path.dirname(r), { recursive: true });
  fs.writeFileSync(r, t);
};
export const SANA = 'Tienda de Ana\nCarrito\n';
/** Espera a que algo pase. El tope es largo: hay computadores lentos. */
export const hasta = async (cumple, ms = 120_000) => {
  for (const fin = Date.now() + ms; Date.now() < fin;) {
    if (cumple()) return true;
    await new Promise((si) => {
      setTimeout(si, 50);
    });
  }
  return false;
};
/** Le agrega algo al comando de ensayar, después de poner la copia. */
export const tambien = (base, codigo) => fs.appendFileSync(path.join(base, 'ensayar.mjs'), `\n${codigo}\n`);

let molde; // armarla con git se demora: se arma una vez y cada prueba usa una copia
function armarMolde() {
  const base = fs.realpathSync(carpetaTemporal());
  const [carpeta, remoto] = ['tienda', 'remoto.git'].map((x) => path.join(base, x));
  const git = (...a) => {
    const r = spawnSync('git', ['-C', carpeta, ...a], { encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`);
  };
  fs.mkdirSync(carpeta);
  spawnSync('git', ['init', '-q', '--bare', '-b', 'main', remoto]);
  spawnSync('git', ['init', '-q', '-b', 'main', carpeta]);
  fs.appendFileSync(
    path.join(carpeta, '.git', 'config'),
    '[user]\n\tname = Prueba\n\temail = prueba@example.com\n[core]\n\tautocrlf = false\n[commit]\n\tgpgsign = false\n',
  );
  escribir(carpeta, 'pagina.txt', 'Tienda de Ana\nCarrito\n');
  escribir(carpeta, 'package.json', JSON.stringify({ scripts: { test: 'node prueba.mjs' } }));
  escribir(
    carpeta,
    'prueba.mjs',
    "import fs from 'node:fs';\nif (fs.readFileSync('pagina.txt', 'utf8').includes('MALA')) { console.error('la página está MALA'); process.exit(1); }\n",
  );
  // NOVUELVE: una publicación que se queda pegada, para cuando devolverse no alcanza
  escribir(
    carpeta,
    'publicar.mjs',
    "import fs from 'node:fs';\nfs.appendFileSync('../publicaciones.txt', 'x');\nconst a = '../publicado/pagina.txt';\nconst hoy = fs.existsSync(a) ? fs.readFileSync(a, 'utf8') : '';\nconst va = fs.readFileSync('pagina.txt', 'utf8');\nif (!hoy.includes('NOVUELVE') || va.includes('RECUPERA')) fs.writeFileSync(a, va);\n",
  );
  git('add', '-A');
  git('commit', '-q', '-m', 'primera');
  git('remote', 'add', 'origin', '../remoto.git');
  git('push', '-q', '-u', 'origin', 'main');
  return base;
}

/** Una tienda en git, con pruebas y un comando que la publica. Si la página dice ROMPE, el servidor contesta 500. */
export async function conTienda(
  hacer,
  {
    pide = {},
    cosas = ['Poner el botón', 'Cambiar el título'],
    firma = true,
    copia = false,
    github = null,
    antesDeFirmar,
  } = {},
) {
  const raiz = fs.realpathSync(crearKit({ conEspacio: true }));
  const base = fs.realpathSync(carpetaTemporal());
  const [carpeta, remoto, publicado] = ['tienda', 'remoto.git', 'publicado'].map((x) => path.join(base, x));
  const git = (...a) => {
    const r = spawnSync('git', ['-C', carpeta, ...a], { encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  copiarCarpeta((molde ??= armarMolde()), base);
  fs.mkdirSync(publicado);
  fs.copyFileSync(path.join(carpeta, 'pagina.txt'), path.join(publicado, 'pagina.txt'));
  const servidor = http.createServer((q, r) => {
    const t = fs.readFileSync(path.join(publicado, 'pagina.txt'), 'utf8');
    r.statusCode = t.includes('ROMPE') ? 500 : 200;
    r.end(t);
  });
  await new Promise((si) => {
    servidor.listen(0, '127.0.0.1', si);
  });
  // La copia: otra página, en otro puerto. `ensayar.mjs` le pone lo que haya en el proyecto y dice dónde quedó. Vive por fuera del proyecto.
  const [enCopia, bitacora] = ['copia/pagina.txt', 'ensayos.txt'].map((x) => path.join(base, x));
  escribir(base, 'copia/pagina.txt', 'nada todavía');
  const otra = http.createServer((q, r) => {
    const t = fs.readFileSync(enCopia, 'utf8');
    const manda = /MANDA (\S+)/.exec(t)?.[1];
    r.statusCode = manda ? 302 : /ROMPE|FALLA/.test(t) ? 500 : 200;
    if (manda) r.setHeader('location', manda);
    r.end(t);
  });
  await new Promise((si) => {
    otra.listen(0, '127.0.0.1', si);
  });
  // Si algo falla antes de llegar al `finally`, estos dos no dejan la prueba abierta para siempre
  servidor.unref();
  otra.unref();
  const urlCopia = `http://127.0.0.1:${otra.address().port}`;
  escribir(
    base,
    'ensayar.mjs',
    `import fs from 'node:fs';\nimport { execSync } from 'node:child_process';\nconst git = (x) => execSync('git ' + x, { encoding: 'utf8' }).trim();\nfs.appendFileSync('../ensayos.txt', [git('rev-parse HEAD'), git('branch --show-current') || 'suelto', git('rev-parse main')].join(' ') + '\\n');\nfs.copyFileSync('pagina.txt', '../copia/pagina.txt');\nconsole.log('Ayuda: https://ayuda.example.com/copias');\nconsole.log('Quedó en ${urlCopia}.');\nconsole.error('Avisos: https://avisos.example.com');\n`,
  );
  if (copia) pide = { ensayar: 'node ../ensayar.mjs', ...pide };
  if (github) {
    // el remoto dice que está en GitHub, y no recibe ningún push a la rama de producción
    git('config', 'remote.origin.url', 'https://github.com/ana/tienda.git');
    git('config', 'url.../remoto.git.insteadOf', 'https://github.com/ana/tienda.git');
    escribir(
      remoto,
      'hooks/pre-receive',
      '#!/bin/sh\nwhile read antes nuevo ref; do\n  echo "$ref" >> ../empujes.txt\n  if [ "$ref" = refs/heads/main ]; then echo "main está protegida" >&2; exit 1; fi\ndone\n',
    );
    fs.chmodSync(path.join(remoto, 'hooks', 'pre-receive'), 0o755);
    escribir(base, 'gh.json', JSON.stringify({ protegida: true, prs: [], ...github }));
    fs.copyFileSync(new URL('./gh-de-mentira.mjs', import.meta.url), path.join(base, 'gh.mjs'));
    process.env.ATAJO_GH = path.join(base, 'gh.mjs');
    pide = { porPr: true, desplegar: '', ...pide };
  }
  const leer = (rel) => {
    try {
      return fs.readFileSync(path.join(base, rel), 'utf8').trim();
    } catch {
      return '';
    }
  };
  const sana = [{ url: `http://127.0.0.1:${servidor.address().port}/`, dice: 'Carrito' }];
  const t = {
    raiz,
    base,
    carpeta,
    publicado,
    git,
    sana,
    urlCopia,
    enLaCopia: () => fs.readFileSync(enCopia, 'utf8'),
    /** Cada ensayo que corrió: en qué commit, en qué rama y dónde estaba la rama de producción de aquí. */
    ensayos: () =>
      fs.existsSync(bitacora)
        ? fs
            .readFileSync(bitacora, 'utf8')
            .trim()
            .split('\n')
            .map((l) => {
              const [commit, rama, main] = l.split(' ');
              return { commit, rama, main };
            })
        : [],
    enVivo: () => fs.readFileSync(path.join(publicado, 'pagina.txt'), 'utf8'),
    /** Lo que sabe el GitHub de mentira, y cómo cambiarlo. Lo que se le pidió, y las ramas que alguien intentó empujar. */
    gitHub: (cambio) => {
      const hoy = JSON.parse(leer('gh.json'));
      if (cambio) {
        cambio(hoy);
        escribir(base, 'gh.json', JSON.stringify(hoy));
      }
      return hoy;
    },
    pedidos: () =>
      leer('gh.txt')
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l)),
    empujes: () => leer('empujes.txt').split('\n').filter(Boolean),
    /** Cuántas veces se llamó el comando que publica. */
    publicaciones: () => {
      try {
        return fs.readFileSync(path.join(base, 'publicaciones.txt'), 'utf8').length;
      } catch {
        return 0;
      }
    },
    enRemoto: () => spawnSync('git', ['--git-dir', remoto, 'show', 'main:pagina.txt'], { encoding: 'utf8' }).stdout,
    lista: () => leerFirma(raiz, 'produccion'),
    async firma(cuales = cosas, mas = {}) {
      const r = await proponer(raiz, carpeta, cuales, {
        sana,
        desplegar: 'node publicar.mjs',
        pruebas: 'node prueba.mjs',
        sesion: 's1',
        ...pide,
        ...mas,
      });
      assert.ok(r.bloque, r.falta?.join('\n'));
      assert.equal(
        firmar(raiz, { sesion: 's1', palabras: 'firmo', conversacion: escribioFirmo() }, { entrada: 'cli' }).clase,
        'produccion',
      );
      return r.bloque;
    },
    /** Lo que hace Claude: rama, cambio, commit, y el guardián lo mira. */
    hacer(n, archivos, veredicto = 'pasa', dice = 'Miré todo.', guardar = `cambio ${n}`) {
      empezar(raiz, n);
      for (const [rel, texto] of Object.entries(archivos)) escribir(carpeta, rel, texto);
      const r = revisar(raiz, n, { guardar });
      if (!r.hoja) return r;
      const conversacion = path.join(base, 'agente.jsonl');
      fs.writeFileSync(
        conversacion,
        `${JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: r.hoja } }] } })}\n`,
      );
      if (veredicto)
        assert.equal(
          apuntarVeredicto(raiz, {
            agent_type: 'guardian',
            last_assistant_message: `${dice}\n\nVEREDICTO ${r.commit.slice(0, 7)}: ${veredicto}`,
            agent_transcript_path: conversacion,
          })?.pasa,
          veredicto === 'pasa',
        );
      return r;
    },
  };
  try {
    antesDeFirmar?.(t);
    if (firma) await t.firma();
    await hacer(t);
  } finally {
    delete process.env.ATAJO_GH;
    servidor.close();
    otra.close();
    borrarKit(raiz);
  }
}
