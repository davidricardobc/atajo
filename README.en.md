<picture><source media="(prefers-color-scheme: dark)" srcset="plantillas/red/identidad/atajo-logo.svg"><img src="plantillas/red/identidad/atajo-logo-claro.svg" width="180" alt="Atajo"></picture>

# Atajo

**Your personal operating system for Claude Code: it remembers who you are, keeps you focused on your 3 priorities and never does anything sensitive without your "yes".**

- **Who it's for:** students, salespeople, professionals and small business owners. You don't need to know how to code.
- **What you get in 10 minutes:** you answer 4 questions and your weekly plan comes out. From then on, every time you open Claude Code, it knows who you are and where you left off.
- **Cost:** Atajo is free and open source (MIT). You need a paid Claude plan, from USD 20 a month.

<img src="docs/img/red-ejemplo.jpg" alt="Atajo's 3D network with sample data: neurons of light inside a brain, with the person in the center and their priorities, projects, agents and skills connected" width="100%">

<sub>Your system in 3D, as a network of neurons inside a brain (`/network`), with sample data. It's a local page, no internet.</sub>

The kit was designed in Spanish. This page is the English version of [README.md](README.md). The English skills and guides live in `idiomas/en/`. Some documents linked below, such as `docs/` and `CONTRIBUIR.md`, are in Spanish only. A few names stay in Spanish on purpose, because the kit's files and scripts use them (`perfil/`, `bitacora/`, `decisiones/`, `conocimiento/`, `clientes/`).

## Install in 3 steps

1. **Have Claude Code** with a paid Claude plan (Pro or higher). If you don't have it, see [Don't have Claude Code?](#dont-have-claude-code-or-a-paid-plan).
2. **Paste one command:**

   Windows (open PowerShell and paste):

   ```powershell
   irm https://raw.githubusercontent.com/davidricardobc/atajo/main/scripts/instalar.ps1 | iex
   ```

   Mac or Linux (open the Terminal and paste):

   ```bash
   curl -fsSL https://raw.githubusercontent.com/davidricardobc/atajo/main/scripts/instalar.sh | bash
   ```

3. **Open it and start:**

   ```bash
   cd ~/atajo
   claude
   ```

   The first time, Claude Code asks whether you trust the folder: say yes. Then type `/kickoff`. It's 4 questions. When it's done, type `/network`.

Using VS Code or the desktop app? Open the `atajo` folder there and type `/kickoff`.

## What you get in 10 minutes

`/kickoff` asks you 4 questions, one at a time: who you are, what you want to achieve in 90 days, what you have this week and which repetitive task eats your time. In about 3 minutes it hands you your weekly plan. A real example of the output, with fictional data:

```text
Your week, Camila · Monday, November 16

Priorities (until February 15)
1. Land 3 brand design clients · signal: 3 signed contracts
2. Launch the new portfolio · signal: published with 6 cases
3. Get the studio's finances in order · signal: cash flow up to date every Friday

This week, in order
1. Write to the 5 contacts who asked for a quote in October · serves: P1 · Monday
2. Finish the bakery case for the portfolio · serves: P2 · Tuesday
3. Send the proposal to the clothing store · serves: P1 · Wednesday
4. Move October's invoices to the spreadsheet · serves: P3 · Friday

Doesn't fit this week (Parqueadero)
- Redesign my own logo

To automate
- Building quotes by hand every time: in /leveling we turn it into your first improvement.

Your next step: copy one of these requests and paste it here.
- "Let's start with task 1 of my week: tell me where to begin."
- "Draft the message for the 5 contacts who asked for a quote."
- "Let's level up: what do I do by hand that we could automate?"
```

Type `/network` and you fly into your own brain, as in the image above: you at the center, your 3 priorities around you and your tasks, decisions and skills connected. If your computer can't handle the 3D view, it opens a flat version by itself.

<p><img src="docs/img/red-cerebro.jpg" alt="The way into the network: a blue glass brain seen from outside" width="49%"> <img src="docs/img/red-tarjeta.jpg" alt="A neuron up close, with its project card and what it connects to" width="49%"></p>

The space bar runs the tour, `N` grows a new idea and `?` shows the other keys. Want to show Atajo to someone without showing your data? `node scripts/red.mjs --ejemplo` opens the network of a fictional person. The labels on the page are in Spanish for now.

Ask it "what should I focus on this week?" and it answers with your list, not a speech. If you want, you continue with part 2 of `/kickoff` (your voice, your channels and how much autonomy you give it), now or another day. For the first days there's a short guide: [your first week with Atajo](docs/primera-semana.md) (Spanish).

## First 5 uses

Paste these into Claude Code, in the Atajo folder, after `/kickoff`. Swap in your own details.

1. **Student, exam weeks:** "I have exams in three subjects in the next two weeks and I work part-time. Build my study plan by day, tell me what comes first and what stays in the Parqueadero (parking lot)."
2. **Student or recent graduate, job hunting:** "Interview me about my three best projects and write down three achievements with real numbers, nothing invented, for my resume."
3. **Salesperson, end of week:** "These are the five clients I owe a follow-up: [paste the list]. Tell me who to write first, draft each message and send nothing until I say yes."
4. **Business owner, quotes:** "I build my quotes by hand every time. Interview me with whatever questions you need and leave me a reusable quote template, with my prices and my terms."
5. **Business owner, a hard decision:** "A client is asking me for a 20% discount and I'm not sure. Ask me whatever you need, help me decide and log the decision and the why in my decision log."

At the end of the week, for anyone: "Let's level up: what am I doing by hand that we could automate?".

To put several agents to work at once (`/team`): "Tomorrow I'm meeting a bakery. Build the team and prepare the meeting for me."

## The skills

A skill is a procedure Claude follows step by step. They activate on their own when you ask for something similar, or by typing their name with `/`. To start, four are enough, plus `/team` when a task has parts that can be done at the same time:

| Skill | What it's for |
|---|---|
| `/kickoff` | 4 questions and your weekly plan comes out. Part 2, optional, fine-tunes voice, channels and autonomy. |
| `/pickup` | Tells you where you left off and what the next step is, in a new tab or after losing context. |
| `/network` | Takes you inside your system: a 3D brain with your priorities, projects, decisions, agents and skills as neurons, in a local page. |
| `/leveling` | Weekly review: picks a single improvement, builds it, tests it and levels up. |
| `/team` | Builds a team of agents (researcher, builder, writer and reviewer) that work at once; you approve what comes out. |

<details>
<summary><strong>The other 19 skills, for when you need them</strong></summary>

| Skill | What it's for |
|---|---|
| `/interview` | Pulls out what you have in your head about a plan, a decision or a client, and leaves it written down. |
| `/audit` | Checks with evidence that the system remembers, focuses, reaches and protects. A traffic light per check. |
| `/connect` | Teaches Atajo a new project, folder, file or tool by the right path. |
| `/discovery` | Turns a conversation with a client into an honest diagnosis: whether it's worth it, what they decide and what's missing. |
| `/proposal` | Builds a draft proposal with three options, installation fee and monthly fee, and milestones with acceptance tests. |
| `/learn` | Researches reliable sources, logs what was learned with its source and proposes an improvement to the system. |
| `/security-check` | Reviews your system or a client's solution, with a checklist for Colombia's Law 1581 of 2012 (Habeas Data, personal data protection). |
| `/publish` | The single gate before anything goes out: tests, impact, how to revert and your explicit "yes". |
| `/codex` | Delegates bounded tasks to Codex, if you have it installed, and reviews what it delivers. |
| `/away` | Keeps working while you're out: tests every access and asks everything before you leave, and gives you a short summary when you're back. |
| `/rule` | Turns one of your corrections into a rule in the right place, only with your "yes" to the exact text. |
| `/handoff` | Leaves the work ready for another session, another agent or another computer, with a short handover. |
| `/implement` | For people who code: takes an issue to a draft PR, with tests and a clean-context review. Never merges. |
| `/review-pr` | For people who code: reviews a PR or a diff with the verdict first and every finding proven. Changes no files. |
| `/orchestrate` | The cost gate before delegating: whether it's worth it, which model and effort, which caps, what gets verified and what it cost. |
| `/review-page` | Builds a local page to approve many pieces in little time: one per decision, your questions first and one key to approve, adjust or redo. |
| `/app` | Builds an app or a large feature end to end with a team of agents: questions, spec, parallel build, security, a real-world trial and publishing with your "yes". |
| `/design` | Raises the visual level of a site that already exists: before screenshots, a rubric-based diagnosis, changes in layers and measured verification. Doesn't change your brand without your "yes". |
| `/video` | Edits a phone take into a vertical video with cuts, color, word-by-word subtitles and graphics made with code. Experimental: needs ffmpeg, whisper and Remotion. |

</details>

The Spanish names of these skills (`/arranque`, `/retomar`, `/red`, `/equipo`, `/entrevista`, `/auditoria`, `/conectar`, `/diagnostico`, `/propuesta`, `/aprender`, `/seguridad`, `/publicar`, `/ausente`, `/regla`, `/relevo`, `/implementar`, `/revisar-pr`, `/orquestar`, `/revision`, `/diseno`) stay valid in the Spanish version of the kit.

## How it works

```mermaid
flowchart LR
    T["You"] -->|you ask| C["Claude Code<br/>reads CLAUDE.md and your manual"]
    C --> S["24 skills<br/>/kickoff, /pickup, /network..."]
    C <-->|reads and logs each step| M[("Memory in files<br/>profile, journal, decisions")]
    C -->|bounded tasks| A["Subagents and Codex"]
    H["Hooks: start, close and guard"] -.-> C
    C -->|publish, pay, delete, write to third parties| T
```

- **One coordinating agent.** Claude Code reads `CLAUDE.md` (kit rules) and `perfil/manual.md` (your rules) on opening.
- **Skills.** Each skill is a procedure in plain text: interview, proposal, weekly review, security.
- **Memory in files.** Your profile, your priorities and your return point live in Markdown files you can read and correct. No databases, no clouds.
- **You approve.** Publishing, paying, deleting or writing to someone always goes through your "yes". An automatic guard stops the typical publish commands and secret reads.

Technical detail and design decisions in [docs/arquitectura.md](docs/arquitectura.md) (Spanish).

## Requirements

- **Claude Code** with a Claude Pro, Max, Ultra, Team or Enterprise plan. The free plan doesn't include Claude Code ([source](https://code.claude.com/docs/en/setup)).
- **git**: recommended, not required. Without git, the installer downloads the zip.
- **Node.js**: optional. It turns on the automatic parts (loading your return point on opening, reminding you to close the day, the guard and the notes index). Without Node everything works in manual mode with `/pickup`.
- **Codex**: optional, only for `/codex`.
- Windows 10 or 11, macOS 13 or later, or Linux.

The installer asks for no admin permissions and installs nothing outside the Atajo folder.

## Don't have Claude Code or a paid plan?

- **You have a paid plan but not the terminal:** install the [desktop app](https://code.claude.com/docs/en/desktop-quickstart) or the VS Code extension, open the Atajo folder and type `/kickoff`. To get the folder without a terminal, use the zip (below).
- **You want to install Claude Code in the terminal:** Windows `irm https://claude.ai/install.ps1 | iex`; Mac or Linux `curl -fsSL https://claude.ai/install.sh | bash` ([official guide](https://code.claude.com/docs/en/setup)).
- **You use Codex:** Atajo ships `AGENTS.md` and a copy of the skills in `.agents/skills/`. It works without hooks: continuity goes through `/pickup`.
- **You have neither:** the guides in `idiomas/en/guias/` (pricing, client discovery, Law 1581, orchestration) work on their own as reading.

## Install without commands (zip)

On the repository page: **Code** button, then **Download ZIP**. Unzip it, open the folder with Claude Code and type `/kickoff`. If you have Node, your data files are created on their own on opening; if not, `/kickoff` creates them.

## Update and uninstall

- **Update:** run the install command again and answer "s" (the installer's prompt is in Spanish: "s" means yes). With git it runs `git pull`; without git it downloads the zip and copies only the kit's files over. Your data isn't touched. Then type `/pickup`.
- **Uninstall:** back up your data (below) and delete the `atajo` folder. That's all: Atajo installs nothing outside its folder. If you added the plugins, remove them with `/plugin` inside Claude Code.

## Your data and your privacy

Atajo separates two things:

- **The kit**: skills, scripts, guides and templates. It's in git and is updated with `git pull`. Don't edit it: your changes would clash with the update. What you create (your own skills, scripts or templates) goes in new files that start with `mi-`, and the update never touches them.
- **Your data**: `perfil/`, `bitacora/`, `decisiones/`, `entrevistas/`, `revisiones/`, `conocimiento/`, `proyectos/`, `clientes/`, `archivo/`, `conexiones.md` and `kit.local.json`. They are created from `plantillas/datos/` and are yours alone. Git ignores them, so an update never overwrites them.

Your personal rules live in `perfil/manual.md`. `CLAUDE.md` loads it on startup and Codex reads it at the start.

Privacy:

- Everything lives in text files on your computer. The only thing that travels is what Claude reads to answer you, as in any Claude Code session.
- No skill uploads your data anywhere on its own.
- Claude can edit without asking you only your data folders. The kit, `clientes/` and everything outside go through your approval.
- The backup is yours: copy the folder to a disk or to your cloud, or keep the data folders in a private repository of your own (check with `/security-check` first: `clientes/` holds data from other companies).

## Switching between English and Spanish

All 24 skills and the guides exist in both languages. The kit ships with the Spanish ones active and keeps the English ones in `idiomas/en/`. To switch to English, open a terminal in the Atajo folder and run:

```bash
node scripts/idioma.mjs en
```

Go back to Spanish with `node scripts/idioma.mjs es`. It needs Node. Your data and your `mi-` skills aren't touched, and an update with the installer keeps the language you chose.

To install straight in English: on Mac or Linux, `curl -fsSL https://raw.githubusercontent.com/davidricardobc/atajo/main/scripts/instalar.sh | ATAJO_IDIOMA=en bash`; on Windows, run `$env:ATAJO_IDIOMA = "en"` and then the install command.

For now the script messages, the data templates, `CLAUDE.md` and the folder names stay in Spanish. The English skills reply in your language.

## Want only some skills?

Atajo is also a Claude Code plugin marketplace:

```text
/plugin marketplace add davidricardobc/atajo
/plugin install nucleo@atajo
```

| Plugin | Skills |
|---|---|
| `nucleo` | kickoff, pickup, interview, leveling, audit, connect, network, away, rule, handoff, review-page |
| `ventas` | discovery, proposal, learn |
| `guardia` | security-check, publish |
| `taller` | codex, team (with its four agents), implement, review-pr, orchestrate, app, design, video |

Heads up: the skills work on the kit's files (`kit.json`, `perfil/`, `bitacora/`, `plantillas/`, `scripts/`). If you use them in a folder without the kit, the skill detects it, tells you and offers to install it. The full experience (memory, hooks, guard) comes with the kit installed.

## FAQ

**How much does it cost?** Atajo is free (MIT). What you pay is your Claude plan: from USD 20 a month with Pro. Claude's free plan doesn't include Claude Code.

**What does it do and not do?** It does: store who you are and your priorities, organize your week, stop ideas that serve no priority, prepare drafts, diagnoses and proposals, and remember where you left off. It doesn't: publish, pay, delete or write to anyone without your "yes". It doesn't replace a lawyer, an accountant or your judgment.

**How is it different from other kits?** Atajo starts with 4 questions in about 3 minutes and hands you your weekly plan before configuring anything else. It's designed for people who don't code.

**Does my data leave my computer?** Your files stay on your computer. Claude reads what it needs to answer you, as in any Claude Code session. Atajo has no server or database, and none of your data goes into the repository.

**Does it use a lot of tokens?** It uses the normal amount for Claude Code. Each skill is a short file that is only read in full when it's used, and the memory loads in a few lines on opening. If your plan runs short, use `/pickup` in a new conversation instead of continuing in a very long one.

**Do I need to know how to code?** No. You talk to Claude and it writes the files. If something fails, ask it "help me fix Atajo".

**Does it work if I have no business or clients?** Yes. Your priorities can be about study, work or personal life. The client parts don't show up.

**What happens if the context runs out or I close the terminal?** Nothing is lost. Each step is logged in `bitacora/ahora.md` on the spot. You open again and type `/pickup` (or it loads on its own if you have Node).

**Why does it ask for permission the first time?** Claude Code asks whether you trust the folder. Say yes: that's how the kit's permissions and hooks get activated.

**Can I change what it does?** Yes. Your rules go in `perfil/manual.md` (section "Reglas propias", your own rules). To change a skill, copy it into `.claude/skills/` with a name that starts with `mi-` (for example `mi-proposal`) or propose the change (see `CONTRIBUIR.md`).

**What do commit, remote, subagent and those words mean?** Claude explains them the first time. *Commit*: a saved snapshot of your files in git. *Remote*: the copy of the repository on the internet. *Push*: uploading that snapshot (it always asks for a yes). *Subagent*: another Claude session that does a bounded task. *Hook*: an automatic action on opening, on closing or before using a tool.

**Is the Law 1581 review legal advice?** No. It's a checklist with sources. Confirm with a lawyer before signing.

**Does the guard protect me from everything?** No. It's a safety net: it stops the typical publish, delete and secret-reading commands. A command written another way can get through. The underlying rule is that nothing goes out without your yes. Detail in [docs/arquitectura.md](docs/arquitectura.md) (Spanish).

**I want to contribute.** Read `CONTRIBUIR.md` (Spanish). Changes are logged in [CHANGELOG.md](CHANGELOG.md).

---

Made with Atajo · github.com/davidricardobc/atajo · © 2026 David Bajonero · [MIT License](LICENSE).

Inspired by the open-source community. Who and what, in [CREDITOS.md](CREDITOS.md).
