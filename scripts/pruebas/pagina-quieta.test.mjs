// Pruebas de lib/pagina-quieta.mjs: qué página se puede abrir sin preguntar. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { carpetaTemporal } from './ayuda.mjs';
import { archivoQuieto, esQuieta } from '../lib/pagina-quieta.mjs';
import { aPagina } from '../lib/documento-html.mjs';
import { leerDocumento } from '../lib/documento.mjs';

test('una página que corre algo o llama a internet no pasa por quieta, aunque lo disimule', () => {
  for (const x of [
    '<script>1</script>',
    '<SCRIPT src=x>',
    '<x:script xmlns:x="http://www.w3.org/2000/svg">1</x:script>',
    '<svg/onload=x()>',
    '<body onload="x()">',
    '<a href="javascript:x()">',
    '<a href="x" ping="https://e.co">',
    '<img src="https://e.co/?d=1">',
    "<img src='//e.co/x'>",
    '<img src=https://e.co>',
    '<img src="&#104;ttps://e.co">',
    '<img src="https&colon;//e.co">',
    '<img src="ht\ntps://e.co">',
    '<img src="\\\\equipo\\x.png">',
    '<img src="file://equipo/x.png">',
    '<img srcset="a.png 1x, https://e.co/b.png 2x">',
    '<img x=" src=\'" src="https://e.co/x">',
    '<meta http-equiv="refresh" content="0;url=https://e.co">',
    '<link rel="stylesheet" href="otro.css">',
    '<link rel=preconnect href=https://e.co>',
    '<iframe src="x.html">',
    '<iframe srcdoc="x">',
    '<object data="x">',
    '<form action="https://e.co">',
    '<base href="https://e.co">',
    '<video poster="https://e.co">',
    '<table background="https://e.co">',
    '<style>@import "https://e.co/x.css"</style>',
    '<style>a{background:url(https://e.co/x)}</style>',
    '<style>a{background:\\75rl(https://e.co)}</style>',
    '<style>a{background:image-set("https://e.co/x" 1x)}</style>',
    '<p style="background:url(//e.co/x)">',
    '<p style="background:&#117;rl(https://e.co)">',
    '<svg><image href="https://e.co/x.png"/></svg>',
    '<svg><image x="<a " href="https://e.co/x.png"/></svg>',
    '<svg><use xlink:href="https://e.co/x.svg#a"/></svg>',
    '<svg><animate attributeName="href" to="https://e.co"/></svg>',
    '<?xml-stylesheet href="https://e.co/x.xsl"?>',
    '<!DOCTYPE x [<!ENTITY a "b">]>',
    '<title><!--</title><script>1</script>-->',
    '<title><a b="</title><img src=https://e.co/x>">',
  ])
    assert.equal(esQuieta(x), false, x);
});

test('lo que solo se lee sí: enlaces, fotos de adentro y los documentos que hace Atajo', () => {
  for (const x of [
    '<p>Hola</p>',
    '<a href="https://empresa.co">Mi página</a>',
    "<a class='x' href='mailto:ana@x.co'>Ana</a>",
    '<img src="data:image/png;base64,AAAA">',
    '<img src="foto.png">',
    '<p>Va el lunes: 3 // 4 &lt;script&gt;</p>',
    '<link rel="icon" href="data:image/svg+xml,x">',
    '<style>a{background:url(data:image/png;base64,AA)} @media print{a{color:red}}</style>',
    '<style>a{background:url("data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\'/>")}</style>',
    '<svg xmlns="http://www.w3.org/2000/svg"><use href="#a"/></svg><a href="https://x.co">y</a>',
    '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'">',
    aPagina(
      leerDocumento(
        '# Cotización\n\nHola **Ana**, mira [mi página](https://empresa.co).\n\n![foto](https://e.co/x.png)\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n- [ ] uno\n\n> cita\n',
      ),
    ),
  ])
    assert.equal(esQuieta(x), true, x);
});

test('de un archivo: un PDF o una foto pasan; una página se lee, también si viene en UTF-16', () => {
  const base = carpetaTemporal();
  try {
    const poner = (nombre, datos) => {
      const r = path.join(base, nombre);
      fs.writeFileSync(r, datos);
      return r;
    };
    assert.deepEqual(
      [
        poner('a.pdf', '<script>'),
        poner('a.html', '<p>Hola</p>'),
        poner('b.html', '<script>1</script>'),
        poner('c.htm', Buffer.from('\ufeff<script>1</script>', 'utf16le')),
        poner('d.svg', '<svg onload="x()"/>'),
        poner('e.svgz', 'x'),
      ].map(archivoQuieto),
      [true, true, false, false, false, false],
    );
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
