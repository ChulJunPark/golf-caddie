// 휴대폰에 맞게 바꾸는 화면: 영상 고르기·구간, 영상 만들기·저장, 점수 기록, 첫 실행. 나머지는 PC 화면(golf.js·golf2.js) 그대로.
GSTEPS.splice(GSTEPS.findIndex((x) => x[0] === 'field'), 1); GSTEPS[1][1] = '영상'; GSTEPS[2][1] = '레슨'; GSTEPS[3][1] = '만들기'; // 필드 기록은 캐디 앱의 라운드 기록이 맡는다
const ls = (k, d) => localStorage.getItem('gs_' + k) ?? d, keep = (k, v) => localStorage.setItem('gs_' + k, v), sec = (t) => t.toFixed(1) + '초';

// ---------------------------------------------------------------- 1. 골퍼 정보: 캐디 앱에 있는 클럽 거리·핸디캡을 미리 채운다
const _prof = gRenderProfile;
gRenderProfile = function () {
  _prof(); if (G.prof) return; let c; try { c = JSON.parse(localStorage.getItem('sascaddie_prof') || '{}'); } catch { return; } if (!c || !Object.keys(c).length) return;
  for (const [k, v] of [['hand', c.hand], ['gender', c.gender], ['handicap', c.hcp], ['years', c.years]]) if (v != null && v !== '') $('#gp_' + k).value = v; $$('#gp_miss input').forEach((i) => i.checked = (c.miss || []).includes(i.value));
  for (const q of c.clubs || []) { if (!q.carry) continue; const row = () => $$('#gClubRows tr').find((t) => $('[data-c=club]', t).value === q.club); if (!row()) { $('#gAddClub').click(); $$('#gClubRows [data-c=club]').at(-1).value = q.club; } const t = row(); if (t) { $('[data-c=carry]', t).value = q.carry; if (q.total) $('[data-c=total]', t).value = q.total; } }
  $('#gp-profile .note').insertAdjacentHTML('beforebegin', '<p class="tip">골프 캐디에 있던 클럽 거리와 핸디캡을 채워 두었습니다. 이름·키·지역만 더 넣어 주세요.</p>');
};

// ---------------------------------------------------------------- 2. 영상
async function addVideo(file) {
  if (file.size > 1.5e9) throw new Error('영상이 너무 큽니다. 사진 앱에서 스윙 앞뒤만 남기고 잘라서 넣어 주세요.');
  const sid = G.sid, box = $('#gBusy'), DB = await DBP; box.classList.remove('hidden'); box.textContent = '스윙 자리를 찾는 중…';
  try {
    const o = await eyes({ find: file }, (t, f) => { box.textContent = `${t} ${Math.round(f * 100)}%`; }); if (o.dur <= 6) { o.a = 0; o.b = o.dur; }
    const path = await ask({ video: { name: `${sid}_${Date.now().toString(36)}.mp4`, info: {} } }); await DB.put('src:' + path, file); await DB.put('inf:' + path, { ...o, name: file.name });
    await gApi({ action: 'add_video', session: sid, path }); await sweep(); await gLoad();
  } catch (e) { throw /quota/i.test(e.name + e.message) ? new Error('폰 저장 공간이 모자랍니다. 예전 스윙 기록을 지우거나 영상을 짧게 잘라 주세요.') : e; } finally { gRenderVideo(); }
}
gRenderVideo = async function () {
  const DB = await DBP, ss = await gApi({ action: 'sessions' }), d = G.data && G.data.session, clubs = G.opt.clubs.filter((c) => c[0] !== 'PT'), I = {}; if (d) for (const v of d.videos) I[v.key] = await DB.get('inf:' + v.path) || { a: 0, b: 0, dur: 0, fps: 30, name: v.name };
  const crash = ls('busy'); if (crash) { localStorage.removeItem('gs_busy'); keep('model', 'fast'); }
  const model = ls('model', 'precise'), all = ls('all', '0') === '1', every = (f) => !all && f > 40 ? 2 : 1, frames = Object.values(I).reduce((n, f) => n + (f.b - f.a) * f.fps / every(f.fps), 0), ms = +ls('ms_' + model, 0), hint = frames ? `관절을 찾을 장면 약 ${Math.round(frames)}장` + (ms ? `, 지난번 속도로 약 ${Math.max(1, Math.round(frames * ms / 60000))}분` : '') : '';
  $('#gp-video').innerHTML = `${crash ? '<div class="gate">지난번 분석 중에 앱이 닫혔습니다. 메모리를 덜 쓰는 "빠르게" 모델로 바꿔 두었습니다.</div>' : ''}
  ${ss.sessions.length ? `<div class="card slim"><div class="rowsb"><select id="gSess" aria-label="스윙 기록">${ss.sessions.map((s) => `<option value="${s.id}" ${s.id === G.sid ? 'selected' : ''}>${esc(s.date)} · ${esc(s.title)} · ${esc(s.club)}${s.analyzed ? ' ✓' : ''}</option>`).join('')}</select><button id="gNew">새 기록</button></div></div>` : ''}
  ${d ? `<div class="card"><h3>스윙 영상</h3><p class="note">정면과 후방 영상을 하나씩, 또는 하나만 넣어도 됩니다. 어드레스부터 피니시까지 몸 전체와 클럽이 보여야 합니다. 슬로 모션(120·240fps)으로 찍으면 클럽을 더 잘 찾습니다.</p>
    ${d.videos.map((v) => { const f = I[v.key]; return `<div class="vslot" data-v="${v.key}"><div class="rowsb"><b class="fn">${esc(f.name)}</b><button class="ghost sm" data-rmv="${v.key}">빼기</button></div><video src="${gM(`/media/golf_src?s=${d.id}&k=${v.key}`)}" playsinline muted preload="auto" controls></video>
      ${f.dur > 1.5 ? `<div class="trim"><label><b>시작</b><input type="range" data-t="a" min="0" max="${f.dur}" step="0.05" value="${f.a}"><output>${sec(f.a)}</output></label><label><b>끝</b><input type="range" data-t="b" min="0" max="${f.dur}" step="0.05" value="${f.b}"><output>${sec(f.b)}</output></label></div><p class="note">${Math.round(f.fps)}fps · 스윙 한 번만 들어가게 맞춰 주세요(5초 안팎).</p>` : ''}
      <label class="gfield"><b>촬영 방향</b><select data-view="${v.key}">${[['auto', '자동 판단'], ['face', '정면(골퍼 앞)'], ['dtl', '후방(목표 반대쪽)']].map(([k, n]) => `<option value="${k}" ${v.view === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>`; }).join('')}
    ${d.videos.length < 2 ? `<label class="pick ${d.videos.length ? 'more' : ''}">${d.videos.length ? '다른 방향 영상 더 넣기' : '스윙 영상 고르기·찍기'}<input type="file" id="gPick" accept="video/*"></label>` : ''}<p id="gBusy" class="tip hidden" role="status"></p></div>
  <div class="card"><div class="grid2"><label class="gfield"><b>영상 속 클럽</b><select id="gClub">${clubs.map(([k, n]) => `<option value="${k}" ${d.club === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label class="gfield"><b>날짜</b><input id="gDate" type="date" value="${esc(d.date)}"></label></div>
    <label class="gfield"><b>제목</b><input id="gTitle" value="${esc(d.title)}"></label>
    <label class="gfield"><b>관절 모델</b><select id="gModel"><option value="precise">정밀(PC 기본과 같음, 처음 115MB 받기)</option><option value="fast" ${model === 'fast' ? 'selected' : ''}>빠르게(PC의 빠르게와 같음, 65MB)</option></select></label>
    <label class="chk"><input type="checkbox" id="gAll" ${all ? 'checked' : ''}><span>모든 장면 보기 <small>끄면 PC처럼 40fps 넘는 영상은 한 장씩 건너뜁니다</small></span></label>
    <details><summary>스크린 골프 숫자 넣기(선택)</summary><p class="note">넣으면 구질을 계산해 원인 분석에 같이 씁니다. 클럽 패스·페이스 각은 오른손잡이 기준으로 +가 오른쪽입니다.</p><div class="grid4">${[['path', '클럽 패스(°)'], ['face', '페이스 각(°)'], ['ball_speed', '볼 스피드(m/s)'], ['launch', '발사각(°)'], ['spin', '백스핀(rpm)'], ['side_spin', '사이드 스핀(rpm)'], ['carry', '캐리(m)']].map(([k, n]) => `<label class="gfield"><b>${n}</b><input data-fl="${k}" type="number" step="any" value="${(d.flight || {})[k] ?? ''}"></label>`).join('')}</div></details></div>
  <div class="act">${hint ? `<p class="note">${hint}. 분석하는 동안 화면을 켜 두세요.</p>` : ''}<button class="primary big" id="gAnalyze" ${d.videos.length ? '' : 'disabled'}>${G.data.report ? '다시 분석하기' : '분석 시작'}</button></div>
  <button class="ghost danger" id="gDelS">이 스윙 기록 지우기</button>` : ''}`;
  if ($('#gSess')) { $('#gSess').onchange = guard(async (e) => { G.sid = e.target.value; await gLoad(); gShow(); }); $('#gNew').onclick = guard(newSwing); }
  if (!d) return newSwing();
  const meta = guard(async () => { const fl = {}; $$('[data-fl]').forEach((i) => { if (i.value !== '') fl[i.dataset.fl] = +i.value; }); const views = {}; $$('#gp-video [data-view]').forEach((s) => views[s.dataset.view] = s.value); await gApi({ action: 'meta', session: G.sid, title: $('#gTitle').value, club: $('#gClub').value, date: $('#gDate').value, flight: Object.keys(fl).length ? fl : null, views }); await gLoad(); });
  $$('#gTitle,#gClub,#gDate,[data-fl],#gp-video [data-view]').forEach((e) => e.onchange = meta);
  $$('.vslot[data-v]').forEach((w) => { const v = d.videos.find((x) => x.key === w.dataset.v), f = I[v.key], vd = $('video', w); vd.onloadedmetadata = () => { vd.currentTime = f.a + 0.01; }; $$('[data-t]', w).forEach((r) => { r.oninput = () => { f[r.dataset.t] = +r.value; if (f.b - f.a < 1) { if (r.dataset.t === 'a') f.a = Math.max(0, f.b - 1); else f.b = Math.min(f.dur, f.a + 1); r.value = f[r.dataset.t]; } r.nextElementSibling.value = sec(f[r.dataset.t]); vd.pause(); vd.currentTime = f[r.dataset.t]; }; r.onchange = guard(async () => { await DB.put('inf:' + v.path, f); gRenderVideo(); }); }); });
  $$('[data-rmv]').forEach((b) => b.onclick = guard(async () => { await gApi({ action: 'remove_video', session: G.sid, key: b.dataset.rmv }); await gLoad(); gRenderVideo(); }));
  if ($('#gPick')) $('#gPick').onchange = guard(async (e) => { const f = e.target.files[0]; if (f) await addVideo(f); });
  $('#gModel').onchange = (e) => { keep('model', e.target.value); gRenderVideo(); }; $('#gAll').onchange = (e) => { keep('all', e.target.checked ? 1 : 0); gRenderVideo(); };
  $('#gDelS').onclick = guard(async () => { if (!confirm('이 스윙 기록과 만든 영상을 모두 지울까요?')) return; await gApi({ action: 'delete', session: G.sid }); G.sid = G.data = null; await gEnter(); });
  $('#gAnalyze').onclick = guard(async () => { await meta(); if (Object.values(I).some((f) => (f.b - f.a) * f.fps / every(f.fps) > 1500)) throw new Error('볼 구간이 너무 깁니다. 시작과 끝을 스윙 앞뒤로 좁혀 주세요.'); await analyzeAll({ session: G.sid, model: $('#gModel').value, force: !!G.data.report && confirm('관절도 처음부터 다시 찾을까요? 취소를 누르면 관절은 그대로 두고 레슨만 새로 계산합니다.') }); });
  const analyzeAll = (o) => { const fps = Math.max(...Object.values(I).map((f) => f.fps)); return gApi({ action: 'analyze', every: every(fps), ...o }); };
};
async function newSwing() { const r = await gApi({ action: 'new', club: (G.data && G.data.session.club) || '7I' }); G.sid = r.session.id; await gLoad(); G.step = 'video'; gShow(); }

// ---------------------------------------------------------------- 3. 레슨: 결과를 갈래로 나눠 한 번에 하나씩 본다
const RT = [['score', '점수'], ['cmp', '비교'], ['les', '레슨'], ['num', '측정'], ['plan', '연습'], ['all', '전체']]; let rtab = 'score', rkey = '';
const _report = gRenderReport;
gRenderReport = function () {
  _report(); const root = $('#gp-report'), key = G.data.session.id + (G.data.report.created || ''), fresh = key !== rkey; if (fresh) { rkey = key; rtab = 'score'; }
  const mark = (e, p) => { e.dataset.p = p; }, title = (e) => e.querySelector('h3')?.textContent || ''; let first = true;
  for (const e of [...root.children]) { if (e.id === 'g2top') { for (const c of e.children) mark(c, c.id === 'g2player' || c.id === 'g2three' ? 'cmp' : 'score'); } else if (first && e.classList.contains('card')) { mark(e, 'score'); first = false; } else if (e.classList.contains('gate')) continue; else mark(e, /8단계 사진/.test(title(e)) ? 'cmp' : /측정값/.test(title(e)) ? 'num' : e.querySelector('#gToMake') || /연습 계획/.test(title(e)) ? 'plan' : 'les'); }
  for (const e of root.querySelectorAll('h3, #g2less button, .pills label, button[data-goto]')) for (const n of e.childNodes) if (n.nodeType === 3) n.data = n.data.replace(/^\s*[\u{1F000}-\u{1FAFF}]\uFE0F?\s*/u, ''); // 그림 글자 대신 글로
  root.insertAdjacentHTML('beforeend', '<div class="card" data-p="cmp"><h3>내 다른 스윙과 겹쳐 보기</h3><p class="note">위쪽은 이론 자세와의 비교이고, 여기서는 예전 내 스윙과 지금 스윙을 치는 순간에 맞춰 겹칩니다.</p><button class="primary" id="cmpTo">스윙 비교 열기</button></div>'); $('#cmpTo', root).onclick = guard(() => cmpOpen());
  root.insertAdjacentHTML('afterbegin', `<div class="tabs" role="tablist" aria-label="보고 싶은 항목">${RT.map(([k, n]) => `<button role="tab" data-rt="${k}">${n}</button>`).join('')}</div>`); root.querySelector('.g2score')?.classList.toggle('grown', fresh);
  root.querySelector('.tabs').onclick = (e) => { const k = e.target.dataset.rt; if (k) rgo(k); }; root.querySelector('.tabs').onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = (RT.findIndex(([k]) => k === rtab) + d + RT.length) % RT.length; rgo(RT[i][0]); root.querySelector(`[data-rt=${RT[i][0]}]`).focus({ preventScroll: true }); };
  root.querySelectorAll('.kpi b').forEach((b) => b.classList.toggle('w', !/^[\d.\-]/.test(b.textContent))); rshow(); if (fresh) window.UI?.count(root.querySelectorAll('.kpi b'));
};
function rshow() { const root = $('#gp-report'); root.dataset.tab = rtab; root.querySelectorAll('[data-p]').forEach((e) => e.classList.toggle('now', e.dataset.p === rtab)); root.querySelectorAll('[data-rt]').forEach((b) => { const on = b.dataset.rt === rtab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }); if (rtab === 'cmp' || rtab === 'all') dispatchEvent(new Event('resize')); else $('#g2v')?.pause(); }
function rgo(k, quiet) { const ix = (q) => RT.findIndex(([x]) => x === q), d = Math.sign(ix(k) - ix(rtab)); if (!d) return; rtab = k; rshow(); const root = $('#gp-report'), y = root.getBoundingClientRect().top; if (!quiet) { if (y < 50) scrollBy({ top: y - 56, behavior: 'instant' }); root.querySelectorAll('[data-p].now').forEach((e) => window.UI?.swap(e, d)); } const b = root.querySelector(`[data-rt=${k}]`), t = b.parentNode; t.scrollTo({ left: b.offsetLeft - (t.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); }
document.addEventListener('click', (e) => { if (e.target.closest?.('[data-g2jump]') && rtab === 'les') rgo('cmp', true); }, true); // '플레이어에서 이 장면 보기'는 비교 갈래로 옮긴 뒤 그 장면으로
const _show = gShow; let gwas = null; gShow = function () { _show(); const o = GSTEPS.map((x) => x[0]), d = gwas == null ? 0 : Math.sign(o.indexOf(G.step) - o.indexOf(gwas)); if (d) { window.UI?.swap($('#gp-' + G.step), d); if (scrollY > 0) scrollTo(0, 0); } gwas = G.step; };

// ---------------------------------------------------------------- 4. 영상·썸네일
const NAMES = { long: '롱폼(가로)', short: '숏폼(세로)' }, nice = (n) => n.startsWith('thumb') ? `썸네일 ${n.includes('short') ? '세로' : '가로'}` : NAMES[n.split('_')[1]] || n;
async function shareOut(name) {
  const m = MEDIA.get(`out:${G.data.session.id}:${name}`); if (!m) throw new Error('파일이 폰 저장소에서 지워졌습니다. 다시 만들어 주세요.'); const f = new File([m.blob], name, { type: m.blob.type });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') throw e; } return; } const a = document.createElement('a'); a.href = m.url; a.download = name; a.click();
}
gRenderMake = function () {
  const d = G.data, sid = d.session.id, tt = d.thumb_text || [], fx = G.fx ||= { skeleton: true, hands: true, club: true, trail: true, ghost: true, stage_voice: true, theory: true, drill_anim: true, style: 'simple' }, sel = (id, L, v) => `<select id="${id}">${L.map(([k, n]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  const voices = [...[1, 2, 3, 4, 5].map((i) => ['M' + i, '남자 ' + i]), ...[1, 2, 3, 4, 5].map((i) => ['F' + i, '여자 ' + i]), ['off', '음성 없이 자막만']], url = (n) => gM(`/media/golf_out?s=${sid}&f=${encodeURIComponent(n)}`);
  $('#gp-make').innerHTML = `<div id="filmC"></div>
  ${d.outs.length ? `<div class="card"><h3>만든 결과물</h3><div class="outs">${d.outs.map((o) => `<div class="o">${o.name.endsWith('.mp4') ? `<video src="${url(o.name)}" controls playsinline preload="metadata"></video>` : `<img src="${url(o.name)}" alt="${nice(o.name)}">`}<div class="rowsb"><small>${nice(o.name)} · ${(o.size / 1e6).toFixed(1)}MB</small></div><div class="row"><button class="primary sm" data-share="${esc(o.name)}">저장·공유</button>${o.meta ? `<button class="sm" data-copy="${esc(o.name)}">제목·설명 복사</button>` : ''}<button class="ghost sm" data-del="${esc(o.name)}">지우기</button></div></div>`).join('')}</div></div>` : ''}
  <div class="card"><h3>레슨 영상 만들기</h3><div class="grid2"><label class="gfield"><b>코치 음성</b>${sel('gVoice', voices, ls('voice', 'M1'))}</label><label class="gfield"><b>배경 음악</b>${sel('gMusic', [['auto', '자동 생성'], ['', '없음']], 'auto')}</label><label class="gfield"><b>색</b>${sel('gTheme', [['green', '그린 리포트'], ['night', '나이트 네온'], ['white', '화이트 미니멀'], ['gold', '골드 클래식']], ls('theme', 'green'))}</label><label class="gfield"><b>슬로 모션</b>${sel('gSlow', [[3, '1/3'], [4, '1/4'], [6, '1/6']], 4)}</label></div>
    <details><summary>화면에 넣을 것 고르기</summary><label class="gfield"><b>겹쳐 보기</b>${sel('gStyle', [['simple', '단순 비교(흰 선은 나, 하늘색은 이론)'], ['detail', '상세(부위별 색·손가락·궤적)']], fx.style)}</label><div class="pills">${[['skeleton', '관절 선'], ['hands', '손가락'], ['club', '클럽'], ['trail', '클럽 헤드 궤적'], ['ghost', '이론 스윙 골격'], ['stage_voice', '단계별 음성 설명'], ['theory', '이론 그림 설명'], ['drill_anim', '연습법 그림']].map(([k, n]) => `<label><input type="checkbox" data-fx="${k}" ${fx[k] ? 'checked' : ''}>${n}</label>`).join('')}</div>
      <label class="gfield"><b>채널 이름(선택)</b><input id="gChan" value="${esc(ls('channel', ''))}"></label><label class="gfield"><b>숏폼 첫 문구(비우면 자동)</b><input id="gHook" placeholder="예: 슬라이스, 이것 때문입니다"></label></details>
    <div class="two"><button class="primary" id="gShort">숏폼 만들기<small>세로 · 약 20초</small></button><button id="gLong">롱폼 만들기<small>가로 · 3~4분</small></button></div><label class="chk"><input type="checkbox" id="gPC"><span>PC에 맡기기 <small>앱을 완전히 닫아도 PC가 만듭니다. PC에서 run_studio.bat이 켜져 있어야 합니다</small></span></label><p class="note">${ls('rt') ? `지난번에는 영상 1초를 만드는 데 ${(+ls('rt')).toFixed(1)}초 걸렸습니다. ` : ''}음성은 폰에서 만드는 AI 음성이고 처음 한 번 약 145MB를 받습니다. 만드는 중에 앱을 닫으면 멈췄다가 다시 열 때 이어집니다. 유튜브에 올릴 때는 AI 음성 사용을 표시해 주세요.</p></div>
  <div class="card"><h3>썸네일</h3><div class="tcand">${tt.map((t, i) => `<label><input type="radio" name="gtc" value="${i}" ${i ? '' : 'checked'}><span><b>${esc(t.title)}</b> <small class="muted">${esc(t.badge)}</small></span></label>`).join('')}</div><div class="grid2"><label class="gfield"><b>제목 직접 쓰기</b><input id="gTT" placeholder="비우면 위에서 고른 문구"></label><label class="gfield"><b>장면</b>${sel('gTE', [['top', '톱'], ['impact', '임팩트'], ['finish', '피니시'], ['address', '어드레스']], 'top')}</label></div><button id="gThumb">썸네일 2장 만들기</button></div>`;
  $$('[data-fx]').forEach((c) => c.onchange = () => { fx[c.dataset.fx] = c.checked; }); $('#gStyle').onchange = (e) => { fx.style = e.target.value; }; $('#gVoice').onchange = (e) => keep('voice', e.target.value); $('#gTheme').onchange = (e) => keep('theme', e.target.value); $('#gChan').onchange = (e) => keep('channel', e.target.value.trim());
  const make = (kind) => { const v = $('#gVoice').value, t = $('#gTheme').value; const b = { action: 'render', session: sid, kind, theme: kind === 'short' && t === 'green' ? 'night' : t, voice: v === 'off' ? 'off' : 'supertonic', music: $('#gMusic').value, slow: +$('#gSlow').value, fx, hook: $('#gHook').value, _settings: { tts_voice_supertonic: v, channel: $('#gChan').value.trim() } }; if (busy) throw new Error('다른 작업이 진행 중입니다. 끝난 뒤 다시 눌러 주세요.'); if (FILM()?.pc?.sent && !confirm('PC에 맡긴 영상이 있습니다. 그만두고 새로 만들까요?')) return; return $('#gPC').checked ? filmPC(b) : gApi(b); };
  $('#gPC').checked = ls('pc', '0') === '1' && !!drive(); $('#gPC').onchange = (e) => { if (e.target.checked && !drive()) { e.target.checked = false; return snack('구글 드라이브 연결이 없습니다. 골프 캐디 화면의 설정에서 먼저 연결해 주세요.', true); } keep('pc', e.target.checked ? 1 : 0); }; filmCard();
  $('#gLong').onclick = guard(() => make('long')); $('#gShort').onclick = guard(() => make('short'));
  $('#gThumb').onclick = guard(() => { const t = tt[+($('input[name=gtc]:checked')?.value || 0)] || {}; return gApi({ action: 'thumb', session: sid, both: true, title: $('#gTT').value || t.title, badge: t.badge, event: $('#gTE').value, theme: $('#gTheme').value }); });
  $$('[data-share]').forEach((b) => b.onclick = guard(() => shareOut(b.dataset.share)));
  $$('[data-copy]').forEach((b) => b.onclick = guard(async () => { const m = d.outs.find((o) => o.name === b.dataset.copy).meta; await navigator.clipboard.writeText([m.title, '', m.description, '', (m.tags || []).join(', ')].join('\n')); snack('제목·설명·태그를 복사했습니다.'); }));
  $$('[data-del]').forEach((b) => b.onclick = guard(async () => { if (!confirm(nice(b.dataset.del) + '을 지울까요?')) return; await gApi({ action: 'del_out', session: sid, file: b.dataset.del }); await gLoad(); gRenderMake(); }));
};

// ---------------------------------------------------------------- 점수 기록
async function history_() {
  const { rows } = await gApi({ action: 'history' }), R = rows.filter((r) => r.total != null), W = 320, H = 120, x = (i) => R.length < 2 ? W / 2 : 14 + i * (W - 28) / (R.length - 1), y = (v) => H - 18 - v / 100 * (H - 36);
  sheet(`<h2>스윙 점수 기록</h2>${R.length ? `<svg viewBox="0 0 ${W} ${H}" class="trend" role="img" aria-label="스윙 점수 변화">${[0, 50, 100].map((v) => `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="0" y="${y(v) - 3}">${v}</text>`).join('')}<polyline points="${R.map((r, i) => x(i) + ',' + y(r.total)).join(' ')}"/>${R.map((r, i) => `<circle cx="${x(i)}" cy="${y(r.total)}" r="4"/>`).join('')}</svg>` : ''}
    <div class="hist">${R.slice().reverse().map((r) => `<button data-open="${r.id}"><b>${Math.round(r.total)}</b><span>${esc(r.title)}<small>${esc(r.date)} · ${esc(r.club)} · 등급 ${esc(r.grade)}</small></span></button>`).join('') || '<p class="muted">분석한 스윙이 아직 없습니다.</p>'}</div>`);
  $$('[data-open]').forEach((b) => b.onclick = guard(async () => { closeSheet(); G.sid = b.dataset.open; await gLoad(); G.step = 'report'; gShow(); }));
}
const SHT = window.UI?.sheet({ box: $('#sheet'), card: $('#sheet'), dim: $('#sheet'), hide: () => $('#sheet').close(), isOpen: () => $('#sheet').open });
const sheet = (h) => { $('#sheetB').innerHTML = h; if (!$('#sheet').open) $('#sheet').showModal(); SHT?.open(); }, closeSheet = () => { if (SHT) SHT.close(); else $('#sheet').close(); };
$('#sheet').addEventListener('click', (e) => { if (e.target === e.currentTarget && e.clientY < e.currentTarget.getBoundingClientRect().top) closeSheet(); });
document.addEventListener('click', (e) => { const t = e.target.closest('[data-goto]'); if (t?.dataset.goto === 'records') guard(history_)(); });
$('#sheetX').onclick = closeSheet; $('#hist').onclick = guard(history_); $('#jobX').onclick = stopJob;
$('#info').onclick = guard(async () => {
  const e = await navigator.storage?.estimate?.() || {}, mb = (n) => n == null ? '?' : Math.round(n / 1e6) + 'MB';
  sheet(`<h2>이 앱에 대해</h2><p>PC 골프 레슨과 같은 분석 코드와 같은 관절 모델이 폰 안에서 돕니다. 영상과 기록은 이 폰에만 저장되고 밖으로 나가지 않습니다.</p><table><tr><td>여러 코어 계산</td><td>${crossOriginIsolated ? '켜짐' : '꺼짐(느림)'}</td></tr><tr><td>쓰는 저장 공간</td><td>${mb(e.usage)}</td></tr><tr><td>앱 버전</td><td>${esc(await window.UPD?.label() || '-')}</td></tr></table><p class="note">영상 1개로 하는 2D 추정이라 회전 각도는 ±10도쯤 차이 날 수 있습니다. 유튜브 링크 받기와 AI 배경 썸네일은 PC 프로그램에서만 됩니다. 사파리 방문 기록을 지우면 저장한 기록도 지워집니다. 남기고 싶은 영상은 '저장·공유'로 사진 앱에 보관하세요.</p>`);
});
// 홈 화면 카드에 보일 최근 점수(같은 앱 주소의 localStorage)
async function keepLast() { try { const { rows } = await gApi({ action: 'history' }), r = rows.filter((x) => x.total != null).at(-1); if (r) keep('last', JSON.stringify({ t: r.total, d: r.date })); else localStorage.removeItem('gs_last'); keep('hist', JSON.stringify(rows.slice(-60).map((x) => ({ d: x.date, c: x.club, t: x.total, f: x.faults || [] })))); } catch (e) { console.warn(e); } }
const _done = jobDone; jobDone = async (j) => { if (j.kind === 'golf_send') { if (j.error) snack(j.error, true, 9000); else snack('PC에 맡겼습니다. 이제 앱을 닫아도 됩니다.'); filmCard(); if (!j.error) { PCS = ''; PCF = 0; filmWatch(); } return; } if (j.error && j.kind === 'golf_render') setTimeout(filmCard); if (j.kind === 'golf_analyze' || j.kind === 'golf_render') sweep().catch(() => {}); await _done(j); if (!j.error) { scrollTo(0, 0); if (j.kind === 'golf_analyze') keepLast(); } };
const _start = startJob; startJob = (kind, work) => _start(kind, async () => { const t = performance.now(), r = await work(); if (kind === 'golf_render') { const DB = await DBP, b = await DB.get('out:' + outPath(r.session, r.file)), v = document.createElement('video'); await new Promise((ok) => { v.onloadedmetadata = v.onerror = ok; setTimeout(ok, 3000); v.src = URL.createObjectURL(b); }); if (v.duration) keep('rt', (performance.now() - t) / 1000 / v.duration); URL.revokeObjectURL(v.src); } return r; });

// ---------------------------------------------------------------- 스윙 비교(내 스윙 두 개 겹쳐 보기, 휴대폰 탁구 앱과 같은 화면 swingcmp_m.js)
let CMPV = null, cmpBack = null;
const cmpAsk = (action, more) => ask({ api: { action, sport: 'golf', _path: '/api/swingcmp', ...more } });
const cmpSrc = {
  sport: 'golf', need: (n) => n ? '같은 방향(정면끼리, 후방끼리)에서 찍은 스윙이 하나뿐입니다. 같은 방향으로 찍은 영상을 하나 더 분석하면 바로 겹쳐 볼 수 있습니다.' : '아직 겹쳐 볼 스윙이 없습니다. 스윙 영상을 분석하면 여기에 모입니다. 예전에 분석해 둔 기록도 그대로 쓸 수 있습니다.',
  people: async () => (await cmpAsk('people')).people, list: (person) => cmpAsk('list', { person }), pair: (a, b, flip) => cmpAsk('pair', { a, b, flip }),
  async reel(w) { const f = await (await DBP).get('frm:' + w.src); if (!f?.jpg || f.idx.length < w.f0 + w.t.length) return null; return { rect: [0, 0, w.W, w.H], n: w.t.length, blob: async (i) => new Blob([await f.jpg.slice(f.idx[w.f0 + i], f.idx[w.f0 + i + 1]).arrayBuffer()], { type: 'image/jpeg' }) }; },
};
const giveOut = async (blob, name) => { const f = new File([blob], name, { type: blob.type }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') snack(e.message, true); } return; } const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); };
async function cmpOpen(pick) {
  if (busy) throw new Error('지금 하는 분석이 끝난 뒤에 눌러 주세요.'); const v = $('#cmpV'); if (v.classList.contains('hidden')) { cmpBack = document.activeElement; v.classList.remove('hidden'); document.body.classList.add('cmpon'); $('#v-golf')?.setAttribute('inert', ''); window.UI?.swap($('#cmpB'), 1); v.scrollTop = 0; $('#cmpX').focus({ preventScroll: true }); $$('video').forEach((x) => x.pause()); }
  if (!CMPV) { const M = await import('./swingcmp_m.js'); CMPV = M.mount($('#cmpB'), cmpSrc, { toast: (t) => snack(t), sheet: (h, bind) => { sheet(h); bind?.($('#sheetB')); }, closeSheet, share: giveOut }); } await CMPV.open(pick);
}
function cmpClose() { CMPV?.stop(); $('#cmpV').classList.add('hidden'); document.body.classList.remove('cmpon'); $('#v-golf')?.removeAttribute('inert'); cmpBack?.focus?.({ preventScroll: true }); }
$('#cmpX').onclick = cmpClose; $('#cmpGo').onclick = guard(() => cmpOpen()); document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#cmpV').classList.contains('hidden') && !$('#sheet').open) cmpClose(); });

// ---------------------------------------------------------------- 시작
(async () => {
  const bad = (t) => { $('#bootTxt').textContent = t; $('#boot').classList.add('stop'); };
  if (typeof VideoDecoder === 'undefined' || typeof OffscreenCanvas === 'undefined') return bad('이 브라우저에서는 영상을 풀 수 없습니다. iOS를 최신으로 올린 뒤 사파리나 크롬으로 열어 주세요.');
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /sw=1/.test(location.search))) { // 여러 코어 계산은 이 폴더의 서비스 워커를 거쳐 다시 읽어야 켜진다
    const re = () => { if (crossOriginIsolated || sessionStorage.getItem('gs_re') === '2') return false; sessionStorage.setItem('gs_re', +(sessionStorage.getItem('gs_re') || 0) + 1); location.reload(); return true; };
    try { const r = window.UPD ? await UPD.start({ toast: (t) => snack(t), busy: () => busy || !!EY || !$('#cmpV').classList.contains('hidden'), idle: () => !$('#sheet').open && !$('#boot') && G.step !== 'video' && $$('video').every((v) => v.paused), ask: () => !$('#sheet').open }) : await navigator.serviceWorker.register('sw.js'); if (r && !crossOriginIsolated) { // 새 버전으로 스스로 바꾸기는 upd.js: 열 때·돌아올 때만 바꾸고, 보는 중에는 묻는다
      const w = r.installing || r.waiting; if (!r.active && w) await new Promise((ok) => { w.onstatechange = () => { if (w.state === 'activated' || w.state === 'redundant') ok(); }; setTimeout(ok, 30000); }); if (re()) return; } } catch (e) { console.warn(e); }
  }
  navigator.storage?.persist?.().catch(() => {});
  try { S.view = 'golf'; await gEnter(); if (!G.data && G.prof) await newSwing(); else if (G.data?.report) { G.step = 'report'; gShow(); } else if (G.prof) { G.step = 'video'; gShow(); } const bt = $('#boot'); if (window.UI && !UI.still()) bt.animate([{ opacity: 1 }, { opacity: 0 }], 260).onfinish = () => bt.remove(); else bt.remove(); setTimeout(() => bt.remove(), 500); keepLast(); filmBoot().catch((e) => console.warn(e)); } catch (e) { bad(e.message + ' 앱을 닫았다 다시 열어 주세요.'); }
})();
