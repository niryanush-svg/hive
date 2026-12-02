// HIVE service worker: only what Android needs to install the page as an app.
// Network first for the page itself, so every deploy is picked up at once (the
// site is served no-cache); the last good copy is kept only for opening offline.
// Cross-origin requests (the AI provider APIs) are never touched or cached.
const CACHE = "hive-shell-v1";
const SHELL = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (e) => {
    e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
    e.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (e) => {
    const req = e.request;
    if (req.method !== "GET") return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith("/api/")) return;

    if (req.mode === "navigate") {
        e.respondWith(
            fetch(req)
                .then((res) => {
                    if (res.ok && url.pathname === "/") {
                        const copy = res.clone();
                        caches.open(CACHE).then((c) => c.put("/", copy));
                    }
                    return res;
                })
                .catch(() => caches.match("/"))
        );
        return;
    }

    if (SHELL.includes(url.pathname)) {
        e.respondWith(fetch(req).catch(() => caches.match(url.pathname)));
    }
});
