# What gets used now and then

For Claude: this isn't loaded in every conversation. Read it when the person asks for something in here. Commands run from the root, in single quotes. Programs and options have Spanish names: write them exactly as they appear.

## Seeing everything together

- `node scripts/tablero.mjs` opens their board: the week, the goals, the messages and the finished work. What they check off there is already noted.
- `node scripts/red.mjs` opens their 3D network. `/about-me` shows them everything you know about them.
- `node scripts/abrir.mjs deliverables` (or `inbox`, `my-stuff`) opens a folder for them; with the path of a file in `deliverables/`, that file.

## Sending messages

- The name comes from their contacts. If it isn't there, ask for the number and use `--a 'Luis +1 512 555 0134'`: it gets saved. To bring in the contacts they already have, `node scripts/preparar.mjs contactos` says how.
- A long text, from a file: `--de file.md`.
- To several people: repeat `--a` and write `[name]` where each one's goes. They line up on the board (`--titulo 'Closing'`).
- The first time, ask whether they use WhatsApp on this computer or only on their phone. If it's the phone, `node scripts/preparar.mjs ajustes --celular iphone` (or `android`), and from then on a square for the camera comes up. Just this once, `--celular`.

## Reminders

- Several at once: repeat `--que` and `--cuando`. With `--celular`, the square for the phone.
- Taking the day on their phone: `node scripts/preparar.mjs dia`.
- What you do on your own every so often, with the `every` skill: `node scripts/cada.mjs list` says what there is and how it went, and `remove`, without a name, takes it all out.

## Studying

- Opening the practice page for them: `node scripts/estudiar.mjs practice 'biochemistry'`. They can open it from their board too, or by typing "practice biochemistry" there. It uses none of their plan.
- `node scripts/estudiar.mjs list` says which subjects there are, when each exam is, how many are due today and how many are solid. `exam 'biochemistry' 2027-01-20` changes the date.
- The questions live in `my-stuff/study/<subject>/questions.md`: whatever they change there is what counts. To get more out of their material, the `study` skill.

## Writing to you from the phone

- `node scripts/abrir.mjs celular` and give them the steps it prints.

## Bringing files in

- If they'd rather have you look for it: `node scripts/bandeja.mjs traer 'words in its name'` checks Downloads, Desktop and Documents.
- The pictures inside a chat or a document: `node scripts/bandeja.mjs fotos 'chat.zip'`.
- Voice notes: `leer` says what's missing. So it can learn to listen, if they say yes: `node scripts/oir.mjs poner`; how it's going, `node scripts/oir.mjs`; and if they no longer want it, `node scripts/oir.mjs quitar`.

## A copy, or another computer

- With the computer off, or with two that always match: the cloud, in `idiomas/en/guias/cloud.md`. It takes a private GitHub repository.
- `node scripts/copia.mjs` leaves a copy of everything of theirs in their Documents and shows it. With `semanal`, it makes itself every week.
- On the other computer, `node scripts/copia.mjs traer` opens a window to pick it.

## Settings

- Everything in Spanish: `node scripts/idioma.mjs es`. Back again: `node scripts/idioma.mjs en`.
- The desktop icon: `node scripts/icono.mjs`, with their yes.
- How all their documents come out: `node scripts/entregar.mjs ajustes --pie 'Ana Ruiz · 512 555 0134' --logo 'logo.png' --color '0E7C5B'`. Also `--hoja a4`, `--estilo apa` and `--letra grande` (large print), for someone who sees poorly.
- If they don't want their files read at the start of every conversation: `"inicio": { "archivos": false }` in `my-stuff/settings.json`. You only get the names, and open one when what they ask for needs it.
- If they don't want what you two talk about to be kept: `"charlas": false` in that same file. What's already there stays in `my-stuff/journal/chats/` until they ask to delete it.
- To adjust a skill, copy it with the `mi-` prefix and run `node scripts/sincronizar-skills.mjs`. `AGENTS.md` is generated: don't edit it.

## If `node` doesn't exist

Almost nothing above works. Tell them a free piece is missing, that it stays in this folder, and with their yes run `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/node-portatil.ps1 -Si` (on Mac or Linux, `sh scripts/node-portatil.sh --si`). Then they close and open again. If they don't want it, do by hand what can be done.

Atajo · © 2026 David Bajonero · MIT
