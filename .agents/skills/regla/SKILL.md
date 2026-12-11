---
name: regla
description: Usa esta skill cuando la persona corrija algo y quiera que no se repita, por ejemplo "vuelve esto una regla", "que no vuelva a pasar", "acuérdate de esto siempre", "anota esa corrección", "eso ponlo en las reglas" o "¿dónde dejamos esta regla?". Convierte una corrección en una regla en el nivel correcto (un chequeo automático si se puede verificar solo, una skill propia, el repo de un proyecto, una nota fechada o las reglas propias de perfil/manual.md). Una regla por turno, con el texto exacto a la vista, y escribe solo con su sí. In English, "make this a rule", "don't let this happen again", "remember this from now on".
---

# Regla: de corrección a regla

Una corrección vale una vez; una regla bien puesta vale siempre. Pero cada regla de más es texto que se lee en cada sesión. Por eso: la regla va en el nivel más angosto que cubra todos los casos, y lo que un programa puede revisar no va como texto sino como chequeo.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, esta skill está instalada como plugin sin el kit: avisa y ofrece instalarlo (ver README).

Los archivos del kit (`CLAUDE.md`, sus skills, scripts y guías) no se editan: una actualización los pisaría. Las reglas de la persona van en sus archivos o en creaciones con prefijo `mi-`.

## Niveles

| Nivel | Va ahí cuando… | Dónde |
|---|---|---|
| Chequeo automático | Un programa puede detectar el error solo (un comando, un patrón de archivo, un formato) | `scripts/mi-<nombre>.mjs` con su prueba en `scripts/pruebas/mi-<nombre>.test.mjs`; si debe correr solo, como hook en `.claude/settings.local.json` (local, fuera de git) |
| Una skill | Solo aplica cuando corre esa skill | Si es propia (`mi-`), su `SKILL.md`. Si es del kit, una copia `.claude/skills/mi-<nombre>/` con el ajuste |
| Repo de un proyecto | Es del código o del flujo de un repo | El `CLAUDE.md` de ese repo. Si el repo es de un tercero, cambiarlo es un PR suyo: se propone, no se escribe |
| Nota fechada | Es un hecho o preferencia que depende de la situación o cambia con el tiempo | Una nota en `conocimiento/` (o el archivo de `perfil/` que toque, como `voz.md`), con fecha |
| Reglas propias | Aplica a todo trabajo, siempre | La sección "Reglas propias" de `perfil/manual.md` (`CLAUDE.md` la carga y Codex la lee al empezar) |

No es regla una decisión de un solo trabajo: va en su issue, en su código o en `decisiones/registro.md`.

`/leveling` también promueve correcciones repetidas (sección "Instintos promovidos" del manual). Esta skill es el camino directo, cuando la persona ya lo pide.

## Pasos

1. **Entender la corrección.** Qué pasó y qué debió pasar. Escríbela como regla en una frase: "Cuando X, haz Y, porque Z". Sin el porqué, la regla se aplica mal en el caso de borde.
2. **¿Se repite?** Si solo vale para este trabajo, no es regla: dilo, propón dónde anotarlo y termina.
3. **¿Se puede verificar sola?** Si sí, propón primero el chequeo (script con su prueba, o hook). El texto, si hace falta, queda en una línea que apunte al chequeo. Construir el chequeo es trabajo aparte: se agenda en la Cola o se hace con su sí, y conectar un hook es otro sí.
4. **Escoger el nivel** con la tabla. Ante la duda entre dos, el más angosto.
5. **Buscar una parecida.** Busca palabras clave en el archivo destino y en "Reglas propias" e "Instintos promovidos" de `perfil/manual.md`. Si ya hay una regla cercana, se afina esa; no se agrega otra. Si hay una que la contradice, muestra las dos y que la persona decida.
6. **Mostrar el cambio.** Un solo mensaje con:
   - nivel y archivo, y por qué ese nivel en una línea;
   - el texto exacto: si es nuevo, el texto; si afina, antes y después.
   - Si la persona trajo varias correcciones, esta es una; las demás quedan en lista para los turnos siguientes.
7. **Esperar el sí.** Sin sí, no se escribe nada. Si la persona cambia el texto, se muestra otra vez.
8. **Escribir.** Con Edit, solo lo aprobado.
   - Skill propia: después de editarla o crearla, `node scripts/sincronizar-skills.mjs` (deja la copia para Codex al día).
   - Chequeo: el script y su prueba, y `node --test "scripts/pruebas/mi-<nombre>.test.mjs"` en verde.
9. **Cerrar.** Una línea en el diario (`node scripts/diario.mjs "Regla nueva: <resumen>"`). Si la regla nace de una decisión de la persona, propón anotarla en `decisiones/registro.md`.

## Cómo escribir la regla

- Una o dos frases, en imperativo, con el porqué.
- Origen en un paréntesis corto: quién la pidió y cuándo (fecha real, con `node scripts/diario.mjs --hora`).
- Sin ejemplos largos ni historia: el historial va en el diario o en el commit.
- Que se entienda sin la conversación de hoy.

## Hecho

- Una regla escrita en un solo nivel (o un chequeo propuesto), con el sí de la persona para ese texto.
- Ninguna regla duplicada ni contradictoria en el destino.

## Verificación final

- Busca el texto nuevo en el archivo y confirma que quedó una sola vez.
- Skill propia: `node scripts/sincronizar-skills.mjs --verificar` sin diferencias.
- Chequeo: su prueba corre y pasa.

## Qué guarda y dónde

- La regla en el archivo del nivel elegido (casi siempre `perfil/manual.md`, una nota de `conocimiento/` o un archivo `mi-`).
- Una línea en `bitacora/diario/AAAA-MM-DD.md`.

## Qué requiere un sí

- El texto exacto de cada regla, antes de escribirla.
- Conectar un hook (cambia lo que corre solo en cada sesión).
- Proponer el cambio en el repo de un tercero: es un mensaje hacia afuera, por `/publicar`.

> Atajo · © 2026 David Bajonero · MIT
