---
name: tablero
description: Abre el tablero de la persona en una página con su semana, sus metas, sus mensajes y sus documentos, y una caja para pedir lo que necesite.
disable-model-invocation: true
---

# Tablero

Raíz del kit: la carpeta con `kit.json` hacia arriba. Si no existe, avisa que falta el kit.

1. Corre `node scripts/tablero.mjs`. Abre la página en el navegador y sigue aparte: se apaga sola cuando nadie la usa.
2. Dilo en una línea: "Ahí está tu tablero. Lo que marques ahí lo veo yo, y lo que anotemos aquí sale allá".

Es lo mismo que abre el ícono del escritorio. Si prefiere que el ícono abra la conversación, lo cambia al final de la página.

Todo pasa en su computador y no gasta tokens: lee y anota en los mismos archivos que tú. Cuando escribe algo en la caja y le da "Hablar con Atajo", se abre una conversación nueva con ese texto.

Sin Node no hay página: muéstrale en el chat lo que sigue, lo que le toca a ella y cómo van sus metas.

> Atajo · © 2026 David Bajonero · MIT
