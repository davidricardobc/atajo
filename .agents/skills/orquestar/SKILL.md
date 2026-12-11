---
name: orquestar
description: Puerta de costo antes de lanzar subagentes, un equipo, workflows, rutinas en la nube o Codex. Decide si conviene delegar o hacerlo directo, escoge modelo y esfuerzo por pieza, escribe los topes dentro del encargo, define qué verifica el orquestador sin repetir trabajo y reporta el gasto. Úsala cuando digan "¿qué modelo uso para esto?", "ponle topes", "cuida el cupo", "esto se está comiendo el plan", "¿cuánto gastamos?", "programa una rutina en la nube", "arma el workflow", o justo antes de que otra skill lance agentes (/equipo, /app, /diseno, /codex, /ausente). In English, "pick a model for each agent", "cap the token budget", "how much did that cost".
---

# Orquestar: la puerta de costo antes de delegar

Delegar gasta del plan de la persona. Esta skill se pasa antes de lanzar cualquier trabajo que corra aparte del hilo principal. La meta es trabajo útil por token, no volumen.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, esta skill está instalada como plugin sin el kit: avisa y ofrece instalarlo (ver README).

Dónde está cada cosa, para no repetirla:

- Roles, niveles de dificultad (rutina, medio, difícil) con su modelo, matriz de autonomía y lo que lleva toda ficha de encargo: `guias/orquestacion.md`.
- Partir un encargo entre dos y cuatro agentes que corren a la vez: `/equipo`.
- Qué cuenta como prueba de un "ya está": `guias/verificacion.md`.
- Aquí: si se delega, con qué modelo y esfuerzo, con qué topes, qué se verifica y cuánto costó.

## 1. ¿Delegar o hacerlo tú?

- **Hazlo tú** si son menos de unas 5 llamadas o ya sabes qué archivo tocar. Delegar cuesta un encargo y un informe.
- **Delega** cuando la tarea y sus resultados intermedios pasen de unos 3.000 tokens que no necesitas ver. El hilo principal es el contexto más caro: no leas ahí registros, código ni documentos largos. Pide un resumen con tope de líneas.
- **Retoma antes de lanzar.** Si un agente ya leyó lo necesario, mándale el encargo nuevo a él (en Claude Code, con SendMessage). Cada agente nuevo arranca de cero y paga su propio contexto: pocos agentes con encargos completos rinden más que muchos con encargos chicos.
- **Agente con memoria propia** (un archivo de estado que lee al arrancar): mantén ese archivo corto, unas 40 líneas, y archiva lo viejo. El encargo apunta a archivos en vez de copiar su contenido.
- **¿Depende de una elección de la persona?** Diseño, alcance o plata: primero el menú con tu recomendación, después la construcción. Recomendar no es arrancar.
- **Filtro de prioridades** (`CLAUDE.md`). Si no sirve a ninguna, no se lanza: va al Parqueadero. Si la persona dice que va igual, tope más bajo y ella lo sabe.

## 2. Modelo y esfuerzo por pieza

El modelo sale del nivel de la tabla de `guias/orquestacion.md`. El esfuerzo de razonamiento se escoge por pieza si tu herramienta lo permite (en Claude Code, en la definición del agente o en el lanzamiento; en Codex, el nivel de `/codex`). Usa lo más bajo que alcance. El máximo, solo si la persona lo pide.

| Pieza | Nivel | Esfuerzo |
|---|---|---|
| Buscar, inventariar, resumir, textos simples | rutina | bajo |
| Investigación amplia: comparar opciones, precios, reseñas | medio, con topes generosos | medio |
| Construir con una spec clara, pruebas, documentación | medio | medio |
| Construir con diseño propio, varios módulos, migraciones | difícil | alto |
| Pagos, seguridad, datos de personas, producción | difícil | alto o el siguiente |
| Síntesis difícil, diseño de producto, arquitectura nueva | difícil, el modelo más capaz | el predeterminado |
| Imágenes | Codex con `/codex` u otra herramienta que tengas | el de esa herramienta |

- Patrón barato y bueno: un modelo rápido junta los datos y uno capaz decide sobre ese resumen.
- No recortes al modelo rápido por costumbre. Lo caro es un modelo grande leyendo mucho, no uno pequeño buscando más.
- Si tu plan tiene un modelo con límite propio más estrecho, guárdalo para síntesis y diseño, no para construcciones largas que el siguiente alcanza.

### Topes según el costo del modelo

Los topes no son iguales para todos: bajan a medida que sube el costo del modelo.

| Modelo del subagente | Búsquedas web | Páginas abiertas | Documento entregado | Revisiones |
|---|---|---|---|---|
| Rápido (Haiku o Sonnet) | hasta ~25 | hasta ~15 | hasta ~250 líneas | 1 o 2 |
| Opus | hasta ~15 | hasta ~10 | hasta ~200 líneas | 1 |
| El más capaz de tu plan, si es otro | hasta ~10 | hasta ~6 | hasta ~150 líneas | 1 |

### Topes de construcción

En apps, juegos o código largo los topes de búsqueda no frenan nada: el gasto se va en vueltas. Sin tope, una ronda con un modelo grande puede gastar varias veces lo previsto.

- Tope de tokens por ronda, escrito: "si vas por unos 300k, cierra, haz commit y reporta".
- Máximo 2 vueltas por falla. A la segunda se anota y se sigue con lo siguiente.
- Máximo de capturas (unas 6) y de empaquetados (uno, y solo si el encargo lo pide). Nada de tandas de render fuera de una ronda de arte.
- Lista "No va en esta ronda", explícita. Sin ella el agente pule de más.
- Proyecto de varios días: acuerda con la persona un tope por ronda y cuántas rondas por día.

## 3. El encargo con topes

La ficha base es `plantillas/encargo-subagente.md`. Esto es lo que el costo le agrega:

- "Hecho" medible: qué pruebas pasan y qué archivo se entrega.
- Lo ya hecho y lo descartado, para que no lo rehaga.
- Los topes de la sección 2, en números.
- P0, P1 y P2: si se acaba el tiempo o el cupo, entrega P0 completo.
- La lista "No va en esta ronda".
- Commits pequeños apenas cierre cada pieza, si el nivel de autonomía los permite. Así un corte por cupo no pierde trabajo.
- Informe con máximo de líneas: hecho, pruebas, pendientes, dónde quedó, tokens y hasta 2 cosas que se repitieron.
- **Windows con Git Bash** (va en cada encargo y vale para el hilo principal): nada de heredoc con rutas de Windows ni comillas invertidas. Una barra invertida se pierde o se vuelve otro carácter (`\a` termina como un carácter de control dentro de la ruta). El script se escribe a un archivo y se corre desde ahí; las notas en Markdown se cambian con la herramienta de edición.

## 4. Mientras corre

- No leas su transcripción ni hagas su trabajo en paralelo. Espera la notificación.
- Si la persona pide ahorrar a mitad de camino, mándale al agente los topes nuevos en vez de pararlo.
- Si se corta por cupo: revisa lo que dejó, guarda en un commit lo que esté sin guardar y retoma al mismo agente cuando vuelva el cupo.
- Rutinas en la nube y workflows gastan del mismo plan aunque no los veas correr. Tope de tiempo o de pasos en el prompt, solo los conectores que hacen falta y una fecha para revisar si siguen sirviendo.

## 5. Verificar sin duplicar

- Corre tú solo lo barato y decisivo: tipos, pruebas unitarias y que no haya secretos en git.
- Las pruebas caras (de punta a punta, en navegador, empaquetados, renders) no las repitas si el agente las reporta con salida. Dile a la persona cuál no repetiste.
- Construcciones pesadas (juegos, apps de escritorio): compilación con 0 errores, una captura y una prueba corta del ejecutable.
- Revisión adversarial, con un agente que no vio el proceso, solo para pagos, seguridad, datos de personas o lo que va a producción.
- Al reportar, separa lo que verificaste tú de lo que solo dijo el agente.

## 6. Reportar el gasto

- Tokens, modelo y qué se logró, una línea por encargo. El número sale de la notificación de cierre, no del estimado del agente: ese se queda corto.
- Acumulado en el diario (`node scripts/diario.mjs "texto"`) o en la ficha del proyecto en `proyectos/<nombre>/`. Si un agente retomado reinicia su contador, lleva la suma aparte.
- Si algo gasta mucho y avanza poco, muéstraselo a la persona (cuánto se gastó, qué se logró, qué falta) antes de seguir. Ella decide la prioridad.

## 7. Cerrar el ciclo

- Lo que falló 2 veces o se hizo a mano 3 veces se vuelve script, hook o skill antes de la ronda siguiente (con `/leveling` o `/regla`). Un script no gasta tokens cada vez.
- Las propuestas de mejora no se acumulan: cada una se aplica, se descarta o se agenda con fecha. Una falla que se repite en cinco sesiones con el arreglo ya escrito es el caso típico.
- Diseña para gastar menos: el contenido como datos, y lo que se programa una vez se reutiliza como plantilla.

## Plantilla corta

Para encargos chicos alcanza esta versión. Para los demás, la ficha completa más estas líneas.

```
Objetivo: <una frase>. Hecho = <pruebas y archivo>.
Contexto: <repo, rama, qué existe, qué se descartó>.
P0: … P1: … P2: …
Topes: <búsquedas o tokens de la ronda>, <tamaño de documentos>, 2 vueltas por falla, 1 revisión, solo <carpetas>.
No va: <lo que queda fuera de esta ronda>.
Límites: no publicar, no pagar, no borrar, no leer secretos, no escribir a terceros.
Commits pequeños. Informe de máximo <N> líneas: hecho, pruebas, pendientes, tokens y hasta 2 cosas repetidas.
```

## Qué guarda y dónde

- Una línea de gasto por encargo en el diario o en `proyectos/<nombre>/`.
- Los agentes que corren y sobre qué frente, en `bitacora/ahora.md`.

## Qué requiere un sí

- Lanzar agentes, según el nivel de autonomía de `perfil/manual.md`.
- Usar el esfuerzo máximo, o seguir un proyecto que gasta mucho y avanza poco.
- Pagar más cupo, créditos o un plan: siempre, con el costo concreto.
- Todo lo que publique un agente pasa por `/publicar`.

> Atajo · © 2026 David Bajonero · MIT
