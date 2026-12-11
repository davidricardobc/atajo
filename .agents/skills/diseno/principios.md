# Principios: qué se siente cuidado y qué no se hace

Resumen de dos investigaciones sobre sitios de marcas de lujo, estudios de usabilidad de comercio en línea y guías de rendimiento web. Aquí quedan los principios; si una cifra no tiene fuente que la persona pueda revisar, no se usa en un texto hacia afuera.

## 1. La idea central

Lo cuidado sale de la contención: pocos tonos, una tipografía bien cargada, aire y movimientos cortos y parejos. No sale de sumar efectos.

Los sitios premiados por sus efectos suelen sacar mejor nota en diseño que en usabilidad. Un jurado premia la vista; un cliente premia lo que se usa fácil.

## 2. Patrones que sí

| Patrón | Cómo se ve |
|---|---|
| Títulos moderados | Unos 28 a 34 px en celular y 32 a 38 px en escritorio. Menos volumen, más calma |
| Fuente con carácter para títulos y una neutra para leer | La de títulos da la voz; la de lectura carga precios, datos y párrafos |
| Rótulos en mayúsculas espaciadas | 12 a 14 px, con interletrado positivo leve. Solo en rótulos, nunca en texto largo |
| Interletrado negativo solo en títulos grandes | Entre -0,01 y -0,03 em |
| Pocos pesos | Negrita y cursiva solo donde hay jerarquía de verdad |
| Una cosa por pantalla | Sin banners ni tono de oferta; texto corto y seguro |
| Proporción fija de foto | Todas las fotos de una lista en la misma proporción (3:4, 1:1 o 4:5). La cuadrícula no salta |
| Un tiempo por tipo de gesto | Unos 150 ms para estados y unos 300 ms para casi todo lo demás, con la misma curva repetida |
| Fondo uniforme | El producto como objeto sobre un fondo parejo |
| Empaque y entrega reales | Cajas, etiquetas y paquetes también son fotos de producto |
| Una foto con escala | Una mano o un objeto conocido para entender el tamaño |
| Miniaturas a la vista | Mucha gente mira las fotos antes que el texto; si se esconden, la mayoría no ve las demás |
| Paleta mínima | 2 o 3 tonos más neutros. La lección es la restricción, no un color en particular |
| Textura de objetos reales | Vidrio, papel, tela. No filtros ni efectos encima |

## 3. Microinteracciones: cuánto y cuándo

Casi todo cabe entre 100 y 400 ms. Una respuesta simple, cerca de 100 ms. Un panel o un modal, de 200 a 300 ms. Entrar tarda más que salir. Lo que pasa más seguido, más corto.

| Interacción | Haz esto | Evita esto |
|---|---|---|
| Tarjeta con mouse | Segunda foto o un zoom leve, 300 a 400 ms | Depender del hover: en el celular no existe |
| Tarjeta al tocar | Respuesta visual en 100 a 150 ms | Un toque que no hace nada visible |
| Galería | Miniaturas visibles y cambio de 200 a 300 ms | Solo puntos o flechas |
| Agregar al carrito | El botón responde en 100 ms y la confirmación se queda; contador con subtotal; se puede agregar otro | Aviso que se esfuma, botón gris bloqueado, ofertas metidas en el aviso |
| Cajón del carrito | Entra en 250 a 300 ms frenando al final, sale en 200 a 250 ms; foto, nombre, precio y cantidad | Tapar todo sin una forma clara de cerrar |
| Revelado al bajar | 400 ms o menos, una sola vez, solo contenido secundario | Animar el texto principal: la gente pasa de largo antes de que aparezca |
| Selector de tamaño o variante | 150 ms, y el precio cambia sin recargar | Cambios de golpe que parecen error |
| Esqueletos de carga | Solo si la carga dura entre 1 y 10 s | Parpadeo en cargas de menos de un segundo |
| Avisos cortos | Para cosas menores | Para lo que el cliente debe verificar |
| Botón de compra fijo abajo | Las pruebas públicas dan resultados mixtos. Mide ventas, no clics | Darlo por bueno sin medir |
| Menú a pantalla completa | Rápido: se abre muchas veces | Aperturas lentas de casi un segundo |

## 4. La velocidad manda

- En comercio desde el celular, una décima de segundo menos de carga se nota en la conversión. Varios estudios de casos lo midieron; por eso el adorno nunca paga con velocidad.
- Metas de Core Web Vitals, al percentil 75: LCP de 2,5 s o menos, INP de 200 ms o menos, CLS de 0,1 o menos.
- Animar solo `transform` y `opacity`.
- Lo que más hace abandonar un carrito son los costos que aparecen tarde. Envío y plazo se dicen desde la ficha del producto.

## 5. Lo que no se hace

| No hacer | Por qué |
|---|---|
| Carrusel que avanza solo | Cambia mientras la persona lee, sobre todo en el celular, y parece publicidad. Una sección quieta rinde igual o mejor |
| Avance automático en general | Cada mensaje se ve una fracción del tiempo |
| Parallax y scroll secuestrado | Marean y chocan con la preferencia de movimiento reducido |
| Animar el texto principal al bajar | Mientras no aparece, el contenido no existe para quien pasa rápido |
| Video pesado de fondo en el celular | Si va, con imagen de portada, `preload="none"` y una versión móvil aparte |
| Confirmaciones que se esfuman | El cliente duda y vuelve a agregar |
| Esconder miniaturas | La mayoría no ve las otras fotos |
| Copiar a una marca famosa sin mirar | También las marcas grandes tienen carruseles automáticos y otros errores |

## 6. Confianza

- Reseñas reales, con conteo y con las negativas a la vista. El resumen de cuántas hay por estrella pesa más que las reseñas sueltas.
- Empaque y entrega en fotos. Muestras o kits pequeños bajan el riesgo de comprar sin probar.
- No hay evidencia a favor de los sellos genéricos de "sitio seguro".

## 7. Lectura honesta

Los casos con cifras de conversión mezclan cambio de plataforma, de proceso de pago y de velocidad. No hay un caso limpio de "solo pulido visual". El pulido es una apuesta de marca: se hace sin tocar lo que vende y se vigila la conversión después de publicar.

> Atajo · © 2026 David Bajonero · MIT
