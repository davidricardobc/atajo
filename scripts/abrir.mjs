#!/usr/bin/env node
// Abre un archivo, una carpeta de la persona o una dirección web con el programa por defecto del computador.
//
// Uso:
//   node scripts/abrir.mjs 'entregas/Menú - Panadería Trigal.pdf'
//   node scripts/abrir.mjs bandeja                         la carpeta a la vista, para arrastrar algo adentro
//   node scripts/abrir.mjs https://github.com/davidricardobc/atajo
//   node scripts/abrir.mjs celular                         la ventana que deja escribirle a Atajo desde la app de Claude
//   node scripts/abrir.mjs entregas/calculadora.html --si  una página que corre un programa: la guardia se lo pregunta a la persona
//
// Solo abre direcciones http o https y archivos que se pueden ver (páginas, textos, PDF, imágenes). Word, Excel y PowerPoint,
// solo los de entregas/, que los hizo Atajo: uno de otra persona puede traer algo adentro y lo abre ella.
// No abre direcciones con usuario: http://localhost:x@otra.com parece de este computador y lleva a otra.com.
// Una página que corre un programa o llama a internet podría mandar afuera lo que dice con solo abrirla: esa pide --si.
// Nunca abre programas ni accesos directos (.exe, .bat, .lnk...): abrirlos sería ejecutarlos.
// Con ATAJO_ABRIR_SIMULAR=1 dice qué abriría sin abrir nada (para pruebas).

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ayudaSiLaPiden, encontrarRaiz, rutaRelativa } from './lib/comun.mjs';
import { EN_LA_RAIZ, porDentro } from './lib/lugares.mjs';
import { abrirYa, pedirPantalla } from './lib/abrir.mjs';
import { archivoQuieto } from './lib/pagina-quieta.mjs';
import { pasarAlCelular } from './lib/hablar.mjs';
import { di } from './lib/idiomas.mjs';

const SE_PUEDEN_VER = new Set([
  '.html',
  '.htm',
  '.md',
  '.txt',
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.svg',
  '.csv',
]);

ayudaSiLaPiden();
encontrarRaiz([process.cwd()]); // para que todo salga en su idioma
const [objetivo] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
if (!objetivo) {
  console.error(
    di(
      'Falta qué abrir. Uso: node scripts/abrir.mjs <archivo o dirección web>',
      'What to open is missing. Use: node scripts/abrir.mjs <file or web address>',
    ),
  );
  process.exit(1);
}

try {
  pedirPantalla();
} catch (e) {
  console.error(di(`No pude: ${e.message}`, `I couldn't: ${e.message}`));
  process.exit(1);
}

if (objetivo === 'celular') {
  const raiz = encontrarRaiz([process.cwd()]);
  if (!raiz || !(await pasarAlCelular(raiz))) {
    console.error(
      di(
        'No pude abrir la ventana. Que abra Atajo y escriba /remote-control: ahí sale un cuadro para la cámara.',
        "I couldn't open the window. Have them open Atajo and type /remote-control: a square for the camera shows up there.",
      ),
    );
    process.exit(1);
  }
  console.log(
    di(
      `Se abrió otra ventana. Dile estos pasos, de a uno si hace falta:
1. En el celular, la app Claude con la misma cuenta de este computador (se baja en claude.ai/mobile).
2. En la ventana nueva, si pregunta "Enable Remote Control?", escribir y, y Enter. Se queda abierta, y el computador prendido.
3. En la app: Code, y escoger Atajo.
Solo entra quien tenga su cuenta de Claude.`,
      `Another window opened. Tell the person these steps, one at a time if needed:
1. On their phone, open the Claude app with the same account as this computer (get it at claude.ai/mobile).
2. In the new window, if it asks "Enable Remote Control?", type y and press Enter. Leave it open and keep the computer on.
3. In the app: Code, then pick Atajo.
Only someone with their Claude account can get in.`,
    ),
  );
  process.exit(0);
}

let destino;
if (/^https?:\/\//i.test(objetivo)) {
  let direccion;
  try {
    direccion = new URL(objetivo);
  } catch {
    /* se dice abajo */
  }
  if (!direccion || direccion.username || direccion.password) {
    console.error(
      di(
        `No abro esa dirección: ${direccion ? `trae un usuario y en realidad lleva a ${direccion.host}` : 'está mal escrita'}`,
        `I won't open that address: ${direccion ? `it includes a username and really goes to ${direccion.host}` : "it's written wrong"}`,
      ),
    );
    process.exit(1);
  }
  destino = objetivo;
} else {
  const ruta = path.resolve(objetivo);
  const raiz = encontrarRaiz([process.cwd()]);
  const esCarpeta = fs.existsSync(ruta) && fs.statSync(ruta).isDirectory();
  const deEllas =
    raiz &&
    EN_LA_RAIZ.includes(
      rutaRelativa(fs.realpathSync(raiz), fs.existsSync(ruta) ? fs.realpathSync(ruta) : ruta).split('/')[0],
    );
  if (esCarpeta && !deEllas) {
    console.error(
      di(
        'Solo abro las carpetas de la persona: bandeja, entregas y mis-cosas.',
        "I only open the person's folders: inbox, deliverables, and my-stuff.",
      ),
    );
    process.exit(1);
  }
  if (!esCarpeta && (!fs.existsSync(ruta) || !fs.statSync(ruta).isFile())) {
    console.error(di(`No existe o no es un archivo: ${ruta}`, `It doesn't exist or isn't a file: ${ruta}`));
    process.exit(1);
  }
  const extension = path.extname(ruta).toLowerCase();
  const suyo =
    ['.docx', '.xlsx', '.pptx'].includes(extension) &&
    raiz &&
    porDentro(rutaRelativa(raiz, fs.realpathSync(ruta))).startsWith('entregas/');
  if (!esCarpeta && !SE_PUEDEN_VER.has(extension) && !suyo) {
    console.error(
      di(
        `No abro archivos "${extension || 'sin extensión'}". Solo: ${[...SE_PUEDEN_VER].join(', ')}`,
        `I don't open "${extension || 'no extension'}" files. Only: ${[...SE_PUEDEN_VER].join(', ')}`,
      ),
    );
    process.exit(1);
  }
  if (!esCarpeta && !archivoQuieto(ruta) && !process.argv.includes('--si')) {
    console.error(
      di(
        'No la abrí: esa página corre un programa o llama a internet, y con solo abrirla podría mandar afuera lo que dice. Si la hiciste así porque la persona lo pidió, repite con --si: le sale una pregunta. Si no, quítale eso.',
        "I didn't open it: that page runs a program or calls the internet, and just opening it could send out what it says. If you made it that way because the person asked, run this again with --si: they get a question. If not, take that part out.",
      ),
    );
    process.exit(1);
  }
  destino = pathToFileURL(ruta).href;
}

if (!(await abrirYa(destino))) {
  console.error(
    di(`No pude abrirlo solo. Ábrelo a mano: ${destino}`, `I couldn't open it by myself. Open it by hand: ${destino}`),
  );
  process.exit(1);
}
if (process.env.ATAJO_ABRIR_SIMULAR !== '1') console.log(di(`Abierto: ${destino}`, `Opened: ${destino}`));
