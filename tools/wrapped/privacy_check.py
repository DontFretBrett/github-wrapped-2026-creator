#!/usr/bin/env python3
"""Check that nothing private is in the files the film is built from.

    python3 tools/wrapped/privacy_check.py            exits 1 if anything is found

It reads the files that end up on screen or in the build (src/data.js, src/story.js, src/music.js and, when
it exists, dist/deck.html) and looks for:
  - the name of any private repository of yours (from data/raw/repos.json) that you did not allow-list
  - any repository written as owner/name, for you, your organisations and anyone you sent work to
  - e-mail addresses
  - things shaped like access tokens or keys
It cannot judge meaning. A client's name typed into the story, or a private project's purpose described
in a tagline, will pass. Read the on-screen words yourself as well.
"""
import json, os, re, sys
from common import RAW, ROOT, load_config

cfg = load_config(required=False)
texts = {}
for rel in ("src/data.js", "src/story.js", "src/music.js", "NOTES.md", "TREATMENT.md"):
    p = os.path.join(ROOT, rel)
    if os.path.exists(p): texts[rel] = open(p, encoding="utf-8", errors="replace").read()
found, skipped = [], []
flag = lambda where, what: found.append((where, what))

allowed_words = " ".join(list(cfg.get("named", {})) + list(cfg.get("themes", {})) + [cfg.get("fallbackTheme", "")]).lower()
repos_file = os.path.join(RAW, "repos.json")
if os.path.exists(repos_file):
    repos = json.load(open(repos_file))
    private = [r for r in repos if r["isPrivate"]]
    for r in private:
        name = r["name"]
        if len(name) < 4: skipped.append(name); continue
        pat = re.compile(r"(?<![A-Za-z0-9_-])" + re.escape(name) + r"(?![A-Za-z0-9_-])", re.I)
        for where, text in texts.items():
            if pat.search(text) and name.lower() not in allowed_words.split():
                flag(where, f"private repository name: {name}")
    print(f"checked {len(private)} private repository names against {len(texts)} files")
else:
    print("no data/raw/repos.json (sample data?): repository names not checked")

# Any repository written as owner/name, for every owner seen in the raw data or the config.
owners = {o.lower() for o in cfg.get("owners", [])} | ({cfg["login"].lower()} if cfg.get("login") else set())
for f in ("repos.json", "prs.json", "issues.json"):
    fp = os.path.join(RAW, f)
    if os.path.exists(fp):
        for r in json.load(open(fp)):
            owners.add((r.get("nameWithOwner") or r["repository"]["nameWithOwner"]).split("/")[0].lower())
for where, text in texts.items():
    for m in set(re.findall(r"(?<![A-Za-z0-9_./-])([A-Za-z0-9][A-Za-z0-9-]{0,38})/([A-Za-z0-9._-]{2,})", text)):
        if m[0].lower() in owners: flag(where, f"repository written as owner/name: {m[0]}/{m[1]}")
    for m in set(re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", text)):
        flag(where, f"e-mail address: {m[:3]}…")
    for m in set(re.findall(r"\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,})", text)):
        flag(where, f"looks like a secret: {m[:6]}…")

# The built film must not carry the private config or the raw folder.
deck = os.path.join(ROOT, "dist", "deck.html")
if os.path.exists(deck):
    html = open(deck, encoding="utf-8", errors="replace").read()
    for needle in ("agentCoauthors", "fallbackTheme", "nameWithOwner"):
        if needle in html: flag("dist/deck.html", f"private config or raw data seems to be bundled ({needle})")

if skipped: print(f"not checked (names shorter than four letters): {len(skipped)}")
if found:
    print("\nPRIVACY CHECK FAILED")
    for where, what in sorted(set(found)): print(f"  {where}: {what}")
    sys.exit(1)
print("privacy check passed: " + ", ".join(texts) + (" + dist/deck.html" if os.path.exists(deck) else ""))
