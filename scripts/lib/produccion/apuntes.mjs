// @ts-check
// Lo que queda escrito: cada subida, cada PR y cada vuelta atrás, en las aprobaciones de la persona y en su diario.
// Si no se puede escribir, el cambio sigue: el registro que manda es la firma, y dejar producción a medias por un
// archivo sería peor.
//
// EN: What gets written down: every ship, every PR and every rollback, in the person's approvals log and in their
// diary. If it can't be written, the change goes on: the signature file is the record that counts, and leaving
// production halfway over a log is worse.

/** @import { Cambio, Firma } from './tipos.mjs' */

import fs from 'node:fs';
import path from 'node:path';
import { anotarEnDiario, enUnaLinea, fechaHoy, horaAhora, leerParaEscribir } from '../comun.mjs';
import { di } from '../idiomas.mjs';
import { rutaDe } from '../lugares.mjs';
import { corta } from './comandos.mjs';

const enCelda = (texto) => enUnaLinea(texto).replace(/\|/g, '/');

function alDiario(raiz, texto, ahora) {
  try {
    anotarEnDiario(raiz, `- ${horaAhora(ahora)} · ${texto}.`, ahora);
  } catch {
    /* es una ayuda */
  }
}

/**
 * @param {Firma} f
 * @param {Cambio} c
 */
export const apuntarElEnsayo = (raiz, f, c, resultado) =>
  alDiario(raiz, `${di('Ensayo', 'Rehearsal')} (${f.proyecto}): ${enUnaLinea(c.que)} · ${resultado}`);

const TABLA = () =>
  di(
    '# Aprobaciones\n\n| Fecha y hora | Acción exacta | Alcance (qué, dónde, a quién) | Quién aprobó | Cómo ' +
      'revertir | Resultado |\n|---|---|---|---|---|---|',
    '# Approvals\n\n| Date and time | Exact action | Scope (what, where, to whom) | Who approved it | How to ' +
      'undo it | Result |\n|---|---|---|---|---|---|',
  );

/** @param {Cambio} c */
function comoSeQuita(c, volvio) {
  if (c.pr) return `gh pr close ${c.pr}`;
  return volvio
    ? di('ya se devolvió', 'already taken back')
    : `node scripts/produccion.mjs ${di('volver', 'rollback')} ${c.n}`;
}

/**
 * Un renglón en sus aprobaciones: qué subió, con qué firma y cómo se devuelve.
 * @param {Firma} f
 * @param {Cambio} c
 */
export function apuntarSi(raiz, f, c, resultado, { volvio = '', ahora = new Date() } = {}) {
  const accion = c.pr ? di('Abrir un PR', 'Open a PR') : di('Subir a producción', 'Ship to production');
  const donde = c.pr ?? f.sana.map((s) => s.url).join(', ');
  const firmada = new Date(f.firmada);
  const fila = [
    `${fechaHoy(ahora)} ${horaAhora(ahora)}`,
    [accion, enCelda(c.que), corta(volvio || c.subio || c.commit)].join(' · '),
    enCelda(`${f.proyecto}: ${donde}`),
    `«${enCelda(f.palabras)}» (${di('lista firmada el', 'list signed on')} ${fechaHoy(firmada)} ${horaAhora(firmada)})`,
    comoSeQuita(c, volvio),
    enCelda(resultado),
  ].join(' | ');
  const ruta = rutaDe(raiz, 'bitacora/aprobaciones.md');
  try {
    const tabla = fs.existsSync(ruta) ? leerParaEscribir(ruta) : TABLA();
    const sinVacias = tabla.replace(/^\|(?:\s*\|){5,}\s*\r?\n?/m, '').trimEnd();
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, `${sinVacias}\n| ${fila} |\n`);
  } catch {
    /* queda en la firma y en el diario */
  }
  alDiario(
    raiz,
    `${c.pr ? 'PR' : di('Producción', 'Production')} (${f.proyecto}): ${enCelda(c.que)} · ${enCelda(resultado)}`,
    ahora,
  );
}
