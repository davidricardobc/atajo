# Everything Atajo can do

You don't have to learn this list. Ask in your own words and Atajo picks how. The name that starts with `/` is there if you'd rather go straight to it.

Most days it's enough to write to it: a message, a document, a summary, some math, a reminder. None of that needs a name.

## Every day

| Say something like | What it does | Name |
|---|---|---|
| "let's start", "my goals changed" | Four questions and you get your plan for the week. That same day it solves what eats most of your time. | `/kickoff` |
| "open my board" | The page with your week, your goals, your messages and your documents. It's the one the icon opens. | `/board` |
| "where was I?" | Tells you where you left off and what's next. | `/pickup` |
| "what do you know about me?", "forget that" | A page with everything it knows about you, to fix it, delete it or take it with you. | `/about-me` |
| "don't let that happen again" | Saves your correction as a rule, with your yes. If a program can check it, it checks itself. | `/rule` |
| "help me think through…", "interview me about…" | One question at a time until what's in your head is written down. | `/interview` |
| "every Monday at 8, tell me who owes me" | Does it on its own at that time, and it's written when you open. You sign it once and take it out whenever you like. | `/every` |
| "I have a midterm on Friday, quiz me on this" | Takes the questions from your notes, your slides or the recorded class, each with the line it came from, and spreads them until the exam. You practice on a page that uses none of your plan. | `/study` |
| "show me my network" | What's yours as a 3D network. | `/network` |
| "let's level up", "what else could I do?" | Once a week: it takes something off your hands, or gets a goal further than you expected, with the first piece already done. If you like, it arrives on its own every Monday. | `/leveling` |

## To sell and look after clients

| Say something like | What it does | Name |
|---|---|---|
| "I'm meeting a clinic tomorrow" | Gets the meeting ready. Afterwards it turns the notes into a diagnosis: whether it's worth it, who decides and what's missing. | `/discovery` |
| "quote the bakery" | A one-page quote, or a proposal with three options and their prices. | `/proposal` |
| "find out how to…" | Looks in reliable sources and saves what it learned, with the source. | `/learn` |

## For bigger jobs

| Say something like | What it does | Name |
|---|---|---|
| "show me everything to approve" | A page to approve, adjust or redo many pieces with one key. | `/review-page` |
| "I'm off, keep going" | Asks everything before you leave, works, and sums it up when you're back. | `/away` |
| "add this project" | Shows it a new folder, note or tool. | `/connect` |

## To look after what's yours

| Say something like | What it does | Name |
|---|---|---|
| "publish it", "send this to the client" | The door before anything goes out: what changed, what happens if it fails, how to undo it, and your yes. | `/publish` |
| "is this safe?" | A security check with a traffic light, including Colombia's data protection law (1581). | `/security-check` |
| "what's broken?" | Checks, with evidence, that Atajo remembers, organizes and protects. | `/audit` |

## For programmers, and for making videos

These come turned off, so they don't get in the way of people who don't need them. Atajo uses them if you ask, and "turn on the coding skills" keeps them at hand, with their names.

| Say something like | What it does | Name |
|---|---|---|
| "take issue 42" | From the issue to a draft PR, with tests and a reviewer. It never merges. | `/implement` |
| "take it all the way to production" | You sign a list of changes and it takes them to your live site without asking about each one: it tests, another agent reviews, it goes up and it checks the site is still healthy. If something breaks, it goes back, fixes it and carries on. | `/production` |
| "review PR 42" | The verdict first and every finding proven. It doesn't change files. | `/review-pr` |
| "build me an app for…" | From idea to published, with a team of agents and your yes each time something goes out. | `/app` |
| "make it look premium" | Raises the visual level of a site that already exists, measured before and after. | `/design` |
| "which model should I use?" | Picks model, effort and limits before launching agents, and reports the cost. | `/orchestrate` |
| "have Codex check it" | Hands a short job to Codex, if you have it installed. | `/codex` |
| "put a team together to…" | Splits the job among two to four agents that work at the same time. | `/team` |
| "hand this to another session" | Leaves the work written down so another conversation or agent can pick it up. | `/handoff` |
| "edit this video" | From a phone clip to a vertical video with cuts and subtitles. Experimental: it needs ffmpeg, whisper and Remotion. | `/video` |

## Only want some of them?

Atajo is also a Claude Code plugin marketplace. The plugins carry the skills in Spanish, with their Spanish names; they answer you in your language. For the English names, install the whole thing.

```text
/plugin marketplace add davidricardobc/atajo
/plugin install nucleo@atajo
```

| Plugin | What's in it |
|---|---|
| `nucleo` | The everyday ones: arranque, tablero, retomar, entrevista, leveling, auditoria, conectar, red, ausente, cada, estudiar, regla, memoria, revision |
| `ventas` | Sales: diagnostico, propuesta, aprender |
| `guardia` | Safety: seguridad, publicar |
| `taller` | The workshop: codex, equipo, implementar, revisar-pr, produccion, orquestar, relevo, app, diseno, video |

The skills work with Atajo's files. In a folder without it, they tell you and offer to install it: the page, the memory and the guard come with the full install.

## Your own

When you repeat something three times, `/leveling` offers to turn it into a skill. You can also copy one from `.claude/skills/` with a name that starts with `mi-`, for example `mi-proposal`, and change it. Updates don't touch anything that starts that way.

[Back to the start](../README.en.md)
