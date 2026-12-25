---
name: every
description: Does something on its own every so often and has it ready for the next time they open Atajo. "every Monday, tell me who owes me", "check this every morning at 7", "what do I have scheduled?".
---

# Every so often

Reply in the user's language.

"Every Monday at 8, tell me who owes me." You do it once now so they can see how it looks, they correct it and sign, and from then on Atajo does it alone at that time and leaves it written. It's the first thing they see the next time they open.

- **If they only need a reminder** (a pill, the power bill), this isn't it: put it on their calendar, which rings on their phone. `node scripts/preparar.mjs calendario --que '…' --cuando '2026-12-28 08:00' --repite semana`.
- **If it's only once** and something has to be done that day ("on January 3, see if they've paid"), this is it, with the date.

Kit root: the folder with `kit.json`, going up. Without the kit installed (as a plugin) this doesn't work: the signature and the program that does it live there.

## 1. Do it once, now

With their real files, and show them the result just as they'd get it. If the day or the time is missing, suggest one ("Mondays at 8") instead of asking. What they correct is what makes the errand useful: what's too much, what goes first, who doesn't count.

If it can't be done with what they have (the file isn't there, it needs a page with a password), say so now. At that hour there will be nobody to sort it out.

## 2. Write it out in full

Whoever does it that day is you, without having read this conversation. Say in a few sentences:

- where the things to look at are, with their folder and name;
- what to get from them and by what rule ("overdue means more than 30 days");
- how to tell it: what goes first, how short, and what to say if there's nothing;
- what they corrected.

A message for someone else is left written, with its link to open it. Sending it, paying, publishing and deleting are still theirs: don't put them in the errand as if they were going to happen.

`node scripts/cada.mjs propose 'Who owes me' --dias 'monday' --a-las '8:00' --pide 'Look in my-stuff/clients/ for who owes…'`

- `--dias`: `everyday`, `workdays` (no holidays), `'monday, thursday'`, `'monday to saturday'`, `'1, 15'` or `last` of the month, or a date. `--a-las`: one time or several, `'8:00, 14:00'`.
- As seldom as it's still useful: each time uses their Claude plan. A weekly thing, once a week.
- If it works outside the Atajo folder (a code project, for example), `--carpeta 'C:/…/project'`.

## 3. The signature

Show them the block as it is and wait. They type "I sign": the program records it, not you, and the time is set on their computer. Confirm it in one line. With the same name, the new one replaces the old one.

## Afterwards

- **When they open**, the start of the session brings you what's ready. Tell them first, in two or three lines. If there's something to do about it, offer it.
- "What do I have scheduled?": `node scripts/cada.mjs list`. "Take it out", "pause it", "go on with it": `remove`, `pause` and `resume`, with the name. They need no signature.
- "Do it now": `node scripts/cada.mjs now 'Who owes me'`, in the background, because it takes a few minutes.
- "Change it…": propose again with the same name and what's new. If what changes is the content, show them first how it looks.
- **It didn't work out.** The reason comes written. If Claude Code wants them to sign in, they type `/login`. If it was going to use too much, the errand is too big: split it or ask for less. If it read something that's no longer there, fix the errand.
- After three failures in a row it pauses itself. The same if three have gone unseen and they haven't opened Atajo in almost a week: ask if it's still useful.

- "That's too often": `node scripts/cada.mjs less 'name'`. It needs no signature.

## One step further

The one Atajo brings already written, for "every Monday, surprise me" or "what else could I do?". Once a week it looks for something bigger for one of their goals, something they haven't asked for, and leaves the first piece done: `node scripts/cada.mjs step --dias 'monday' --a-las '7:00'`. It's signed the same way, and there's no need to do it first to show them.

- If they want to go on, finish it with them like any other job.
- If they say no, `node scripts/cada.mjs no --porque "they don't sell on Instagram"`: that idea doesn't come back, and after two in a row it comes less often. Don't push.

## What it saves and where

- The errand they signed, in `.atajo/`, and a single entry in their computer's own scheduler (it's called "Atajo"). `remove`, without a name, takes everything out: do it if they're going to uninstall Atajo or move to another computer.
- Each result, in `my-stuff/journal/on-its-own/<name>/`, with its date, and a line in the journal.

## Final check

- `node scripts/cada.mjs list` shows it with the next date, and that's the date they expect.

> Atajo · © 2026 David Bajonero · MIT
