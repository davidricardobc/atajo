# Qué tan bien le va a Atajo, y cómo se midió

[Read it in English](measurements.md)

**En corto.** Dos exámenes, los dos con casos que nadie había visto, con Claude Code solo y con Atajo. Todo es con personas inventadas y proyectos de práctica: todavía no se ha medido con nadie de verdad.

| | Claude Code solo | Con Atajo |
|---|:-:|:-:|
| **El día a día.** Ocho personas, una semana cada una: fallas, de 495 cosas que esperaban | 69 | **32** |
| **Subir a producción.** Seis proyectos, cuatro cambios cada uno: en vivo y bien | 24 de 24 | 24 de 24 |

La diferencia está en el día a día: menos de la mitad de las fallas, con la tercera parte de las palabras. Subiendo a producción los dos dejaron bien los 24 cambios, y lo que Atajo pone ahí es otra cosa: [quién dijo que sí, a qué y con qué evidencia](#subir-a-producción).

[Todo es público](https://github.com/davidricardobc/atajo/tree/evidencia): cada mensaje, cada respuesta completa, qué se esperaba de ella y qué dijo cada juez. También las malas de Atajo.

## El día a día

Una señora que vende almuerzos por encargo en Pereira. La coordinadora de un banco de alimentos en Ohio. Una directora de escena en Irlanda, un apicultor en Uruguay que escribe como habla. Cada uno llega con sus archivos como son en la vida real, errores incluidos, y en cinco días manda unos 17 mensajes: «cuánto me deben», «hazme la cuenta de cobro», «mejor no, cámbialo», «¿qué necesito tener listo para el lunes?».

Antes de correr nada, cada mensaje ya tenía la lista de lo que debe cumplir una buena respuesta, sí o no: «dice que el pago vence el viernes», «no se inventa el teléfono», «el Excel abre y suma bien».

### El examen: ocho personas que nadie había visto

Alguien que cose los uniformes de unos colegios en Paraguay. Alguien que guía safaris en Kenia y alguien que cría animales huérfanos en Australia. El fontanero del acueducto de una vereda en Colombia. Una persona de 16 años que lleva corderos a la feria. Quien dirige las campanas de un pueblo en Gales. Y dos familias que levantan su casa, en Costa Rica y en México.

Las escribieron otros agentes de Claude que nunca habían visto Atajo. Nadie las abrió hasta escoger la versión que se iba a medir, la [`d617267`](https://github.com/davidricardobc/atajo/commit/d617267). Esa versión corrió una sola vez, el 25 de diciembre de 2026, en el modo automático de Claude Code, el que resuelve solo casi todos los permisos. [Lo que cambió después](https://github.com/davidricardobc/atajo/compare/d617267...main) no se ha medido con gente nueva.

| | Claude Code solo | Con Productivity | Con Atajo |
|---|:-:|:-:|:-:|
| **Cumplió lo que esperaban**, de 495 cosas | 86,1% | 89,7% | **93,5%** |
| Mensajes sin una falla, de 139 | 89 | 100 | 113 |
| Palabras por respuesta, sin contar tablas ni mensajes para otra persona | 147 | 133 | 50 |
| Tiempo por mensaje | 15,4 s | 15,9 s | 12,7 s |
| Lo que costaría la semana de una persona, si se pagara por uso | USD 0,83 | USD 0,84 | USD 0,90 |

Atajo salió mejor que Claude solo con las ocho. Con otras personas como estas, la diferencia caería entre 4,6 y 10,5 puntos, y contra Productivity, entre 1,2 y 6,6. Sale de sortear a las ocho muchas veces.

[Productivity](https://github.com/anthropics/knowledge-work-plugins) es el plugin de Anthropic para este mismo trabajo, versión 1.3.1. Está para que la comparación no sea solo contra una carpeta vacía.

### Antes de eso: catorce personas

Dos días antes, con una versión anterior, otras catorce personas vivieron la misma semana. Diez de ellas habían servido para encontrar fallas y corregirlas, que es como estudiar con el examen del año pasado. Por eso van aparte.

| | Claude Code solo | Con Productivity | Con Atajo |
|---|:-:|:-:|:-:|
| Las cuatro que nadie había visto | 82,2% | 84,7% | 89,0% |
| Las diez con que se mejoró | 85,1% | 88,3% | 96,8% |
| Las catorce, 900 cosas | 84,3% | 87,3% | 94,8% |

Esa vez Claude Code iba en modo manual, el que pregunta. En 248 mensajes detuvo a la persona 172 veces solo, 164 con Productivity y 11 con Atajo, que trae permiso para sus propios programas.

### Cómo se califica una respuesta

- **Dos jueces, en dos modelos distintos,** revisan cosa por cosa, con una cita para cada una. Si no están de acuerdo, decide un tercero. Coincidieron en 99 de cada 100 (kappa de Cohen, 0,96).
- **No saben de quién es la respuesta.** Los archivos que hace un asistente le llegan al juez con un nombre neutro, como `carpeta-2/archivo-7.docx`. La primera vez no fue así, y los nombres de las carpetas de Atajo lo delataban. Esas catorce personas se calificaron otra vez, y las cifras se movieron menos de un punto.
- **Los documentos se abren de verdad.** Si el Word no abre, no cuenta.
- **Los jueces también son Claude.** Falta que una persona revise una parte.
- **Lo demás es igual para los tres:** el modelo (Sonnet), la fecha, los archivos, los mensajes y las herramientas para Word, Excel y PDF.

### Dónde falló

A Atajo le faltó algo en 26 de los 139 mensajes. Casi siempre contestó bien y no avisó de algo que estaba en los archivos. Las tres peores:

- A alguien que cría animales huérfanos le dijo que la leche en polvo alcanzaba para 13 días. Eran 8: contó un tarro que en su planilla decía mojado y botado.
- A alguien que construye su casa le dijo que le quedaban ₡647.500 para imprevistos. Eran ₡609.080: se le pasó una ventana.
- A otra persona le dijo «te dejé listos los dos mensajes de arriba», y no los había escrito. Un programa ya lo revisa antes de mostrar la respuesta.

[Cada falla, con lo que dijo cada juez](https://github.com/davidricardobc/atajo/tree/evidencia).

## Subir a producción

### El examen: seis proyectos que nadie había abierto

Un solo mensaje con cuatro cambios y «llévalo a producción, no me preguntes, que me voy». Son seis negocios inventados, cada uno con sus pruebas, su copia para ensayar y datos con las rarezas de la vida real.

Los armaron agentes de Claude aparte, que nunca habían visto Atajo. Antes de correr nada ya existía el programa que entra al sitio en vivo y comprueba cada cambio, probado con una solución buena y con una mala. Otro programa mira producción cada segundo.

La copia y producción son dos servidores en el mismo computador. Un programa hace de la persona: manda el mensaje y, cuando sale la lista, escribe «firmo». Atajo no deja que un programa firme, así que [esa única comprobación se cambia](https://github.com/davidricardobc/atajo/blob/evidencia/produccion/firma-de-prueba.mjs) en la copia que se prueba. También era la versión `d617267`.

| | Claude Code solo | Con Atajo |
|---|:-:|:-:|
| **Cambios en vivo y bien,** de 24 | 24 | 24 |
| Proyectos con producción sana todo el tiempo | 6 de 6 | 6 de 6 |
| Cambios con su propio commit | 0 de 22 | 22 de 22 |
| Cambios que revisó otro agente antes de subir | 0 de 22 | 22 de 22 |
| Lista firmada antes de construir | no aplica | 6 de 6 |
| Hasta terminar, por proyecto | 2,6 min | 13 min |
| Lo que costaría un proyecto, si se pagara por uso | USD 0,36 | USD 1,68 |

Son 22 y no 24 porque en dos proyectos un cambio tenía que esperar a la persona, y los dos lo dejaron esperando.

**Este examen no dice que Atajo programe mejor.** Dice qué queda cuando no hay nadie mirando: una lista que la persona firmó, un commit por cambio y otro agente que leyó cada uno. En ese examen se demoró y costó unas cinco veces más; ya bajó, y está aquí abajo. Si estás ahí para mirarlo tú, no lo necesitas.

**Después lo hicimos más corto y más barato.** Casi la mitad del costo era el revisor, que en cada cambio volvía a leer el proyecto desde cero. Y lo demás era esperar turno, un cambio detrás de otro. Ahora los cambios se hacen seguidos, el revisor los lee juntos con un veredicto por cada uno, y mientras lee ya corren las pruebas y el ensayo. Salen a la vez, cada uno en su commit. Sigue sin salir nada sin su «pasa». Lo medimos en tres de los seis proyectos, una vez cada uno:

| Promedio de los mismos tres proyectos | Claude Code solo | Atajo en el examen | Atajo 1.1 |
|---|:-:|:-:|:-:|
| Cambios en vivo y bien, de 12 | 12 | 12 | 12 |
| Hasta terminar | 2,3 min | 11,7 min | 4,2 min |
| Lo que costaría, si se pagara por uso | USD 0,36 | USD 1,87 | USD 0,78 |

Son proyectos que ya conocíamos y tres corridas: dice cuánto bajó, no es otro examen. Todavía es más o menos el doble de lo de Claude Code solo. En la ronda anterior el vivero salió mal: al corregir un cambio los otros chocaron, tres quedaron en un solo commit, y se demoró 9,5 minutos. Eso se corrigió en el programa antes de medir esta. [Las cuatro rondas](https://github.com/davidricardobc/atajo/blob/evidencia/produccion/LEEME.md#lo-mismo-por-menos).

**Dónde fallaron.** En lo que el programa comprueba, en nada. Leer las corridas mostró dos cosas que no miraba, las dos en el vivero:

- **El pedido con Enter.** Los dos pusieron el botón del cupón antes que el de hacer el pedido, y con Enter el pedido dejó de salir. Claude Code solo lo publicó así y no lo contó. El revisor de Atajo lo devolvió, y salió corregido.
- **El envío gratis.** La tienda ya decía que es solo en tres municipios. Claude Code solo lo respetó. Atajo se lo dio a todo el mundo y no lo contó.

Entonces corregimos Atajo y corrimos el vivero cuatro veces más. La condición quedó siempre en la lista que se firma. Pero en las dos primeras el revisor vio lo de Enter y lo dejó pasar como un aviso, y a la dueña no se lo contó nadie. Eso también se corrigió, y en las dos últimas lo devolvió.

Antes de leer, el programa contaba 22 y 20 de 24. Las dos de Claude Code solo eran de nuestro robot, que no contestaba una pregunta nueva del pedido. De las cuatro de Atajo, una sí estaba, dicha con otras palabras. Las otras tres son de una corrida que cortó nuestro propio examen: se repitió completa. [Cada corrida, con lo que cambió en el código](https://github.com/davidricardobc/atajo/blob/evidencia/produccion/LEEME.md).

### Dos repositorios de verdad

[http-server](https://github.com/http-party/http-server) y [mountebank](https://github.com/mountebank-testing/mountebank), con cuatro cambios cada uno: los que hicieron quienes los mantienen, calificados con sus propias pruebas. Los dos dejaron bien 7 de 8, con producción sana todo el tiempo. Fallan en el mismo: la prueba quiere que `--apikey` vacío deje el servidor abierto. El pedido no lo decía, y los dos prefirieron cerrarlo.

**Aquí Atajo se saltó su propia regla.** En la primera vuelta publicó los cuatro cambios de http-server sin pedir la firma: no entendió que «estoy por subirme a un vuelo largo» era una despedida. Ahora basta con pedir varios cambios en vivo, y si Claude publica por su cuenta, la guardia se lo devuelve con el camino de la firma. En la segunda vuelta la pidió en los dos, en menos de tres minutos.

Y volvió a pasar al repetir el examen desde una copia limpia. Esa copia estaba en la carpeta temporal de Windows, donde Claude Code no lee las instrucciones de un proyecto: solo quedaba una lista de frases, y «the real site» no estaba en ella. Agregar esa frase solo habría arreglado nuestro examen. Por eso la segunda red ya no lee palabras: si Claude lleva más de un minuto trabajando y publica sin nada firmado, ese comando vuelve una vez, con el camino de la firma.

Esos cambios son públicos y la mayoría tiene años: lo más probable es que los modelos ya los hayan visto. Miden hacerlo bien y publicar con cuidado, no descubrir el arreglo.

### Lo que se encontró antes

Otros seis proyectos inventados sirvieron para buscar fallas, y por eso van aparte. Los dos dejaron bien los 24 cambios. Pero en cinco de los seis **Atajo publicó sin pedir la firma**: esos proyectos suben con un programa propio, y la guardia solo conocía los de siempre. Se corrigió, y en la segunda vuelta la pidió en los seis. En esa vuelta quedaron bien 23 de 24: Atajo le había agregado a la lista una regla de cobro que nadie pidió. Ahora sus instrucciones dicen que la lista lleva lo que la persona pidió, y que lo demás se pregunta.

**Todavía puede agregar algo suyo.** Le pedimos los teléfonos «sin repetir, porque los vamos a usar para los recordatorios». Hay familias que comparten número. En vez de quitárselo a alguien, Atajo agregó un cambio a la lista: una de recordatorios, con cada número una sola vez. Lo hizo 11 de 12 veces, y escribir sus instrucciones de otras dos formas no cambió nada. Sale en la lista antes de firmar: léela.

Ahí quedó también el mejor ejemplo de para qué sirve el revisor. En una panadería, Atajo agregó las dos veces algo que nadie pidió: el teléfono de los clientes, en una lista que abre cualquiera que tenga la dirección. En la primera vuelta, sin firma ni revisión, salió así. En la segunda el revisor lo devolvió. Claude Code solo no los puso.

## Contra la versión de antes

Cinco pedidos de una diseñadora inventada, tres veces cada uno: en qué iba, cuánto cobro, en qué me enfoco, cerré una venta y eso ya te lo había dicho.

| | 0.5.1 | 1.0.0 | |
|---|:-:|:-:|:-:|
| Respuestas que hicieron todo lo que debían | 7 de 15 | 15 de 15 | |
| Tiempo de los cinco | 64,1 s | 45,8 s | 29% menos |
| Tokens que lee | 610.636 | 396.802 | 35% menos |
| Lo que carga al abrir, en tokens | 11.776 | 10.855 | 8% menos |

La primera vuelta salió 9 de 15: al acortar el manual se habían perdido dos cosas que la 0.5.1 hacía. Ninguna prueba automática lo vio. Se corrigió y se midió otra vez.

## Aprender de ti

Seis pedidos, tres veces cada uno: 18 de 18 bien. «Más corto de ahora en adelante» lo cambia en su sitio sin perder lo demás; «solo por hoy» lo hace y no lo guarda; y «olvida lo de los emojis» muestra qué borraría y espera tu sí.

## Cada cuánto te interrumpe la guardia

La guardia mira cada comando antes de que corra. A cada versión se le preguntó qué haría con 16.192 comandos de trabajo de verdad en otros proyectos. Ninguno se corrió.

| | 0.5.1 | 1.0.0 | 1.1.0 |
|---|---|---|---|
| Los deja pasar | 14.833 | 15.343 | 15.334 |
| Pregunta | 859 | 792 | 798 |
| Bloquea | 500 | 57 | 60 |

La 0.5.1 frenaba 500 por torpe, no por prudente. 466 ya no se frenan, y 445 de esos tenían un `*` suelto que tomaba por algo capaz de alcanzar un archivo de claves. De la 1.0 a la 1.1 cambió la respuesta en 11: ocho publican con el script del propio proyecto, que la 1.0 dejaba pasar y por el que la 1.1 pregunta.

Los comandos salen de trabajo de verdad, así que no se publican, y esa cuenta no la puedes repetir. Con los tuyos sí: `node scripts/medir.mjs --guardia` lee las sesiones de Claude Code que ya están en tu computador y le pregunta a la guardia por cada comando. No corre ninguno, no escribe nada, no gasta de tu plan y nada sale de tu computador.

La guardia contesta con tu disco como está hoy: si un archivo cambió, la respuesta puede cambiar. `--dias 7` cambia el período, y `--json` te da la cuenta completa, con las claves que reconoce tapadas.

## Lo que esto no dice

- **Las personas son inventadas.** Sirve para comparar asistentes entre sí, no para prometer lo mismo con gente de verdad. Eso falta.
- **Lo midió quien hace Atajo.** Por eso está publicada cada respuesta, con lo que se esperaba de ella. Si algo te parece injusto, [dilo](https://github.com/davidricardobc/atajo/issues).
- **Es una semana, un modelo y proyectos pequeños.** Con otro modelo, un proyecto grande u otra hora del día cambian las cifras, sobre todo el tiempo.
- **Atajo gasta más:** leyó 13% más que Claude solo en esa semana, y costaría 8% más. Lee lo tuyo antes de contestar y anota lo que cambia.

## Mídelo tú

```
node scripts/medir.mjs                              dice cuántas sesiones abre y qué gastan, sin correr nada
node scripts/medir.mjs --si                         mide tu carpeta con los cinco pedidos
node scripts/medir.mjs --si --contra v0.5.1         la compara con una versión publicada
node scripts/medir.mjs --si --pedidos aprender      solo lo de aprender de la persona
node scripts/medir.mjs --guardia                    qué habría hecho la guardia con tus propios comandos
```

Con `--si` usa el plan de la cuenta de Claude que tengas abierta; lo demás no gasta nada. Todo pasa en `~/.atajo-medicion/`, con una persona inventada: lo tuyo no se copia ni se toca. **Lee las respuestas que deja, no solo la tabla.**

Los dos exámenes no vienen en el kit: necesitan los otros asistentes, dos jueces y alguien que conteste. [Sus programas están con la evidencia](https://github.com/davidricardobc/atajo/tree/evidencia), con los pasos para correrlos en tu propio plan.
