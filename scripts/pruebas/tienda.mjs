// La tienda de práctica para probar scripts/lib/produccion.mjs: un proyecto en git con su remoto y su «producción» en este computador,
// que se daña a propósito. La usan produccion-*.test.mjs, que están partidas para correr a la vez.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { borrarKit, carpetaTemporal, crearKit } from './ayuda.mjs';
import { copiarCarpeta } from '../lib/comun.mjs';
import { firmar, leerFirma } from '../lib/firmas.mjs';
import { apuntarVeredicto, empezar, proponer, revisar } from '../lib/produccion.mjs';

process.env.ATAJO_PRODUCCION_RAPIDO = '1';
process.env.CLAUDE_CODE_SESSION_ID = 's1';

export const escribir = (carpeta, rel, t) => { const r = path.join(carpeta, rel); fs.mkdirSync(path.dirname(r), { recursive: true }); fs.writeFileSync(r, t); };

let molde; // armarla con git se demora: se arma una vez y cada prueba usa una copia
function armarMolde() {
  const base = fs.realpathSync(carpetaTemporal());
  const [carpeta, remoto] = ['tienda', 'remoto.git'].map((x) => path.join(base, x));
  const git = (...a) => { const r = spawnSync('git', ['-C', carpeta, ...a], { encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); };
  fs.mkdirSync(carpeta);
  spawnSync('git', ['init', '-q', '--bare', '-b', 'main', remoto]);
  spawnSync('git', ['init', '-q', '-b', 'main', carpeta]);
  fs.appendFileSync(path.join(carpeta, '.git', 'config'), '[user]\n\tname = Prueba\n\temail = prueba@example.com\n[core]\n\tautocrlf = false\n[commit]\n\tgpgsign = false\n');
  escribir(carpeta, 'pagina.txt', 'Tienda de Ana\nCarrito\n');
  escribir(carpeta, 'package.json', JSON.stringify({ scripts: { test: 'node prueba.mjs' } }));
  escribir(carpeta, 'prueba.mjs', "import fs from 'node:fs';\nif (fs.readFileSync('pagina.txt', 'utf8').includes('MALA')) { console.error('la página está MALA'); process.exit(1); }\n");
  // NOVUELVE: una publicación que se queda pegada, para cuando devolverse no alcanza
  escribir(carpeta, 'publicar.mjs', "import fs from 'node:fs';\nconst a = '../publicado/pagina.txt';\nconst hoy = fs.existsSync(a) ? fs.readFileSync(a, 'utf8') : '';\nconst va = fs.readFileSync('pagina.txt', 'utf8');\nif (!hoy.includes('NOVUELVE') || va.includes('RECUPERA')) fs.writeFileSync(a, va);\n");
  git('add', '-A'); git('commit', '-q', '-m', 'primera'); git('remote', 'add', 'origin', '../remoto.git'); git('push', '-q', '-u', 'origin', 'main');
  return base;
}

/** Una tienda en git, con pruebas y un comando que la publica. Si la página dice ROMPE, el servidor contesta 500. */
export async function conTienda(hacer, { pide = {}, cosas = ['Poner el botón', 'Cambiar el título'], firma = true } = {}) {
  const raiz = fs.realpathSync(crearKit({ conEspacio: true }));
  const base = fs.realpathSync(carpetaTemporal());
  const [carpeta, remoto, publicado] = ['tienda', 'remoto.git', 'publicado'].map((x) => path.join(base, x));
  const git = (...a) => { const r = spawnSync('git', ['-C', carpeta, ...a], { encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
  copiarCarpeta(molde ??= armarMolde(), base);
  fs.mkdirSync(publicado);
  fs.copyFileSync(path.join(carpeta, 'pagina.txt'), path.join(publicado, 'pagina.txt'));
  const servidor = http.createServer((q, r) => { const t = fs.readFileSync(path.join(publicado, 'pagina.txt'), 'utf8'); r.statusCode = t.includes('ROMPE') ? 500 : 200; r.end(t); });
  await new Promise((si) => { servidor.listen(0, '127.0.0.1', si); });
  const sana = [{ url: `http://127.0.0.1:${servidor.address().port}/`, dice: 'Carrito' }];
  const t = {
    raiz, carpeta, publicado, git, sana,
    enVivo: () => fs.readFileSync(path.join(publicado, 'pagina.txt'), 'utf8'),
    enRemoto: () => spawnSync('git', ['--git-dir', remoto, 'show', 'main:pagina.txt'], { encoding: 'utf8' }).stdout,
    lista: () => leerFirma(raiz, 'produccion'),
    async firma(cuales = cosas, mas = {}) { const r = await proponer(raiz, carpeta, cuales, { sana, desplegar: 'node publicar.mjs', pruebas: 'node prueba.mjs', sesion: 's1', ...pide, ...mas }); assert.ok(r.bloque, r.falta?.join('\n')); assert.equal(firmar(raiz, { sesion: 's1', palabras: 'firmo' }, { entrada: 'cli' }).clase, 'produccion'); return r.bloque; },
    /** Lo que hace Claude: rama, cambio, commit, y el guardián lo mira. */
    hacer(n, archivos, veredicto = 'pasa') {
      empezar(raiz, n);
      for (const [rel, texto] of Object.entries(archivos)) escribir(carpeta, rel, texto);
      const r = revisar(raiz, n, { guardar: `cambio ${n}` });
      if (!r.hoja) return r;
      const conversacion = path.join(base, 'agente.jsonl');
      fs.writeFileSync(conversacion, `${JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: r.hoja } }] } })}\n`);
      if (veredicto) assert.equal(apuntarVeredicto(raiz, { agent_type: 'guardian', last_assistant_message: `Miré todo.\n\nVEREDICTO ${r.commit.slice(0, 7)}: ${veredicto}`, agent_transcript_path: conversacion })?.pasa, veredicto === 'pasa');
      return r;
    },
  };
  try { if (firma) await t.firma(); await hacer(t); } finally { servidor.close(); borrarKit(raiz); }
}
