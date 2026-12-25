---
name: leveling
description: Una vez por semana le quita algo que hace a mano, o le adelanta una meta en grande, y lo deja andando. "subamos de nivel", "qué automatizo ahora", "¿qué más puedo lograr?", "sorpréndeme".
---

# Subir de nivel

Una vez por semana, una sola cosa que la semana pasada no existía y hoy funciona: algo que ella deja de hacer a mano, o una meta que avanza más de lo que esperaba. Es una oportunidad, no una tarea. Si dice que no, está bien.

**Está bien hecho cuando** la usó hoy con algo suyo de verdad, sabe qué le toca, y quedó escrito cómo se va a saber si sirvió.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, esta skill está instalada como plugin sin el kit: avisa y ofrece instalarlo (ver README). Si `mis-cosas/perfil/marco.md` dice otra forma de decidir, manda esa.

## 1. Oír

- Lo de la semana: el diario y las charlas (`mis-cosas/bitacora/`), la Cola, y lo que lleva días esperando. `node scripts/memoria.mjs senales --desde <hace 7 días>` junta lo que hubo que corregir más de una vez.
- Sus metas (`mis-cosas/perfil/prioridades.md`): cuál está quieta y por qué.
- La de la vez pasada (`mis-cosas/revisiones/leveling.md`): ¿sirvió? Si no se sostuvo, dilo y decidan qué hacer con ella.

Busca dos cosas: lo que repite a mano, y lo que no pide porque cree que no se puede. La segunda suele ser la grande: cobrarles a todos en una tarde, saber qué producto deja plata, llegar a la reunión con la propuesta lista, tener su página, que algo se haga solo cada lunes.

## 2. Ofrecer, con el primer pedazo hecho

Escoge una, la que más le sirva a una de sus metas, con un dato suyo que la sostenga. Haz el primer pedazo antes de preguntarle, en borrador y con sus archivos: decide viendo, no imaginando. Después, corto: qué es y para cuál meta, el dato, qué ya está hecho, qué falta. Una sola pregunta: si siguen.

- Si llegó con un encargo o está apagando un incendio, primero eso.
- Si dice que no, anótalo en la tabla y no se la vuelvas a traer. Si quiere otra, muéstrale la segunda.
- Una por semana. Las demás ideas buenas, a la Cola o al Parqueadero.

## 3. Operar

Complétala y pruébala con algo de esta semana, no con un ejemplo. Pregunta solo lo que cambie el resultado, de a una y con tu propuesta. Puede quedar:

- algo terminado: un documento, una lista, los mensajes por mandar;
- algo que se hace solo (`/cada`);
- una regla (`/regla`), o una skill, un programa o una plantilla suya, en archivos nuevos que empiecen por `mi-`: la actualización no los toca. Un programa nuevo le pide permiso al crearlo y al correrlo: díselo antes. Después, `node scripts/sincronizar-skills.mjs`.

Publicar, pagar, borrar, escribirle a otra persona y cambiar una meta siguen esperando su sí.

## 4. Anotarla

Una fila en `mis-cosas/revisiones/leveling.md`: fecha, nivel, qué es, de dónde salió, con qué se probó, cómo se va a saber si sirvió y cuándo mirarlo. El nivel sube uno si quedó andando y probada, y nunca baja; si no salió, la fila dice por qué. Dale una frase suya: «Nivel 4: ya no copias los pedidos a mano».

`node scripts/anotar.mjs 'Nivel N: <qué>' --frente 'subir de nivel' --siguiente 'mirar si sirvió, el <fecha>'`

## Que le llegue sola

Si le gustó, ofrécele una vez que le llegue hecha cada semana: `node scripts/cada.mjs paso --dias 'lunes' --a-las '7:00'`. Ese día busca algo así, hace el primer pedazo y se lo deja escrito para cuando abra. Se firma, como todo lo que corre solo (skill `cada`).

> Atajo · © 2026 David Bajonero · MIT
