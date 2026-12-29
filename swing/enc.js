// 영상 저장·음성 도우미(작업자): 두뇌(파이썬)가 그린 화면을 H.264로 저장하고, 해설 음성을 만들어 돌려준다.
import * as MB from './vendor/mediabunny.min.mjs';
import * as DB from './store.js';
import { chunks, pauseAfter } from './speak.js';
let ctl, mem, size, V = null, T = null; const say = (s) => new BroadcastChannel('golf-swing').postMessage({ say: s });
const reply = (b, ok = 1, x = 0) => { mem.set(b); Atomics.store(ctl, 5, b.length); Atomics.store(ctl, 6, ok); Atomics.store(ctl, 7, x); Atomics.store(ctl, 4, 1); Atomics.notify(ctl, 4); }, enc = (s) => new TextEncoder().encode(String(s)).slice(0, 4000);
const fail = (e) => { const b = enc(e.message || e); mem.set(b, size * 3 - 4096); Atomics.store(ctl, 9, b.length); Atomics.store(ctl, 8, 1); };

// 화면은 5초쯤씩 따로 저장해 폰 저장소(prt:일감:시작 장면)에 두고 마지막에 잇는다. 앱이 닫혀도 저장한 데까지는 다시 만들지 않는다
const PART = 150, pk = (sig, n) => `prt:${sig}:${String(n).padStart(7, '0')}`;
async function open({ W, H, fps, sig }) {
  try { await V?.out?.cancel(); } catch {} V = null; Atomics.store(ctl, 8, 0);
  if (!(await MB.canEncodeVideo('avc', { width: W, height: H, bitrate: 8e6 }))) throw new Error('이 휴대폰의 브라우저가 영상 저장(H.264)을 지원하지 않습니다. iOS를 최신으로 올려 주세요.');
  sig ||= 'now'; let n = 0; for (const k of (await DB.keys()).sort()) {
    if (!k.startsWith('prt:' + sig + ':')) continue; if (sig === 'now') { await DB.del(k); continue; } const v = await DB.get(k); if (v?.n0 === n && v.jpg) n += v.n; else await DB.del(k); }
  const cv = new OffscreenCanvas(W, H); V = { W, H, fps, sig, cv, x: cv.getContext('2d', { alpha: false }), n, out: null }; return JSON.stringify({ saved: n });
}
async function begin() { const target = new MB.BufferTarget(), out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target }), vs = new MB.CanvasSource(V.cv, { codec: 'avc', bitrate: 8e6, keyFrameInterval: 2 }); out.addVideoTrack(vs, { frameRate: V.fps }); await out.start(); Object.assign(V, { target, out, vs, n0: V.n }); }
async function end() { if (!V.out) return; const { out, target, sig, n0, n } = V; V.out = null; await out.finalize(); await DB.put(pk(sig, n0), { jpg: new Blob([target.buffer], { type: 'video/mp4' }), n0, n: n - n0 }); }
async function frame(i, n) {
  const { W, H, fps, x } = V, k = W * H * 4, d = new Uint8ClampedArray(k); d.set(mem.subarray(i * size, i * size + k)); Atomics.store(ctl, i, 0); Atomics.notify(ctl, i); if (!V.out) await begin(); x.putImageData(new ImageData(d, W, H), 0, 0);
  for (let j = 0; j < n;) { const e = Math.min(n > 3 ? 6 : 1, n - j); await V.vs.add((V.n - V.n0 + j) / fps, e / fps); j += e; } V.n += n; if (V.n - V.n0 >= PART) await end(); // 멈춘 화면은 0.2초마다 한 장
}
const hd = (c) => c.description ? new Uint8Array(ArrayBuffer.isView(c.description) ? c.description.buffer.slice(c.description.byteOffset, c.description.byteOffset + c.description.byteLength) : c.description).join() : '';
async function close({ path, pcm, sr }) {
  await end(); const { sig, fps, n: total } = V, P = []; for (const k of (await DB.keys()).filter((k) => k.startsWith('prt:' + sig + ':')).sort()) { const v = await DB.get(k), tr = await new MB.Input({ source: new MB.BlobSource(v.jpg), formats: MB.ALL_FORMATS }).getPrimaryVideoTrack(), cfg = await tr.getDecoderConfig(); P.push({ k, n0: v.n0, n: v.n, cfg, h: hd(cfg), sink: new MB.EncodedPacketSink(tr) }); }
  const bad = P.filter((p) => p.h !== P.at(-1).h); if (bad.length || P.reduce((a, p) => a === p.n0 ? a + p.n : -1, 0) !== total) { for (const p of bad) await DB.del(p.k); throw new Error('영상 조각을 다시 맞추고 있습니다.'); } // 압축기 설정이 다른 조각은 이을 수 없다: 지우고 다시(화면 쪽이 저절로 다시 부른다)
  const o = { numberOfChannels: 1, sampleRate: sr, bitrate: 128e3 }, codec = !pcm ? null : (await MB.canEncodeAudio('aac', o)) ? 'aac' : (await MB.canEncodeAudio('opus', o)) ? 'opus' : null; if (pcm && !codec) say('이 브라우저는 소리 저장을 지원하지 않아 화면만 저장합니다.');
  const target = new MB.BufferTarget(), out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target }), vs = new MB.EncodedVideoPacketSource('avc'), as = codec ? new MB.AudioSampleSource({ codec, bitrate: 128e3 }) : null; out.addVideoTrack(vs, { frameRate: fps }); if (as) out.addAudioTrack(as); await out.start();
  const sound = as && (async () => { for (let i = 0; i < pcm.length; i += sr) { const s = new MB.AudioSample({ data: pcm.slice(i, i + sr), format: 'f32', numberOfChannels: 1, sampleRate: sr, timestamp: i / sr }); await as.add(s); s.close(); } as.close(); })();
  let first = true; for (const p of P) for await (const q of p.sink.packets()) { await vs.add(new MB.EncodedPacket(q.data, q.type, q.timestamp + p.n0 / fps, q.duration), first ? { decoderConfig: p.cfg } : undefined); first = false; } vs.close(); await sound; await out.finalize();
  const b = new Blob([target.buffer], { type: 'video/mp4' }); V = null; await DB.put('out:' + path, b); if (!pumps) { for (const w of VW) w?.terminate(); VW.length = 0; } tidy().catch(() => {}); return b.size;
}
/* 해설 음성: 화면을 그리는 동안 뒤에서 이어 만든다. 일꾼 둘이 문장을 나눠 맡고 각각 2코어를 쓴다(한 일꾼이 4코어를 쓰는 것보다 약 1.7배 빠르다)
   만든 문장은 폰 저장소(say:목소리:문장)에 두어, 다시 만들거나 숏폼·롱폼에 같은 문장이 나오면 그대로 쓴다 */
const VW = [], VOW = new Map(); let AQ = [], pumps = 0, lite = false, solo = false;
const worker = (i) => VW[i] ||= new Worker(new URL('./voice.js', import.meta.url), { type: 'module', name: lite ? 't4' : 't2' });
const line = (i, t, v) => { const T = worker(i); return new Promise((ok, no) => { T.onmessage = ({ data: d }) => { if (d.say) { if (!i) say(d.say); } else if (d.err) no(new Error('해설 음성을 만들지 못했습니다. ' + d.err)); else if (d.one) ok(d); }; T.onerror = (e) => { e.preventDefault?.(); no(new Error('해설 음성을 만들지 못했습니다. ' + (e.message || ''))); }; T.postMessage({ one: t, voice: v }); }); };
const vkey = (t, v) => `say:${v}:${t}`, saved = async (k) => { const o = await DB.get(k).catch(() => null); if (!o?.jpg || !o.i16) return null; const q = new Int16Array(await o.jpg.arrayBuffer()), f = new Float32Array(q.length); for (let i = 0; i < q.length; i++) f[i] = q[i] / 32767; return [f, o.sr]; };
async function voice(i, t, v) { // 한 덩어리씩 만들고 사이에 쉼을 둔다(휴대폰 탁구 앱과 같은 방법)
  const k = vkey(t, v), old = await saved(k); if (old) return old; const P = []; let sr = 44100, gap = 0; for (const c of chunks(t)) { const r = await line(i, c, v); sr = r.sr; if (P.length) P.push(new Float32Array(Math.round(gap * sr))); P.push(r.one); gap = pauseAfter(c); }
  const o = new Float32Array(P.reduce((n, a) => n + a.length, 0)); let n = 0; for (const a of P) { o.set(a, n); n += a.length; } let pk = 1; for (const x of o) if (Math.abs(x) > pk) pk = Math.abs(x); const q = new Int16Array(o.length); for (let j = 0; j < o.length; j++) { q[j] = Math.round(o[j] / pk * 32767); o[j] = q[j] / 32767; }
  await DB.put(k, { jpg: new Blob([q]), i16: 1, sr, at: Date.now() }).catch((e) => console.warn(e)); return [o, sr];
}
const vow = (t, v) => { const k = vkey(t, v); let w = VOW.get(k); if (!w) { w = {}; w.p = new Promise((ok, no) => { w.ok = ok; w.no = no; }); w.p.catch(() => {}); VOW.set(k, w); } return w; };
async function pump(i) { // 둘째 일꾼은 첫 일꾼이 모델을 다 켠 뒤에 시작하고, 메모리가 모자라 실패하면 조용히 빠진다
  for (let j; (j = AQ.shift());) { const w = vow(...j); try { w.ok(await voice(i, ...j)); } catch (e) { VW[i]?.terminate(); VW[i] = null; if (i) { solo = true; AQ.unshift(j); break; } w.no(e); VOW.delete(vkey(...j)); } if (!i && !lite && !solo && pumps === 1 && AQ.length && (navigator.hardwareConcurrency || 1) >= 4 && VW[0]) { pumps++; pump(1).finally(() => { pumps--; if (AQ.length) wake(); }); } }
}
const wake = () => { if (!pumps) { pumps++; pump(0).finally(() => { pumps--; if (AQ.length) wake(); }); } };
function ahead(l, v, small) { lite = !!small; VOW.clear(); AQ = l.filter(Boolean).map((t) => [t, v]); wake(); }
async function speak({ t, v }) { const k = vkey(t, v); if (!VOW.has(k)) { if (!AQ.some((j) => vkey(...j) === k)) AQ.unshift([t, v]); wake(); } const r = await vow(t, v).p; VOW.delete(k); return r; }
async function tidy() { const L = []; for (const k of await DB.keys()) if (k.startsWith('say:')) { const o = await DB.get(k); L.push([k, o?.at || 0, o?.jpg?.size || 0]); } L.sort((a, b) => b[1] - a[1]); let n = 0; for (const [k, at, z] of L) if (!at || (n += z) > 6e7) await DB.del(k); } // 최근 음성 60MB(약 11분)만 둔다
let chain = Promise.resolve();
onmessage = ({ data: q }) => { if (q.boot) { ({ ctl, mem, size } = q.boot); return postMessage({ ready: 1 }); }
  if (q.ahead) return ahead(q.ahead, q.v, q.lite);
  chain = chain.then(async () => {
    if (q.slot != null) { try { if (!Atomics.load(ctl, 8)) await frame(q.slot, q.n); } catch (e) { fail(e); } Atomics.store(ctl, q.slot, 0); Atomics.notify(ctl, q.slot); return; }
    try { if (q.open) reply(enc(await open(q.open))); else if (q.close) reply(enc(await close(q.close))); else if (q.speak) { const [a, sr] = await speak(q.speak); reply(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), 1, sr); } } catch (e) { console.warn(e); reply(enc(e.message || e), 0); }
  }); };
