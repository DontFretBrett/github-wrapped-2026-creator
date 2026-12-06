# How the film is built

One scene, nine chapters, one clock. Everything on screen is a pure function of time, so any frame can be drawn on its own and the export is identical on every run.

## Files

| File | Role |
|---|---|
| `src/data.js` (yours, ignored by git) or `examples/sample/data.js` | The numbers. Imported as `wrapped-data`; the build picks yours if it exists |
| `src/story.js` | Every word on screen |
| `src/music.js` | Where the film's moments fall in your song |
| `src/film/timeline.js` | The clock: authored cut points, and the map between song time and authored time |
| `src/film/cubes.js` | The cast: one instanced cube per contribution, and every layout it takes |
| `src/scenes/wrapped.js` | The scene: camera path, sky, floor, calendar tiles, repo markers, all the text, post-processing |
| `src/facts.js` | Checks at start-up that the cubes add up to the totals. The film refuses to start otherwise |
| `src/engine/` | The deck engine: WebGL setup, glyph text, post-processing, the frame loop. Rarely needs changing |
| `src/main.js` | Boot, and `window.__film` for the tools: `at(T)`, `frame(T, dt, sub, shutter)`, `duration` |
| `tools/wrapped/` | Collect, inventory, build data, privacy check, song analysis, frames, film export, strips |
| `tools/shoot.mjs`, `motion.mjs`, `smoke.mjs` | Stills per chapter, the frame-by-frame motion audit, a live smoke test |

## The clock

- Scene code works in **authored time**: the seconds the film was originally cut to. `CUT`, `bar(n)`, `HITS` and the literal times beside them are all authored time. Do not rewrite them to retime the film.
- The film plays in **song time**. `toRef(songTime)` converts, piecewise-linearly, between the anchors in `src/music.js` and the authored anchors. With the default `music.js` the two are the same.
- `filmTime(s)` gives authored time from the deck's state; that is the `T` every function receives.
- `win(T, a, b)` is an eased 0→1 ramp between two times. Almost every animation is a product of `win`s.

## The cubes

`data.cubes` holds, per contribution: its day, type (0 commit, 1 pull request, 2 issue), project group, whether a pull request merged, and whether it is public. `cubes.js` precomputes per-cube facts (week, weekday, position in its day's stack, rank within its type, project and month, four random numbers) and then defines **layouts**.

A layout is a function `(i, T, o)` that writes cube `i`'s pose at time `T` into `o`: centre `x y z`, scale `sx sy sz`, colour `r g b` in linear light (values above 1 bloom), `glow`, and optional rotation `ry`. Layouts are closed-form: no state carried from frame to frame.

`SEQ` lists the layouts in order with the time each takes over and how long the hand-over lasts:

```
calendar → river → network → top5 → months → themes → vortex → ring → seed
```

During a hand-over each cube blends from the old layout to the new one on its own staggered arc (`spread` staggers them, `arc` lifts them). All cubes are posed on the CPU every frame and drawn as one instanced mesh with a small lit shader (key light, hemisphere fill, rim, glow, fog).

Layouts size themselves from the data: the skyline's height per contribution, the river's cross-section, the bars' cross-section and cube size, the month columns, the planets' radii, and the cube size in free-floating shapes all scale so the film is framed the same for a year of 500 contributions or 50,000.

## The camera

`KEYS` is a list of `[time, position, lookAt, fieldOfView]`. Each key is converted to where it looks, the direction it looks from, how much of the world fits in frame, and the lens; those are interpolated separately with a shape-preserving cubic. So moves are orbits, a lens change keeps the subject the same size, and nothing overshoots a key. Fog density follows the camera's distance to its subject, so wide shots stay clear.

## The text

`say(text, style, from, to, options)` adds a line that rises in at `from` and fades by `to` (authored seconds). Styles: `big(x, y, size)`, `sub(...)`, `mono(...)`, in a 1920×1080 design space. `{ pin: true }` lines are positioned every frame by projecting a 3D point (bar ends, month columns, planets). `{ slam: true }` scales in instead of rising. `fit(text, size, maxWidth)` shrinks a long line. Text is drawn after post-processing, so it is never bloomed or grained. Two soft scrims darken the picture behind the headline block and the footer so text stays legible; they are positioned per chapter in `update()`.

## Render order

Sky pass → the 3D scene (cubes, floor, tiles, markers) into an HDR, multisampled target → post (bloom, exposure, vignette, grain) → scrims and the final fade → text.

## Export

`tools/wrapped/film.mjs` opens the built file in headless Chrome, asks for each frame by time through `window.__film.frame`, captures it as PNG and pipes it to ffmpeg; with `--sub n` each frame averages `n` sub-frames across half the frame interval for motion blur. The song is then laid under it and faded.
