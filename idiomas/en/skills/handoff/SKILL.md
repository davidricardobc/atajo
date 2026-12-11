---
name: handoff
description: Use this skill when work has to pass to another session, another agent or another computer, for example "hand this to another session", "leave it ready to continue tomorrow", "prepare the handoff", "the context is about to run out, leave the handover", "write the brief so another agent can continue" or "leave the document clean". First saves every item in its place, leaves issues and documents with only the current decision (history goes to the commit or the journal) and writes a short handoff that links what is already written in issues, commits and the log instead of repeating it. In Spanish, "pásale esto a otra sesión", "prepara el relevo", "deja el documento limpio".
---

# Handoff: pass the work without losing anything

Reply in the user's language.

Whoever receives it did not see this conversation. But they can read the issues, the commits, the PR, `bitacora/ahora.md` and the Cola. The handoff says only what is not written in any of those places, and links the rest.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

## Steps

1. **Save in its place first.** Before writing the handoff:
   - local commits of whatever is unsaved in the project, with `git add <paths>` and a message that says what changed and how it was tested (if the autonomy level allows it; if not, ask);
   - the front up to date in `bitacora/ahora.md` and the pending items in the Cola of `bitacora/pendientes.md`;
   - decisions in `decisiones/registro.md`;
   - if there is an issue, a short comment with the progress (draft first: it goes out in the user's name).
   What stays in its place is not repeated in the handoff.
2. **Leave the final state.** Every document, issue description or PR description you touched ends with the current decision and nothing else (rule below).
3. **Write the handoff** with the template. Between 10 and 25 lines.
4. **Put it where they will look for it.**
   - Another agent: the handoff is part of the brief. Build the rest with `plantillas/encargo-subagente.md` (or with `/team` if there are several).
   - Another session of this kit: in `proyectos/<short-name>/relevo.md`, replacing the previous one, and one line under "Si se corta aquí" (if it gets cut here) in `bitacora/ahora.md` pointing to that file. The receiving session starts with `/pickup` and reads it.
   - Another computer: the user's data does not travel with git. The handoff goes in the issue (draft first) or in the chat for the user to copy.
5. **Test it cold.** Read it as if you knew nothing: with this and its links, could you take the next step? If something is missing, add it. If a line repeats what a link says, delete it.
6. **Leave a trail.** One line in the journal: `node scripts/diario.mjs "Handoff of <front>: <where it stands>"`.

## Template

```
Goal: <one sentence> (<link to the issue or to the line in the Cola>)
Where: <repo and folder>, branch <branch>, last commit <short hash>, PR <link or "no PR">
State: <what works, with its evidence> / <what is missing>
Not written anywhere else:
- <something discovered: a trap, a fact about the environment>
- <a discarded attempt and why, so it is not repeated>
Next step: <one concrete: file, command or question>
Needs the user's yes: <actions pending approval, if any>
Read first: <at most 5 paths or links>
```

## Final-state rule

A document, an issue or a PR description is read to know what is done today, not how it got there.

- When a decision changes, rewrite the text so it says only the current one. No "UPDATE", strikethroughs or stacked versions.
- The why of the change goes to the commit message or the journal. In the tracker, if there is no commit, to an issue comment: the description stays clean and the comments keep the history.
- What no longer applies is deleted from the text. If it is worth keeping, it moves to `archivo/`.
- Exception: files that are a record by design (`decisiones/registro.md`, `bitacora/aprobaciones.md`, the journal, minutes) only grow. Nothing is rewritten there.

## Done

- Nothing unsaved: clean `git status` for what the session touched, or the pending items named in the handoff.
- Documents and issues touched, in final state.
- A handoff of at most 25 lines, in the place where they will look for it.

## Final check

- Every path in the handoff exists and the hash is real: `git log -1 --oneline <hash>`.
- No secret, key or customer data in the text.
- No line copies what the issue, the commit or the log already say.

## What it saves and where

- `proyectos/<short-name>/relevo.md` (or the agent's brief, or the issue).
- The front in `bitacora/ahora.md` and one line in `bitacora/diario/YYYY-MM-DD.md`.

## What needs a yes

- Comments on issues or in a team's chat: they go out in the user's name, draft first and through `/publish`.
- Pushing the branch so another computer can see it: it is publishing, through `/publish`.

> Atajo · © 2026 David Bajonero · MIT
