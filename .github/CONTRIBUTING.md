# Contributing to Atajo

[En español](CONTRIBUTING.es.md)

Issues and pull requests are welcome in English or Spanish. If you only use Atajo, you don't need this page.

The code and its comments are in Spanish, and what a person sees exists in both languages. If your Spanish stops at `sí`, write the English and say so in the pull request: the other half gets added there. [How it's built](../docs/architecture.md) is in English and has a glossary for reading the code.

## What belongs to the kit and what belongs to the person

- **The kit** is everything git tracks: `.claude/`, `scripts/`, `plantillas/` (templates), `guias/` (guides), `idiomas/` (the English versions) and `docs/`. `.agents/` and `AGENTS.md` are copies a program makes for Codex.
- **The person's data** is ignored by git: `my-stuff/`, `inbox/` and `deliverables/` (`mis-cosas/`, `bandeja/` and `entregas/` in Spanish). Only [`scripts/lib/lugares.mjs`](../scripts/lib/lugares.mjs) knows where each thing lives.
- **What the person creates** starts with `mi-` and is ignored too. No kit file may start with `mi-`.

A change to the kit never asks anyone to edit their own files.

## Before you open a pull request

1. `node --test "scripts/pruebas/*.test.mjs"` passes. It takes about seven minutes. Each program in `scripts/` has its test in `scripts/pruebas/<name>.test.mjs`, and a bug fix comes with a test that fails without it.
2. If you touched a skill or `CLAUDE.md`, run `node scripts/sincronizar-skills.mjs`. It makes the copies again.
3. `node scripts/verificar.mjs` passes. It checks links, languages, dashes, sizes and that nothing private is tracked.
4. If you touched code, `npx prettier@3 --write "**/*.{js,mjs}"`. Prettier isn't a dependency: nothing gets installed from npm.
5. What a person reads goes in both languages: `di('español', 'English')` in the programs, and its pair in `idiomas/en/` for a skill, a guide or a template.
6. If you changed a number, the install command or a picture in the README, change it on the web page too (`docs/index.html` and `docs/en/index.html`). A test tells you if they disagree.
7. If you touched `CLAUDE.md`, the manual or a skill people use every day, measure before and after with `node scripts/medir.mjs --si --contra v1.0.0`. It uses your plan's quota and says how much. Read the answers, not only the numbers.

GitHub runs the tests on Windows, macOS and Linux and does a clean install on each.

## Things that will be sent back

- A dependency from npm.
- A rule in a prompt for something a program can check.
- Real people's data, or a key, anywhere in the repository.
- A guard that lets more through without saying which commands and why.

## Security

Don't open an issue for a hole. [Report it in private](SECURITY.md).

The rest, for whoever maintains the kit (the 3D engine, the originality check, versions), is in [the Spanish version](CONTRIBUTING.es.md).

© 2026 David Bajonero · MIT
