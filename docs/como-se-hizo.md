# Cómo se hizo

[Read it in English](how-it-was-built.md)

Atajo lo hizo una persona, con Claude Code. Aquí está quién hizo qué, para que no te toque adivinarlo.

## Quién escribió el código

Claude, casi todo, y cada commit lo dice en su último renglón. David Bajonero decidió qué tenía que hacer, qué no puede hacer nunca y cuándo estaba listo. Trabajó en una sola conversación larga, no en un editor.

No lo ha leído todo, y ninguna otra persona tampoco: son más de 50.000 líneas, sin contar las pruebas. Por eso buena parte del trabajo se fue en comprobaciones que no dependen de creerle a quien escribió el código. De eso trata el resto de esta página.

La 1.0.0 salió en un solo commit, así que sus pasos no son públicos. Desde la 1.1.0 la historia es la de verdad, commit por commit.

## Lo que decidió David

- **Si un cambio falla, se arregla y se intenta otra vez.** El primer diseño quitaba el cambio y se detenía a esperar. Él lo volteó: el cambio vuelve a Claude con lo que contestó la copia, tiene tres intentos, y el resto de la lista sigue.
- **Hay cosas que no se firman.** Pagar, leer claves y escribirle a un cliente se quedan con la persona, diga lo que diga la lista. Borrar datos espera su propio sí. Escribirle a tu equipo sí se puede firmar, porque ahí se resuelven dudas.
- **Producción sana antes, durante y después.** De ahí salió el ensayo en una copia: lo que falle, que falle allá.
- **Un solo Atajo, no dos.** No hay una edición para ingenieros. Quien empieza con sus cuentas ya tiene ahí el camino a producción, para el día que lo quiera.
- **89 contra 83 no va en la portada.** Era el resultado de la 1.0 contra Claude Code solo, sobre 100. Lo quitó porque una diferencia así no es razón para cambiarse. Sigue en [la medición](medicion.md).
- **Una oportunidad, no una presión.** Atajo puede proponer una meta más grande. No te persigue con ella.

## Cómo se comprobó

- **Los exámenes los escribieron otros.** Agentes de Claude que nunca habían visto Atajo escribieron los casos y lo que debía cumplir una buena respuesta, antes de correr nada. Un caso usado se marca como usado, y lo que se construye después se mide con casos nuevos.
- **Quien califica no sabe de quién es la respuesta.** Los que califican también son Claude. Las respuestas de [la comparación con catorce personas](https://github.com/davidricardobc/atajo/tree/evidencia) son públicas, así que esas las puedes calificar tú.
- **El código que publica se prueba con una tienda pequeña,** con su repositorio, su servidor y su copia, y las pruebas le pasan cambios malos a propósito.
- **Partir la guardia no cambió ninguna respuesta.** Era un archivo de 1.400 líneas y hoy son ocho. A la vieja y a la nueva se les preguntó lo mismo, con 16.192 comandos de trabajo de verdad incluidos, y se comparó lo que contestaron palabra por palabra: 123.510 comparaciones y ninguna diferencia.
- **Otros dos agentes lo leyeron todo sin contexto,** uno como el ingeniero que entrevistaría a David y otro como quien firmaría la oferta. Esta página existe porque los dos la pidieron.

Ninguna persona de afuera ha revisado el código todavía, y nadie independiente ha hecho una revisión de seguridad. Si haces alguna de las dos, [abre un issue](https://github.com/davidricardobc/atajo/issues).

## Lo que salió mal en el camino

- **Se saltó su propia firma, siete veces.** En las primeras pruebas publicó sin mostrar la lista para firmar en cinco proyectos de seis: salen en vivo con un programa propio, y la guardia solo conocía las herramientas de siempre. Después, una vez porque no reconoció una despedida y otra porque a su lista le faltaba una frase. Con el último arreglo dejó de leer frases. Aun así, una vez pidió un permiso suelto en vez de mostrar la lista, porque contó dos cambios como uno. Ahora la guardia le dice que los cuente primero.
- **El revisor vio un problema y a la dueña no se lo contó nadie.** En el examen del vivero, con Enter ya no salía el pedido. El revisor lo apuntó como un detalle y el cambio salió. Ahora un problema así devuelve el cambio, y lo que no lo frena se cuenta al final.
- **La guardia estorbaba.** Al pasarle 16.192 comandos de trabajo de verdad, la 0.5.1 frenaba 500. La mayoría tenía un `*` inofensivo que tomaba por un archivo de claves. Con los mismos comandos, hoy frena 60.

[Cómo se midió cada uno](medicion.md), y los que no están arreglados.

## Lo que sigue

- Leer y escribir documentos ocupa buena parte del código y merece su propio paquete.
- El modo de PR necesita una organización de verdad en GitHub, con ramas protegidas y gente que diga que no.

[La arquitectura](arquitectura.md) tiene el diseño por dentro. Si estás contratando: [lo que David ha llevado a producción y lo que no](https://davidbajonero.com/es/contratar/).
