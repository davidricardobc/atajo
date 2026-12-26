# Questions and answers

Would you rather ask Atajo? Write your question to it: it knows about this too.

- [Before you start](#before-you-start)
- [Your data](#your-data)
- [Everyday use](#everyday-use)
- [Update it, move it or remove it](#update-it-move-it-or-remove-it)
- [If something goes wrong](#if-something-goes-wrong)

## Before you start

### How much does it cost?

Atajo is free. What you pay for is your [Claude plan](https://claude.com/pricing): Pro, from USD 20 a month, or a bigger one. Claude's free plan doesn't include Claude Code, the program Atajo runs on ([source](https://code.claude.com/docs/en/setup)).

### Do I need to know how to code?

No. You write on a page and it answers right there. The Claude Code console stays tucked away and you hardly ever see it.

### Is it any use if I don't have a business?

Yes. Your goals can be about school, work or home. The part about clients doesn't show up if you have none.

### Why not just Claude, or Cowork?

Both are very good, and you can use them along with Atajo. Cowork comes with your plan, connects to your email and keeps working with your computer off.

Choose Atajo if you want to:

- **Start without setting anything up.** Four questions and your week is ready.
- **Keep what's yours.** What it knows about you lives in files on your computer: you open them, fix them and take them with you.
- **Make the last click.** It leaves everything written and you decide what goes out.
- **Be understood the first time.** With eight made-up people nobody had seen and the same questions, Atajo had fewer than half the misses of Claude Code on its own: 32 against 69, out of 495 things they expected. And it took a third of the words. [This is how it was measured](measurements.md). It hasn't been compared with Cowork.

### Which computers does it run on?

Windows 10 or 11, Mac (macOS 13 or newer) or Linux. It needs Claude Code 2.1.139 or newer, and Node. If they're missing, the installer offers to add them, without administrator permission. Node stays inside Atajo's folder.

### What does it install?

The `atajo` folder, inside your user folder, and its icon on your desktop. If you didn't have Claude Code, it also runs Anthropic's [official installer](https://code.claude.com/docs/en/setup). Nothing asks for administrator permission.

### It won't install. What do I do?

Most of the time, another double-click on **Atajo** fixes it: it finishes whatever was missing.

| What you see | What to do |
|---|---|
| Windows says it protected your PC, or asks if you trust it | It came from the internet, not from a store. Choose **More info**, then **Run anyway**. |
| Windows blocks it with no way around | Some Windows 11 computers won't open programs downloaded from the internet ([Microsoft explains](https://support.microsoft.com/en-us/topic/smart-app-control-has-blocked-an-app-with-a-dangerous-file-extension-60343058-66f2-4548-b978-e484e13abe89)). Use [the command](#what-if-id-rather-paste-a-command). |
| "Claude Code is missing" | It's usually the internet. Try another network, like your phone's. A work computer may have it blocked: ask whoever looks after it. |
| It won't let you sign in | Claude Code needs a [paid plan](https://claude.com/pricing). If you have two accounts, use the one you pay for. |
| "The disk is full" | It needs 1 GB free while it installs. Afterwards it uses less than half of that. |
| A black window that closes by itself | Right-click the zip, choose **Extract All**, and double-click **Atajo** in the new folder. |
| The icon doesn't open anything | Go to the `atajo` folder, inside your user folder, and double-click **Atajo**. |

Still stuck? In the window, press **Copy the details**: they say which step it stopped at, and your files aren't included. Paste them into [Claude](https://claude.ai), where you already have an account, and ask what to do. And if you'd like it fixed for everyone, [paste them here too](https://github.com/davidricardobc/atajo/issues/new) (it takes a GitHub account).

### What if I'd rather paste a command?

On Windows, press the Windows key, type `powershell` and press Enter. Paste this and press Enter at each question:

```powershell
$env:ATAJO_IDIOMA='en'; irm https://raw.githubusercontent.com/davidricardobc/atajo/main/scripts/instalar.ps1 | iex
```

Rather not type commands on Mac or Linux? Open the folder with the [Claude desktop app](https://code.claude.com/docs/en/desktop-quickstart) or VS Code and type "let's start".

### I code. Does it go inside my repository?

No. Atajo lives in its own folder and works on the projects you point it to: "my API is in `~/code/appointments-api`". In your repository you'll find only its commits and the `atajo/…` branches. The list you signed, the reviews and the log stay in Atajo's folder.

Would you rather clone it than run an installer?

```bash
git clone https://github.com/davidricardobc/atajo
cd atajo
node scripts/idioma.mjs en
claude
```

It comes in Spanish, and the third line puts it in English. Before the last one you can read [`.claude/settings.json`](../.claude/settings.json): it says which program runs, and when. To update it, go back with `node scripts/idioma.mjs es`, run `git pull` and switch again.

### A window comes up the first time. What do I do?

It's Claude Code, the program Atajo runs on. It happens only once, and Atajo's page tells you the same things you see here. **Press Enter on each screen, except the last:**

1. **"Choose the text style"**: the colors. Enter.
2. **"Select login method"**: your Claude account. Press Enter and your browser opens: sign in and authorize. Back in that window, press Enter again.
3. **"Security notes"**: Enter.
4. **"Trust this folder?"**: whether you trust Atajo's programs. It comes up with "No" selected: press the down arrow ↓ until "Yes" is selected, then Enter. That yes turns on the kit's permissions.

If you signed in while installing, the second one doesn't show. If you already used Claude Code, you only see the last one. If the window closes, "No" was selected: open it again from the page.

### Does it speak Spanish too?

Yes, all of it. Atajo was born in Spanish. On the first day there's a button at the top right; later, tell it "cambia a español". What you wrote isn't translated or touched.

## Your data

### What leaves my computer?

What Claude reads to answer you, the same as in any conversation with Claude. Atajo has no server and no accounts, and the person who made it receives nothing.

To answer you right away, at the start of each conversation Claude reads the short files in your three folders, and only a line about what's in each long one. It never opens files named like passwords. If there's one you don't want it to read, tell it "don't read expenses.csv", or click it on the "what do you know about me?" page, which lists them all with what it reads from each. And if you'd rather it read none of them until you ask, tell it "don't read my files when you start".

### Does Anthropic train on my data?

That depends on a switch in your Claude account. Check it at [claude.ai/settings/data-privacy-controls](https://claude.ai/settings/data-privacy-controls). Atajo's page explains it under "Your privacy", at the top.

### What does it keep about me, and how do I delete it?

Ask it "what do you know about me?" and a page opens with everything: your profile, your rules and even the notes Claude Code takes on its own. You fix, pause or delete with a click. It doesn't touch your journal, which is your own file, or the conversations Claude Code keeps on your computer for about 30 days.

### Does it remember what we talked about last week?

Yes. What you tell it and what it answers stay in `my-stuff/journal/chats`, one file a month. Ask "what did I quote the lady with the dog?" and it looks there, even if nobody wrote it down. You can find it yourself in "Your files" too. If something shouldn't stay, say "don't save this" in that same message, or delete the line later. And if you'd rather it kept none of it, tell it "don't keep what we talk about".

### Can it send or publish something on its own?

It's built not to: it writes the message, opens your email or WhatsApp with the text in place, and you press send. There's also a guard that asks before the usual commands to publish, delete or upload files. It's a safety net, not a guarantee: a command written another way can get through. What gets past it is [written down](architecture.md#what-it-does-not-do-and-what-gets-past-it).

If you write code and want it to go live on its own, that's yours to choose: it's the next question.

### Can it take changes all the way to production without asking me about each one?

Yes, if you sign for it. Say "take it all the way to production" and it shows you a closed list: which changes, in which project, how they're tested, how it knows the site is healthy and until when it holds. You type "I sign" and it starts.

It makes them and tests them, another agent that didn't see how they were made reviews each one, and, if you give it a copy of your site, they're rehearsed there. They ship together, up to five at a time, each in its own commit so any one can be taken out alone. If something goes wrong, it goes wrong on the copy: Atajo finds which one it was, fixes it and rehearses again, and after the third time it sets that change aside. The others don't wait for it. Only what passed goes up, and then it checks that your site is still healthy. When it only changes a few words, like your opening hours, whoever changed them reads them again, without spending on another agent. If you work with other people, each change arrives as a PR and a person merges it. Type "stop" and it stops; "go on" and it continues. If Claude Code asks for a permission and you're not there, it waits three minutes, writes it down and goes on with the rest.

It doesn't pay, read keys or write to your clients, not even with your signature. Deleting data waits for a separate yes. It needs a project in git, with tests and an address that answers: if something's missing, it helps you put it in. Without a copy to rehearse on, each change goes straight to production, and the list says so before you sign. And it's at your own risk: a copy and a site that answer aren't proof that everything on them is right.

### What about my clients' data?

It stays on your computer, in `my-stuff/clients`. If you keep other people's data, you have duties toward them: `/security-check` has a checklist based on Colombian law (1581), which is a good start anywhere. It isn't legal advice; check with a lawyer where you live.

## Everyday use

### What can I ask for?

What you'd ask someone who helps you: "write to the bakery that I'll send the invoice Tuesday", "make me the quote", "how much did I sell in November?" and drop in the Excel file. There are examples in [everything it can do](skills-en.md).

### Can I write to several people at once?

Yes, and each one gets their own, with their name. Open a ready message and press "Send it to several people", or just say it: "tell Ana, Luis and Grace that we're closed on Saturday". Atajo opens the chats one by one, and you press send. If you stop halfway, you pick up later where you were.

### Can it do something on its own every week?

Yes. Tell it "every Monday at 8, tell me who owes me". It does it once so you can see how it looks, you correct it and type "I sign". From then on it runs at that time, even if Atajo isn't open, and the first thing you see when you open is what it found.

It prepares and leaves it written. Sending, paying, publishing and deleting still wait for your yes; and if something asks for a permission, it skips it and tells you. It doesn't run while the computer is off: the job runs when you turn the computer on.

Each time uses your plan, just as if you asked for it: in our tests, between 8 and 33 cents at pay-per-use prices. It stops if it's about to use too much, and pauses if it fails three times in a row or if you go almost a week without opening it. Further down Atajo's page is everything that's scheduled, with a button to pause it or take it out.

And if you don't know what to ask for, say "every Monday, surprise me": it looks for something bigger for one of your goals and leaves the first piece done. In one test, it showed a man who chairs his building's owners' association, from the building's own books, that the payment schedule for the elevator would leave them overdrawn in January, and left him the email to change it.

### Can I use it from my phone?

Yes, in three ways:

- **Take your day with you.** Press "Send my day to my phone" and point your camera at the square. WhatsApp or your email opens with what's for today, to keep in your own chat.
- **Send one message.** The phone button next to each ready message does the same with that one.
- **Write to it from anywhere.** At the bottom of "Send my day to my phone" there's "Write to Atajo from your phone (more steps)". Your computer answers, so it has to be on.

### And with my computer off, or on two computers?

Yes, if you use GitHub. Tell it "I want to use Atajo in the cloud": your things are also kept in a private repository of yours, and from there you open it on claude.ai/code, on your phone or on another computer. What you do on one side reaches the other.

- **You sign it.** First it tells you where your things go, what goes up and who can see it. Files with passwords don't go up.
- **Only to a private one.** It asks GitHub every time. If you make it public one day, nothing else goes up and it tells you.
- **No separate charge:** it uses your Claude plan's allowance, same as on your computer.
- **It's new.** It's been tested with test repositories on Windows and Ubuntu, and not yet inside a real claude.ai/code session.

The steps are in [idiomas/en/guias/cloud.md](../idiomas/en/guias/cloud.md).

### How do I give it a file?

Drag it onto the page or drop it in the `inbox` folder. With nothing to install, it reads:

- Word, Excel and PowerPoint, today's and the old ones (`.doc`, `.xls`, `.ppt`). Also OpenOffice, PDF and photos, even the ones a scanner saves.
- Voice notes from WhatsApp or your recorder, and what's said in a video (after one free download, on Windows and Linux). See [how it learns to listen](#can-it-listen-to-my-voice-notes).
- A saved email with its attachments: the `.eml` Gmail gives you with "Download message", or the `.msg` you get by dragging it out of Outlook.
- The e-invoice that comes as `.xml` or `.zip`: who it's from, how much and when it's due. European UBL invoices, and those of Colombia, Mexico, Peru, Ecuador, Chile, Costa Rica, Guatemala, Paraguay and Spain.
- Exported WhatsApp chats, calendar appointments (`.ics`) and the contacts from your phone (`.vcf`).

Whatever is due today or tomorrow shows up on the page, even if you haven't opened the file. If it can't open something, it tells you how to convert it.

### My bank statement asks for a password. Can it open it?

Yes. Ask about it and a window comes up on your computer so you can type it. The password doesn't go through Claude and it isn't saved. Claude does read what the PDF says, and you won't be asked again for about twelve hours.

### Can it listen to my voice notes?

Yes, on Windows and Linux. Drop the note in the `inbox` and ask it to read it: it gets written down next to it, in a `.txt`. The first time it asks whether you want it to learn: it downloads a free 365 MB program, once.

Your computer does the work, so the audio never leaves it. Claude does read what got written down, like any other file of yours. On a 2020 laptop, a 20-second note takes 6 to 10 seconds. In 40 recordings of people from Latin America it got 4 words in 100 wrong, nearly always foreign names: if there's an important figure, listen to it yourself too.

Don't want to download anything, or on a Mac? Let the phone write it: in WhatsApp, press and hold the note and tap "Transcribe". If you don't see it, turn it on in Settings, Chats, "Voice message transcripts". To have Atajo remove its program, tell it "I don't want you to listen anymore".

### My iPhone photo won't open. What do I do?

An iPhone saves photos in a format (HEIC) that many Windows computers can't open. Send it to yourself on WhatsApp and drop that one in: it arrives as a JPG. So the next ones come out right, on the iPhone go to Settings, Camera, Formats and choose "Most Compatible".

### Where do the documents go?

In `deliverables`, with a name you can send: "Quote - Clear Optics.pdf". Only the latest version stays in view; older ones move to `deliverables/previous`.

### Can I add my logo and my color?

Yes. Leave the logo in `inbox` and tell it "put my logo and my brand's blue on my documents". It stays for every one from then on. Your name and the date are already at the bottom.

### Does it use a lot of my plan?

About the same as Claude Code on its own: 8% more in a week of testing. It reads more, because it looks at what's yours before answering, and it writes a third less. Checking something off, sending a ready message or opening the page uses nothing. [The numbers and their limits](measurements.md).

Is the $20 plan enough? Anthropic doesn't say how many messages fit. This helps you estimate: each person's week in that test, about 17 messages, would cost close to $1 at pay-per-use prices.

### What if I want it to think harder?

Say so in the message: "think hard about this". It takes a few more seconds and goes deeper on that one. Quotes, security checks and audits already work that way. If you want it for everything, tell it "always think harder".

### What happens if I close everything?

Nothing is lost. Each step is written down as it happens, and when you open it, it tells you where you were.

### How do I change the way it talks to me?

Tell it: "shorter", "explain it with examples", "never use emojis". It offers to save that as a rule, with your yes.

## Update it, move it or remove it

### How do I update it?

On Windows, download the new zip and double-click **Atajo**: it offers to update the one you have. On Mac or Linux, run the install command again. Your things aren't touched and it stays in the language you chose. If you had changed something in the program, your version is set aside and it tells you where.

### Can I move the folder?

Yes. Close Atajo, move it and open it once from there: the desktop icon fixes itself.

### How do I move to another computer?

Ask it "make me a backup of everything": you get a single file in your Documents. On the other computer, install Atajo and tell it "bring my backup". You can also let it make one every week. If you had something scheduled, it offers to set it up there and you sign it again.

### How do I bring over what ChatGPT or Gemini know about me?

Tell it just like that and it guides you. It works the other way too: it puts what Atajo knows into a text you can paste over there.

### How do I remove it?

1. Ask it "make me a backup of everything": it goes to Documents, in Atajo backups. If you don't want to keep anything, skip this step and delete the ones you have.
2. If you left something scheduled, tell it "take out everything that's scheduled".
3. On the page, under the greeting or the box where you type, open **Your privacy** and press **Delete our conversations**. That includes the copy of them Claude Code keeps on its own.
4. Delete the icon from your desktop and from the Start menu.
5. Restart the computer, so nothing stays open.
6. Delete the `atajo` folder: `inbox`, `deliverables` and `my-stuff` go with it.

Claude Code stays: it's a separate program. What already reached Anthropic gets deleted by Anthropic: after 30 days, or up to five years if you let it learn from your conversations. If Atajo downloaded Node, one line stays in your user path and does nothing. If you added the plugins, remove them with `/plugin`.

### Can I change things in it?

Yes. Your rules and preferences live in `my-stuff`, and updates never touch them. If you create a skill, a script or a template, start its name with `mi-` and it's safe too. Don't edit the program's own files: your change would be left out of the next version.

## If something goes wrong

### Something looks off

Write "help me fix Atajo". If it won't open, run the installer again.

### I can't find the program in the folder

It's hidden so you only see what's yours. On Windows: View, Show, Hidden items. On a Mac: Command, Shift and period.

### The icon isn't there

Ask it "put the icon on my desktop". On Windows the `Atajo` file in the folder works too.

### Does it work with Codex?

It comes with `AGENTS.md` and a copy of the skills in `.agents/skills/`. You don't get the automatic parts or the page, and you pick up with `/pickup`.

### Where do I report a problem or an idea?

On [GitHub](https://github.com/davidricardobc/atajo/issues). Take out your data and your clients' first: anyone can see it there.

[Back to the start](../README.md)
