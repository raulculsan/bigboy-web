// The app used to live at the root with its own service worker. The root is now
// the club's website and the app lives in /app/: retire the old worker. Caches are shared by the
// whole origin, so they are left alone: /app/'s own worker keeps its current one and drops old ones.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.registration.unregister();
    for (const client of await self.clients.matchAll({type: 'window'})) client.navigate(client.url);
  })());
});
