// The whole film is one scene on one clock. Nine beats (chapters), one cast of cubes, no cuts.
// Everything here is a pure function of film time T, so any frame can be drawn on its own.

import * as THREE from 'three';
import { data } from 'wrapped-data';
import { story, fmt, pct } from '../story.js';
import { NOISE } from '../engine/glsl.js';
import { createPost } from '../engine/post.js';
import { fitCamera } from '../engine/camera.js';
import { ease, clamp01, mix } from '../engine/math.js';
import { CUT, BEAT, HITS, beatsFor, filmTime, win, bar } from '../film/timeline.js';
import { createCubes, revealed, calendarPos, firstPos, TILE_X, RIVER, TOP, THEMES, OPEN_AT, BAR_X0, BAR_P, BAR_SEC_Z, rowY, barGrown, monthX, monthTop, COLLAPSE } from '../film/cubes.js';

const t = data.totals;
const beats = beatsFor(story.captions);
// Shrink a line that would run off the frame (an estimate: about 0.56 em per character in the display face).
const fit = (text, size, maxW, em = 0.56) => Math.min(size, Math.floor(maxW / (Math.max(1, String(text).length) * em)));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayLabel = (i) => { const d = data.days[i][0]; return `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}`; };
const INK = '#f3f6fb', DIM = '#9aa7ba', GREEN = '#4ae06a', VIOLET = '#b592ff', AMBER = '#ffac5c';

// ── camera path: time, position, look-at, lens ───────────────────────────────
const first = firstPos; // where the first cube lives
const fx = first[0], fz = first[2];
const KEYS = [
  // open: one cube
  [0, [fx + 3.4, 2.6, fz + 10.5], [fx, 2.5, fz], 30],
  [11.0, [fx + 2.2, 2.3, fz + 7.2], [fx, 2.3, fz], 30],
  // year: follow the sweep, then lift to the whole skyline
  [12.8, [fx + 5, 3.2, fz + 13], [fx + 5, 1.6, 0], 32],
  [15.4, [-10, 7, 24], [-4, 3, 0], 34],
  [18.5, [2, 15, 49], [0, 7.5, 0], 34],
  [21.4, [6, 17, 50], [1, 8, 0], 34],
  // the contribution graph, seen from above
  [23.0, [0, 330, 9], [0, 0, -2.2], 5.5],
  [24.9, [-0.5, 330, 10], [-0.4, 0, -2.2], 5.5],
  // the streak
  [26.5, [-15, 15, 40], [-8, 9, 0], 34],
  [28.48, [-9, 14, 43], [-6, 9.5, 0], 34],
  [33.05, [5, 12, 46], [0, 7.5, 0], 34],
  // the biggest project: over the river, then down along it
  [36.2, [0, 46, 92], [0, 4, -40], 40],
  [41, [-22, 25, 66], [2, 4, -50], 40],
  [47, [24, 19, 58], [-3, 5, -56], 40],
  [52.7, [10, 30, 44], [0, 8, -46], 40],
  // network
  [56.5, [34, 30, 6], [0, 7, -46], 40],
  [60.5, [50, 26, -22], [0, 8, -46], 40],
  // top five
  [62.0, [-14, 0, 80], [-14, 0, 0], 30],
  [66, [-12, 0, 79], [-13.5, 0, 0], 30],
  [70.2, [-10, 0, 78], [-13, 0, 0], 30],
  [72.3, [3, -3.5, 113], [3, -3.5, 0], 30],
  [77.6, [7, -3.5, 110], [4, -3.5, 0], 30],
  // months
  [80, [-4, 18, 124], [0, 11, 0], 30],
  [86.85, [6, 17, 120], [0, 11, 0], 30],
  // themes
  [90, [3, 2, 106], [7.5, 2.5, 0], 34],
  [103.63, [12, 2, 106], [7.5, 2.5, 0], 34],
  // galaxy
  [106.6, [0, 62, 96], [0, 14, 0], 34],
  [110.0, [0, 34, 104], [0, 6, 0], 34],
  [111.6, [0, 2, 108], [0, 0, 0], 34],
  [COLLAPSE, [0, 1, 100], [0, 0, 0], 34],
  [120.5, [0, 3, 94], [0, 0, 0], 34],
];
// The rig. Each key is turned into: where it looks, the direction it looks from (azimuth, elevation),
// how much of the world fits in frame at the subject ("size"), and the lens. Those are interpolated
// separately with a shape-preserving cubic, so moves are orbits, a lens change is a dolly zoom that keeps
// the subject the same size, and nothing overshoots a key.
const RIG = KEYS.map(([time, p, l, fov]) => {
  const dx = p[0] - l[0], dy = p[1] - l[1], dz = p[2] - l[2], d = Math.hypot(dx, dy, dz);
  return { time, v: [l[0], l[1], l[2], Math.atan2(dx, dz), Math.asin(dy / d), Math.log(d * Math.tan((fov * Math.PI) / 360)), fov] };
});
for (let k = 1; k < RIG.length; k++) { let a = RIG[k].v[3]; const prev = RIG[k - 1].v[3]; while (a - prev > Math.PI) a -= 2 * Math.PI; while (a - prev < -Math.PI) a += 2 * Math.PI; RIG[k].v[3] = a; }
{
  const n = RIG.length;
  for (let c = 0; c < 7; c++) for (let k = 0; k < n; k++) {
    const h0 = k > 0 ? RIG[k].time - RIG[k - 1].time : 0, h1 = k < n - 1 ? RIG[k + 1].time - RIG[k].time : 0;
    const d0 = k > 0 ? (RIG[k].v[c] - RIG[k - 1].v[c]) / h0 : 0, d1 = k < n - 1 ? (RIG[k + 1].v[c] - RIG[k].v[c]) / h1 : 0;
    let m = 0;
    if (k === 0) m = d1; else if (k === n - 1) m = d0;
    else if (d0 * d1 > 0) { const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; m = (w1 + w2) / (w1 / d0 + w2 / d1); }
    (RIG[k].m ||= [])[c] = m;
  }
}
const rigV = new Array(7);
function path(T, out) {
  let k = 0; while (k + 2 < RIG.length && RIG[k + 1].time <= T) k++;
  const a = RIG[k], b = RIG[k + 1], dt = b.time - a.time, u = clamp01((T - a.time) / dt), u2 = u * u, u3 = u2 * u;
  for (let c = 0; c < 7; c++) rigV[c] = (2 * u3 - 3 * u2 + 1) * a.v[c] + (u3 - 2 * u2 + u) * dt * a.m[c] + (-2 * u3 + 3 * u2) * b.v[c] + (u3 - u2) * dt * b.m[c];
  // a little life in every hold: the camera breathes around its subject
  const az = rigV[3] + Math.sin(T * 0.23) * 0.006, el = Math.min(1.55, rigV[4] + Math.sin(T * 0.31 + 1) * 0.004), fov = rigV[6];
  const d = Math.exp(rigV[5]) / Math.tan((fov * Math.PI) / 360) * (1 + Math.sin(T * 0.17) * 0.004), ce = Math.cos(el);
  out.l[0] = rigV[0]; out.l[1] = rigV[1]; out.l[2] = rigV[2];
  out.p[0] = rigV[0] + d * ce * Math.sin(az); out.p[1] = rigV[1] + d * Math.sin(el); out.p[2] = rigV[2] + d * ce * Math.cos(az);
  out.fov = fov;
}

export default {
  id: 'wrapped',
  title: `${data.name} · ${data.year} Wrapped`,
  hud: false,
  beats,
  notes: beats.map((b) => b.caption),
  create(ctx) {
    const { gfx, view } = ctx;
    ctx.type.font('display', { family: 'Geist', weight: 900 }).font('head', { family: 'Geist', weight: 700 }).font('body', { family: 'Geist', weight: 500 }).font('mono', { family: '"Geist Mono"', weight: 500 });

    const hdr = gfx.target({ type: THREE.HalfFloatType, depth: true, samples: ctx.mobile ? 0 : 4 });
    const ldr = gfx.target();
    const post = createPost(ctx);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 1200);
    const cubes = createCubes();
    scene.add(cubes.mesh);
    const FOG = [0.006, 0.011, 0.02];
    cubes.mat.uniforms.uFog.value.fromArray(FOG);

    // Sky: a dark gradient with slow haze and a few stars. Shaded in linear light, under the cubes.
    const sky = gfx.pass(NOISE + /* glsl */ `
      uniform float uStars, uHaze, uIn; uniform vec2 uPan; uniform vec3 uTint;
      void main(){
        vec2 p = centered();
        float n = fbm(p * 1.2 + uPan + vec2(uTime * .012, 0.));
        float n2 = fbm(p * 2.3 - uPan * 1.6 + vec2(0., uTime * .017) + n);
        vec3 c = mix(vec3(.011, .019, .033), vec3(.0025, .004, .009), smoothstep(-1.1, 1.0, p.y + (n - .5) * .8));
        c += uHaze * uTint * smoothstep(.42, .9, n2) * (.6 + .4 * n);
        vec2 q = (p + uPan * .35) * 70.; vec2 g = floor(q), f = fract(q) - .5; float h = hash12(g);
        float star = step(.988, h) * smoothstep(.2, 0., length(f + (hash22(g) - .5) * .5)) * (.55 + .45 * sin(uTime * (1. + h * 3.) + h * 40.));
        c += uStars * star * vec3(.55, .72, 1.) * 1.6;
        o = vec4(c * uIn, 1.);
      }`, { uStars: 0, uHaze: 1, uIn: 1, uPan: [0, 0], uTint: [0.012, 0.05, 0.045] });

    // Floor under the skyline: a faint grid that fades with distance.
    const floorMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uA: { value: 0 }, uR: { value: 30 }, uC: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vW; uniform float uA, uR; uniform vec2 uC;
        void main(){
          vec2 g = abs(fract(vW.xz - .5) - .5); vec2 w = fwidth(vW.xz) * 1.2;
          float line = max(1. - smoothstep(0., w.x + .02, g.x), 1. - smoothstep(0., w.y + .02, g.y));
          float r = length((vW.xz - uC) / vec2(uR, uR * .45));
          float fall = exp(-r * r);
          gl_FragColor = vec4(vec3(.02, .1, .06) * (.5 + 2.2 * line), uA * fall * (.35 + .65 * line));
        }`,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), floorMat);
    floor.position.y = -0.01; scene.add(floor);

    // The empty calendar: one dark tile per day of the year so far. Days with no contributions stay dark.
    const nDays = data.days.length;
    const tileMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.03, 0.046, 0.062) }), nDays);
    tileMesh.frustumCulled = false; scene.add(tileMesh);
    const tileAt = data.days.map((_, d) => calendarPos(d, 0));

    // One marker per repository created this year, under its month.
    const nRepos = t.reposCreated, repoGeo = new THREE.BoxGeometry(1, 1, 1);
    const repoMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.35, 1.6) });
    const repoMesh = new THREE.InstancedMesh(repoGeo, repoMat, nRepos); repoMesh.frustumCulled = false; scene.add(repoMesh);
    const repoSlot = []; data.repoMonths.forEach((n, m) => { for (let k = 0; k < n; k++) repoSlot.push([m, k]); });
    const mat4 = new THREE.Matrix4();

    // Scrims: soft dark regions that keep text legible over bright cubes. Part of the picture, not a box.
    const scrim = gfx.pass(/* glsl */ `
      uniform sampler2D tA; uniform vec4 uB0, uB1; uniform vec2 uS; uniform float uFade;
      float box(vec4 b, vec2 d){ vec2 q = (d - b.xy) / b.zw; return exp(-dot(q, q) * 1.4); }
      void main(){
        vec2 d = design(); vec3 c = texture(tA, vUv).rgb;
        c *= 1. - uS.x * box(uB0, d); c *= 1. - uS.y * box(uB1, d);
        o = vec4(c * (1. - uFade), 1.);
      }`, { tA: null, uB0: [0, 0, 1, 1], uB1: [0, 0, 1, 1], uS: [0, 0], uFade: 0 });

    // ── text ───────────────────────────────────────────────────────────────
    const layer = ctx.overlay();
    const lines = [];
    /** A line of type that rises in at `a` and fades out by `b` (film seconds). */
    function say(text, o, a, b, extra = {}) {
      const blk = ctx.text(text, { font: 'display', color: INK, tracking: o.font === 'mono' ? 0.08 : -0.02, ...o });
      const it = { blk, a, b, y: blk.o.y, x: blk.o.x, stag: extra.stag ?? Math.min(0.03, 0.55 / Math.max(1, blk.glyphs.length)), slam: !!extra.slam, pin: extra.pin || null, T: 0, ...extra };
      blk.animate((g, fx) => {
        const q = ease.out5(clamp01((it.T - it.a - g.n * it.stag) / 0.75));
        if (it.slam) { fx.scale = mix(1.5, 1, q); fx.alpha = q; } else { fx.dy = (1 - q) * g.size * 1.08; fx.clip = 1; }
      });
      layer.add(blk); lines.push(it);
      return it;
    }
    const big = (x, y, size, extra = {}) => ({ x, y, size, font: 'display', ...extra });
    const sub = (x, y, size = 40, extra = {}) => ({ x, y, size, font: 'body', color: DIM, tracking: 0, ...extra });
    const mono = (x, y, size = 26, extra = {}) => ({ x, y, size, font: 'mono', color: DIM, ...extra });
    const C = { align: 'center', valign: 'middle' };

    // 0 · open
    const O = story.open;
    say(O.eyebrow, mono(960, 262, 26, { ...C, tracking: 0.32 }), 1.9, 5.9);
    say(O.title, big(960, 372, fit(O.title, 150, 1700), C), 2.3, 5.9);
    say(O.byline, sub(960, 492, fit(O.byline, 38, 1700, 0.5), C), 3.3, 5.9);
    say(O.line, big(960, 372, fit(O.line, 92, 1700), C), 6.5, 11.5);
    // 1 · year
    const counter = say('0', big(132, 118, 210, { font: 'display' }), CUT.year + 0.15, 21.3, { stag: 0 });
    say(`contributions in ${data.year}`, sub(140, 348, 44), CUT.year + 0.5, 21.3);
    say(`${fmt(t.activeDays)} of ${fmt(t.days)} days`, big(132, 126, 150), 21.66, 24.5);
    say(`at least one contribution on ${pct(t.activeDays / t.days)} of them`, sub(138, 300, 42), 22.1, 24.5);
    say(`${t.streak} days straight`, big(132, 126, 150), 24.76, 26.2);
    say(`${dayLabel(t.streakStart)} → ${dayLabel(t.streakEnd)}  ·  longest streak`, sub(138, 300, 42), 25.0, 26.2);
    say(`${t.bestDayCount} in one day`, big(132, 126, 150), 26.31, 28.25);
    say(`${dayLabel(t.bestDay)}  ·  biggest day`, sub(138, 300, 42), 26.55, 28.25);
    // 2 · the turn
    say(story.turn[0], big(960, 330, fit(story.turn[0], 100, 1700), C), 28.95, 31.25);
    say(story.turn[1], big(960, 330, fit(story.turn[1], 130, 1700), C), 31.5, 33.0);
    // 3 · the biggest project
    const H = story.hero;
    say(H.eyebrow, mono(134, 108, 24, { tracking: 0.3 }), bar(7), 40.0);
    say(H.name, big(128, 142, fit(H.name, 148, 1500)), bar(7) + 0.15, 40.0);
    if (H.tagline) say(H.tagline, sub(136, 316, fit(H.tagline, 44, 1500, 0.5)), bar(7) + 0.75, 40.0);
    say(H.stat, mono(136, H.tagline ? 388 : 322, 28, { color: GREEN }), bar(8), 40.0);
    if (t.prs) {
      say(`${fmt(t.prs)} pull ${t.prs === 1 ? 'request' : 'requests'}`, big(128, 126, 138, { color: VIOLET }), bar(9), 46.3);
      if (story.pullRequests) say(story.pullRequests, sub(136, 290, fit(story.pullRequests, 42, 1500, 0.5)), bar(10), 46.3);
    }
    if (t.issues) {
      say(`${fmt(t.issues)} ${t.issues === 1 ? 'issue' : 'issues'}`, big(128, 126, 138, { color: AMBER }), bar(11), bar(12) - 0.25);
      if (story.issues) say(story.issues, sub(136, 290, fit(story.issues, 42, 1500, 0.5)), bar(11) + 0.6, bar(12) - 0.25);
    }
    const SP = story.spotlight;
    if (SP) {
      say(SP.big, big(128, 126, fit(SP.big, 138, 1500)), bar(12), 52.45);
      say(SP.small, sub(136, 290, fit(SP.small, 46, 1500, 0.5), { color: '#b9f5cf' }), bar(12) + 0.45, 52.45);
    }
    say('■ commits', mono(134, 962, 26, { color: GREEN }), 34.6, 61.2); say('■ pull requests', mono(340, 962, 26, { color: VIOLET }), 34.75, 61.2); say('■ issues', mono(640, 962, 26, { color: AMBER }), 34.9, 61.2);
    const S2 = story.second;
    if (S2) {
      say(S2.lead, big(128, 126, fit(S2.lead, 84, 1650)), 53.4, 57.1);
      say(S2.name, big(128, 126, fit(S2.name, 148, 1500)), 57.4, 61.2);
      say(S2.tagline, sub(136, 300, fit(S2.tagline, 40, 1650, 0.5)), 57.9, 61.2);
    }
    // 4 · the countdown (on the hits)
    say(story.top.title, mono(1790, 84, 26, { align: 'right', tracking: 0.3 }), CUT.top5 + 0.1, 77.3);
    const rows = TOP.map((g, r) => {
      const hit = HITS[4 - r];
      return {
        r, g,
        name: say(`${r + 1}   ${g.name}`, big(0, 0, 46, { valign: 'bottom', font: 'head', tracking: -0.01 }), hit, 77.3, { pin: true }),
        num: say(fmt(g.n), mono(0, 0, 30, { valign: 'middle', color: INK }), hit + 0.35, 77.3, { pin: true }),
      };
    });
    // the countdown, big, on the empty side of the frame
    TOP.forEach((g, r) => {
      const hit = HITS[4 - r], end = r === 0 ? HITS[5] - 0.12 : HITS[5 - r] - 0.1;
      say(`#${r + 1}`, big(1400, 300, 400, { align: 'center', color: r === 0 ? INK : '#c9d3e2' }), hit, end, { slam: true, stag: 0.02 });
      say(g.name, big(1400, 730, fit(g.name, 64, 900), { align: 'center', font: 'head', tracking: -0.01 }), hit + 0.12, end);
      say(`${fmt(g.n)} contributions`, mono(1400, 822, 28, { align: 'center' }), hit + 0.25, end);
    });
    say(story.top.big, big(1790, 610, fit(story.top.big, 150, 1100), { align: 'right' }), HITS[5], 77.3);
    say(story.top.small, sub(1790, 782, fit(story.top.small, 48, 1100, 0.5), { align: 'right', color: INK }), HITS[5] + 0.3, 77.3);
    if (data.languages.length) say(data.languages.slice(0, 4).map((l) => `${pct(l.share)} ${l.name}`).join('   ·   '), mono(1790, 900, 26, { align: 'right' }), HITS[6], 77.3);
    // 5 · months
    say(`${t.reposCreated} new ${t.reposCreated === 1 ? 'repo' : 'repos'}`, big(128, 96, 124), 78.3, 86.4);
    if (t.reposCreated > 1) say(`one every ${(t.days / t.reposCreated).toFixed(1)} days`, sub(136, 242, 44), 78.9, 86.4);
    if (t.reposCreated) say('■ one new repo', mono(134, 962, 26, { color: '#dfe6f5' }), 79.2, 86.4);
    const monthPins = MON.map((m, i) => say(m.toUpperCase(), mono(0, 0, 22, { align: 'center', valign: 'top' }), 78.6 + i * 0.07, 86.4, { pin: true }));
    const launches = data.launches.filter((l) => story.launches.includes(l.name)).map((l, k) => ({ l, it: say(l.name, sub(0, 0, 27, { valign: 'bottom', color: INK, font: 'head' }), 80.2 + k * 0.55, 86.4, { pin: true }) }));
    launches.forEach(({ it }) => { it.blk.rotation = -0.5; });
    // 6 · themes
    const TH_OUT = OPEN_AT - 0.25, TH_AT = [bar(25) - BEAT, bar(25) + 2 * BEAT, bar(26) + BEAT];
    say(story.themes.title, mono(960, 84, 26, { ...C, tracking: 0.32 }), 87.3, TH_OUT);
    const themePins = THEMES.map((th, k) => (k < 3 ? {
      th,
      p: say(pct(th.share), big(0, 0, k === 0 ? 124 : 92, { align: 'center', valign: 'top' }), TH_AT[k], TH_OUT, { pin: true }),
      n: say(th.name, sub(0, 0, 34, { align: 'center', valign: 'top', color: INK }), TH_AT[k] + 0.3, TH_OUT, { pin: true }),
    } : { th, n: say(th.name, sub(0, 0, 26, { valign: 'middle', color: '#c6d0df' }), bar(27) + (k - 3) * 0.2, TH_OUT, { pin: true }) }));
    const OS = story.open_source;
    say(OS.title, mono(960, 84, 26, { ...C, tracking: 0.32 }), OPEN_AT, 103.2);
    say(OS.big, big(960, 880, fit(OS.big, 92, 1700), C), OPEN_AT + 0.1, 103.2);
    say(OS.small, sub(960, 968, fit(OS.small, 36, 1700, 0.5), { ...C, color: INK }), OPEN_AT + 0.6, 103.2);
    // 7 · persona
    say(story.persona[0], big(960, 250, fit(story.persona[0], 110, 1700), C), 104.3, 106.5);
    say(story.persona[1], big(960, 250, fit(story.persona[1], 110, 1700), C), 106.75, 109.0);
    say(story.persona[2], sub(960, 250, fit(story.persona[2], 56, 1700, 0.5), { ...C, color: INK }), 109.3, 111.5);
    // 8 · finale
    const AR = story.archetype;
    say(AR.eyebrow, mono(960, 404, 28, { ...C, tracking: 0.36, color: '#cfd8e6' }), CUT.finale + 0.25, 114.55);
    say(AR.title, big(960, 540, fit(AR.title, 176, 1780, 0.62), { ...C, tracking: -0.01 }), CUT.finale, 114.55, { slam: true, stag: 0.012 });
    say(AR.line, sub(960, 668, fit(AR.line, 40, 1700, 0.5), { ...C, color: INK }), CUT.finale + 0.9, 114.55);
    const S0 = 114.77, S1 = 121;
    say(data.name, big(960, 400, fit(data.name, 96, 1500), C), S0, S1);
    story.card.slice(0, 4).forEach(([n, l], k, all) => {
      const x = 960 + (k - (all.length - 1) / 2) * 350;
      say(n, big(x, 572, 80, C), S0 + 0.25 + k * 0.12, S1);
      say(l.toUpperCase(), mono(x, 656, 22, { ...C, tracking: 0.2 }), S0 + 0.45 + k * 0.12, S1);
    });
    say(`@${data.login}  ·  ${data.year} wrapped`, mono(960, 790, 24, { ...C, tracking: 0.2 }), S0 + 0.9, S1);

    const v3 = new THREE.Vector3(), P = { p: [0, 0, 0], l: [0, 0, 0], fov: 34 };
    const project = (x, y, z) => { v3.set(x, y, z).project(cam); return { x: view.x0 + (v3.x * 0.5 + 0.5) * view.w, y: view.y0 + (-v3.y * 0.5 + 0.5) * view.h, ok: v3.z < 1 }; };
    let T = 0, fade = 0, scr = { b0: [0, 0, 1, 1], b1: [0, 0, 1, 1], s: [0, 0] };

    return {
      update(s) {
        T = filmTime(s);
        // camera
        path(T, P);
        cam.position.set(P.p[0], P.p[1], P.p[2]);
        cam.up.set(0, 1, 0); cam.lookAt(P.l[0], P.l[1], P.l[2]);
        fitCamera(cam, gfx, { fov: P.fov, fit: 0.72 });
        cam.updateMatrixWorld();

        // cubes
        const fPr = win(T, bar(9) - 0.3, bar(9) + 0.5) * (1 - win(T, 46.2, 46.9)), fIs = win(T, bar(11) - 0.3, bar(11) + 0.5) * (1 - win(T, bar(12) - 0.4, bar(12) + 0.1));
        RIVER.pr = fPr; RIVER.is = fIs; RIVER.ai = win(T, bar(12), bar(12) + 0.5) * (1 - win(T, 52.3, 52.9)); RIVER.every = (story.spotlight && story.spotlight.every) || 0;
        cubes.update(T);
        // fog scales with how far the camera stands from its subject, so wide shots stay clear
        cubes.mat.uniforms.uFogD.value = 0.3 / Math.hypot(P.p[0] - P.l[0], P.p[1] - P.l[1], P.p[2] - P.l[2]);
        cubes.mat.uniforms.uCam.value.copy(cam.position);

        // floor: only under the skyline and the month columns
        const fA = win(T, CUT.year - 0.4, CUT.year + 2) * (1 - win(T, CUT.hero, CUT.hero + 1.2)) + win(T, CUT.months + 0.8, CUT.months + 2.4) * (1 - win(T, CUT.themes - 0.2, CUT.themes + 0.8));
        floorMat.uniforms.uA.value = fA * 0.3; floor.visible = fA > 0.003;
        floorMat.uniforms.uR.value = T > 60 ? 75 : mix(4, 34, win(T, CUT.year, CUT.year + 6));
        floorMat.uniforms.uC.value.set(T > 60 ? 0 : mix(first[0], 0, win(T, CUT.year, CUT.year + 6)), 0);

        // calendar tiles: ripple out from the first cube, sink away when the cubes leave
        const tIn = T > 7.5 && T < CUT.hero + 2.2;
        tileMesh.visible = tIn;
        if (tIn) {
          for (let d = 0; d < nDays; d++) {
            const q = tileAt[d], dist = Math.hypot(q[0] - fx, q[2] - fz);
            const e = ease.out3(clamp01((T - 8.2 - dist * 0.07) / 0.6)) * (1 - win(T, CUT.hero + 0.2 + (d % 13) * 0.05, CUT.hero + 1.2 + (d % 13) * 0.05));
            mat4.makeScale(0.84 * e * TILE_X, 0.04, 0.84 * e).setPosition(q[0], -0.03, q[2]);
            tileMesh.setMatrixAt(d, mat4);
          }
          tileMesh.instanceMatrix.needsUpdate = true;
        }

        // repo markers: rows of seven on the floor in front of each month
        const rIn = T > CUT.months && T < CUT.themes + 1.5;
        repoMesh.visible = rIn;
        if (rIn) for (let i = 0; i < nRepos; i++) {
          const [m, k] = repoSlot[i], e = ease.outBack(clamp01((T - 78.5 - i * 0.022) / 0.45)) * (1 - win(T, CUT.themes - 0.3, CUT.themes + 0.5 + (i % 7) * 0.05));
          mat4.makeScale(0.6 * e, 0.6 * e, 0.6 * e).setPosition(monthX(m) + ((k % 7) - 3) * 0.9, 0.3, 2.2 + Math.floor(k / 7) * 0.95);
          repoMesh.setMatrixAt(i, mat4);
        }
        repoMesh.instanceMatrix.needsUpdate = true;

        // sky
        sky.u.uTime.value = T;
        const yaw = Math.atan2(P.p[0] - P.l[0], P.p[2] - P.l[2]);
        sky.set({ uPan: [yaw * 0.6, cam.position.y * 0.004], uStars: win(T, CUT.hero, CUT.hero + 3) * 0.9 + 0.1, uIn: win(T, 0.8, 4.5, ease.out2), uHaze: 1 });

        // text
        counter.blk.set(fmt(Math.min(t.contributions, revealed(T))));
        const pin = (it, x, y, z, dx = 0, dy = 0) => { const q = project(x, y, z); it.blk.x = q.x + dx; it.y = q.y + dy; };
        const zoom = (project(1, 0, 0).x - project(0, 0, 0).x) / 25.2; // 1 in the close shot, smaller when the camera pulls back
        rows.forEach(({ r, name, num }) => {
          const sc = mix(0.78, 1, clamp01((zoom - 0.7) / 0.3));
          pin(name, BAR_X0, rowY(r) + 1.34 + 0.25, 0, 0, -4); name.blk.scale = sc;
          // the count sits just past the bar's end, clear of the end face the camera can see
          const x1 = BAR_X0 + barGrown(r, T), a = project(x1, rowY(r), 0), b = project(x1, rowY(r), -BAR_SEC_Z * BAR_P);
          num.blk.x = Math.max(a.x, b.x) + 18; num.y = a.y; num.blk.scale = sc;
        });
        monthPins.forEach((it, m) => pin(it, monthX(m), 0, 7.4, 0, 6));
        launches.forEach(({ l, it }) => pin(it, monthX(l.month) - 2.2, monthTop(l.month) + 1.2, 0));
        themePins.forEach(({ th, p, n }, k) => { if (p) { pin(p, th.c[0], th.c[1] - th.R - 1.2, th.c[2]); pin(n, th.c[0], th.c[1] - th.R - 1.2, th.c[2], 0, k === 0 ? 128 : 98); } else pin(n, th.c[0] + th.R + 1.6, th.c[1], th.c[2]); });
        fade = win(T, 119.15, 119.97, ease.in2);
        for (const it of lines) {
          it.T = T;
          const out = win(T, it.b - 0.4, it.b, ease.in2);
          it.blk.alpha = (T < it.a || T > it.b ? 0 : 1 - out) * (1 - fade);
          if (!it.pin) it.blk.x = it.x;
          it.blk.y = it.y - out * 14;
        }

        // scrims behind the headline block and the footer line, only while they are up
        const head = Math.max(win(T, CUT.year, CUT.year + 1) * (1 - win(T, 28.0, 28.5)), win(T, bar(7) - 0.2, bar(7) + 0.8) * (1 - win(T, 60.9, 61.4)), win(T, 78.2, 79) * (1 - win(T, 86.2, 86.8)));
        const mid = Math.max(win(T, 1.6, 3) * (1 - win(T, 11.2, 12)), win(T, 28.8, 29.4) * (1 - win(T, 32.8, 33.2)), win(T, 104.1, 104.8) * (1 - win(T, 111.2, 111.6)));
        const fin = win(T, CUT.finale, CUT.finale + 0.3) * (1 - win(T, COLLAPSE + 0.6, COLLAPSE + 1.6));
        if (fin > 0) { scr.b0 = [960, 590, 1100, 330]; scr.s[0] = 0.6 * fin; } else if (mid > 0) { scr.b0 = [960, T > 100 ? 250 : 360, 900, 240]; scr.s[0] = 0.5 * mid; } else { scr.b0 = [560, 230, 760, 300]; scr.s[0] = 0.62 * head; }
        const foot = Math.max(win(T, 34.5, 35.2) * (1 - win(T, 60.9, 61.4)), win(T, OPEN_AT, OPEN_AT + 0.5) * (1 - win(T, 103, 103.5)));
        scr.b1 = T > 90 ? [960, 915, 1100, 150] : [520, 962, 760, 70]; scr.s[1] = 0.5 * foot;
      },
      render(target, s) {
        gfx.clear(hdr, 0x000000);
        sky.render(hdr);
        gfx.r.setRenderTarget(hdr); gfx.r.render(scene, cam);
        post.render(hdr, ldr, { bloom: 0.7, threshold: 0.9, radius: 0.9, exposure: 1.08, vignette: 0.42, grain: 0.024, contrast: 1.06, saturation: 1.04, ca: 0.0, time: T });
        scrim.set({ tA: ldr.texture, uB0: scr.b0, uB1: scr.b1, uS: scr.s, uFade: fade }); scrim.render(target);
        layer.render(target);
      },
    };
  },
};
