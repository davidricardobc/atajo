<picture><source media="(prefers-color-scheme: dark)" srcset="plantillas/red/identidad/atajo-logo.svg"><img src="plantillas/red/identidad/atajo-logo-claro.svg" width="180" alt="Atajo"></picture>

**English** · [Español](README.es.md)

# Atajo writes it. You send it.

Your right hand on the computer. Tell it "remind Grace about her invoice, nicely" and the message comes out written, with what she owes, ready to send. It remembers your prices, your people and your week. For people who sell, see clients or study, no tech skills needed. It's free and runs on Claude, from USD 20 a month. (Atajo is Spanish for "shortcut".)

<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/img/demo-en.jpg"><img src="docs/img/demo-en.webp" width="100%" alt="People ask Emily, a freelance illustrator, for her prices again. Atajo already has the message written: she points her phone's camera at the screen, picks Grace and sends it. Then she asks for a payment reminder in her own words, and the next day Atajo remembers to check in about it."></picture>

<sub>The real page, with sample data and the waiting cut out. The phone is a drawing.</sub>

## What it does for you

- **It writes the message.** The usual prices, the friendly payment reminder, the tricky reply. One click and it's in your email, in WhatsApp or on your phone. If it's for several people, it goes out one by one, each with their name.
- **It remembers.** Your people, your prices and where you left off. If someone doesn't answer, the second message is already written that day.
- **It reads what people send you.** The PDF, the chat, the old Word file, the e-invoice. Even the voice note: on Windows and Linux your own computer writes it down, without sending it anywhere. If something is due tomorrow, it tells you today.
- **It organizes your week.** What's for today, what's due and how far each goal has to go. Point your camera and take the day with you.
- **It works while you're away.** "Every Monday at 8, tell me who owes me": when you open it, it's already written.
- **It finds what doesn't add up.** One appointment on top of another. The same customer on your list twice. The row in your spreadsheet where 8 to 12 is five hours. It shows you before it costs you.
- **It makes the document.** Quotes, contracts and accounts in Word, PDF or Excel, with your name, your logo and your color. Or your essay, in APA format.
- **It learns when you correct it.** "Shorter", "never use emojis": you say it once.
- **Nothing goes out on its own.** Sending, publishing, paying or deleting waits for your yes.

**Does it work?** Four made-up people, ones nobody had seen before the test, used it for a week, each with their own files and their own mess. Out of every 100 things they expected, Claude Code on its own did 83, and with Atajo it did 89. [How it was measured and where it missed](docs/measurements.md).

## Install it

You need a computer and a [paid Claude plan](https://claude.com/pricing), from USD 20 a month: Claude is the AI that reads and writes. Atajo costs nothing.

**On Windows:**

1. [Download Atajo](https://github.com/davidricardobc/atajo/archive/refs/heads/main.zip). It's a zip, about 3 MB.
2. Open it, go into the folder inside and double-click **Atajo**.
3. Press **Install**.

<img src="docs/img/instalar-en.jpg" width="620" alt="The window that installs Atajo: it says what it will add, what the Claude plan costs, and it has one button, Install. Beside it, an example of what you can ask for">

If Windows asks, it's because it came from the internet: choose **More info**, then **Run anyway**. It won't let you, or something fails? [Here's what to do](docs/faq.md#it-wont-install-what-do-i-do).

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

Atajo has no server, and the person who made it sees nothing. Claude does read what it needs to answer you, the same as when you write to it in its app.

Before anything gets published or deleted, or a password file gets opened, Atajo stops and asks you. It helps a lot, but it isn't foolproof: [what it stops and what it doesn't](docs/faq.md#can-it-send-or-publish-something-on-its-own).

## If you code

- **It takes changes all the way to production.** You sign a list and it does them one at a time: it tests them, another agent reviews them, they go up and it checks that the site is still healthy. If one breaks it, it goes back to the previous version, fixes it and tries again. [What you sign and what you can't](docs/faq.md#can-it-take-changes-all-the-way-to-production-without-asking-me-about-each-one).
- **It works in the cloud.** From claude.ai/code or your phone, with your computer off and your things in a private repository on your GitHub. [How to set it up](docs/faq.md#and-with-my-computer-off-or-on-two-computers).
- **You can read all of it.** It's Node and text files, with no dependencies and no server. [How it's built](docs/arquitectura.md), in Spanish.

## Learn more

- [Your first week with Atajo](docs/first-week.md): a short while each day.
- [Questions and answers](docs/faq.md): how much it uses, [why not just Claude or Cowork](docs/faq.md#why-not-just-claude-or-cowork), a new computer or removing it.
- [Everything it can do](docs/skills-en.md), with examples of what to say.
- [How to help](.github/CONTRIBUTING.md). Issues and pull requests in English are welcome.

And if you tell it "show me my network", everything opens in 3D. Click a client to see their documents and the files they show up in. It never shows money or phone numbers, so you can put it on a big screen.

<img src="docs/img/network-example.jpg" alt="Atajo's 3D network with sample data: points of light inside a brain, with the person in the middle and her goals, projects and clients connected" width="100%">

---

Atajo is made by [David Bajonero](https://github.com/davidricardobc). It's open source under the [MIT](LICENSE) license, and it isn't an Anthropic product. [Changes](CHANGELOG.md) · [Credits](docs/creditos.md) (both in Spanish)
