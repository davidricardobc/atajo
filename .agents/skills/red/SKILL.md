---
name: red
description: Abre el sistema de la persona como una red 3D de neuronas. "muéstrame mi red", "abre el cerebro", "quiero ver mi sistema".
---

# Red

Convierte lo de la persona en algo que se puede recorrer: se entra a un cerebro y adentro está ella al centro, sus metas cerca y, alrededor, su gente, sus proyectos, sus documentos, lo que tiene por hacer, lo que decidió y lo que Atajo aprendió de ella. Cada documento y cada pendiente queda unido a la persona que nombra: con un clic en un cliente se ve todo lo suyo. Las skills, los agentes y las herramientas esperan detrás del botón "Cómo trabaja Atajo". Todo sale de los archivos; nada se inventa. Son páginas locales, sin internet.

Hay dos vistas de la misma red: la 3D, que es la que abre, y la plana, que corre en cualquier equipo. Si el computador no tiene tarjeta gráfica o va muy lento, la 3D pasa sola a la plana y dice por qué.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, avisa que falta el kit.

## Pasos

1. Corre `node scripts/red.mjs` (un solo comando, sin `cd` ni `&&`). Escribe `.atajo/red/red.json`, `.atajo/red/3d.html` y `.atajo/red/index.html`, y abre la 3D.
   - Si la persona pide la versión plana: `node scripts/red.mjs --plana`. Si la prefiere siempre, agrega `"red_vista": "plana"` a `mis-cosas/ajustes.json`.
   - Si quiere mostrar Atajo sin enseñar sus datos: `node scripts/red.mjs --ejemplo` abre la red de una persona ficticia.
2. Responde en tres líneas cortas:
   - Qué está viendo: "Entras a un cerebro: tú al centro y, alrededor, tus metas, tu gente y tus documentos."
   - Lo nuevo desde la última vez, si el programa lo dice: "Desde el martes se sumaron Laura y la cuenta de cobro." Si no, una cosa que se ve en ella, por ejemplo la persona con más cosas unidas.
   - Cómo crece: "Cada cosa que trabajas aquí suma una neurona. Pídemela otra vez y aparece."
3. Una red recién instalada es pequeña y eso está bien: la página la dibuja compacta y trae esa misma explicación bajo el título. No la rellenes con nada inventado.
4. Si el perfil está sin llenar, la red sale casi vacía: dilo y ofrece `/arranque` (4 preguntas).
5. Si la persona va a mostrarla en público: Espacio hace el recorrido y cierra en la red completa, `N` hace nacer una idea en vivo, `P` agranda la letra para proyector y `?` muestra las teclas. Recuérdale que se ven los nombres de sus clientes y de sus documentos (plata, celulares, correos y temas de salud, no); si algo no debe verse, usa `--ejemplo`.
6. Sin Node: ofrécelo como dice `CLAUDE.md`. No la armes a mano.

## Qué guarda y dónde

- `.atajo/red/red.json`, `.atajo/red/3d.html` y `.atajo/red/index.html`. Son páginas que se arman de nuevo cada vez, fuera de git.
- Si la persona tiene modelos 3D propios, van en `mis-cosas/modelos-3d/` (cómo deben venir: `plantillas/red/CONTRATO.md`).

## Qué requiere un sí

- Nada para armarla y abrirla en el computador. Compartir la página o publicarla pasa por `/publicar`: lleva nombres de clientes, documentos y decisiones.

> Atajo · © 2026 David Bajonero · MIT
