// Cómo se escribe donde vive la persona: 1.250 en Colombia y 1,250 en México; "Friday 8 January" en Londres y "Friday, January 8"
// en Nueva York; hoja carta o A4. Lo dice la zona horaria del computador. Si ahí no se habla su idioma, o el lugar no está en
// paises.mjs, como en Colombia o en Estados Unidos.

import { di } from './idiomas.mjs';
import { PAISES, paisDe, zonaDeAqui } from './paises.mjs';

const CON_FORMATO_PROPIO = /^(?:CA|GB|IE|AU|NZ|IN|PH)$/; // en el resto del mundo que habla inglés se escribe como en Londres

/** 'es-MX', 'en-GB'…: para Intl y para el idioma con que Word revisa la ortografía. */
export function region(idioma = di('es', 'en'), zona = zonaDeAqui()) {
  const pais = paisDe(zona);
  if (pais === 'US') return `${idioma}-US`;
  if (PAISES[pais]?.[0] !== idioma || pais === 'CR') return idioma === 'es' ? 'es-CO' : 'en-US'; // en Costa Rica la gente escribe ₡1.250; la norma, ₡1 250
  return `${idioma}-${idioma === 'es' || CON_FORMATO_PROPIO.test(pais) ? pais : 'GB'}`;
}

/** El signo con que ahí se separan los decimales. */
export const decimalDeAqui = (donde = region()) => (1.5).toLocaleString(donde)[1];

/** En casi toda América se imprime en carta; en el resto, en A4. */
export const hojaDeAqui = (zona = zonaDeAqui()) =>
  paisDe(zona) === 'US' ||
  /^(?:Asia\/Manila$|America\/(?!Argentina\/|(?:Buenos_Aires|Montevideo|Asuncion|La_Paz|Sao_Paulo|Fortaleza|Manaus|Bahia|Recife|Belem|Guayaquil|Lima)$))/.test(
    zona,
  )
    ? 'carta'
    : 'a4';
