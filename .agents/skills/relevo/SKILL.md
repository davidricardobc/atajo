---
name: relevo
description: Usa esta skill cuando el trabajo tenga que pasar a otra sesión, a otro agente o a otro computador, por ejemplo "pásale esto a otra sesión", "déjalo listo para seguir mañana", "prepara el relevo", "se va a acabar el contexto, deja el traspaso", "arma el encargo para que otro agente siga" o "deja el documento limpio". Guarda primero cada cosa en su lugar, deja issues y documentos solo con la decisión vigente (el historial va al commit o al diario) y escribe un traspaso corto que enlaza lo que ya está escrito en issues, commits y la bitácora en vez de repetirlo. In English, "hand this off", "write a handoff for the next session", "clean this doc to its final state".
---

# Relevo: pasar el trabajo sin perder nada

Quien recibe no vio esta conversación. Pero sí puede leer los issues, los commits, el PR, `bitacora/ahora.md` y la Cola. El relevo dice solo lo que no está escrito en ninguna de esas partes, y enlaza el resto.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, esta skill está instalada como plugin sin el kit: avisa y ofrece instalarlo (ver README).

## Pasos

1. **Guardar primero en su lugar.** Antes de escribir el traspaso:
   - commits locales de lo que esté sin guardar en el proyecto, con `git add <rutas>` y un mensaje que diga qué cambió y cómo se probó (si el nivel de autonomía lo permite; si no, pregunta);
   - el frente al día en `bitacora/ahora.md` y los pendientes en la Cola de `bitacora/pendientes.md`;
   - decisiones en `decisiones/registro.md`;
   - si hay issue, un comentario corto con el avance (borrador primero: sale con el nombre de la persona).
   Lo que quede en su lugar no se repite en el relevo.
2. **Dejar el estado final.** Cada documento, descripción de issue o de PR que tocaste queda con la decisión vigente y nada más (regla abajo).
3. **Escribir el traspaso** con la plantilla. Entre 10 y 25 líneas.
4. **Ponerlo donde lo van a buscar.**
   - Otro agente: el traspaso es parte del encargo; arma el resto con `plantillas/encargo-subagente.md` (o con `/equipo` si son varios).
   - Otra sesión de este kit: en `proyectos/<nombre-corto>/relevo.md`, reemplazando el anterior, y una línea en "Si se corta aquí" de `bitacora/ahora.md` que apunte a ese archivo. La sesión que recibe arranca con `/retomar` y lo lee.
   - Otro computador: los datos de la persona no viajan con git. El traspaso va en el issue (borrador primero) o en el chat para que la persona lo copie.
5. **Probarlo en frío.** Léelo como si no supieras nada: ¿con esto y sus enlaces podrías dar el siguiente paso? Si falta algo, agrégalo. Si una línea repite lo que dice un enlace, bórrala.
6. **Deja rastro.** Una línea en el diario: `node scripts/diario.mjs "Relevo de <frente>: <dónde quedó>"`.

## Plantilla

```
Objetivo: <una frase> (<enlace al issue o a la línea de la Cola>)
Dónde: <repo y carpeta>, rama <rama>, último commit <hash corto>, PR <enlace o "sin PR">
Estado: <qué funciona, con su evidencia> / <qué falta>
No está escrito en otro lado:
- <algo que se descubrió: una trampa, un dato del entorno>
- <un intento descartado y por qué, para que no se repita>
Siguiente paso: <uno concreto: archivo, comando o pregunta>
Pide el sí de la persona: <acciones pendientes de aprobación, si hay>
Leer primero: <máximo 5 rutas o enlaces>
```

## Regla de estado final

Un documento, un issue o una descripción de PR se leen para saber qué se hace hoy, no cómo se llegó ahí.

- Al cambiar una decisión, se reescribe el texto para que diga solo la vigente. Nada de "ACTUALIZACIÓN", tachados ni versiones apiladas.
- El porqué del cambio va al mensaje del commit o al diario. En el tracker, si no hay commit, a un comentario del issue: la descripción queda limpia y los comentarios guardan la historia.
- Lo que ya no aplica se borra del texto. Si vale guardarlo, se mueve a `archivo/`.
- Excepción: los archivos que son registro por diseño (`decisiones/registro.md`, `bitacora/aprobaciones.md`, el diario, actas) solo crecen; ahí no se reescribe nada.

## Hecho

- Nada sin guardar: `git status` limpio en lo que tocó la sesión, o lo pendiente nombrado en el traspaso.
- Documentos e issues tocados, en estado final.
- Un traspaso de máximo 25 líneas, en el lugar donde lo van a buscar.

## Verificación final

- Cada ruta del traspaso existe y el hash es real: `git log -1 --oneline <hash>`.
- Ningún secreto, clave ni dato de clientes en el texto.
- Ninguna línea copia lo que ya dicen el issue, el commit o la bitácora.

## Qué guarda y dónde

- `proyectos/<nombre-corto>/relevo.md` (o el encargo del agente, o el issue).
- El frente en `bitacora/ahora.md` y una línea en `bitacora/diario/AAAA-MM-DD.md`.

## Qué requiere un sí

- Comentarios en issues o en el chat de un equipo: salen con el nombre de la persona, borrador primero y por `/publicar`.
- Push de la rama para que otro computador la vea: es publicar, por `/publicar`.

> Atajo · © 2026 David Bajonero · MIT
