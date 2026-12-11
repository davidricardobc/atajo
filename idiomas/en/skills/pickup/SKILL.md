---
name: pickup
description: Says where the person left off and proposes the next step (line 1 of the Cola). Use when they ask "where was I?", "let's pick up", "where did we leave off", open a new tab or a session without hooks, or after losing context or updating the kit. Creates any missing data, reads the return point, the Cola and the journal, and checks pending decisions. In Spanish, "¿en qué iba?", "retomemos", "dónde quedamos".
---

# Pickup

Reply in the user's language.

Returns to where you were without depending on hooks or the model's memory. It is the manual route of what `scripts/sesion-inicio.mjs` does on startup, plus a proposal for the next step. It is also the first step after updating the kit with the installer or with `git pull`.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

## Steps

1. **Create any missing data.** If there's Node: `node scripts/sesion-inicio.mjs` (creates what's missing from `plantillas/datos/`, writes the session mark and prints the return point with the real time; use that output). Without Node: for each file in `plantillas/datos/`, if it doesn't exist at the same path at the root, copy it; never overwrite an existing one. Then check the real time with `date` (Mac, Linux) or `Get-Date -Format "yyyy-MM-dd HH:mm"` (PowerShell) before writing any time.
2. **Read `bitacora/ahora.md`** in full. If any of the four blocks is missing (Frentes abiertos, Espera decisión, Última actualización, Si se corta aquí), complete it before going on.
3. **Read the Cola** (queue) of `bitacora/pendientes.md` (only that section) and today's and yesterday's journal in `bitacora/diario/`. Don't open more files yet.
4. **Check "Espera decisión".** For each item, ask in one line whether it's been decided. If yes, add the entry in `decisiones/registro.md` and remove it from `ahora.md`. If not, leave it.
5. **Detect clashes.** If today's journal has a section from another session on the same front within the last hour, warn about it and ask whether you stay there or take another front.
6. **Propose the next step**: line 1 of the Cola, in one concrete sentence and with the file or command to start from. `ahora.md` ("Si se corta aquí") must point to that same line; if it doesn't match, fix `ahora.md`, not the Cola. Wait for the answer. If the person asks "what do I focus on?", answer with the Cola ordered by priority and date, no speech. If the kit was just updated, say so in one line (what changed according to `git log -5 --oneline`) and confirm the data is intact.
7. **Update only if something changed**: `ahora.md` by front (never the whole file) and the journal line with `node scripts/diario.mjs "Sesión retomada: <front>"` (without Node, with the time you checked in step 1).

## What it saves and where

- The data that was missing, copied from `plantillas/datos/`.
- The update to `bitacora/ahora.md`, a line in `bitacora/diario/YYYY-MM-DD.md` and, if there was a decision, an entry in `decisiones/registro.md`.

## What needs a yes

- Nothing. This skill only reads and organizes. If the proposed next step is to publish, pay, delete or write to a third party, it says so and goes through `/publish`.

> Atajo · © 2026 David Bajonero · MIT
