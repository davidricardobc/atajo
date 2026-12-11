---
name: connect
description: Use this skill when the person says "connect this", "add this project", "make it aware of this folder", "link this note", installs an MCP tool or wants to repair broken links in the index. Puts each new thing on its correct path (proyectos/indice.md, conexiones.md or conocimiento/) with the minimum edit and regenerates the index. In Spanish, "conecta esto", "agrega este proyecto", "enlaza esta nota".
---

# Connect

Reply in the user's language.

So the system finds something new by the right path and with the minimum edit. If it was already linked properly, you touch nothing and say so.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

## Steps

1. **Identify what it is**: a project (code or system outside the kit), a folder or file of notes, a tool or service, a source (URL, document), or a new `conocimiento/` note. If it isn't clear what it's for, ask a single question with your hypothesis.
2. **Check that it exists.** Local paths: check that the folder or file is there. URL: don't open anything that requires credentials; mark it "access unverified". MCP tool: try a harmless test read and note the result.
3. **Run it through the filter**: which of the three priorities in `perfil/prioridades.md` does it serve? If none, propose leaving it in the Parqueadero (parking lot) of `bitacora/pendientes.md` instead of connecting it.
4. **Write in the right place**, one row or one note, nothing more:
   - Project: a row in `proyectos/indice.md` with when to use it, path, where to start, its own rules and date.
   - Tool, service or file folder: a row in `conexiones.md` with what it can read, what it can write, tested or not, and date.
   - Note or source: a file in `conocimiento/<topic>.md` with `etiquetas:` and `actualizado:` frontmatter, at least one `[[link]]` to an existing note, and you propose the link back.
5. **Repair broken links** if asked or if the index shows them: for each broken `[[x]]`, propose the right file or creating the note; don't change the text without confirming.
6. **Regenerate the index**: `node scripts/indice.mjs` if there's Node. Without Node, rebuild `conocimiento/indice.md` by hand (one line per note: path, title, first sentence, tags, links) and repeat this once a week in `/leveling`.
7. **Close**: a line in the day's journal (`node scripts/diario.mjs "text"`, which sets the real time) and, if you opened a new front, update `bitacora/ahora.md`.

## What it saves and where

- A row in `proyectos/indice.md` or `conexiones.md`, or a note in `conocimiento/`.
- `conocimiento/indice.md` regenerated. A line in `bitacora/diario/YYYY-MM-DD.md`.

## What needs a yes

- Nothing to link. If connecting means installing something, paying or giving access to third-party data, you say so and wait for the yes (it goes in `bitacora/aprobaciones.md`).

> Atajo · © 2026 David Bajonero · MIT
