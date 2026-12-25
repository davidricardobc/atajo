// Pruebas de lo que queda en el diario sin que nadie lo escriba, y de lo que Claude sabe de eso al volver.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { borrarKit, correr, crearKit } from './ayuda.mjs';
import { anotar, deshacer, leerOpciones } from '../anotar.mjs';
import { anotarOferta, armarInicio } from '../lib/inicio.mjs';
import { dejarRastro, loAnotadoDe, loUltimo } from '../lib/rastro.mjs';

function conKit(hacer) {
  const raiz = crearKit();
  const poner = (rel, texto) => {
    fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
    fs.writeFileSync(path.join(raiz, rel), texto);
  };
  try {
    hacer(raiz, poner);
  } finally {
    borrarKit(raiz);
  }
}
const lineas = (raiz) => loUltimo(raiz, 20)?.lineas ?? [];

test('corregir, guardar y entregar quedan en el diario solos, con lo que cambió', () =>
  conKit((raiz, poner) => {
    poner('bandeja/precios.csv', 'producto,precio\npechuga,15600\nmuslo,9800\n');
    poner('bandeja/notas.txt', 'Norma vive en Pasco 1180\n');
    poner('bandeja/recibo.txt', 'Pagado\n');
    poner(
      'mis-cosas/proyectos/cobros/cobros.md',
      '# Cobros de diciembre\n\n| Quién | Debe |\n|---|---|\n| Marta | 50.000 |\n',
    );
    const bandeja = (...argumentos) => {
      const r = correr('bandeja.mjs', { raiz, argumentos });
      assert.equal(r.codigo, 0, r.error);
    };
    bandeja('corregir', 'precios.csv', '--donde', 'producto=pechuga', '--pon', 'precio=16800');
    bandeja('corregir', 'precios.csv', '--nueva', '--pon', 'producto=alas', '--pon', 'precio=7000');
    bandeja('corregir', 'notas.txt', '--antes', 'Pasco 1180', '--ahora', 'Mendoza 2450 4to B');
    bandeja('pasar', 'recibo.txt', '--a', 'clientes/norma');
    const e = correr('entregar.mjs', {
      raiz,
      argumentos: ['mis-cosas/proyectos/cobros/cobros.md', '--como', 'excel', '--sin-abrir'],
    });
    assert.equal(e.codigo, 0, e.error);
    assert.deepEqual(
      lineas(raiz).map((l) => l.replace(/\d{4}-\d{2}-\d{2}/g, 'HOY')),
      [
        'Corregido en «precios.csv»: pechuga · precio: 15600 → 16800',
        'Fila nueva en «precios.csv»: producto: alas, precio: 7000',
        'Corregido en «notas.txt»: Pasco 1180 → Mendoza 2450 4to B',
        '«recibo.txt» quedó en mis-cosas/clientes/norma/recibo.txt',
        'Quedó listo «Cobros de diciembre»: entregas/Cobros.xlsx',
      ],
    );
    assert.match(
      armarInicio(raiz),
      /Documentos terminados, en `entregas\/`: `Cobros\.xlsx` \(su borrador: mis-cosas\/proyectos\/cobros\/cobros\.md\)\./,
      'para no buscarlo cuando lo pida',
    );
    bandeja('ver');
    correr('entregar.mjs', {
      raiz,
      argumentos: ['mis-cosas/proyectos/cobros/cobros.md', '--como', 'excel', '--sin-abrir'],
    });
    assert.equal(lineas(raiz).length, 5, 'mirar no deja rastro, y el mismo documento no se cuenta dos veces');
  }));

test('al leer una tabla, sale lo que ya se anotó de quienes están ahí: lo que decidió el lunes no se le vuelve a preguntar', () =>
  conKit((raiz, poner) => {
    poner(
      'bandeja/reservas.csv',
      'nombre;cabaña;precio\nFamilia Oyarzún;2;95.000\nFamilia Cárcamo;5;80.000\nPareja Soto;1;80.000\nJuan Pérez;3;80.000\nAna Pérez;4;80.000\nLuis Pérez;6;80.000\n',
    );
    const el = (dia, que) => dejarRastro(raiz, que, { ahora: new Date(2027, 0, dia, 9) });
    el(4, 'Oyarzún pasa a la cabaña 5 y mantiene su precio. Falta avisarles');
    el(4, 'Corregido en «reservas.csv»: Familia Oyarzún · cabaña: 5 → 2');
    el(5, 'Los Pérez preguntaron por el perro');
    el(6, 'Compró leña para la familia');
    const lee = (...a) => {
      const l = loAnotadoDe(
        raiz,
        a,
        ['Familia Oyarzún', 'Familia Cárcamo', 'Pareja Soto', 'Juan Pérez', 'Ana Pérez', 'Luis Pérez'],
        { ahora: new Date(2027, 0, 8) },
      );
      return l;
    };
    assert.deepEqual(
      lee('Familia Oyarzún'),
      ['(2027-01-04) Oyarzún pasa a la cabaña 5 y mantiene su precio. Falta avisarles'],
      'lo que se corrigió ya está en la tabla',
    );
    assert.deepEqual(lee('Familia Cárcamo'), [], '«familia» no señala a nadie');
    assert.deepEqual(lee('Juan Pérez'), [], 'hay tres Pérez: no se sabe de cuál es');
    assert.deepEqual(
      loAnotadoDe(raiz, ['Familia Oyarzún'], undefined, { ahora: new Date(2027, 5, 1) }),
      [],
      'a los meses ya no viene al caso',
    );
  }));

test('deshacer una anotación quita lo suyo del diario y deja lo que puso otro programa', () =>
  conKit((raiz) => {
    const antes = fs.readFileSync(path.join(raiz, 'mis-cosas/bitacora/pendientes.md'), 'utf8');
    dejarRastro(raiz, 'Se guardó: uno.md');
    anotar(raiz, leerOpciones(['Norma pagó', '--cola', 'Llevarle el recibo']));
    dejarRastro(raiz, 'Quedó listo «Recibo»: entregas/recibo.docx');
    assert.deepEqual(
      lineas(raiz).filter((l) => !/^Pasa de/.test(l)),
      ['Se guardó: uno.md', 'Norma pagó', 'Quedó listo «Recibo»: entregas/recibo.docx'],
    );
    assert.match(deshacer(raiz), /^Deshecha/);
    assert.deepEqual(lineas(raiz), ['Se guardó: uno.md', 'Quedó listo «Recibo»: entregas/recibo.docx']);
    assert.equal(fs.readFileSync(path.join(raiz, 'mis-cosas/bitacora/pendientes.md'), 'utf8'), antes);
  }));

test('al volver, Claude sabe lo último que pasó; y ofrece armar la semana una vez, no en cada conversación', () =>
  conKit((raiz) => {
    const lunes = new Date(2027, 0, 4, 8);
    for (const [k, que] of ['Uno', 'Dos', 'Tres', 'Cuatro'].entries())
      dejarRastro(raiz, que, { ahora: new Date(2027, 0, 4, 9, k) });
    const martes = new Date(2027, 0, 5, 8);
    assert.match(
      armarInicio(raiz, { ahora: martes }),
      /## Lo último que pasó \(2027-01-04\)\n- Dos\n- Tres\n- Cuatro\n/,
    );
    const ofrece = (ahora) => /ofrécele armar su semana/.test(armarInicio(raiz, { ahora }));
    fs.writeFileSync(path.join(raiz, 'mis-cosas/perfil/prioridades.md'), '# Prioridades\n');
    assert.equal(ofrece(lunes), true);
    anotarOferta(raiz, lunes);
    assert.deepEqual([martes, new Date(2027, 0, 8, 8), new Date(2027, 0, 12, 8)].map(ofrece), [false, false, true]);
  }));
