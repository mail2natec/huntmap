// RoCo Hunt service worker: makes the app installable and lets it open without signal.
// App page: newest copy from GitHub first, so updates show up right away. The saved copy opens
// if there's no signal, or if GitHub hasn't answered within a few seconds.
// Map engine, icons and the road-name font: saved on the phone. The engine's version is in its file name, so a new version is a new file.
const CACHE = "rocohunt-shell-v3";
const FILES = ["maplibre-gl-4.7.1.js", "maplibre-gl-4.7.1.css", "manifest.json", "icon-192.png", "wma.json"];
const FONTS = "https://tiles.openfreemap.org/fonts/";
const WAIT = 5000;   // milliseconds
const here = p => new URL(p, self.registration.scope).href;
self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(async c => {
    await c.addAll(FILES);
    await c.add(new Request("./", {cache: "no-cache"}));
  }));
});
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("rocohunt-shell-") && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
async function page(e){
  const saved = await caches.match(here("./"));
  // no-cache: always ask GitHub for the latest page (otherwise phones can keep a copy up to ~10 minutes old)
  const fresh = fetch(e.request.url, {cache: "no-cache", credentials: "same-origin"}).then(async r => {
    if (r.ok){ const copy = r.clone(); await (await caches.open(CACHE)).put(here("./"), copy); }
    return r;
  });
  e.waitUntil(fresh.catch(() => {}));   // on slow signal, keep fetching so the next open has the newest page
  if (!saved) return fresh;
  return Promise.race([fresh.catch(() => saved), new Promise(res => setTimeout(() => res(saved), WAIT))]);
}
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  if (e.request.mode === "navigate"){ e.respondWith(page(e)); return; }
  const url = e.request.url.split("?")[0];
  if (/\/maplibre-gl-[\d.]+\.(js|css)$|\/icon-192\.png$|\/manifest\.json$/.test(url) && url.startsWith(self.registration.scope))
    e.respondWith(caches.match(url).then(r => r || fetch(e.request)));
  else if (url.startsWith(FONTS))
    e.respondWith(caches.match(url).then(r => r || fetch(e.request).then(async n => {
      if (n.ok){ const copy = n.clone(); await (await caches.open(CACHE)).put(url, copy); }
      return n;
    })));
  else if (url === here("wma.json"))
    e.respondWith(fetch(e.request).catch(() => caches.match(url).then(r => r || Response.error())));
});
