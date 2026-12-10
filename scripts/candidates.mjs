// Looks up tools that might be worth listing and prints a table to choose from:
//   node scripts/candidates.mjs ideas.txt > candidates.md
// ideas.txt has "# Section" lines, and under each "Name | https://site | owner/repo".
// The site or the repo may be left out. Nothing is added to the list: entries are written by hand.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { checkLink, pool, repoFacts } from './web.mjs';

export function readIdeas(text) {
  const ideas = [];
  let section = 'Unsorted';
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    if (line.startsWith('# ')) {
      section = line.slice(2);
      continue;
    }
    const [name, site, repo] = line.split('|').map((part) => part.trim());
    ideas.push({ section, name, site: site || undefined, repo: repo || undefined });
  }
  return ideas;
}

const cell = (text) => String(text ?? '').replace(/\s+/g, ' ').replace(/\|/g, '/').replace(/—/g, '-').trim();

export async function look(idea, { link = checkLink, facts = repoFacts } = {}) {
  const notes = [];
  let about;
  if (idea.repo) {
    try {
      about = await facts(idea.repo);
      if (!about) notes.push(`no repo at ${idea.repo}`);
      else if (about.archived) notes.push('archived');
      else if (about.stale) notes.push('quiet for a year');
    } catch (error) {
      notes.push(error.message);
    }
  }
  if (idea.site) {
    const { state, detail } = await link(idea.site);
    if (state !== 'ok') notes.push(`site ${state}: ${detail}`);
  }
  return { ...idea, about, notes };
}

export function table(rows) {
  const out = [];
  for (const section of new Set(rows.map((r) => r.section))) {
    out.push(`## ${section}`, '', '| Pick | Name | Source | Licence | Updated | Stars | Says of itself | Watch out |', '|---|---|---|---|---|---|---|---|');
    for (const { name, site, about, notes } of rows.filter((r) => r.section === section)) {
      const source = about ? `https://github.com/${about.repo}` : undefined;
      out.push(`| | [${cell(name)}](${site ?? source ?? ''}) | ${source ? `[${about.repo}](${source})` : ''} | ${cell(about?.licence)} | ${about?.pushed ?? ''} | ${about?.stars ?? ''} | ${cell(about?.about)} | ${cell(notes.join('; '))} |`);
    }
    out.push('');
  }
  return out.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node scripts/candidates.mjs ideas.txt');
    process.exit(2);
  }
  console.log(table(await pool(readIdeas(readFileSync(file, 'utf8')), (idea) => look(idea))));
}
