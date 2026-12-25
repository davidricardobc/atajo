# Lo que se usa de vez en cuando

Para Claude: esto no se carga en cada conversación. Léelo cuando la persona pida algo de aquí. Los comandos van desde la raíz, con comillas simples.

## Ver todo junto

- `node scripts/tablero.mjs` le abre su tablero: la semana, las metas, los mensajes y lo terminado. Lo que marque ahí ya queda anotado.
- `node scripts/red.mjs` abre su red en 3D. `/memoria` le muestra todo lo que sabes de ella.
- `node scripts/abrir.mjs entregas` (o `bandeja`, `mis-cosas`) le abre una carpeta; con la ruta de un archivo de `entregas/`, el archivo.

## Mandar mensajes

- El nombre sale de sus contactos. Si no está, pide el dato y va `--a 'Luis 300 123 4567'`: queda guardado. Pasar los contactos que ya tiene: `node scripts/preparar.mjs contactos` dice cómo.
- Un texto largo, desde un archivo: `--de archivo.md`.
- A varias personas: repite `--a` y escribe `[nombre]` donde va el de cada una. Quedan en fila en su tablero (`--titulo 'Cierre'`).
- La primera vez pregunta si usa WhatsApp en este computador o solo en el celular. Si es allá, `node scripts/preparar.mjs ajustes --celular android` (o `iphone`) y desde ahí le sale un cuadro para la cámara. Una sola vez, `--celular`.

## Recordatorios

- Varios de una vez: repite `--que` y `--cuando`. Con `--celular`, el cuadro para el teléfono.
- Llevarse el día en el celular: `node scripts/preparar.mjs dia`.
- Lo que haces tú solo cada tanto, con la skill `cada`: `node scripts/cada.mjs lista` dice qué hay y cómo le fue, y `quitar`, sin nombre, lo quita todo.

## Estudiar

- Abrirle la página de practicar: `node scripts/estudiar.mjs practicar 'bioquímica'`. También la abre ella desde su tablero, o escribiendo ahí «practicar bioquímica». No gasta de su plan.
- `node scripts/estudiar.mjs lista` dice qué materias hay, cuándo es cada examen, cuántas tocan hoy y cuántas van firmes. `examen 'bioquímica' 2027-01-20` cambia la fecha.
- Las preguntas viven en `mis-cosas/estudio/<materia>/preguntas.md`: lo que ella cambie ahí es lo que vale. Para sacar más de su material, la skill `estudiar`.

## Escribirte desde el celular

- `node scripts/abrir.mjs celular` y dile los pasos que imprime.

## Traer archivos

- Si prefiere que lo busques tú: `node scripts/bandeja.mjs traer 'palabras del nombre'` mira en Descargas, Escritorio y Documentos.
- Las fotos que vienen dentro de un chat o de un documento: `node scripts/bandeja.mjs fotos 'chat.zip'`.
- Notas de voz: `leer` dice lo que falta. Para que aprenda a oírlas, con su sí: `node scripts/oir.mjs poner`; cómo va, `node scripts/oir.mjs`; y si ya no quiere, `node scripts/oir.mjs quitar`.

## Una copia, u otro computador

- Con el computador apagado, o con dos que estén siempre iguales: la nube, en `guias/nube.md`. Pide un repositorio privado de GitHub.
- `node scripts/copia.mjs` deja una copia de todo lo suyo en sus Documentos y se la muestra. Con `semanal`, se hace sola.
- En el otro computador, `node scripts/copia.mjs traer` le abre una ventana para escogerla.

## Ajustes

- Todo en inglés: `node scripts/idioma.mjs en`. De vuelta: `node scripts/idioma.mjs es`.
- El ícono en el escritorio: `node scripts/icono.mjs`, con su sí.
- Cómo salen todos sus documentos: `node scripts/entregar.mjs ajustes --pie 'Ana Ruiz · 300 123 4567' --logo 'logo.png' --color '0E7C5B'`. También `--hoja a4`, `--estilo apa` y `--letra grande`, para quien ve poco.
- Si no quiere que sus archivos se lean al empezar cada conversación: `"inicio": { "archivos": false }` en `mis-cosas/ajustes.json`. Te llegan solo los nombres, y abres uno cuando lo que pide lo necesita.
- Si no quiere que quede guardado lo que hablan: `"charlas": false` en ese mismo archivo. Lo de antes sigue en `mis-cosas/bitacora/charlas/`, hasta que pida borrarlo.
- Para ajustar una skill, cópiala con el prefijo `mi-` y corre `node scripts/sincronizar-skills.mjs`. `AGENTS.md` se genera: no se edita. En notas viejas, `proyectos/x` es `mis-cosas/proyectos/x`.

## Si `node` no existe

Casi nada de lo de arriba funciona. Dile que falta una pieza gratis, que queda en esta carpeta, y con su sí corre `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/node-portatil.ps1 -Si` (en Mac o Linux, `sh scripts/node-portatil.sh --si`). Después, que cierre y vuelva a abrir. Si no la quiere, haz a mano lo que se pueda.

Atajo · © 2026 David Bajonero · MIT
