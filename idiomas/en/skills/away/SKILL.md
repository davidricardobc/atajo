---
name: away
description: Keeps working while the person is gone and sums it up on return. "I'm stepping away", "work while I sleep", "I'm back, what did you do?", "me voy, sigue tú".
---

# Away: work while the user is out

Reply in the user's language.

The underlying rules are in the "Autonomy" section of `CLAUDE.md` and in the level chosen in `my-stuff/profile/manual.md`. This skill adds the how: prepare the exit, work alone without stalling and hand over on return.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

Depending on the autonomy level (matrix in `idiomas/en/guias/orchestration.md`):

- **Cautious**: judgment calls are not made alone. They are noted and that task waits for the return. You go on with another.
- **Balanced and autonomous**: you decide with high confidence, log it and keep going (below).

## 1. Before they leave (about 5 minutes)

1. **Work list.** Take from "Up next" in `my-stuff/journal/to-do.md`, or from what the user says, the tasks you will do alone. For each one: what "done" is and which accesses it uses.
2. **Test accesses.** Every access the tasks will touch, with the cheapest test that confirms it works:
   - Remote repository: `gh auth status` (session of GitHub's command-line tool) and `git fetch --dry-run` in the repo (checks for new changes without fetching them).
   - Connected tracker or chat (see `my-stuff/connections.md`): one small read (an issue, a channel).
   - Tools: `node --version`, `python --version` or whatever the task uses.
   - A site or staging: open the URL and see that it responds.
   What fails goes into the questions. Don't find out alone at that hour.
3. **Questions in a single message.** Numbered, each with your recommended option, so they can answer "yes to all" or "yes, except 3". Include:
   - the accesses that failed;
   - the judgment calls you already see coming;
   - the permissions you will need that their autonomy level does not give (for example, local commits on cautious), naming the exact action;
   - what will be waiting for their yes on return (publishing, paying, deleting, writing to third parties), so it is no surprise.
4. **Close.** With their answers, a single line: "You can go. When you're back I'll leave you the summary." From there on, nothing more is asked. Log it: `node scripts/anotar.mjs 'Working alone on: <fronts>'`.

## 2. Alone

- **Judgment calls.** Among the options you are highly confident about, pick the one that changes the least and is easiest to undo. Log it in `my-stuff/decisions/log.md` in the file's format: under "Why" also write what it costs if wrong, and under "Who decided", "the agent, because the user was away". Then keep going.
- **One-way decisions** (not easy to undo): not made alone. Leave them as a question for the return and move to another task.
- **What always needs a yes** (the table in `CLAUDE.md`): not done alone, even if the user anticipated it. `/publish` asks to see the final result before the yes. Leave it ready (the `/publish` block, draft, exact command), log it (`node scripts/anotar.mjs 'Left ready: <what>' --espera '<the decision>?'`) and go on with the next task. A permission from phase 1 is valid only for the action it named.
- **Failures.** At most 2 tries per failure in a task. On the second, note it and move to the next one. If the same failure stalls 3 tasks in a row, the failure belongs to the environment (access, network, quota), not to the tasks: stop, note it and wait for the user.
- **Save as it happens.** Every milestone, as soon as it happens: `node scripts/anotar.mjs 'what happened' --frente '<front>' --siguiente '<step>'` (with `--cierra N` if it came from "Up next"). Local commits with paths (`git add <paths>`), if the level allows it. If the session is cut, nothing is lost.
- **Spend.** Caps and models per `idiomas/en/guias/orchestration.md`. If a task eats the quota and makes little progress, stop it and take it to the summary.

## 3. On return

When the user writes, before anything else, the summary. At most about 20 lines, what needs action first:

```
Needs you
- <pending yes: exact action, with the draft or command ready>
- <one-way question>

Works
- <task>: <evidence: test, link, commit>

I decided
- <decision in one line> (my-stuff/decisions/log.md)

Untested
- <what and why>

Spend: <approximate tokens and models>.
```

"Works" only with evidence from this session (`idiomas/en/guias/verification.md`). What has no proof goes to "Untested", not to "Works".

## Done

- Phase 1: accesses tested, a single question message answered and the closing line said.
- Phase 2: every decision made alone is in `my-stuff/decisions/log.md`. Every milestone is in `my-stuff/journal/now.md` and in the journal.
- Phase 3: summary delivered with the four sections, even if one says "none".

## Final check

- Count the new entries in `my-stuff/decisions/log.md` against the decisions in the summary: they must match.
- Check that no action in the "always needs a yes" table of `CLAUDE.md` was done without its row in `my-stuff/journal/approvals.md`.

## What it saves and where

- `my-stuff/decisions/log.md`: one entry per decision made alone.
- `my-stuff/journal/now.md`: the fronts, what waits for a decision and the return point.
- `my-stuff/journal/daily/YYYY-MM-DD.md`: one line per milestone, with the real time.

## What needs a yes

- Publishing, paying, deleting, writing to third parties and reading secrets: never alone. They stay ready for the return.
- What the autonomy level does not give (for example, editing code on cautious): only with the phase 1 permission that names that action.

> Atajo · © 2026 David Bajonero · MIT
