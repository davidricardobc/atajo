#!/usr/bin/env node
// La red de Atajo: lee los archivos de la persona y arma el modelo de su red: sus metas, sus proyectos, su gente, sus documentos,
// lo que tiene por hacer, lo que decidió y lo que Atajo aprendió de ella. Lo de adentro (skills, agentes, herramientas) va aparte.
//
// Uso:
//   node scripts/red.mjs              arma la red con tus archivos y abre la versión en 3D
//   node scripts/red.mjs --plana      igual, pero abre la versión plana, que corre en cualquier equipo
//   node scripts/red.mjs --ejemplo    abre la red de una persona ficticia: para mostrar Atajo sin enseñar tus datos
//   node scripts/red.mjs --json       imprime el modelo sin escribir nada
//   node scripts/red.mjs --contrato   imprime el JSON del contrato (plantillas/red/CONTRATO.md)
//   node scripts/red.mjs --sin-abrir  arma y construye, pero no abre el navegador
//   [--raiz <carpeta>]
//
// Para abrir siempre la plana: "red_vista": "plana" en mis-cosas/ajustes.json (--3d la salta por esa vez).
// Todo lo que escribe va en .atajo/red/: son páginas que se arman otra vez cada vez, no datos.
// Sin dependencias: solo Node.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { abrirYa, pedirPantalla } from './lib/abrir.mjs';
import { encontrarRaiz, leerKit, leerArgumentos, esEjecucionDirecta, esLineaDeEjemplo } from './lib/comun.mjs';
import { cualquiera, di, enIngles, hablarComo } from './lib/idiomas.mjs';
import { rutaDe } from './lib/lugares.mjs';
import { aContrato, construirRed, construirEjemplo } from './lib/red-pagina.mjs';
import { leerSuMundo } from './lib/red-persona.mjs';
import { apagadas } from './taller.mjs';
import { esLaMisma, leerMemoria, SECCIONES } from './lib/memoria.mjs';
import { campo, leerPersona, leerPrioridades, limpiar, secciones, sinCodigo, sinLlenar } from './lib/persona.mjs';
import { leerListas } from './lib/semana.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const leer = (raiz, rel) => {
  try {
    return fs.readFileSync(rutaDe(raiz, rel), 'utf8');
  } catch {
    return '';
  }
};
/** Las secciones con ese título, en cualquiera de los dos idiomas. */
const conTitulo = (texto, rotulo) => {
  const es = new RegExp(`^${cualquiera(rotulo)}`, 'i');
  return secciones(texto).filter((s) => es.test(s.titulo));
};
function vinetas(cuerpo) {
  return cuerpo
    .split('\n')
    .filter((l) => /^\s*[-*]\s+\S/.test(l))
    .map((l) => limpiar(l.replace(/^\s*[-*]\s+/, '')));
}

export function leerProyectos(raiz) {
  const texto = leer(raiz, 'proyectos/indice.md');
  const filas = sinCodigo(texto)
    .split('\n')
    .filter((l) => /^\|/.test(l));
  if (filas.length < 3) return [];
  const columnas = filas[0]
    .split('|')
    .slice(1, -1)
    .map((c) => limpiar(c).toLowerCase());
  const col = (nombres) => columnas.findIndex((c) => nombres.some((n) => c.startsWith(n)));
  const iNombre = col(['proyecto', 'nombre', 'project', 'name']);
  const iCuando = col(['cuándo', 'cuando', 'when']);
  const iDonde = col(['dónde', 'donde', 'ruta', 'path', 'where']);
  return filas
    .slice(2)
    .map((f) => f.split('|').slice(1, -1).map(limpiar))
    .filter((c) => c[iNombre] && !/^\((?:ejemplo|example)\)/i.test(c[iNombre]))
    .map((c) => ({ nombre: c[iNombre], para: iCuando >= 0 ? c[iCuando] : '', donde: iDonde >= 0 ? c[iDonde] : '' }));
}

export function leerDecisiones(raiz, max = 8) {
  const texto = sinCodigo(leer(raiz, 'decisiones/registro.md'));
  const lista = [];
  for (const m of texto.matchAll(/^## (\d{4}-\d{2}-\d{2}) · (.+)$/gm)) {
    const titulo = limpiar(m[2]);
    if (/^(?:instalar|install|arranque de) atajo$/i.test(titulo)) continue; // las escribe el propio Atajo
    lista.push({ fecha: m[1], titulo });
  }
  return lista.slice(-max).reverse();
}

export function leerBitacora(raiz) {
  const ahora = leer(raiz, 'bitacora/ahora.md');
  const frentes = [];
  for (const s of conTitulo(ahora, 'Frentes abiertos')) {
    for (const v of vinetas(
      s.cuerpo
        .split('\n')
        .filter((l) => !esLineaDeEjemplo(l))
        .join('\n'),
    )) {
      const m = /^(.+?)\s*:\s*(.*)$/.exec(v);
      frentes.push({
        nombre: limpiar(m ? m[1] : v).replace(/\s*\((P\d)\)\s*$/i, ''),
        prioridad: ((m ? m[1] : '').match(/P\d/i) || [''])[0].toUpperCase(),
        detalle: m ? m[2] : '',
      });
    }
  }
  // La lista, como la dicen el saludo y el tablero
  const { cola, despues } = leerListas(raiz);
  return {
    frentes: frentes.filter((f) => !/^arranque$/i.test(f.nombre)),
    cola: cola.map((c) => ({ texto: c.texto, prioridad: (c.escrito.match(/\bP\d\b/) || [''])[0] })),
    parqueadero: despues.map((x) => x.texto),
  };
}

export function leerSkills(raiz) {
  const base = path.join(raiz, '.claude', 'skills');
  let carpetas = [];
  const sin = apagadas(raiz);
  try {
    carpetas = fs.readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory() && !sin.includes(d.name));
  } catch {
    return [];
  }
  let mapa = {}; // con las skills en inglés (node scripts/idioma.mjs en), "pickup" sigue siendo "retomar"
  try {
    mapa = Object.fromEntries(
      Object.entries(JSON.parse(leer(raiz, 'idiomas/en/mapa.json')).skills).map(([es, en]) => [en, es]),
    );
  } catch {
    /* sin paquete en inglés */
  }
  return carpetas
    .map((d) => {
      const texto = leer(raiz, path.join('.claude', 'skills', d.name, 'SKILL.md'));
      const desc = (/^description:\s*(.+)$/m.exec(texto) || [])[1] || '';
      // "Usa esta skill cuando ...": se queda la primera frase, sin el arranque de instrucción.
      const corta = desc.replace(/^Usa esta skill\s+(cuando\s+|el\s+)?/i, '').split(/(?<=\.)\s/)[0];
      return {
        nombre: d.name,
        descripcion: limpiar(corta),
        ...(mapa[d.name] && mapa[d.name] !== d.name ? { clave: mapa[d.name] } : {}),
      };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
}

export function leerAprendizajes(raiz, max = 4) {
  const texto = leer(raiz, 'conocimiento/aprendizajes.md');
  const lista = [];
  const paraQue = new RegExp(`\\s+${cualquiera('Cómo aplicarla')}:`);
  for (const s of conTitulo(texto, 'Lecciones')) {
    for (const l of s.cuerpo.split('\n')) {
      const m = /^\s*-\s*\*\*(\d{4}-\d{2}-\d{2})\s*·\s*([^:*]+):?\*\*:?\s*(.+)$/.exec(l);
      if (m && `${m[1]} ${limpiar(m[2])}` !== '2026-10-06 continuidad')
        lista.push({ fecha: m[1], tema: limpiar(m[2]), texto: limpiar(m[3].split(paraQue)[0]) }); // esa venía puesta en la 0.5
    }
  }
  return lista.slice(-max).reverse();
}

// En "Nunca sin preguntar" dice "Escribirle a un cliente": sola, fuera de su sección, diría lo contrario.
const YA_PROHIBE = /^(?:nunca|jamás|no|never|don['’]t|do not)(?!\p{L})/iu;
function reglaSola({ texto, seccion }) {
  const t = limpiar(texto);
  if (!seccion || !esLaMisma(seccion, SECCIONES.nunca) || YA_PROHIBE.test(t)) return t;
  return `${di('Nunca', 'Never')} ${t.replace(/^\p{Lu}(?=\p{Ll}*(?:\s|$))/u, (x) => x.toLowerCase())}`;
}

/** Las reglas que la persona le enseñó a Atajo, las últimas primero: cada una es una neurona. */
export function leerReglas(raiz, max = 4) {
  return leerMemoria(raiz, { claude: false })
    .filter((c) => (c.grupo === 'reglas' || c.grupo === 'solas') && c.fecha)
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
    .slice(0, max)
    .map((c) => ({ fecha: c.fecha, texto: reglaSola(c) }));
}

/** Los datos suyos que Atajo anotó: también son parte de lo que sabe. */
export function leerDatos(raiz, max = 6) {
  return leerMemoria(raiz, { claude: false })
    .filter((c) => c.grupo === 'datos')
    .slice(-max)
    .reverse()
    .map((c) => ({ fecha: c.fecha, texto: limpiar(c.texto) }));
}

export function leerClientes(raiz) {
  try {
    return fs
      .readdirSync(rutaDe(raiz, 'clientes'), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
  } catch {
    return [];
  }
}

/** Los agentes que reparten el trabajo de /equipo, y los que la persona agregue en .claude/agents/. */
export function leerAgentes(raiz) {
  let archivos = [];
  try {
    archivos = fs
      .readdirSync(path.join(raiz, '.claude', 'agents'))
      .filter((f) => f.endsWith('.md'))
      .sort();
  } catch {
    return [];
  }
  return archivos.map((f) => {
    const texto = leer(raiz, path.join('.claude', 'agents', f));
    const dato = (clave) => limpiar((new RegExp(`^${clave}:\\s*(.+)$`, 'm').exec(texto) || [])[1]);
    return { nombre: dato('name') || f.replace(/\.md$/, ''), descripcion: dato('description').split(/(?<=\.)\s/)[0] };
  });
}

/** Las herramientas que la persona anotó en conexiones.md: solo el nombre y para qué la usa. */
export function leerHerramientas(raiz) {
  const [seccion] = conTitulo(leer(raiz, 'conexiones.md'), 'Herramientas');
  if (!seccion) return [];
  return seccion.cuerpo
    .split('\n')
    .filter((l) => /^\|/.test(l))
    .slice(2)
    .map((l) => l.split('|').slice(1, -1).map(limpiar))
    .filter(([nombre]) => nombre && !/^\((?:ejemplo|example)\)/i.test(nombre))
    .map(([nombre, para]) => ({ nombre, para: para || '' }));
}

/** El modelo completo de la red, solo con lo que hay en los archivos. */
export function leerRed(raiz, ahora = new Date()) {
  hablarComo(raiz);
  const kit = leerKit(raiz);
  return {
    version: 1,
    idioma: enIngles(raiz) ? 'en' : 'es',
    generado: ahora.toISOString(),
    kit: { nombre: kit.nombre || 'Atajo', version: kit.version || '' },
    persona: leerPersona(raiz),
    prioridades: leerPrioridades(raiz),
    proyectos: leerProyectos(raiz),
    clientes: leerClientes(raiz),
    mundo: leerSuMundo(raiz),
    aprendizajes: leerAprendizajes(raiz),
    reglas: leerReglas(raiz),
    datos: leerDatos(raiz),
    skills: leerSkills(raiz),
    agentes: leerAgentes(raiz),
    herramientas: leerHerramientas(raiz),
    decisiones: leerDecisiones(raiz),
    bitacora: leerBitacora(raiz),
  };
}

async function principal() {
  const { banderas } = leerArgumentos(process.argv.slice(2), {
    sinValor: ['plana', '3d', 'ejemplo', 'json', 'contrato', 'sin-abrir'],
  });
  const raiz = banderas.raiz ? path.resolve(banderas.raiz) : encontrarRaiz([process.cwd(), path.join(AQUI, '..')]);
  if (!raiz) throw new Error('no encontré kit.json hacia arriba. Corre esto dentro de la carpeta de Atajo');
  const kit = path.join(AQUI, '..');
  if (banderas.json) console.log(JSON.stringify(leerRed(raiz), (k, v) => (v instanceof Set ? undefined : v), 2));
  else if (banderas.contrato) console.log(JSON.stringify(aContrato(leerRed(raiz)), null, 2));
  else {
    pedirPantalla();
    const { pagina, pagina3d, mensaje } = banderas.ejemplo
      ? construirEjemplo(raiz, { kit })
      : construirRed(raiz, leerRed(raiz), { kit });
    const plana = !pagina3d || banderas.plana || (!banderas['3d'] && leerKit(raiz).red_vista === 'plana');
    console.log(mensaje);
    if (!banderas['sin-abrir'] && (await abrirYa(pathToFileURL(plana ? pagina : pagina3d).href))) {
      console.log(
        di(`Abriendo la versión ${plana ? 'plana' : '3D'}.`, `Opening the ${plana ? 'flat' : '3D'} version.`),
      );
    }
  }
}

if (esEjecucionDirecta(import.meta.url)) {
  principal().catch((error) => {
    console.error(
      di(`Atajo: no abrí la red: ${error.message}`, `Atajo: I couldn't open the network: ${error.message}`),
    );
    process.exitCode = 1;
  });
}
