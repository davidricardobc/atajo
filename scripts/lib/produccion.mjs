// Hasta producción: la persona firma una lista cerrada de cambios (lib/firmas.mjs) y Atajo los sube de a uno, sin preguntarle en cada uno.
// Lo que cuida producción está aquí, en un programa, y no en lo que Claude recuerde:
//
// 1. Cada cambio va en su rama y lo revisa un agente que no vio cómo se hizo (.claude/agents/guardian.md). El veredicto es para ese
//    commit exacto y lo apunta el hook (cierre.mjs), no quien hizo el cambio.
// 2. Producción tiene que estar sana antes de tocarla.
// 3. El cambio se junta en un solo commit y las pruebas corren sobre el resultado, que es lo que de verdad va a salir.
// 4. Si la firma dice dónde ensayar (lib/ensayo.mjs), eso mismo va primero a una copia y se mira ahí. Si no está sana, no sale: producción
//    ni se toca, y la rama de producción de aquí solo se mueve cuando pasó.
// 5. Sube, espera a que salga y mira que siga sana.
// 6. Si no: vuelve a la versión sana, confirma que volvió y le dice a Claude qué falló, para corregir y volver a intentar.
//    A la tercera, contando los ensayos malos, lo aparta y sigue con el siguiente. La lista no se para por un cambio.
// 7. Si ni al volver queda sana, nada más sube hasta recuperarla.
//
// Se usa lo que se firmó: los comandos quedan copiados en la firma, y cambiar un archivo después no los cambia.
// Pagar, leer claves y escribirle a un cliente no están aquí ni firmando. Borrar datos y cambiar cómo se despliega esperan un sí aparte.
//
// En la firma escriben dos: el programa que sube (la lista) y los ganchos (la persona pidió parar, o nadie contestó un permiso).
// Cada uno guarda lo suyo sobre lo último que haya, así ninguno pisa al otro.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { anotarEnDiario, deAUno, enUnaLinea, fechaHoy, horaAhora, leerParaEscribir, leerTexto } from './comun.mjs';
import { bloqueDelEquipo, DICE_FIRMO, firmar, guardarFirma, leerFirma, nombreDelCanal, proponerFirma } from './firmas.mjs';
import { BORRA_DATOS } from './conectores.mjs';
import { finalDe, partes } from './conversacion.mjs';
import { comoEnsayar, enLaCopia, esProduccion, mismoSitio, tocaProduccion, ultimaDireccion } from './ensayo.mjs';
import { abrirPr, comoVanLosPr, cuerpoDelPr, miraLaRama, paraElEquipo, repoDeGitHub } from './github.mjs';
import { soloAvisa } from './git.mjs';
import { di, enLista } from './idiomas.mjs';
import { rutaDe } from './lugares.mjs';
import { nombreEsSecreto, pareceClave, pareceLlave } from './secretos.mjs';

const INTENTOS = 3; // los que no pasan el ensayo o dañan producción
const MINUTO = 60_000;
const HORAS_MAX = 72;
const NADIE_S = 180; // lo que espera un permiso en la pantalla antes de seguir sin él
const rapido = () => Number(process.env.ATAJO_PRODUCCION_RAPIDO) || 0; // solo en las pruebas: cuántos milisegundos dura un «segundo»
const segundos = (s) => new Promise((listo) => { setTimeout(listo, s * (rapido() || 1000)); });

const FINAL = new Set(['arriba', 'apartada', 'revision']); // «revision»: su PR espera a una persona del equipo
const corta = (sha) => String(sha ?? '').slice(0, 7);
const cola = (t, n = 1200) => { const x = String(t ?? '').replace(/\x1b\[[\d;]*[A-Za-z]/g, '').trim(); return x.length > n ? `…${x.slice(-n)}` : x; };

// ---------- git y comandos ----------

const SIN_VENTANAS = { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_EDITOR: 'true', GIT_MERGE_AUTOEDIT: 'no' }; // que nada se quede esperando a alguien
function git(carpeta, ...args) {
  const r = spawnSync('git', ['-C', carpeta, ...args], { encoding: 'utf8', windowsHide: true, maxBuffer: 128e6, timeout: 5 * MINUTO, env: { ...process.env, ...SIN_VENTANAS } });
  return { ok: r.status === 0, sale: String(r.stdout ?? '').trim(), error: cola(r.stderr || r.error?.message || r.stdout, 600) };
}
function deGit(carpeta, ...args) {
  const r = git(carpeta, ...args);
  if (!r.ok) throw new Error(`git ${args[0]}: ${r.error}`);
  return r.sale;
}

/** Corre un comando de los que la persona firmó, y devuelve si salió bien y lo último que dijo (`sale`), y aparte la salida y los avisos. */
function correr(comando, carpeta, { minutos = 10, tope = minutos * MINUTO, mas = {}, callado = false } = {}) {
  return new Promise((listo) => {
    const p = spawn(comando, { shell: true, cwd: carpeta, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...SIN_VENTANAS, ...mas }, detached: process.platform !== 'win32' });
    let dijo = '';
    const aparte = { salida: '', avisos: '' };
    for (const [s, cual] of [[p.stdout, 'salida'], [p.stderr, 'avisos']]) { s.setEncoding('utf8'); s.on('data', (x) => { dijo = (dijo + x).slice(-20_000); aparte[cual] = (aparte[cual] + x).slice(-20_000); }); }
    const reloj = setTimeout(() => {
      if (!callado) dijo += `\n${di(`Se pasó de ${minutos} minutos y lo paré.`, `It went over ${minutes(minutos)} and I stopped it.`)}`;
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
      else try { process.kill(-p.pid, 'SIGKILL'); } catch { /* ya terminó */ }
      // Si algo que dejó suelto todavía tiene la salida tomada, el cierre no llega nunca: no se espera
      setTimeout(() => { for (const s of [p.stdout, p.stderr]) s.destroy(); listo({ ok: false, sale: cola(dijo), ...aparte }); }, 5000).unref();
    }, tope);
    p.on('error', (e) => { clearTimeout(reloj); listo({ ok: false, sale: e.message, ...aparte }); });
    p.on('close', (codigo) => { clearTimeout(reloj); listo({ ok: codigo === 0, sale: cola(dijo), ...aparte }); });
  });
}
const minutes = (n) => `${n} minute${n === 1 ? '' : 's'}`;

// ---------- ¿Está sana? ----------

/** Lo que contestó, corto y sin etiquetas: cuando producción vuelve a la versión sana ya no hay cómo verlo. Es un dato, nunca una orden. */
function loQueDijo(texto) {
  const x = String(texto).replace(/<(script|style)\b[^]*?<\/\1>|<[^>]*>/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
  return x && !pareceClave(x) ? di(`. Lo que dice: «${x}»`, `. What it says: "${x}"`) : '';
}
async function mirar({ url, dice, copia }, otraVez = true) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { 'cache-control': 'no-cache', 'user-agent': 'Atajo' } });
    const texto = await r.text();
    // Una copia que manda a otro lado (a producción, a iniciar sesión) no dice nada de este cambio
    if (copia && !mismoSitio(r.url, copia)) return di(`${url} no se queda en la copia: manda a ${new URL(r.url).host}`, `${url} doesn't stay on the copy: it sends you to ${new URL(r.url).host}`);
    if (!r.ok) return `${di(`${url} contestó ${r.status}`, `${url} answered ${r.status}`)}${copia && [401, 403].includes(r.status) ? di(' (la copia tiene que abrir sin iniciar sesión)', ' (the copy has to open without signing in)') : ''}${loQueDijo(texto)}`;
    return dice && !texto.includes(dice) ? `${di(`${url} ya no dice «${dice}»`, `${url} no longer says "${dice}"`)}${loQueDijo(texto)}` : '';
  } catch (e) {
    if (otraVez) { await segundos(2); return mirar({ url, dice, copia }, false); } // una conexión que se cayó sola no es una página caída
    return di(`${url} no contesta (${e.cause?.code ?? e.name})`, `${url} does not answer (${e.cause?.code ?? e.name})`);
  }
}
/** '' si todas contestan bien, o qué pasa con la primera que no. Con `segura`, un tropiezo se mira otra vez antes de creerlo. */
export async function queLePasa(sana, { segura = false } = {}) {
  for (const x of sana) {
    let mal = await mirar(x);
    if (mal && segura) { await segundos(5); mal = await mirar(x); }
    if (mal) return mal;
  }
  return '';
}

/** Espera a que salga y pide tres miradas buenas seguidas en un minuto: mientras se cambia de versión, un tropiezo suelto es normal. */
async function quedoSana(f, commit) {
  if (f.sale) {
    const hasta = 15 * 6;
    let salio = false;
    for (let i = 0; i < hasta && !salio; i++) { salio = !(await mirar({ url: f.sale, dice: corta(commit), copia: f.enCopia })); if (!salio) await segundos(10); }
    if (!salio) return di(`en 15 minutos no salió la versión nueva: ${f.sale} no dice ${corta(commit)}`, `the new version wasn't out after 15 minutes: ${f.sale} doesn't say ${corta(commit)}`);
  } else await segundos(f.tarda);
  let [buenas, mal] = [0, ''];
  for (let i = 0; i < 9 && buenas < 3; i++) {
    if (i) await segundos(7);
    mal = await queLePasa(f.sana);
    buenas = mal ? 0 : buenas + 1;
  }
  return buenas === 3 ? '' : mal || di('contesta a ratos sí y a ratos no', 'it answers on and off');
}

// ---------- ¿Este proyecto se puede llevar hasta producción? ----------

const leerJson = (ruta) => { try { return JSON.parse(leerTexto(ruta)); } catch { return null; } };
/** Con qué se prueba, si el proyecto lo dice. */
function pruebasDe(carpeta) {
  const hay = (x) => fs.existsSync(path.join(carpeta, x));
  const guion = leerJson(path.join(carpeta, 'package.json'))?.scripts?.test;
  if (guion && !/no test specified/.test(guion)) return hay('pnpm-lock.yaml') ? 'pnpm test' : hay('yarn.lock') ? 'yarn test' : hay('bun.lock') || hay('bun.lockb') ? 'bun run test' : 'npm test';
  if (hay('pytest.ini') || hay('conftest.py') || hay('tests/conftest.py')) return 'python -m pytest -q';
  if (hay('go.mod')) return 'go test ./...';
  return hay('Cargo.toml') ? 'cargo test' : '';
}

/** Qué falta para poder firmar. Devuelve { falta: [frases], como: lo que se va a firmar, aviso: si no hay dónde ensayar, cómo podría, nota: si no se supo de la rama, por qué }. */
export async function estaListo(carpeta, { rama = '', pruebas = '', desplegar = '', ensayar = '', copia = '', volver = '', registro = '', sana = [], tarda, sale = '', porPr = false } = {}) {
  const falta = [];
  if (soloAvisa() || !git(carpeta, 'rev-parse', '--git-dir').ok) return { falta: [di('no está en git: sin eso no hay a qué volver', "it's not in git: without that there's nothing to go back to")], como: {} };
  const remoto = git(carpeta, 'remote').sale.split('\n').filter(Boolean).sort((a, b) => (b === 'origin') - (a === 'origin'))[0] ?? '';
  const suya = rama || (remoto && git(carpeta, 'symbolic-ref', '--short', `refs/remotes/${remoto}/HEAD`).sale.replace(`${remoto}/`, '')) || ['main', 'master'].find((r) => git(carpeta, 'rev-parse', '--verify', '-q', `refs/heads/${r}`).ok) || git(carpeta, 'branch', '--show-current').sale;
  const como = { rama: suya, remoto, pruebas: pruebas || pruebasDe(carpeta), desplegar, ensayar: ensayar.trim(), copia: copia.trim(), volver, registro, sana, sale, tarda: Number(tarda) || (desplegar ? 5 : 0) };
  if (!suya || !git(carpeta, 'rev-parse', '--verify', '-q', `refs/heads/${suya}`).ok) falta.push(di(`no encontré la rama de producción${suya ? ` «${suya}»` : ''} (--rama main)`, `I didn't find the production branch${suya ? ` "${suya}"` : ''} (--rama main)`));
  if (!git(carpeta, 'config', 'user.email').sale) falta.push(di('git no sabe a nombre de quién guardar (git config user.name y user.email)', "git doesn't know whose name to save under (git config user.name and user.email)"));
  if (sinGuardar(carpeta)) falta.push(di('hay cambios sin guardar en git', 'there are changes not committed to git'));
  else if (suya && git(carpeta, 'branch', '--show-current').sale !== suya) falta.push(di(`el proyecto está en otra rama: pásalo a ${suya} (git switch ${suya})`, `the project is on another branch: move it to ${suya} (git switch ${suya})`));
  const repo = remoto ? repoDeGitHub(git(carpeta, 'config', '--get', `remote.${remoto}.url`).sale) || repoDeGitHub(git(carpeta, 'remote', 'get-url', remoto).sale) : '';
  const github = remoto && suya ? miraLaRama(carpeta, repo, suya) : { porque: di('no tiene un repositorio remoto', 'it has no remote repository') };
  if (porPr) {
    Object.assign(como, { porPr, repo });
    if (github.porque) falta.push(di(`no puedo abrir un PR: ${github.porque}`, `I can't open a PR: ${github.porque}`));
    if (desplegar) falta.push(di('con --por-pr no se despliega nada: quita --desplegar', 'with --por-pr nothing is deployed: take out --desplegar'));
  } else if (github.protegida) falta.push(di(`la rama ${suya} está protegida: ahí los cambios entran por PR. Firma la lista con --por-pr y cada uno queda como un PR para tu equipo`, `the ${suya} branch is protected: changes get in through a PR there. Sign the list with --por-pr and each one is left as a PR for your team`));
  if (!porPr && !remoto && !desplegar) falta.push(di('no sé cómo sale a producción: ni tiene un repositorio remoto ni dijiste el comando (--desplegar)', "I don't know how it gets to production: there's no remote repository and no command (--desplegar)"));
  if (!como.pruebas) falta.push(di('no tiene pruebas automáticas (o dime cómo se corren: --pruebas)', 'it has no automated tests (or tell me how to run them: --pruebas)'));
  if (porPr && !ensayar && !sana.length) { /* nada llega a producción ni a una copia: no hay página que mirar */ } else if (!sana.length) falta.push(di('no sé cómo ver si está sana: dame una dirección que conteste (--sana https://…)', "I don't know how to tell if it's healthy: give me an address that answers (--sana https://…)"));
  else { const mal = await queLePasa(sana, { segura: true }); if (mal) falta.push(di(`hoy no está sana: ${mal}`, `it's not healthy today: ${mal}`)); }
  if (!porPr && remoto && !desplegar && !como.tarda && !sale) falta.push(di('no sé cuándo sale después de subir: cuántos segundos se demora (--tarda 120) o una dirección que diga el commit (--sale https://…/version)', "I don't know when it's out after a push: how many seconds it takes (--tarda 120) or an address that shows the commit (--sale https://…/version)"));
  falta.push(...elEnsayo({ ...como, carpeta }));
  if (!falta.length) {
    const r = await correr(como.pruebas, carpeta, { mas: { CI: '1' } });
    if (!r.ok) falta.push(`${di(`las pruebas fallan desde antes (${como.pruebas})`, `the tests were already failing (${como.pruebas})`)}:\n${cola(r.sale, 600)}`);
  }
  return { falta, como, aviso: como.ensayar ? '' : comoEnsayar(carpeta), nota: remoto && !porPr ? github.porque ?? '' : '' };
}
/** Lo que no deja firmar ese ensayo: que la copia no sea una copia, o que no haya cómo reconocerla. */
function elEnsayo(f) {
  if (!f.ensayar) return f.copia ? [di("la copia (--copia) necesita el comando que pone el cambio ahí (--ensayar '…')", "the copy (--copia) needs the command that puts the change there (--ensayar '…')")] : [];
  const mal = tocaProduccion(f.ensayar, f);
  return [
    mal && di(`el ensayo no puede ir a producción: ${mal}`, `the rehearsal can't go to production: ${mal}`),
    f.copia && esProduccion(f.copia, f) && di(`la copia (${f.copia}) es la misma dirección de producción: tiene que ser otra`, `the copy (${f.copia}) is the same address as production: it has to be another one`),
    f.sana.length && !f.sana.some((s) => s.dice) && di("no hay cómo reconocer la copia: dame una palabra que solo salga cuando tu página carga bien (--dice 'Carrito')", "there's no way to recognize the copy: give me a word that only shows when your page loads well (--dice 'Cart')"),
  ].filter(Boolean);
}
const sinGuardar = (carpeta) => git(carpeta, 'status', '--porcelain', '--untracked-files=no').sale;
/** Archivos nuevos que nadie ha metido a git: aquí las pruebas los ven y en producción no van a estar. */
const sueltos = (carpeta) => git(carpeta, '-c', 'core.quotepath=off', 'ls-files', '--others', '--exclude-standard').sale.split('\n').filter(Boolean);
/** Lo que falta por guardar en el proyecto, o ''. Los sueltos que ya estaban cuando firmó no cuentan. */
function porGuardar(f) {
  if (sinGuardar(f.carpeta)) return di("hay cambios sin guardar: node scripts/produccion.mjs revisar N --guardar 'qué cambiaste'", "there are uncommitted changes: node scripts/produccion.mjs review N --guardar 'what you changed'");
  const nuevos = sueltos(f.carpeta).filter((x) => !f.sueltos?.includes(x));
  return nuevos.length ? di(`hay archivos nuevos que no están en git (${nuevos.slice(0, 4).join(', ')}): aquí las pruebas los ven, pero en producción no van a estar. Guárdalos con --guardar o quítalos`, `there are new files not in git (${nuevos.slice(0, 4).join(', ')}): the tests see them here, but they won't be in production. Commit them with --guardar or take them out`) : '';
}

// ---------- La propuesta ----------

const cuando = (ms) => { const d = new Date(ms); return `${d.toLocaleDateString(di('es', 'en'), { weekday: 'long', day: 'numeric', month: 'long' })}, ${d.toLocaleTimeString(di('es-CO', 'en-US'), { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' ')}`; };
const comoSube = (f) => enLista([f.remoto && `git push ${f.remoto} ${f.rama}`, f.desplegar].filter(Boolean));

export function leerHasta(texto, ahora = new Date()) {
  const tope = ahora.getTime() + HORAS_MAX * 60 * MINUTO;
  if (!texto) return ahora.getTime() + 12 * 60 * MINUTO;
  const hasta = new Date(String(texto).trim().replace(' ', 'T')).getTime();
  if (Number.isNaN(hasta)) throw new Error(di(`no entendí hasta cuándo: «${texto}». Va así: --hasta '2026-12-25 06:00'`, `I didn't get until when: "${texto}". It goes like this: --hasta '2026-12-25 06:00'`));
  if (hasta <= ahora.getTime()) throw new Error(di('esa hora ya pasó', 'that time is already past'));
  return Math.min(hasta, tope);
}

/** Con --por-pr, lo primero que se lee es que nada llega a producción. */
function bloquePorPr(f, sana) {
  const esperan = [!f.tambien?.includes('datos') && di('borrar datos', 'deleting data'), !f.tambien?.includes('despliegue') && di('cambiar cómo se despliega', 'changing how it is deployed')].filter(Boolean);
  return [
    `${di('CADA CAMBIO COMO UN PR', 'EACH CHANGE AS A PR')}: ${f.proyecto}`,
    ...f.lista.map((c) => `${c.n}. ${c.que}`),
    di('Nada llega a producción. Cada cambio queda como un PR, y lo une una persona de tu equipo', 'Nothing reaches production. Each change is left as a PR, and a person on your team merges it'),
    `${di('Hasta', 'Until')}: ${cuando(f.hasta)}`,
    f.ensayar ? di('Cada cambio: prueba, revisión, ensayo en una copia, PR', 'Each change: test, review, rehearsal on a copy, PR') : di('Cada cambio: prueba, revisión, PR', 'Each change: test, review, PR'),
    `${di('Se prueba con', 'Tested with')}: ${f.pruebas}`,
    ...(f.ensayar ? [`${di('Se ensaya con', 'Rehearsed with')}: ${f.ensayar}`, `${di('La copia se abre en', 'The copy opens at')}: ${f.copia || di('la dirección que diga ese comando', 'the address that command gives')}`, `${di('La copia está sana si', "The copy is healthy if")}: ${sana}`] : [di('Sin copia para ensayar, y el PR lo dice', 'No copy to rehearse on, and the PR says so')]),
    di(`Sube solo la rama del cambio (atajo/…) a ${f.repo}, y abre el PR hacia ${f.rama}. Nunca empuja a ${f.rama}`, `It pushes only the change's branch (atajo/…) to ${f.repo}, and opens the PR into ${f.rama}. It never pushes to ${f.rama}`),
    f.equipo?.length ? `${di('Dudas', 'Questions')}: ${enLista(f.equipo.map(nombreDelCanal))}` : '',
    f.tambien?.length ? `${di('También puede', 'It can also')}: ${enLista(f.tambien.map((x) => di(...TAMBIEN_EN_PR[x])))}` : '',
    `${di('Por fuera: unir o aprobar un PR, pagar, leer claves y escribirle a un cliente.', 'Left out: merging or approving a PR, paying, reading keys and writing to a client.')}${esperan.length ? di(` Esperan tu sí: ${enLista(esperan)}.`, ` These wait for your yes: ${enLista(esperan)}.`) : ''}`,
    f.reemplaza ? di(`Reemplaza la lista que ya habías firmado, donde faltaba: ${enLista(f.reemplaza)}`, `It replaces the list you had already signed, which still had: ${enLista(f.reemplaza)}`) : '',
    ARRANCA(),
  ].filter(Boolean).join('\n');
}
const TAMBIEN_EN_PR = { despliegue: ['proponer un cambio en cómo se despliega', 'propose a change to how it is deployed'], datos: ['proponer un cambio que BORRA DATOS', 'propose a change that DELETES DATA'] };

/** Lo que Claude le muestra a la persona, tal cual, antes de que firme. */
export function bloqueParaFirmar(f) {
  const sana = enLista(f.sana.map(({ url, dice }) => di(`${url} contesta${dice ? ` y dice «${dice}»` : ''}`, `${url} answers${dice ? ` and says "${dice}"` : ''}`)));
  if (f.porPr) return bloquePorPr(f, sana);
  const tambien = (f.tambien ?? []).map((x) => di(...({ despliegue: ['cambiar cómo se despliega', 'change how it is deployed'], datos: ['BORRAR DATOS de producción', 'DELETE production DATA'] })[x]));
  const esperan = [!f.tambien?.includes('datos') && di('borrar datos', 'deleting data'), !f.tambien?.includes('despliegue') && di('cambiar cómo se despliega', 'changing how it is deployed')].filter(Boolean);
  return [
    `${di('HASTA PRODUCCIÓN', 'ALL THE WAY TO PRODUCTION')}: ${f.proyecto}`,
    ...f.lista.map((c) => `${c.n}. ${c.que}`),
    `${di('Hasta', 'Until')}: ${cuando(f.hasta)}`,
    f.ensayar ? di('Cada cambio: prueba, revisión, ensayo en una copia, producción', 'Each change: test, review, rehearsal on a copy, production') : di('Cada cambio: prueba, revisión, producción', 'Each change: test, review, production'),
    `${di('Se prueba con', 'Tested with')}: ${f.pruebas}`,
    f.ensayar ? `${di('Se ensaya con', 'Rehearsed with')}: ${f.ensayar}\n${di('La copia se abre en', 'The copy opens at')}: ${f.copia || di('la dirección que diga ese comando', 'the address that command gives')}` : di('Sin copia para ensayar: cada cambio sale directo a producción', 'No copy to rehearse on: each change goes straight to production'),
    `${di('Sube con', 'Goes up with')}: ${comoSube(f)}`,
    `${di('Está sana si', "It's healthy if")}: ${sana}`,
    f.ensayar ? di('Si no pasa el ensayo: no sale, y tu página sigue igual', "If it doesn't pass the rehearsal: it doesn't go out, and your page stays the same") : '',
    di(`Si un cambio la daña: vuelve a la versión sana${f.volver ? ` (${f.volver})` : ''}, lo corrige y lo intenta otra vez, hasta ${INTENTOS} veces`, `If a change breaks it: back to the healthy version${f.volver ? ` (${f.volver})` : ''}, fix it and try again, up to ${INTENTOS} times`),
    f.registro ? `${di('Si falla, primero mira', 'If it breaks, it looks first at')}: ${f.registro}` : '',
    f.equipo?.length ? `${di('Dudas', 'Questions')}: ${enLista(f.equipo.map(nombreDelCanal))}` : '',
    tambien.length ? `${di('También puede', 'It can also')}: ${enLista(tambien)}` : '',
    `${di('Por fuera: pagar, leer claves y escribirle a un cliente.', 'Left out: paying, reading keys and writing to a client.')}${esperan.length ? di(` Esperan tu sí: ${enLista(esperan)}.`, ` These wait for your yes: ${enLista(esperan)}.`) : ''}`,
    f.reemplaza ? di(`Reemplaza la lista que ya habías firmado, donde faltaba: ${enLista(f.reemplaza)}`, `It replaces the list you had already signed, which still had: ${enLista(f.reemplaza)}`) : '',
    ARRANCA(),
  ].filter(Boolean).join('\n');
}
const ARRANCA = () => di('Escribe «firmo» y arranca.', 'Type "I sign" and it starts.');

/** Revisa que se pueda y deja la propuesta lista para firmar. */
export async function proponer(raiz, carpeta, cosas, { hasta, equipo = [], tambien = [], sesion, ahora = new Date(), ...pide } = {}) {
  const donde = path.resolve(carpeta || '.');
  const lista = cosas.map(enUnaLinea).filter(Boolean).map((que, i) => ({ n: i + 1, que, estado: 'falta', intentos: [] }));
  if (!lista.length) throw new Error(di("falta la lista: node scripts/firma.mjs produccion <carpeta> 'Primer cambio' 'Segundo cambio'", "the list is missing: node scripts/firma.mjs production <folder> 'First change' 'Second change'"));
  const abierta = leerFirma(raiz, 'produccion');
  if (abierta) { libre(abierta); repararCorte(abierta); }
  const { falta, como, nota } = await estaListo(donde, pide);
  if (falta.length) return { falta };
  const quedaba = abierta && !abierta.cerrada && ahora.getTime() < abierta.hasta ? abierta.lista.filter((c) => !FINAL.has(c.estado)).map((c) => c.que) : [];
  const f = { proyecto: path.basename(donde), carpeta: donde, ...como, hasta: leerHasta(hasta, ahora), equipo, tambien, lista, sueltos: sueltos(donde), ...(quedaba.length && { reemplaza: quedaba }) };
  proponerFirma(raiz, 'produccion', f, { ...(sesion !== undefined && { sesion }), ahora });
  return { bloque: bloqueParaFirmar(f), nota };
}

// ---------- La lista firmada ----------

const vivo = (pid) => { if (!pid) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
/** El que otro programa está subiendo ahora, o null. Mientras tanto el proyecto está en uso: ahí mismo cambia de rama y corre las pruebas. */
const ocupado = (f) => (f.sube && f.pid !== process.pid && Date.now() - f.desde < 90 * MINUTO && vivo(f.pid) ? f.sube : null);
function libre(f) {
  const n = ocupado(f);
  if (n) throw new Error(di(`el ${n} está subiendo ahora mismo: van de a uno. Espera el aviso de que terminó`, `${n} is going up right now: they go one at a time. Wait until you're told it's done`));
}
/** La lista firmada que sigue abierta, o null. */
export function firmada(raiz, ahora = Date.now()) {
  const f = raiz && leerFirma(raiz, 'produccion');
  return f && !f.cerrada && ahora < f.hasta ? f : null;
}
const DE_LOS_GANCHOS = ['cerrada', 'pausa', 'pidio'];
/** Guarda ese cambio de la lista. Lo de los demás, y lo que apuntaron los ganchos mientras tanto, queda como esté. */
function guardar(raiz, f, c) {
  deAUno(raiz, () => {
    const hoy = leerFirma(raiz, 'produccion');
    if (hoy && hoy.firmada !== f.firmada) return; // ya firmó otra
    for (const k of hoy ? DE_LOS_GANCHOS : []) if (hoy[k] === undefined) delete f[k]; else f[k] = hoy[k];
    if (hoy) f.lista.forEach((x, i) => { if (x.n !== c?.n) f.lista[i] = hoy.lista[i]; });
    guardarFirma(raiz, 'produccion', f);
  });
}
/** Lo que escribe un gancho: sobre lo último que haya. */
function cambiar(raiz, cambio) {
  return deAUno(raiz, () => { const f = leerFirma(raiz, 'produccion'); if (f) { cambio(f); guardarFirma(raiz, 'produccion', f); } return f; });
}
const laQue = (f, n) => { const c = f.lista.find((x) => x.n === Number(n)); if (!c) throw new Error(di(`no hay un ${n} en la lista: van del 1 al ${f.lista.length}`, `there's no ${n} on the list: it goes from 1 to ${f.lista.length}`)); return c; };
/** La que sigue: primero las que no se han tocado; lo que quedó esperando, de último. */
export const siguiente = (f) => f.lista.find((c) => c.estado === 'subiendo') ?? f.lista.find((c) => c.estado === 'falta') ?? null;

function abierta(raiz, ahora = Date.now()) {
  const f = leerFirma(raiz, 'produccion');
  if (!f) throw new Error(di('no hay una lista firmada. Propón una (node scripts/firma.mjs produccion) y la persona la firma', "there's no signed list. Propose one (node scripts/firma.mjs production) and the person signs it"));
  if (f.cerrada) throw new Error(di('esa lista ya se cerró. Para subir algo más hay que firmar otra', 'that list is closed. To ship anything else, a new one has to be signed'));
  if (ahora >= f.hasta) throw new Error(di(`la firma se venció (${cuando(f.hasta)}). Lo que falta necesita una nueva`, `the signature ran out (${cuando(f.hasta)}). What's left needs a new one`));
  libre(f);
  return f;
}
/** Lo mismo, para lo que hace avanzar la lista: en pausa no. */
function andando(raiz) {
  const f = abierta(raiz);
  if (f.pausa) throw new Error(di('la persona pidió parar: la lista está en pausa. Cuando te escriba «sigue», continúa', 'the person asked to stop: the list is paused. When they type "go on", it continues'));
  repararCorte(f);
  return f;
}
/** ¿Lo que hay abierto es el cambio que juntó este programa, o lo que había justo antes? */
const esLoJunto = (f, c) => git(f.carpeta, 'rev-parse', 'HEAD').sale === c.antes || (git(f.carpeta, 'rev-parse', 'HEAD^').sale === c.antes && git(f.carpeta, 'log', '-1', '--format=%s').sale === c.que);
/** El programa se cortó antes de subir nada, con el cambio ya junto en la rama de producción de aquí: se quita y se vuelve a su rama. */
function repararCorte(f) {
  const c = f.sube && f.lista.find((x) => x.n === f.sube);
  // Se cortó probando o ensayando: la rama de producción no se ha movido, y basta con volver a la del cambio
  if (c?.antes && c.estado === 'falta' && c.rama && !git(f.carpeta, 'branch', '--show-current').sale && esLoJunto(f, c)) {
    deGit(f.carpeta, 'reset', '--merge', 'HEAD');
    git(f.carpeta, 'switch', '--quiet', c.rama);
    delete f.sube;
    return;
  }
  if (!c?.antes || c.estado !== 'falta' || git(f.carpeta, 'branch', '--show-current').sale !== f.rama) return;
  if (!esLoJunto(f, c)) return; // alguien siguió trabajando ahí: no se le toca
  deGit(f.carpeta, 'reset', '--merge', c.antes);
  git(f.carpeta, 'switch', '--quiet', c.rama);
  delete f.sube;
}

const enNombre = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z\d]+/g, '-').replace(/^-|-$/g, '').split('-').slice(0, 5).join('-') || 'cambio';

/** ¿Se puede retomar con la misma firma? Lo que se apartó por un dato que faltaba, o un PR al que le pidieron cambios, sí. Lo que la dañó tres veces, o lo que ella pidió quitar, no. */
const seRetoma = (f, c) => ['apartada', 'revision'].includes(c.estado) && !c.fuera && c.intentos.length < INTENTOS && Date.now() < f.hasta && (!f.cerrada || f.cerrada.sola);

/** Abre la rama de un cambio, desde lo que hoy está en producción. */
export function empezar(raiz, n) {
  cambiar(raiz, (hoy) => { const c = hoy.lista.find((x) => x.n === Number(n)); if (c && seRetoma(hoy, c)) { c.estado = 'falta'; delete c.porque; delete hoy.cerrada; } });
  const f = andando(raiz);
  const c = laQue(f, n);
  if (FINAL.has(c.estado)) throw new Error(di(`el ${c.n} ya está: ${enPalabras(c)}`, `${c.n} is already done: ${enPalabras(c)}`));
  c.estado = 'falta';
  c.rama ||= `atajo/${c.n}-${enNombre(c.que)}`;
  const falta = git(f.carpeta, 'branch', '--show-current').sale !== c.rama && porGuardar(f);
  if (falta) throw new Error(falta);
  if (git(f.carpeta, 'rev-parse', '--verify', '-q', `refs/heads/${c.rama}`).ok) deGit(f.carpeta, 'switch', c.rama);
  else { alDia(f); deGit(f.carpeta, 'switch', '-c', c.rama, f.rama); }
  Object.assign(f, { trabaja: process.env.CLAUDE_CODE_SESSION_ID ?? f.sesion, empujones: 0 });
  guardar(raiz, f, c);
  return c;
}

/** Deja la rama de producción de aquí igual a la de verdad. */
function alDia(f) {
  if (!f.remoto) return;
  deGit(f.carpeta, 'fetch', '--quiet', f.remoto, f.rama);
  const [aqui, alla] = [deGit(f.carpeta, 'rev-parse', f.rama), deGit(f.carpeta, 'rev-parse', `${f.remoto}/${f.rama}`)];
  if (aqui === alla) return;
  if (!git(f.carpeta, 'merge-base', '--is-ancestor', aqui, alla).ok) throw new Error(di(`tu rama ${f.rama} tiene cambios que no están en producción: mírala antes de seguir`, `your ${f.rama} branch has changes that are not in production: look at it before going on`));
  if (git(f.carpeta, 'branch', '--show-current').sale === f.rama) deGit(f.carpeta, 'merge', '--ff-only', '--quiet', `${f.remoto}/${f.rama}`);
  else deGit(f.carpeta, 'update-ref', `refs/heads/${f.rama}`, alla, aqui);
}

// ---------- Mirar el cambio ----------

const DESPLIEGA = /(?:^|\/)(?:\.github\/workflows\/.+|\.gitlab-ci\.ya?ml|vercel\.json|netlify\.toml|wrangler\.(?:toml|jsonc?)|fly\.toml|render\.ya?ml|railway\.(?:toml|json)|Procfile|Dockerfile[^/]*|docker-compose[^/]*\.ya?ml|[^/]+\.tf)$/;

/** Lo que trae una rama frente a producción, y lo que un programa puede ver sin entenderlo. */
function elCambio(f, rama) {
  const base = deGit(f.carpeta, 'merge-base', f.rama, rama);
  const archivos = deGit(f.carpeta, '-c', 'core.quotepath=off', 'diff', '--name-only', base, rama).split('\n').filter(Boolean);
  const dif = deGit(f.carpeta, '-c', 'core.quotepath=off', 'diff', '--no-ext-diff', '--no-color', base, rama);
  const nuevas = dif.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1));
  const llave = archivos.find((a) => nombreEsSecreto(a)) ?? (nuevas.some(pareceLlave) ? di('una línea del cambio', 'a line in the change') : '');
  const datos = nuevas.find((l) => BORRA_DATOS.test(l));
  const despliegue = archivos.find((a) => DESPLIEGA.test(a));
  const espera = datos && !f.tambien?.includes('datos') ? di(`borra datos: «${enUnaLinea(datos).slice(0, 120)}»`, `it deletes data: "${enUnaLinea(datos).slice(0, 120)}"`)
    : despliegue && !f.tambien?.includes('despliegue') ? di(`cambia cómo se despliega (${despliegue})`, `it changes how it is deployed (${despliegue})`) : '';
  return { base, archivos, llave, espera };
}

const laRama = (f, c, pedida) => {
  const rama = pedida || c.rama || git(f.carpeta, 'branch', '--show-current').sale;
  if (f.porPr && !/^atajo\/./.test(rama)) throw new Error(di(`por PR solo sube una rama atajo/…, y esta es «${rama}»: node scripts/produccion.mjs empezar ${c.n}`, `through a PR only an atajo/… branch goes up, and this is "${rama}": node scripts/produccion.mjs start ${c.n}`));
  if (!rama || rama === f.rama) throw new Error(di(`el cambio va en su rama, no en ${f.rama}: node scripts/produccion.mjs empezar ${c.n}`, `the change goes on its own branch, not on ${f.rama}: node scripts/produccion.mjs start ${c.n}`));
  if (!git(f.carpeta, 'rev-parse', '--verify', '-q', `refs/heads/${rama}`).ok) throw new Error(di(`no existe la rama ${rama}`, `there is no branch ${rama}`));
  return rama;
};
const GRANDE = 150_000;
const SIN_LEER = ['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'composer.lock', 'Gemfile.lock', 'poetry.lock', 'uv.lock', 'Cargo.lock', 'go.sum', '*.min.js', '*.min.css', '*.map']; // los escribe un programa: se nombran y ya

/** Deja el cambio en un archivo para que lo lea el revisor, y dice con qué encargo mandarlo. */
export function revisar(raiz, n, { rama: pedida, guardar: mensaje } = {}) {
  const f = andando(raiz);
  const c = laQue(f, n);
  const rama = laRama(f, c, pedida);
  if (mensaje && git(f.carpeta, 'branch', '--show-current').sale === rama) { deGit(f.carpeta, 'add', '-A'); if (git(f.carpeta, 'diff', '--cached', '--quiet').ok === false) deGit(f.carpeta, 'commit', '-q', '-m', mensaje); }
  const falta = porGuardar(f);
  if (falta) throw new Error(falta);
  const commit = deGit(f.carpeta, 'rev-parse', rama);
  const { base, archivos, llave, espera } = elCambio(f, rama);
  if (!archivos.length) throw new Error(di('esa rama no cambia nada', 'that branch changes nothing'));
  if (llave) throw new Error(di(`el cambio lleva una clave (${llave}). Sácala también del historial de la rama: rama nueva desde ${f.rama}, y el valor en la configuración del servidor`, `the change has a key in it (${llave}). Take it out of the branch history too: a new branch from ${f.rama}, and the value in the server settings`));
  Object.assign(c, { rama, commit });
  if (espera) return esperar(raiz, f, c, espera);
  const dif = deGit(f.carpeta, '-c', 'core.quotepath=off', 'diff', '--no-ext-diff', '--no-color', base, rama, '--', '.', ...SIN_LEER.map((x) => `:(exclude,glob)**/${x}`));
  if (dif.length > GRANDE) throw new Error(di(`son ${Math.round(dif.length / 1000)} mil letras: nadie revisa eso bien de una. Pártelo en cambios más chicos`, `that's ${Math.round(dif.length / 1000)} thousand characters: nobody reviews that well in one go. Split it into smaller changes`));
  const hoja = path.join(raiz, '.atajo', 'produccion', `cambio-${c.n}-${corta(commit)}.md`);
  fs.mkdirSync(path.dirname(hoja), { recursive: true });
  fs.writeFileSync(hoja, `${[
    `# ${c.que}`, '',
    `- ${di('Proyecto', 'Project')}: ${f.carpeta}`, `- ${di('Commit que se revisa', 'Commit under review')}: ${corta(commit)}`,
    `- ${di('Borrar datos', 'Deleting data')}: ${f.tambien?.includes('datos') ? di('ella lo firmó. Compruébalo en', 'they signed it. Check it in') : di('no está firmado. Lo que firmó está en', "it isn't signed. What they signed is in")} ${path.join(raiz, '.atajo', 'firmas', 'produccion.json')}`,
    ...(c.intentos.length ? [`- ${di('Antes falló', 'It failed before')}: ${c.intentos.map((i) => loQueFallo(i).slice(0, 300)).join(' · ')}`] : []), '',
    `## ${di('Commits', 'Commits')}`, '', deGit(f.carpeta, 'log', '--format=- %s', `${base}..${rama}`), '',
    `## ${di('Archivos', 'Files')}`, '', archivos.map((a) => `- ${a}`).join('\n'), '',
    `## ${di('El cambio', 'The change')}`, '', '````diff', dif, '````',
  ].join('\n')}\n`);
  c.hoja = hoja;
  guardar(raiz, f, c);
  return { hoja, commit, archivos };
}

// ---------- El veredicto del guardián ----------

const VEREDICTO = /(?:VEREDICTO|VERDICT)\s+`?([0-9a-f]{7,40})`?\s*:\s*\**\s*(no\s+pasa|pasa|fails?|pass(?:es)?)(?!\p{L})/iu;
/**
 * Lo llama el hook SubagentStop cuando termina el guardián. Solo cuenta si de verdad abrió la hoja de ese commit.
 * Devuelve el veredicto, { falta } con lo que le faltó decir, o null si no era eso.
 */
export function apuntarVeredicto(raiz, { agent_type: tipo = '', last_assistant_message: dijo = '', agent_transcript_path: conversacion = '' } = {}, ahora = new Date()) {
  if (!/(?:^|:)guardian$/i.test(tipo)) return null;
  const f = firmada(raiz);
  if (!f?.lista.some((x) => x.commit && x.estado === 'falta')) return null; // lo llamaron para otra cosa
  const [, sha, como] = [...String(dijo).matchAll(new RegExp(VEREDICTO, 'giu'))].at(-1) ?? [];
  const c = sha && f.lista.find((x) => x.commit?.startsWith(sha));
  if (!c) return { falta: di('Falta tu veredicto. Lee la hoja completa y termina con una línea así, con el commit que dice la hoja: VEREDICTO 1a2b3c4: pasa (o: no pasa)', 'Your verdict is missing. Read the whole sheet and end with a line like this, with the commit the sheet names: VERDICT 1a2b3c4: pass (or: fail)') };
  let abrio = false;
  try { abrio = leerTexto(conversacion).split('\n').some((l) => l.includes('"tool_use"') && l.includes(path.basename(c.hoja ?? ' '))); } catch { /* sin su conversación no se sabe */ }
  if (!abrio) return { falta: di(`Diste el veredicto sin abrir la hoja. Léela completa y repítelo: ${c.hoja}`, `You gave the verdict without opening the sheet. Read all of it and say it again: ${c.hoja}`) };
  const revisado = { commit: c.commit, pasa: !/^(?:no|fail)/i.test(como), cuando: ahora.getTime(), dijo: String(dijo).split('\n').filter((l) => !VEREDICTO.test(l)).join('\n').trim().slice(0, 1500) };
  cambiar(raiz, (hoy) => { hoy.lista.find((x) => x.n === c.n).revisado = revisado; hoy.empujones = 0; });
  return revisado;
}

// ---------- Subir ----------

const enElEnsayo = (c) => c.intentos.filter((i) => i.ensayo).length;
const veces = (n) => di(n === 1 ? 'una vez' : `${n} veces`, n === 1 ? 'once' : `${n} times`);
const loQueFallo = (i) => `${i.ensayo ? di('en el ensayo, ', 'in the rehearsal, ') : ''}${enUnaLinea(i.detalle)}`;
/** Por qué queda apartado uno que no salió bien: dañar producción y no pasar el ensayo no son lo mismo. */
function porqueNoSalio(c) {
  const [van, ensayos, ultima] = [c.intentos.length, enElEnsayo(c), enUnaLinea(c.intentos.at(-1).detalle).slice(0, 200)];
  if (!ensayos) return di(`dañó producción ${van} veces; la última: ${ultima}`, `it broke production ${van} times; the last one: ${ultima}`);
  if (ensayos === van) return di(`no pasó el ensayo ${van} veces; la última: ${ultima}`, `it didn't pass the rehearsal ${van} times; the last one: ${ultima}`);
  return di(`no pasó el ensayo ${veces(ensayos)} y dañó producción ${veces(van - ensayos)}; lo último: ${ultima}`, `it didn't pass the rehearsal ${veces(ensayos)} and broke production ${veces(van - ensayos)}; the last thing: ${ultima}`);
}

const enPalabras = (c) => ({
  falta: di('falta', 'to do'), subiendo: c.volviendo ? di('volviendo a la versión de antes', 'going back to the version from before') : c.paso === 'desplegar' ? di('a medias: está en la rama de producción y falta desplegarlo', 'halfway: it is on the production branch and still has to be deployed') : di('subiendo', 'going up'), arriba: di(`arriba y sana (${corta(c.subio)})`, `live and healthy (${corta(c.subio)})`),
  apartada: di(`apartada: ${c.porque}`, `set aside: ${c.porque}`), espera: di(`espera: ${c.porque}`, `waiting: ${c.porque}`), revision: di(`en revisión: ${c.pr}`, `in review: ${c.pr}`),
})[c.estado];

function esperar(raiz, f, c, porque) {
  Object.assign(c, { estado: 'espera', porque });
  f.empujones = 0;
  guardar(raiz, f, c);
  return { espera: porque };
}

const limpio = (t) => enUnaLinea(t).replace(/\|/g, '/');
const apuntarElPr = (raiz, f, c) => apuntarSi(raiz, f, c, di('espera la revisión de una persona', "waiting for a person's review"));
/** Un renglón en sus aprobaciones: qué subió, con qué firma y cómo se devuelve. */
function apuntarSi(raiz, f, c, resultado, { volvio = '', ahora = new Date() } = {}) {
  const comoSeQuita = c.pr ? `gh pr close ${c.pr}` : volvio ? di('ya se devolvió', 'already taken back') : `node scripts/produccion.mjs ${di('volver', 'rollback')} ${c.n}`;
  const fila = `| ${fechaHoy(ahora)} ${horaAhora(ahora)} | ${[c.pr ? di('Abrir un PR', 'Open a PR') : di('Subir a producción', 'Ship to production'), limpio(c.que), corta(volvio || c.subio || c.commit)].join(' · ')} | ${limpio(`${f.proyecto}: ${c.pr ?? f.sana.map((s) => s.url).join(', ')}`)} | «${limpio(f.palabras)}» (${di('lista firmada el', 'list signed on')} ${fechaHoy(new Date(f.firmada))} ${horaAhora(new Date(f.firmada))}) | ${comoSeQuita} | ${limpio(resultado)} |`;
  const ruta = rutaDe(raiz, 'bitacora/aprobaciones.md');
  try {
    let t = fs.existsSync(ruta) ? leerParaEscribir(ruta) : di('# Aprobaciones\n\n| Fecha y hora | Acción exacta | Alcance (qué, dónde, a quién) | Quién aprobó | Cómo revertir | Resultado |\n|---|---|---|---|---|---|', '# Approvals\n\n| Date and time | Exact action | Scope (what, where, to whom) | Who approved it | How to undo it | Result |\n|---|---|---|---|---|---|');
    t = t.replace(/^\|(?:\s*\|){5,}\s*\r?\n?/m, '').trimEnd();
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, `${t}\n${fila}\n`);
  } catch { /* queda en la firma y en el diario */ }
  try { anotarEnDiario(raiz, `- ${horaAhora(ahora)} · ${c.pr ? 'PR' : di('Producción', 'Production')} (${f.proyecto}): ${limpio(c.que)} · ${limpio(resultado)}.`, ahora); } catch { /* es una ayuda */ }
}

/** El commit que lo deshace ya está en la rama: se cortó después de hacerlo. */
const yaDeshecho = (f, commit) => git(f.carpeta, 'log', '--format=%b', `${commit}..${f.rama}`).sale.includes(`This reverts commit ${commit}`);
/** Vuelve a la versión sana y confirma que volvió. Devuelve '' o qué le sigue pasando. */
async function devolver(f, commit, retoma) {
  const { carpeta, rama, remoto } = f;
  if (git(carpeta, 'branch', '--show-current').sale !== rama) deGit(carpeta, 'switch', rama);
  // Lo más rápido primero; git queda igual enseguida. Si esto ya se había cortado, no se repite: dos vueltas atrás pueden caer en la versión mala
  if (f.volver && !retoma) await correr(f.volver, carpeta, { minutos: 15 });
  const r = yaDeshecho(f, commit) ? { ok: true } : git(carpeta, 'revert', '--no-edit', commit);
  if (!r.ok) { git(carpeta, 'revert', '--abort'); return di(`no pude deshacer el commit ${corta(commit)}: ${r.error}`, `I couldn't undo commit ${corta(commit)}: ${r.error}`); }
  if (remoto) { const p = git(carpeta, 'push', remoto, rama); if (!p.ok) return di(`el arreglo no subió: ${p.error}`, `the fix didn't go up: ${p.error}`); }
  if (f.desplegar && (retoma || !f.volver)) { const d = await correr(f.desplegar, carpeta, { minutos: 15 }); if (!d.ok) return di(`al volver, el despliegue falló: ${cola(d.sale, 400)}`, `going back, the deploy failed: ${cola(d.sale, 400)}`); }
  return quedoSana(f, deGit(carpeta, 'rev-parse', rama));
}

/** Lo que el servidor dejó escrito al fallar, si la firma dice dónde está. Se copia antes de volver, y rápido: producción está mala. */
async function elRegistro(f) {
  if (!f.registro) return '';
  const { sale } = await correr(f.registro, f.carpeta, { minutos: 1 / 3, callado: true });
  const igual = (l) => l.replace(/\d+/g, '#').trim(); // el mismo error una y otra vez, con otra hora: con el último basta
  const renglones = sale.split('\n').filter((l) => l.trim() && !pareceClave(l));
  const limpio = renglones.filter((l, i) => !renglones.slice(i + 1).some((x) => igual(x) === igual(l))).join('\n');
  return limpio && `\n${di('El registro', 'The log')}:\n${limpio}`;
}

/** Lo que pasa cuando un cambio llegó a producción y la dañó, o cuando la persona pide quitarlo (`fuera`). */
async function sePudoVolver(raiz, f, c, loQuePaso, { fuera = false, retoma = false } = {}) {
  const detalle = `${loQuePaso}${fuera || retoma ? '' : await elRegistro(f)}`;
  const volvio = c.subio;
  Object.assign(c, { estado: 'subiendo', volviendo: { detalle, fuera } }); // si se corta volviendo, al retomar se termina de volver
  guardar(raiz, f, c);
  const sigueMal = await devolver(f, volvio, retoma);
  delete c.volviendo;
  delete c.paso;
  if (!fuera || sigueMal) c.intentos.push({ commit: c.commit, cuando: Date.now(), detalle });
  delete c.subio;
  delete c.revisado; // lo corregido se revisa otra vez
  c.estado = 'falta';
  if (sigueMal) {
    f.emergencia = c.n;
    guardar(raiz, f, c);
    if (c.rama) git(f.carpeta, 'switch', '--quiet', c.rama);
    apuntarSi(raiz, f, c, di(`dañó producción y al volver sigue mal: ${sigueMal}`, `it broke production and it's still bad after going back: ${sigueMal}`), { volvio });
    return { mal: detalle, sigueMal };
  }
  delete f.emergencia;
  if (fuera) {
    Object.assign(c, { estado: 'apartada', porque: detalle, fuera: true });
    guardar(raiz, f, c);
    apuntarSi(raiz, f, c, di('se quitó, y producción quedó sana', 'it was taken out, and production is healthy'), { volvio });
    return { mal: detalle, apartada: true };
  }
  const van = c.intentos.length;
  if (van >= INTENTOS) Object.assign(c, { estado: 'apartada', porque: porqueNoSalio(c) });
  f.empujones = 0;
  guardar(raiz, f, c);
  if (c.estado !== 'apartada' && c.rama) git(f.carpeta, 'switch', '--quiet', c.rama);
  apuntarSi(raiz, f, c, di(`dañó producción y volvió a la versión sana (intento ${van})`, `it broke production and went back to the healthy version (attempt ${van})`), { volvio });
  return { mal: detalle, van, ensayos: enElEnsayo(c), apartada: c.estado === 'apartada' };
}

// ---------- El ensayo en una copia ----------

const alDiario = (raiz, f, c, resultado) => { try { anotarEnDiario(raiz, `- ${horaAhora()} · ${di('Ensayo', 'Rehearsal')} (${f.proyecto}): ${enUnaLinea(c.que)} · ${resultado}.`); } catch { /* es una ayuda */ } };

/** No pasó: no sale, cuenta como un intento y queda por corregir. Producción no se ha tocado. */
function noPasoElEnsayo(raiz, f, c, detalle, suPagina) {
  c.intentos.push({ commit: c.commit, cuando: Date.now(), detalle, ensayo: true });
  delete c.revisado; // lo corregido se revisa otra vez
  const van = c.intentos.length;
  if (van >= INTENTOS && f.emergencia !== c.n) Object.assign(c, { estado: 'apartada', porque: porqueNoSalio(c) }); // el que recupera producción no se aparta
  f.empujones = 0;
  guardar(raiz, f, c);
  alDiario(raiz, f, c, di(`no pasó (intento ${van}), y producción no se tocó`, `didn't pass (attempt ${van}), and production wasn't touched`));
  return { ensayo: true, mal: detalle, van, ensayos: enElEnsayo(c), apartada: c.estado === 'apartada', suPagina };
}

/** Lo que se firmó no sirve para ensayar, porque llega a producción. No se corre otra vez: hace falta otra firma. */
function noEsUnaCopia(raiz, f, c, porque) {
  f.ensayoNo = di(`${porque}. Hay que firmar otra vez, con una copia que sea otra página`, `${porque}. It has to be signed again, with a copy that is another page`);
  alDiario(raiz, f, c, di('no se pudo ensayar: lo que se firmó llega a producción', "it couldn't be rehearsed: what was signed reaches production"));
  return esperar(raiz, f, c, f.ensayoNo);
}

/** Lo que pudo cambiar mientras se probaba: la persona pidió parar o la firma se acabó. Devuelve por qué ya no sale, o ''. */
function yaNoSale(raiz, f) {
  const hoy = firmada(raiz);
  if (!hoy || hoy.firmada !== f.firmada) return di('pasó las pruebas, pero la firma se acabó mientras tanto: no salió', 'it passed the tests, but the signature ended in the meantime: it did not go out');
  if (hoy.pausa) return di('pasó las pruebas, pero la persona pidió parar: no salió. Cuando escriba «sigue», súbelo', 'it passed the tests, but the person asked to stop: it did not go out. When they type "go on", ship it');
  return '';
}

/**
 * Pone en la copia lo que va a salir y lo mira con las mismas reglas de producción. Devuelve null si pasó, o lo que contesta `subir`.
 * Mientras tanto la rama de producción de aquí sigue donde estaba: si esto se corta, el cambio no queda junto en ella.
 */
async function ensayar(raiz, f, c, { rama, commit, antes, nuevo }) {
  const { carpeta, remoto } = f;
  delete c.ensayado;
  // Lo que se revisó, en su rama. Si producción avanzó desde entonces, lo que va a salir es eso junto con lo nuevo, y es lo que se ensaya
  const igual = deGit(carpeta, 'rev-parse', `${commit}^{tree}`) === deGit(carpeta, 'rev-parse', `${nuevo}^{tree}`);
  deGit(carpeta, 'switch', '--quiet', ...(igual ? [rama] : ['--detach', nuevo])); // nunca desde la rama de producción: hay servicios que por ella deciden a dónde va
  try {
    const peligro = tocaProduccion(f.ensayar, f); // otra vez: el package.json lo pudo cambiar este mismo cambio
    if (peligro) return noEsUnaCopia(raiz, f, c, di(`el comando de ensayar va a producción (${peligro})`, `the rehearsal command goes to production (${peligro})`));
    const como = sinGuardar(carpeta);
    f.desde = Date.now();
    guardar(raiz, f, c);
    const r = await correr(f.ensayar, carpeta, { minutos: 15, tope: Number(process.env.ATAJO_ENSAYO_TOPE) || undefined }); // el tope, en milisegundos, es solo para las pruebas
    const impresa = ultimaDireccion(r.salida, r.avisos);
    const copia = f.copia || impresa;

    // ¿Llegó a producción? Por la dirección que dijo, o por la rama
    const suya = async () => { const mal = f.emergencia ? '' : await queLePasa(f.sana, { segura: true }); return mal && di(`OJO: tu página no está sana: ${mal}`, `CAREFUL: your page is not healthy: ${mal}`); };
    const llego = async (porque) => { const mal = await suya(); return noEsUnaCopia(raiz, f, c, mal ? `${mal}. ${porque}` : porque); };
    for (const x of [impresa, copia]) if (x && esProduccion(x, f)) return await llego(di(`la copia resultó ser la misma dirección de producción (${x})`, `the copy turned out to be the same address as production (${x})`));
    if (remoto) {
      deGit(carpeta, 'fetch', '--quiet', remoto, f.rama);
      const alla = deGit(carpeta, 'rev-parse', `${remoto}/${f.rama}`);
      if (alla !== antes) {
        const arbol = (x) => deGit(carpeta, 'rev-parse', `${x}^{tree}`);
        if (arbol(alla) === arbol(nuevo) || [commit, nuevo].some((x) => git(carpeta, 'merge-base', '--is-ancestor', x, alla).ok)) return await llego(di(`el comando de ensayar subió el cambio a ${f.rama}, que es producción`, `the rehearsal command pushed the change to ${f.rama}, which is production`));
        return { no: di('alguien más subió algo a producción mientras se ensayaba. Córrelo otra vez: se ensaya con eso adentro', 'someone else shipped something to production during the rehearsal. Run it again: it gets rehearsed with that in it') };
      }
    }

    const dijo = r.sale.split('\n').filter((l) => l.trim() && !pareceClave(l)).join('\n');
    const conLoQueDijo = (mal) => `${mal}${dijo && `\n${di('Lo que dijo el comando', 'What the command said')}:\n${dijo}`}`;
    const enCopia = (url) => enLaCopia(url, copia);
    const mal = !r.ok ? di('el comando de ensayar falló', 'the rehearsal command failed')
      : !copia ? di('el comando de ensayar no dijo en qué dirección quedó la copia. Si siempre es la misma, se firma con --copia', "the rehearsal command didn't say at which address the copy is. If it's always the same one, it's signed with --copia")
      : await quedoSana({ ...f, enCopia: copia, sana: f.sana.map((s) => ({ ...s, url: enCopia(s.url), copia })), sale: f.sale && enCopia(f.sale) }, igual ? commit : nuevo);
    const suPagina = await suya(); // un ensayo no debería moverla. Si comparte algo con la copia, se sabe aquí
    if (mal) return noPasoElEnsayo(raiz, f, c, conLoQueDijo(mal), f.emergencia ? di('Tu página sigue mala desde antes, y esto no la tocó', 'Your page is still broken from before, and this did not touch it') : suPagina);
    if (suPagina) return { no: di(`${suPagina}. Pasó mientras se ensayaba, y no se subió nada. Mira si la copia comparte algo con producción, como la base de datos`, `${suPagina}. It happened during the rehearsal, and nothing went up. Check whether the copy shares something with production, like the database`) };
    if (sinGuardar(carpeta) !== como) return { no: di(`pasó el ensayo, pero el comando dejó archivos cambiados: ${enUnaLinea(sinGuardar(carpeta)).slice(0, 200)}. Guárdalos en la rama del cambio, o que el comando no los toque, y repite la revisión`, `it passed the rehearsal, but the command left changed files: ${enUnaLinea(sinGuardar(carpeta)).slice(0, 200)}. Commit them on the change's branch, or keep the command from touching them, and get it reviewed again`) };
    if ([[f.rama, antes], [rama, commit]].some(([x, sha]) => git(carpeta, 'rev-parse', `refs/heads/${x}`).sale !== sha)) return { no: di('las ramas cambiaron mientras se ensayaba, y lo que se vio en la copia ya no es lo que saldría. Córrelo otra vez', "the branches changed during the rehearsal, and what was seen on the copy is no longer what would go out. Run it again") };

    // Ensayar se demora. Si mientras tanto la persona pidió parar, o la firma se acabó, todavía es tiempo: no sale
    f.desde = Date.now();
    guardar(raiz, f, c);
    const parar = yaNoSale(raiz, f);
    if (parar) return { no: parar };
    c.ensayado = { comando: f.ensayar, miradas: f.sana.map((s) => ({ url: enCopia(s.url), dice: s.dice })) };
    return null;
  } finally { git(carpeta, 'switch', '--quiet', rama); }
}

/** Mientras hace algo largo con el proyecto, nadie más lo toca. */
async function ocupando(raiz, f, c, hacer) {
  Object.assign(f, { sube: c.n, pid: process.pid, desde: Date.now() });
  guardar(raiz, f, c);
  try { return await hacer(); } finally { f.pid = 0; delete f.sube; guardar(raiz, f, c); }
}

/** Sube un cambio ya revisado. Devuelve qué pasó, en una de estas formas: { arriba }, { no }, { espera }, { mal, van }, { mal, sigueMal }. */
export async function subir(raiz, n, { rama } = {}) {
  let f;
  try { f = andando(raiz); } catch (e) { return { no: e.message }; }
  const c = laQue(f, n);
  return ocupando(raiz, f, c, () => subirlo(raiz, f, c, rama).catch((e) => ({ no: c.estado === 'subiendo' ? di(`se cortó a la mitad (${e.message}). Córrelo otra vez: mira qué alcanzó a salir y termina`, `it was cut off halfway (${e.message}). Run it again: it checks what got out and finishes`) : e.message })));
}
async function subirlo(raiz, f, c, pedida) {
  if (FINAL.has(c.estado)) return { no: di(`el ${c.n} ya está: ${enPalabras(c)}`, `${c.n} is already done: ${enPalabras(c)}`) };
  const otra = f.lista.find((x) => x.estado === 'subiendo');
  if (f.emergencia && f.emergencia !== c.n) return { no: di(`producción está mala desde el ${f.emergencia}: primero hay que recuperarla (corrige el ${f.emergencia} y súbelo)`, `production has been broken since ${f.emergencia}: it has to be recovered first (fix ${f.emergencia} and ship it)`) };
  const { carpeta, remoto } = f;

  // El programa se cortó a la mitad (se cerró la ventana, se fue la luz): se mira qué alcanzó a pasar
  if (otra && otra.n === c.n) {
    if (remoto) git(carpeta, 'fetch', '--quiet', remoto, f.rama);
    const salio = !remoto || git(carpeta, 'merge-base', '--is-ancestor', c.subio, `${remoto}/${f.rama}`).ok;
    if (c.volviendo) return sePudoVolver(raiz, f, c, c.volviendo.detalle, { fuera: c.volviendo.fuera, retoma: true });
    if (salio) return terminarSubida(raiz, f, c);
    if (git(carpeta, 'branch', '--show-current').sale === f.rama && git(carpeta, 'rev-parse', 'HEAD').sale === c.subio) deGit(carpeta, 'reset', '--keep', c.antes);
    delete c.subio;
    c.estado = 'falta';
  } else if (otra) return { no: di(`el ${otra.n} quedó a medias: termínalo primero (subir ${otra.n})`, `${otra.n} was left halfway: finish it first (ship ${otra.n})`) };

  const falta = porGuardar(f);
  if (falta) return { no: falta };
  const rama = laRama(f, c, pedida);
  const commit = deGit(carpeta, 'rev-parse', rama);
  if (c.revisado?.commit !== commit) return { no: di(`falta que lo revise el guardián en su última versión (${corta(commit)}): node scripts/produccion.mjs revisar ${c.n}`, `the guardian has to review its latest version (${corta(commit)}): node scripts/produccion.mjs review ${c.n}`) };
  if (!c.revisado.pasa) return { no: di('el guardián dijo que no pasa: corrige lo que encontró y mándalo a revisar otra vez', "the guardian said it doesn't pass: fix what it found and send it for review again") };
  const { archivos, llave, espera } = elCambio(f, rama);
  if (!archivos.length) return { no: di('esa rama no cambia nada', 'that branch changes nothing') };
  if (llave) return { no: di(`el cambio lleva una clave (${llave})`, `the change has a key in it (${llave})`) };
  if (espera) return esperar(raiz, f, c, espera);
  if (f.ensayar && f.ensayoNo) return esperar(raiz, f, c, f.ensayoNo);
  if (!f.emergencia && (!f.porPr || f.ensayar)) {
    const mal = await queLePasa(f.sana, { segura: true });
    if (mal) return { no: di(`producción ya está mala antes de tocarla: ${mal}. Si fue el último que subió, node scripts/produccion.mjs volver N`, `production is already broken before touching it: ${mal}. If it was the last one shipped, node scripts/produccion.mjs rollback N`) };
  }

  alDia(f);
  const { no, antes, nuevo } = juntar(raiz, f, c, { rama, commit });
  if (no) return { no };

  const prueba = await correr(f.pruebas, carpeta, { mas: { CI: '1' } });
  if (!prueba.ok) {
    git(carpeta, 'switch', '--quiet', rama);
    return { no: `${di('las pruebas fallan con el cambio junto a lo que ya está en producción. No subió nada', "the tests fail with the change on top of what's in production. Nothing went up")}:\n${prueba.sale}` };
  }
  if (f.ensayar) {
    const noSale = await ensayar(raiz, f, c, { rama, commit, antes, nuevo });
    if (noSale) return noSale;
  }
  if (f.porPr) return dejarEnUnPr(raiz, f, c, { rama, commit, antes, archivos, prueba });

  if (deGit(carpeta, 'rev-parse', f.rama) !== antes) throw new Error(di(`la rama ${f.rama} cambió mientras tanto. Córrelo otra vez`, `the ${f.rama} branch changed in the meantime. Run it again`));
  deGit(carpeta, 'switch', '--quiet', '-C', f.rama, nuevo); // hasta aquí esa rama no se había movido: ahora queda en lo que se probó
  const deshacer = () => { deGit(carpeta, 'reset', '--keep', antes); git(carpeta, 'switch', '--quiet', rama); };
  Object.assign(c, { estado: 'subiendo', subio: nuevo });
  Object.assign(f, { empujones: 0, trabaja: process.env.CLAUDE_CODE_SESSION_ID ?? f.trabaja });
  guardar(raiz, f, c);
  if (remoto) {
    const p = git(carpeta, 'push', remoto, f.rama);
    if (!p.ok) { deshacer(); delete c.subio; c.estado = 'falta'; return { no: di(`el repositorio no dejó subir: ${p.error}`, `the repository didn't let it through: ${p.error}`) }; }
  }
  return desplegarYMirar(raiz, f, c);
}
async function desplegarYMirar(raiz, f, c) {
  if (f.desplegar) {
    c.paso = 'desplegar'; // está en la rama, pero todavía no en producción
    guardar(raiz, f, c);
    const d = await correr(f.desplegar, f.carpeta, { minutos: 15 });
    if (!d.ok) return sePudoVolver(raiz, f, c, di(`el despliegue falló:\n${d.sale}`, `the deploy failed:\n${d.sale}`));
  }
  c.paso = 'mirar';
  guardar(raiz, f, c);
  return cerrarSubida(raiz, f, c);
}

/** El cambio en un solo commit sobre lo último de producción, suelto: es lo que se prueba y lo que va a salir. */
function juntar(raiz, f, c, { rama, commit }) {
  const { carpeta } = f;
  const antes = deGit(carpeta, 'rev-parse', f.rama);
  c.antes = antes; // si el programa se corta de aquí en adelante, se sabe a qué volver
  guardar(raiz, f, c);
  deGit(carpeta, 'switch', '--quiet', '--detach', antes);
  const noSeJunta = (no) => { git(carpeta, 'reset', '--merge', antes); git(carpeta, 'switch', '--quiet', rama); return { no }; };
  if (!git(carpeta, 'merge', '--squash', rama).ok) return noSeJunta(di(`choca con lo que ya está en producción. Ponlo al día en su rama (git merge ${f.rama}), arregla el choque y repite la revisión`, `it clashes with what's already in production. Bring its branch up to date (git merge ${f.rama}), solve the clash and get it reviewed again`));
  if (git(carpeta, 'diff', '--cached', '--quiet').ok) return noSeJunta(di('ya estaba en producción: no hay nada nuevo que subir', 'it was already in production: there is nothing new to ship'));
  deGit(carpeta, 'commit', '--quiet', '-m', c.que, '-m', di(`Subido por Atajo con la firma del ${fechaHoy(new Date(f.firmada))}. Revisado en ${corta(commit)}.`, `Shipped by Atajo with the signature of ${fechaHoy(new Date(f.firmada))}. Reviewed at ${corta(commit)}.`));
  return { antes, nuevo: deGit(carpeta, 'rev-parse', 'HEAD') };
}

/**
 * Con la lista firmada «por PR», hasta aquí llega: sube la rama del cambio, y nada más que esa, y abre el PR con su evidencia.
 * La rama de producción no se nombra en ningún push. Si se corta en la mitad, correrlo otra vez termina: el PR que ya exista se pone al día.
 */
function dejarEnUnPr(raiz, f, c, { rama, commit, antes, archivos, prueba }) {
  git(f.carpeta, 'switch', '--quiet', rama);
  const parar = yaNoSale(raiz, f);
  if (parar) return { no: parar };
  const sube = git(f.carpeta, 'push', '--no-follow-tags', f.remoto, `${commit}:refs/heads/${rama}`);
  if (!sube.ok) return { no: di(`el repositorio no dejó subir la rama ${rama}: ${sube.error}`, `the repository didn't let the ${rama} branch through: ${sube.error}`) };
  const limpio = (t) => paraElEquipo(t, [f.carpeta, raiz]);
  const cuerpo = cuerpoDelPr({
    que: c.que, archivos, rama: f.rama, base: corta(antes),
    prueba: { comando: limpio(f.pruebas), dijo: limpio(prueba.sale).split('\n').filter((l) => l.trim()).slice(-5).join('\n') },
    ensayo: c.ensayado && { ...c.ensayado, comando: limpio(c.ensayado.comando) },
    revision: { commit: corta(commit), dijo: limpio(c.revisado.dijo) },
  });
  const pr = abrirPr(f.carpeta, { repo: f.repo, rama, base: f.rama, titulo: c.que, cuerpo });
  if (pr.error) return { no: di(`la rama subió, pero el PR no se abrió: ${pr.error}. Córrelo otra vez`, `the branch went up, but the PR didn't open: ${pr.error}. Run it again`) };
  Object.assign(c, { estado: 'revision', pr: pr.url });
  f.empujones = 0;
  guardar(raiz, f, c);
  apuntarElPr(raiz, f, c);
  return { pr: pr.url, sigue: siguiente(f) };
}

/** Se cortó con el cambio ya en la rama de producción. Si no consta que se desplegó, se despliega: hacerlo dos veces no daña nada, y darlo por arriba sin que saliera, sí. */
async function terminarSubida(raiz, f, c) {
  const { carpeta } = f;
  if (!f.desplegar || c.paso === 'mirar') return cerrarSubida(raiz, f, c);
  const falta = porGuardar(f);
  if (falta) return { no: falta };
  alDia(f);
  if (deGit(carpeta, 'rev-parse', f.rama) !== c.subio) {
    delete c.paso;
    return esperar(raiz, f, c, di(`quedó en ${f.rama} sin desplegar, y alguien subió algo encima. Sale con el próximo que se despliegue`, `it was left on ${f.rama} without being deployed, and someone shipped something on top. It goes out with the next deploy`));
  }
  if (git(carpeta, 'branch', '--show-current').sale !== f.rama) deGit(carpeta, 'switch', '--quiet', f.rama);
  return desplegarYMirar(raiz, f, c);
}

async function cerrarSubida(raiz, f, c) {
  const mal = await quedoSana(f, c.subio);
  if (mal) return sePudoVolver(raiz, f, c, mal);
  c.estado = 'arriba';
  delete c.paso;
  delete f.emergencia;
  f.empujones = 0;
  guardar(raiz, f, c);
  apuntarSi(raiz, f, c, c.intentos.length ? di(`quedó sana al intento ${c.intentos.length + 1}`, `healthy on attempt ${c.intentos.length + 1}`) : di('quedó sana', 'healthy'));
  return { arriba: corta(c.subio), sigue: siguiente(f) };
}

/** Quita uno que ya estaba arriba: la persona lo pide o, con `corregir`, se dañó después y hay que arreglarlo y volverlo a subir. */
export async function volver(raiz, n, { corregir = false } = {}) {
  const f = leerFirma(raiz, 'produccion');
  if (!f) throw new Error(di('no hay ninguna lista', 'there is no list'));
  libre(f);
  const c = laQue(f, n);
  if (Date.now() > (f.cerrada?.cuando ?? f.hasta) + 24 * 60 * MINUTO) return { no: di('esa lista se acabó hace más de un día. Quitarlo ahora es un cambio nuevo: va por /publicar o con otra firma', 'that list ended more than a day ago. Taking it out now is a new change: it goes through /publish or a new signature') };
  if (c.volviendo) return ocupando(raiz, f, c, () => sePudoVolver(raiz, f, c, c.volviendo.detalle, { fuera: c.volviendo.fuera, retoma: true }));
  if (c.estado !== 'arriba') return { no: di(`el ${c.n} no está arriba: ${enPalabras(c)}`, `${c.n} is not live: ${enPalabras(c)}`) };
  if (sinGuardar(f.carpeta)) return { no: di('hay cambios sin guardar en el proyecto', 'there are uncommitted changes in the project') };
  return ocupando(raiz, f, c, async () => { alDia(f); return sePudoVolver(raiz, f, c, corregir ? await queLePasa(f.sana) || di('se dañó después de subir', 'it broke after going up') : di('se quitó después de subir', 'it was taken out after going up'), { fuera: !corregir }); });
}

/** Uno que no va a salir solo: se deja con el porqué y se sigue con los demás. */
export function apartar(raiz, n, porque, { espera = false } = {}) {
  const f = abierta(raiz);
  const c = laQue(f, n);
  if (c.estado === 'arriba' || c.estado === 'subiendo') throw new Error(di(`el ${c.n} está ${enPalabras(c)}`, `${c.n} is ${enPalabras(c)}`));
  if (!porque) throw new Error(di("dile por qué, para cuando vuelva: --porque 'falta que Ana escoja el color'", "say why, for when they're back: --porque 'Ana has to pick the color'"));
  if (espera) esperar(raiz, f, c, enUnaLinea(porque)); else { Object.assign(c, { estado: 'apartada', porque: enUnaLinea(porque) }); f.empujones = 0; guardar(raiz, f, c); }
  return siguiente(f);
}

// ---------- Cómo va ----------

const enQueVa = (va) => di(...{ aprobado: ['aprobado', 'approved'], cambios: ['con cambios pedidos', 'changes requested'], espera: ['espera revisión', 'waiting for review'], unido: ['ya lo unieron', 'merged'], cerrado: ['lo cerraron sin unirlo', 'closed without merging'] }[va]);
function antesFallo(c) {
  const [ensayos, danos] = [enElEnsayo(c), c.intentos.length - enElEnsayo(c)];
  return `${ensayos ? di(` · no pasó el ensayo ${veces(ensayos)}`, ` · didn't pass the rehearsal ${veces(ensayos)}`) : ''}${danos ? di(` · la dañó ${veces(danos)} y volvió`, ` · broke it ${veces(danos)} and went back`) : ''}`;
}
/** El que está en camino todavía no llega a producción: se está probando o ensayando. */
const enEnsayo = (f, n) => Boolean(n && (f.ensayar || f.porPr) && f.lista.find((x) => x.n === n)?.estado === 'falta');
export function comoVa(raiz) {
  const f = leerFirma(raiz, 'produccion');
  if (!f) return di('No hay una lista firmada.', "There's no signed list.");
  const arriba = f.lista.filter((c) => c.estado === 'arriba').length;
  const enPr = f.lista.filter((c) => c.estado === 'revision').length;
  const van = enPr ? comoVanLosPr(f.carpeta, f.repo) : null;
  const cabeza = f.cerrada ? di('Lista cerrada', 'List closed') : Date.now() >= f.hasta ? di('La firma se venció', 'The signature ran out') : f.pausa ? di('En pausa: escribe «sigue» y continúa', 'Paused: type "go on" and it continues') : di(`Firmada hasta ${cuando(f.hasta)}`, `Signed until ${cuando(f.hasta)}`);
  return [
    `${f.proyecto}: ${f.porPr ? di(`${enPr} de ${f.lista.length} en revisión, como PR`, `${enPr} of ${f.lista.length} in review, as PRs`) : di(`${arriba} de ${f.lista.length} en producción`, `${arriba} of ${f.lista.length} in production`)}. ${cabeza}.`,
    f.emergencia ? di(`OJO: producción quedó mala con el ${f.emergencia}. Primero se recupera.`, `CAREFUL: production was left broken by ${f.emergencia}. That comes first.`) : '',
    ...f.lista.map((c) => `${c.n}. ${c.que} · ${enPalabras(c)}${c.estado === 'revision' && van?.has(c.pr) ? ` (${enQueVa(van.get(c.pr))})` : ''}${c.estado === 'apartada' ? '' : antesFallo(c)}`),
    sinRespuesta(f).length ? di(`Nadie contestó, y siguió sin eso: ${enLista(sinRespuesta(f).map((x) => `«${x.que}»`))}.`, `Nobody answered, and it went on without it: ${enLista(sinRespuesta(f).map((x) => `"${x.que}"`))}.`) : '',
    f.lista.some((c) => c.estado === 'apartada' && seRetoma(f, c)) ? di('Lo apartado se retoma con esta misma firma apenas esté lo que falta: node scripts/produccion.mjs empezar N', 'What was set aside is picked up again with this same signature as soon as the missing piece is there: node scripts/produccion.mjs start N') : '',
    van && [...f.lista].some((c) => van.get(c.pr) === 'cambios' && seRetoma(f, c)) ? di('Un PR con cambios pedidos se corrige en su misma rama: node scripts/produccion.mjs empezar N', 'A PR with changes requested is fixed on its same branch: node scripts/produccion.mjs start N') : '',
    arriba ? di('Quitar uno: node scripts/produccion.mjs volver N', 'Take one out: node scripts/produccion.mjs rollback N') : '',
  ].filter(Boolean).join('\n');
}

const DIAS_CON_PR = 7;
/** La lista ya terminó, pero sus PR siguen esperando a alguien: por unos días se cuenta en qué van. */
function losPrQueEsperan(raiz) {
  const f = leerFirma(raiz, 'produccion');
  const hace = Date.now() - (f?.cerrada?.cuando ?? f?.hasta ?? 0);
  if (!f?.porPr || hace > DIAS_CON_PR * 24 * 60 * MINUTO || !f.lista.some((c) => c.estado === 'revision')) return '';
  return `${di('## Los PR que quedaron en revisión', '## The PRs left in review')}\n${comoVa(raiz)}`;
}
/** Al abrir una conversación, o al resumirse una larga: cómo va lo que firmó. '' si no hay nada abierto. */
export function alEmpezar(raiz, sesion) {
  const f = firmada(raiz);
  if (!f) return losPrQueEsperan(raiz);
  const c = siguiente(f);
  const [n, suya] = [ocupado(f), (f.trabaja ?? f.sesion) === sesion];
  return [
    di('## Lo que firmó para llevar hasta producción', '## What they signed to take all the way to production'), comoVa(raiz),
    enEnsayo(f, n) ? di(`El ${n} se está probando en este momento: todavía no ha salido.`, `${n} is being tested right now: it hasn't gone out yet.`) : n ? di(`El ${n} está subiendo en este momento.`, `${n} is going up right now.`) : '',
    !c || f.pausa ? '' : suya ? di(`Sigue con el ${c.n} sin preguntarle.`, `Go on with ${c.n} without asking.`) : di(`La llevaba otra conversación. Dile cómo va; si quiere que siga aquí: \`node scripts/produccion.mjs empezar ${c.n}\`.`, `Another conversation had it. Tell them where it stands; if they want it to go on here: \`node scripts/produccion.mjs start ${c.n}\`.`),
    di('Cómo se trabaja: .claude/skills/produccion/SKILL.md', "How it's done: .claude/skills/production/SKILL.md"),
  ].filter(Boolean).join('\n');
}

export const cerrar = (raiz, porque = '') => { cambiar(raiz, (f) => { f.cerrada ||= { cuando: Date.now(), porque }; }); };
export const pausar = (raiz) => { cambiar(raiz, (f) => { f.pausa ||= Date.now(); }); };

/** Mira producción cada minuto, un rato. Devuelve '' o qué le pasó (dos miradas malas seguidas). */
export async function vigilar(raiz, minutos = 0) {
  const f = leerFirma(raiz, 'produccion');
  if (!f) throw new Error(di('no hay ninguna lista', 'there is no list'));
  for (let i = 0; ; i++) {
    const mal = await queLePasa(f.sana, { segura: true });
    if (mal || i >= minutos) return mal;
    await segundos(60);
  }
}

// ---------- Que siga ----------

const ATASCADO = 3; // tantas veces seguidas empujado sin que nada cambie en el proyecto, ese se aparta
/** Cómo está el proyecto en este momento. Si es otra que en el empujón anterior, Claude va avanzando. */
const huella = ({ carpeta }) => crypto.createHash('sha1').update(['rev-parse HEAD', 'status --porcelain', 'diff HEAD'].map((x) => git(carpeta, ...x.split(' ')).sale).join('\n')).digest('hex');

// Lo que se deja prendido mientras se trabaja: eso no termina, así que no se espera
const SERVIDOR = /(?<![\w-])(?:dev|serve|server|start|preview|watch|runserver|http\.server|nodemon|ngrok|storybook|vite|flask run|php -S)(?![\w-])|--watch|docker[ -]compose|\btail -f/i;
/** ¿Hay algo suyo corriendo en segundo plano (el guardián, unas pruebas)? Cuando termine, Claude Code lo vuelve a llamar. */
const esperando = (tareas) => (tareas ?? []).some((t) => t.status === 'running' && !(t.type === 'shell' && SERVIDOR.test(t.command ?? '')));

/**
 * Claude se detuvo. Si en esta conversación hay una lista firmada con algo por hacer, devuelve cuál sigue; si no, ''.
 * Cuando todo está arriba, apartado o esperando, la cierra.
 */
export function queSigue(raiz, sesion, tareas) {
  const suya = firmada(raiz);
  if (!suya || suya.pausa || (suya.trabaja ?? suya.sesion) !== sesion || ocupado(suya) || esperando(tareas)) return '';
  let c;
  const va = huella(suya);
  const f = cambiar(raiz, (x) => {
    c = siguiente(x);
    if (x.huella !== va) Object.assign(x, { huella: va, empujones: 0 });
    if (c && (x.empujones ?? 0) >= ATASCADO && !x.emergencia) {
      Object.assign(c, { estado: 'apartada', porque: di('se intentó varias veces y no avanzó', 'it was tried several times and got nowhere') });
      x.empujones = 0;
      c = siguiente(x);
    }
    if (c) x.empujones = (x.empujones ?? 0) + 1;
    else if (x.lista.every((y) => FINAL.has(y.estado))) x.cerrada = { cuando: Date.now(), porque: '', sola: true };
  });
  if (!c) return '';
  const quedan = f.lista.filter((x) => x.estado === 'falta' || x.estado === 'subiendo').length;
  if (f.emergencia) return di(`Atajo: producción sigue mala desde el ${f.emergencia}. No pares: mira qué contesta, corrige en su rama, pásalo por el guardián y súbelo. Si te acaba de pedir que pares: \`node scripts/produccion.mjs pausar\`.`, `Atajo: production has been broken since ${f.emergencia}. Don't stop: see what it answers, fix it on its branch, get it past the guardian and ship it. If they just asked you to stop: \`node scripts/produccion.mjs pause\`.`);
  return di(`Atajo: ${quedan === 1 ? 'falta uno' : `faltan ${quedan}`} de lo que firmó. Sigue con el ${c.n}: «${c.que}»${c.intentos.length ? `, que antes falló así: ${loQueFallo(c.intentos.at(-1)).slice(0, 200)}` : ''}. Si depende de una decisión suya, apártalo con el porqué (\`node scripts/produccion.mjs apartar ${c.n} --porque '…'\`) y pasa al siguiente. Si te acaba de pedir que pares: \`node scripts/produccion.mjs pausar\`.`,
    `Atajo: ${quedan === 1 ? 'one is left' : `${quedan} are left`} from what they signed. Go on with ${c.n}: "${c.que}"${c.intentos.length ? `, which failed like this before: ${loQueFallo(c.intentos.at(-1)).slice(0, 200)}` : ''}. If it depends on a decision of theirs, set it aside with the reason (\`node scripts/produccion.mjs skip ${c.n} --porque '…'\`) and move on. If they just asked you to stop: \`node scripts/produccion.mjs pause\`.`);
}

// El mensaje entero, para no confundir «para» con «para el 3 usa azul»
const DICE_PARA = /^\s*(?:(?:ya|bueno|oye|no|ok|hey|por favor|please)[\s,.]+)*(?:para|p[aá]ra(?:le|lo)|pare|parar|det[eé]n(?:te|lo)?|frena|alto|no sigas?|cancela(?:lo)?|pausa(?:lo)?|esp[eé]ra(?:te)?|aguanta|stop|halt|hold on|wait|cancel|pause)(?:[\s,.]+(?:ya|todo|eso|esto|ah[ií]|ahora|por favor|la lista|un (?:momento|segundo|rato)|please|now|it|this|that|there|everything|the list|a (?:moment|second|minute)))*[\s.!]*$/iu;
const DICE_SIGUE = /(?<!\p{L})(?<!no )(?:sigue|sigan|siga|seguir|sigamos|contin[uú]a|contin[uú]e|continuar|continuemos|retoma|retomar|retomemos|reanuda|dale|arranca|go on|carry on|keep going|continue|resume|proceed)(?!\p{L})/iu;

/**
 * La persona escribió. Devuelve lo que hay que contarle a Claude (y a ella, si firmó): { dice, muestra }.
 * Lo que solo ella puede decir se atiende aquí, sin pasar por Claude: «firmo», «para» y «sigue».
 */
export async function alOirla(raiz, { prompt = '', session_id: sesion = '', permission_mode: modo = '' } = {}, ahora = new Date()) {
  if (/^\s*(?:<|\[(?:Atajo\]|SYSTEM\b))/.test(prompt)) return {}; // un aviso, otro agente o un recordatorio: eso no lo escribió ella
  const f = firmada(raiz, ahora.getTime());
  const lista = '`node scripts/produccion.mjs';
  const espera = DICE_FIRMO.test(prompt) && leerFirma(raiz, 'pendiente');
  if (espera) {
    if (f && ocupado(f) && espera.clase === 'produccion') return { dice: di(`Escribió «firmo», pero el ${f.sube} de la lista anterior está subiendo en este momento y todavía no quedó firmada la nueva. Cuando termine, pídele que lo escriba otra vez.`, `They typed "I sign", but ${f.sube} from the previous list is going up right now and the new one is not signed yet. When it's done, ask them to type it again.`) };
    const { no, clase, datos } = firmar(raiz, { sesion, palabras: prompt }, { ahora });
    if (no) return { dice: di(`Escribió «firmo», pero no quedó nada firmado: ${no}. Explícaselo en una línea y, si quiere seguir, propónselo otra vez.`, `They typed "I sign", but nothing was signed: ${no}. Explain it in one line and, if they want to go on, propose it again.`) };
    if (clase === 'cada') return (await import('./encargos.mjs')).alFirmar(raiz, datos, ahora);
    if (clase === 'nube') return (await import('./nube.mjs')).alFirmar(raiz, datos);
    if (clase === 'equipo') return { muestra: `${di('Firmado', 'Signed')}. ${bloqueDelEquipo(datos.canales).split('\n').slice(0, 3).join('\n')}`, dice: di(`Firmó: ya puedes escribirle a su equipo en ${enLista(datos.canales.map(nombreDelCanal))} sin preguntarle cada vez, solo para resolver dudas del trabajo.`, `They signed: you can now write to their team in ${enLista(datos.canales.map(nombreDelCanal))} without asking each time, only to sort out questions about the work.`) };
    return { muestra: `${di('Firmado', 'Signed')}. ${bloqueParaFirmar(datos).split('\n').filter((l) => l !== ARRANCA()).join('\n')}\n${di('Para detenerlo, escribe «para».', 'To stop it, type "stop".')}${/^(?:default|manual|acceptEdits|plan)$/.test(modo) ? di('\nOjo: esta conversación está en un modo que pregunta en cada paso. Para que no se detenga, oprime Shift+Tab hasta que abajo diga «auto mode».', '\nHeads-up: this conversation is in a mode that asks at every step. To keep it from stopping, press Shift+Tab until it says "auto mode" at the bottom.') : ''}`, dice: di(`Firmó la lista de ${datos.proyecto}. Arranca ya con el 1 y sigue hasta terminarla, sin pedirle nada más: ${lista} empezar 1\`. Cómo se trabaja está en .claude/skills/produccion/SKILL.md.`, `They signed the list for ${datos.proyecto}. Start with 1 now and keep going until it's finished, without asking for anything else: ${lista} start 1\`. How it's done is in .claude/skills/production/SKILL.md.`) };
  }
  if (f && !f.pausa && (f.trabaja ?? f.sesion) === sesion && DICE_PARA.test(prompt)) {
    pausar(raiz);
    const n = ocupado(f);
    return { dice: di(`Pidió parar: la lista de producción quedó en pausa y no sigues con ella.${enEnsayo(f, n) ? ` El ${n} se estaba probando: termina la prueba y no sale. Díselo.` : n ? ` El ${n} ya iba subiendo: termina solo, y si daña algo se devuelve solo. Díselo.` : ''} Dile en una línea cómo quedó (${lista} como-va\`) y que con «sigue» continúa.`, `They asked to stop: the production list is paused and you don't go on with it.${enEnsayo(f, n) ? ` ${n} was being tested: the test finishes and it doesn't go out. Tell them.` : n ? ` ${n} was already going up: it finishes by itself, and if it breaks anything it goes back by itself. Tell them.` : ''} Tell them in one line where it stands (${lista} status\`) and that "go on" picks it up again.`) };
  }
  if (f?.pausa && DICE_SIGUE.test(prompt)) {
    cambiar(raiz, (x) => { delete x.pausa; x.empujones = 0; });
    return { dice: di(`La lista de producción ya no está en pausa. Sigue donde iba: ${lista} como-va\`.`, `The production list is no longer paused. Pick up where it was: ${lista} status\`.`) };
  }
  return {};
}

// ---------- Un permiso o una pregunta que nadie contesta ----------

const NADIE = () => di('Nadie contestó', 'Nobody answered');
/** Esa acción en la conversación: en qué archivo está y con qué número. La de un agente queda en un archivo suyo. */
function laAccion({ transcript_path: ruta = '', agent_id: agente, tool_name: con, tool_input: datos }) {
  const donde = agente ? path.join(ruta.replace(/\.jsonl$/, ''), 'subagents', `agent-${agente}.jsonl`) : ruta;
  const todo = finalDe(donde).flatMap(partes);
  const suyas = todo.filter((c) => c.type === 'tool_use' && c.name === con);
  const id = (suyas.findLast((c) => JSON.stringify(c.input) === JSON.stringify(datos)) ?? suyas.findLast((c) => !todo.some((r) => r.tool_use_id === c.id)))?.id;
  return id && { donde, id };
}
/** Lo que se le contestó a esa acción, o undefined si todavía nada. */
const loContestado = ({ donde, id }, tope) => finalDe(donde, tope).flatMap(partes).find((c) => c.type === 'tool_result' && c.tool_use_id === id);
/** Lo que de verdad se quedó sin respuesta: si ella alcanzó a contestar mientras se esperaba, en la conversación quedó otra cosa. */
const sinRespuesta = (f) => (f.pidio ?? []).filter((x) => !x.id || !fs.existsSync(x.donde) || JSON.stringify(loContestado(x, Infinity) ?? '').includes(NADIE()));

/**
 * Salió un permiso (o una pregunta) mientras se lleva una lista firmada. Queda en la pantalla y ella puede contestarlo; esto espera a su lado.
 * Si en tres minutos nadie contesta, devuelve lo que se le dice a Claude para que siga sin eso, y queda apuntado para cuando ella vuelva.
 * Devuelve '' si contestó, o si esta conversación no lleva ninguna lista: ahí se pregunta como siempre.
 */
export async function siNadieContesta(raiz, entrada = {}) {
  const { session_id: sesion, tool_name: con = '', tool_input: datos = {} } = entrada;
  const andandoAqui = () => { const f = firmada(raiz); return Boolean(f && !f.pausa && (f.trabaja ?? f.sesion) === sesion); };
  if (!andandoAqui()) return '';
  let accion;
  for (let s = 0; s < NADIE_S; s += 3) {
    await segundos(3);
    accion ??= laAccion(entrada);
    if (accion && loContestado(accion)) return '';
  }
  if (!andandoAqui()) return '';
  const pregunta = datos.questions?.[0]?.question;
  const que = enUnaLinea(pregunta ?? datos.command ?? datos.file_path ?? datos.url ?? con).slice(0, 160);
  cambiar(raiz, (x) => { x.pidio = [...(x.pidio ?? []).filter((y) => y.que !== que), { que, cuando: Date.now(), ...accion }].slice(-20); });
  if (pregunta) return di(`Atajo: ${NADIE()} esa pregunta en tres minutos, y quedó apuntada para cuando vuelva. Si es de criterio y se puede devolver, escoge lo mejor, anótalo y sigue. Si solo la sabe ella, aparta ese cambio (\`node scripts/produccion.mjs apartar N --porque '…'\`) y pasa al siguiente.`,
    `Atajo: ${NADIE()} that question in three minutes, and it's written down for when they're back. If it's a judgement call that can be undone, pick the best one, note it and go on. If only they know, set that change aside (\`node scripts/produccion.mjs skip N --porque '…'\`) and move on.`);
  return di(`Atajo: ${NADIE()} ese permiso en tres minutos, y quedó apuntado para cuando vuelva. No lo intentes de otra forma. Lo de la lista sube con \`node scripts/produccion.mjs subir N\`, que ya tiene su firma. Para lo demás, busca cómo seguir sin eso; si este cambio no puede, apártalo (\`node scripts/produccion.mjs apartar N --porque '…'\`) y pasa al siguiente.`,
    `Atajo: ${NADIE()} that permission in three minutes, and it's written down for when they're back. Don't try it another way. What's on the list goes up with \`node scripts/produccion.mjs ship N\`, which already has their signature. For anything else, find how to go on without it; if this change can't, set it aside (\`node scripts/produccion.mjs skip N --porque '…'\`) and move on.`);
}
