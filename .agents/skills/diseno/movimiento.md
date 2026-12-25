# Movimiento sin librerías: tokens, soporte y recetas

Recetas armadas a partir de guías oficiales de navegadores y de sistemas de diseño públicos. No todas se han probado en un celular real: al cerrar un proyecto, anota en `mis-cosas/conocimiento/` cuál funcionó y cuál no.

## 1. Tokens

| Token | Valor | Para qué |
|---|---|---|
| `--duration-micro` | 100 ms | Presionar, color, icono. El foco no se anima |
| `--duration-short` | 200 ms | Hover, fundido, estado de un botón |
| `--duration-medium` | 320 ms | Cajón, tarjeta que aparece, acordeón |
| `--duration-long` | 500 ms | Foto grande, portada, cambio de vista |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Cambios dentro de la pantalla |
| `--ease-enter` | `cubic-bezier(0, 0, 0, 1)` | Lo que entra |
| `--ease-exit` | `cubic-bezier(0.3, 0, 1, 1)` | Lo que sale |
| `--ease-emphasized` | `cubic-bezier(0.05, 0.7, 0.1, 1)` | Fotos y piezas grandes |
| `--ease-spring` | `linear(...)`, con un `cubic-bezier` de respaldo | Rebote leve, por ejemplo de un contador |

Reglas:

- La duración crece con el tamaño de lo que se mueve.
- Salir tarda de 50 a 100 ms menos que entrar.
- Escalonado de 50 ms por elemento, hasta 6 elementos.

## 2. El bloque de tokens

Sin framework, va dentro de `:root`. Con Tailwind 4, dentro de `@theme static` después del `@import`, para que las variables salgan aunque ninguna utilidad las use.

```css
:root {
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);
  --ease-enter: cubic-bezier(0, 0, 0, 1);
  --ease-exit: cubic-bezier(0.3, 0, 1, 1);
  --ease-emphasized: cubic-bezier(0.05, 0.7, 0.1, 1);
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --duration-micro: 100ms;
  --duration-short: 200ms;
  --duration-medium: 320ms;
  --duration-long: 500ms;
  --stagger: 50ms;
  --reveal-y: 12px;
}
@supports (transition-timing-function: linear(0, 1)) {
  :root { --ease-spring: linear(0, 0.266, 0.684, 0.965, 1.074, 1.077, 1.043, 1.013, 0.997, 0.993, 0.995, 0.998, 1); }
}
@media (prefers-reduced-motion: reduce) {
  :root { --reveal-y: 0px; }
}
```

- En Tailwind 4, las variables `--ease-*` crean utilidades `ease-*`. Las duraciones se usan con `duration-(--duration-short)`. Su variante `hover:` ya queda dentro de `@media (hover: hover)`.
- Si el sitio ya tiene curvas con nombre, se remapean (`--ease-vieja: var(--ease-standard)`). No se renombra todo de golpe.

## 3. Soporte y respaldo

Versiones desde las que funciona, a fines de 2026. Confírmalas en una tabla de soporte actualizada antes de depender de una técnica.

| Técnica | Chrome y Android | Safari e iOS | Si no hay soporte |
|---|---|---|---|
| Transición de `transform` y `opacity` | todas | todas | no aplica |
| `@starting-style` | 117 | 17.5 | aparece sin animar |
| `transition-behavior: allow-discrete` | 117 | 17.4 | cambio instantáneo |
| `animation-timeline: view()` | 115 | 26 | quieto y visible, dentro de `@supports` |
| View Transitions en la misma página | 111 | 18 | navega sin animar |
| `linear()` | 113 | 17.2 | se declara antes un `cubic-bezier` |
| `interpolate-size` y `::details-content` | 129 y 131 | parcial | abre sin animar |

Trampas:

- `@starting-style` va después de las reglas del estado final.
- `allow-discrete` va en `transition-behavior`, aparte, no dentro del atajo `transition`.
- `animation-timeline` se escribe después del atajo `animation`, o el atajo la borra.
- Si ya hay un revelador con IntersectionObserver, que se salte lo que anima `view()`.

## 4. Accesibilidad y rendimiento

- **Movimiento reducido:** quita la distancia y conserva los fundidos de opacidad y color. Evita `* { transition: none !important }`: apaga más de lo que la preferencia pide y pisa los tokens.
- **WCAG 2.2.2:** nada que se mueva solo por más de 5 segundos sin forma de pausarlo. Un brillo es una sola pasada.
- **Foco:** inmediato. No se anima ni se quita el `outline`.
- **Propiedades:** solo `transform` y `opacity`. `box-shadow`, `filter`, `clip-path` y las medidas obligan a repintar o recalcular.
- **`will-change`:** solo justo antes del movimiento, y se quita después.
- **Arriba del pliegue:** nada arranca en opacidad 0; retrasa el LCP.
- **Fuentes:** una variable con subconjunto latino, `font-display: swap` y respaldo con `size-adjust` para que el texto no salte.
- **Imágenes:** `sizes` en las grillas, precarga solo para la imagen LCP y color de fondo en el contenedor. El nombre de la opción cambia entre versiones del framework: revisa su guía local.
- **Medir:** celular simulado con CPU 4x y red lenta, mediana de 5 corridas, y cerrar con un celular real.

## 5. Recetas

**Tarjeta con zoom de foto y sombra por pseudo-elemento**

```css
.card { position: relative; isolation: isolate; }
.card::after {
  content: ""; position: absolute; inset: 0; z-index: -1;
  border-radius: inherit; pointer-events: none;
  box-shadow: 0 14px 34px rgb(0 0 0 / .4);
  opacity: 0; transition: opacity var(--duration-short) var(--ease-standard);
}
.card-media { overflow: hidden; }
.card-media img { transition: transform var(--duration-long) var(--ease-emphasized); }
@media (hover: hover) {
  .card:hover .card-media img { transform: scale(1.04); }
  .card:hover::after { opacity: 1; }
}
.card:active .card-media img { transform: scale(1.02); }
```

**Botón con confirmación que no cambia de tamaño.** Los dos textos ocupan la misma celda de una grilla; uno se apaga y el otro sube.

```html
<button class="btn-add" data-state="idle">
  <span class="idle">Agregar</span>
  <span class="ok" aria-hidden="true">Agregado</span>
</button>
```

```css
.btn-add { display: grid; transition: transform var(--duration-micro) var(--ease-standard); }
.btn-add > span {
  grid-area: 1 / 1;
  transition: opacity var(--duration-short) var(--ease-standard),
              transform var(--duration-short) var(--ease-standard);
}
.btn-add .ok { opacity: 0; transform: translateY(var(--reveal-y)); }
.btn-add[data-state="done"] .idle { opacity: 0; transition-duration: 0s; }
.btn-add[data-state="done"] .ok { opacity: 1; transform: none; }
.btn-add:active { transform: scale(.97); }
```

El texto que sale se apaga de golpe (`transition-duration: 0s`) y solo el que entra hace fundido: si los dos se cruzan, se ve sucio.

**Contador que rebota.** Cambiar la clave del elemento en cada cambio (o quitar y poner la clase) reinicia la animación.

```css
@keyframes pop { from { transform: scale(.7); } to { transform: scale(1); } }
.badge-pop { animation: pop 450ms var(--ease-spring) both; }
@media (prefers-reduced-motion: reduce) { .badge-pop { animation: none; } }
```

**Revelado bajo el pliegue, sin JavaScript.** Sin soporte, queda quieto y visible.

```css
@keyframes rise { from { opacity: 0; transform: translateY(var(--reveal-y)); } }
@supports (animation-timeline: view()) {
  @media (prefers-reduced-motion: no-preference) {
    .reveal {
      animation: rise linear both;
      animation-timeline: view();
      animation-range: entry 0% cover 20%;
    }
  }
}
```

Escalonado después de una acción de la persona: `animation: rise var(--duration-medium) var(--ease-enter) both; animation-delay: calc(var(--i, 0) * var(--stagger));` con `--i` igual a la posición del elemento, de 0 a 5.

**Cajón (carrito o menú)**

```css
.drawer {
  visibility: hidden; transform: translateX(100%);
  transition: transform var(--duration-short) var(--ease-exit),
              visibility 0s linear var(--duration-short);
}
.drawer.is-open {
  visibility: visible; transform: none;
  transition: transform var(--duration-medium) var(--ease-enter), visibility 0s;
}
@media (prefers-reduced-motion: reduce) {
  .drawer { transform: none; opacity: 0;
    transition: opacity var(--duration-short), visibility 0s linear var(--duration-short); }
  .drawer.is-open { opacity: 1; }
}
```

**Acordeón con `<details>`**

```css
details::details-content { interpolate-size: allow-keywords; overflow: clip; }
details:not([open])::details-content { block-size: 0; }
@media (prefers-reduced-motion: no-preference) {
  details::details-content {
    transition: block-size var(--duration-medium) var(--ease-standard),
                content-visibility var(--duration-medium);
    transition-behavior: allow-discrete;
  }
}
```

**Foto de la tarjeta a la ficha** (opcional, con View Transitions). El mismo nombre de transición en el origen y en el destino, único en cada página. Si el framework lo complica o rompe los tipos, se descarta: es adorno.

**Brillo del botón principal:** una sola pasada al pasar el mouse, con `transform` sobre un `::after`. **Esqueleto de carga:** brillo con `transform`, solo mientras carga, y quieto con movimiento reducido.

## 6. Cuándo sí una librería

Una librería de animación para React pesa de unos pocos a varias decenas de kB, según cómo se cargue. Se evalúa solo con 2 o más casos aprobados de: arrastrar con inercia, animación de layout (huecos que se cierran al quitar un elemento) o gestos con física. Se carga solo en la ruta que la usa y se mide el peso y el LCP antes y después.

> Atajo · © 2026 David Bajonero · MIT
