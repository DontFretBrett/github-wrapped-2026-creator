// The film's clock.
//
// The film was authored against one piece of music. Every time written in the scene code (CUT, bar(),
// HITS and the literals beside them) is in that original "authored" time, and stays that way.
//
// Your song is described in src/music.js: where the same moments fall in YOUR track. The film plays in
// song time and converts to authored time with a piecewise-linear map between the two sets of anchors,
// so each chapter stretches or tightens to fit your song and the hits land on your hits. With the
// default src/music.js the map is the identity.

import { clamp01, ease } from '../engine/math.js';
import { music } from '../music.js';

// ── authored time (do not edit; retime in src/music.js) ──────────────────────
export const BEAT = 0.77592;          // seconds per beat of the authored track (77.3 BPM)
export const BAR = BEAT * 4;
export const DOWN = 12.35;            // the downbeat where the first section enters
export const bar = (n) => DOWN + n * BAR;

export const CUT = {
  open: 0,
  year: 12.35,        // first section in: the skyline rises
  alone: 28.4833,     // drop-out: the turn
  hero: 33.05,        // second section in: the biggest project
  second: 52.7,       // the second project
  top5: 62.0333,      // the countdown
  months: 77.6167,    // drop-out: repos by month
  themes: 86.85,      // last big section in: what you cared about
  persona: 103.6333,  // quietest passage
  finale: 111.6667,   // the drop
  end: 120,
};
/** The eight hits of the countdown: #5, #4, #3, #2, #1, the big statement, the languages line, a spare. */
export const HITS = [62.04, 64.1, 66.18, 68.24, 70.32, 72.38, 74.46, 76.52];

// ── the map between your song and authored time ──────────────────────────────
const A = music.anchors;
const REF = [0, CUT.year, CUT.alone, CUT.hero, CUT.second, ...HITS, CUT.months, CUT.themes, CUT.persona, CUT.finale, CUT.end];
const SONG = [0, A.year, A.turn, A.hero, A.second, ...A.hits, A.months, A.themes, A.persona, A.finale, A.end];
if (SONG.length !== REF.length || SONG.some((v) => typeof v !== 'number' || Number.isNaN(v))) throw new Error('src/music.js: anchors need year, turn, hero, second, eight hits, months, themes, persona, finale and end, all numbers');
for (let i = 1; i < SONG.length; i++) if (!(SONG[i] > SONG[i - 1] + 0.2)) throw new Error(`src/music.js: anchors must increase by at least 0.2 s (${SONG[i - 1]} then ${SONG[i]})`);
const lerpMap = (from, to) => (x) => {
  if (x <= from[0]) return to[0] + (x - from[0]);
  const n = from.length - 1;
  if (x >= from[n]) return to[n] + (x - from[n]);
  let k = 0; while (from[k + 1] <= x) k++;
  return to[k] + ((x - from[k]) / (from[k + 1] - from[k])) * (to[k + 1] - to[k]);
};
/** Song time (seconds into your track) → authored time. */
export const toRef = lerpMap(SONG, REF);
/** Authored time → song time. */
export const toSong = lerpMap(REF, SONG);
/** How long the film runs, in seconds of your song. */
export const DURATION = A.end;
/** The largest stretch or squeeze the map applies to any chapter (1 = none). Above about 1.5 the motion starts to look wrong. */
export const WARP = Math.max(...REF.slice(1).map((r, i) => { const k = (r - REF[i]) / (SONG[i + 1] - SONG[i]); return Math.max(k, 1 / k); }));

const REF_CHAPTERS = [
  { id: 'open', t: CUT.open },
  { id: 'year', t: CUT.year },
  { id: 'turn', t: CUT.alone },
  { id: 'hero', t: CUT.hero },
  { id: 'top5', t: CUT.top5 },
  { id: 'months', t: CUT.months },
  { id: 'themes', t: CUT.themes },
  { id: 'persona', t: CUT.persona },
  { id: 'finale', t: CUT.finale },
];
/** The chapters, with `t` in song time. */
export const CHAPTERS = REF_CHAPTERS.map((c) => ({ ...c, ref: c.t, t: toSong(c.t) }));
export const beatsFor = (captions) => CHAPTERS.map((c, i) => ({ dur: (CHAPTERS[i + 1] ? CHAPTERS[i + 1].t : DURATION) - c.t, hold: 0, caption: captions[c.id] || c.id }));

/** Song time from the deck's beat state. */
export const songTime = (s) => CHAPTERS[s.beat].t + s.at(s.beat);
/** Authored time from the deck's beat state: what the scene code works in. */
export const filmTime = (s) => toRef(songTime(s));

/** Eased 0..1 as T goes from a to b. */
export const win = (T, a, b, fn = ease.io3) => fn(clamp01((T - a) / Math.max(1e-4, b - a)));
/** 0 → 1 → 0: up over `i` seconds from a, down over `o` seconds ending at b. */
export const span = (T, a, b, i = 0.6, o = 0.5) => Math.min(win(T, a, a + i, ease.out3), 1 - win(T, b - o, b, ease.in2));
/** A decaying pulse on every beat of YOUR song (T is authored time). */
const SONG_BEAT = 60 / music.bpm;
export const onBeat = (T, sharp = 6) => { const ph = ((((toSong(T) - music.firstBeat) / SONG_BEAT) % 1) + 1) % 1; return Math.exp(-sharp * ph * SONG_BEAT); };
