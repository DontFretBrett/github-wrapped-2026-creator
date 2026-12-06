---
name: wrapped-change-the-film
description: Change how the GitHub Wrapped film looks or what it shows, including colours, camera moves, layouts of the contribution cubes, text placement, adding or replacing a chapter, or fixing the picture for an unusually small, large or lopsided account. Use when the default film does not suit the person's data or story, when asked for a different look, a vertical version, or a new visualisation, and whenever scene code under src/ is edited.
license: MIT
compatibility: Requires this repository checked out and Node 20+ with Playwright's Chromium installed. Changes are WebGL scene code (three.js, GLSL) checked by rendering frames.
metadata:
  author: DontFretBrett
  version: "1.0"
---

# Change the picture

Most Wrapped films need no code changes: the data, `src/story.js` and `src/music.js` carry the person's year. Reach for this skill when the picture itself is wrong for them, or when they ask for something the film does not do.

Read [references/architecture.md](references/architecture.md) before editing. It is one page: the files, the clock, how a layout works, how the camera and the text work. Read [references/scene-rules.md](references/scene-rules.md) before writing any scene code; breaking those rules produces bugs that only show in the exported video.

## The loop

1. Say what will change and why, in one sentence. If it changes the story, update `TREATMENT.md` first.
2. Make the smallest change that does it.
3. `npm run build`, then grab frames around the change and **open the image**:
   `node tools/wrapped/frames.mjs --from 86 --to 104 --every 1.5 --size 1280x720 --cols 4 --out shots/themes`
4. When it looks right as stills, check it moving: `npm run motion` and read the strips in `shots/motion/`.
5. Finish with `npm run check`.

Never judge shader or layout work by reading the code. Never batch several visual changes before looking.

## Small changes and where they live

| To change | Edit |
|---|---|
| Any words | `src/story.js` (see the `wrapped-story` skill), not the scene |
| Timing to the music | `src/music.js` (see `wrapped-sync-music`), not the scene |
| Colours of commits, pull requests, issues, the greens of the calendar, theme planets | The colour constants near the top of `src/film/cubes.js` (`GREENS`, `C_COMMIT`, `C_PR`, `C_ISSUE`, `THEME_COL`) and the matching text colours at the top of `src/scenes/wrapped.js` |
| Sky colour, haze, stars | The `sky` pass in `src/scenes/wrapped.js` |
| Bloom, grain, vignette, exposure | The `post.render(...)` call at the bottom of `src/scenes/wrapped.js` |
| A camera move | `KEYS` in `src/scenes/wrapped.js`: `[time, position, lookAt, fieldOfView]`, times in authored seconds |
| Where a line of text sits, or its size | Its `say(text, big(x, y, size), from, to)` call; coordinates are in a 1920×1080 design space |
| Fonts | Drop `Family-weight.woff2` files in `assets/fonts/` and change the `ctx.type.font(...)` line. Check the licence allows embedding |
| How long a layout's transition takes | `SEQ` at the bottom of `src/film/cubes.js` |

## When the data is unusual

The layouts scale themselves to the size of the year, but look at these cases:

| The account | What you will see | What to do |
|---|---|---|
| Very small (under about 500 contributions) | Large cubes, a short river, a low skyline | Usually fine: it reads as hand-made. If the skyline is too low to read, raise the camera's first look-at in the `year` keys |
| Very large (over about 50,000) | Slow frames; dense shapes | It still renders. Export with `--sub 4`. If the calendar is one solid slab, that is the true picture |
| One project is nearly everything | One long bar and four slivers | True, and a story in itself. Say so in `story.top` |
| Fewer than five named projects | The countdown starts at #3 or #2, later in the chapter | Name more projects, or retime the `hits` so the first ones are close together |
| A fourth theme over about 6% | Moons overlap each other or the planets | Merge themes in the config; the builder warns about this |
| No pull requests or no issues | Those cards and lanes are simply absent | Consider replacing the `spotlight` with a number that matters for this person |
| A full year of 53 weeks | The calendar is squeezed slightly to fit the overhead shot | Nothing |
| One enormous day | One tower dominates and the rest of the skyline is low | True. If it hides everything else, cap the height in `calendar()` and say so in the notes |

## Bigger changes

- **Replace a chapter's visual.** Write a new layout function `(i, T, o)` in `src/film/cubes.js` and put it in `SEQ` in place of the old one. Keep the cubes: the film's whole idea is that the same cubes are on screen from start to finish. Do not add a second kind of object to carry numbers.
- **Add a number.** Add it to `tools/wrapped/build_data.py` → `totals`, rebuild the data, then use it in `src/story.js`. Add a line to `src/facts.js` if the picture also shows it, so the film refuses to start when picture and number disagree.
- **A vertical (9:16) version.** The text positions and camera framings are composed for 16:9. A vertical cut needs a second set of `say(...)` positions and wider camera keys; budget real time for it and check every chapter. `--size 1080x1920` alone will crop.
- **A different length.** Change `anchors.end` and the anchors before it in `src/music.js`. Chapters stretch to fit; past about 1.5× they need re-authoring.
- **Narration.** The film is built for music and on-screen text. If the person wants a voice, write the script against the chapter times, keep on-screen text to numbers and names while the voice speaks, and lay the recording in with ffmpeg. The person supplies or approves the voice.

## Things not to do

- Do not put text, numbers or labels in the DOM over the canvas: they will not be in the export.
- Do not add network requests or external assets. The build must stay one self-contained file.
- Do not use timers, `Date.now()` or unseeded `Math.random()` in anything that affects the picture.
- Do not type numbers or names into scene code. Numbers come from `data`, words from `story`.
