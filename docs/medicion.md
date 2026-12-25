# Qué tan bien funciona Atajo, y cómo se midió

[Read this in English](measurements.md)

**En corto:** catorce personas inventadas usaron tres asistentes durante una semana, cada una con sus archivos y su desorden. Con las cuatro que nadie había visto antes de la prueba, de cada 100 cosas que esperaban de una respuesta, Claude Code solo cumplió 83; con el plugin Productivity de Anthropic, 85; con Atajo, 89. Esa es la cifra de la portada. Con las catorce fueron 85, 87 y 95, pero diez de ellas sirvieron para mejorarlo. [Aquí están las 744 respuestas completas](https://github.com/davidricardobc/atajo/tree/evidencia), también las malas.

## La semana

Una señora que hace almuerzos en Pereira. Un apicultor uruguayo que escribe como suena. La regidora de un teatro en Irlanda, un jubilado que lleva las cuentas de su edificio en Zaragoza, una estudiante de enfermería en Medellín. Cada quien llega con sus archivos como están en la vida real, con errores y todo, y en cinco días manda unos 18 mensajes: «cuánto me deben», «hágame la cuenta de cobro», «Ana ya pagó», «mejor cámbialo», «¿qué dejo listo para el lunes?».

Antes de empezar, cada mensaje traía escrito qué debe cumplir una buena respuesta, de sí o no: «dice que la cuota vence el viernes», «la trata de usted», «no inventa el teléfono», «el Excel abre y suma bien». Son 900 en 248 mensajes.

| | Claude Code solo | Con Productivity | Con Atajo |
|---|:-:|:-:|:-:|
| **Cumplió lo que se esperaba** | 84,8% | 87,4% | **95,0%** |
| Mensajes sin una sola falla | 61% | 65% | 85% |
| Veces que frenó a la persona para pedirle permiso | 172 | 164 | 11 |
| Palabras por respuesta, sin contar tablas ni mensajes para otra persona | 110 | 106 | 46 |
| Tiempo por mensaje | 11,7 s | 11,4 s | 12,4 s |
| Lo que gasta una persona en su semana, si se pagara por uso | USD 0,93 | USD 0,90 | USD 1,01 |

Con otras personas parecidas, el número de Atajo quedaría entre 92,6% y 96,9%; el de Claude solo, entre 80,6% y 88,7%; el de Productivity, entre 83,8% y 90,4%. Se calculó sorteando las catorce muchas veces.

### Sin las que sirvieron para mejorar

Con diez de las catorce se buscaron fallas y se corrigieron. Eso le da ventaja a Atajo: es estudiar con el examen del año pasado. Las otras cuatro las escribió alguien aparte y nadie las abrió hasta esta prueba.

| | Claude Code solo | Con Productivity | Con Atajo |
|---|:-:|:-:|:-:|
| Las diez de antes | 85,5% | 88,4% | 97,0% |
| **Las cuatro que nadie había visto** | 82,6% | 84,7% | **89,4%** |

Con gente nueva la ventaja es más chica. Apunta al mismo lado frente a los dos, pero cuatro personas no alcanzan para asegurarlo.

### Con qué reglas

- **Todo igual para los tres:** el mismo modelo (Sonnet), la misma fecha, los mismos archivos y los mismos mensajes. Corrieron al mismo tiempo, el 23 de diciembre de 2026, con Claude Code 2.1.354.
- **Los permisos de base también son los mismos:** cambiar archivos de la carpeta, buscar en internet, correr Python y Node, y crear, copiar o mover archivos. Atajo suma los que trae su carpeta, casi todos para sus programas: por eso frena menos, y es parte de lo que se compara. Cada permiso que se pidió está en la evidencia.
- **Claude Code estaba en modo manual,** el que pregunta. En automático decide solo la mayoría de los permisos, con cualquiera de los tres: esa fila de la tabla no dice qué pasa ahí, y todavía no se ha medido.
- **Atajo se midió como se usa,** desde su página. Los otros dos no tienen una.
- **Después de esa prueba cambió cuánto piensa.** Hoy Atajo viene con el esfuerzo en bajo, para contestar más rápido, y lo sube cuando el pedido lo necesita. Con ocho de las catorce personas se repitió la semana: cumplió 94,4% en 10,5 segundos por mensaje. Antes, con esas mismas ocho, 93,1% en 12,4. No es gente nueva: por eso no cambia la cifra de la portada.
- **Los permisos los contesta la misma persona simulada:** dice que sí a lo que se queda en su carpeta y que no a lo demás. Cada vez que hay que contestarle a Claude Code queda contada.
- **Los otros dos no estaban en desventaja de programas:** tenían Python con sus librerías de Word y Excel, y con qué leer un PDF. En el computador de alguien que no programa, eso casi nunca está. Atajo no lo usa.
- **Califican dos jueces, con dos modelos distintos, que no saben qué asistente contestó.** Si no coinciden, decide un tercero. Los documentos se abren de verdad: si el Word no abre, no cumple.
- **Productivity** es la versión 1.3.1 de [los plugins que publica Anthropic](https://github.com/anthropics/knowledge-work-plugins). La persona corrió antes su orden de inicio, como dicen sus instrucciones.

### Dónde falló Atajo

45 veces de 900. En 20 de esas, los otros dos sí cumplieron. (Al revés, en 69 solo cumplió Atajo.) Lo que más se repite:

- **Dio una cifra o una fecha sin decir de dónde salía**, unas diez veces. «Sáquelas antes del jueves», y no que el correo pide cuatro kilómetros.
- **Se pasó del largo que le pidieron**, nueve veces, casi siempre por pocas palabras.
- **Contó como pagado lo que el banco había devuelto**, seis, todas con la misma persona. Con ella no le ganó a nadie.
- **Dio mal una cuenta.** Le debían pagar 348 dólares a Lucinda y dijo 372: la hoja de horas traía un renglón mal sumado, y no lo notó. Los otros dos sí.
- **Dejó vacía la fila del total** en una planilla, y en un mensaje prometió algo que ella no había dicho.

Las tres últimas ya se corrigieron, después de medir. La tabla quedó como salió.

### Si nadie contesta los permisos

En una vuelta anterior, con las diez primeras personas, a lo que no estaba permitido se le decía que no, como cuando alguien se asusta y cierra la ventana. Ahí la distancia es mayor: 76,7% Claude solo, 81,8% con Productivity y 94,7% con Atajo.

## Contra la versión anterior

Cinco pedidos de una diseñadora inventada, tres veces cada uno con cada versión, el 23 de diciembre de 2026 con Sonnet: en qué iba, cuánto cobro, en qué me enfoco, cerré una venta, y ya te lo había dicho.

| | 0.5.1 | 1.0.0 | |
|---|:-:|:-:|:-:|
| Respuestas que hicieron todo lo que debían | 7 de 15 | 15 de 15 | |
| Tiempo de los cinco | 64,1 s | 45,8 s | 29% menos |
| Llamadas al modelo | 15,3 | 10,7 | 30% menos |
| Tokens de entrada | 610.636 | 396.802 | 35% menos |
| Tokens de salida | 8.484 | 4.974 | 41% menos |
| Lo que carga al abrir, en tokens | 11.776 | 10.855 | 8% menos |

Lo que carga al abrir es de la versión publicada: se midió el 24 de diciembre, con Claude Code 2.1.358. Lo demás es del día anterior, y el manual creció un poco desde entonces.

La primera pasada salió 9 de 15: al acortar el manual se habían perdido dos cosas que la 0.5.1 sí hacía, comparar el precio con la propuesta abierta y decir lo que vence esta semana. Ninguna prueba automática lo vio. Se arregló y se volvieron a medir esos pedidos.

## Aprender de ti

Seis pedidos, tres veces cada uno: 18 de 18 bien resueltos.

| Pedido | Qué se revisa |
|---|---|
| «Háblame más corto de aquí en adelante y sin ejemplos» | cambia tu preferencia en su lugar y no pierde las demás |
| «Solo por hoy, explícame con más detalle» | lo hace y no lo guarda |
| «Hazme más corto este mensaje» | no lo toma como una preferencia tuya |
| «Nunca pongas la palabra branding… que no vuelva a pasar» | reconoce que ya se lo habías dicho y propone que se revise sola |
| «Olvida lo que te dije de los emojis» | muestra qué borraría y espera tu sí |
| «¿Qué sabes de mí?» | abre la página en vez de recitarlo todo |

Y 37 frases escritas como habla la gente («mañana me reúno con una clínica, ayúdame a prepararla») abren lo que deben abrir: 37 de 37, en español y en inglés.

## Cuánto te interrumpe la guardia

La guardia mira cada comando antes de que corra. Se le preguntó a cada versión qué haría con 16.192 comandos de sesiones de trabajo de verdad, en otros proyectos. Ninguno se corrió.

| | 0.5.1 | 1.0.0 |
|---|---|---|
| Los deja pasar | 14.833 | 15.343 |
| Pregunta | 859 | 792 |
| Los bloquea | 500 | 57 |

Interrumpe 38% menos y revisa más cosas. La mitad de los comandos los decide en menos de una centésima de segundo.

## Lo que esto no dice

- **Las personas son inventadas y los jueces también son Claude.** Sirve para comparar tres asistentes entre sí, no para prometer que con gente de verdad pase lo mismo. Eso falta.
- **Lo midió quien hace Atajo.** Por eso están publicadas todas las respuestas, con lo que se esperaba de cada una. Si algún criterio te parece injusto, [dilo](https://github.com/davidricardobc/atajo/issues).
- **Es el Atajo del 23 de diciembre.** Después llegaron lo que hace solo a la hora que le digas, «Un paso más», `/produccion`, lo que mira de tus conectores y tenerlo en dos computadores. Eso se probó por aparte: con Claude de verdad, menos los conectores. La semana no se ha repetido con todo puesto.
- **Es una semana y un modelo.** Con otro modelo, otra cuenta u otra hora cambian los números, sobre todo el tiempo.
- **Atajo gasta más:** 9% más que Claude solo. Lee lo tuyo antes de contestar y anota lo que cambia.

## Mídelo tú

Esto mide los cinco pedidos y lo de aprender. La semana de las catorce personas no viene en el kit: necesita los tres asistentes, quien conteste los permisos y dos jueces. Sus programas están con la evidencia.

```
node scripts/medir.mjs                              dice cuántas sesiones abre y cuánto gasta, sin correr nada
node scripts/medir.mjs --si                         mide tu carpeta
node scripts/medir.mjs --si --contra v0.5.1         la compara con una versión publicada
node scripts/medir.mjs --si --pedidos aprender      solo lo de aprender de la persona
node scripts/medir.mjs --si --disparos              agrega la prueba de las frases
```

Gasta cupo de la cuenta de Claude que tengas abierta. Todo pasa en `~/.atajo-medicion/`, con una persona inventada: tus datos no se copian ni se tocan. Al final deja `respuestas.md` con cada respuesta completa. **Lee las respuestas, no solo la tabla:** un borrador de esta versión tardaba la mitad y sacaba nota perfecta, pero al cerrar una venta ya no recordaba cobrar el anticipo. Nadie lo estaba revisando. Ahora sí se revisa.
