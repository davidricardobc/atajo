# Preguntas frecuentes

¿Prefieres preguntarle a Atajo? Escríbele tu duda: también sabe de esto.

- [Antes de empezar](#antes-de-empezar)
- [Tus datos](#tus-datos)
- [El uso de todos los días](#el-uso-de-todos-los-días)
- [Actualizar, mudarte o quitarlo](#actualizar-mudarte-o-quitarlo)
- [Si algo falla](#si-algo-falla)

## Antes de empezar

### ¿Cuánto cuesta?

Atajo es gratis. Lo que pagas es tu [plan de Claude](https://claude.com/pricing): Pro, desde USD 20 al mes, o uno más grande. El plan gratis de Claude no incluye Claude Code, que es el programa donde corre Atajo ([fuente](https://code.claude.com/docs/en/setup)).

### ¿Necesito saber programar?

No. Escribes en una página, en español, y contesta ahí mismo. La consola de Claude Code queda guardada y casi nunca la ves.

### ¿Sirve si no tengo negocio?

Sí. Tus metas pueden ser de estudio, de trabajo o de tu casa. Lo de clientes no aparece si no tienes.

### ¿Por qué no Claude solo, o Cowork?

Los dos son muy buenos, y puedes usarlos junto con Atajo. Cowork viene con tu plan, se conecta a tu correo y sigue trabajando con el computador apagado.

Escoge Atajo si quieres:

- **Arrancar sin armar nada.** Cuatro preguntas y la semana queda lista, en español.
- **Que lo tuyo sea tuyo.** Lo que sabe de ti son archivos en tu computador: los abres, los corriges y te los llevas.
- **Dar tú el último clic.** Él deja todo escrito y tú decides qué sale.
- **Que te entienda a la primera.** Con ocho personas inventadas que nadie había visto y las mismas preguntas, Atajo tuvo menos de la mitad de las fallas de Claude Code solo: 32 contra 69, de 495 cosas que esperaban. Y con la tercera parte de las palabras. [Así se midió](medicion.md). Con Cowork no se ha comparado.

### ¿En qué computador corre?

Windows 10 u 11, Mac (macOS 13 o más nuevo) o Linux. Necesita Claude Code 2.1.139 o más nuevo y Node. Si te faltan, el instalador te los ofrece, sin permisos de administrador. Node queda dentro de la carpeta de Atajo.

### ¿Qué instala?

La carpeta `atajo`, dentro de tu usuario, y su ícono en el escritorio. Si no tenías Claude Code, también corre el [instalador oficial](https://code.claude.com/docs/en/setup) de Anthropic. Nada pide permisos de administrador.

### No se instala. ¿Qué hago?

Casi todo se arregla con otro doble clic en **Atajo**: termina lo que faltó.

| Lo que ves | Qué hacer |
|---|---|
| Windows dice que protegió tu equipo, o pregunta si confías | Es porque viene de internet y no de una tienda. **Más información** y **Ejecutar de todas formas**. |
| Windows lo bloquea y no hay cómo seguir | Unos equipos con Windows 11 no abren programas bajados de internet ([lo explica Microsoft](https://support.microsoft.com/es-es/topic/smart-app-control-has-blocked-an-app-with-a-dangerous-file-extension-60343058-66f2-4548-b978-e484e13abe89)). Usa [el comando](#y-si-prefiero-pegar-un-comando). |
| "Falta Claude Code" | Casi siempre es el internet. Prueba con otra red, como la del celular. Un computador del trabajo puede tenerlo bloqueado: pregúntale a quien lo maneja. |
| No te deja entrar a tu cuenta | Claude Code pide un [plan pago](https://claude.com/pricing). Si tienes dos cuentas, entra con la que pagas. |
| "El disco está lleno" | Mientras instala, necesita 1 GB libre. Después usa menos de la mitad. |
| Una ventana negra que se cierra | Clic derecho sobre el zip, **Extraer todo**, y doble clic en **Atajo** desde la carpeta que sale. |
| El ícono no abre nada | Entra a la carpeta `atajo`, dentro de tu usuario, y doble clic en **Atajo**. |

¿Sigue igual? En la ventana, oprime **Copiar el detalle**: dice en qué paso paró, y tus archivos no van. Pégalo en [Claude](https://claude.ai), donde ya tienes cuenta, y pregúntale qué hacer. Y si quieres que se arregle para todos, [pégalo también aquí](https://github.com/davidricardobc/atajo/issues/new) (pide una cuenta de GitHub).

### ¿Y si prefiero pegar un comando?

En Windows, oprime la tecla de Windows, escribe `powershell` y oprime Enter. Pega esto y contesta con Enter lo que pregunte:

```powershell
irm https://raw.githubusercontent.com/davidricardobc/atajo/main/scripts/instalar.ps1 | iex
```

¿No quieres comandos en Mac o Linux? Abre la carpeta con la [app de escritorio de Claude](https://code.claude.com/docs/en/desktop-quickstart) o con VS Code y escribe "empecemos".

### Programo. ¿Va dentro de mi repositorio?

No. Atajo vive en su propia carpeta y trabaja en los proyectos que le digas: «mi API está en `~/code/citas-api`». En tu repositorio solo quedan sus commits y las ramas `atajo/…`. La lista que firmaste, las revisiones y el registro se quedan en la carpeta de Atajo.

¿Prefieres clonarlo en vez de correr un instalador?

```bash
git clone https://github.com/davidricardobc/atajo
cd atajo
claude
```

Antes de la última línea puedes leer [`.claude/settings.json`](../.claude/settings.json): dice qué programa corre y cuándo. Para actualizarlo, `git pull`.

### La primera vez sale una ventana en inglés. ¿Qué hago?

Es Claude Code, el programa donde corre Atajo. Pasa una sola vez, y la página de Atajo te va diciendo lo mismo que ves aquí. **A todo Enter, menos en la última:**

1. **"Choose the text style"**: los colores. Enter.
2. **"Select login method"**: tu cuenta de Claude. Enter, y se abre el navegador: entras y autorizas. De vuelta en esa ventana, otro Enter.
3. **"Security notes"**: los avisos de seguridad. Enter.
4. **"Trust this folder?"**: si confías en los programas de Atajo. Aquí viene marcado el No: baja con la flecha ↓ hasta "Yes" y oprime Enter. Con ese sí se activan los permisos del kit.

Si al instalar entraste a tu cuenta, la segunda no sale. Si ya usabas Claude Code, sale solo la última. Y si la ventana se cierra, quedó en "No": ábrela otra vez desde la página.

### ¿También habla inglés?

Sí, completo. El primer día hay un botón arriba a la derecha; después, dile "switch to English". Lo que escribiste no se traduce ni se toca.

## Tus datos

### ¿Qué sale de mi computador?

Lo que Claude lee para contestarte, igual que en cualquier conversación con Claude. Atajo no tiene servidor ni cuentas, y quien lo hizo no recibe nada.

Para contestarte de una, al empezar cada conversación Claude lee los archivos cortos de tus tres carpetas, y de los largos solo qué traen. Los que se llaman como claves no los abre. Si hay uno que no quieres que lea, dile "no leas gastos.csv", o tócalo en la página de "¿qué sabes de mí?", que los muestra todos con lo que lee de cada uno. Y si prefieres que no lea ninguno hasta que se lo pidas, dile "no leas mis archivos al abrir".

### ¿Anthropic entrena con lo mío?

Depende de un interruptor de tu cuenta de Claude. Míralo en [claude.ai/settings/data-privacy-controls](https://claude.ai/settings/data-privacy-controls). La página de Atajo lo explica en "Tu privacidad", arriba.

### ¿Qué guarda de mí y cómo lo borro?

Pregúntale "¿qué sabes de mí?" y se abre una página con todo: tu perfil, tus reglas y hasta las notas que Claude Code toma por su cuenta. Corriges, pausas o borras con un clic. No toca tu diario, que es un archivo tuyo, ni las conversaciones que Claude Code guarda en tu computador unos 30 días.

### ¿Se acuerda de lo que hablamos la semana pasada?

Sí. Lo que le dices y lo que te contesta queda en `mis-cosas/bitacora/charlas`, un archivo por mes. Preguntas "¿a cuánto le dejé la cabaña a la señora del perro?" y lo busca ahí, aunque nadie lo haya anotado. También lo encuentras tú en "Tus archivos". Si algo no debe quedar, dile "no lo guardes" en ese mismo mensaje, o borra el renglón después. Y si no quieres que guarde nada de eso, dile "no guardes lo que hablamos".

### ¿Puede mandar o publicar algo por su cuenta?

Está hecho para no hacerlo: prepara el mensaje, abre WhatsApp o el correo con el texto puesto y tú le das enviar. Además hay una guardia que pregunta ante los comandos típicos de publicar, borrar o subir archivos. Es una red de seguridad, no una garantía: un comando escrito de otra forma puede pasar. El detalle está en [arquitectura.md](arquitectura.md#barreras-de-seguridad).

Si programas y quieres que suba solo, eso lo escoges tú: es la pregunta que sigue.

### ¿Puede llevar cambios hasta producción sin preguntarme en cada uno?

Sí, si se lo firmas. Dile «súbelo todo hasta producción» y te muestra una lista cerrada: qué cambios, en qué proyecto, cómo se prueba, cómo se sabe que la página está sana y hasta qué hora vale. Escribes «firmo» y arranca.

Los hace y los prueba, otro agente que no vio cómo se hicieron revisa cada uno y, si le das una copia de tu página, los ensaya ahí. Salen juntos, hasta cinco a la vez, y cada uno queda en su commit para poder quitarlo solo. Si algo sale mal, sale mal en la copia: encuentra cuál fue, lo corrige y lo ensaya otra vez, y a la tercera lo aparta. Los demás no lo esperan. Solo sube lo que pasó, y después mira que tu página siga sana. Cuando solo cambia unas palabras, como un horario, las relee el mismo que las cambió, sin gastar en otro agente. Si trabajas con más gente, cada cambio llega como un PR y lo une una persona. Escribes «para» y se detiene; «sigue» y continúa. Si Claude Code te pide un permiso y no estás, espera tres minutos, lo deja apuntado y sigue con lo demás.

No paga, no lee claves y no les escribe a tus clientes, ni firmando. Borrar datos espera un sí aparte. Necesita un proyecto en git, con pruebas y con una dirección que conteste: si falta algo, te ayuda a ponerlo. Sin una copia para ensayar, cada cambio sale directo a producción, y la lista te lo dice antes de firmar. Y es bajo tu riesgo: que la copia y la página contesten no prueba que todo en ellas esté bien.

### ¿Y los datos de mis clientes?

Quedan en tu computador, en `mis-cosas/clientes`. Si guardas datos de otras personas, tienes deberes con ellas: `/seguridad` trae una lista para revisar la Ley 1581 de Colombia. No es asesoría legal; confirma con alguien que ejerza el derecho.

## El uso de todos los días

### ¿Qué le puedo pedir?

Lo que le pedirías a alguien que te ayuda: "escríbele a don Gustavo que le pago el martes", "hazme la cotización", "¿cuánto vendí en noviembre?" y le sueltas el Excel. Hay ejemplos en [todo lo que sabe hacer](skills.md).

### ¿Le puedo escribir a varias personas a la vez?

Sí, y cada quien recibe el suyo, con su nombre. Abre un mensaje listo y oprime "Mandárselo a varias personas", o díselo: "avísales a Ana, a Luis y a doña Gloria que el sábado no abrimos". Atajo te abre los chats uno por uno, y enviarlos lo haces tú. Si paras a la mitad, sigues después donde ibas.

### ¿Puede hacer algo solo cada semana?

Sí. Dile «cada lunes a las 8, dime quién me debe». Lo hace una vez para que veas cómo queda, lo corriges y escribes «firmo». Desde ahí corre a esa hora, aunque no tengas Atajo abierto, y lo primero que ves al abrir es lo que encontró.

Prepara y deja escrito. Mandar, pagar, publicar y borrar siguen esperando tu sí; y si algo le pide un permiso, lo salta y te lo dice. Con el computador apagado no corre: lo hace cuando lo prendas.

Cada vez gasta de tu plan, como si se lo pidieras tú: en las pruebas, entre 8 y 33 centavos de dólar si se pagara por uso. Se detiene si va a gastar de más, y se pausa si falla tres veces seguidas o si pasas casi una semana sin abrirlo. En la página, abajo, está todo lo programado, con su botón para pausarlo o quitarlo.

Y si no sabes qué pedirle, dile «cada lunes, sorpréndeme»: busca algo más grande para una de tus metas y te deja hecho el primer pedazo. En una prueba, a un señor que preside su edificio le mostró, con sus propias cuentas, que el calendario de pagos del ascensor lo dejaba en rojo en enero, y le dejó escrito el correo para cambiarlo.

### ¿Lo puedo usar desde el celular?

Sí, de tres formas:

- **Llevarte el día.** Oprime "Llevarme el día" y apúntale la cámara al cuadro. Se abre tu WhatsApp con lo de hoy, para dejarlo en tu propio chat.
- **Mandar un mensaje.** El botón del celular, al lado de cada mensaje listo, hace lo mismo con ese.
- **Escribirle desde donde estés.** En "Llevarme el día", abajo, está "Escribirle a Atajo desde el celular (más pasos)". Contesta tu computador, que tiene que estar prendido.

### ¿Y con el computador apagado, o en dos computadores?

También, si usas GitHub. Dile «quiero usar Atajo en la nube»: lo tuyo se guarda además en un repositorio privado tuyo, y desde ahí lo abres en claude.ai/code, en el celular o en otro computador. Lo que hagas en un lado llega al otro.

- **Lo firmas tú.** Antes te dice a dónde va, qué sube y quién lo ve. Los archivos de claves no suben.
- **Solo a uno privado.** Se lo pregunta a GitHub cada vez. Si un día lo vuelves público, no sube nada más y te avisa.
- **No cuesta aparte:** gasta del cupo de tu plan de Claude, como en tu computador.
- **Es nuevo.** Está probado con repositorios de prueba en Windows y en Ubuntu, y todavía no dentro de una sesión de claude.ai/code de verdad.

El paso a paso está en [guias/nube.md](../guias/nube.md).

### ¿Cómo le paso un archivo?

Arrástralo a la página o suéltalo en la carpeta `bandeja`. Sin instalar nada, lee:

- Word, Excel y PowerPoint, los de ahora y los de antes (`.doc`, `.xls`, `.ppt`). También OpenOffice, PDF y fotos, hasta las que guarda un escáner.
- Las notas de voz de WhatsApp o de la grabadora, y lo que se dice en un video (con una descarga gratis, en Windows y Linux). Mira [cómo aprende a oír](#puede-oír-mis-notas-de-voz).
- Un correo guardado, con sus adjuntos: el `.eml` que baja Gmail en "Descargar mensaje", o el `.msg` que sale al arrastrarlo desde Outlook.
- La factura electrónica que llega en `.xml` o en `.zip`: de quién es, por cuánto y hasta cuándo se paga. Las de Colombia, México, Perú, Ecuador, Chile, Costa Rica, Guatemala, Paraguay, España y las europeas en formato UBL.
- El chat que exporta WhatsApp, las citas de un calendario (`.ics`) y los contactos del celular (`.vcf`).

Lo que se vence hoy o mañana te sale en la página, aunque no hayas abierto el archivo. Si algo no lo puede abrir, te dice cómo pasarlo.

### El extracto del banco pide clave. ¿Lo abre?

Sí. Pregúntale por él y te sale una ventana de tu computador para escribirla. La clave no pasa por Claude ni queda guardada. Lo que dice el PDF sí lo lee, y no te la vuelve a pedir en unas doce horas.

### ¿Puede oír mis notas de voz?

Sí, en Windows y en Linux. Deja la nota en la `bandeja` y pídele que la lea: queda escrita al lado, en un `.txt`. La primera vez te pregunta si quiere aprender: baja un programa gratis de 365 MB, una sola vez.

Lo hace tu computador, así que el audio no sale de ahí. Lo que quedó escrito sí lo lee Claude, como cualquier archivo tuyo. En un portátil de 2020, una nota de 20 segundos se demora entre 6 y 10. En 40 grabaciones de gente de América Latina se equivocó en 4 de cada 100 palabras, casi siempre en nombres extranjeros: si hay una cifra importante, óyela tú también.

¿No quieres bajar nada, o tienes Mac? Que la escriba el celular: en WhatsApp, deja oprimida la nota y toca «Transcribir». Si no te sale, préndelo en Ajustes, Chats, «Transcripción de mensajes de voz». Para que Atajo borre su programa, dile "ya no quiero que oigas".

### La foto de mi iPhone no abre, ¿qué hago?

Un iPhone guarda las fotos en un formato (HEIC) que muchos Windows no abren. Mándatela por WhatsApp y deja esa: llega en JPG. Para que las próximas ya salgan bien, en el iPhone entra a Ajustes, Cámara, Formatos y escoge «El más compatible».

### ¿Dónde quedan los documentos?

En `entregas`, con un nombre que se puede mandar: «Cotización - Inmobiliaria Otún.pdf». A la vista queda solo la última versión; las de antes pasan a `entregas/anteriores`.

### ¿Les puedo poner mi logo y mi color?

Sí. Deja el logo en `bandeja` y dile "ponle mi logo y el azul de mi marca a mis documentos". Queda para todos los que siguen. Tu nombre y la fecha ya van abajo.

### ¿Gasta mucho de mi plan?

Casi lo mismo que Claude Code solo: en una semana de prueba, 8% más. Lee más, porque mira lo tuyo antes de contestar, y escribe una tercera parte menos. Marcar algo hecho, mandar un mensaje listo o abrir la página no gasta nada. [Los números y sus límites](medicion.md).

¿Te alcanza el plan de USD 20? Anthropic no dice cuántos mensajes caben. Sirve esto para calcular: la semana de cada persona de esa prueba, unos 17 mensajes, costaría cerca de USD 1 si se pagara por uso.

### ¿Y si quiero que piense más?

Dilo en el mensaje: «piénsalo bien». Ese lo piensa a fondo y se demora unos segundos más. Cotizar, revisar la seguridad o auditar ya van así siempre. Si lo quieres para todo, dile «piensa siempre más».

### ¿Qué pasa si cierro todo?

Nada se pierde. Cada avance se anota en el momento, y al abrir te dice en qué ibas.

### ¿Cómo cambio la forma en que me habla?

Díselo: "más corto", "trátame de usted", "nunca uses emojis". Te ofrece guardarlo como regla, con tu sí.

## Actualizar, mudarte o quitarlo

### ¿Cómo lo actualizo?

En Windows, baja el zip nuevo y dale doble clic a **Atajo**: ofrece poner al día el que ya tienes. En Mac o Linux, corre otra vez el comando de instalación. Lo tuyo no se toca y sigue en el idioma que escogiste. Si le habías cambiado algo al programa, tu versión queda aparte y te dice dónde.

### ¿Puedo mover la carpeta?

Sí. Cierra Atajo, muévela y ábrelo una vez desde ahí: el ícono del escritorio se corrige solo.

### ¿Cómo me paso a otro computador?

Pídele "hazme una copia de todo lo mío": queda un solo archivo en tus Documentos. En el otro computador instalas Atajo y le dices "trae mi copia". También puedes dejar que haga una cada semana. Si tenías algo programado, allá te lo ofrece y lo firmas otra vez.

### ¿Cómo traigo lo que ya sabe de mí ChatGPT o Gemini?

Díselo así, con esas palabras, y te guía. Al revés también sirve: te arma un texto con lo que sabe Atajo para pegarlo allá.

### ¿Cómo lo quito?

1. Pídele "hazme una copia de todo lo mío": queda en Documentos, en Copias de Atajo. Si no quieres guardar nada, sáltate este paso y borra las que tengas.
2. Si dejaste algo programado, dile "quita todo lo programado".
3. En la página, debajo del saludo o de la caja donde escribes, abre **Tu privacidad** y oprime **Borrar lo que hemos hablado**. Se va también la copia de las conversaciones que Claude Code guarda aparte.
4. Borra el ícono del escritorio y el del menú de inicio.
5. Reinicia el computador, para que nada quede abierto.
6. Borra la carpeta `atajo`: con ella se van `bandeja`, `entregas` y `mis-cosas`.

Queda Claude Code, que es otro programa. Lo que ya le llegó a Anthropic lo borra Anthropic: a los 30 días, o hasta en cinco años si le permitiste aprender de tus conversaciones. Si Atajo bajó Node, queda una línea en la ruta de tu usuario que ya no hace nada. Si agregaste los plugins, quítalos con `/plugin`.

### ¿Le puedo cambiar cosas?

Sí. Tus reglas y tus gustos van en `mis-cosas`, y la actualización nunca los toca. Si creas una skill, un programa o una plantilla, ponle un nombre que empiece por `mi-` y también queda a salvo. No edites los archivos del programa: tu cambio quedaría por fuera de la siguiente versión.

## Si algo falla

### Algo se ve raro

Escríbele "ayúdame a arreglar Atajo". Si no abre, corre otra vez el instalador.

### No encuentro el programa en la carpeta

Está escondido para que solo veas lo tuyo. En Windows: Ver, Mostrar, Elementos ocultos. En Mac: Comando, Mayúsculas y punto.

### No sale el ícono

Pídele "ponme el ícono en el escritorio". En Windows también sirve el archivo `Atajo` de la carpeta.

### ¿Funciona con Codex?

Trae `AGENTS.md` y una copia de las skills en `.agents/skills/`. No tiene lo automático ni la página, y se retoma con `/retomar`.

### ¿Dónde cuento un problema o una idea?

En [GitHub](https://github.com/davidricardobc/atajo/issues). Quita antes tus datos y los de tus clientes: ahí los ve cualquiera.

[Volver al inicio](../README.es.md)
