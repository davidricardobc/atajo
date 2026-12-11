---
name: implementar
description: Usa esta skill cuando la persona pida llevar un issue (de GitHub, Linear u otro tracker) hasta un PR en borrador, por ejemplo "toma el issue…", "implementa el ABC-123", "trabaja en el issue 42", "arranca con la tarjeta de…" o "ábreme el PR de…". Entiende el issue y el código, arma un plan corto, trabaja en una rama propia con pasos pequeños (commit y prueba en cada uno), pasa por un revisor de contexto limpio con máximo 3 rondas y deja el issue en revisión solo con evidencia. Nunca hace merge ni sube a la rama principal. In English, "implement issue ABC-123", "work on this ticket", "take this issue to a draft PR".
---

# Implementar un issue

El issue es la especificación. Esta skill lo lleva hasta un PR en borrador que otra persona pueda revisar, y se detiene antes del merge.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, esta skill está instalada como plugin sin el kit: avisa y ofrece instalarlo (ver README).

Palabras que vas a ver (explícalas la primera vez):

- **Issue**: la tarjeta que describe un cambio pendiente en un tracker (GitHub, Linear, Jira).
- **Rama**: una línea de trabajo aparte; cambias código sin tocar la principal.
- **Worktree**: otra carpeta del mismo repo con otra rama abierta, para no pisar lo que haya en la carpeta de siempre.
- **Commit**: un punto guardado del avance, con su mensaje.
- **Push**: subir los commits de tu rama al remoto (GitHub u otro).
- **PR (pull request)**: la solicitud para que alguien revise tu rama y la integre. En borrador todavía no pide revisión formal.
- **Merge**: integrar la rama a la principal. Esta skill no lo hace nunca.

## Antes de empezar

- Lee `proyectos/indice.md` para ubicar el repo y, dentro del repo, su `CLAUDE.md` (o `AGENTS.md`, o el README). De ahí salen el tracker, los nombres de los estados, la rama principal, cómo se nombran las ramas y cómo se prueba. Esta skill no guarda esos datos. Si el repo no los dice, pregúntalos una vez y sigue.
- Editar código y hacer commits locales siguen el nivel de autonomía de `perfil/manual.md`. En prudente, pregunta antes del paso 3.
- Publicar, mensajes con el nombre de la persona y secretos: reglas de `CLAUDE.md`. Todo lo que sale pasa por `/publicar`.
- Modelo de cada subagente: niveles de dificultad de `guias/orquestacion.md`.
- Qué cuenta como evidencia: `guias/verificacion.md`.
- Para leer issues y abrir PR en GitHub se usa `gh` (la herramienta de GitHub para la terminal). Si no está o no tiene sesión (`gh auth status`), dilo y deja los pasos de GitHub listos para que la persona los haga.

## Pasos

Antes de cada comando de git, una línea para la persona: qué rama, en qué dirección y qué no se toca.

1. **Entender.** Lee el issue completo, con comentarios y adjuntos, y el código que toca (búscalo, no lo supongas). Escribe en 3 a 5 líneas qué pide, cómo se sabe que quedó y qué no pide. Si falta el criterio de "cumplido" o el issue se contradice, manda todas las dudas en un solo mensaje antes de escribir código.
2. **Plan corto.** Pasos pequeños, cada uno con su prueba. Lo más simple que cumpla. Si el issue es grande o toca pagos, datos de personas o seguridad, muéstrale el plan a la persona y espera; si es pequeño, sigue.
3. **Rama.** `git fetch origin` trae lo último del remoto sin cambiar tus archivos. `git switch -c <rama> origin/<principal>` crea tu rama desde la principal al día. Si la carpeta tiene cambios de otra sesión, usa un worktree: `git worktree add ../<repo>-<id> -b <rama> origin/<principal>`. Pasa el issue al estado de "en progreso" y anota el frente en `bitacora/ahora.md`.
4. **Pasos con commit.** En cada paso: cambia, prueba como dice el repo, `git add <rutas>` (nunca `-A` ni `-am`, porque puede haber trabajo de otras sesiones) y commit con un mensaje que empiece por el id del issue y diga qué mostró la prueba. Si algo cambia el plan, actualiza el plan y el issue con la decisión vigente (regla de estado final de `/relevo`).
5. **Revisión limpia.** Un subagente nuevo corre `/revisar-pr`. Su encargo lleva tres datos: el id del issue, la rama y la principal (o el número del PR). No le cuentes cómo te fue ni qué salió en rondas anteriores: un revisor que conoce tu versión tiende a darte la razón. Sin subagentes (Codex), relee el diff tú mismo con las reglas de `/revisar-pr` y marca la revisión como "sin contexto limpio".
6. **Arreglar.** Bloqueantes, siempre. Dentro del alcance, los que valen su costo. Fuera del alcance, no se tocan: van al cuerpo del PR. Si un hallazgo no te convence, verifícalo y descártalo con una línea de razón. Commit de los arreglos y revisor nuevo.
   - Tope: 3 rondas. Señal de alarma: arreglas algo y la ronda siguiente encuentra otro fallo en el mismo sitio. Ahí otro parche no sirve, porque algo del enfoque o del issue está mal planteado. Cambia el enfoque o llévale la pregunta a la persona.
7. **Al día con la principal.** Justo antes del PR: `git fetch origin` y `git merge origin/<principal>`. Eso trae lo nuevo de la principal a tu rama; no sube nada. Corre las pruebas otra vez.
8. **Push y PR en borrador.** Es publicar: pasa por `/publicar` con el bloque completo y espera el sí para esta acción. `git push -u origin <rama>` sube tu rama (no la principal). Luego `gh pr create --draft --base <principal> --title "<id>: <qué hace>" --body-file <archivo>`, con el cuerpo de [cuerpo-pr.md](cuerpo-pr.md).
9. **Estado del issue.** Con toda la evidencia que pide `guias/verificacion.md`, pasa el issue a revisión (el nombre que use el repo) con un comentario corto: enlace al PR, qué hace, cómo se probó y qué queda fuera. Si falta algo, se queda en progreso con un comentario de qué falta. Los comentarios salen con el nombre de la persona: borrador primero.
10. **Deja rastro.** Una línea en el diario (`node scripts/diario.mjs "<id>: PR en borrador, <veredicto>"`) y el frente al día en `bitacora/ahora.md`.

## Hecho

- PR en borrador abierto contra la principal, con el cuerpo completo.
- Rama al día con la principal y pruebas en verde con salida de esta sesión.
- La última revisión leyó el último commit y no dejó bloqueantes.
- Issue en revisión con su comentario, o en progreso con lo que falta dicho.

## Verificación final

1. `git log --oneline origin/<principal>..HEAD` lista tus commits que la principal no tiene. Todos con el id del issue.
2. `gh pr view <n> --json isDraft,baseRefName,headRefName,url` confirma borrador y la base correcta.
3. `gh pr diff <n>` contra el plan: nada fuera del alcance.
4. Reporte a la persona: veredicto primero (listo para revisión o qué falta), qué se construyó, cómo se probó, hallazgos fuera de alcance y quién hace lo siguiente.

## Qué guarda y dónde

- En el repo del proyecto: la rama, sus commits y, con sí, el PR en borrador.
- En el kit: el frente en `bitacora/ahora.md` y una línea en `bitacora/diario/AAAA-MM-DD.md`.
- El cuerpo del PR y los comentarios salen con el nombre de la persona: no llevan la firma de Atajo.

## Qué requiere un sí

- El plan de un issue grande o sensible (paso 2).
- Push y PR (paso 8), por `/publicar`, aunque la persona haya pedido el PR: el sí se da al ver el bloque.
- Merge, subir a staging, deploy o cualquier cosa que publique: siempre, para esa acción, por `/publicar`.
- Comentarios en el tracker o en el chat del equipo con su nombre: borrador primero.

> Atajo · © 2026 David Bajonero · MIT
