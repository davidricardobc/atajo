---
name: ausente
description: Sigue trabajando mientras la persona no está y le resume al volver. "me voy, sigue tú", "trabaja mientras duermo", "ya volví, ¿qué hiciste?", "I'm stepping away".
---

# Ausente: trabajar mientras la persona no está

Las reglas de fondo están en la sección "Autonomía" de `CLAUDE.md` y en el nivel elegido en `mis-cosas/perfil/manual.md`. Esta skill agrega el cómo: preparar la salida, trabajar a solas sin frenarse y entregar al volver.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, esta skill está instalada como plugin sin el kit: avisa y ofrece instalarlo (ver README).

Según el nivel de autonomía (matriz de `guias/orquestacion.md`):

- **Prudente**: las dudas de criterio no se deciden a solas. Se anotan y esa tarea espera el regreso; sigues con otra.
- **Equilibrado y autónomo**: decides con seguridad alta, lo anotas y sigues (abajo).

## 1. Antes de que se vaya (unos 5 minutos)

1. **Lista de trabajo.** Saca de la Cola de `mis-cosas/bitacora/pendientes.md`, o de lo que diga la persona, las tareas que vas a hacer a solas. Para cada una: qué es "hecho" y qué accesos usa.
2. **Probar accesos.** Cada acceso que las tareas van a tocar, con la prueba más barata que confirme que sirve:
   - Repositorio remoto: `gh auth status` (sesión de la herramienta de GitHub) y `git fetch --dry-run` en el repo (mira si hay cambios nuevos sin traerlos).
   - Tracker o chat conectado (ver `mis-cosas/conexiones.md`): una lectura pequeña (un issue, un canal).
   - Herramientas: `node --version`, `python --version` o lo que use la tarea.
   - Un sitio o staging: abrir la URL y ver que responde.
   Lo que falle va a las preguntas. No lo descubras a solas a la hora.
3. **Preguntas en un solo mensaje.** Numeradas, cada una con tu opción recomendada, para que pueda contestar "sí a todo" o "sí, menos la 3". Incluye:
   - los accesos que fallaron;
   - las decisiones de criterio que ya ves venir;
   - los permisos que vas a necesitar y que su nivel de autonomía no da (por ejemplo, commits locales en nivel prudente), nombrando la acción exacta;
   - lo que va a quedar esperando su sí al volver (publicar, pagar, borrar, escribir a terceros), para que no lo sorprenda.
4. **Cerrar.** Con sus respuestas, una sola línea: "Ya puedes irte. Al volver te dejo el resumen." Desde ahí no se pregunta nada más. Anótalo: `node scripts/anotar.mjs 'Trabajando a solas en: <frentes>'`.

## 2. A solas

- **Dudas de criterio.** Entre las opciones en las que tienes seguridad alta, escoge la que menos cambia y más fácil se deshace. Anótala en `mis-cosas/decisiones/registro.md` en el formato del archivo: en "Por qué" va también qué cuesta si está mal, y en "Quién decidió", "el agente, porque la persona no estaba". Y sigue.
- **Decisiones de una sola vía** (no se deshacen fácil): no se toman a solas. Déjalas como pregunta para el regreso y pasa a otra tarea.
- **Lo que siempre pide sí** (la tabla de `CLAUDE.md`): no se hace a solas, aunque la persona lo haya anticipado. `/publicar` pide ver el resultado final antes del sí. Déjalo listo (bloque de `/publicar`, borrador, comando exacto), anótalo (`node scripts/anotar.mjs 'Quedó listo: <qué>' --espera '¿<la decisión>?'`) y sigue con la siguiente tarea. Un permiso de la fase 1 vale solo para la acción que nombró.
- **Fallas.** Máximo 2 vueltas por falla en una tarea; a la segunda, se anota y se pasa a la siguiente. Si la misma falla frena 3 tareas seguidas, la falla es del entorno (acceso, red, cupo), no de las tareas: para, anótala y espera a la persona.
- **Guardar al momento.** Cada hito, apenas pase: `node scripts/anotar.mjs 'qué pasó' --frente '<frente>' --siguiente '<paso>'` (con `--cierra N` si salió de la Cola). Commits locales con rutas (`git add <rutas>`), si el nivel lo permite. Si se corta la sesión, nada se pierde.
- **Gasto.** Topes y modelos según `guias/orquestacion.md`. Si una tarea se come el cupo y avanza poco, párala y llévala al resumen.

## 3. Al volver

Cuando la persona escriba, antes de cualquier otra cosa, el resumen. Máximo unas 20 líneas, lo que pide acción primero:

```
Te necesita
- <sí pendiente: acción exacta, con el borrador o comando listo>
- <pregunta de una sola vía>

Funciona
- <tarea>: <evidencia: prueba, enlace, commit>

Decidí
- <decisión en una línea> (mis-cosas/decisiones/registro.md)

Sin probar
- <qué y por qué>

Gasto: <tokens aproximados y modelos>.
```

"Funciona" solo con evidencia de esta sesión (`guias/verificacion.md`). Lo que no tenga prueba va a "Sin probar", no a "Funciona".

## Hecho

- Fase 1: accesos probados, un solo mensaje de preguntas contestado y la frase de cierre dicha.
- Fase 2: cada decisión a solas está en `mis-cosas/decisiones/registro.md`; cada hito, en `mis-cosas/bitacora/ahora.md` y en el diario.
- Fase 3: resumen entregado con las cuatro secciones, aunque alguna diga "nada".

## Verificación final

- Cuenta las entradas nuevas de `mis-cosas/decisiones/registro.md` contra las decisiones del resumen: deben coincidir.
- Revisa que ninguna acción de la tabla "siempre pide sí" de `CLAUDE.md` se haya hecho sin su fila en `mis-cosas/bitacora/aprobaciones.md`.

## Qué guarda y dónde

- `mis-cosas/decisiones/registro.md`: una entrada por decisión tomada a solas.
- `mis-cosas/bitacora/ahora.md`: los frentes, lo que espera decisión y el punto de retorno.
- `mis-cosas/bitacora/diario/AAAA-MM-DD.md`: una línea por hito, con la hora real.

## Qué requiere un sí

- Publicar, pagar, borrar, escribir a terceros y leer secretos: nunca a solas. Quedan listos para el regreso.
- Lo que el nivel de autonomía no da (por ejemplo, editar código en prudente): solo con el permiso de la fase 1 que nombra esa acción.

> Atajo · © 2026 David Bajonero · MIT
