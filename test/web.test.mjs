import assert from 'node:assert/strict';
import { test } from 'node:test';
import { look, readIdeas, table } from '../scripts/candidates.mjs';
import { inspect, report } from '../scripts/health.mjs';
import { checkLink, pool, repoFacts } from '../scripts/web.mjs';

const answers = (status, body) => async () => new Response(body && JSON.stringify(body), { status });
const quick = { wait: 0 };

test('a missing page is dead; one that turns us away is not', async () => {
  assert.equal((await checkLink('https://x.example', { fetcher: answers(200), ...quick })).state, 'ok');
  assert.equal((await checkLink('https://x.example', { fetcher: answers(404), ...quick })).state, 'dead');
  assert.equal((await checkLink('https://x.example', { fetcher: answers(403), ...quick })).state, 'unsure');
  const gone = async () => { throw Object.assign(new TypeError(), { cause: { code: 'ENOTFOUND' } }); };
  assert.equal((await checkLink('https://x.example', { fetcher: gone, ...quick })).state, 'dead');
});

test('a link that fails once is tried again', async () => {
  let calls = 0;
  const fetcher = async () => new Response(null, { status: calls++ ? 200 : 503 });
  assert.equal((await checkLink('https://x.example', { fetcher, ...quick })).state, 'ok');
});

const data = { full_name: 'a/b', archived: false, pushed_at: '2025-01-01T00:00:00Z', license: { spdx_id: 'MIT' }, stargazers_count: 3 };

test('a repository is stale after a year', async () => {
  const at = (day) => repoFacts('a/b', { fetcher: answers(200, data), now: Date.parse(day) });
  assert.equal((await at('2025-12-31')).stale, false);
  assert.equal((await at('2026-01-02')).stale, true);
  assert.equal(await repoFacts('a/b', { fetcher: answers(404) }), undefined);
  await assert.rejects(repoFacts('a/b', { fetcher: answers(403) }), /403/);
});

test('an entry is judged by its site and its repository', async () => {
  const entry = { name: 'A', links: ['https://a.example', 'https://github.com/a/b'] };
  const ok = async () => ({ state: 'ok' });
  assert.deepEqual(await inspect(entry, { link: ok, facts: async () => ({}) }), []);
  const found = await inspect(entry, { link: async () => ({ state: 'dead', detail: 'HTTP 404' }), facts: async () => ({ archived: true }) });
  assert.deepEqual(found.map((f) => f.kind), ['dead', 'archived']);
  const limited = await inspect(entry, { link: ok, facts: async () => { throw new Error('GitHub answered 403'); } });
  assert.equal(limited[0].kind, 'unsure');
  assert.match(report(found), /## Dead links\n\n- \*\*A\*\*: https:\/\/a\.example \(HTTP 404\)\n\n## Archived/);
  assert.equal(report([]), '');
});

test('ideas become a table, with anything wrong beside them', async () => {
  const ideas = readIdeas('# Servers\nA | https://a.example | a/b\n\nShop | https://shop.example\n');
  assert.deepEqual(ideas[1], { section: 'Servers', name: 'Shop', site: 'https://shop.example', repo: undefined });
  const row = await look(ideas[0], { link: async () => ({ state: 'unsure', detail: 'HTTP 403' }), facts: async () => undefined });
  assert.match(table([row]), /no repo at a\/b; site unsure: HTTP 403/);
});

test('the pool keeps order', async () => {
  assert.deepEqual(await pool([3, 1, 2], async (n) => n * 2, 2), [6, 2, 4]);
});
