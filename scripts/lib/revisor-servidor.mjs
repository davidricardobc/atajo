// Servidor local del revisor. Solo Node, sin dependencias.
//
// Las defensas comunes (solo 127.0.0.1, Host, Origin, CSP) están en servidor-local.mjs. Las de aquí:
// - Los archivos se piden por id de pieza, nunca por ruta; la ruta sale de lote.json y no puede
//   salir de la carpeta del lote. Las páginas y SVG del lote se sirven en sandbox, sin scripts.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  leerLote,
  leerRevision,
  limpiarRevision,
  guardarRevision,
  rutaDentro,
  todasLasPiezas,
} from './revisor-lote.mjs';
import { textos } from './revisor-textos.mjs';
import { CABECERAS, crearServidorLocal, enviarJson, estaticosDe } from './servidor-local.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

// Lo único que se sirve del kit: una lista fija, sin rutas que vengan de la petición.
const ESTATICOS = {
  ...estaticosDe('revisor'),
  '/md.js': [path.join(AQUI, 'revisor-md.mjs'), 'text/javascript; charset=utf-8'],
};

const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.pdf': 'application/pdf',
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
};

const CSP_SANDBOX = "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'; frame-ancestors 'self'";
const CSP_ARCHIVO = "default-src 'none'; frame-ancestors 'self'";

/**
 * Crea el servidor de un lote (sin escuchar todavía). carpeta: la del lote. idioma: es o en.
 */
export function crearServidor({ carpeta, idioma = 'es' }) {
  const lote = () => leerLote(carpeta, { idioma });
  return crearServidorLocal({
    estaticos: ESTATICOS,
    publicar: {
      '/api/revision': (datos) => {
        const { guardado, nota_general, piezas } = guardarRevision(carpeta, lote(), datos, { idioma });
        return { ok: true, guardado, revision: { nota_general, piezas } };
      },
    },
    leer(ruta, res) {
      if (ruta === '/api/lote') {
        const l = lote();
        const revision = limpiarRevision(leerRevision(carpeta), l);
        enviarJson(res, 200, {
          titulo: l.titulo,
          grupos: l.grupos,
          problemas: l.problemas,
          revision,
          idioma,
          textos: textos(idioma),
        });
        return true;
      }
      const pedido = /^\/archivo\/([a-z0-9][a-z0-9-]{0,89})$/.exec(ruta);
      if (!pedido) return false;
      let l;
      try {
        l = lote();
      } catch {
        return false;
      }
      const pieza = todasLasPiezas(l).find((p) => p.id === pedido[1]);
      const real = pieza && pieza.archivo ? rutaDentro(carpeta, pieza.archivo) : null;
      const ext = real ? path.extname(real).toLowerCase() : '';
      if (!MIME[ext]) return false;
      const csp = ['.svg', '.html', '.htm'].includes(ext)
        ? CSP_SANDBOX
        : ext === '.pdf'
          ? "frame-ancestors 'self'"
          : CSP_ARCHIVO;
      res.writeHead(200, {
        ...CABECERAS,
        'Content-Type': MIME[ext],
        'Content-Length': fs.statSync(real).size,
        'Content-Security-Policy': csp,
        'Content-Disposition': 'inline',
      });
      fs.createReadStream(real)
        .on('error', () => res.destroy())
        .pipe(res);
      return true;
    },
  });
}
