# Contrato de `lote.json`

Un lote es una carpeta con un archivo `lote.json` en UTF-8. Vive en `mis-cosas/revisiones/lotes/<nombre>/` (fuera de git) y se abre con `node scripts/revisor.mjs abrir <nombre>`. Es solo datos: nada de código. Ejemplo completo en `plantillas/revisor/ejemplo/`.

```json
{
  "titulo": "Campaña de diciembre",
  "grupos": [
    {
      "nombre": "Preguntas para ti",
      "piezas": [
        {
          "id": "precio-combo",
          "titulo": "Precio del combo",
          "texto": "El combo trae **tres cosas**.",
          "contexto": "Costo por combo: $21.000 según la hoja de noviembre.",
          "alertas": ["$21.000"],
          "pregunta": { "texto": "¿A qué precio sale?", "opciones": ["$39.000", "$45.000"] }
        }
      ]
    },
    {
      "nombre": "Lo que ya se corrigió",
      "piezas": [
        { "titulo": "Horario en la bio", "antes": "Todos los días de 7 a 9.", "despues": "Lunes a sábado de 7 a 8." },
        { "titulo": "Afiche", "archivo": "archivos/afiche.png", "origen": "mis-cosas/proyectos/campana/afiche.png" }
      ]
    }
  ]
}
```

| Campo | Obligatorio | Qué es |
|---|---|---|
| `titulo` | no | Nombre del lote. Si falta, el de la carpeta. |
| `grupos[].nombre` | sí | Rótulo del grupo en la lista. Numerar ayuda a ordenar ("1 · Preguntas para ti"). |
| `grupos[].piezas[]` | sí | Una pieza por cada cosa que se aprueba por separado. |
| `titulo` (pieza) | sí | Lo que se lee en la lista. Corto. |
| `id` | no | Letras minúsculas, números y guiones. Si falta, sale del título. Las marcas se guardan con este id: si el lote cambia, mantenerlo. |
| `texto` | no | Markdown: títulos, listas, tablas, citas, código, negrita, cursiva y enlaces `http(s)`. Nada de HTML: se muestra tal cual, como texto. |
| `archivo` | no | Ruta relativa a la carpeta del lote. `.md` y `.txt` se muestran como texto; `.png`, `.jpg`, `.webp`, `.gif` y `.svg` como imagen; `.mp4` y `.webm` como video; `.mp3`, `.wav`, `.ogg` y `.m4a` como audio; `.pdf` en un visor; `.html` en un marco sin scripts. Una ruta que sale de la carpeta no se muestra y queda como aviso. |
| `contexto` | no | Markdown corto: lo mínimo para decidir (de dónde sale un dato, qué regla toca). |
| `alertas` | no | Frases que salen resaltadas donde aparezcan: precios, plazos, promesas, datos sin fuente. |
| `pregunta` | no | `{ "texto": "...", "opciones": ["A", "B"] }`. Sin opciones, la respuesta es libre. También vale solo el texto. Las piezas con pregunta suben al principio. |
| `antes`, `despues` | no | Markdown. Se ven lado a lado: para confirmar una corrección. |
| `origen` | no | De dónde sale la pieza (una ruta o una nota). Sale en el panel y en `revision.md`. |

`[por confirmar]` dentro de cualquier texto sale resaltado en amarillo.

## Lo que deja la página

- `revision.json`: las marcas, para volver a abrir donde se quedó. Lo escribe la página; no se edita a mano.
- `revision.md`: el mismo resultado para leer y aplicar. Primero Rehacer, después Ajustar y Aprobado, con respuestas y notas; al final lo que quedó sin revisar.

## Ayudas para armarlo

- `node scripts/revisor.mjs partir <archivo.md> --lote <nombre> [--nivel 3] [--grupo "Nombre"]`: una pieza por encabezado `##` (y `###` con nivel 3). Correrlo otra vez reemplaza ese grupo, no lo duplica.
- `node scripts/revisor.mjs agregar <archivo-o-carpeta> --lote <nombre> [--grupo "Nombre"]`: una pieza por archivo. Copia imágenes, audios, videos, PDF y páginas a `archivos/` dentro del lote.
- `node scripts/revisor.mjs validar <nombre>`: cuenta piezas por grupo y lista los avisos sin abrir nada.
