#!/usr/bin/env python3
"""Motion strips from a rendered cut: a few frames per second inside given time windows, tiled on one sheet.
   python3 tools/wrapped/strips.py dist/preview.mp4 shots/m1 11.4-13.4 21.4-23.4 [--fps 4] [--cols 8]"""
import subprocess, sys, os, glob
args = [a for a in sys.argv[1:] if not a.startswith("--")]
opt = {sys.argv[i][2:]: sys.argv[i + 1] for i in range(len(sys.argv) - 1) if sys.argv[i].startswith("--")}
args = [a for a in args if a not in opt.values()]
src, out, wins = args[0], args[1], args[2:]
fps, cols = opt.get("fps", "4"), int(opt.get("cols", "8"))
os.makedirs(out, exist_ok=True)
for i, w in enumerate(wins):
    a, b = w.split("-")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", a, "-to", b, "-i", src, "-vf", f"fps={fps},scale=320:-1", f"{out}/w{i:02d}_%02d.png"], check=True)
n = len(glob.glob(f"{out}/w*.png")); rows = -(-n // cols)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-pattern_type", "glob", "-i", f"{out}/w*.png", "-vf", f"tile={cols}x{rows}:padding=4:color=0x333333", "-frames:v", "1", f"{out}/sheet.png"], check=True)
print(n, "frames →", f"{out}/sheet.png")
