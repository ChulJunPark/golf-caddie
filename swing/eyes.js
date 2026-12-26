// 눈(작업자): 영상에서 장면을 꺼내 관절 133점을 찾는다. 모델·전처리·사람 따라가기 규칙은 PC의 ttanalyzer/lesson_track.py + rtmlib과 같다.
// 결과: 관절 배열(PC의 golf_pose.npz와 같은 내용)과, 클럽 추적·그림에 다시 쓸 장면 묶음(JPEG).
const at = (p) => new URL(p, import.meta.url).href;
const SIZE = { precise: [288, 384], fast: [192, 256] }, MEAN = [123.675, 116.28, 103.53], STD = [58.395, 57.12, 57.375], DS = 416, KN = 133;
let O = null, POSE = null, DET = null, kind = '', threads = 0;
const say = (stage, f) => postMessage({ say: stage, f });

async function bytes(parts, size, on) { const o = new Uint8Array(size); let k = 0; for (const p of parts) { const r = await fetch(at('./models/' + p)); if (!r.ok) throw new Error('관절 모델을 받지 못했습니다(' + r.status + '). 인터넷 연결을 확인해 주세요.'); const b = new Uint8Array(await r.arrayBuffer()); if (k + b.length > size) throw new Error('관절 모델 크기가 맞지 않습니다. 앱을 닫았다 다시 열어 주세요.'); o.set(b, k); k += b.length; on?.(k, size); } if (k !== size) throw new Error('관절 모델이 덜 받아졌습니다. 다시 눌러 주세요.'); return o; }
async function prepare(model) {
  if (kind === model) return;
  O = await import('./vendor/ort/ort.wasm.min.mjs'); O.env.wasm.wasmPaths = at('./vendor/ort/'); O.env.logLevel = 'error';
  threads = O.env.wasm.numThreads = self.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined' ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 4)) : 1;
  const ix = await (await fetch(at('./models/index.json'))).json(), m = ix[model], op = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  const d = await fetch(at('./models/det.onnx')); if (!d.ok) throw new Error('사람 찾기 모델을 받지 못했습니다(' + d.status + ').');
  DET ||= await O.InferenceSession.create(new Uint8Array(await d.arrayBuffer()), op);
  let b = await bytes(m.parts, m.size, (a, n) => say(`관절 모델 받는 중 ${Math.round(a / 1e6)}MB / ${Math.round(n / 1e6)}MB (처음 한 번)`, 0));
  say('관절 모델 준비 중', 0); POSE = await O.InferenceSession.create(b, op); b = null; kind = model;
}
// cv2.warpAffine(INTER_LINEAR)과 같은 계산: 좌표는 1/32칸, 화면 밖은 0. 순서는 rtmlib처럼 B, G, R
function warp(px, W, H, cx, cy, s, w, h, out) {
  const n = w * h, X0 = new Int32Array(w), XF = new Int32Array(w); for (let x = 0; x < w; x++) { const v = Math.round((cx + (x - w * 0.5) * s) * 32); X0[x] = v >> 5; XF[x] = v & 31; }
  for (let y = 0; y < h; y++) { const v = Math.round((cy + (y - h * 0.5) * s) * 32), y0 = v >> 5, fy = v & 31, a = y0 >= 0 && y0 < H, b = y0 + 1 >= 0 && y0 + 1 < H;
    for (let x = 0; x < w; x++) { const x0 = X0[x], fx = XF[x], l = x0 >= 0 && x0 < W, r = x0 + 1 >= 0 && x0 + 1 < W, i = y * w + x, p = (y0 * W + x0) * 4, q = p + W * 4, w0 = (32 - fx) * (32 - fy), w1 = fx * (32 - fy), w2 = (32 - fx) * fy, w3 = fx * fy;
      for (let c = 0; c < 3; c++) { const k = 2 - c, v = (a && l ? px[p + k] * w0 : 0) + (a && r ? px[p + 4 + k] * w1 : 0) + (b && l ? px[q + k] * w2 : 0) + (b && r ? px[q + 4 + k] * w3 : 0); out[c * n + i] = (((v + 512) >> 10) - MEAN[c]) / STD[c]; } } }
}
// cv2.resize(INTER_LINEAR) + 114로 채운 416 정사각(YOLOX)
function letter(px, W, H, out) {
  const r = Math.min(DS / H, DS / W), w = Math.floor(W * r), h = Math.floor(H * r), n = DS * DS; out.fill(114);
  const ax = (d, D, S) => { const v = Math.fround((d + 0.5) * S / D - 0.5); let i = Math.floor(v), f = v - i; if (i < 0) { i = 0; f = 0; } if (i >= S - 1) { i = S - 1; f = 0; } return [i, Math.min(S - 1, i + 1), f]; };
  const XS = Array.from({ length: w }, (_, x) => ax(x, w, W));
  for (let y = 0; y < h; y++) { const [y0, y1, fy] = ax(y, h, H); for (let x = 0; x < w; x++) { const [x0, x1, fx] = XS[x], p = (y0 * W + x0) * 4, q = (y0 * W + x1) * 4, s = (y1 * W + x0) * 4, t = (y1 * W + x1) * 4; for (let c = 0; c < 3; c++) { const k = 2 - c; out[c * n + y * DS + x] = Math.round((px[p + k] * (1 - fx) + px[q + k] * fx) * (1 - fy) + (px[s + k] * (1 - fx) + px[t + k] * fx) * fy); } } }
  return r;
}
async function detect(px, W, H) {
  const f = new Float32Array(3 * DS * DS), r = letter(px, W, H, f), o = await DET.run({ [DET.inputNames[0]]: new O.Tensor('float32', f, [1, 3, DS, DS]) }), D = o.dets.data, B = [];
  for (let i = 0; i + 4 < D.length; i += 5) if (D[i + 4] > 0.3) B.push([D[i] / r, D[i + 1] / r, D[i + 2] / r, D[i + 3] / r]);
  for (const t of Object.values(o)) t.dispose?.(); return B;
}
let FP = null;
async function pose(px, W, H, box) {
  const [w, h] = SIZE[kind], cx = (box[0] + box[2]) * 0.5, cy = (box[1] + box[3]) * 0.5; let sw = (box[2] - box[0]) * 1.25, sh = (box[3] - box[1]) * 1.25; if (sw > sh * w / h) sh = sw * h / w; else sw = sh * w / h;
  if (FP?.length !== 3 * w * h) FP = new Float32Array(3 * w * h); warp(px, W, H, cx, cy, sw / w, w, h, FP);
  const o = await POSE.run({ [POSE.inputNames[0]]: new O.Tensor('float32', FP, [1, 3, h, w]) }), X = o.simcc_x.data, Y = o.simcc_y.data, nx = X.length / KN, ny = Y.length / KN, K = new Float32Array(KN * 3);
  for (let j = 0; j < KN; j++) { let a = 0, m = -1e9, b = 0, q = -1e9; for (let i = 0; i < nx; i++) if (X[j * nx + i] > m) { m = X[j * nx + i]; a = i; } for (let i = 0; i < ny; i++) if (Y[j * ny + i] > q) { q = Y[j * ny + i]; b = i; } const s = 0.5 * (m + q); if (s <= 0) a = b = -1; K[j * 3] = a / 2 / w * sw + cx - sw / 2; K[j * 3 + 1] = b / 2 / h * sh + cy - sh / 2; K[j * 3 + 2] = s; }
  for (const t of Object.values(o)) t.dispose?.(); return K;
}
function boxOf(K, W, H) { // lesson_track._box_from_kp
  let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let j = 0; j < 23; j++) if (K[j * 3 + 2] > 0.3) { n++; x0 = Math.min(x0, K[j * 3]); x1 = Math.max(x1, K[j * 3]); y0 = Math.min(y0, K[j * 3 + 1]); y1 = Math.max(y1, K[j * 3 + 1]); } if (n < 6) return null;
  const h = Math.max(y1 - y0, 60), w = Math.max(x1 - x0, 0.4 * h), cx = (x0 + x1) / 2; return [Math.max(0, cx - 0.85 * w), Math.max(0, y0 - 0.2 * h), Math.min(W - 1, cx + 0.85 * w), Math.min(H - 1, y1 + 0.08 * h)];
}
const iou = (a, b) => { const i = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), u = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i; return u > 0 ? i / u : 0; };
const area = (b) => (b[2] - b[0]) * (b[3] - b[1]), best = (L, f) => L.reduce((a, b) => (f(b) > f(a) ? b : a));

/** 사람 한 명을 따라가며 장면마다 관절을 찾는다 */
class Track {
  constructor(W, H, pick) { Object.assign(this, { W, H, pick, box: null, miss: 0, n: 0, T: [], K: [], B: [], OK: [], v: { L: 0, R: 0 } }); }
  async add(px, t) {
    const { W, H, pick } = this;
    if (!this.box || this.miss > 3 || this.n % 90 === 0) { const L = await detect(px, W, H); if (L.length) { if (!this.box) { if (pick) { const I = L.filter((b) => b[0] <= pick[0] && pick[0] <= b[2] && b[1] <= pick[1] && pick[1] <= b[3]); this.box = best(I.length ? I : L, (b) => -Math.hypot((b[0] + b[2]) / 2 - pick[0], (b[1] + b[3]) / 2 - pick[1])); } else this.box = best(L, area); } else { const m = best(L, (b) => iou(b, this.box)); if (iou(m, this.box) > 0.2) this.box = m; } } }
    this.n++; this.T.push(t); if (!this.box) { this.K.push(new Float32Array(KN * 3)); this.B.push([0, 0, 0, 0]); this.OK.push(0); return; }
    const k = await pose(px, W, H, this.box); let c = 0; for (let j = 0; j < 17; j++) if (k[j * 3 + 2] > 0.3) c++; const ok = c >= 8;
    if (ok) { const p = this.K[this.K.length - 1]; if (p && this.OK[this.OK.length - 1]) for (const [s, j] of [['L', 9], ['R', 10]]) this.v[s] += Math.hypot(k[j * 3] - p[j * 3], k[j * 3 + 1] - p[j * 3 + 1]) * Math.min(k[j * 3 + 2], p[j * 3 + 2]); const b = boxOf(k, W, H); if (b) this.box = b; this.miss = 0; } else this.miss++;
    this.K.push(k); this.B.push(this.box.slice()); this.OK.push(ok ? 1 : 0);
  }
  out() { const n = this.T.length, kp = new Float32Array(n * KN * 3); this.K.forEach((k, i) => kp.set(k, i * KN * 3)); return { n, t: Float32Array.from(this.T), kp, box: Float32Array.from(this.B.flat()), ok: Uint8Array.from(this.OK), hand: this.v.R >= this.v.L ? 'R' : 'L' }; }
}

export async function openVideo(file) {
  if (typeof VideoDecoder === 'undefined') throw new Error('이 브라우저는 영상 해석(WebCodecs)을 지원하지 않습니다. iOS를 최신으로 올려 주세요.');
  const MB = await import('./vendor/mediabunny.min.mjs'), inp = new MB.Input({ source: new MB.BlobSource(file), formats: MB.ALL_FORMATS }), tr = await inp.getPrimaryVideoTrack(); if (!tr) throw new Error('영상이 들어 있지 않은 파일입니다.');
  if (!(await tr.canDecode())) throw new Error('이 휴대폰에서 풀 수 없는 영상 형식입니다(' + tr.codec + ').');
  const st = await tr.computePacketStats(240), first = await tr.getFirstTimestamp(), end = await tr.computeDuration(); return { MB, tr, sink: new MB.VideoSampleSink(tr), fps: st.averagePacketRate || 30, first, end, w: tr.displayWidth, h: tr.displayHeight };
}
const fit = (w, h, m) => { const s = Math.min(1, m / Math.max(w, h)); return [Math.round(w * s), Math.round(h * s)]; };

/** 움직임이 가장 큰 순간(다운스윙)을 찾아 볼 구간을 추천한다 */
async function find(file) {
  const V = await openVideo(file), len = V.end - V.first, [w, h] = fit(V.w, V.h, 128), c = new OffscreenCanvas(w, h), x = c.getContext('2d', { alpha: false, willReadFrequently: true }), T = [], E = []; let old = null, next = -1e9;
  for await (const s of V.sink.samples(V.first, V.end)) { if (s.timestamp < next) { s.close(); continue; } next = s.timestamp + 0.03; const t = s.timestamp; s.draw(x, 0, 0, w, h); s.close(); const d = x.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) g[i] = d[i * 4 + 1]; if (old) { let e = 0, m = 0; for (let i = 0; i < g.length; i++) { const q = Math.abs(g[i] - old[i]); if (q > 18) { e += q; m++; } } T.push(t); E.push(m > g.length * 0.35 ? 0 : e); } old = g; if (T.length % 20 === 0) say('스윙 자리를 찾는 중', (t - V.first) / len); } // 화면 전체가 바뀌면(컷·흔들림) 뺀다
  let at = 0, mx = -1; for (let i = 0; i < E.length; i++) { let s = 0, n = 0; for (let j = Math.max(0, i - 2); j <= Math.min(E.length - 1, i + 2); j++) { s += E[j]; n++; } if (s / n > mx) { mx = s / n; at = T[i]; } }
  at -= V.first; return { fps: V.fps, dur: len, w: V.w, h: V.h, a: Math.max(0, at - 2.8), b: Math.min(len, at + 2.0) };
}

async function track({ file, a, b, every, model, pick }) {
  await prepare(model); const V = await openVideo(file); a += V.first; b += V.first; const [W, H] = fit(V.w, V.h, 1920), c = new OffscreenCanvas(W, H), x = c.getContext('2d', { alpha: false, willReadFrequently: true });
  const fps = V.fps / every, total = Math.max(1, Math.round((Math.min(b, V.end) - Math.max(a, V.first)) * fps)), tr = new Track(W, H, pick), J = []; let nth = -1; const t0 = performance.now();
  for await (const s of V.sink.samples(a, b)) {
    const t = s.timestamp; if (t < a - 1e-4 || ++nth % every) { s.close(); continue; }
    s.draw(x, 0, 0, W, H); s.close(); const d = x.getImageData(0, 0, W, H).data, j = c.convertToBlob({ type: 'image/jpeg', quality: 0.95 }); await tr.add(d, t - V.first); J.push(await j);
    const n = J.length, el = (performance.now() - t0) / 1000; say(`관절 133점 추적 중 ${n}/${Math.max(n, total)}장면` + (n > 5 ? ` · 약 ${left((total - n) * el / n)} 남음` : ''), Math.min(1, n / total));
  }
  if (J.length < 12) throw new Error('읽은 장면이 너무 적습니다. 볼 구간을 조금 넓혀 주세요.');
  const idx = [0]; for (const q of J) idx.push(idx[idx.length - 1] + q.size); const o = tr.out(); return { ...o, W, H, fps, src_fps: V.fps, model, idx, jpg: new Blob(J, { type: 'application/octet-stream' }), ms: (performance.now() - t0) / J.length, threads };
}
const left = (s) => { s = Math.max(0, Math.round(s)); return s >= 60 ? `${Math.floor(s / 60)}분 ${s % 60}초` : `${s}초`; };
onmessage = async ({ data: q }) => { try { postMessage({ out: q.find ? await find(q.find) : await track(q) }); } catch (e) { console.warn(e); postMessage({ err: String(e.message || e) }); } };
