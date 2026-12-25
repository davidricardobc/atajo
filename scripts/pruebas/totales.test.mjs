// Pruebas de las cuentas de un borrador: la fila «Total» que se suma sola y las fórmulas que en un Word salen como cifras.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { crearKit, borrarKit, correr } from './ayuda.mjs';
import { conTotales, resuelta } from '../lib/totales.mjs';
import { hablarComo } from '../lib/idiomas.mjs';

const tabla = (t) =>
  t
    .trim()
    .split('\n')
    .map((l) => l.split('|').map((c) => c.trim()));
const ultima = (r) => r.filas.at(-1).join('|');

const COBROS = tabla(`
Paciente|Sesiones|Valor sesión|Total|Cobrado|Falta
Norma|8|$34.000|=B2*C2|$272.000|=D2-E2
Marta|6|$25.000|=B3*C3|$100.000|=D3-E3
Silvina|4|$34.000|=B4*C4|$102.000|=D4-E4
Total|||||`);

test('la fila «Total» vacía se suma sola, sin sumar lo que vale una sola', () => {
  assert.equal(ultima(conTotales(COBROS)), 'Total|=SUM(B2:B4)||=SUM(D2:D4)|=SUM(E2:E4)|=SUM(F2:F4)');
  // sin fórmulas también se sabe cuál es el precio de una: noches × valor da el total
  assert.equal(
    ultima(conTotales(tabla('Quién|Noches|Valor|Total\nVidal|3|75.000|225.000\nNeira|2|60.000|120.000\nTotal|||'))),
    'Total|=SUM(B2:B3)||=SUM(D2:D3)',
  );
  assert.equal(ultima(conTotales(tabla('Qué|Precio\nHarina|12.500\nQueso|34.900\nTotal|'))), 'Total|=SUM(B2:B3)');
});

test('un total que ya dice algo, un subtotal, una fecha, un porcentaje o un teléfono no se tocan', () => {
  for (const t of [
    'Qué|Precio\nHarina|12.500\nQueso|34.900\nTotal|47.000',
    'Qué|Precio\nHarina|12.500\nSubtotal|\nQueso|34.900\nTotal|',
    'Qué|Precio\nHarina|12.500\nQueso|34.900',
  ]) {
    const filas = tabla(t);
    assert.deepEqual(conTotales(filas).filas, filas);
  }
  assert.equal(
    ultima(
      conTotales(
        tabla(
          'Factura|Vence|Teléfono|IVA|Precio unitario|Valor\n101|2027-01-04|300 123 4567|19%|$500|$1.200\n102|2027-01-20|310 555 1212|19%|$800|$350\nTotal|||||',
        ),
      ),
    ),
    'Total|||||=SUM(F2:F3)',
  );
  const { filas, vacia } = conTotales(tabla('Quién|Color\nAna|azul\nLuis|rojo\nTotal|'));
  assert.deepEqual([filas.at(-1), vacia], [['Total', ''], 'Total'], 'no hay qué sumar: se dice');
});

test('en un Word no hay fórmulas: va la cifra, escrita como las demás de esa tabla', () => {
  const r = resuelta(COBROS);
  assert.deepEqual(
    r.filas.slice(1).map((f) => f.slice(3).join('|')),
    ['$272.000|$272.000|$0', '$150.000|$100.000|$50.000', '$136.000|$102.000|$34.000', '$558.000|$474.000|$84.000'],
  );
  assert.deepEqual(r.suma, ['Sesiones 18', 'Total $558.000', 'Cobrado $474.000', 'Falta $84.000']);
  const una = (t) => resuelta(tabla(t)).filas[1].at(-1);
  assert.equal(
    una('Vale|Pagó|Falta\n1.250,50 €|1.500 €|=A2-B2'),
    '-249,50 €',
    'el signo detrás, y una resta que da negativa',
  );
  assert.equal(una('Emitida|Vence\n2027-01-04|=A2+30'), '2027-02-03', 'una fecha más días es otra fecha');
  assert.equal(una('Entra|Sale|Noches\n2027-01-04|2027-01-09|=B2-A2'), '5', 'y una menos otra, días');
  assert.equal(una('Valor|Pagado|% pagado\n$1.428.000|$1.200.000|=B2/A2'), '84%');
  assert.equal(una('Valor|IVA|Con IVA\n$350.500|19%|=A2*(1+B2)'), '$417.095');
  assert.equal(una('Vence|Va\n0|=IF(A2=0,"al día","debe")'), 'al día');
  assert.equal(una('A|B\n2|=A2*1.5'), '3');
  hablarComo(true);
  try {
    assert.equal(
      ultima(resuelta(tabla('Person|Nights|Rate per night|Cost\nAnn|3|$81.50|=B2*C2\nBob|2|$81.50|=B3*C3\nTotal|||'))),
      'Total|5||$407.50',
    );
  } finally {
    hablarComo(false);
  }
});

test('lo que no se sabe resolver se deja como está y se dice', () => {
  const r = resuelta(tabla('A|B\n2|=NOEXISTE(A2)\n3|=B3+1'));
  assert.deepEqual(
    [r.filas[1][1], r.malas],
    ['=NOEXISTE(A2)', ['=B3+1']],
    'la primera no es una cuenta: es un texto; la segunda se llama a sí misma',
  );
});

test('entregar: el mismo borrador sale con fórmulas en Excel y con cifras en Word', () => {
  const raiz = crearKit({ conEspacio: true });
  try {
    const borrador = path.join(raiz, 'mis-cosas', 'proyectos', 'cobros', 'diciembre.md');
    fs.mkdirSync(path.dirname(borrador), { recursive: true });
    fs.writeFileSync(
      borrador,
      `# Cobros\n\n${COBROS.map((f, i) => `| ${f.join(' | ')} |${i ? '' : `\n|${'---|'.repeat(f.length)}`}`).join('\n')}\n`,
    );
    const hace = correr('entregar.mjs', {
      raiz,
      argumentos: ['mis-cosas/proyectos/cobros/diciembre.md', '--como', 'excel,word'],
      entorno: { ATAJO_ABRIR_SIMULAR: '1' },
    });
    assert.match(hace.salida, /=SUM\(F2:F4\) → 84000/);
    assert.match(
      hace.salida,
      /La fila «Total» se sumó sola: Sesiones 18 · Total \$558\.000 · Cobrado \$474\.000 · Falta \$84\.000\./,
    );
    const [word, excel] = ['.docx', '.xlsx'].map(
      (x) =>
        correr('bandeja.mjs', {
          raiz,
          argumentos: ['leer', `entregas/${fs.readdirSync(path.join(raiz, 'entregas')).find((f) => f.endsWith(x))}`],
        }).salida,
    );
    assert.match(word, /\| Total \| 18 \|\s*\| \$558\.000 \| \$474\.000 \| \$84\.000 \|/);
    assert.doesNotMatch(word, /=B2|=D2/);
    assert.match(excel, /\| Total \| 18 \|\s*\| 558000 \| 474000 \| 84000 \|/);
  } finally {
    borrarKit(raiz);
  }
});
