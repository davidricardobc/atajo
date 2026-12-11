# PR body

If the repo has its own PR template, that one rules. This one fills in what it lacks. Write it for someone who was not in the session: short sentences and no "as we discussed".

```markdown
## What it solves
<issue id and link>. <One or two sentences: the problem and what changes for whoever uses the system.>

## What changed
- <file or module>: <what it does now>
- …

## How it was tested
- `<command>`: <result from this session, for example 48 tests, 0 failures>
- <manual test: steps and result>
- Not tested: <what and why> (if applicable)

## Before and after
<Screenshot, video or console output from before and after. If screens change, at the sizes the repo asks for.>

## Merge risk
- Type of door: <two-way, undone with a revert | one-way, data migration, messages sent, data deleted>
- Blast radius: <who or what is affected if it fails and how it would show>
- How to revert: <command or steps>

## Out of scope
- <finding not fixed here and why; proposal for a separate issue>

## Review
<Rounds done, last commit reviewed and verdict.>
```

Notes:

- **One-way door**: a change that is not undone by just reverting the code (migrated data, emails sent, charges). It deserves more testing and is said first.
- **Blast radius**: how far the damage reaches if something goes wrong. A button label has a small radius. A charge calculation has a large one.
- Images: upload them to the PR from the remote's web page. Don't paste local paths.
- No secrets, no customer data, no screens with real data left uncensored.
- No Atajo signature: the PR goes out in the user's name.

> Atajo · © 2026 David Bajonero · MIT
