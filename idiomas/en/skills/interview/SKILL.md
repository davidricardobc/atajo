---
name: interview
description: Asks one thing at a time until what the person has in their head is written down. "interview me about…", "help me think…", "ask me questions", "entrevístame sobre…".
---

# /interview

Reply in the user's language.

What people ask for and what they really want are almost never the same. This skill closes that gap before it costs anything: one question at a time, each with your best guess, until you can guess the answers before hearing them. Everything is saved on the spot. If the conversation is cut, the file is complete up to the last answer.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

## When not to use it

- The request is clear and small ("fix this accent", "rename this file").
- The user asked for speed, not depth.
- It's an information question ("how does X work?").
- There's no human answering (scheduled task, automatic loop). In that case note the doubt as a blocker and don't invent.

## What you need

- `my-stuff/profile/about-me.md`, `my-stuff/profile/business.md` and `my-stuff/profile/priorities.md` (if they exist) so you don't ask what is already known.
- The `my-stuff/interviews/` folder. If it doesn't exist, create it.
- Nothing else. It doesn't require Node or scripts.

## Steps

1. **Define the topic and open the file.** Give the topic a short name (one or two words, no accents or spaces: `marco`, `cliente-x`, `plan-trimestre`). If `my-stuff/knowledge/index.md` exists, look there for which notes talk about the topic and open at most three; if it doesn't exist, open only the profile. Create `my-stuff/interviews/YYYY-MM-DD-topic.md` with the template below, filling in "Objective" and "What I already know" before the first question.

2. **Write your hypothesis in one sentence, with a percentage.** A single sentence about what the user really wants, and an honest confidence number (0 to 100 percent). If you're below 70 percent, say on the same line what you still need to know. The number forces you to be honest: if you can't predict how they'll react to your next three questions, the number is inflated. Save it in the file and show it to the user.

3. **Ask a single question, with your guess attached.** Fixed format:

   ```
   Question: <one concrete question>
   My guess: <what you think they'll answer and why>
   ```

   Wait for the answer. Don't ask the second question until you have the first. The guess does two things: the user corrects faster than they write from scratch, and it exposes what you were taking for granted. Once in a while bet in the direction where you expect to be contradicted, so they don't say yes out of politeness.

4. **Save the answer as soon as it arrives.** Before thinking up the next question, write in the file: real time (get it with `node scripts/diario.mjs --hora`, or with `date` or `Get-Date` without Node; never calculate or assume it), question, guess, answer and whether you got it right. Update the hypothesis and the percentage. If the answer sounds like what one "should" want (buzzwords, "what everybody does", "I guess I should…"), note it in "Asks vs. wants" and ask this: "If you didn't have to justify it to anyone, what would you really want?". At the end of each save, bring the "Resume point" block up to date.

5. **Follow the most uncertain branch and know when to stop.** Each answer opens the next most uncertain question, not the next one from a list. You stop when one of these three things happens:
   - Your confidence gets close to 95 percent. The test is concrete: can you predict the answer to the three questions you'd ask now? If yes, stop.
   - The user says "enough", "that's enough" or something similar.
   - You reached 15 questions. Propose continuing another day. The file already has the resume point; with "let's resume the interview on <topic>" it continues from there.
   If after several rounds you still can't predict anything, say so: "I've asked X questions and still can't read you; something fundamental is missing, shall we step back?".

6. **Return what you understood, in their words.** Six lines, using the user's phrases, so they confirm or correct line by line:

   ```
   - Result:        <what they want to exist or change>
   - For whom:      <who gains from this>
   - Why now:       <what changed>
   - Success:       <how we'll know it worked>
   - Constraint:    <the limit that rules: money, time, people, rule>
   - Out of scope:  <what won't be done>
   ```

   Ask for an explicit yes. "Whatever you say", "sounds good" or "sure" are not a yes: ask "anything you'd change?" and, if they delegate, offer two concrete options to choose from.

7. **Close and propose where each thing lives.** Write three lists in the file: confirmed facts, assumptions left open, decisions made. Then propose (without applying) the destination of each confirmed fact:
   - To `my-stuff/profile/` (quien-soy, negocio, prioridades, voz or marco) what describes the user and changes little. With a date if it's a figure or a status.
   - To `my-stuff/decisions/log.md` each decision, with its why and what would change it.
   - To `my-stuff/knowledge/<topic>.md` what is reusable knowledge, with at least one `[[link]]` to an existing note and a proposed link back. Always link the capture: `[[YYYY-MM-DD-topic]]`.
   Show the proposal as a list "file → which line goes in". You apply only with a yes from the user, and only what they approved.

8. **Leave a trail.** `node scripts/anotar.mjs 'Interview about <topic>: <conclusion>'`, with `--frente` and `--siguiente` if the topic opens a new front or changes one. If the user approved changes to the profile or a decision, write them and regenerate the index (`node scripts/indice.mjs` if there's Node; if not, ask `/connect` to do it by hand).

## Template for the file `my-stuff/interviews/YYYY-MM-DD-topic.md`

```markdown
---
tags: [entrevista, <topic>]
updated: YYYY-MM-DD
---

# Interview: <topic> (YYYY-MM-DD)

## Objective
<one sentence: what we want to have clear when we finish>

## What I already know (from the profile and notes)
- <fact> (source: [[about-me]], [[business]]…)

## Hypothesis
- HH:MM · <sentence> · confidence NN %. Missing: <what>.
- (a line is added every time it changes)

## Questions and answers
### 1 · HH:MM
- Question: …
- My guess: …
- Answer: …
- Got it right: yes / partly / no

## Asks vs. wants
- Asks: … · Wants: … · Signal: <which sentence gave it away>

## Resume point
- Questions asked: N of 15 · Confidence: NN %
- Next planned question: …
- Status: in progress / closed / paused on YYYY-MM-DD

## Close
### Confirmed facts
### Open assumptions
### Decisions made
### Destination proposal
- my-stuff/profile/<file>.md → "<line>"
- my-stuff/decisions/log.md → "<decision>: <why>"
- my-stuff/knowledge/<note>.md → new note, links [[…]] and [[…]]
```

## What it saves and where

- `my-stuff/interviews/YYYY-MM-DD-topic.md`: each answer with its time, the resume point and the close.
- Proposals (not changes) for `my-stuff/profile/`, `my-stuff/decisions/log.md` and `my-stuff/knowledge/`.
- A line in the day's journal.

## What needs a yes from the user

- Applying any change to `my-stuff/profile/`, `my-stuff/decisions/log.md` or `my-stuff/knowledge/` that comes out of the interview.
- Accepting the reading from step 6 (an explicit yes, not "whatever you say").

## Rules

- One question per turn. Never a list of questions.
- You save before asking the next one. The file rules, not your memory.
- You don't ask again what is in the profile; you confirm it in passing if needed ("you still sell to SMEs, right?").
- What wasn't said isn't invented. A gap is an open assumption.
- If the topic is "marco", the result goes to `my-stuff/profile/framework.md` and must fit in ten lines, be useful to someone who doesn't sell and produce a concrete question the agent can ask.

> Atajo · © 2026 David Bajonero · MIT
