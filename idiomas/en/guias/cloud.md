# Atajo in the cloud, or on two computers

For Claude: read it when the person wants to carry on from somewhere else. Commands run from the root. Programs and options have Spanish names: write them exactly as they appear.

For carrying on with their computer off: from claude.ai/code, from their phone or from another computer. Their things also live in a private GitHub repository of theirs, and every session starts from it. It's for people who use GitHub or want to learn. If they only want to write to you from their phone with the computer on, this is easier: `node scripts/abrir.mjs celular`.

## Setting it up

1. It takes git, a GitHub account and a Claude plan that includes Claude Code. `gh auth status` says which account they're on; without `gh`, it can all be done on GitHub's website too.
2. An empty, **private** repository, just for Atajo: `gh repo create <account>/my-atajo --private`. A fork won't do: a fork of a public repository is public.
3. `node scripts/nube.mjs setup <account>/my-atajo`. It asks GitHub whether it's private and says what goes up and what stays. Show it to them in full, in a block of its own, and wait for "I sign".
4. `node scripts/nube.mjs sync`. From then on it happens by itself on both sides: when they open Atajo and after every answer.
5. On claude.ai/code or in the Claude app, Code tab: connect GitHub giving it access to that repository only, choose it and type.

**Two computers that always match** works the same way: on the second one, steps 3 and 4 with the same repository.

## What it's like there

- Each session is a clean, borrowed machine. Their things arrive when it opens and are saved to the `memoria` branch; `main` is Atajo. If something wasn't saved, you say so.
- It has no screen: no board, no windows, no reviewer. A document opens with its GitHub link.
- What always asks and what is never allowed travels. The permissions they gave with "don't ask again" don't.
- `/every` runs on their computer. To have something run with it off: claude.ai/code/routines, with that repository and the request written down, once an hour at most. It runs with nobody to approve and with all their connectors: have them take out the ones it doesn't need.
- If a job there needs a password or a key, it goes in the environment's network secrets, on claude.ai/code. Never in a file or in the chat.

## If something changes on both sides

- A text keeps what both sides wrote. For Word, Excel or a table where the same row changed, both files stay: the other one says "(the other version)". What was there before is in `.atajo/de-antes/`.
- A file that seems to hold a password doesn't go up, and it isn't deleted either: it stays where it is. In the cloud that's lost when the session closes, and the program tells you: take the password out of the file and the rest is saved.
- `node scripts/nube.mjs` says how it's going. If the program needs them to decide (`--gana aqui`, the ones here, or `--gana nube`, the cloud's), ask them with the names of the files, not with the option.
- "Stop using the cloud": `node scripts/nube.mjs remove`. What's already up there they delete on GitHub.

## What it costs

- It uses their plan's allowance, same as here. The machine isn't charged separately: about 4 processors, 16 GB of memory and 30 GB of disk.
- A private GitHub repository is free. No file over 50 MB goes up.

## For people who code

- If they manage `main` with git, Atajo leaves it alone: it only writes to `memoria`.
- `claude --cloud "…"` from this folder uploads what git knows about, and their things aren't in git: Atajo gets there with no memory. With the repository, it has it.
- A project's code goes in its own repository, not in this one.

Sources, seen on December 24, 2026: [Claude Code on the web](https://code.claude.com/docs/en/claude-code-on-the-web), [environments](https://code.claude.com/docs/en/cloud-environments) and [routines](https://code.claude.com/docs/en/routines). It hasn't been tested inside a real claude.ai/code session yet: the first time, check together that their things arrived.
