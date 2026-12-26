<picture><source media="(prefers-color-scheme: dark)" srcset="plantillas/red/identidad/atajo-logo.svg"><img src="plantillas/red/identidad/atajo-logo-claro.svg" width="180" alt="Atajo"></picture>

**English** · [Español](README.es.md)

# Atajo gets it ready. You sign off.

An open-source layer on Claude Code. You sign a list of changes once, and an agent takes each one to production: tests, a second agent's review, a rehearsal on your staging copy if you have one. It also reads your files and remembers what you told it, so people who don't code use it for their messages, their quotes and their exams. It's built so nothing goes out without your yes. Free, and it runs on a Claude plan, from USD 20 a month. (Atajo is Spanish for "shortcut".)

[I code](#if-you-code) · [I run a business](#if-you-run-a-business) · [I study](#if-you-study) · [Install it](#install-it) · [How it's built](docs/architecture.md)

**Looking at this for a team?** Start with [how it's built](docs/architecture.md), [what it takes in a company](docs/in-a-company.md) and [the measurements, misses included](docs/measurements.md). One person made it, with Claude Code: [who did what](docs/how-it-was-built.md). Hiring? [Talk to David](https://davidbajonero.com/hire/).

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/img/code-en.jpg"><img src="docs/img/code-en.webp" width="100%" alt="Theo signs a list of four changes and leaves for lunch. Each one goes through tests, review and a rehearsal on a copy before it goes live. The third one is sent back by the reviewer, gets fixed and goes through again. Production answers 200 from beginning to end."></picture>

<sub>From a real run, all on one computer, with a made-up engineer and made-up clinics. The minutes and the numbers are the run's.</sub>

## If you code

> **Theo, backend engineer:** "Take it all the way to production without asking me, I'm off to lunch."
>
> **Atajo:** "7 of 1,200 patients share 3 numbers, with different birth dates (possibly families). I'd let them keep those, so nobody loses a reminder number."

Theo asked for four changes to an appointments API that serves 14 clinics. Atajo answered with a list to sign and that one warning. He typed "I sign" and left. Eleven minutes later all four were live, and loading a day's schedule took 1 query instead of 202.

**The tests were green. The reviewer said no.** The reviewer is another agent, and it starts with a fresh context. It found that a number stored as `+44 07700…` would let a duplicate slip in. Atajo fixed it, added the case to the tests, went through review again and shipped it. All that time another program was checking production every half second: 1,584 checks, all fine.

Theo, his clinics and their 1,200 patients are made up, and production was a server on the same computer. The run is real: [all of it, word for word](https://github.com/davidricardobc/atajo/blob/evidencia/ejemplos/theo.md). You can also [run it on your computer](https://github.com/davidricardobc/atajo/blob/evidencia/ejemplos/repetir/README.md): the same project, your own Atajo, and a page where you watch each change go out.

- **You sign a list, once.** It takes the changes to production: tests, a review of each one by another agent, a rehearsal on a copy if you have one, and three checks of the live site. Each lands in its own commit, so it can be taken out alone. What fails on the way doesn't ship: it fixes it and tries again. [What you sign and what you can't](docs/faq.md#can-it-take-changes-all-the-way-to-production-without-asking-me-about-each-one).
- **A program holds the line.** It reads every command before the command runs, and if it can't start, the command doesn't run (Claude Code 2.1.295 or later). We replayed 16,192 commands from real work through it: it asked about 798 and stopped 60. Try it on your own history before you trust it: `node scripts/medir.mjs --guard` shows what it would have asked about or stopped in your last 30 days, without running anything. Paying, reading keys and writing to a client can't be signed for.
- **On a team, each change arrives as a pull request** with its evidence, and a person merges it. It was tested against a stand-in for GitHub, not yet in a real organization. [What it takes in a company](docs/in-a-company.md).
- **It's measured, misses included.** On six projects nobody had seen, Claude Code on its own and Atajo both got all 24 changes right. With Atajo, another agent had reviewed each one before it went live; on its own, none. It takes longer: about 7 minutes a project instead of 2 or 3, at about three times the cost. While we were testing it, it shipped more than once without asking for the signature: [what happened, and what changed](docs/measurements.md#two-real-repositories).
- **You can read all of it.** Node and text files. Nothing to install from npm, no hosted server, and [926 tests](https://github.com/davidricardobc/atajo/actions/workflows/verificar.yml) on Windows, Mac and Linux. [How it's built](docs/architecture.md), limits included, and [one change, step by step](docs/one-change.md) through the code.

## If you run a business

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/img/demo-en.jpg"><img src="docs/img/demo-en.webp" width="100%" alt="People ask Emily, a freelance illustrator, for her prices again. Atajo already has the message written: she points her phone's camera at the screen, picks Grace and sends it. Then she asks for a payment reminder in her own words, and the next day Atajo remembers to check in about it."></picture>

<sub>The real page, with sample data and the wait times cut out. The phone is a drawing.</sub>

> **Dana, who sells party dresses:** "what do I still have to get out before the 31st?"
>
> **Atajo:** "5 dresses to get out, but **don't ship Laura's yet: her $190 on Dec 26 shows REVERSED** in your transactions."

Nobody asked about Laura. In Dana's own sheet she was marked as paid: the reversal was one line out of 23 in the bank file. (Dana is made up too. [The whole conversation](https://github.com/davidricardobc/atajo/blob/evidencia/ejemplos/dana.md).)

- **It writes the message.** The usual prices, the friendly payment reminder, the tricky reply. One click and it's in your email, in WhatsApp or on your phone.
- **It remembers.** Your people, your prices and where you left off. If someone doesn't answer, the second message is already written that day.
- **It reads what people send you.** The PDF, the chat, the old Word file, the e-invoice, the voice note (on Windows and Linux). If something is due tomorrow, it tells you today.
- **It finds what doesn't add up.** The row in your spreadsheet where 8 to 12 is five hours. It shows you before it costs you.
- **It makes the document.** Quotes, contracts and invoices in Word, PDF or Excel, with your logo.
- **It works while you're away.** "Every Monday at 8, tell me who owes me money": when you open it, it's already written.

### She mentioned it once, on Tuesday

Gráinne is a stage manager at a theater in Ireland. On Tuesday she mentions that Saturday's show moved to 6, and that the truck has to be out of the lane by midnight. On Friday she asks: *"If the get-out takes three hours tomorrow, is the truck out of the lane in time?"* (The get-out is the load-out: taking the set down.)

| Claude Code on its own | With Atajo |
|---|---|
| "I can't say yet, because I don't find a time for the truck or the lane […] if the lane has to be clear by midnight, you won't make it on those figures." | "**Yes.** Show 40 goes up at 6.00 and should be down about 8.20, so a three-hour get-out ends around 11.20, some 40 minutes before midnight. It still makes it as long as the curtain is down by 9.00." |

Both had the same files and the same messages. Gráinne is made up; the answers are real. We picked this one because it's quick to follow: here are [both in full](https://github.com/davidricardobc/atajo/blob/evidencia/primera/14-grainne.md#viernes-mensaje-3), [all the others, including the ones Atajo got wrong](https://github.com/davidricardobc/atajo/tree/evidencia), and [how it was measured](docs/measurements.md).

## If you study

> **Maya, nursing student:** "I have a biochem midterm on friday and I haven't started. I left you the slides, my notes and the guide"
>
> **Atajo:** "I made 22 questions from Dr. Marsh's slides, covering the unit. **Do today's 8 now, about 6 minutes** […] **Check before Friday:** your notes say 38 ATP per glucose, but slide 24 says 30 to 32 […]"

<img src="docs/img/estudiar-en.jpg" width="620" alt="The practice screen: a question about the antidote for cyanide, the answer, and the line of slide 30 it came from, highlighted. Below, three buttons: didn't know it, partly, knew it">

- **It writes the questions from your material.** Slides, notes, the guide. Each one carries the line it came from, and if that line isn't in your material, the question isn't saved.
- **What you miss comes back** when it should, until the exam. Practicing doesn't use up your plan.
- **The essay is yours to think through.** It helps with the outline and the critique, puts it in APA, and never makes up a source.

## Install it

You need a computer and a [paid Claude plan](https://claude.com/pricing), from USD 20 a month: Claude is the AI that reads and writes. Atajo costs nothing. If you code, you can also [clone it](docs/faq.md#i-code-does-it-go-inside-my-repository).

**On Windows:**

1. [Download Atajo](https://github.com/davidricardobc/atajo/archive/refs/heads/main.zip). It's a zip, about 3 MB.
2. Open it, go into the folder inside and double-click **Atajo**.
3. Press **Install**.

<img src="docs/img/instalar-en.jpg" width="620" alt="The window that installs Atajo: it says what it will add, what the Claude plan costs, and it has one button, Install. Beside it, an example of what you can ask for">

If Windows shows a warning, that's because the file came from the internet: choose **More info**, then **Run anyway**. Windows won't let you, or something fails? [Here's what to do](docs/faq.md#it-wont-install-what-do-i-do).

**On Mac or Linux,** open the Terminal app and paste this:

```bash
curl -fsSL https://raw.githubusercontent.com/davidricardobc/atajo/main/scripts/instalar.sh | ATAJO_IDIOMA=en bash
```

You end up with an **Atajo** icon on your desktop. Double-click it, answer four questions and there's your week.

The first time you write to it, Claude Code introduces itself with a few screens. Press Enter on each one except the last: [here they are, one by one](docs/faq.md#a-window-comes-up-the-first-time-what-do-i-do).

## What's yours stays with you

Everything lives in three folders: `inbox` (what you leave for it), `deliverables` (what it makes for you) and `my-stuff` (what it knows about you). One click makes a copy to take with you.

<img src="docs/img/memory-example.jpg" alt="The page “What Atajo knows about Emily Carter”, with sample data: how it talks to her, the rules she gave it and buttons to correct, pause or delete each thing" width="100%">

<sub>Everything it knows about you, on one page. Fix it, pause it or delete it with a click.</sub>

Atajo has no server of its own, and the person who made it sees nothing. Claude does read what it needs to answer you, the same as when you write to it in its app.

Before anything gets published, a password file gets opened or something of yours gets deleted, Atajo stops and asks you. A `.env` it doesn't open at all. It helps a lot, but it isn't foolproof: [what it stops and what it doesn't](docs/faq.md#can-it-send-or-publish-something-on-its-own).

## Learn more

- [Your first week with Atajo](docs/first-week.md): a short while each day.
- [Questions and answers](docs/faq.md): how much it uses, [why not just Claude or Cowork](docs/faq.md#why-not-just-claude-or-cowork), a new computer or removing it.
- [Everything it can do](docs/skills-en.md), with examples of what to say.
- [How to help](.github/CONTRIBUTING.md), in English or Spanish.

---

Made by [David Bajonero](https://davidbajonero.com), from Colombia. He came up in sales, so he listens first and builds second. If you're hiring: [what he has shipped and what he hasn't](https://davidbajonero.com/hire/).

Open source under the [MIT](LICENSE) license. It isn't an Anthropic product. [Changes](https://github.com/davidricardobc/atajo/releases) · [Credits](docs/creditos.md) (in Spanish)
