---
etiquetas: [guia, verificacion, codigo]
actualizado: 2026-12-11
---
# Verificación: qué respalda cada "ya está"

Guía del kit. La usan `/implementar`, `/revisar-pr` y `/ausente`, y vale para cualquier avance que reportes.

Una frase de avance vale lo que vale la prueba que la acompaña. La prueba es de esta sesión y de después del último cambio. Lo que corrió ayer, o antes del último commit, no cuenta.

| Si vas a decir… | Muestra antes… |
|---|---|
| "Pasan las pruebas" | El comando exacto y su salida de hoy: cuántas corrieron, cuántas fallaron. Si corriste solo una parte, di cuál. |
| "Quedó arreglado" | El caso que fallaba, corrido otra vez y ahora bien. Mejor si hay una prueba que falla sin el arreglo y pasa con él. |
| "Compila" o "no hay errores de tipos" | La salida del build o del chequeo de tipos, no la ausencia de avisos en el editor. |
| "El agente terminó" | El diff real (`git diff` o `gh pr diff <n>`) y las pruebas corridas por ti. El reporte del agente es un resumen, no una prueba. |
| "Está en staging" | La URL de staging abierta, la versión o el commit que sirve, y la acción del issue hecha ahí (captura o video). |
| "Está listo para revisión" | Rama al día con la principal, pruebas en verde, revisión con contexto limpio y cuerpo del PR con evidencia. |
| "No rompe nada" | Las pruebas de la zona tocada y de lo que depende de ella. Si no hay pruebas, dilo: "sin prueba automática; revisé a mano X". |

Reglas cortas:

- Si no hay evidencia, la frase cambia: "lo cambié, falta probar X". Eso también es avance.
- Lo que no se pudo probar se nombra, con la razón. Nunca se omite.
- Estado de un issue: se mueve a revisión solo con todo lo de la tabla que aplique. Si falta algo, se queda donde está con un comentario corto de qué falta.

## Recibir una revisión

1. Lee todos los comentarios antes de tocar código. Pueden depender entre sí.
2. Verifica cada uno contra el código: ¿el fallo que describe pasa de verdad? Repítelo si se puede.
3. Si un comentario no se entiende o es ambiguo, pregunta primero. No adivines qué quiso decir.
4. Si el comentario está mal, responde con la razón técnica y la prueba. Con respeto y sin rodeos.
5. Si está bien, arréglalo y responde qué cambió y en qué commit. Sin "excelente punto" ni agradecimientos de relleno: el arreglo es la respuesta.
6. Lo que pide algo fuera del alcance del issue se anota aparte (otro issue), no se mete en este PR.
7. Las respuestas salen con el nombre de la persona: se muestran como borrador primero y pasan por `/publicar`.

Notas relacionadas: [[orquestacion]].

> Atajo · © 2026 David Bajonero · MIT
