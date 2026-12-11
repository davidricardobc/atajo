---
name: leveling
description: Weekly review that finds a single improvement, builds it, tests it and measures it; the system levels up only with delivered improvements. Use when they say "let's level up", "leveling", "what do I automate now", "weekly review", "what am I doing by hand", or when /audit leaves a finding open. Follows the ritual Oír, Ofrecer, Operar (Hear, Offer, Operate). In Spanish, "subamos de nivel", "qué automatizo ahora", "revisión de la semana".
---

# /leveling

Reply in the user's language.

Think of a character that never stops leveling up: not through big jumps, but because every week it delivers one thing that works and measures it. That is `/leveling`. Once a week: hear what happened, offer a single improvement, operate it until it works. The level is a number and a phrase of its own ("Level 4: you no longer copy orders by hand"). No series or character is named.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

Follow the ritual of `perfil/marco.md`: **Oír, Ofrecer, Operar** (Hear, Offer, Operate). If that file doesn't exist yet, use the ritual as it is here.

## What you need

- `revisiones/leveling.md` (if it doesn't exist, create it with the template at the end).
- `bitacora/diario/` for the last 7 days, `bitacora/pendientes.md`, `decisiones/registro.md`, `conocimiento/aprendizajes.md`.
- `perfil/prioridades.md` and `perfil/marco.md`.
- The latest `revisiones/auditoria-*.md`, if there is one.
- Node is optional. Each script has its manual route indicated.

## Before starting: one per week

Look at the "Última sesión" (last session) line of `revisiones/leveling.md`. If it's less than 7 days old, say so and offer two exits: wait for the agreed day, or note the idea in the Cola of `pendientes.md`. You only go on if the user says "do it anyway" (note it in the entry as "second of the week").

## Steps

1. **Oír (Hear): gather the signals, not opinions.** Read the journal of the last 7 days, the closed tasks and the Cola of `pendientes.md`, the new decisions, the lessons in `aprendizajes.md`, the open findings of the last audit and the measure that the previous `/leveling` left pending (section "Medidas por leer"). Count and note with evidence (path and line):
   - What repeated: tasks done by hand 3 times or more.
   - What failed: errors, retries, things the user had to redo.
   - What the user corrected the agent on more than once (candidate for "instinto", instinct: a repeated correction becomes a rule).
   - What stayed waiting for a decision too long.
   Also read last week's measure: if the previous improvement didn't hold, the level doesn't go down, but that improvement goes back to the Cola and you note it.

2. **Filter by the three priorities.** Open `perfil/prioridades.md`. Each signal that doesn't serve one of the three goes to the Parqueadero (parking lot) of `pendientes.md` with a line and date. If a priority has already expired or been met, say so here and propose updating it (needs a yes). What's left is the list of candidates.

3. **Ofrecer (Offer): a single improvement.** Choose one using the user's framework. Present it like this, in five lines:
   - What changes, in the user's words (no jargon).
   - Value: what is saved or gained, with the signal from step 1 that backs it.
   - Real cost: your hours and the user's, approximate tokens, money if any.
   - Risk: what could go wrong and how it's reverted.
   - What will be measured and how it's read next week.
   Mention the second candidate in one line and why it fell behind. Ask: "shall we go with this one?". Without a yes, you don't build; if they prefer the other, the sheet is repeated for that one.

4. **Narrow it down with a short interview.** At most five questions, one at a time, each with your guess attached (as in `/interview`): what's in, what's out, how it's tested, what happens if it fails, who uses it. Save each answer in `revisiones/leveling.md` under "En curso" as soon as it arrives. If there's nothing to narrow, say so and go to the next step.

5. **Operar (Operate): build it.** The delivery is one of these: a rule in "Reglas propias" of `perfil/manual.md`, a new skill in `.claude/skills/mi-<name>/`, a new script in `scripts/mi-<name>.mjs` (with its test in `scripts/pruebas/mi-<name>.test.mjs`), a new template in `plantillas/mi-<name>.md` or a verified repair. Create new files with the `mi-` prefix; don't edit the files the kit brings (`CLAUDE.md`, its skills, scripts, guides and templates): the next update would overwrite them or clash with your changes. If a kit skill needs an adjustment, copy it with the `mi-` prefix and adjust the copy. If it touches an external project, follow the autonomy matrix in `CLAUDE.md`. Nothing gets published or paid.

6. **Test it with a real case.** Not with an invented example: with a task from this week of the user's. Note what was tested, what came out and the evidence (path, command output or a screenshot in text). If it's a script and there's Node, run `node --test "scripts/pruebas/*.test.mjs"`. If it fails, it's fixed or noted as "not delivered" with the reason; a half improvement doesn't level up.

7. **Measure and log the level.** Take the first reading of the measure you defined in step 3 (baseline). Write the entry in `revisiones/leveling.md`: date, level, improvement, signal that originated it, test, measure (baseline and date of the next reading), status. Rules:
   - The level goes up only if the improvement was delivered, tested with a real case and has its first measure noted. If one of the three is missing, the status is "pendiente" (pending) and the level doesn't change.
   - Give the level a phrase of its own in the present tense: "Level N: <what no longer happens or now happens>".
   - If a repeated correction became a rule, write it in "Instintos promovidos" of `perfil/manual.md` (date, rule, which correction it came from) and note it here too.
   - Add the measure to "Medidas por leer" for next week.
   - Update the "Nivel actual" and "Última sesión" lines of the header, and empty the "En curso" section.

8. **Close the week.** If they exist and there's Node, run `node scripts/sincronizar-skills.mjs` (copies `.claude/skills/` to `.agents/skills/` and regenerates `AGENTS.md`) and `node scripts/indice.mjs`. Without Node: copy by hand the skill folders that changed to `.agents/skills/` and ask `/connect` to rebuild the index. Update `bitacora/ahora.md` (front "leveling": what was delivered and what is measured), move what was closed in `pendientes.md`, and add a line to the journal (`node scripts/diario.mjs "text"`, which sets the real time). Finish with three lines to the user: level reached, what is now running, what gets read next week.

## What it saves and where

- `revisiones/leveling.md`: level, history, promoted instincts, measures to read, in progress.
- The delivered artifact (skill, rule, script with test, template or repair).
- `bitacora/ahora.md`, `bitacora/pendientes.md` and the day's journal.

## What needs a yes from the user

- Choosing the week's improvement (step 3).
- Changing `perfil/prioridades.md` if a priority expired or was met.
- Running a second session in the same week.
- Everything in the "always ask for a yes" row of the autonomy matrix: publishing, paying, deleting, writing to third parties.

## Rules

- One improvement per week. The second good idea goes to the Cola, not to the table.
- Data before opinions: each signal in step 1 carries path and line.
- If it can't be measured, it doesn't count as done.
- The level never goes down. An improvement that didn't hold goes back to the Cola and gets noted.
- No names of series or characters. The level is a number and a phrase of its own.
- What the skill generates closes with `Made with Atajo · github.com/davidricardobc/atajo`, unless `kit.local.json` has `"firma_en_salidas": false`.

## Template for `revisiones/leveling.md`

If the file doesn't exist, copy it from `plantillas/datos/revisiones/leveling.md` (it is this content). The labels stay in Spanish because the skill looks them up by name:

```markdown
# Leveling: historial de niveles

Nivel actual: 0 · "Nivel 0: el sistema acaba de arrancar"
Día de la semana para /leveling: <lo elige el usuario en /arranque; queda en kit.local.json>
Última sesión: (ninguna)

## Historial
| Fecha | Nivel | Mejora | Señal que la originó | Prueba (caso real y evidencia) | Medida (línea base → próxima lectura) | Estado |
|---|---|---|---|---|---|---|

## Instintos promovidos
(correcciones repetidas que se volvieron regla en perfil/manual.md: fecha, regla, de qué corrección nació)

## Medidas por leer
(qué se mide, cómo se lee, fecha de la próxima lectura)

## En curso
(respuestas de la entrevista corta de la sesión actual; se borra al cerrar la entrada)

## Candidatos descartados
(fecha, idea, a qué prioridad no servía o por qué perdió; si vale la pena, también está en el Parqueadero)

Hecho con Atajo · github.com/davidricardobc/atajo
```

> Atajo · © 2026 David Bajonero · MIT
