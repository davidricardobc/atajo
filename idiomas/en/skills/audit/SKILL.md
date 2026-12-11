---
name: audit
description: System audit with a traffic light on four axes (Memoria, Rumbo, Alcance, Guardia; Memory, Direction, Reach, Guard), each finding backed by path and line evidence, adversarial review by a fresh-context subagent and comparison with the previous audit. Use when asked to "audit the system", "audit", "what's broken", "check my system", on day 7 after /kickoff, once a month, or before giving away or publishing the kit. In Spanish, "audita el sistema", "auditoría", "qué está roto".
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
- The previous audit: the most recent `revisiones/auditoria-*.md` file, if there is one.

## Steps

1. **Prepare.** Note the date and time. Find the previous audit and read only its table of checks. Detect Node (`node --version`). If Node is there, run `node scripts/indice.mjs` (regenerates the index and lists broken links) and `node scripts/sincronizar-skills.mjs --verificar` (Claude and Codex in sync). Save the summarized output as evidence. Without Node: read `conocimiento/indice.md` as it is and note that it's manual. The originality check (`scripts/originalidad.mjs`) is a job for whoever maintains the kit and needs a corpus the person doesn't have: here it's marked "not applicable" (see `CONTRIBUIR.md`).

2. **Memoria (continuity).** Check:
   - `bitacora/ahora.md` exists, has the four blocks (Frentes abiertos, Espera decisión, Última actualización, Si se corta aquí) and its "Última actualización" is less than 7 days old. More than 60 lines is yellow.
   - `bitacora/diario/` has at least one entry in the last 7 days.
   - Hooks: `.claude/settings.json` has `SessionStart`, `Stop` and `PreToolUse` (with `Bash|PowerShell` in the matcher) pointing to `scripts/`. If there's no Node, green only if `CLAUDE.md` declares manual mode (the three lines "read ahora.md… on closing update… ask for a yes").
   - Complete data: every file in `plantillas/datos/` exists at its path at the root, and `perfil/manual.md` exists and no longer has the mark `<!-- plantilla: sin llenar -->` (if it does, yellow: "/kickoff missing").
   - Real times: the journal times of the last 7 days are plausible against the file's date (a perfect sequence of round hours or jumps of exact hours is a sign of invented time; yellow).
   - `conocimiento/indice.md`: the section "Enlaces rotos" is empty. Each broken link is a line of evidence. If the index doesn't exist, yellow: "no index".
   - `perfil/`: figures, prices and statuses carry a date. Look for numbers without a date nearby (yellow).

3. **Rumbo (priorities).** Check:
   - `perfil/prioridades.md` has exactly three priorities, each with a deadline, a measurable success signal and "what counts as progress". None overdue without a note.
   - `bitacora/pendientes.md` has the three sections (Cola, Del usuario, Parqueadero). The Cola is ordered and no task goes more than 30 days untouched (use the date on the line or in the journal).
   - The Parqueadero is used: it has dated entries and a review date. Empty, with loose ideas in the journal, is yellow.
   - `decisiones/registro.md` has entries from the last 30 days and each one says why. Decisions mentioned in the journal without an entry here are red.

4. **Alcance (what the system can touch).** Check:
   - Each row of `conexiones.md` says what it can read, what it can write and when it was tested. Without a test date it's yellow.
   - Each `.claude/skills/<name>/SKILL.md` has frontmatter with `name` equal to the folder and a `description` in Spanish. Skill usage, in a single row: search for `/<name>` in `bitacora/diario/` and list the ones that don't appear. It's informational: "not applicable" in the first two weeks after `/kickoff`; after that, yellow only if `/pickup` or `/leveling` don't appear.
   - `.agents/skills/` mirrors `.claude/skills/` (same list of folders, same content). Compare with `git diff --no-index` or by reading both.
   - `proyectos/indice.md`: each path exists on disk. A path that doesn't exist is red.
   - `CLAUDE.md` and `AGENTS.md` are in sync: `node scripts/sincronizar-skills.mjs --verificar` with no differences (they differ only in the `@perfil/manual.md` import line, which in `AGENTS.md` is a read instruction). Out of sync is red. Without Node: compare by hand except that line.

5. **Guardia (security and approvals).** Check, without opening secrets:
   - `.gitignore` includes the secrets (`.env`, `.envrc`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*`, `credentials*`, `secrets.json`) and the data folders (`perfil/`, `bitacora/`, `decisiones/`, `entrevistas/`, `revisiones/`, `conocimiento/`, `proyectos/`, `clientes/`, `conexiones.md`, `kit.local.json`), except whatever the person decided to version with a yes in `aprobaciones.md`. Check with `git check-ignore -v <path>` and `git ls-files` (names only, never contents). A tracked secret or personal data is red. If the folder isn't a git repo, yellow: "no git" (the kit can't be updated with `git pull`).
   - Search for key patterns in tracked files: `sk-`, `AKIA`, `ghp_`, `xoxb-`, `-----BEGIN`, `password=`, `token=`, `api_key`. Each real match is red (show path and line, never the value).
   - `.claude/settings.json`: `permissions.allow` has only read commands (`git status`, `git log`, `node scripts/*`, `date`...) and doesn't authorize `git push`, `vercel`, `netlify`, `az webapp` or `gh release`. `PreToolUse` hook active or manual mode declared.
   - The "always ask for a yes" rows are in `CLAUDE.md` and the table of the chosen level in `perfil/manual.md`.
   - `bitacora/aprobaciones.md` exists and each push, deploy or message to third parties that appears in the journal has its line here. One without a record is red.
   - Third-party data (ID numbers, phone numbers, emails that aren't the user's) only in `clientes/`. Search for them in `conocimiento/`, `bitacora/` and `entrevistas/`; each finding is red and is reported anonymized.
   - Kit originality: "not applicable" (it's a check for whoever maintains the kit, with its own corpus; see `CONTRIBUIR.md`).

6. **Adversarial review with fresh context.** Write the draft of the report. Launch a subagent that saw nothing of this process (Medium level of `idiomas/en/guias/orchestration.md`; Sonnet is enough) and give it only: the draft, the list of paths of the key files and this instruction: "Your job is to find what is wrong or what this report overlooked. Don't confirm anything; look for failures. Cite path and line for each finding. If a green check lacks enough evidence, say so." Receive its list and classify each point: accepted (goes into the report with its evidence), rejected (with the reason in one line) or to verify (stays yellow). If you can't launch subagents (Codex, or the tool isn't there), reread the draft with the same instruction as if you were someone else, and mark the review as "degraded: no fresh context".

7. **Compare with the previous one.** Short table: what went from red or yellow to green, what got worse, which check is new, which disappeared. If there's no previous audit, say so and this one becomes the baseline.

8. **Save, propose and leave a trail.** Write `revisiones/auditoria-YYYY-MM-DD.md` with the template below. Propose at most three improvements, ordered by risk (Guardia first, then Memoria, Rumbo, Alcance), each in one line with the check that originates it, and add them to the Cola of `bitacora/pendientes.md` marked "de auditoría YYYY-MM-DD" (the user reorders them). If one is big, flag it as a candidate for `/leveling`. Update `bitacora/ahora.md` and add a line to the journal (`node scripts/diario.mjs "text"`, which sets the real time). Finish with three lines to the user: how many greens, yellows and reds; what changed against the previous one; which is the first improvement.

## Template for `revisiones/auditoria-YYYY-MM-DD.md`

```markdown
---
etiquetas: [auditoria, revision]
actualizado: YYYY-MM-DD
---

# Audit of YYYY-MM-DD

Time: HH:MM · Node: yes / no · Scripts run: … · Previous audit: [[auditoria-YYYY-MM-DD]] or "none (baseline)"

## Summary
Greens: N · Yellows: N · Reds: N

## Checks
| Axis | Check | Light | Evidence (path:line or command → output) | Previous |
|---|---|---|---|---|
| Memoria | ahora.md updated less than 7 days ago | green | bitacora/ahora.md:3 "Última actualización: YYYY-MM-DD" | yellow |

## Adversarial review
Reviewer: fresh-context subagent / degraded (no fresh context)
| Reviewer's finding | Classification | Reason or evidence |
|---|---|---|

## Comparison with the previous one
- Improved: …
- Got worse: …
- New: …

## Proposed improvements (maximum three, already in the Cola)
1. <improvement> · origin: <axis, check> · size: small / for /leveling

Made with Atajo · github.com/davidricardobc/atajo
```

The last line is omitted if `kit.local.json` has `"firma_en_salidas": false`.

## What it saves and where

- `revisiones/auditoria-YYYY-MM-DD.md`: table of checks, adversarial review, comparison and improvements.
- Up to three new lines in the Cola of `bitacora/pendientes.md`.
- One line in `bitacora/ahora.md` and another in the day's journal.

## What needs a yes from the user

- Nothing to audit: the skill only reads, runs local scripts and writes the report.
- A yes to apply any fix that comes out of the findings (that's done by `/leveling`, `/connect` or `/security-check`, depending on the case).
- A yes to delete or move any file the report points out (it's moved to `archivo/`, not deleted).

## Rules

- Without evidence there is no green. "It looks fine" is not evidence.
- Never show the value of a secret, not even partially. Only path and line.
- Names of third parties and personal data are reported anonymized.
- The skill fixes nothing while it audits. Separating diagnosis from repair avoids covering up what was supposed to be seen.
- A check that doesn't apply (for example, `clientes/` for a user with no clients) is marked "not applicable", not green or yellow.

> Atajo · © 2026 David Bajonero · MIT
