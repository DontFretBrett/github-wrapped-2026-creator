// Boot: build the deck, warm everything behind a progress bar, start at the URL hash.
//
// URL switches:
//   ?quick      skip the warm-up (faster reloads while authoring)
//   ?headless   no frame loop, no UI; drive it with window.__deck.seek(id, beat) for screenshots
//   ?px=1       force the device-pixel ratio
//   ?q=0.6      pin the quality factor (disables the automatic governor)
//   ?reduced    behave as if the viewer asked for reduced motion
//   ?clean      hide the on-screen controls and hint (for recording or presenting)
//   #scene-2    open on a scene (and optionally a beat, 1-based)

import { createDeck } from './engine/deck.js';
import { attachUI } from './engine/ui.js';
import { makeAudio } from './engine/audio.js';
import wrapped from './scenes/wrapped.js';
import { checkFacts } from './facts.js';
import { CHAPTERS, DURATION, WARP } from './film/timeline.js';
import { music } from './music.js';

const scenes = [wrapped];
const transitions = {};

// Anything that stops the deck should say so in plain words, on screen, instead of leaving a black page.
function showError(e) {
  const m = String((e && (e.message || (e.reason && e.reason.message) || e)) || 'unknown error');
  if (/ResizeObserver loop/.test(m)) return; // harmless browser noise
  console.error(e);
  const ui = document.getElementById('ui');
  let box = document.getElementById('fatal');
  if (!box) { box = document.createElement('div'); box.id = 'fatal'; box.className = 'load'; box.innerHTML = '<p class="err"></p>'; ui.append(box); }
  box.querySelector('.err').textContent = /webgl|context/i.test(m)
    ? 'This presentation needs WebGL 2, and this browser has it turned off. Try another browser, or turn on hardware acceleration.'
    : 'Something stopped the presentation from loading: ' + m;
}
window.addEventListener('error', (e) => showError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => showError(e.reason));

async function boot() {
  checkFacts(); // refuse to present numbers the data does not support
  const qs = new URLSearchParams(location.search);
  const headless = qs.has('headless');
  const canvas = document.getElementById('stage');
  const ui = document.getElementById('ui');
  let deck;
  try {
    deck = await createDeck({ canvas, scenes, transitions, headless, qs, makeAudio: headless ? null : makeAudio });
  } catch (e) {
    showError(/webgl/i.test(String(e && e.message)) ? e : new Error('WebGL context could not be created: ' + (e && e.message)));
    return;
  }
  window.__deck = deck;
  document.title = scenes[0].title;

  if (!headless && !qs.has('quick')) {
    const load = document.createElement('div'); load.className = 'load';
    load.innerHTML = '<p>Opening presentation</p><div><i></i></div>';
    ui.append(load);
    const bar = load.querySelector('i');
    await new Promise((r) => requestAnimationFrame(r)); // let the bar paint before the heavy work
    await deck.warmAll((f) => { bar.style.width = Math.round(f * 100) + '%'; });
    load.remove();
  }

  const m = /^#([a-z0-9]+)(?:-(\d+))?$/.exec(location.hash || '');
  const id = m && scenes.some((s) => s.id === m[1]) ? m[1] : scenes[0].id;
  await deck.start(id, m && m[2] ? +m[2] - 1 : 0);
  if (!headless) attachUI(deck, scenes);
  // Film control for the export and frame-grab tools: put the whole deck at song time T (seconds) and draw.
  // The scene is a pure function of T, so frames can be asked for in any order.
  const place = (T) => {
    const s = deck.runners[0].s; T = Math.max(0, Math.min(DURATION, T));
    CHAPTERS.forEach((c, i) => { const end = CHAPTERS[i + 1] ? CHAPTERS[i + 1].t : DURATION; s.p[i] = Math.max(0, Math.min(1, (T - c.t) / (end - c.t))); if (T >= c.t) s.beat = i; s.since[i] = Math.max(0, T - c.t); });
    s.t = T;
  };
  window.__film = {
    duration: DURATION, chapters: CHAPTERS, warp: WARP, song: music.file, fadeOut: music.fadeOut,
    at(T) { place(T); deck.tick(0); },
    /** One exported frame at time T; with sub > 1 the shutter stays open for `shutter` of `dt` (motion blur). */
    frame(T, dt, sub = 1, shutter = 0.5) { deck.frame(0, { sub, shutter, scrub: (k) => place(T + (sub > 1 ? (k / sub) * dt * shutter : 0)) }); },
  };
  window.ready = true; // screenshot tools wait for this
}

boot();
