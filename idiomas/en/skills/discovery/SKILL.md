---
name: discovery
description: Understands a client before proposing anything, prepares the meeting and orders the notes. "prep my meeting with…", "here are the meeting notes", "is this client worth it?", "prepárame la reunión con…".
effort: high
---

# Client discovery

Reply in the user's language.

Turns a conversation with a client (notes, chat, transcript, or whatever the user remembers) into a diagnosis that says whether there is value, what decision the client has to make and what data is missing to quote. It is the "Listen" part of the kit's framework (`my-stuff/profile/framework.md`): selling is helping someone decide, and the sale begins when you close your mouth.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

Read first: `idiomas/en/guias/discovery.md` (questions and rules) and, if it exists, `my-stuff/clients/<client>/` so you don't ask what is already known. Use `idiomas/en/plantillas/discovery.md` as the output structure.

## Two modes

- Before the meeting: the user is about to talk to the client and wants to arrive prepared. Output: a guide of eight to ten open questions, adapted to the type of business, aiming for the client to do 80% of the talking.
- After the meeting: the user brings what happened. Output: the full diagnosis.

If it isn't clear which, ask one thing: "have you already talked to the client or are you about to?".

## Steps

1. Open the file before asking anything. Create `my-stuff/clients/<client>/discovery.md` from the template (folder name in lowercase, no accents or spaces). If it already exists, read what's there and add a section with today's date. Everything that follows gets written there as soon as it's known, not at the end: if the conversation is cut, the file is complete up to the last answer.
2. Note the request as is. "Asks for: a CRM". That is the client's hypothesis about the solution; it's respected and not quoted yet.
3. Read all the material the user brought (notes, transcript, chats) and extract what it says about: pain in the client's words, current process, volume, time per case, people, errors and their cost, losses, ticket and margin, systems and data, personal data they hold, who decides and who approves, urgency, constraints, what they already tried. Fill in the template's table and mark each datum as confirmed, estimated or pending. Don't invent figures; a gap is called "pending".
4. Ask the user for what's missing, one question at a time, always with your best hypothesis and a confidence percentage ("I think what hurts most is orders lost at peak hour, 70%. Am I close?"). Each answer gets saved before the next question. Prioritize what changes the value most: volume, time, cost of errors, who decides. Stop at ten questions, when overall confidence passes 85%, or when the user says "enough"; whatever is left goes to "Missing data to quote".
5. Separate what they ask for from what they need and write it in two lines. If they differ, explain in one sentence why (use the table in section 4 of `idiomas/en/guias/discovery.md` as a reference, not as the answer).
6. If the request has several parts (three tools, "five agents", "automate everything"), build the capability map: each module, the pain it addresses, what it depends on (data, another module, a client decision), the order in which it makes sense to build it and its weight in the value (high, medium, low). Whatever has no pain behind it is noted as an idea, without a module. This map defines the three options of `/proposal`.
7. Write the honest verdict in one of three forms: "there is value", "there is value but X is missing" or "this isn't for us", with a sentence the user can say to the client. Then the three decisions the client will have to make and the table of data missing to quote (datum, who gets it, by when). If the material has third parties' personal data, anonymize it in the file and remember `/security-check`.
8. Close: propose the next step (proposal, short demo or second meeting) and a short follow-up message draft for the user to review (thanks, three things understood in the client's words, pending data, date). If the user wants, save the summarized transcript in `my-stuff/clients/<client>/notes.md`. Log it: `node scripts/anotar.mjs 'Diagnosis of <client>: <verdict>' --frente '<client>' --siguiente '<step>'`.

## What it saves and where

- `my-stuff/clients/<client>/discovery.md`: always, written as it goes.
- `my-stuff/clients/<client>/notes.md`: only if the user asks.
- Links: `[[business]]`, `[[pricing]]`, `[[discovery]]` and the proposal when it exists.

## What needs a "yes" from the user

- Sending any message to the client. The skill only leaves the draft.
- Saving third parties' personal data without anonymizing.
- Moving on to `/proposal`: it's proposed, it doesn't start on its own.

## Rules

- One question at a time. Never a form.
- No invented figures. "A lot" can't be quoted; "about 250 a week" can.
- Don't propose solutions in this step. If the user insists, note the idea in the file and keep listening.
- If there's no value, say so. It's the sentence that builds the most trust.

> Atajo · © 2026 David Bajonero · MIT
