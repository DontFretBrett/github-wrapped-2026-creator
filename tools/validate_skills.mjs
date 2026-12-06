// Check every skill in skills/ against the Agent Skills specification (https://agentskills.io/specification):
// a SKILL.md with YAML frontmatter; `name` 1-64 chars of a-z, 0-9 and single hyphens, equal to the directory
// name; `description` 1-1024 chars; body under 500 lines; every relative file it links to exists.
import fs from 'node:fs';
import path from 'node:path';

const root = 'skills';
let bad = 0;
const fail = (skill, msg) => { console.log(`  ✗ ${skill}: ${msg}`); bad++; };
const dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
for (const dir of dirs) {
  const file = path.join(root, dir, 'SKILL.md');
  if (!fs.existsSync(file)) { fail(dir, 'no SKILL.md'); continue; }
  const text = fs.readFileSync(file, 'utf8');
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!m) { fail(dir, 'SKILL.md must start with YAML frontmatter between --- lines'); continue; }
  const fm = {};
  for (const line of m[1].split('\n')) { const kv = /^([A-Za-z-]+):\s*(.*)$/.exec(line); if (kv) fm[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, ''); }
  const before = bad;
  if (!fm.name) fail(dir, 'missing name');
  else {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(fm.name) || fm.name.length > 64) fail(dir, `invalid name "${fm.name}"`);
    if (fm.name !== dir) fail(dir, `name "${fm.name}" must match the directory name`);
  }
  if (!fm.description) fail(dir, 'missing description');
  else if (fm.description.length > 1024) fail(dir, `description is ${fm.description.length} characters (max 1024)`);
  if (fm.compatibility && fm.compatibility.length > 500) fail(dir, 'compatibility is over 500 characters');
  const lines = m[2].split('\n').length;
  if (lines > 500) fail(dir, `body is ${lines} lines (keep it under 500)`);
  for (const link of m[2].matchAll(/\]\((?!https?:|#|mailto:)([^)\s]+)\)/g)) {
    const target = path.join(root, dir, link[1].split('#')[0]);
    if (!fs.existsSync(target)) fail(dir, `links to a file that does not exist: ${link[1]}`);
  }
  if (bad === before) console.log(`  ✓ ${dir}  (${lines} lines, description ${fm.description.length} chars)`);
}
if (!dirs.length) { console.log('no skills found'); process.exit(1); }
console.log(bad ? `\n${bad} problem(s)` : `\n${dirs.length} skills valid`);
process.exit(bad ? 1 : 0);
