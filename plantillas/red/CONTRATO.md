# Contrato de `red.json`

Un archivo JSON en UTF-8. Con él, `node construir.mjs red.json` escribe dos páginas con los mismos datos, enlazadas entre sí:

- `salida/3d.html`: la red en 3D. Se entra a un cerebro y se vuela entre las neuronas.
- `salida/index.html`: la versión plana. Corre en cualquier equipo, y a ella pasa la 3D sola si no hay tarjeta gráfica o va muy lenta.

```json
{
  "titulo": "La red de Camila",
  "persona": { "nombre": "Camila Rojas", "rol": "Diseñadora de marca" },
  "nodos": [
    { "id": "p1", "tipo": "prioridad", "nombre": "Conseguir 3 clientes", "frase": "Tres contratos firmados.", "peso": 6 },
    { "id": "portafolio", "tipo": "proyecto", "nombre": "Portafolio nuevo", "frase": "Seis casos con antes y después.",
      "url": "https://ejemplo.co", "ruta": "C:\\trabajo\\portafolio", "imagen": "img/portafolio.png", "peso": 9 }
  ],
  "enlaces": [ { "de": "portafolio", "a": "p1", "tipo": "sirve a" } ]
}
```

| Campo | Obligatorio | Qué es |
|---|---|---|
| `titulo` | no | Título grande de la página. Unas 4 palabras. |
| `persona.nombre`, `persona.rol` | sí | Quién va en el centro. El rol sale debajo del nombre. |
| `nodos[].id` | sí | Texto único, sin espacios. |
| `nodos[].tipo` | sí | `persona`, `prioridad`, `proyecto`, `skill`, `agente`, `decision`, `aprendizaje` o `herramienta`. Otro valor frena la construcción. |
| `nodos[].nombre` | sí | Rótulo de la neurona. Hasta 4 palabras en proyectos y prioridades. |
| `nodos[].frase` | no | Una o dos frases para la tarjeta. |
| `nodos[].url` | no | Lo que abre el botón "Abrir". Solo `http://`, `https://` o `file://`. |
| `nodos[].ruta` | no | Archivo o carpeta local. Si no hay `url`, "Abrir" la usa como `file:///`. |
| `nodos[].imagen` | no | Ruta relativa al JSON (png, jpg, webp, svg). Se copia a `salida/img/`. Mejor 16:9. |
| `nodos[].peso` | no | De 1 a 10 (5 si falta). Más peso, neurona más grande. Desde 8 es proyecto estrella. |
| `nodos[].nivel` | no | `2` manda la neurona al segundo plano: más pequeña, y solo en 3D. Las herramientas también salen solo en 3D. |
| `enlaces[].de`, `enlaces[].a` | sí | Dos `id` que existan. Un enlace roto se ignora con aviso. |
| `enlaces[].tipo` | no | Verbo corto: "sirve a", "construyó", "usa". |
| `nota` | no | Una línea bajo el título. Si falta y la red es pequeña (10 neuronas o menos sin contar skills, agentes ni herramientas), sale una que explica qué se ve y cómo crece. Con `""` no sale nada. |
| `recorrido`, `paso` | no | Lista de `id` para la barra espaciadora (si falta: proyectos de mayor a menor peso) y segundos por parada (8 si falta). |
| `ideas` | no | Solo 3D. Ejemplos que se ofrecen al crear una idea con la tecla `N`. Si falta, salen tres neutros. |
| `temas` | no | Solo 3D. Palabras por `id` (`{ "portafolio": ["marca", "logo"] }`) para que una idea nueva se una a lo que se le parece aunque no comparta el nombre. |
| `modelos` | no | Solo 3D. Carpeta con modelos propios en GLB (ver abajo). Si falta, busca `modelos/` al lado del JSON. |

## Reglas para quien genera el archivo
1. La persona puede ir como un nodo de tipo `persona` o no ir. Si no va, se crea sola con el id `yo` y los enlaces pueden apuntar a `yo`.
2. Un nodo sin enlaces se conecta solo a la persona. No hace falta escribir ese enlace.
3. Enlaza cada proyecto con la prioridad a la que sirve y cada agente con lo que hizo: quedan dibujados cerca.
4. Las teclas 1 a 9 van a los 9 proyectos de mayor peso. Deja 3 o 4 estrellas, no todas.
5. Tamaño cómodo: 3 prioridades, 14 proyectos, 24 skills, 8 agentes, 4 decisiones y 4 aprendizajes. Los rótulos de skills solo se leen al filtrar o con el cursor: lo importante va en proyectos y prioridades.
6. Una `url` que apunta a este computador (`127.0.0.1` o `localhost`) es una demo local: la tarjeta revisa si su servidor está encendido y lo dice antes de abrir.
7. Una red pequeña (hasta 8 proyectos) se dibuja compacta y más grande; no hace falta rellenar con neuronas de adorno.
8. En 3D, una skill sin proyecto (un Atajo nuevo tiene casi todas así) entra a una corona pareja alrededor. Enlázala con el proyecto donde se usa y se va a vivir a su lado.
9. Nada de claves, cifras de plata ni datos de clientes: todo lo del JSON queda a la vista en el HTML y la página se proyecta.

## Modelos propios (opcional)

El cerebro y las neuronas del kit salen de código. Si tienes tus propios modelos 3D, ponlos en `red/modelos/` (fuera de git) y la próxima vez que corras `/red` los usa:

| Archivo | Qué reemplaza | Cómo debe venir |
|---|---|---|
| `cerebro.glb` | La corteza de la entrada | Una sola malla. El lado más largo es de frente a nuca. |
| `neuronas/*.glb` | El cuerpo de las neuronas principales, por turnos | Una sola malla con el soma en el origen y radio 1. |
| `boton.glb` | El botón al final de cada conexión | Una sola malla. |

Van dentro de la página: revisa que la licencia de cada modelo te deje compartirla antes de enviarla. Si uno no se puede leer, esa pieza sale por código.
