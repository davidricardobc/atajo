// Qué sabía cada conversación la última vez: cómo estaban las listas de la persona y sus archivos. Así se sabe si algo cambió por
// otro lado (lo marcó en su tablero, corrigió su Excel, soltó un archivo nuevo). Sin esto, Claude contesta con lo que leyó al
// empezar: le nombra lo que ella ya marcó, o hace la cuenta con el precio de antes.
//
// Se marca cuando Claude las ve: al empezar (sesion-inicio.mjs) y con cada mensaje (al-escribir.mjs). Si las cambió él, se marca
// solo eso: las listas cuando anota (anotar.mjs), y un archivo cuando lo corrige (bandeja.mjs, y el aviso de Write y Edit en indice.mjs).

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DE_OFICINA, DE_TEXTO, enBandeja, sinAparte, susArchivos } from './bandeja.mjs';
import { fechaHoy, leerKit, leerMarcaSesion, leerTexto, perfilSinLlenar, plano, rutaRelativa } from './comun.mjs';
import { di } from './idiomas.mjs';
import { rutaDe } from './lugares.mjs';
import { leerListas, leerMetas } from './semana.mjs';

const QUEDAN = 12; // las conversaciones más nuevas
const DE_ELLA = 60; // archivos que se vigilan
const archivo = (raiz) => path.join(raiz, '.atajo', 'visto.json'); // vista.json es de scripts/vista.mjs
const leer = (raiz) => {
  try {
    const l = JSON.parse(leerTexto(archivo(raiz)));
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
};

const progreso = (m) =>
  m.van
    ? di(`${m.van} de ${m.total}`, `${m.van} of ${m.total}`)
    : m.pasos
      ? di(`${m.pasos} avances`, `${m.pasos} steps`)
      : '';
const comoEstan = (raiz) => {
  const { cola, suyas, decide } = leerListas(raiz);
  return crypto
    .createHash('sha1')
    .update(
      JSON.stringify([
        ...[cola, suyas, decide].map((l) => l.map((x) => x.escrito)),
        leerMetas(raiz).map((m) => [m.titulo, m.van, m.pasos]),
      ]),
    )
    .digest('hex')
    .slice(0, 16);
};
/** Cada archivo suyo con su tamaño y su hora: si cambian, cambió. */
const susHuellas = (raiz) =>
  Object.fromEntries(
    susArchivos(raiz)
      .slice(0, DE_ELLA)
      .map((x) => [x.rel, huellaDe(x)]),
  );

/** Qué conversación es, cuando el programa lo corre Claude. */
export const estaSesion = (raiz) => process.env.CLAUDE_CODE_SESSION_ID || leerMarcaSesion(raiz)?.sesion || '';
const suya = (raiz, sesion) => leer(raiz).find((x) => x.sesion === String(sesion ?? '').slice(0, 80));

function guardar(raiz, esta) {
  fs.mkdirSync(path.dirname(archivo(raiz)), { recursive: true });
  fs.writeFileSync(
    archivo(raiz),
    `${JSON.stringify([esta, ...leer(raiz).filter((x) => x.sesion !== esta.sesion)].slice(0, QUEDAN))}\n`,
    'utf8',
  );
}
/** Claude ya vio sus listas y sus archivos como están. */
export function marcarVista(raiz, sesion = estaSesion(raiz), ahora = new Date()) {
  if (sesion)
    guardar(raiz, {
      sesion: String(sesion).slice(0, 80),
      como: comoEstan(raiz),
      dia: fechaHoy(ahora),
      archivos: susHuellas(raiz),
    });
}
/** Claude cambió las listas: ya sabe cómo quedaron. Los archivos, no: ella pudo cambiar uno mientras tanto. */
export function marcarListas(raiz, sesion = estaSesion(raiz), ahora = new Date()) {
  if (sesion)
    guardar(raiz, {
      ...suya(raiz, sesion),
      sesion: String(sesion).slice(0, 80),
      como: comoEstan(raiz),
      dia: fechaHoy(ahora),
    });
}
/** Claude cambió esos archivos de la persona (rutas completas): de esos no hay que avisarle. */
export function marcarArchivos(raiz, rutas, sesion = estaSesion(raiz)) {
  const antes = suya(raiz, sesion);
  if (!antes?.archivos) return;
  const suyos = rutas.map((r) => rutaRelativa(raiz, r));
  const ahora = susHuellas(raiz);
  guardar(raiz, {
    ...antes,
    archivos: {
      ...Object.fromEntries(Object.entries(antes.archivos).filter(([r]) => !suyos.includes(r))),
      ...Object.fromEntries(suyos.filter((r) => ahora[r]).map((r) => [r, ahora[r]])),
    },
  });
}

/** ¿Cambiaron desde la última respuesta de esa conversación, o ya es otro día? Si no se sabe cuándo las vio, no. */
export function cambiaron(raiz, sesion, ahora = new Date()) {
  const antes = suya(raiz, sesion);
  return Boolean(antes) && (antes.como !== comoEstan(raiz) || antes.dia !== fechaHoy(ahora));
}

const huellaDe = (x) => `${x.bytes}-${Math.round(x.escrito)}`;
const pedidos = (raiz) => path.join(raiz, '.atajo', 'pedidos.json');
const leerPedidos = (raiz) => {
  try {
    const l = JSON.parse(leerTexto(pedidos(raiz)));
    return l && typeof l === 'object' ? l : {};
  } catch {
    return {};
  }
};
/** Ella nombró en su mensaje algo que dejó en la bandeja: ya no hay que ofrecerle que Claude lo lea. */
export function apuntarPedidos(raiz, texto) {
  const dicho = plano(String(texto ?? ''));
  const suyos =
    dicho.length < 5000
      ? enBandeja(raiz).filter(
          (x) => path.parse(x.ruta).name.length > 3 && dicho.includes(plano(path.parse(x.ruta).name)),
        )
      : [];
  if (!suyos.length) return;
  const van = {
    ...leerPedidos(raiz),
    ...Object.fromEntries(suyos.map((x) => [rutaRelativa(raiz, x.ruta), huellaDe(x)])),
  };
  fs.mkdirSync(path.dirname(pedidos(raiz)), { recursive: true });
  fs.writeFileSync(
    pedidos(raiz),
    `${JSON.stringify(Object.fromEntries(Object.entries(van).slice(-DE_ELLA)))}\n`,
    'utf8',
  );
}
/**
 * Quien abre su página recién actualizada, o con su copia recién puesta en otro computador: todavía no hay nada anotado de lo que Claude
 * leyó. Lo que ya estaba la última vez que trabajaron se cuenta como visto. Devuelve hasta cuándo, o 0.
 */
function yaLeido(raiz) {
  if (fs.existsSync(archivo(raiz)) || perfilSinLlenar(raiz)) return 0;
  try {
    return fs.statSync(rutaDe(raiz, 'bitacora/ahora.md')).mtimeMs;
  } catch {
    return 0;
  }
}
/**
 * Lo que dejó en la bandeja y Claude no ha visto: su página ofrece leerlo. De una tabla, un texto o un PDF ya sabe qué trae desde que
 * empezó la conversación; de una foto, no, y sale hasta que ella la pida o pase una semana. `fotos`: los PDF que son una foto (sus rutas).
 */
export function sinVer(raiz, ahora = Date.now(), fotos = new Set()) {
  const vistas = new Set(leer(raiz).flatMap((x) => Object.entries(x.archivos ?? {}).map((y) => y.join(' '))));
  const [ya, antes] = [leerPedidos(raiz), yaLeido(raiz)];
  return sinAparte(raiz, enBandeja(raiz)).filter((x) => {
    const [rel, huella] = [rutaRelativa(raiz, x.ruta), huellaDe(x)];
    return (
      x.escrito > antes &&
      ya[rel] !== huella &&
      ([...DE_TEXTO, '.md', ...DE_OFICINA].includes(path.extname(x.ruta).toLowerCase()) && !fotos.has(x.ruta)
        ? !vistas.has(`${rel} ${huella}`)
        : ahora - x.cuando < 7 * 864e5)
    );
  });
}

/** Los archivos que ella soltó o cambió desde la última respuesta, con lo que dicen ahora. '' si ninguno. */
export async function archivosQueCambiaron(raiz, sesion) {
  const antes = suya(raiz, sesion)?.archivos;
  if (!antes) return '';
  const cambiados = sinAparte(raiz, susArchivos(raiz).slice(0, DE_ELLA)).filter((x) => antes[x.rel] !== huellaDe(x));
  if (!cambiados.length) return '';
  const { loQueDice } = await import('./a-mano.mjs'); // casi nunca hace falta: no se carga con cada mensaje
  return [
    di(
      'Desde tu última respuesta llegó o cambió esto en sus archivos. Vale lo de ahora:',
      'Since your last answer this arrived or changed in their files. Go by what it says now:',
    ),
    loQueDice(raiz, cambiados, { completos: leerKit(raiz).inicio.archivos !== false }),
  ].join('\n');
}

/** Cómo van ahora, para Claude. */
export function comoVan(raiz, ahora = new Date()) {
  const { cola, suyas, decide } = leerListas(raiz, ahora);
  const metas = leerMetas(raiz)
    .filter(progreso)
    .map((m) => `${m.titulo}: ${progreso(m)}`);
  const varias = (rotulo, l) =>
    l.length
      ? [
          `${rotulo}: ${l
            .slice(0, 6)
            .map((x) => x.texto)
            .join(' · ')}${l.length > 6 ? ` (+${l.length - 6})` : ''}`,
        ]
      : [];
  return [
    di(
      `Sus listas van así ahora, ${fechaHoy(ahora)}. Valen estas, no las de antes:`,
      `This is how their lists stand now, ${fechaHoy(ahora)}. Go by these, not the earlier ones:`,
    ),
    ...(cola.length
      ? cola.slice(0, 15).map((x) => `${x.numero}. ${x.texto}`)
      : [di('(la Cola está vacía)', '("Up next" is empty)')]),
    ...varias(di('Solo la persona puede', 'Only they can do'), suyas),
    ...varias(di('Espera su decisión', 'Waiting on their decision'), decide),
    ...(metas.length ? [`${di('Metas', 'Goals')}: ${metas.join(' · ')}`] : []),
  ].join('\n');
}
