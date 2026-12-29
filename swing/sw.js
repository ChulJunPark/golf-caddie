// 오프라인 캐시 + 여러 코어 계산. 작은 화면 파일은 판이 바뀔 때, 큰 분석 파일은 내용이 바뀔 때만 다시 받는다(값은 PC가 올릴 때 채운다).
const V = 'gswing-app-8675bb0bab', H = 'gswing-big-a9b9de432e', BIGS = {"models/det.onnx":"4cfad29cd3","models/fast.00":"ee955da20a","models/fast.01":"b7852320ed","models/fast.02":"2dd817594a","models/fast.03":"c84d458511","models/fast.04":"f0884502fc","models/index.json":"f5727c0193","models/precise.00":"1e6068954d","models/precise.01":"8b0e5d4254","models/precise.02":"458cb30ba7","models/precise.03":"37dfd0541a","models/precise.04":"2b63b9433b","models/precise.05":"612964b1f3","models/precise.06":"9f98394a8b","models/precise.07":"1d1394cdc1","models/precise.08":"a6ad28ecae","vendor/mediabunny.LICENSE":"d7e3ed5ac1","vendor/mediabunny.min.mjs":"8e7e9cfb33","vendor/ort/LICENSE":"7311f2036f","vendor/ort/ort-wasm-simd-threaded.mjs":"094649cf3d","vendor/ort/ort-wasm-simd-threaded.wasm":"b8178b4acd","vendor/ort/ort.wasm.min.mjs":"8716ad5e5d","vendor/py/golf-lock.json":"1bfdb91c9c","vendor/py/numpy-2.4.6-cp314-cp314-pyemscripten_2026_0_wasm32.whl":"ec6f8e5494","vendor/py/opencv_python-4.11.0.86-cp314-cp314-pyemscripten_2026_0_wasm32.whl":"88236ee461","vendor/py/pillow-12.2.0-cp314-cp314-pyemscripten_2026_0_wasm32.whl":"b6f675f3ae","vendor/py/pyodide.asm.mjs":"4905311ae5","vendor/py/pyodide.asm.wasm":"7d0467b628","vendor/py/pyodide.mjs":"1ffbcb2aa9","vendor/py/python_stdlib.zip":"5f5d83c6c9","voice/LICENSE":"2a2f225198","voice/MODEL_LICENSE.txt":"e6ab935ad6","voice/NOTICE.txt":"8cf6039c2f","voice/duration_predictor.int8.onnx":"7506c67819","voice/index.json":"4def38ce98","voice/text_encoder.int8.onnx.00":"c9ec45fea2","voice/text_encoder.int8.onnx.01":"995765d313","voice/tts.json":"310fe80fdb","voice/unicode_indexer.bin":"dce04a22e5","voice/vector_estimator.int8.onnx.00":"8ef0e538ac","voice/vector_estimator.int8.onnx.01":"e229a57813","voice/vector_estimator.int8.onnx.02":"29f9d4c86d","voice/vector_estimator.int8.onnx.03":"044099ace4","voice/vocoder.int8.onnx.00":"71c065dfdb","voice/vocoder.int8.onnx.01":"7aaa40ffa4","voice/voice.bin":"fc340c3e02"}, APP = ['./', "app.js", "base.js", "brain.js", "enc.js", "eyes.js", "golf.css", "golf.js", "golf2.css", "golf2.js", "jobs.js", "speak.js", "store.js", "style.css", "swingcmp_m.js", "ui.js", "upd.js", "voice.js", "chat/chat.css", "chat/chat.js", "chat/kb.json", "chat/local.js", "chat/scene.js", "fonts/BarlowCondensed-Bold.woff2", "fonts/BarlowCondensed-SemiBold.woff2", "fonts/OFL.txt", "py/Pretendard-Bold.ttf", "py/golf.zip", "viz/index.json", "ver.json"], big = (p) => /\/swing\/(vendor|models|voice)\//.test(p);
// GitHub Pages는 머리글을 바꿀 수 없어서, SharedArrayBuffer에 필요한 두 머리글을 여기서 붙인다. 이 폴더(swing/)에만 해당하므로 캐디 지도에는 영향이 없다.
const iso = (r) => { if (!r || r.status === 0 || r.type === 'opaqueredirect') return r; const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
// 새 버전은 뒤에서 다 받아 두고 기다린다. 화면(upd.js)이 하던 일이 없을 때 'go'를 보내면 그때 바꾼다. 앱을 완전히 닫았다 열어도 바뀐다.
// 파일 이름 뒤의 ?v= 는 깃허브의 중간 저장소가 예전 파일을 주지 않게 하려는 것이다.
const get = async (u) => { const r = await fetch(u + (u.includes('?') ? '&' : '?') + 'v=' + V, { cache: 'reload' }); if (!r.ok) throw new Error(u + ' ' + r.status); return r; };
const sha = async (r) => [...new Uint8Array(await crypto.subtle.digest('SHA-1', await r.arrayBuffer()))].slice(0, 5).map((b) => b.toString(16).padStart(2, '0')).join('');
const olds = async (p) => (await caches.keys()).filter((n) => n.startsWith(p) && n !== V && n !== H);
/** 전에 받아 둔 큰 파일은 내용이 그대로면 옮겨 쓰고, 바뀐 것만 새로 받는다. 못 하면 쓸 때 받는다. */
async function carry() {
  const root = new URL('./', location.href).href; let to = null;
  for (const n of await olds('gswing-big-')) { const c = await caches.open(n); to ||= await caches.open(H);
    for (const q of await c.keys()) try { const p = decodeURI(q.url.split('?')[0].slice(root.length)); if (!BIGS[p] || await to.match(q.url, { ignoreSearch: true })) continue; const r = await c.match(q); await to.put(p, r && await sha(r.clone()) === BIGS[p] ? r : await get(p)); } catch (e) { console.warn(e); } }
}
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const was = await olds('gswing-app-'), c = await caches.open(V); await Promise.all(APP.map(async (u) => c.put(u, await get(u)))); await carry();
  let waits = false; for (const n of was) if (await (await caches.open(n)).match('upd.js')) waits = true; // 처음 받을 때와, 기다리는 법을 모르는 예전 화면에서는 바로 바꾼다
  if (!waits) await self.skipWaiting();
})()));
self.addEventListener('message', (e) => { if (e.data !== 'go') return; e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((L) => L.filter((c) => c.url.startsWith(registration.scope)).length > 1 ? e.source.postMessage('upd-others') : self.skipWaiting())); }); // 다른 창에서도 쓰는 중이면 바꾸지 않는다
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('gswing-') && n !== V && n !== H).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range')) return;
  e.respondWith((async () => {
    const c = await caches.open(big(u.pathname) ? H : V), hit = await c.match(e.request, { ignoreSearch: true }); if (hit) return iso(hit);
    const r = await fetch(e.request); if (r.ok && r.status === 200) e.waitUntil(c.put(e.request, r.clone()).catch(() => {})); return iso(r);
  })());
});
