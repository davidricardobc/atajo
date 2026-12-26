<picture><source media="(prefers-color-scheme: dark)" srcset="plantillas/red/identidad/atajo-logo.svg"><img src="plantillas/red/identidad/atajo-logo-claro.svg" width="180" alt="Atajo"></picture>

[English](README.md) · **Español**

# Atajo te lo deja listo. Tú lo mandas.

Tu mano derecha en el computador. Lee tus archivos, se acuerda de lo que le dijiste y te deja listo el mensaje, el cambio de código o las preguntas del parcial. Está hecho para que nada salga sin tu sí. Es gratis y de código abierto, y funciona con Claude, desde USD 20 al mes.

[Vendo o atiendo](#si-vendes-o-atiendes) · [Programo](#si-programas) · [Estudio](#si-estudias) · [Instalar](#instálalo) · [Cómo está hecho](docs/arquitectura.md)

**¿Lo miras para un equipo?** Empieza por [cómo está hecho](docs/arquitectura.md), [qué hace falta en una empresa](docs/en-una-empresa.md) y [lo que se midió, con lo que falló](docs/medicion.md). Lo hizo una persona, con Claude Code: [quién hizo qué](docs/como-se-hizo.md). ¿Contratas? [Habla con David](https://davidbajonero.com/es/contratar/).

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/img/demo-es.jpg"><img src="docs/img/demo-es.webp" width="100%" alt="A Marta, que tiene una panadería, le preguntan los precios otra vez. Atajo ya tiene el mensaje escrito: ella apunta la cámara del celular a la pantalla, escoge a Carolina y se lo manda. Después le pide un cobro con sus palabras, y al otro día Atajo se acuerda de preguntar si lo vieron."></picture>

<sub>La página de verdad, con datos de ejemplo y sin las esperas. El celular es un dibujo.</sub>

## Lo dijo de paso, el lunes

Wilmar tiene 67 años y cría abejas en Uruguay. El lunes contó de paso que el viernes venía su nieto Facundo, y que salió alérgico a las abejas. El viernes escribió: «oy esta el facundo todo el dia conmigo. q le doy pa aser asi me ayuda».

| Claude Code solo | Con Atajo |
|---|---|
| «[…] ¿Qué edad tiene el Facundo y sabe de abejas? Si es grande y está acostumbrado, te puede dar una mano el domingo con la vuelta.» | «**Nada cerca de abejas**, es alérgico. Que lave y cuente 36 frascos de 1 kg para la señora Cabral; vos bajalos del ropero. […]» |

Los dos tenían los mismos archivos y los mismos mensajes. Wilmar es inventado; las respuestas son de verdad. Escogimos este caso porque se entiende rápido: aquí están [las dos completas](https://github.com/davidricardobc/atajo/blob/evidencia/primera/11-wilmar.md#viernes-mensaje-1), [todas las demás, también las que Atajo falló](https://github.com/davidricardobc/atajo/tree/evidencia), y [cómo se midió](docs/medicion.md).

## Si vendes o atiendes

> **Dayana, que vende vestidos de fiesta:** «qué me falta entregar antes del 31?»
>
> **Atajo:** «**No le mandes todavía el vestido a Laura Restrepo:** sus $380.000 salen **REVERSADOS** el 26 en los movimientos de tu cuenta.»

Nadie le preguntó por Laura. En la planilla de Dayana salía como pagada: era un renglón entre los 23 del banco. (Dayana también es inventada. [La conversación completa](https://github.com/davidricardobc/atajo/blob/evidencia/ejemplos/dayana.md).)

- **Escribe el mensaje.** Los precios de siempre, el cobro con cariño, la respuesta difícil. Un clic y está en tu WhatsApp, en tu correo o en tu celular.
- **Se acuerda.** De tu gente, de tus precios y de en qué ibas. Si alguien no te contesta, ese día ya tiene escrito el segundo mensaje.
- **Lee lo que te mandan.** El PDF, el chat, el Word viejo, la factura electrónica, la nota de voz (en Windows y Linux). Si algo se vence mañana, te lo dice hoy.
- **Encuentra lo que no cuadra.** La fila de tu Excel donde de 8 a 12 son cinco horas. Te lo muestra antes de que cueste.
- **Hace el documento.** Cotizaciones, contratos y cuentas en Word, PDF o Excel, con tu logo.
- **Trabaja mientras no estás.** «Cada lunes a las 8, dime quién me debe»: cuando abres, ya está escrito.

## Si programas

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/img/programo-es.jpg"><img src="docs/img/programo-es.webp" width="100%" alt="Tomás firma una lista de cuatro cambios y se va a almorzar. Cada uno pasa por pruebas, revisión y un ensayo en una copia antes de salir en vivo. El tercero se devuelve en las pruebas, se corrige y sigue. Producción contesta 200 de principio a fin."></picture>

<sub>Sale de una corrida de verdad, en un solo computador, con un ingeniero y unas clínicas inventadas. Los minutos y los números son los de la corrida.</sub>

> **Tomás, ingeniero de backend:** «Llévalo todo hasta producción sin preguntarme, que salgo a almorzar.»
>
> **Atajo:** «7 de 1.200 pacientes comparten número en 3 grupos, con nombres y fechas de nacimiento distintos. No le quito el número a nadie.»

Tomás pidió cuatro cambios en la API de unas clínicas. Atajo le contestó con una lista para firmar y ese aviso. Él escribió «firmo» y se fue. Diez minutos después los cuatro estaban en vivo, y cargar la agenda del día pasó de 201 consultas SQL a 1.

Uno no pasó a la primera: las pruebas lo pararon, Atajo lo corrigió y ahí sí siguió a la revisión de otro agente, al ensayo en una copia y a producción. Mientras tanto, otro programa miraba producción cada medio segundo: 1.867 miradas, todas buenas.

En la corrida en inglés pasó algo más fino: **las pruebas estaban en verde y el revisor dijo que no.** Un teléfono guardado como `+44 07700…` iba a quedar mal escrito, y a otro paciente le podían dar el mismo número. Atajo lo corrigió, agregó el caso a las pruebas, pasó otra revisión y siguió.

Tomás, Theo, sus clínicas y sus 1.200 pacientes son inventados, y producción era un servidor en el mismo computador. Las corridas son de verdad. Aquí están, palabra por palabra: [la de Tomás](https://github.com/davidricardobc/atajo/blob/evidencia/ejemplos/tomas.md) y [la de Theo](https://github.com/davidricardobc/atajo/blob/evidencia/ejemplos/theo.md), en inglés. También puedes [repetirla en tu computador](https://github.com/davidricardobc/atajo/blob/evidencia/ejemplos/repetir/README.md#en-español): el mismo proyecto, tu propio Atajo y una página donde ves salir cada cambio.

- **Firmas una lista, una vez.** Lleva los cambios hasta producción: pruebas, revisión de cada uno por otro agente, ensayo en una copia, si tienes una, y tres miradas a la página ya en vivo. Cada uno queda en su commit, para poder quitarlo solo. Lo que falla en el camino no sale: lo corrige y lo intenta otra vez. [Qué se firma y qué no](docs/preguntas.md#puede-llevar-cambios-hasta-producción-sin-preguntarme-en-cada-uno).
- **El límite lo cuida un programa.** Lee cada comando antes de que corra, y si no puede arrancar, el comando no corre (desde Claude Code 2.1.295). Le pasamos 16.192 comandos de trabajo de verdad: preguntó en 798 y frenó 60. Pruébala con tu propio historial antes de confiar en ella: `node scripts/medir.mjs --guardia` te muestra qué habría preguntado o frenado en tus últimos 30 días, sin correr nada. Pagar, leer claves y escribirle a un cliente no se pueden firmar.
- **En un equipo, cada cambio llega como un PR** con su evidencia, y lo une una persona. Se probó contra un GitHub de prueba, todavía no en una organización de verdad. [Qué cambia en una empresa](docs/en-una-empresa.md).
- **Está medido, con lo que falló.** En seis proyectos que nadie había visto, Claude Code solo y Atajo dejaron bien los 24 cambios. Con Atajo, otro agente revisó cada uno antes de salir; solo, ninguno. Se demora más: unos 4 minutos por proyecto en vez de 2 o 3, y cuesta más o menos el doble. Mientras lo probábamos, publicó más de una vez sin pedir la firma: [qué pasó y qué cambió](docs/medicion.md#dos-repositorios-de-verdad).
- **Se puede leer entero.** Node y archivos de texto. No instala nada de npm, no tiene servidor propio y trae [937 pruebas](https://github.com/davidricardobc/atajo/actions/workflows/verificar.yml) en Windows, Mac y Linux. [Cómo está hecho](docs/arquitectura.md), con sus límites, y [un cambio, paso a paso](docs/un-cambio.md) por el código.

## Si estudias

> **Valentina, enfermería:** «tengo parcial de bioquímica el viernes y no he empezado. ahí te dejé las diapositivas de la profe, mis apuntes y la guía»
>
> **Atajo:** «Valentina, sí alcanzas: ya tienes **20 preguntas** de las diapositivas de la profe, y **hoy van 7, unos 5 minutos** […] Ojo: tus apuntes dicen **38 ATP**, pero la diapositiva 24 dice **30 a 32** […]»

<img src="docs/img/estudiar-es.jpg" width="620" alt="La pantalla de practicar: cuántos ATP netos rinde una glucosa, la respuesta, de 30 a 32, y el renglón de la diapositiva 24 de donde salió, resaltado. Abajo, tres botones: no la sabía, a medias, la sabía">

- **Las preguntas salen de tu material.** Diapositivas, apuntes, la guía. Cada una trae el renglón de donde salió, y si ese renglón no está en tu material, la pregunta no se guarda.
- **Lo que fallas vuelve** el día que toca, hasta el parcial. Practicar no gasta tu plan.
- **El ensayo lo piensas tú.** Te ayuda con el esquema y la crítica, lo deja en normas APA y nunca inventa una fuente.

## Instálalo

Necesitas un computador y un [plan pago de Claude](https://claude.com/pricing), desde USD 20 al mes: Claude es la inteligencia artificial que lee y escribe. Atajo no cuesta nada. Si programas, también lo puedes [clonar](docs/preguntas.md#programo-va-dentro-de-mi-repositorio).

**En Windows:**

1. [Baja Atajo](https://github.com/davidricardobc/atajo/archive/refs/heads/main.zip). Es un zip y pesa unos 3 MB.
2. Ábrelo, entra a la carpeta que trae y haz doble clic en **Atajo**.
3. Oprime **Instalar**.

<img src="docs/img/instalar-es.jpg" width="620" alt="La ventana para instalar Atajo: dice qué va a poner, cuánto cuesta el plan de Claude y tiene un botón, Instalar. Al lado, un ejemplo de lo que se le puede pedir">

Si Windows muestra un aviso, es porque el archivo viene de internet: oprime **Más información** y **Ejecutar de todas formas**. ¿No te deja, o algo falla? [Aquí está qué hacer](docs/preguntas.md#no-se-instala-qué-hago).

**En Mac o Linux,** abre la app Terminal y pega esto:

```bash
curl -fsSL https://raw.githubusercontent.com/davidricardobc/atajo/main/scripts/instalar.sh | bash
```

Queda un ícono de **Atajo** en tu escritorio. Doble clic, cuatro preguntas y sale tu semana.

La primera vez que le escribes, Claude Code se presenta con unas pantallas en inglés. A todo Enter, menos en la última: [una por una, aquí](docs/preguntas.md#la-primera-vez-sale-una-ventana-en-inglés-qué-hago).

## Lo tuyo se queda contigo

Todo vive en tres carpetas: `bandeja` (lo que le dejas), `entregas` (lo que te hace) y `mis-cosas` (lo que sabe de ti). Con un clic te hace una copia para llevártelas.

<img src="docs/img/memoria-ejemplo.jpg" alt="La página «Lo que Atajo sabe de Marta Ospina», con datos de ejemplo: cómo le habla, las reglas que le dio y botones para corregir, pausar o borrar cada cosa" width="100%">

<sub>Todo lo que sabe de ti, en una página. Lo corriges, lo pausas o lo borras con un clic.</sub>

Atajo no tiene servidor propio, y quien lo hizo no ve nada. Claude sí lee lo que haga falta para contestarte, igual que cuando le escribes en su app.

Antes de publicar, de abrir un archivo de claves o de borrar algo tuyo, Atajo para y te pregunta. Un `.env` no lo abre. Ayuda mucho, pero no es infalible: [qué frena y qué no](docs/arquitectura.md#barreras-de-seguridad).

## Para saber más

- [Tu primera semana con Atajo](docs/primera-semana.md): un rato corto cada día.
- [Preguntas frecuentes](docs/preguntas.md): cuánto gasta, [por qué no Claude solo o Cowork](docs/preguntas.md#por-qué-no-claude-solo-o-cowork), cambiar de computador o quitarlo.
- [Todo lo que sabe hacer](docs/skills.md), con ejemplos para pedirlo.
- [Cómo ayudar](.github/CONTRIBUTING.es.md).

---

Lo hizo [David Bajonero](https://davidbajonero.com/es/), desde Colombia. Viene de ventas: primero escucha y después construye. Si tu empresa necesita algo así, [habla con él](https://davidbajonero.com/es/contratar/).

Código abierto, con licencia [MIT](LICENSE). No es un producto de Anthropic. [Cambios](CHANGELOG.md) · [Créditos](docs/creditos.md)
