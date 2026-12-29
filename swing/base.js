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
let tick = 0; const told = (t, f) => { tick++; if (JOBF) JOBF(t, f); else { const e = $('#bootTxt'); if (e) e.textContent = t; } };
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
async function sweep() { const DB = await DBP, keep = new Set(await ask({ refs: 1 })); const film = !!localStorage.getItem('gs_film'); for (const k of await DB.keys()) if (k.startsWith('prt:') ? !film : !k.startsWith('say:') && !keep.has(k.slice(4))) await DB.del(k); } // 만들던 영상의 조각(prt)은 그 일이 끝날 때까지 두고, 음성(say)은 다음 영상에서도 쓰려고 남긴다(오래된 것은 enc.js가 지운다)

// ---------------------------------------------------------------- 오래 걸리는 일
let LOCK = null, busy = false; const JOBN = { golf_render: '앱을 닫아도 다시 열면 이어집니다.', golf_send: '다 보낼 때까지만 앱을 열어 두세요.', golf_film: '받는 동안만 앱을 열어 두세요.' };
const handleJob = () => {};
async function startJob(kind, work) {
  if (busy) throw new Error('다른 작업이 진행 중입니다. 끝난 뒤 다시 눌러 주세요.'); busy = true; if (/render|film/.test(kind)) (window.__busy ||= new Set()).add('film'); $('#jobN').textContent = JOBN[kind] || '화면을 끄거나 다른 앱으로 가면 멈춥니다.'; const box = $('#job'); let last = 0;
  JOBF = (t, f) => { if (t) $('#jobT').textContent = t; if (f && f >= last) { last = f; $('#jobB').style.width = Math.min(100, f * 100) + '%'; $('#jobP').textContent = Math.round(Math.min(1, f) * 100) + '%'; } };
  $('#jobB').style.width = '0'; $('#jobP').textContent = ''; JOBF('준비 중', 0); box.classList.remove('hidden'); document.body.classList.add('busy'); try { LOCK = await navigator.wakeLock?.request('screen'); } catch {}
  let j; try { j = { kind, result: await work() }; } catch (e) { console.warn(e); j = { kind, error: e.message }; }
  busy = false; JOBF = null; box.classList.add('hidden'); document.body.classList.remove('busy'); try { LOCK?.release(); } catch {} LOCK = null; localStorage.removeItem('gs_busy'); (window.__busy ||= new Set()).delete('film');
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
const own = async (b, film, lite) => { const { session: s } = await ask({ api: { action: 'get', session: b.session } }); return (await ask({ api: b, film, lite, packs: s.videos.map((v) => v.path) })).result; };
async function api(path, b) {
  const a = b.action; if (a === 'analyze') { startJob('golf_analyze', () => analyze(b)); return {}; }
  if (a === 'render') { filmStart(b); return {}; }
  if (['thumb', 'viz'].includes(a)) { startJob('golf_' + a, () => own(b)); return {}; }
  const r = await ask({ api: b }); if (a === 'get') await prepare(r); if (['delete', 'del_out', 'remove_video'].includes(a)) await sweep(); return r;
}

// ---------------------------------------------------------------- 영상 만들기: 앱을 닫아도 이어지게(만든 조각은 enc.js가 폰 저장소에 둔다)
// gs_film = { b: 요청, sig: 조각 이름, title, at, tries, halt, f, pc: {id, fids, at, sent, name} }
const FILM = () => { try { return JSON.parse(localStorage.getItem('gs_film')) || null; } catch { return null; } }, filmSet = (f) => f ? localStorage.setItem('gs_film', JSON.stringify(f)) : localStorage.removeItem('gs_film');
const drive = () => { try { const d = JSON.parse(localStorage.getItem('sascaddie_drive')); return d?.u && d.k ? d : null; } catch { return null; } }, seen = () => document.hidden ? new Promise((ok) => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); ok(); } }; document.addEventListener('visibilitychange', f); }) : Promise.resolve();
async function filmDrop() { const f = FILM(), d = drive(); filmSet(null); if (f?.pc && d) import('./jobs.js').then((M) => M.drop(d, f.pc.id)); const DB = await DBP; for (const k of await DB.keys()) if (k.startsWith('prt:')) await DB.del(k); }
const filmKey = (b) => { const { _settings: s, ...r } = b; return JSON.stringify([r, s, G.data?.report?.created]); };
async function filmNew(b) { // 멈췄던 그 영상이면 조각을 그대로 쓴다
  const o = FILM(), key = filmKey(b); if (o?.key === key) return o; await filmDrop(); return { b, key, sig: Date.now().toString(36), title: G.data?.session?.title || '', at: Date.now(), tries: 0, f: 0 };
}
async function filmStart(b) { const f = await filmNew(b); Object.assign(f, { tries: 0, halt: 0, pc: null }); filmSet(f); filmRun(f); }
/** 도중에 압축기가 끊기거나(앱을 다녀온 뒤 생긴다) 답이 없으면 화면이 보일 때 그 자리부터 다시 한다 */
const filmRun = (f) => startJob('golf_render', async () => {
  const st = () => { const n = FILM(); return n?.sig === f.sig ? n : f; }; const died = !!st().run; filmSet({ ...st(), tries: (st().tries || 0) + 1, run: 1 }); // 지난번에 도중에 꺼졌으면(메모리 부족일 수 있다) 음성 일꾼을 하나만 쓴다
  const J = JOBF; let top = 0; JOBF = (t, v) => { J(t, v); if (v > top + 0.03) { top = v; const n = st(); if (v > (n.f || 0)) filmSet({ ...n, f: v, tries: 0 }); } };
  for (let k = 0; ; k++) {
    let hid = false, idle = 0, was = tick, hung = false; const tm = setInterval(() => { if (document.hidden) { hid = true; idle = 0; } else if (was !== tick) { was = tick; idle = 0; } else if (hid && ++idle >= 120) { hung = true; brainOff('영상 처리가 멈췄습니다.'); } }, 1000);
    try { const r = await own(f.b, f.sig, died || k > 0); clearInterval(tm); filmSet(null); return r; } catch (e) { clearInterval(tm); if (e.message === STOP) { filmSet({ ...st(), halt: 1, run: 0 }); throw e; } if (k >= 3) { filmSet({ ...st(), halt: 1, run: 0 }); throw new Error(e.message + ' 만든 데까지는 남아 있습니다. 만들기 화면에서 이어서 만들 수 있습니다.'); } console.warn('다시 시도', e); await seen(); if (k || hung) brainOff('다시 시작'); await new Promise((r) => setTimeout(r, 800)); }
  }
}).then(filmCard);

/* PC에 맡기기: 스윙 기록과 장면 묶음을 내 드라이브로 보내면 켜져 있는 PC 프로그램이 만들어 돌려준다. 다 보낸 뒤에는 앱을 닫아도 된다 */
let PCT = 0, PCS = '', PCF = 0;
async function filmPC(b) {
  const d = drive(); if (!d) throw new Error('구글 드라이브 연결이 없습니다. 골프 캐디 화면의 설정에서 드라이브를 먼저 연결해 주세요.'); const f = b ? await filmNew(b) : FILM(); if (!f) return; f.halt = 0; filmSet(f);
  startJob('golf_send', async () => {
    const M = await import('./jobs.js'), DB = await DBP; let dead = false; const J = EY; EY = { stop: () => { dead = true; } }; try {
      if (!f.pc || Date.now() - f.pc.at > M.KEEP) { f.pc = { id: M.newId(), fids: [], at: Date.now() }; await DB.del('prt:pkg'); filmSet(f); } await M.pcReady(d, (t) => told(t), () => dead); let pkg = await DB.get('prt:pkg');
      if (!pkg) { told('보낼 자료를 묶는 중'); const x = await ask({ export: f.b.session }), F = [{ name: 'zip', blob: new Blob([x.zip]) }]; for (const [i, p] of x.videos.entries()) { const v = await DB.get('frm:' + p); if (!v?.jpg) throw new Error('분석한 장면이 폰에서 지워졌습니다. 영상을 다시 분석해 주세요.'); F.push({ name: 'jpg' + i, blob: v.jpg }); F.push({ name: 'idx' + i, blob: new Blob([JSON.stringify([...v.idx])]) }); } pkg = M.pack({ kind: 'golf', v: 1, b: f.b, videos: x.videos }, F); await DB.put('prt:pkg', pkg); }
      await M.send(d, pkg, f.pc, async () => filmSet(f), (q) => told(`PC로 보내는 중(${Math.round(pkg.size / 1e6)}MB)`, q), () => dead); f.pc.sent = Date.now(); filmSet(f); await DB.del('prt:pkg'); return { session: f.b.session };
    } catch (e) { if (dead) { f.halt = 1; filmSet(f); throw new Error(STOP); } throw e; } finally { EY = J; }
  }).then(filmCard);
}
async function filmWatch(n = 0) {
  clearTimeout(PCT); const f = FILM(), d = drive(); if (!f?.pc?.sent || !d) return; await seen(); const again = () => { filmCard(); PCT = setTimeout(() => filmWatch(n + 1), n < 60 ? 5000 : 15000); }; if (busy) return again();
  try {
    const M = await import('./jobs.js'), { job: j, off } = await M.look(d, f.pc.id); if (FILM()?.pc?.id !== f.pc.id) return; const lost = (t) => { filmSet({ ...f, pc: null, halt: 1, err: t }); M.drop(d, f.pc.id); filmCard(); snack(t, true); };
    if (!j) return lost('맡긴 영상이 없어졌습니다(하루가 지났거나 다른 곳에서 지움).'); if (j.st === 'fail') return lost(j.text || 'PC가 영상을 만들지 못했습니다.');
    if (j.st === 'done') return void startJob('golf_film', async () => { const r = await M.take(d, f.pc.id, j, (q) => told('완성된 영상을 받는 중', q)), h = r.head, p = await ask({ film_in: [f.b.session, h.name, r.files.film.size, h.meta || '', h.srt || ''] }); await (await DBP).put('out:' + p, new Blob([r.files.film], { type: 'video/mp4' })); await filmDrop(); if (G.sid !== f.b.session) G.sid = f.b.session; G.step = 'make'; return { session: f.b.session, file: h.name }; }).then(() => { gShow(); if (FILM()) again(); });
    PCS = j.st === 'wait' ? off ? 'PC 프로그램이 꺼져 있습니다. PC에서 run_studio.bat을 켜면 시작합니다.' : 'PC가 곧 시작합니다.' : j.text || 'PC가 만드는 중입니다.'; PCF = j.st === 'wait' ? 0 : j.frac || 0.01; again();
  } catch (e) { PCS = e.message; again(); }
}
const filmDue = (f) => f && !busy && (f.pc?.sent ? 'pc' : 'stop');
function filmCard() {
  const el = $('#filmC'); if (!el) return; const f = FILM(), k = filmDue(f); if (!k) { el.innerHTML = ''; return; } const n = f.b.kind === 'short' ? '숏폼' : '롱폼';
  el.innerHTML = k === 'pc' ? `<div class="card film"><h3>PC가 ${n}을 만들고 있습니다</h3><p role="status">${esc(PCS || '확인하는 중입니다.')}${PCF ? ` ${Math.round(PCF * 100)}%` : ''}</p><div class="jb"><i style="width:${PCF * 100}%"></i></div><p class="note">이제 앱을 완전히 닫아도 됩니다. 나중에 앱을 열면 완성된 영상을 받아 옵니다.</p><button class="ghost sm" data-film="del">그만두기</button></div>`
    : `<div class="card film"><h3>만들던 ${n}이 있습니다</h3><p>${f.err ? esc(f.err) + ' ' : ''}${f.title ? esc(f.title) + '. ' : ''}${f.f ? `${Math.round(f.f * 100)}%까지 만들어 두었습니다. 만들어 둔 부분은 다시 만들지 않습니다.` : ''}</p><div class="row"><button class="primary" data-film="go">이어서 만들기</button>${drive() ? '<button data-film="pc">PC에 맡기기</button>' : ''}<button class="ghost" data-film="del">지우기</button></div></div>`;
  el.onclick = guard(async (e) => { const a = e.target.dataset?.film; if (!a) return; if (a === 'del') { if (!confirm('만들던 영상을 지울까요?')) return; clearTimeout(PCT); await filmDrop(); return filmCard(); } if (a === 'pc') return filmPC(); const n = { ...FILM(), tries: 0, halt: 0, pc: null, err: '' }; filmSet(n); filmRun(n); });
}
/** 앱을 열었을 때: 만들던 영상이 있으면 이어 간다. 세 번 거푸 도중에 꺼졌으면 저절로 시작하지 않는다 */
async function filmBoot() { const f = FILM(); if (!f || !G.prof) return; if (f.pc?.sent) return filmWatch(); if (f.halt || f.tries >= 3) return; if (G.sid !== f.b.session) { G.sid = f.b.session; await gLoad(); } G.step = 'make'; gShow(); await seen(); f.pc ? filmPC() : filmRun(f); }
