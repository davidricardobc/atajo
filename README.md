<picture><source media="(prefers-color-scheme: dark)" srcset="plantillas/red/identidad/atajo-logo.svg"><img src="plantillas/red/identidad/atajo-logo-claro.svg" width="180" alt="Atajo"></picture>

# Atajo te lo deja escrito. Tú lo mandas.

Tu mano derecha en el computador. Le dices «cóbrale a Luis con cariño» y el mensaje sale escrito, con lo que te debe y listo para tu WhatsApp. Se acuerda de tus precios, tu gente y tu semana. Para quien vende, atiende o estudia, sin saber de sistemas. Es gratis y funciona con Claude, desde USD 20 al mes.

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/img/demo-es.jpg"><img src="docs/img/demo-es.webp" width="100%" alt="A Marta, que tiene una panadería, le preguntan los precios otra vez. Atajo ya tiene el mensaje escrito: ella apunta la cámara del celular a la pantalla, escoge a Carolina y se lo manda. Después le pide un cobro con sus palabras, y al otro día Atajo se acuerda de preguntar si lo vieron."></picture>

<sub>La página de verdad, con datos de ejemplo y sin las esperas. El celular es un dibujo. · [Read this in English](README.en.md)</sub>

## Qué hace por ti

- **Escribe el mensaje.** Los precios de siempre, el cobro con cariño, la respuesta difícil. Un clic y está en tu WhatsApp, en tu correo o en tu celular. Si es para varios, sale uno por uno, cada quien con su nombre.
- **Se acuerda.** De tu gente, de tus precios y de en qué ibas. Si alguien no te contesta, ese día ya tiene escrito el segundo mensaje.
- **Lee lo que te mandan.** El PDF, el chat, el Word viejo, la factura electrónica. Hasta la nota de voz: en Windows y Linux la escribe tu propio computador, sin mandarla a ningún lado. Si algo se vence mañana, te lo dice hoy.
- **Te ordena la semana.** Qué toca hoy, qué se vence y cuánto le falta a cada meta. Apuntas la cámara y te llevas el día en el celular.
- **Trabaja mientras no estás.** «Cada lunes a las 8, dime quién me debe»: cuando abres, ya está escrito.
- **Encuentra lo que no cuadra.** Una cita encima de otra. La misma clienta dos veces en la lista. La fila de tu Excel donde de 8 a 12 son cinco horas. Te lo muestra antes de que cueste.
- **Hace el documento.** Cotizaciones, contratos y cuentas en Word, PDF o Excel, con tu nombre, tu logo y tu color. O el trabajo de la universidad, en normas APA.
- **Aprende cuando lo corriges.** "Más corto", "a don Luis trátalo de usted": se lo dices una vez.
- **Nada sale solo.** Mandar, publicar, pagar o borrar espera tu sí.

**¿Y sirve?** Cuatro personas inventadas, que nadie había visto antes de la prueba, lo usaron una semana, cada una con sus archivos y su desorden. De cada 100 cosas que esperaban, Claude Code solo cumplió 83 y con Atajo, 89. [Cómo se midió y dónde falló](docs/medicion.md).

## Instálalo

Necesitas un computador y un [plan pago de Claude](https://claude.com/pricing), desde USD 20 al mes: Claude es la inteligencia artificial que lee y escribe. Atajo no cuesta nada.

**En Windows:**

1. [Baja Atajo](https://github.com/davidricardobc/atajo/archive/refs/heads/main.zip). Es un zip y pesa unos 3 MB.
2. Ábrelo, entra a la carpeta que trae y haz doble clic en **Atajo**.
3. Oprime **Instalar**.

<img src="docs/img/instalar-es.jpg" width="620" alt="La ventana para instalar Atajo: dice qué va a poner, cuánto cuesta el plan de Claude y tiene un botón, Instalar. Al lado, un ejemplo de lo que se le puede pedir">

Si Windows pregunta, es porque viene de internet: **Más información** y **Ejecutar de todas formas**. ¿No te deja, o algo falla? [Aquí está qué hacer](docs/preguntas.md#no-se-instala-qué-hago).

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

Atajo no tiene servidor, y quien lo hizo no ve nada. Claude sí lee lo que haga falta para contestarte, igual que cuando le escribes en su app.

Antes de publicar, borrar o abrir un archivo de claves, Atajo para y te pregunta. Ayuda mucho, pero no es infalible: [qué frena y qué no](docs/arquitectura.md#barreras-de-seguridad).

## Si programas

- **Lleva los cambios hasta producción.** Firmas una lista y los hace de a uno: los prueba, otro agente los revisa, los sube y mira que la página siga sana. Si uno la daña, vuelve a la versión de antes, lo corrige y lo intenta otra vez. [Qué se firma y qué no](docs/preguntas.md#puede-llevar-cambios-hasta-producción-sin-preguntarme-en-cada-uno).
- **Funciona en la nube.** Desde claude.ai/code o el celular, con el computador apagado y lo tuyo en un repositorio privado de tu GitHub. [Cómo se pone](docs/preguntas.md#y-con-el-computador-apagado-o-en-dos-computadores).
- **Se puede leer entero.** Es Node y archivos de texto, sin dependencias ni servidor. [Cómo está hecho](docs/arquitectura.md).

## Para saber más

- [Tu primera semana con Atajo](docs/primera-semana.md): un rato corto cada día.
- [Preguntas frecuentes](docs/preguntas.md): cuánto gasta, [por qué no Claude solo o Cowork](docs/preguntas.md#por-qué-no-claude-solo-o-cowork), cambiar de computador o quitarlo.
- [Todo lo que sabe hacer](docs/skills.md), con ejemplos para pedirlo.
- [Cómo ayudar](.github/CONTRIBUTING.md).

Y si le dices "muéstrame mi red", se abre todo en 3D. Un clic en un cliente y ves sus documentos y los archivos donde sale. No muestra plata ni teléfonos, para que la puedas proyectar.

<img src="docs/img/red-ejemplo.jpg" alt="La red de Atajo en 3D con datos de ejemplo: puntos de luz dentro de un cerebro, con la persona al centro y sus metas, proyectos y clientes conectados" width="100%">

---

Atajo lo hace [David Bajonero](https://github.com/davidricardobc). Es de código abierto, con licencia [MIT](LICENSE), y no es un producto de Anthropic. [Cambios](CHANGELOG.md) · [Créditos](docs/creditos.md)
