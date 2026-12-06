---
name: wrapped-collect-data
description: Collect a developer's year of GitHub activity (commits, pull requests, issues, repositories, the contribution calendar) with the GitHub CLI, decide with them which projects may be named, group the rest into anonymous themes, and build the data file the Wrapped film reads. Use for step 2 of a GitHub Wrapped, when asked to gather GitHub stats for a year in review, or when the privacy allow-list or themes need changing.
license: MIT
compatibility: Requires this repository checked out, Python 3.9+, and the GitHub CLI (gh) signed in with access to the repositories to be counted.
metadata:
  author: DontFretBrett
  version: "1.0"
---

# Collect the year and decide what is named

Three files matter:

| File | What it is | Who may see it |
|---|---|---|
| `data/raw/` | Everything from GitHub, including private repository names and commit headlines | Only this machine. Ignored by git. |
| `wrapped.config.json` | The person's choices: what is named, what theme each repository belongs to | Private (it lists private repository names). Ignored by git. |
| `src/data.js` | Totals, dates and the allow-listed names. The only thing the film reads | Safe to show, by construction |

## 1. Collect

```bash
gh auth status                              # the right account? scopes include repo (and read:org for organisations)
python3 tools/wrapped/collect.py --year 2026
```

It fetches the contribution calendar, every repository the person can push to, their commits on each default branch (with co-authors), and every pull request and issue they opened anywhere. A big account takes ten minutes or more. It is safe to stop and re-run: finished repositories are skipped. Delete `data/raw/` to start again.

- **Rate limited?** It waits for the limit to reset and carries on. To spend fewer requests, read commits from local clones instead: `python3 tools/wrapped/collect.py --local ~/Code` (any folder holding their clones, one or two levels deep). It fetches each clone's default branch first, because a stale clone undercounts (`--no-fetch` skips that). Local commits are matched by e-mail address: their GitHub no-reply addresses and the address git is configured with; add any others as `"emails": [...]` in the config. Commits made under an address you did not list are missed, so prefer the plain run when you can.
- **Organisation repositories missing?** The organisation may need to approve the GitHub CLI, or the token needs `read:org`. Ask the person to run `gh auth refresh -s read:org`.
- The calendar is the source of truth for totals, because it is what their profile shows. Commits to non-default branches and to forks are not on it, and so not in the film.

## 2. Read the inventory with the person

```bash
python3 tools/wrapped/inventory.py          # writes and prints data/raw/inventory.md (private)
```

One row per repository: visibility, whether it is new this year, language, their commits, pull requests and issues, share of the year, description. At the bottom, the co-authors on their commits.

Now propose, in chat with the person only:

- **Named projects** (`named`): a display name and the repositories behind it. Several repositories can share one name ("Acme App" = app, API and docs). Aim for at least five; the countdown shows five. Start from public repositories and the projects they said they are proud of.
- **Themes** (`themes`): three big ones and up to four small ones, in the person's own words ("Tools for my team", not "Developer Tooling"). Every repository with real activity goes in one. A theme can list display names or `owner/repo` strings. The film draws the three biggest as planets and the rest as small moons, so merge until the fourth theme is under about 6% of the year.
- **Never named, whatever they choose:** employers' and clients' private work, anything about family, health, money, legal matters, or other people. These go into a theme with a neutral name, or into the fallback.
- **AI co-authors** (`agentCoauthors`): from the co-author list, a distinctive part of each name that belongs to an AI coding agent. Leave empty if none; the film then makes no AI claim.
- **Owners** (`owners`): their login plus any organisations that are really theirs. Pull requests to anything else count as contributions to someone else's project.

Show them the proposal as a short table and wait for their answer. This is their decision.

## 3. Write the config and build

```bash
cp wrapped.config.example.json wrapped.config.json     # then fill it in
python3 tools/wrapped/build_data.py
```

```json
{
  "year": 2026, "name": "Their Name", "login": "their-login", "timezone": "Europe/Berlin",
  "owners": ["their-login", "their-org"],
  "agentCoauthors": ["some-agent"],
  "named": { "Paper Kite": ["their-login/paper-kite", "their-login/paper-kite-docs"] },
  "taglines": { "Paper Kite": "A deploy button that asks first" },
  "themes": { "Tools for my team": ["Paper Kite", "their-login/private-thing"] },
  "fallbackTheme": "Everything else"
}
```

`timezone` is an IANA name; days are bucketed in it, like their profile. `taglines` are optional one-liners shown under a project's name; write them with the person, and keep private details out.

The builder prints what the film will be able to say: totals, named projects with counts, themes with shares, how much is counted anonymously. Read its warnings. Then check the numbers against their GitHub profile: total contributions and the longest streak should match what the profile shows for the year.

## 4. Privacy check, every time

```bash
python3 tools/wrapped/privacy_check.py      # exits 1 on a finding
```

It looks in the files the film is built from for private repository names that were not allow-listed, `owner/name` strings, e-mail addresses and things shaped like tokens. It cannot judge meaning: read the on-screen words yourself too. Run it again after every change to the config or the story, and once more on the final build.

## Numbers and what they mean

| In `data.totals` | Meaning |
|---|---|
| `contributions` | The profile's total for the period: one cube each |
| `commits` | Their commits on default branches of repositories they can push to |
| `prs`, `prsMerged`, `mergedPct`, `medianMergeMin` | Pull requests they opened anywhere; minutes from open to merge |
| `issues` | Issues they opened |
| `days`, `activeDays`, `streak`, `bestDayCount` | From the calendar |
| `reposCreated`, `reposPublicNew` | Repositories created this year; the public non-fork ones |
| `openContribs`, `upstreamPRs`, `upstreamRepos` | Work anyone can see: in their public repositories or in other people's projects |
| `aiCoauthoredPct` | Share of their commits with an allow-listed agent as co-author. An undercount: agent work without a co-author line is not seen |
| `weekendPct`, `eveningPct`, `peakHour` | When they commit, in their timezone |

Caveats worth telling the person: a very short median merge time usually means automation merged the pull requests; languages are by each repository's primary language, weighted by activity, not by lines written.
