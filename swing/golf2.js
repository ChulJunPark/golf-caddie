// ================================================================ v1.1 골프 분석 화면 업그레이드
// 1) 스윙 점수(단계별 0~100) 2) 스윙 비교 플레이어(원본 영상 + 내 골격·클럽 + 이론 골격(클럽 포함), 부위별 궤적 선택,
//    문제 장면에서 멈추고 잘못된 부위에 말풍선) 3) 여러 각도(정면·후면·후방·반대편·위·3/4) 관절 모델 비교
// 4) 레슨 포인트 도식 템플릿(도식형·슬라이드형·글) 5) 필드 기록(골프장·클럽·날씨별 스코어, 스트로크 게인드)
// golf.js 뒤에 로드. 서버: /api/golf (viewer, history, rounds...)
const G2 = { vw: null, vi: 0, opt: { me: true, club: true, ghost: true, itrail: true, stop: true, speed: 0.5, parts: ['club', 'hands'] }, tpl: localStorage.getItem('g2tpl') || 'diagram', slide: 0, yaw: 0, pitch: 12, ev: 3, rd: null };
GSTEPS.push(['field', '필드 기록']);
(function addFieldPane() {
  const p = document.createElement('div'); p.className = 'gpane'; p.id = 'gp-field'; $('#v-golf').appendChild(p);
  const nav = $('#golfNav');
  const b = document.createElement('button'); b.dataset.view = 'golf'; b.dataset.gstep = 'field'; b.innerHTML = `<i>${GSTEPS.length}</i><span>필드 기록</span>`;
  b.onclick = () => gStep('field'); nav.appendChild(b);
})();
gShow = function () {
  const d = G.data, done = { profile: !!G.prof, video: !!(d && d.session.videos.length), report: !!(d && d.report), make: !!(d && d.outs && d.outs.length), field: false };
  $('#gSteps').innerHTML = GSTEPS.map(([k, n], i) => `<button data-k="${k}" class="${k === G.step ? 'on' : ''} ${done[k] ? 'done' : ''}"><i>${done[k] && k !== G.step ? '✓' : i + 1}</i>${n}</button>`).join('');
  $$('#gSteps button').forEach((b) => b.onclick = () => gStep(b.dataset.k));
  $('#gGate').classList.toggle('hidden', !!G.prof);
  $$('#v-golf .gpane').forEach((p) => p.classList.toggle('on', p.id === 'gp-' + G.step));
  $$('#golfNav button').forEach((b) => b.classList.toggle('on', b.dataset.gstep === G.step));
  $('#title').textContent = '골프 스윙 레슨 · ' + GSTEPS.find((x) => x[0] === G.step)[1];
  ({ profile: gRenderProfile, video: gRenderVideo, report: gRenderReport, make: gRenderMake, field: g2Field })[G.step]();
};

const g2rgb = (a, al = 1) => `rgba(${a[0]},${a[1]},${a[2]},${al})`;
const G2C = { me: '#ffffff', ideal: '#00e6ff', bad: '#ff4d5e', club: '#ffd640' };

// ---------------------------------------------------------------- 분석·레슨 화면 감싸기
const _gRenderReport2 = gRenderReport;
gRenderReport = function () {
  _gRenderReport2();
  const d = G.data, r = d.report, root = $('#gp-report');
  // 1) 점수 카드 + 2) 플레이어 + 3) 여러 각도 를 맨 위 카드 다음에
  const first = root.querySelector('.card');
  const box = document.createElement('div'); box.id = 'g2top';
  box.innerHTML = `${g2ScoreCard(r.score)}${g2Body3d(d.analyzed)}
  <div class="card" id="g2player"><div class="rowsb"><h3>🎥 스윙 비교 플레이어 <small class="muted">원본 영상 위에 나(흰 선)·이론 스윙(하늘색, 클럽 포함)·궤적</small></h3><div class="pills" id="g2vtabs"></div></div>
    <div class="g2stage"><video id="g2v" playsinline muted preload="auto"></video><canvas id="g2c"></canvas><div id="g2bub" class="g2bub hidden"></div></div>
    <div class="g2tl" id="g2tl"></div>
    <div class="row g2ctl"><button id="g2play" class="primary">▶ 재생</button><button id="g2back" class="sm">◀ 한 장면</button><button id="g2fwd" class="sm">한 장면 ▶</button><button type="button" class="sm" data-askscene>이 장면 묻기</button>
      <label class="gfield inl"><b>속도</b><select id="g2spd"><option value="1">1배</option><option value="0.5">1/2</option><option value="0.25">1/4</option><option value="0.125">1/8</option></select></label>
      <span class="muted" id="g2info"></span></div>
    <div class="pills" style="margin-top:8px">
      <label><input type="checkbox" data-g2o="me">내 관절</label><label><input type="checkbox" data-g2o="club">클럽</label>
      <label><input type="checkbox" data-g2o="ghost">이론 스윙 골격(클럽 포함)</label><label><input type="checkbox" data-g2o="itrail">이론 궤적(점선)</label>
      <label><input type="checkbox" data-g2o="stop">문제 장면에서 멈추고 설명</label></div>
    <div class="pills g2parts" id="g2parts" style="margin-top:6px"></div>
    <div id="g2tstat" class="note"></div></div>
  <div class="card" id="g2three"><div class="rowsb"><h3>🧭 여러 각도로 비교 <small class="muted">흰 선 = 나, 하늘색 = 이론(클럽 포함)</small></h3><div class="pills" id="g2cams"></div></div>
    <div class="g2three"><canvas id="g2c3" width="900" height="560"></canvas></div>
    <div class="row g2ctl"><button id="g2evplay" class="sm">▶ 단계 넘기기</button><input type="range" id="g2evr" min="0" max="7" step="0.02" value="3" style="flex:1">
      <label class="gfield inl"><b>돌려 보기</b><input type="range" id="g2yaw" min="-180" max="180" step="1" value="0" style="width:160px"></label>
      <label class="gfield inl"><b>높이</b><input type="range" id="g2pit" min="-10" max="90" step="1" value="12" style="width:110px"></label></div>
    <p class="note" id="g2note3"></p></div>`;
  first.after(box);
  // 4) 레슨 포인트 도식 템플릿
  g2Lessons(root, d);
  g2LoadViewer(d).catch((e) => {
    const m = String(e.message || e);
    const old = m.includes('모르는 요청');      // 화면 파일은 새것인데 파이썬 서버는 예전 것(프로그램을 켠 채로 업데이트됨)
    $('#g2player').innerHTML += old ? `<div class="gate">프로그램이 업데이트됐는데 예전 서버가 아직 켜져 있습니다. 검은 실행 창을 닫고 <b>run_studio.bat</b>을 다시 더블클릭한 뒤, 이 세션에서 <b>다시 분석</b>을 눌러 주세요.</div>`
      : `<p class="note">플레이어 데이터를 만들지 못했습니다: ${esc(m)}</p>`;
  });
};

function g2ScoreCard(sc) {
  if (!sc || sc.total == null) return `<div class="card"><h3>🏅 스윙 점수</h3><p class="muted">점수는 다시 분석하면 계산됩니다(예전 기록).</p></div>`;
  const col = (x) => x == null ? 'var(--muted)' : x >= 85 ? 'var(--ok)' : x >= 70 ? '#9be15d' : x >= 55 ? 'var(--warn)' : 'var(--bad)';
  const ring = (v) => { const r = 54, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, v / 100)); return `<svg viewBox="0 0 140 140" class="g2ring"><circle cx="70" cy="70" r="${r}" stroke="rgba(255,255,255,.1)" stroke-width="14" fill="none"/><circle cx="70" cy="70" r="${r}" stroke="${col(v)}" stroke-width="14" fill="none" stroke-linecap="round" stroke-dasharray="${c * f} ${c}" transform="rotate(-90 70 70)"/><text x="70" y="70" text-anchor="middle" dominant-baseline="central" font-size="34" font-weight="800" fill="currentColor">${Math.round(v)}</text><text x="70" y="102" text-anchor="middle" font-size="13" fill="currentColor" opacity=".7">등급 ${sc.grade}</text></svg>`; };
  const st = Object.entries(sc.stages);
  return `<div class="card g2score"><div class="rowsb"><h3>🏅 스윙 점수 <small class="muted">이론(체형 맞춤)과 얼마나 가까운가 · 0~100</small></h3><button class="sm" data-goto="records">📈 점수 변화 보기</button></div>
   <div class="g2sgrid">${ring(sc.total)}<div class="g2stages">${st.map(([e, x]) => `<div class="g2st" title="${esc(x.items.map((i) => i.name + ' ' + Math.round(i.score)).join('\n'))}"><span>${esc(x.ko)}</span>
     <div class="g2sb"><i style="width:${x.score ?? 0}%;background:${col(x.score)}"></i></div><b style="color:${col(x.score)}">${x.score == null ? '-' : Math.round(x.score)}</b>
     <small class="muted">${x.metric != null ? '지표 ' + Math.round(x.metric) : ''}${x.pose != null ? ' · 자세 ' + Math.round(x.pose) : ''}</small></div>`).join('')}</div></div>
   <p class="note">계산: ${esc(sc.method || '')}. 같은 카메라 위치·클럽으로 찍은 기록끼리 비교할 때 의미가 큽니다.</p></div>`;
}

async function g2LoadViewer(d) {
  const r = await gApi({ action: 'viewer', session: d.session.id });
  G2.vw = r; G2.vi = 0; G2.sid = d.session.id;
  if (!r.views.length) throw new Error('영상 분석 결과가 없습니다');
  $('#g2vtabs').innerHTML = r.views.map((v, i) => `<label><input type="radio" name="g2vt" value="${i}" ${i === 0 ? 'checked' : ''}>${esc(v.view_ko)}</label>`).join('');
  $$('input[name=g2vt]').forEach((x) => x.onchange = () => { G2.vi = +x.value; g2SetView(); });
  $$('[data-g2o]').forEach((c) => { c.checked = !!G2.opt[c.dataset.g2o]; c.onchange = () => { G2.opt[c.dataset.g2o] = c.checked; g2Draw(); }; });
  const P = r.views[0].parts;
  $('#g2parts').innerHTML = '<span class="muted">궤적:</span>' + Object.entries(P).map(([k, p]) => `<label><input type="checkbox" data-g2p="${k}" ${G2.opt.parts.includes(k) ? 'checked' : ''}><i class="sw" style="background:${g2rgb(p.rgb)}"></i>${esc(p.ko)}</label>`).join('');
  $$('[data-g2p]').forEach((c) => c.onchange = () => { G2.opt.parts = $$('[data-g2p]').filter((x) => x.checked).map((x) => x.dataset.g2p); g2Draw(); g2TrailStat(); });
  $('#g2spd').value = String(G2.opt.speed);
  $('#g2spd').onchange = (e) => { G2.opt.speed = +e.target.value; $('#g2v').playbackRate = G2.opt.speed; };
  const v = $('#g2v');
  $('#g2play').onclick = () => { if (v.paused) { g2HideBub(); v.play(); } else v.pause(); };
  $('#g2back').onclick = () => g2Step(-1); $('#g2fwd').onclick = () => g2Step(1);
  v.onplay = () => { $('#g2play').textContent = '⏸ 멈춤'; g2Loop(); };
  v.onpause = () => { $('#g2play').textContent = '▶ 재생'; g2Draw(); };
  v.onseeked = () => g2Draw();
  v.onloadeddata = () => g2Draw();
  v.onerror = () => { $('#g2info').textContent = '이 영상 형식은 브라우저에서 재생되지 않습니다(관절 그림만 표시).'; G2.novid = true; g2Draw(); };
  window.addEventListener('resize', g2Draw);
  g2SetView();
  g2Three();
}

function g2SetView() {
  const V = G2.vw.views[G2.vi], v = $('#g2v');
  G2.novid = false; G2.lastIdx = -1; G2.shown = new Set(); g2HideBub();
  v.src = gM(`/media/golf_src?s=${G2.sid}&k=${encodeURIComponent(V.key)}`);
  v.playbackRate = G2.opt.speed;
  $('#g2c').width = V.W; $('#g2c').height = V.H;
  $('.g2stage').style.aspectRatio = `${V.W}/${V.H}`;
  v.addEventListener('loadedmetadata', () => { v.currentTime = V.t[0]; }, { once: true });
  // 타임라인: 단계 표시 + 멈춤 표시
  const t0 = V.t[0], t1 = V.t[V.t.length - 1], X = (i) => ((V.t[i - V.f0] - t0) / (t1 - t0 || 1)) * 100;
  $('#g2tl').innerHTML = `<div class="g2bar"><i id="g2pos"></i>${Object.entries(V.events).sort((a, b) => a[1] - b[1]).map(([e, i], q, A) => `<span class="ev ${q > 0 && X(i) - X(A[q - 1][1]) < 7 && q % 2 ? 'lo' : ''}" style="left:${X(i)}%" data-i="${i}" title="${esc(V.event_ko[e])}">${esc(V.event_ko[e])}</span>`).join('')}
    ${V.pauses.map((p, q) => `<b class="pz" style="left:calc(${X(p.i)}% + ${V.pauses.slice(0, q).filter((o) => o.i === p.i).length * 22}px)" data-pz="${p.n}" title="${esc(p.title)}">${p.n}</b>`).join('')}</div>`;
  $$('#g2tl .ev').forEach((s) => s.onclick = () => g2Seek(+s.dataset.i));
  $$('#g2tl .pz').forEach((s) => s.onclick = () => { const p = V.pauses.find((x) => x.n === +s.dataset.pz); g2Seek(p.i); g2ShowBub(p); });
  $('#g2bar') && 0;
  $('.g2bar').onclick = (e) => { if (e.target !== e.currentTarget) return; const f = e.offsetX / e.currentTarget.clientWidth; v.currentTime = t0 + f * (t1 - t0); };
  g2TrailStat();
  g2Draw();
}
function g2TrailStat() {
  const V = G2.vw && G2.vw.views[G2.vi]; if (!V) return;
  const s = V.trail_stats || {}, P = V.parts;
  const t = G2.opt.parts.filter((p) => s[p]).map((p) => `${P[p].ko}: 좌우 ${s[p].range_x}cm · 위아래 ${s[p].range_y}cm${s[p].loop != null ? ` · 백스윙↔다운스윙 길 차이 ${s[p].loop}cm` : ''}`);
  $('#g2tstat').textContent = t.length ? '궤적 크기(2D 추정) — ' + t.join(' / ') : '';
}
function g2Idx() {
  const V = G2.vw.views[G2.vi], v = $('#g2v'), t = V.t;
  const ct = G2.novid ? (G2.fakeT ?? t[0]) : v.currentTime;
  let lo = 0, hi = t.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (t[m] < ct) lo = m + 1; else hi = m; }
  if (lo > 0 && Math.abs(t[lo - 1] - ct) < Math.abs(t[lo] - ct)) lo--;
  return lo + V.f0;
}
function g2Seek(i) { const V = G2.vw.views[G2.vi]; const t = V.t[Math.max(0, Math.min(V.t.length - 1, i - V.f0))]; if (G2.novid) { G2.fakeT = t; g2Draw(); } else $('#g2v').currentTime = t + 0.001; }
function g2Step(k) { $('#g2v').pause(); g2HideBub(); g2Seek(g2Idx() + k); }
function g2Loop() {
  const v = $('#g2v'); if (v.paused) return;
  const V = G2.vw.views[G2.vi], i = g2Idx();
  if (G2.opt.stop) {
    const p = V.pauses.find((p) => !G2.shown.has(p.n) && G2.lastIdx < p.i && i >= p.i);
    if (p) { G2.shown.add(p.n); v.pause(); g2Seek(p.i); setTimeout(() => g2ShowBub(p), 60); G2.lastIdx = p.i; return; }
  }
  if (V.t.length && v.currentTime >= V.t[V.t.length - 1]) { v.pause(); G2.shown = new Set(); G2.lastIdx = -1; }
  G2.lastIdx = i; g2Draw(); requestAnimationFrame(g2Loop);
}
function g2Draw() {
  const V = G2.vw && G2.vw.views[G2.vi], c = $('#g2c'); if (!V || !c) return;
  const x = c.getContext('2d'), i = g2Idx(), k = i - V.f0, O = G2.opt, S = V.W / 900;
  x.clearRect(0, 0, c.width, c.height);
  if (G2.novid) { x.fillStyle = '#0b1a14'; x.fillRect(0, 0, c.width, c.height); }
  else { x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(0, 0, c.width, c.height); }
  const lw = Math.max(2, 3.2 * S);
  const line = (a, b, col, w = lw, dash) => { if (!a || !b) return; x.strokeStyle = col; x.lineWidth = w; x.setLineDash(dash || []); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); x.setLineDash([]); };
  const poly = (xy, f, upto, col, w, dash, al = 1) => { if (!xy) return; x.globalAlpha = al; x.strokeStyle = col; x.lineWidth = w; x.setLineDash(dash || []); x.beginPath(); let on = false; for (let q = 0; q < xy.length; q++) { if (f[q] > upto) break; if (!on) { x.moveTo(xy[q][0], xy[q][1]); on = true; } else x.lineTo(xy[q][0], xy[q][1]); } x.stroke(); x.setLineDash([]); x.globalAlpha = 1; };
  // 궤적
  for (const p of O.parts) {
    if (O.itrail && V.ideal_trails[p]) poly(V.ideal_trails[p].xy, V.ideal_trails[p].f, i, G2C.ideal, Math.max(1.5, lw * 0.7), [10 * S, 7 * S], 0.8);
    const tr = V.trails[p]; if (tr) { poly(tr.xy, tr.f, i, g2rgb(V.parts[p].rgb), lw, null, 0.95); }
  }
  // 이론 골격(클럽 포함)
  if (O.ghost) {
    const g = (n) => V.ghost[n] && V.ghost[n][k];
    x.globalAlpha = 0.85;
    for (const [a, b] of V.ghost_edges) line(g(a), g(b), G2C.ideal, lw * (a === 'grip' && b === 'clubhead' ? 1.1 : 1));
    const h = g('head'); if (h) { x.strokeStyle = G2C.ideal; x.lineWidth = lw; x.beginPath(); x.arc(h[0], h[1], 11 * S + 6, 0, 7); x.stroke(); }
    const ch = g('clubhead'); if (ch) { x.fillStyle = G2C.ideal; x.beginPath(); x.arc(ch[0], ch[1], 5 * S + 3, 0, 7); x.fill(); }
    x.globalAlpha = 1;
  }
  // 내 관절
  const kp = V.kp[k];
  if (O.me && kp) {
    const E = [[5, 7], [7, 9], [6, 8], [8, 10], [5, 6], [5, 11], [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16]];
    const P = (j) => kp[j][2] > 0.3 ? kp[j] : null;
    for (const [a, b] of E) line(P(a), P(b), G2C.me);
    for (let j = 5; j < 17; j++) { const p = P(j); if (p) { x.fillStyle = G2C.me; x.beginPath(); x.arc(p[0], p[1], lw, 0, 7); x.fill(); } }
    const h = V.head[k]; if (h) { x.strokeStyle = G2C.me; x.lineWidth = lw; x.beginPath(); x.arc(h[0], h[1], 11 * S + 6, 0, 7); x.stroke(); }
  }
  // 클럽(영상에서 못 보고 앞뒤로 채운 장면은 점선)
  const cl = V.club[k];
  if (O.club && cl && (cl[4] >= 0.2 || cl[5])) {
    line([cl[0], cl[1]], [cl[2], cl[3]], '#ececf4', lw, cl[5] ? [9 * S, 6 * S] : null);
    x.fillStyle = G2C.club; x.beginPath(); x.arc(cl[2], cl[3], 6 * S + 2, 0, 7); cl[5] ? (x.strokeStyle = G2C.club, x.lineWidth = 2, x.stroke()) : x.fill();
  }
  // 말풍선이 떠 있으면 고칠 부위 강조
  if (G2.bub) {
    const p = G2.bub;
    if (p.ideal && p.ideal.length) { if (p.ideal.length === 1) { x.strokeStyle = G2C.ideal; x.lineWidth = lw * 2; x.beginPath(); x.arc(p.ideal[0][0], p.ideal[0][1], 22 * S + 8, 0, 7); x.stroke(); } else for (let q = 1; q < p.ideal.length; q++) line(p.ideal[q - 1], p.ideal[q], G2C.ideal, lw * 2.2); }
    if (p.me.length === 1) { x.strokeStyle = G2C.bad; x.lineWidth = lw * 2; x.beginPath(); x.arc(p.me[0][0], p.me[0][1], 22 * S + 8, 0, 7); x.stroke(); } else for (let q = 1; q < p.me.length; q++) line(p.me[q - 1], p.me[q], G2C.bad, lw * 2.2);
  }
  const pos = $('#g2pos'); if (pos) { const t0 = V.t[0], t1 = V.t[V.t.length - 1]; pos.style.left = ((V.t[Math.max(0, Math.min(V.t.length - 1, k))] - t0) / (t1 - t0 || 1) * 100) + '%'; }
  let ph = ''; for (const [e, ei] of Object.entries(V.events).sort((a, b) => a[1] - b[1])) if (i >= ei) ph = V.event_ko[e];
  $('#g2info').textContent = `${ph || '준비'} · ${i - V.f0 + 1}/${V.t.length}장면${cl && cl[5] ? ' · 클럽 위치는 앞뒤 장면으로 추정(점선)' : ''}`;
}
function g2Gauge(p, w = 240) {
  if (p.value == null || p.lo == null) return '';
  const lo = p.lo, hi = p.hi, sp = (hi - lo) || 1, a = Math.min(lo - sp, p.value - sp * 0.2), b = Math.max(hi + sp, p.value + sp * 0.2), X = (v) => 8 + (v - a) / (b - a) * (w - 16);
  return `<svg class="g2gauge" viewBox="0 0 ${w} 46" width="${w}"><rect x="8" y="18" width="${w - 16}" height="8" rx="4" fill="rgba(255,255,255,.12)"/><rect x="${X(lo)}" y="18" width="${X(hi) - X(lo)}" height="8" rx="4" fill="rgba(0,230,255,.55)"/>
   <text x="${X(lo)}" y="42" font-size="10" fill="#9fd" text-anchor="middle">${lo}</text><text x="${X(hi)}" y="42" font-size="10" fill="#9fd" text-anchor="middle">${hi}</text>
   <circle cx="${X(p.value)}" cy="22" r="8" fill="#ff4d5e" stroke="#fff" stroke-width="2"/><text x="${X(p.value)}" y="10" font-size="12" font-weight="700" fill="#fff" text-anchor="middle">나 ${p.value}${esc(p.unit || '')}</text></svg>`;
}
function g2ShowBub(p) {
  const V = G2.vw.views[G2.vi], b = $('#g2bub'), st = $('.g2stage');
  G2.bub = p; g2Draw();
  b.innerHTML = `<div class="hd"><b>${p.n}</b><span>${esc(p.event_ko)} · ${esc(p.part_ko)}</span></div><h4>${esc(p.title)}</h4>${g2Gauge(p)}
   <div class="rowk"><em>문제</em><span>${esc((p.what || '').replace(/\(2D 추정\)/, ''))}</span></div>
   ${p.flow && p.flow.length > 1 ? `<div class="rowk"><em>흐름</em><span class="chips">${p.flow.map((f, q) => `<i class="${q === 0 ? 'r' : ''}">${esc(f.split('(')[0])}</i>`).join('<u>→</u>')}</span></div>` : ''}
   ${p.drill && p.drill.name ? `<div class="rowk"><em>연습</em><span><b>${esc(p.drill.name)}</b> · ${esc(p.drill.reps || '')}</span></div>` : ''}
   <div class="row"><button class="primary sm" id="g2go">계속 ▶</button><button class="sm" id="g2why">왜 생길까요?</button></div><p class="why hidden">${esc(p.why || '')}</p>`;
  b.classList.remove('hidden');
  // 몸을 가리지 않게: 기준점이 화면 왼쪽 절반이면 오른쪽에, 아니면 왼쪽에
  const sc = st.clientWidth / V.W, ax = p.anchor[0] * sc, ay = p.anchor[1] * sc;
  const right = ax < st.clientWidth / 2;
  b.style.left = right ? '' : '12px'; b.style.right = right ? '12px' : '';
  b.style.top = Math.max(8, Math.min(st.clientHeight - b.offsetHeight - 8, ay - b.offsetHeight / 2)) + 'px';
  // 꼬리(점선)
  let svg = st.querySelector('svg.tail'); if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'tail'); st.appendChild(svg); }
  const bx = right ? st.clientWidth - 12 - b.offsetWidth : 12 + b.offsetWidth, by = parseFloat(b.style.top) + 40;
  svg.innerHTML = `<line x1="${bx}" y1="${by}" x2="${ax}" y2="${ay}" stroke="#fff" stroke-width="2" stroke-dasharray="6 5"/><circle cx="${ax}" cy="${ay}" r="7" fill="#ff4d5e" stroke="#fff" stroke-width="2"/>`;
  $('#g2go').onclick = () => { g2HideBub(); $('#g2v').play(); };
  $('#g2why').onclick = () => b.querySelector('.why').classList.toggle('hidden');
}
function g2HideBub() { G2.bub = null; const b = $('#g2bub'); if (b) b.classList.add('hidden'); const t = document.querySelector('.g2stage svg.tail'); if (t) t.remove(); }

// ---------------------------------------------------------------- 여러 각도(근사 3D)
const G2CAMS = [['정면', 0, 8], ['후면', 180, 8], ['후방(타깃 뒤)', 90, 8], ['타깃 쪽', -90, 8], ['위에서', 0, 89], ['3/4', 40, 20]];
function g2Three() {
  const T = G2.vw.pose3d;
  $('#g2cams').innerHTML = G2CAMS.map(([n, y, p], i) => `<label><input type="radio" name="g2cam" value="${i}" ${i === 0 ? 'checked' : ''}>${n}</label>`).join('');
  $$('input[name=g2cam]').forEach((r) => r.onchange = () => { const c = G2CAMS[+r.value]; G2.yaw = c[1]; G2.pitch = c[2]; $('#g2yaw').value = c[1]; $('#g2pit').value = c[2]; g2Draw3(); });
  $('#g2yaw').oninput = (e) => { G2.yaw = +e.target.value; g2Draw3(); };
  $('#g2pit').oninput = (e) => { G2.pitch = +e.target.value; g2Draw3(); };
  $('#g2evr').oninput = (e) => { G2.ev = +e.target.value; g2Draw3(); };
  $('#g2evplay').onclick = () => {
    if (G2.evTimer) { clearInterval(G2.evTimer); G2.evTimer = null; $('#g2evplay').textContent = '▶ 단계 넘기기'; return; }
    $('#g2evplay').textContent = '⏸ 멈춤';
    G2.evTimer = setInterval(() => { G2.ev = (G2.ev + 0.04) % 7.001; $('#g2evr').value = G2.ev; g2Draw3(); }, 40);
  };
  // 드래그로 돌리기
  const c = $('#g2c3'); let dn = null;
  c.onpointerdown = (e) => { dn = [e.clientX, e.clientY, G2.yaw, G2.pitch]; c.setPointerCapture(e.pointerId); };
  c.onpointermove = (e) => { if (!dn) return; G2.yaw = ((dn[2] + (e.clientX - dn[0]) * 0.5 + 540) % 360) - 180; G2.pitch = Math.max(-10, Math.min(90, dn[3] + (e.clientY - dn[1]) * 0.3)); $('#g2yaw').value = G2.yaw; $('#g2pit').value = G2.pitch; g2Draw3(); };
  c.onpointerup = () => dn = null;
  const src = T.source.map((s) => s === 'face' ? '정면' : '후방').join('+');
  $('#g2note3').textContent = (T.source3d ? `내 3D는 ${T.source3d.endsWith('dtl') ? '후방' : '정면'} 영상 한 대에서 3D 몸 모델(탁구 정밀 모드와 같은 모델)로 읽은 자세입니다. 클럽 끝은 근사값입니다.`
    : `내 3D는 ${src} 영상의 같은 단계를 맞춰 만든 근사값입니다.` + (T.approx.includes('z') ? ' 후방 영상이 없어 앞뒤(공 쪽) 깊이는 이론 골격 값으로 채웠습니다 — 옆·위에서 본 모습은 참고만 하세요.' : '') + (T.approx.includes('x') ? ' 정면 영상이 없어 좌우 위치는 이론 골격 값으로 채웠습니다.' : '')) + ' 화면을 끌어 돌려 볼 수 있습니다.';
  g2Draw3();
}
function g2Draw3() {
  const T = G2.vw.pose3d, c = $('#g2c3'), x = c.getContext('2d'); if (!T) return;
  const W = c.width, H = c.height, E = T.events, f = Math.max(0, Math.min(7, G2.ev)), a = Math.floor(f), b = Math.min(7, a + 1), u = f - a;
  const lerp = (A, B) => { const o = {}; for (const n of T.joints) { const p = A[n], q = B[n]; if (p && q) o[n] = p.map((v, i) => v + (q[i] - v) * u); else if (p || q) o[n] = (p || q); } return o; };
  const me = lerp(T.me[E[a]] || {}, T.me[E[b]] || {}), id = lerp(T.ideal[E[a]] || {}, T.ideal[E[b]] || {});
  const fl = G2.vw.flip ? -1 : 1, ya = G2.yaw * Math.PI / 180, pi = G2.pitch * Math.PI / 180;
  const sc = H * 0.62, cx = W / 2;
  const P0 = (p) => { const X = p[0] * fl, Y = p[1], Z = p[2]; const sx = X * Math.cos(ya) + Z * Math.sin(ya), d = -X * Math.sin(ya) + Z * Math.cos(ya); return [sx, Y * Math.cos(pi) - d * Math.sin(pi), d]; };
  // 어느 각도든 몸 전체가 화면 가운데 오도록(두 골격 + 발밑을 감싸는 상자 기준)
  const all = [...Object.values(me), ...Object.values(id), [0, 0, 0], [0, 0, 0.45]].map(P0);
  const mx = (Math.min(...all.map((q) => q[0])) + Math.max(...all.map((q) => q[0]))) / 2, my = (Math.min(...all.map((q) => q[1])) + Math.max(...all.map((q) => q[1]))) / 2;
  const P = (p) => { const q = P0(p); return [cx + (q[0] - mx) * sc, H * 0.52 - (q[1] - my) * sc, q[2]]; };
  x.clearRect(0, 0, W, H);
  const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0d1f18'); bg.addColorStop(1, '#07120d'); x.fillStyle = bg; x.fillRect(0, 0, W, H);
  // 바닥 격자 + 목표 방향 화살표
  x.strokeStyle = 'rgba(255,255,255,.07)'; x.lineWidth = 1;
  for (let g = -0.6; g <= 0.61; g += 0.2) { let p = P([g * fl, 0, -0.6]), q = P([g * fl, 0, 0.8]); x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.stroke(); p = P([-0.6 * fl, 0, g + 0.1]); q = P([0.6 * fl, 0, g + 0.1]); x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.stroke(); }
  const t0 = P([0, 0, 0.55]), t1 = P([0.5, 0, 0.55]); x.strokeStyle = '#ffd640'; x.lineWidth = 2; x.beginPath(); x.moveTo(t0[0], t0[1]); x.lineTo(t1[0], t1[1]); x.stroke();
  x.fillStyle = '#ffd640'; x.font = '13px sans-serif'; x.fillText('목표 →', t1[0] + 6, t1[1] + 4);
  const bl = P([0.03, 0, 0.42]); x.fillStyle = '#fff'; x.beginPath(); x.arc(bl[0], bl[1], 4, 0, 7); x.fill();
  const draw = (J, col, w, al) => {
    x.globalAlpha = al; x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round';
    for (const [p, q] of T.edges) { if (!J[p] || !J[q]) continue; const A = P(J[p]), B = P(J[q]); x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke(); }
    if (J.head) { const h = P(J.head); x.beginPath(); x.arc(h[0], h[1], 0.055 * sc, 0, 7); x.stroke(); }
    if (J.clubhead) { const h = P(J.clubhead); x.fillStyle = col; x.beginPath(); x.arc(h[0], h[1], 6, 0, 7); x.fill(); }
    x.globalAlpha = 1;
  };
  draw(id, G2C.ideal, 4, 0.85); draw(me, G2C.me, 4, 1);
  x.fillStyle = '#fff'; x.font = 'bold 18px sans-serif';
  x.fillText((T.event_ko[E[Math.round(f)]] || '') + ` · 각도 ${Math.round(G2.yaw)}°`, 16, 28);
  x.font = '13px sans-serif'; x.fillStyle = G2C.ideal; x.fillText('━ 이론(클럽 포함)', 16, 50); x.fillStyle = '#fff'; x.fillText('━ 나', 140, 50);
}

// ---------------------------------------------------------------- 레슨 포인트 도식 템플릿
function g2Lessons(root, d) {
  const r = d.report; if (!r.lessons || !r.lessons.length) return;
  const cards = $$('.card.lesson', root); if (!cards.length) return;
  const h = [...root.querySelectorAll('h3')].find((x) => x.textContent.startsWith('오늘의 레슨 포인트'));
  const bar = document.createElement('div'); bar.className = 'rowsb g2tplbar';
  bar.innerHTML = `<h3>오늘의 레슨 포인트 <small class="muted">근본 원인부터 ${r.lessons.length}개</small></h3><div class="pills">${[['diagram', '📊 도식형'], ['slide', '🖥 슬라이드형'], ['text', '📝 글']].map(([k, n]) => `<label><input type="radio" name="g2tpl" value="${k}" ${G2.tpl === k ? 'checked' : ''}>${n}</label>`).join('')}</div>`;
  h.replaceWith(bar);
  const wrap = document.createElement('div'); wrap.id = 'g2less'; cards[0].before(wrap);
  G2.textCards = cards.map((c) => c.outerHTML);
  cards.forEach((c) => c.remove());
  $$('input[name=g2tpl]').forEach((x) => x.onchange = () => { G2.tpl = x.value; localStorage.setItem('g2tpl', x.value); g2LessonBody(d); });
  g2LessonBody(d);
}
function g2LessonBody(d) {
  const r = d.report, w = $('#g2less'), rows = Object.fromEntries(r.table.map((t) => [t.key, t]));
  if (G2.tpl === 'text') { w.innerHTML = G2.textCards.join(''); $$('[data-gviz]', w).forEach((b) => b.onclick = guard(async () => handleJob(await gApi({ action: 'viz', session: d.session.id })))); return; }
  const card = (L, i) => {
    const t = rows[L.key] || {}, sev = Math.round((L.sev || 0) * 100);
    const flow = (L.flow && L.flow.length ? L.flow : [{ name: L.name, phase: L.phase }]);
    const ball = (L.effect || '').replace('공에 나타나기 쉬운 결과: ', '').split('.')[0];
    return `<div class="g2l ${L.root ? 'root' : ''}">
      <div class="g2lh"><span class="num">${i + 1}</span><div><h4>${esc(L.name)}</h4><small>${esc(L.phase)} · ${L.view === 'face' ? '정면' : L.view === 'dtl' ? '후방' : '공통'}${L.root ? ' · <b class="rt">근본 원인</b>' : ''}</small></div>
        <div class="sev" title="중요도"><i style="width:${sev}%"></i></div></div>
      <div class="g2lgrid">
        <section><h5>① 나 vs 기준</h5>${g2Gauge({ value: t.value, lo: t.lo, hi: t.hi, unit: t.unit }, 260) || '<p class="muted">수치 없음</p>'}<p class="small">${esc(t.name || '')}</p></section>
        <section><h5>② 원인 흐름</h5><div class="g2flow">${flow.map((f, q) => `<div class="node ${q === 0 ? 'r' : ''} ${f.name === L.name ? 'me' : ''}"><small>${esc(f.phase)}</small>${esc(f.name.split('(')[0])}</div>`).join('<div class="arr">↓</div>')}<div class="arr">↓</div><div class="node ball"><small>공</small>${esc(ball)}</div></div></section>
        <section><h5>③ 이렇게 연습</h5><ol class="g2steps">${L.drills.map((x) => `<li><b>${esc(x.name)}</b><span>${esc(x.how)}</span><em>${esc(x.reps)}</em></li>`).join('')}</ol></section>
      </div>
      <details><summary>왜 문제인가 · 자세히</summary><p>${esc(L.what)}</p><p>${esc(L.why)}</p><p class="muted">${esc(L.chain)}</p></details>
      ${g2Learned(L.learned)}
      ${gVizBlock(L, d)}
      <div class="row"><button class="sm" data-g2jump="${esc(L.id)}">🎥 플레이어에서 이 장면 보기</button></div></div>`;
  };
  if (G2.tpl === 'slide') {
    const n = r.lessons.length; G2.slide = Math.min(G2.slide, n - 1);
    w.innerHTML = `<div class="g2slide">${card(r.lessons[G2.slide], G2.slide)}<div class="row rowsb"><button class="sm" id="g2prev" ${G2.slide === 0 ? 'disabled' : ''}>◀ 이전</button><span class="dots">${r.lessons.map((_, q) => `<i class="${q === G2.slide ? 'on' : ''}" data-q="${q}"></i>`).join('')}</span><button class="sm" id="g2next" ${G2.slide >= n - 1 ? 'disabled' : ''}>다음 ▶</button></div></div>`;
    $('#g2prev').onclick = () => { G2.slide--; g2LessonBody(d); }; $('#g2next').onclick = () => { G2.slide++; g2LessonBody(d); };
    $$('.dots i', w).forEach((e) => e.onclick = () => { G2.slide = +e.dataset.q; g2LessonBody(d); });
  } else w.innerHTML = r.lessons.map(card).join('');
  $$('[data-gviz]', w).forEach((b) => b.onclick = guard(async () => handleJob(await gApi({ action: 'viz', session: d.session.id }))));
  $$('[data-g2jump]', w).forEach((b) => b.onclick = () => {
    if (!G2.vw) return;
    const vi = G2.vw.views.findIndex((V) => V.pauses.some((p) => p.id === b.dataset.g2jump));
    if (vi < 0) { snack('이 레슨 포인트는 분석한 영상 방향에서 보이지 않습니다.', true); return; }
    if (vi !== G2.vi) { G2.vi = vi; const rr = $(`input[name=g2vt][value="${vi}"]`); if (rr) rr.checked = true; g2SetView(); }
    const p = G2.vw.views[vi].pauses.find((p) => p.id === b.dataset.g2jump);
    $('#g2player').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => { $('#g2v').pause(); g2Seek(p.i); setTimeout(() => g2ShowBub(p), 150); }, 400);
  });
}

// ---------------------------------------------------------------- 필드 기록
async function g2Field() {
  const el = $('#gp-field');
  const r = await gApi({ action: 'rounds' });
  G2.rd = r;
  const st = r.stats || {}, P = (v, u = '%') => v == null ? '-' : (Math.round(v * 10) / 10) + u;
  el.innerHTML = `
  <div class="card"><div class="rowsb"><h3>⛳ 필드 기록 <small class="muted">${esc((G.prof || {}).name || '')} · 라운드 ${r.rounds.length}개</small></h3><div class="row"><button class="primary" id="g2rnew">＋ 라운드 기록</button><button class="sm" data-goto="records">📈 기록 보관함에서 변화 보기</button></div></div>
   <div class="kpi">${[['평균 스코어', st.avg_score, ''], ['페어웨이 적중', st.fir, '%'], ['그린 적중(GIR)', st.gir, '%'], ['평균 퍼트', st.putts, ''], ['스크램블링', st.scramble, '%'], ['라운드당 벌타', st.penalties, '']].map(([n, v, u]) => `<div><b>${P(v, u)}</b><small>${n}</small></div>`).join('')}</div>
   ${st.sg ? `<h4>스트로크 게인드(근사, PGA 투어 평균 대비) <small class="muted">음수 = 투어 평균보다 잃은 타수/라운드</small></h4><div class="g2sg">${[['티샷', 'ott'], ['어프로치', 'app'], ['숏게임', 'arg'], ['퍼팅', 'putt']].map(([n, k]) => g2SGBar(n, st.sg[k])).join('')}</div>
   <p class="note">${esc(st.sg.note || '')}</p>` : '<p class="note">홀별로 티샷 결과·그린 적중·퍼트 수를 넣으면 페어웨이·그린 적중률과 스트로크 게인드(근사)를 계산합니다.</p>'}</div>
  <div class="grid2">
   <div class="card"><h3>골프장별</h3>${g2Tbl(st.by_course, ['골프장', '라운드', '평균', '최고'], (x) => [x.name, x.n, P(x.avg, ''), x.best])}</div>
   <div class="card"><h3>날씨별</h3>${g2Tbl(st.by_weather, ['조건', '라운드', '평균 스코어', 'GIR'], (x) => [x.name, x.n, P(x.avg, ''), P(x.gir)])}</div>
   <div class="card"><h3>클럽별(티샷·세컨드)</h3>${g2Tbl(st.by_club, ['클럽', '샷', '페어웨이·그린 적중', '평균 남은 거리'], (x) => [x.name, x.n, P(x.hit), x.left == null ? '-' : Math.round(x.left) + 'm'])}</div>
   <div class="card g2wide"><h3>최근 라운드</h3><div class="g2rlist">${r.rounds.slice().reverse().map((x) => `<div class="g2r"><div><b>${esc(x.date)} · ${esc(x.course)}</b><small class="muted">${esc(x.weather_text || '')} · 파 ${x.par_total || '-'}</small></div><b class="sc">${x.score_total ?? '-'}</b><span>${x.score_total && x.par_total ? (x.score_total - x.par_total > 0 ? '+' : '') + (x.score_total - x.par_total) : ''}</span><button class="ghost sm" data-redit="${esc(x.id)}">고치기</button><button class="ghost sm" data-rdel="${esc(x.id)}">지우기</button></div>`).join('') || '<p class="muted">아직 없습니다.</p>'}</div></div>
  </div>
  <div class="card hidden" id="g2rform"></div>`;
  $('#g2rnew').onclick = () => g2RoundForm(null);
  $$('[data-redit]', el).forEach((b) => b.onclick = () => g2RoundForm(r.rounds.find((x) => x.id === b.dataset.redit)));
  $$('[data-rdel]', el).forEach((b) => b.onclick = guard(async () => { if (!confirm('이 라운드 기록을 지울까요?')) return; await gApi({ action: 'round_del', id: b.dataset.rdel }); g2Field(); }));
}
function g2SGBar(n, v) {
  if (v == null) return `<div class="sgb"><span>${n}</span><div class="t"></div><b class="muted">-</b></div>`;
  const w = Math.min(50, Math.abs(v) / 4 * 50);
  return `<div class="sgb"><span>${n}</span><div class="t"><i style="${v < 0 ? `right:50%;width:${w}%;background:var(--bad)` : `left:50%;width:${w}%;background:var(--ok)`}"></i></div><b>${v > 0 ? '+' : ''}${v.toFixed(2)}</b></div>`;
}
function g2Tbl(list, hd, f) {
  if (!list || !list.length) return '<p class="muted">기록이 쌓이면 보여 줍니다.</p>';
  return `<table class="gm"><tr>${hd.map((h) => `<th>${h}</th>`).join('')}</tr>${list.map((x) => `<tr>${f(x).map((v) => `<td>${esc(String(v ?? '-'))}</td>`).join('')}</tr>`).join('')}</table>`;
}
function g2RoundForm(rd) {
  const f = $('#g2rform'), O = G2.rd.options || {}, courses = G2.rd.courses || [];
  const clubs = ((G.prof || {}).clubs || []).map((c) => c.club).filter(Boolean);
  const CL = clubs.length ? clubs : ['D', '3W', 'UT', '5I', '7I', '9I', 'PW', 'SW', 'PT'];
  rd = rd || { id: '', date: new Date().toISOString().slice(0, 10), course: '', tee: '', holes: Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4 })), weather: {} };
  const H = rd.holes;
  const sel = (name, val, opts) => `<select data-h="${name}">${opts.map(([v, n]) => `<option value="${v}" ${String(val ?? '') === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  f.classList.remove('hidden');
  f.innerHTML = `<div class="rowsb"><h3>${rd.id ? '라운드 고치기' : '새 라운드'}</h3><button class="ghost sm" id="g2rclose">닫기</button></div>
   <div class="grid4"><label class="gfield"><b class="req">날짜</b><input type="date" id="rDate" value="${esc(rd.date)}"></label>
    <label class="gfield"><b class="req">골프장</b><input id="rCourse" list="rCourses" value="${esc(rd.course)}" placeholder="예: 레이크사이드 CC"><datalist id="rCourses">${courses.map((c) => `<option value="${esc(c.name)}">`).join('')}</datalist></label>
    <label class="gfield"><b>코스·티</b><input id="rTee" value="${esc(rd.tee || '')}" placeholder="예: 동코스 / 화이트티"></label>
    <label class="gfield"><b>시작 시각</b><input type="time" id="rTime" value="${esc(rd.time || '08:00')}"></label></div>
   <div class="grid4" style="margin-top:8px">
    <label class="gfield"><b>날씨</b>${sel('w_sky', (rd.weather || {}).sky, [['', '-'], ['맑음', '맑음'], ['흐림', '흐림'], ['비', '비'], ['눈', '눈']]).replace('data-h', 'id="rSky" data-x')}</label>
    <label class="gfield"><b>기온(℃)</b><input id="rTemp" type="number" value="${(rd.weather || {}).temp ?? ''}"></label>
    <label class="gfield"><b>바람(m/s)</b><input id="rWind" type="number" step="0.1" value="${(rd.weather || {}).wind ?? ''}"></label>
    <label class="gfield"><b>그린 빠르기</b>${sel('g', (rd.weather || {}).green, [['', '-'], ['느림', '느림'], ['보통', '보통'], ['빠름', '빠름']]).replace('data-h', 'id="rGreen" data-x')}</label></div>
   <div class="row" style="margin:6px 0"><button class="sm" id="rWx">🌤 날씨 자동 채우기(Open-Meteo, 무료)</button><small class="muted" id="rWxMsg">골프장 이름으로 위치를 찾아 그날 기온·바람을 넣습니다(인터넷 필요).</small></div>
   <div class="g2holes"><table class="gm g2ht"><tr><th>홀</th><th>파</th><th>거리(m)</th><th>타수</th><th>퍼트</th><th>티 클럽</th><th>티샷</th><th>그린 적중</th><th>세컨드 클럽</th><th>남은 거리(m)</th><th>첫 퍼트(m)</th><th>벌타</th><th>모래</th></tr>
    ${H.map((h, i) => `<tr data-i="${i}"><td>${h.n}</td><td>${sel('par', h.par, [[3, 3], [4, 4], [5, 5]])}</td><td><input data-h="length" type="number" value="${h.length ?? ''}" placeholder="선택"></td><td><input data-h="score" type="number" min="1" max="15" value="${h.score ?? ''}"></td><td><input data-h="putts" type="number" min="0" max="6" value="${h.putts ?? ''}"></td>
      <td>${sel('tee_club', h.tee_club, [['', '-'], ...CL.map((c) => [c, c])])}</td><td>${sel('fw', h.fw, [['', '-'], ['hit', '페어웨이'], ['left', '왼쪽'], ['right', '오른쪽'], ['short', '짧음'], ['ob', 'OB·해저드']])}</td>
      <td>${sel('gir', h.gir, [['', '자동'], ['1', '예'], ['0', '아니오']])}</td><td>${sel('app_club', h.app_club, [['', '-'], ...CL.map((c) => [c, c])])}</td><td><input data-h="app_dist" type="number" value="${h.app_dist ?? ''}"></td><td><input data-h="putt1" type="number" step="0.5" value="${h.putt1 ?? ''}"></td><td><input data-h="pen" type="number" min="0" value="${h.pen ?? ''}"></td><td>${sel('sand', h.sand, [['', '-'], ['1', '예']])}</td></tr>`).join('')}</table></div>
   <p class="note">빈 칸은 계산에서 빠집니다. 그린 적중은 비우면 '타수 - 퍼트 ≤ 파 - 2'로 자동 판단합니다. 파 3은 티샷 페어웨이 대신 그린 적중으로 봅니다.</p>
   <div class="row"><button class="primary" id="rSave">저장</button></div>`;
  f.scrollIntoView({ behavior: 'smooth' });
  $('#g2rclose').onclick = () => f.classList.add('hidden');
  $('#rCourse').onchange = () => {      // 같은 골프장을 다시 고르면 홀별 파·거리 채우기
    const c = courses.find((x) => x.name === $('#rCourse').value.trim()); if (!c || rd.id) return;
    $$('.g2ht tr[data-i]').forEach((tr, i) => { const p = tr.querySelector('[data-h=par]'), l = tr.querySelector('[data-h=length]'); if (c.pars[i] != null) p.value = c.pars[i]; if (c.lengths && c.lengths[i] != null) l.value = c.lengths[i]; });
  };
  $('#rWx').onclick = guard(async () => {
    $('#rWxMsg').textContent = '찾는 중…';
    const w = await gApi({ action: 'weather', course: $('#rCourse').value, date: $('#rDate').value, time: $('#rTime').value });
    if (w.temp != null) $('#rTemp').value = w.temp; if (w.wind != null) $('#rWind').value = w.wind; if (w.sky) $('#rSky').value = w.sky;
    $('#rWxMsg').textContent = w.msg || '';
  });
  $('#rSave').onclick = guard(async () => {
    const holes = $$('.g2ht tr[data-i]').map((tr) => { const o = { n: +tr.children[0].textContent }; $$('[data-h]', tr).forEach((e) => { const v = e.value; o[e.dataset.h] = v === '' ? null : (isNaN(+v) || ['tee_club', 'app_club', 'fw'].includes(e.dataset.h) ? v : +v); }); return o; });
    const body = { id: rd.id, date: $('#rDate').value, course: $('#rCourse').value.trim(), tee: $('#rTee').value, time: $('#rTime').value,
      weather: { sky: $('#rSky').value, temp: $('#rTemp').value === '' ? null : +$('#rTemp').value, wind: $('#rWind').value === '' ? null : +$('#rWind').value, green: $('#rGreen').value }, holes };
    if (!body.course) { snack('골프장 이름을 넣어 주세요.', true); return; }
    await gApi({ action: 'round_save', round: body }); snack('저장했습니다.'); g2Field();
  });
}

// 정기 조사로 학습한 최신 이론·참고 영상(theory_updates/golf, '이론 업데이트 · 학습' 화면에서 켜고 끔)
function g2Learned(ln) {
  if (!ln || !((ln.tips || []).length + (ln.videos || []).length)) return '';
  const link = (t, u) => (String(u || '').startsWith('https://') ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : esc(t));
  return `<div class="g2learn"><h5>📚 최신 이론 · 참고 영상</h5>${(ln.tips || []).map((t) => `<p>${esc(t.ko)}${t.ref_short ? ` <small class="muted">근거: ${link(t.ref_short, t.ref_url)}</small>` : ''}</p>`).join('')}
    ${(ln.videos || []).length ? `<ul>${ln.videos.map((v) => `<li>▶ ${link(v.title, v.url)} <small class="muted">${esc([v.channel, v.length].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>` : ''}</div>`;
}

// ---------------------------------------------------------------- v1.2 3D 팔·손목(탁구 정밀 모드와 같은 몸 모델, PC에서만)
function g2Body3d(list) {
  const all = (list || []).filter((a) => a.body3d), vs = all.filter((a) => a.body3d.ok);
  if (!all.length) return '';
  const VK = { face: '정면', dtl: '후방' }, EV = [['address', '어드레스'], ['top', '탑'], ['impact', '임팩트']];
  const fail = all.filter((a) => !a.body3d.ok).map((a) => `<p class="note">${esc(VK[a.view] || a.view)}: 3D 몸을 풀지 못했습니다(${esc(a.body3d.why || '')}). 2D 분석 결과는 그대로입니다.</p>`).join('');
  if (!vs.length) return `<div class="card" id="g2b3"><h3>🦴 3D 팔·손목</h3>${fail}</div>`;
  const val = (a, e, k) => { const s = (a.body3d.swings || [])[0] || {}; return (s[e] || {})[k]; };
  // 영상이 둘이면 평균, 둘이 20° 넘게 다르면 ⚠(카메라 한 대로 깊이를 추정해 생기는 차이)
  const atLim = (e, k) => vs.some((a) => [e, 'address'].some((ee) => (((((a.body3d.swings || [])[0] || {})[ee] || {}).lim) || []).includes(k)));
  const cell = (f, e, k) => { const xs = vs.map(f).filter((x) => x != null && isFinite(x)); if (!xs.length) return '-';
    const m = xs.reduce((p, q) => p + q, 0) / xs.length, bad = xs.length > 1 && Math.max(...xs) - Math.min(...xs) > 20, lim = atLim(e, k);
    const why = [bad ? '정면·후방 값 ' + xs.map((x) => Math.round(x) + '°').join(' / ') + ' — 차이가 큼' : '', lim ? '가동 범위 끝에 걸린 값(영상만으로 정해지지 않음)' : ''].filter(Boolean).join(' · ');
    return `<b${why ? ' class="g2warn" title="' + why + '"' : ''}>${Math.round(m)}°${why ? ' ⚠' : ''}</b>`; };
  const d = (k, sign = 1) => (e) => (a) => { const x = val(a, e, k), x0 = val(a, 'address', k); return x == null || x0 == null ? null : sign * (x - x0); };
  const raw = (k) => (e) => (a) => val(a, e, k);
  const rows = [
    ['앞팔 손목 젖힘 변화(어드레스 대비, +더 젖힘/커핑)', d('lead_wrist_flex', -1), 'lead_wrist_flex', '투어 선수: 탑은 어드레스와 비슷하거나 덜 젖힘, 임팩트는 어드레스보다 평평(덜 젖힘)'],
    ['앞팔 손목 코킹 변화(어드레스 대비)', d('lead_wrist_dev'), 'lead_wrist_dev', '투어 선수: 탑까지 보통 20~40° 더함'],
    ['앞팔 아래팔 돌림(+뒤침 / -엎침)', raw('lead_forearm'), 'lead_forearm', '탑에서 많이 뒤침(+)이면 페이스가 열리기 쉬움'],
    ['앞팔 팔꿈치 굽힘', raw('lead_elbow'), 'lead_elbow', '작을수록 곧게 편 팔'],
    ['뒷팔 팔꿈치 굽힘', raw('trail_elbow'), 'trail_elbow', '탑에서 흔히 약 90° 안팎'],
  ];
  return `<div class="card" id="g2b3"><h3>🦴 3D 팔·손목 <small class="muted">탁구 정밀 모드와 같은 3D 몸 모델(PC 전용) · ${vs.map((a) => VK[a.view] || a.view).join('+')} 영상</small></h3>
    <table class="g2b3"><tr><th></th>${EV.map(([, k]) => `<th>${k}</th>`).join('')}<th>참고</th></tr>
      ${rows.map(([k, f, key, r]) => `<tr><td>${esc(k)}</td>${EV.map(([e]) => `<td>${e === 'address' && k.includes('변화') ? '<span class="muted">기준</span>' : cell(f(e), e, key)}</td>`).join('')}<td class="muted">${esc(r)}</td></tr>`).join('')}</table>
    ${fail}
    <p class="note">손목·아래팔·어깨 비틀림을 클럽 방향과 함께 스윙 전체에서 한 번에 맞춘 값입니다. 카메라 한 대로 깊이를 추정해 참고용이며, ⚠는 정면·후방 값이 20° 넘게 다르거나 관절 가동 범위 끝에 걸려 믿기 어려운 칸입니다(칸에 마우스를 올리면 이유). 빠른 다운스윙은 흐림 때문에 오차가 커지고, 60fps 이상으로 찍으면 더 정확해집니다. 참고 범위: HackMotion 투어 선수 손목 자료.</p></div>`;
}
