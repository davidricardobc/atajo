// @ts-check
// ¿Este proyecto se puede llevar hasta producción sin nadie mirando? Se revisa antes de pedir la firma, y devuelve
// todo lo que falta junto: git, la rama, cómo sale, las pruebas, la página y la copia para ensayar.
//
// EN: Can this project go to production with nobody watching? Checked before asking for the signature, and everything
// missing comes back together: git, the branch, how it ships, the tests, the page and the copy to rehearse on.

/** @import { Como } from './tipos.mjs' */

import fs from 'node:fs';
import path from 'node:path';
import { leerTexto } from '../comun.mjs';
import { comoEnsayar, esProduccion, tocaProduccion } from '../ensayo.mjs';
import { soloAvisa } from '../git.mjs';
import { miraLaRama, repoDeGitHub } from '../github.mjs';
import { di } from '../idiomas.mjs';
import { cola, correr, git, hayRama, ramaDeAhora, sinGuardar } from './comandos.mjs';
import { queLePasa } from './salud.mjs';

const leerJson = (ruta) => {
  try {
    return JSON.parse(leerTexto(ruta));
  } catch {
    return null;
  }
};

/** Con qué se prueba, si el proyecto lo dice. */
function pruebasDe(carpeta) {
  const hay = (...cuales) => cuales.some((x) => fs.existsSync(path.join(carpeta, x)));
  const guion = leerJson(path.join(carpeta, 'package.json'))?.scripts?.test;
  if (guion && !/no test specified/.test(guion)) {
    if (hay('pnpm-lock.yaml')) return 'pnpm test';
    if (hay('yarn.lock')) return 'yarn test';
    return hay('bun.lock', 'bun.lockb') ? 'bun run test' : 'npm test';
  }
  if (hay('pytest.ini', 'conftest.py', 'tests/conftest.py')) return 'python -m pytest -q';
  if (hay('go.mod')) return 'go test ./...';
  return hay('Cargo.toml') ? 'cargo test' : '';
}

/** El repositorio remoto: `origin` si está, o el primero. */
function elRemoto(carpeta) {
  const todos = git(carpeta, 'remote').sale.split('\n').filter(Boolean);
  return todos.includes('origin') ? 'origin' : (todos[0] ?? '');
}

/** La rama que sale a producción, si no la dijeron: la principal del remoto, main, master o la que esté abierta. */
function laDeProduccion(carpeta, remoto) {
  const principal = remoto && git(carpeta, 'symbolic-ref', '--short', `refs/remotes/${remoto}/HEAD`).sale;
  return (
    (principal && principal.replace(`${remoto}/`, '')) ||
    ['main', 'master'].find((r) => hayRama(carpeta, r)) ||
    ramaDeAhora(carpeta)
  );
}

function faltaEnGit(carpeta, { rama }) {
  const falta = [];
  if (!rama || !hayRama(carpeta, rama)) {
    const cual = rama ? ` «${rama}»` : '';
    const which = rama ? ` "${rama}"` : '';
    falta.push(
      di(
        `no encontré la rama de producción${cual} (--rama main)`,
        `I didn't find the production branch${which} (--rama main)`,
      ),
    );
  }
  if (!git(carpeta, 'config', 'user.email').sale) {
    falta.push(
      di(
        'git no sabe a nombre de quién guardar (git config user.name y user.email)',
        "git doesn't know whose name to save under (git config user.name and user.email)",
      ),
    );
  }
  if (sinGuardar(carpeta)) {
    falta.push(di('hay cambios sin guardar en git', 'there are changes not committed to git'));
  } else if (rama && ramaDeAhora(carpeta) !== rama) {
    falta.push(
      di(
        `el proyecto está en otra rama: pásalo a ${rama} (git switch ${rama})`,
        `the project is on another branch: move it to ${rama} (git switch ${rama})`,
      ),
    );
  }
  return falta;
}

/**
 * Por dónde sale: por PR, por la rama o con un comando. `github` es lo que GitHub dice de esa rama.
 * @param {Como} como
 * @param {{ protegida?: boolean, porque?: string }} github
 */
function faltaParaSalir({ rama, remoto, desplegar, porPr }, github) {
  if (porPr) {
    return [
      github.porque && di(`no puedo abrir un PR: ${github.porque}`, `I can't open a PR: ${github.porque}`),
      desplegar &&
        di(
          'con --por-pr no se despliega nada: quita --desplegar',
          'with --por-pr nothing is deployed: take out --desplegar',
        ),
    ];
  }
  return [
    github.protegida &&
      di(
        `la rama ${rama} está protegida: ahí los cambios entran por PR. Firma la lista con --por-pr y cada uno ` +
          'queda como un PR para tu equipo',
        `the ${rama} branch is protected: changes get in through a PR there. Sign the list with --por-pr and ` +
          'each one is left as a PR for your team',
      ),
    !remoto &&
      !desplegar &&
      di(
        'no sé cómo sale a producción: ni tiene un repositorio remoto ni dijiste el comando (--desplegar)',
        "I don't know how it gets to production: there's no remote repository and no command (--desplegar)",
      ),
  ];
}

/**
 * Con un push, el servicio despliega por su cuenta: sin esto se miraría la versión de antes.
 * @param {Como} como
 */
function faltaSaberCuandoSale({ remoto, desplegar, tarda, sale, porPr }) {
  if (porPr || !remoto || desplegar || tarda || sale) return '';
  return di(
    'no sé cuándo sale después de subir: cuántos segundos se demora (--tarda 120) o una dirección que diga el ' +
      'commit (--sale https://…/version)',
    "I don't know when it's out after a push: how many seconds it takes (--tarda 120) or an address that shows " +
      'the commit (--sale https://…/version)',
  );
}

/** @param {Como} como */
async function faltaEnLaPagina({ sana, ensayar, porPr }) {
  if (!sana.length) {
    if (porPr && !ensayar) return ''; // nada llega a producción ni a una copia: no hay página que mirar
    return di(
      'no sé cómo ver si está sana: dame una dirección que conteste (--sana https://…)',
      "I don't know how to tell if it's healthy: give me an address that answers (--sana https://…)",
    );
  }
  const mal = await queLePasa(sana, { segura: true });
  return mal && di(`hoy no está sana: ${mal}`, `it's not healthy today: ${mal}`);
}

/**
 * Lo que no deja firmar ese ensayo: que la copia no sea una copia, o que no haya cómo reconocerla.
 * @param {Como & { carpeta: string }} f
 */
function faltaEnElEnsayo(f) {
  if (!f.ensayar) {
    return [
      f.copia &&
        di(
          "la copia (--copia) necesita el comando que pone el cambio ahí (--ensayar '…')",
          "the copy (--copia) needs the command that puts the change there (--ensayar '…')",
        ),
    ];
  }
  const mal = tocaProduccion(f.ensayar, f);
  return [
    mal && di(`el ensayo no puede ir a producción: ${mal}`, `the rehearsal can't go to production: ${mal}`),
    f.copia &&
      esProduccion(f.copia, f) &&
      di(
        `la copia (${f.copia}) es la misma dirección de producción: tiene que ser otra`,
        `the copy (${f.copia}) is the same address as production: it has to be another one`,
      ),
    f.sana.length &&
      !f.sana.some((s) => s.dice) &&
      di(
        'no hay cómo reconocer la copia: dame una palabra que solo salga cuando tu página carga bien (--dice ' +
          "'Carrito')",
        "there's no way to recognize the copy: give me a word that only shows when your page loads well (--dice " +
          "'Cart')",
      ),
  ];
}

/** Si ya fallaban, después nadie sabría si las dañó el cambio. */
async function fallanDesdeAntes(carpeta, pruebas) {
  const r = await correr(pruebas, carpeta, { mas: { CI: '1' } });
  if (r.ok) return '';
  return (
    `${di(`las pruebas fallan desde antes (${pruebas})`, `the tests were already failing (${pruebas})`)}:\n` +
    `${cola(r.sale, 600)}`
  );
}

/**
 * Lo que se va a firmar: lo que dijeron, y lo que falte se busca en el proyecto.
 * @param {string} carpeta
 * @param {string} remoto
 * @param {Partial<Como>} pide
 * @returns {Como}
 */
function loQueSeFirma(carpeta, remoto, pide) {
  const {
    rama = '',
    pruebas = '',
    desplegar = '',
    ensayar = '',
    copia = '',
    volver = '',
    registro = '',
    sana = [],
    tarda,
    sale = '',
  } = pide;
  return {
    rama: rama || laDeProduccion(carpeta, remoto),
    remoto,
    pruebas: pruebas || pruebasDe(carpeta),
    desplegar,
    ensayar: ensayar.trim(),
    copia: copia.trim(),
    volver,
    registro,
    sana,
    sale,
    tarda: Number(tarda) || (desplegar ? 5 : 0),
  };
}

function elRepositorio(carpeta, remoto) {
  if (!remoto) return '';
  const direccion = (...pide) => repoDeGitHub(git(carpeta, ...pide).sale);
  return direccion('config', '--get', `remote.${remoto}.url`) || direccion('remote', 'get-url', remoto);
}

/**
 * Qué falta para poder firmar. Devuelve { falta, como, aviso, nota }: las frases de lo que falta, lo que se va a
 * firmar, cómo podría ensayar si no tiene dónde, y por qué no se pudo saber si la rama está protegida.
 */
export async function estaListo(carpeta, pide = {}) {
  if (soloAvisa() || !git(carpeta, 'rev-parse', '--git-dir').ok) {
    return {
      falta: [
        di(
          'no está en git: sin eso no hay a qué volver',
          "it's not in git: without that there's nothing to go back to",
        ),
      ],
      como: {},
    };
  }
  const remoto = elRemoto(carpeta);
  const repo = elRepositorio(carpeta, remoto);
  const como = loQueSeFirma(carpeta, remoto, pide);
  if (pide.porPr) Object.assign(como, { porPr: pide.porPr, repo });
  const github =
    remoto && como.rama
      ? miraLaRama(carpeta, repo, como.rama)
      : { porque: di('no tiene un repositorio remoto', 'it has no remote repository') };

  const falta = [
    ...faltaEnGit(carpeta, como),
    ...faltaParaSalir(como, github),
    !como.pruebas &&
      di(
        'no tiene pruebas automáticas (o dime cómo se corren: --pruebas)',
        'it has no automated tests (or tell me how to run them: --pruebas)',
      ),
    await faltaEnLaPagina(como),
    faltaSaberCuandoSale(como),
    ...faltaEnElEnsayo({ ...como, carpeta }),
  ].filter(Boolean);
  // de último: es lo que más se demora
  const fallan = falta.length ? '' : await fallanDesdeAntes(carpeta, como.pruebas);
  return {
    falta: fallan ? [fallan] : falta,
    como,
    aviso: como.ensayar ? '' : comoEnsayar(carpeta),
    nota: remoto && !como.porPr ? (github.porque ?? '') : '',
  };
}
