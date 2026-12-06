# Contributing

Thank you for wanting to improve this. A few things make a contribution easy to accept.

## Before you open a pull request

- Open an issue first for anything larger than a fix, so the direction is agreed before you spend time.
- Work against the **sample data**. Make sure `src/data.js` does not exist in your checkout (the build then uses `examples/sample/data.js`).
- Run `npm run check`. It builds the film, takes a still of every chapter, plays it frame by frame looking for jumps, pops and flashes, and drives the live page.
- If you changed a skill, run `npm run skills`.
- For a visual change, attach frames: `node tools/wrapped/frames.mjs --out shots/pr` writes `shots/pr/sheet.png`.

## Never include real data

Do not put real GitHub data in an issue, a pull request, a screenshot or a commit: no `data/`, no `wrapped.config.json`, no `src/data.js`, no private repository names, no frames rendered from a real account. If you need to show a problem that only your data triggers, describe its shape ("one project is 95% of the year", "no pull requests") and, if you can, change `tools/wrapped/sample_data.py` to reproduce it.

Do not add music files. The one included track is there with its author's permission; nothing else can be assumed to be.

## What is welcome

- Fixes for other platforms (Linux, Windows) and other shapes of account
- Clearer skills: if an agent misread an instruction, the instruction is the bug
- New archetypes in `src/story.js`, as long as each is decided by a number in the data
- New layouts for a chapter, as long as the same cubes stay on screen and the count stays honest

## How changes are merged

`main` is protected. Every change comes in as a pull request and needs the owner's approval; the owner merges. Please keep pull requests small and about one thing.

## Licence

By contributing you agree that your contribution is licensed under the MIT licence in this repository.
