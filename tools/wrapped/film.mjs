// Export the film: every frame is asked for by song time, captured losslessly and piped to ffmpeg,
// then the song (src/music.js → file, or --song) is laid under it and faded out. Identical on every run.
// With no song the film is silent.
//
//   node tools/wrapped/film.mjs --sub 8 --crf 18              → dist/wrapped.mp4  (1920x1080, 60 fps, motion blur)
//   node tools/wrapped/film.mjs --size 960x540 --fps 30 --sub 1 --out dist/preview.mp4     a quick look
//   node tools/wrapped/film.mjs --from 60 --to 80             part of it
//   node tools/wrapped/film.mjs --song audio/my-song.mp3      use this file instead of the one in src/music.js
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { openDeck, reportErrors, args } from '../browser.mjs';

const a = args();
const fps = +a.get('fps', 60), sub = +a.get('sub', 4), shutter = +a.get('shutter', 0.5), crf = a.get('crf', '15');
const [W, H] = a.get('size', '1920x1080').split('x').map(Number);
const outFile = path.resolve(a.get('out', 'dist/wrapped.mp4'));
if (spawnSync('ffmpeg', ['-version']).status !== 0) { console.error('ffmpeg is not installed or not on PATH. Install it (brew install ffmpeg / apt install ffmpeg) and run again.'); process.exit(1); }

const { browser, page, errors, renderer } = await openDeck({ width: W, height: H });
console.log(`renderer: ${renderer}`);
const film = await page.evaluate(() => ({ duration: window.__film.duration, warp: window.__film.warp, song: window.__film.song, fadeOut: window.__film.fadeOut }));
const total = film.duration;
const songArg = a.get('song', film.song);
const song = songArg ? path.resolve(songArg) : null;
if (song && !fs.existsSync(song)) { console.error(`song not found: ${song}`); await browser.close(); process.exit(1); }
const fadeLen = +a.get('fadelen', film.fadeOut ?? 4.5), fadeAt = +a.get('fade', total - fadeLen);
if (film.warp > 1.5) console.log(`note: src/music.js stretches a chapter ${film.warp.toFixed(2)}x. Above about 1.5x motion and text timing start to look wrong; move the anchors closer to the defaults or pick different moments in the song.`);
if (!song) console.log('no song set (src/music.js → file, or --song): exporting a silent film');
const from = +a.get('from', 0), to = Math.min(total, +a.get('to', total));
const nFrames = Math.round((to - from) * fps);

fs.mkdirSync(path.dirname(outFile), { recursive: true });
const silent = outFile.replace(/\.mp4$/, '.video.mp4');
const colour = ['-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', crf, ...colour, '-movflags', '+faststart', silent], { stdio: ['pipe', 'inherit', 'inherit'] });
const closed = new Promise((r) => ff.on('close', r));
const cdp = await page.context().newCDPSession(page);
const t0 = Date.now();
for (let f = 0; f < nFrames; f++) {
  const T = from + f / fps;
  await page.evaluate(({ T, dt, sub, shutter }) => window.__film.frame(T, dt, sub, shutter), { T, dt: 1 / fps, sub, shutter });
  const png = Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })).data, 'base64');
  if (!ff.stdin.write(png)) await new Promise((r) => ff.stdin.once('drain', r));
  if (f % (fps * 2) === 0) process.stdout.write(`\r${T.toFixed(0)} / ${to.toFixed(0)} s   ${((Date.now() - t0) / (f + 1)).toFixed(0)} ms/frame   `);
}
ff.stdin.end();
const code = await closed;
const errs = await page.evaluate(() => window.__deck.state().errors);
await browser.close();
process.stdout.write('\r' + ' '.repeat(60) + '\r');
if (code !== 0) { console.error('ffmpeg failed'); process.exit(1); }
if (errs.length) console.log('scene errors:', errs);
if (reportErrors(errors)) process.exitCode = 1;

// Song under the picture: same clock, faded out before the end.
if (song) {
  const fa = Math.max(0, fadeAt - from);
  const mux = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', silent, '-ss', String(from), '-t', String(to - from), '-i', song,
    '-filter:a', `afade=t=in:st=0:d=${from > 0 ? 0.3 : 0.01},afade=t=out:st=${fa}:d=${Math.max(0.1, Math.min(fadeLen, to - from - fa))}`,
    '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', outFile], { stdio: 'inherit' });
  if (mux.status !== 0) { console.error('audio mux failed'); process.exit(1); }
  fs.rmSync(silent);
} else fs.renameSync(silent, outFile);
console.log(`${nFrames} frames, ${(nFrames / fps).toFixed(2)} s → ${path.relative(process.cwd(), outFile)}  (${(fs.statSync(outFile).size / 1048576).toFixed(1)} MB)  in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
