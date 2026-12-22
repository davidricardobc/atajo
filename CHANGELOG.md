# Cambios

Formato: una sección por versión, lo más nuevo arriba. Fechas en AAAA-MM-DD.

## 0.5.1 · 2026-12-22

### Arreglado

- **Claude ya encuentra tus notas cuando busca en toda la carpeta.** Tus datos (`perfil/`, `bitacora/`, `clientes/`, `conocimiento/`...) van fuera de git a propósito, y el buscador de Claude Code y de Codex se salta lo que git ignora. Una búsqueda general no veía lo que le habías guardado; solo si miraba directo dentro de cada carpeta. El archivo nuevo `.ignore` los devuelve a la búsqueda. Git no lo lee: tus datos siguen sin subirse, y las claves (`.env`, `*.pem`, `credentials*`...) siguen sin aparecer. Pasaba en todas las versiones anteriores.
- Una sesión bifurcada también abre con el punto de retorno.

### Cambiado

- La prueba automática en Mac usa una máquina con Intel. GitHub se quedó dos veces sin máquinas con chip ARM y marcaba la versión en rojo sin haber corrido nada.

## 0.5.0 · 2026-12-22

### Nuevo

- **`/red` ahora es en 3D.** Se entra a un cerebro y se vuela entre las neuronas: la persona al centro, prioridades, proyectos, decisiones, aprendizajes, skills y ahora también los agentes y las herramientas de `conexiones.md`. Trae recorrido (Espacio), buscador, tarjetas, modo proyector y una idea que nace en vivo (`N`). Todo en una página local de 1,2 MB, sin internet ni nada que instalar.
- La versión plana sigue: se arma siempre al lado, y la 3D pasa sola a ella si el equipo no tiene tarjeta gráfica o va lento. `node scripts/red.mjs --plana` la abre directo, y `"red_vista": "plana"` en `kit.local.json` la deja fija.
- `node scripts/red.mjs --ejemplo`: la red de una persona ficticia, para mostrar Atajo sin enseñar tus datos.
- Modelos 3D propios, opcionales, en `red/modelos/` (fuera de git). El cerebro y las neuronas del kit salen de código propio, sin modelos de terceros.
- `/implementar`: lleva un issue (GitHub, Linear u otro tracker) hasta un PR en borrador. Plan corto, rama propia, pasos pequeños con commit y prueba, revisor de contexto limpio con tope de 3 rondas y el issue a revisión solo con evidencia. Nunca hace merge; el push y el PR pasan por `/publicar`.
- `/revisar-pr`: revisa un PR o un diff sin cambiar archivos. Veredicto en la primera línea, dos ejes (reglas del repo y lo que pide el issue) y cada hallazgo probado con un caso concreto y clasificado (bloquea, dentro del alcance, fuera del alcance). También ayuda a responder una revisión ajena.
- `/ausente`: trabajo mientras no estás. Antes de irte prueba los accesos y hace todas las preguntas en un solo mensaje; a solas decide según tu nivel de autonomía y lo anota; al volver te entrega un resumen corto con lo que espera tu sí primero.
- `/regla`: convierte una corrección en regla en el nivel más angosto que la cubra (un chequeo automático, una skill propia, el repo de un proyecto, una nota fechada o "Reglas propias" de tu manual). Una por turno y solo con tu sí al texto exacto.
- `/relevo`: pasa el trabajo a otra sesión, otro agente u otro computador. Guarda primero cada cosa en su lugar, deja los documentos solo con la decisión vigente y escribe un traspaso corto que enlaza en vez de repetir.
- `guias/verificacion.md`: qué evidencia respalda cada "ya está" y cómo recibir una revisión de código.
- `/orquestar`: la puerta de costo antes de lanzar subagentes, un equipo, workflows, rutinas en la nube o Codex. Decide si conviene delegar, escoge modelo y esfuerzo por pieza, escribe los topes dentro del encargo, define qué se verifica sin repetir trabajo y reporta el gasto.
- `/revision` y `scripts/revisor.mjs`: una página local para aprobar muchas piezas en poco tiempo. Un lote es una carpeta con `lote.json` en `revisiones/lotes/`; la página muestra una pieza por decisión, las preguntas primero, antes y después lado a lado y alertas resaltadas, y guarda cada marca en `revision.json` y `revision.md`. El servidor escucha solo en 127.0.0.1, rechaza otros Host y otros orígenes, sirve los archivos por id de pieza y muestra todo el texto escapado. Comandos: `abrir`, `partir`, `agregar`, `validar`, `lista` y `ejemplo`.
- `/app`: construye una aplicación o una función grande de punta a punta con un equipo de agentes. Preguntas, terreno, spec con contrato común, construcción en paralelo sin choques, integración, ensayo con datos reales, revisión de seguridad independiente, revisión visual, ensayo en el aparato real y publicación con tu sí. Trae plantillas de encargo y lecciones.
- `/diseno`: sube el nivel visual de un sitio o una app web que ya existe. Capturas del antes, diagnóstico con rúbrica, puerta de marca, tokens, cambios por capas, verificación medida (LCP, CLS, movimiento reducido) y revisión visual independiente. Trae rúbrica, principios y guía de movimiento.
- `/video` (experimental) y `scripts/video/`: edita una toma de celular en un video vertical. Revisar la toma, transcribir antes de editar, cortes con criterio, color, pausas comprimidas, voz a -14 LUFS, línea de tiempo por palabra y revisión con hoja de contacto. Necesita ffmpeg, whisper y un proyecto de Remotion que vive fuera del kit. Sin probar todavía: estabilización, render final completo, HDR a SDR e instalación de whisper en Mac y Linux.
- Atajo en inglés: las 24 skills en `idiomas/en/skills/` y las guías en `idiomas/en/guias/`, con el mapa de nombres en `idiomas/en/mapa.json`. `node scripts/idioma.mjs en` las activa y `node scripts/idioma.mjs es` vuelve al español. Las skills en español quedan guardadas en `.atajo/idioma-es/` (fuera de git); tus skills `mi-` y tus datos no se tocan. Los instaladores aceptan `ATAJO_IDIOMA=en` y, al actualizar, conservan el idioma que tenías.

### Cambios

- En la red, tus skills `mi-` van primero (antes, con muchas skills, podían quedar por fuera) y las diez skills nuevas tienen su frase corta, también con el inglés activo.
- El plugin `nucleo` suma `/ausente`, `/regla`, `/relevo` y `/revision`; el plugin `taller` suma `/implementar`, `/revisar-pr`, `/orquestar`, `/app`, `/diseno` y `/video`.
- `guias/orquestacion.md` deja los topes y el reporte del gasto en `/orquestar`, para decir cada cosa en un solo lugar.
- `scripts/verificar.mjs` revisa que cada skill y cada guía en español tenga su par en el paquete de idioma, con su frontmatter y la línea "Reply in the user's language.".
- El índice de notas deja fuera `idiomas/`, para no duplicar las guías.

### Arreglos

- En la red plana, los filtros de abajo ya no se cruzan con las ayudas de teclado en pantallas angostas.
- `/arranque` podía quedarse colgado el primer día: `sesion-inicio.mjs --solo-datos` esperaba una entrada que nunca llegaba en algunas terminales. Ahora termina de una vez, y el resto de scripts suelta la entrada a los 5 segundos. Venía de la 0.4.0.
- `/revision`: los PDF se abren ajustados al ancho de la página.

### Fuera de esta versión

- En inglés quedan pendientes los mensajes de los scripts (que nombran las skills en español, como `/arranque`), las plantillas de datos, `CLAUDE.md` y los nombres de carpetas (`bitacora/`, `perfil/`, `decisiones/`...), y los textos de la página de `/red`. Las skills en inglés usan esas rutas tal cual y responden en el idioma de la persona. Los instaladores sí nombran las skills en inglés cuando ese idioma está activo.
- Con el inglés activo, `node scripts/verificar.mjs` del mantenedor marca las skills del marketplace como faltantes: se verifica con el español activo.

## 0.4.0 · 2026-11-18

### Nuevo

- `/equipo`: la sesión principal hace de orquestador. Parte un encargo con partes independientes en dos a cuatro piezas, lanza los agentes en paralelo, manda a un revisor y entrega pidiendo tu sí. Nada sale hacia afuera sin ese sí.
- `.claude/agents/`: el equipo de base de `/equipo`. `investigador` (hechos, hipótesis y preguntas, sin web), `constructor` (una pieza que se puede abrir), `redactor` (textos en tu voz, siempre BORRADOR) y `revisor` (compara cada entrega con su criterio de terminado). Ninguno tiene herramientas de web ni de comandos.
- `scripts/abrir.mjs`: abre una dirección web o un archivo que se puede ver (páginas, textos, PDF, imágenes) con el programa por defecto, sin intérprete de comandos. No abre programas ni accesos directos. `/equipo` lo usa para mostrar el resultado.

### Cambios

- El plugin `taller` suma `/equipo` y sus cuatro agentes.
- En Codex, que no tiene subagentes, `/equipo` hace las piezas en orden, una por una, con las reglas de cada rol.
- `scripts/verificar.mjs` revisa también que existan los agentes del marketplace.
- `/red` muestra `/equipo` con su frase de una línea.
- `guias/orquestacion.md`, el README y la guía de la primera semana mencionan `/equipo`.

## 0.3.0 · 2026-11-18

Primera versión pública.

### Nuevo

- `/red`: dibuja tu sistema como una red de neuronas (tú, tus prioridades, frentes, proyectos, tareas, decisiones y skills) en `red/index.html`, una página local sin internet. Lo arma `scripts/red.mjs` leyendo tus archivos; no inventa nada.
- `/arranque` cierra con "Tu siguiente paso": 3 pedidos listos para pegar (uno hecho a la medida de tu prioridad 1) y la invitación a `/red`. Los instaladores lo dicen como paso 4.
- `docs/primera-semana.md`: qué hacer del día 1 al 7.
- README con "Primeros 5 usos" (estudiante, vendedor, dueño de negocio), una captura de `/red` con datos ficticios y preguntas de costo, privacidad y qué hace y qué no.

### Cambios

- Tus mejoras propias (skills, scripts y plantillas que crean `/leveling` y `/aprender`) van en archivos nuevos que empiezan por `mi-`. Git los ignora, así que una actualización nunca los pisa ni se bloquea por ellos. Antes, esas skills editaban archivos del kit.
- `/auditoria` resume el uso de las skills en una sola fila y no marca amarillo a quien recién empieza.
- Descripciones de `/arranque`, `/retomar` y `/leveling` con lo que hacen al principio.
- Los instaladores terminan con la guía de la primera semana y qué decir si algo falla, y explican sin jerga qué pasa cuando falta Node.
- El ejemplo B de `guias/precios.md` usa una firma de contadores ficticia.
- `/red`: las primeras 5 tareas de tu Cola salen como neuronas, el rol y los nombres se cortan en una idea completa (sin "…") y cada skill tiene una frase de una línea.
- La guardia ya no trata `find ... -exec` como "solo listar": sobre un secreto se bloquea, y `find -delete` o `-exec rm` piden tu sí.
- `/propuesta` deja claro cuál opción recomienda aunque no sea la del medio.

- La firma de las salidas ahora es "Hecho con Atajo · github.com/davidricardobc/atajo". El copyright del kit no cambia. Se apaga con `"firma_en_salidas": false` en `kit.local.json`.
- `guias/orquestacion.md` suma topes de tokens por tipo de modelo y cómo reportar el gasto de cada encargo.
- Los instaladores avisan que la primera vez Claude Code pregunta si confías en la carpeta.

## 0.2.0 · 2026-11-14

Para actualizar: corre otra vez el comando de instalación y responde "s". Tus datos no se tocan.

### Arranque

- `/arranque` empieza con 4 preguntas (unos 3 minutos) y entrega el plan de la semana con tus 3 prioridades. La configuración completa (voz, canales, autonomía) pasa a ser una parte 2 opcional que queda en la Cola.
- Claude Code ya no pide permiso para editar tus carpetas de datos (`perfil/`, `bitacora/`, `decisiones/`, `entrevistas/`, `revisiones/`, `conocimiento/`, `proyectos/`, `conexiones.md`, `kit.local.json`). El kit y `clientes/` siguen pidiendo aprobación.

### Instalación

- git deja de ser obligatorio: sin git, el instalador baja el zip y la actualización copia encima solo los archivos del kit.
- El instalador dice qué necesitas antes de empezar y explica en español qué hacer si falla la descarga.
- Al reinstalar, recomienda `/arranque` si el perfil sigue sin llenar (antes decía `/retomar`).
- La lista de planes incluye Ultra y aclara que el plan gratis no trae Claude Code.

### Documentación

- README nuevo: qué es en una frase, instalación en 3 pasos, ejemplo de salida, diagrama, requisitos, camino sin Claude Code, zip, actualizar, desinstalar y privacidad.
- `README.en.md` (resumen en inglés), `docs/arquitectura.md` (decisiones de diseño y barreras de seguridad) y este archivo.

### Calidad

- `scripts/verificar.mjs`: revisa el frontmatter de cada skill, que la copia para Codex esté al día, los enlaces internos, los JSON y la sintaxis de los instaladores.
- `.github/workflows/verificar.yml`: corre las pruebas y la verificación en Ubuntu, macOS y Windows.

## 0.1.0 · 2026-10-06

- Primera versión: núcleo, 12 skills, guías, plantillas, hooks (inicio, cierre, índice, guardia), instaladores para Windows y Mac/Linux, y marketplace de 4 plugins.
