# Brief for a subagent

Copy this sheet, fill it in and paste all of it into the prompt of the subagent or Codex. The subagent can't see your conversation: everything it needs goes here. No secrets.

## Goal

- In one sentence:
- Serves goal: (1, 2 or 3 in `my-stuff/profile/priorities.md`, or "exception: emergency")

## Confirmed context

- Facts (not guesses):
- Absolute paths of the files it must read:
- Decisions already made that it must respect:

## Scope

- Files or folder it can create or edit:
- Files it can't touch (other briefs', generated ones, clients'):
- Other agents working at the same time, and on what:

## Definition of done

- What must exist:
- How it's checked (command, test, reading):

## What it can't do

- Publish (push, deploy, preview, DNS), pay, delete, read or show secrets (`.env`, `*.pem`, `credentials*`), write to other people, install global packages, or commit unless told otherwise.

## Report back (20 lines at most)

- What changed and where (absolute paths).
- How it was tested (command and result).
- What was left pending or assumed.
- Approximate tokens.

## Suggested model and level

- Difficulty (routine, medium, hard) and model, from `idiomas/en/guias/orchestration.md`:
