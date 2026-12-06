"""Shared paths and helpers for the wrapped tools."""
import json, os, subprocess, sys, time

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
RAW = os.path.join(ROOT, "data", "raw")          # PRIVATE: never committed, never published
CONFIG = os.path.join(ROOT, "wrapped.config.json")


def load_config(required=True):
    if not os.path.exists(CONFIG):
        if required:
            sys.exit("wrapped.config.json not found. Copy wrapped.config.example.json to wrapped.config.json and fill it in.")
        return {}
    with open(CONFIG) as f:
        return json.load(f)


def raw(name):
    with open(os.path.join(RAW, name)) as f:
        return json.load(f)


def gh(args, stdin=None, tries=6):
    """Run the GitHub CLI, waiting out rate limits and brief failures. Returns parsed JSON."""
    err = ""
    for attempt in range(tries):
        r = subprocess.run(["gh"] + args, input=stdin, capture_output=True, text=True)
        if r.returncode == 0:
            return json.loads(r.stdout)
        err = r.stderr.strip()
        if "rate limit" in err.lower() or "abuse" in err.lower() or "secondary" in err.lower():
            wait = rate_limit_wait()
            print(f"  rate limited; waiting {wait} s (safe to stop and re-run later: finished files are kept)", flush=True)
            time.sleep(wait)
        else:
            time.sleep(min(60, 3 * 2 ** attempt))
    sys.exit("GitHub CLI failed: " + err[:400])


def rate_limit_wait():
    r = subprocess.run(["gh", "api", "rate_limit"], capture_output=True, text=True)
    try:
        g = json.loads(r.stdout)["resources"]["graphql"]
        return 60 if g["remaining"] > 50 else max(30, int(g["reset"] - time.time()) + 5)
    except Exception:
        return 90


def gql(query, **variables):
    body = json.dumps({"query": query, "variables": {k: v for k, v in variables.items() if v is not None}})
    d = gh(["api", "graphql", "--input", "-"], stdin=body)
    if d.get("errors") and not d.get("data"):
        sys.exit("GitHub API error: " + json.dumps(d["errors"])[:400])
    return d["data"]
