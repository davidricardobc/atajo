---
name: revision
description: Usa esta skill cuando la persona quiera revisar mucho trabajo antes de que salga, sobre todo lo que dejó una ronda de agentes, por ejemplo "quiero revisar", "ármame la revisión", "déjamelo para revisar", "revisemos lo que hicieron los agentes", "ábremelo para calificarlo" o "muéstrame todo para aprobar". También se ofrece sola al cerrar una ronda que dejó más de unas 10 piezas (textos, mensajes, anuncios, imágenes, páginas). Arma un lote en revisiones/lotes/ con una pieza por decisión, las preguntas primero y lo corregido con antes y después, lo abre en una página local donde cada pieza se marca con una tecla (Aprobado, Ajustar, Rehacer) y después aplica esas marcas desde revision.md. No publica nada. In English, "let me review this", "set up a review page", "open it so I can approve it".
---

# Revisión: aprobar mucho en poco tiempo

Revisar no es pegar veinte archivos en el chat. Es abrirle a la persona una página donde ve una pieza a la vez y la marca con una tecla. Cada marca queda guardada en la carpeta del lote, y tú la aplicas cuando ella termina.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, esta skill está instalada como plugin sin el kit: avisa y ofrece instalarlo (ver README).

Herramienta: `node scripts/revisor.mjs` (solo Node, sin instalar nada). El formato del lote está en `plantillas/revisor/CONTRATO.md` y hay un ejemplo armado en `plantillas/revisor/ejemplo/`. Para ver cómo se siente: `node scripts/revisor.mjs ejemplo`.

## Cuándo sí y cuándo no

- La persona pide revisar, calificar o aprobar algo.
- Una ronda de agentes dejó más de unas 10 piezas: ofrécelo al cerrar el resumen de la ronda, sin esperar a que lo pida.
- De 1 a 5 piezas no hay lote: muéstralas en el chat o ábrelas con `node scripts/abrir.mjs <ruta>`.
- Código, un PR o un diff: eso es `/revisar-pr`. El sistema completo: `/auditoria`.

## Pasos

1. **Inventario.** Lista lo que se produjo: carpetas, entregas de los agentes, sus veredictos de revisión. Si una pieza quedó a medias o no se guardó, dilo y arma el lote con lo que sí existe.
2. **Una pieza por decisión.** Todo lo que se aprueba por separado es una pieza: un mensaje, un anuncio, una publicación, una imagen, una fila de una tabla larga. Un archivo con varias piezas adentro se parte por encabezados.
3. **Orden por urgencia.** Grupos numerados:
   1. **Preguntas para ti.** Toda decisión que frena lo demás, con opciones claras y el contexto mínimo. Los `[por confirmar]` de los agentes salen de aquí.
   2. **Lo que ya se corrigió.** Lo que cambió tras una revisión, con `antes` y `despues`, para que solo lo confirme.
   3. **Lo demás, por fecha de uso.** Lo de esta semana primero; lo del mes que viene al final.
   La página igual sube al principio las piezas con pregunta.
4. **Contexto corto y alertas.** En `contexto`, solo lo que hace falta para decidir: de dónde sale un dato, qué regla toca, si una fecha ya pasó. En `alertas`, las frases de riesgo para que salgan resaltadas: precios, plazos y promesas de entrega, experiencias que la persona no ha confirmado como suyas, marcas ajenas, cifras sin fuente.
5. **Armar.** El lote vive en `revisiones/lotes/<nombre>/` (fuera de git). Tres caminos, combinables:
   - `node scripts/revisor.mjs partir <archivo.md> --lote <nombre> --grupo "3 · Mensajes"`: una pieza por `##` (con `--nivel 3`, también por `###`).
   - `node scripts/revisor.mjs agregar <archivo-o-carpeta> --lote <nombre> --grupo "4 · Imágenes"`: una pieza por archivo; copia imágenes, audio, video, PDF y páginas dentro del lote.
   - Escribir o completar `lote.json` a mano con el contrato (preguntas, alertas, antes y después se ponen así).
   Al final, `node scripts/revisor.mjs validar <nombre>`: cero avisos antes de abrir.
6. **Abrir y comprobar.** `node scripts/revisor.mjs abrir <nombre>` levanta la página en `http://127.0.0.1:8770/` y abre el navegador. Déjalo corriendo en segundo plano; si la persona no está, agrega `--sin-abrir` y le pasas el enlace. Si puedes, comprueba que carga con una captura sin ventana (por ejemplo `msedge --headless=new --screenshot=<ruta> <url>`) guardada fuera del repositorio.
7. **Entregar.** En pocas líneas: el enlace, cuántas piezas hay por grupo, por dónde empezar (las preguntas) y las teclas: `1` aprobar, `2` ajustar, `3` rehacer, flechas para moverse, `n` nota, `g` nota general. Todo se guarda solo. Mientras revisa, no cambies nada del lote.
8. **Aplicar.** Cuando diga que terminó (o pegue el resumen que copia la página), lee `revision.md` del lote:
   - **Rehacer:** se rehace siguiendo la nota. **Ajustar:** se cambia solo lo que dice la nota. **Aprobado:** no se toca.
   - **Respuestas a preguntas:** son decisiones. Van a `decisiones/registro.md` y a donde se usan (la pieza, la Cola en `bitacora/pendientes.md`).
   - **Nota general:** vale para todo el lote. Si es algo que debe valer siempre, propón volverla regla con `/regla`.
   - Si los cambios fueron grandes, arma una segunda vuelta solo con lo que cambió (`<nombre>-v2`), con `antes` y `despues`.
9. **Guardar lo que se aprendió.** Lo aprobado que es conocimiento del negocio (precios, políticas, plantillas, respuestas tipo) va a `conocimiento/`. Lo no aprobado nunca. Una línea en el diario: `node scripts/diario.mjs "Revisión de <lote>: N aprobadas, N a ajustar, N a rehacer"`.

## Reglas

- La página es local: escucha solo en 127.0.0.1 y no envía nada a internet. Sacar algo de lo aprobado (publicar, enviar, subir) pasa por `/publicar`.
- Lo que se muestra vive dentro de la carpeta del lote. El revisor no abre nada fuera de ella; por eso `agregar` copia los archivos.
- Nada de secretos en un lote. Datos reales de clientes, solo si el lote es de ese cliente y no sale del computador.
- Al encargar trabajo a agentes, pide que guarden **todo** lo que producen (también lo que salió bien), en archivos que se puedan partir por pieza. Si un agente guarda solo lo que falla, al final no hay qué revisar: un primer lote grande quedó cojo justo por eso.
- Un lote no reemplaza la revisión de calidad de los agentes: primero el `revisor` de `/equipo`, después la persona.

## Qué guarda y dónde

- `revisiones/lotes/<nombre>/lote.json`: lo que se revisa (lo armas tú).
- `revisiones/lotes/<nombre>/revision.json` y `revision.md`: las marcas de la persona (las escribe la página a cada marca).
- Las decisiones en `decisiones/registro.md` y una línea en `bitacora/diario/AAAA-MM-DD.md`.

## Qué requiere un sí

- Armar y abrir un lote, no: es local y no cambia nada afuera.
- Publicar o enviar lo aprobado: siempre, por `/publicar`.
- Volver regla la nota general: con `/regla`, que muestra el texto y espera su sí.

> Atajo · © 2026 David Bajonero · MIT
