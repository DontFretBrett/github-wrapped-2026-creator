// One source of truth for what the film claims: the data file, generated from the GitHub API by
// tools/wrapped/build_data.py. Headlines and geometry both read it. checkFacts() runs at boot and
// stops the film if the numbers do not add up.

import { data } from 'wrapped-data';

export const facts = data.totals;

export function checkFacts() {
  const t = data.totals, c = data.cubes;
  const n = c.day.length, count = (k) => c.type.reduce((a, x) => a + (x === k ? 1 : 0), 0);
  if (n !== t.contributions) throw new Error(`cubes (${n}) do not match contributions (${t.contributions})`);
  if (count(1) !== t.prs) throw new Error(`pull-request cubes (${count(1)}) do not match pull requests (${t.prs})`);
  if (count(2) !== t.issues) throw new Error(`issue cubes (${count(2)}) do not match issues (${t.issues})`);
  if (data.days.reduce((a, d) => a + d[1], 0) !== t.contributions) throw new Error('calendar days do not sum to the total');
  if (data.repoMonths.reduce((a, b) => a + b, 0) !== t.reposCreated) throw new Error('repos per month do not sum to repos created');
  if (!data.groups.some((g) => g.name)) throw new Error('no named projects: add at least one to "named" in wrapped.config.json');
  if (data.themes.reduce((a, th) => a + th.n, 0) !== t.contributions) throw new Error('themes do not sum to the total');
}
