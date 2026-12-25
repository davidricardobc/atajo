---
name: learn
description: Researches a topic in reliable sources and saves the lesson with date and source. "learn about…", "research how…", "what's new in…", "build me a study path", "aprende sobre…".
---

# Learn

Reply in the user's language.

The system improves through sources and through its own mistakes. This skill turns what gets researched or lived into actionable learnings with a source, saved in `my-stuff/knowledge/lessons.md`, and into an improvement proposal the user approves or discards. It also builds short study paths for the user.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

Read first: `my-stuff/profile/priorities.md` (for the filter) and `my-stuff/knowledge/index.md` (so you don't research what is already logged).

## When to use it

- The user asks to learn or research something.
- Something happened that must not repeat: an error, a blocker, a waste. Log it as a lesson even without an external source (the source is own experience, with a date).
- Dated data (prices, rates, versions) has to be verified before it goes into a proposal or a guide.
- The user wants a study path.
- Once a week, together with `/leveling`, to review whether any lesson should become a rule, a template or a skill.

## Sources, in order of trust

- First, official documentation of the product or the rule (manufacturers' sites, legal texts on official portals).
- Second, engineering blogs and technical publications from the companies that make the tool.
- Third, courses and training paths with institutional backing.
- Fourth, recognized practitioners with a verifiable public record.
- Fifth, the kit's own experience: `my-stuff/decisions/log.md`, `my-stuff/reviews/`, `my-stuff/journal/daily/`.

Rule: every learning carries a source and a date. Whatever couldn't be verified is marked "unverified". Figures that change (prices, rates, statistics) carry the date they were checked and are treated as a snapshot, not as truth.

## Steps

1. Define the question in one line and which of the three priorities in `my-stuff/profile/priorities.md` it serves (or the operation of the system). If none, log it in "For later" of `my-stuff/journal/to-do.md` and stop here, unless the user says "do it anyway".
2. Look first in `my-stuff/knowledge/index.md` for an existing note on the topic. If there is one, open it and start from there; don't repeat the research.
3. Research the sources in order of trust, with web search and page reading. At most five sources per question. If one source contradicts another, log both, and which one weighs more and why. If the user has Codex set up, the long reading can be delegated with `/codex` at low or medium level.
4. Extract three to five actionable learnings. No long summaries: each one says what was learned and how it applies here.
5. Log them in `my-stuff/knowledge/lessons.md` in this format: `- **YYYY-MM-DD · topic:** learning. How to apply it: … Source: [name](url), checked YYYY-MM-DD.` Add at least one `[[note]]` link to the related `my-stuff/knowledge/` note or guide (`[[pricing]]`, `[[discovery]]`, `[[law-1581]]`, or another). If the topic deserves its own note, create it in `my-stuff/knowledge/<topic>.md` with `etiquetas` and `actualizado` frontmatter, and link it from `lessons.md`.
6. Propose a single concrete improvement to the system: a rule in "My rules" of `my-stuff/profile/manual.md`, a skill or template of your own (a new file with the `mi-` prefix, as in step 5 of `/leveling`), or a dated data correction in a `my-stuff/knowledge/` note. The kit's files (skills, guides, templates) are not edited, because an update would overwrite them. Say what would change, what it would cost and how it would be tested. Don't apply it without a yes, unless it's fixing an error of your own already agreed with the user.
7. If the user approves: apply the improvement, run `node scripts/sincronizar-skills.mjs` if you touched a skill, and log the decision in `my-stuff/decisions/log.md` with the reason. If the correction came from a repeated error, mark it as "lesson turned into a rule" so `/leveling` counts it.
8. Close by logging it: `node scripts/anotar.mjs 'what was learned'`, with `--frente` and `--siguiente` if something stays open.

## Study path (when the user asks for it)

- Three to five modules, each with a link to the official source, an estimated duration and what the user will be able to do at the end.
- One exercise applied to a real case of the user's (a client in `my-stuff/clients/`, their own business in `my-stuff/profile/business.md`, or this kit).
- An optional certification if it helps their goal for the quarter; if it doesn't help, leave it out.
- Saved in `my-stuff/knowledge/path-<topic>.md`, linked from `lessons.md`, with a date and a return point ("module 2 finished on…") that the user updates.

## What it saves and where

- `my-stuff/knowledge/lessons.md`: always, with date, source and links.
- `my-stuff/knowledge/<topic>.md`: when the topic deserves its own note.
- `my-stuff/knowledge/path-<topic>.md`: study paths.
- `my-stuff/decisions/log.md`: the approved improvement.

## What needs a yes from the user

- Applying the proposed improvement.
- Researching something that serves no priority.
- Paying for a course, a certification or a source.

## Rules

- No invented sources and no unsupported figures.
- Research only what solves something current; look after tokens.
- If the learning corrects something already written in a `my-stuff/knowledge/` note, update that note with the new date instead of leaving two live versions. If it corrects a kit guide (`idiomas/en/guias/`), don't edit it: log the correction with a date in `my-stuff/knowledge/lessons.md` and link the guide.

> Atajo · © 2026 David Bajonero · MIT
