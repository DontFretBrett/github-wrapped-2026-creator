// The cast: one cube per contribution, on screen for the whole film.
//
// Every cube knows its day, its type (commit / pull request / issue) and its project group, straight
// from the data file (tools/wrapped/build_data.py writes it). A "layout" is a closed-form function (cube, T) → position, scale, colour. The film
// is a sequence of layouts; between two of them each cube flies on its own staggered arc. Nothing is
// simulated, so any frame can be drawn on its own.

import * as THREE from 'three';
import { data } from 'wrapped-data';
import { rng, clamp01, ease, mix, hexLin } from '../engine/math.js';
import { CUT, HITS, win, onBeat, bar } from './timeline.js';

const TAU = Math.PI * 2;
export const N = data.cubes.day.length;
const { day: DAY, type: TYPE, group: GROUP, merged: MERGED, open: OPEN } = data.cubes;
const T_ = data.totals;
// The free-floating layouts were tuned for about ten thousand cubes. A smaller year gets bigger cubes, so the
// shapes stay solid; a bigger one gets smaller cubes.
const DENS = Math.max(0.8, Math.min(2.4, Math.cbrt(10437 / N)));

// ── per-cube facts, computed once ────────────────────────────────────────────
const rand = rng(2026);
const h1 = new Float32Array(N), h2 = new Float32Array(N), h3 = new Float32Array(N), h4 = new Float32Array(N);
for (let i = 0; i < N; i++) { h1[i] = rand(); h2[i] = rand(); h3[i] = rand(); h4[i] = rand(); }

const wd0 = data.days[0][2];
export const WEEKS = Math.ceil((data.days.length + wd0) / 7);
const week = new Uint16Array(N), wday = new Uint8Array(N), stack = new Uint16Array(N), month = new Uint8Array(N);
const rankType = new Uint16Array(N), rankGroup = new Uint16Array(N), rankMonth = new Uint16Array(N), rankTheme = new Uint16Array(N);
{
  // Stack order inside a day: commits at the bottom, then pull requests, then issues.
  const byDay = data.days.map(() => []);
  for (let i = 0; i < N; i++) byDay[DAY[i]].push(i);
  const nT = [0, 0, 0], nG = {}, nM = new Array(12).fill(0), nTh = {};
  byDay.forEach((list, d) => {
    list.sort((a, b) => TYPE[a] - TYPE[b]);
    list.forEach((i, k) => {
      stack[i] = k; week[i] = Math.floor((d + wd0) / 7); wday[i] = data.days[d][2]; month[i] = +data.days[d][0].slice(5, 7) - 1;
      rankType[i] = nT[TYPE[i]]++; rankGroup[i] = nG[GROUP[i]] = (nG[GROUP[i]] ?? -1) + 1; rankMonth[i] = nM[month[i]]++;
      const th = data.groups[GROUP[i]].theme; rankTheme[i] = nTh[th] = (nTh[th] ?? -1) + 1;
    });
  });
}
{
  const sortRank = (key, out) => { const by = {}; for (let i = 0; i < N; i++) (by[key(i)] ||= []).push(i); for (const k in by) by[k].sort((a, b) => TYPE[a] - TYPE[b] || a - b).forEach((i, r) => { out[i] = r; }); };
  sortRank((i) => GROUP[i], rankGroup); sortRank((i) => month[i], rankMonth);
}
const dayCount = data.days.map((d) => d[1]);
const maxDay = Math.max(...dayCount);
// GitHub-style intensity levels 1..4 from the quartiles of the active days (0 = no contributions).
const activeSorted = dayCount.filter((n) => n > 0).sort((a, b) => a - b), qv = (p) => activeSorted[Math.floor(p * (activeSorted.length - 1))];
const QS = [qv(0.25), qv(0.5), qv(0.75)];
export const level = dayCount.map((n) => (n === 0 ? 0 : n <= QS[0] ? 1 : n <= QS[1] ? 2 : n <= QS[2] ? 3 : 4));

// The five biggest named projects, and the themes, largest first.
export const TOP = data.groups.map((g, i) => ({ ...g, i })).filter((g) => g.name).sort((a, b) => b.n - a.n).slice(0, 5);
const topRow = new Int8Array(data.groups.length).fill(-1); TOP.forEach((g, r) => { topRow[g.i] = r; });
export const THEMES = data.themes.slice(0, 7).map((t, k) => ({ ...t, k, share: t.n / N, R: 14.6 * Math.cbrt(t.n / N) }));
const themeIx = {}; THEMES.forEach((t) => { themeIx[t.name] = t.k; });
const cubeTheme = new Uint8Array(N); for (let i = 0; i < N; i++) cubeTheme[i] = themeIx[data.groups[GROUP[i]].theme] ?? THEMES.length - 1;
// Planet centres: the big three in a row, spaced by their sizes, and the small ones as a column of moons.
const PLANET = (() => {
  const R = [0, 1, 2].map((k) => (THEMES[k] ? THEMES[k].R : 0)), gap = Math.max(1.5, (73 - 2 * (R[0] + R[1] + R[2])) / 2);
  const x0 = -44 + R[0], x1 = x0 + R[0] + gap + R[1], x2 = x1 + R[1] + gap + R[2];
  return [[x0, 4, 0], [x1, 6, 2], [x2, 1, -2], [36, 17, 0], [36, 8.5, 0], [36, 1, 0], [36, -5.5, 0]];
})();
const THEME_COL = ['#3fdc6b', '#5aa9ff', '#ffcf5c', '#ff6fae', '#8493a8', '#46d9d0', '#ff8257'].map(hexLin);
THEMES.forEach((t, k) => { t.c = PLANET[k] || [50, 0, 0]; });

// ── colours (linear light; values above 1 bloom) ─────────────────────────────
const GREENS = ['#0f5a32', '#168a42', '#27b54b', '#4ae36a'].map(hexLin);
const C_COMMIT = hexLin('#2fd655'), C_PR = hexLin('#a371f7'), C_ISSUE = hexLin('#ff9d42'), C_GREY = hexLin('#5b6472'), C_WHITE = [1, 1, 1], C_HOT = hexLin('#ffd27a');
const TYPE_COL = [C_COMMIT, C_PR, C_ISSUE];

// ── layouts ──────────────────────────────────────────────────────────────────
// Each writes into `o`: x y z (centre), sx sy sz, r g b, glow.
const HG = Math.min(0.8, 18.2 / maxDay);  // height of one contribution: the tallest day stands about 18 units
const WX = Math.min(1, 50 / WEEKS);          // week pitch: a full year is squeezed a little to stay in frame
export const firstPos = [(week[0] - (WEEKS - 1) / 2) * WX, 0, wday[0] - 3];
export const calendarPos = (d, k) => { const w = Math.floor((d + wd0) / 7); return [(w - (WEEKS - 1) / 2) * WX, (k + 0.5) * HG, data.days[d][2] - 3]; };
export const TILE_X = WX;
const riseAt = new Float32Array(N); // when each cube appears in the skyline
for (let i = 0; i < N; i++) riseAt[i] = CUT.year + 0.1 + (week[i] / (WEEKS - 1)) * 5.7 + stack[i] * 0.005 + h1[i] * 0.12;
const riseSorted = Float32Array.from(riseAt).sort();
/** How many cubes the skyline has revealed at film time T: the counter reads this, so text and picture agree. */
export function revealed(T) { let lo = 0, hi = N; while (lo < hi) { const m = (lo + hi) >> 1; if (riseSorted[m] <= T) lo = m + 1; else hi = m; } return lo; }

function calendar(i, T, o) {
  const d = DAY[i], k = stack[i];
  o.x = (week[i] - (WEEKS - 1) / 2) * WX; o.z = wday[i] - 3; o.y = (k + 0.5) * HG;
  o.sx = 0.8 * WX; o.sz = 0.8; o.sy = HG * 0.86;
  const g = GREENS[Math.max(0, level[d] - 1)], hi = GREENS[3], top = dayCount[d] > 1 ? k / (dayCount[d] - 1) : 1;
  const a = 0.22 + 0.78 * top * top, isTop = k === dayCount[d] - 1;
  o.r = g[0] * a; o.g = g[1] * a; o.b = g[2] * a; o.glow = isTop ? [0.05, 0.1, 0.2, 0.36][Math.max(0, level[d] - 1)] : 0.02;
  if (isTop) { o.r = g[0] * 1.15; o.g = g[1] * 1.15; o.b = g[2] * 1.15; }
  if (i === 0) {
    // The first commit: alone through the opening, a full cube that breathes with the music, then it settles into the grid.
    const land = win(T, CUT.year - 0.9, CUT.year, ease.io3), born = win(T, 1.5, 3.2, ease.outBack);
    const s = mix(1, 0.8, land) * born * (1 + 0.1 * onBeat(T) * (1 - land));
    o.y = mix(1.3 + Math.sin(T * 0.9) * 0.12, o.y, land); o.sz = s; o.sx = s * mix(1, WX, land); o.sy = mix(s, HG * 0.86, land);
    o.ry = (1 - land) * (T * 0.35 + 0.6); o.glow = mix(0.12 + 0.55 * onBeat(T), o.glow, land);
    o.r = hi[0] * 1.2; o.g = hi[1] * 1.2; o.b = hi[2] * 1.2;
    return;
  }
  // Rise: towers grow out of the floor as the sweep passes their week.
  const e = ease.out3(clamp01((T - riseAt[i]) / 0.5));
  o.y *= e; o.sx *= e; o.sz *= e; o.sy *= e;
  const flash = 1 - clamp01((T - riseAt[i]) / 0.8); o.glow += flash * flash * 1.1;
  // Streak and best-day highlights (end of the chapter).
  const st = win(T, 24.76, 25.4) * (1 - win(T, 27.9, 28.5));
  if (st > 0) {
    const inStreak = d >= T_.streakStart && d <= T_.streakEnd;
    if (inStreak) { const w = st, kk = 0.3 + 0.9 * top * top; o.r = mix(o.r, C_HOT[0] * kk, w); o.g = mix(o.g, C_HOT[1] * kk, w); o.b = mix(o.b, C_HOT[2] * kk, w); o.glow += st * (isTop ? 0.7 : 0.05); }
    else { o.r *= 1 - 0.8 * st; o.g *= 1 - 0.8 * st; o.b *= 1 - 0.8 * st; o.glow *= 1 - 0.9 * st; }
  }
  const best = win(T, 26.3, 26.7) * (1 - win(T, 28.1, 28.5));
  if (best > 0 && d === T_.bestDay) { const kk = 0.35 + 0.75 * top * top; o.r = mix(o.r, 1.7 * kk, best); o.g = mix(o.g, 1.55 * kk, best); o.b = mix(o.b, 1.25 * kk, best); o.glow += best * (0.1 + 0.9 * top * top * top); }
  // "alone": the city goes quiet, then takes its true colours just before the cubes leave.
  const dim = win(T, CUT.alone, CUT.alone + 1.2) * (1 - win(T, CUT.hero - 1.3, CUT.hero - 0.1));
  const k2 = 1 - 0.7 * dim; o.r *= k2; o.g *= k2; o.b *= k2; o.glow *= 1 - 0.85 * dim;
  const tc = win(T, CUT.hero - 1.3, CUT.hero - 0.2); if (tc > 0) { typeColour(i, o, tc, 0.9); o.glow = mix(o.glow, 0.12, tc); }
}

function typeColour(i, o, w = 1, gain = 1) {
  const c = TYPE_COL[TYPE[i]];
  o.r = mix(o.r, c[0] * gain, w); o.g = mix(o.g, c[1] * gain, w); o.b = mix(o.b, c[2] * gain, w);
}

// The merge river. A trunk of commits flows toward the camera; pull requests ride lanes that join it;
// issues wait above the lane heads and drop in. The few unmerged pull requests peel away, grey.
const Z_FAR = -175, Z_NEAR = 70;
const N_TRUNK = Math.max(1, N - T_.prs - T_.issues);           // every cube that is not a pull request or an issue
const TRUNK_PER = Math.max(1, Math.round(N_TRUNK / 240));      // cubes per slice, so the trunk fills its whole length
const TRUNK_H = TRUNK_PER >= 18 ? 3 : TRUNK_PER >= 6 ? 2 : 1, TRUNK_W = Math.max(1, Math.round(TRUNK_PER / TRUNK_H));
const TRUNK_SLICES = Math.ceil(N_TRUNK / (TRUNK_W * TRUNK_H));
const LANES = Math.max(6, Math.min(28, 2 * Math.round(T_.prs / 170)));
export const RIVER = { pr: 0, is: 0, ai: 0, every: 0 }; // how strongly to single out pull requests / issues (0..1), set by the film per frame
function lane(j) { const side = j % 2 ? 1 : -1, zj = Z_FAR + 30 + Math.floor(j / 2) * 12.5; return { side, zj }; }
function river(i, T, o) {
  const t = T - CUT.hero, ty = TYPE[i];
  if (ty === 0) {
    const q = rankType[i], col = q % TRUNK_W, row = Math.floor(q / TRUNK_W) % TRUNK_H, slice = Math.floor(q / (TRUNK_W * TRUNK_H));
    const len = Z_NEAR - Z_FAR, z = Z_FAR + (((slice * (len / TRUNK_SLICES) + t * 9) % len) + len) % len;
    o.x = (col - (TRUNK_W - 1) / 2) * 1.05; o.y = row * 1.05 + 0.5; o.z = z;
    const edge = Math.min(clamp01((z - Z_FAR) / 14), clamp01((Z_NEAR - z) / 10));
    o.sx = o.sy = o.sz = 0.84 * edge;
    const wave = 0.5 + 0.5 * Math.sin(z * 0.16 - t * 3.2), v0 = (0.42 + 0.4 * h3[i]) * (0.75 + 0.35 * wave);
    o.r = C_COMMIT[0] * v0; o.g = C_COMMIT[1] * v0; o.b = C_COMMIT[2] * v0; o.glow = row === TRUNK_H - 1 ? 0.08 + 0.7 * h2[i] * h2[i] * h2[i] * wave : 0.03;
  } else if (ty === 1) {
    const j = Math.floor(h1[i] * LANES) % LANES, { side, zj } = lane(j);
    const u = (h2[i] + t * 0.105) % 1, v = 1 - u, sp = (h3[i] - 0.5) * 2.2, lift = (h4[i] - 0.5) * 1.6;
    // quadratic bezier: lane head → knee → the join on the trunk
    const x0 = side * 62, y0 = 15, z0 = zj - 34, x1 = side * 24, y1 = 4.5, z1 = zj - 26, x2 = side * 5.2, y2 = 2.2, z2 = zj + 3;
    o.x = v * v * x0 + 2 * v * u * x1 + u * u * x2 + sp * 0.4; o.y = v * v * y0 + 2 * v * u * y1 + u * u * y2 + lift; o.z = v * v * z0 + 2 * v * u * z1 + u * u * z2 + sp;
    let s = 0.86 * Math.min(clamp01(u / 0.07), clamp01((1 - u) / 0.05));
    o.r = C_PR[0] * 0.95; o.g = C_PR[1] * 0.95; o.b = C_PR[2] * 0.95; o.glow = 0.12 + 0.75 * u * u * u;
    if (!MERGED[i]) {
      // not merged: leaves the lane half-way and fades to grey
      const w = ease.io2(clamp01((u - 0.4) / 0.5));
      o.x += side * 16 * w; o.y += 24 * w; o.z += 10 * w; s = 0.86 * Math.min(clamp01(u / 0.07), 1 - clamp01((u - 0.82) / 0.18));
      o.r = mix(o.r, C_GREY[0], w); o.g = mix(o.g, C_GREY[1], w); o.b = mix(o.b, C_GREY[2], w); o.glow *= 1 - w;
    }
    o.sx = o.sy = o.sz = s;
  } else {
    const j = Math.floor(h1[i] * LANES) % LANES, { side, zj } = lane(j);
    const u = (h2[i] * 7.3 + t * 0.085) % 1, drop = ease.io2(clamp01((u - 0.55) / 0.45));
    const cx = side * (66 + h3[i] * 16), cy = 27 + h4[i] * 9 + Math.sin(T * 0.8 + h1[i] * 40) * 0.6, cz = zj - 36 + (h3[i] - 0.5) * 9;
    o.x = mix(cx, side * 62, drop); o.y = mix(cy, 15.5, drop); o.z = mix(cz, zj - 34, drop);
    o.sx = o.sy = o.sz = 0.8 * Math.min(clamp01(u / 0.1), clamp01((1 - u) / 0.06));
    o.r = C_ISSUE[0] * 0.95; o.g = C_ISSUE[1] * 0.95; o.b = C_ISSUE[2] * 0.95; o.glow = 0.15 + 0.5 * drop;
  }
  o.ry = 0;
  const fPr = RIVER.pr, fIs = RIVER.is, fAi = RIVER.ai;
  if (fAi > 0 && RIVER.every > 0) {
    // one commit in every `every` lights up (the story's spotlight number)
    if (ty === 0 && rankType[i] % RIVER.every === 0) { o.r = mix(o.r, 0.75, fAi); o.g = mix(o.g, 1.25, fAi); o.b = mix(o.b, 0.95, fAi); o.glow = mix(o.glow, 0.85, fAi); }
    else { const k = 1 - 0.66 * fAi; o.r *= k; o.g *= k; o.b *= k; o.glow *= k; }
  }
  if (fPr > 0 || fIs > 0) {
    const keep = ty === 1 ? 1 - fIs * 0.7 : ty === 2 ? 1 - fPr * 0.7 : 1 - Math.max(fPr, fIs) * 0.72;
    const up = ty === 1 ? fPr : ty === 2 ? fIs : 0;
    o.r *= keep; o.g *= keep; o.b *= keep; o.glow = o.glow * keep + up * 0.4;
  }
}

// The network: commits gather into eight nodes; pull requests and issues travel between them.
const NODES = 8, NET_C = [0, 9, -46], NET_R = 30;
function node(a, T, out) { const th = (a / NODES) * TAU + T * 0.05; out[0] = NET_C[0] + Math.cos(th) * NET_R; out[1] = NET_C[1] + Math.sin(a * 2.4) * 5; out[2] = NET_C[2] + Math.sin(th) * NET_R; }
const nA = [0, 0, 0], nB = [0, 0, 0];
function ball(i, R, out, spin = 0) {
  // even points in a ball: golden-angle directions, cube-root radius
  const zc = 1 - 2 * h1[i], rr = Math.sqrt(Math.max(0, 1 - zc * zc)), th = h2[i] * TAU + spin, r = R * Math.cbrt(h3[i]);
  out[0] = Math.cos(th) * rr * r; out[1] = zc * r; out[2] = Math.sin(th) * rr * r;
  // lit like one solid sphere: brightness from where the cube sits on the ball, not from its own faces
  const nl = Math.cos(th) * rr * 0.42 + zc * 0.82 + Math.sin(th) * rr * 0.38;
  out[3] = (0.16 + 0.84 * Math.pow(clamp01(0.5 + 0.5 * nl), 1.8)) * (0.45 + 0.55 * h3[i]);
}
const bp = [0, 0, 0, 1];
function network(i, T, o) {
  const ty = TYPE[i];
  if (ty === 0) {
    const a = Math.floor(h4[i] * NODES) % NODES; node(a, T, nA); ball(i, 5.2, bp, T * 0.25 + a);
    o.x = nA[0] + bp[0]; o.y = nA[1] + bp[1]; o.z = nA[2] + bp[2];
    const dep = bp[3] * 1.5; o.sx = o.sy = o.sz = 0.6 * DENS; o.r = C_COMMIT[0] * 0.75 * dep; o.g = C_COMMIT[1] * 0.75 * dep; o.b = C_COMMIT[2] * 0.75 * dep; o.glow = 0.03 + 0.5 * h2[i] * h2[i] * h2[i] * h2[i];
  } else {
    // each traveller keeps to one edge: mostly to a neighbour, sometimes across the ring
    const a = Math.floor(h1[i] * NODES) % NODES, hop = h4[i] < 0.6 ? 1 : h4[i] < 0.85 ? 2 : 3 + Math.floor(h4[i] * 40) % 3, b = (a + hop) % NODES;
    node(a, T, nA); node(b, T, nB);
    const u = (h2[i] + (T - CUT.second) * (0.16 + h3[i] * 0.1)) % 1, v = 1 - u, lift = 2 + hop * 3.2, jx = (h3[i] - 0.5) * 2.4, jy = (h1[i] * 7.13 % 1 - 0.5) * 2.4;
    const mx = (nA[0] + nB[0]) / 2 + jx, my = (nA[1] + nB[1]) / 2 + lift + jy, mz = (nA[2] + nB[2]) / 2 + jx;
    o.x = v * v * nA[0] + 2 * v * u * mx + u * u * nB[0]; o.y = v * v * nA[1] + 2 * v * u * my + u * u * nB[1]; o.z = v * v * nA[2] + 2 * v * u * mz + u * u * nB[2];
    const s = Math.sin(Math.PI * u); o.sx = o.sy = o.sz = 0.16 + 0.34 * s;
    const c = TYPE_COL[ty]; o.r = c[0] * 0.9; o.g = c[1] * 0.9; o.b = c[2] * 0.9; o.glow = 0.1 + 0.5 * s * h3[i];
  }
  o.ry = 0;
}

// Top five: ranked bars. Every slice of a bar holds the same number of cubes, so a bar's length is its count.
// The cross-section and the cube size are chosen so the longest bar is about 95 units and 2.7 units tall.
export const BAR_X0 = -48, ROW_GAP = 7.6;
export const BAR_SEC_Y = Math.max(1, Math.round(Math.cbrt((TOP[0] ? TOP[0].n : 1) / 88.6)));
export const BAR_P = 2.68 / BAR_SEC_Y;
export const BAR_SEC_Z = Math.max(1, Math.ceil((TOP[0] ? TOP[0].n : 1) / (BAR_SEC_Y * Math.floor(96 / BAR_P))));
export const rowY = (r) => 14 - r * ROW_GAP;
const barSlices = (n) => Math.ceil(n / (BAR_SEC_Y * BAR_SEC_Z));
export const barLen = (n) => barSlices(n) * BAR_P;
const barGrow = (r) => Math.min(0.03, 1.8 / barSlices(TOP[r].n)); // seconds per slice: no bar takes more than 1.8 s to grow
/** How long row r's bar is at film time T (world units): labels ride its growing end. */
export const barGrown = (r, T) => Math.min(barLen(TOP[r].n), Math.max(0, (T - HITS[4 - r]) / barGrow(r)) * BAR_P);
function dust(i, o) {
  o.x = (h1[i] - 0.5) * 300; o.y = (h2[i] - 0.42) * 130; o.z = -70 - h3[i] * 130;
  o.sx = o.sy = o.sz = 0.5 * DENS; const c = TYPE_COL[TYPE[i]];
  o.r = c[0] * 0.3; o.g = c[1] * 0.3; o.b = c[2] * 0.3; o.glow = 0.05 + 0.5 * Math.pow(h2[i], 8); o.ry = 0;
}
function top5(i, T, o) {
  dust(i, o);
  o.x += Math.sin(T * 0.11 + h4[i] * 30) * 3; o.y += Math.cos(T * 0.09 + h1[i] * 30) * 2;
  const r = topRow[GROUP[i]]; if (r < 0) return;
  const q = rankGroup[i], per = BAR_SEC_Y * BAR_SEC_Z, xi = Math.floor(q / per), yi = (q % per) % BAR_SEC_Y, zi = Math.floor((q % per) / BAR_SEC_Y);
  const hit = HITS[4 - r]; // counted down: #5 first
  const grow = barGrow(r);
  const e = ease.out4(clamp01((T - hit - xi * grow - h4[i] * 0.08) / 0.55));
  if (e <= 0) return;
  const c = TYPE_COL[TYPE[i]], bx = BAR_X0 + (xi + 0.5) * BAR_P, by = rowY(r) + (yi - (BAR_SEC_Y - 1) / 2) * BAR_P, bz = -zi * BAR_P;
  o.x = mix(o.x, bx, e); o.y = mix(o.y, by, e); o.z = mix(o.z, bz, e);
  o.sx = o.sy = o.sz = mix(0.5 * DENS, BAR_P * 0.86, e);
  const flash = 1 - clamp01((T - hit - xi * grow) / 0.8);
  const sh = 0.62 + 0.38 * h3[i];
  o.r = mix(o.r, c[0] * sh, e); o.g = mix(o.g, c[1] * sh, e); o.b = mix(o.b, c[2] * sh, e); o.glow = mix(0.03, zi === 0 ? 0.1 + 0.25 * h2[i] * h2[i] : 0.03, e) + flash * flash * 1.2 * e;
}

// Twelve month columns.
// The footprint of a column is fixed; the number of cubes per layer is chosen so the tallest month stands
// about 24 units high.
const MAX_MONTH = Math.max(1, ...data.months);
export const MONTH_DX = 9, M_W = Math.max(1, Math.round(Math.cbrt(MAX_MONTH / 4.98))), M_D = Math.max(1, Math.round((M_W * 5) / 7));
const M_PITCH = 6.3 / M_W, M_LAYER = Math.min(M_PITCH * 0.5556, 24.5 / Math.ceil(MAX_MONTH / (M_W * M_D)));
export const monthX = (m) => (m - 5.5) * MONTH_DX;
export const monthTop = (m) => Math.ceil(data.months[m] / (M_W * M_D)) * M_LAYER;
function months(i, T, o) {
  const m = month[i], q = rankMonth[i], per = M_W * M_D;
  o.x = monthX(m) + ((q % M_W) - (M_W - 1) / 2) * M_PITCH; o.z = -Math.floor((q % per) / M_W) * M_PITCH; o.y = (Math.floor(q / per) + 0.5) * M_LAYER;
  o.sx = o.sz = M_PITCH * 0.844; o.sy = M_LAYER * 0.84; o.ry = 0;
  const c = TYPE_COL[TYPE[i]], pulse = (0.55 + 0.4 * h3[i]) * (1 + 0.2 * Math.sin(T * 1.6 - m * 0.55 - o.y * 0.25));
  o.r = c[0] * pulse; o.g = c[1] * pulse; o.b = c[2] * pulse; o.glow = 0.04 + 0.3 * h2[i] * h2[i] * h2[i];
}

export const OPEN_AT = bar(28);
// Planets: one per theme, volume in proportion to its share of the year.
function themes(i, T, o) {
  const th = THEMES[cubeTheme[i]];
  ball(i, th.R, bp, T * (0.16 + 0.05 * th.k) + th.k * 1.7);
  o.x = th.c[0] + bp[0]; o.y = th.c[1] + bp[1] + Math.sin(T * 0.5 + th.k) * 0.5; o.z = th.c[2] + bp[2];
  o.sx = o.sy = o.sz = 0.62 * DENS; o.ry = T * 0.3 + h4[i] * 6;
  const c = THEME_COL[th.k] || THEME_COL[4], depth = bp[3] * 1.7 * (0.75 + 0.4 * h2[i]);
  o.r = c[0] * depth; o.g = c[1] * depth; o.b = c[2] * depth; o.glow = 0.03 + 0.6 * Math.pow(h4[i], 6);
  // open source: everything dims except the contributions anyone can see
  const os = win(T, OPEN_AT + h2[i] * 0.5, OPEN_AT + 0.6 + h2[i] * 0.5);
  if (os > 0) {
    if (OPEN[i]) { const tw = 0.8 + 0.4 * Math.sin(T * 5 + h1[i] * 40); o.r = mix(o.r, 1.3 * tw, os); o.g = mix(o.g, 1.35 * tw, os); o.b = mix(o.b, 1.2 * tw, os); o.glow = mix(o.glow, 1.3 * tw, os); o.sx = o.sy = o.sz = mix(0.62, 1.0, os) * DENS; }
    else { const k = 1 - 0.74 * os; o.r *= k; o.g *= k; o.b *= k; o.glow *= k; }
  }
}

// A galaxy that winds up and contracts to a point before the drop.
function vortex(i, T, o) {
  const t = T - CUT.persona, c = win(T, CUT.finale - 3.4, CUT.finale - 0.05, ease.in3);
  const core = h1[i] < 0.16, r0 = core ? 1 + 7 * h3[i] : 7 + 50 * Math.pow((h1[i] - 0.16) / 0.84, 0.75), r = r0 * (1 - 0.99 * c);
  const arm = Math.floor(h2[i] * 3) / 3 * TAU, fuzz = (h3[i] + h4[i] - 1) * (core ? 6 : 0.9);
  const th = arm + Math.log(1 + r0 / 6) * 2.6 + fuzz + t * (1.5 / (1 + r0 / 12)) + c * c * 6;
  o.x = Math.cos(th) * r; o.z = Math.sin(th) * r; o.y = (h4[i] - 0.5) * (core ? 5 : 2.6) * Math.exp(-r0 / 30) * (1 - c);
  const s = (core ? 0.5 : 0.56) * DENS * (1 - 0.7 * c); o.sx = o.sy = o.sz = s; o.ry = th;
  const col = TYPE_COL[TYPE[i]], k = (core ? 0.75 + 0.3 * h2[i] : 0.4 + 0.5 * h3[i]) * (1 + c * 1.6);
  o.r = mix(col[0], 1, core ? 0.35 : 0) * k; o.g = mix(col[1], 1, core ? 0.35 : 0) * k; o.b = mix(col[2], 1, core ? 0.35 : 0) * k; o.glow = (core ? 0.1 + 0.25 * h4[i] : 0.04 + 0.4 * Math.pow(h2[i], 5)) + c * 1.0;
}

// The halo behind the last title, facing the camera.
function ring(i, T, o) {
  const t = T - CUT.finale, g = (h1[i] + h3[i] + h4[i]) / 3 - 0.5; // roughly bell-shaped
  const r = 27 + g * 18 + Math.sin(h2[i] * TAU * 6 + t * 1.2) * 0.6, th = h2[i] * TAU + t * (0.1 + 0.05 * h1[i]);
  o.x = Math.cos(th) * r * 1.9; o.y = Math.sin(th) * r; o.z = (h3[i] - 0.5) * 30;
  o.sx = o.sy = o.sz = 0.56 * DENS; o.ry = t * 0.6 + h4[i] * 6;
  const c = TYPE_COL[TYPE[i]], hot = 1 - clamp01(t / 1.3), sh = 0.45 + 0.5 * h3[i];
  o.r = c[0] * (sh + hot * 1.2); o.g = c[1] * (sh + hot * 1.2); o.b = c[2] * (sh + hot * 1.2); o.glow = 0.04 + 0.4 * Math.pow(h4[i], 5) + hot * hot * 1.4;
  if (i === 0) { o.x = 0; o.y = SEED_Y; o.z = 0; o.sx = o.sy = o.sz = 0; } // the first cube waits where the film will end
}

// The ending: everything returns to the first cube.
function seed(i, T, o) {
  o.x = 0; o.y = SEED_Y; o.z = 0; o.sx = o.sy = o.sz = 0; o.ry = 0; o.r = GREENS[3][0] * 1.5; o.g = GREENS[3][1] * 1.5; o.b = GREENS[3][2] * 1.5; o.glow = 1;
  if (i === 0) { o.rx = 0.5; const s = 6.5 * (1 + 0.06 * onBeat(T)); o.sx = o.sy = o.sz = s; o.ry = T * 0.35 + 0.6; o.glow = 0.12 + 0.55 * onBeat(T); o.r = GREENS[3][0] * 1.2; o.g = GREENS[3][1] * 1.2; o.b = GREENS[3][2] * 1.2; }
}

export const COLLAPSE = 117.6, SEED_Y = 17.5;
const SEQ = [
  { fn: calendar, t: -1, dur: 0 },
  { fn: river, t: CUT.hero, dur: 2.7, spread: 0.45, arc: 16 },
  { fn: network, t: CUT.second, dur: 2.8, spread: 0.5, arc: 9 },
  { fn: top5, t: 60.85, dur: 1.15, spread: 0.35, arc: 0 },
  { fn: months, t: CUT.months, dur: 2.5, spread: 0.5, arc: 10 },
  { fn: themes, t: CUT.themes, dur: 2.9, spread: 0.5, arc: 7 },
  { fn: vortex, t: CUT.persona, dur: 3.0, spread: 0.45, arc: 0 },
  { fn: ring, t: CUT.finale, dur: 0.85, spread: 0.12, arc: 0, fn2: ease.out4 },
  { fn: seed, t: COLLAPSE, dur: 1.5, spread: 0.4, arc: 0, fn2: ease.in3 },
];

// ── the mesh ─────────────────────────────────────────────────────────────────
const VS = /* glsl */ `
attribute vec4 aCol; uniform vec3 uCam;
varying vec3 vN; varying vec4 vCol; varying vec3 vW;
void main(){
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(position, 1.);
  // a cube that flies right past the lens shrinks away instead of filling the frame for one frame
  vec3 ctr = m[3].xyz; w.xyz = ctr + (w.xyz - ctr) * smoothstep(1., 5., distance(ctr, uCam));
  vW = w.xyz; vN = normalize(mat3(m) * normal); vCol = aCol;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FS = /* glsl */ `
uniform vec3 uFog; uniform float uFogD; uniform vec3 uCam; uniform float uGain;
varying vec3 vN; varying vec4 vCol; varying vec3 vW;
void main(){
  vec3 n = normalize(vN);
  float d = max(dot(n, normalize(vec3(.42, .82, .38))), 0.);
  float hemi = .5 + .5 * n.y;
  vec3 v = normalize(uCam - vW);
  float rim = pow(1. - max(dot(n, v), 0.), 3.);
  vec3 c = vCol.rgb * (.1 + .2 * hemi + .95 * d + .3 * rim) + vCol.rgb * vCol.a * 1.6;
  float f = 1. - exp(-pow(length(vW - uCam) * uFogD, 1.6));
  gl_FragColor = vec4(mix(c * uGain, uFog, f), 1.);
}`;

export function createCubes() {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const col = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); col.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aCol', col);
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uFog: { value: new THREE.Vector3() }, uFogD: { value: 0.004 }, uCam: { value: new THREE.Vector3() }, uGain: { value: 1 } } });
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false;
  const M = mesh.instanceMatrix.array, C = col.array;
  const A = { ry: 0, rx: 0 }, B = { ry: 0, rx: 0 };

  return {
    mesh, mat,
    /** Pose every cube for film time T. */
    update(T) {
      let k = 0; while (k + 1 < SEQ.length && SEQ[k + 1].t <= T) k++;
      const to = SEQ[k], from = k > 0 ? SEQ[k - 1] : null, blending = from && T < to.t + to.dur;
      const span = to.dur * (1 - (to.spread || 0)), fe = to.fn2 || ease.io3;
      for (let i = 0; i < N; i++) {
        B.ry = 0; B.rx = 0; to.fn(i, T, B);
        let o = B;
        if (blending) {
          const e = fe(clamp01((T - to.t - h4[i] * to.dur * to.spread) / span));
          if (e < 1) {
            A.ry = 0; from.fn(i, T, A);
            const hop = Math.sin(Math.PI * e);
            A.x = mix(A.x, B.x, e); A.y = mix(A.y, B.y, e) + hop * to.arc * (0.5 + h1[i]); A.z = mix(A.z, B.z, e);
            A.sx = mix(A.sx, B.sx, e); A.sy = mix(A.sy, B.sy, e); A.sz = mix(A.sz, B.sz, e);
            A.r = mix(A.r, B.r, e); A.g = mix(A.g, B.g, e); A.b = mix(A.b, B.b, e); A.glow = mix(A.glow, B.glow, e) + hop * 0.5;
            A.ry = mix(A.ry, B.ry, e) + hop * (h2[i] - 0.5) * 5;
            o = A;
          }
        }
        const c = Math.cos(o.ry), s = Math.sin(o.ry), j = i * 16;
        M[j] = c * o.sx; M[j + 1] = 0; M[j + 2] = -s * o.sx; M[j + 3] = 0;
        M[j + 4] = 0; M[j + 5] = o.sy; M[j + 6] = 0; M[j + 7] = 0;
        M[j + 8] = s * o.sz; M[j + 9] = 0; M[j + 10] = c * o.sz; M[j + 11] = 0;
        M[j + 12] = o.x; M[j + 13] = o.y; M[j + 14] = o.z; M[j + 15] = 1;
        if (B.rx) { // tipped toward the camera (only the last cube uses this): Rx · Ry
          const cx = Math.cos(B.rx), sx = Math.sin(B.rx);
          M[j] = c * o.sx; M[j + 1] = sx * s * o.sx; M[j + 2] = -cx * s * o.sx;
          M[j + 4] = 0; M[j + 5] = cx * o.sy; M[j + 6] = sx * o.sy;
          M[j + 8] = s * o.sz; M[j + 9] = -sx * c * o.sz; M[j + 10] = cx * c * o.sz;
        }
        const q = i * 4; C[q] = o.r; C[q + 1] = o.g; C[q + 2] = o.b; C[q + 3] = o.glow;
      }
      mesh.instanceMatrix.needsUpdate = true; col.needsUpdate = true;
    },
  };
}

export const facts = { maxDay, dayCount };
