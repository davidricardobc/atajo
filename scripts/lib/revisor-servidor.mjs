// Servidor local del revisor. Solo Node, sin dependencias.
//
// Defensas (cada una tiene prueba en scripts/pruebas/revisor.test.mjs):
// - Escucha solo en 127.0.0.1.
// - Rechaza cualquier cabecera Host que no sea 127.0.0.1, localhost o [::1] con su puerto (rebinding de DNS).
// - Los POST exigen Origin del mismo servidor y cuerpo JSON (otra página no puede guardar marcas).
// - Los archivos se piden por id de pieza, nunca por ruta; la ruta sale de lote.json y no puede
//   salir de la carpeta del lote. Las páginas y SVG del lote se sirven en sandbox, sin scripts.
// - La página no tiene scripts en línea y su CSP no los permite: aunque un texto se colara sin
//   escapar, no correría.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerLote, leerRevision, limpiarRevision, guardarRevision, rutaDentro, todasLasPiezas } from './revisor-lote.mjs';
import { textos } from './revisor-textos.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const KIT = path.resolve(AQUI, '..', '..');
const PLANTILLA = path.join(KIT, 'plantillas', 'revisor');
const MAX_CUERPO = 1024 * 1024;

// Lo único que se sirve del kit: una lista fija, sin rutas que vengan de la petición.
const ESTATICOS = {
  '/': [path.join(PLANTILLA, 'pagina.html'), 'text/html; charset=utf-8'],
  '/pagina.css': [path.join(PLANTILLA, 'pagina.css'), 'text/css; charset=utf-8'],
  '/pagina.js': [path.join(PLANTILLA, 'pagina.js'), 'text/javascript; charset=utf-8'],
  '/md.js': [path.join(AQUI, 'revisor-md.mjs'), 'text/javascript; charset=utf-8'],
  '/favicon.svg': [path.join(KIT, 'plantillas', 'red', 'identidad', 'favicon.svg'), 'image/svg+xml'],
  '/fuentes/titulos.woff2': [path.join(KIT, 'plantillas', 'red', 'fuentes', 'bricolage-grotesque-subset.woff2'), 'font/woff2'],
  '/fuentes/mono.woff2': [path.join(KIT, 'plantillas', 'red', 'fuentes', 'geist-mono-subset.woff2'), 'font/woff2'],
};

const MIME = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
  '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.pdf': 'application/pdf', '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
};

export const CSP_PAGINA = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "media-src 'self'",
  "font-src 'self'", "connect-src 'self'", "frame-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');
const CSP_SANDBOX = "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'; frame-ancestors 'self'";
const CSP_ARCHIVO = "default-src 'none'; frame-ancestors 'self'";

const BASE = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

/** Host aceptado: 127.0.0.1, localhost o [::1], con el puerto exacto del servidor. */
export function hostPermitido(host, puerto) {
  const h = String(host || '').toLowerCase();
  return [`127.0.0.1:${puerto}`, `localhost:${puerto}`, `[::1]:${puerto}`].includes(h);
}

/** Origin aceptado para un POST: el del propio servidor. */
export function origenPermitido(origen, puerto) {
  return [`http://127.0.0.1:${puerto}`, `http://localhost:${puerto}`, `http://[::1]:${puerto}`].includes(String(origen || '').toLowerCase());
}

function enviar(res, codigo, tipo, cuerpo, extra = {}) {
  const datos = Buffer.isBuffer(cuerpo) ? cuerpo : Buffer.from(String(cuerpo), 'utf8');
  res.writeHead(codigo, { ...BASE, 'Content-Type': tipo, 'Content-Length': datos.length, ...extra });
  res.end(datos);
}
const enviarJson = (res, codigo, objeto) => enviar(res, codigo, 'application/json; charset=utf-8', JSON.stringify(objeto));
const enviarTexto = (res, codigo, texto) => enviar(res, codigo, 'text/plain; charset=utf-8', texto);

function leerCuerpo(req) {
  return new Promise((resolver, rechazar) => {
    const partes = [];
    let total = 0;
    req.on('data', (parte) => {
      total += parte.length;
      if (total > MAX_CUERPO) { rechazar(Object.assign(new Error('cuerpo muy grande'), { codigo: 413 })); req.destroy(); return; }
      partes.push(parte);
    });
    req.on('end', () => resolver(Buffer.concat(partes).toString('utf8')));
    req.on('error', rechazar);
  });
}

/**
 * Crea el servidor de un lote (sin escuchar todavía). carpeta: la del lote. idioma: es o en.
 */
export function crearServidor({ carpeta, idioma = 'es' }) {
  const lote = () => leerLote(carpeta, { idioma });

  const servidor = http.createServer(async (req, res) => {
    try {
      const puerto = servidor.address() && servidor.address().port;
      if (!hostPermitido(req.headers.host, puerto)) return enviarTexto(res, 403, 'Host no permitido');
      let ruta;
      try { ruta = new URL(req.url, 'http://local').pathname; } catch { return enviarTexto(res, 400, 'Ruta no válida'); }

      if (req.method === 'POST') {
        if (ruta !== '/api/revision') return enviarTexto(res, 404, 'No existe');
        if (!origenPermitido(req.headers.origin, puerto)) return enviarTexto(res, 403, 'Origen no permitido');
        if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return enviarTexto(res, 415, 'Solo JSON');
        let datos;
        try { datos = JSON.parse(await leerCuerpo(req)); } catch (e) { return enviarTexto(res, e.codigo || 400, e.codigo ? 'Cuerpo muy grande' : 'JSON no válido'); }
        const guardada = guardarRevision(carpeta, lote(), datos, { idioma });
        return enviarJson(res, 200, { ok: true, guardado: guardada.guardado });
      }
      if (req.method !== 'GET') return enviarTexto(res, 405, 'Método no permitido');

      if (ESTATICOS[ruta]) {
        const [archivo, tipo] = ESTATICOS[ruta];
        if (!fs.existsSync(archivo)) return enviarTexto(res, 404, 'No existe');
        return enviar(res, 200, tipo, fs.readFileSync(archivo), { 'Content-Security-Policy': CSP_PAGINA });
      }

      if (ruta === '/api/lote') {
        let l;
        try { l = lote(); } catch (e) { return enviarJson(res, 500, { error: e.message }); }
        const revision = limpiarRevision(leerRevision(carpeta), l);
        return enviarJson(res, 200, { titulo: l.titulo, grupos: l.grupos, problemas: l.problemas, revision, idioma, textos: textos(idioma) });
      }

      const pedido = /^\/archivo\/([a-z0-9][a-z0-9-]{0,89})$/.exec(ruta);
      if (pedido) {
        let l;
        try { l = lote(); } catch { return enviarTexto(res, 404, 'No existe'); }
        const pieza = todasLasPiezas(l).find((p) => p.id === pedido[1]);
        const real = pieza && pieza.archivo ? rutaDentro(carpeta, pieza.archivo) : null;
        const tipo = real && MIME[path.extname(real).toLowerCase()];
        if (!tipo) return enviarTexto(res, 404, 'No existe');
        const ext = path.extname(real).toLowerCase();
        const csp = ['.svg', '.html', '.htm'].includes(ext) ? CSP_SANDBOX : ext === '.pdf' ? "frame-ancestors 'self'" : CSP_ARCHIVO;
        res.writeHead(200, { ...BASE, 'Content-Type': tipo, 'Content-Length': fs.statSync(real).size, 'Content-Security-Policy': csp, 'Content-Disposition': 'inline' });
        fs.createReadStream(real).on('error', () => res.destroy()).pipe(res);
        return undefined;
      }
      return enviarTexto(res, 404, 'No existe');
    } catch (e) {
      if (!res.headersSent) enviarJson(res, 500, { error: e.message });
      else res.destroy();
      return undefined;
    }
  });
  return servidor;
}

/**
 * Pone el servidor a escuchar en 127.0.0.1. Si el puerto está ocupado prueba los siguientes
 * (hasta `intentos`). Con puerto 0 el sistema escoge uno libre. Devuelve el puerto real.
 */
export function escuchar(servidor, puerto = 8770, { intentos = 10 } = {}) {
  return new Promise((resolver, rechazar) => {
    let actual = Number(puerto);
    let quedan = Math.max(1, intentos);
    const probar = () => {
      const alFallar = (error) => {
        servidor.off('listening', alEscuchar);
        if (error.code === 'EADDRINUSE' && actual !== 0 && --quedan > 0) { actual++; probar(); return; }
        rechazar(error);
      };
      const alEscuchar = () => { servidor.off('error', alFallar); resolver(servidor.address().port); };
      servidor.once('error', alFallar);
      servidor.once('listening', alEscuchar);
      servidor.listen(actual, '127.0.0.1');
    };
    probar();
  });
}
