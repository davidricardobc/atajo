---
name: connect
description: Registers a project, folder, note or tool in its place and repairs broken links. "connect this", "add this project", "link this note", "conecta esto".
---

# Connect

Reply in the user's language.

So the system finds something new by the right path and with the minimum edit. If it was already linked properly, you touch nothing and say so.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

## Steps

1. **Identify what it is**: a project (code or system outside the kit), a folder or file of notes, a tool or service, a source (URL, document), or a new `my-stuff/knowledge/` note. If it isn't clear what it's for, ask a single question with your hypothesis.
2. **Check that it exists.** Local paths: check that the folder or file is there. URL: don't open anything that requires credentials; mark it "access unverified". MCP tool: try a harmless test read and note the result.
3. **Run it through the filter**: which of the three priorities in `my-stuff/profile/priorities.md` does it serve? If none, propose leaving it in "For later" of `my-stuff/journal/to-do.md` instead of connecting it.
4. **Write in the right place**, one row or one note, nothing more:
   - Project: a row in `my-stuff/projects/index.md` with when to use it, path, where to start, its own rules and date.
   - Tool, service or file folder: a row in `my-stuff/connections.md` with what it can read, what it can write, tested or not, and date.
   - Note or source: a file in `my-stuff/knowledge/<topic>.md` with `etiquetas:` and `actualizado:` frontmatter, at least one `[[link]]` to an existing note, and you propose the link back.
   - Their email, calendar, Drive or Slack: they're connected in claude.ai, in Settings → Connectors, with the same account they use here, and the next conversation already has them. The click is theirs. Meanwhile their Chrome works, if they have the Claude extension, or the file they save in `inbox/`. Once connected, reading and leaving a draft doesn't ask; sending, inviting, sharing or deleting does.
   - Their team's channel where you can ask questions without asking them each time: `node scripts/firma.mjs team 'Slack:#dev:C0123'`, show them what comes out and they sign it. Never a client or one person alone.
5. **Repair broken links** if asked or if the index shows them: for each broken `[[x]]`, propose the right file or creating the note; don't change the text without confirming.
6. **Regenerate the index**: `node scripts/indice.mjs` if there's Node. Without Node, rebuild `my-stuff/knowledge/index.md` by hand (one line per note: path, title, first sentence, tags, links) and repeat this once a week in `/leveling`.
7. **Close**: `node scripts/anotar.mjs 'Connected: <what>'`, with `--frente` and `--siguiente` if you opened a new front.

## What it saves and where

- A row in `my-stuff/projects/index.md` or `my-stuff/connections.md`, or a note in `my-stuff/knowledge/`.
- `my-stuff/knowledge/index.md` regenerated. A line in `my-stuff/journal/daily/YYYY-MM-DD.md`.

## What needs a yes

- Nothing to link. If connecting means installing something, paying or giving access to third-party data, you say so and wait for the yes (it goes in `my-stuff/journal/approvals.md`).

> Atajo · © 2026 David Bajonero · MIT
