// Lo que hablaron: cada cosa que la persona le dijo a Atajo, con lo que él le contestó, queda en su carpeta en texto corriente.
//
// Atajo guardaba lo que él decidía anotar, y lo demás se perdía al cerrar. Le cotizó de palabra a «una señora con un perro» y al
// otro día, cuando ella dijo «la señora del perro ya depositó», nadie sabía de quién hablaba. Ahora lo guarda un programa, siempre:
// no gasta tokens y no depende de que alguien se acuerde.
//
// - Un archivo por mes, en mis-cosas/bitacora/charlas/. Lo encuentra buscar.mjs; ella lo lee en «Tus archivos» y lo borra cuando quiera.
// - Se apaga con "charlas": false en mis-cosas/ajustes.json. Un «esto no lo guardes» deja ese mensaje por fuera.
// - Lo que trae una clave o una tarjeta no se guarda. Lo que le redactó para mandar está completo en borradores.md: aquí solo se dice.
//
// Llega en dos partes: al-escribir.mjs oye lo que ella dijo (`oir`) y cierre.mjs lo que Atajo contestó (`apuntar`).

import fs from 'node:fs';
import path from 'node:path';
import { esSobre, recado } from './borradores.mjs';
import { deAUno, fechaHoy, horaAhora, leerKit, leerTexto } from './comun.mjs';
import { comoTexto, leerDocumento } from './documento.mjs';
import { di } from './idiomas.mjs';
import { lugar, rutaDe } from './lugares.mjs';
import { pareceClave } from './secretos.mjs';

const CARPETA = 'bitacora/charlas';
const [DIJO, CONTESTO] = [400, 900]; // letras: lo que pasa de ahí ya quedó en un archivo o en un borrador
const DIA = 864e5;

/** «Esto no lo guardes», «que quede entre nosotros», "off the record": ese mensaje no queda en ninguna parte. */
const NO_LO_GUARDES =
  /(?<!\p{L})no\s+(?:me\s+)?(?:l[oa]s?\s+(?:vaya[sn]?\s+a\s+(?:guard|anot|registr)ar|(?:guard|anot|registr)(?:es?|[eé]s|en))(?!\p{L})|(?:guard|anot|registr)(?:es?|[eé]s|en)\s+(?:est[oea]|eso|nada|lo\s+que)(?!\p{L}))|(?<!\p{L})entre\s+(?:nosotros|(?:t[uú]|usted|vos)\s+y\s+yo)(?!\p{L})|\b(?:don'?t|do\s+not)\s+(?:save|keep|store|record|note|write\s+down)\s+(?:this|that|it|any)\b|\boff\s+the\s+record\b|\bbetween\s+(?:you\s+and\s+me|us)\b/iu;
const NO_ES_DE_ELLA = /^\s*(?:<[a-z][\w-]*>|\[SYSTEM\b|\/\w+\s*$)/i; // un aviso del programa, o una orden suelta

const corta = (t, tope) => {
  if (t.length <= tope) return t;
  const en = t.lastIndexOf(' ', tope);
  return `${t.slice(0, en > tope * 0.6 ? en : tope).replace(/[\s,;:·(]+$/, '')}…`;
};
/** Varios renglones en uno, sin las marcas con que están escritos. */
const enUno = (t) =>
  t
    .split(/\r?\n/)
    .map((l) =>
      l
        .replace(/[*`]/g, '')
        .replace(/^\s*(?:[-•>#]+|\d+[.)])\s+/, '')
        .trim(),
    )
    .filter(Boolean)
    .reduce((r, l) => (r ? `${r}${/[.:!?…][)»"]?$/.test(r) ? '' : ' ·'} ${l}` : l), '');

/** Lo que Atajo contestó, en un renglón. Un mensaje para otra persona solo se nombra. */
function enCorto(respuesta) {
  const { bloques } = leerDocumento(String(respuesta ?? ''));
  return enUno(
    bloques
      .map((b, k) => {
        if (b.t !== 'cita' && b.t !== 'codigo') return esSobre(b) ? '' : comoTexto([b]);
        const { para } = recado(b, bloques.slice(0, k));
        return para
          ? di(`(Y le escribió el mensaje para ${para}.)`, `(And wrote the message to ${para}.)`)
          : di('(Y el texto que pidió.)', '(And the text they asked for.)');
      })
      .filter(Boolean)
      .join('\n'),
  );
}

// ---------- Guardar ----------

const pendientes = (raiz) => path.join(raiz, '.atajo', 'oido');
const pendiente = (raiz, sesion) =>
  path.join(pendientes(raiz), `${/^[\w-]{1,64}$/.test(sesion ?? '') ? sesion : 'una'}.json`);
const leerPendiente = (ruta) => {
  try {
    return JSON.parse(leerTexto(ruta));
  } catch {
    return null;
  }
};

/** Lo que ella acaba de decir. Espera ahí hasta que Atajo conteste. */
export function oir(raiz, { sesion, texto }, ahora = new Date()) {
  if (leerKit(raiz).charlas === false) return;
  const ruta = pendiente(raiz, sesion);
  const antes = leerPendiente(ruta);
  if (antes?.contesto) escribir(raiz, antes); // la conversación siguió antes de que se guardara
  fs.rmSync(ruta, { force: true });
  const dicho = String(texto ?? '');
  if (!dicho.trim() || NO_ES_DE_ELLA.test(dicho) || NO_LO_GUARDES.test(dicho) || dicho.split(/\r?\n/).some(pareceClave))
    return;
  fs.mkdirSync(pendientes(raiz), { recursive: true });
  for (const x of fs.readdirSync(pendientes(raiz))) {
    const r = path.join(pendientes(raiz), x);
    try {
      if (ahora - fs.statSync(r).mtimeMs > 2 * DIA) fs.rmSync(r, { force: true });
    } catch {
      /* lo borró otra sesión */
    }
  }
  fs.writeFileSync(ruta, JSON.stringify({ dijo: corta(enUno(dicho), DIJO), cuando: ahora.getTime() }), { mode: 0o600 });
}

/** Lo que Atajo contestó. `sigue`: el cierre le pidió algo más, y lo que diga después suele ser «listo, quedó anotado»: vale la respuesta de verdad. */
export function apuntar(raiz, { sesion, respuesta, sigue = false }) {
  const ruta = pendiente(raiz, sesion);
  const p = leerPendiente(ruta);
  if (!p) return;
  const nueva = String(respuesta ?? '')
    .split(/\r?\n/)
    .some(pareceClave)
    ? null
    : corta(enCorto(respuesta), CONTESTO);
  if (nueva === null) {
    fs.rmSync(ruta, { force: true });
    return;
  }
  const contesto = p.contesto && nueva.length < p.contesto.length * 0.4 ? p.contesto : nueva;
  if (sigue) {
    fs.writeFileSync(ruta, JSON.stringify({ ...p, contesto }), { mode: 0o600 });
    return;
  }
  fs.rmSync(ruta, { force: true });
  escribir(raiz, { ...p, contesto: contesto || di('(No alcanzó a contestar.)', '(It could not answer.)') });
}

const enDia = (f) => {
  const t = f.toLocaleDateString(di('es-CO', 'en-US'), { weekday: 'long', day: 'numeric', month: 'long' });
  return di(`${t[0].toUpperCase()}${t.slice(1).replace(',', '')}`, t);
};
/** Cómo se llama un mes de estos, para ella. */
export function tituloDelMes(rel) {
  const [, a, m] = /(\d{4})-(\d{2})\.md$/.exec(rel) ?? [];
  if (!a) return '';
  const mes = new Date(Number(a), Number(m) - 1, 1).toLocaleDateString(di('es-CO', 'en-US'), { month: 'long' });
  return di(`Lo que hablamos en ${mes} de ${a}`, `What we talked about in ${mes} ${a}`);
}

function escribir(raiz, { dijo, contesto, cuando }) {
  const f = new Date(cuando);
  const rel = `${CARPETA}/${fechaHoy(f).slice(0, 7)}.md`;
  const ruta = rutaDe(raiz, rel);
  deAUno(raiz, () => {
    let t = '';
    try {
      t = leerTexto(ruta).replaceAll('\r\n', '\n');
    } catch {
      /* el primero del mes */
    }
    const [cabeza, dia] = [
      `# ${tituloDelMes(rel)}\n\n${di(`Se guarda solo, para encontrar después lo que Atajo contestó. Se puede borrar cualquier parte. Se apaga en ${lugar(raiz, 'ajustes.json')}, con "charlas": false.`, `Saved automatically, so what Atajo answered can be found later. Any part of it can be deleted. To turn it off: "charlas": false in ${lugar(raiz, 'ajustes.json')}.`)}\n`,
      `## ${enDia(f)}`,
    ];
    const va = t ? t.replace(/\n*$/, '\n') : cabeza;
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(
      ruta,
      `${va}${va.match(/^## .+$/gm)?.at(-1) === dia ? '' : `\n${dia}\n`}\n**${horaAhora(f)} · ${dijo}**\n${contesto}\n`,
      'utf8',
    );
  });
}

// ---------- Leer ----------

/** Todos los meses, si la persona lo pide. */
export const borrarHablado = (raiz) => fs.rmSync(rutaDe(raiz, CARPETA), { recursive: true, force: true });
export const esHablado = (dentro) => /^bitacora\/charlas\/\d{4}-\d{2}\.md$/.test(dentro);

/** Lo de un mes, de lo más viejo a lo más nuevo: [{ dia: '2027-01-04', hora, dijo, contesto }]. */
export function leerHablado(ruta) {
  const mes = /(\d{4}-\d{2})\.md$/.exec(ruta)?.[1];
  const l = [];
  let dia = '';
  for (const x of leerTexto(ruta).split(/\r?\n/)) {
    const [, n] = /^## \D*(\d{1,2})(?!\d)/.exec(x) ?? [];
    const [, hora, dijo] = /^\*\*(\d{2}:\d{2}) · (.*)\*\*\s*$/.exec(x) ?? [];
    if (n) dia = `${mes}-${n.padStart(2, '0')}`;
    else if (hora && dia) l.push({ dia, hora, dijo, contesto: '' });
    else if (x.trim() && l.length) l.at(-1).contesto += `${l.at(-1).contesto ? ' ' : ''}${x.trim()}`;
  }
  return l;
}

/** «lunes 4 de enero, 08:14»; con `ahora`, «hoy 08:14» o «ayer 16:20». */
export function cuandoFue({ dia, hora }, ahora) {
  const hace = ahora ? Math.round((Date.parse(`${fechaHoy(ahora)}T12:00`) - Date.parse(`${dia}T12:00`)) / DIA) : NaN;
  const escrito = enDia(new Date(`${dia}T12:00`));
  return hace === 0
    ? di(`hoy ${hora}`, `today ${hora}`)
    : hace === 1
      ? di(`ayer ${hora}`, `yesterday ${hora}`)
      : `${di(escrito.toLowerCase(), escrito)}, ${hora}`;
}

/** Lo último que hablaron, para que la conversación siguiente sepa de qué habla ella. Texto para Claude, o ''. */
export function loUltimoHablado(raiz, ahora = new Date(), cuantas = 3) {
  if (leerKit(raiz).charlas === false) return '';
  let meses = [];
  try {
    meses = fs
      .readdirSync(rutaDe(raiz, CARPETA))
      .filter((x) => /^\d{4}-\d{2}\.md$/.test(x))
      .sort();
  } catch {
    return '';
  }
  const l = [];
  for (const m of meses.slice(-2).reverse())
    if (l.length < cuantas) l.unshift(...leerHablado(path.join(rutaDe(raiz, CARPETA), m)));
  return l
    .slice(-cuantas)
    .map((x) => `- ${cuandoFue(x, ahora)} · «${corta(x.dijo, 140)}» → ${corta(x.contesto, 320)}`)
    .join('\n');
}
