---
etiquetas: [guia, orquestacion, autonomia]
actualizado: 2026-11-18
---
# Orchestration: who does what and what needs a yes

Reply in the user's language.

Kit guide. `CLAUDE.md` summarizes the essentials; here is the detail and the full list of actions that require approval. Your own rules go in `perfil/manual.md`, not here or in `CLAUDE.md` (both get updated with the kit).

## Roles

- **You** decide, approve and handle the relationship with other people.
- **The orchestrator** (your main Claude Code session) understands the request, runs it through the priorities filter, splits it into tasks, delegates, reviews and reports. It builds directly when that's faster than delegating.
- **Subagents** run bounded tasks in their own folders or files and return a report.
- **Codex** (optional) receives tasks through `/codex` if you have it installed: parallel work or projects where it already has history.

## Difficulty levels and who gets what

| Level | Examples | Who does it | Suggested model |
|---|---|---|---|
| Routine | summaries, templates, renaming, sorting pending items, generating an index | the orchestrator or a fast subagent | the cheapest in the plan (Haiku) |
| Medium | review a document, a diagnosis, small code changes, research a source | standard subagent | Sonnet |
| Hard | design, deep analysis, long builds, code headed to production | subagent with the most capable model, or Codex at a high level | Opus (or the most capable in your plan) |

Quota rule: big models burn the plan fast. Sonnet is the default for subagents; Opus only for the hard stuff.

## Autonomy matrix (three levels)

`/kickoff` asks you to pick one and writes it in `perfil/manual.md` and in `kit.local.json` (`autonomia`). Default: balanced.

| Action | Cautious (prudente) | Balanced (equilibrado) | Autonomous (autónomo) |
|---|---|---|---|
| Read kit files and linked projects | yes | yes | yes |
| Create and edit files inside the kit | yes | yes | yes |
| Edit the code of a linked project | asks | yes if it's local and reversible (git) | yes |
| Launch subagents | asks | yes, if it serves a priority | yes |
| Launch Codex | asks | yes, if it's configured | yes |
| Local commit | asks | yes, with a message that says what, why and how it was tested | yes |
| Push, deploy, preview, DNS, production | always asks for a yes | always asks for a yes | always asks for a yes |
| Pay, hire, change plans | always asks for a yes | always asks for a yes | always asks for a yes |
| Messages to clients or with your name going outward | always asks for a yes (shows a draft) | same | same |
| Read or show secrets | never | never | never |
| Delete (instead of moving to `archivo/`) | always asks for a yes | always asks for a yes | always asks for a yes |
| Judgment call when you're away | stops and notes it | picks the safe option, logs it in `decisiones/registro.md` and goes on | same |

Each yes is logged in `bitacora/aprobaciones.md` with date, action and scope. Approving the idea is not approving the action. The `/publish` skill is the single gate for everything in the "always asks for a yes" rows.

## The guard: a safety net, not a guarantee

`scripts/guardia.mjs` runs before every command (Bash and PowerShell) and every file read, edit or search. It asks for confirmation on `git push`, `git reset --hard`, `git clean -f`, `git checkout -- .`, `git restore .`, `git stash drop`, recursive deletes (`rm -r`, `Remove-Item -Recurse`, `rd /s`) and deployments (Vercel, Netlify, Azure, Cloudflare, Firebase, `gh release`, `npm publish`). It blocks reading, editing or copying secrets files (`.env`, `.envrc`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*`, `credentials*`, `secrets.json`), also with wildcards (`.env*`) and inside `node -e` or `python -c`. It lets through commands that only list names (`ls`, `git ls-files`, `git check-ignore`, `Test-Path`), which is what `/security-check` and `/audit` use.

Limits you should know:

- It recognizes text patterns. A command written another way (an alias, a script that calls another, a variable that builds the path) can get through. That's why the underlying rule is in `CLAUDE.md` and in the person's explicit yes, not in the guard.
- It only acts inside Claude Code with Node installed. In Codex or without Node there is no guard: manual mode applies.
- If the hook's input arrives empty or unreadable, it asks for confirmation instead of letting it through.
- `permissions.deny` in `.claude/settings.json` duplicates the secrets list for the file tools, in case the guard fails.

## The task sheet

Template in `plantillas/encargo-subagente.md`. Every task carries:

- Objective in one sentence and which priority it serves.
- Confirmed context: facts and absolute paths. Never "read the whole folder".
- Files it may touch and forbidden files.
- Definition of done: what must exist and how it's verified.
- What it must not do: publish, pay, delete, read secrets, write to third parties.
- Format of the report back: what changed, where, how it was tested, what is pending, approximate tokens.

The orchestrator reviews the report against the definition of done before reporting to you. A subagent's summary is not proof: open the files, run the tests.

## Caps and spending report

Delegating costs quota from your plan. What's expensive is not a small model searching more: it's a big model reading a lot or going around in circles on a failure. That's why each task carries written caps and comes back with its spend.

| Subagent model | Web searches | Pages opened | Delivered document | Reviews |
|---|---|---|---|---|
| Fast (Haiku or Sonnet) | up to ~25 | up to ~15 | up to ~250 lines | 1 or 2 |
| Intermediate (Opus) | up to ~15 | up to ~10 | up to ~200 lines | 1 |
| The most capable | up to ~10 | up to ~6 | up to ~150 lines | 1 |

- Cheap and good pattern: a fast model gathers the data and a capable one decides on that summary.
- Building (apps, games, long code): the spend goes in rounds, not in searches. Set a token cap per round ("if you reach about 300k, wrap up, commit and report") and at most 2 rounds per failure: on the second, note it and move on.
- The task also carries: P0, P1 and P2 (if time runs out, deliver P0 complete), the "Not in this round" list, small commits on closing each piece (a quota cutoff loses no work) and a report with a maximum number of lines.
- While it runs, don't read its transcript or repeat its work. When it returns, run only the cheap and decisive checks yourself (tests, no secrets in git) and say which expensive test you didn't repeat.
- Spending report: tokens, model and what was achieved, one line per task in the journal or in the project's sheet. If something spends a lot and advances little, show it to the person before going on.
- Close the loop: the report carries up to 2 things that repeated. Whatever failed twice or was done by hand 3 times becomes a script, hook or skill before the next round.
- Windows: don't write scripts with Windows paths inside a Bash heredoc; the backslashes get lost. Write the script to a file and run it from there.

## Parallel work

For a task with independent parts there is `/team`: the orchestrator splits it into two to four pieces and hands them out among the four base agents in `.claude/agents/` (investigador, constructor, redactor and revisor), which run at once. Each agent brings its model according to the level in the table above and doesn't publish, pay or write to third parties. At the end the reviewer compares each delivery with its definition of done and you give the yes.

- One task per folder or per git worktree. Never two agents on the same files.
- The orchestrator notes in `bitacora/ahora.md` which agents are running and on which front, so another tab can see it.
- One session per front. If two sessions touch the same front, the second notes it in `ahora.md` and asks.
- If a project advances a lot but spends a lot, the orchestrator shows you what was spent, what was achieved and what's missing before going on.

## Codex: reasoning level per task

| Level | Use |
|---|---|
| `low` | texts, templates, summaries |
| `medium` | reviews, small code changes |
| `high` | code going to production, security |

Default level in `kit.json` (`codex.nivel_por_defecto`, `medium`); model and level changes in `kit.local.json` (`codex.modelo`). Each run is logged in `revisiones/codex.md`.

Links: [[prioridades]], [[marco]], [[aprobaciones]].
