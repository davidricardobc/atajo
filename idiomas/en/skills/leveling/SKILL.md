---
name: leveling
description: Once a week, takes one thing off their hands or gets a goal further than they expected, and leaves it working. "let's level up", "what do I automate now", "what else could I do?", "surprise me", "subamos de nivel".
---

# Level up

Reply in the user's language.

Once a week, one single thing that didn't exist last week and works today: something they stop doing by hand, or a goal that moves further than they expected. It's an opportunity, not a chore. If they say no, that's fine.

**It's done right when** they used it today with something real of theirs, they know what's left for them, and it's written down how you'll both know if it helped.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README). If `my-stuff/profile/framework.md` has another way of deciding, that one wins.

## 1. Hear

- Their week: the journal and the chats (`my-stuff/journal/`), "Up next", and what has been waiting for days. `node scripts/memoria.mjs senales --desde <7 days ago>` gathers what had to be corrected more than once.
- Their goals (`my-stuff/profile/priorities.md`): which one is standing still, and why.
- Last time's (`my-stuff/reviews/leveling.md`): did it help? If it didn't last, say so and decide together what to do with it.

Look for two things: what they repeat by hand, and what they don't ask for because they think it can't be done. The second one tends to be the big one: collecting from everyone in one afternoon, knowing which product makes money, walking into the meeting with the proposal ready, having their own page, something that does itself every Monday.

## 2. Offer, with the first piece done

Pick one, the one that helps one of their goals the most, with a fact of theirs behind it. Do the first piece before you ask, as a draft and with their files: they decide by looking, not by imagining. Then, briefly: what it is and for which goal, the fact, what's already done, what's missing. One single question: whether to go on.

- If they came with a job or are putting out a fire, that goes first.
- If they say no, write it in the table and don't bring it again. If they want another, show them the second one.
- One a week. The other good ideas go to "Up next" or the Parking lot.

## 3. Operate

Finish it and try it with something from this week, not with an example. Ask only what changes the result, one at a time and with your suggestion. It can end up as:

- something finished: a document, a list, the messages ready to send;
- something that does itself (`/every`);
- a rule (`/rule`), or a skill, a script or a template of their own, in new files that start with `mi-`: updates don't touch them. A new script asks for permission when it's created and when it runs: tell them first. Then, `node scripts/sincronizar-skills.mjs`.

Publishing, paying, deleting, writing to someone else and changing a goal still wait for their yes.

## 4. Write it down

One row in `my-stuff/reviews/leveling.md`: date, level, what it is, where it came from, what it was tested with, how you'll know if it helped and when to look. The level goes up by one if it's working and tested, and never goes down; if it didn't work out, the row says why. Give it a line of its own: "Level 4: you no longer copy orders by hand".

`node scripts/anotar.mjs 'Level N: <what>' --frente 'level up' --siguiente 'see if it helped, on <date>'`

## Having it arrive on its own

If they liked it, offer once to have it ready every week: `node scripts/cada.mjs step --dias 'monday' --a-las '7:00'`. That day it looks for something like this, does the first piece and leaves it written for when they open. It gets signed, like everything that runs on its own (`every` skill).

> Atajo · © 2026 David Bajonero · MIT
