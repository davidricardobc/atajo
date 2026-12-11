---
name: video
description: Usa esta skill cuando la persona quiera convertir una toma de celular (su cara y su voz) en un video vertical editado con código, con cortes de pausas y errores, color, voz pareja, subtítulos palabra por palabra y gráficos animados en Remotion. Se activa con "edita este video", "editemos la toma", "hazme el video vertical", "ponle subtítulos palabra por palabra", "corta las pausas del video", "arma el reel con esta grabación". Deja el video en el computador para revisarlo; publicarlo pasa por /publicar. In English, "edit this video", "cut the pauses", "add word by word captions", "make a vertical video from my take".
---

# Video

Convierte una toma de celular (una persona hablando a cámara, una sola toma) en un video vertical de 1080x1920: cortes con criterio, color, voz pareja, subtítulos palabra por palabra y gráficos hechos con código. El video queda en el computador para que la persona lo revise. Desde aquí no se publica nada.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, esta skill está instalada como plugin sin el kit: avisa y ofrece instalarlo (ver README). Los scripts de apoyo están en `scripts/video/` del kit. En los comandos de abajo, `<kit>` es la raíz del kit. Corren con Node, sin dependencias, llaman a ffmpeg y ffprobe, y todos traen `--ayuda`.

## Dónde vive el proyecto de video

- El proyecto de Remotion (con su `node_modules`, la toma y los renders) va **fuera del kit**, en una carpeta que la persona escoge, por ejemplo `Videos/<nombre-del-video>/`. Pesa cientos de megas y no debe mezclarse con el kit.
- En el kit queda solo una nota: `proyectos/<nombre>/video.md` con la ruta del proyecto, la toma original, los cortes decididos y en qué paso va. `proyectos/` está fuera de git.
- Si la persona prefiere todo junto, `proyectos/<nombre>/video/` también sirve porque está fuera de git. No lo recomiendes si la carpeta del kit se sincroniza con la nube.
- Pregunta la carpeta una sola vez y anótala en la nota.

## Paso 0. Requisitos

Corre `node <kit>/scripts/video/requisitos.mjs` y agrega `--proyecto <carpeta>`, `--whisper <ejecutable>` y `--modelo <archivo>` cuando ya existan. Lo que falte se instala así:

- **Node 18 o superior**: https://nodejs.org.
- **ffmpeg y ffprobe** en el PATH (vienen juntos). Windows: `winget install Gyan.FFmpeg`. Mac con Homebrew: `brew install ffmpeg`. Debian o Ubuntu: `sudo apt install ffmpeg`. Otras opciones en https://ffmpeg.org/download.html. Después cierra y abre la terminal. Si queda en otra carpeta, pon la ruta completa en las variables `ATAJO_FFMPEG` y `ATAJO_FFPROBE`. ffmpeg es software libre (LGPL o GPL, según la compilación).
- **whisper.cpp con un modelo.** Transcribe en el computador, sin mandar el audio a ningún servicio. Dos caminos:
  - Desde el proyecto de Remotion: `npm install @remotion/install-whisper-cpp` y un script corto que llame a `installWhisperCpp({ to: 'whisper', version: '1.5.5' })` y a `downloadWhisperModel({ model: 'medium', folder: 'whisper' })`. Con la versión 1.5.5 (la probada con esta skill) el ejecutable queda en `whisper/main` (`main.exe` en Windows) y el modelo en `whisper/ggml-medium.bin`. En Mac y Linux puede compilar y pedir herramientas de compilación: confirma en la documentación de Remotion.
  - Directo del proyecto oficial, https://github.com/ggml-org/whisper.cpp, con sus binarios o compilándolo. En versiones nuevas el ejecutable se llama `whisper-cli`. Confirma los pasos en su README.
  - Modelo `medium` para español (más preciso); `small` si el computador es lento. whisper.cpp y sus modelos tienen licencia MIT.
  - Guarda las rutas en las variables `WHISPER_CPP` y `WHISPER_MODELO`, o pásalas con `--whisper` y `--modelo`.
- **Proyecto de Remotion.** La primera vez, `npx create-video@latest` con la plantilla en blanco y TypeScript, y la estructura de [remotion.md](remotion.md). Remotion es gratis para personas y equipos pequeños; las empresas más grandes necesitan licencia de empresa: que la persona lo confirme en https://www.remotion.dev/license.

## Pasos

1. **Ubicar y revisar la toma.** Si la ruta no está clara, busca los `.mp4` y `.mov` más recientes antes de preguntar. Copia la toma a `trabajo/` del proyecto: la original no se toca. `node <kit>/scripts/video/revisar-toma.mjs trabajo/toma.mp4` dice duración, orientación real, rotación, códec, HDR y audio. Los celulares que graban HEVC 4K con rotación guardan la imagen acostada y la giran al reproducir: el script dice cómo se ve de verdad y avisa lo que hay que resolver.

2. **Transcribir antes de editar.** `node <kit>/scripts/video/transcribir.mjs trabajo/toma.mp4 --salida trabajo/palabras-toma.json --vocabulario "nombres y términos que se dicen"`. Lee la transcripción completa antes de decidir un solo corte.

3. **Decidir los cortes con criterio.** Propón la lista a la persona, cada corte con su segundo de inicio y fin y el porqué:
   - Errores, frases repetidas, arranques en falso y muletillas largas: fuera.
   - Afirmaciones que el producto o el servicio no cumple: fuera, y se le avisa a la persona. Si dice que algo "lo arregla" y en realidad solo lo detecta, ese tramo no queda.
   - Cifras o nombres que no se pueden confirmar: se marcan y se pregunta.
   - Para cortar exacto, mira la energía del audio: `node <kit>/scripts/video/energia.mjs trabajo/toma.mp4 <segundo>` (ventanas de 40 ms). Los tiempos de la transcripción se adelantan después de una pausa, así que el corte va donde baja la voz de verdad, no donde dice la transcripción.

4. **Color antes de cortar.** El grado se elige mirando toda la toma, porque la luz y la piel cambian de un momento a otro. Escribe 3 o 4 grados en `trabajo/grados.txt`, una línea por grado con `nombre | filtro de ffmpeg` (por ejemplo `calido | eq=contrast=1.06:saturation=0.92,colortemperature=temperature=5600`). Compáralos lado a lado en dos o tres momentos: `node <kit>/scripts/video/cuadros.mjs trabajo/toma.mp4 --tiempos 5,30,55 --grados trabajo/grados.txt --salida trabajo/color`. Abre `trabajo/color/comparacion.png` y que la persona escoja. Piel natural antes que efecto.
   - Estabilizar es opcional y necesita un ffmpeg con vidstab. Se hace sobre la toma completa, antes de cortar. No está probado en este kit.

5. **Texto corregido por escena.** `escenas.json` en el proyecto, en orden: `[{ "id": "gancho", "texto": "..." }]`. Es lo que se dijo de verdad, bien escrito (nombres propios, términos técnicos, tildes), sin los tramos cortados. Si un nombre no se puede confirmar, no va en los subtítulos. Una escena por idea; su `id` es el que usa `src/escenas.tsx`.

6. **Toma limpia.** Primero la propuesta: `node <kit>/scripts/video/pausas.mjs trabajo/toma.mp4 --cortes a-b,c-d`. Deja cada pausa en 0,24 s y quita los cortes del paso 3. Si está bien, repite con `--aplicar trabajo/toma-cortada.mp4 --grado "<filtro elegido>" --fps 30`. Después la voz: `node <kit>/scripts/video/audio.mjs trabajo/toma-cortada.mp4 public/toma-limpia.mp4 --limpiar` (baja ruido y deja el volumen en -14 LUFS; muestra el antes y el después).

7. **Confirmar que ninguna frase quedó cortada.** Vuelve a transcribir la toma limpia: `node <kit>/scripts/video/transcribir.mjs public/toma-limpia.mp4 --salida trabajo/palabras.json`. Compárala con `escenas.json`. Si falta una palabra o una frase termina a medias, ajusta el corte y repite el paso 6.

8. **Línea de tiempo por palabra.** `node <kit>/scripts/video/linea-de-tiempo.mjs --escenas escenas.json --palabras trabajo/palabras.json --toma public/toma-limpia.mp4 --salida public/linea-de-tiempo.json`. Ajusta cada palabra a los silencios reales y dice el porcentaje de coincidencia. Por debajo de 85 %, `escenas.json` no dice lo que se dijo: corrígelo antes de seguir.

9. **Escenas y gráficos.** En `src/escenas.tsx`, un componente por escena (terminal, captura, tarjeta, cifra) que entra cuando se dice su palabra clave. Lo que aparece en pantalla sale de evidencia real: salidas de comandos, capturas, reportes. Recortar o reformatear para vertical está bien; inventar resultados no. Música y efectos: propios, sintetizados o con licencia clara, y se anota de dónde salió cada uno.

10. **Revisión visual.** Cuadros sueltos en los momentos clave con `npx remotion still Principal trabajo/cuadros/f0120.png --frame=120 --scale=0.5`, y una hoja de contacto: `node <kit>/scripts/video/cuadros.mjs <video> --cantidad 16 --zonas --salida trabajo/revision`. Busca texto que se sale, cosas tapadas, subtítulos encima de gráficos y contenido dentro de las franjas rojas (las zonas que tapan las redes, aproximadas). Corrige y repite hasta que la hoja salga limpia.

11. **Render final y entrega local.** Dentro del proyecto, `npx remotion render Principal trabajo/final.mp4 --crf=18`. Revisa la salida con `revisar-toma.mjs` (1080x1920, con audio) y `audio.mjs trabajo/final.mp4 --medir` (cerca de -14 LUFS). Copia el MP4 a la carpeta de entregas que escogió la persona y ábrelo con `node scripts/abrir.mjs <ruta>` desde la raíz del kit. Cuéntale en una lista corta qué se cortó y por qué, y qué quedó por decidir.

12. **Deja rastro.** Una línea en el diario (`node scripts/diario.mjs "texto"`) y el estado en `proyectos/<nombre>/video.md`.

## Reglas

- Lo que aparece en pantalla sale de evidencia real. Sin cifras, capturas ni resultados inventados.
- Esta skill no publica ni sube el video. Publicarlo en redes o mandarlo a un cliente pasa por `/publicar`.
- Sin secretos, contraseñas, tokens, pedidos ni datos de clientes en las capturas. Si una captura los trae, se recorta o se tapa antes de usarla.
- La toma original no se modifica: todo sale en copias dentro de `trabajo/` y `public/`.
- Textos hacia afuera con la voz de la persona (descripción, títulos): siempre como borrador.

## Qué está probado

- Con pruebas automáticas sobre un clip sintético (`scripts/pruebas/video.test.mjs`): `requisitos.mjs`, `revisar-toma.mjs`, `pausas.mjs` (propuesta y toma limpia), `energia.mjs`, `cuadros.mjs` (hoja, grados y zonas), `audio.mjs` y `linea-de-tiempo.mjs`.
- A mano, en Windows con whisper.cpp 1.5.5: `transcribir.mjs` sobre una voz sintética, la línea de tiempo con esa transcripción y cuadros renderizados con la estructura de [remotion.md](remotion.md). La prueba automática de whisper corre solo si existen `WHISPER_CPP` y `WHISPER_MODELO`.
- Sin probar en el kit (experimental): estabilización con vidstab, el render final completo, el paso de HDR a SDR y la instalación de whisper en Mac y Linux.

## Qué guarda y dónde

- En el proyecto de video, fuera del kit: `trabajo/` (copias, transcripciones, cuadros, comparaciones y el render), `public/` (toma limpia y línea de tiempo) y `escenas.json`.
- En el kit: `proyectos/<nombre>/video.md` y una línea en el diario.

## Qué requiere un sí

- Los cortes de contenido del paso 3 y el grado de color del paso 4.
- Usar música o efectos de terceros.
- Publicar, subir o mandar el video: siempre por `/publicar`.

> Atajo · © 2026 David Bajonero · MIT
