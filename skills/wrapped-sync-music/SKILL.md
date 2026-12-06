---
name: wrapped-sync-music
description: Cut the GitHub Wrapped film to a song by measuring its tempo, sections and hits and writing them into src/music.js, so chapters change on the music and the countdown lands on the beat. Use for step 4 of a GitHub Wrapped, when the person supplies a song or changes it, when cuts feel off the beat, or when the film needs a different length.
license: MIT
compatibility: Requires this repository checked out, ffmpeg, and Python 3.9+ with numpy for the song analysis.
metadata:
  author: DontFretBrett
  version: "1.0"
---

# Cut the film to their song

The film was authored against one track, which is included (`music/sugar-paradox-2-instrumental.mp3`) and is the default in `src/music.js`. If the person is happy with it, skip this skill: the cuts already land. For any other song you do not re-time the film by hand: you describe the new song in `src/music.js` and the film stretches each chapter to fit. For no song at all, set `file: null`; the film exports silent at 2:00.

**You cannot hear.** Everything here rests on measurements. Say so when you hand over, and ask the person to listen for whether the cuts land.

## What the film needs from a song

About two minutes of it, with this shape. Most songs with an intro, two sections, a break and a drop have it somewhere.

| Anchor | Authored at | What happens in the film | What to look for in the song |
|---|---|---|---|
| `year` | 0:12 | The skyline starts to rise | The first full section enters after the intro |
| `turn` | 0:28 | The two-line turn | A drop-out, a breakdown, or a clear thinning |
| `hero` | 0:33 | The biggest project; the river | The next section enters |
| `second` | 0:53 | The second project | A change inside that section (a new layer, a fill) |
| `hits` × 8 | 1:02 to 1:17 | The countdown: five bars slam in, then two more statements | Eight strong, evenly spaced hits: a stutter, a build, or eight downbeats two bars apart |
| `months` | 1:18 | Repos by month | A second drop-out |
| `themes` | 1:27 | Planets | The last big section enters |
| `persona` | 1:44 | Three quiet lines | The quietest passage before the end |
| `finale` | 1:52 | The archetype title slams in | The drop, or the biggest hit near the end |
| `end` | 2:00 | Fade to black | Where the film stops. The song fades out into it |

## 1. Measure

```bash
python3 tools/wrapped/song.py audio/their-song.mp3
```

It prints the tempo and first beat, a bar-by-bar table of loudness and low end with "enters" and "drops" marked, and the strongest hits. Put the song file in `audio/` (ignored by git).

## 2. Choose the anchors

1. Pick the two-minute stretch. Usually the start of the song. If the song starts slowly, you may begin later: trim it first (`ffmpeg -ss 30 -i in.mp3 -c copy audio/trimmed.mp3`) and measure the trimmed file, so time zero is the film's first frame.
2. Read the bar table. Section starts are where loudness steps up; drop-outs are where it steps down. Put `year`, `hero`, `themes` on steps up, and `turn`, `months`, `persona` on steps down.
3. Snap every anchor to a bar line: `firstDownbeat + n × 4 × secondsPerBeat`. An anchor that is a quarter of a beat off looks like a mistake.
4. For `hits`, take eight downbeats one or two bars apart inside the countdown's stretch, or eight of the listed strongest hits if they are evenly spaced. They must be at least a second apart: a bar has to finish growing before the next one lands.
5. `finale` is the one that matters most. Put it exactly on the drop.
6. Keep each chapter's length within about 1.5× of the authored one (shorter or longer). The exporter prints a note if you go past that: motion and text timing start to look wrong. If the song does not fit, choose different moments, not a bigger stretch.

## 3. Write `src/music.js`

```js
export const music = {
  file: 'audio/their-song.mp3',
  bpm: 120.0, firstBeat: 0.412,     // from song.py
  fadeOut: 4.5,                     // seconds of fade ending at anchors.end
  anchors: {
    year: 16.41, turn: 32.41, hero: 36.41, second: 56.41,
    hits: [64.41, 66.41, 68.41, 70.41, 72.41, 74.41, 76.41, 78.41],
    months: 80.41, themes: 88.41, persona: 104.41, finale: 112.41, end: 120.41,
  },
};
```

All times are seconds into the song file. They must increase. `end` sets the film's length.

## 4. Check

```bash
npm run build
node tools/wrapped/frames.mjs --out shots/music        # two dozen frames across the film
node tools/wrapped/film.mjs --size 960x540 --fps 30 --sub 1 --out dist/preview.mp4
```

- Grab a frame a little after each anchor (`node tools/wrapped/frames.mjs 16.6 32.6 36.6 ...`) and confirm the chapter has changed.
- Grab one 0.15 s after each of the first five hits: each should show a new bar starting to grow.
- Check the audio of the preview: `ffmpeg -i dist/preview.mp4 -af volumedetect -f null -` on the last second should be much quieter than the middle.
- Give the person the preview and ask them to listen for: the turn, the first hit of the countdown, and the finale. Those three carry the sync.

## Rights

The included track may be used in a Wrapped film made with this project; `music/README.md` has the terms, including the credit to give. For any other song, the person must have the right to use it where they will post the film. If they are unsure, use the included track, or export silent and let them add licensed music in their editor or on the platform. Never commit their song to a public repository.
