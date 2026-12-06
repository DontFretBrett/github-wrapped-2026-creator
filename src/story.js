// The words of the film. This is the file to rewrite for each person.
//
// Everything here is derived from the data by default, so a first cut works with no edits. The defaults
// are deliberately plain. A good Wrapped is specific: read skills/wrapped-story before changing this file.
//
// Rules:
//   - Numbers come from `data`. Never type a number that the data does not hold.
//   - Only names in data.groups (your allow-list) may appear. Never type a repo name here.
//   - Keep headlines to about ten words; long lines are shrunk to fit and get hard to read.

import { data } from 'wrapped-data';

const t = data.totals;
export const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const pct = (x) => Math.round(x * 100) + '%';
const hour = (h) => `${((h + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}`;

/** Named projects, biggest first. */
export const named = data.groups.filter((g) => g.name).sort((a, b) => b.n - a.n);
const hero = named[0], second = named[1] || null;

// ── the archetype: one honest label for the year ─────────────────────────────
// First rule that matches wins. Change the rules, the titles, or set `archetype` by hand below.
const ARCHETYPES = [
  { when: t.aiCoauthoredPct >= 15, title: 'THE ORCHESTRATOR', line: 'One human. Many agents. All in time.' },
  { when: t.openContribs / t.contributions >= 0.5, title: 'THE OPEN SOURCERER', line: 'Most of the year, in public.' },
  { when: t.streak >= 60, title: 'THE MARATHONER', line: `${t.streak} days without missing one.` },
  { when: t.reposCreated >= 40, title: 'THE SERIAL BUILDER', line: `${t.reposCreated} new repositories. Always one more idea.` },
  { when: hero.n / t.contributions >= 0.6, title: 'THE SPECIALIST', line: 'One project. All in.' },
  { when: t.eveningPct >= 60, title: 'THE NIGHT OWL', line: `Peak hour: ${hour(t.peakHour)}.` },
  { when: t.weekendPct >= 35, title: 'THE WEEKEND WARRIOR', line: `${t.weekendPct}% of commits on Saturday and Sunday.` },
  { when: true, title: 'THE BUILDER', line: `${fmt(t.contributions)} contributions, one at a time.` },
];
const archetype = ARCHETYPES.find((a) => a.when);

export const story = {
  // 0 · open: one cube alone in the dark
  open: {
    eyebrow: 'A YEAR ON GITHUB',
    title: `${data.year}, wrapped.`,
    byline: `${data.name}  ·  @${data.login}`,
    line: 'It started with one commit.',
  },

  // 2 · the turn: two lines that set up the rest of the film. The second one is the punchline.
  turn: ['So where did it all go?', 'Mostly, here.'],

  // 3 · the biggest project, and the river of work that built it
  hero: {
    eyebrow: 'MY BIGGEST PROJECT',
    name: hero.name,
    tagline: hero.tagline || '',
    stat: `${fmt(hero.n)} contributions  ·  ${pct(hero.n / t.contributions)} of my year`,
  },
  // The line under "N pull requests". Leave the facts in; change the framing if you like.
  pullRequests: t.prs ? `${t.mergedPct}% merged  ·  ${t.medianMergeMin < 120 ? `${t.medianMergeMin} minutes` : `${Math.round(t.medianMergeMin / 60)} hours`} from open to merge, median` : '',
  // The line under "N issues".
  issues: 'ideas, bugs and to-dos, written down',
  // One more number, while the river is on screen. `every: n` lights every n-th commit in the river (0 for none).
  spotlight: t.aiCoauthoredPct >= 1
    ? { big: `1 in ${Math.max(2, Math.round(100 / t.aiCoauthoredPct))} commits`, small: 'co-signed by an AI agent', every: Math.max(2, Math.round(100 / t.aiCoauthoredPct)) }
    : { big: `${t.eveningPct}% after hours`, small: `commits made after 5 pm  ·  peak hour ${hour(t.peakHour)}`, every: 0 },

  // The second project. `null` leaves the network on screen without a title.
  second: second && {
    lead: 'Then came the next one.',
    name: second.name,
    tagline: `${second.tagline ? second.tagline + '  ·  ' : ''}${fmt(second.n)} contributions`,
  },

  // 4 · the countdown
  top: {
    title: `${data.year}  ·  TOP PROJECTS`,
    big: `${pct(hero.n / t.contributions)} of my year`,
    small: 'went into one project',
  },

  // 5 · months. Labels over the month a project started: up to six names, each in data.launches.
  launches: data.launches.map((l) => l.name).filter((n) => named.slice(0, 8).some((g) => g.name === n)).slice(0, 6),

  // 6 · themes and open source
  themes: { title: 'WHAT I CARED ABOUT' },
  open_source: {
    title: 'IN THE OPEN',
    big: `${t.reposPublicNew} new open-source ${t.reposPublicNew === 1 ? 'repo' : 'repos'}`,
    small: `${fmt(t.openContribs)} public contributions${t.upstreamRepos ? `  ·  pull requests sent upstream to ${t.upstreamRepos} ${t.upstreamRepos === 1 ? 'project' : 'projects'}` : ''}`,
  },

  // 7 · three short lines over the galaxy. The last one leads into the archetype title.
  persona: ['One developer.', `${fmt(t.contributions)} contributions.`, `In ${data.year}, I was`],

  // 8 · finale
  archetype: { eyebrow: `MY ${data.year} ARCHETYPE`, title: archetype.title, line: archetype.line },

  // The closing card: four numbers.
  card: [
    [fmt(t.contributions), 'contributions'],
    [fmt(t.prs), 'pull requests'],
    [fmt(t.reposCreated), 'new repos'],
    [String(t.streak), 'day streak'],
  ],

  // One plain sentence per chapter, for screen readers.
  captions: {
    open: `${data.name}. ${data.year}, wrapped. It started with one commit.`,
    year: `A skyline of ${fmt(t.contributions)} contributions rises, one tower per day.`,
    turn: 'So where did it all go?',
    hero: `${hero.name}: pull requests merge into a river of commits.`,
    top5: 'The top projects of the year, counted down.',
    months: `${t.reposCreated} new repositories across twelve months.`,
    themes: 'What I cared about, and what I shared in the open.',
    persona: `One developer. ${fmt(t.contributions)} contributions.`,
    finale: `${archetype.title}. ${fmt(t.contributions)} contributions in ${data.year}.`,
  },
};
