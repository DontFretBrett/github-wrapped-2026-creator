#!/usr/bin/env python3
"""List everything you worked on this year, so you can decide what the film may name.

    python3 tools/wrapped/inventory.py        writes data/raw/inventory.md and prints it

The output is PRIVATE: it lists private repository names. It stays in data/raw/ (ignored by git). Read it
with the person whose year it is, then write wrapped.config.json: which projects are named, which theme each
repository belongs to. Everything not named is only ever counted inside its theme.
"""
import collections, json, os
from common import RAW, raw, load_config

cfg = load_config(required=False)
viewer = raw("viewer.json"); LOGIN, YEAR = viewer["login"], viewer["year"]
repos = {r["nameWithOwner"]: r for r in raw("repos.json")}
n = collections.defaultdict(lambda: [0, 0, 0])   # repo → commits, pull requests, issues
co = collections.Counter()
for f in sorted(os.listdir(os.path.join(RAW, "commits"))):
    name = f[:-5].replace("__", "/", 1)
    for c in raw("commits/" + f):
        n[name][0] += 1
        for a in (c.get("authors") or {}).get("nodes", [])[1:]:
            who = (a.get("user") or {}).get("login") or a.get("name") or "?"
            if who != LOGIN: co[who] += 1
for p in raw("prs.json"): n[p["repository"]["nameWithOwner"]][1] += 1
for p in raw("issues.json"): n[p["repository"]["nameWithOwner"]][2] += 1

named = {r: g for g, rs in cfg.get("named", {}).items() for r in rs}
theme = {}
for th, members in cfg.get("themes", {}).items():
    for m in members: theme[m] = th
rows = sorted(n.items(), key=lambda kv: -sum(kv[1]))
total = sum(sum(v) for v in n.values()) or 1
L = [f"# Inventory for @{LOGIN}, {YEAR}  (PRIVATE: do not commit, paste or publish)", "",
     "Counts are commits on the default branch, pull requests opened and issues opened, by you.", "",
     "| # | repository | visibility | new this year | language | commits | PRs | issues | share | named as | theme | description |", "|---|---|---|---|---|---|---|---|---|---|---|---|"]
for i, (r, (c, p, s)) in enumerate(rows, 1):
    m = repos.get(r)
    vis = ("private" if m["isPrivate"] else "public") + (" fork" if m["isFork"] else "") if m else "someone else's"
    new = "yes" if m and m["createdAt"][:4] == str(YEAR) else ""
    lang = ((m or {}).get("primaryLanguage") or {}).get("name") or ""
    g = named.get(r, "")
    desc = ((m or {}).get("description") or "").replace("|", "/")[:70]
    L.append(f"| {i} | {r} | {vis} | {new} | {lang} | {c} | {p} | {s} | {sum((c, p, s)) / total:.1%} | {g} | {theme.get(g) or theme.get(r, '')} | {desc} |")
quiet = [r["nameWithOwner"] for r in repos.values() if r["createdAt"][:4] == str(YEAR) and r["nameWithOwner"] not in n]
if quiet: L += ["", f"Created in {YEAR} with no counted activity: " + ", ".join(sorted(quiet))]
own = collections.Counter()
for r, v in n.items(): own[r.split("/")[0]] += sum(v)
L += ["", "## Who owns the repositories you worked in", "",
      "Put your own login and any organisations that are really yours under `owners` in wrapped.config.json.",
      "Pull requests to every other owner are counted as contributions to someone else's project.", ""]
L += [f"- {who}: {k}" + ("  (you)" if who == LOGIN else "") for who, k in own.most_common(30)]
L += ["", "## Co-authors on your commits", "",
      "Put the ones that are AI coding agents under `agentCoauthors` in wrapped.config.json (a distinctive part of the name is enough).", ""]
L += [f"- {who}: {k}" for who, k in co.most_common(30)] or ["- none"]
text = "\n".join(L) + "\n"
open(os.path.join(RAW, "inventory.md"), "w").write(text)
print(text)
print("written to data/raw/inventory.md (private)")
