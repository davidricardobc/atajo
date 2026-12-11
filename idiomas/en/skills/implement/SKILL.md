---
name: implement
description: Use this skill when the user asks to take an issue (from GitHub, Linear or another tracker) all the way to a draft PR, for example "take issue…", "implement ABC-123", "work on issue 42", "start on the ticket for…" or "open the PR for…". Understands the issue and the code, writes a short plan, works on its own branch in small steps (commit and test at each one), goes through a clean-context reviewer for at most 3 rounds, and moves the issue to review only with evidence. Never merges or pushes to the main branch. In Spanish, "implementa el issue ABC-123", "toma el ticket", "ábreme el PR".
---

# Implement an issue

Reply in the user's language.

The issue is the spec. This skill takes it to a draft PR another person can review, and stops before the merge.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

Words you will see (explain them the first time):

- **Issue**: the card that describes a pending change in a tracker (GitHub, Linear, Jira).
- **Branch**: a separate line of work. You change code without touching the main one.
- **Worktree**: another folder of the same repo with another branch open, so you don't step on what is in the usual folder.
- **Commit**: a saved point of progress, with its message.
- **Push**: upload the commits of your branch to the remote (GitHub or another).
- **PR (pull request)**: the request for someone to review your branch and integrate it. As a draft, it does not ask for formal review yet.
- **Merge**: integrate the branch into the main one. This skill never does it.

## Before you start

- Read `proyectos/indice.md` to locate the repo and, inside the repo, its `CLAUDE.md` (or `AGENTS.md`, or the README). It says which tracker is used, the names of the states, the main branch, how branches are named and how to test. This skill does not store those facts. If the repo doesn't say, ask once and move on.
- Editing code and making local commits follow the autonomy level in `perfil/manual.md`. On cautious, ask before step 3.
- Publishing, messages in the user's name and secrets: rules in `CLAUDE.md`. Everything that goes out passes through `/publish`.
- Model for each subagent: difficulty levels in `idiomas/en/guias/orchestration.md`.
- What counts as evidence: `idiomas/en/guias/verification.md`.
- To read issues and open PRs on GitHub you use `gh` (GitHub's command-line tool). If it isn't installed or has no session (`gh auth status`), say so and leave the GitHub steps ready for the user to do.

## Steps

Before every git command, one line for the user: which branch, in which direction, and what is not touched.

1. **Understand.** Read the whole issue, with comments and attachments, and the code it touches (search for it, don't assume it). Write in 3 to 5 lines what it asks for, how you know it is done and what it does not ask for. If the "done" criterion is missing or the issue contradicts itself, send all the doubts in a single message before writing code.
2. **Short plan.** Small steps, each with its test. The simplest thing that works. If the issue is big or touches payments, personal data or security, show the plan to the user and wait. If it is small, go on.
3. **Branch.** `git fetch origin` brings the latest from the remote without changing your files. `git switch -c <branch> origin/<main>` creates your branch from an up-to-date main. If the folder has changes from another session, use a worktree: `git worktree add ../<repo>-<id> -b <branch> origin/<main>`. Move the issue to the "in progress" state and note the front in `bitacora/ahora.md`.
4. **Steps with commits.** At each step: change, test the way the repo says, `git add <paths>` (never `-A` or `-am`, because there may be work from other sessions) and commit with a message that starts with the issue id and says what the test showed. If something changes the plan, update the plan and the issue with the current decision (final-state rule in `/handoff`).
5. **Clean review.** A fresh subagent runs `/review-pr`. Its brief carries three facts: the issue id, the branch and the main branch (or the PR number). Don't tell it how it went or what came out in earlier rounds. A reviewer who knows your version tends to agree with you. Without subagents (Codex), reread the diff yourself with the rules of `/review-pr` and mark the review as "no clean context".
6. **Fix.** Blockers, always. In-scope findings, the ones worth their cost. Out-of-scope ones are not touched: they go in the PR body. If a finding doesn't convince you, verify it and dismiss it with a one-line reason. Commit the fixes and use a new reviewer.
   - Cap: 3 rounds. Alarm signal: you fix something and the next round finds another failure in the same place. Another patch won't help there, because something in the approach or in the issue is badly framed. Change the approach or take the question to the user.
7. **Up to date with main.** Right before the PR: `git fetch origin` and `git merge origin/<main>`. That brings what is new in main into your branch. It uploads nothing. Run the tests again.
8. **Push and draft PR.** This is publishing: go through `/publish` with the full block and wait for the yes for this action. `git push -u origin <branch>` uploads your branch (not main). Then `gh pr create --draft --base <main> --title "<id>: <what it does>" --body-file <file>`, with the body from [pr-body.md](pr-body.md).
9. **Issue state.** With all the evidence that `idiomas/en/guias/verification.md` asks for, move the issue to review (whatever name the repo uses) with a short comment: PR link, what it does, how it was tested and what is left out. If something is missing, it stays in progress with a comment saying what is missing. Comments go out in the user's name: draft first.
10. **Leave a trail.** One line in the journal (`node scripts/diario.mjs "<id>: draft PR, <verdict>"`) and the front up to date in `bitacora/ahora.md`.

## Done

- Draft PR open against main, with the full body.
- Branch up to date with main and tests green, with output from this session.
- The last review read the last commit and left no blockers.
- Issue in review with its comment, or in progress with what is missing stated.

## Final check

1. `git log --oneline origin/<main>..HEAD` lists your commits that main does not have. All carry the issue id.
2. `gh pr view <n> --json isDraft,baseRefName,headRefName,url` confirms draft and the right base.
3. `gh pr diff <n>` against the plan: nothing out of scope.
4. Report to the user: verdict first (ready for review or what is missing), what was built, how it was tested, out-of-scope findings and who does the next step.

## What it saves and where

- In the project repo: the branch, its commits and, with a yes, the draft PR.
- In the kit: the front in `bitacora/ahora.md` and one line in `bitacora/diario/YYYY-MM-DD.md`.
- The PR body and the comments go out in the user's name: they don't carry the Atajo signature.

## What needs a yes

- The plan for a big or sensitive issue (step 2).
- Push and PR (step 8), through `/publish`, even if the user asked for the PR: the yes is given after seeing the block.
- Merge, push to staging, deploy or anything that publishes: always, for that action, through `/publish`.
- Comments in the tracker or in the team chat in the user's name: draft first.

> Atajo · © 2026 David Bajonero · MIT
