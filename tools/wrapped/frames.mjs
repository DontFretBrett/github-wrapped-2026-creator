// Grab frames of the film at given times (seconds into your song), and tile them into one sheet.
//   node tools/wrapped/frames.mjs 2 6 14 20 --size 1280x720        → shots/film/t0002.00.png … + shots/film/sheet.png
//   node tools/wrapped/frames.mjs --from 33 --to 62 --every 2       a range
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { openDeck, reportErrors, args } from '../browser.mjs';

const a = args();
const [W, H] = a.get('size', '1280x720').split('x').map(Number);
let times = process.argv.slice(2).filter((x, i, all) => /^[\d.]+$/.test(x) && !/^--/.test(all[i - 1] || '')).map(Number); // bare numbers are times; a number after --flag is that flag's value
const out = path.resolve(a.get('out', 'shots/film'));
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const { browser, page, errors } = await openDeck({ width: W, height: H });
const dur = await page.evaluate(() => window.__film.duration);
if (a.get('from', null) !== null) { const f = +a.get('from'), t = Math.min(dur, +a.get('to', dur)), e = Math.max(0.01, +a.get('every', 2)); times = []; for (let x = f; x <= t + 1e-6; x += e) times.push(+x.toFixed(3)); }
times = times.filter((x) => x <= dur + 1e-6);
if (!times.length) for (let x = 2; x < dur; x += dur / 24) times.push(+x.toFixed(2)); // no times given: two dozen across the film
const files = [];
for (const T of times) {
  if (+a.get('sub', 1) > 1) await page.evaluate(({ T, sub }) => window.__film.frame(T, 1 / 60, sub, 0.5), { T, sub: +a.get('sub') });
  else await page.evaluate((T) => window.__film.at(T), T);
  const f = path.join(out, `t${T.toFixed(2).padStart(7, '0')}.png`);
  await page.locator('#stage').screenshot({ path: f }); files.push(f);
}
const errs = await page.evaluate(() => window.__deck.state().errors);
await browser.close();
if (files.length > 1 && !a.has('nosheet')) {
  const cols = +a.get('cols', Math.min(4, files.length)), rows = Math.ceil(files.length / cols), tw = +a.get('tile', 640);
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-pattern_type', 'glob', '-i', path.join(out, 't*.png'), '-vf', `scale=${tw}:-1,tile=${cols}x${rows}:padding=6:color=0x222222`, '-frames:v', '1', path.join(out, 'sheet.png')], { stdio: 'inherit' });
}
console.log(`${files.length} frames → ${path.relative(process.cwd(), out)}/` + (files.length > 1 ? '  (sheet.png)' : ''));
if (errs.length) console.log('scene errors:', errs);
if (reportErrors(errors) || errs.length) process.exitCode = 1;
