---
name: kickoff
description: Builds the weekly plan with 3 priorities in 4 questions (about 3 minutes). Use on day 1 or when the person says "set me up", "let's get started", "kick off", "refresh my profile" or opens a kit with an empty profile. Afterwards it optionally offers the full setup (voice, channels, autonomy). One question at a time, with a hypothesis. Can be repeated without losing data or custom rules. In Spanish, "configúrame", "empecemos", "arranca", "refresca mi perfil".
---

# Kickoff

Reply in the user's language.

Two parts. The **quick** one (4 questions, about 3 minutes) leaves the person with something they can use today: their weekly plan. The **full** one (5 more questions, about 8 minutes) is optional and can be done now or another day. One question at a time, always with your best hypothesis ("I think you sell services, am I close?") so answering means correcting, not drafting. You write the matching file after each answer, not at the end. Nothing you write here goes into git: the data lives outside the kit's repository.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

If the person already brings several answers in the same message, use them and ask only what's missing. Run each command separately, without `cd` or `&&`, so it matches the kit's permissions and doesn't ask for extra approval.

## Before the first question (without announcing it)

1. If data is missing (`perfil/`, `bitacora/`), create it: with Node, `node scripts/sesion-inicio.mjs --solo-datos`; without Node, copy each file from `plantillas/datos/` to the same path at the root, only if it doesn't exist.
2. Read `perfil/*.md`. A file with the mark `<!-- plantilla: sin llenar -->` is empty. If there are already answers, show them in five lines and ask only what's missing or changed; never overwrite an answer without confirming it. If `perfil/manual.md` already has something under "Reglas propias" or "Instintos promovidos", set it aside: it gets copied as is.
3. Greet in one line ("Hi. In 3 minutes I'll leave you with your weekly plan. It's 4 questions.") and ask the first question. No explaining the kit beforehand.

## Part 1: quick kickoff (4 questions)

The first question goes without a name hypothesis: don't guess who the person is from the kit's signature or the system user. After each answer, remove the template mark from the file concerned and write what was confirmed, with a date.

1. **What's your name and what do you do?** One sentence, like in an elevator. → `perfil/quien-soy.md`.
2. **What do you want to achieve in the next 90 days?** Up to three things. Propose the date and a measurable success signal for each ("does 'close 2 clients before February 15' work for you?") and let them correct it. If they have no business, the priorities can be about study, work or personal life; then don't mention clients or prices. → `perfil/prioridades.md`.
3. **What do you have to do or deliver this week?** However it comes out, messy. → Cola (queue) of `bitacora/pendientes.md`.
4. **Which repetitive task eats the most of your time?** → log it in the Cola as a candidate for `/leveling`.

With that, deliver **the weekly plan** in the chat, in this format and without a speech:

```
Your week, <name> · <today's date>

Priorities (until <date>)
1. <priority> · signal: <signal>
2. ...

This week, in order
1. <concrete action> · serves: P1 · <suggested day>
2. ...  (maximum 5)

Doesn't fit this week (Parqueadero)
- <whatever serves no priority>

To automate
- <repetitive task>: in /leveling we turn it into your first improvement.
```

Order by priority and date. Whatever serves no priority goes to the Parqueadero (parking lot), without judgment. Save the same order in the Cola of `bitacora/pendientes.md` (the line "Correr `/arranque`..." moves to "Cerrados recientes").

Then write the **quick version of `perfil/manual.md`** from `plantillas/manual.plantilla.md`: what you know gets written, the rest goes as "pendiente" (pending), balanced autonomy level. Don't ask for approval in this part: say it in one line ("I left your manual with the basics; we'll refine it in part 2"). `CLAUDE.md` is not touched.

Close part 1 with this block. Change only the second request: tailor it to their priority 1, in first person and ready to paste (for example "Draft the message for the 5 contacts who asked for a quote"). Add nothing else:

```
Done. Atajo now knows you.

Your next step: copy one of these requests and paste it here.
- "Let's start with task 1 of my week: tell me where to begin."
- "<request tailored to their priority 1>"
- "Let's level up: what do I do by hand that we could automate?"

- Type /network and see your system as a network: you, your 3 priorities and what's coming.
- Tomorrow you open Claude Code here and type /pickup: I continue where we left off.

Shall we continue with part 2 (5 questions, about 8 minutes: your voice, your channels and how much autonomy you give me) or leave it for another day?
```

If they say no, finish at the step "When done". If they ask for the network, run `/network` after the step "When done".

## Part 2: full setup (optional)

1. **Where the money comes in, or which resource is scarcest for you** (`perfil/negocio.md`).
2. **Where you talk to your clients or your people, and where your files and notes live** (`perfil/negocio.md`, `conexiones.md`).
3. **Two real texts of yours, pasted unedited** (`perfil/voz.md`).
4. **What level of autonomy you want**: cautious, balanced or autonomous. Explain each in one line using the table in `idiomas/en/guias/orchestration.md`; recommend balanced. Save it in `kit.local.json` (`autonomia`) and add an entry in `decisiones/registro.md` ("Autonomy level: X", with the reason).
5. **What I must never do without asking you, and which day you want `/leveling`** (`perfil/quien-soy.md`, `kit.local.json` `leveling_dia`).

Then rewrite `perfil/manual.md` in full from the template: replace each `{{VARIABLE}}`, leave only the chosen level's rule in the table, delete the instructions comment and paste "Reglas propias" and "Instintos promovidos" unchanged. Whatever isn't known goes as "pendiente", never invented. Show the result in ten lines and ask for approval before saving.

Detect the environment and log it in the "Entorno" table of `conexiones.md`: operating system, `git --version`, `node --version`, `claude --version`, `codex --version` (each separately). If there's no Node, warn that the hooks stay in manual mode (`/pickup` on opening, `bitacora/ahora.md` by hand). If they have clients, ask whether `clientes/` goes to git; including it requires a yes that gets logged in `bitacora/aprobaciones.md`. If the folder is a repository and git has no `user.name` or `user.email`, offer to set them for this repository only; if they want to back up their data, explain the two routes in the README without running any `push`.

## When done (part 1 alone or both)

1. `bitacora/ahora.md`: front "Arranque" closed (say whether part 2 is pending) and the first real front open, pointing to line 1 of the Cola. If part 2 is pending, add it to the end of the Cola: "Terminar `/arranque` parte 2 (voz, canales, autonomía)".
2. `decisiones/registro.md`: a new entry "Arranque de Atajo" with the name and the date (the entry "Instalar Atajo" is not edited: the log is append-only).
3. With Node: `node scripts/sincronizar-skills.mjs` (regenerates `AGENTS.md` for Codex) and `node scripts/indice.mjs`. Without Node: the index gets built in `/connect`.
4. Journal line: `node scripts/diario.mjs "Arranque: plan de la semana listo"` (without Node: check the time with `date` or `Get-Date` before writing it).

## What it saves and where

- Part 1: `perfil/quien-soy.md`, `perfil/prioridades.md`, `perfil/manual.md` (quick version), `bitacora/pendientes.md`, `bitacora/ahora.md`, `decisiones/registro.md`, `bitacora/diario/YYYY-MM-DD.md`.
- Part 2: also `perfil/negocio.md`, `perfil/voz.md`, `perfil/manual.md` in full, `kit.local.json` (`autonomia`, `leveling_dia`), `conexiones.md` (environment).
- `AGENTS.md` regenerated by the script (the only kit file that changes, and the script does it).

## What needs a yes

- Saving the full `perfil/manual.md` from part 2 (you show the summary first).
- Including `clientes/` in git.
- Setting git's `user.name` and `user.email` in the repository.

> Atajo · © 2026 David Bajonero · MIT
