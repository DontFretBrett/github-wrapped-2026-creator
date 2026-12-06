#!/usr/bin/env python3
"""Measure a song so the film can be cut to it.

    python3 tools/wrapped/song.py audio/my-song.mp3

Prints the tempo, the time of the first beat, a bar-by-bar loudness table (so you can see where sections
enter and drop out) and the strongest hits. Use them to fill in src/music.js; skills/wrapped-sync-music
explains how. Needs ffmpeg and numpy (pip install numpy, or run with: uv run --with numpy ...).
"""
import json, os, subprocess, sys, tempfile
try:
    import numpy as np
except ImportError:
    sys.exit("numpy is needed: pip install numpy   (or: uv run --with numpy python3 tools/wrapped/song.py <file>)")
if len(sys.argv) < 2: sys.exit(__doc__)
src, sr = sys.argv[1], 22050
if not os.path.exists(src): sys.exit(f"not found: {src}")
tmp = os.path.join(tempfile.mkdtemp(), "mono.f32")
r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-ac", "1", "-ar", str(sr), "-f", "f32le", tmp])
if r.returncode != 0: sys.exit("ffmpeg could not read that file")
x = np.fromfile(tmp, dtype=np.float32); os.remove(tmp)
dur = len(x) / sr

hop, win = 256, 1024
n = 1 + (len(x) - win) // hop
S = np.empty((n, win // 2 + 1), dtype=np.float32)
w = np.hanning(win).astype(np.float32)
for a in range(0, n, 4096):   # in blocks, to keep memory small
    idx = np.arange(win)[None, :] + hop * np.arange(a, min(n, a + 4096))[:, None]
    S[a:a + idx.shape[0]] = np.abs(np.fft.rfft(x[idx] * w, axis=1))
freqs = np.fft.rfftfreq(win, 1 / sr); fps = sr / hop


def flux(lo, hi):
    b = np.log1p(40 * S[:, (freqs >= lo) & (freqs < hi)])
    return np.maximum(0, np.diff(b, axis=0)).sum(axis=1)


on, kick = flux(30, 8000), flux(30, 130)
on = np.maximum(on - np.convolve(on, np.ones(43) / 43, "same"), 0)
# tempo by autocorrelation (70 to 180 BPM), then refine the period and phase on a grid
ac = np.correlate(on, on, "full")[len(on) - 1:]
lags = np.arange(int(fps * 60 / 180), int(fps * 60 / 70))
per0 = lags[np.argmax(ac[lags])] / fps


def score(per, ph):
    i = np.round(np.arange(ph, len(on) / fps, per) * fps).astype(int)
    return on[i[i < len(on)]].mean()


_, per, ph = max((score(p, q), p, q) for p in np.linspace(per0 * 0.985, per0 * 1.015, 121) for q in np.linspace(0, p, 40, endpoint=False))
bpm = 60 / per
# which beat of four carries the most low end: a guess at the downbeat
kb = [kick[np.clip(np.round(np.arange(ph + k * per, dur - 1, 4 * per) * fps).astype(int), 0, len(kick) - 1)].mean() for k in range(4)]
down = ph + int(np.argmax(kb)) * per
print(json.dumps({"duration": round(dur, 2), "bpm": round(bpm, 3), "secondsPerBeat": round(per, 5), "firstBeat": round(ph, 4), "firstDownbeatGuess": round(down, 4)}))
print(f"\nfor src/music.js:  bpm: {bpm:.3f},  firstBeat: {ph:.4f}")
if bpm > 140 or bpm < 75: print(f"(the tempo could also be read as {bpm / 2:.1f} or {bpm * 2:.1f} BPM; either works for the pulse)")

# bar-by-bar loudness and low end: sections entering and dropping out show as steps
bar = 4 * per
rms = lambda a, b: float(np.sqrt(np.mean(x[int(a * sr):int(b * sr)] ** 2))) if b > a else 0.0
bars = np.arange(down % bar, dur - bar, bar)
loud = np.array([rms(t, t + bar) for t in bars]); low = np.array([kick[int(t * fps):int((t + bar) * fps)].mean() for t in bars])
loud = loud / (loud.max() or 1); low = low / (low.max() or 1)
print("\n bar   time    loudness               low end")
for k, t in enumerate(bars):
    step = "" if k == 0 else "  ▲ enters" if loud[k] - loud[k - 1] > 0.18 else "  ▼ drops" if loud[k] - loud[k - 1] < -0.18 else ""
    print(f"{k:4d} {t:7.2f}  {'█' * int(loud[k] * 20):20s}  {'▒' * int(low[k] * 20):20s}{step}")

# the strongest onsets, at least 1.2 s apart: candidates for the eight hits
order = np.argsort(on)[::-1]; hits = []
for i in order:
    t = i / fps
    if all(abs(t - h) > 1.2 for h in hits): hits.append(t)
    if len(hits) >= 24: break
print("\nstrongest hits (s):", ", ".join(f"{h:.2f}" for h in sorted(hits)))
print("\nChoose the anchors by ear as well as by these numbers: play the song at each time before you commit to it.")
