---
name: wrapped-story
description: Find the true story in a developer's year of GitHub data and write the on-screen words of their Wrapped film, including the two-line turn, the project taglines, the spotlight number and the closing archetype. Use for step 3 of a GitHub Wrapped, when the first cut feels generic, when asked to rewrite or punch up the film's text, or to choose an archetype or persona for a year in code.
license: MIT
compatibility: Requires this repository checked out with src/data.js already built (see wrapped-collect-data), and Node 20+ to build and grab frames.
metadata:
  author: DontFretBrett
  version: "1.0"
---

# Tell their story

All the words live in one file, `src/story.js`. The defaults there are generated from the data and deliberately plain. Your job is to replace the plain ones with words only this person's year could carry.

## 1. Find the one idea

Read what the data builder printed (or `src/data.js` → `totals`, `groups`, `themes`, `months`, `launches`). Then look for the shape of the year. Useful questions:

- **Concentration.** Did one project take most of the year, or was it spread across many? (top project's share; number of repositories created)
- **A before and after.** Does activity jump or change character in some month? What started then? (`months`, `launches`)
- **How they worked.** Alone or with others, by hand or with AI agents, in public or in private? (`aiCoauthoredPct`, `openContribs`, pull requests to other people's projects)
- **Rhythm.** A long streak, weekend work, night work, one enormous day? What was that day?
- **Finishing.** Many repositories created, few with real activity, or the other way round?

Write the idea as one sentence the person would say out loud: "This was the year I stopped coding alone." "I spent the whole year on one thing and it shipped." "I built fourteen things to find the one worth keeping." Test it: does the data support it, and would a different developer's film need a different sentence? If the same line would fit anyone, keep looking.

Then ask the person. They know what the numbers cannot: why the big day happened, what the project is for, what they are proud of. One or two questions, not an interview.

Write the idea and the beats into `TREATMENT.md` (copy `templates/TREATMENT.md`) before editing the story.

## 2. Where the idea goes

The film has fixed chapters. The idea is set up once, shown in the middle, and named at the end.

| Time | Chapter | Words you control in `src/story.js` | What it is for |
|---|---|---|---|
| 0:00 | open | `open.line` | The first cube. "It started with one commit." is hard to beat |
| 0:12 | year | none (numbers) | Scale: total, active days, streak, biggest day |
| 0:28 | **turn** | `turn[0]`, `turn[1]` | **The idea, as a question and its answer.** The second line is the punchline and should be short |
| 0:33 | hero | `hero.eyebrow`, `hero.tagline`, `pullRequests`, `issues`, `spotlight` | The biggest project and how the work flowed |
| 0:53 | second | `second.lead`, `second.tagline` | What came next, and how it follows from the first |
| 1:02 | top five | `top.small` | Countdown. Mostly numbers |
| 1:18 | months | `launches` | When things started |
| 1:27 | themes | `themes.title`, theme names (from the config) | What they cared about, in their words |
| 1:39 | open source | `open_source.*` | What they gave away |
| 1:44 | persona | `persona[0..2]` | Three short lines; the last leads into the title |
| 1:52 | **finale** | `archetype.title`, `archetype.line` | **The idea, as a name** |

The turn and the archetype must agree. If the turn says "Nobody ships like that alone. / I didn't.", the archetype is about working with others, not about night owls.

## 3. Write

Edit `src/story.js`. It is JavaScript, so a line can use any number in `data`:

```js
turn: ['Fourteen new repos.', 'One I kept.'],
spotlight: { big: `${t.weekendPct}% on weekends`, small: 'the day job got the other five days', every: 0 },
archetype: { eyebrow: `MY ${data.year} ARCHETYPE`, title: 'THE FINISHER', line: 'Fewer ideas. More releases.' },
```

Rules for the words:

- **Numbers come from `data`**, written as `${...}`. Never type a digit that is a claim.
- **Names come from the allow-list.** Refer to projects through `named[...]` or a name that is in the config's `named`. Never type a repository name.
- **Headlines are short.** Ten words at most, five is better. Long lines are shrunk to fit and stop being readable.
- **First person, plain words.** It is their voice. No slogans, no "leveraging", no exclamation marks.
- **Taglines say what a thing is**, not how good it is: "A deploy button that asks first."
- **The spotlight** is one more number shown over the river. `every: n` lights every n-th commit, so use it only when the number really is "one in n".
- **The archetype** is two or three words in capitals, starting with THE, plus one line under it. The default picks from a list by rule; replace it when you have something truer. Do not flatter: "THE MARATHONER" is only right if the streak is the story.
- Keep `captions` (one sentence per chapter, for screen readers) in step with what you change.

What must not appear: client or employer names that were not allow-listed, other people's names, anything about money, health, family or legal matters, trading or business results, and the names of tools or vendors the person has not asked to credit. When in doubt, describe by role ("an AI agent", "a client project").

## 4. Look, then show

```bash
npm run build
node tools/wrapped/frames.mjs 8 30 32 36 50 55 59 70 75 82 95 101 106 110 113 117 --size 1280x720 --cols 4 --out shots/story
python3 tools/wrapped/privacy_check.py
```

Open `shots/story/sheet.png`. Check every line: is it readable at this size, does it fit, does it sit clear of bright cubes, does the number beside it match the picture? Fix and repeat.

Then show the person the sheet with the idea in one sentence, and ask what feels wrong. Expect to change the turn and the archetype at least once.

## Common ways this goes wrong

- **A list of stats with no idea.** Fix the turn first; everything else follows from it.
- **Praise instead of facts.** "An incredible year" says nothing. "314 of 340 days" says it.
- **The biggest number wins.** The most interesting number is often small: the one upstream pull request, the eleven days it took.
- **Hiding the unflattering.** If one project was 80% of the year, the countdown will show four short bars. Lean into it ("went into one project") rather than disguising it.
- **Overclaiming AI.** `aiCoauthoredPct` counts co-author lines only. Say "co-signed by an AI agent", not "written by AI".
