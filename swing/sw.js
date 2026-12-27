// 오프라인 캐시 + 여러 코어 계산. 작은 화면 파일은 판이 바뀔 때, 큰 분석 파일은 내용이 바뀔 때만 다시 받는다(값은 PC가 올릴 때 채운다).
const V = 'gswing-app-5a9608d092', H = 'gswing-big-a9b9de432e', APP = ['./', "app.js", "base.js", "brain.js", "enc.js", "eyes.js", "golf.css", "golf.js", "golf2.css", "golf2.js", "speak.js", "store.js", "style.css", "ui.js", "voice.js", "chat/chat.css", "chat/chat.js", "chat/kb.json", "chat/local.js", "fonts/BarlowCondensed-Bold.woff2", "fonts/BarlowCondensed-SemiBold.woff2", "fonts/OFL.txt", "py/Pretendard-Bold.ttf", "py/golf.zip", "viz/index.json"], big = (p) => /\/swing\/(vendor|models|voice)\//.test(p);
// GitHub Pages는 머리글을 바꿀 수 없어서, SharedArrayBuffer에 필요한 두 머리글을 여기서 붙인다. 이 폴더(swing/)에만 해당하므로 캐디 지도에는 영향이 없다.
const iso = (r) => { if (!r || r.status === 0 || r.type === 'opaqueredirect') return r; const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(APP.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('gswing-') && n !== V && n !== H).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range')) return;
  e.respondWith((async () => {
    const c = await caches.open(big(u.pathname) ? H : V), hit = await c.match(e.request, { ignoreSearch: true }); if (hit) return iso(hit);
    const r = await fetch(e.request); if (r.ok && r.status === 200) e.waitUntil(c.put(e.request, r.clone()).catch(() => {})); return iso(r);
  })());
});
