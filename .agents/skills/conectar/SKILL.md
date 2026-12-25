---
name: conectar
description: Registra un proyecto, una carpeta, una nota o una herramienta en su lugar y repara enlaces rotos. "conecta esto", "agrega este proyecto", "enlaza esta nota".
---

# Conectar

Que el sistema encuentre algo nuevo por la ruta correcta y con la mínima edición. Si ya estaba bien enlazado, no tocas nada y lo dices.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, esta skill está instalada como plugin sin el kit: avisa y ofrece instalarlo (ver README).

## Pasos

1. **Identifica qué es**: proyecto (código o sistema fuera del kit), carpeta o archivo de notas, herramienta o servicio, fuente (URL, documento), o una nota nueva de `mis-cosas/conocimiento/`. Si no está claro para qué sirve, haz una sola pregunta con tu hipótesis.
2. **Verifica que exista.** Rutas locales: comprueba que la carpeta o archivo está ahí. URL: no abras nada que requiera credenciales; márcala "sin verificar acceso". Herramienta MCP: intenta una lectura de prueba inocua y anota el resultado.
3. **Pásalo por el filtro**: ¿a cuál de las tres prioridades de `mis-cosas/perfil/prioridades.md` le sirve? Si a ninguna, propón dejarlo en el Parqueadero de `mis-cosas/bitacora/pendientes.md` en vez de conectarlo.
4. **Escribe en el lugar correcto**, una fila o una nota, nada más:
   - Proyecto: fila en `mis-cosas/proyectos/indice.md` con cuándo usarlo, ruta, por dónde empezar, reglas propias y fecha.
   - Herramienta, servicio o carpeta de archivos: fila en `mis-cosas/conexiones.md` con qué puede leer, qué puede escribir, probado o no y fecha.
   - Nota o fuente: archivo en `mis-cosas/conocimiento/<tema>.md` con frontmatter `etiquetas:` y `actualizado:`, al menos un `[[enlace]]` a una nota existente, y propones el enlace de vuelta.
   - Su correo, su calendario, su Drive o su Slack: se conectan en claude.ai, en Configuración → Conectores, con la misma cuenta que usa aquí, y la próxima conversación ya los trae. El clic es de ella. Mientras tanto sirve su Chrome, si tiene la extensión de Claude, o el archivo que guarde en `bandeja/`. Ya conectados, leer y dejar un borrador no le pregunta; mandar, invitar, compartir o borrar, sí.
   - El canal de su equipo donde puedes preguntar dudas sin pedirle permiso cada vez: `node scripts/firma.mjs equipo 'Slack:#dev:C0123'`, muéstrale lo que sale y ella lo firma. Nunca un cliente ni una persona sola.
5. **Repara enlaces rotos** si te lo piden o si el índice los muestra: por cada `[[x]]` roto, propón el archivo correcto o crear la nota; no cambies el texto sin confirmar.
6. **Regenera el índice**: `node scripts/indice.mjs` si hay Node. Sin Node, reconstruye `mis-cosas/conocimiento/indice.md` a mano (una línea por nota: ruta, título, primera frase, etiquetas, enlaces) y repite esto una vez por semana en `/leveling`.
7. **Cierra**: `node scripts/anotar.mjs 'Conectado: <qué>'`, con `--frente` y `--siguiente` si abriste un frente nuevo.

## Qué guarda y dónde

- Una fila en `mis-cosas/proyectos/indice.md` o `mis-cosas/conexiones.md`, o una nota en `mis-cosas/conocimiento/`.
- `mis-cosas/conocimiento/indice.md` regenerado. Una línea en `mis-cosas/bitacora/diario/AAAA-MM-DD.md`.

## Qué requiere un sí

- Nada para enlazar. Si conectar implica instalar algo, pagar o dar acceso a datos de terceros, lo dices y esperas el sí (queda en `mis-cosas/bitacora/aprobaciones.md`).

> Atajo · © 2026 David Bajonero · MIT
