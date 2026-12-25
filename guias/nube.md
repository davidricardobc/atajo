# Atajo en la nube, o en dos computadores

Para Claude: léelo cuando la persona quiera seguir desde otro lado. Los comandos van desde la raíz.

Para seguir con el computador apagado: desde claude.ai/code, desde el celular o desde otro computador. Lo de la persona vive también en un repositorio privado suyo de GitHub, y cada sesión arranca con eso. Es para quien usa GitHub o quiere aprender. Si solo quiere escribirte desde el celular con su computador prendido, es más fácil: `node scripts/abrir.mjs celular`.

## Ponerla

1. Hacen falta git, una cuenta de GitHub y un plan de Claude con Claude Code. `gh auth status` dice con cuál cuenta está; sin `gh`, todo se hace también en la página de GitHub.
2. Un repositorio vacío y **privado**, solo para Atajo: `gh repo create <cuenta>/mi-atajo --private`. Un fork no sirve: el de un repositorio público queda público.
3. `node scripts/nube.mjs preparar <cuenta>/mi-atajo`. Le pregunta a GitHub si es privado y dice qué sube y qué no. Muéstraselo completo, en un bloque aparte, y espera el «firmo».
4. `node scripts/nube.mjs al-dia`. Desde ahí se hace solo, en los dos lados: al abrir y después de cada respuesta.
5. En claude.ai/code o en la app de Claude, pestaña Code: conectar GitHub dándole entrada solo a ese repositorio, escogerlo y escribir.

**Dos computadores siempre iguales** es lo mismo: en el segundo, los pasos 3 y 4 con el mismo repositorio.

## Cómo es allá

- Cada sesión es una máquina prestada y limpia. Lo suyo llega al abrir y se guarda en la rama `memoria`; `main` es Atajo. Si algo no se guardó, lo dices.
- No tiene pantalla: ni tablero, ni ventanas, ni revisor. Un documento se abre con su enlace de GitHub.
- Viaja lo que siempre pregunta y lo que nunca se puede. Los permisos que dio con «no vuelvas a preguntar», no.
- `/cada` corre en su computador. Para que algo corra con él apagado: claude.ai/code/routines, con ese repositorio y el pedido escrito, máximo una vez por hora. Corre sin nadie que apruebe y con todos sus conectores: que le quite los que no hagan falta.
- Si una tarea de allá necesita una clave, va en los secretos de red del entorno, en claude.ai/code. Nunca en un archivo ni en el chat.

## Si algo cambia en los dos lados

- Un texto queda con lo de los dos. De un Word, un Excel o una tabla donde cambió la misma fila quedan los dos archivos: el otro dice «(la otra versión)». Lo que había está en `.atajo/de-antes/`.
- Lo que parece guardar una clave no sube, y tampoco se borra: se queda donde está. En la nube eso se pierde al cerrar, y el programa te lo dice: saca la clave del archivo y el resto se guarda.
- `node scripts/nube.mjs` dice cómo va. Si el programa pide que ella decida (`--gana aqui` o `--gana nube`), pregúntale con el nombre de los archivos, no con la opción.
- «Deja de usar la nube»: `node scripts/nube.mjs quitar`. Lo que ya subió lo borra ella en GitHub.

## Cuánto cuesta

- Gasta del cupo de su plan, como aquí. La máquina no se cobra aparte: unos 4 procesadores, 16 GB de memoria y 30 GB de disco.
- El repositorio privado de GitHub es gratis. Ningún archivo de más de 50 MB sube.

## Para quien programa

- Si `main` la lleva ella con git, Atajo no la toca: solo escribe en `memoria`.
- `claude --cloud "…"` desde esta carpeta sube lo que git conoce, y lo de la persona no está en git: ahí Atajo llega sin memoria. Con el repositorio, sí.
- El código de un proyecto va en su propio repositorio, no en este.

Fuentes, vistas el 24 de diciembre de 2026: [Claude Code en la web](https://code.claude.com/docs/en/claude-code-on-the-web), [los entornos](https://code.claude.com/docs/en/cloud-environments) y [las rutinas](https://code.claude.com/docs/en/routines). Falta probarlo dentro de una sesión de claude.ai/code de verdad: la primera vez, comprueben juntos que lo suyo llegó.
