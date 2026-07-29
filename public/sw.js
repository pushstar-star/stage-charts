/**
 * Stage Chords offline shell.
 *
 * The design goal is a phone on a mic stand in a room with bad wifi. That case
 * is worse than being fully offline: requests hang instead of failing, so any
 * network-first strategy has to be on a short leash.
 */
const CACHE_NAME = "stage-chords-v4";
const APP_SHELL = [
  "/",
  "/songs.json",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
];

/** How long to wait for the network before serving the cached page. */
const NAVIGATION_TIMEOUT = 2500;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      // Individually, so one missing file can't fail the whole install.
      .then((cache) => Promise.allSettled(APP_SHELL.map((url) => cache.add(url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

function cachePut(request, response) {
  if (!response || !response.ok) return;
  const copy = response.clone();
  caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
}

/** Race the network against a timer, so a stalled connection can't block the set. */
function networkWithTimeout(request, timeout) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), timeout);
    fetch(request).then(
      (response) => {
        clearTimeout(timer);
        resolve(response);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  // React Server Component payloads are per-render; caching them is noise.
  if (url.searchParams.has("_rsc")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      networkWithTimeout(request, NAVIGATION_TIMEOUT)
        .then((response) => {
          cachePut("/", response);
          return response;
        })
        .catch(() => caches.match("/").then((cached) => cached || fetch(request))),
    );
    return;
  }

  // Next.js build output is content-hashed, so a hit is always correct and
  // there is no reason to touch the network for it.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            cachePut(request, response);
            return response;
          }),
      ),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          cachePut(request, response);
          return response;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
