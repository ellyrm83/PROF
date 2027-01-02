// Service worker: l'app si apre anche con rete debole (i dati si sincronizzano appena torna la connessione)
const CACHE = "prof-v116";
const FILES = ["./", "index.html", "config.js?v=7", "adapter.js?v=7", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-180.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// "Condividi → PROF" (es. da CamScanner): il file arriva qui, viene messo da parte e l'app lo apre
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method === "POST" && u.pathname.endsWith("/condividi")) {
    e.respondWith((async () => {
      try { const fd = await e.request.formData(); const files = fd.getAll("file"); const c = await caches.open("prof-condivisi");
        for (const f of files) { if (!f || !f.size) continue; await c.put("./condiviso/" + Date.now() + "-" + encodeURIComponent(f.name || "documento.pdf"), new Response(f, { headers: { "Content-Type": f.type || "application/pdf", "X-Nome": encodeURIComponent(f.name || "documento.pdf") } })); } } catch (err) {}
      return Response.redirect("./#libri", 303);
    })());
    return;
  }
  if (e.request.method !== "GET") return;
  if (u.origin === location.origin) e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
  else if (u.host === "www.gstatic.com" || u.host === "cdnjs.cloudflare.com" || u.host === "fonts.gstatic.com" || u.host === "fonts.googleapis.com")
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return res; })));
});

// tocco sulla notifica "Pausa finita": riapre PROF
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((L) => {
    for (const c of L) if ("focus" in c) return c.focus();
    return self.clients.openWindow("./");
  }));
});
