# Rules for scene code

These come from building the film. Each one prevents a bug that does not show in a still but does in the exported video.

1. **A frame is a pure function of time.** No timers, no `Date.now()`, no unseeded `Math.random()` in anything that affects the picture. Per-cube randomness comes from the seeded arrays `h1..h4`.
2. **`update(s)` computes, `render(target, s)` draws.** Either may be called with no time passing, out of order, or several times for one output frame (motion blur does this). Do not advance anything in them.
3. **Nothing switches on in one frame.** Ramp it with `win(...)`. A value that jumps reads as a flash or a pop.
4. **Gate a thing and every read of it with the same condition.** If a mesh is visible only between two times, its matrices are updated only then; do not read them outside that window.
5. **Limit camera speed and acceleration.** Put keys at least a second or two apart unless the cut is on a hit. Two keys with very different views and little time between them swing the camera through whatever lies between.
6. **Holds must move.** A locked-off frame looks like a freeze. The camera breathes slightly by default; keep that.
7. **At most three full-frame flashes in any second.**
8. **Numbers on screen come from the same data object as the geometry.** Never a literal. Add a check to `src/facts.js` when a new number is both shown and drawn.
9. **Shade in linear light, into the HDR target, and finish with the post pass.** Hex colours are sRGB: convert with `hexLin()` for shaders. Values above 1 bloom; use that for accents only, or everything turns to white haze.
10. **Text goes through `say()`**, in the 1920×1080 design space, drawn after post. One headline of ten words or fewer and one small line at a time. Solve legibility inside the picture (placement, scrim), not with a box.
11. **Keep cubes away from the lens.** A cube that passes within a few units of the camera fills the frame for one frame. The shader shrinks them near the lens; do not route a transition through the camera.
12. **Keep the count honest.** If you hide, merge or resize cubes for looks, the picture stops matching the number. Scale the layout, not the count.
13. **Every chapter has a caption** (one plain sentence in `story.captions`) for screen readers.
14. **Look at random frames, not only settled ones.** Transitions are where the bugs are: `npm run motion -- --random 3`.
