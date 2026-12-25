// Los dos idiomas van juntos: toda llamada di() lleva sus dos textos, y con el kit en inglés los programas contestan en inglés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { borrarKit, correr, crearKit, RAIZ_SCRIPTS } from './ayuda.mjs';

const archivos = (carpeta) =>
  fs.readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(carpeta, e.name);
    if (e.isDirectory()) return e.name === 'pruebas' ? [] : archivos(ruta);
    return e.name.endsWith('.mjs') ? [ruta] : [];
  });

/** El código en pedazos: nombres, signos y textos enteros. Los comentarios no cuentan. */
function pedazos(codigo) {
  const lista = [];
  let i = 0;
  const pegajosa = (forma) => {
    forma.lastIndex = i;
    const m = forma.exec(codigo);
    if (m) i = forma.lastIndex;
    return m?.[0];
  };
  const plantilla = () => {
    for (i++; i < codigo.length && codigo[i] !== '`'; i++) {
      if (codigo[i] === '\\') i++;
      else if (codigo.startsWith('${', i)) {
        i += 2;
        leer(true);
      }
    }
    i++;
  };
  function leer(hastaLlave) {
    let abiertas = 0;
    let antes = '';
    while (i < codigo.length) {
      if (pegajosa(/\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\//y)) continue;
      const c = codigo[i];
      if (hastaLlave && c === '}' && !abiertas) return;
      let p = pegajosa(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/y);
      // Una barra empieza una expresión regular si antes no hay algo que se pueda dividir
      if (!p && c === '/' && (!antes || /^(?:return|typeof|[(,=:[!&|?{};+\-*%<>~^}])$/.test(antes)))
        p = pegajosa(/\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/y);
      // Una plantilla queda como ( lo de sus ${ } ): así un di() de adentro también se revisa
      if (!p && c === '`') {
        lista.push('(');
        plantilla();
        p = ')';
      }
      p ??= pegajosa(/\.\.\.|[\p{L}\p{N}_$]+/uy);
      if (!p) {
        p = c;
        i++;
      }
      if (p === '{') abiertas++;
      if (p === '}') abiertas--;
      lista.push(p);
      antes = p;
    }
  }
  leer(false);
  return lista;
}

/** Cuántos argumentos lleva cada di( … ): se cuentan las comas de primer nivel. */
function llamadas(codigo) {
  const p = pedazos(codigo);
  const todas = [];
  p.forEach((x, i) => {
    if (x !== 'di' || p[i + 1] !== '(' || p[i - 1] === '.') return;
    let [nivel, comas, j] = [0, 0, i + 2];
    for (; j < p.length && (nivel || p[j] !== ')'); j++) {
      if ('([{'.includes(p[j])) nivel++;
      else if (')]}'.includes(p[j])) nivel--;
      else if (p[j] === ',' && !nivel && p[j + 1] !== ')') comas++;
    }
    todas.push({ argumentos: j === i + 2 ? 0 : comas + 1, repartido: p[i + 2] === '...' });
  });
  return todas;
}

test('toda llamada di() lleva sus dos textos', () => {
  let vistas = 0;
  for (const archivo of archivos(RAIZ_SCRIPTS)) {
    for (const { argumentos, repartido } of llamadas(fs.readFileSync(archivo, 'utf8'))) {
      vistas++;
      assert.equal(
        argumentos,
        repartido ? 1 : 2,
        `${path.relative(RAIZ_SCRIPTS, archivo)}: un di() con ${argumentos} argumentos`,
      );
    }
  }
  assert.ok(vistas > 200, `solo vio ${vistas} llamadas`);
  assert.deepEqual(
    llamadas("di('a, b'); di(`x ${f(1, 2)}`, /[,)]/.source); di(...par); `${di('solo')}`").map((x) => x.argumentos),
    [1, 2, 1, 1],
  );
});

test('con el kit en inglés, los comandos de todos los días contestan en inglés', () => {
  const raiz = crearKit();
  try {
    fs.rmSync(path.join(raiz, 'mis-cosas'), { recursive: true });
    for (const [rel, contenido] of [
      ['.claude/skills/kickoff/SKILL.md', '---\nname: kickoff\ndescription: test\n---\n'],
      ['my-stuff/clients/acme/quote.md', '# Quote\n\nThe price is $100 for the work.\n'],
    ]) {
      fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
      fs.writeFileSync(path.join(raiz, rel), contenido, 'utf8');
    }
    const casos = [
      ['bandeja.mjs'],
      ['preparar.mjs', 'whatsapp', '--a', '+1 305 123 4567', '--texto', 'Hi'],
      ['preparar.mjs', 'contactos'],
      ['chequeos.mjs', 'lista'],
      ['entregar.mjs', 'my-stuff/clients/acme/quote.md', '--sin-abrir'],
      ['preparar.mjs', 'fax'],
      ['bandeja.mjs', 'leer', 'nothing.txt'],
    ];
    for (const [programa, ...argumentos] of casos) {
      const r = correr(programa, { raiz, argumentos });
      const dicho = `${r.salida}${r.error}`;
      assert.ok(dicho.trim(), `${programa} no dijo nada`);
      assert.doesNotMatch(
        dicho,
        /(?<!\p{L})(?:persona|carpeta|archivo|falta|quedó|abrí|no pude)(?!\p{L})/iu,
        `${programa} ${argumentos.join(' ')}:\n${dicho}`,
      );
    }
  } finally {
    borrarKit(raiz);
  }
});
