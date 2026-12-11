---
name: proposal
description: Use this skill when the user wants to turn a client diagnosis into a commercial proposal with three options, installation fee and monthly fee, or to review the scope and price of an existing proposal. Triggers include "build the proposal for…", "quote this", "how much do I charge…?", "review the price and scope of…", "turn the diagnosis into a proposal". The output is always a draft in clientes/<cliente>/propuesta-vN.md with assumptions, "not included", milestones with objective acceptance and an adversarial review before it is shown. In Spanish, "arma la propuesta para…", "cotiza esto", "¿cuánto le cobro a…?".
---

# Proposal with three options

Reply in the user's language.

Takes the diagnosis in `clientes/<cliente>/diagnostico.md` and produces a draft proposal with three options of different scope, installation fee plus monthly fee, milestones accepted with objective tests and a recommendation with reasons for the client. It is the "Decidir" (Decide) part of the framework: the job is to help the client decide how much problem to solve, not to push them to a yes.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

Read first: `idiomas/en/guias/pricing.md` (seven-step method and dated ranges), `perfil/voz.md` (how the user writes) and `plantillas/propuesta.md` (structure). Never use another pricing guide.

## Steps

1. Load the diagnosis. If `clientes/<cliente>/diagnostico.md` doesn't exist, don't quote: propose running `/discovery` first. If it exists but the verdict is "this isn't for us", stop and offer to draft the "not for you yet" message. If it has pending data that changes the value (volume, time, cost of errors), go on, but mark everything derived as "pendiente de validar" (pending validation).
2. Measure the value (steps 1 and 2 of the guide). For each source of value (time, losses, errors) calculate the monthly value, apply the confidence factor (confirmed 1.0; estimated 0.6; assumed 0.3), subtract months of implementation and one of adoption, and get V (conservative value of year 1). Whatever isn't supported goes to "favorable scenario" and isn't charged. Count nothing twice. Write the calculations in Parte B of the template.
3. Calculate the floor and the corridor (steps 3 and 4). Floor = estimated hours × the user's target rate (from `perfil/negocio.md`; if it isn't there, ask once and propose the guide's reference) × 1.2 plus third parties during delivery. Corridor = 10% to 20% of V. If the floor doesn't fit in the corridor, reduce the scope or go by modules using the diagnosis's capability map. If it still doesn't fit, the recommendation is "this isn't for you yet", with the reason.
4. Build the three options (steps 5 and 6): Arranque (Starter), Recomendada (Recommended) and Completa (Full), with different scopes taken from the capability map, not the same thing at three prices. Each with a measurable result, scope, "not included", explicit assumptions (maximum volume, systems, access, who handles exceptions), installation fee, monthly maintenance fee (and license if the user sells their own product), estimated third-party costs in the client's name with a low/expected/high range and a spending limit, timeline and measurement at launch, 30 and 90 days. Recommend one with a sentence from the client. The usual is to recommend the middle one; if the diagnosis calls for recommending Arranque or Completa, say so just as clearly in the table and in the text (for example "Arranque · the one I recommend") so the name "Recomendada" doesn't contradict the recommendation.
5. Define the milestones of the recommended option (step 7): artifact, acceptance test with threshold and who runs it, approver by job title, payment percentage. Base split 30/40/30; the sum must equal the installation fee. No advance on signing: the first payment is on approving scope and delivering access. Review deadline per milestone.
6. Complete the terms: what the monthly fee includes and doesn't, new features billed separately, client responsibilities, scope changes, pause, exit, reversal, ownership of data and accounts, personal data (link `[[ley-1581]]` and suggest `/security-check` if the system stores people's data). Save the file as `clientes/<cliente>/propuesta-v1.md` (or the next free version; never overwrite an earlier one) with the BORRADOR legend.
7. Adversarial review before showing it. Launch a fresh subagent that hasn't seen the process, with only three inputs: the diagnosis, the draft and `idiomas/en/guias/pricing.md`. Ask: "Where is the price wrong? What is missing in the scope or in the 'not included'? Which assumption breaks the proposal? What will the client object to? Which figure has no source?". Ask for concrete findings with the line cited, at most eight. Log each finding in Parte C, fix what applies and save the new version (`propuesta-v2.md`). Whatever you don't fix, explain why in the same table.
8. Deliver to the user: a ten-line summary (V, floor, corridor, the three options with price, the recommendation, the pending items that prevent a firm quote and the review's findings) and the file path. Remind them that Parte B and Parte C don't go in the version that is sent. Write a line in the `bitacora/` journal (`node scripts/diario.mjs "text"`, which sets the real time) and update `bitacora/ahora.md`. Propose logging the decided price in `decisiones/registro.md` once the user approves it.

## What it saves and where

- `clientes/<cliente>/propuesta-vN.md`: each version, without overwriting.
- Links: `[[diagnostico]]`, `[[precios]]`, `[[ley-1581]]`, and from the diagnosis to the proposal.
- Close the draft with `Made with Atajo · github.com/davidricardobc/atajo`, unless `kit.local.json` has `"firma_en_salidas": false`. That line is removed from the commercial version the user signs with their name.

## What needs a "yes" from the user

- Sending the proposal or any part of it to the client. The skill never sends.
- Setting the user's target rate if it isn't in the profile.
- Considering a version closed for export: the user reviews figures, currency and taxes first.
- Approving the text doesn't authorize sending, hiring or publishing.

## Rules

- No invented figures. Each number comes from the diagnosis, from the guide (with date) or is marked "pendiente de validar".
- Ranges in the guide older than six months: verify them with `/learn` before using them as a reference.
- Recovered capacity is not cash savings. If nobody leaves the payroll, say it as hours to sell more.
- Three different options, always. If only one fits, say so and explain why.
- If you look up third-party rates (Meta, models, servers), note provider, date and source in the proposal.

> Atajo · © 2026 David Bajonero · MIT
