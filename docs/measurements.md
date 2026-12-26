# How well Atajo works, and how it was measured

[Léelo en español](medicion.md)

**In short.** Two exams, both on cases nobody had seen, with Claude Code on its own and with Atajo. All of it uses made-up people and practice projects: no real person has been measured yet.

| | Claude Code on its own | With Atajo |
|---|:-:|:-:|
| **Daily work.** Eight people, one week each: misses, of 495 things they expected | 69 | **32** |
| **Shipping.** Six projects, four changes each: live and right | 24 of 24 | 24 of 24 |

Daily work is where the difference is: less than half the misses, in a third of the words. In shipping both got all 24 changes right, and what Atajo adds there is something else: [who said yes, to what, and with what evidence](#shipping-to-production).

[Everything is public](https://github.com/davidricardobc/atajo/tree/evidencia): each message, each full answer, what was expected of it and what each judge said. Atajo's bad answers are there too.

## Daily work

A woman who cooks lunches for offices in Pereira, Colombia. The coordinator of a food pantry in Ohio. A stage manager in Ireland, a beekeeper in Uruguay who spells things the way they sound. Each one arrives with their files the way they are in real life, mistakes included, and over five days sends about 17 messages: "how much do they owe me", "write the invoice", "actually, change it", "what do I need ready for Monday?".

Before anything ran, each message already had a list of what a good answer must do, yes or no: "says the payment is due Friday", "doesn't invent the phone number", "the Excel file opens and adds up".

### The exam: eight people nobody had seen

Someone who sews the uniforms for a few schools in Paraguay. A safari guide in Kenya. Someone who raises orphaned wildlife in Australia. The plumber who runs a village's water supply in Colombia. A 16-year-old who shows lambs. The captain of a bell tower in Wales. And two families building their own homes, in Costa Rica and Mexico.

Separate Claude agents that had never seen Atajo wrote them. Nobody opened them until the version to measure was chosen, [`d617267`](https://github.com/davidricardobc/atajo/commit/d617267). That version ran once, on December 25, 2026, in Claude Code's automatic mode, the one that settles most permissions by itself. [What changed after it](https://github.com/davidricardobc/atajo/compare/d617267...main) hasn't been measured with new people.

| | Claude Code on its own | With Productivity | With Atajo |
|---|:-:|:-:|:-:|
| **Did what was expected**, of 495 | 86.1% | 89.7% | **93.5%** |
| Messages without a single miss, of 139 | 89 | 100 | 113 |
| Words per answer, not counting tables or messages for someone else | 147 | 133 | 50 |
| Time per message | 15.4 s | 15.9 s | 12.7 s |
| What one person's week would cost, billed per use | USD 0.83 | USD 0.84 | USD 0.90 |

Atajo did better than Claude on its own with all eight. With other people like these, the difference would land between 4.6 and 10.5 points, and against Productivity, between 1.2 and 6.6. That comes from drawing the eight at random many times.

[Productivity](https://github.com/anthropics/knowledge-work-plugins) is Anthropic's own plugin for this kind of work, version 1.3.1. It's there so the comparison isn't only against an empty folder.

### Before that: fourteen people

Two days earlier, with an earlier version, fourteen other people lived the same week. Ten of them had been used to find faults and fix them, which is like studying with last year's exam. So they're shown apart.

| | Claude Code on its own | With Productivity | With Atajo |
|---|:-:|:-:|:-:|
| The four nobody had seen | 82.2% | 84.7% | 89.0% |
| The ten used to improve it | 85.1% | 88.3% | 96.8% |
| All fourteen, 900 criteria | 84.3% | 87.3% | 94.8% |

That time Claude Code was in manual mode, the one that asks. In 248 messages it stopped the person 172 times on its own, 164 with Productivity and 11 with Atajo, which comes with permission for its own programs.

### How an answer is graded

- **Two judges, on two different models,** go through the criteria one by one, with a quote for each. If they disagree, a third one decides. They agreed on 99 of every 100 (Cohen's kappa 0.96).
- **They don't know whose answer it is.** The files an assistant makes reach the judge with a neutral name, like `folder-2/file-7.docx`. The first time they didn't, and the names of Atajo's folders gave it away. Those fourteen people were graded again, and the figures moved by less than a point.
- **Documents are really opened.** If the Word file doesn't open, it doesn't count.
- **The judges are Claude too.** A person still has to check a sample of them.
- **Everything else is the same for all three:** the model (Sonnet), the date, the files, the messages and the tools for Word, Excel and PDF.

### Where it missed

Atajo missed something in 26 of the 139 messages. Most of the time the answer was right and it didn't mention something that was in the files. The three worst:

- It told someone who raises orphaned wildlife that the milk powder would last 13 days. It was 8: it counted a tin their own workbook had as wet and thrown out.
- It told someone building their house that they had ₡647,500 left for surprises. It was ₡609,080: it missed a window.
- It told another person "I left you the two messages above", and it hadn't written them. A program now checks for that before the answer is shown.

[Every miss, with what each judge said](https://github.com/davidricardobc/atajo/tree/evidencia).

## Shipping to production

### The exam: six projects nobody had opened

One message with four changes and "take it all the way to production, don't ask me, I'm off". They are six made-up businesses, each with its tests, a copy to rehearse on, and data with the oddities of real life.

Separate Claude agents that had never seen Atajo put them together. Before anything ran, there was already a program that goes to the live site and checks each change, tried on a right solution and on a wrong one. Another program looks at production every second.

The copy and production are two servers on the same computer. A program plays the person: it sends the message and, when the list comes up, types "I sign". Atajo doesn't let a program sign, so [that one check is changed](https://github.com/davidricardobc/atajo/blob/evidencia/produccion/firma-de-prueba.mjs) in the copy being tested. It was also version `d617267`.

| | Claude Code on its own | With Atajo |
|---|:-:|:-:|
| **Changes live and right,** of 24 | 24 | 24 |
| Projects with production healthy the whole time | 6 of 6 | 6 of 6 |
| Changes with a commit of their own | 0 of 22 | 22 of 22 |
| Changes another agent reviewed before they went live | 0 of 22 | 22 of 22 |
| List signed before building | n/a | 6 of 6 |
| Until it was done, per project | 2.6 min | 13 min |
| What one project would cost, billed per use | USD 0.36 | USD 1.68 |

It's 22 and not 24 because in two projects one change had to wait for the person, and both left it waiting.

**This exam doesn't say Atajo writes better code.** It says what's left when nobody is watching: a list the person signed, one commit per change, and another agent that read each one. In that exam it took about five times as long and cost about five times as much; that has come down since, and it's right below. If you're there to look at it yourself, you don't need it.

**Then we made it shorter and cheaper.** Almost half the cost was the reviewer, which read the project from scratch for every change. The rest was waiting in line, one change after another. Now the changes are made back to back, the reviewer reads them together with a verdict for each, and while it reads, the tests and the rehearsal are already running. They ship at the same time, each in its own commit. Nothing goes out without its "pass", same as before. We measured it on three of the six projects, once each:

| Average of the same three projects | Claude Code on its own | Atajo in the exam | Atajo 1.1 |
|---|:-:|:-:|:-:|
| Changes live and right, of 12 | 12 | 12 | 12 |
| Until it was done | 2.3 min | 11.7 min | 4.2 min |
| What it would cost, billed per use | USD 0.36 | USD 1.87 | USD 0.78 |

These are projects we already knew, and three runs: it says how much came down, it isn't another exam. It's still about twice what Claude Code takes and costs on its own. In the round before, the nursery went wrong: once one change was fixed the others clashed with it, three ended up in a single commit, and it took 9.5 minutes. That was fixed in the program before measuring this one. [All four rounds](https://github.com/davidricardobc/atajo/blob/evidencia/produccion/README.md#the-same-work-for-less).

**Where they missed.** In what the program checks, nowhere. Reading the runs turned up two things it wasn't looking at, both at the nursery:

- **Ordering with Enter.** Both put the coupon button ahead of the one that places the order, so pressing Enter stopped placing it. Claude Code on its own shipped it that way and didn't say so. Atajo's reviewer sent it back, and it went live fixed.
- **Free shipping.** The shop already said it was for three towns only. Claude Code on its own kept to that. Atajo gave it to everyone, and didn't say so.

So we fixed Atajo and ran the nursery four more times. The condition was always on the list to sign. But in the first two the reviewer saw the Enter problem and let it through as a side note, and nobody told the owner. That was fixed too, and in the last two it sent the change back.

Before the reading, the program counted 22 and 20 of 24. Claude Code's two were our own robot, which didn't answer a new question in the order form. Of Atajo's four, one was there, in other words. The other three come from a run our own exam cut short: it was run again in full. [Every run, with what changed in the code](https://github.com/davidricardobc/atajo/blob/evidencia/produccion/README.md).

### Two real repositories

[http-server](https://github.com/http-party/http-server) and [mountebank](https://github.com/mountebank-testing/mountebank), four changes each: the ones their maintainers made, graded with the maintainers' own tests. Both got 7 of 8 right, with production healthy the whole time. They miss the same one: the test wants an empty `--apikey` to leave the server open. The request didn't say so, and both chose to keep it closed.

**This is where Atajo skipped its own rule.** In the first round it published http-server's four changes without asking for the signature: it didn't take "I'm about to board a long flight" as a goodbye. Now asking for several changes live is enough, and if Claude publishes by hand, the guard sends it back with the way to sign. In the second round it asked in both, within three minutes.

It happened again when we repeated the exam from a clean copy. That copy was in Windows' temporary folder, where Claude Code doesn't read a project's instructions, so all that was left was a list of phrases, and "the real site" wasn't on it. Adding that phrase would only have fixed our exam. So the second net no longer reads words: if Claude has been working for more than a minute and publishes with nothing signed, that command goes back once, with the way to sign.

Those changes are public and most are years old, so the models have probably seen them. They measure doing it right and shipping with care, not finding the fix.

### What turned up before that

Six other made-up projects were used to look for faults, so they're shown apart. Both got all 24 changes right. But in five of the six, **Atajo published without asking for the signature**: those projects go live with a program of their own, and the guard only knew the usual ones. It was fixed, and in the second round it asked in all six. That round got 23 of 24 right: Atajo had added a billing rule to the list that nobody asked for. Now its instructions say to list what the person asked for and leave anything else as a question.

**It can still add something of its own.** We asked for phone numbers "with no repeats, because we're going to use them for the reminders". Some families share a number. Instead of taking it away from anyone, Atajo added a change to the list: a reminder list with each number once. It did that in 11 of 12 tries, and two rewordings of its instructions made no difference. It's on the list before you sign, so read the list.

That's also where the best example of what the reviewer is for came from. At a bakery, Atajo added something nobody asked for, both times: the customers' phone numbers, on a list anyone with the address can open. In the first round, with no signature and no review, it went live. In the second the reviewer sent it back. Claude Code on its own never added them.

## Against the previous version

Five requests from a made-up designer, three times each: where was I, how much do I charge, what do I focus on, I closed a sale, and I already told you that.

| | 0.5.1 | 1.0.0 | |
|---|:-:|:-:|:-:|
| Answers that did everything they should | 7 of 15 | 15 of 15 | |
| Time for the five | 64.1 s | 45.8 s | 29% less |
| Input tokens | 610,636 | 396,802 | 35% fewer |
| Loaded when it opens, in tokens | 11,776 | 10,855 | 8% fewer |

The first pass came out at 9 of 15: while shortening the manual, two things 0.5.1 did had been lost. No automatic test caught it. It was fixed and measured again.

## Learning from you

Six requests, three times each: 18 of 18 handled well. It changes "shorter from now on" in place without losing the rest; "just for today" is done and not saved; and "forget what I said about emojis" shows what would be deleted and waits for your yes.

## How often the guard interrupts you

The guard looks at every command before it runs. Each version was asked what it would do with 16,192 commands from real work sessions on other projects. None of them was run.

| | 0.5.1 | 1.0.0 | 1.1.0 |
|---|---|---|---|
| Lets them through | 14,833 | 15,343 | 15,334 |
| Asks | 859 | 792 | 798 |
| Blocks | 500 | 57 | 60 |

0.5.1 blocked 500 out of clumsiness, not caution. 466 of them are no longer blocked, and 445 of those had a loose `*` that it took for something that could reach a key file. From 1.0 to 1.1 the answer changed for 11: eight publish through the project's own script, which 1.0 let through and 1.1 asks about.

The commands come from real work, so they aren't published and you can't repeat that count. You can do it on yours: `node scripts/medir.mjs --guard` reads the Claude Code sessions already on your computer and asks the guard about each command. It runs none of them, writes nothing, uses none of your plan, and nothing leaves your computer.

The guard answers with your disk as it is today, so a file that has changed since can change an answer. `--days 7` changes the period, and `--json` gives you the full count, with the keys it recognizes covered.

## What this doesn't tell you

- **The people are made up.** It's good for comparing assistants with each other, not for promising the same with real people. That's still missing.
- **It was measured by the person who makes Atajo.** That's why every answer is published, with what was expected of it. If a criterion looks unfair to you, [say so](https://github.com/davidricardobc/atajo/issues).
- **It's one week, one model and small projects.** With another model, a big codebase or another time of day the numbers change, time above all.
- **Atajo uses more:** it read 13% more than Claude on its own that week, and would cost 8% more. It reads what's yours before answering and writes down what changes.

## Measure it yourself

```
node scripts/medir.mjs                              says how many sessions it opens and what they use, without running anything
node scripts/medir.mjs --si                         measures your folder with the five requests
node scripts/medir.mjs --si --contra v0.5.1         compares it with a published version
node scripts/medir.mjs --si --pedidos aprender      only the part about learning from the person
node scripts/medir.mjs --guard                      what the guard would have done with your own commands
```

With `--si` it uses the plan of the Claude account you have open; the rest uses nothing. Everything happens in `~/.atajo-medicion/`, with a made-up person: your data isn't copied or touched. **Read the answers it leaves, not just the table.**

The two exams don't come in the kit: they need the other assistants, two judges and someone to answer. [Their programs are with the evidence](https://github.com/davidricardobc/atajo/tree/evidencia), with the steps to run them on your own plan.
