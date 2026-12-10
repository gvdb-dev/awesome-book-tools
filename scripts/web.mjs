// Looks at links and GitHub repositories.

const YEAR = 365 * 24 * 60 * 60 * 1000;
const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; awesome-book-tools link check)' };

/** 'ok', 'dead', or 'unsure' for a site that is down for now or turns scripts away. */
export async function checkLink(link, { fetcher = fetch, tries = 2, wait = 3000 } = {}) {
  let result;
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise((done) => setTimeout(done, wait));
    try {
      const response = await fetcher(link, { headers: HEADERS, redirect: 'follow', signal: AbortSignal.timeout(20000) });
      await response.body?.cancel();
      if (response.ok) return { state: 'ok', detail: String(response.status) };
      result = { state: [404, 410].includes(response.status) ? 'dead' : 'unsure', detail: `HTTP ${response.status}` };
    } catch (error) {
      const code = error.cause?.code ?? error.name;
      result = { state: code === 'ENOTFOUND' ? 'dead' : 'unsure', detail: code };
    }
  }
  return result;
}

/** What GitHub says about "owner/name"; undefined if there is no such repository. */
export async function repoFacts(repo, { fetcher = fetch, now = Date.now(), token = process.env.GITHUB_TOKEN } = {}) {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'awesome-book-tools' };
  if (token) headers.authorization = `Bearer ${token}`;
  const response = await fetcher(`https://api.github.com/repos/${repo}`, { headers, signal: AbortSignal.timeout(20000) });
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${repo}`);
  const data = await response.json();
  return {
    repo: data.full_name,
    archived: data.archived,
    stale: now - Date.parse(data.pushed_at) > YEAR,
    pushed: data.pushed_at.slice(0, 10),
    licence: data.license?.spdx_id && data.license.spdx_id !== 'NOASSERTION' ? data.license.spdx_id : 'see repo',
    stars: data.stargazers_count,
    homepage: data.homepage || undefined,
    about: data.description ?? '',
  };
}

/** Runs `work` over `items`, a few at a time, keeping their order. */
export async function pool(items, work, size = 6) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await work(items[i]);
    }
  }));
  return results;
}
