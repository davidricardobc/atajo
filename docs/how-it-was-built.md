# How this was built

[Léelo en español](como-se-hizo.md)

One person made Atajo, with Claude Code. This page says who did what, so you don't have to guess.

## Who wrote the code

Claude did, nearly all of it, and every commit says so in its last line. David Bajonero decided what it had to do, what it must never do and when it was done. He worked in one long conversation, not in an editor.

He hasn't read all of it, and neither has any other person: it's over 50,000 lines, tests aside. That is why so much of the work went into checks that don't depend on trusting whoever wrote the code, and the rest of this page is about those.

Version 1.0.0 went up as a single commit, so its steps aren't public. From 1.1.0 on, the history is the real one, commit by commit.

## What David decided

- **When a change fails, fix it and try again.** The first design took a bad change back and stopped to wait. He turned it around: the change goes back to Claude with what the copy answered, it gets three tries, and the rest of the list keeps moving.
- **Some things can't be signed for.** Paying, reading keys and writing to a customer stay with the person, whatever the list says. Deleting data waits for its own yes. Writing to your own team can be signed for, because that's where questions get solved.
- **Production is healthy before, during and after.** That is where the rehearsal on a copy came from: whatever fails has to fail there.
- **One Atajo, not two.** There is no edition for engineers. Someone who starts with their invoices has the road to production already there, for the day they want it.
- **89 against 83 doesn't go on the front page.** That was the score of 1.0 against Claude Code on its own, out of 100. He took it down because a gap that small isn't a reason to switch. It stays in [the measurements](measurements.md).
- **An opportunity, not pressure.** Atajo can suggest a bigger goal. It doesn't chase you with it.

## How it was checked

- **The exams were written by others.** Separate Claude agents that had never seen Atajo wrote the cases and what a good answer must do, before anything ran. A case that has been used is marked as used, and what gets built after it is measured on new ones.
- **Whoever grades doesn't know whose answer it is.** The graders are also Claude. The answers from [the comparison with fourteen people](https://github.com/davidricardobc/atajo/tree/evidencia) are public, so you can grade those again.
- **The code that ships changes is tested against a small shop** with its own git remote, web server and copy, and the tests hand it bad changes on purpose.
- **Splitting the guard didn't change an answer.** It was one file of 1,400 lines and now it's eight. The old one and the new one got the same questions, 16,192 commands from real work among them, and their answers were compared word by word: 123,510 comparisons, no differences.
- **Two more agents read all of it cold,** one as the engineer who would interview David and one as the person who would sign the offer. This page exists because both asked for it.

No person outside the project has reviewed the code yet, and nobody independent has done a security review. If you do either one, [open an issue](https://github.com/davidricardobc/atajo/issues).

## What went wrong on the way

- **It skipped its own signature, seven times.** In the first tests it shipped without showing the list to sign in five projects out of six: they go live with a script of their own, and the guard only knew the usual tools. Then once because it didn't recognize a goodbye, and once because a phrase wasn't on its list. The last fix stopped reading phrases. Even so, once it asked for a plain permission instead of showing the list, because it took two changes for one. Now the guard tells it to count them first.
- **The reviewer saw a problem and nobody told the owner.** In the nursery exam, pressing Enter no longer placed the order. The reviewer wrote it down as a side note and the change went out. Now that kind of problem sends the change back, and what doesn't stop a change is told at the end.
- **The guard got in the way.** Replayed against 16,192 commands from real work, version 0.5.1 blocked 500. Most of them had a harmless `*` that it took for a key file. The same commands now get 60 blocks.

[How each one was measured](measurements.md), and the ones that aren't fixed.

## What comes next

- Reading and writing documents takes up a good part of the code and deserves a package of its own.
- The pull request mode needs a real organization on GitHub, with protected branches and people who say no.

[How it's built](architecture.md) has the design, with what each decision costs. If you're hiring: [what David has shipped and what he hasn't](https://davidbajonero.com/hire/).
