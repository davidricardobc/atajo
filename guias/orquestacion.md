---
etiquetas: [guia, orquestacion, autonomia]
actualizado: 2026-12-11
---
# Orquestación: quién hace qué y qué necesita un sí

Guía del kit. `CLAUDE.md` resume lo esencial; aquí está el detalle y la lista completa de acciones que requieren aprobación. Tus reglas propias van en `mis-cosas/perfil/manual.md`, no aquí ni en `CLAUDE.md` (los dos se actualizan con el kit).

## Roles

- **Tú** decides, apruebas y manejas la relación con otras personas.
- **El orquestador** (tu sesión principal de Claude Code) entiende el pedido, lo pasa por el filtro de prioridades, lo parte en encargos, delega, revisa y reporta. Construye directo cuando es más rápido que delegar.
- **Los subagentes** ejecutan encargos acotados en carpetas o archivos propios y devuelven un informe.
- **Codex** (opcional) recibe encargos con `/codex` si lo tienes instalado: trabajo en paralelo o proyectos donde ya tiene historial.

## Niveles de dificultad y a quién va cada cosa

| Nivel | Ejemplos | Quién lo hace | Modelo sugerido |
|---|---|---|---|
| Rutina | resúmenes, plantillas, renombrar, ordenar pendientes, generar índice | el orquestador o un subagente rápido | el más económico del plan (Haiku) |
| Medio | revisar un documento, un diagnóstico, cambios pequeños de código, investigar una fuente | subagente estándar | Sonnet |
| Difícil | diseño, análisis profundo, construcciones largas, código que irá a producción | subagente con el modelo más capaz, o Codex en nivel alto | Opus (o el más capaz de tu plan) |

Regla de cupo: los modelos grandes gastan el plan rápido. Sonnet es el predeterminado para subagentes; Opus solo para lo difícil.

## Matriz de autonomía (tres niveles)

Empiezas en equilibrado. Se cambia diciéndolo ("pregúntame más", "tienes más libertad"): queda en `mis-cosas/perfil/manual.md` y en `mis-cosas/ajustes.json` (`autonomia`).

| Acción | Prudente | Equilibrado | Autónomo | Con una lista firmada |
|---|---|---|---|---|
| Leer archivos del kit y de proyectos enlazados | sí | sí | sí | sí |
| Crear y editar archivos dentro del kit | sí | sí | sí | sí |
| Editar código de un proyecto enlazado | pregunta | sí si es local y reversible (git) | sí | sí, en ese proyecto |
| Lanzar subagentes | pregunta | sí, si sirve a una prioridad | sí | sí |
| Lanzar Codex | pregunta | sí, si está configurado | sí | sí |
| Commit local | pregunta | sí, con mensaje que diga qué, por qué y cómo se probó | sí | sí |
| Push, deploy, preview, DNS, producción | siempre pide sí | siempre pide sí | siempre pide sí | sí, solo lo de la lista y por `/produccion` |
| Pagar, contratar, cambiar planes | siempre pide sí | siempre pide sí | siempre pide sí | siempre pide sí |
| Mensajes a clientes o con tu nombre hacia afuera | siempre pide sí (muestra borrador) | igual | igual | igual |
| Preguntarle algo a tu equipo en su canal | siempre pide sí | siempre pide sí | siempre pide sí | sí, en el canal que firmaste |
| Leer o mostrar secretos | nunca | nunca | nunca | nunca |
| Borrar (en vez de mover a `mis-cosas/archivo/`) | siempre pide sí | siempre pide sí | siempre pide sí | siempre pide sí |
| Duda de criterio cuando no estás | se detiene y anota | escoge la opción segura, la anota en `mis-cosas/decisiones/registro.md` y sigue | igual | escoge, la anota y sigue; si no se puede devolver, aparta ese cambio |

Cada sí se registra en `mis-cosas/bitacora/aprobaciones.md` con fecha, acción y alcance. Aprobar la idea no es aprobar la acción. La skill `/publicar` es la puerta única para todo lo de la fila "siempre pide sí".

## La firma: un sí que das antes

Para no contestarte lo mismo diez veces, hay tres cosas que puedes firmar de una vez. Atajo te muestra qué es y tú escribes «firmo»; lo registra un programa, no Claude, y vale solo para eso.

- **Una lista de cambios hasta producción** (`/produccion`). Una lista cerrada, un proyecto y una hora de vencimiento. Atajo prueba cada cambio, lo revisa otro agente y lo ensaya en una copia. Solo sube lo que pasó, y después mira que producción siga sana. Lo que no pasa lo corrige y lo ensaya otra vez; a la tercera lo aparta y sigue con el próximo. Con la rama protegida, cada cambio queda como un PR.
- **Un canal de tu equipo**, para que pregunte ahí sin pedirte permiso cada vez.
- **Algo que se hace solo cada tanto** (`/cada`). El encargo completo, los días y la hora. Lo hace sin ti y te lo deja escrito: mandar, pagar, publicar y borrar siguen esperando tu sí. Cada vez se detiene a los 30 minutos, o a los USD 2 si se pagara por uso.

Se quita con una palabra: «para» deja la lista en pausa, «sigue» la retoma, y «quita lo de los lunes» saca lo programado. Pagar, leer claves y escribirle a un cliente no se firman; borrar datos y cambiar cómo se despliega esperan un sí aparte. Lo que Claude haga en tu proyecto es bajo tu riesgo: el programa baja ese riesgo, no lo quita.

## La guardia: red de seguridad, no garantía

Dos capas se reparten el trabajo:

- **Los permisos de Claude Code** (`.claude/settings.json`) cuidan los archivos: niegan leer o editar claves (`.env`, `*.pem`, `*.key`, `id_rsa*`, `credentials*`, `secrets.json`..., en cualquier carpeta del computador) y preguntan antes de cambiar un script. Sin preguntar solo corren comandos de lectura y los scripts del kit, nombrados uno por uno.
- **La guardia** (`scripts/guardia.mjs`) mira cada comando de Bash y PowerShell antes de que corra:
  - Pide confirmación ante `git push`, `git reset --hard`, `git clean -f`, `git checkout -- .`, `git restore .`, `git stash drop`, borrados recursivos (`rm -r`, `Remove-Item -Recurse`, `rd /s`) despliegues (Vercel, Netlify, Azure, Cloudflare, Firebase, `npm run deploy`, `npm publish`) y lo que publica en GitHub (un PR, un repositorio, una versión).
  - También pregunta antes de borrar un archivo de los datos de la persona o algo de lo que Atajo sabe de ella (muestra el texto), de cambiar un script del kit desde la consola y de medir, que gasta cupo.
  - Mira tus conectores (el correo, el calendario, Slack): leer y dejar un borrador pasa; mandar, invitar, compartir, borrar o pagar pregunta y dice a quién y qué.
  - Bloquea los comandos que leen o copian un archivo de claves, también con comodines (`.env*`), con la carpeta entera (`cat *`) y dentro de `node -e` o `python -c`.
  - Deja pasar los que solo muestran nombres (`git ls-files`, `git check-ignore`, `ls`), que es lo que usan `/seguridad` y `/auditoria`.

Límites que debes saber:

- Reconoce patrones de texto. Un comando escrito de otra forma (un alias, un script que llama a otro, una variable que arma la ruta) puede pasar. Por eso la regla de fondo está en `CLAUDE.md` y en el sí explícito de la persona, no en la guardia.
- Solo actúa dentro de Claude Code y con Node (el instalador lo pone si falta). En Codex no hay guardia: rige el modo manual.
- Si la entrada del hook llega vacía o ilegible, pide confirmación en vez de dejar pasar.

## La ficha de encargo

Plantilla en `plantillas/encargo-subagente.md`. Todo encargo lleva:

- Objetivo en una frase y a qué prioridad sirve.
- Contexto confirmado: hechos y rutas absolutas. Nunca "lee toda la carpeta".
- Archivos que puede tocar y archivos prohibidos.
- Criterio de terminado: qué debe existir y cómo se verifica.
- Lo que no puede hacer: publicar, pagar, borrar, leer secretos, escribir a terceros.
- Formato del informe de vuelta: qué cambió, dónde, cómo se probó, qué quedó pendiente, tokens aproximados.

El orquestador revisa el informe contra el criterio de terminado antes de reportarte. Un resumen del subagente no es prueba: abre los archivos, corre las pruebas.

## Topes y reporte del gasto

Delegar cuesta cupo de tu plan. Antes de lanzar cualquier encargo se pasa por `/orquestar`: si conviene delegar, modelo y esfuerzo por pieza, topes según el costo del modelo, topes de construcción, qué se verifica sin repetir y cómo se reporta el gasto. Las tablas de topes viven allá.

## Trabajo en paralelo

Para un encargo con partes independientes está `/equipo`: el orquestador lo parte en dos a cuatro piezas y las reparte entre los cuatro agentes de base de `.claude/agents/` (investigador, constructor, redactor y revisor), que corren a la vez. Cada agente trae su modelo según el nivel de la tabla de arriba y no publica, no paga ni escribe a terceros. Al final el revisor compara cada entrega con su criterio de terminado y tú das el sí.

- Un encargo por carpeta o por worktree de git. Nunca dos agentes sobre los mismos archivos.
- El orquestador anota en `mis-cosas/bitacora/ahora.md` qué agentes corren y sobre qué frente, para que otra pestaña lo vea.
- Una sesión por frente. Si dos sesiones tocan el mismo frente, la segunda lo nota en `ahora.md` y pregunta.

## Codex: nivel de razonamiento por tarea

| Nivel | Uso |
|---|---|
| `low` | textos, plantillas, resúmenes |
| `medium` | revisiones, cambios pequeños de código |
| `high` | código que va a producción, seguridad |

Nivel por defecto en `kit.json` (`codex.nivel_por_defecto`, `medium`); modelo y cambios de nivel en `mis-cosas/ajustes.json` (`codex.modelo`). Cada ejecución se anota en `mis-cosas/revisiones/codex.md`.

Enlaces: [[prioridades]], [[marco]], [[aprobaciones]].
