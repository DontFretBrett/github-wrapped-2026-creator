#!/usr/bin/env python3
"""Turn data/raw/* into src/data.js: the only thing the film reads.

    python3 tools/wrapped/build_data.py

Only totals, dates and the display names you allow-listed in wrapped.config.json leave the raw folder.
A repository that is not under `named` is counted inside its theme and never appears by name.

Every contribution becomes one "cube" with a day, a type (commit / pull request / issue) and a group.
The film's geometry is built from those cubes, so the picture cannot disagree with the numbers.
"""
import collections, datetime as dt, json, os, re, statistics, sys
from zoneinfo import ZoneInfo
from common import RAW, ROOT, raw, load_config

cfg = load_config()
viewer = raw("viewer.json")
YEAR, LOGIN = int(cfg.get("year", viewer["year"])), cfg.get("login") or viewer["login"]
if YEAR != viewer["year"]: sys.exit(f"wrapped.config.json says {YEAR} but data/raw holds {viewer['year']}. Collect again or fix the config.")
TZ = ZoneInfo(cfg.get("timezone", "UTC"))
OWNERS = {o.lower() for o in cfg.get("owners", [LOGIN])} | {LOGIN.lower()}
AGENTS = [a.lower() for a in cfg.get("agentCoauthors", [])]
FALL = cfg.get("fallbackTheme", "Everything else")
ts = lambda s: dt.datetime.fromisoformat(s.replace("Z", "+00:00"))
warn = lambda *a: print("WARNING:", *a, file=sys.stderr)

repos = {r["nameWithOwner"]: r for r in raw("repos.json")}
cal = raw("calendar.json")
days = [d for w in cal["weeks"] for d in w["contributionDays"]]
prs, issues = raw("prs.json"), raw("issues.json")
commits = []
for f in os.listdir(os.path.join(RAW, "commits")):
    name = f[:-5].replace("__", "/", 1)
    for c in raw("commits/" + f):
        c["repo"] = name; commits.append(c)
if not days or cal["totalContributions"] == 0: sys.exit(f"No contributions found for {YEAR}. Is the year right, and is `gh` signed in to the right account?")

# ── groups: allow-listed display names; everything else is anonymous inside its theme ──
named = cfg.get("named", {})
if not named: sys.exit('wrapped.config.json: "named" is empty. Name at least one project (five is best: the countdown shows five).')
repo_group = {}
for g, rs in named.items():
    for r in rs:
        if r in repo_group: warn(f"{r} is listed under two names; using {repo_group[r]!r}")
        else: repo_group[r] = g
known = set(repos) | {c["repo"] for c in commits} | {p["repository"]["nameWithOwner"] for p in prs + issues}
for r in repo_group:
    if r not in known: warn(f"named repository not found in your data (typo?): {r}")
theme_of = {}
for th, members in cfg.get("themes", {}).items():
    for m in members: theme_of[m] = th
taglines = cfg.get("taglines", {})
groups, gindex = [], {}


def group_for(repo):
    g = repo_group.get(repo)
    if g: key, name, th = g, g, theme_of.get(g, theme_of.get(repo, FALL))
    else:
        th = theme_of.get(repo, FALL); key, name = "~" + th, None   # anonymous bucket per theme
    if key not in gindex:
        gindex[key] = len(groups)
        groups.append({"name": name, "theme": th, "n": 0, "prs": 0, "issues": 0, "commits": 0})
        if name and taglines.get(name): groups[-1]["tagline"] = taglines[name]
    return gindex[key]


# ── cubes: per calendar day, split into pull requests, issues and commits ──
# Dates are bucketed in your timezone, like the profile calendar. Where a day's pull requests and issues
# exceed what the calendar shows for it, the extra carry to the next day, so every one gets a cube.
local_day = lambda s: ts(s).astimezone(TZ).strftime("%Y-%m-%d")


def by_day(items, key):
    m = collections.defaultdict(list)
    for x in sorted(items, key=lambda x: x[key]): m[local_day(x[key])].append(x)
    return m


pr_d, is_d, cm_d = by_day(prs, "createdAt"), by_day(issues, "createdAt"), by_day(commits, "committedDate")
mine = lambda repo: repo.split("/")[0].lower() in OWNERS


def is_open(repo):
    """Work anyone can see: a public repository of yours, or someone else's project."""
    r = repos.get(repo)
    return 1 if (r is not None and not r["isPrivate"]) or (r is None and repo != "?" and not mine(repo)) else 0


queue, cubes = [], []   # cubes: [dayIndex, type, group, merged, open]
for di, d in enumerate(days):
    n, k = d["contributionCount"], d["date"]
    queue += [(1, x) for x in pr_d[k]] + [(2, x) for x in is_d[k]]
    take, queue = queue[:n], queue[n:]
    for t, x in take:
        repo = x["repository"]["nameWithOwner"]
        cubes.append([di, t, group_for(repo), 1 if x.get("mergedAt") else 0, is_open(repo)])
    c = cm_d[k]; pool = c or [x for _, x in take]
    for j in range(n - len(take)):
        if pool:
            x = pool[j % len(pool)]; repo = x.get("repo") or x["repository"]["nameWithOwner"]
            cubes.append([di, 0, group_for(repo), 0, is_open(repo)])
        else: cubes.append([di, 0, group_for("?"), 0, 0])
# Pull requests and issues the calendar had no room for (it counts a little differently): leave them out of
# the picture and out of the totals, so the two always agree.
left = collections.Counter(t for t, _ in queue)
if queue: warn(f"{left[1]} pull requests and {left[2]} issues did not fit the calendar's day counts and are left out")
for di, t, g, m, _o in cubes:
    G = groups[g]; G["n"] += 1; G[("commits", "prs", "issues")[t]] += 1

# ── themes: at most seven (the film has seven planets); the smallest fold into the fallback ──
theme_n = collections.Counter()
for g in groups: theme_n[g["theme"]] += g["n"]
order = [k for k, _ in theme_n.most_common()]
if len(order) > 7:
    keep = [k for k in order if k != FALL][:6]
    for g in groups:
        if g["theme"] not in keep and g["theme"] != FALL:
            g["theme"] = FALL
    # anonymous buckets that now share a theme stay separate groups; that is fine, they have no name
    warn(f"more than seven themes: the smallest were folded into {FALL!r}")
    theme_n = collections.Counter()
    for g in groups: theme_n[g["theme"]] += g["n"]
themes = [{"name": k, "n": v} for k, v in theme_n.most_common()]
total = len(cubes)
for k, th in enumerate(themes[3:], 4):
    if th["n"] / total > 0.06: warn(f"theme #{k} ({th['name']!r}) is {th['n'] / total:.0%} of the year: themes 4 to 7 are drawn as small moons. Merge themes until the fourth is under about 6%.")

# ── languages: by the primary language of the repositories you contributed to ──
repo_contrib = collections.Counter([c["repo"] for c in commits] + [p["repository"]["nameWithOwner"] for p in prs + issues])
lang_count = collections.Counter()
for r, n in repo_contrib.items():
    l = ((repos.get(r) or {}).get("primaryLanguage") or {}).get("name")
    if l: lang_count[l] += n
tot_l = sum(lang_count.values()) or 1
langs = [{"name": k, "share": round(v / tot_l, 4)} for k, v in lang_count.most_common(6)]

# ── headline numbers ──
active = [d for d in days if d["contributionCount"] > 0]
best = max(days, key=lambda d: d["contributionCount"])
cur = mx = end = 0
for i, d in enumerate(days):
    cur = cur + 1 if d["contributionCount"] > 0 else 0
    if cur > mx: mx, end = cur, i
n_pr = sum(1 for c in cubes if c[1] == 1); n_is = sum(1 for c in cubes if c[1] == 2)
merged = [p for p in prs if p.get("mergedAt")]
ttm = sorted((ts(p["mergedAt"]) - ts(p["createdAt"])).total_seconds() / 60 for p in merged)
local = [ts(c["committedDate"]).astimezone(TZ) for c in commits]
hours = collections.Counter(t.hour for t in local)
new = [r for r in repos.values() if r["createdAt"][:4] == str(YEAR)]
kind = collections.Counter((re.match(r"^(\w+)[(:!]", c.get("messageHeadline") or "") or [0, "other"])[1].lower() for c in commits)
upstream_prs = [p for p in prs if not mine(p["repository"]["nameWithOwner"])]
months = [0] * 12
for d in days: months[int(d["date"][5:7]) - 1] += d["contributionCount"]
weekday = [0] * 7
for d in days: weekday[d["weekday"]] += d["contributionCount"]


def agent_coauthored(c):
    others = [((a.get("user") or {}).get("login") or a.get("name") or "").lower() for a in (c.get("authors") or {}).get("nodes", [])[1:]]
    return any(p in o for o in others for p in AGENTS)


ai = sum(1 for c in commits if agent_coauthored(c)) if AGENTS else 0

# New repositories per month, and the month each named project first appeared (only if all its repos are new).
repo_months = [0] * 12
for r in new: repo_months[ts(r["createdAt"]).astimezone(TZ).month - 1] += 1
# a repository created late on Dec 31 UTC can land in the next year locally; keep the sum equal to the count
launches = []
for g, rs in named.items():
    have = [r for r in rs if r in repos]
    made = [ts(repos[r]["createdAt"]).astimezone(TZ) for r in have if repos[r]["createdAt"][:4] == str(YEAR)]
    if made and len(made) == len(have): launches.append({"name": g, "month": min(made).month - 1, "day": min(made).strftime("%Y-%m-%d")})
launches.sort(key=lambda l: l["day"])

pc = lambda a, b: round(a / b * 100) if b else 0
out = {
    "year": YEAR, "name": cfg.get("name") or viewer["name"], "login": LOGIN, "through": days[-1]["date"],
    "totals": {
        "contributions": total, "commits": len(commits), "prs": n_pr, "prsMerged": len(merged),
        "mergedPct": pc(len(merged), len(prs)), "medianMergeMin": round(statistics.median(ttm)) if ttm else 0, "issues": n_is,
        "days": len(days), "activeDays": len(active), "streak": mx, "streakStart": end - mx + 1, "streakEnd": end,
        "bestDay": days.index(best), "bestDayCount": best["contributionCount"],
        "reposCreated": len(new), "reposCreatedOwn": sum(1 for r in new if not r["isFork"]), "reposPublicNew": sum(1 for r in new if not r["isFork"] and not r["isPrivate"]),
        "reposTouched": len(repo_contrib), "upstreamPRs": len(upstream_prs), "upstreamRepos": len({p["repository"]["nameWithOwner"] for p in upstream_prs}),
        "openContribs": sum(c[4] for c in cubes), "aiCoauthored": ai, "aiCoauthoredPct": pc(ai, len(commits)),
        "weekendPct": pc(sum(1 for t in local if t.weekday() >= 5), len(local)),
        "eveningPct": pc(sum(1 for t in local if t.hour >= 17 or t.hour < 5), len(local)),
        "peakHour": hours.most_common(1)[0][0] if hours else 12, "fixes": kind["fix"], "feats": kind["feat"],
    },
    "days": [[d["date"], d["contributionCount"], d["weekday"]] for d in days],
    "months": months, "repoMonths": repo_months, "launches": launches, "weekday": weekday, "hours": [hours[h] for h in range(24)],
    "groups": [{k: g[k] for k in ("name", "theme", "n", "prs", "issues", "commits", "tagline") if k in g} for g in groups],
    "themes": themes,
    "languages": langs,
    "cubes": {"day": [c[0] for c in cubes], "type": [c[1] for c in cubes], "group": [c[2] for c in cubes], "merged": [c[3] for c in cubes], "open": [c[4] for c in cubes]},
}
if total != cal["totalContributions"]: sys.exit(f"internal error: {total} cubes for {cal['totalContributions']} contributions")
js = "// Generated by tools/wrapped/build_data.py. Do not edit; change wrapped.config.json and run it again.\nexport const data = " + json.dumps(out, separators=(",", ":")) + ";\n"
open(os.path.join(ROOT, "src", "data.js"), "w").write(js)

# ── what the film will be able to say (this printout names only what you allow-listed) ──
t = out["totals"]
print(f"src/data.js written: {len(js) // 1024} KB, {total} cubes, {days[0]['date']} to {days[-1]['date']}")
print(json.dumps(t, indent=1))
print("\nnamed projects (these names can appear on screen):")
for g in sorted((g for g in out["groups"] if g["name"]), key=lambda g: -g["n"]): print(f"  {g['name']:30s} {g['theme']:30s} {g['n']:6d}  PRs {g['prs']:5d}  issues {g['issues']:5d}")
print("\nthemes:")
for th in themes: print(f"  {th['name']:30s} {th['n']:6d}  {th['n'] / total:.0%}")
anon = sum(g["n"] for g in out["groups"] if not g["name"])
print(f"\ncounted anonymously inside themes: {anon} ({anon / total:.0%})")
print("languages:", ", ".join(f"{l['name']} {l['share']:.0%}" for l in langs))
print("streak:", days[t["streakStart"]]["date"], "to", days[t["streakEnd"]]["date"], "| biggest day:", days[t["bestDay"]]["date"])
if len([g for g in out["groups"] if g["name"]]) < 5: warn("fewer than five named projects: the countdown will show fewer rows")
if not AGENTS: print('note: "agentCoauthors" is empty, so the film will not claim any AI co-authored commits')
print("\nNext: python3 tools/wrapped/privacy_check.py && npm run build")
