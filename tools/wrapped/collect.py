#!/usr/bin/env python3
"""Collect one year of your GitHub activity into data/raw/ (private, ignored by git).

    python3 tools/wrapped/collect.py                  the year in wrapped.config.json, or this year
    python3 tools/wrapped/collect.py --year 2026
    python3 tools/wrapped/collect.py --local ~/Code   read commits from local clones where one exists (no API cost)
    python3 tools/wrapped/collect.py --local ~/Code --no-fetch     the same, without fetching each clone first

With --local, each clone's default branch is fetched first (only its remote-tracking branch changes), and
commits are matched by email address: your GitHub no-reply addresses, the address git is configured with,
and any listed under "emails" in wrapped.config.json. A commit made under another address is missed, so
prefer the plain API run unless you are rate-limited.

It uses the GitHub CLI you are already signed in to (`gh auth status`), so it sees what you can see,
private repositories included. Nothing leaves your machine. It is safe to stop and run again: finished
repositories are skipped. Delete data/raw/ to start over.
"""
import calendar, datetime as dt, json, os, re, subprocess, sys
from common import RAW, gql, gh, load_config

args = sys.argv[1:]
opt = lambda name, default=None: args[args.index(name) + 1] if name in args and args.index(name) + 1 < len(args) else default
cfg = load_config(required=False)
YEAR = int(opt("--year", cfg.get("year", dt.date.today().year)))
LOCAL = opt("--local")
FETCH = "--no-fetch" not in sys.argv
SINCE, UNTIL = f"{YEAR}-01-01T00:00:00Z", f"{YEAR}-12-31T23:59:59Z"
os.makedirs(os.path.join(RAW, "commits"), exist_ok=True)
save = lambda name, obj: json.dump(obj, open(os.path.join(RAW, name), "w"))

me = gql("query{viewer{id login name}}")["viewer"]
ME, LOGIN = me["id"], me["login"]
print(f"collecting {YEAR} for @{LOGIN} into data/raw/ (private)", flush=True)

# ── 1. the contribution calendar: the numbers your profile shows ──
now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0, tzinfo=None)
to = min(now, dt.datetime(YEAR, 12, 31, 23, 59, 59)).isoformat() + "Z"
CAL = """query($from:DateTime!,$to:DateTime!){ viewer{ contributionsCollection(from:$from,to:$to){
  restrictedContributionsCount contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount weekday } } } } } }"""
cc = gql(CAL, **{"from": SINCE, "to": to})["viewer"]["contributionsCollection"]
cal = cc["contributionCalendar"]
cal["weeks"] = [{"contributionDays": [d for d in w["contributionDays"] if d["date"][:4] == str(YEAR)]} for w in cal["weeks"]]
save("calendar.json", cal)
save("viewer.json", {"login": LOGIN, "name": me.get("name") or LOGIN, "year": YEAR, "collectedAt": now.isoformat() + "Z"})
print(f"calendar: {cal['totalContributions']} contributions", flush=True)
if cc.get("restrictedContributionsCount"):
    print(f"  of which in private repositories: {cc['restrictedContributionsCount']} (read in full, because gh is signed in as you)")

# ── 2. repositories ──
REPOS = """query($cursor:String){ viewer{ repositories(first:100, after:$cursor, affiliations:[OWNER,ORGANIZATION_MEMBER,COLLABORATOR], ownerAffiliations:[OWNER,ORGANIZATION_MEMBER,COLLABORATOR]){
  pageInfo{hasNextPage endCursor}
  nodes{ nameWithOwner name isPrivate isFork isArchived createdAt pushedAt description stargazerCount
    primaryLanguage{name} languages(first:10, orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}
    parent{nameWithOwner} defaultBranchRef{name} } } } }"""
repos, cur = [], None
while True:
    d = gql(REPOS, cursor=cur)["viewer"]["repositories"]
    repos += d["nodes"]
    if not d["pageInfo"]["hasNextPage"]: break
    cur = d["pageInfo"]["endCursor"]
save("repos.json", repos)
active = [r for r in repos if r["pushedAt"] and r["pushedAt"] >= SINCE and r["defaultBranchRef"]]
print(f"repositories: {len(repos)}, {len(active)} pushed to in {YEAR}", flush=True)

# ── 3. commits on each default branch (with co-authors) ──
HIST = """query($owner:String!,$name:String!,$cursor:String,$since:GitTimestamp!,$until:GitTimestamp!,$author:CommitAuthor){ repository(owner:$owner,name:$name){ defaultBranchRef{ target{ ... on Commit{
  history(first:100, after:$cursor, since:$since, until:$until, author:$author){ pageInfo{hasNextPage endCursor}
    nodes{ oid committedDate messageHeadline author{name user{login}} authors(first:6){nodes{name user{login}}} } } } } } } }"""


def local_clones(root):
    """owner/name → path, for every git clone one or two levels under `root` whose origin is on github.com."""
    found = {}
    root = os.path.expanduser(root)
    for base, dirs, _ in os.walk(root):
        depth = base[len(root):].count(os.sep)
        if ".git" in dirs:
            r = subprocess.run(["git", "-C", base, "remote", "get-url", "origin"], capture_output=True, text=True)
            m = re.search(r"github\.com[:/]([^/]+)/([^/\s]+?)(?:\.git)?\s*$", r.stdout)
            if m: found[f"{m.group(1)}/{m.group(2)}".lower()] = base
            dirs[:] = []
        elif depth >= 2: dirs[:] = []
        dirs[:] = [d for d in dirs if d not in ("node_modules", ".venv", "dist", "build")]
    return found


def local_history(path, branch, emails):
    """Commits by you on the default branch of a local clone, in the same shape the API returns."""
    if FETCH:  # a stale clone silently undercounts; this only updates the clone's remote-tracking branch
        try: subprocess.run(["git", "-C", path, "fetch", "--quiet", "origin", branch], capture_output=True, timeout=90)
        except subprocess.TimeoutExpired: pass
    ref = next((r for r in (f"origin/{branch}", branch, "HEAD") if subprocess.run(["git", "-C", path, "rev-parse", "--verify", "-q", r], capture_output=True).returncode == 0), None)
    if not ref: return None
    fmt = "%H%x1f%cI%x1f%ae%x1f%an%x1f%s%x1f%(trailers:key=Co-authored-by,valueonly,separator=%x1d)%x1e"
    r = subprocess.run(["git", "-C", path, "log", ref, f"--since={SINCE}", f"--until={UNTIL}", f"--pretty=format:{fmt}"], capture_output=True, text=True)
    if r.returncode != 0: return None
    out = []
    for rec in r.stdout.split("\x1e"):
        f = rec.strip("\n").split("\x1f")
        if len(f) < 6 or f[2].lower() not in emails: continue
        co = [re.sub(r"\s*<.*", "", c).strip() for c in f[5].split("\x1d") if c.strip()]
        out.append({"oid": f[0], "committedDate": f[1], "messageHeadline": f[4], "author": {"name": f[3], "user": {"login": LOGIN}},
                    "authors": {"nodes": [{"name": f[3], "user": {"login": LOGIN}}] + [{"name": c, "user": None} for c in co]}})
    return out


clones, emails = {}, set()
if LOCAL:
    clones = local_clones(LOCAL)
    uid = gh(["api", "user"]).get("id")
    emails = {e.lower() for e in cfg.get("emails", [])} | {f"{LOGIN}@users.noreply.github.com".lower(), f"{uid}+{LOGIN}@users.noreply.github.com".lower()}
    for cmd in [["git", "config", "--global", "user.email"]] + [["git", "-C", p, "config", "user.email"] for p in clones.values()]:
        g = subprocess.run(cmd, capture_output=True, text=True).stdout.strip().lower()   # the address git commits with, globally and in each clone
        if g: emails.add(g)
    note = "" if FETCH else "; not fetching, so stale clones will undercount"
    print(f"local clones found: {len(clones)} (commits are matched by {len(emails)} of your email addresses; add others under 'emails' in wrapped.config.json{note})", flush=True)

for r in active:
    out = os.path.join("commits", r["nameWithOwner"].replace("/", "__") + ".json")
    if os.path.exists(os.path.join(RAW, out)): continue
    owner, name = r["nameWithOwner"].split("/")
    commits, source = None, "api"
    path = clones.get(r["nameWithOwner"].lower())
    if path:
        commits = local_history(path, r["defaultBranchRef"]["name"], emails); source = "local"
    if commits is None:
        commits, cur, source = [], None, "api"
        while True:
            d = gql(HIST, owner=owner, name=name, cursor=cur, since=SINCE, until=UNTIL, author={"id": ME})
            ref = (d.get("repository") or {}).get("defaultBranchRef")
            if not ref or not ref.get("target"): break
            h = ref["target"]["history"]
            commits += h["nodes"]
            if not h["pageInfo"]["hasNextPage"]: break
            cur = h["pageInfo"]["endCursor"]
    save(out, commits)
    print(f"  {len(commits):6d} commits  ({source})  repo {active.index(r) + 1}/{len(active)}", flush=True)

# ── 4. pull requests and issues you opened, anywhere ──
SEARCH = """query($q:String!,$cursor:String){ search(query:$q, type:ISSUE, first:100, after:$cursor){ issueCount pageInfo{hasNextPage endCursor}
  nodes{ __typename
    ... on PullRequest{ number state createdAt mergedAt closedAt repository{nameWithOwner isPrivate} }
    ... on Issue{ number state createdAt closedAt repository{nameWithOwner isPrivate} } } } }"""


def window(kind, a, b, out):
    """Search results stop at 1,000, so split any window that holds more."""
    q = f"author:{LOGIN} type:{kind} created:{a}..{b}"
    d = gql(SEARCH, q=q)["search"]
    if d["issueCount"] > 1000 and a != b:
        da, db = dt.date.fromisoformat(a), dt.date.fromisoformat(b)
        mid = da + (db - da) // 2
        window(kind, a, mid.isoformat(), out); window(kind, (mid + dt.timedelta(days=1)).isoformat(), b, out)
        return
    if d["issueCount"] > 1000: print(f"  WARNING: more than 1,000 {kind}s on {a}; only the first 1,000 are counted")
    while True:
        out += [n for n in d["nodes"] if n]
        if not d["pageInfo"]["hasNextPage"]: break
        d = gql(SEARCH, q=q, cursor=d["pageInfo"]["endCursor"])["search"]


for kind, name in (("pr", "prs"), ("issue", "issues")):
    if os.path.exists(os.path.join(RAW, name + ".json")): continue
    out = []
    for m in range(1, 13):
        window(kind, f"{YEAR}-{m:02d}-01", f"{YEAR}-{m:02d}-{calendar.monthrange(YEAR, m)[1]:02d}", out)
    save(name + ".json", out)
    print(f"{name}: {len(out)}", flush=True)

print("done. Next: python3 tools/wrapped/inventory.py")
