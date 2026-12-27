// 오프라인 캐시(골프장에서 전파가 약해도 열리게)
const V = 'sascaddie-202612272202';
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(['./', 'index.html', 'chat/chat.js', 'chat/chat.css', 'chat/local.js', 'chat/kb.json', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'fonts/BarlowCondensed-Bold.woff2', 'fonts/BarlowCondensed-SemiBold.woff2'])).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('sascaddie-') && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/swing/')) return;   // 스윙 레슨은 자기 캐시를 따로 쓴다
  const old = () => caches.match(e.request).then((r) => r || (e.request.mode === 'navigate' ? caches.match('./') : undefined));       // 홈(./)과 캐디(./?caddie)는 같은 파일
  const net = fetch(e.request).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(V).then((c) => c.put(e.request.mode === 'navigate' ? './' : e.request, cp)); } return r; });
  if (e.request.mode !== 'navigate') { e.respondWith(net.catch(old)); return; }
  net.catch(() => {});        // 전파가 약한 골프장: 화면은 3초 안에 안 오면 받아 둔 것으로 연다
  e.respondWith(Promise.race([net, new Promise((ok, no) => setTimeout(no, 3000))]).catch(() => old().then((r) => r || net)));
});
