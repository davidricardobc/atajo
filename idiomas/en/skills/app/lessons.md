# Lessons from building apps with agents

Short rules that come out of real rounds. Each one says what to do and, in a few words, what happened when it wasn't done. This file belongs to the kit: your new lessons go to `my-stuff/knowledge/` with `/learn`.

## Before building

1. **Real files are worth more than research.** The research couldn't tell the format of some statements; three real files settled it in minutes. Ask for them in phase 0 and open them yourself (that they open, how many rows, that they add up) before the spec.
2. **Expected numbers go in the task.** "It must come out to 234 rows; if not, the error is yours" cuts off arguments and extra rounds.
3. **Never make up third-party formats.** Without real samples, build a generic reader that leaves everything "to review" and a mode that saves the real sample to fine-tune later.
4. **Research fails on the specific.** System versions, what a permission hides, which channel a provider uses. What's marked "not verified" is a list of pending tests, not a detail.
5. **Find out which account and credential everything runs under before designing around it.** Check it with the tool's status command in a clean environment, never by whether a file exists.

## When handing out work

6. **One working folder and one branch per agent** (`git worktree`). The orchestrator does the merges.
7. **One port per agent and per demo, no exception.** A test agent and a demo shared a port and the demo failed with no visible explanation. Tests that start a server take the port from a variable or ask the system for a free one (port 0).
8. **Don't run long tests while another agent writes in that folder.** Parallel testers on the same machine also collide over global shortcuts and the GPU; the "flaky test" is usually that.
9. **The interface goes after the backend.** Built against the real API it isn't redone, but it gets crossed with each batch of security fixes.
10. **Resuming the same agent is cheaper than launching a new one.** Its token counter may restart: keep the sum separately.
11. **Tasks with a checkpoint.** "If you reach N thousand tokens, commit and report" saves the work when the quota is cut. If the quota is about to run out, warn beforehand, ask for an immediate commit and leave the resume point in `ESTADO.md`.
12. **An agent's token estimates come up short**, sometimes by half. The count comes from the closing notification.

## Quality and security

13. **The independent security review finds what hundreds of green tests don't see.** An expense that disappeared, a record that counted twice, an account that saw another area's data. It isn't optional when there's money or personal data.
14. **What's built last is the least reviewed.** All new code goes back to the reviewer, also what was already published in a hurry. Say so in the delivery.
15. **A fix without a regression test doesn't count.** The reviewer's probes become tests, and they must fail against the previous version.
16. **Doing and undoing leaves everything the same.** Merge, split, discard, restore, import and undo, in every order. Almost all integrity failures hide there.
17. **What the app guesses stays visible and correctable.** A "smart" rule that marked movements as internal was hiding expenses. Nothing guessed decides a balance on its own.
18. **The rehearsal with real data on a disposable copy is the test that gives the most confidence.** Repeat it after each batch of fixes.
19. **Check both ends of a piece of data's life cycle.** Backend fixes left a file trapped on the phone, which had no retry. Looking at only one side, you don't see it.
20. **No fallback path skips test mode.** An "if it fails, use classic mode" opened the real microphone from a test with a fake voice. In test mode, no fallback touches real devices or accounts.
21. **Isolating clients can't depend on the model getting it right.** The destination is fixed by rule at the start; the model only labels.
22. **A canary doesn't carry the word that gets filtered.** If the filter skips it because of that word, the test passes with the failure alive.

## Platform

23. **Measure the hosting plan before publishing.** A free plan with a few milliseconds of CPU per request: locally everything passed and measured it didn't fit. It was fixed by splitting the upload and filtering in SQL.
24. **Limits are read in the official documentation,** not remembered. For example, whether a batch counts as one query or as many.
25. **What the database does doesn't count as server CPU.** Push filters and sums into SQL.
26. **Scheduled tasks usually run in UTC.** Always convert before telling the person a time.
27. **The client drops idle connections before the server closes them.** If not, the first request after a pause is lost silently.
28. **What changes often lives on the server with a version** (catalogs, rules, readers). That way a security fix goes out with a deploy, without reinstalling the app.

## Mobile app

29. **The emulator is not the phone.** Permissions that hide content depending on the system version, settings that return empty, channels that aren't the ones assumed: they only show up on the real device.
30. **Diagnose through which door, not what content.** A version that logs origin, channel, outcome and lengths (never the text) finds the cause in minutes. Before measuring there were two wrong hypotheses.
31. **Rehearsal variant over a cable:** another identifier, same signature, local server over the cable. Tests on the real device without publishing and lives alongside the final one.
32. **The signing key stays outside git and the person keeps a copy.** Without it there are no updates.
33. **Design tokens: copy the values that are really used.** One app copied the first block of the stylesheet and the web used another that overrode it.
34. **External input sources: a list of verified ones, never a broad pattern.** Accepting "any short sender" let in fake messages that created records.

## Publishing

35. **Publish only from the folder with the real secrets.** Working folders have test secrets. Read the publish script in full before using it.
36. **Watch out for "yes to all" options.** They also say yes to copying local data to the cloud.
37. **Migrations that only add.** The old server keeps working between migrating and deploying, and going back is reverting the server.
38. **Counts before and after.** Equal records, served version equal to the built one, new routes that reject someone without a session, secrets present by name.
39. **A demo's session links expire.** If the person takes long, reopen the demo without restarting the database.

## First real-use session

40. **Reserve it right after publishing.** In half an hour more usage failures come out than in the whole build, with all the tests green. Budget 2 or 3 small deploys.
41. **Silent discards are the worst failure.** Everything ignored stays visible with its reason and can be reread when the reader improves. An incomplete entry gets asked about ("how much was it?"), not thrown away.
42. **The person's test with their real case changes the diagnosis.** The measured cause is almost never the assumed one.
43. **No jargon in screen names.** Test: ask the person to say what each menu entry does.

## Orchestration and dealing with the person

44. **Add up the spend carefully.** One line per agent with its latest accumulated figure, summed at the end. Inflated totals cost trust.
45. **Times are looked at, not assumed.** `node scripts/diario.mjs --hora`.
46. **Don't assume what the person didn't say.** Ask or look.
47. **Other sessions' processes exist.** Don't touch processes that aren't yours and say up front when a failure is yours.
48. **Show screenshots early.** Whoever cares about design benefits from seeing screens as soon as they exist.
49. **The delivery says what wasn't tested:** what the orchestrator ran, what each agent reported, what can only be tested on the device and what was left unreviewed.

## Windows

50. **Some test tools fail if the path starts with a lowercase drive letter.** Before blaming a merge, run the battery with the drive in uppercase.
51. **Merging two branches that add dependencies leaves a conflict in the lock file.** Take the main branch's version and reinstall; it isn't resolved by hand. If a test uses the compiled program, compile before running the battery.

> Atajo · © 2026 David Bajonero · MIT
