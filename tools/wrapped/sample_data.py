#!/usr/bin/env python3
"""Write examples/sample/data.js: a made-up year for a made-up developer, so a fresh clone builds and plays.

    python3 tools/wrapped/sample_data.py

Nothing here comes from a real account. The names are deliberately silly so nobody mistakes it for one.
"""
import datetime as dt, json, math, os, random
from common import ROOT

rnd = random.Random(7)
YEAR = 2026
NAME, LOGIN = "Sam Sample", "sam-sample-dev"
PROJECTS = [  # name, theme, weight, tagline, launch month (or None)
    ("Paper Kite", "Tools for my team", 30, "A deploy button that asks first", 1),
    ("Moss Garden", "Side projects", 17, "A habit tracker for houseplants", 3),
    ("Tiny Planet", "Weekend experiments", 12, "A game about a very small moon", 5),
    ("Lantern", "Tools for my team", 9, "Search for the docs nobody reads", None),
    ("Hello World Deluxe", "Learning in public", 4, "Hello World, in twelve languages", 8),
    ("Sock Drawer", "Side projects", 3, "Where config files go to rest", 10),
]
ANON = [("Tools for my team", 8), ("Side projects", 5), ("Learning in public", 1.5), ("Weekend experiments", 1.5), ("Everything else", 2.5)]

# ── the calendar: weekday rhythm, a quiet summer, one long streak, one huge day ──
d0 = dt.date(YEAR, 1, 1)
days = []
for i in range(365):
    d = d0 + dt.timedelta(days=i)
    wd = (d.weekday() + 1) % 7                      # 0 = Sunday, like the GitHub calendar
    base = 11 if wd in (1, 2, 3, 4, 5) else 3.5
    season = 0.75 + 0.5 * math.sin((i - 60) / 365 * 2 * math.pi) ** 2 + (0.5 if 280 < i < 330 else 0)
    n = max(0, int(rnd.gauss(base * season, base * 0.55)))
    if 196 <= i <= 204: n = 0 if i != 200 else 1    # a holiday
    if rnd.random() < 0.09: n = 0
    days.append([d.isoformat(), n, wd])
for i in range(74, 138): days[i][1] = max(days[i][1], 1 + int(rnd.random() * 3))   # a 64-day streak
days[108][1] = 61                                                                # the big day

# ── cubes ──
weights = [(p[0], p[1], p[2]) for p in PROJECTS] + [(None, th, w) for th, w in ANON]
tot_w = sum(w for _, _, w in weights)
groups = [{"name": n, "theme": th, "n": 0, "prs": 0, "issues": 0, "commits": 0} for n, th, _ in weights]
for g, p in zip(groups, PROJECTS): g["tagline"] = p[3]
launch_day = {p[0]: (dt.date(YEAR, p[4] + 1, 6) - d0).days for p in PROJECTS if p[4] is not None}
OPEN = {"Hello World Deluxe", "Tiny Planet", "Lantern"}


def pick(day):
    while True:
        r, acc = rnd.random() * tot_w, 0
        for k, (n, th, w) in enumerate(weights):
            acc += w
            if r <= acc: break
        if weights[k][0] not in launch_day or launch_day[weights[k][0]] <= day: return k


cubes, prs_merged = [], 0
for di, (_, n, _) in enumerate(days):
    for j in range(n):
        u = rnd.random(); t = 1 if u < 0.13 else 2 if u < 0.21 else 0
        g = pick(di); merged = 1 if t == 1 and rnd.random() < 0.88 else 0
        is_open = 1 if (groups[g]["name"] in OPEN or (groups[g]["name"] is None and rnd.random() < 0.08)) else 0
        cubes.append([di, t, g, merged, is_open])
        G = groups[g]; G["n"] += 1; G[("commits", "prs", "issues")[t]] += 1
        prs_merged += merged
total = len(cubes)
n_pr = sum(1 for c in cubes if c[1] == 1); n_is = sum(1 for c in cubes if c[1] == 2)

themes = {}
for g in groups: themes[g["theme"]] = themes.get(g["theme"], 0) + g["n"]
months = [0] * 12
for d, n, _ in days: months[int(d[5:7]) - 1] += n
weekday = [0] * 7
for d, n, wd in days: weekday[wd] += n
cur = mx = end = 0
for i, d in enumerate(days):
    cur = cur + 1 if d[1] > 0 else 0
    if cur > mx: mx, end = cur, i
best = max(range(len(days)), key=lambda i: days[i][1])
repo_months = [2, 1, 0, 2, 1, 2, 0, 1, 2, 1, 2, 0]
hours = [0, 0, 0, 0, 0, 0, 2, 9, 30, 61, 88, 97, 70, 84, 99, 93, 80, 66, 58, 71, 90, 104, 60, 21]
commits = total - n_pr - n_is

out = {
    "year": YEAR, "name": NAME, "login": LOGIN, "through": days[-1][0],
    "totals": {
        "contributions": total, "commits": commits, "prs": n_pr, "prsMerged": prs_merged, "mergedPct": round(prs_merged / n_pr * 100), "medianMergeMin": 95,
        "issues": n_is, "days": len(days), "activeDays": sum(1 for d in days if d[1] > 0), "streak": mx, "streakStart": end - mx + 1, "streakEnd": end,
        "bestDay": best, "bestDayCount": days[best][1], "reposCreated": sum(repo_months), "reposCreatedOwn": 12, "reposPublicNew": 5,
        "reposTouched": 23, "upstreamPRs": 9, "upstreamRepos": 4, "openContribs": sum(c[4] for c in cubes),
        "aiCoauthored": 0, "aiCoauthoredPct": 0, "weekendPct": 14, "eveningPct": 41, "peakHour": 21, "fixes": 310, "feats": 420,
    },
    "days": days, "months": months, "repoMonths": repo_months,
    "launches": [{"name": p[0], "month": p[4], "day": f"{YEAR}-{p[4] + 1:02d}-06"} for p in PROJECTS if p[4] is not None],
    "weekday": weekday, "hours": hours,
    "groups": groups,
    "themes": [{"name": k, "n": v} for k, v in sorted(themes.items(), key=lambda kv: -kv[1])],
    "languages": [{"name": "TypeScript", "share": 0.46}, {"name": "Python", "share": 0.27}, {"name": "Go", "share": 0.15}, {"name": "Rust", "share": 0.08}],
    "cubes": {"day": [c[0] for c in cubes], "type": [c[1] for c in cubes], "group": [c[2] for c in cubes], "merged": [c[3] for c in cubes], "open": [c[4] for c in cubes]},
}
path = os.path.join(ROOT, "examples", "sample", "data.js")
os.makedirs(os.path.dirname(path), exist_ok=True)
js = "// FICTIONAL sample data, generated by tools/wrapped/sample_data.py. Not a real account.\nexport const data = " + json.dumps(out, separators=(",", ":")) + ";\n"
open(path, "w").write(js)
print(f"examples/sample/data.js: {len(js) // 1024} KB, {total} contributions, streak {mx}, biggest day {days[best][1]}")
for g in groups: print(f"  {str(g['name']):22s} {g['theme']:22s} {g['n']}")
