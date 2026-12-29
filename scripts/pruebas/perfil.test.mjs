// Pruebas de scripts/perfil.mjs: el perfil y el plan de la semana con un solo comando.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { copiarCarpeta } from '../lib/comun.mjs';
import { crearKit, borrarKit, RAIZ_SCRIPTS, correr as correrPrograma } from './ayuda.mjs';
import { leerOpciones, llenar, plan } from '../perfil.mjs';
import { enSuTrato, leerPersona, leerPrioridades, trato } from '../lib/persona.mjs';
import { armarSaludo } from '../lib/saludo.mjs';
import { cambiar, leerMemoria, volverAtras } from '../lib/memoria.mjs';
import { vista } from '../lib/memoria-servidor.mjs';
import { leerReglas } from '../red.mjs';
import { anotar } from '../anotar.mjs';

const KIT = path.resolve(RAIZ_SCRIPTS, '..');
const HOY = new Date(2026, 11, 22, 9);
/** Un Atajo recién instalado, con las plantillas de verdad. */
function nuevo(hacer) {
  const raiz = fs.realpathSync(crearKit({ conEspacio: true, conDatos: false }));
  copiarCarpeta(path.join(KIT, 'plantillas', 'datos'), path.join(raiz, 'plantillas', 'datos'));
  fs.copyFileSync(
    path.join(KIT, 'plantillas', 'manual.plantilla.md'),
    path.join(raiz, 'plantillas', 'manual.plantilla.md'),
  );
  copiarCarpeta(path.join(KIT, 'idiomas', 'en', 'datos'), path.join(raiz, 'idiomas', 'en', 'datos'));
  fs.copyFileSync(
    path.join(KIT, 'idiomas', 'en', 'manual.template.md'),
    path.join(raiz, 'idiomas', 'en', 'manual.template.md'),
  );
  for (const c of ['mis-cosas', 'bandeja', 'entregas']) fs.rmSync(path.join(raiz, c), { recursive: true, force: true });
  try {
    return hacer(
      raiz,
      (rel) => fs.readFileSync(path.join(raiz, 'mis-cosas', rel), 'utf8'),
      (...a) => llenar(raiz, leerOpciones(a), HOY),
    );
  } finally {
    borrarKit(raiz);
  }
}
const MARTA = [
  '--nombre',
  'Marta Ospina',
  '--oficio',
  'tengo una panadería en Envigado',
  '--trato',
  'usted',
  '--meta',
  'Vender más tortas',
  '--medida',
  'de 6 a 12 al mes',
  '--va',
  '6 de 12',
  '--meta',
  'Botar menos harina',
  '--semana',
  'Pagar la harina, hoy martes',
  '--semana',
  'Llamar al técnico, miércoles 23',
  '--despues',
  'Cambiar el logo',
  '--quita-tiempo',
  'Contestar los mismos precios',
  '--nunca',
  'Escribirle a un cliente sin que yo sepa',
];

test('con --ya-conteste termina ahí, salvo que haya armado su semana: eso todavía hay que contárselo', () =>
  nuevo((raiz) => {
    const perfil = (...argumentos) => correrPrograma('perfil.mjs', { raiz, argumentos }).salida;
    assert.match(perfil('--trato', 'usted', '--nombre', 'Marta Ospina', '--ya-conteste'), /aquí termina\.\s*$/);
    assert.doesNotMatch(perfil('--trato', 'usted'), /aquí termina/);
    assert.doesNotMatch(perfil('--semana', 'Pagar la harina, mañana', '--ya-conteste'), /aquí termina/);
  }));

test('un solo comando deja el perfil, las metas, la Cola y el plan, con lo que dijo y nada más', () =>
  nuevo((raiz, leer, correr) => {
    const p = correr(...MARTA);
    assert.equal(
      p,
      '**Su semana, Marta** · martes 22 de diciembre\n\n**Lo que quiere lograr** (de aquí al 22 de marzo)\n1. Vender más tortas: de 6 a 12 al mes\n2. Botar menos harina\n\n**Esta semana**\n1. Pagar la harina, el martes 22\n2. Llamar al técnico, miércoles 23\n\n**Para después:** Cambiar el logo',
    );
    for (const f of ['perfil/quien-soy.md', 'perfil/prioridades.md', 'perfil/manual.md'])
      assert.doesNotMatch(leer(f), /sin llenar|\{\{/, f);
    assert.deepEqual(trato(raiz), { nombre: 'Marta', usted: true, vos: false });
    assert.match(
      leer('perfil/manual.md'),
      /# Manual de Marta Ospina\n[\s\S]*1\. Vender más tortas · fecha: 2027-03-22 · señal de éxito: de 6 a 12 al mes\. Va 6 de 12\n2\. Botar menos harina/,
    );
    assert.match(
      leer('perfil/manual.md'),
      /## Nunca sin preguntar\n\n- \(\d{4}-\d\d-\d\d\) Escribirle a un cliente sin que yo sepa\n/,
      'sin la línea de ejemplo',
    );
    assert.deepEqual(
      leerPrioridades(raiz).map((x) => x.titulo),
      ['Vender más tortas', 'Botar menos harina'],
      'sin una tercera vacía',
    );
    assert.doesNotMatch(leer('bitacora/pendientes.md'), /\/arranque/);
    assert.match(leer('bitacora/ahora.md'), /- \*\*Contestar los mismos precios\*\*: .*Siguiente: pedir lo que falte/u);
    assert.doesNotMatch(leer('bitacora/ahora.md'), /Instalación de Atajo/);
    assert.ok(
      !vista(raiz).grupos.some((g) => g.cosas.some((c) => c.parecida)),
      'lo que el kit escribe dos veces no se le muestra como repetido',
    );
    assert.equal(
      leerReglas(raiz)[0].texto,
      'Nunca escribirle a un cliente sin que yo sepa',
      'fuera de su sección, sigue diciendo lo mismo',
    );
  }));

test('si corrige en la página quién es, el manual que se lee en cada sesión cambia también', () =>
  nuevo((raiz, leer, correr) => {
    correr(...MARTA);
    const hacer = (trozo, accion, texto) =>
      cambiar(
        raiz,
        leerMemoria(raiz).find((c) => c.archivo === 'perfil/quien-soy.md' && c.texto.includes(trozo)).id,
        accion,
        { texto },
      );
    const deQuien = () => /## Quién es la persona\n\n(.*)/.exec(leer('perfil/manual.md'))[1];
    assert.equal(deQuien(), '- Marta Ospina (Marta). Tengo una panadería en Envigado.');
    hacer('En una frase', 'corregir', 'En una frase: tengo dos panaderías');
    assert.equal(deQuien(), '- Marta Ospina (Marta). Tengo dos panaderías.');
    const paso = hacer('Nombre completo', 'borrar');
    assert.equal(deQuien(), '- Marta. Tengo dos panaderías.');
    assert.match(leer('perfil/manual.md'), /^# Manual de Marta$/m);
    assert.doesNotMatch(leer('perfil/manual.md') + leer('perfil/quien-soy.md'), /Ospina/);
    volverAtras(paso);
    assert.equal(leerPersona(raiz).nombre, 'Marta Ospina');
    assert.match(
      leer('perfil/manual.md'),
      /^# Manual de Marta Ospina$[\s\S]*^- Marta Ospina \(Marta\)\. Tengo dos panaderías\.$/m,
    );
    fs.writeFileSync(
      path.join(raiz, 'mis-cosas/perfil/manual.md'),
      leer('perfil/manual.md').replace(
        '- Marta Ospina (Marta). Tengo dos panaderías.',
        '- Marta, la de las tortas de Envigado',
      ),
    );
    hacer('En una frase', 'corregir', 'En una frase: tengo tres panaderías');
    assert.equal(deQuien(), '- Marta, la de las tortas de Envigado', 'si la escribió a su manera, no se toca');
    correr('--nombre', 'Marta Ospina Ruiz');
    assert.equal(deQuien(), '- Marta Ospina Ruiz (Marta). Tengo tres panaderías.');
  }));

test('el plan no repite la cifra que ya está en la meta, y dice cuánto lleva', () =>
  nuevo((raiz, leer, correr) => {
    const p = correr(
      '--nombre',
      'Andrea',
      '--meta',
      'Vender 4 apartamentos antes de marzo',
      '--medida',
      '4 apartamentos',
      '--va',
      '1 de 4',
      '--meta',
      'Tomar procesos nuevos',
      '--medida',
      '6 procesos',
      '--meta',
      'Subir a Instagram',
      '--va',
      '0 de 24',
    );
    assert.match(
      p,
      /1\. Vender 4 apartamentos antes de marzo \(llevas 1 de 4\)\n2\. Tomar procesos nuevos: 6 procesos\n3\. Subir a Instagram\n?/,
    );
  }));

test('después suma sola la meta y la persona puede corregir sin perder lo que anotó', () =>
  nuevo((raiz, leer, correr) => {
    correr(...MARTA);
    anotar(raiz, { que: ['Vendió una torta'], frentes: [], avance: ['1'], cola: ['Comprar cajas'] });
    assert.match(leer('perfil/prioridades.md'), /Van 7 de 12/);
    assert.match(leer('perfil/manual.md'), /Van 7 de 12/);
    const p = correr('--semana', 'Pagar la harina, mañana miércoles', '--trato', 'tu');
    assert.match(
      p,
      /\*\*Tu semana, Marta\*\*[\s\S]*Esta semana\*\*\n1\. Comprar cajas\n2\. Pagar la harina, el miércoles 23\n\n/,
    );
    assert.match(p, /Vender más tortas/, 'las metas se quedan');
    correr(
      '--meta',
      'Vender 400,000 sin IVA en enero',
      '--meta',
      'Facturar $3.000.000 al mes',
      '--meta',
      'Juntar los 650.000 de la matrícula',
    );
    assert.deepEqual(
      leerPrioridades(raiz).map((x) => x.senal),
      ['Va 0 de 400,000', 'Va $0 de $3.000.000', 'por definir con la persona'],
      'si es de vender, se cuenta sola',
    );
    correr(
      '--meta',
      'Vender más tortas',
      '--medida',
      'de 6 a 12 al mes',
      '--va',
      '7 de 12',
      '--meta',
      'Botar menos harina',
    );
    correr('--meta', 'Pagar el horno', '--va', '$0 de $4.800.000', '--hasta', '2027-08-31');
    assert.deepEqual(
      leerPrioridades(raiz).map((x) => [x.titulo, x.fecha]),
      [['Pagar el horno', '2027-08-31']],
    );
    assert.match(
      leer(`bitacora/diario/${fs.readdirSync(path.join(raiz, 'mis-cosas/bitacora/diario'))[0]}`),
      /Metas de antes: Vender más tortas \(de 6 a 12 al mes\. Van 7 de 12\); Botar menos harina/,
    );
    correr('--trato', 'vos');
    assert.match(leer('perfil/manual.md'), /Idioma y trato: español, de vos/);
    assert.deepEqual([trato(raiz).vos, trato(raiz).usted], [true, false]);
    correr('--autonomia', 'prudente', '--oficio', 'panadería y tortas');
    assert.match(
      leer('perfil/manual.md'),
      /- Marta Ospina \(Marta\)\. Panadería y tortas\.\n[\s\S]*## Autonomía: nivel prudente\n\n- Sin preguntar: leer/,
    );
    assert.equal(JSON.parse(leer('ajustes.json')).autonomia, 'prudente');
    assert.match(leer('perfil/manual.md'), /Escribirle a un cliente sin que yo sepa/, 'sus reglas siguen ahí');
  }));

test('una meta dicha de paso se suma a las que tiene, con la fecha que ella dijo', () =>
  nuevo((raiz, leer, correr) => {
    assert.equal(
      correr('--otra-meta', 'Completar la matrícula antes del 22 de enero', '--va', '410.000 de 650.000'),
      'Sus metas:\n1. Completar la matrícula antes del 22 de enero · fecha: 2027-01-22 · señal de éxito: Va 410.000 de 650.000',
    );
    assert.deepEqual(
      leerPrioridades(raiz).map((x) => x.titulo),
      ['Completar la matrícula antes del 22 de enero'],
      'sin ninguna todavía, es la primera',
    );
    anotar(raiz, { que: ['Abonó'], frentes: [], avance: ['1:90.000'] });
    const antes = leer('perfil/prioridades.md');
    correr('--otra-meta', 'Sacar 4,0 en Bioestadística');
    assert.deepEqual(
      leerPrioridades(raiz).map((x) => [x.titulo, x.fecha, x.senal]),
      [
        ['Completar la matrícula antes del 22 de enero', '2027-01-22', 'Van 500.000 de 650.000'],
        ['Sacar 4,0 en Bioestadística', '2027-03-22', 'por definir con la persona'],
      ],
      'cada una con su fecha',
    );
    assert.equal(
      leer('perfil/prioridades.md')
        .replace(/## Prioridad 2[\s\S]*?(?=\n## )/, '')
        .replace(/\n+/g, '\n')
        .replace(/^Trimestre.*$/m, ''),
      antes.replace(/\n+/g, '\n').replace(/^Trimestre.*$/m, ''),
      'lo demás queda igual',
    );
    correr('--otra-meta', 'Correr 10 km');
    assert.throws(
      () => correr('--otra-meta', 'Leer 12 libros'),
      /ya tiene: Completar la matrícula[^;]*; Sacar 4,0[^;]*; Correr 10 km\. Pregúntale cuál sale/,
    );
    assert.equal(leerPrioridades(raiz).length, 3);
    correr('--meta', 'Sacar 4,0 en Bioestadística', '--meta', 'Dormir ocho horas', '--hasta', '2027-02-01');
    assert.deepEqual(
      leerPrioridades(raiz).map((x) => x.fecha),
      ['2027-03-22', '2027-02-01'],
      'la que no dijo fecha no toma la de la otra',
    );
  }));

test('corregir el plan el mismo día reemplaza también lo que decía "mañana" o "el martes"', () =>
  nuevo((raiz, leer, correr) => {
    correr('--nombre', 'Ana', '--semana', 'Llamar a Luis mañana', '--semana', 'Pagar la luz, el martes');
    correr('--semana', 'Llamar a Luis mañana a las 3', '--semana', 'Pagar la luz, el martes');
    const cola = leer('bitacora/pendientes.md')
      .split('## Del usuario')[0]
      .match(/^\d+\. .+$/gm);
    assert.equal(cola.length, 2, cola.join(' / '));
    assert.match(
      cola.join('\n'),
      /^1\. Llamar a Luis el \p{L}+ \d+(?: de \p{L}+)? a las 3 .*\n2\. Pagar la luz, el martes \d+/u,
    );
  }));

test('lo que había dicho antes de empezar no se pierde, y sin nombre no inventa uno', () =>
  nuevo((raiz, leer, correr) => {
    correr('--semana', 'Entregar el informe');
    assert.match(leer('perfil/manual.md'), /sin llenar/);
    assert.match(plan(raiz, HOY), /^\*\*Tu semana\*\* · /);
    correr('--nombre', 'Julián');
    assert.match(leer('perfil/manual.md'), /# Manual de Julián\n[\s\S]*A qué se dedica: pendiente/);
  }));

test('lo mal escrito se dice y no toca nada', () =>
  nuevo((raiz) => {
    const correr = (...a) =>
      spawnSync(process.execPath, [path.join(RAIZ_SCRIPTS, 'perfil.mjs'), ...a], { cwd: raiz, encoding: 'utf8' });
    for (const [a, dice] of [
      [['--metas', 'x'], /¿Querías --meta\?/],
      [['--otra', 'x'], /¿Querías --otra-meta\?/],
      [['--medida', '3'], /va después de su --meta/],
      [['Marta'], /va suelto/],
      [['--trato', 'vosotros'], /usted, tu o vos/],
      [['--meta', 'a', '--va', 'seis de doce'], /'6 de 12'/],
      [['--meta', 'a', '--meta', 'b', '--meta', 'c', '--meta', 'd'], /hasta tres/],
      [['--meta', 'Ahorrar .000.000'], /monto/],
    ]) {
      const r = correr(...a);
      assert.equal(r.status, 1, a.join(' '));
      assert.match(r.stderr, dice);
    }
    assert.ok(
      !fs.existsSync(path.join(raiz, 'mis-cosas', 'perfil', 'manual.md')) ||
        /sin llenar/.test(fs.readFileSync(path.join(raiz, 'mis-cosas/perfil/manual.md'), 'utf8')),
    );
    const ver = correr();
    assert.equal(ver.status, 0, ver.stderr);
  }));

test('con las skills en inglés, el plan sale en inglés', () =>
  nuevo((raiz, leer, correr) => {
    fs.mkdirSync(path.join(raiz, '.claude/skills/kickoff'), { recursive: true });
    fs.writeFileSync(path.join(raiz, '.claude/skills/kickoff/SKILL.md'), '---\nname: kickoff\n---\n');
    const p = correr(
      '--nombre',
      'Emily Carter',
      '--meta',
      'Land book contracts',
      '--medida',
      '2 signed',
      '--va',
      '0 of 2',
      '--semana',
      'Ship 11 orders',
    );
    assert.equal(
      p,
      '**Your week, Emily** · Tuesday, December 22\n\n**What you want to achieve** (by March 22)\n1. Land book contracts: 2 signed\n\n**This week**\n1. Ship 11 orders',
    );
    anotar(raiz, { que: ['First contract signed'], frentes: [], avance: ['1'] });
    // Y todo lo suyo también queda en inglés: las carpetas, los nombres y los títulos
    const metas = fs.readFileSync(path.join(raiz, 'my-stuff/profile/priorities.md'), 'utf8');
    assert.match(metas, /So far 1 of 2/);
    assert.match(metas, /^# Goals for this quarter$/m);
    assert.match(fs.readFileSync(path.join(raiz, 'my-stuff/profile/manual.md'), 'utf8'), /Emily/);
    assert.ok(!fs.existsSync(path.join(raiz, 'mis-cosas')));
  }));

test('a quien vosea, el saludo, las ventanas y el plan le hablan de vos', () =>
  nuevo((raiz, leer, correr) => {
    for (const [como, ayuda, escoge, quiere] of [
      ['vos', 'Escribí lo que necesites, con tus palabras.', 'Elegí', 'Lo que querés lograr (llevás 3 de 20)'],
      ['tu', 'Escribe lo que necesites, con tus palabras.', 'Escoge', 'Lo que quieres lograr (llevas 3 de 20)'],
      ['usted', 'Escriba lo que necesite, con sus palabras.', 'Escoja', 'Lo que quiere lograr (lleva 3 de 20)'],
    ]) {
      const p = correr('--nombre', 'Gastón Ríos', '--trato', como, '--meta', 'Llenar la agenda', '--va', '3 de 20');
      assert.equal(armarSaludo(raiz).split('\n').at(-1), ayuda);
      assert.equal(enSuTrato(raiz, { es: 'Escoge', usted: 'Escoja', en: 'Choose' }), escoge);
      assert.equal(p.match(/Lo que \S+ lograr|\(\S+ 3 de 20\)/g).join(' '), quiere);
    }
  }));
