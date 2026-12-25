// El ensayo: antes de que un cambio llegue a producción, se pone en una copia y se mira ahí. Lo malo se ve antes de que lo vea un cliente.
// Aquí está lo que se puede saber sin tocar nada: si esa copia es de verdad otra página, si el comando va a la copia y no a producción,
// en qué dirección quedó y cómo proponerle una a quien no la tiene. Cuándo se ensaya y qué pasa si sale mal está en lib/produccion.mjs.
//
// Ningún programa puede saber todo lo que hace un comando ajeno. Esto reconoce lo conocido, dos veces: al proponer la firma y justo antes de
// correrlo, porque el package.json pudo cambiar en la mitad. Lo demás lo ve la persona, letra por letra, en lo que firma.

import fs from 'node:fs';
import path from 'node:path';
import { leerTexto } from './comun.mjs';
import { di } from './idiomas.mjs';

const leerJson = (ruta) => { try { return JSON.parse(leerTexto(ruta)); } catch { return null; } };

// ---------- La dirección ----------

/** El sitio de una dirección: su host y su puerto. www.tienda.com es tienda.com; 127.0.0.1 es localhost; http y https en su puerto de siempre son el mismo. */
function sitio(url) {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return '';
    const host = u.hostname.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
    return `${/^(?:127(?:\.\d+){3}|0\.0\.0\.0|\[::1?\]|(?:.+\.)?localhost)$/.test(host) ? 'localhost' : host}:${/^(?:80|443)?$/.test(u.port) ? '' : u.port}`;
  } catch { return ''; }
}
export const mismoSitio = (a, b) => Boolean(sitio(a)) && sitio(a) === sitio(b);
/** ¿Esa dirección es la de producción? `f` trae las direcciones que se firmaron. */
export const esProduccion = (url, f) => [...f.sana.map((s) => s.url), f.sale].filter(Boolean).some((x) => mismoSitio(url, x));

/** Vercel, cuando lo corre un agente, contesta un JSON con varias direcciones: la de la copia va en su campo, a veces sin el https. */
function enJson(salida) {
  let j;
  try { j = JSON.parse(salida.slice(salida.indexOf('{'), salida.lastIndexOf('}') + 1)); } catch { return ''; }
  const u = [j?.deployment?.url, j?.deploy_url, j?.deploymentUrl, j?.url].find((x) => typeof x === 'string' && x);
  const entera = u && (/^https?:\/\//i.test(u) ? u : `https://${u}`);
  return entera && sitio(entera) ? entera : '';
}
/** La última dirección que imprimió el comando. Vercel deja la de la copia sola en la salida, y las de ayuda en los avisos: primero la salida. */
export function ultimaDireccion(salida, avisos = '') {
  const suya = enJson(String(salida ?? ''));
  if (suya) return suya;
  for (const texto of [salida, avisos]) {
    const limpio = String(texto ?? '').replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, ' ').replace(/\x1b\[[\d;?]*[A-Za-z]/g, '');
    const todas = (limpio.match(/https?:\/\/[^\s"'`<>«»“”‘’\x00-\x1f\x7f]+/gi) ?? []).map((u) => u.replace(/[.,;:!?)\]}*…]+$/, '')).filter((u) => sitio(u));
    if (todas.length) return todas.at(-1);
  }
  return '';
}

/** La misma página, en la copia: solo cambia el comienzo de la dirección. */
export function enLaCopia(url, copia) {
  const [u, c] = [new URL(url), new URL(copia)];
  const base = c.pathname.replace(/\/+$/, '');
  return `${c.origin}${base && (u.pathname === base || u.pathname.startsWith(`${base}/`)) ? '' : base}${u.pathname}${u.search}`;
}

// ---------- El comando ----------

/** Los comandos que de verdad corren: «npm run copia» es lo que diga el package.json hoy. */
function pasos(comando, guiones, hondo = 0) {
  return String(comando ?? '').split(/&&|\|\||[;|&\r\n]+/).map((x) => x.replace(/["']/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean).flatMap((x) => {
    const [, nombre, mas = ''] = /(?:^|\s)(?:npm|pnpm|yarn|bun)(?:\.cmd)? (?:run(?:-script)? )?([\w:.-]+)(.*)$/i.exec(x) ?? [];
    return nombre && guiones[nombre] && hondo < 5 ? pasos(`${guiones[nombre]}${mas.replace(/^ -- /, ' ')}`, guiones, hondo + 1) : [x];
  });
}
const es = (programa) => new RegExp(String.raw`(?:^|[\s/\\])(?:${programa})(?:\.cmd|\.exe)?(?:@\S+)?(?=\s|$)`, 'i');
const [VERCEL, NETLIFY, WRANGLER, OTROS, GIT] = ['vercel|vc', 'netlify|ntl', 'wrangler', 'firebase|fly|flyctl', 'git'].map(es);
const A_PRODUCCION = /\s(?:--prod(?:uction)?(?:-if-unlocked)?(?!=false)(?=[\s=]|$)|--(?:target|env|environment|context)[\s=]+prod)/i;
const EN_OTRO_LADO = /\s(?:-e|--env|--name|-c|--config)[\s=]+\S/i; // un ambiente o una configuración aparte

/** ¿Ese comando de ensayar va a producción? Devuelve por qué, o ''. */
export function tocaProduccion(comando, f) {
  const guiones = leerJson(path.join(f.carpeta, 'package.json'))?.scripts ?? {};
  const suyos = pasos(comando, guiones);
  const contiene = (otro) => { const x = pasos(otro, guiones); return x.length > 0 && `\n${suyos.join('\n')}\n`.includes(`\n${x.join('\n')}\n`); };
  if (contiene(f.desplegar) || contiene(f.volver)) return di('es el mismo comando de producción', "it's the same command as production");
  const rama = f.rama.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hosts = f.sana.map((s) => sitio(s.url).split(':')[0]).filter(Boolean);
  const malo = suyos.find((x) => {
    if ((VERCEL.test(x) || NETLIFY.test(x) || WRANGLER.test(x) || OTROS.test(x)) && A_PRODUCCION.test(x)) return true;
    if (VERCEL.test(x)) return /\s(?:promote|rollback|redeploy|--temporary)(?=\s|$)/i.test(x) || (/\salias(?=\s|$)/i.test(x) && x.toLowerCase().split(/[\s/]+/).some((w) => hosts.includes(w.replace(/^www\./, ''))));
    if (NETLIFY.test(x)) return /\s-p(?=\s|$)/.test(x);
    if (WRANGLER.test(x)) {
      if (/\srollback(?=\s|$)/i.test(x)) return true;
      if (!/\s(?:deploy|publish)(?=\s|$)/i.test(x) || /\s--dry-run(?=\s|$)/i.test(x)) return false;
      return /\spages\s/i.test(x) ? new RegExp(String.raw`\s--branch[\s=]+${rama}(?=\s|$)`).test(x) : /\s(?:versions|triggers)\s/i.test(x) || !EN_OTRO_LADO.test(x);
    }
    if (GIT.test(x)) return /\spush(?=\s|$)/.test(x) && new RegExp(String.raw`(?:[\s:+/]${rama}|\s--(?:all|mirror|branches))(?=\s|$)`).test(x);
    return OTROS.test(x) && /\sdeploy(?=\s|$)/i.test(x) && !/\s(?:-P|--project|-a|--app|-c|--config)[\s=]+\S/.test(x);
  });
  return malo ? di(`«${malo}» sale a producción`, `"${malo}" goes to production`) : '';
}

// ---------- Cómo ensayar, si no lo tiene ----------

/** Con qué podría ensayar ese proyecto, según lo que se ve en él: el comando y qué hace. No corre nada. */
export function comoEnsayar(carpeta) {
  const hay = (...cuales) => cuales.find((x) => fs.existsSync(path.join(carpeta, x)));
  const config = hay('wrangler.jsonc', 'wrangler.json', 'wrangler.toml');
  if (hay('.vercel', 'vercel.json')) {
    return di(`--ensayar 'npx vercel deploy --yes' sube una vista previa de Vercel, en una dirección aparte. Esa dirección tiene que abrir sin iniciar sesión (en Vercel: Deployment Protection).${hay('.vercel/project.json') ? '' : ' Antes, una sola vez: npx vercel link.'}`,
      `--ensayar 'npx vercel deploy --yes' puts up a Vercel preview, at a separate address. That address has to open without signing in (in Vercel: Deployment Protection).${hay('.vercel/project.json') ? '' : ' First, just once: npx vercel link.'}`);
  }
  if (config && /pages_build_output_dir/.test(leerTexto(path.join(carpeta, config)))) return di("--ensayar 'npx wrangler pages deploy --branch ensayo' sube una vista previa de Cloudflare Pages, en una dirección aparte", "--ensayar 'npx wrangler pages deploy --branch rehearsal' puts up a Cloudflare Pages preview, at a separate address");
  if (config) return di("--ensayar 'npx wrangler versions upload' sube la versión a Cloudflare sin mandarle visitas, y dice en qué dirección verla. Ojo: usa la misma base de datos de producción, salvo que tengas otro ambiente", "--ensayar 'npx wrangler versions upload' uploads the version to Cloudflare without sending it any visits, and says at which address to see it. Careful: it uses the same database as production, unless you have another environment");
  if (hay('netlify.toml', '.netlify')) return di("--ensayar 'npx netlify deploy' sube un borrador de Netlify, en una dirección aparte", "--ensayar 'npx netlify deploy' puts up a Netlify draft, at a separate address");
  return di("--ensayar '…' con el comando que lo pone en un servidor de pruebas y termina, y --copia 'https://…' con la dirección donde se abre", "--ensayar '…' with the command that puts it on a test server and finishes, and --copia 'https://…' with the address where it opens");
}
