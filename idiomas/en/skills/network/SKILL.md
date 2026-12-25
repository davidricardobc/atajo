---
name: network
description: Opens the person's system as a 3D network of neurons. "show me my network", "open the brain", "I want to see my system", "muéstrame mi red".
---

# Network

Reply in the user's language.

Turns what's theirs into something they can fly through: you enter a brain and inside it they are at the center, their goals close by and, around them, their people, projects, documents, what they have to do, what they decided and what Atajo learned from them. Each document and each to-do is linked to the person it mentions: click a client and everything of theirs shows. Skills, agents and tools wait behind the "How Atajo works" button. Everything comes from the files; nothing is invented. These are local pages, no internet.

There are two views of the same network: the 3D one, which is what opens, and the flat one, which runs on any computer. If the computer has no graphics card or runs too slowly, the 3D view switches to the flat one by itself and says why.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, say the kit is missing.

## Steps

1. Run `node scripts/red.mjs` (a single command, without `cd` or `&&`). It writes `.atajo/red/red.json`, `.atajo/red/3d.html` and `.atajo/red/index.html`, and opens the 3D view.
   - If the person asks for the flat version: `node scripts/red.mjs --plana`. If they always prefer it, add `"red_vista": "plana"` to `my-stuff/settings.json`.
   - If they want to show Atajo without showing their data: `node scripts/red.mjs --ejemplo` opens the network of a fictional person.
2. Answer in three short lines:
   - What they're looking at: "You enter a brain: you at the center and, around you, your goals, your people and your documents."
   - What's new since last time, if the program says so: "Since Tuesday, Laura and the invoice joined." If not, one thing that shows in it, for example the person with the most things linked.
   - How it grows: "Everything you work on here adds a neuron. Ask me for it again and it shows up."
3. A freshly installed network is small and that's fine: the page draws it compact and carries that same explanation under the title. Don't fill it with anything invented.
4. If the profile is unfilled, the network comes out almost empty: say so and offer `/kickoff` (4 questions).
5. If the person is going to show it in public: Space runs the tour and ends on the full network, `N` grows a new idea live, `P` enlarges the text for a projector and `?` shows the keys. Remind them that the names of their clients and documents are visible (money, phone numbers, emails and health matters aren't); if something shouldn't be seen, use `--ejemplo`.
6. Without Node: offer it the way `CLAUDE.md` says. Don't build it by hand.

## What it saves and where

- `.atajo/red/red.json`, `.atajo/red/3d.html` and `.atajo/red/index.html`. They are pages rebuilt every time, outside git.
- If the person has their own 3D models, they go in `my-stuff/3d-models/` (how they should come: `plantillas/red/CONTRATO.md`).

## What needs a yes

- Nothing to build it and open it on the computer. Sharing the page or publishing it goes through `/publish`: it carries names of clients, documents and decisions.

> Atajo · © 2026 David Bajonero · MIT
