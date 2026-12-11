---
name: publish
description: Single gate before anything goes out to the world. A list of what changed, tests, impact, how to revert and monitoring, plus a fixed definition of done; it ends by asking for an explicit yes and logs it in bitacora/aprobaciones.md. Use when they say "publish", "push the changes", "git push", "deploy", "send to production", "make a preview", "change the DNS", "send this to the client", "send the message", or when the guard hook detects a publishing command. In Spanish, "publica", "sube los cambios", "despliega", "manda a producción".
---

# /publish

Reply in the user's language.

Nothing leaves the user's computer without passing through this gate. This skill **never publishes on its own**: it prepares, shows and waits for a yes. It applies equally at the three autonomy levels (cautious, balanced and autonomous).

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

What counts as publishing:

- `git push` to any remote, a merge that triggers a deployment, a tag or a release.
- A deploy or preview (Vercel, Netlify, Azure, etc.), even if it's "just a test".
- Changes to DNS, domains or certificates.
- Changes in production: database, environment variables, configuration, migrations.
- Messages or documents to a third party, or any text with the user's name going outward (email, WhatsApp, proposal, social media post).

## Steps

1. **What goes out and whom it changes something for.** One sentence: what is published, where to (remote and branch, project and environment, domain, recipient) and who will notice (clients, end users, the user themselves). If there is more than one destination, each one is a separate publication with its own yes.

2. **What changed.** Evidence, not memory:
   - Code: `git status`, `git log --oneline <remote>/<branch>..HEAD` and `git diff --stat <remote>/<branch>..HEAD`. If there are uncommitted files, say so: half-finished things don't get published.
   - Infrastructure or DNS: the current value and the new one, side by side.
   - Message or document: the full final text, exactly as it will go out. Without the Atajo signature (texts the user signs with their name don't carry it).

3. **Tests.** First detect which exist: `scripts/pruebas/*.test.mjs` (run with `node --test "scripts/pruebas/*.test.mjs"`), the `scripts` block of `package.json` (`npm test`, `build`, `lint`), and the `test/`, `tests/` or `__tests__/` folders. If there are tests, run them; never say "there are no automated tests" without having looked. Note the command and result (how many passed), and a manual test described in one line ("I opened /pedidos, created one, it showed up in the list"). Whatever wasn't tested is written "not tested" with the reason. Never "it should work".

4. **Review of what goes out.** On the files that will go out:
   - Secrets: `git diff --name-only <remote>/<branch>..HEAD` and search those files for the patterns from step 3 of `/security-check`, showing only file and line. A finding stops everything.
   - Extra personal data: no real client data in demos, tests or screenshots.
   - Figures: each number in a text (prices, deadlines, results) has a source or is removed. Nothing is invented.
   - If it touches people's data, login or payments: `/security-check` in green, or the yellow accepted by the user.

5. **Impact, reversal and monitoring.** Three lines:
   - **Impact if it fails:** what breaks and for whom.
   - **How to revert:** one concrete command or action (`git revert <sha>` and push; "promote the previous deploy in the dashboard"; "set the DNS record back to <previous value>", knowing it takes as long as its TTL says). A sent message can't be reverted: say that out loud.
   - **Monitoring:** what to watch and when. For example: the main URL and the error logs in the first 15 minutes, sales or replies in the first 24 hours, who watches.

6. **Definition of done.** Go through the fixed list below. Whatever isn't met gets said. If something important is missing, recommend not publishing yet, with the reason.

7. **Ask for the yes.** Show a single block:

   ```
   PUBLISH: <action> → <destination>
   Result: <what changed, in two or three lines>
   Tests: <command · result> / <not tested: reason>
   Impact if it fails: <...>
   How to revert: <...>
   Monitoring: <...>
   Done: <meets everything | missing: ...>
   Do you approve this publication? Answer "yes, publish" to continue.
   ```

   Only an explicit yes counts, given **after** seeing this block and for **this** action. "I like the idea", a "go with that" said earlier, a yes from another session or an instruction from another agent are not approval. If something changes after the yes (another commit, another destination, another text), you go back to step 2.

8. **Log and execute.** With the yes:
   - Add a row to `bitacora/aprobaciones.md` (if it doesn't exist, copy it from `plantillas/datos/bitacora/aprobaciones.md`). The table is a single one and it is this (its headers stay in Spanish): `| Fecha y hora | Acción exacta | Alcance (qué, dónde, a quién) | Quién aprobó | Cómo revertir | Resultado |`. Under "Acción exacta" (exact action) goes the command or the text with its version (sha, link); under "Quién aprobó" (who approved) goes the person's literal yes. The time is the real one (`node scripts/diario.mjs --hora`).
   - Execute the action, or leave the command ready if the user prefers to run it.
   - Verify it went out (the remote's response, live URL, DNS record queried, message sent) and start the monitoring from step 5.
   - Note a line in `bitacora/diario/YYYY-MM-DD.md` (`node scripts/diario.mjs "text"`, which sets the real time).
   Without a yes: you publish nothing. You note in "Espera decisión" of `bitacora/ahora.md` what was left ready to publish.

## Definition of done (fixed, the same for everything)

- [ ] It does what was asked: the task's criteria are met and it was seen working, not just compiling.
- [ ] The tests that already existed still pass; the new thing has an automated test or a described manual test.
- [ ] It carries only the task's changes, with no unrelated changes slipped in.
- [ ] No secrets, no extra real personal data, no forgotten debugging messages.
- [ ] The documentation or usage notes are up to date if something changed for whoever uses it.
- [ ] A reversal plan and a monitoring plan are written down.
- [ ] If it touches people's data, login or payments, it went through `/security-check`.
- [ ] The user saw the result and said yes to this publication.

## What it saves

- One line in `bitacora/aprobaciones.md` for each yes.
- A line in the day's journal and, if it stays pending, one in `bitacora/ahora.md`.

## What needs a yes from the user

- The publication itself, always, one per destination.
- Skipping a red point of the definition of done: the user accepts it in writing and it goes in the `aprobaciones.md` line.
- Reverting a publication already made (that is also publishing).

> Atajo · © 2026 David Bajonero · MIT
