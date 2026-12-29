import { afterEach, expect, test, vi } from 'vitest';
import { loadOpenings } from './load';
import { file, play } from './openings.test-support';

afterEach(() => vi.unstubAllGlobals());

test('the names are loaded once, and again only if that has failed', async () => {
  const answers = [
    () => Promise.reject(new Error('There is no network')),
    async () => new Response('Not here', { status: 404 }),
    async () => Response.json(file),
  ];
  const fetch = vi.fn(() => answers.shift()!());
  vi.stubGlobal('fetch', fetch);

  await expect(loadOpenings()).rejects.toThrow('There is no network');
  await expect(loadOpenings()).rejects.toThrow('404');
  // Two parts of the app ask at the same time, and one of them again later.
  const [one, other] = await Promise.all([loadOpenings(), loadOpenings()]);
  expect(await loadOpenings()).toBe(one);
  expect(other).toBe(one);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(one.of(play('e4 c5').steps())?.name).toBe('Sicilian Defense');
});
