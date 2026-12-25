---
name: audit
description: Checks the person's own system with a traffic light and evidence. "audit the system", "what's broken", "check my system", "audita el sistema", once a month.
effort: high
---

# /audit

Reply in the user's language.

Checks with evidence that the system remembers, focuses, reaches and protects. It's not opinion: every check has a file, a line or a command behind it. The result is a traffic light per check, never a global score, and a comparison with the previous audit.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

## Traffic light

- **Green**: the check is met and there is evidence.
- **Yellow**: partly met, or it could not be checked (say why). Without evidence there is never green.
- **Red**: not met, and there is evidence that it isn't.

Each row of the report carries: axis, check, traffic light, evidence (`path:line`, or command and its summarized output), and the light it had in the previous audit.

## What you need

- Read access to the whole kit. `.env` and credential files are not read: you check that they exist outside git, not their contents.
- Node is optional. If it's there, run the scripts; if not, each check says how to do it by hand.
- The previous audit: the most recent `my-stuff/reviews/audit-*.md` file, if there is one.

## Steps

1. **Prepare.** Note the date and time. Find the previous audit and read only its table of checks. Detect Node (`node --version`). If Node is there, run `node scripts/indice.mjs` (regenerates the index and lists broken links) and `node scripts/sincronizar-skills.mjs --verificar` (Claude and Codex in sync). Save the summarized output as evidence. Without Node: read `my-stuff/knowledge/index.md` as it is and note that it's manual. The originality check (`scripts/originalidad.mjs`) is a job for whoever maintains the kit and needs a corpus the person doesn't have: here it's marked "not applicable" (see `.github/CONTRIBUTING.md`).

2. **Memory (continuity).** Check:
   - `my-stuff/journal/now.md` exists, has the four blocks (In progress, Waiting on your decision, Last update, If this stops here) and its "Last update" is less than 7 days old. More than 60 lines is yellow.
   - `my-stuff/journal/daily/` has at least one entry in the last 7 days.
   - Hooks: `.claude/settings.json` has `SessionStart`, `Stop` and `PreToolUse` (with `Bash|PowerShell` in the matcher) pointing to `scripts/`, and `claude --version` is 2.1.139 or newer (on an older one they don't run: red). If there's no Node, green only if `CLAUDE.md` declares manual mode (the three lines "read now.md… on closing update… ask for a yes").
   - Complete data: every file in `idiomas/en/datos/` exists at its path at the root, and `my-stuff/profile/manual.md` exists and no longer has the mark `<!-- plantilla: sin llenar -->` (if it does, yellow: "/kickoff missing").
   - Real times: the journal times of the last 7 days are plausible against the file's date (a perfect sequence of round hours or jumps of exact hours is a sign of invented time; yellow).
   - `my-stuff/knowledge/index.md`: the section "Broken links" is empty. Each broken link is a line of evidence. If the index doesn't exist, yellow: "no index".
   - What was learned: `node scripts/memoria.mjs senales`. A rule asked for more than once, a check that keeps failing or more than 25 rules is yellow. Two that contradict each other is red.
   - `my-stuff/profile/`: figures, prices and statuses carry a date. Look for numbers without a date nearby (yellow).

3. **Direction (goals).** Check:
   - `my-stuff/profile/priorities.md` has one to three goals, each with a due date. None overdue without a note. One that has gone more than two weeks without saying how it's measured is yellow.
   - `my-stuff/journal/to-do.md` has the three sections (Up next, Only you can do, For later). "Up next" is ordered and no task goes more than 30 days untouched (use the date on the line or in the journal).
   - "For later" is used: it has dated entries and a review date. Empty, with loose ideas in the journal, is yellow.
   - `my-stuff/decisions/log.md` has entries from the last 30 days and each one says why. Decisions mentioned in the journal without an entry here are red.

4. **Reach (what the system can touch).** Check:
   - Each row of `my-stuff/connections.md` says what it can read, what it can write and when it was tested. Without a test date it's yellow.
   - Each `.claude/skills/<name>/SKILL.md` has frontmatter with `name` equal to the folder and a `description`. Skill usage, in a single row: search for `/<name>` in `my-stuff/journal/daily/` and list the ones that don't appear. It's informational: "not applicable" in the first two weeks after `/kickoff`; after that, yellow only if `/pickup` or `/leveling` don't appear.
   - `.agents/skills/` mirrors `.claude/skills/` (same list of folders, same content). Compare with `git diff --no-index` or by reading both.
   - `my-stuff/projects/index.md`: each path exists on disk. A path that doesn't exist is red.
   - `CLAUDE.md` and `AGENTS.md` are in sync: `node scripts/sincronizar-skills.mjs --verificar` with no differences (they differ only in the `@my-stuff/profile/manual.md` import line, which in `AGENTS.md` is a read instruction). Out of sync is red. Without Node: compare by hand except that line.

5. **Guard (security and approvals).** Check, without opening secrets:
   - there is a backup from this month (`.atajo/copia.json`). If not, offer it: `node scripts/copia.mjs`;
   - `.gitignore` includes the secrets (`.env`, `*.pem`, `*.key`, `id_rsa*`, `credentials*`, `secrets.json`...; the full list is at the top of `scripts/lib/secretos.mjs`) and the data folders (`my-stuff/`, `inbox/`, `deliverables/`), except whatever the person decided to version with a yes in `approvals.md`. Check with `git check-ignore -v <path>` and `git ls-files` (names only, never contents). A tracked secret or personal data is red. If the folder isn't a git repo, yellow: "no git" (the kit can't be updated with `git pull`).
   - `.atajo/fallas.log`, if it exists: what failed inside without stopping anyone. Anything from this month is yellow: say what failed, how many times and whether it still happens.
   - Search for key patterns in tracked files: `sk-`, `AKIA`, `ghp_`, `xoxb-`, `-----BEGIN`, `password=`, `token=`, `api_key`. Each real match is red (show path and line, never the value).
   - `.claude/settings.json` and `.claude/settings.local.json`: `permissions.allow` has only read commands (`git status`, `git log`, `date`...) and the kit's scripts, one by one (`node scripts/anotar.mjs *`). It is red if it authorizes `git push`, `vercel`, `netlify`, `az webapp` or `gh release`, and yellow if it opens the door to any code (`node *`, `node scripts/*`, `node --test`, `npm run *`, `Bash`). `permissions.ask` has `Edit(/scripts/**)`. `permissions.deny` covers reading and editing secrets (`Read(//**/.env)`, `*.pem`, `credentials*`...): the permissions take care of files, and the `PreToolUse` hook of commands. Active, or manual mode declared.
   - The "always ask for a yes" rows are in `CLAUDE.md` and the chosen level in `my-stuff/profile/manual.md`.
   - `my-stuff/journal/approvals.md` exists and each push, deploy or message to third parties that appears in the journal has its line here. One without a record is red.
   - Third-party data (ID numbers, phone numbers, emails that aren't the user's) only in `my-stuff/clients/`. Search for them in `my-stuff/knowledge/`, `my-stuff/journal/` and `my-stuff/interviews/`; each finding is red and is reported anonymized.
   - Kit originality: "not applicable" (it's a check for whoever maintains the kit, with its own corpus; see `.github/CONTRIBUTING.md`).

6. **Adversarial review with fresh context.** Write the draft of the report. Launch a subagent that saw nothing of this process (Medium level of `idiomas/en/guias/orchestration.md`; Sonnet is enough) and give it only: the draft, the list of paths of the key files and this instruction: "Your job is to find what is wrong or what this report overlooked. Don't confirm anything; look for failures. Cite path and line for each finding. If a green check lacks enough evidence, say so." Receive its list and classify each point: accepted (goes into the report with its evidence), rejected (with the reason in one line) or to verify (stays yellow). If you can't launch subagents (Codex, or the tool isn't there), reread the draft with the same instruction as if you were someone else, and mark the review as "degraded: no fresh context".

7. **Compare with the previous one.** Short table: what went from red or yellow to green, what got worse, which check is new, which disappeared. If there's no previous audit, say so and this one becomes the baseline.

8. **Save, propose and leave a trail.** Write `my-stuff/reviews/audit-YYYY-MM-DD.md` with the template below. Propose at most three improvements, ordered by risk (Guard first, then Memory, Direction, Reach), each in one line with the check that originates it, and add them to "Up next" in `my-stuff/journal/to-do.md` marked "from audit YYYY-MM-DD" (the user reorders them). If one is big, flag it as a candidate for `/leveling`. Log it with a single command: `node scripts/anotar.mjs 'Audit: N greens, N yellows, N reds' --cola '<improvement 1>'` (it updates the journal and `now.md` with the real time; repeat `--cola` for each improvement). Finish with three lines to the user: how many greens, yellows and reds; what changed against the previous one; which is the first improvement.

## Template for `my-stuff/reviews/audit-YYYY-MM-DD.md`

```markdown
---
tags: [audit, review]
updated: YYYY-MM-DD
---

# Audit of YYYY-MM-DD

Time: HH:MM · Node: yes / no · Scripts run: … · Previous audit: [[audit-YYYY-MM-DD]] or "none (baseline)"

## Summary
Greens: N · Yellows: N · Reds: N

## Checks
| Axis | Check | Light | Evidence (path:line or command → output) | Previous |
|---|---|---|---|---|
| Memory | now.md updated less than 7 days ago | green | my-stuff/journal/now.md:3 "Last update: YYYY-MM-DD" | yellow |

## Adversarial review
Reviewer: fresh-context subagent / degraded (no fresh context)
| Reviewer's finding | Classification | Reason or evidence |
|---|---|---|

## Comparison with the previous one
- Improved: …
- Got worse: …
- New: …

## Proposed improvements (maximum three, already in "Up next")
1. <improvement> · origin: <axis, check> · size: small / for /leveling
```

## What it saves and where

- `my-stuff/reviews/audit-YYYY-MM-DD.md`: table of checks, adversarial review, comparison and improvements.
- Up to three new lines in "Up next" of `my-stuff/journal/to-do.md`.
- One line in `my-stuff/journal/now.md` and another in the day's journal.

## What needs a yes from the user

- Nothing to audit: the skill only reads, runs local scripts and writes the report.
- A yes to apply any fix that comes out of the findings (that's done by `/leveling`, `/connect` or `/security-check`, depending on the case).
- A yes to delete or move any file the report points out (it's moved to `my-stuff/archive/`, not deleted).

## Rules

- Without evidence there is no green. "It looks fine" is not evidence.
- Never show the value of a secret, not even partially. Only path and line.
- Names of third parties and personal data are reported anonymized.
- The skill fixes nothing while it audits. Separating diagnosis from repair avoids covering up what was supposed to be seen.
- A check that doesn't apply (for example, `my-stuff/clients/` for a user with no clients) is marked "not applicable", not green or yellow.

> Atajo · © 2026 David Bajonero · MIT
