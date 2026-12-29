// 오프라인 캐시(골프장에서 전파가 약해도 열리게)
const V = 'sascaddie-aee144e5f1';
const APP = ['./', 'index.html', 'chat/chat.js', 'chat/chat.css', 'chat/local.js', 'chat/scene.js', 'chat/kb.json', 'ver.json', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'fonts/BarlowCondensed-Bold.woff2', 'fonts/BarlowCondensed-SemiBold.woff2'];
const get = async (u) => { const r = await fetch(u + '?v=' + V, { cache: 'reload' }); if (!r.ok) throw new Error(u + ' ' + r.status); return r; };   // ?v= : 깃허브 중간 저장소의 예전 파일을 피한다
// 새 버전은 받아 두고 기다리다가, 화면(upd.js)이 홈에서 'go'를 보내거나 앱을 닫았다 열면 바뀐다. 라운드 중에는 바꾸지 않는다.
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const was = (await caches.keys()).filter((k) => k.startsWith('sascaddie-') && k !== V), c = await caches.open(V); await Promise.all(APP.map(async (u) => c.put(u, await get(u))));
  let waits = false; for (const n of was) if (await (await caches.open(n)).match('ver.json')) waits = true;
  if (!waits) await self.skipWaiting();
})()));
self.addEventListener('message', (e) => { if (e.data !== 'go') return; const root = registration.scope; e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((L) => L.filter((c) => c.url.startsWith(root) && !c.url.startsWith(root + 'swing/')).length > 1 ? e.source.postMessage('upd-others') : self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('sascaddie-') && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/swing/') || (u.search && u.pathname.endsWith('/ver.json'))) return;   // 스윙 레슨은 자기 캐시를 따로 쓴다
  const old = () => caches.match(e.request).then((r) => r || (e.request.mode === 'navigate' ? caches.match('./') : undefined));       // 홈(./)과 캐디(./?caddie)는 같은 파일
  const nav = e.request.mode === 'navigate';      // 화면은 늘 새것인지 물어보고(브라우저의 10분 저장을 건너뜀), 받아 둔 화면은 덮지 않는다(판마다 한 벌로 맞춰 둔 것이라)
  const net = (nav ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request)).then((r) => { if (r.ok && !nav) { const cp = r.clone(); caches.open(V).then((c) => c.put(e.request, cp)); } return r; });
  if (e.request.mode !== 'navigate') { e.respondWith(net.catch(old)); return; }
  net.catch(() => {});        // 전파가 약한 골프장: 화면은 3초 안에 안 오면 받아 둔 것으로 연다
  e.respondWith(Promise.race([net, new Promise((ok, no) => setTimeout(no, 3000))]).catch(() => old().then((r) => r || net)));
});
