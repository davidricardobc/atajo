# How well Atajo works, and how that was measured

[Léelo en español](medicion.md)

**In short:** fourteen fictional people used three assistants for one week, each with their own files and their own mess. With the four nobody had seen before the test, out of every 100 things they expected from an answer, Claude Code on its own met 83; with Anthropic's Productivity plugin, 85; with Atajo, 89. That's the figure on the front page. With all fourteen it was 85, 87 and 95, but ten of them were used to improve it. [Here are all 744 answers, complete](https://github.com/davidricardobc/atajo/tree/evidencia), the bad ones included.

## The week

A woman who cooks lunches for offices in Pereira, Colombia. The coordinator of a food pantry in Ohio. A stage manager in Ireland, a retired man who keeps his building's accounts in Zaragoza, a beekeeper in Uruguay who spells things the way they sound. Each one arrives with their files the way they are in real life, mistakes included, and over five days sends about 18 messages: "how much do they owe me", "write the invoice", "Ana paid", "actually, change it", "what do I need ready for Monday?".

Before anything ran, each message already had a list of what a good answer must do, yes or no: "says the payment is due Friday", "doesn't invent the phone number", "the Excel file opens and adds up". There are 900 of them in 248 messages.

| | Claude Code on its own | With Productivity | With Atajo |
|---|:-:|:-:|:-:|
| **Did what was expected** | 84.8% | 87.4% | **95.0%** |
| Messages without a single miss | 61% | 65% | 85% |
| Times it stopped the person to ask permission | 172 | 164 | 11 |
| Words per answer, not counting tables or messages for someone else | 110 | 106 | 46 |
| Time per message | 11.7 s | 11.4 s | 12.4 s |
| What one person uses in their week, if it were billed per use | USD 0.93 | USD 0.90 | USD 1.01 |

With other people like these, Atajo's figure would land between 92.6% and 96.9%; Claude on its own, between 80.6% and 88.7%; Productivity, between 83.8% and 90.4%. That comes from drawing the fourteen at random many times.

### Without the ones that were used to improve it

Ten of the fourteen were used to find faults, and those faults were fixed. That gives Atajo an advantage: it's studying with last year's exam. The other four were written separately, and nobody opened them until this test.

| | Claude Code on its own | With Productivity | With Atajo |
|---|:-:|:-:|:-:|
| The ten from before | 85.5% | 88.4% | 97.0% |
| **The four nobody had seen** | 82.6% | 84.7% | **89.4%** |

With new people the lead is smaller. It points the same way against both, but four people aren't enough to be sure.

### The rules

- **Everything the same for all three:** same model (Sonnet), same date, same files and same messages. They ran at the same time, on December 23, 2026, with Claude Code 2.1.354.
- **The base permissions are the same too:** change files in the folder, search the web, run Python and Node, and create, copy or move files. Atajo adds the ones its folder comes with, nearly all for its own programs: that's why it stops you less, and it's part of what's being compared. Every permission prompt is in the evidence.
- **Claude Code was in manual mode,** the one that asks. In automatic mode it settles most permissions by itself, with any of the three: that row of the table doesn't say what happens there, and it hasn't been measured yet.
- **Atajo was measured the way it's used,** from its page. The other two don't have one.
- **How hard it thinks changed after that test.** Atajo now ships with low effort, to answer faster, and raises it when the request needs it. Eight of the fourteen people lived the week again: it met 94.4% in 10.5 seconds per message. Before, with those same eight, 93.1% in 12.4. They aren't new people, so the figure on the front page stays as it is.
- **The same simulated person answers the permission prompts:** yes to anything that stays inside their folder, no to the rest. Every time Claude Code needed an answer is counted.
- **The other two weren't short of tools:** they had Python with its Word and Excel libraries, and something to read PDFs with. On the computer of someone who doesn't code, those are almost never there. Atajo doesn't use them.
- **Two judges, on two different models, score the answers without knowing which assistant wrote them.** If they disagree, a third one decides. Documents are really opened: if the Word file doesn't open, it doesn't count.
- **Productivity** is version 1.3.1 of [the plugins Anthropic publishes](https://github.com/anthropics/knowledge-work-plugins). The person ran its start command first, as its instructions say.

### Where Atajo missed

45 times out of 900. In 20 of those, the other two got it right. (The other way around, in 69 only Atajo did.) What repeats the most:

- **It gave a figure or a date without saying where it came from**, about ten times. "Move them before Thursday", and not that the email asks for four kilometers.
- **It went over the length they had asked for**, nine times, nearly always by a few words.
- **It counted as paid what the bank had returned**, six, all with the same person. With her it didn't beat anyone.
- **It got a sum wrong.** Lucinda was owed 348 dollars and it said 372: one line of the hours sheet was added up wrong, and it didn't notice. The other two did.
- **It left the total row empty** in a spreadsheet, and in one message it promised something she hadn't said.

The last three were fixed after measuring. The table stayed as it came out.

### If nobody answers the permission prompts

In an earlier round with the first ten people, anything that wasn't allowed was refused, the way it goes when someone gets scared and closes the window. There the gap is wider: 76.7% for Claude on its own, 81.8% with Productivity and 94.7% with Atajo.

## Against the previous version

Five requests from a made-up designer, three times each with each version, on December 23, 2026 with Sonnet: where was I, how much do I charge, what do I focus on, I closed a sale, and I already told you that.

| | 0.5.1 | 1.0.0 | |
|---|:-:|:-:|:-:|
| Answers that did everything they should | 7 of 15 | 15 of 15 | |
| Time for the five | 64.1 s | 45.8 s | 29% less |
| Calls to the model | 15.3 | 10.7 | 30% fewer |
| Input tokens | 610,636 | 396,802 | 35% fewer |
| Output tokens | 8,484 | 4,974 | 41% fewer |
| Loaded when it opens, in tokens | 11,776 | 10,855 | 8% fewer |

What it loads when it opens is from the published version: it was measured on December 24, with Claude Code 2.1.358. The rest is from the day before, and the manual has grown a little since then.

The first pass came out at 9 of 15: while shortening the manual, two things that 0.5.1 did had been lost, comparing the price with the open quote and saying what's due this week. No automatic test caught it. It was fixed and those requests were measured again.

## Learning from you

Six requests, three times each: 18 of 18 handled well. It changes "shorter from now on" in place without losing the rest; "just for today" is done and not saved; "make this message shorter" isn't taken as a preference; and "forget what I said about emojis" shows what would be deleted and waits for your yes.

And 37 phrases written the way people talk ("I'm meeting a clinic tomorrow, help me get ready") open what they should: 37 of 37, in Spanish and in English.

## How often the guard interrupts you

The guard looks at every command before it runs. Each version was asked what it would do with 16,192 commands from real work sessions on other projects. None of them was run.

| | 0.5.1 | 1.0.0 |
|---|---|---|
| Lets them through | 14,833 | 15,343 |
| Asks | 859 | 792 |
| Blocks | 500 | 57 |

It interrupts 38% less and checks more things. Half of the commands are decided in less than a hundredth of a second.

## What this doesn't tell you

- **The people are made up, and the judges are Claude too.** It's good for comparing three assistants with each other, not for promising the same with real people. That's still missing.
- **It was measured by the person who makes Atajo.** That's why every answer is published, with what was expected of it. If a criterion looks unfair to you, [say so](https://github.com/davidricardobc/atajo/issues).
- **It's Atajo as of December 23.** After that came what it does on its own at the time you say, "One step further", `/production`, what it checks in your connectors, and having it on two computers. Those were tested separately: with the real Claude, except the connectors. The week hasn't been repeated with all of it in place.
- **It's one week and one model.** With another model, another account or another time of day the numbers change, time above all.
- **Atajo uses more:** 9% more than Claude on its own. It reads what's yours before answering and writes down what changes.

## Measure it yourself

This measures the five requests and the part about learning. The week with fourteen people doesn't come in the kit: it needs the three assistants, someone to answer the permission prompts and two judges. Its programs are with the evidence.

```
node scripts/medir.mjs                              says how many sessions it opens and what they use, without running anything
node scripts/medir.mjs --si                         measures your folder
node scripts/medir.mjs --si --contra v0.5.1         compares it with a published version
node scripts/medir.mjs --si --pedidos aprender      only the part about learning from the person
```

It uses the plan of the Claude account you have open. Everything happens in `~/.atajo-medicion/`, with a made-up person: your data isn't copied or touched. At the end it leaves `respuestas.md` with every complete answer. **Read the answers, not just the table.**
