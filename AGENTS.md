# Agent instructions

This repository makes a cinematic "GitHub Wrapped" film of one person's year of code. A working film with fictional sample data is already here. Your job is to put a real person's year into it and deliver a video file they are happy to post.

**Start with [`skills/github-wrapped/SKILL.md`](skills/github-wrapped/SKILL.md).** It is the entry point and hands off to the others:

| When you are | Read |
|---|---|
| Starting, or unsure what comes next | `skills/github-wrapped/SKILL.md` |
| Collecting data, deciding what is named | `skills/wrapped-collect-data/SKILL.md` |
| Writing the words on screen | `skills/wrapped-story/SKILL.md` |
| Cutting to a song | `skills/wrapped-sync-music/SKILL.md` |
| Editing anything under `src/` except `story.js` and `music.js` | `skills/wrapped-change-the-film/SKILL.md` |
| Checking, exporting, handing over | `skills/wrapped-render-verify/SKILL.md` |

## Rules

1. **Private stays private.** `data/raw/`, `wrapped.config.json` and the inventory hold private repository names and commit headlines. Never paste them into a web search, an issue, a pull request, a public file or any outside service. Only names the person allow-listed may appear on screen or in anything you publish.
2. **Never commit a person's data to a public repository.** `data/`, `wrapped.config.json`, `src/data.js`, `NOTES.md`, `TREATMENT.md` and audio are ignored by git here on purpose. Do not force-add them. If the person wants their film under version control, it goes in a private repository of their own.
3. **Every number on screen comes from the data file.** Never type a number or a repository name into `src/story.js` or scene code.
4. **Look at the picture.** After every visual change: build, render frames, open the image. Do not judge by reading code.
5. **Do not publish for them.** No pushing, uploading or posting the film unless the person asks.
6. **Say what you could not check.** You cannot hear the music or watch real-time playback. Say so in the hand-over.
7. **No music you were not given.** Do not download a song. Use the included track (`music/`, terms in `music/README.md`), a song the person supplies and may use, or export silent.

## Commands

```bash
npm install && npx playwright install chromium   # once
npm run check                    # build + stills + motion audit + smoke test; run before finishing any change

npm run collect                  # the person's year → data/raw/   (private; uses the gh CLI they are signed in to)
npm run inventory                # → data/raw/inventory.md         (private)
npm run data                     # wrapped.config.json + data/raw/ → src/data.js
npm run privacy                  # fails if anything private is in the film's data, words or build

npm run build                    # → dist/deck.html   (uses src/data.js if it exists, else the sample)
node tools/wrapped/frames.mjs 20 45 73.5 --out shots/look      # frames at given seconds → shots/look/sheet.png
node tools/wrapped/frames.mjs --from 60 --to 78 --every 1 --out shots/top
npm run shoot                    # one still per chapter → shots/contact.png
npm run motion                   # frame-by-frame audit: jumps, pops, flashes, determinism → shots/motion/
npm run smoke                    # drive the live film; fails on console errors

python3 tools/wrapped/song.py audio/song.mp3     # tempo, first beat, sections, hits (needs numpy)
npm run film -- --sub 8          # → dist/wrapped.mp4 (1920x1080, 60 fps)
npm run film -- --size 960x540 --fps 30 --sub 1 --from 60 --to 80 --out dist/preview.mp4

npm run sample                   # regenerate the fictional sample data
npm run skills                   # validate the skills against the Agent Skills format
```

## The files that are the person's

| File | What it is | In git? |
|---|---|---|
| `wrapped.config.json` | What is named, which themes (copy from `wrapped.config.example.json`) | ignored |
| `data/raw/` | Everything collected from GitHub | ignored |
| `src/data.js` | Generated numbers the film reads | ignored |
| `src/story.js` | Every word on screen | yes: edit freely in their copy |
| `src/music.js` | Where the film's moments fall in their song | yes: edit freely in their copy |
| `audio/` | Their own song, if they do not use the included track in `music/` | ignored |
| `TREATMENT.md`, `NOTES.md` | The plan and the record (from `templates/`) | ignored |

## Working on this repository itself

If the task is improving the creator rather than making someone's film:

- Test against the sample data only (`src/data.js` must not exist, or move it aside). `npm run check` must pass.
- Any attachment or screenshot in a pull request is rendered from the sample.
- Keep the build a single self-contained HTML file with no network requests.
- A skill change must pass `npm run skills`. Keep each `SKILL.md` under 500 lines; put depth in `references/`.
- `main` is protected. Changes arrive by pull request and are merged by the owner.
