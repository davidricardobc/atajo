---
name: pickup
description: Rebuilds where the person left off when the session start did not show it, or after updating Atajo. "let's pick up", "where did we leave off", "retomemos".
---

# Pickup

Reply in the user's language.

Returns to where they were without depending on the model's memory. It is the manual route of what happens by itself on opening, and the first step after updating.

What the person sees is four lines, in their words: what's next, what has a date this week, what only they can do, and one question. The rest is your work and isn't told.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

## Steps

1. **Create any missing data.** If there's Node: `node scripts/sesion-inicio.mjs` (creates what's missing from `idiomas/en/datos/`, writes the session mark and prints the return point with the real time; use that output). Without Node: for each file in `idiomas/en/datos/`, if it doesn't exist at the same path at the root, copy it; never overwrite an existing one. Then check the real time with `date` (Mac, Linux) or `Get-Date -Format "yyyy-MM-dd HH:mm"` (PowerShell) before writing any time. If there is Node and the session start still showed nothing, check `claude --version`: the hooks need 2.1.139 or newer (`claude update`). Say so, because the guard is not running either.
2. **Use the return point and "Up next" from that output**; don't open the files again. Without Node, read `my-stuff/journal/now.md` in full and the "Up next" section of `my-stuff/journal/to-do.md`. If any of the four blocks is missing (In progress, Waiting on your decision, Last update, If this stops here), complete it before going on.
3. **Read today's and yesterday's journal** in `my-stuff/journal/daily/`. Don't open more files yet.
4. **Check "Waiting on your decision".** Ask about the oldest one, in one line, whether it's been decided; the others, another day. If yes, add the entry in `my-stuff/decisions/log.md` and remove it with `node scripts/anotar.mjs '<what was decided>' --decidido '<words of the item>'`. If not, leave it.
5. **Detect clashes.** If today's journal has a section from another session on the same front within the last hour, warn about it and ask whether you stay there or take another front.
6. **Propose the next step**: line 1 of "Up next", in one concrete sentence that says where to start. `now.md` ("If this stops here") must point to that same line; if it doesn't match, fix `now.md`, not "Up next". Wait for the answer. If the person asks "what do I focus on?", answer with "Up next" ordered by priority and date, plus what only they can do, no speech. If Atajo was just updated, say in one line what's new for them (`CHANGELOG.md`, the short summary at the top) and that their things are all there, after checking.
7. **Update only if something changed**, with `node scripts/anotar.mjs`. Without Node, by hand: `now.md` by front (never the whole file) and the journal line with the time you checked in step 1.

## What it saves and where

- The data that was missing, copied from `idiomas/en/datos/`.
- The update to `my-stuff/journal/now.md`, a line in `my-stuff/journal/daily/YYYY-MM-DD.md` and, if there was a decision, an entry in `my-stuff/decisions/log.md`.

## What needs a yes

- Nothing. This skill only reads and organizes. If the proposed next step is to publish, pay, delete or write to a third party, it says so and goes through `/publish`.

> Atajo · © 2026 David Bajonero · MIT
