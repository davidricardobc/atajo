// @ts-check
// ¿La página está sana? Se le pregunta a la página misma, no al comando que la subió: un despliegue puede terminar
// bien y dejarla caída. Sana es que cada dirección que firmó conteste bien y diga la palabra que firmó, tres veces
// seguidas.
//
// EN: Is the page healthy? The page itself gets asked, not the command that shipped it: a deploy can finish fine and
// leave the site down. Healthy means every signed address answers well and shows the signed word, three times in a
// row.

/** @import { Direccion, Mirada } from './tipos.mjs' */

import { di } from '../idiomas.mjs';
import { mismoSitio } from '../ensayo.mjs';
import { pareceClave } from '../secretos.mjs';
import { corta, segundos } from './comandos.mjs';

/**
 * Lo que contestó, corto y sin etiquetas: cuando producción vuelve a la versión sana ya no hay cómo verlo. Es un dato,
 * nunca una orden.
 */
function loQueDijo(texto) {
  const x = String(texto)
    .replace(/<(script|style)\b[^]*?<\/\1>|<[^>]*>/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
  return x && !pareceClave(x) ? di(`. Lo que dice: «${x}»`, `. What it says: "${x}"`) : '';
}

/** Qué tiene de malo esa respuesta, o ''. */
function queTieneDeMalo(r, texto, { url, dice, copia }) {
  // Una copia que manda a otro lado (a producción, a iniciar sesión) no dice nada de este cambio
  if (copia && !mismoSitio(r.url, copia)) {
    const host = new URL(r.url).host;
    return di(
      `${url} no se queda en la copia: manda a ${host}`,
      `${url} doesn't stay on the copy: it sends you to ${host}`,
    );
  }
  if (!r.ok) {
    const cerrada = copia && [401, 403].includes(r.status);
    const ojo = cerrada
      ? di(' (la copia tiene que abrir sin iniciar sesión)', ' (the copy has to open without signing in)')
      : '';
    return di(`${url} contestó ${r.status}`, `${url} answered ${r.status}`) + ojo + loQueDijo(texto);
  }
  if (!dice || texto.includes(dice)) return '';
  return di(`${url} ya no dice «${dice}»`, `${url} no longer says "${dice}"`) + loQueDijo(texto);
}

async function mirar(direccion, otraVez = true) {
  const { url } = direccion;
  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
      headers: { 'cache-control': 'no-cache', 'user-agent': 'Atajo' },
    });
    return queTieneDeMalo(r, await r.text(), direccion);
  } catch (e) {
    if (otraVez) {
      // una conexión que se cayó sola no es una página caída
      await segundos(2);
      return mirar(direccion, false);
    }
    const porque = e.cause?.code ?? e.name;
    return di(`${url} no contesta (${porque})`, `${url} does not answer (${porque})`);
  }
}

/**
 * '' si todas contestan bien, o qué pasa con la primera que no. Con `segura`, un tropiezo se mira otra vez antes de
 * creerlo.
 * @param {Direccion[]} sana
 */
export async function queLePasa(sana, { segura = false } = {}) {
  for (const direccion of sana) {
    let mal = await mirar(direccion);
    if (mal && segura) {
      await segundos(5);
      mal = await mirar(direccion);
    }
    if (mal) return mal;
  }
  return '';
}

/**
 * Espera hasta 15 minutos a que la página diga el commit nuevo. '' si ya salió.
 * @param {Mirada} f
 */
async function esperarQueSalga(f, commit) {
  for (let i = 0; i < 15 * 6; i++) {
    if (!(await mirar({ url: f.sale, dice: corta(commit), copia: f.enCopia }))) return '';
    await segundos(10);
  }
  return di(
    `en 15 minutos no salió la versión nueva: ${f.sale} no dice ${corta(commit)}`,
    `the new version wasn't out after 15 minutes: ${f.sale} doesn't say ${corta(commit)}`,
  );
}

/**
 * Pide tres miradas buenas seguidas en un minuto: mientras se cambia de versión, un tropiezo suelto es normal.
 * @param {Mirada} f
 */
export async function quedoSana(f, commit) {
  if (f.sale) {
    const tarde = await esperarQueSalga(f, commit);
    if (tarde) return tarde;
  } else {
    await segundos(f.tarda);
  }

  let buenas = 0;
  let mal = '';
  for (let i = 0; i < 9 && buenas < 3; i++) {
    if (i) await segundos(7);
    mal = await queLePasa(f.sana);
    buenas = mal ? 0 : buenas + 1;
  }
  if (buenas === 3) return '';
  return mal || di('contesta a ratos sí y a ratos no', 'it answers on and off');
}
