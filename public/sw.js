// აპად დაყენებისთვის. API ყოველთვის ქსელიდან (ლაივი ძველი არ უნდა იყოს),
// გვერდი ქსელიდან, ინტერნეტის გარეშე ბოლო შენახულიდან; ფაილები (js, css, სურათები) ქეშიდან.
// v3: ძველ ქეშში სკრიპტის ადგილას ზოგჯერ HTML იყო შენახული და საიტი აღარ იხსნებოდა; ახალი სახელი მას შლის.
const CACHE = "wcf-v3";
const isHtml = (res) => (res.headers.get("content-type") || "").includes("text/html");

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && isHtml(res)) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put("/", copy));
          }
          return res;
        })
        .catch(() => caches.match("/").then((hit) => hit || Response.error())),
    );
    return;
  }

  if (/\.(js|css|png|jpg|svg|webp|woff2?)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok && !isHtml(res)) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});
