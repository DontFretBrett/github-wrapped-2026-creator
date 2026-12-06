---
name: github-wrapped
description: Make a cinematic "GitHub Wrapped" film of one developer's year of code, a two-minute video built from their real commits, pull requests and issues. Use when someone asks for a GitHub Wrapped, a year-in-review video of their code, a "wrapped" for their repos, or wants to turn their GitHub activity into a shareable film. This is the entry point; it runs the whole process and hands off to the other wrapped-* skills.
license: MIT
compatibility: Requires this repository checked out, Node 20+, Python 3.9+, ffmpeg, and the GitHub CLI (gh) signed in as the person whose year it is. Needs a machine with a browser GPU for fast rendering.
metadata:
  author: DontFretBrett
  version: "1.0"
---

# GitHub Wrapped

You are making a two-minute film of one person's year on GitHub. One cube per contribution, on screen for the whole film: the cubes stack into the contribution calendar, flow as a river of merges, sort into ranked bars, gather into planets, and collapse back to one.

The film already exists and plays with fictional sample data. Your job is to put this person's real year into it, find the true story in their numbers, and deliver a video file they are happy to post. The work is mostly data, words and checking, not graphics programming.

## Rules that do not bend

1. **Private stays private.** Raw data lives in `data/raw/` and never leaves the machine. Only project names the person allow-lists can appear on screen. Everything else is a number inside a theme. Never paste the inventory, repository names, commit messages or the config into chat with anyone but the person, into a web search, or into a public file.
2. **Every number comes from the data.** Never type a number into the story. If the data does not hold it, the film does not say it.
3. **Look at the picture.** You cannot judge this by reading code. After every change: build, grab frames, open the image, look.
4. **Ask before publishing.** Do not push, upload or post the film or the data anywhere unless the person asks.
5. **Say what you could not check.** You cannot hear the music. Say so.

## Before you start: five questions

Ask these together, once, then work without stopping for small things.

1. **Whose year, and which year?** (`gh auth status` shows the account. The film covers Jan 1 to today, or the whole year if it is over.)
2. **What may be named?** Offer: only public repositories; public plus the projects they choose; or nothing named at all. Personal, family, health, legal and client work is never named, whatever they pick.
3. **What is the year about, in their words?** One sentence. You will test it against the data, but start from what they think happened.
4. **Which song?** The included track (`music/sugar-paradox-2-instrumental.mp3`: the film is already cut to it, and they may use it in their own Wrapped film, see `music/README.md`), a song of their own that they have the right to use, or none (the film exports silent and they add music in an editor).
5. **Where will it be posted?** This decides how careful to be about employer and client work.

## The process

Do these in order. Each step has its own skill; read it when you get there.

| Step | What you do | Skill |
|---|---|---|
| 1 | Check the tools work: `npm install`, `npx playwright install chromium`, `npm run check` on the sample | this one |
| 2 | Collect the year, list what they worked on, agree what is named, build the data file | `wrapped-collect-data` |
| 3 | Find the story and rewrite the words | `wrapped-story` |
| 4 | Cut the film to their own song (skip for the included track, or no song) | `wrapped-sync-music` |
| 5 | Change the picture, only if the story needs it | `wrapped-change-the-film` |
| 6 | Check, export, verify the file, write the notes | `wrapped-render-verify` |

After step 2 you can already show a first cut: the default words are generated from the data. Show the person a sheet of frames early (`node tools/wrapped/frames.mjs --out shots/first`), before polishing. Their reaction to the first cut is worth more than an hour of guessing.

## What a good one looks like

- It has **one idea**, stated in the two-line turn at 0:28 and paid off by the archetype at 1:52. "I shipped a lot" is not an idea. "I stopped coding alone", "I finally finished things", "Everything I built this year was for one person" are.
- It is **specific**. The person's own project names (the ones they allowed), their real biggest day, their real streak.
- It is **honest about scale**. If open source was 2% of the year, the film shows 2%. Small true numbers are more convincing than big vague ones.
- It **ends where it began**: one cube alone in the dark.

## Checkpoints with the person

Stop and show them at these points, and nowhere else unless you are blocked:

1. **The inventory and your proposed names and themes** (step 2), before building data. This is the privacy decision and it is theirs.
2. **The first cut as a sheet of frames** (after step 3), with the story in one sentence.
3. **The finished file** (step 6), with honest notes on weak spots.

## When something is in the way

- `gh` not signed in or missing scopes: ask the person to run `gh auth login` (and `gh auth refresh -s repo,read:org` for private and organisation repositories). Do not handle their password or token.
- Rate limit: the collector waits and resumes by itself. It can also read commits from local clones (`--local <folder>`).
- The picture looks wrong for a small or unusual account: see "When the data is unusual" in `wrapped-change-the-film`.
- Anything you cannot do or check: say so plainly in the final notes instead of working around it silently.
