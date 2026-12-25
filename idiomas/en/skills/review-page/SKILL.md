---
name: review-page
description: Builds a local page to approve many pieces with one key. "let me review this", "show me everything to approve", "quiero revisar".
---

# Review: approving a lot in little time

Reply in the user's language.

Reviewing is not pasting twenty files into the chat. It's opening a page for the person where they see one piece at a time and mark it with a key. Each mark is saved in the batch's folder, and you apply it when they finish.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

Tool: `node scripts/revisor.mjs` (Node only, nothing to install). The batch format is in `plantillas/revisor/CONTRATO.md` and there's a ready-made example in `plantillas/revisor/ejemplo/`. To see how it feels: `node scripts/revisor.mjs ejemplo`. The page opens in the kit's active language (`--idioma es|en` forces one).

## When yes and when no

- The person asks to review, rate or approve something.
- A round of agents left more than about 10 pieces: offer it when closing the round's summary, without waiting for them to ask.
- With 1 to 5 pieces there's no batch: show them in the chat or open them with `node scripts/abrir.mjs <path>`.
- Code, a PR or a diff: that's `/review-pr`. The whole system: `/audit`.

## Steps

1. **Inventory.** List what was produced: folders, the agents' deliveries, their review verdicts. If a piece was left half done or wasn't saved, say so and build the batch with what does exist.
2. **One piece per decision.** Everything that gets approved separately is a piece: a message, an ad, a post, an image, a row of a long table. A file with several pieces inside is split by headings.
3. **Order by urgency.** Numbered groups:
   1. **Questions for you.** Every decision that holds up the rest, with clear options and the minimum context. The agents' `[to confirm]` items come out of here.
   2. **What was already corrected.** What changed after a review, with `antes` and `despues`, so they only confirm it.
   3. **The rest, by date of use.** This week's first; next month's at the end.
   The page still moves the pieces with a question to the top.
4. **Short context and alerts.** In `contexto`, only what's needed to decide: where a figure comes from, which rule it touches, whether a date has already passed. In `alertas`, the risk phrases so they come out highlighted: prices, deadlines and delivery promises, experiences the person hasn't confirmed as theirs, other people's brands, figures without a source.
5. **Build.** The batch lives in `my-stuff/reviews/batches/<name>/` (outside git). Three ways, combinable:
   - `node scripts/revisor.mjs partir <file.md> --lote <name> --grupo "3 · Messages"`: one piece per `##` (with `--nivel 3`, also per `###`).
   - `node scripts/revisor.mjs agregar <file-or-folder> --lote <name> --grupo "4 · Images"`: one piece per file; copies images, audio, video, PDFs and pages into the batch.
   - Write or complete `lote.json` by hand with the contract (questions, alerts, before and after are put in that way).
   At the end, `node scripts/revisor.mjs validar <name>`: zero warnings before opening.
6. **Open and check.** `node scripts/revisor.mjs abrir <name>` brings up the page at `http://127.0.0.1:8770/` and opens the browser. Leave it running in the background; if the person isn't there, add `--sin-abrir` and pass them the link. If you can, check that it loads with a windowless screenshot (for example `msedge --headless=new --screenshot=<path> <url>`) saved outside the repository.
7. **Deliver.** In a few lines: the link, how many pieces there are per group, where to start (the questions) and the keys: `1` approve, `2` adjust, `3` redo, arrows to move, `n` note, `g` general note. Everything saves by itself. While they review, don't change anything in the batch.
8. **Apply.** When they say they're done (or paste the summary the page copies), read the batch's `revision.md`:
   - **Redo:** it's redone following the note. **Adjust:** only what the note says is changed. **Approved:** it isn't touched.
   - **Answers to questions:** they are decisions. They go to `my-stuff/decisions/log.md` and to wherever they're used (the piece, "Up next" in `my-stuff/journal/to-do.md`).
   - **General note:** it applies to the whole batch. If it's something that should always hold, propose turning it into a rule with `/rule`.
   - **Notes that repeat:** `node scripts/memoria.mjs senales` gathers them with the ones from earlier batches. If the same correction shows up twice, propose turning it into a rule, so they don't have to write it again.
   - If the changes were big, build a second round with only what changed (`<name>-v2`), with `antes` and `despues`.
9. **Save what was learned.** What's approved and is business knowledge (prices, policies, templates, standard replies) goes to `my-stuff/knowledge/`. What isn't approved never does. One line in the journal: `node scripts/diario.mjs "Review of <batch>: N approved, N to adjust, N to redo"`.

## Rules

- The page is local: it listens only on 127.0.0.1 and sends nothing to the internet. Taking something out of what was approved (publishing, sending, uploading) goes through `/publish`.
- What's shown lives inside the batch's folder. The reviewer doesn't open anything outside it; that's why `agregar` copies the files.
- No secrets in a batch. Real client data only if the batch is for that client and doesn't leave the computer.
- When commissioning work from agents, ask them to save **everything** they produce (also what turned out well), in files that can be split by piece. If an agent saves only what fails, in the end there's nothing to review: a first big batch came out incomplete for exactly that reason.
- A batch doesn't replace the agents' quality review: first the `revisor` of `/team`, then the person.

## What it saves and where

- `my-stuff/reviews/batches/<name>/lote.json`: what's reviewed (you build it).
- `my-stuff/reviews/batches/<name>/revision.json` and `revision.md`: the person's marks (the page writes them at each mark).
- The decisions in `my-stuff/decisions/log.md` and a line in `my-stuff/journal/daily/YYYY-MM-DD.md`.

## What needs a yes

- Building and opening a batch, no: it's local and changes nothing outside.
- Publishing or sending what was approved: always, through `/publish`.
- Turning the general note into a rule: with `/rule`, which shows the text and waits for their yes.

> Atajo · © 2026 David Bajonero · MIT
