---
name: revisar-pr
description: Usa esta skill cuando la persona pida revisar un PR, un diff o el código de una rama, propio o de otra persona, por ejemplo "revísame este PR", "revisa el PR 42", "revisa el diff de la rama…", "¿esto está listo para merge?" o "revisa el código que hizo el agente". También cuando lleguen comentarios de revisión a un PR suyo ("me dejaron comentarios en el PR", "responde la revisión de…"). Da el veredicto primero y cada hallazgo clasificado (bloquea, dentro del alcance, fuera del alcance) y probado con un fallo concreto, mirando dos ejes, las reglas del repo y lo que pide el issue. No cambia archivos. In English, "review PR 42", "is this ready to merge", "review this diff".
---

# Revisar un PR o un diff

Una sola pregunta: ¿este cambio está listo para integrarse? La revisión no cambia archivos. Si hay que arreglar, eso lo hace `/implementar` o quien sea dueño del PR.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, esta skill está instalada como plugin sin el kit: avisa y ofrece instalarlo (ver README).

Esta skill es solo para cambios de código. Si piden revisar el sistema, es `/auditoria`; si piden revisar datos o accesos, es `/seguridad`.

Antes de empezar: qué cuenta como evidencia está en `guias/verificacion.md`, y el modelo de cada subagente en los niveles de dificultad de `guias/orquestacion.md`. Para GitHub se usa `gh` (la herramienta de GitHub para la terminal).

## Pasos

1. **Juntar las tres fuentes, y solo esas.**
   - El diff: `gh pr diff <n>` si hay PR. Sin PR: `git fetch origin` (trae lo último sin tocar tus archivos) y `git diff origin/<principal>...<rama>` (lo que cambió la rama desde que salió de la principal).
   - El issue que pide el cambio, en el tracker que diga el `CLAUDE.md` del repo (o su README). Es la especificación.
   - Las reglas del repo: cada `CLAUDE.md` o `AGENTS.md` en la ruta de un archivo cambiado, y la configuración de lint y pruebas.
   - Deja por fuera la explicación de quien hizo el cambio y las revisiones viejas: si las lees, terminas revisando la historia y no el código.
2. **Medir el peso.** La profundidad sigue al riesgo. Un texto de un botón pide una mirada; un cálculo de cobro, lectura línea por línea. Cada hallazgo menor obliga a otra vuelta de arreglo, así que pregúntate de cada uno: ¿alguien con oficio lo mandaría a cambiar? Si no, fuera.
3. **Dos ejes.**
   - **Reglas**: lo que exige el repo (estilo, estructura, pruebas, seguridad, nombres) y errores de lógica.
   - **Especificación**: ¿hace lo que pide el issue, completo? ¿Trae algo que el issue no pidió?
   - Si el diff es grande (más de unas 300 líneas o varios módulos), lanza un subagente de contexto limpio por eje, en paralelo, cada uno con las tres fuentes y nada más. Si es pequeño, o no hay subagentes (Codex), hazlos tú, uno tras otro.
4. **Aterrizar cada hallazgo.** Un hallazgo sin caso es una opinión. Escribe el caso que falla: qué dato entra, en qué situación y qué sale mal. Si cabe en una prueba o un comando, córrelo. Quedan fuera:
   - los que no logras aterrizar a un caso;
   - los que piden circunstancias rarísimas;
   - los que fallan bien: el sistema se niega o avisa, y no se pierde nada.
5. **Ponerle etiqueta.** La etiqueta dice qué tan cerca está del issue. Cuándo se arregla lo decide quien lleva el PR.
   - **Bloquea**: con esto adentro, la principal queda peor. Hay un error, el issue queda sin cumplir o se viola una regla del repo.
   - **Dentro del alcance**: nace del mismo problema que el issue, o vive en las líneas que este PR tocó. Vale arreglarlo aquí.
   - **Fuera del alcance**: es real, pero viene de otro lado (por ejemplo, ya estaba en la principal antes de este PR). Se anota para otro issue y no frena el PR.
6. **Correr lo barato.** Si el repo está local, corre las pruebas y el chequeo de tipos de la zona tocada. Anota el comando y la salida. Lo que no corriste, dilo.
7. **Reportar** con el formato de abajo y dejar una línea en el diario (`node scripts/diario.mjs "Revisión de <PR o rama>: <veredicto>"`).

## Formato del reporte

```
Veredicto: listo | no listo. <una frase de por qué>

Bloquea
- <archivo:línea> <fallo: entrada, estado, resultado malo>

Dentro del alcance
- <archivo:línea> <una línea>

Fuera del alcance
- <una línea>

Corrí: <comando> -> <resultado>. No corrí: <qué y por qué>.
```

El reporte cuenta problemas; lo que funcionó no ocupa espacio. Sección sin hallazgos: "nada".

## Comentarios en el PR

- Publicar la revisión en el PR sale con el nombre de la persona: muestra el texto como borrador y pasa por `/publicar`.
- Un comentario por hallazgo, en la línea que toca, con el fallo concreto. Sin adornos y sin la firma de Atajo.

## Recibir una revisión de otra persona

1. Junta todo: `gh pr view <n> --comments` (comentarios generales) y `gh api repos/<dueño>/<repo>/pulls/<n>/comments` (comentarios en líneas).
2. Sigue las reglas de "Recibir una revisión" de `guias/verificacion.md`: leer todo, verificar cada uno, aclarar lo dudoso antes de tocar nada.
3. Arma una tabla para la persona: comentario, ¿es cierto? (con la prueba), qué propones (arreglar, discutir, otro issue).
4. Los arreglos van con `/implementar` desde el paso 6. Las respuestas en el PR, como borrador y por `/publicar`.

## Hecho

- Veredicto en la primera línea.
- Cada hallazgo con archivo, línea y fallo concreto, en su clase.
- Comando y salida de lo que se corrió; lo no corrido, nombrado.
- Ningún archivo del repo cambió (`git status` igual que al empezar).

## Verificación final

- Relee cada bloqueante: si quitas la palabra "podría" y no queda un fallo concreto, no es bloqueante.
- Confirma que revisaste el último commit: `gh pr view <n> --json headRefOid` contra el que leíste.

## Qué guarda y dónde

- Nada en el repo revisado. El reporte va en la conversación.
- Una línea en `bitacora/diario/AAAA-MM-DD.md`.

## Qué requiere un sí

- Publicar la revisión o las respuestas en el PR: borrador y sí, por `/publicar`.
- Nada más: revisar solo lee y corre pruebas locales.

> Atajo · © 2026 David Bajonero · MIT
