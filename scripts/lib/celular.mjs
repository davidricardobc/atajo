// Del computador al celular: una página con un cuadro QR. La persona apunta la cámara y se abre su WhatsApp o su calendario
// con todo escrito. No hay que conectar nada, y lo que dice el cuadro no pasa por ningún servidor de Atajo.
//
// La página es un archivo local sin programas ni nada de internet (su CSP no los deja).

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { comoTrazo, qr } from './qr.mjs';
import { di } from './idiomas.mjs';
import { trato } from './persona.mjs';
import { deVos } from './voseo.mjs';

const HASTA = 25; // más grande que esto, desde una pantalla, a la cámara le cuesta
const escapar = (t) =>
  String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** El cuadro de un texto como SVG: { lado, d }. Lanza un error si es muy largo para una cámara. */
export function cuadro(texto) {
  try {
    return comoTrazo(qr(texto, { hasta: HASTA }));
  } catch {
    throw new Error(
      di(
        'es muy largo para pasarlo con la cámara. Más corto cabe; si no, por correo llega completo',
        "it's too long to send through the camera. A shorter one fits; if not, send it to your own email",
      ),
    );
  }
}

export const TEXTOS_CELULAR = {
  es: {
    titulo: 'Pásalo a tu celular',
    pasos: [
      'Abre la <b>cámara</b> del celular, como para tomar una foto.',
      'Apúntala al cuadro. Sale un aviso o un enlace: <b>tócalo</b>.',
    ],
    android: 'Android',
    iphone: 'iPhone',
    van: (k, n) => `${k} de ${n}`,
    antes: '← Anterior',
    sigue: 'Ya lo guardé, sigue →',
    pie: 'Este cuadro se hizo en tu computador. Si lo cierras, no pasa nada: pídelo otra vez.',
  },
  usted: {
    titulo: 'Páselo a su celular',
    pasos: [
      'Abra la <b>cámara</b> del celular, como para tomar una foto.',
      'Apúntela al cuadro. Sale un aviso o un enlace: <b>tóquelo</b>.',
    ],
    android: 'Android',
    iphone: 'iPhone',
    van: (k, n) => `${k} de ${n}`,
    antes: '← Anterior',
    sigue: 'Ya lo guardé, sigue →',
    pie: 'Este cuadro se hizo en su computador. Si lo cierra, no pasa nada: pídalo otra vez.',
  },
  en: {
    titulo: 'Send it to your phone',
    pasos: [
      'Open the <b>camera</b> on your phone, as if to take a picture.',
      'Point it at the square. A notice or a link comes up: <b>tap it</b>.',
    ],
    android: 'Android',
    iphone: 'iPhone',
    van: (k, n) => `${k} of ${n}`,
    antes: '← Back',
    sigue: 'Got it, next →',
    pie: 'This square was made on your computer. If you close it, nothing is lost: just ask again.',
  },
};

const ESTILO = `
:root { color-scheme: light dark; --fondo: #f6f4ef; --hoja: #fff; --letra: #14171d; --suave: #5b5f68; --linea: #dcd8ce; --verde: #0b7a53; }
@media (prefers-color-scheme: dark) { :root { --fondo: #0e1117; --hoja: #141922; --letra: #f3efe6; --suave: #b6b3aa; --linea: #2c3440; --verde: #3fd29a; } }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: var(--fondo); color: var(--letra); font: 18px/1.5 "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, sans-serif; }
main { display: none; grid-template-columns: minmax(280px, 480px) minmax(280px, 380px); gap: 28px 48px; align-items: center; max-width: 960px; }
.cuadro { background: #fff; border-radius: 20px; padding: 8px; box-shadow: 0 12px 40px #0002; }
.cuadro svg { display: block; width: 100%; height: auto; }
h1 { margin: 0 0 14px; font-size: 32px; line-height: 1.15; letter-spacing: -.01em; }
ol { margin: 0 0 18px; padding-left: 24px; }
li { margin: 0 0 8px; }
.que { border-top: 1px solid var(--linea); padding-top: 16px; }
.que p { margin: 0 0 8px; }
blockquote { margin: 0; padding: 12px 16px; background: var(--hoja); border: 1px solid var(--linea); border-radius: 12px; white-space: pre-line; overflow-wrap: anywhere; font-size: 16px; max-height: 220px; overflow: auto; }
small { display: block; margin-top: 18px; color: var(--suave); font-size: 14px; }
.cual { display: flex; gap: 8px; margin: 0 0 14px; }
input { position: absolute; opacity: 0; }
.cual label { border: 1px solid var(--linea); border-radius: 999px; padding: 6px 18px; cursor: pointer; font-size: 16px; }
.van { margin: 0 0 4px; color: var(--verde); font-weight: 600; }
.mover { margin: 18px 0 0; }
.sigue { background: var(--verde); border-color: var(--verde) !important; color: var(--fondo); font-weight: 600; }
#a:checked ~ main label[for=a], #b:checked ~ main label[for=b] { border-color: var(--verde); color: var(--verde); font-weight: 600; }
#a:focus-visible ~ main label[for=a], #b:focus-visible ~ main label[for=b] { outline: 3px solid var(--verde); outline-offset: 2px; }
#a:checked ~ main .b, #b:checked ~ main .a { display: none; }
@media (max-width: 760px) { main { grid-template-columns: 1fr; } }
`;

/**
 * Escribe la página y devuelve su dirección. `cosas`: [{ destino, dos, abre, texto }], una por cuadro; si son varias, se pasan con Siguiente.
 * `dos` es el mismo recordatorio para iPhone, que lee el evento directo del cuadro.
 */
export function paginaCelular(raiz, cosas, { como = 'es', primero = 'android' } = {}) {
  const t = como === 'es' && trato(raiz).vos ? deVos(TEXTOS_CELULAR.es) : TEXTOS_CELULAR[como];
  const n = cosas.length;
  const dibujo = (d, clase) => {
    const { lado, d: trazo } = cuadro(d);
    return `<div class="cuadro ${clase}"><svg viewBox="0 0 ${lado} ${lado}" shape-rendering="crispEdges" role="img" aria-label="QR"><path fill="#000" d="${trazo}"/></svg></div>`;
  };
  const paso = ({ destino, dos, abre, texto }, k) => `<main class="p${k}">
<div>${dibujo(destino, dos ? 'a' : '')}${dos ? dibujo(dos, 'b') : ''}</div>
<div>${n > 1 ? `<p class="van">${t.van(k + 1, n)}</p>` : ''}<h1>${t.titulo}</h1>${dos ? `<div class="cual"><label for="a">${t.android}</label><label for="b">${t.iphone}</label></div>` : ''}<ol>${t.pasos.map((p) => `<li>${p}</li>`).join('')}</ol>
<div class="que"><p>${escapar(abre)}</p>${texto ? `<blockquote>${escapar(texto)}</blockquote>` : ''}</div>${n > 1 ? `<div class="cual mover">${k ? `<label for="p${k - 1}">${t.antes}</label>` : ''}${k < n - 1 ? `<label class="sigue" for="p${k + 1}">${t.sigue}</label>` : ''}</div>` : ''}<small>${t.pie}</small></div>
</main>`;
  const marca = (nombre, id, puesta) => `<input type="radio" name="${nombre}" id="${id}"${puesta ? ' checked' : ''}>`;
  const html = `<!doctype html>
<html lang="${como === 'en' ? 'en' : 'es'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><meta name="referrer" content="no-referrer">
<title>${t.titulo}</title><style>${ESTILO}${cosas.map((_, k) => `#p${k}:checked ~ .p${k}`).join(', ')} { display: grid; }
</style></head><body><div>
${marca('cual', 'a', primero !== 'iphone')}${marca('cual', 'b', primero === 'iphone')}${cosas.map((_, k) => marca('paso', `p${k}`, !k)).join('')}
${cosas.map(paso).join('\n')}
</div></body></html>
`;
  const ruta = path.join(raiz, '.atajo', 'celular.html');
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, html, 'utf8');
  return pathToFileURL(ruta).href;
}
