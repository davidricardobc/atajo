# Encargos de /app, rol por rol

El encargo es lo único que sabe el agente: va completo, apunta a archivos y dice qué es "hecho". Parte de la ficha de `plantillas/encargo-subagente.md`, suma los topes de `/orquestar` y lo propio del rol que está abajo.

## Bloque común (va en todos)

```
## Límites duros
- No leas ni muestres secretos: .env, .dev.vars, llaves, tokens, archivos de claves.
- <carpetas de producción o con datos reales> son solo de lectura. Nunca escribas en <ruta de datos reales>.
- Nada remoto: sin push, sin deploy, sin comandos contra el entorno de producción.
- Datos reales (montos, nombres, cuentas, textos) nunca entran a git, a fixtures, a la terminal ni a tu informe.
- Puerto asignado: <puerto>. Ocupados por otros, no se tocan: <lista>.
- No apagues procesos que no arrancaste. Al terminar, no dejes procesos tuyos vivos.
- git add con rutas exactas, nunca -A ni -am. Commits pequeños al cerrar cada pieza: qué cambió, por qué y cómo se probó.
- Windows: sin heredoc con rutas de Windows en Git Bash. Escribe los scripts a un archivo y córrelos desde ahí. En PowerShell 5.1, el mensaje de commit va en un archivo.
- Máximo 2 intentos por falla. A la segunda, anótala y sigue.
- Punto de control: si vas por unos <N> mil tokens, haz commit de lo que esté en verde y reporta qué falta.
- No va en esta ronda: <lista>.
- Textos de la app en <idioma>, frases cortas.
```

Reglas del bloque:

- Cada agente y cada demo tiene su puerto. Antes de asignar, mira qué puertos están ocupados, también por otras sesiones.
- La lista "No va en esta ronda" siempre es explícita.
- El informe final tiene máximo de líneas y trae: hecho, pruebas con número exacto, desvíos frente a la spec, lo que no se pudo verificar y hasta 2 cosas que estorbaron. Va en el mensaje final: a veces el agente no puede escribir archivos de informe.

## Investigación (nivel medio)

- Un documento por tema, con fuentes y fecha, y la lista numerada de preguntas que debe responder.
- "Verifica en la documentación oficial vigente. No des por hecho lo que recuerdes."
- Cada dato marcado como verificado, inferido o no verificado.
- Sin datos personales en las búsquedas.
- Informe: recomendación en 5 líneas, riesgos mayores y lo que no pudo verificar.
- El agente `investigador` del kit no busca en la web: para esto usa un subagente general con la ficha.

## Mapa del código (nivel medio)

- Secciones fijas: stack, carpetas, modelo de datos, cómo entra un dato hoy, sesión y permisos, cálculos clave, interfaz y tokens de diseño, pruebas y comandos, publicación, riesgos.
- Cada afirmación con ruta y línea.
- Corre la línea base de tipos y pruebas, no las de punta a punta.

## Entorno (nivel medio)

- Todo portátil dentro de una carpeta, sin variables globales ni permisos de administrador.
- Solo descargas de fuentes oficiales. Scripts de entorno que afectan solo la sesión.
- Prueba de humo de punta a punta y un LEEME con versiones, comandos comprobados y cómo quitarlo.

## Spec (el modelo más capaz)

- Orden de lectura: contexto, mapa del código, investigaciones y el código que haga falta.
- "Decisiones ya tomadas, no las reabras": las de la persona y las del orquestador.
- Secciones: resumen y principios, decisiones con porqué, modelo de datos con SQL, contrato de la API con JSON exacto, lógica central con casos de borde, textos exactos por pantalla, privacidad y amenazas, paquetes con dueño de archivos y "hecho" medible, plan de publicación, preguntas para la persona y riesgos.
- Las migraciones solo agregan. Lo que ya está en producción no se rompe.
- Un commit con la spec y las investigaciones.

## Contrato común (nivel difícil)

- Migraciones, tipos, configuración compartida y firmas de funciones comunes.
- Guía corta con los nombres exactos y las decisiones de detalle.
- Hecho: tipos en cero errores, pruebas de antes en verde, migraciones aplicadas en una base local limpia y en una con datos.

## Backend y núcleo (nivel difícil)

- Lista numerada de lo que construye, apuntando a secciones de la spec.
- Los casos de prueba obligatorios van escritos uno por uno en el "hecho".
- SQL siempre con parámetros. Cada ruta valida forma y tamaño antes de tocar la base.
- Los registros nunca llevan texto del usuario, montos ni nombres.
- Deja documentado cómo levantar el servidor local y cómo sacar credenciales de prueba.

## App de celular (nivel difícil)

- Solo su carpeta. Arranca del proyecto de humo del entorno.
- Trabaja contra el contrato: pruebas con un servidor simulado, y un servidor falso mínimo para el emulador que después se cambia por el real.
- Privacidad con prueba automática: lo que no está permitido no toca disco ni registros.
- Solo el emulador. Si aparece un aparato físico conectado, no se toca.
- Capturas de todas las pantallas en modo claro y oscuro, que el agente mira y corrige.
- Guion que revisa la versión de entrega: sin piezas de prueba, sin texto plano sensible, sin componentes expuestos de más.
- La llave de firma va fuera de git y nunca se imprime.

## Importadores y lectores (nivel difícil)

- Perfiles de formato como datos, lectura en el aparato y suma de control obligatoria.
- Números esperados de los archivos reales, ya comprobados por el orquestador: "si no llegas a estos números, el error es tuyo".
- Guion de verificación local que solo imprime conteos y "cuadra: sí o no".
- En git van solo fragmentos inventados con la misma forma.

## Interfaz (nivel difícil)

- Arranca cuando el backend ya funciona. Las pruebas de punta a punta usan las rutas reales.
- Reutiliza componentes y tokens. No inventa una estética nueva.
- Estados vacíos, de carga y de error diseñados. Nada cortado en el ancho de un celular.
- Toma capturas en claro y oscuro, las mira y corrige antes de cerrar.
- Si necesita un cambio en el backend, no lo hace: lo anota con precisión para el dueño.
- Lista "me equivoqué", cada punto con su paso de prueba:
  - Todo dato que la persona escribe (monto, nombre, categoría, marca) se puede corregir y borrar después, también en registros hechos a mano.
  - Un interruptor se guarda solo, sin un segundo paso obligatorio.
  - Un campo de plata dice si suma o si fija, y muestra el resultado antes de guardar.
  - Las acciones que cambian el sentido de un registro van aparte de las rápidas.
  - Cada enlace se prueba desde la pantalla donde la persona lo toca.
  - Las hojas se prueban en ventanas bajas y altas de celular (por ejemplo 360x640 y 412x915), con el teclado abierto.
  - Cada pantalla dice en una línea para qué sirve. Sin jerga en el menú.

## Ensayo con datos reales (el dueño del backend, retomado)

- Copia desechable, sin red, sin tocar el original. Se borra al terminar.
- El guion entra a git porque solo lleva lógica. Recibe las rutas por argumento.
- Imprime solo agregados: conteos, sumas, distribuciones.
- Debe dar el número que responde la pregunta del negocio.
- Si destapa un error propio, lo arregla con una prueba de datos inventados. Si es de criterio, lo reporta con números.

## Revisor de seguridad (nivel difícil, el esfuerzo más alto, solo lectura)

- "No tengo una hipótesis que confirmar: busca lo que esté mal."
- Foco, en orden: permisos y alcances, entrada no confiable, integridad del dato central (la plata, el inventario, lo que importe), compatibilidad con producción, privacidad, app de celular, secretos en git.
- Cada hallazgo: severidad, archivo y línea, cómo se reproduce y arreglo propuesto. Separa lo confirmado de lo posible.
- Cada sonda se escribe como "debe pasar": falla contra el commit viejo y pasa contra el arreglado. Una sonda que afirma el ataque confunde al leer el resultado.
- Sondas fuera del repo. Informe en el repo, sin commit.
- Veredicto: ¿se puede publicar?
- Segunda pasada: intenta romper cada arreglo y revisa lo que no alcanzó.

## Revisor visual (el modelo más capaz, solo lectura)

- Para quién es la app y qué debe sentir. La referencia visual que ya le gusta a la persona.
- Mira todas las capturas. Hasta 12 ajustes por app, marcados como obligatorio o mejora, con el cambio exacto.
- Coherencia entre apps, textos con su reemplazo y "lo que está bien y no se toca".
- No propone rediseños ni funciones nuevas.

## Mensaje a un agente retomado

- Primera línea: qué es y por qué ahora.
- Qué ya verificó el orquestador de su trabajo.
- Qué cambió en el repo desde que cerró (uniones, commit actual).
- La lista nueva, numerada y con prioridad.
- Tope de tokens e informe corto.
- Si otro agente trabaja en la misma carpeta, dilo.

> Atajo · © 2026 David Bajonero · MIT
