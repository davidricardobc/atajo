---
name: app
description: Builds an application or a big feature end to end with a team of agents (a web or installable app, backend, mobile app, or several together), for the person or for a client. Goes from the kickoff questions to the groundwork, the spec with a contract, parallel building without collisions, integration, a rehearsal with real data, an independent security review, platform limits, the visual review, a rehearsal on the real device, publishing with the yes and the first real-use session. Use when they say "build me an app", "build this end to end", "ship a new app", "let's make the app for…", "build the backend and the app", "I want an application that…", "new big version of my app" or "take it from idea to published". In Spanish, "constrúyeme una app de…", "hagamos la app de…", "llévalo de la idea a publicado".
---

# App: from idea to published with a team of agents

Reply in the user's language.

The orchestrator (your main session) splits the work, launches the agents, verifies the cheap things and decides. The subagents research, write the spec, build and review. The person decides the scope, tests on their device and gives the yes to publish.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

Before launching each phase, pass through `/orchestrate` (model, effort and caps). Support files, read when it's their turn:

- [briefs.md](briefs.md): the task template for each role and the common block of limits. Before launching each phase.
- [lessons.md](lessons.md): what goes wrong when building apps with agents and how to avoid it. When planning and before publishing.

## When to use it and when not

- **Yes:** a new app, or a big round on one that already exists (several modules, real data, something going to production).
- **No:** a one-off fix or a loose screen (directly, or `/implement` if there's an issue). A site that already works and should look better (`/design`). A task with independent parts that don't share code (`/team`).
- Run it through the priorities filter. If it's for a client, `/discovery` and `/proposal` come first.

## Principles

1. **The orchestrator doesn't build or read long code.** It reads short reports, verifies the cheap things and decides.
2. **What's written rules.** The spec and the contract live in the repo. Each agent reads files, not chat summaries.
3. **One owner per folder.** Two agents never touch the same file. If a change is needed, the owner makes it.
4. **One working folder and one port per agent.** No port is repeated between agents or with the person's own processes.
5. **Whoever builds doesn't review themselves.** Security and design are looked at by an agent that didn't see the builder's reasoning.
6. **Always say what the orchestrator verified and what the agent only reported.**
7. **Real data and a real device before publishing.** The emulator and made-up data don't show everything.
8. **Publishing belongs to the person.** It goes through `/publish`, with result, tests, impact and how to go back.

## Phases

Each phase leaves a deliverable in the project's repo and a line in the journal (`node scripts/diario.mjs "text"`).

### 0. Kickoff questions (with the person present)

Read what already exists (`proyectos/indice.md`, the project sheet, the repo) and ask only what's their decision. At most 4 questions, each with your recommendation:

- Real samples: do they hand them over already, or does the app capture them? Third-party formats are never made up (banks, providers, other people's systems).
- Real files to test with and where they stay: a folder outside git.
- Doubtful features in the scope: yes or no.
- Spend cap for the round.

Write down what you're taking for granted: base branch, that everything stays local until the yes, and how it's tested.

### 1. Groundwork (in parallel, medium level)

- Technical, product and format research: 2 or 3 agents, one document each with sources, separating what's verified from what's inferred.
- Code map if the app already exists: routes with line numbers, test commands and a baseline (how many tests pass today).
- Environment: missing tools, portable and inside a folder, with a smoke test.

While they run, create the branch, the working folder and the samples folder. Open the real files the person leaves yourself (that they open, how many rows, that they add up) and pass the real format to the spec agent.

### 2. Spec (one agent, the most capable model)

A document with: decisions and their why, data model, **exact API contract**, the texts of each screen, privacy and threats, build packages with file owners and a measurable "done", publishing plan and questions for the person.

The orchestrator reads the full spec. What the person can't answer in time is resolved according to their autonomy level: on balanced or autonomous you pick the safe option, log it in `decisiones/registro.md` and go on; on cautious, you wait.

### 3. Common contract (one agent, hard level, short)

Migrations, types, shared configuration and signatures of the functions several will use, plus a short guide to where each thing ended up. You verify types and tests before going on.

### 4. Parallel build (hard level, one folder per package)

- Backend, mobile app and importers go at once, each on its own branch and folder (`git worktree`).
- The interface goes **after** the backend, on top of the API that already works.
- What doesn't exist yet is simulated with a fake server that meets the contract, and then repeated against the real one.
- Each closing report brings tests with an exact number, deviations from the spec and what couldn't be verified.

### 5. Integration (the orchestrator merges, the owners fix)

- Merge the branches one by one and run the full battery after each merge.
- Each piece is tested against the others for real: the app against the real backend, the interface against the real API.
- Mismatches are fixed by the folder's owner, resumed with their context.

### 6. Rehearsal with real data (the backend owner)

On a **disposable copy** of the real data, offline and without touching the original. Report only sums and counts. It must answer the business question: does this fix the problem that motivated the round? It's repeated after each batch of fixes and the number must not change.

### 7. Security review (a separate agent, read-only, the highest effort)

- Independent and with no hypothesis to confirm. It reproduces each finding with a test.
- The code's owner fixes, each fix with its regression test.
- The same reviewer confirms the fixes and tries to break them. Repeat while high or medium findings keep coming up in new code.
- Every big later change goes through the reviewer again.
- If the app touches people's data, login or payments, also `/security-check` before publishing.

### 8. Platform limits (the backend owner)

Before publishing, measure against the real hosting plan: CPU time per request, queries per request, batch size. Limits are confirmed in the official documentation, not from memory. If it doesn't fit, redesign or bring the person the cost of the paid plan.

### 9. Visual review (a separate agent, read-only)

It looks at all the screenshots against the reference the person likes and delivers a short list: musts and improvements, each with the exact change. The interface owners apply it. If there are two apps, check that they look like the same family. For a bigger polish, `/design` afterwards.

### 10. Local demo and rehearsal on the real device

- A double-click script that opens the app with the real data on a separate database, on its own port.
- A rehearsal variant of the mobile app, with another identifier, that talks to the local server over a cable and lives alongside the final one.
- The person tests what can only be tested on their device. Whatever fails is diagnosed with a version that logs **through which door** each thing was discarded, never the content.

### 11. Publishing (through `/publish`)

Show the result, the tests table, what changes in production, how to go back and what wasn't covered. With the yes, for that action:

1. Backup and counts before.
2. Migrations that only add, and verify.
3. Deploy and verify by reading: served version, new routes, secrets present by name, equal counts.
4. Install the final app and have the person do a real test.

If the environment blocks the deploy, leave the exact commands for the person to run and verify afterwards with reads.

### 12. First real-use session (the person uses, the orchestrator takes notes)

Right after publishing. The round isn't closed without this.

- The person uses the app on their device for about 30 minutes and dictates what they find, unfiltered.
- Diagnose each point before sending it to be fixed: state in production (status columns and reasons, not content) and code.
- Fixes go in batches. Each batch is a small deploy, with the full battery before and its yes.
- Before the session, go over the "I got it wrong" list in [briefs.md](briefs.md).
- The new code from this phase also goes to the security reviewer if it touches money, permissions or personal data.

### 13. Close

- Delivery document in the repo: what was left, tests table, how to see it, how to publish, how to go back, known limits and pending items.
- The sheet in `proyectos/<name>/`, the decisions in `decisiones/registro.md` and a line in the journal.
- Spend per agent and per model, carefully added up (section 6 of `/orchestrate`).
- New lessons to `conocimiento/` with `/learn`. `lessons.md` belongs to the kit: if you want your own version, copy the skill as `mi-app`.

## Handoff between sessions

A long round fills up the conversation and resuming it gets expensive. The state lives in a file, not in the chat. General handoff rules are in `/handoff`; what's specific to an app:

- One `ESTADO.md` per round in the project's repo (for example `docs/<round>/ESTADO.md`), at most 40 lines: what's published (version, commit, date, how to go back), where each thing is (branches, folders, documents), last battery (numbers and commit), pending items separating the person's own, what's left to test on the real device and the project's traps (publishing, ports, real data).
- It's updated at each milestone and always before a pause, a quota cutoff or the person leaving. If agents are still running, it says which ones, in which folder and what's expected from each.
- `bitacora/ahora.md` and the project sheet point to that file, without repeating it.
- When the conversation has already gone through several phases, recommend a new one and give the person the exact phrase to resume. The new session reads `ESTADO.md`, not the old conversation.

## Model per piece

Levels from `idiomas/en/guias/orchestration.md`; caps and effort, from `/orchestrate`.

| Piece | Level | Effort |
|---|---|---|
| Research, code map, environment | medium | medium |
| Spec and architecture | hard, the most capable model | default |
| Contract, backend, mobile app, importers, interface | hard | high |
| Security review | hard | the highest available |
| Visual review | hard, the most capable model | default |
| Cheap verification, merges, delivery document | the orchestrator | |

Reference from a real round (mobile app, backend, installable web app, importer and three security passes): about 0.8M tokens of the medium-level model, 0.7M of the most capable and close to 4M of the hard-level one, plus the main thread. More than half of the hard model went into reviewing, fixing and integrating. For a smaller round, cut scope, not reviews.

## What the person sees at each step

- First what needs their action. Then the status.
- What you verified and what the agent reported.
- Screenshots of the screens as soon as they exist.
- The accumulated spend per model.
- Your own mistakes, said up front.

## What needs a yes

- The scope and the spend cap of the round (phase 0).
- Each publication, each batch of fixes deployed and each migration in production, through `/publish`.
- Paying for a hosting plan or any service.
- Messages to clients or to the app's users with the person's name: draft first.

> Atajo · © 2026 David Bajonero · MIT
