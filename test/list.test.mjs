import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { check } from '../scripts/check.mjs';
import { anchor, githubRepo, parse } from '../scripts/list.mjs';

const list = (...entries) => `# Awesome X

## Contents

- [Servers](#servers)

## Servers

${entries.join('\n')}

## Contributing

- a point that is not an entry

## Footnotes
`;
const messages = (markdown) => check(markdown).errors.map((e) => e.message);
const good = '- [Alpha](https://alpha.example) - Serves books ([source](https://github.com/a/alpha)).';

test('a good list has no problems', () => {
  const result = check(list(good, '- [beta](https://beta.example) - Serves audiobooks.'));
  assert.deepEqual(result.errors, []);
  assert.equal(result.count, 2);
});

test('the real list has no problems', () => {
  assert.deepEqual(check(readFileSync(new URL('../readme.md', import.meta.url), 'utf8')).errors, []);
});

test('an entry keeps its line and all its links', () => {
  const [entry] = parse(list(good)).sections[0].entries;
  assert.equal(entry.line, 9);
  assert.deepEqual(entry.links, ['https://alpha.example', 'https://github.com/a/alpha']);
});

for (const [what, entry, message] of [
  ['no description', '- [Alpha](https://alpha.example)', /not in the form/],
  ['a starred bullet', '* [Alpha](https://alpha.example) - Serves books.', /not in the form/],
  ['a small first letter', '- [Alpha](https://alpha.example) - serves books.', /capital letter/],
  ['no full stop', '- [Alpha](https://alpha.example) - Serves books', /full stop/],
  ['an http link', '- [Alpha](http://alpha.example) - Serves books.', /not https/],
  ['a relative link', '- [Alpha](alpha) - Serves books.', /not a web address/],
  ['a long description', `- [Alpha](https://alpha.example) - ${'Long '.repeat(45)}text.`, /over 200/],
  ['an em dash', '- [Alpha](https://alpha.example) - Serves books — fast.', /em dash/],
]) {
  test(`finds ${what}`, () => assert.ok(messages(list(entry)).some((m) => message.test(m))));
}

test('finds entries out of order', () => {
  assert.deepEqual(messages(list('- [beta](https://b.example) - B.', good)), ['Alpha should come before beta']);
});

test('finds the same link under another name, once', () => {
  const twice = list(good, '- [Beta](https://www.alpha.example/) - Serves books.');
  assert.deepEqual(messages(twice), ['Beta is already listed on line 9']);
});

test('finds contents that do not match', () => {
  assert.match(messages(list(good).replace('(#servers)', '(#server)'))[0], /Contents/);
});

test('reports empty sections without failing', () => {
  const result = check(list());
  assert.deepEqual([result.errors, result.empty], [[], ['Servers']]);
});

test('anchors and repositories', () => {
  assert.equal(anchor('DRM-free ebook stores'), 'drm-free-ebook-stores');
  assert.equal(githubRepo('https://github.com/a/b.git'), 'a/b');
  assert.equal(githubRepo('https://github.com/a'), undefined);
  assert.equal(githubRepo('https://example.com/a/b'), undefined);
});
