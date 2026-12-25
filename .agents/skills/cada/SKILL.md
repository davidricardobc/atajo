---
name: cada
description: Hace algo solo cada cierto tiempo y lo deja listo para cuando la persona abra Atajo. "cada lunes dime quién me debe", "todos los días a las 7 revisa…", "¿qué tengo programado?", "every Friday, check…".
---

# Cada cierto tiempo

«Cada lunes a las 8, dime quién me debe.» Lo haces una vez ahora para que vea cómo queda, ella corrige y firma, y desde ahí Atajo lo hace solo a esa hora y se lo deja escrito. Es lo primero que ve la próxima vez que abre.

- **Si solo hay que avisarle** (la pastilla, pagar la luz), no es esto: ponlo en su calendario, que le suena en el celular. `node scripts/preparar.mjs calendario --que '…' --cuando '2026-12-28 08:00' --repite semana`.
- **Si es una sola vez** y hay que hacer algo ese día («el 3 de enero, mira si ya pagaron»), sí es esto, con la fecha.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Sin el kit instalado (como plugin) esto no funciona: la firma y el programa que lo hace viven en él.

## 1. Hazlo una vez, ahora

Con sus archivos de verdad, y muéstrale el resultado tal como lo recibiría. Si falta el día o la hora, propónlos tú («los lunes a las 8») en vez de preguntar. Lo que ella corrija es lo que hace útil al encargo: qué sobra, qué va primero, a quién no hay que contar.

Si con lo que tiene no se puede (el archivo no está, hay que entrar a una página con clave), dilo ahora. A esa hora no va a haber nadie que lo resuelva.

## 2. Escríbelo completo

Quien lo haga ese día eres tú sin haber leído esta conversación. Di en pocas frases:

- dónde está lo que hay que mirar, con su carpeta y su nombre;
- qué sacar de ahí y con qué regla («vencida es más de 30 días»);
- cómo contarlo: qué va primero, qué tan corto, y qué decir si no hay nada;
- lo que ella corrigió.

Un mensaje para otra persona se deja escrito, con su enlace para abrirlo. Mandarlo, pagar, publicar y borrar siguen siendo de ella: no lo pongas en el encargo como si se fuera a hacer.

`node scripts/cada.mjs proponer 'Quién me debe' --dias 'lunes' --a-las '8:00' --pide 'Mira en mis-cosas/clientes/ quién debe…'`

- `--dias`: `todos`, `hábiles` (sin festivos), `'lunes, jueves'`, `'lunes a sábado'`, `'1, 15'` o `último` del mes, o una fecha. `--a-las`: una hora o varias, `'8:00, 14:00'`.
- Lo menos seguido que le sirva: cada vez gasta de su plan de Claude. Lo de la semana, una vez por semana.
- Si trabaja fuera de la carpeta de Atajo (un proyecto de código, por ejemplo), `--carpeta 'C:/…/proyecto'`.

## 3. La firma

Muéstrale el bloque tal cual y espera. Ella escribe «firmo»: lo registra el programa, no tú, y la hora queda puesta en su computador. Confírmaselo en una línea. Con el mismo nombre, el nuevo reemplaza al de antes.

## Después

- **Al abrir**, el inicio de sesión te trae lo que quedó listo. Cuéntaselo de primero, en dos o tres líneas. Si trae algo por hacer, ofrécelo.
- «¿Qué tengo programado?»: `node scripts/cada.mjs lista`. «Quítalo», «en pausa», «sigue con eso»: `quitar`, `pausar` y `seguir`, con el nombre. No piden firma.
- «Hazlo ya»: `node scripts/cada.mjs ya 'Quién me debe'`, en segundo plano, porque se demora unos minutos.
- «Cámbiale…»: propón otra vez con el mismo nombre y lo nuevo. Si lo que cambia es el contenido, muéstrale primero cómo queda.
- **No salió.** El motivo viene escrito. Si Claude Code pide entrar a la cuenta, que escriba `/login`. Si iba a gastar demasiado, el encargo es muy grande: pártelo o pídele menos. Si leyó algo que ya no está ahí, corrige el encargo.
- A la tercera falla seguida se pausa solo. También si lleva tres sin que ella los vea y casi una semana sin abrir: pregúntale si le sigue sirviendo.

- «Eso es muy seguido»: `node scripts/cada.mjs menos 'nombre'`. No pide firma.

## Un paso más

El que Atajo trae escrito, para «cada lunes, sorpréndeme» o «¿qué más podría hacer?». Una vez por semana busca algo más grande para una de sus metas, que ella no ha pedido, y le deja hecho el primer pedazo: `node scripts/cada.mjs paso --dias 'lunes' --a-las '7:00'`. Se firma igual, y no hace falta hacerlo antes para mostrárselo.

- Si quiere seguir, termínalo con ella como cualquier encargo.
- Si dice que no, `node scripts/cada.mjs no --porque 'no vende por Instagram'`: esa idea no vuelve, y a la segunda seguida le llega menos seguido. No le insistas.

## Qué guarda y dónde

- El encargo que firmó, en `.atajo/`, y una sola entrada en el reloj de su computador (se llama «Atajo»). `quitar`, sin nombre, quita todo: hazlo si va a desinstalar Atajo o a pasarse de computador.
- Cada resultado, en `mis-cosas/bitacora/solo/<nombre>/`, con su fecha, y una línea en el diario.

## Verificación final

- `node scripts/cada.mjs lista` lo muestra con la próxima fecha, y esa fecha es la que ella espera.

> Atajo · © 2026 David Bajonero · MIT
