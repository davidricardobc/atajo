---
name: retomar
description: Reconstruye en qué iba la persona cuando el inicio de sesión no lo mostró, o después de actualizar Atajo. "retomemos", "dónde quedamos".
---

# Retomar

Vuelve a donde iba sin depender de la memoria del modelo. Es la vía manual de lo que pasa solo al abrir, y el primer paso después de actualizar.

Lo que la persona ve son cuatro renglones, en sus palabras: qué sigue, lo que tiene fecha esta semana, lo que solo ella puede hacer y una pregunta. Lo demás es trabajo tuyo y no se cuenta.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, esta skill está instalada como plugin sin el kit: avisa y ofrece instalarlo (ver README).

## Pasos

1. **Crea los datos que falten.** Si hay Node: `node scripts/sesion-inicio.mjs` (crea lo que falte desde `plantillas/datos/`, escribe la marca de sesión e imprime el punto de retorno con la hora real; usa esa salida). Sin Node: por cada archivo de `plantillas/datos/`, si no existe en la misma ruta de la raíz, cópialo; nunca pises uno existente. Luego consulta la hora real con `date` (Mac, Linux) o `Get-Date -Format "yyyy-MM-dd HH:mm"` (PowerShell) antes de escribir cualquier hora. Si hay Node y aun así el inicio no mostró nada, mira `claude --version`: los hooks piden 2.1.139 o más nuevo (`claude update`). Dilo, porque la guardia tampoco está corriendo.
2. **Usa el punto de retorno y la Cola de esa salida**; no abras los archivos otra vez. Sin Node, lee `mis-cosas/bitacora/ahora.md` completo y la sección Cola de `mis-cosas/bitacora/pendientes.md`. Si le falta alguno de los cuatro bloques (Frentes abiertos, Espera decisión, Última actualización, Si se corta aquí), complétalo antes de seguir.
3. **Lee el diario** de hoy y de ayer en `mis-cosas/bitacora/diario/`. No abras más archivos todavía.
4. **Revisa "Espera decisión".** Pregunta por la más vieja, en una línea, si ya se decidió; las demás, otro día. Si sí, agrega la entrada en `mis-cosas/decisiones/registro.md` y quítalo con `node scripts/anotar.mjs '<qué se decidió>' --decidido '<palabras del punto>'`. Si no, lo dejas.
5. **Detecta choques.** Si el diario de hoy tiene una sección de otra sesión sobre el mismo frente en la última hora, adviértelo y pregunta si sigues ahí o tomas otro frente.
6. **Propón el siguiente paso**: la línea 1 de la Cola, en una frase concreta que diga por dónde empezar. `ahora.md` ("Si se corta aquí") debe apuntar a esa misma línea; si no coincide, corrige `ahora.md`, no la Cola. Espera la respuesta. Si la persona pregunta "¿en qué me enfoco?", responde con la Cola ordenada por prioridad y fecha y con lo que solo ella puede hacer, sin discurso. Si Atajo se acaba de actualizar, di en una línea qué trae de nuevo para ella (`CHANGELOG.md`, el "En corto" de arriba) y que sus cosas siguen completas, después de mirarlo.
7. **Actualiza solo si algo cambió**, con `node scripts/anotar.mjs`. Sin Node, a mano: `ahora.md` por frente (nunca completo) y la línea del diario con la hora que consultaste en el paso 1.

## Qué guarda y dónde

- Los datos que faltaban, copiados desde `plantillas/datos/`.
- La actualización de `mis-cosas/bitacora/ahora.md`, una línea en `mis-cosas/bitacora/diario/AAAA-MM-DD.md` y, si hubo decisión, una entrada en `mis-cosas/decisiones/registro.md`.

## Qué requiere un sí

- Nada. Esta skill solo lee y ordena. Si el siguiente paso propuesto es publicar, pagar, borrar o escribir a un tercero, lo dice y pasa por `/publicar`.

> Atajo · © 2026 David Bajonero · MIT
