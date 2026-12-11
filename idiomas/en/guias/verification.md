---
etiquetas: [guia, verificacion, codigo]
actualizado: 2026-12-11
---
# Verification: what backs every "it's done"

Reply in the user's language.

Kit guide. `/implement`, `/review-pr` and `/away` use it, and it holds for any progress you report.

A progress statement is worth as much as the proof that comes with it. The proof is from this session and from after the last change. What ran yesterday, or before the last commit, does not count.

| If you are going to say… | Show first… |
|---|---|
| "Tests pass" | The exact command and today's output: how many ran, how many failed. If you ran only part, say which. |
| "It's fixed" | The case that was failing, run again and now right. Better if there is a test that fails without the fix and passes with it. |
| "It compiles" or "no type errors" | The output of the build or the type check, not the absence of warnings in the editor. |
| "The agent finished" | The real diff (`git diff` or `gh pr diff <n>`) and the tests run by you. The agent's report is a summary, not proof. |
| "It's on staging" | The staging URL open, the version or commit it serves, and the issue's action done there (screenshot or video). |
| "It's ready for review" | Branch up to date with main, tests green, clean-context review and PR body with evidence. |
| "It breaks nothing" | The tests of the touched area and of what depends on it. If there are no tests, say so: "no automated test; I checked X by hand". |

Short rules:

- If there is no evidence, the sentence changes: "I changed it, X still needs testing". That is progress too.
- What could not be tested is named, with the reason. It is never omitted.
- Issue state: it moves to review only with everything in the table that applies. If something is missing, it stays where it is with a short comment saying what is missing.

## Receiving a review

1. Read all the comments before touching code. They may depend on each other.
2. Verify each one against the code: does the failure it describes really happen? Reproduce it if you can.
3. If a comment is not understood or is ambiguous, ask first. Don't guess what was meant.
4. If the comment is wrong, reply with the technical reason and the proof. Respectfully and without detours.
5. If it is right, fix it and reply with what changed and in which commit. No "excellent point" and no filler thanks: the fix is the reply.
6. What asks for something outside the issue's scope is noted separately (another issue), not put in this PR.
7. Replies go out in the user's name: they are shown as a draft first and go through `/publish`.

Related notes: [[orchestration]].

> Atajo · © 2026 David Bajonero · MIT
