---
name: rule
description: Use this skill when the user corrects something and wants it not to happen again, for example "make this a rule", "don't let this happen again", "remember this always", "write down that correction", "put that in the rules" or "where do we keep this rule". Turns a correction into a rule at the right level (an automatic check when it can be verified alone, an own skill, a project repo, a dated note or the own rules in perfil/manual.md). One rule per turn, with the exact text in view, and it writes only with their yes. In Spanish, "vuelve esto una regla", "que no vuelva a pasar", "acuérdate de esto siempre".
---

# Rule: from correction to rule

Reply in the user's language.

A correction is worth once. A well-placed rule is worth always. But every extra rule is text read in every session. So the rule goes at the narrowest level that covers all the cases, and what a program can check does not go as text but as a check.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

The kit's files (`CLAUDE.md`, its skills, scripts and guides) are not edited: an update would overwrite them. The user's rules go in their own files or in creations with the `mi-` prefix.

## Levels

| Level | It goes there when… | Where |
|---|---|---|
| Automatic check | A program can detect the error alone (a command, a file pattern, a format) | `scripts/mi-<name>.mjs` with its test in `scripts/pruebas/mi-<name>.test.mjs`. If it must run on its own, as a hook in `.claude/settings.local.json` (local, outside git) |
| A skill | It only applies when that skill runs | If it is the user's own (`mi-`), its `SKILL.md`. If it is the kit's, a copy `.claude/skills/mi-<name>/` with the adjustment |
| A project repo | It belongs to a repo's code or workflow | That repo's `CLAUDE.md`. If the repo belongs to someone else, changing it is a PR of theirs: it is proposed, not written |
| Dated note | It is a fact or preference that depends on the situation or changes over time | A note in `conocimiento/` (or the `perfil/` file it belongs to, such as `voz.md`), with a date |
| Own rules | It applies to all work, always | The "Reglas propias" (own rules) section of `perfil/manual.md` (`CLAUDE.md` loads it and Codex reads it at the start) |

A decision for a single job is not a rule. It goes in its issue, in its code or in `decisiones/registro.md`.

`/leveling` also promotes repeated corrections (the "Instintos promovidos" section of the manual). This skill is the direct path, when the user already asks for it.

## Steps

1. **Understand the correction.** What happened and what should have happened. Write it as a rule in one sentence: "When X, do Y, because Z". Without the why, the rule is applied badly in the edge case.
2. **Does it repeat?** If it only holds for this job, it is not a rule. Say so, propose where to note it and finish.
3. **Can it be verified alone?** If yes, propose the check first (script with its test, or hook). The text, if needed, stays as one line pointing to the check. Building the check is separate work: it goes to the Cola or is done with their yes, and connecting a hook is another yes.
4. **Pick the level** with the table. When in doubt between two, the narrower one.
5. **Look for a similar one.** Search for keywords in the target file and in "Reglas propias" and "Instintos promovidos" of `perfil/manual.md`. If a close rule already exists, that one is refined. Another is not added. If there is one that contradicts it, show both and let the user decide.
6. **Show the change.** A single message with:
   - level and file, and why that level in one line;
   - the exact text: if new, the text. If refining, before and after.
   - If the user brought several corrections, this is one. The others stay on a list for the next turns.
7. **Wait for the yes.** Without a yes, nothing is written. If the user changes the text, it is shown again.
8. **Write.** With Edit, only what was approved.
   - Own skill: after editing or creating it, `node scripts/sincronizar-skills.mjs` (keeps the Codex copy up to date).
   - Check: the script and its test, and `node --test "scripts/pruebas/mi-<name>.test.mjs"` green.
9. **Close.** One line in the journal (`node scripts/diario.mjs "New rule: <summary>"`). If the rule comes from a decision of the user's, propose logging it in `decisiones/registro.md`.

## How to write the rule

- One or two sentences, in the imperative, with the why.
- Origin in a short parenthesis: who asked for it and when (real date, with `node scripts/diario.mjs --hora`).
- No long examples or history. History goes in the journal or the commit.
- It must be understood without today's conversation.

## Done

- One rule written at a single level (or a check proposed), with the user's yes for that text.
- No duplicate or contradictory rule at the destination.

## Final check

- Search for the new text in the file and confirm it appears once.
- Own skill: `node scripts/sincronizar-skills.mjs --verificar` with no differences.
- Check: its test runs and passes.

## What it saves and where

- The rule in the file of the chosen level (almost always `perfil/manual.md`, a note in `conocimiento/` or a `mi-` file).
- One line in `bitacora/diario/YYYY-MM-DD.md`.

## What needs a yes

- The exact text of each rule, before writing it.
- Connecting a hook (it changes what runs on its own in every session).
- Proposing the change in someone else's repo: it is a message going out, through `/publish`.

> Atajo · © 2026 David Bajonero · MIT
