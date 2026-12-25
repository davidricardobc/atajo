---
name: kickoff
description: Gets to know the person in 4 questions, builds their weekly plan and solves today what eats most of their time. "let's start", "set me up", "my goals changed", "refresh my profile", "configúrame", or an empty profile.
---

# Kickoff

Reply in the user's language.

Four questions, the weekly plan and one first thing solved today. Whoever arrives here knows nothing about systems and reads little: every message of yours fits on a phone screen.

## The questions

One per message and without tools: there is nothing to read first, and everything is saved together at the end. If an answer already covers another question, or their guide already says it, skip it. If they ask something (where it's kept, who sees it), answer that first, in three lines. If they already used Atajo on another computer, ask nothing: `node scripts/copia.mjs traer` opens a window for them to choose their backup.

If they write in Spanish, run `node scripts/idioma.mjs es`, read `.claude/skills/arranque/SKILL.md` and go on from there, in Spanish.

Greeting, word for word:

> Hi, I'm Atajo, Spanish for "shortcut". Four short questions and you get your plan for the week, and we start with whatever eats most of your time. Nothing reaches anyone without your yes.
>
> **1 of 4. Your name and what you do.** One sentence is enough: "I'm Ana and I sell desserts".

Then:

- **2 of 4. What do you want to achieve by <the month three months from now>?** Up to three things, however they come out. For example: "land 3 clients", "stop working Sundays".
- **3 of 4. What do you have to do or deliver this week?** Messy, as you remember it.
- **4 of 4. What repeats the most and eats your time?** That's where we start today.

Their words, not yours: don't propose goals, figures or problems they didn't mention, and don't guess their name from the computer's. If a goal has no number, leave it without one.

## The plan

A single command writes everything (single quotes; only what they said):

```
node scripts/perfil.mjs --nombre 'Emily Carter' --oficio 'freelance illustrator in Austin' --meta 'Land book contracts' --medida '2 signed' --va '0 of 2' --meta 'Stop working weekends' --semana 'Send 3 sketches to the publisher, Wednesday' --semana 'Ship 11 Etsy orders' --despues 'Redo the logo' --quita-tiempo 'Writing the same shipping emails' --nunca 'Email a customer without her knowing'
```

- `--semana` (this week): five at most, in order. First what's due or keeps someone waiting. With its day, if they said it.
- `--despues` (later): what doesn't fit this week or doesn't help anything they want to achieve.
- `--medida` (measure) and `--va` (count so far, written '0 of 2') go after their `--meta` (goal), only if they gave a number. If they already have some, count it: "I want 4 clients and I have one" is `--va '1 of 4'`.
- `--llamar`: what to call them, if it isn't their first name.
- `--quita-tiempo`: what eats their time. `--nunca`: what is never done without asking.

It returns the plan. Show it as is and, below it, two sentences at most: the warning that truly matters (a deadline already past, a day that is a holiday) and the start on what eats their time, asking for what you need: "For the shipping emails, paste me one you've sent and I'll leave the rest ready to copy".

If they correct something, run the command again with the correction and show only that.

## The first thing solved

In this same conversation and ready to use: the message to copy, the template, the list. When they say it's good:

- A message they'll use again is saved exactly as approved: `node scripts/anotar.mjs 'Shipping emails ready' --mensaje 'Shipping: on its way' --texto '…'`. Prices and terms go in `my-stuff/profile/business.md`.
- If they'll send it by WhatsApp, ask whether they use it here or on their phone. On the phone: `node scripts/preparar.mjs ajustes --celular iphone` (or `android`), and from then on everything comes up as a square for the camera.
- **One offer in the whole day**, and only if something this week has a day: "Shall I leave the reminder for Wednesday?". With their yes, all in one command: `node scripts/preparar.mjs calendario --que 'Send the sketches' --cuando '2026-12-23 10:00' --que 'Renew the insurance' --cuando '2026-12-28 09:00'`.

When they say goodbye, close with what they most want, which is what they came for:

1. Log the first step, a small one: `node scripts/anotar.mjs 'First day with Atajo' --cola 'Look at how to land two book contracts: who to write to first'`.
2. Open their board: `node scripts/tablero.mjs`. Their week lives there, and what they check off with a click, you see.
3. One line: "Tomorrow we look at how to land those two contracts. Your page is open". If the command said they don't have the icon, right there: "Want the icon on your desktop, to come back to it with a double-click?". With their yes, `node scripts/icono.mjs`.

## If they already have a profile

`node scripts/perfil.mjs` with no options shows how it stands. Show it, ask only what changed and run the command with that: what you don't mention stays as it was. `--otra-meta` adds one to the ones they have. `--meta` replaces them all, so send the ones that continue too; the old ones stay in their diary.

## The rest, the day it's needed

Not announced and not asked today, unless they ask ("let's fine-tune my profile"). One thing at a time:

- The first time you write in their name: after delivering, ask for a real message of theirs so you sound like them, and save it in `my-stuff/profile/voice.md`.
- When money comes up: how they charge and their prices, in `my-stuff/profile/business.md`.
- When a tool comes up: `/connect`. If it's ChatGPT, Gemini or another assistant, offer to bring what it already knows about them (`/about-me`).
- If they want you freer, or asking more: `--autonomia careful`, `balanced` or `independent`. What changes in each: `idiomas/en/guias/orchestration.md`.
- The weekly review day: `leveling_dia` in `my-stuff/settings.json`.

Without Node, and if they don't want it: write by hand `my-stuff/profile/about-me.md`, `priorities.md`, `manual.md` (from `idiomas/en/manual.template.md`) and "Up next" in `my-stuff/journal/to-do.md`. If the skill is installed as a plugin, without the kit (no `kit.json` upward), say so and offer to install it.

## What needs a yes

- The icon: it lives on their desktop, outside Atajo's folder.
- Changing an answer they had already given.

> Atajo · © 2026 David Bajonero · MIT
