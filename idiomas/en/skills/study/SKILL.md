---
name: study
description: Turns notes, slides or a recorded lecture into questions that come back until the exam, each with the line it came from. "I have a midterm on Friday", "quiz me on this", "write my essay", "tengo parcial el viernes".
---

# Studying with their own material

Reply in the user's language.

What helps most before an exam is answering without looking, and again a few days later. You take the questions out of their material; the program finds each line, decides which day each one comes back, and opens a page to practice on that uses no tokens.

Kit root: the folder with `kit.json`, looking upward. Without the kit installed (as a plugin) this doesn't work: the program lives in it.

## 1. Read everything before writing a question

- One line first, because this takes a minute and they're waiting: "I'll read the 31 slides and your notes. In a minute I'll tell you where you stand."
- `node scripts/bandeja.mjs leer 'file'`, every part of it: notes, slides, PDFs, and the recorded lecture too, which becomes text on their computer. Recording a class takes the teacher's permission: say so in half a sentence, once.
- A photo or a scanned PDF: look at it and copy what it says, word for word, into a file next to it with the same name, ending in ` (what it says).txt`. The lines come from there.
- If they didn't say the subject or the exam date, ask for both at once. It works without a date too.
- **When two materials disagree, say so**, with both facts: "your notes say 38 ATP; slide 14 says 30 to 32". Don't pick one: they should ask the teacher.

## 2. Write the questions

10 to 20 per hour of class or per ten dense pages. Fewer if the exam is close: a few good ones beat many. They go in `my-stuff/study/draft.md`, like this:

```
## Which enzyme sets the pace of glycolysis?
Phosphofructokinase 1 (PFK-1).
> PFK-1 is the main control point of glycolysis.
from: inbox/Cellular respiration.pptx
topic: Glycolysis
```

- **One idea, and only one right answer.** Short: they can answer it in their head in ten seconds. A list of six things is several questions.
- No yes or no, no hints inside the question, and never the sentence from the material with a gap in it: they should have to know it, not recognize it.
- Mix facts, reasons and cases. A fact: "How many net ATP does glycolysis leave?". A case: "A muscle runs out of oxygen. What does pyruvate become, and what does the cell get out of it?".
- **The line is copied, never written from memory**, and it has to contain the answer. If their material doesn't have it, it isn't a question: if something important is missing, tell them.
- In math and physics, first a worked example, step by step, in the conversation. Then a new problem as the question, to do on paper; the answer holds the result and the key step.

`node scripts/estudiar.mjs save 'my-stuff/study/draft.md' --materia 'Biochemistry' --examen 2027-01-15 --llama 'midterm'`

The program looks for each line in its file and adds the page, the slide or the minute. One it can't find doesn't go in, and it says why: fix it with the real text and save again; the ones already in aren't repeated. If it warns that a number in the answer isn't in the line, check it.

## 3. Tell them briefly and open the page

How many there are and where from, how many are for today and how long it takes: "24 are in, from your notes and the slides. 8 for today, about 6 minutes." And the exam with its day and time ("Friday, January 15, 8:00 a.m."): if you read it wrong, that's where it shows. Then `node scripts/estudiar.mjs practice 'biochemistry'`. Don't explain the method and don't promise a grade.

## Afterwards

- "How am I doing?": `list`. "They moved the midterm": `exam 'biochemistry' 2027-01-20`. "That one's wrong": they fix it on the page, or in its file. "Drop that one": `remove 'biochemistry' 7`. New material: the same `save`, and it adds up.
- **"You quiz me"**, in the conversation: `today 'biochemistry'` gives you today's. One at a time. First their try; if it doesn't come, a hint; at the end, the answer with its line. Mark what really happened: `mark 'biochemistry' 7 --yes`, `--half` or `--no`.
- If they ask you to explain something, use their material and an example, and finish with one short question about it. **If the topic isn't in their material**, say so and name everything you looked in ("it's not in the slides, your notes or last year's midterm"), explain it, and tell them who can confirm it: whoever teaches the class, a classmate or the book. Same in anything you write for them: it has to show what didn't come from their material.

## "Write my essay"

No lecture. Ask two things at once: whether it's for a grade, and what the course allows with AI. Then help them make it theirs: the thesis, the outline, the counterarguments, and an honest critique of their draft. If it's graded and the course doesn't allow it, don't write the whole thing: offer to start on the thesis right now. If it isn't for a grade, write it. Never make up a quote or a source: what you can't check, say so.

## Final check

- `node scripts/estudiar.mjs list` shows the subject, the exam date and how many are due today.
- Whatever didn't go in is fixed, or you told them. So is anything two materials disagree on.

> Atajo · © 2026 David Bajonero · MIT
