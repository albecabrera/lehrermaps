import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../../client/public/service-worker.js', import.meta.url), 'utf8');

function harness(fetch) {
  const handlers = new Map();
  const stored = new Map();
  const cache = {
    addAll: async () => {},
    put: async (key, response) => stored.set(String(key.url || key), response),
  };
  vm.runInNewContext(source, {
    URL,
    fetch,
    caches: {
      open: async () => cache,
      match: async (key) => stored.get(String(key.url || key)),
    },
    self: {
      location: { origin: 'https://lehrermaps.example' },
      addEventListener: (name, handler) => handlers.set(name, handler),
      skipWaiting: () => {},
      clients: { claim: () => {} },
    },
  });
  return { handlers, stored };
}

function dispatchFetch(handlers, pathname, request = {}) {
  let result;
  handlers.get('fetch')({
    request: { method: 'GET', mode: 'cors', url: `https://lehrermaps.example${pathname}`, headers: new Headers(), ...request },
    respondWith: (promise) => { result = promise; },
  });
  return result;
}

test('Safari byte-range probes bypass stale full-file cache responses', async () => {
  const { handlers, stored } = harness(async () => new Response('partial', { status: 206 }));
  stored.set('https://lehrermaps.example/assets/welcome.mp4', new Response('entire old video', { status: 200 }));
  const response = dispatchFetch(handlers, '/assets/welcome.mp4', { headers: new Headers({ Range: 'bytes=0-1' }) });
  assert.equal(response, undefined, 'the browser must handle the original Range request, not receive a cached 200');
});

test('video and audio bypass generic static caching even without a Range header', () => {
  const { handlers } = harness(() => assert.fail('media must stay in the browser network stack'));
  for (const destination of ['video', 'audio']) {
    assert.equal(dispatchFetch(handlers, '/stream', { destination }), undefined);
  }
  for (const path of ['/assets/welcome.mp4', '/assets/song.mp3?version=1', '/assets/clip.webm']) {
    assert.equal(dispatchFetch(handlers, path), undefined);
  }
});

test('installation discovers and caches bundles from the iterable asset set', async () => {
  const fetched = [];
  const { handlers, stored } = harness(async (url) => {
    fetched.push(String(url));
    return new Response(String(url).endsWith('index.html')
      ? '<script src="/assets/main.js"></script>'
      : String(url).endsWith('main.js') ? 'import "/assets/lazy.js";' : 'export {};');
  });
  let installed;
  handlers.get('install')({ waitUntil: (promise) => { installed = promise; } });
  await installed;
  assert.equal(stored.has('https://lehrermaps.example/assets/main.js'), true);
  assert.equal(stored.has('https://lehrermaps.example/assets/lazy.js'), true);
  assert.equal(fetched.length, 3);
});

test('installation metadata uses the fresh network manifest rather than a cached logo', async () => {
  const { handlers, stored } = harness(async (_request, options) => {
    assert.equal(options.cache, 'no-store');
    return new Response('new icon URLs');
  });
  stored.set('https://lehrermaps.example/manifest.json', new Response('old icon URLs'));
  assert.equal(await (await dispatchFetch(handlers, '/manifest.json')).text(), 'new icon URLs');
  assert.equal(await stored.get('https://lehrermaps.example/manifest.json').text(), 'new icon URLs');
});

for (const failure of ['offline', 'server error']) {
  test(`manifest preserves offline installation metadata on ${failure}`, async () => {
    const { handlers, stored } = harness(async () => {
      if (failure === 'offline') throw new Error('offline');
      return new Response('unavailable', { status: 503 });
    });
    stored.set('https://lehrermaps.example/manifest.json', new Response('cached icon URLs'));
    assert.equal(await (await dispatchFetch(handlers, '/manifest.json')).text(), 'cached icon URLs');
  });
}
