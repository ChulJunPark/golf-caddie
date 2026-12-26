// 영상 저장·음성 도우미(작업자): 두뇌(파이썬)가 그린 화면을 H.264로 저장하고, 해설 음성을 만들어 돌려준다.
import * as MB from './vendor/mediabunny.min.mjs';
import * as DB from './store.js';
import { chunks, pauseAfter } from './speak.js';
let ctl, mem, size, V = null, T = null; const say = (s) => new BroadcastChannel('golf-swing').postMessage({ say: s });
const reply = (b, ok = 1, x = 0) => { mem.set(b); Atomics.store(ctl, 5, b.length); Atomics.store(ctl, 6, ok); Atomics.store(ctl, 7, x); Atomics.store(ctl, 4, 1); Atomics.notify(ctl, 4); }, enc = (s) => new TextEncoder().encode(String(s)).slice(0, 4000);
const fail = (e) => { const b = enc(e.message || e); mem.set(b, size * 3 - 4096); Atomics.store(ctl, 9, b.length); Atomics.store(ctl, 8, 1); };

async function open({ W, H, fps }) {
  try { await V?.out.cancel(); } catch {} Atomics.store(ctl, 8, 0);
  if (!(await MB.canEncodeVideo('avc', { width: W, height: H, bitrate: 8e6 }))) throw new Error('이 휴대폰의 브라우저가 영상 저장(H.264)을 지원하지 않습니다. iOS를 최신으로 올려 주세요.');
  const target = new MB.BufferTarget(), out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target }), cv = new OffscreenCanvas(W, H), x = cv.getContext('2d', { alpha: false }), vs = new MB.CanvasSource(cv, { codec: 'avc', bitrate: 8e6, keyFrameInterval: 2 });
  out.addVideoTrack(vs, { frameRate: fps }); await out.start(); V = { W, H, fps, target, out, x, vs, n: 0 };
}
async function frame(i, n) {
  const { W, H, fps, x, vs } = V, k = W * H * 4, d = new Uint8ClampedArray(k); d.set(mem.subarray(i * size, i * size + k)); Atomics.store(ctl, i, 0); Atomics.notify(ctl, i); x.putImageData(new ImageData(d, W, H), 0, 0);
  for (let j = 0; j < n;) { const e = Math.min(n > 3 ? 6 : 1, n - j); await vs.add((V.n + j) / fps, e / fps); j += e; } V.n += n; // 멈춘 화면은 0.2초마다 한 장
}
async function close({ path, pcm, sr }) {
  await V.out.finalize(); let buf = V.target.buffer;
  if (pcm) { // 화면은 그대로 두고 소리만 더한다
    const o = { numberOfChannels: 1, sampleRate: sr, bitrate: 128e3 }, codec = (await MB.canEncodeAudio('aac', o)) ? 'aac' : (await MB.canEncodeAudio('opus', o)) ? 'opus' : null;
    if (codec) {
      const inp = new MB.Input({ source: new MB.BufferSource(buf), formats: MB.ALL_FORMATS }), tr = await inp.getPrimaryVideoTrack(), sink = new MB.EncodedPacketSink(tr), cfg = await tr.getDecoderConfig(), target = new MB.BufferTarget(), out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target }), vs = new MB.EncodedVideoPacketSource('avc'), as = new MB.AudioSampleSource({ codec, bitrate: 128e3 }); out.addVideoTrack(vs, { frameRate: V.fps }); out.addAudioTrack(as); await out.start();
      const sound = (async () => { for (let i = 0; i < pcm.length; i += sr) { const s = new MB.AudioSample({ data: pcm.slice(i, i + sr), format: 'f32', numberOfChannels: 1, sampleRate: sr, timestamp: i / sr }); await as.add(s); s.close(); } as.close(); })();
      let first = true; for await (const p of sink.packets()) { await vs.add(p, first ? { decoderConfig: cfg } : undefined); first = false; } vs.close(); await sound; await out.finalize(); buf = target.buffer;
    } else say('이 브라우저는 소리 저장을 지원하지 않아 화면만 저장합니다.');
  }
  const b = new Blob([buf], { type: 'video/mp4' }); V = null; await DB.put('out:' + path, b); return b.size;
}
// 한 문장씩 만들고 사이에 쉼을 둔다(휴대폰 탁구 앱과 같은 방법). 모델은 한 번만 켠다
const line = (t, v) => { T ||= new Worker(new URL('./voice.js', import.meta.url), { type: 'module' }); return new Promise((ok, no) => { T.onmessage = ({ data: d }) => { if (d.say) say(d.say); else if (d.err) no(new Error('해설 음성을 만들지 못했습니다. ' + d.err)); else if (d.one) ok(d); }; T.onerror = (e) => no(new Error('해설 음성을 만들지 못했습니다. ' + (e.message || ''))); T.postMessage({ one: t, voice: v }); }); };
async function speak({ t, v }) { const P = []; let sr = 44100, gap = 0; for (const c of chunks(t)) { const r = await line(c, v); sr = r.sr; if (P.length) P.push(new Float32Array(Math.round(gap * sr))); P.push(r.one); gap = pauseAfter(c); } const o = new Float32Array(P.reduce((n, a) => n + a.length, 0)); let k = 0; for (const a of P) { o.set(a, k); k += a.length; } return [o, sr]; }
let chain = Promise.resolve();
onmessage = ({ data: q }) => { if (q.boot) { ({ ctl, mem, size } = q.boot); return postMessage({ ready: 1 }); }
  chain = chain.then(async () => {
    if (q.slot != null) { try { if (!Atomics.load(ctl, 8)) await frame(q.slot, q.n); } catch (e) { fail(e); } Atomics.store(ctl, q.slot, 0); Atomics.notify(ctl, q.slot); return; }
    try { if (q.open) { await open(q.open); reply(enc('1')); } else if (q.close) reply(enc(await close(q.close))); else if (q.speak) { const [a, sr] = await speak(q.speak); reply(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), 1, sr); } } catch (e) { console.warn(e); reply(enc(e.message || e), 0); }
  }); };
