---
name: proposal
description: Builds a one-page quote or a three-option proposal with prices. "build the proposal for…", "quote this for…", "cotízale a…". Not for looking up a price, or for turning something that already exists into Word or PDF.
effort: high
---

# Quote or proposal

Reply in the user's language.

**Which one?** If it's something the person already sells and has a price for (a cake, a photo session, a repair), make a **one-page quote**: `idiomas/en/plantillas/quote.md`, with the prices in `my-stuff/profile/business.md` and no diagnosis. If a price is missing, ask; don't make it up. Save it in `my-stuff/clients/<client>/quote.md`, export it with `node scripts/entregar.mjs <file> --como pdf`, offer to get it ready to send (`node scripts/preparar.mjs whatsapp --a '<number>' --texto '<short message>' --con deliverables/<file>.pdf`) and stop there. If it's a custom project, go on with the **three-option proposal**:

Takes the diagnosis in `my-stuff/clients/<client>/discovery.md` and produces a draft proposal with three options of different scope, installation fee plus monthly fee, milestones accepted with objective tests and a recommendation with reasons for the client. It is the "Decidir" (Decide) part of the framework: the job is to help the client decide how much problem to solve, not to push them to a yes.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

Read first: `idiomas/en/guias/pricing.md` (seven-step method and dated ranges), `my-stuff/profile/voice.md` (how the user writes) and `idiomas/en/plantillas/proposal.md` (structure). Never use another pricing guide.

## Steps

1. Load the diagnosis. If `my-stuff/clients/<client>/discovery.md` doesn't exist, don't quote: propose running `/discovery` first. If it exists but the verdict is "this isn't for us", stop and offer to draft the "not for you yet" message. If it has pending data that changes the value (volume, time, cost of errors), go on, but mark everything derived as "pending validation".
2. Measure the value (steps 1 and 2 of the guide). For each source of value (time, losses, errors) calculate the monthly value, apply the confidence factor (confirmed 1.0; estimated 0.6; assumed 0.3), subtract months of implementation and one of adoption, and get V (conservative value of year 1). Whatever isn't supported goes to "favorable scenario" and isn't charged. Count nothing twice. Write the calculations in Parte B of the template.
3. Calculate the floor and the corridor (steps 3 and 4). Floor = estimated hours × the user's target rate (from `my-stuff/profile/business.md`; if it isn't there, ask once and propose the guide's reference) × 1.2 plus third parties during delivery. Corridor = 10% to 20% of V. If the floor doesn't fit in the corridor, reduce the scope or go by modules using the diagnosis's capability map. If it still doesn't fit, the recommendation is "this isn't for you yet", with the reason.
4. Build the three options (steps 5 and 6): Starter, Recommended and Full, with different scopes taken from the capability map, not the same thing at three prices. Each with a measurable result, scope, "not included", explicit assumptions (maximum volume, systems, access, who handles exceptions), installation fee, monthly maintenance fee (and license if the user sells their own product), estimated third-party costs in the client's name with a low/expected/high range and a spending limit, timeline and measurement at launch, 30 and 90 days. Recommend one with a sentence from the client. The usual is to recommend the middle one; if the diagnosis calls for recommending Starter or Full, say so just as clearly in the table and in the text (for example "Starter · the one I recommend") so the name "Recommended" doesn't contradict the recommendation.
5. Define the milestones of the recommended option (step 7): artifact, acceptance test with threshold and who runs it, approver by job title, payment percentage. Base split 30/40/30; the sum must equal the installation fee. No advance on signing: the first payment is on approving scope and delivering access. Review deadline per milestone.
6. Complete the terms: what the monthly fee includes and doesn't, new features billed separately, client responsibilities, scope changes, pause, exit, reversal, ownership of data and accounts, personal data (link `[[law-1581]]` and suggest `/security-check` if the system stores people's data). Save the file as `my-stuff/clients/<client>/proposal-v1.md` (or the next free version; never overwrite an earlier one). What the client will see goes before the line `<!-- for you only -->`; the calculations and the review go after it.
7. Adversarial review before showing it. Launch a fresh subagent that hasn't seen the process, with only three inputs: the diagnosis, the draft and `idiomas/en/guias/pricing.md`. Ask: "Where is the price wrong? What is missing in the scope or in the 'not included'? Which assumption breaks the proposal? What will the client object to? Which figure has no source?". Ask for concrete findings with the line cited, at most eight. Log each finding in Parte C, fix what applies and save the new version (`proposal-v2.md`). Whatever you don't fix, explain why in the same table.
8. Deliver to the user: a ten-line summary (V, floor, corridor, the three options with price, the recommendation, the pending items that prevent a firm quote and the review's findings). Export it so they see it as the client would: `node scripts/entregar.mjs my-stuff/clients/<client>/proposal-vN.md --como pdf` (or `word`). The calculations stay out. Log it: `node scripts/anotar.mjs 'Proposal vN for <client> in draft' --frente '<client>' --siguiente '<step>' --espera 'Price of the proposal for <client>'`. Propose logging the decided price in `my-stuff/decisions/log.md` once the user approves it.

## What it saves and where

- `my-stuff/clients/<client>/proposal-vN.md`: each version, without overwriting.
- `deliverables/`: the Word or PDF, with a name they can send.
- Links: `[[discovery]]`, `[[pricing]]`, `[[law-1581]]`, and from the diagnosis to the proposal.

## What needs a "yes" from the user

- Sending the proposal or any part of it to the client. The skill never sends.
- Setting the user's target rate if it isn't in the profile.
- Considering a version closed for export: the user reviews figures, currency and taxes first.
- Approving the text doesn't authorize sending, hiring or publishing.

## Rules

- No invented figures. Each number comes from the diagnosis, from the guide (with date) or is marked "pending validation".
- Ranges in the guide older than six months: verify them with `/learn` before using them as a reference.
- Recovered capacity is not cash savings. If nobody leaves the payroll, say it as hours to sell more.
- Three different options, always. If only one fits, say so and explain why.
- If you look up third-party rates (Meta, models, servers), note provider, date and source in the proposal.

> Atajo · © 2026 David Bajonero · MIT
