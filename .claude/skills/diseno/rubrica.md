# Rúbrica de diagnóstico visual

Diez criterios, de 0 a 3 cada uno, para un total sobre 30. Sirve para cualquier sitio; en una tienda pesan más el 8 y el 10. Cada puntaje lleva su evidencia (captura, archivo y línea, o número medido). Sin evidencia no hay puntaje.

Escala: 0 = roto o ausente. 1 = existe, pero desordenado. 2 = correcto, con fallas puntuales. 3 = cuidado y consistente.

| # | Criterio | Qué se mira | 0 | 1 | 2 | 3 |
|---|---|---|---|---|---|---|
| 1 | Tipografía | Si carga lo que el CSS declara; familias, pesos, escala, interletrado | Letra del sistema por accidente, tamaños al azar | Fuentes declaradas que no cargan, o más de 2 familias; pesos revueltos | Fuentes cargadas; la escala da algún salto | 1 o 2 familias que cargan sin salto, 2 pesos por familia, escala corta, mayúsculas espaciadas solo en rótulos |
| 2 | Espacio y ritmo | Márgenes laterales, aire entre secciones, alineación en 360, 390 y 412 px | Scroll horizontal o contenido cortado | Márgenes disparejos, secciones pegadas | Ritmo claro con uno o dos descuadres | Una sola escala de espacios, márgenes simétricos, aire alrededor de las fotos |
| 3 | Jerarquía | Una idea por pantalla, cuántos acentos de color, banners | Todo compite; 3 o más llamados por pantalla | Jerarquía clara, demasiados acentos | Un llamado principal por pantalla, algo de ruido | 2 o 3 tonos más neutros, un acento, nada sobra |
| 4 | Fotos | Proporción, fondo, luz, marco, espacio reservado, resolución | Proporciones mezcladas, fotos pixeladas o que saltan al cargar | Proporción fija, pero fondo y luz disparejos, sin marco | Fotos consistentes, falta el acabado | Misma proporción, fondo parejo, un solo marco, aparecen sin salto, hay foto de escala y de empaque si aplica |
| 5 | Componentes | Cuántos radios, sombras, bordes y variantes de botón distintos hay | Cada pantalla parece de otro sitio | Más de 5 radios o sombras; componentes repetidos con variaciones | De 3 a 5 valores, con excepciones | Hasta 3 radios y 3 sombras; un botón principal, uno secundario y un contador |
| 6 | Movimiento | Cuántas duraciones y curvas; qué propiedades se animan; para qué | Carrusel automático, parallax o texto principal que tarda en aparecer | Más de 6 duraciones, anima `filter` o medidas, la misma curva para entrar y salir | Escala corta con excepciones; solo `transform` y `opacity` | 4 duraciones y hasta 5 curvas en tokens; entrar tarda más que salir; nada decorativo infinito |
| 7 | Estados | Hover, presionar, foco, cargando, confirmación, vacío, error | Nada responde al tocar; el foco no se ve | Hay hover pero no `:active`; confirmaciones bruscas | Estados completos, alguno brusco | Todo responde en menos de 100 ms; la confirmación se queda; hover solo donde hay mouse |
| 8 | Rendimiento medido | LCP, CLS e INP en celular simulado (CPU 4x, red lenta), mediana de 5 | LCP de más de 4 s o CLS de más de 0,25 | LCP de más de 2,5 y hasta 4 s, o CLS de más de 0,1 y hasta 0,25 | LCP de 2,5 s o menos y CLS de 0,1 o menos | LCP de 1,8 s o menos, CLS de 0,02 o menos, nada pesado arriba del pliegue |
| 9 | Accesibilidad táctil y del movimiento | Movimiento reducido, tamaño de zonas táctiles, foco, contraste, hover que se queda pegado | Ignora el movimiento reducido; botones de menos de 24 px | Respeta el movimiento reducido apagándolo todo; zonas de 24 a 39 px | Zonas de 40 px o más; foco visible; contraste suficiente (WCAG AA) | El movimiento reducido quita distancia y deja fundidos; zonas de 44 px; foco inmediato y nunca tapado |
| 10 | Confianza y claridad | Costos y plazos antes de pagar, confirmación del carrito o del formulario, pruebas reales | Costos que aparecen al final; reseñas dudosas | Costos visibles tarde; sin prueba real | Costos y plazos visibles; reseñas reales | Envío y plazo desde la ficha, carrito con foto, nombre, precio y cantidad, reseñas con conteo, empaque real a la vista |

## Cómo medir sin opinar

- **Declarado contra cargado:** busca `@font-face`, el cargador de fuentes del framework y los enlaces a fuentes. Lee en el navegador la familia calculada de un título y de un párrafo.
- **Conteos con búsqueda de texto:** valores distintos de duración dentro de `transition` y `animation`, `cubic-bezier(`, `border-radius`, `box-shadow`, `font-size` y `letter-spacing`. Ojo: `linear` también aparece dentro de `linear-gradient`.
- **Qué se anima:** busca `filter`, `width`, `height`, `top`, `left`, `bottom` y `box-shadow` dentro de `transition` y `@keyframes`.
- **Táctil:** alto real de los botones más pequeños a 390 px. Busca `:hover` fuera de `@media (hover: hover)` y la falta de `:active`.
- **Márgenes:** borde izquierdo y derecho del contenedor principal en 360, 390 y 412 px. `scrollWidth` debe ser igual a `clientWidth`.
- **Rendimiento:** `PerformanceObserver` con `largest-contentful-paint` y `layout-shift`, 5 corridas por ruta. Anota cuál es el elemento LCP: ese no se anima.
- **Movimiento reducido:** con la preferencia activa, baja toda la página. `document.getAnimations()` no debe tener nada corriendo y ningún texto debe quedar con opacidad menor a 1.

## Cómo leer el total

- **0 a 12:** primero lo básico (criterios 2, 8 y 10). El pulido no tapa un sitio lento o confuso.
- **13 a 21:** hay base. El salto está en tipografía, componentes y estados (1, 5 y 7).
- **22 a 30:** quedan detalles. Cuida no sobrecargar.

Regla: ningún criterio sube a costa del 8 o del 10. Si el pulido cuesta velocidad o claridad, no va.

## Formato del diagnóstico

Una tabla con criterio, puntaje y evidencia. Debajo, tres líneas: lo que más sube el nivel, lo que se protege y lo que necesita decisión de la persona. Al terminar el trabajo se repite la tabla con el puntaje nuevo al lado.

> Atajo · © 2026 David Bajonero · MIT
