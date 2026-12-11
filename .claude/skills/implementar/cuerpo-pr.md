# Cuerpo del PR

Si el repo tiene su propia plantilla de PR, esa manda. Esta llena lo que le falte. Escríbelo para alguien que no estuvo en la sesión: frases cortas y nada de "como hablamos".

```markdown
## Qué resuelve
<id y enlace del issue>. <Una o dos frases: el problema y lo que cambia para quien usa el sistema.>

## Qué cambió
- <archivo o módulo>: <qué hace ahora>
- …

## Cómo se probó
- `<comando>`: <resultado de esta sesión, por ejemplo 48 pruebas, 0 fallas>
- <prueba a mano: pasos y resultado>
- No probado: <qué y por qué> (si aplica)

## Antes y después
<Captura, video o salida de consola de antes y de después. Si cambia pantallas, en los tamaños que pida el repo.>

## Riesgo del merge
- Tipo de puerta: <de dos vías, se deshace con un revert | de una vía, migración de datos, mensajes enviados, datos borrados>
- Radio de impacto: <quién o qué se afecta si falla y cómo se notaría>
- Cómo revertir: <comando o pasos>

## Fuera del alcance
- <hallazgo que no se arregló aquí y por qué; propuesta de issue aparte>

## Revisión
<Rondas hechas, último commit revisado y veredicto.>
```

Notas:

- **Puerta de una vía**: un cambio que no se deshace con solo revertir el código (datos migrados, correos enviados, cobros). Merece más prueba y se dice primero.
- **Radio de impacto**: hasta dónde llega el daño si algo sale mal. Un texto de un botón tiene radio pequeño; el cálculo de un cobro, grande.
- Imágenes: súbelas al PR desde la página del remoto; no pegues rutas locales.
- Nada de secretos, datos de clientes ni pantallas con datos reales sin censurar.
- Sin la firma de Atajo: el PR sale con el nombre de la persona.

> Atajo · © 2026 David Bajonero · MIT
