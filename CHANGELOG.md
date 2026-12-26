# Cambios

[In English, by version](https://github.com/davidricardobc/atajo/releases)

Formato: una sección por versión, lo más nuevo arriba. Fechas en AAAA-MM-DD.

## 1.1.0 · 2026-12-26

En corto: sirve para estudiar, cada cambio se ensaya en una copia, si le dices dónde, antes de tocar producción, y en un equipo llega como un PR. Tu «firmo» ahora se comprueba en la conversación.

### Lo que vas a notar

- **Estudia con lo tuyo (`/estudiar`, nueva).** «Tengo parcial el viernes, hazme preguntas de esto»: salen de tus apuntes, tus diapositivas o la clase grabada (en Windows y Linux), cada una con el renglón de donde salió, y vuelven el día que toca hasta el examen. Practicas en una página de tu computador, una pregunta a la vez, sin gastar de tu plan. Lo que no aparece en tu material no entra.
- **Una página nueva**, con tres ejemplos completos: quien vende, quien programa y quien estudia. Y el README sale en inglés, con el español a un clic.
- Lee las tablas de una presentación, cada fila en su renglón.
- Si te dice «el mensaje de arriba», el mensaje está. Un programa lo revisa antes de mostrarte la respuesta.
- Hablando de vos, la página ya no dice «no se volvé a hacer».
- En Windows, un cambio que empieza con «/», como «/precios carga más rápido», ya no llega con la ruta de Git pegada.

### Para quien programa

- **Cada cambio se ensaya en una copia**, si le dices dónde, con los datos que tú digas, y ahí tiene que contestar lo mismo que producción. Lo que falla, falla ahí: Claude recibe lo que contestó la copia, lo corrige y lo intenta otra vez.
- **Llevar una lista a producción gasta menos y tarda menos.** Los cambios se hacen seguidos, un solo revisor los lee juntos con un veredicto por cada uno, y salen a la vez, cada uno en su commit para poder quitarlo solo. Las pruebas y el ensayo corren mientras él lee, y nada sale sin su «pasa». Si uno no pasa, los de abajo no lo esperan; si juntos no pasan el ensayo, va de a uno hasta saber cuál fue. Si el cambio son solo unas palabras, no se gasta en otro agente. En tres proyectos que ya habíamos usado: de 11,7 a 4,2 minutos y de USD 1,87 a 0,78 cada uno, si se pagara por uso. [Cómo se midió](docs/medicion.md#subir-a-producción).
- **En un equipo, cada cambio llega como un PR** con su evidencia, y lo une una persona (`--por-pr`). Ahí está lo que midió quien lo hizo, cuántas pruebas pasaron, qué miró el revisor y, si lo había devuelto, por qué. Si la rama está protegida, subir directo no se deja firmar.
- **«Arréglalo y déjamelo en un PR»** pasa por el revisor, aunque no nombres ninguna skill: rama propia, pruebas y otro agente que lee el cambio sin saber cómo te fue. Y en el texto de un PR no quedan las carpetas de tu computador ni tu nombre de usuario.
- **Respeta las reglas de tu repo.** Si commitlint, un pre-commit o la firma GPG rechazan el commit, el proyecto vuelve a la rama del cambio y te dice por qué; con `subir N --mensaje 'feat: …'` sale con el mensaje que pide tu repo. Lo que un gancho cambia al guardar no sale sin que el revisor lo vea.
- **Prueba la guardia con tu propio historial:** `node scripts/medir.mjs --guardia` te dice qué habría dejado pasar, preguntado o frenado en tus últimos 30 días. No corre nada, no gasta de tu plan y nada sale de tu computador.
- **La guardia se lee por partes.** Empieza por `decidirSobre`, en `scripts/guardia.mjs`: es el orden en que mira un comando. Cada trabajo tiene su archivo en `scripts/lib/guardia/`, y lo que publica o borra es una tabla.
- **Sacar un cambio también empieza por mirar.** Si producción está sana, sale para mejorarlo y no pasa nada más. Si otros van encima, se arregla hacia adelante.
- **Un corte a la mitad no lo pierde:** sigue desde lo que de verdad está en vivo. Y si le preguntas «¿cómo va?» desde tu página, te contesta y sigue; antes de esta versión, ahí se quedaba.
- **El revisor compara con lo que tu página ya promete** y con lo que hoy puede hacer tu cliente. Si dice «envío gratis en tres municipios» y el cambio se lo da a todo el mundo, lo devuelve. Si con Enter ya no sale el pedido, también. Y lo que no frena pero te sirve saber, como un cupón que no se vence, te llega siempre: si Claude no te lo contó al terminar, un programa se lo devuelve para que te lo diga.
- **La firma sale de primera.** «Llévalo todo a producción y no me preguntes, que me voy»: te muestra la lista en los primeros minutos, antes de construir nada, y ahí sí te puedes ir. Vale igual si pides varias cosas en vivo, si dices «súbelo cuando esté bien» o si te despides de cualquier otra forma. Y si Claude lleva rato trabajando e intenta publicar sin nada firmado, la guardia se lo devuelve, lo hayas pedido con las palabras que sea.
- [Atajo en una empresa](docs/en-una-empresa.md): qué cambia cuando trabaja más gente, y qué no aguantaría. Y [cómo está hecho](docs/architecture.md), en inglés, con [el recorrido de un cambio por el código](docs/un-cambio.md).
- [Cómo se hizo](docs/como-se-hizo.md): qué escribió Claude, qué decidió David y qué salió mal en el camino.

### Más seguro

- **Una firma vale solo si tu «firmo» está en la conversación donde la pusiste.** Un programa que deje el archivo escrito no firma por ti. Lo que todavía queda abierto está en [Límites conocidos](docs/arquitectura.md#límites-conocidos). Lo que firmaste con la 1.0 se firma una vez más.
- **Si la guardia no arranca, el comando no corre** (desde Claude Code 2.1.295).
- **En una migración, cualquier `DELETE` espera tu sí**, también con `WHERE`: corre sobre los datos de verdad apenas sale. Lo que trae para deshacerse no cuenta, y quitar algo del carrito en el código de la tienda no frena nada.
- La guardia pregunta antes de cambiar las instrucciones del revisor, no deja aflojar un control con una variable y abre una vez el programa que se va a correr, para ver que no toque tus firmas.
- La guardia pregunta también cuando el proyecto se publica con un programa propio, como `./deploy.sh` o `node publicar.mjs`. Antes solo conocía las herramientas de siempre.
- Con el computador muy ocupado, un gancho podía perder lo que le había llegado y la guardia preguntaba de más. Ya no.
- Escribir un archivo y dárselo a un script en el mismo comando (`bash correr.sh prueba.ts`) ya no se frena por lo que diga un comentario del archivo.
- La firma y el cambio están descritos campo por campo, y GitHub revisa el formato y los tipos del código que sube a producción.
- Si no se pudo guardar tu «firmo» o tu «para», te lo dice ahí mismo. Antes nadie se enteraba. Lo demás que falle por dentro queda escrito en `.atajo/fallas.log`, para quien lo tenga que arreglar.

## 1.0.0 · 2026-12-24

En corto: cuando se midió, contestó los mismos pedidos con 29% menos de tiempo y 35% menos tokens que la 0.5.1. Te habla como le digas y aprende de ti con tu sí. En una semana con cuatro personas inventadas que nadie había visto cumplió 89 de cada 100 cosas que esperaban; Claude Code solo, 83. Cómo se midió y dónde falló: [docs/medicion.md](docs/medicion.md).

### Lo que vas a notar

- **Tus cosas, en tres carpetas:** `bandeja/` (lo que le dejas), `entregas/` (lo que te hace) y `mis-cosas/` (lo que sabe de ti). Copiar las tres es llevarte todo. Al actualizar se acomodan solas.
- **Un ícono en el escritorio** abre tu semana en una página: lo que toca hoy, tus mensajes listos, tus metas y tus documentos. Le escribes ahí y te contesta ahí. Marcas con un clic, Atajo lo sabe, y todo se puede deshacer.
- **Hace cosas solo.** «Cada lunes a las 8, dime quién me debe»: lo hace a esa hora, aunque no tengas Atajo abierto, y lo encuentras escrito al abrir. Tú lo firmas una vez; en la página lo lees, lo pausas o lo quitas. Solo no manda, no paga, no publica ni borra.
- **Contesta con tus archivos.** Antes de decir que algo no está, lo busca por dentro, también en Word, Excel y PDF. En la página buscas tú mismo, sin gastar nada.
- **La factura que vence mañana te sale en la página**, con lo que hay que pagar, aunque sea un PDF que nadie ha abierto.
- **Corto y en tus palabras.** De tú, de usted o de vos, como le escribas. Tus pendientes quedan en una frase, y el porqué en su nota.
- **Avisa lo que choca:** una cita encima de otra, un turno en tus vacaciones, dos archivos que no dicen lo mismo, un mensaje que quedó viejo porque después cambió el precio.
- **En inglés, completo.** Un botón el primer día, o "switch to English". Cambia hasta el nombre de tus carpetas; lo que escribiste no se toca.

### Documentos y cuentas

- **Entrega en Word, PDF y Excel**, con tu nombre, tu logo y tu color, sin tener Office. También en normas APA, en letra grande o como cartel para la puerta.
- **Lee** Word, Excel y PowerPoint, también los de antes (`.doc`, `.xls`, `.ppt`), PDF, fotos, correos con sus adjuntos, calendarios y el chat que exporta WhatsApp. Sin instalar nada.
- **El extracto del banco que pide clave** se abre: la escribes en una ventana de tu computador. No pasa por Claude ni queda guardada.
- **Escribe tus notas de voz**, las de WhatsApp o las de la grabadora, y lo que se dice en un video. Las oye tu computador y el audio no sale de ahí. La primera vez te pregunta: baja un programa gratis de 365 MB. En Windows y en Linux.
- **Lo que sale de un celular o de un escáner** también se ve: `.tif`, `.bmp`, `.avif`, un documento de WhatsApp sin nombre claro. Y si no lo puede abrir, te dice cómo pasarlo.
- **La factura electrónica** que llega en `.xml` o en `.zip` sale como en el papel: de quién, por cuánto y hasta cuándo. Sirve con las de ocho países de América Latina, las de España y las europeas en UBL.
- **Las cuentas las hace un programa:** totales, promedios, días hábiles, y las que tu tabla no trae («¿cuánto me deja cada producto?»), como en Excel.
- **Encuentra la cuenta que está mal** en un Excel, en un CSV o en una nota: de 8 a 12 son cuatro horas y la hoja dice cinco. También la caja que no cuadra, el pago que el banco devolvió y la persona que quedó dos veces en la lista, con el nombre escrito de dos maneras. No cambia nada: cuál es la buena la dices tú.
- **Corrige tu archivo, no una copia.** «Ana ya pagó» queda en tu Excel, con sus fórmulas, sus colores y sus gráficas. Se devuelve con «deshazlo».
- Las cifras, las fechas y la hoja salen como en tu país.

### Mensajes y celular

- **WhatsApp y correo ya escritos.** Se abre el chat con el texto puesto y tú das el clic. O apuntas la cámara y se abre en tu celular.
- **Para varias personas**, uno por uno y con su nombre. Si no contestan, ese día te sale el segundo mensaje, ya escrito.
- **Se acuerda de tu gente.** Das una vez el celular de Luis y después basta el nombre. Entiende cómo se marca en 44 países, y si hay dos Luis, pregunta.
- **Llévate el día** a tu propio chat, o **escríbele desde el celular** con la app de Claude.
- **Con el computador apagado, o en dos computadores:** si usas GitHub, lo tuyo vive también en un repositorio privado tuyo. Lo firmas una vez y los dos lados quedan iguales solos. Las claves no suben.
- «Recuérdame…» queda en tu calendario.

### Para quien programa

- **`/produccion` (nueva): firmas una lista de cambios y Atajo los lleva hasta producción** sin preguntarte en cada uno. Prueba, otro agente revisa ese commit exacto, sube y mira que la página siga sana. Si un cambio la daña, vuelve a la versión de antes, lo corrige y lo intenta otra vez; a la tercera lo aparta y sigue. Las reglas las cuida un programa, no la memoria de Claude.
- **La firma la pones tú**, escribiendo «firmo»: vale para esa lista, ese proyecto y hasta esa hora. «Para» la detiene y «sigue» la retoma. Pagar, leer claves y escribirles a tus clientes no se pueden firmar, y borrar datos espera un sí aparte.
- **Le puede preguntar a tu equipo** en el canal que firmes, para no quedarse esperándote.

### Aprende de ti

- «Nunca…», «siempre…», «de ahora en adelante…» quedan guardados en el momento. «Solo por hoy», no.
- **`/memoria` (nueva):** una página con todo lo que sabe de ti y los archivos que lee. Corriges, pausas, borras o le dices «que no lo lea», con un clic.
- **Te ayuda a llegar más lejos.** Si quieres, cada lunes busca algo más grande para una de tus metas, que no le has pedido, y te deja hecho el primer pedazo. Si dos seguidas no te sirven, llega menos.
- **Una regla que se revisa sola:** «nunca escribas branding», y un programa mira cada texto al terminar. Si se le fue, Claude lo arregla ahí mismo.
- **La red 3D habla de ti:** tus metas, tu gente, tus documentos y cómo se conectan. Y te dice qué se sumó desde la última vez. Antes mostraba las piezas del programa.

### Se instala con doble clic

- **Una página propia** para conocerlo y bajarlo sin pasar por GitHub, en los dos idiomas. Lo que se baja pesa unos 3 MB.
- **En Windows, una ventana** en vez de un comando: baja el zip, doble clic en Atajo, Instalar. Pone lo que falte (Claude Code, Node) sin permisos de administrador, y desde ahí entras a tu cuenta. Si algo falla, dice qué y cómo seguir.
- La primera vez, la página te lleva de la mano por las pantallas en inglés de Claude Code.
- En Mac y Linux sigue siendo un comando, y en un Mac nuevo ya no pide las herramientas de Apple.
- **Una copia de todo lo tuyo** con un clic, o sola cada semana. En otro computador dices «trae mi copia» y sigues igual. También trae lo que ya sabe de ti ChatGPT o Gemini.
- Funciona aunque tu usuario de Windows lleve tilde (`C:\Users\José`).

### Más liviano

- **Contesta y guarda en un solo paso.** Antes contestaba, guardaba y volvía a contestar.
- **Piensa lo justo**, y por eso contesta más rápido. Una cotización o una revisión de seguridad las piensa a fondo sin que se lo pidas; para lo demás, dile «piénsalo bien».
- Lo que se repite lo hacen programas, sin gastar tokens: anotar, sumar, buscar, abrir el tablero.
- **Lo de programar viene apagado** y no ocupa. Si pides una app o un video, Atajo lo usa igual. Si lo usas seguido, dile «prende lo de programar», también si vienes de la 0.5.
- `node scripts/medir.mjs` compara dos versiones con Claude de verdad. Gasta cupo: sin `--si`, solo dice cuánto.

### Seguridad y privacidad

- **Si usas la 0.5.1, actualiza:** ahí un archivo nuevo en `scripts/` o un `node --test` corrían sin preguntarte, y con la carpeta detrás de un enlace a otro disco la guardia no corría. Ahora los programas de Atajo están permitidos uno por uno, cambiarlos pide tu sí, y la guardia corre también ahí.
- La guardia lee el comando como lo lee la consola, en Bash y en PowerShell. En 16.192 comandos de trabajo de verdad interrumpe 38% menos y revisa más: publicar en npm, abrir un PR, subir archivos a otro equipo, dejar algo programado, borrar lo tuyo.
- **La guardia ahora mira tus conectores.** Si conectaste tu correo, tu calendario o tu Slack a Claude, leer y dejar un borrador pasa; mandar, invitar, compartir, borrar o pagar te pregunta, y dice a quién y qué. En la 0.5.1 no los miraba.
- **Los archivos que se llaman «claves» o «passwords» no se leen** sin tu sí, y los de llaves (`.env`, `.pem`, `id_rsa`…) no se leen, en ninguna carpeta del computador. Si buscas algo que puede estar ahí, Atajo te dice en cuál mirar.
- **De internet, sin preguntarte solo lee sitios oficiales:** los de gobierno, la OMS y la OPS, que es donde confirma una ley, un impuesto o algo de salud. Cualquier otra página, con tu sí.
- Lo que te mandan no corre nada por su cuenta: una página con programas no se abre sola, y de la copia de otra persona no entra lo que pueda correr algo.
- **Un archivo mal hecho no lo deja pegado.** Cada uno tiene su reloj: si no termina de abrir, te lo dice y sigue con lo demás.
- **«Borrar lo que hemos hablado»**, en «Tu privacidad»: se va también la copia que guarda Claude Code.
- El detalle, en [docs/arquitectura.md](docs/arquitectura.md#barreras-de-seguridad).

### Al actualizar

- Pide **Claude Code 2.1.139 o más nuevo** (`claude update`).
- Lo que le cambiaste al programa no se pisa: queda aparte y te dice dónde. Nada tuyo se borra; si había dos versiones de un archivo, quedan las dos.
- Tus scripts `mi-` ahora piden permiso al correr. Ahí mismo puedes decirle que no vuelva a preguntar por ese.
- Para volver a la 0.5: `node scripts/mudanza.mjs --volver` y después instalas esa versión.
- El README se lee en medio minuto; lo demás está en [docs/](docs/preguntas.md). `CONTRIBUIR.md` es ahora `.github/CONTRIBUTING.md`, y `CREDITOS.md`, `docs/creditos.md`.

## 0.5.1 · 2026-12-22

### Arreglado

- **Claude ya encuentra tus notas cuando busca en toda la carpeta.** Tus datos (`perfil/`, `bitacora/`, `clientes/`, `conocimiento/`...) van fuera de git a propósito, y el buscador de Claude Code y de Codex se salta lo que git ignora. Una búsqueda general no veía lo que le habías guardado; solo si miraba directo dentro de cada carpeta. El archivo nuevo `.ignore` los devuelve a la búsqueda. Git no lo lee: tus datos siguen sin subirse, y las claves (`.env`, `*.pem`, `credentials*`...) siguen sin aparecer. Pasaba en todas las versiones anteriores.
- Una sesión bifurcada también abre con el punto de retorno.

### Cambiado

- La prueba automática en Mac usa una máquina con Intel. GitHub se quedó dos veces sin máquinas con chip ARM y marcaba la versión en rojo sin haber corrido nada.

## 0.5.0 · 2026-12-22

### Nuevo

- **`/red` ahora es en 3D.** Se entra a un cerebro y se vuela entre las neuronas: la persona al centro, prioridades, proyectos, decisiones, aprendizajes, skills y ahora también los agentes y las herramientas de `conexiones.md`. Trae recorrido (Espacio), buscador, tarjetas, modo proyector y una idea que nace en vivo (`N`). Todo en una página local de 1,2 MB, sin internet ni nada que instalar.
- La versión plana sigue: se arma siempre al lado, y la 3D pasa sola a ella si el equipo no tiene tarjeta gráfica o va lento. `node scripts/red.mjs --plana` la abre directo, y `"red_vista": "plana"` en `kit.local.json` la deja fija.
- `node scripts/red.mjs --ejemplo`: la red de una persona ficticia, para mostrar Atajo sin enseñar tus datos.
- Modelos 3D propios, opcionales, en `red/modelos/` (fuera de git). El cerebro y las neuronas del kit salen de código propio, sin modelos de terceros.
- `/implementar`: lleva un issue (GitHub, Linear u otro tracker) hasta un PR en borrador. Plan corto, rama propia, pasos pequeños con commit y prueba, revisor de contexto limpio con tope de 3 rondas y el issue a revisión solo con evidencia. Nunca hace merge; el push y el PR pasan por `/publicar`.
- `/revisar-pr`: revisa un PR o un diff sin cambiar archivos. Veredicto en la primera línea, dos ejes (reglas del repo y lo que pide el issue) y cada hallazgo probado con un caso concreto y clasificado (bloquea, dentro del alcance, fuera del alcance). También ayuda a responder una revisión ajena.
- `/ausente`: trabajo mientras no estás. Antes de irte prueba los accesos y hace todas las preguntas en un solo mensaje; a solas decide según tu nivel de autonomía y lo anota; al volver te entrega un resumen corto con lo que espera tu sí primero.
- `/regla`: convierte una corrección en regla en el nivel más angosto que la cubra (un chequeo automático, una skill propia, el repo de un proyecto, una nota fechada o "Reglas propias" de tu manual). Una por turno y solo con tu sí al texto exacto.
- `/relevo`: pasa el trabajo a otra sesión, otro agente u otro computador. Guarda primero cada cosa en su lugar, deja los documentos solo con la decisión vigente y escribe un traspaso corto que enlaza en vez de repetir.
- `guias/verificacion.md`: qué evidencia respalda cada "ya está" y cómo recibir una revisión de código.
- `/orquestar`: la puerta de costo antes de lanzar subagentes, un equipo, workflows, rutinas en la nube o Codex. Decide si conviene delegar, escoge modelo y esfuerzo por pieza, escribe los topes dentro del encargo, define qué se verifica sin repetir trabajo y reporta el gasto.
- `/revision` y `scripts/revisor.mjs`: una página local para aprobar muchas piezas en poco tiempo. Un lote es una carpeta con `lote.json` en `revisiones/lotes/`; la página muestra una pieza por decisión, las preguntas primero, antes y después lado a lado y alertas resaltadas, y guarda cada marca en `revision.json` y `revision.md`. El servidor escucha solo en 127.0.0.1, rechaza otros Host y otros orígenes, sirve los archivos por id de pieza y muestra todo el texto escapado. Comandos: `abrir`, `partir`, `agregar`, `validar`, `lista` y `ejemplo`.
- `/app`: construye una aplicación o una función grande de punta a punta con un equipo de agentes. Preguntas, terreno, spec con contrato común, construcción en paralelo sin choques, integración, ensayo con datos reales, revisión de seguridad independiente, revisión visual, ensayo en el aparato real y publicación con tu sí. Trae plantillas de encargo y lecciones.
- `/diseno`: sube el nivel visual de un sitio o una app web que ya existe. Capturas del antes, diagnóstico con rúbrica, puerta de marca, tokens, cambios por capas, verificación medida (LCP, CLS, movimiento reducido) y revisión visual independiente. Trae rúbrica, principios y guía de movimiento.
- `/video` (experimental) y `scripts/video/`: edita una toma de celular en un video vertical. Revisar la toma, transcribir antes de editar, cortes con criterio, color, pausas comprimidas, voz a -14 LUFS, línea de tiempo por palabra y revisión con hoja de contacto. Necesita ffmpeg, whisper y un proyecto de Remotion que vive fuera del kit. Sin probar todavía: estabilización, render final completo, HDR a SDR e instalación de whisper en Mac y Linux.
- Atajo en inglés: las 24 skills en `idiomas/en/skills/` y las guías en `idiomas/en/guias/`, con el mapa de nombres en `idiomas/en/mapa.json`. `node scripts/idioma.mjs en` las activa y `node scripts/idioma.mjs es` vuelve al español. Las skills en español quedan guardadas en `.atajo/idioma-es/` (fuera de git); tus skills `mi-` y tus datos no se tocan. Los instaladores aceptan `ATAJO_IDIOMA=en` y, al actualizar, conservan el idioma que tenías.

### Cambios

- En la red, tus skills `mi-` van primero (antes, con muchas skills, podían quedar por fuera) y las diez skills nuevas tienen su frase corta, también con el inglés activo.
- El plugin `nucleo` suma `/ausente`, `/regla`, `/relevo` y `/revision`; el plugin `taller` suma `/implementar`, `/revisar-pr`, `/orquestar`, `/app`, `/diseno` y `/video`.
- `guias/orquestacion.md` deja los topes y el reporte del gasto en `/orquestar`, para decir cada cosa en un solo lugar.
- `scripts/verificar.mjs` revisa que cada skill y cada guía en español tenga su par en el paquete de idioma, con su frontmatter y la línea "Reply in the user's language.".
- El índice de notas deja fuera `idiomas/`, para no duplicar las guías.

### Arreglos

- En la red plana, los filtros de abajo ya no se cruzan con las ayudas de teclado en pantallas angostas.
- `/arranque` podía quedarse colgado el primer día: `sesion-inicio.mjs --solo-datos` esperaba una entrada que nunca llegaba en algunas terminales. Ahora termina de una vez, y el resto de scripts suelta la entrada a los 5 segundos. Venía de la 0.4.0.
- `/revision`: los PDF se abren ajustados al ancho de la página.

### Fuera de esta versión

- En inglés quedan pendientes los mensajes de los scripts (que nombran las skills en español, como `/arranque`), las plantillas de datos, `CLAUDE.md` y los nombres de carpetas (`bitacora/`, `perfil/`, `decisiones/`...), y los textos de la página de `/red`. Las skills en inglés usan esas rutas tal cual y responden en el idioma de la persona. Los instaladores sí nombran las skills en inglés cuando ese idioma está activo.
- Con el inglés activo, `node scripts/verificar.mjs` del mantenedor marca las skills del marketplace como faltantes: se verifica con el español activo.

## 0.4.0 · 2026-11-18

### Nuevo

- `/equipo`: la sesión principal hace de orquestador. Parte un encargo con partes independientes en dos a cuatro piezas, lanza los agentes en paralelo, manda a un revisor y entrega pidiendo tu sí. Nada sale hacia afuera sin ese sí.
- `.claude/agents/`: el equipo de base de `/equipo`. `investigador` (hechos, hipótesis y preguntas, sin web), `constructor` (una pieza que se puede abrir), `redactor` (textos en tu voz, siempre BORRADOR) y `revisor` (compara cada entrega con su criterio de terminado). Ninguno tiene herramientas de web ni de comandos.
- `scripts/abrir.mjs`: abre una dirección web o un archivo que se puede ver (páginas, textos, PDF, imágenes) con el programa por defecto, sin intérprete de comandos. No abre programas ni accesos directos. `/equipo` lo usa para mostrar el resultado.

### Cambios

- El plugin `taller` suma `/equipo` y sus cuatro agentes.
- En Codex, que no tiene subagentes, `/equipo` hace las piezas en orden, una por una, con las reglas de cada rol.
- `scripts/verificar.mjs` revisa también que existan los agentes del marketplace.
- `/red` muestra `/equipo` con su frase de una línea.
- `guias/orquestacion.md`, el README y la guía de la primera semana mencionan `/equipo`.

## 0.3.0 · 2026-11-18

Primera versión pública.

### Nuevo

- `/red`: dibuja tu sistema como una red de neuronas (tú, tus prioridades, frentes, proyectos, tareas, decisiones y skills) en `red/index.html`, una página local sin internet. Lo arma `scripts/red.mjs` leyendo tus archivos; no inventa nada.
- `/arranque` cierra con "Tu siguiente paso": 3 pedidos listos para pegar (uno hecho a la medida de tu prioridad 1) y la invitación a `/red`. Los instaladores lo dicen como paso 4.
- `docs/primera-semana.md`: qué hacer del día 1 al 7.
- README con "Primeros 5 usos" (estudiante, vendedor, dueño de negocio), una captura de `/red` con datos ficticios y preguntas de costo, privacidad y qué hace y qué no.

### Cambios

- Tus mejoras propias (skills, scripts y plantillas que crean `/leveling` y `/aprender`) van en archivos nuevos que empiezan por `mi-`. Git los ignora, así que una actualización nunca los pisa ni se bloquea por ellos. Antes, esas skills editaban archivos del kit.
- `/auditoria` resume el uso de las skills en una sola fila y no marca amarillo a quien recién empieza.
- Descripciones de `/arranque`, `/retomar` y `/leveling` con lo que hacen al principio.
- Los instaladores terminan con la guía de la primera semana y qué decir si algo falla, y explican sin jerga qué pasa cuando falta Node.
- El ejemplo B de `guias/precios.md` usa una firma de contadores ficticia.
- `/red`: las primeras 5 tareas de tu Cola salen como neuronas, el rol y los nombres se cortan en una idea completa (sin "…") y cada skill tiene una frase de una línea.
- La guardia ya no trata `find ... -exec` como "solo listar": sobre un secreto se bloquea, y `find -delete` o `-exec rm` piden tu sí.
- `/propuesta` deja claro cuál opción recomienda aunque no sea la del medio.

- La firma de las salidas ahora es "Hecho con Atajo · github.com/davidricardobc/atajo". El copyright del kit no cambia. Se apaga con `"firma_en_salidas": false` en `kit.local.json`.
- `guias/orquestacion.md` suma topes de tokens por tipo de modelo y cómo reportar el gasto de cada encargo.
- Los instaladores avisan que la primera vez Claude Code pregunta si confías en la carpeta.

## 0.2.0 · 2026-11-14

Para actualizar: corre otra vez el comando de instalación y responde "s". Tus datos no se tocan.

### Arranque

- `/arranque` empieza con 4 preguntas (unos 3 minutos) y entrega el plan de la semana con tus 3 prioridades. La configuración completa (voz, canales, autonomía) pasa a ser una parte 2 opcional que queda en la Cola.
- Claude Code ya no pide permiso para editar tus carpetas de datos (`perfil/`, `bitacora/`, `decisiones/`, `entrevistas/`, `revisiones/`, `conocimiento/`, `proyectos/`, `conexiones.md`, `kit.local.json`). El kit y `clientes/` siguen pidiendo aprobación.

### Instalación

- git deja de ser obligatorio: sin git, el instalador baja el zip y la actualización copia encima solo los archivos del kit.
- El instalador dice qué necesitas antes de empezar y explica en español qué hacer si falla la descarga.
- Al reinstalar, recomienda `/arranque` si el perfil sigue sin llenar (antes decía `/retomar`).
- La lista de planes incluye Ultra y aclara que el plan gratis no trae Claude Code.

### Documentación

- README nuevo: qué es en una frase, instalación en 3 pasos, ejemplo de salida, diagrama, requisitos, camino sin Claude Code, zip, actualizar, desinstalar y privacidad.
- `README.en.md` (resumen en inglés), `docs/arquitectura.md` (decisiones de diseño y barreras de seguridad) y este archivo.

### Calidad

- `scripts/verificar.mjs`: revisa el frontmatter de cada skill, que la copia para Codex esté al día, los enlaces internos, los JSON y la sintaxis de los instaladores.
- `.github/workflows/verificar.yml`: corre las pruebas y la verificación en Ubuntu, macOS y Windows.

## 0.1.0 · 2026-10-06

- Primera versión: núcleo, 12 skills, guías, plantillas, hooks (inicio, cierre, índice, guardia), instaladores para Windows y Mac/Linux, y marketplace de 4 plugins.
