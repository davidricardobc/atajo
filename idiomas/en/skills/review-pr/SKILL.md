---
name: review-pr
description: Use this skill when the user asks to review a PR, a diff or the code of a branch, their own or someone else's, for example "review this PR", "review PR 42", "review the diff of the branch…", "is this ready to merge" or "review the code the agent wrote". Also when review comments arrive on their PR ("they left comments on my PR", "answer the review of…"). Gives the verdict first and every finding classified (blocks, in scope, out of scope) and proven with a concrete failure, looking at two axes, the repo rules and what the issue asks. Does not change files. In Spanish, "revisa este PR", "revísame el diff", "¿está listo para merge?".
---

# Review a PR or a diff

Reply in the user's language.

One question only: is this change ready to be integrated? The review changes no files. If something needs fixing, `/implement` or whoever owns the PR does it.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

This skill is only for code changes. If they ask to review the system, that's `/audit`. If they ask to review data or access, that's `/security-check`.

Before you start: what counts as evidence is in `idiomas/en/guias/verification.md`, and the model for each subagent is in the difficulty levels of `idiomas/en/guias/orchestration.md`. For GitHub you use `gh` (GitHub's command-line tool).

## Steps

1. **Gather the three sources, and only those.**
   - The diff: `gh pr diff <n>` if there is a PR. Without a PR: `git fetch origin` (brings the latest without touching your files) and `git diff origin/<main>...<branch>` (what the branch changed since it left main).
   - The issue that asks for the change, in the tracker the repo's `CLAUDE.md` (or its README) names. It is the spec.
   - The repo rules: every `CLAUDE.md` or `AGENTS.md` on the path of a changed file, and the lint and test configuration.
   - Leave out the author's explanation and old reviews. If you read them, you end up reviewing the history and not the code.
2. **Weigh it.** Depth follows risk. A button label needs one look. A charge calculation needs a line-by-line read. Every minor finding forces another round of fixes, so ask yourself about each one: would an experienced person send it back for a change? If not, drop it.
3. **Two axes.**
   - **Rules**: what the repo requires (style, structure, tests, security, names) and logic errors.
   - **Spec**: does it do what the issue asks, completely? Does it bring something the issue did not ask for?
   - If the diff is big (more than about 300 lines or several modules), launch a clean-context subagent per axis, in parallel, each with the three sources and nothing else. If it is small, or there are no subagents (Codex), do both yourself, one after the other.
4. **Ground every finding.** A finding without a case is an opinion. Write the case that fails: what data goes in, in what situation and what goes wrong. If it fits in a test or a command, run it. Leave out:
   - the ones you can't ground in a case;
   - the ones that need very rare circumstances;
   - the ones that fail well: the system refuses or warns, and nothing is lost.
5. **Label it.** The label says how close it is to the issue. When it gets fixed is decided by whoever owns the PR.
   - **Blocks**: with this in, main ends up worse. There is a bug, the issue stays unmet or a repo rule is broken.
   - **In scope**: it comes from the same problem as the issue, or it lives in lines this PR touched. Worth fixing here.
   - **Out of scope**: it is real, but it comes from elsewhere (for example, it was already in main before this PR). It is noted for another issue and does not hold up the PR.
6. **Run the cheap checks.** If the repo is local, run the tests and the type check for the touched area. Note the command and the output. Say what you did not run.
7. **Report** in the format below and leave one line in the journal (`node scripts/diario.mjs "Review of <PR or branch>: <verdict>"`).

## Report format

```
Verdict: ready | not ready. <one sentence on why>

Blocks
- <file:line> <failure: input, state, bad result>

In scope
- <file:line> <one line>

Out of scope
- <one line>

I ran: <command> -> <result>. I did not run: <what and why>.
```

The report counts problems. What worked takes no space. Section with no findings: "none".

## Comments on the PR

- Posting the review on the PR goes out in the user's name: show the text as a draft and go through `/publish`.
- One comment per finding, on the line it touches, with the concrete failure. No decoration and no Atajo signature.

## Receiving a review from someone else

1. Gather everything: `gh pr view <n> --comments` (general comments) and `gh api repos/<owner>/<repo>/pulls/<n>/comments` (line comments).
2. Follow the "Receiving a review" rules in `idiomas/en/guias/verification.md`: read everything, verify each one, clarify what is doubtful before touching anything.
3. Build a table for the user: comment, is it true? (with the proof), what you propose (fix, discuss, separate issue).
4. Fixes go through `/implement` from step 6. Replies on the PR, as a draft and through `/publish`.

## Done

- Verdict on the first line.
- Every finding with file, line and concrete failure, in its class.
- Command and output of what was run. What was not run, named.
- No repo file changed (`git status` the same as at the start).

## Final check

- Reread each blocker: if you remove the word "could" and no concrete failure is left, it is not a blocker.
- Confirm you reviewed the last commit: `gh pr view <n> --json headRefOid` against the one you read.

## What it saves and where

- Nothing in the reviewed repo. The report goes in the conversation.
- One line in `bitacora/diario/YYYY-MM-DD.md`.

## What needs a yes

- Posting the review or the replies on the PR: draft and yes, through `/publish`.
- Nothing else: reviewing only reads and runs local tests.

> Atajo · © 2026 David Bajonero · MIT
