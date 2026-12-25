---
name: board
description: Opens the person's board, one page with their week, goals, messages and documents, plus a box to ask for what they need. Reply in the user's language.
disable-model-invocation: true
---

# Board

Kit root: the folder with `kit.json` upward. If it doesn't exist, say the kit is missing.

1. Run `node scripts/tablero.mjs`. It opens the page in the browser and keeps going on its own: it turns itself off when nobody is using it.
2. Say it in one line: "There's your board. What you check off there, I see, and what we note here shows up there".

It's the same page the desktop icon opens. If they'd rather have the icon open the conversation, they can change it at the bottom of the page.

Everything happens on their computer and uses no tokens: it reads and writes the same files you do. When they type in the box and hit "Talk to Atajo", a new conversation opens with that text.

Without Node there's no page: show in chat what's next, what only they can do and how their goals are going.

> Atajo · © 2026 David Bajonero · MIT
