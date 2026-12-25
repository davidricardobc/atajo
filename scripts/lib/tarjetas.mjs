// Los contactos que salen de un celular, de Google o de Outlook en un .vcf.

import { di } from './idiomas.mjs';

export const CORREO = /[^\s@<>"',;·|()[\]]+@[^\s@<>"',;·|()[\]]+\.[^\s@<>"',;·|()[\].]{2,}/;
export const TELEFONO = /\+?\(?\d[\d\s().-]{5,}\d/;

function deQP(t, juego) {
  const bytes = Buffer.from(
    t.replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))),
    'latin1',
  );
  return new TextDecoder(/8859|1252/.test(juego) ? 'windows-1252' : 'utf-8').decode(bytes);
}

/** Las tarjetas de un .vcf (de Android, de iPhone o de Google). */
export function deVcf(texto) {
  const lineas = [];
  for (const l of texto.split(/\r?\n/)) {
    const antes = lineas.at(-1);
    if (antes !== undefined && /QUOTED-PRINTABLE/i.test(antes.split(':')[0]) && antes.endsWith('='))
      lineas[lineas.length - 1] = antes.slice(0, -1) + l;
    else if (antes !== undefined && /^[ \t]/.test(l)) lineas[lineas.length - 1] = antes + l.slice(1);
    else lineas.push(l);
  }
  const gente = [];
  let c = null;
  for (const l of lineas) {
    if (/^BEGIN:VCARD/i.test(l)) {
      c = { nombre: '', armado: '', empresa: '', celular: '', correo: '', esMovil: false };
      continue;
    }
    if (/^END:VCARD/i.test(l) && c) {
      gente.push({ nombre: c.nombre || c.armado || c.empresa, celular: c.celular, correo: c.correo });
      c = null;
      continue;
    }
    const m = c && /^(?:[\w-]+\.)?([A-Z]+)((?:;[^:]*)?):(.*)$/i.exec(l);
    if (!m) continue;
    const [, que, como, crudo] = m;
    const valor = /QUOTED-PRINTABLE/i.test(como) ? deQP(crudo, como) : crudo;
    const plana = (t) =>
      t
        .replace(/\\n/gi, ' ')
        .replace(/\\([,;\\:])/g, '$1')
        .trim();
    const cual = que.toUpperCase();
    if (cual === 'FN') c.nombre ||= plana(valor);
    else if (cual === 'N') {
      const [apellido = '', primero = '', segundo = ''] = valor.split(/(?<!\\);/).map(plana);
      c.armado = [primero, segundo, apellido].filter(Boolean).join(' ');
    } else if (cual === 'ORG') c.empresa = plana(valor.split(/(?<!\\);/)[0]);
    else if (cual === 'EMAIL') c.correo ||= CORREO.exec(valor)?.[0] ?? '';
    else if (cual === 'TEL') {
      const movil = /CELL|MOBILE|MAIN|IPHONE/i.test(como);
      const n = TELEFONO.exec(valor.replace(/^tel:/i, ''))?.[0].trim() ?? '';
      if (n && (!c.celular || (movil && !c.esMovil))) {
        c.celular = n;
        c.esMovil = movil;
      }
    }
  }
  return gente;
}
/** Lo mismo para leerlo: uno por renglón. */
export function deTarjetas(texto) {
  const l = deVcf(texto).filter((c) => c.nombre || c.celular || c.correo);
  return {
    tipo: di('contactos', 'contacts'),
    nota: l.length === 1 ? '' : di(`${l.length} contactos.`, `${l.length} contacts.`),
    texto: l
      .map((c) => [c.nombre || di('(sin nombre)', '(no name)'), c.celular, c.correo].filter(Boolean).join(' · '))
      .join('\n'),
  };
}
