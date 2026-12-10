// Reads the list out of readme.md. The readme is the source: nothing here writes to it.

const NOT_ENTRIES = new Set(['Contents', 'Contributing', 'Footnotes']);
const ENTRY = /^- \[([^\]]+)\]\((\S+?)\) - (.+)$/;
const LINK = /\]\((https?:\/\/[^\s)]+)\)/g;

/** GitHub's anchor for a heading. */
export const anchor = (heading) =>
  heading.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');

export function parse(markdown) {
  const sections = [];
  const contents = [];
  const malformed = [];
  let heading;
  let section;
  markdown.split('\n').forEach((text, index) => {
    const line = index + 1;
    const title = text.match(/^## (.+?)\s*$/)?.[1];
    if (title) {
      heading = title;
      section = NOT_ENTRIES.has(title) ? undefined : { title, line, entries: [] };
      if (section) sections.push(section);
      return;
    }
    if (!/^\s*[-*+] /.test(text)) return;
    if (heading === 'Contents') {
      const item = text.match(/^- \[(.+)\]\(#(.+)\)$/);
      if (item) contents.push({ line, title: item[1], anchor: item[2] });
      else malformed.push({ line, text });
    } else if (section) {
      const match = text.match(ENTRY);
      if (!match) return void malformed.push({ line, text });
      const [, name, url, description] = match;
      const links = [url, ...[...description.matchAll(LINK)].map((m) => m[1])];
      section.entries.push({ line, name, url, description, links });
    }
  });
  return { sections, contents, malformed };
}

/** "owner/name" when a link is to a GitHub repository. */
export function githubRepo(link) {
  const url = new URL(link);
  if (!/^(www\.)?github\.com$/.test(url.hostname)) return undefined;
  const [owner, name] = url.pathname.split('/').filter(Boolean);
  return owner && name ? `${owner}/${name.replace(/\.git$/, '')}` : undefined;
}
