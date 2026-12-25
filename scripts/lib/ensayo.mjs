// El ensayo: antes de que un cambio llegue a producción, se pone en una copia y se mira ahí. Lo malo se ve antes de
// que lo vea un cliente. Aquí está lo que se puede saber sin tocar nada: si esa copia es de verdad otra página, si el
// comando va a la copia y no a producción, en qué dirección quedó y cómo proponerle una a quien no la tiene. Cuándo
// se ensaya está en lib/produccion/ensayar.mjs.
//
// Ningún programa puede saber todo lo que hace un comando ajeno. Esto reconoce lo conocido, dos veces: al proponer la
// firma y justo antes de correrlo, porque el package.json pudo cambiar en la mitad. Lo demás lo ve la persona, letra
// por letra, en lo que firma.
//
// EN: The rehearsal: before a change reaches production it goes on a copy and gets checked there. This file holds
// what can be known without touching anything: whether the copy really is another page, whether the command goes to
// the copy and not to production, and which address it ended up at. No program can know everything a foreign command
// does, so this recognizes the known cases, twice; the person sees the rest, letter by letter, in what they sign.

import fs from 'node:fs';
import path from 'node:path';
import { leerTexto } from './comun.mjs';
import { di } from './idiomas.mjs';

const leerJson = (ruta) => {
  try {
    return JSON.parse(leerTexto(ruta));
  } catch {
    return null;
  }
};

// ---------- La dirección ----------

const ESTE_COMPUTADOR = /^(?:127(?:\.\d+){3}|0\.0\.0\.0|\[::1?\]|(?:.+\.)?localhost)$/;
/**
 * El sitio de una dirección: su host y su puerto. www.tienda.com es tienda.com; 127.0.0.1 es localhost; http y https en
 * su puerto de siempre son el mismo.
 */
function sitio(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return '';
  }
  if (!/^https?:$/.test(u.protocol)) return '';
  const host = u.hostname
    .toLowerCase()
    .replace(/\.$/, '')
    .replace(/^www\./, '');
  const puerto = ['80', '443'].includes(u.port) ? '' : u.port;
  return `${ESTE_COMPUTADOR.test(host) ? 'localhost' : host}:${puerto}`;
}
export const mismoSitio = (a, b) => Boolean(sitio(a)) && sitio(a) === sitio(b);

/** ¿Esa dirección es la de producción? `f` trae las direcciones que se firmaron. */
export function esProduccion(url, f) {
  return [...f.sana.map((s) => s.url), f.sale].filter(Boolean).some((x) => mismoSitio(url, x));
}

/**
 * Vercel, cuando lo corre un agente, contesta un JSON con varias direcciones: la de la copia va en su campo, a veces
 * sin el https.
 */
function enJson(salida) {
  let j;
  try {
    j = JSON.parse(salida.slice(salida.indexOf('{'), salida.lastIndexOf('}') + 1));
  } catch {
    return '';
  }
  const campos = [j?.deployment?.url, j?.deploy_url, j?.deploymentUrl, j?.url];
  const u = campos.find((x) => typeof x === 'string' && x);
  if (!u) return '';
  const entera = /^https?:\/\//i.test(u) ? u : `https://${u}`;
  return sitio(entera) ? entera : '';
}

const COLORES = [/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, /\x1b\[[\d;?]*[A-Za-z]/g];
const DIRECCION = /https?:\/\/[^\s"'`<>«»“”‘’\x00-\x1f\x7f]+/gi;
/**
 * La última dirección que imprimió el comando. Vercel deja la de la copia sola en la salida, y las de ayuda en los
 * avisos: primero la salida.
 */
export function ultimaDireccion(salida, avisos = '') {
  const suya = enJson(String(salida ?? ''));
  if (suya) return suya;
  for (const texto of [salida, avisos]) {
    const limpio = String(texto ?? '')
      .replace(COLORES[0], ' ')
      .replace(COLORES[1], '');
    const sinPuntoFinal = (limpio.match(DIRECCION) ?? []).map((u) => u.replace(/[.,;:!?)\]}*…]+$/, ''));
    const ultima = sinPuntoFinal.findLast((u) => sitio(u));
    if (ultima) return ultima;
  }
  return '';
}

/** La misma página, en la copia: solo cambia el comienzo de la dirección. */
export function enLaCopia(url, copia) {
  const u = new URL(url);
  const c = new URL(copia);
  const base = c.pathname.replace(/\/+$/, '');
  const yaLaTrae = u.pathname === base || u.pathname.startsWith(`${base}/`);
  return `${c.origin}${yaLaTrae ? '' : base}${u.pathname}${u.search}`;
}

// ---------- El comando ----------

/** Los comandos que de verdad corren: «npm run copia» es lo que diga el package.json hoy. */
function pasos(comando, guiones, hondo = 0) {
  const partes = String(comando ?? '')
    .split(/&&|\|\||[;|&\r\n]+/)
    .map((x) => x.replace(/["']/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return partes.flatMap((x) => {
    const [, nombre, mas = ''] =
      /(?:^|\s)(?:npm|pnpm|yarn|bun)(?:\.cmd)? (?:run(?:-script)? )?([\w:.-]+)(.*)$/i.exec(x) ?? [];
    if (!nombre || !guiones[nombre] || hondo >= 5) return [x];
    return pasos(`${guiones[nombre]}${mas.replace(/^ -- /, ' ')}`, guiones, hondo + 1);
  });
}

const es = (programa) => new RegExp(String.raw`(?:^|[\s/\\])(?:${programa})(?:\.cmd|\.exe)?(?:@\S+)?(?=\s|$)`, 'i');
const GIT = es('git');
const A_PRODUCCION =
  /\s(?:--prod(?:uction)?(?:-if-unlocked)?(?!=false)(?=[\s=]|$)|--(?:target|env|environment|context)[\s=]+prod)/i;
const EN_OTRO_LADO = /\s(?:-e|--env|--name|-c|--config)[\s=]+\S/i; // un ambiente o una configuración aparte

/**
 * Por servicio, cuándo un paso `x` llega a producción. `rama` ya viene lista para un patrón; `hosts` son los de su
 * página.
 */
const LLEGA = [
  [
    es('vercel|vc'),
    (x, { hosts }) => {
      if (/\s(?:promote|rollback|redeploy|--temporary)(?=\s|$)/i.test(x)) return true;
      const palabras = x
        .toLowerCase()
        .split(/[\s/]+/)
        .map((w) => w.replace(/^www\./, ''));
      return /\salias(?=\s|$)/i.test(x) && palabras.some((w) => hosts.includes(w));
    },
  ],
  [es('netlify|ntl'), (x) => /\s-p(?=\s|$)/.test(x)],
  [
    es('wrangler'),
    (x, { rama }) => {
      if (/\srollback(?=\s|$)/i.test(x)) return true;
      if (!/\s(?:deploy|publish)(?=\s|$)/i.test(x) || /\s--dry-run(?=\s|$)/i.test(x)) return false;
      if (/\spages\s/i.test(x)) return new RegExp(String.raw`\s--branch[\s=]+${rama}(?=\s|$)`).test(x);
      return /\s(?:versions|triggers)\s/i.test(x) || !EN_OTRO_LADO.test(x);
    },
  ],
  [
    GIT,
    (x, { rama }) =>
      /\spush(?=\s|$)/.test(x) &&
      new RegExp(String.raw`(?:[\s:+/]${rama}|\s--(?:all|mirror|branches))(?=\s|$)`).test(x),
  ],
  [
    es('firebase|fly|flyctl'),
    (x) => /\sdeploy(?=\s|$)/i.test(x) && !/\s(?:-P|--project|-a|--app|-c|--config)[\s=]+\S/.test(x),
  ],
];

/** ¿Ese comando de ensayar va a producción? Devuelve por qué, o ''. */
export function tocaProduccion(comando, f) {
  const guiones = leerJson(path.join(f.carpeta, 'package.json'))?.scripts ?? {};
  const suyos = pasos(comando, guiones);
  const contiene = (otro) => {
    const x = pasos(otro, guiones);
    return x.length > 0 && `\n${suyos.join('\n')}\n`.includes(`\n${x.join('\n')}\n`);
  };
  if (contiene(f.desplegar) || contiene(f.volver)) {
    return di('es el mismo comando de producción', "it's the same command as production");
  }

  const con = {
    rama: f.rama.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    hosts: f.sana.map((s) => sitio(s.url).split(':')[0]).filter(Boolean),
  };
  const malo = suyos.find((x) => {
    const servicios = LLEGA.filter(([programa]) => programa.test(x));
    if (A_PRODUCCION.test(x) && servicios.some(([programa]) => programa !== GIT)) return true;
    const [, llega] = servicios[0] ?? [];
    return llega?.(x, con);
  });
  return malo ? di(`«${malo}» sale a producción`, `"${malo}" goes to production`) : '';
}

// ---------- Cómo ensayar, si no lo tiene ----------

const CON_VERCEL = () =>
  di(
    "--ensayar 'npx vercel deploy --yes' sube una vista previa de Vercel, en una dirección aparte. Esa dirección " +
      'tiene que abrir sin iniciar sesión (en Vercel: Deployment Protection).',
    "--ensayar 'npx vercel deploy --yes' puts up a Vercel preview, at a separate address. That address has to " +
      'open without signing in (in Vercel: Deployment Protection).',
  );
const VERCEL_SIN_ENLAZAR = () => di(' Antes, una sola vez: npx vercel link.', ' First, just once: npx vercel link.');
const CON_PAGES = () =>
  di(
    "--ensayar 'npx wrangler pages deploy --branch ensayo' sube una vista previa de Cloudflare Pages, en una " +
      'dirección aparte',
    "--ensayar 'npx wrangler pages deploy --branch rehearsal' puts up a Cloudflare Pages preview, at a separate " +
      'address',
  );
const CON_WORKERS = () =>
  di(
    "--ensayar 'npx wrangler versions upload' sube la versión a Cloudflare sin mandarle visitas, y dice en qué " +
      'dirección verla. Ojo: usa la misma base de datos de producción, salvo que tengas otro ambiente',
    "--ensayar 'npx wrangler versions upload' uploads the version to Cloudflare without sending it any visits, " +
      'and says at which address to see it. Careful: it uses the same database as production, unless you have ' +
      'another environment',
  );
const CON_NETLIFY = () =>
  di(
    "--ensayar 'npx netlify deploy' sube un borrador de Netlify, en una dirección aparte",
    "--ensayar 'npx netlify deploy' puts up a Netlify draft, at a separate address",
  );
const CON_OTRO = () =>
  di(
    "--ensayar '…' con el comando que lo pone en un servidor de pruebas y termina, y --copia 'https://…' con la " +
      'dirección donde se abre',
    "--ensayar '…' with the command that puts it on a test server and finishes, and --copia 'https://…' with the " +
      'address where it opens',
  );

/** Con qué podría ensayar ese proyecto, según lo que se ve en él: el comando y qué hace. No corre nada. */
export function comoEnsayar(carpeta) {
  const hay = (...cuales) => cuales.find((x) => fs.existsSync(path.join(carpeta, x)));
  if (hay('.vercel', 'vercel.json')) return CON_VERCEL() + (hay('.vercel/project.json') ? '' : VERCEL_SIN_ENLAZAR());
  const config = hay('wrangler.jsonc', 'wrangler.json', 'wrangler.toml');
  if (config) return /pages_build_output_dir/.test(leerTexto(path.join(carpeta, config))) ? CON_PAGES() : CON_WORKERS();
  return hay('netlify.toml', '.netlify') ? CON_NETLIFY() : CON_OTRO();
}
