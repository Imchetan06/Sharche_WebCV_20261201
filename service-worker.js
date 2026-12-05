'use strict';

const APP_ROOT = self.registration.scope;
const RESUME_URL = new URL('index.html', APP_ROOT).href;
const ASSET_ROOT = new URL('assets/', APP_ROOT).href;
const CACHE_PREFIX = `chetan-resume:${APP_ROOT}:`;
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const CORE_FILES = [
  'index.html',
  'css/style.css',
  'js/script.js',
  'js/pwa.js',
  'manifest.webmanifest',
  'assets/icons/app-icon-192.png',
  'assets/icons/app-icon-512.png',
  'assets/icons/apple-touch-icon.png'
].map((path) => new URL(path, APP_ROOT).href);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_FILES.map((url) => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'CACHE_RESUME_ASSETS' || !Array.isArray(event.data.urls)) return;

  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const urls = event.data.urls.filter((url) => typeof url === 'string' && url.startsWith(ASSET_ROOT));
    const results = await Promise.allSettled(urls.map(async (url) => {
      if (!await cache.match(url)) await cache.add(url);
    }));
    event.ports[0]?.postMessage({ ready: results.every(({ status }) => status === 'fulfilled') });
  })());
});

async function cachedResponse(request, cacheKey) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(cacheKey);
  if (!cached) return Response.error();

  const range = /^bytes=(\d*)-(\d*)$/i.exec(request.headers.get('range')?.trim() ?? '');
  if (!range || (!range[1] && !range[2])) return cached;

  // PDF viewers can request one part of a previously saved document.
  const file = await cached.blob();
  const start = range[1] ? Number(range[1]) : Math.max(file.size - Number(range[2]), 0);
  const end = range[1] && range[2] ? Math.min(Number(range[2]), file.size - 1) : file.size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${file.size}` } });

  return new Response(file.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': file.type,
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${start}-${end}/${file.size}`,
      'Content-Length': String(end - start + 1)
    }
  });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const pageUrl = new URL(url.pathname, url.origin).href;
  const isResumePage = request.mode === 'navigate' && (pageUrl === APP_ROOT || pageUrl === RESUME_URL);
  if (!isResumePage && !request.url.startsWith(ASSET_ROOT) && !CORE_FILES.includes(pageUrl)) return;

  const cacheKey = isResumePage ? RESUME_URL : request.url;
  const network = fetch(request);
  event.respondWith(network.catch(() => cachedResponse(request, cacheKey)));
  event.waitUntil(network.then(async (response) => {
    if (response.status !== 200 || response.type !== 'basic') return;
    const copy = response.clone();
    const cache = await caches.open(CACHE_NAME);
    await cache.put(cacheKey, copy);
  }).catch(() => {
    // An offline fetch or a storage failure should not interrupt the page.
  }));
});
