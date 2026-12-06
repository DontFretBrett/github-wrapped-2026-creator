# GitHub Wrapped 2026 Creator

Turn your year on GitHub into a two-minute cinematic film, with an AI coding agent doing the work.

One cube per contribution, on screen from the first frame to the last. The cubes stack into your contribution calendar, flow as a river of merged pull requests, sort into your top projects, gather into planets for what you cared about, and collapse back to one.

![Six frames of the film, rendered from the fictional sample data](docs/preview.jpg)

*Frames rendered from the fictional sample account in `examples/sample/`. Yours will have your numbers, your project names and your words.*

## What you get

- A 1920×1080, 60 fps video file of your year, cut to the included track or to any song you supply
- Every number on screen computed from your real commits, pull requests and issues
- Private work counted but never named: you choose exactly which projects appear by name
- A film that is identical on every export, so you can fix one word and render again

## Make yours

You need: [Node](https://nodejs.org) 20 or newer, Python 3.9 or newer, [ffmpeg](https://ffmpeg.org), the [GitHub CLI](https://cli.github.com) signed in as you (`gh auth login`), and an AI coding agent that can run commands in a folder on your machine.

```bash
git clone https://github.com/DontFretBrett/github-wrapped-2026-creator.git
cd github-wrapped-2026-creator
npm install
npx playwright install chromium
npm run check
```

`npm run check` builds the film with the sample data and plays it frame by frame in a headless browser. If it passes, the machine is ready.

Then open your agent in this folder and say:

> Make my GitHub Wrapped for 2026.

The agent reads [`AGENTS.md`](AGENTS.md) and the skills in [`skills/`](skills/), asks you five questions (whose year, what may be named, what the year was about, which song, where it will be posted), and takes it from there. It will stop to show you two things: the list of what it proposes to name, and a first cut as a sheet of frames.

**Keep your own copy private.** Your film's data, config and notes are ignored by git here on purpose. If you want your work under version control, use *Use this template* to create a **private** repository of your own; do not push your year to a public fork.

## The skills

The agent instructions are packaged as [Agent Skills](https://agentskills.io): plain folders with a `SKILL.md`, readable by any agent that supports the format, and by people.

| Skill | What it covers |
|---|---|
| [`github-wrapped`](skills/github-wrapped/SKILL.md) | The entry point: the rules, the questions, the whole process |
| [`wrapped-collect-data`](skills/wrapped-collect-data/SKILL.md) | Collecting a year from GitHub, deciding what is named, building the data file |
| [`wrapped-story`](skills/wrapped-story/SKILL.md) | Finding the one true idea in the numbers and writing the on-screen words |
| [`wrapped-sync-music`](skills/wrapped-sync-music/SKILL.md) | Measuring a song and cutting the film to it |
| [`wrapped-change-the-film`](skills/wrapped-change-the-film/SKILL.md) | Changing the look, the camera, a chapter, or handling unusual data |
| [`wrapped-render-verify`](skills/wrapped-render-verify/SKILL.md) | Checking motion, exporting, verifying the real file, writing the notes |

They are linked at `.agents/skills/` and `.claude/skills/` so agents that look there find them without setup. If yours looks somewhere else, copy or link the `skills/` folder there. (The links are symbolic links; on Windows, clone with `git config core.symlinks true` or copy the folder.)

## Privacy

This tool reads everything your GitHub login can read, including private repositories, so it is built to keep that on your machine.

- **Raw data stays local.** `data/raw/` holds repository names and commit headlines. It is ignored by git and never bundled into the film.
- **Names are opt-in.** Only projects you list under `named` in `wrapped.config.json` appear on screen. Everything else is a number inside a theme you word yourself.
- **The film file carries only totals.** The built film holds counts, dates and the names you allowed. No commit messages, no repository paths, no e-mail addresses.
- **There is a check.** `npm run privacy` searches the film's data, words and build for private repository names, `owner/name` paths, e-mail addresses and token-shaped strings, and fails if it finds any.
- **A check is not judgment.** It cannot know that a tagline describes a client's project. Read the words on screen before you post.
- **Nothing is uploaded.** The tools talk to GitHub through your own `gh` login and to nothing else.

## Doing it by hand

Everything the agent does is a command you can run:

```bash
npm run collect                  # your year → data/raw/ (private)
npm run inventory                # what you worked on → data/raw/inventory.md (private)
cp wrapped.config.example.json wrapped.config.json   # then edit: what is named, which themes
npm run data                     # → src/data.js
npm run privacy                  # fails if anything private is in the film
npm run build                    # → dist/deck.html (open it in a browser: A plays it through, arrows step by chapter)
node tools/wrapped/frames.mjs    # two dozen frames → shots/film/sheet.png
npm run check                    # build + stills + motion audit + smoke test
npm run film -- --sub 8          # → dist/wrapped.mp4
```

The words are in [`src/story.js`](src/story.js). The timing to your song is in [`src/music.js`](src/music.js) (`python3 tools/wrapped/song.py your-song.mp3` measures it; needs `numpy`).

## How it works

The film is one WebGL scene in a single self-contained HTML file, built on the engine from the [cinematic deck playbook](https://github.com/DontFretBrett/cinematic-deck-playbook), which also documents the techniques behind it. Every frame is a pure function of time, which is what lets a headless browser render it frame by frame into a video that is the same on every run. `tools/wrapped/film.mjs` asks for each frame, averages sub-frames for motion blur, and pipes the result to ffmpeg with your song underneath.

The layouts size themselves to your data, so a year of 500 contributions and a year of 50,000 are framed the same way. [`skills/wrapped-change-the-film/references/architecture.md`](skills/wrapped-change-the-film/references/architecture.md) is the one-page map.

## Music

One track is included: **"Sugar Paradox 2 (Instrumental)" by DontFretBrett**, in [`music/`](music/). The film was authored against it, so out of the box every cut lands on its beats. You may use it in your own Wrapped film; [`music/README.md`](music/README.md) has the terms.

You are welcome to use any other song you have the right to use: put it in `audio/` (ignored by git) and the agent will measure it and re-cut the film to it. Or set `file: null` in `src/music.js` to export silent and add music in an editor.

## What has and has not been tested

- Built and tested on macOS with Node 26 and Chrome's GPU renderer, on one real account of about 10,000 contributions and on the sample account of about 3,000.
- Linux and Windows, very small and very large accounts, and vertical output have not been tested. The skills say what to look for.
- An agent cannot hear. It will cut the film to the measured beats of your song and tell you to listen before you post.

## Contributing

Issues and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). Never include real GitHub data in an issue or pull request.

## Credits and licence

The code is MIT, see [LICENSE](LICENSE); the included song has its own terms in [`music/README.md`](music/README.md). The rendering engine comes from the [cinematic deck playbook](https://github.com/DontFretBrett/cinematic-deck-playbook). Built with [three.js](https://threejs.org), [esbuild](https://esbuild.github.io) and [Playwright](https://playwright.dev). The typeface is Geist, under the SIL Open Font License (`assets/fonts/GEIST-LICENSE.txt`).

Not affiliated with GitHub.
