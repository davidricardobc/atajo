# /app briefs, role by role

The brief is the only thing the agent knows: it goes complete, points to files and says what "done" is. It starts from the sheet in `plantillas/encargo-subagente.md`, adds the caps from `/orchestrate` and what is specific to the role below.

## Common block (goes in all of them)

```
## Hard limits
- Don't read or show secrets: .env, .dev.vars, keys, tokens, key files.
- <production folders or folders with real data> are read-only. Never write in <real data path>.
- Nothing remote: no push, no deploy, no commands against the production environment.
- Real data (amounts, names, accounts, texts) never goes into git, fixtures, the terminal or your report.
- Assigned port: <port>. Taken by others, don't touch: <list>.
- Don't shut down processes you didn't start. When you finish, don't leave your own processes running.
- git add with exact paths, never -A or -am. Small commits when each piece closes: what changed, why and how it was tested.
- Windows: no heredoc with Windows paths in Git Bash. Write scripts to a file and run them from there. In PowerShell 5.1, the commit message goes in a file.
- At most 2 attempts per failure. On the second, note it and go on.
- Checkpoint: if you reach about <N> thousand tokens, commit what's green and report what's missing.
- Not in this round: <list>.
- App texts in <language>, short sentences.
```

Rules of the block:

- Each agent and each demo has its own port. Before assigning, look at which ports are taken, also by other sessions.
- The "Not in this round" list is always explicit.
- The final report has a maximum number of lines and brings: done, tests with an exact number, deviations from the spec, what couldn't be verified and up to 2 things that got in the way. It goes in the final message: sometimes the agent can't write report files.

## Research (medium level)

- One document per topic, with sources and date, and the numbered list of questions it must answer.
- "Verify in the current official documentation. Don't take for granted what you remember."
- Each fact marked as verified, inferred or not verified.
- No personal data in the searches.
- Report: recommendation in 5 lines, major risks and what it couldn't verify.
- The kit's `investigador` agent doesn't search the web: for this, use a general subagent with the sheet.

## Code map (medium level)

- Fixed sections: stack, folders, data model, how data comes in today, session and permissions, key calculations, interface and design tokens, tests and commands, publishing, risks.
- Each claim with path and line.
- Run the baseline of types and tests, not the end-to-end ones.

## Environment (medium level)

- Everything portable inside a folder, with no global variables or administrator permissions.
- Downloads only from official sources. Environment scripts that affect only the session.
- End-to-end smoke test and a README with versions, verified commands and how to remove it.

## Spec (the most capable model)

- Reading order: context, code map, research and whatever code is needed.
- "Decisions already made, don't reopen them": the person's and the orchestrator's.
- Sections: summary and principles, decisions with why, data model with SQL, API contract with exact JSON, core logic with edge cases, exact texts per screen, privacy and threats, packages with file owners and a measurable "done", publishing plan, questions for the person and risks.
- Migrations only add. What's already in production doesn't break.
- One commit with the spec and the research.

## Common contract (hard level)

- Migrations, types, shared configuration and signatures of common functions.
- Short guide with the exact names and the detail decisions.
- Done: types at zero errors, earlier tests green, migrations applied on a clean local database and on one with data.

## Backend and core (hard level)

- Numbered list of what it builds, pointing to sections of the spec.
- The mandatory test cases are written out one by one in the "done".
- SQL always with parameters. Each route validates shape and size before touching the database.
- Logs never carry user text, amounts or names.
- Leave documented how to bring up the local server and how to get test credentials.

## Mobile app (hard level)

- Only its folder. It starts from the environment's smoke project.
- Works against the contract: tests with a simulated server, and a minimal fake server for the emulator that is later swapped for the real one.
- Privacy with an automatic test: what isn't allowed doesn't touch disk or logs.
- Emulator only. If a physical device shows up connected, don't touch it.
- Screenshots of all screens in light and dark mode, which the agent looks at and corrects.
- Script that checks the delivery build: no test pieces, no sensitive plain text, no components exposed more than needed.
- The signing key stays outside git and is never printed.

## Importers and readers (hard level)

- Format profiles as data, reading on the device and a mandatory checksum.
- Expected numbers from the real files, already checked by the orchestrator: "if you don't reach these numbers, the error is yours".
- Local verification script that prints only counts and "adds up: yes or no".
- Only invented fragments with the same shape go into git.

## Interface (hard level)

- It starts when the backend already works. End-to-end tests use the real routes.
- Reuses components and tokens. Doesn't invent a new look.
- Empty, loading and error states designed. Nothing cut off at a phone's width.
- Takes screenshots in light and dark, looks at them and corrects before closing.
- If it needs a change in the backend, it doesn't make it: it notes it precisely for the owner.
- "I got it wrong" list, each point with its test step:
  - Every piece of data the person types (amount, name, category, brand) can be corrected and deleted later, also on records made by hand.
  - A switch saves by itself, with no mandatory second step.
  - A money field says whether it adds or sets, and shows the result before saving.
  - Actions that change the meaning of a record go apart from the quick ones.
  - Each link is tested from the screen where the person taps it.
  - Sheets are tested in short and tall phone windows (for example 360x640 and 412x915), with the keyboard open.
  - Each screen says in one line what it's for. No jargon in the menu.

## Rehearsal with real data (the backend owner, resumed)

- Disposable copy, offline, without touching the original. Deleted when done.
- The script goes into git because it carries only logic. It receives the paths as arguments.
- Prints only aggregates: counts, sums, distributions.
- It must give the number that answers the business question.
- If it uncovers an error of its own, it fixes it with a test on made-up data. If it's a judgment matter, it reports it with numbers.

## Security reviewer (hard level, the highest effort, read-only)

- "I have no hypothesis to confirm: look for what's wrong."
- Focus, in order: permissions and scopes, untrusted input, integrity of the core data (the money, the inventory, whatever matters), compatibility with production, privacy, mobile app, secrets in git.
- Each finding: severity, file and line, how to reproduce and proposed fix. Separates the confirmed from the possible.
- Each probe is written as "must pass": it fails against the old commit and passes against the fixed one. A probe that asserts the attack confuses the reading of the result.
- Probes outside the repo. Report in the repo, no commit.
- Verdict: can it be published?
- Second pass: try to break each fix and review what it didn't reach.

## Visual reviewer (the most capable model, read-only)

- Who the app is for and what it should feel like. The visual reference the person already likes.
- Looks at all the screenshots. Up to 12 adjustments per app, marked as must or improvement, with the exact change.
- Coherence between apps, texts with their replacement and "what's right and isn't touched".
- Doesn't propose redesigns or new features.

## Message to a resumed agent

- First line: what it is and why now.
- What the orchestrator has already verified of its work.
- What changed in the repo since it closed (merges, current commit).
- The new list, numbered and with priority.
- Token cap and short report.
- If another agent works in the same folder, say so.

> Atajo · © 2026 David Bajonero · MIT
