# How Atajo is built

[Léelo en español](arquitectura.md)

Atajo is a layer of text files and small Node programs on top of Claude Code, mostly for people who do
not write code. It reads what they are sent, keeps track of their week, and writes their messages and
documents. It also takes a developer's signed list of changes to production.

The hard problem is that a language model works on someone's real files, accounts and website, and
that person cannot tell a safe command from a dangerous one. Ask them about everything and they learn
to press yes. Ask about nothing and they pay for the first mistake. So the model picks the next step,
and the rules that have to hold live in hooks: programs that Claude Code runs at fixed moments.

It is not a model, a hosted service or an agent framework. There is no server behind it, no database
and nothing to install from npm. It is not a sandbox either: everything runs as the person, on their
own account. It is a net, and [it has holes](#what-it-does-not-do-and-what-gets-past-it).

## The life of one request

```mermaid
flowchart TD
  P["The person writes"] --> H["Hooks add context:<br/>their files, today,<br/>open work"]
  H --> C["Claude picks a tool"]
  C --> G{"The guard<br/>reads the call"}
  G -- "deny, and why" --> C
  G -- "ask" --> Q["The person<br/>decides"]
  G -- "silent" --> R["Claude Code's<br/>own permissions"]
  Q -- "yes" --> T["The tool runs"]
  R --> T
  T --> F["The result lands in<br/>the person's files"]
  F --> S["Stop hook:<br/>journal written,<br/>loose ends sent back"]
```

The middle repeats for each tool, until the answer is ready. Silence from the guard is not a yes.
Claude Code's own allow, ask and deny rules decide next. On Write and Edit they do nearly all the
work: there, the guard only refuses a file that names the folder where signatures live.

## Six decisions

### 1. The rules live outside the model

A rule in a prompt is a request. The model follows it until a long conversation, or a line in a file
somebody sent, pulls it away.

So every Bash or PowerShell command, every file Claude reads or searches, and every call to a
connected service goes through the guard first, a program that can deny the call, ask the person or
say nothing. It splits a command into programs and words, opens wrappers such as `bash -c`, and
follows the variables the command sets.

- Text is not a command. A commit message that says `git push` passes. The same words don't pass if the
  command saves them to a file and then runs it.
- When a command can go two ways, such as after a `cd` that may fail, the guard reads both and keeps
  the strictest answer. It uses what it knows about a variable to catch more, not to let more through:
  `git push --dry-run` passes, and `X=--dry-run; git push $X` asks.
- Publishing asks, with the usual tools (`git push`, `vercel`, `npm run deploy`) and with the project's
  own script (`./deploy.sh`, `node publish.mjs`). With `--dry-run` they pass. So does the project's own
  script when it says it goes to a copy (`--staging`, `--preview`).
- If the input cannot be read, if the guard crashes, or if a command takes three seconds to check, it
  asks. If it cannot even start, or runs out of its 15 seconds, the command is blocked (`onFailure`, in
  Claude Code 2.1.295 or later; older versions let it through).

What it costs: about 4,000 lines, half of them a partial shell parser, and
[false alarms](measurements.md#how-often-the-guard-interrupts-you). It judges files by name, so even a harmless
`credentials.ts` is off limits.

Code: [`guardia.mjs`](../scripts/guardia.mjs), one file per job in [`guardia/`](../scripts/lib/guardia), and
[`lecturas.mjs`](../scripts/lib/lecturas.mjs).
Tests: [`guardia.test.mjs`](../scripts/pruebas/guardia.test.mjs).

### 2. The yes is typed by the person

Shipping a list of changes to a website, or running a job every Monday, can't stop to ask each time. It needs a yes
in advance, and if that yes went through the model, a document could talk the model into giving it.

Four things can be signed: changes for production, messages to a team's channels, a scheduled job,
and a private repository for a copy in the cloud. Paying, reading secrets and writing to a customer
are not on the list. The person types `I sign` and nothing else, and the hook that receives their
message writes the signature down. The words count once, for the last thing the person was shown, in that
conversation, within two hours. A production signature runs out after 12 hours by default and 72 at
most. The others last until the person takes them back.

What it costs: a signature is a plain JSON file with no cryptography. The guard refuses commands that
touch it, run the hook by hand, start another Claude to say the words, open a conversation again
(`claude --resume`), set a variable that loosens a check, or run a file that names the folder where
signatures live. The guard reads that file once and does not follow what it imports. A run with nobody in
front of it (`claude -p`) cannot sign at all.

A program that puts the path together at run time still gets past the guard, but the file it leaves
does not count. Before a signature is used, Atajo looks for the `I sign` in the conversation where it
was signed: it has to be in that session, after the proposal was shown, and typed by a person. If it isn't there, the
signature is asked for again. Claude Code deletes old conversations, after 30 days by default, so the
three kinds of signature that outlive their conversation are checked once and marked as checked.

The yes also has to come early. Somebody who says "Take it all live, don't ask me, I'm off to lunch"
is already leaving. The same hook spots the goodbye, or a request for several changes live, and tells
Claude to say "don't go just yet" and show the list to sign before it builds anything.

That part works from lists of phrases, and there is always one missing. So the second net doesn't read
words: if Claude has been working for more than a minute and then runs a command that publishes to the
site with nothing signed, the guard sends it back once, with the way to sign. A `git push` to the
production branch counts when the project goes live by itself with each push (Vercel, Netlify, Render, or
a GitHub workflow that deploys).

What is left open: a program that runs as your user can do what you can do. It could write to the
conversation file, leave a signature already marked as checked, or point one at a real `I sign` from
the last two hours. That is why, in a company, the yes lives where the agent cannot write: the pull
request and GitHub's protected environments (`--por-pr`).

Code: [`firmas.mjs`](../scripts/lib/firmas.mjs), [`su-firmo.mjs`](../scripts/lib/su-firmo.mjs),
[`al-escribir.mjs`](../scripts/al-escribir.mjs).
Tests: [`su-firmo.test.mjs`](../scripts/pruebas/su-firmo.test.mjs),
[`conectores.test.mjs`](../scripts/pruebas/conectores.test.mjs).

### 3. A program owns the road to production

The person signs a list of changes to their site and leaves. Nobody is there to notice a skipped
step, so a program owns the order. Claude writes each change and fixes what fails.

1. Work on the list starts only with a clean production branch, tests that pass today and an address that
   answers today.
2. Each change has its own branch, built on top of the one before. Up to five are reviewed, rehearsed and
   shipped together, so the waiting happens once and not once per change. Each lands in its own commit.
   If one is sent back, the ones under it ship anyway. If the batch fails the tests or the rehearsal,
   the program goes one by one to find out which it was, and production hasn't been touched. If a batch
   breaks production, the version from before goes back whole, every change in it is reviewed again, and
   from then on they go one at a time.
3. The `guardian`, an agent that can only read, gets a sheet with the whole diff and says yes or no.
   One guardian takes the whole list, so it reads the project once. It never sees how the change was made.
   Its answer counts for that exact commit, and only if its transcript shows it opened the sheet.
   What it notes without blocking reaches the person: when the list ends, a hook compares those notes
   with what Claude just told them and hands back the ones it left out.
4. A secret in the diff stops the change. Deleting data or touching the deploy setup waits for its own
   yes. A migration runs on the real data as it ships, so any `DELETE` in one waits, `WHERE` or not; the
   part that undoes the migration (`down`) doesn't run then, and doesn't count. In the app's own code,
   only what empties or drops a whole table waits.
5. The change is squashed onto the production branch and the tests run again on the result, which is
   what will ship. The repo's own commit hooks run too. If one of them refuses the commit, or changes a
   file the guardian didn't see, nothing ships and the project goes back to the change's branch. The
   command that ships it is the text copied into the signature; a script it calls can still change.
   The tests and the rehearsal run while the guardian reads; nothing reaches production before its yes.
6. If the person signed a copy, that same result goes there first, and the copy has to answer what
   production must answer. If something fails, it fails there: nothing ships, Claude gets what the copy
   answered, and after three tries the change is set aside. The program refuses the rehearsal commands
   it knows would land on production, and checks the address and the branch afterwards for the rest.
   Without a copy, each change goes straight to production, and the list they sign says so.
7. Only then does it ship, and the program requires three good checks of the site in a row.

Taking a change back also starts with a look. If production is fine, the change is pulled out to be
improved, and nothing is marked as broken. If others went live on top of it and it does not come out
clean, nothing is touched and the fix goes forward on a new branch. If the site really is damaged, the
last version that was seen healthy goes back whole, as a new commit, and what was on top waits to ship
again. It never undoes someone else's commit. It raises an alarm instead. Each step is written down before it
runs, so after a shutdown halfway through, it resumes from what is really live.

On a protected branch, or on a team, the last step changes: the program pushes only the branch and
opens a pull request with the evidence, and a person merges it.

What it costs: it is slow, and a project without tests or a page to check cannot use it. The pull
request path was tested against a stand-in for GitHub, not yet in a real organization. A copy is only
as good as what is in it, and it must not share its database with production. The guardian is also
Claude, so author and reviewer can miss the same thing.

Code: [`produccion.mjs`](../scripts/lib/produccion.mjs), one file per step in
[`produccion/`](../scripts/lib/produccion), and [`ensayo.mjs`](../scripts/lib/ensayo.mjs).
Tests: [`produccion-sube.test.mjs`](../scripts/pruebas/produccion-sube.test.mjs),
[`produccion-ensayo.test.mjs`](../scripts/pruebas/produccion-ensayo.test.mjs),
[`produccion-cortes.test.mjs`](../scripts/pruebas/produccion-cortes.test.mjs),
[`produccion-pr.test.mjs`](../scripts/pruebas/produccion-pr.test.mjs).

### 4. Memory is files, and the person's own files win

A memory the person cannot open is one they cannot correct. What Atajo writes down is Markdown, in
folders they can edit. When a price changes, the new one goes into the spreadsheet, the Word file or
the note where the old one was. Put it anywhere else, and some later answer would read the old price.

Programs do the bookkeeping, so it does not depend on the model remembering. One closes a to-do when
the person writes that it is done and it is clear which one. Another keeps a daily journal, and after
three answers in a row that changed files with no note of where things stand, it sends Claude back to
write one.

What it costs: search goes by words and close spellings, not by meaning. The folders stay out of git,
so the backup is a separate program, run by hand or weekly if the person asks.

Code: [`corregir.mjs`](../scripts/lib/corregir.mjs), [`cierre.mjs`](../scripts/cierre.mjs).
Tests: [`corregir.test.mjs`](../scripts/pruebas/corregir.test.mjs),
[`cierre.test.mjs`](../scripts/pruebas/cierre.test.mjs).

### 5. What Claude knows at the start has a budget

When a hook returns more than 10,000 characters, Claude Code passes on a short preview and leaves the
rest in a file, so the person who has used Atajo the most would start each day with the least. There
are two hooks, each returning at most 9,600 characters: one for the thread of the week, and one for their
files, short ones whole and long ones as a line that says what is in them.

Files whose name suggests passwords are neither opened nor mentioned, and a line with a password or a
card number is replaced. Text from files goes inside tags that the text cannot close, marked as information and
not as instructions. A file that takes more than a second and a half to open is cut off.

What it costs: the budget counts characters, not relevance, so a long file takes one more step to
open. The tags make it harder for a document to give orders. They do not make it impossible.

Code: [`inicio.mjs`](../scripts/lib/inicio.mjs), [`a-mano.mjs`](../scripts/lib/a-mano.mjs).
Tests: [`a-mano.test.mjs`](../scripts/pruebas/a-mano.test.mjs).

### 6. When nobody is watching, the answer is no

A scheduled job goes through the same guard, in Claude Code's auto mode with the prompts turned off.
Whatever would have asked is denied and written down for the person. It gets 30 minutes and about two
dollars, by Claude Code's own estimate. Its text is at most 1,500 characters, because the person reads
all of it before signing. It pauses itself after three failures in a row, or when nobody reads what it
leaves.

What it costs: a job can come back half done. A version of Claude Code that does not know the dollar
limit runs without it, leaving only the 30-minute limit, which Atajo times itself.

Code: [`encargos.mjs`](../scripts/lib/encargos.mjs).
Tests: [`cada.test.mjs`](../scripts/pruebas/cada.test.mjs).

## How it is tested and measured

There are 937 tests, on Node's own runner. Most of the files start the real programs and check
the answer, the exit code and what was left on disk. GitHub runs them on Windows, macOS and Linux with
Node 22, and on Linux with Node 18, then installs the kit from that commit. Three that say more than
the count:

- In double quotes, Bash turns `$150.000` into `50.000`. The guard sends that command back, so that no
  customer reads the wrong price.
- The production tests run a small shop with its own git remote, publish script, web server and copy.
  They hand it bad changes on purpose and check that each one stops where it should.
- The slowest takes a minute and a half on a Windows machine. In it, three folders play the person's computer,
  GitHub and a machine in the cloud. Somebody pushes a changed guard to the private repository by hand,
  and it must not come down.

Whether the answers are any better was measured with real sessions: eight invented people nobody had
seen, a week each, on Claude Code alone, Anthropic's Productivity plugin and Atajo. What a good answer
must do was written down first: 495 things. Claude Code alone missed 69 of them, the plugin 51 and Atajo
32. The judges were also Claude, and weren't told who wrote each answer; the person who makes Atajo ran
the test; and eight is still few. [The numbers and the misses](measurements.md) are on one page.
Those answers aren't published; the ones from [an earlier comparison, with fourteen people](https://github.com/davidricardobc/atajo/tree/evidencia), are, bad ones included.

## What it does not do, and what gets past it

- The guard recognizes the shape of a command. It does not know what the command is for, and it does
  not judge the program the command runs: it opens that file only to look for the signatures' folder.
  `bash x.sh` passes whatever else `x.sh` says, and so does a Python or Node program that sends a file
  somewhere. Only Claude Code's own permissions are left there.
- It does not know the value of a variable that an earlier command set. `rm "$X"` passes.
- A hook that fails does not stop the person. It carries on, and what failed is written to
  `.atajo/fallas.log`, which stays on that computer. There is one exception: if an `I sign` or a `stop`
  could not be saved, the person is told right there.
- When it asks, the person can still say yes to the wrong thing. The question says in plain words what
  is about to happen, and that is all the help they get.
- It says nothing, on purpose, about deleting or restoring one project file by name. It does ask
  before deleting the person's own data.
- Without Node, with Claude Code older than 2.1.139, or in Codex, there is no guard. Codex gets a copy
  of the instructions and nothing that enforces them.
- It knows a migration by its folder (`migrations`, `migrate`, `alembic/versions`) or because it is a
  `.sql` file, and a deletion by how the line is written. It misses an `UPDATE` that overwrites, what an
  `ON DELETE CASCADE` takes along, Laravel's `Schema::drop`, and a script the deploy runs from any other
  folder. Only the guardian is left there.
- A good look at a copy or a site means that the page answers and, at most, that a chosen phrase is
  still on it. A mistake that no test covers and the guardian does not see will ship.
- What Claude reads goes to Anthropic, as in any use of Claude Code.
- On a Mac it has only been tested on GitHub's machines, not by a person using it.

## Where to start reading

- [`.claude/settings.json`](../.claude/settings.json): which program runs when, and the permissions.
- [`scripts/guardia.mjs`](../scripts/guardia.mjs): the guard. Start at `decidirSobre`: it is the order in which a command is
  checked. Each check lives in [`scripts/lib/guardia/`](../scripts/lib/guardia), and what publishes or deletes is a
  table, in [`reglas.mjs`](../scripts/lib/guardia/reglas.mjs).
- [`scripts/lib/consola.mjs`](../scripts/lib/consola.mjs): how a command is split into programs.
- [`scripts/lib/firmas.mjs`](../scripts/lib/firmas.mjs): signatures, and what makes one count.
- [`scripts/lib/produccion.mjs`](../scripts/lib/produccion.mjs): shipping. Start at `subirlo`, or read
  [one change, step by step](one-change.md), with that function in English.
- [`scripts/lib/produccion/tipos.d.mts`](../scripts/lib/produccion/tipos.d.mts): what a signature and a change
  hold, field by field. `tsc` checks the shipping code against it.
- [`.claude/agents/guardian.md`](../.claude/agents/guardian.md): what the reviewer is told.
- [`scripts/cierre.mjs`](../scripts/cierre.mjs): what happens each time Claude stops.
- [`scripts/lib/inicio.mjs`](../scripts/lib/inicio.mjs): what Claude knows before the first message.

Who wrote it, what a person decided and what went wrong on the way: [how this was built](how-it-was-built.md).

The code and its comments are in Spanish on purpose. What a person sees is written in both languages,
as `di('español', 'English')`. The words you need:

| In the code | In English |
|---|---|
| `guardia`, `guardian` | the guard on each call, the reviewer agent |
| `consola`, `lecturas` | shell, the readings of one command |
| `reglas`, `archivos`, `leer`, `correr`, `firmar` | rules, files, to read, to run, to sign |
| `firma`, `firmo` | signature, "I sign" |
| `al-escribir`, `cierre` | the prompt hook, the stop hook |
| `encargo` | a scheduled job |
| `pruebas` | tests |
| `bandeja`, `entregas`, `mis-cosas` | the folders `inbox`, `deliverables` and `my-stuff` |
