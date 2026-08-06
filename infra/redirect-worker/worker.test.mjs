import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import worker from './worker.mjs';

const archiveOrigin = 'https://ilinblog.ru';
const legacyMapUrl = new URL('../../src/data/legacy-url-map.json', import.meta.url);
const legacyUrlMap = JSON.parse(await readFile(legacyMapUrl, 'utf8'));

for (const [index, [source, target]] of Object.entries(legacyUrlMap).entries()) {
  const scheme = index % 2 === 0 ? 'http' : 'https';
  const hostname = index % 2 === 0 ? 'ilinblog.ru' : 'www.ilinblog.ru';
  const response = await worker.fetch(new Request(`${scheme}://${hostname}${source}`));

  assert.equal(response.status, 301, source);
  assert.equal(response.headers.get('location'), `${archiveOrigin}${target}`, source);
  assert.equal(response.headers.get('cache-control'), 'public, max-age=86400', source);
}

const redirectCases = [
  ['https://www.ilinblog.ru/about/?from=www', 'https://ilinblog.ru/about/?from=www'],
  ['https://ilinblog.ru/article.php?article_id=999', 'https://ilinblog.ru/'],
  [
    'https://ilinblog.ru/ARTICLE.PHP/?article_id=063&utm_source=legacy',
    'https://ilinblog.ru/articles/kak-ya-napisal-onlain-shuter-na-c-za-nedelyu/',
  ],
];

for (const [source, target] of redirectCases) {
  const response = await worker.fetch(new Request(source));
  assert.equal(response.status, 301, source);
  assert.equal(response.headers.get('location'), target, source);
}

const originalFetch = globalThis.fetch;
globalThis.fetch = async (request) =>
  new Response('GitHub Pages origin', {
    status: 200,
    headers: { 'x-origin-url': request.url },
  });

try {
  const originUrl = 'https://ilinblog.ru/articles/rossiya/';
  const response = await worker.fetch(new Request(originUrl));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-origin-url'), originUrl);
  assert.equal(await response.text(), 'GitHub Pages origin');
} finally {
  globalThis.fetch = originalFetch;
}

const previewResponse = await worker.fetch(
  new Request('https://ilinblog-redirect.example.workers.dev/'),
);
assert.equal(previewResponse.status, 404);

console.log(
  `Validated ${Object.keys(legacyUrlMap).length} legacy URLs, ${redirectCases.length} canonical redirects and the GitHub Pages pass-through.`,
);
