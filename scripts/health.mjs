// Weekly: writes report.md when a link is dead or a project is archived or quiet for a year.
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { githubRepo, parse } from './list.mjs';
import { checkLink, pool, repoFacts } from './web.mjs';

/** The problems with one entry, as { kind, text }. */
export async function inspect(entry, { link = checkLink, facts = repoFacts } = {}) {
  const found = [];
  const add = (kind, text) => found.push({ kind, text: `**${entry.name}**: ${text}` });
  for (const url of new Set(entry.links)) {
    const repo = githubRepo(url);
    try {
      if (!repo) {
        const { state, detail } = await link(url);
        if (state !== 'ok') add(state, `${url} (${detail})`);
        continue;
      }
      const about = await facts(repo);
      if (!about) add('dead', `${url} (no such repository)`);
      else if (about.archived) add('archived', url);
      else if (about.stale) add('stale', `${url} (last update ${about.pushed})`);
    } catch (error) {
      add('unsure', `${url} (${error.message})`);
    }
  }
  return found;
}

const HEADINGS = {
  dead: 'Dead links',
  archived: 'Archived projects',
  stale: 'No update in a year',
  unsure: 'Could not check, look by hand',
};

export function report(problems) {
  return Object.entries(HEADINGS)
    .map(([kind, heading]) => [heading, problems.filter((p) => p.kind === kind)])
    .filter(([, list]) => list.length)
    .map(([heading, list]) => `## ${heading}\n\n${list.map((p) => `- ${p.text}`).join('\n')}\n`)
    .join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { sections } = parse(readFileSync(new URL('../readme.md', import.meta.url), 'utf8'));
  const entries = sections.flatMap((s) => s.entries);
  const problems = (await pool(entries, (entry) => inspect(entry))).flat();
  const file = new URL('../report.md', import.meta.url);
  rmSync(file, { force: true });
  if (problems.length) writeFileSync(file, report(problems));
  console.log(problems.length ? report(problems) : `${entries.length} entries, all well`);
}
