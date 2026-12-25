// @ts-check
// Cada cambio como un PR: para equipos donde a producción solo llega lo que une una persona. Sube la rama del cambio,
// y nada más que esa, y abre el PR con su evidencia. La rama de producción no se nombra en ningún push, y aquí nadie
// aprueba ni une.
//
// EN: Each change as a PR: for teams where only a person merges into production. It pushes the change's branch, and
// nothing but that branch, and opens the PR with its evidence. The production branch is never named in a push, and
// nothing here approves or merges.

/** @import { Cambio, Firma, Junto, Resultado } from './tipos.mjs' */

import { di } from '../idiomas.mjs';
import { abrirPr, cuerpoDelPr, paraElEquipo } from '../github.mjs';
import { apuntarSi } from './apuntes.mjs';
import { corta, git } from './comandos.mjs';
import { yaNoSale } from './ensayar.mjs';
import { guardar, siguiente } from './lista.mjs';

const ultimosRenglones = (texto) =>
  texto
    .split('\n')
    .filter((l) => l.trim())
    .slice(-5)
    .join('\n');

/**
 * Si se corta en la mitad, correrlo otra vez termina: el PR que ya exista se pone al día.
 * @param {string} raiz
 * @param {Firma} f
 * @param {Cambio} c
 * @param {Junto & { prueba: { sale: string } }} sube
 * @returns {Resultado}
 */
export function dejarEnUnPr(raiz, f, c, { rama, commit, antes, archivos, prueba }) {
  git(f.carpeta, 'switch', '--quiet', rama);
  const parar = yaNoSale(raiz, f);
  if (parar) return { no: parar };
  const sube = git(f.carpeta, 'push', '--no-follow-tags', f.remoto, `${commit}:refs/heads/${rama}`);
  if (!sube.ok) {
    return {
      no: di(
        `el repositorio no dejó subir la rama ${rama}: ${sube.error}`,
        `the repository didn't let the ${rama} branch through: ${sube.error}`,
      ),
    };
  }

  const limpio = (texto) => paraElEquipo(texto, [f.carpeta, raiz]); // sin las carpetas de este computador
  const cuerpo = cuerpoDelPr({
    que: c.que,
    archivos,
    rama: f.rama,
    base: corta(antes),
    prueba: { comando: limpio(f.pruebas), dijo: ultimosRenglones(limpio(prueba.sale)) },
    ensayo: c.ensayado && { ...c.ensayado, comando: limpio(c.ensayado.comando) },
    revision: { commit: corta(commit), dijo: limpio(c.revisado?.dijo) },
  });
  const [titulo] = (c.mensaje ?? c.que).split('\n'); // hay equipos que también revisan el título
  const pr = abrirPr(f.carpeta, { repo: f.repo, rama, base: f.rama, titulo, cuerpo });
  if (pr.error) {
    return {
      no: di(
        `la rama subió, pero el PR no se abrió: ${pr.error}. Córrelo otra vez`,
        `the branch went up, but the PR didn't open: ${pr.error}. Run it again`,
      ),
    };
  }

  Object.assign(c, { estado: 'revision', pr: pr.url });
  f.empujones = 0;
  guardar(raiz, f, c);
  apuntarSi(raiz, f, c, di('espera la revisión de una persona', "waiting for a person's review"));
  return { pr: pr.url, sigue: siguiente(f) };
}
