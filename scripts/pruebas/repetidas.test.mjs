// Pruebas de «la misma persona, dos veces en la lista»: se dice cuando hay con qué, y con hermanos, ventas o citas, callado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { borrarKit, correr, crearKit } from './ayuda.mjs';
import { noCuadra } from '../lib/cuadra.mjs';
import { casiElMismo } from '../lib/repetidas.mjs';

const tabla = (texto) => {
  const [titulos, ...cuerpo] = texto
    .trim()
    .split('\n')
    .map((l) => l.trim().split(';'));
  return { titulos, cuerpo };
};
const dice = (texto) =>
  noCuadra(tabla(texto), { ahora: new Date(2027, 0, 8, 8) })
    .filter((x) => x.otra)
    .map((x) => `${x.quien}: ${x.dice}`);
const NINOS =
  'NIÑO;quien paga;cel;sector;lo busco;cuota\nDariel Mota;Yudelka (mamá);809-555-0141;Los Prados;6:30;3500\nAshley Reyes;Rosanna (mamá);829-555-0112;Los Prados;6:35;3500\nAdrián Reyes (hno.);Rosanna (mamá);829-555-0112;Los Prados;6:35;1750\nEmely Santana;Julio (papá);849-555-0188;El Millón;6:42;3500\nLiam Castillo;Karina;849-555-0129;Arroyo Hondo;7:05;4000\nEmily Santana;Julio;849-555-0188;el millon;6:40;3500\nTOTAL mes;;;;;19750';

test('la misma niña escrita de dos maneras sale con lo que da el total sin repetirla; dos hermanos, no', () => {
  assert.deepEqual(dice(NINOS), [
    'Emely Santana y Emily Santana: tienen el mismo «cel» (849-555-0188): parece la misma persona, anotada dos veces. «TOTAL mes» dice 19.750 con las dos; con una sola son 16.250',
  ]);
  assert.deepEqual(
    dice(NINOS.replace('TOTAL mes;;;;;19750', 'Mía Rosario;Ana;809-555-0195;Piantini;7:15;3500')),
    [
      'Emely Santana y Emily Santana: tienen el mismo «cel» (849-555-0188): parece la misma persona, anotada dos veces. Al sumar «cuota» cuenta dos veces',
    ].map((x) => x.replace('Al sumar', 'al sumar')),
  );
  assert.deepEqual(
    dice(
      'Nombre;Apellido;Correo;Mesa\nAna;Ruiz;ana@example.com;1\nLuis;Mora;luis@example.com;2\nAna María;Ruiz;ANA@example.com;1\nRosa;Gil;rosa@example.com;3\nHugo;Paz;hugo@example.com;4',
    ),
    [
      'Ana Ruiz y Ana María Ruiz: tienen el mismo «Correo» (ANA@example.com): parece la misma persona, anotada dos veces. al sumar «Mesa» cuenta dos veces',
    ].map((x) => x.replace('. al sumar «Mesa» cuenta dos veces', '')),
    'el número de la mesa no es plata',
  );
  assert.deepEqual(
    dice(
      'cliente;whatsapp;ciudad\nFerretería El Tornillo;+57 300 555 0101;Cali\nPanadería Sol;300 555 0102;Cali\nferreteria el tornillo;3005550101;Cali\nMercado Uno;300 555 0103;Buga\nMercado Dos;300 555 0104;Buga',
    ).length,
    1,
    'con indicativo o sin él es el mismo celular',
  );
});

test('ante la duda, callado', () => {
  for (const [nada, por] of [
    [NINOS.replace('Emily Santana', 'Emilio Santana'), 'otro nombre'],
    [NINOS.replace('Emely Santana', 'Daniel Santana').replace('Emily Santana', 'Daniela Santana'), 'hermano y hermana'],
    [NINOS.replace('Emily Santana;Julio;849-555-0188', 'Emily Santana;Julio;849-555-0199'), 'otro celular'],
    [
      'fecha;cliente;celular;torta;valor\n2027-01-08;Ana Ruiz;300 555 0101;chocolate;95000\n2027-01-09;Luis Mora;300 555 0102;vainilla;80000\n2027-01-20;Ana Ruiz;300 555 0101;chocolate;95000\n2027-01-21;Rosa Gil;300 555 0103;limón;70000\n2027-01-22;Hugo Paz;300 555 0104;limón;70000\n2027-01-23;Olga Paz;300 555 0105;limón;70000',
      'dos pedidos de la misma señora',
    ],
    [
      'cliente;celular;torta;valor\nAna Ruiz;300 555 0101;chocolate;95000\nLuis Mora;300 555 0102;vainilla;80000\nAna Ruiz;300 555 0101;tres leches;60000\nRosa Gil;300 555 0103;limón;70000\nHugo Paz;300 555 0104;limón;70000',
      'sin fecha, pero es otra torta',
    ],
    [
      'nombre;teléfono\nAna Ruiz;4 555 0100\nLuis Mora;4 555 0100\nRosa Gil;4 555 0100\nHugo Paz;4 555 0100\nAna Ruis;4 555 0100\nOlga Paz;4 555 0100',
      'es el teléfono de la oficina',
    ],
    [
      'producto;código;precio\nTornillo 1/4;7702001;500\nTornillos 1/4;7702002;500\nTuerca;7702003;200\nArandela;7702004;100',
      'son cosas, con su código cada una',
    ],
  ])
    assert.deepEqual(dice(nada), [], por);
  assert.deepEqual(
    [
      ['Emely', 'Emily'],
      ['Mía Rosario', 'Mia Rosario'],
      ['Ashley Reyes', 'Ashly Reyes'],
      ['Jhon Díaz', 'John Díaz'],
      ['Lucía', 'Lucía Gómez'],
    ].map(([a, b]) => casiElMismo(a, b)),
    [true, true, true, true, true],
  );
  assert.deepEqual(
    [
      ['Luis', 'Luisa'],
      ['Mario Paz', 'María Paz'],
      ['Jon Reyes', 'Ian Reyes'],
      ['María José', 'María Fernanda'],
      ['Juan', 'José'],
    ].map(([a, b]) => casiElMismo(a, b)),
    [false, false, false, false, false],
  );
});

test('en la suma dice cuánto da con una sola; si son dos, lo dice ella una vez y no vuelve a salir', (t) => {
  const raiz = crearKit();
  t.after(() => borrarKit(raiz));
  fs.mkdirSync(path.join(raiz, 'bandeja'), { recursive: true });
  fs.writeFileSync(path.join(raiz, 'bandeja', 'niños.csv'), NINOS);
  const bandeja = (...argumentos) => {
    const r = correr('bandeja.mjs', { raiz, argumentos });
    return r.salida + r.error;
  };
  assert.match(
    bandeja('cuenta', 'niños', '--suma', 'cuota'),
    /Suma de «cuota»: 19\.750.*está dos veces: Emely Santana y Emily Santana: .*Contando una sola, la suma es 16\.250\. Pregúntale si es la misma\./s,
  );
  assert.doesNotMatch(
    bandeja('cuenta', 'niños', '--suma', 'cuota', '--donde', 'sector=Los Prados'),
    /dos veces/,
    'en esa suma no entra',
  );
  assert.match(bandeja('leer', 'niños'), /Ojo, está dos veces:\n- Emely Santana y Emily Santana/);
  const inicio = () => correr('sesion-inicio.mjs', { raiz, entrada: {} }).salida;
  assert.match(inicio(), /Está dos veces en la lista: Emely Santana y Emily Santana: .*cuéntala una sola vez/);
  assert.match(bandeja('cuadra', '--bien', 'emely'), /no se le vuelve a decir: Emely Santana y Emily Santana/);
  assert.doesNotMatch(inicio() + bandeja('leer', 'niños') + bandeja('cuenta', 'niños', '--suma', 'cuota'), /dos veces/);
  assert.match(
    inicio(),
    /Son dos personas, no la misma: Emely Santana y Emily Santana/,
    'y queda anotado, para que no lo vuelva a preguntar',
  );
});
