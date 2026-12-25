# Créditos

Atajo es un producto original de David Bajonero. Se escribió desde cero, en español.

Varias ideas llegaron de la comunidad de código abierto. Aquí está cada fuente, su licencia y la idea que inspiró. **Ningún texto reutilizado**: de estos repos se tomaron ideas, no archivos ni pasajes.

| Fuente | Licencia | Idea que inspiró |
|---|---|---|
| [obra/superpowers](https://github.com/obra/superpowers) (Jesse Vincent) | MIT | Entender, especificar, delegar y revisar, como forma de orquestar subagentes; evidencia fresca antes de decir "listo"; verificar una revisión antes de aplicarla |
| [felipeam86/pipe-skills](https://github.com/felipeam86/pipe-skills) | MIT | Del issue a un PR en borrador con revisor de contexto limpio y tope de rondas; veredicto primero con hallazgos probados; preparar la salida antes de ausentarse; promover una corrección a regla en su nivel; dejar los documentos en su estado final |
| [mattpocock/skills](https://github.com/mattpocock/skills) (Matt Pocock) | MIT | Revisar en dos ejes; cuerpo del PR con evidencia y riesgo del merge; traspaso que no repite lo ya escrito; preferir el chequeo a la regla |
| [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) (Addy Osmani) | MIT | Entrevistar con una pregunta a la vez y una hipótesis; revisión adversarial con contexto nuevo; lista de "terminado" antes de publicar |
| [affaan-m/ECC](https://github.com/affaan-m/ECC) | MIT | Correcciones repetidas que se vuelven reglas permanentes |
| [thedotmack/claude-mem](https://github.com/thedotmack/claude-mem) | Apache-2.0 | Cargar la memoria al iniciar la sesión con un hook |
| [kepano/obsidian-skills](https://github.com/kepano/obsidian-skills) | MIT | Enlaces `[[nota]]` bien escritos y doble vía de instalación |
| [wshobson/agents](https://github.com/wshobson/agents) | MIT | Un marketplace con varios plugins pequeños por tema |
| [eugeniughelbur/obsidian-second-brain](https://github.com/eugeniughelbur/obsidian-second-brain) | MIT | Cada hecho guardado es atemporal, fechado o un puntero a su fuente |
| [Vadim2090/ai-agent-os](https://github.com/Vadim2090/ai-agent-os) | MIT | Una línea de bitácora por sesión; la carpeta define el contexto |
| [phuryn/pm-skills](https://github.com/phuryn/pm-skills) | MIT | Ordenar las skills por momento del trabajo |
| [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman) | Apache-2.0 | Un modo de respuesta breve, opcional, para ahorrar tokens |
| [mksglu/context-mode](https://github.com/mksglu/context-mode) | ELv2 | Consultar un índice pequeño antes de abrir archivos (solo la idea; nada de su código) |
| [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) | sin licencia | Un archivo de instrucciones corto y de conducta (solo la idea) |
| [coleam00/second-brain-skills](https://github.com/coleam00/second-brain-skills) | sin licencia | Un solo archivo de voz que usan todas las skills (solo la idea) |
| [alirezarezvani/gaios](https://github.com/alirezarezvani/gaios) | sin licencia clara | Revisar las notas en busca de datos personales filtrados (solo la idea) |
| Kit público de sistema operativo personal de Nate Herk ([github.com/nateherkai](https://github.com/nateherkai)) | MIT | La categoría misma: un kit que arranca con una entrevista y se revisa solo. Referencia de categoría |
| [anthropics/skills](https://github.com/anthropics/skills) y la [documentación de Claude Code](https://code.claude.com/docs) | según cada fuente | El formato de skills, hooks, plugins y marketplaces |

## Fuentes tipográficas

La página de `/red` incrusta dos fuentes, y la página pública de Atajo, otras dos. Cada una lleva su licencia al lado, en `plantillas/red/fuentes/` y en `docs/sitio/`:

| Fuente | Licencia | Dónde se usa |
|---|---|---|
| [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) | SIL Open Font License 1.1 | Títulos y rótulos de la red, y títulos de la página pública |
| [Geist Mono](https://github.com/vercel/geist-font) | SIL Open Font License 1.1 | Datos y teclas de la red |
| [Martian Mono](https://github.com/evilmartians/mono) | SIL Open Font License 1.1 | Lo que está en los archivos, en la página pública |

## Motor 3D de la red

La vista 3D de `/red` dibuja con [three.js](https://github.com/mrdoob/three.js) (MIT, © 2010-2024 three.js authors), que viaja empaquetado en `plantillas/red/plantilla/red3d.min.js` con su licencia completa adentro. El cerebro, las neuronas y los efectos son código de Atajo: no hay modelos, escaneos ni texturas de terceros.

## Las notas de voz

No vienen en el kit. Si dices que sí, Atajo baja una sola vez, de sus páginas oficiales, dos piezas gratis:

| Pieza | Licencia | Qué hace |
|---|---|---|
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) (Georgi Gerganov y colaboradores) | MIT | Corre el modelo en tu computador |
| [Parakeet TDT 0.6B v3](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3), de NVIDIA, en la [versión para whisper.cpp](https://huggingface.co/ggml-org/parakeet-GGUF) | CC BY 4.0 | Pasa la voz a texto. Se usa comprimido a 4 bits, sin otros cambios |

## El marco de Atajo

"Escuchar, Decidir, Entregar" y el ritual semanal "Oír, Ofrecer, Operar" nacen del curso de David Bajonero **El Arte de Vender sin Vender**: vender es ayudar a decidir, y la venta empieza cuando escuchas.

Para revisar que no se colara texto ajeno, el kit trae `scripts/originalidad.mjs`.

© 2026 David Bajonero · MIT
