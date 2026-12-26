// ================================================================ v1.0 골프 스윙 레슨 (골퍼 정보 → 스윙 영상 → 분석·레슨 → 영상·썸네일)
// 화면은 이 파일이 직접 만든다(index.html에는 <script>/<link> 두 줄만). 서버: /api/golf (golfcoach/api.py)
const G = { opt: null, prof: null, people: [], sid: null, data: null, step: 'profile', filt: { face: true, dtl: true, any: true, onlyBad: false } };
const GSTEPS = [['profile', '골퍼 정보'], ['video', '스윙 영상'], ['report', '분석·레슨'], ['make', '영상·썸네일']];
const gApi = (body) => api('/api/golf', body);
const gM = window.gMediaUrl || ((u) => u);      // 휴대폰 골프 앱은 폰에 저장된 파일 주소로 바꿔 준다
TITLES.golf = '골프 스윙 레슨';
(function patchModules() {
  const m = MODULES.find((x) => x.id === 'golf_swing');
  if (m) Object.assign(m, { status: 'live', ver: 'v1.0 사용 중', desc: '정면·후방 스윙 영상(스크린 골프·삼각대·유튜브)으로 관절 133점과 클럽을 추적해 이론 스윙과 겹쳐 비교하고, 문제의 원인과 연습법을 체형·구질에 맞춰 알려 줍니다.',
    feats: ['8단계 자동 분할 + 관절 133점·클럽 궤적', '이론 스윙 골격 겹치기, 원인 흐름(앞 동작) 분석', '체형·구질 맞춤 레슨 + 롱폼·숏폼·썸네일'] });
  const i = ROADMAP.findIndex((r) => r[0] === 'v1.0~1.2'); if (i >= 0) ROADMAP[i] = ['v1.0', '골프 스윙 레슨(관절+클럽·이론 비교·원인·맞춤 레슨)', true];
})();

// 화면 틀 만들기
(function buildView() {
  const sec = document.createElement('section'); sec.className = 'view'; sec.id = 'v-golf';
  sec.innerHTML = `
  <div class="gsteps" id="gSteps"></div>
  <div class="gate hidden" id="gGate">골프 기능을 쓰기 전에 골퍼 정보를 먼저 입력해 주세요. 분석 기준(회전 목표·플레인·클럽 길이)과 레슨 내용이 이 정보에 맞춰집니다.</div>
  <div class="gpane" id="gp-profile"></div>
  <div class="gpane" id="gp-video"></div>
  <div class="gpane" id="gp-report"></div>
  <div class="gpane" id="gp-make"></div>`;
  const anchor = document.getElementById('v-settings'); anchor.parentNode.insertBefore(sec, anchor);
  const soonLabel = document.getElementById('soonLabel');
  const nav = document.createElement('div'); nav.id = 'golfNav'; nav.className = 'hidden';
  nav.innerHTML = '<div class="navlabel">골프 스윙 레슨</div>' + GSTEPS.map(([k, n], i) => `<button data-view="golf" data-gstep="${k}"><i>${i + 1}</i><span>${n}</span></button>`).join('');
  soonLabel.parentNode.insertBefore(nav, soonLabel);
  $$('#golfNav button').forEach((b) => b.onclick = () => gStep(b.dataset.gstep));
})();
const _setSportG = setSport;
setSport = function (sp, quiet) { _setSportG(sp, quiet); $('#golfNav').classList.toggle('hidden', sp !== 'golf'); $$('#golfNav button').forEach((b) => b.classList.remove('hidden')); $('#navLabel').classList.toggle('hidden', sp === 'golf'); };
const _renderHubG = renderHub;
renderHub = function () {
  _renderHubG();
  if (S.sport === 'golf') {
    $('#hubTitle').textContent = '골프 스윙을 분석해 볼까요?';
    $('#hubSub').textContent = '스크린 골프·삼각대·유튜브 스윙 영상으로 이론 스윙과 비교하고, 원인과 연습법을 체형에 맞춰 알려 줍니다.';
    const el = $('#modGrid .mod[data-mod="golf_swing"]');
    if (el) { const b = el.querySelector('button'); if (b) b.textContent = '스윙 레슨 열기 →'; el.onclick = () => go('golf'); }
  }
};
const _goG = go;
go = function (view) {
  _goG(view);
  $$('#golfNav button').forEach((b) => b.classList.toggle('on', view === 'golf' && b.dataset.gstep === G.step));
  if (view === 'golf') gEnter();
};
const _jobDoneG = jobDone;
jobDone = async function (j) {
  if (j.kind && j.kind.startsWith('golf_')) {
    if (j.error) { snack(j.error, true, 9000); return; }
    if (j.kind === 'golf_analyze') { snack('분석을 마쳤습니다.'); await gLoad(); gStep('report'); }
    else if (j.kind === 'golf_fetch') { snack('영상을 받았습니다.'); await gLoad(); gRenderVideo(); }
    else if (j.kind === 'golf_viz') { snack('이론·연습 그림을 만들었습니다.'); await gLoad(); gRenderReport(); }
    else { snack(j.kind === 'golf_thumb' ? '썸네일을 만들었습니다.' : '영상을 만들었습니다: ' + j.result.file); await gLoad(); gRenderMake(); }
    return;
  }
  return _jobDoneG(j);
};

async function gEnter() {
  if (!G.opt) G.opt = await gApi({ action: 'options' });
  const r = await gApi({ action: 'profiles' });
  G.people = r.people; G.prof = r.people.find((p) => p.id === r.current) || null;
  if (!G.prof) G.step = 'profile';
  if (!G.sid) { const s = await gApi({ action: 'sessions' }); if (s.sessions.length) G.sid = s.sessions[0].id; }
  if (G.sid) await gLoad().catch(() => { G.sid = null; });
  gShow();
}
async function gLoad() { if (G.sid) G.data = await gApi({ action: 'get', session: G.sid }); }
function gStep(k) {
  if (k !== 'profile' && !G.prof) { snack('먼저 골퍼 정보를 입력해 주세요.', true); k = 'profile'; }
  if ((k === 'report' || k === 'make') && !(G.data && G.data.report)) { snack('먼저 스윙 영상을 넣고 분석해 주세요.', true); k = 'video'; }
  G.step = k; if (S.view !== 'golf') go('golf'); else gShow();
}
function gShow() {
  const d = G.data, done = { profile: !!G.prof, video: !!(d && d.session.videos.length), report: !!(d && d.report), make: !!(d && d.outs && d.outs.length) };
  $('#gSteps').innerHTML = GSTEPS.map(([k, n], i) => `<button data-k="${k}" class="${k === G.step ? 'on' : ''} ${done[k] ? 'done' : ''}"><i>${done[k] && k !== G.step ? '✓' : i + 1}</i>${n}</button>`).join('');
  $$('#gSteps button').forEach((b) => b.onclick = () => gStep(b.dataset.k));
  $('#gGate').classList.toggle('hidden', !!G.prof);
  $$('#v-golf .gpane').forEach((p) => p.classList.toggle('on', p.id === 'gp-' + G.step));
  $$('#golfNav button').forEach((b) => b.classList.toggle('on', b.dataset.gstep === G.step));
  $('#title').textContent = '골프 스윙 레슨 · ' + GSTEPS.find((x) => x[0] === G.step)[1];
  ({ profile: gRenderProfile, video: gRenderVideo, report: gRenderReport, make: gRenderMake })[G.step]();
}

// ---------------------------------------------------------------- 1. 골퍼 정보
function gRenderProfile() {
  const o = G.opt, p = G.prof || { hand: 'R', gender: 'M', clubs: [], miss: [], flex: 'mid' };
  const opt = (arr, v) => arr.map((x) => { const [k, n] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(k)}" ${String(v) === String(k) ? 'selected' : ''}>${esc(n)}</option>`; }).join('');
  const clubRow = (c) => `<tr><td><select data-c="club">${opt(o.clubs, c.club)}</select></td><td><input data-c="carry" type="number" value="${c.carry ?? ''}" placeholder="m"></td><td><input data-c="total" type="number" value="${c.total ?? ''}" placeholder="m"></td><td><input data-c="model" value="${esc(c.model || '')}" placeholder="예: T200"></td><td><input data-c="length_in" type="number" step="0.25" value="${c.length_in ?? ''}" placeholder="인치"></td><td><button class="ghost sm" data-delc>✕</button></td></tr>`;
  const clubs = (p.clubs && p.clubs.length) ? p.clubs : ['D', '5W', 'UT', '7I', '9I', 'PW', 'SW'].map((k) => ({ club: k }));
  $('#gp-profile').innerHTML = `
  <div class="card"><div class="rowsb"><h3>골퍼 선택</h3><div class="row">
    <select id="gPeople" style="width:220px">${G.people.map((x) => `<option value="${x.id}" ${G.prof && G.prof.id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}<option value="">+ 새 골퍼</option></select>
    ${G.prof ? '<button class="ghost sm" id="gDelP">이 골퍼 지우기</button>' : ''}</div></div>
    <p class="note">필수(*): 이름·성별·키·구력·핸디캡·우타/좌타·거주 지역. 나머지는 넣을수록 레슨이 정확해집니다.</p></div>
  <div class="grid2">
   <div class="card"><h3>기본 정보</h3><div class="grid4">
     <label class="gfield"><b class="req">이름</b><input id="gp_name" value="${esc(p.name || '')}"></label>
     <label class="gfield"><b class="req">성별</b><select id="gp_gender">${opt([['M', '남성'], ['F', '여성']], p.gender)}</select></label>
     <label class="gfield"><b class="req">키(cm)</b><input id="gp_height_cm" type="number" value="${p.height_cm ?? ''}"></label>
     <label class="gfield"><b>몸무게(kg)</b><input id="gp_weight_kg" type="number" value="${p.weight_kg ?? ''}"></label>
     <label class="gfield"><b>나이</b><input id="gp_age" type="number" value="${p.age ?? ''}"></label>
     <label class="gfield"><b class="req">구력(년)</b><input id="gp_years" type="number" step="0.5" value="${p.years ?? ''}"></label>
     <label class="gfield"><b class="req">핸디캡</b><input id="gp_handicap" type="number" value="${p.handicap ?? ''}" placeholder="모르면 평균타수-72"></label>
     <label class="gfield"><b>평균 타수</b><input id="gp_avg_score" type="number" value="${p.avg_score ?? ''}"></label>
     <label class="gfield"><b class="req">우타/좌타</b><select id="gp_hand">${opt([['R', '우타(오른손잡이)'], ['L', '좌타(왼손잡이)']], p.hand)}</select></label>
     <label class="gfield"><b>유연성</b><select id="gp_flex">${opt(o.flex, p.flex)}</select></label>
     <label class="gfield"><b class="req">거주 지역</b><select id="gp_region"><option value="">선택</option>${opt(o.regions, p.region)}</select></label>
     <label class="gfield"><b>시·군·구 / 자주 가는 연습장</b><input id="gp_area" value="${esc(p.area || '')}" placeholder="예: 성남 분당 / ○○ 골프존"></label>
   </div>
   <label class="gfield" style="margin-top:10px"><b>부상·통증 메모(허리·어깨 등)</b><input id="gp_injury" value="${esc(p.injury || '')}" placeholder="예: back 허리 디스크 주의"></label></div>
   <div class="card"><h3>주로 나오는 구질·실수</h3><div class="pills" id="gp_miss">${o.misses.map(([k, n]) => `<label><input type="checkbox" value="${k}" ${(p.miss || []).includes(k) ? 'checked' : ''}>${n}</label>`).join('')}</div>
     <h3 style="margin-top:16px">사용하는 공</h3><div class="grid4">
       <label class="gfield"><b>브랜드</b><select id="gp_ball_brand"><option value="">선택</option>${opt(o.ball_brands, p.ball_brand)}</select></label>
       <label class="gfield"><b>모델</b><input id="gp_ball_model" value="${esc(p.ball_model || '')}" placeholder="예: Pro V1, 크롬소프트"></label>
       <label class="gfield"><b>종류</b><select id="gp_ball_type"><option value="">선택</option>${opt(o.ball_types, p.ball_type)}</select></label></div>
     <h3 style="margin-top:16px">목표</h3><input id="gp_goal" value="${esc(p.goal || '')}" placeholder="예: 슬라이스 없애고 드라이버 220m"></div>
  </div>
  <div class="card"><div class="rowsb"><h3>클럽 구성과 클럽별 비거리</h3><div class="row"><button class="sm" id="gAddClub">+ 클럽 추가</button><button class="ghost sm" id="gFillCarry">평균값으로 빈칸 채우기</button></div></div>
    <table class="gclubs"><tr><th>클럽</th><th>캐리(m)</th><th>총거리(m)</th><th>모델</th><th>길이(인치, 선택)</th><th></th></tr><tbody id="gClubRows">${clubs.map(clubRow).join('')}</tbody></table>
    <p class="note">클럽 길이를 넣으면 영상의 클럽 길이 계산이 정확해집니다. 비거리는 캐디·퍼팅 모듈(다음 버전)에서도 씁니다.</p></div>
  <div class="row"><button class="primary" id="gSaveP">저장하고 다음 →</button></div>`;
  $('#gPeople').onchange = guard(async (e) => {
    if (!e.target.value) { G.prof = null; gRenderProfile(); return; }
    await gApi({ action: 'profile_use', id: e.target.value }); G.sid = null; G.data = null; await gEnter();
  });
  if ($('#gDelP')) $('#gDelP').onclick = guard(async () => { if (!confirm('이 골퍼 정보를 지울까요? (스윙 기록은 남습니다)')) return; await gApi({ action: 'profile_del', id: G.prof.id }); G.prof = null; await gEnter(); });
  $('#gAddClub').onclick = () => { $('#gClubRows').insertAdjacentHTML('beforeend', clubRow({ club: '7I' })); bindDel(); };
  $('#gFillCarry').onclick = () => { const f = $('#gp_gender').value === 'F' ? 0.8 : 1; $$('#gClubRows tr').forEach((tr) => { const c = tr.querySelector('[data-c=club]').value, i = tr.querySelector('[data-c=carry]'); if (!i.value && o.default_carry[c]) i.value = Math.round(o.default_carry[c] * f); }); };
  const bindDel = () => $$('#gClubRows [data-delc]').forEach((b) => b.onclick = () => b.closest('tr').remove());
  bindDel();
  $('#gSaveP').onclick = guard(async () => {
    const v = (id) => $('#gp_' + id).value.trim();
    const prof = { id: G.prof ? G.prof.id : undefined };
    ['name', 'gender', 'height_cm', 'weight_kg', 'age', 'years', 'handicap', 'avg_score', 'hand', 'flex', 'region', 'area', 'injury', 'ball_brand', 'ball_model', 'ball_type', 'goal'].forEach((k) => prof[k] = v(k));
    prof.miss = $$('#gp_miss input:checked').map((x) => x.value);
    prof.clubs = $$('#gClubRows tr').map((tr) => { const o2 = {}; tr.querySelectorAll('[data-c]').forEach((i) => o2[i.dataset.c] = i.value); return o2; });
    const r = await gApi({ action: 'profile_save', profile: prof });
    G.prof = r.profile; snack('저장했습니다: ' + r.summary); gStep('video');
  });
}

// ---------------------------------------------------------------- 2. 스윙 영상
async function gRenderVideo() {
  const ss = await gApi({ action: 'sessions' });
  const d = G.data && G.data.session;
  const clubs = G.opt.clubs.filter((c) => c[0] !== 'PT');
  const slot = (view, label) => {
    const v = d && d.videos.find((x) => x.view === view) || (d && view === 'any' ? d.videos.find((x) => x.view === 'auto') : null);
    return v;
  };
  $('#gp-video').innerHTML = `
  <div class="card"><div class="rowsb"><h3>스윙 기록</h3><div class="row">
    <select id="gSess" style="width:300px">${ss.sessions.map((s) => `<option value="${s.id}" ${s.id === G.sid ? 'selected' : ''}>${esc(s.date)} · ${esc(s.title)} · ${esc(s.club)} ${s.analyzed ? '✓' : ''}</option>`).join('')}</select>
    <button class="sm" id="gNew">+ 새 스윙 기록</button>${d ? '<button class="ghost sm" id="gDelS">이 기록 지우기</button>' : ''}</div></div>
    ${d ? `<div class="grid4"><label class="gfield"><b>제목</b><input id="gTitle" value="${esc(d.title)}"></label>
      <label class="gfield"><b>영상 속 클럽</b><select id="gClub">${clubs.map(([k, n]) => `<option value="${k}" ${d.club === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="gfield"><b>날짜</b><input id="gDate" type="date" value="${esc(d.date)}"></label></div>` : '<p class="muted">새 스윙 기록을 만들어 주세요.</p>'}</div>
  ${d ? `<div class="card"><h3>영상 넣기 (정면·후방 각 1개, 하나만 있어도 됩니다)</h3>
    <p class="note">스크린 골프(골프존 등) 리플레이 녹화, 삼각대 촬영, 유튜브 링크 모두 됩니다. 정면/후방은 자동으로 알아냅니다. 어드레스~피니시까지 몸 전체와 클럽이 보여야 하고, 60fps 이상이면 클럽 추적이 훨씬 정확합니다.</p>
    <div class="grid2">${d.videos.map((v) => `<div class="vslot"><div class="rowsb"><b>${esc(v.name)}</b><button class="ghost sm" data-rmv="${v.key}">빼기</button></div>
      <label class="gfield"><b>촬영 방향</b><select data-view="${v.key}"><option value="auto" ${v.view === 'auto' ? 'selected' : ''}>자동 판단</option><option value="face" ${v.view === 'face' ? 'selected' : ''}>정면(face-on)</option><option value="dtl" ${v.view === 'dtl' ? 'selected' : ''}>후방(down-the-line)</option></select></label></div>`).join('')}
      ${d.videos.length < 2 ? `<div class="vslot"><button class="primary" id="gPick">📂 PC에서 영상 고르기</button>
        <div class="row"><input id="gUrl" placeholder="유튜브 링크 붙여넣기"><button id="gFetch">받기</button></div></div>` : ''}</div></div>
  <div class="card"><h3>스크린 골프 숫자(선택)</h3><p class="note">골프존 등 화면에 나온 값을 넣으면 구질(9가지)을 계산해 원인 분석에 같이 씁니다. 클럽 패스·페이스 각은 오른손잡이 기준 +가 오른쪽(인-아웃/열림).</p>
    <div class="grid4">${[['path', '클럽 패스(°)'], ['face', '페이스 각(°)'], ['ball_speed', '볼 스피드(m/s)'], ['launch', '발사각(°)'], ['spin', '백스핀(rpm)'], ['side_spin', '사이드 스핀(rpm)'], ['carry', '캐리(m)']].map(([k, n]) => `<label class="gfield"><b>${n}</b><input data-fl="${k}" type="number" value="${(d.flight || {})[k] ?? ''}"></label>`).join('')}</div></div>
  <div class="card"><div class="row"><label class="gfield" style="width:240px"><b>관절 모델</b><select id="gModel"><option value="precise">정밀(RTMW-x, 권장)</option><option value="fast">빠르게(RTMW-l)</option></select></label>
    <button class="primary" id="gAnalyze" ${d.videos.length ? '' : 'disabled'}>분석 시작 →</button>
    ${G.data.report ? '<button id="gReAn">처음부터 다시 분석</button>' : ''}</div>
    <p class="note">4초 영상 2개 기준 약 30초(CPU). 긴 유튜브 영상은 스윙을 자동으로 찾아 첫 스윙을 씁니다.</p></div>` : ''}`;
  $('#gSess').onchange = guard(async (e) => { G.sid = e.target.value; await gLoad(); gRenderVideo(); });
  $('#gNew').onclick = guard(async () => { const r = await gApi({ action: 'new', club: '7I' }); G.sid = r.session.id; await gLoad(); gRenderVideo(); });
  if (!d) return;
  $('#gDelS') && ($('#gDelS').onclick = guard(async () => { if (!confirm('이 스윙 기록과 만든 영상을 모두 지울까요?')) return; await gApi({ action: 'delete', session: G.sid }); G.sid = null; G.data = null; gRenderVideo(); }));
  const saveMeta = guard(async () => {
    const fl = {}; $$('[data-fl]').forEach((i) => { if (i.value !== '') fl[i.dataset.fl] = +i.value; });
    const views = {}; $$('#gp-video select[data-view]').forEach((s) => views[s.dataset.view] = s.value);
    await gApi({ action: 'meta', session: G.sid, title: $('#gTitle').value, club: $('#gClub').value, date: $('#gDate').value, flight: Object.keys(fl).length ? fl : null, views });
    await gLoad();
  });
  $$('#gTitle,#gClub,#gDate,[data-fl],#gp-video select[data-view]').forEach((el) => el.onchange = saveMeta);
  $$('[data-rmv]').forEach((b) => b.onclick = guard(async () => { await gApi({ action: 'remove_video', session: G.sid, key: b.dataset.rmv }); await gLoad(); gRenderVideo(); }));
  if ($('#gPick')) $('#gPick').onclick = guard(async () => { const r = await api('/api/pick_video', {}); if (!r.path) return; await gApi({ action: 'add_video', session: G.sid, path: r.path }); await gLoad(); gRenderVideo(); });
  if ($('#gFetch')) $('#gFetch').onclick = guard(async () => { handleJob(await gApi({ action: 'fetch_url', session: G.sid, url: $('#gUrl').value })); });
  $('#gAnalyze').onclick = guard(async () => { await saveMeta(); handleJob(await gApi({ action: 'analyze', session: G.sid, model: $('#gModel').value })); });
  $('#gReAn') && ($('#gReAn').onclick = guard(async () => { handleJob(await gApi({ action: 'analyze', session: G.sid, model: $('#gModel').value, force: true })); }));
}

// ---------------------------------------------------------------- 3. 분석·레슨
function gRenderReport() {
  const d = G.data, r = d.report, f = G.filt;
  const vk = d.view_ko || {};
  const per = Object.entries(r.per_view || {});
  const bar = (t) => {
    if (t.value == null) return '';
    const lo = t.lo, hi = t.hi, span = (hi - lo) || 1, a = lo - span, b = hi + span, x = (v) => Math.max(0, Math.min(100, (v - a) / (b - a) * 100));
    return `<div class="bar2"><div class="rng" style="left:${x(lo)}%;width:${x(hi) - x(lo)}%"></div><div class="dot ${t.grade === 'ok' ? 'ok' : ''}" style="left:${x(t.value)}%"></div></div>`;
  };
  const gk = { ok: '좋음', low: '낮음', high: '높음', na: '측정 못 함' };
  const rows = r.table.filter((t) => (f[t.view] !== false) && (!f.onlyBad || (t.grade !== 'ok')));
  $('#gp-report').innerHTML = `
  ${r.profile_hand_mismatch ? `<div class="gate">영상에서는 ${r.hand === 'L' ? '좌타(왼손)' : '우타(오른손)'}로 보입니다. 골퍼 정보와 다르니 확인해 주세요(분석은 영상 기준으로 했습니다).</div>` : ''}
  <div class="card"><div class="rowsb"><h3>${esc(d.session.title)} · ${esc(d.session.club)} · ${esc(r.profile || '')}</h3><small class="muted">${esc(r.created || '')}</small></div>
   <div class="kpi"><div><b>${r.faults.length}</b><small>찾은 문제</small></div><div><b>${r.good.length}</b><small>기준 안 항목</small></div>
   ${per.map(([v, x]) => `<div><b>${esc(vk[v] || v)}</b><small>${x.hand === 'L' ? '좌타' : '우타'} · 스윙 ${x.swings}개 · 클럽 확신 ${Math.round((x.club_conf || 0) * 100)}%</small></div>`).join('')}
   ${r.flight_numbers ? `<div><b>${esc(r.flight_numbers.name)}</b><small>스크린 숫자 구질 · ${esc(r.flight_numbers.path_note)}</small></div>` : ''}</div>
   ${(r.ranges_why || []).length ? `<p class="note">맞춤 기준: ${r.ranges_why.map(esc).join(' ')}</p>` : ''}</div>
  <h3>오늘의 레슨 포인트 (근본 원인부터 ${r.lessons.length}개)</h3>
  ${r.lessons.map((L, i) => `<div class="card lesson ${L.root ? 'root' : ''}"><div class="rowsb"><h3>${i + 1}. ${esc(L.name)}</h3><span class="tag">${esc(L.phase)} · ${L.view === 'face' ? '정면' : L.view === 'dtl' ? '후방' : '공통'}${L.root ? ' · 근본 원인' : ''}</span></div>
     <p><b>보인 것</b> ${esc(L.what)}</p><p><b>왜 문제인가</b> ${esc(L.why)}</p>
     ${L.flow && L.flow.length > 1 ? `<div class="flow">${L.flow.map((x) => `<span>${esc(x.name.split('(')[0])} <em>${esc(x.phase)}</em></span>`).join('<em>→</em>')}</div>` : ''}
     <p class="muted">${esc(L.chain)}</p><p>${esc(L.effect)}</p>
     ${L.drills.map((x) => `<div class="drill"><b>${esc(x.name)}</b> — ${esc(x.how)} <span class="muted">(${esc(x.reps)})</span></div>`).join('')}
     ${gVizBlock(L, d)}</div>`).join('') || '<div class="card">큰 문제는 보이지 않습니다. 👍</div>'}
  <div class="card"><h3>8단계 사진 (하늘색 = 이론 스윙, 체형 맞춤)</h3>${d.sheets.map((v) => `<p class="muted">${esc(vk[v])}</p><img class="sheet" src="${gM(`/media/golf_sheet?s=${d.session.id}&v=${v}&t=${Date.now()}`)}">`).join('')}</div>
  <div class="card"><div class="rowsb"><h3>측정값 vs 기준</h3><div class="pills">
     <label><input type="checkbox" data-gf="face" ${f.face ? 'checked' : ''}>정면 항목</label><label><input type="checkbox" data-gf="dtl" ${f.dtl ? 'checked' : ''}>후방 항목</label>
     <label><input type="checkbox" data-gf="any" ${f.any ? 'checked' : ''}>템포</label><label><input type="checkbox" data-gf="onlyBad" ${f.onlyBad ? 'checked' : ''}>기준 밖만</label></div></div>
   <table class="gm"><tr><th>항목</th><th>값</th><th>기준</th><th style="width:28%">위치</th><th>판정</th></tr>
   ${rows.map((t) => `<tr><td>${esc(t.name)}<br><small class="muted">${esc(t.note || '')}</small></td><td class="v">${t.value ?? '-'}${t.value != null ? esc(t.unit) : ''}</td><td>${t.lo} ~ ${t.hi}${esc(t.unit)}</td><td>${bar(t)}</td><td class="g-${t.grade}">${gk[t.grade]}</td></tr>`).join('')}</table>
   <p class="note">카메라 1대(2D) 추정값입니다. 회전량은 어깨·골반 폭 변화로 어림해 ±10도 정도 오차가 있을 수 있고, 클럽 수치는 클럽 확신이 낮으면 비워 둡니다.</p></div>
  <div class="grid2"><div class="card"><h3>4주 연습 계획</h3>${r.plan.map((w) => `<div class="drill"><b>${w.week}주차 · ${esc(w.focus)}</b><br>${w.session.map(esc).join('<br>')}</div>`).join('')}</div>
   <div class="card"><h3>체형·조건 맞춤 메모</h3>${(r.body || []).map((t) => `<p>${esc(t)}</p>`).join('') || '<p class="muted">특이 사항 없음</p>'}
    <h3>이론 골격과 차이(임팩트)</h3>${per.map(([v, x]) => `<p class="muted">${esc(vk[v])}: ${Object.entries((x.gaps || {}).impact || {}).map(([k, g]) => `${({ head: '머리', pelvis: '골반', hands: '손', clubhead: '클럽 헤드' })[k]} ${g.d}cm`).join(' · ')}</p>`).join('')}</div></div>
  <div class="row"><button class="primary" id="gToMake">영상·썸네일 만들기 →</button></div>`;
  $$('[data-gf]').forEach((c) => c.onchange = () => { G.filt[c.dataset.gf] = c.checked; gRenderReport(); });
  $('#gToMake').onclick = () => gStep('make');
  $$('[data-gviz]').forEach((b) => b.onclick = guard(async () => handleJob(await gApi({ action: 'viz', session: d.session.id }))));
}

// 레슨 카드: 이론 그림(흔한 실수 vs 이론)·연습 그림을 반복 재생, 근거 자료 링크
function gVizBlock(L, d) {
  const have = d.viz || [], sid = d.session.id, t = L.theory;
  const vid = (f, cap) => have.includes(f) ? `<figure class="gviz"><video src="${gM(`/media/golf_viz?s=${sid}&f=${encodeURIComponent(f)}&t=${Date.now()}`)}" autoplay loop muted playsinline></video><figcaption>${cap}</figcaption></figure>` : '';
  const a = vid(`viz_${L.id}.mp4`, '이론으로 보기 · 빨강 = 흔한 실수, 하늘색 = 이론'), b = vid(`drill_${L.id}.mp4`, '연습 방법 그림 · ' + esc((L.drills[0] || {}).name || ''));
  const src = t ? `<p class="note">이론: ${esc(t.text)} <a href="${esc(t.url)}" target="_blank" rel="noopener">참고: ${esc(t.src)}</a></p>` : '';
  if (!a && !b) return src + `<button class="sm" data-gviz>🎞 이론·연습 그림 만들기</button>`;
  return src + `<div class="gvizrow">${a}${b}</div>`;
}

// ---------------------------------------------------------------- 4. 영상·썸네일
function gRenderMake() {
  const d = G.data, sid = d.session.id;
  const fxs = [['skeleton', '관절 선'], ['hands', '손가락'], ['club', '클럽'], ['trail', '클럽 헤드 궤적'], ['ghost', '이론 스윙 골격'],
    ['stage_voice', '단계별 음성 설명'], ['theory', '이론 그림 설명'], ['drill_anim', '연습법 그림']];
  G.fx = G.fx || { skeleton: true, hands: true, club: true, trail: true, ghost: true };
  ['stage_voice', 'theory', 'drill_anim'].forEach((k) => { if (G.fx[k] === undefined) G.fx[k] = true; });
  G.fx.style = G.fx.style || 'simple';
  $('#gp-make').innerHTML = `
  <div class="grid2"><div class="card"><h3>영상 만들기</h3>
    <div class="grid4"><label class="gfield"><b>색 템플릿</b><select id="gTheme"><option value="green">그린 리포트</option><option value="night">나이트 네온</option><option value="white">화이트 미니멀</option><option value="gold">골드 클래식</option></select></label>
      <label class="gfield"><b>코치 음성</b><select id="gVoice"><option value="windows">윈도우 기본(무료)</option><option value="supertonic">Supertonic(무료, 자연스러움)</option><option value="gemini">Gemini(유료)</option><option value="openai">OpenAI(유료)</option><option value="off">음성 없이 자막만</option></select></label>
      <label class="gfield"><b>배경 음악</b><select id="gMusic"><option value="auto">자동 생성</option><option value="">없음</option></select></label>
      <label class="gfield"><b>슬로 모션</b><select id="gSlow"><option value="3">1/3</option><option value="4" selected>1/4</option><option value="6">1/6</option></select></label>
      <label class="gfield"><b>겹쳐 보기 스타일</b><select id="gStyle"><option value="simple" ${G.fx.style !== 'detail' ? 'selected' : ''}>단순 비교(흰 선 = 나, 하늘색 = 이론, 빨강 = 고칠 부위 + 말풍선)</option><option value="detail" ${G.fx.style === 'detail' ? 'selected' : ''}>상세(부위별 색·손가락·단계별 궤적)</option></select></label></div>
    <div class="pills" style="margin:10px 0">${fxs.map(([k, n]) => `<label><input type="checkbox" data-fx="${k}" ${G.fx[k] ? 'checked' : ''}>${n}</label>`).join('')}</div>
    <label class="gfield"><b>숏폼 첫 문구(비우면 자동)</b><input id="gHook" placeholder="예: 슬라이스, 이것 때문입니다"></label>
    <div class="row"><button class="primary" id="gLong">🎬 롱폼(가로) 만들기</button><button id="gShort">📱 숏폼(세로) 만들기</button></div>
    <p class="note">만든 영상과 제목·설명·태그(.meta.json)는 '공통 → 유튜브 업로드'에 자동으로 뜹니다. 유료 음성은 설정에서 키와 한도를 정하세요(Gemini TTS 약 1분 몇십 원 수준, 확인 필요).</p></div>
   <div class="card"><h3>썸네일 (롱폼·숏폼 한 번에)</h3><div class="tcand" id="gTc">${(d.thumb_text || []).map((t, i) => `<label><input type="radio" name="gtc" value="${i}" ${i === 0 ? 'checked' : ''}><b>${esc(t.title)}</b><span class="muted">${esc(t.badge)}</span></label>`).join('')}</div>
    <div class="grid4" style="margin-top:8px"><label class="gfield"><b>제목 직접</b><input id="gTT" placeholder="비우면 위에서 고른 문구"></label><label class="gfield"><b>배지</b><input id="gTB"></label>
      <label class="gfield"><b>장면</b><select id="gTE"><option value="top">톱</option><option value="impact">임팩트</option><option value="finish">피니시</option><option value="address">어드레스</option></select></label></div>
    <div class="pills" style="margin:8px 0"><label><input type="checkbox" id="gTAI">AI 배경(설정의 Gemini 키 사용)</label></div>
    <button class="primary" id="gThumb">🖼 썸네일 2장 만들기</button></div></div>
  <div class="card"><h3>만든 결과물</h3><div class="outs">${(d.outs || []).map((o) => `<div class="o">${o.name.endsWith('.mp4') ? `<video src="${gM(`/media/golf_out?s=${sid}&f=${encodeURIComponent(o.name)}`)}" controls preload="metadata"></video>` : `<img src="${gM(`/media/golf_out?s=${sid}&f=${encodeURIComponent(o.name)}`)}">`}
     <div class="row rowsb"><small>${esc(o.name)} · ${(o.size / 1e6).toFixed(1)}MB</small><span><a href="${gM(`/media/golf_out?s=${sid}&f=${encodeURIComponent(o.name)}&dl=1`)}">받기</a> <button class="ghost sm" data-del="${esc(o.name)}">지우기</button></span></div></div>`).join('') || '<p class="muted">아직 없습니다.</p>'}</div>
   <div class="row"><button class="sm" data-goto="upload">⬆ 유튜브 업로드로 가기</button></div></div>`;
  $$('[data-fx]').forEach((c) => c.onchange = () => G.fx[c.dataset.fx] = c.checked);
  $('#gStyle').onchange = (e) => G.fx.style = e.target.value;
  const common = () => ({ session: sid, theme: $('#gTheme').value, voice: $('#gVoice').value, music: $('#gMusic').value, slow: +$('#gSlow').value, fx: G.fx });
  $('#gLong').onclick = guard(async () => handleJob(await gApi({ action: 'render', kind: 'long', ...common() })));
  $('#gShort').onclick = guard(async () => handleJob(await gApi({ action: 'render', kind: 'short', hook: $('#gHook').value, ...common(), theme: $('#gTheme').value === 'green' ? 'night' : $('#gTheme').value })));
  $('#gThumb').onclick = guard(async () => {
    const i = +(($('input[name=gtc]:checked') || {}).value || 0), t = (d.thumb_text || [])[i] || {};
    handleJob(await gApi({ action: 'thumb', session: sid, both: true, title: $('#gTT').value || t.title, badge: $('#gTB').value || t.badge, event: $('#gTE').value, theme: $('#gTheme').value, ai: $('#gTAI').checked }));
  });
  $$('[data-del]').forEach((b) => b.onclick = guard(async () => { if (!confirm(b.dataset.del + ' 을(를) 지울까요?')) return; await gApi({ action: 'del_out', session: sid, file: b.dataset.del }); await gLoad(); gRenderMake(); }));
}
setSport(S.sport, true);
