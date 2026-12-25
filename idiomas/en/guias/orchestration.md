---
tags: [guia, orquestacion, autonomia]
updated: 2026-12-11
---
# Orchestration: who does what and what needs a yes

Reply in the user's language.

Kit guide. `CLAUDE.md` summarizes the essentials; here is the detail and the full list of actions that require approval. Your own rules go in `my-stuff/profile/manual.md`, not here or in `CLAUDE.md` (both get updated with the kit).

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

You start at balanced. Change it by saying so ("ask me more", "you can be freer"): it's kept in `my-stuff/profile/manual.md` and in `my-stuff/settings.json` (`autonomia`).

| Action | Cautious (prudente) | Balanced (equilibrado) | Autonomous (autónomo) | With a signed list |
|---|---|---|---|---|
| Read kit files and linked projects | yes | yes | yes | yes |
| Create and edit files inside the kit | yes | yes | yes | yes |
| Edit the code of a linked project | asks | yes if it's local and reversible (git) | yes | yes, in that project |
| Launch subagents | asks | yes, if it serves a priority | yes | yes |
| Launch Codex | asks | yes, if it's configured | yes | yes |
| Local commit | asks | yes, with a message that says what, why and how it was tested | yes | yes |
| Push, deploy, preview, DNS, production | always asks for a yes | always asks for a yes | always asks for a yes | yes, only what's on the list and through `/production` |
| Pay, hire, change plans | always asks for a yes | always asks for a yes | always asks for a yes | always asks for a yes |
| Messages to clients or with your name going outward | always asks for a yes (shows a draft) | same | same | same |
| Ask your team something in their channel | always asks for a yes | always asks for a yes | always asks for a yes | yes, in the channel you signed |
| Read or show secrets | never | never | never | never |
| Delete (instead of moving to `my-stuff/archive/`) | always asks for a yes | always asks for a yes | always asks for a yes | always asks for a yes |
| Judgment call when you're away | stops and notes it | picks the safe option, logs it in `my-stuff/decisions/log.md` and goes on | same | picks, notes it and goes on; if it can't be undone, sets that change aside |

Each yes is logged in `my-stuff/journal/approvals.md` with date, action and scope. Approving the idea is not approving the action. The `/publish` skill is the single gate for everything in the "always asks for a yes" rows.

## The signature: a yes you give ahead of time

So you don't answer the same thing ten times, there are three things you can sign at once. Atajo shows you what it is and you type "I sign"; a program records it, not Claude, and it only holds for that.

- **A list of changes all the way to production** (`/production`). A closed list, one project and an expiry time. Atajo tests each change, has another agent review it and rehearses it on a copy. Only what passed goes live, and then it checks that production is still healthy. What doesn't pass gets fixed and rehearsed again; after the third time it sets that one aside and goes on with the next. With a protected branch, each change becomes a PR.
- **A channel of your team**, so it can ask there without asking you each time.
- **Something it does on its own every so often** (`/every`). The full errand, the days and the time. It does it without you and leaves it written: sending, paying, publishing and deleting still wait for your yes. Each time it stops at 30 minutes, or at $2 if it were paid by use.

One word takes it back: "stop" pauses the list, "go on" picks it up, and "take out the Monday one" removes what's scheduled. Paying, reading keys and writing to a client can't be signed; deleting data and changing how it's deployed wait for a separate yes. What Claude does in your project is at your own risk: the program lowers that risk, it doesn't remove it.

## The guard: a safety net, not a guarantee

Two layers share the work:

- **Claude Code's permissions** (`.claude/settings.json`) look after files: they deny reading or editing keys (`.env`, `*.pem`, `*.key`, `id_rsa*`, `credentials*`, `secrets.json`..., in any folder of the computer) and ask before a script is changed. Only read commands and the kit's scripts, named one by one, run without asking.
- **The guard** (`scripts/guardia.mjs`) looks at every Bash and PowerShell command before it runs:
  - It asks for confirmation on `git push`, `git reset --hard`, `git clean -f`, `git checkout -- .`, `git restore .`, `git stash drop`, recursive deletes (`rm -r`, `Remove-Item -Recurse`, `rd /s`) deployments (Vercel, Netlify, Azure, Cloudflare, Firebase, `npm run deploy`, `npm publish`) and what publishes on GitHub (a PR, a repository, a release).
  - It also asks before deleting a file from the person's data or something Atajo knows about them (it shows the text), before changing a kit script from the shell, and before measuring, which spends quota.
  - It looks at your connectors (email, calendar, Slack): reading and leaving a draft goes through; sending, inviting, sharing, deleting or paying asks, and says who and what.
  - It blocks commands that read or copy a keys file, also with wildcards (`.env*`), with the whole folder (`cat *`) and inside `node -e` or `python -c`.
  - It lets through the ones that only show names (`git ls-files`, `git check-ignore`, `ls`), which is what `/security-check` and `/audit` use.

Limits you should know:

- It recognizes text patterns. A command written another way (an alias, a script that calls another, a variable that builds the path) can get through. That's why the underlying rule is in `CLAUDE.md` and in the person's explicit yes, not in the guard.
- It only acts inside Claude Code and with Node (the installer adds it if it's missing). In Codex there is no guard: manual mode applies.
- If the hook's input arrives empty or unreadable, it asks for confirmation instead of letting it through.

## The task sheet

Template in `idiomas/en/plantillas/brief.md`. Every task carries:

- Objective in one sentence and which priority it serves.
- Confirmed context: facts and absolute paths. Never "read the whole folder".
- Files it may touch and forbidden files.
- Definition of done: what must exist and how it's verified.
- What it must not do: publish, pay, delete, read secrets, write to third parties.
- Format of the report back: what changed, where, how it was tested, what is pending, approximate tokens.

The orchestrator reviews the report against the definition of done before reporting to you. A subagent's summary is not proof: open the files, run the tests.

## Caps and spending report

Delegating costs quota from your plan. Before launching any task it goes through `/orchestrate`: whether delegating pays off, model and effort per piece, caps according to the model's cost, building caps, what gets verified without repeating it and how the spend is reported. The caps tables live there.

## Parallel work

For a task with independent parts there is `/team`: the orchestrator splits it into two to four pieces and hands them out among the four base agents in `.claude/agents/` (investigador, constructor, redactor and revisor), which run at once. Each agent brings its model according to the level in the table above and doesn't publish, pay or write to third parties. At the end the reviewer compares each delivery with its definition of done and you give the yes.

- One task per folder or per git worktree. Never two agents on the same files.
- The orchestrator notes in `my-stuff/journal/now.md` which agents are running and on which front, so another tab can see it.
- One session per front. If two sessions touch the same front, the second notes it in `now.md` and asks.

## Codex: reasoning level per task

| Level | Use |
|---|---|
| `low` | texts, templates, summaries |
| `medium` | reviews, small code changes |
| `high` | code going to production, security |

Default level in `kit.json` (`codex.nivel_por_defecto`, `medium`); model and level changes in `my-stuff/settings.json` (`codex.modelo`). Each run is logged in `my-stuff/reviews/codex.md`.

Links: [[priorities]], [[framework]], [[approvals]].
