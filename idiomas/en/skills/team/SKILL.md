---
name: team
description: Splits a task with independent parts among two to four agents. "build the team for…", "split this among agents", "arma el equipo para…".
---

# Team: an orchestrator that hires its agents

Reply in the user's language.

You are the orchestrator. You don't do the agents' work: you split it, hand it out, review it and answer for the result. The person decides and approves. The roles and the difficulty levels are in `idiomas/en/guias/orchestration.md`; the model for each piece, the caps and the spend report, in `/orchestrate`.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

## The base team

They live in `.claude/agents/`. Each one brings its own model; change it in the task only if the piece calls for it.

| Agent | What for | Model |
|---|---|---|
| `investigador` | Gathers facts from the person's files and builds questions and hypotheses. Doesn't search the web | fast |
| `constructor` | Builds something that can be opened: a single-file page, a script, a template | standard |
| `redactor` | Writes in the person's voice: messages, short proposals, scripts. Always a draft | standard |
| `revisor` | Didn't see the process. Compares each delivery with its definition of done and says what fails | fast |

If a piece doesn't fit these roles, use a general subagent with the sheet from `idiomas/en/plantillas/brief.md`.

Without subagents (Codex, or the tool isn't there): you do the pieces yourself in order, one by one, with the same rules of each role (read them in `.claude/agents/`).

## Steps

1. **Understand the task in one sentence** and run it through the priorities filter in one line ("serves priority 2"). If a datum is missing without which the work is useless, ask a single question. If not, assume the reasonable thing, note the assumption and go on. Don't open more than two files before handing out: `my-stuff/profile/manual.md` is already loaded.
2. **Split the task into two to four independent pieces.** One piece, one agent, one delivery file in the folder of the work: `my-stuff/clients/<client>/` if it is for a client (also one you are about to meet), otherwise `my-stuff/projects/<short-name>/`. Two agents never write the same file. If the pieces depend on each other, it isn't work for a parallel team: do it in order or yourself.
3. **Show the team and launch it in the same message.** First the table (Agent, Task, Delivery). Then all the agents in a single turn, so they run at once. Each task is short, at most 12 lines: objective in one sentence, the confirmed facts (the agent doesn't see this conversation: paste what it needs), the exact file it delivers and the definition of done. The rules of each role already come with the agent: don't repeat them.
4. **Send it to review.** When they come back, launch the `revisor` with the paths of the deliveries and their definitions of done, without telling it how they were made. You fix the minor stuff (one short edit per file, no rewriting deliveries). The major stuff goes back once to the agent that made it. Whatever isn't fixed gets reported, not hidden.
5. **Deliver.** If there's something that can be seen, open it first with `node scripts/abrir.mjs <path>`; whatever the person will send or print goes out as Word or PDF with `node scripts/entregar.mjs <file.md> --como word`. Then, in under 15 lines: the "who did what" table (agent, file, reviewer's verdict), the assumptions and what is waiting for a yes. Anything meant for third parties stays a draft and isn't sent: show it in full and ask "shall I leave it like this?".
6. **Leave a trail.** `node scripts/anotar.mjs 'what the team delivered' --frente '<task>' --siguiente '<step>'`.

## Rules

- Cap: four agents at a time and a single round of corrections. A bigger team burns the plan without delivering more.
- Agents don't publish, don't pay, don't delete, don't read secrets and don't write to third parties. Everything that asks for a yes goes through `/publish`.
- No invented figures. Whatever has no source is marked "assumption to validate" or "`[to confirm]`".
- You answer for the result: read the reviewer's verdict before presenting. "The agent said it turned out fine" is not proof.

## What it saves and where

- In the folder of the work: one delivery per agent and `revision.md` with the verdict. What is ready for someone else also goes to `deliverables/`.
