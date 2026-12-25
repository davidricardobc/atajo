# Todo lo que sabe hacer Atajo

No hay que aprenderse esta lista. Pídelo con tus palabras y Atajo escoge cómo. El nombre que empieza por `/` es para ir directo, si lo prefieres.

La mayoría de los días basta con escribirle: un mensaje, un documento, un resumen, una cuenta, un recordatorio. Eso no necesita nombre.

## Todos los días

| Dile algo como | Qué hace | Nombre |
|---|---|---|
| "empecemos", "cambiaron mis metas" | Cuatro preguntas y sale el plan de tu semana. Ese mismo día resuelve lo que más tiempo te quita. | `/arranque` |
| "abre mi tablero" | La página con tu semana, tus metas, tus mensajes y tus documentos. Es la que abre el ícono. | `/tablero` |
| "¿en qué iba?" | Te dice dónde quedaste y qué sigue. | `/retomar` |
| "¿qué sabes de mí?", "olvida eso" | Una página con todo lo que sabe de ti, para corregirlo, borrarlo o llevártelo. | `/memoria` |
| "que no vuelva a pasar" | Guarda tu corrección como regla, con tu sí. Si un programa la puede revisar, se revisa sola. | `/regla` |
| "ayúdame a pensar…", "entrevístame sobre…" | Una pregunta a la vez hasta que lo que tienes en la cabeza queda escrito. | `/entrevista` |
| "cada lunes a las 8, dime quién me debe" | Lo hace solo a esa hora y lo encuentras escrito al abrir. Lo firmas una vez y lo quitas cuando quieras. | `/cada` |
| "tengo parcial el viernes, hazme preguntas de esto" | Saca las preguntas de tus apuntes, tus diapositivas o la clase grabada, cada una con el renglón de donde salió, y las reparte hasta el examen. Practicas en una página que no gasta de tu plan. | `/estudiar` |
| "muéstrame mi red" | Lo tuyo como una red en 3D. | `/red` |
| "subamos de nivel", "¿qué más puedo lograr?" | Una vez por semana: te quita algo que haces a mano, o te adelanta una meta en grande, con el primer pedazo ya hecho. Si quieres, te llega solo cada lunes. | `/leveling` |

## Para vender y atender clientes

| Dile algo como | Qué hace | Nombre |
|---|---|---|
| "mañana me reúno con una clínica" | Prepara la reunión. Después convierte las notas en un diagnóstico: si vale la pena, quién decide y qué falta. | `/diagnostico` |
| "cotízale a la panadería" | Una cotización de una hoja, o una propuesta con tres opciones y sus precios. | `/propuesta` |
| "averigua cómo…" | Busca en fuentes confiables y guarda lo aprendido con su fuente. | `/aprender` |

## Para encargos grandes

| Dile algo como | Qué hace | Nombre |
|---|---|---|
| "muéstrame todo para aprobar" | Una página para aprobar, ajustar o rehacer muchas piezas con una tecla. | `/revision` |
| "me voy, sigue tú" | Pregunta todo antes de que te vayas, trabaja y te resume al volver. | `/ausente` |
| "agrega este proyecto" | Le enseña una carpeta, una nota o una herramienta nueva. | `/conectar` |

## Para cuidar lo tuyo

| Dile algo como | Qué hace | Nombre |
|---|---|---|
| "publica", "mándale esto al cliente" | La puerta antes de que algo salga: qué cambió, qué pasa si falla, cómo devolverlo y tu sí. | `/publicar` |
| "¿esto es seguro?" | Revisión con semáforo, incluida la ley colombiana de datos personales (1581). | `/seguridad` |
| "¿qué está roto?" | Revisa que Atajo recuerde, ordene y proteja, con evidencia. | `/auditoria` |

## Para quien programa, y para hacer videos

Estas vienen apagadas, para que no le estorben a quien no las necesita. Atajo las usa si se lo pides, y con "prende lo de programar" quedan a la mano, con su nombre.

| Dile algo como | Qué hace | Nombre |
|---|---|---|
| "toma el issue 42" | Del issue a un PR en borrador, con pruebas y un revisor. Nunca hace merge. | `/implementar` |
| "súbelo todo hasta producción" | Firmas una lista de cambios y los lleva hasta tu página en vivo sin preguntarte en cada uno: prueba, otro agente revisa, lo ensaya en una copia y solo sube lo que pasó. En un equipo, cada cambio llega como un PR. | `/produccion` |
| "revisa el PR 42" | El veredicto primero y cada hallazgo probado. No cambia archivos. | `/revisar-pr` |
| "constrúyeme una app de…" | De la idea a publicada, con un equipo de agentes y tu sí en cada salida. | `/app` |
| "que se vea premium" | Sube el nivel visual de un sitio que ya existe, con medidas del antes y el después. | `/diseno` |
| "¿qué modelo uso?" | Escoge modelo, esfuerzo y topes antes de lanzar agentes, y dice cuánto costó. | `/orquestar` |
| "que Codex lo revise" | Le pasa un encargo corto a Codex, si lo tienes instalado. | `/codex` |
| "arma el equipo para…" | Reparte el encargo entre dos a cuatro agentes que trabajan a la vez. | `/equipo` |
| "pásale esto a otra sesión" | Deja el trabajo escrito para que otra conversación u otro agente lo siga. | `/relevo` |
| "edita este video" | De una toma del celular a un video vertical con cortes y subtítulos. Experimental: necesita ffmpeg, whisper y Remotion. | `/video` |

## ¿Solo quieres algunas?

Atajo también es un marketplace de plugins de Claude Code:

```text
/plugin marketplace add davidricardobc/atajo
/plugin install nucleo@atajo
```

| Plugin | Trae |
|---|---|
| `nucleo` | arranque, tablero, retomar, entrevista, leveling, auditoria, conectar, red, ausente, cada, estudiar, regla, memoria, revision |
| `ventas` | diagnostico, propuesta, aprender |
| `guardia` | seguridad, publicar |
| `taller` | codex, equipo, implementar, revisar-pr, produccion, orquestar, relevo, app, diseno, video |

Las skills trabajan con los archivos de Atajo. En una carpeta donde no está, te avisan y te ofrecen instalarlo: la página, la memoria y la guardia vienen con la instalación completa.

## Las tuyas

Cuando repites algo tres veces, `/leveling` te ofrece volverlo una skill. También puedes copiar una de `.claude/skills/` con un nombre que empiece por `mi-`, por ejemplo `mi-propuesta`, y cambiarla. La actualización no toca nada que empiece así.

[Volver al inicio](../README.es.md)
