---
name: app
description: Construye una aplicación o una función grande de punta a punta con un equipo de agentes (app web o instalable, backend, app de celular, o varias juntas), para la persona o para un cliente. Va de las preguntas de arranque al terreno, la spec con contrato, la construcción en paralelo sin choques, la integración, el ensayo con datos reales, la revisión de seguridad independiente, los límites de la plataforma, la revisión visual, el ensayo en el aparato real, la publicación con el sí y la primera sesión de uso real. Úsala cuando digan "constrúyeme una app de…", "hagamos la app de…", "arma el backend y la app", "quiero una aplicación que…", "nueva versión grande de mi app" o "llévalo de la idea a publicado". In English, "build me an app", "build this end to end", "ship a new app".
---

# App: de la idea a publicada con un equipo de agentes

El orquestador (tu sesión principal) parte el trabajo, lanza a los agentes, verifica lo barato y decide. Los subagentes investigan, escriben la spec, construyen y revisan. La persona decide el alcance, prueba en su aparato y da el sí para publicar.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, esta skill está instalada como plugin sin el kit: avisa y ofrece instalarlo (ver README).

Antes de lanzar cada fase pasa por `/orquestar` (modelo, esfuerzo y topes). Archivos de apoyo, se leen cuando toca:

- [encargos.md](encargos.md): la plantilla de encargo de cada rol y el bloque común de límites. Antes de lanzar cada fase.
- [lecciones.md](lecciones.md): lo que sale mal construyendo apps con agentes y cómo evitarlo. Al planear y antes de publicar.

## Cuándo usarla y cuándo no

- **Sí:** una app nueva, o una ronda grande sobre una que ya existe (varios módulos, datos reales, algo que va a producción).
- **No:** un arreglo puntual o una pantalla suelta (directo, o `/implementar` si hay issue). Un sitio que ya funciona y se quiere ver mejor (`/diseno`). Un encargo con partes independientes que no comparten código (`/equipo`).
- Pasa el filtro de prioridades. Si es para un cliente, `/diagnostico` y `/propuesta` van primero.

## Principios

1. **El orquestador no construye ni lee código largo.** Lee informes cortos, verifica lo barato y decide.
2. **Lo escrito manda.** La spec y el contrato viven en el repo. Cada agente lee archivos, no resúmenes del chat.
3. **Un dueño por carpeta.** Dos agentes nunca tocan el mismo archivo. Si hace falta un cambio, lo hace el dueño.
4. **Una carpeta de trabajo y un puerto por agente.** Ningún puerto se repite entre agentes ni con procesos de la persona.
5. **Quien construye no se revisa solo.** Seguridad y diseño los mira un agente que no vio el razonamiento del constructor.
6. **Siempre se dice qué verificó el orquestador y qué solo reportó el agente.**
7. **Datos reales y aparato real antes de publicar.** El emulador y los datos inventados no muestran todo.
8. **Publicar es de la persona.** Pasa por `/publicar`, con resultado, pruebas, impacto y cómo devolverse.

## Fases

Cada fase deja un entregable en el repo del proyecto y una línea en el diario (`node scripts/diario.mjs "texto"`).

### 0. Preguntas de arranque (con la persona presente)

Lee lo que ya exista (`proyectos/indice.md`, la ficha del proyecto, el repo) y pregunta solo lo que es decisión suya. Máximo 4 preguntas, cada una con tu recomendación:

- Muestras reales: ¿las entrega ya o la app las captura? Nunca se inventan formatos de terceros (bancos, proveedores, sistemas ajenos).
- Archivos reales para probar y dónde quedan: una carpeta fuera de git.
- Funciones dudosas del alcance: sí o no.
- Tope de gasto de la ronda.

Deja escrito lo que das por hecho: rama base, que todo queda local hasta el sí y cómo se prueba.

### 1. Terreno (en paralelo, nivel medio)

- Investigación técnica, de producto y de formatos: 2 o 3 agentes, un documento cada uno con fuentes, separando lo verificado de lo inferido.
- Mapa del código si la app ya existe: rutas con línea, comandos de prueba y línea base (cuántas pruebas pasan hoy).
- Entorno: herramientas que falten, portátiles y dentro de una carpeta, con una prueba de humo.

Mientras corren, crea la rama, la carpeta de trabajo y la de muestras. Abre tú los archivos reales que deje la persona (que abran, cuántas filas, que sumen) y pásale el formato real al agente de la spec.

### 2. Spec (un agente, el modelo más capaz)

Un documento con: decisiones y su porqué, modelo de datos, **contrato exacto de la API**, textos de cada pantalla, privacidad y amenazas, paquetes de construcción con dueño de archivos y "hecho" medible, plan de publicación y preguntas para la persona.

El orquestador lee la spec completa. Lo que la persona no alcance a responder se resuelve según su nivel de autonomía: en equilibrado o autónomo escoges la opción segura, la anotas en `decisiones/registro.md` y sigues; en prudente, esperas.

### 3. Contrato común (un agente, nivel difícil, corto)

Migraciones, tipos, configuración compartida y firmas de las funciones que varios van a usar, más una guía corta de dónde quedó cada cosa. Verifica tú tipos y pruebas antes de seguir.

### 4. Construcción en paralelo (nivel difícil, una carpeta por paquete)

- Backend, app de celular e importadores van a la vez, cada uno en su rama y su carpeta (`git worktree`).
- La interfaz va **después** del backend, sobre la API que ya funciona.
- Lo que todavía no existe se simula con un servidor falso que cumple el contrato, y después se repite contra el real.
- Cada informe de cierre trae pruebas con número exacto, desvíos frente a la spec y lo que no se pudo verificar.

### 5. Integración (el orquestador une, los dueños arreglan)

- Une las ramas una por una y corre la batería completa después de cada unión.
- Cada pieza se prueba contra las demás de verdad: la app contra el backend real, la interfaz contra la API real.
- Los desajustes los arregla el dueño de la carpeta, retomado con su contexto.

### 6. Ensayo con datos reales (el dueño del backend)

Sobre una **copia desechable** de los datos reales, sin red y sin tocar el original. Reporta solo sumas y conteos. Debe responder la pregunta del negocio: ¿esto arregla el problema que motivó la ronda? Se repite después de cada tanda de arreglos y el número no debe cambiar.

### 7. Revisión de seguridad (un agente aparte, solo lectura, el esfuerzo más alto)

- Independiente y sin hipótesis que confirmar. Reproduce cada hallazgo con una prueba.
- El dueño del código arregla, cada arreglo con su prueba de regresión.
- El mismo revisor confirma los arreglos e intenta romperlos. Se repite mientras salgan hallazgos altos o medios en código nuevo.
- Todo cambio grande posterior vuelve a pasar por el revisor.
- Si la app toca datos de personas, inicio de sesión o pagos, además `/seguridad` antes de publicar.

### 8. Límites de la plataforma (el dueño del backend)

Antes de publicar, medir contra el plan real de hospedaje: tiempo de CPU por petición, consultas por petición, tamaño de lotes. Los límites se confirman en la documentación oficial, no de memoria. Si no cabe, se rediseña o se le lleva a la persona el costo del plan pago.

### 9. Revisión visual (un agente aparte, solo lectura)

Mira todas las capturas contra la referencia que le gusta a la persona y entrega una lista corta: obligatorios y mejoras, cada uno con el cambio exacto. Lo aplican los dueños de la interfaz. Si hay dos apps, revisa que se vean de la misma familia. Para un pulido mayor, `/diseno` después.

### 10. Demostración local y ensayo en el aparato real

- Un guion de doble clic que abre la app con los datos reales sobre una base aparte, en un puerto propio.
- Una variante de ensayo de la app de celular, con otro identificador, que habla con el servidor local por cable y convive con la definitiva.
- La persona prueba lo que solo se prueba en su aparato. Lo que falle se diagnostica con una versión que registra **por qué puerta** se descartó cada cosa, nunca el contenido.

### 11. Publicación (por `/publicar`)

Muestra resultado, tabla de pruebas, qué cambia en producción, cómo devolverse y lo que no quedó cubierto. Con el sí, para esa acción:

1. Respaldo y conteos antes.
2. Migraciones que solo agregan, y verificar.
3. Desplegar y verificar leyendo: versión servida, rutas nuevas, secretos presentes por nombre, conteos iguales.
4. Instalar la app definitiva y que la persona haga una prueba real.

Si el entorno bloquea el despliegue, deja los comandos exactos para que la persona los corra y verifica después con lecturas.

### 12. Primera sesión de uso real (la persona usa, el orquestador anota)

Justo después de publicar. La ronda no se cierra sin esto.

- La persona usa la app en su aparato unos 30 minutos y dicta lo que encuentra, sin filtrar.
- Diagnostica cada punto antes de mandar a arreglar: estado en producción (columnas de estado y motivos, no contenido) y código.
- Los arreglos van por tandas. Cada tanda es un despliegue pequeño, con batería completa antes y su sí.
- Antes de la sesión, repasa la lista "me equivoqué" de [encargos.md](encargos.md).
- El código nuevo de esta fase también va al revisor de seguridad si toca plata, permisos o datos personales.

### 13. Cierre

- Documento de entrega en el repo: qué quedó, tabla de pruebas, cómo verlo, cómo publicar, cómo devolverse, límites conocidos y pendientes.
- La ficha en `proyectos/<nombre>/`, las decisiones en `decisiones/registro.md` y una línea en el diario.
- Gasto por agente y por modelo, sumado con cuidado (sección 6 de `/orquestar`).
- Lecciones nuevas a `conocimiento/` con `/aprender`. `lecciones.md` es del kit: si quieres tu versión, copia la skill como `mi-app`.

## Relevo entre sesiones

Una ronda larga llena la conversación y retomarla sale caro. El estado vive en un archivo, no en el chat. Reglas generales del traspaso en `/relevo`; lo propio de una app:

- Un `ESTADO.md` por ronda en el repo del proyecto (por ejemplo `docs/<ronda>/ESTADO.md`), de máximo 40 líneas: qué está publicado (versión, commit, fecha, cómo devolverse), dónde está cada cosa (ramas, carpetas, documentos), última batería (números y commit), pendientes separando los de la persona, qué falta probar en el aparato real y las trampas del proyecto (publicación, puertos, datos reales).
- Se actualiza en cada hito y siempre antes de pausar, de un corte por cupo o de que la persona se vaya. Si quedan agentes corriendo, dice cuáles, en qué carpeta y qué se espera de cada uno.
- `bitacora/ahora.md` y la ficha del proyecto apuntan a ese archivo, sin repetirlo.
- Cuando la conversación ya pasó por varias fases, recomienda una nueva y dale a la persona la frase exacta para retomar. La sesión nueva lee `ESTADO.md`, no la conversación vieja.

## Modelo por pieza

Niveles de `guias/orquestacion.md`; topes y esfuerzo, de `/orquestar`.

| Pieza | Nivel | Esfuerzo |
|---|---|---|
| Investigación, mapa del código, entorno | medio | medio |
| Spec y arquitectura | difícil, el modelo más capaz | predeterminado |
| Contrato, backend, app de celular, importadores, interfaz | difícil | alto |
| Revisión de seguridad | difícil | el más alto disponible |
| Revisión visual | difícil, el modelo más capaz | predeterminado |
| Verificación barata, uniones, documento de entrega | el orquestador | |

Referencia de una ronda real (app de celular, backend, web instalable, importador y tres pasadas de seguridad): unos 0,8 M de tokens del modelo de nivel medio, 0,7 M del más capaz y cerca de 4 M del de nivel difícil, más el hilo principal. Más de la mitad del modelo difícil se fue en revisar, arreglar e integrar. Para una ronda más pequeña, recorta alcance, no revisiones.

## Lo que la persona ve en cada avance

- Primero lo que necesita su acción. Después el estado.
- Qué verificaste tú y qué reportó el agente.
- Capturas de las pantallas apenas existan.
- El gasto acumulado por modelo.
- Los errores propios, dichos de frente.

## Qué requiere un sí

- El alcance y el tope de gasto de la ronda (fase 0).
- Cada publicación, cada tanda de arreglos desplegada y cada migración en producción, por `/publicar`.
- Pagar un plan de hospedaje o cualquier servicio.
- Mensajes a clientes o a usuarios de la app con el nombre de la persona: borrador primero.

> Atajo · © 2026 David Bajonero · MIT
