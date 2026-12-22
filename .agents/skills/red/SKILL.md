---
name: red
description: Usa esta skill cuando la persona diga "muéstrame mi red", "abre mi red", "quiero ver mi sistema", "abre el cerebro", "muéstrales lo que hemos construido" o termine /arranque. Lee sus archivos (perfil, prioridades, proyectos, decisiones, bitácora, skills, agentes y herramientas), arma su red en 3D como neuronas dentro de un cerebro, con una versión plana para equipos sencillos, y la abre en el navegador sin internet.
---

# Red

Convierte lo que Atajo sabe de la persona en algo que se puede recorrer: se entra a un cerebro y adentro está ella al centro, sus 3 prioridades cerca, sus proyectos y frentes abiertos alrededor y, más afuera, sus skills, agentes, herramientas, decisiones y aprendizajes. Todo sale de los archivos; nada se inventa. Son páginas locales, sin internet.

Hay dos vistas de la misma red: la 3D, que es la que abre, y la plana, que corre en cualquier equipo. Si el computador no tiene tarjeta gráfica o va muy lento, la 3D pasa sola a la plana y dice por qué.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, avisa que falta el kit.

## Pasos

1. Corre `node scripts/red.mjs` (un solo comando, sin `cd` ni `&&`). Escribe `red/red.json`, `red/3d.html` y `red/index.html`, y abre la 3D.
   - Si la persona pide la versión plana: `node scripts/red.mjs --plana`. Si la prefiere siempre, agrega `"red_vista": "plana"` a `kit.local.json`.
   - Si quiere mostrar Atajo sin enseñar sus datos: `node scripts/red.mjs --ejemplo` abre la red de una persona ficticia.
2. Responde en tres líneas cortas:
   - Qué está viendo: "Entras a un cerebro: tú al centro, tus prioridades cerca y tus proyectos alrededor. Son N neuronas" (el número lo dice el script).
   - Una cosa que se ve en ella, por ejemplo la prioridad con más proyectos o la que no tiene ninguno.
   - Cómo crece: "Cada proyecto que conectes con `/conectar`, cada decisión y cada aprendizaje que guardes suma una neurona. Vuelve a escribir `/red` y aparece."
3. Una red recién instalada es pequeña y eso está bien: la página la dibuja compacta y trae esa misma explicación bajo el título. No la rellenes con nada inventado.
4. Si el perfil está sin llenar, la red sale casi vacía: dilo y ofrece `/arranque` (4 preguntas).
5. Si la persona va a mostrarla en público: Espacio hace el recorrido y cierra en la red completa, `N` hace nacer una idea en vivo, `P` agranda la letra para proyector y `?` muestra las teclas. Recuérdale que se ven sus prioridades, proyectos y herramientas; si algo no debe verse, usa `--ejemplo`.
6. Sin Node: explica que la red necesita Node y deja el enlace https://nodejs.org. No la armes a mano.

## Qué guarda y dónde

- `red/red.json`, `red/3d.html` y `red/index.html`. La carpeta `red/` está fuera de git: es de la persona, como `perfil/` y `bitacora/`.
- Si la persona tiene modelos 3D propios, van en `red/modelos/` (cómo deben venir: `plantillas/red/CONTRATO.md`).

## Qué requiere un sí

- Nada para armarla y abrirla en el computador. Compartir la página o publicarla pasa por `/publicar`: lleva prioridades, proyectos y decisiones.

> Atajo · © 2026 David Bajonero · MIT
