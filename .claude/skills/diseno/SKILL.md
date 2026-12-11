---
name: diseno
description: Sube el nivel visual de un sitio o una app web que ya existe, propio o de un cliente, sin perder ventas ni velocidad. Va de las capturas del antes a un diagnóstico con rúbrica, la puerta de marca, tokens, cambios por capas (fuentes, ritmo, fotos, movimiento, estados), verificación medida (LCP, CLS, movimiento reducido), revisión visual independiente y un reporte con el antes y el después. No cambia marca, colores ni logo sin el sí de la persona. Úsala cuando digan "que se vea premium", "púlele el diseño", "dale acabado a la página", "ponle microanimaciones", "mejora la tipografía", "el sitio se ve amateur" o "audita el diseño de este sitio". In English, "make it look premium", "polish the design", "design audit of this site".
---

# Diseño: subir el nivel visual de un sitio que ya existe

Sirve para el sitio de la persona o el de un cliente. La meta es que se sienta cuidado sin perder ventas ni velocidad.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, esta skill está instalada como plugin sin el kit: avisa y ofrece instalarlo (ver README).

El orquestador (tu sesión principal) coordina. Un agente hace el diagnóstico y la spec, otro construye y un tercero, que no construyó, revisa las capturas. Antes de lanzar cada uno pasa por `/orquestar`. Archivos de apoyo, se leen cuando toca:

- [rubrica.md](rubrica.md): 10 criterios de 0 a 3, cómo medirlos sin opinar y cómo leer el total. Antes del diagnóstico.
- [principios.md](principios.md): qué se siente cuidado, qué no se hace y por qué. Antes de proponer cambios.
- [movimiento.md](movimiento.md): tokens de movimiento, soporte de navegadores y recetas CSS. Antes de la spec y al construir.

## Cuándo usarla y cuándo no

- **Sí:** un sitio que funciona y se quiere ver mejor. Una auditoría de diseño de un sitio propio o de un posible cliente. El acabado final de una app hecha con `/app`.
- **No:** un sitio desde cero (`/app`). Un cambio de marca (colores, logo o nombre nuevos): es otra conversación con la persona o su cliente. Un arreglo de un solo componente: se hace directo.
- Pasa el filtro de prioridades. Si es para un cliente, `/diagnostico` y `/propuesta` van primero.

## Reglas duras

1. **Contención.** Lo cuidado sale de quitar: pocos tonos, una fuente de títulos y una de lectura, dos pesos, una escala corta de tiempos. Ante la duda entre agregar y quitar, quita.
2. **Velocidad antes que adorno.** Ningún cambio empeora el LCP ni crea CLS. Si un adorno cuesta velocidad, no va.
3. **Prohibido:** carruseles que avanzan solos, parallax, scroll secuestrado, video pesado en la portada del celular, texto principal que aparece lento al bajar, avisos que se esfuman para cosas que el cliente debe verificar.
4. **Todo con respaldo.** Sin soporte del navegador, el contenido se ve completo y quieto. Nada se esconde detrás de una animación sin `@supports`.
5. **Nada entra animado arriba del pliegue en la primera carga.** El elemento LCP no arranca en opacidad 0.
6. **Solo se animan `transform`, `opacity` y color.** La sombra se anima con un pseudo-elemento. Unos 6 elementos en movimiento a la vez como máximo.
7. **Movimiento reducido (`prefers-reduced-motion`):** se quita la distancia y se dejan los fundidos. Nada decorativo que se mueva solo más de 5 segundos.
8. **Táctil primero.** El hover va dentro de `@media (hover: hover)`. Todo lo que se toca responde con `:active` en menos de 100 ms.
9. **Marca, colores y logo no se tocan sin el sí.** Ojo: un logo hecho con texto cambia solo cuando cambia la fuente que carga.
10. **No se rompe lo que vende.** Precios, carrito, pago, datos, medición, SEO y textos de venta van en el contrato de "no tocar".
11. **Sin librería de animación mientras CSS alcance.** Se evalúa solo con 2 o más casos aprobados de gestos o animación de layout.
12. **Fotos reales.** Nunca imágenes de producto generadas. Las fotos del cliente no se alteran: se enmarcan.

## Proceso

Cada fase deja un entregable en el repo del proyecto (por ejemplo `docs/<ronda>/`) y una línea en el diario (`node scripts/diario.mjs "texto"`).

### 0. Preguntas (con la persona o su cliente)

Máximo 4, cada una con tu recomendación:

- ¿Qué se queda fijo? Marca, colores, logo, textos.
- ¿Qué página vende más y desde qué aparato compra la gente?
- ¿Hay un sitio de referencia que le guste?
- ¿Qué no se puede romper? Pago, medición, SEO.

### 1. Capturas del antes (nivel rutina, o el orquestador)

- Celular (390 px a 2x) y escritorio (1440 px), cada página arriba y completa, más los estados: carrito abierto, formulario, menú.
- Con movimiento reducido activo, para que todo se vea.
- Un script que se repite igual para el después (por ejemplo con Playwright): solo pide páginas, no envía formularios, bloquea la medición de terceros.
- Línea base de números: cuántas pruebas pasan, LCP y CLS por ruta, en celular simulado (CPU 4x, red lenta, mediana de 5 corridas). Anota cuál es el elemento LCP.

### 2. Diagnóstico con la rúbrica (nivel difícil, el modelo más capaz, solo lectura)

- Mira hasta 12 capturas, el CSS y los componentes clave.
- Llena la rúbrica: puntaje y evidencia concreta por criterio (archivo y línea, o número medido).
- Compara lo que se declara con lo que carga de verdad. En un caso real el CSS pedía dos fuentes y no cargaba ninguna.
- Cuenta el desorden: duraciones, curvas, radios, sombras y tamaños de letra distintos.

### 3. Puerta de marca (decide la persona)

Si algún cambio toca marca, colores, logo o textos, se pregunta antes de seguir. Cada pregunta lleva un valor por defecto conservador para no frenar la ronda. Aprobar la dirección no es aprobar un cambio de logo.

### 4. Tokens y spec (el mismo agente del diagnóstico)

Un `SPEC.md` de máximo 200 líneas:

- Tokens encajados en las variables que ya existen: duraciones, curvas, sombras, radios y escala de letra. Los valores viejos se remapean, no se renombran de golpe.
- Cambios por página y componente: archivo, qué hace, prioridad (P0, P1, P2) y una línea de aceptación medible.
- Contrato de lo que no se toca y lista cerrada de archivos que sí.
- Inventario de `!important` sobre `transition` y `animation`: las reglas viejas pueden anular los tokens nuevos sin que el diff lo muestre.
- Verificación con topes en números (cuánto puede moverse el LCP, CLS sin aumento).
- Propuestas que necesitan decisión, aparte y sin construir.

### 5. Aplicar por capas (nivel difícil, esfuerzo alto, una ronda)

En este orden, porque cada capa sostiene la siguiente:

1. **Tipografía.** Fuentes que cargan de verdad (locales, subconjunto latino, `font-display: swap`, una fuente variable mejor que varios archivos de peso, respaldo ajustado con `size-adjust` para que el texto no salte). Escala y pesos.
2. **Espacio y ritmo.** Aire entre secciones, márgenes parejos, radios y bordes unificados.
3. **Fotos.** Marco único, proporción fija, fondo de reserva, unión con la tarjeta. Solo CSS.
4. **Movimiento.** Primero los tokens. Después cajones, tarjetas y revelados bajo el pliegue.
5. **Estados.** Presionar, hover, foco, cargando y confirmación.

Si el repo tiene un `AGENTS.md` o una guía local del framework (versiones con cambios grandes), el constructor la lee antes de escribir.

### 6. Verificar (el orquestador corre lo barato; el agente reporta lo demás)

- Pruebas, tipos, lint y build en verde, con el mismo número de pruebas que la base.
- Capturas del después con el mismo script.
- Movimiento reducido: nada corriendo, nada invisible.
- CLS sin aumento y LCP dentro del tope de la spec.
- Recorrido a mano del flujo de compra o del formulario principal en 360, 390 y 412 px, sin pagar.
- **Revisión visual independiente:** un agente que no construyó compara antes y después contra la rúbrica y entrega obligatorios y mejoras con el cambio exacto.
- Las capturas no muestran el movimiento: graba el recorrido antes y después con el mismo guion y ponlos lado a lado.
- Di siempre qué verificaste tú y qué solo reportó el agente. Lo que no se probó en un celular real, se dice.

### 7. Reporte y publicación

- Antes y después lado a lado, por página, celular primero. Ábrelo con `node scripts/abrir.mjs <ruta>`.
- Rúbrica antes y después, y los números de LCP y CLS.
- Lo que no se hizo y por qué. Las decisiones pendientes.
- La persona prueba en su celular. Publicar pasa por `/publicar`, con cómo devolverse.
- Después de publicar, vigila ventas y conversión una o dos semanas. Lo visual es una apuesta de marca, no una palanca probada.

## Imágenes

- **Antes de pedir una imagen:** ¿se resuelve con CSS (marco, velo, proporción, fondo)? Casi siempre sí.
- **Sí se pueden generar** (con `/codex` u otra herramienta): fondos y texturas abstractas, ilustraciones de apoyo, iconos, imágenes para blog o redes, maquetas para discutir una idea.
- **Nunca se generan:** fotos de producto, empaque, personas presentadas como clientes, reseñas, ni nada que alguien pueda tomar por real.
- **Retocar fotos reales** (igualar fondo, luz, recorte) es otro trabajo: se propone y no se hace por iniciativa propia.
- Generar imágenes puede costar: con el sí de la persona y con el gasto anotado.

## Modelo por pieza

Niveles de `guias/orquestacion.md`; topes y esfuerzo, de `/orquestar`.

| Pieza | Nivel | Esfuerzo |
|---|---|---|
| Capturas, línea base, mapa del CSS | rutina, o el orquestador | medio |
| Diagnóstico y spec | difícil, el modelo más capaz | predeterminado |
| Construcción por capas | difícil | alto |
| Revisión visual independiente | difícil, el modelo más capaz | predeterminado |
| Verificación barata y reporte | el orquestador | |

## Lo que enseñó un caso real (una tienda en línea)

- Rúbrica del antes: 17 de 30. Lo más bajo: fuentes que no cargaban, movimiento sin sistema y estados al tocar. Lo más alto: velocidad y confianza, que se protegieron con topes. Primera ronda: 21 de 30, más 5 obligatorios de la revisión independiente.
- Gasto aproximado: 350k tokens de nivel medio en dos investigaciones (ya condensadas en los archivos de apoyo), 480k del modelo más capaz en spec y revisión, 320k de nivel difícil en construcción y arreglos.
- Hallazgos que se repiten en otros sitios: fuentes declaradas que nadie carga, un ancho fijo viejo que descuadra el celular, revelados con `blur` y hover sin respuesta táctil.

Trampas técnicas que conviene buscar desde la fase 1:

- **Mide el estilo calculado, no solo el CSS.** Reglas viejas con `!important` anulaban los tokens nuevos sin que el diff lo mostrara.
- **Los selectores de etiqueta atrapan marcado nuevo.** Envolver un texto en `span` activó una regla genérica de `span` y dejó ilegible un botón.
- **`overflow-x: hidden` en `body` rompe `animation-timeline: view()`** porque lo vuelve contenedor de scroll. Usa `overflow-x: clip`.
- **Una línea base con la portada en opacidad 0 miente.** El navegador no cuenta lo invisible como LCP. Mira cuál es el elemento LCP antes de fijar topes.
- **Precargar la fuente no siempre conviene.** En un caso retrasaba el primer pintado casi un segundo con CPU 4x. Mide con y sin precarga. Si el empaquetador no genera el respaldo ajustado, decláralo a mano con `size-adjust` medido.
- **Fundido cruzado de botones:** el texto que sale desaparece de golpe y el que entra hace fundido. Si los dos se cruzan, se ve sucio.
- **Windows:** un servidor de producción local corriendo bloquea la carpeta de compilación y el puerto. Detenlo por su número de proceso antes de compilar.

Al cerrar cada proyecto, anota en `conocimiento/` (con `/aprender`) qué receta de [movimiento.md](movimiento.md) funcionó en un aparato real y cuál no.

## Qué requiere un sí

- Cualquier cambio de marca, colores, logo o textos de venta (fase 3).
- Generar imágenes que cuesten.
- Publicar, por `/publicar`. Mostrarle el antes y después a un cliente con el nombre de la persona: borrador primero.

> Atajo · © 2026 David Bajonero · MIT
