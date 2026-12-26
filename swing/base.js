// PC 화면 코드(golf.js·golf2.js)가 기대하는 것들을 휴대폰용으로 마련한다. 서버(/api/golf)는 폰 안의 두뇌(brain.js)가 대신한다.
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const S = { sport: 'golf', view: '' }, TITLES = {}, MODULES = [], ROADMAP = [];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function snack(m, err = false, ms = 3800) { const e = $('#snack'); e.textContent = m; e.className = 'snack' + (err ? ' err' : ''); clearTimeout(snack.t); snack.t = setTimeout(() => e.classList.add('hidden'), err ? Math.max(ms, 7000) : ms); }
function guard(fn) { return async (...a) => { try { await fn(...a); } catch (e) { if (e.message !== STOP) snack(e.message, true); } }; }
let setSport = () => {}, renderHub = () => {}, jobDone = async () => {};
let go = (v) => { if (v === 'golf') S.view = v; };

// ---------------------------------------------------------------- 작업자
const STOP = '중지했습니다.', DBP = import('./store.js');
let BR = null, EY = null, JOBF = null, seq = 0; const WAIT = new Map();
const told = (t, f) => { if (JOBF) JOBF(t, f); else { const e = $('#bootTxt'); if (e) e.textContent = t; } };
new BroadcastChannel('golf-swing').onmessage = ({ data }) => told(data.say);
function ask(m) {
  if (!BR) { BR = new Worker('./brain.js', { type: 'module' }); BR.onmessage = ({ data: d }) => { if (d.say) return told(d.say, d.f); const w = WAIT.get(d.id); if (!w) return; WAIT.delete(d.id); d.err ? w[1](new Error(d.err)) : w[0](d.out); }; BR.onerror = (e) => { brainOff(e.message || '분석 두뇌가 멈췄습니다. 앱을 닫았다 다시 열어 주세요.'); }; }
  return new Promise((ok, no) => { const id = ++seq; WAIT.set(id, [ok, no]); BR.postMessage({ ...m, id }); });
}
function brainOff(why) { BR?.terminate(); BR = null; for (const [, no] of WAIT.values()) no(new Error(why)); WAIT.clear(); }
function eyes(m, on) {
  return new Promise((ok, no) => {
    const w = new Worker('./eyes.js', { type: 'module' }), end = (f, v) => { w.terminate(); EY = null; f(v); }; EY = { stop: () => end(no, new Error(STOP)) };
    w.onmessage = ({ data: d }) => { if (d.say) on?.(d.say, d.f); else if (d.err) end(no, new Error(d.err)); else end(ok, d.out); }; w.onerror = (e) => end(no, new Error(e.message || '관절 찾기가 멈췄습니다. 휴대폰 메모리가 모자라면 관절 모델을 "빠르게"로 바꿔 주세요.')); w.postMessage(m);
  });
}

// ---------------------------------------------------------------- 폰에 있는 파일을 화면 주소로
const MEDIA = new Map(); // 이름 → {url, blob}
const put = (k, blob) => { const o = MEDIA.get(k); if (o) URL.revokeObjectURL(o.url); MEDIA.set(k, { url: URL.createObjectURL(blob), blob }); };
window.gMediaUrl = (u) => { const [p, q] = u.split('?'), a = new URLSearchParams(q); return MEDIA.get(p.split('_')[1] + ':' + a.get('s') + ':' + (a.get('f') || a.get('v') || a.get('k')))?.url || ''; };
const outPath = (sid, f) => `/data/golf/sessions/${sid}/exports/${f}`;
async function prepare(r) {
  const DB = await DBP, sid = r.session.id, use = new Set(), want = async (k, get, again) => { use.add(k); if (MEDIA.has(k) && !again) return; const b = await get(); if (b) put(k, b); }, J = [];
  for (const v of r.session.videos) J.push(want(`src:${sid}:${v.key}`, () => DB.get('src:' + v.path)));
  for (const v of r.sheets) J.push(want(`sheet:${sid}:${v}`, async () => { const b = await ask({ read: [sid, 'sheet', v] }); return b && new Blob([b], { type: 'image/jpeg' }); }, true));
  for (const n of r.viz) J.push(want(`viz:${sid}:${n}`, async () => { const q = await fetch(`viz/${r.viz_side[n]}/${n}`); return q.ok ? new Blob([await q.arrayBuffer()], { type: 'video/mp4' }) : null; }).catch(() => {}));
  for (const o of r.outs) J.push(want(`out:${sid}:${o.name}`, async () => { if (o.name.endsWith('.mp4')) return DB.get('out:' + outPath(sid, o.name)); const b = await ask({ read: [sid, 'out', o.name] }); return b && new Blob([b], { type: 'image/jpeg' }); }));
  await Promise.all(J); for (const [k, o] of MEDIA) if (!use.has(k)) { URL.revokeObjectURL(o.url); MEDIA.delete(k); }
}
/** 이제 안 쓰는 영상·장면 묶음을 지워 폰 저장 공간을 돌려준다 */
async function sweep() { const DB = await DBP, keep = new Set(await ask({ refs: 1 })); for (const k of await DB.keys()) if (!keep.has(k.slice(4))) await DB.del(k); }

// ---------------------------------------------------------------- 오래 걸리는 일
let LOCK = null, busy = false;
const handleJob = () => {};
async function startJob(kind, work) {
  if (busy) throw new Error('다른 작업이 진행 중입니다. 끝난 뒤 다시 눌러 주세요.'); busy = true; const box = $('#job'); let last = 0;
  JOBF = (t, f) => { if (t) $('#jobT').textContent = t; if (f && f >= last) { last = f; $('#jobB').style.width = Math.min(100, f * 100) + '%'; $('#jobP').textContent = Math.round(Math.min(1, f) * 100) + '%'; } };
  $('#jobB').style.width = '0'; $('#jobP').textContent = ''; JOBF('준비 중', 0); box.classList.remove('hidden'); document.body.classList.add('busy'); try { LOCK = await navigator.wakeLock?.request('screen'); } catch {}
  let j; try { j = { kind, result: await work() }; } catch (e) { console.warn(e); j = { kind, error: e.message }; }
  busy = false; JOBF = null; box.classList.add('hidden'); document.body.classList.remove('busy'); try { LOCK?.release(); } catch {} LOCK = null; localStorage.removeItem('gs_busy');
  if (j.error === STOP) return snack(STOP); await jobDone(j).catch((e) => snack(e.message, true));
}
const stopJob = () => { if (EY) EY.stop(); else brainOff(STOP); };
document.addEventListener('visibilitychange', async () => { if (busy && document.visibilityState === 'visible') try { LOCK = await navigator.wakeLock?.request('screen'); } catch {} }); // 앱을 다녀오면 화면 켜짐 유지가 풀린다

async function analyze(b) {
  const DB = await DBP, { session: s } = await ask({ api: { action: 'get', session: b.session } }), n = s.videos.length, part = 0.8 / n;
  for (const [i, v] of s.videos.entries()) {
    const f = await DB.get('inf:' + v.path), sig = JSON.stringify([f?.a, f?.b, b.every, b.model]), old = await DB.get('frm:' + v.path); if (!b.force && old?.sig === sig) continue;
    const file = await DB.get('src:' + v.path); if (!file || !f) throw new Error('원본 영상이 폰 저장소에서 지워졌습니다. 영상을 빼고 다시 넣어 주세요.');
    localStorage.setItem('gs_busy', b.model); const o = await eyes({ file, a: f.a, b: f.b, every: b.every, model: b.model }, (t, p) => told((n > 1 ? `영상 ${i + 1}/${n} · ` : '') + t, (i + p) * part)); localStorage.removeItem('gs_busy'); localStorage.setItem('gs_ms_' + b.model, o.ms);
    const { jpg, idx, ...pose } = o, pack = { jpg, idx, sig }; await DB.del('frm:' + v.path); await ask({ pose, sid: s.id, key: v.key }); await ask({ pack: { path: v.path, v: pack } }); await DB.put('frm:' + v.path, pack);
  }
  const J = JOBF; JOBF = (t, f) => J(t, f == null ? undefined : 0.8 + 0.2 * f);
  return (await ask({ api: { action: 'analyze', session: s.id, model: b.model }, packs: s.videos.map((v) => v.path) })).result;
}
const own = async (b) => { const { session: s } = await ask({ api: { action: 'get', session: b.session } }); return (await ask({ api: b, packs: s.videos.map((v) => v.path) })).result; };
async function api(path, b) {
  const a = b.action; if (a === 'analyze') { startJob('golf_analyze', () => analyze(b)); return {}; }
  if (['render', 'thumb', 'viz'].includes(a)) { startJob('golf_' + a, () => own(b)); return {}; }
  const r = await ask({ api: b }); if (a === 'get') await prepare(r); if (['delete', 'del_out', 'remove_video'].includes(a)) await sweep(); return r;
}
