---
name: network
description: Use this skill when the person says "show me my network", "open my network", "I want to see my system", "show them what we've built" or finishes /kickoff. Reads their files (profile, priorities, projects, decisions, journal and skills), builds their network as connected neurons on a local page and opens it in the browser. In Spanish, "muéstrame mi red", "abre mi red", "quiero ver mi sistema".
---

# Network

Reply in the user's language.

Turns what Atajo knows about the person into an image: them at the center, their 3 priorities close by, their projects and open fronts around and, in the corners, their skills, decisions and learnings. Everything comes from the files; nothing is invented. The page is a single local HTML, no internet.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, say the kit is missing.

## Steps

1. Run `node scripts/red.mjs` (a single command, without `cd` or `&&`). It writes `red/red.json` and `red/index.html` and opens the page.
2. Answer in three short lines:
   - What they're looking at: "You at the center, your priorities close by and your projects around. It's N neurons" (the script gives the number).
   - One thing that shows in it, for example the priority with the most projects or the one with none.
   - How it grows: "Every project you connect with `/connect`, every decision and every learning you save adds a neuron. Type `/network` again and it appears."
3. A freshly installed network is small and that's fine: the page draws it compact and carries that same explanation under the title. Don't fill it with anything invented.
4. If the profile is unfilled, the network comes out almost empty: say so and offer `/kickoff` (4 questions).
5. If the person is going to show it in public: Space runs the tour and ends on the full network, `P` enlarges the text for a projector and `?` shows the keys.
6. Without Node: explain that the network needs Node and leave the link https://nodejs.org. Don't build it by hand.

## What it saves and where

- `red/red.json` and `red/index.html`. The `red/` folder is outside git: it belongs to the person, like `perfil/` and `bitacora/`.

## What needs a yes

- Nothing to build it and open it on the computer. Sharing the page or publishing it goes through `/publish`: it carries priorities, projects and decisions.

> Atajo · © 2026 David Bajonero · MIT
