// Finds mistakes in readme.md: format, order, duplicates and contents. Needs no network.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { anchor, parse } from './list.mjs';

const MAX = 200;
const plain = (text) => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
const sameLink = (link) => link.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
const before = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true }) <= 0;

export function check(markdown) {
  const { sections, contents, malformed } = parse(markdown);
  const errors = [];
  const add = (line, message) => errors.push({ line, message });

  for (const { line } of malformed) add(line, 'not in the form "- [Name](https://link) - Description."');
  markdown.split('\n').forEach((text, i) => {
    if (text.includes('—')) add(i + 1, 'contains an em dash');
  });

  const expected = sections.map((s) => `${s.title}#${anchor(s.title)}`);
  const listed = contents.map((c) => `${c.title}#${c.anchor}`);
  if (expected.join('\n') !== listed.join('\n')) add(contents[0]?.line ?? 1, 'Contents does not match the sections, in order');

  const names = new Map();
  const links = new Map();
  for (const section of sections) {
    section.entries.forEach((entry, i) => {
      const { line, name, url, description } = entry;
      for (const link of entry.links) if (!link.startsWith('https://')) add(line, `${name}: link is not https`);
      if (!URL.canParse(url)) add(line, `${name}: link is not a web address`);
      if (!/^[\p{Lu}\p{N}]/u.test(description)) add(line, `${name}: description should start with a capital letter`);
      if (!description.endsWith('.')) add(line, `${name}: description should end with a full stop`);
      if (plain(description).length > MAX) add(line, `${name}: description is over ${MAX} characters`);
      const previous = section.entries[i - 1];
      if (previous && !before(previous.name, name)) add(line, `${name} should come before ${previous.name}`);
      for (const [seen, key] of [[names, name.toLowerCase()], [links, sameLink(url)]]) {
        if (seen.has(key)) {
          add(line, `${name} is already listed on line ${seen.get(key)}`);
          break;
        }
      }
      if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), line);
      if (!links.has(sameLink(url))) links.set(sameLink(url), line);
    });
  }
  return {
    errors: errors.sort((a, b) => a.line - b.line),
    empty: sections.filter((s) => !s.entries.length).map((s) => s.title),
    count: sections.reduce((n, s) => n + s.entries.length, 0),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { errors, empty, count } = check(readFileSync(new URL('../readme.md', import.meta.url), 'utf8'));
  for (const { line, message } of errors) {
    console.error(process.env.GITHUB_ACTIONS ? `::error file=readme.md,line=${line}::${message}` : `readme.md:${line} ${message}`);
  }
  if (empty.length) console.log(`still empty: ${empty.join(', ')}`);
  console.log(`${count} entries, ${errors.length} problems`);
  process.exitCode = errors.length ? 1 : 0;
}
