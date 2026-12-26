// 폰 안 저장소(IndexedDB): 원본 영상, 분석 장면 묶음, 만든 영상. 화면·작업자가 함께 쓴다.
let D = null;
const open = () => D ||= new Promise((ok, no) => { const r = indexedDB.open('golf-swing', 1); r.onupgradeneeded = () => r.result.createObjectStore('b'); r.onsuccess = () => { r.result.onclose = r.result.onversionchange = () => { D = null; }; ok(r.result); }; r.onerror = () => { D = null; no(r.error); }; });
const tx = async (mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('b', mode), q = f(t.objectStore('b')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error || new Error('저장하지 못했습니다.')); }); };
// 사파리(개인정보 보호 창 등)는 파일 덩어리(Blob)를 그대로 저장하지 못할 때가 있어, 그때는 바이트로 풀어 저장하고 꺼낼 때 되돌린다
const flat = async (v) => v instanceof Blob ? { raw: await v.arrayBuffer(), type: v.type } : v?.jpg instanceof Blob ? { ...v, jpg: await flat(v.jpg) } : v, back = (v) => v?.raw ? new Blob([v.raw], { type: v.type }) : v?.jpg?.raw ? { ...v, jpg: back(v.jpg) } : v;
export const get = async (k) => back(await tx('readonly', (s) => s.get(k)));
export const put = async (k, v) => { try { return await tx('readwrite', (s) => s.put(v, k)); } catch (e) { if (/quota/i.test(e.name + e.message) || !(v instanceof Blob || v?.jpg instanceof Blob)) throw e; const f = await flat(v); return tx('readwrite', (s) => s.put(f, k)); } };
export const del = (k) => tx('readwrite', (s) => s.delete(k));
export const keys = () => tx('readonly', (s) => s.getAllKeys());
