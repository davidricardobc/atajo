---
name: orchestrate
description: Cost gate before launching subagents, a team, workflows, cloud routines or Codex. Decides whether to delegate or do it directly, picks the model and effort for each piece, writes the caps into the task, defines what the orchestrator verifies without repeating work and reports the spend. Use when they say "which model should I use for this?", "pick a model for each agent", "cap the token budget", "watch the quota", "this is eating the plan", "how much did that cost", "schedule a cloud routine", "build the workflow", or right before another skill launches agents (/team, /app, /design, /codex, /away). In Spanish, "ponle topes", "cuida el cupo", "¿cuánto gastamos?", "programa una rutina en la nube".
---

# Orchestrate: the cost gate before delegating

Reply in the user's language.

Delegating spends from the person's plan. Pass through this skill before launching any work that runs apart from the main thread. The goal is useful work per token, not volume.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

Where each thing lives, so you don't repeat it:

- Roles, difficulty levels (routine, medium, hard) with their model, the autonomy matrix and what every task sheet carries: `idiomas/en/guias/orchestration.md`.
- Splitting a task among two to four agents that run at once: `/team`.
- What counts as proof of a "done": `idiomas/en/guias/verification.md`.
- Here: whether to delegate, with which model and effort, with which caps, what gets verified and how much it cost.

## 1. Delegate or do it yourself?

- **Do it yourself** if it's fewer than about 5 calls or you already know which file to touch. Delegating costs a task and a report.
- **Delegate** when the task and its intermediate results go past about 3,000 tokens you don't need to see. The main thread is the most expensive context: don't read logs, code or long documents there. Ask for a summary with a line cap.
- **Resume before launching.** If an agent has already read what's needed, send the new task to it (in Claude Code, with SendMessage). Every new agent starts from zero and pays for its own context: a few agents with complete tasks do better than many with small ones.
- **Agent with its own memory** (a state file it reads on startup): keep that file short, about 40 lines, and archive the old. The task points to files instead of copying their content.
- **Does it depend on a choice by the person?** Design, scope or money: first the menu with your recommendation, then the build. Recommending is not starting.
- **Priorities filter** (`CLAUDE.md`). If it serves none, it isn't launched: it goes to the Parqueadero (parking lot). If the person says to go ahead anyway, a lower cap, and they know it.

## 2. Model and effort per piece

The model comes from the level in the table of `idiomas/en/guias/orchestration.md`. The reasoning effort is chosen per piece if your tool allows it (in Claude Code, in the agent's definition or at launch; in Codex, the `/codex` level). Use the lowest that gets there. The maximum, only if the person asks.

| Piece | Level | Effort |
|---|---|---|
| Searching, inventorying, summarizing, simple texts | routine | low |
| Broad research: comparing options, prices, reviews | medium, with generous caps | medium |
| Building from a clear spec, tests, documentation | medium | medium |
| Building with its own design, several modules, migrations | hard | high |
| Payments, security, people's data, production | hard | high or the next one |
| Hard synthesis, product design, new architecture | hard, the most capable model | the default |
| Images | Codex with `/codex` or another tool you have | that tool's own |

- Cheap and good pattern: a fast model gathers the data and a capable one decides on that summary.
- Don't trim the fast model out of habit. What's expensive is a big model reading a lot, not a small one searching more.
- If your plan has a model with its own narrower limit, save it for synthesis and design, not for long builds that the next one can reach.

### Caps according to the model's cost

The caps are not the same for everyone: they go down as the model's cost goes up.

| Subagent model | Web searches | Pages opened | Delivered document | Reviews |
|---|---|---|---|---|
| Fast (Haiku or Sonnet) | up to ~25 | up to ~15 | up to ~250 lines | 1 or 2 |
| Opus | up to ~15 | up to ~10 | up to ~200 lines | 1 |
| The most capable in your plan, if it's another | up to ~10 | up to ~6 | up to ~150 lines | 1 |

### Building caps

In apps, games or long code the search caps stop nothing: the spend goes in rounds. Without a cap, one round with a big model can spend several times what was planned.

- A written token cap per round: "if you reach about 300k, wrap up, commit and report".
- At most 2 rounds per failure. On the second, note it and go on with the next thing.
- A maximum of screenshots (about 6) and of packagings (one, and only if the task asks for it). No batches of renders outside an art round.
- An explicit "Not in this round" list. Without it the agent over-polishes.
- Multi-day project: agree with the person on a cap per round and how many rounds per day.

## 3. The task with caps

The base sheet is `plantillas/encargo-subagente.md`. This is what cost adds to it:

- A measurable "done": which tests pass and which file is delivered.
- What's already done and what was discarded, so it doesn't redo it.
- The caps from section 2, in numbers.
- P0, P1 and P2: if time or quota runs out, deliver P0 complete.
- The "Not in this round" list.
- Small commits as soon as each piece closes, if the autonomy level allows them. That way a quota cutoff loses no work.
- A report with a maximum number of lines: done, tests, pending, where it was left, tokens and up to 2 things that repeated.
- **Windows with Git Bash** (goes in every task and applies to the main thread): no heredoc with Windows paths or backticks. A backslash gets lost or turns into another character (`\a` ends up as a control character inside the path). The script is written to a file and run from there; Markdown notes are changed with the edit tool.

## 4. While it runs

- Don't read its transcript or do its work in parallel. Wait for the notification.
- If the person asks to save mid-way, send the agent the new caps instead of stopping it.
- If it gets cut off by quota: review what it left, save what's unsaved in a commit and resume the same agent when the quota returns.
- Cloud routines and workflows spend from the same plan even when you don't see them run. A time or step cap in the prompt, only the connectors that are needed and a date to review whether they still serve.

## 5. Verify without duplicating

- Run only the cheap and decisive checks yourself: types, unit tests and no secrets in git.
- Don't repeat the expensive tests (end to end, in a browser, packagings, renders) if the agent reports them with output. Tell the person which one you didn't repeat.
- Heavy builds (games, desktop apps): compilation with 0 errors, a screenshot and a short test of the executable.
- Adversarial review, with an agent that didn't see the process, only for payments, security, people's data or whatever goes to production.
- When reporting, separate what you verified from what the agent only said.

## 6. Report the spend

- Tokens, model and what was achieved, one line per task. The number comes from the closing notification, not from the agent's estimate: that one comes up short.
- Accumulated in the journal (`node scripts/diario.mjs "text"`) or in the project's sheet in `proyectos/<name>/`. If a resumed agent restarts its counter, keep the sum separately.
- If something spends a lot and advances little, show it to the person (how much was spent, what was achieved, what's missing) before going on. They decide the priority.

## 7. Close the loop

- Whatever failed twice or was done by hand 3 times becomes a script, hook or skill before the next round (with `/leveling` or `/rule`). A script doesn't spend tokens every time.
- Improvement proposals don't pile up: each one is applied, discarded or scheduled with a date. A failure that repeats across five sessions with the fix already written is the typical case.
- Design to spend less: content as data, and whatever is programmed once is reused as a template.

## Short template

For small tasks this version is enough. For the rest, the full sheet plus these lines.

```
Objective: <one sentence>. Done = <tests and file>.
Context: <repo, branch, what exists, what was discarded>.
P0: … P1: … P2: …
Caps: <searches or tokens for the round>, <document size>, 2 rounds per failure, 1 review, only <folders>.
Not in: <what stays out of this round>.
Limits: don't publish, don't pay, don't delete, don't read secrets, don't write to third parties.
Small commits. Report of at most <N> lines: done, tests, pending, tokens and up to 2 repeated things.
```

## What it saves and where

- One spend line per task in the journal or in `proyectos/<name>/`.
- The agents that are running and on which front, in `bitacora/ahora.md`.

## What needs a yes

- Launching agents, according to the autonomy level in `perfil/manual.md`.
- Using the maximum effort, or continuing a project that spends a lot and advances little.
- Paying for more quota, credits or a plan: always, with the concrete cost.
- Everything an agent publishes goes through `/publish`.

> Atajo · © 2026 David Bajonero · MIT
