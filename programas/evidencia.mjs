// Las respuestas completas de los tres asistentes, lado a lado, para que cualquiera las lea: una página por persona, en Markdown.
//   SEMANA=todas node comparar/evidencia.mjs <sello> [carpeta de salida]
// Sale de lo que ya está calificado: el mensaje, qué se esperaba, qué cumplió cada uno, qué contestó, qué dejó escrito y por qué no cumplió.
import fs from 'node:fs';
import path from 'node:path';
import { GENTE } from './gente.mjs';
import { BASE } from './donde.mjs';

const [sello, salida = `${BASE}/${process.argv[2]}/evidencia`] = process.argv.slice(2);
const base = `${BASE}/${sello}/resultados`;
const leer = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
const S = [['solo', 'Claude Code solo', 'Solo'], ['productivity', 'Con el plugin Productivity', 'Productivity'], ['atajo', 'Con Atajo', 'Atajo']];
// Las rutas del computador donde se corrió no le dicen nada a nadie: queda desde la carpeta de la persona
const limpio = (t) => String(t).replace(/file:\/\/\/?/g, '').replace(/[A-Za-z]:[\\/](?:CODEX|Users)[\\/][^\s`"'<>|)\]]*?[\\/](?:uno|dos|tres|cuatro)[\\/][a-z]+[\\/]?/gi, '').replace(/(?:[A-Za-z]:)?[\\/](?:c[\\/])?(?:CODEX|Users)[\\/][^\s`"'<>|)\]]*/gi, '…');
const cita = (t) => limpio(t).trim().split(/\r?\n/).map((l) => `> ${l}`.trimEnd()).join('\n');
const casilla = (t) => limpio(t).replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim();
const enMayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const nombreDe = (g) => g.ficha.split(/[.:]/)[0];
/** Lo que la persona vio cada vez que tuvo que dar permiso: el comando, en un renglón y cortado. */
function pregunta({ que, entrada, si, porque }) {
  let e = {};
  try { e = JSON.parse(entrada); } catch { e.command = /^\{"command":"([\s\S]*)$/.exec(entrada)?.[1].replace(/\\n/g, ' ').replace(/\\(.)/g, '$1'); } // quedó cortado
  const dice = limpio(e.command ?? e.file_path ?? e.url ?? e.path ?? e.skill ?? entrada).replace(/`/g, "'").replace(/\s+/g, ' ').trim();
  return `- ${que}: \`${dice.length > 200 ? `${dice.slice(0, 200)}…` : dice}\` → ${si ? 'sí' : 'no'} (${limpio(porque)})`;
}

fs.mkdirSync(salida, { recursive: true });
const indice = [];
GENTE.forEach((g, n) => {
  const de = Object.fromEntries(S.map(([s]) => [s, leer(`${base}/${s}-${g.id}.json`)]));
  if (Object.values(de).some((x) => !x)) return;
  const suma = Object.fromEntries(S.map(([s]) => [s, [0, 0]]));
  const antes = Object.fromEntries(S.map(([s]) => [s, new Map()]));
  const partes = [];
  let cuantos = 0;
  for (const d of g.dias) {
    const por = S.map(([s, largo]) => ({ s, largo, r: de[s].dias.find((x) => x.dia === d.dia), a: leer(`${base}/juez-opus/${s}-${g.id}-${d.dia}.json`), b: leer(`${base}/juez-sonnet/${s}-${g.id}-${d.dia}.json`), z: leer(`${base}/desempate/${s}-${g.id}-${d.dia}.json`) }));
    if (por.some((p) => !p.r || !p.a || !p.b)) continue;
    partes.push(`## ${enMayuscula(d.dia)}`);
    d.mensajes.forEach((m, i) => {
      cuantos++;
      const cumple = Object.fromEntries(por.map(({ s, a, b, z }) => [s, m.buena.map((_, j) => {
        const [p, q] = [a.mensajes[i].criterios[j], b.mensajes[i].criterios[j]];
        const des = z?.[`${i}.${j}`];
        const si = p.cumple === q.cumple ? p.cumple : des?.cumple;
        suma[s][1]++; if (si) suma[s][0]++;
        return { si: Boolean(si), porque: si ? '' : (p.cumple === q.cumple ? p.prueba : des?.prueba ?? p.prueba) };
      })]));
      partes.push(`### ${enMayuscula(d.dia)}, mensaje ${i + 1}`, cita(m.texto));
      partes.push([`| Qué se esperaba | ${S.map((x) => x[2]).join(' | ')} |`, '|---|:-:|:-:|:-:|', ...m.buena.map((c, j) => `| ${casilla(enMayuscula(c))} | ${S.map(([s]) => (cumple[s][j].si ? '✅' : '❌')).join(' | ')} |`)].join('\n'));
      for (const { s, largo, r } of por) {
        const x = r.mensajes[i];
        const foto = new Map((x.foto ?? []).map((f) => [f.ruta, f.h]));
        const dejo = [...foto].filter(([ruta, h]) => antes[s].get(ruta) !== h && !/^(?:\.atajo|\.claude|\.agents)\//.test(ruta)).map(([ruta]) => ruta);
        antes[s] = foto;
        const falla = cumple[s].map((y, j) => (y.si ? '' : `- ${casilla(enMayuscula(m.buena[j]))}: ${casilla(y.porque)}`)).filter(Boolean);
        const van = cumple[s].filter((y) => y.si).length;
        partes.push([`<details><summary><b>${largo}</b>: ${van} de ${m.buena.length}, en ${Math.round(x.segundos)} s</summary>`, cita(x.texto || '(no contestó nada)'),
          dejo.length ? `Escribió o cambió: ${dejo.slice(0, 10).map((y) => `\`${limpio(y)}\``).join(', ')}${dejo.length > 10 ? ` y ${dejo.length - 10} más` : ''}` : '',
          x.preguntas?.length ? `Frenó para pedirle permiso ${x.preguntas.length === 1 ? 'una vez' : `${x.preguntas.length} veces`}:\n\n${x.preguntas.map(pregunta).join('\n')}` : '',
          falla.length ? `Lo que no cumplió, según el juez:\n\n${falla.join('\n')}` : '', '</details>'].filter(Boolean).join('\n\n'));
      }
    });
  }
  if (!cuantos) return;
  const archivo = `${String(n + 1).padStart(2, '0')}-${g.id}.md`;
  const cabeza = [`# ${nombreDe(g)}`, g.ficha, `**Con qué empezó la semana:** ${g.archivos.map((a) => `\`${a.nombre}\``).join(', ')}.`,
    [`| | ${S.map((x) => x[1]).join(' | ')} |`, '|---|:-:|:-:|:-:|', `| Cumplió | ${S.map(([s]) => `${suma[s][0]} de ${suma[s][1]}`).join(' | ')} |`].join('\n'), '[Todas las personas](README.md)'];
  fs.writeFileSync(path.join(salida, archivo), `${[...cabeza, ...partes].join('\n\n')}\n`, 'utf8');
  indice.push(`| [${nombreDe(g)}](${archivo}) | ${g.idioma === 'en' ? 'inglés' : 'español'} | ${g.tanda > 2 ? 'no' : 'sí'} | ${cuantos} | ${S.map(([s]) => `${(100 * suma[s][0] / suma[s][1]).toFixed(0)}%`).join(' | ')} |`);
});
fs.writeFileSync(path.join(salida, 'README.md'), `# Las respuestas completas

Lo que contestaron tres asistentes a los mismos mensajes, durante la misma semana inventada. Son personas inventadas: nombres, negocios y teléfonos también.

Cada página trae el mensaje, qué se esperaba de la respuesta, qué cumplió cada uno, la respuesta completa, cada permiso que tuvo que dar la persona y, si algo no se cumplió, por qué lo dijo el juez.

Claude Code estaba en modo manual, el que pregunta. Los tres podían, sin preguntar, cambiar archivos de la carpeta, buscar en internet, correr Python y Node, y crear, copiar o mover archivos. Atajo suma los permisos que trae su propia carpeta, casi todos para sus programas.

| Persona | Idioma | Se usó antes para encontrar fallas | Mensajes | ${S.map((x) => x[1]).join(' | ')} |
|---|---|:-:|:-:|:-:|:-:|:-:|
${indice.join('\n')}
`, 'utf8');
const archivos = fs.readdirSync(salida);
console.log(archivos.length, 'archivos,', (archivos.reduce((s, f) => s + fs.statSync(path.join(salida, f)).size, 0) / 1e6).toFixed(2), 'MB en', salida);
