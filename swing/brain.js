// 두뇌(작업자): PC의 golfcoach 파이썬 코드를 브라우저 안에서 그대로 돌린다(Pyodide + numpy + OpenCV + Pillow).
import { loadPyodide } from './vendor/py/pyodide.mjs';
import * as DB from './store.js';
const at = (p) => new URL(p, import.meta.url).href, say = (stage, f = 0) => postMessage({ say: stage, f });
let py = null, G = null, up = null; const PACK = new Map(), RD = new FileReaderSync();
const sync = (load) => new Promise((ok, no) => py.FS.syncfs(load, (e) => e ? no(e) : ok()));

/* 영상 저장·음성 도우미(enc.js)와는 공유 메모리로 주고받는다: 파이썬은 한 번 시작하면 끝날 때까지 기다릴 수 없기 때문 */
let SIG = '', LITE = false; let E = null; const SLOT = 3, CTL = 16; // ctl: 0~2 자리 상태(1=쓰는 중), 4 답 도착, 5 답 길이, 6 답 성공 여부, 7 답 부가값
async function helper() {
  if (E) return; if (!self.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') throw new Error('영상을 만들려면 앱을 완전히 닫았다가 다시 열어 주세요(여러 코어 계산이 아직 켜지지 않았습니다).');
  const w = new Worker(at('./enc.js'), { type: 'module' }), size = 1920 * 1080 * 4, M = new SharedArrayBuffer(size * SLOT + 64), ctl = new Int32Array(M, 0, CTL), mem = new Uint8Array(M, 64, size * SLOT);
  await new Promise((ok, no) => { w.onmessage = (e) => { if (e.data.ready) ok(); }; w.onerror = (e) => no(new Error(e.message || '영상 저장 도우미를 시작하지 못했습니다.')); w.postMessage({ boot: { ctl, mem, size } }); });
  E = { w, ctl, mem, size, i: 0, bad() { const e = Atomics.load(ctl, 8); if (e) throw new Error('영상 저장 실패: ' + txt(size * SLOT - 4096, Atomics.load(ctl, 9))); } };
}
const txt = (a, n) => new TextDecoder().decode(E.mem.slice(a, a + n));
function ask(m) { const { w, ctl } = E; Atomics.store(ctl, 4, 0); w.postMessage(m); if (Atomics.wait(ctl, 4, 0, 600000) === 'timed-out') throw new Error('휴대폰의 영상·음성 처리가 응답하지 않습니다. 앱을 닫았다 다시 열어 주세요.'); const n = Atomics.load(ctl, 5); if (!Atomics.load(ctl, 6)) throw new Error(txt(0, n)); return E.mem.slice(0, n); }
const idle = () => { for (let i = 0; i < SLOT; i++) while (Atomics.load(E.ctl, i)) Atomics.wait(E.ctl, i, 1, 1000); };
const HOST = {
  count: (p) => (PACK.get(p)?.idx.length || 1) - 1,
  frame: (p, i) => { const q = PACK.get(p); return new Uint8Array(RD.readAsArrayBuffer(q.jpg.slice(q.idx[i], q.idx[i + 1]))); },
  progress: (s, f) => say(s, f),
  open: (W, H, fps) => { idle(); return new TextDecoder().decode(ask({ open: { W, H, fps, sig: SIG } })); }, // 답: 이미 저장된 장면 수
  put: (buf, n) => { const { ctl, mem, size, w } = E, i = E.i; while (Atomics.load(ctl, i)) Atomics.wait(ctl, i, 1, 1000); E.bad(); const b = buf.getBuffer('u8'); mem.set(b.data, i * size); b.release(); Atomics.store(ctl, i, 1); w.postMessage({ slot: i, n }); E.i = (i + 1) % SLOT; },
  close: (path, buf, sr) => { idle(); let pcm = null; if (buf) { const b = buf.getBuffer('f32'); pcm = b.data.slice(); b.release(); } const r = ask({ close: { path, pcm, sr } }); return +new TextDecoder().decode(r); },
  ahead: (l, v) => E.w.postMessage({ ahead: JSON.parse(l), v, lite: LITE }), // 쓰는 차례대로 미리 만들어 두게 한다
  speak: (t, v) => { idle(); const r = ask({ speak: { t, v } }); return [r, Atomics.load(E.ctl, 7)]; },
};
const GLUE = `
import numpy as np, phone_golf
class H:
    def __init__(s, js): s.j = js; s.count = js.count; s.progress = js.progress; s.enc_open = js.open; s.speak_ahead = js.ahead
    def frame(s, p, i): return s.j.frame(p, i).to_py()
    def enc_frame(s, a, n):
        p = _px(a.reshape(-1))
        try: s.j.put(p, n)
        finally: p.destroy()
    def enc_close(s, p, a, sr):
        x = None if a is None else _px(a)
        try: return s.j.close(p, x, sr)
        finally:
            if x is not None: x.destroy()
    def speak(s, t, v):
        r = s.j.speak(t, v); o = np.frombuffer(r[0].to_py(), np.float32).copy(), int(r[1]); return o
from pyodide.ffi import create_proxy as _px0
def _px(a): return _px0(a)   # 다 쓰면 꼭 destroy(안 하면 장면마다 8MB씩 쌓인다)
`;
async function start() {
  say('분석 두뇌를 켜는 중(처음 한 번 약 30MB 받기)');
  py = await loadPyodide({ indexURL: at('./vendor/py/'), packageBaseUrl: at('./vendor/py/'), lockFileURL: at('./vendor/py/golf-lock.json'), checkIntegrity: false, stdout: (m) => console.log(m), stderr: (m) => console.warn(m) });
  await py.loadPackage(['numpy', 'opencv-python', 'pillow'], { messageCallback: () => {} });
  const z = await fetch(at('./py/golf.zip')), f = await fetch(at('./py/Pretendard-Bold.ttf')), c = await fetch(at('./viz/index.json')).then((r) => r.ok ? r.text() : '{}').catch(() => '{}'); if (!z.ok || !f.ok) throw new Error('분석 모듈을 받지 못했습니다. 인터넷 연결을 확인해 주세요.');
  py.unpackArchive(await z.arrayBuffer(), 'zip', { extractDir: '/lib/golf' }); py.FS.writeFile('/lib/golf/font.ttf', new Uint8Array(await f.arrayBuffer()));
  py.FS.mkdirTree('/data'); py.FS.mount(py.FS.filesystems.IDBFS, {}, '/data'); await sync(true);
  py.runPython('import sys\nsys.path.insert(0, "/lib/golf")'); py.runPython(GLUE); G = py.globals.get('phone_golf'); const h = py.globals.get('H')(HOST); G.boot(h, c); await sync(false);
}
const READ = new Set(['options', 'profiles', 'sessions', 'get', 'history', 'thumb_text', 'rounds', 'people', 'list', 'pair']);
async function run(q) {
  if (q.api) {
    if (q.packs) for (const p of q.packs) if (!PACK.has(p)) { const v = await DB.get('frm:' + p); if (v) PACK.set(p, v); }
    if (['render'].includes(q.api.action)) { SIG = q.film ? q.film + '-2' : ''; LITE = !!q.lite; await helper(); }
    const r = G.call(JSON.stringify(q.api)); if (!READ.has(q.api.action)) await sync(false); return JSON.parse(r);
  }
  if (q.video) { const p = G.put_video(q.video.name, JSON.stringify(q.video.info || {})); await sync(false); return p; }
  if (q.pose) { const o = q.pose, m = { n: o.n, W: o.W, H: o.H, fps: o.fps, src_fps: o.src_fps, hand: o.hand, model: o.model }; G.put_pose(q.sid, q.key, JSON.stringify(m), o.t, o.kp, new Float32Array(o.box), new Uint8Array(o.ok)); await sync(false); return 1; }
  if (q.pack) { PACK.set(q.pack.path, q.pack.v); return 1; }
  if (q.read) { const r = G.read(...q.read); if (!r) return null; const u = r.toJs(); r.destroy?.(); return u.slice(); }
  if (q.export) { const r = G.export(q.export), [z, v] = r.toJs(); r.destroy(); return { zip: z.slice(), videos: JSON.parse(v) }; }
  if (q.film_in) { const p = G.take_film(...q.film_in); await sync(false); return p; }
  if (q.refs) return JSON.parse(G.refs());
}
let chain = Promise.resolve();
onmessage = ({ data: q }) => { chain = chain.then(async () => { try { await (up ||= start().catch((e) => { up = null; throw e; })); postMessage({ id: q.id, out: await run(q) }); } catch (e) { console.warn(e); postMessage({ id: q.id, err: String(e.message || e).trim().split('\n').filter(Boolean).slice(-1)[0].replace(/^[A-Za-z_.]*(Error|Exception): /, '') }); } }); };
