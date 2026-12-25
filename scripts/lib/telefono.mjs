// Los teléfonos: encontrarlos en lo que escribe la gente y dejarlos como los pide WhatsApp, con su indicativo.
//
// Un número mal armado no falla: le llega a otra persona. Por eso se revisa que tenga las cifras que lleva en su país, y si no
// cuadra se pregunta en vez de adivinar.

import { di } from './idiomas.mjs';
import { PAISES, paisDe } from './paises.mjs';

// Cuántas cifras lleva un celular en cada país, sin el indicativo
const CIFRAS = Object.fromEntries(Object.values(PAISES).map(([, indicativo, cifras]) => [indicativo, cifras]));
/** Lo que se marca antes de un número solo dentro del país, y afuera no va. */
const DE_ADENTRO = {
  52: [/^(?:044|045|01)(?=\d{10}$)/, ''], // México: celulares y larga distancia de antes
  549: [/^0?(11|\d{3}|\d{4})15(?=\d{6,8}$)/, '$1'], // Argentina: 011 15 1234-5678
  55: [/^0(?:\d{2})?(?=\d{10,11}$)/, ''], // Brasil: el 0 y la operadora
};

const DEL_PAIS = () => PAISES[paisDe()]?.[1];
const limpio = (t) =>
  String(t ?? '')
    .normalize('NFKC')
    .replace(/[\u2010-\u2015\u2212\uFE58\uFE63]/g, '-')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069]/g, ''); // un número copiado de una página trae guiones raros y signos que no se ven

/** Con su indicativo ya puesto: '5491123456789', o '' si no tiene las cifras de ese país. De un país que no está en la lista, se cree. */
function deAfuera(n) {
  if (/^54(?!9)/.test(n)) return CIFRAS[549].includes(n.length - 2) ? `549${n.slice(2)}` : '';
  const pais = Object.keys(CIFRAS)
    .filter((p) => n.startsWith(p))
    .sort((a, b) => b.length - a.length)[0];
  if (pais === '52' && /^521\d{10}$/.test(n)) return `52${n.slice(3)}`;
  return pais ? (CIFRAS[pais].includes(n.length - pais.length) ? n : '') : n.length >= 8 && n.length <= 15 ? n : '';
}

/** El número como lo pide WhatsApp, o '' si no cuadra. */
function armado(crudo, indicativo) {
  const solo = crudo.replace(/\D/g, '');
  if (/^\s*\(?\+/.test(crudo)) return deAfuera(solo);
  if (solo.startsWith('00')) return deAfuera(solo.slice(2));
  if (indicativo === '1' && /^011\d{8,}$/.test(solo)) return deAfuera(solo.slice(3));
  const aqui = indicativo === '54' ? '549' : indicativo;
  const [marca, queda] = DE_ADENTRO[aqui] ?? [/^$/, ''];
  const corto = solo.replace(marca, queda).replace(/^0+/, '');
  if (aqui && !CIFRAS[aqui]) return corto.length > 10 && corto.startsWith(aqui) ? corto : `${aqui}${corto}`; // un país que no está en la lista
  if (aqui && CIFRAS[aqui].includes(corto.length)) return `${aqui}${corto}`;
  if (corto.length <= 10 || (aqui === '52' && corto[0] === '1')) return ''; // en México, 1 y diez cifras puede ser de allá o de Estados Unidos
  const conocido = Object.keys(CIFRAS).some((p) => corto.startsWith(p));
  return conocido ? deAfuera(corto) : '';
}

/** '300 123 4567' → '573001234567'. Con + o 00 adelante ya trae su indicativo. */
export function numero(texto, indicativo = DEL_PAIS()) {
  const crudo = limpio(texto).trim();
  if (/[a-z]/i.test(crudo) || crudo.replace(/\D/g, '').length < 7)
    throw new Error(di(`"${crudo}" no es un número de teléfono`, `"${crudo}" isn't a phone number`));
  const listo = armado(crudo, indicativo);
  if (listo) return listo;
  if (!indicativo)
    throw new Error(
      di(
        'escribe el número con su indicativo, así: +57 300 123 4567',
        'write the number with its country code, like this: +1 305 123 4567',
      ),
    );
  const son = CIFRAS[indicativo === '54' ? '549' : indicativo]?.at(0);
  throw new Error(
    di(
      `${crudo} no parece un celular completo${son ? `: aquí son ${son} cifras` : ''}. Si es de otro país, va con su indicativo, así: +34 600 11 22 33`,
      `${crudo} doesn't look like a complete phone number${son ? `: here they have ${son} digits` : ''}. If it's from another country, write its country code, like this: +34 600 11 22 33`,
    ),
  );
}

/**
 * El teléfono que hay en un texto, como está escrito; '' si no hay. Un número corto que va antes («Local 15 300 123 4567») es del
 * nombre. Si hay dos teléfonos pegados sale todo junto: numero() no lo deja pasar.
 */
export function telefonoEn(texto, indicativo = DEL_PAIS()) {
  for (const [corrida] of limpio(texto).matchAll(/\+?\(?\+?\d[\d\s().\-/]*\d/g)) {
    if (corrida.replace(/\D/g, '').length < 7) continue;
    if (armado(corrida, indicativo)) return corrida;
    let antes = '';
    for (const [grupo, cifras] of corrida.matchAll(/(\d+)[^\d+(]*/g)) {
      antes += cifras;
      if (antes.length > 4) break;
      const resto = corrida.slice(corrida.indexOf(grupo) + grupo.length);
      if (armado(resto, indicativo)) return resto;
    }
    return corrida;
  }
  return '';
}

export { limpio as sinSignosRaros };
