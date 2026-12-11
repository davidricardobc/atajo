---
name: codex
description: Delegates a bounded task to Codex with codex exec, with a reasoning level matched to the difficulty, a self-contained task sheet, a dedicated folder per task and a review of the result before reporting. Also asks Codex for a cross-review of Claude's work on critical decisions. Use when asked to "hand this to Codex", "delegate to Codex", "have Codex review it", "second opinion", or when the orchestrator wants parallel work or work in a project where Codex already has history. In Spanish, "pásale esto a Codex", "delega a Codex", "que Codex lo revise".
---

# /codex

Reply in the user's language.

Claude orchestrates and reviews; Codex runs a closed task in its own folder. Codex doesn't see this conversation: everything it needs goes in the task sheet. Codex is optional. If it isn't installed, the skill says so and nothing else fails.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

## Reasoning levels

| Level | When | Examples |
|---|---|---|
| `low` | Routine, no risk | summaries, templates, texts, renaming, sorting |
| `medium` | Review or change a little | review a document, small code changes, research a source |
| `high` | Hard or with consequences | code headed to production, security, people's data, payments |
| `xhigh` | Only if `high` isn't enough | architecture or hard failures; write the reason in the sheet |

Use the lowest level that will do. If the sheet doesn't say the level, use `codex.nivel_por_defecto` from `kit.json` (`medium`; `kit.local.json` can change it). If a task fails for lack of reasoning, go up one level once only and note it.

## Steps

1. **Check that Codex exists and what your version allows.** Run `codex --version` and `codex exec --help` (and `codex exec review --help` if you'll ask for a cross-review). On Windows, if PowerShell blocks `codex.ps1`, use `codex.cmd`. If it isn't in the PATH, look for the executable that the VS Code extension ships (`~/.vscode/extensions/openai.chatgpt-*/bin/<platform>/`) and check its `--version`. Install nothing. Use **only** options that appear in that help; note in the sheet which ones you used. Model: if `kit.local.json` defines `codex.modelo`, pass it with `-m`; if not, don't pass `-m` and leave the user's default. If the model is rejected, stop and say so: don't switch models silently.

2. **Decide whether delegating makes sense and at what level.** Delegate when the task is bounded, can be verified and runs in parallel to something else, or when Codex has already worked on that project. Don't delegate what touches secrets, publishes or requires talking with the user. Today the level is passed with `-c model_reasoning_effort=<level>`; if your version rejects it or the help shows another way, use that and note it.

3. **Own folder and pre-check.** One task per folder or per git worktree, never two agents on the same files. If the project uses git, create the worktree yourself (`git worktree add <path> -b <branch>`) or use `--worktree` if the help lists it. Before spending tokens check: the folder exists and is writable; dependencies are installed and the build passes; no program has locked files (local server, editor). Note in `bitacora/ahora.md` which task is running and on which folder.

4. **Write the `task.md` sheet in the task's folder.** Start from `plantillas/encargo-subagente.md` if it exists; it must have, in this order:
   - Objective in one sentence and which priority it serves.
   - Confirmed context: facts, decisions made and absolute paths. Never "read the whole folder" or "as we discussed".
   - Files it may touch and forbidden files. Changes by others that it must keep.
   - Definition of done: what must exist and with which command it's verified.
   - Forbidden: reading or showing `.env`, credentials or tokens; publishing (push, deploy, preview, DNS, production); paying; deleting outside its folder; writing to third parties. Fictional data in tests.
   - Level and model used, and why.
   - Format of the report back: what changed and where, tests run with their result, what wasn't tested, risks, pending items and how to revert.

5. **Run with closed input.** The sheet goes in through stdin, so the input closes when the file ends and Codex doesn't sit waiting. Use `--sandbox workspace-write` to build and `--sandbox read-only` to review. Add `--skip-git-repo-check` only if the folder is deliberately not a repo.

   ```bash
   codex exec -c model_reasoning_effort=medium --sandbox workspace-write \
     -C "<carpeta>" -o "<carpeta>/result.md" - < "<carpeta>/task.md"
   ```

   ```powershell
   Get-Content -Raw -Encoding utf8 "<carpeta>\task.md" |
     codex exec -c model_reasoning_effort=medium --sandbox workspace-write -C "<carpeta>" -o "<carpeta>\result.md" -
   ```

   In the first minutes confirm it started (there is output or a new session). Never use options that remove the sandbox or the approvals (the ones that say `dangerously`, `danger-full-access`, `--ignore-rules`) and never widen permissions to get past a block: report the block.

6. **Review before reporting.** Codex's summary is not proof. Check: exit code; `result.md`; the touched files (`git -C <folder> status` and `git -C <folder> diff --stat`); that there are no files out of scope or secrets; and run the tests from the definition of done yourself. If something is missing, send back a correction bounded to the same scope, once, and review again only what changed. You report to the user what changed, where, what was tested and what's missing; never "done" without verifying.

7. **Cross-review on critical decisions.** When Claude's work touches production, security, people's data, money, legal matters or anything hard to reverse, ask Codex to review it without seeing Claude's reasoning:
   - Code changes: `codex exec review --uncommitted` or `codex exec review --base <branch>` (if your version lists it), with `-c model_reasoning_effort=high`.
   - Documents or decisions: `codex exec --sandbox read-only` with a sheet that carries only the files, the criterion and one question: "what is wrong here? Cite file and line".
   Claude evaluates each finding and accepts or discards it with a written reason. Nothing is accepted blindly or discarded in bulk. The result goes into the report for the user.

8. **Log it.** Add a line to `revisiones/codex.md` (if it doesn't exist, create it with this table): `| Date | Task | Folder | Level | Model | Result (ok, partial, blocked) | Approx. tokens | Waste and cause |`. Remove the task from `bitacora/ahora.md` and write a line in the day's journal (`node scripts/diario.mjs "text"`, which sets the real time). If a task consumed a lot and advanced little, tell the user before launching another.

## What it saves

- `task.md` and `result.md` in the task's folder.
- One line in `revisiones/codex.md` per run.
- The task's line in `bitacora/ahora.md` while it runs.

## What needs a yes from the user

- Installing or updating Codex, or changing its plan.
- Any publication of the result: it goes through `/publish`.
- Using an `xhigh` level on long tasks, or launching more than three tasks in parallel, if the user asked to look after their quota.

> Atajo · © 2026 David Bajonero · MIT
