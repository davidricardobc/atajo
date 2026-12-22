---
name: network
description: Use this skill when the person says "show me my network", "open my network", "I want to see my system", "open the brain", "show them what we've built" or finishes /kickoff. Reads their files (profile, priorities, projects, decisions, journal, skills, agents and tools), builds their network in 3D as neurons inside a brain, with a flat version for simpler computers, and opens it in the browser with no internet. In Spanish, "muéstrame mi red", "abre el cerebro", "quiero ver mi sistema".
---

# Network

Reply in the user's language.

Turns what Atajo knows about the person into something they can fly through: you enter a brain and inside it they are at the center, their 3 priorities close by, their projects and open fronts around and, further out, their skills, agents, tools, decisions and learnings. Everything comes from the files; nothing is invented. These are local pages, no internet.

There are two views of the same network: the 3D one, which is what opens, and the flat one, which runs on any computer. If the computer has no graphics card or runs too slowly, the 3D view switches to the flat one by itself and says why. The labels on the page are in Spanish for now.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, say the kit is missing.

## Steps

1. Run `node scripts/red.mjs` (a single command, without `cd` or `&&`). It writes `red/red.json`, `red/3d.html` and `red/index.html`, and opens the 3D view.
   - If the person asks for the flat version: `node scripts/red.mjs --plana`. If they always prefer it, add `"red_vista": "plana"` to `kit.local.json`.
   - If they want to show Atajo without showing their data: `node scripts/red.mjs --ejemplo` opens the network of a fictional person.
2. Answer in three short lines:
   - What they're looking at: "You enter a brain: you at the center, your priorities close by and your projects around. It's N neurons" (the script gives the number).
   - One thing that shows in it, for example the priority with the most projects or the one with none.
   - How it grows: "Every project you connect with `/connect`, every decision and every learning you save adds a neuron. Type `/network` again and it appears."
3. A freshly installed network is small and that's fine: the page draws it compact and carries that same explanation under the title. Don't fill it with anything invented.
4. If the profile is unfilled, the network comes out almost empty: say so and offer `/kickoff` (4 questions).
5. If the person is going to show it in public: Space runs the tour and ends on the full network, `N` grows a new idea live, `P` enlarges the text for a projector and `?` shows the keys. Remind them that their priorities, projects and tools are visible; if something shouldn't be seen, use `--ejemplo`.
6. Without Node: explain that the network needs Node and leave the link https://nodejs.org. Don't build it by hand.

## What it saves and where

- `red/red.json`, `red/3d.html` and `red/index.html`. The `red/` folder is outside git: it belongs to the person, like `perfil/` and `bitacora/`.
- If the person has their own 3D models, they go in `red/modelos/` (how they should come: `plantillas/red/CONTRATO.md`).

## What needs a yes

- Nothing to build it and open it on the computer. Sharing the page or publishing it goes through `/publish`: it carries priorities, projects and decisions.

> Atajo · © 2026 David Bajonero · MIT
