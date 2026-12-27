// Lets the app open without a connection. Every screen is drawn in the browser
// from the address, so one saved page can open any of them. Data is not kept
// here: src/lib/offline.ts keeps copies per person and clears them on sign-out.
const name = "stockflow-1";
const page = "/__page";
// Next.js fetches this right after the page. It is the same for every address.
const data = "/__data";
const dataHeaders = {
  rsc: "1",
  "next-router-prefetch": "1",
  "next-router-segment-prefetch": "/_full",
};
const most = 400;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((all) =>
        Promise.all(all.filter((k) => k !== name).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

const fixed = (url) =>
  url.origin === self.location.origin &&
  (url.pathname.startsWith("/_next/static/") ||
    /\.(svg|woff2|webmanifest)$/.test(url.pathname));

async function asset(request) {
  const cache = await caches.open(name);
  const saved = await cache.match(request);
  if (saved) return saved;
  const reply = await fetch(request);
  if (reply.ok) {
    await cache.put(request, reply.clone());
    const keys = await cache.keys();
    // Files from old releases go first.
    if (keys.length > most) await cache.delete(keys[0]);
  }
  return reply;
}
async function open(request) {
  const cache = await caches.open(name);
  try {
    const reply = await fetch(request);
    const { pathname } = new URL(request.url);
    if (reply.ok && !reply.redirected && pathname !== "/")
      await cache.put(page, reply.clone());
    return reply;
  } catch (error) {
    const saved = await cache.match(page);
    if (saved) return saved;
    throw error;
  }
}
const isData = (request, url) =>
  url.origin === self.location.origin &&
  request.headers.get("next-router-segment-prefetch") === "/_full";
async function pageData(request) {
  const cache = await caches.open(name);
  try {
    const reply = await fetch(request);
    if (reply.ok && new URL(request.url).pathname !== "/")
      await cache.put(data, reply.clone());
    return reply;
  } catch (error) {
    const saved = await cache.match(data);
    if (!saved) throw error;
    // A new response takes the address of the request, which Next.js reads.
    return new Response(await saved.blob(), { headers: saved.headers });
  }
}
/** Saves the page and its data from one release, for a first offline start. */
async function savePage() {
  const cache = await caches.open(name);
  if ((await cache.match(page)) && (await cache.match(data))) return;
  const reply = await fetch("/dashboard");
  if (!reply.ok) return;
  const query = (await reply.clone().text()).match(/\?(_rsc=[\w-]+)/)?.[1];
  const content = await fetch(`/dashboard${query ? `?${query}` : ""}`, {
    headers: dataHeaders,
  });
  if (!content.ok) return;
  await cache.put(page, reply);
  await cache.put(data, content);
}
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (request.mode === "navigate") event.respondWith(open(request));
  else if (isData(request, new URL(request.url)))
    event.respondWith(pageData(request));
  else if (fixed(new URL(request.url))) event.respondWith(asset(request));
});
// The first visit loads its files before this worker is in charge.
self.addEventListener("message", (event) => {
  if (!Array.isArray(event.data?.files)) return;
  event.waitUntil(
    Promise.all(
      event.data.files
        .filter((file) => fixed(new URL(file)))
        .map((file) => asset(new Request(file)).catch(() => {})),
    ).then(savePage),
  );
});
