# Atajo in a company

[Léelo en español](en-una-empresa.md)

Atajo was made for one person on their own computer. This page says what would hold up in a company on day one, what wouldn't, and in what order to do it. Nobody has taken it to a company of fifty people yet.

## What holds up as it is

- **The way it's measured.** What a good answer must do is written down before anything runs, the final exam uses cases that weren't used to build it, and whoever grades doesn't know whose answer it is. [This is how Atajo was measured](measurements.md), misses included.
- **The road to production.** Each change in its own commit, a reviewer tied to that exact commit and, where there's a copy, a rehearsal on it before a customer sees the change. On a team, each change arrives as a PR with its evidence and a person merges it. You ask the way you'd ask a colleague: "fix it and open a PR".
- **The yes in advance.** Somebody authorizes a closed list with an expiry time, and a program records it, not the model.
- **When nobody is watching, the answer is no.** A scheduled job has a cap on time and money, and it pauses after three failures in a row.

## What would have to change

| Today, for one person | In a company |
|---|---|
| The guard knows commands by their shape, and a program can get past it. | The limit goes below the model: an isolated environment, allowed domains only, and short-lived credentials the agent never sees. The guard stays, to prevent accidents and explain why. |
| One person, one computer, one folder. | People sign in with their company account. Who can sign for what depends on their role, and anything sensitive takes two people. |
| Approvals live in a file that same person can edit. | A central log nobody edits. Claude Code already [exports every permission decision](https://code.claude.com/docs/en/monitoring-usage), and who made it. |
| The rules live in the folder and can be changed. | They go in [managed settings](https://code.claude.com/docs/en/managed-settings), which nobody changes from their own computer, and the kit ships through an internal catalog with versions. |
| Claude reads a customer's data like any other file. | What it may read, what gets masked and what never leaves is decided first. That goes in the contract with the provider, not in a prompt. |
| If it has been answering badly for a week, the person using it notices. | Every week a person grades a sample of real answers, and the same questions run again before each change. If the grades drop, somebody hears about it. |
| Each person pays for what they use. | A cap per person and per process, and a report anyone can read without asking. |

## In what order

1. **Listen.** Take one process and the people who do it every day: how long it takes, what it costs and what happens when it goes wrong. Out of that come thirty real cases with the right answer, written by them.
2. **A version that only proposes.** It doesn't write to any system. It's measured on those thirty cases and compared with what they do today.
3. **Five people, with a log and a cap.** The agent writes only where it can be undone.
4. **The yes in advance,** only for what has already proved itself.
5. **A decision with numbers:** grow it, change it or stop.

Each step ends in something you can look at. If the second one doesn't beat what people do today, the project stops there, and it was cheap to find out.

## What nobody can promise

- That the guard will stop somebody who wants to do harm. It's made for accidents.
- That an answer is right because the tests passed.
- That it fits your GitHub on day one. The pull request mode was tested against a stand-in for GitHub, not yet inside a real organization.
- That numbers from made-up people hold for yours. That's why the first step is your own cases.

Thinking about it for your team? [Talk to David](https://davidbajonero.com/hire/).
