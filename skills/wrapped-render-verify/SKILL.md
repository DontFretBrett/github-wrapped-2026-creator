---
name: wrapped-render-verify
description: Check, export and verify the finished GitHub Wrapped film, looking at frames and motion strips, running the engine checks, rendering the frame-exact MP4 with motion blur and the faded song, confirming the real file is right, making share-size copies and writing honest notes. Use for the last step of a GitHub Wrapped, when asked to render or export the video, or when a rendered film has a visual glitch to track down.
license: MIT
compatibility: Requires this repository checked out, Node 20+ with Playwright's Chromium installed, and ffmpeg and ffprobe on PATH. A GPU makes the export about twenty times faster.
metadata:
  author: DontFretBrett
  version: "1.0"
---

# Check it, export it, prove the file is right

"Done" means the person can play the file and it is correct, not that a command exited cleanly. Work through this in order.

## 1. Look at the whole film as stills

```bash
npm run build
node tools/wrapped/frames.mjs --from 2 --every 4 --size 1280x720 --cols 6 --out shots/all
```

Open `shots/all/sheet.png` and go through every frame:

- Is every line of text readable, inside the frame, and clear of bright cubes?
- Does every number on screen match `src/data.js`?
- Does any name appear that is not on the allow-list?
- Do the bars, columns and planets look right for this data (not a single sliver, not off the edge)?

Zoom in where unsure: `node tools/wrapped/frames.mjs 71.2 --size 1920x1080 --out shots/zoom`.

## 2. Look at it move

You cannot watch it play, so measure it.

```bash
npm run check          # build, a still of each chapter, the frame-by-frame motion audit, a smoke test
```

Read the motion table. For every line under "To explain":

- **JUMP** or **POP**: one frame very different from its neighbours. Open the strip in `shots/motion/` for that chapter, find the frame, and decide: intended (a hit) or a bug (something flew through the lens, something switched on in one frame). Fix bugs at the root, in the scene code. Do not hide them with a fade.
- **Flashes**: at most three full-frame flashes in any second.
- **Determinism drift** must be under 0.75: a frame has to look the same however you arrive at it.

Then check a few transitions at full size, with blur, a few frames apart:

```bash
node tools/wrapped/frames.mjs --from 33 --to 36 --every 0.25 --sub 8 --cols 6 --out shots/t-hero
```

## 3. Preview with sound

```bash
node tools/wrapped/film.mjs --size 960x540 --fps 30 --sub 1 --out dist/preview.mp4
```

About a minute. Send this to the person if you want a reaction before the long render.

## 4. Export

```bash
node tools/wrapped/film.mjs --sub 8 --crf 18          # → dist/wrapped.mp4, 1920x1080, 60 fps
```

Every frame is asked for by time and captured losslessly, so the export is identical on every run. `--sub 8` opens the shutter for eight sub-frames (motion blur). As a guide, the 3,000-contribution sample takes about eight minutes on a fast desktop GPU (about 70 ms a frame); a bigger year or a laptop takes longer, and software rendering takes far longer. The tool prints milliseconds per frame as it goes, so time a short stretch first (`--from 40 --to 46`). Run it in the background and do not start other GPU work beside it. Other sizes: `--size 1080x1920` renders, but the film is composed for 16:9; a vertical cut needs the layout work described in `wrapped-change-the-film`.

## 5. Verify the real file

```bash
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,r_frame_rate,nb_frames -of default=nw=1 dist/wrapped.mp4
ffmpeg -v error -y -i dist/wrapped.mp4 -vf "fps=1/5,scale=480:-1,tile=6x4" -frames:v 1 shots/final-contact.png
ffmpeg -v error -y -sseof -1.4 -i dist/wrapped.mp4 -vf "fps=5,scale=480:-1,tile=7x1" -frames:v 1 shots/final-tail.png
ffmpeg -sseof -0.5 -i dist/wrapped.mp4 -vn -af volumedetect -f null - 2>&1 | grep mean_volume
python3 tools/wrapped/privacy_check.py
```

Confirm, from the output and the two images:

- duration equals `anchors.end`; frame count is duration × 60; there is an audio stream unless `file` is `null` in `src/music.js`
- the contact sheet shows every chapter, in order, with its text
- the last frames go to black, **text included**
- the last half second of audio is far quieter than the body of the song
- the privacy check passes on the final build

If any of these fails, fix it and export again. Do not hand over a file with a known fault and a footnote.

## 6. Copies for sharing

```bash
ffmpeg -i dist/wrapped.mp4 -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 192k dist/wrapped-share.mp4
ffmpeg -i dist/wrapped.mp4 -vf "scale=1280:720:flags=lanczos,fps=30" -c:v libx264 -preset slow -b:v 1500k -maxrate 1800k -bufsize 3600k -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 128k dist/wrapped-720p.mp4
```

The master is large (hundreds of megabytes): thousands of small moving cubes and film grain are hard to compress. Upload the share copy; platforms re-encode anyway. The 720p copy is for messaging.

## 7. Write the notes

Copy `templates/NOTES.md` to `NOTES.md` and fill it in: the deliverables with their real numbers, every fact stated on screen with its caveat, what each check printed, what is weakest, and what you could not judge (always: how it sounds). Then tell the person, in this order: what they have, what to listen and look for, what is named on screen, and the weak spots. Plain words, no superlatives.

## Glitches and where they come from

| You see | Likely cause | Fix |
|---|---|---|
| One bright frame mid-transition | A cube passing close to the camera | Already shrunk near the lens in the cube shader; if it persists, move the camera key or the layout it flies through |
| Text over bright cubes, unreadable | Scrim does not cover that line | Move the line, or extend the scrim box in `update()` in `src/scenes/wrapped.js` |
| A label running off the frame | Long name | Shorten the display name in the config, or lower the size in the `say(...)` call |
| Camera overshoots or rolls | A camera key too close in time to its neighbours, or a big change of direction | Edit `KEYS` in `src/scenes/wrapped.js`; keys are interpolated without overshoot, but the path between two very different views still swings |
| White blob in the network chapter | Too many bright cubes overlapping with bloom | Lower their glow in `network()` in `src/film/cubes.js` |
| Software rendering (very slow export) | No GPU available to headless Chrome | The renderer line at the top of the export says which; run on a machine with a GPU, or accept the wait |
