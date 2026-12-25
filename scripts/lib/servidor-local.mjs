// Lo que comparten las páginas locales de Atajo (el tablero, el revisor y la memoria). Solo Node, sin dependencias.
//
// Defensas (tienen prueba en scripts/pruebas/revisor.test.mjs y memoria.test.mjs):
// - Escucha solo en 127.0.0.1.
// - Rechaza cualquier cabecera Host que no sea 127.0.0.1, localhost o [::1] con su puerto (rebinding de DNS).
// - Los POST exigen Origin del mismo servidor y cuerpo JSON: otra página abierta en el navegador no puede escribir.
// - Con `llave`, los datos solo salen para la dirección que abrió Atajo: otro usuario del mismo computador puede llegar
//   al puerto, pero no leer ni cambiar nada. Cada vez que arranca es otra: la de una página que se cerró ya no abre nada.
// - Y para saber si la página de siempre sigue abierta no se le manda la llave a quien conteste en su puerto: tiene que
//   probar que ya la sabe (pruebaDe).
// - Las páginas no tienen scripts en línea y su CSP no los permite: aunque un texto se colara sin escapar, no correría.

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { di } from './idiomas.mjs';

const MAX_CUERPO = 1024 * 1024;
export const PLANTILLAS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'plantillas');

/** Lo que usan todas las páginas: estilos, el cuidado del doble clic, logo y letras. */
const COMUNES = {
  '/base.css': [path.join(PLANTILLAS, 'base.css'), 'text/css; charset=utf-8'],
  '/una-vez.js': [path.join(PLANTILLAS, 'una-vez.js'), 'text/javascript; charset=utf-8'],
  '/logo.svg': [path.join(PLANTILLAS, 'red', 'identidad', 'atajo-simbolo.svg'), 'image/svg+xml'],
  '/logo-claro.svg': [path.join(PLANTILLAS, 'red', 'identidad', 'atajo-simbolo-claro.svg'), 'image/svg+xml'],
  '/favicon.svg': [path.join(PLANTILLAS, 'red', 'identidad', 'favicon.svg'), 'image/svg+xml'],
  '/fuentes/titulos.woff2': [path.join(PLANTILLAS, 'red', 'fuentes', 'bricolage-grotesque-subset.woff2'), 'font/woff2'],
  '/fuentes/mono.woff2': [path.join(PLANTILLAS, 'red', 'fuentes', 'geist-mono-subset.woff2'), 'font/woff2'],
};
/** Los archivos fijos de una página: los comunes, los tres de su carpeta en plantillas/ y otros .js que tenga ahí. */
export const estaticosDe = (carpeta, otros = []) => ({
  ...COMUNES,
  ...Object.fromEntries(
    otros.map((f) => [`/${f}`, [path.join(PLANTILLAS, carpeta, f), 'text/javascript; charset=utf-8']]),
  ),
  '/': [path.join(PLANTILLAS, carpeta, 'pagina.html'), 'text/html; charset=utf-8'],
  '/pagina.css': [path.join(PLANTILLAS, carpeta, 'pagina.css'), 'text/css; charset=utf-8'],
  '/pagina.js': [path.join(PLANTILLAS, carpeta, 'pagina.js'), 'text/javascript; charset=utf-8'],
});

export const CSP_PAGINA = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "media-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

export const CABECERAS = {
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
  return [`http://127.0.0.1:${puerto}`, `http://localhost:${puerto}`, `http://[::1]:${puerto}`].includes(
    String(origen || '').toLowerCase(),
  );
}

export function enviar(res, codigo, tipo, cuerpo, extra = {}) {
  const datos = Buffer.isBuffer(cuerpo) ? cuerpo : Buffer.from(String(cuerpo), 'utf8');
  res.writeHead(codigo, { ...CABECERAS, 'Content-Type': tipo, 'Content-Length': datos.length, ...extra });
  res.end(datos);
}
export const enviarJson = (res, codigo, objeto) =>
  enviar(res, codigo, 'application/json; charset=utf-8', JSON.stringify(objeto));
export const enviarTexto = (res, codigo, texto) => enviar(res, codigo, 'text/plain; charset=utf-8', texto);

function leerCuerpo(req, max = MAX_CUERPO) {
  return new Promise((resolver, rechazar) => {
    const partes = [];
    let total = 0;
    req.on('data', (parte) => {
      total += parte.length;
      if (total > max) {
        rechazar(
          Object.assign(
            new Error(
              di(
                'es demasiado para pegarlo aquí. Guardado en un archivo y soltado en esta página sí cabe',
                'it is too much to paste here. Save it as a file and drop it on this page instead',
              ),
            ),
            { codigo: 413 },
          ),
        );
        req.destroy();
        return;
      }
      partes.push(parte);
    });
    req.on('end', () => resolver(Buffer.concat(partes)));
    req.on('error', rechazar);
  });
}

/** Lo que contesta a un reto quien tiene la llave. Con el puerto adentro: no sirve traer la respuesta de otra página. */
export const pruebaDe = (llave, reto, puerto, quien) =>
  crypto.createHmac('sha256', llave).update([reto, puerto, quien].join('|')).digest('hex');

/**
 * Crea un servidor local (sin escuchar todavía).
 * estaticos: { '/ruta': [archivo, tipo] }, una lista fija: ninguna ruta sale de la petición.
 * publicar: { '/api/x': (datos) => respuesta }, los POST. leer: (ruta, res) => true si la atendió, los demás GET.
 * recibir: { '/api/y': { max, hacer: (datos, nombre) => respuesta } }, un archivo que la persona suelta en la página.
 * llave: { valor, falta, quien }. Si está, `publicar` y `leer` piden ese valor en la cabecera X-Atajo-Llave; `falta` es lo que se le dice a quien no la trae.
 *   Con `quien`, en /api/aqui contesta un reto: así se sabe que es ella.
 */
export function crearServidorLocal({ estaticos, publicar = {}, recibir = {}, leer = () => false, llave = null }) {
  const sinLlave = (req) => llave && req.headers['x-atajo-llave'] !== llave.valor;
  const servidor = http.createServer(async (req, res) => {
    try {
      const puerto = servidor.address() && servidor.address().port;
      if (!hostPermitido(req.headers.host, puerto)) return enviarTexto(res, 403, 'Host no permitido');
      let ruta;
      let opciones;
      try {
        ({ pathname: ruta, searchParams: opciones } = new URL(req.url, 'http://local'));
      } catch {
        return enviarTexto(res, 400, 'Ruta no válida');
      }

      if (req.method === 'POST') {
        const archivo = Object.hasOwn(recibir, ruta) && recibir[ruta];
        if (!archivo && !Object.hasOwn(publicar, ruta)) return enviarTexto(res, 404, 'No existe');
        if (!origenPermitido(req.headers.origin, puerto)) return enviarTexto(res, 403, 'Origen no permitido');
        if (sinLlave(req)) return enviarJson(res, 403, { error: llave.falta });
        if (archivo) {
          if (!/^application\/octet-stream\b/i.test(req.headers['content-type'] || ''))
            return enviarTexto(res, 415, 'Solo un archivo');
          let nombre;
          try {
            nombre = decodeURIComponent(req.headers['x-atajo-nombre'] || '');
          } catch {
            return enviarTexto(res, 400, 'Nombre no válido');
          }
          return enviarJson(res, 200, await archivo.hacer(await leerCuerpo(req, archivo.max), nombre));
        }
        if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return enviarTexto(res, 415, 'Solo JSON');
        let datos;
        try {
          datos = JSON.parse((await leerCuerpo(req)).toString('utf8'));
        } catch (e) {
          return enviarTexto(res, e.codigo || 400, e.codigo ? 'Cuerpo muy grande' : 'JSON no válido');
        }
        if (!datos || typeof datos !== 'object') return enviarTexto(res, 400, 'JSON no válido');
        return enviarJson(res, 200, await publicar[ruta](datos));
      }
      if (req.method !== 'GET') return enviarTexto(res, 405, 'Método no permitido');

      if (Object.hasOwn(estaticos, ruta)) {
        const [archivo, tipo] = estaticos[ruta];
        if (!fs.existsSync(archivo)) return enviarTexto(res, 404, 'No existe');
        return enviar(res, 200, tipo, fs.readFileSync(archivo), { 'Content-Security-Policy': CSP_PAGINA });
      }
      if (ruta === '/api/aqui' && llave?.quien)
        return enviarJson(res, 200, {
          prueba: pruebaDe(llave.valor, String(opciones.get('reto')).slice(0, 64), puerto, llave.quien),
        });
      if (sinLlave(req)) return enviarJson(res, 403, { error: llave.falta });
      if (!leer(ruta, res)) enviarTexto(res, 404, 'No existe');
    } catch (e) {
      if (!res.headersSent) enviarJson(res, e.codigo || 500, { error: e.message });
      else res.destroy();
    }
    return undefined;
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
        if (error.code === 'EADDRINUSE' && actual !== 0 && --quedan > 0) {
          actual++;
          probar();
          return;
        }
        rechazar(error);
      };
      const alEscuchar = () => {
        servidor.off('error', alFallar);
        resolver(servidor.address().port);
      };
      servidor.once('error', alFallar);
      servidor.once('listening', alEscuchar);
      servidor.listen(actual, '127.0.0.1');
    };
    probar();
  });
}
