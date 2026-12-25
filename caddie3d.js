// ================================================================ 골프 캐디 3D 코스 (three.js r187, web/vendor 에 포함 — 인터넷 없이 동작)
// 지형 고도(caddie_engine 의 H.zAt) 위에 2D 야디지 그림을 입혀 홀을 3D로 보여 주고, 추천 샷의 물리 궤적을 날려 본다.
import * as THREE from './vendor/three.module.js';      // 상대 경로: PC(/), 휴대폰 앱(GitHub Pages 하위 폴더) 모두 동작
import { OrbitControls } from './vendor/OrbitControls.js';

const ST = { renderer: null, scene: null, camera: null, controls: null, raf: 0, flyPath: null, ballMesh: null, t: 0, flying: false, H: null, home: null };

function texCanvas(H, x0, x1, y0, y1, o) {
  o = o || {};
  const CD = window.CaddieDraw, W = o.texW || 2048, sc = W / (x1 - x0), Hh = Math.round((y1 - y0) * sc);
  const c = document.createElement('canvas'); c.width = W; c.height = Math.min(4096, Hh);
  const k = c.height / Hh;
  const T = { toS: (x, y) => [(x - x0) * sc, (y1 - y) * sc * k], toW: (sx, sy) => [sx / sc + x0, y1 - sy / (sc * k)], sc: sc, w: W, h: c.height };
  const ctx = c.getContext('2d');
  CD.drawHole(ctx, H, T, { rings: false, reliefCell: 8, reliefLines: 26, reliefAlpha: 0.6, legend: false, photo: o.photo, slopeView: o.slopeView || null, slopeStill: true, slopeSpacing: 64 });      // 경사 보기: 3D 바닥에는 멈춘 그림(흐름은 격자+화살표)
  if (o.trace && o.trace.length && CD.trace) {          // 라운드 기록: 공 위치·이동 선을 바닥 그림에도(가로세로 비율 k 보정)
    ctx.save(); ctx.scale(1, k); const T2 = Object.assign({}, T, { toS: (x, y) => [(x - x0) * sc, (y1 - y) * sc] });
    CD.trace(ctx, T2, o.trace, { r: Math.max(12, 2.2 * sc), font: Math.max(13, 2.4 * sc), dist: false }); ctx.restore();
  }
  return c;
}

export function render(canvas, H, o) {
  cancelAnimationFrame(ST.raf);
  const box = canvas.parentNode, w = box.clientWidth || 900, h = o.h || Math.max(420, Math.min(window.innerHeight - 260, 640));
  if (!ST.renderer || ST.renderer.domElement !== canvas) {
    if (ST.renderer) { try { ST.renderer.dispose(); ST.renderer.forceContextLoss(); } catch (e) { /* 예전 캔버스 정리 실패는 무시 */ } }
    ST.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    ST.renderer.setPixelRatio(Math.min(o.pr || 2, window.devicePixelRatio || 1));
  }
  ST.renderer.setSize(w, h, true);
  const scene = ST.scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9cc9ef); scene.fog = new THREE.Fog(0x9cc9ef, 600, 1600);
  const ex = o.ex || 2;
  // 홀 범위
  const TR = (o.trace || []).filter((q) => q && q.p && isFinite(q.p[0]) && isFinite(q.p[1]));
  const P = [H.tee, [0, 0]].concat(H.line).concat(H.green).concat(TR.map((q) => q.p));
  let x0 = Math.min(...P.map((p) => p[0])) - 70, x1 = Math.max(...P.map((p) => p[0])) + 70, y0 = Math.min(...P.map((p) => p[1])) - 70, y1 = Math.max(...P.map((p) => p[1])) + 70;
  const step = 3, nx = Math.min(260, Math.ceil((x1 - x0) / step)), ny = Math.min(260, Math.ceil((y1 - y0) / step));
  const z0 = H.zAt(H.tee[0], H.tee[1]);
  const geo = new THREE.PlaneGeometry(x1 - x0, y1 - y0, nx, ny);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + (x0 + x1) / 2, y = pos.getY(i) + (y0 + y1) / 2;
    pos.setXYZ(i, x, y, (H.zAt(x, y) - z0) * ex);
  }
  geo.computeVertexNormals();
  const tex = new THREE.CanvasTexture(texCanvas(H, x0, x1, y0, y1, o)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = o.texW ? 4 : 8;
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 }));
  const world = new THREE.Group(); world.rotation.x = -Math.PI / 2;       // 지도 좌표(x 동, y 북, z 위) → three(y 위)
  world.add(mesh); scene.add(world);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x355f2e, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-300, 500, 200); scene.add(sun);
  const zp = (x, y, dz = 0) => new THREE.Vector3(x, y, (H.zAt(x, y) - z0) * ex + dz);
  // 핀 깃대
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 7, 8), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  pole.rotation.x = Math.PI / 2; pole.position.copy(zp(0, 0, 3.5)); world.add(pole);
  const flag = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(3.2, 0, -0.8), new THREE.Vector3(0, 0, -1.6)]), new THREE.MeshBasicMaterial({ color: 0xff3b5c, side: THREE.DoubleSide }));
  flag.position.copy(zp(0, 0, 7)); world.add(flag);
  // 티 표시
  const tee = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 0.6), new THREE.MeshStandardMaterial({ color: 0xffffff })); tee.position.copy(zp(H.tee[0], H.tee[1], 0.3)); world.add(tee);
  // 공
  const from = o.ball || (TR.length ? TR[0].p : H.tee);
  ST.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x333333 }));
  ST.ballMesh.position.copy(zp(from[0], from[1], 1.1)); world.add(ST.ballMesh);
  // 추천 샷 궤적: 엔진 물리로 다시 계산(path)
  ST.flyPath = null;
  const R = o.res;
  if (R && R.ev && o.ball) {
    const E = window.CaddieEngine, b = R.ev.best, vx = b.aim[0] - from[0], vy = b.aim[1] - from[1], d = Math.hypot(vx, vy), ux = vx / d, uy = vy / d;
    const c = E.CLUB[b.club], v = E.calibrate(b.club, o.bag[b.club].carry);
    const r = E.fly({ v, launch: c.launch, spin: c.spin, rho: o.cond.rho, along: b.along, cross: b.cross, dz: H.zAt(b.aim[0], b.aim[1]) - H.zAt(from[0], from[1]), path: true });
    const zs = H.zAt(from[0], from[1]) - z0;
    const pts = r.path.map(([s, l, z]) => new THREE.Vector3(from[0] + ux * s + uy * l, from[1] + uy * s - ux * l, (zs + z) * ex + 1.1));
    ST.flyPath = pts;
    world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffd34d, linewidth: 2 })));
    const land = pts[pts.length - 1];
    const ring = new THREE.Mesh(new THREE.RingGeometry(b.sd.long * 0.9, b.sd.long, 48), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    ring.position.set(land.x, land.y, land.z + 0.3); ring.scale.set(1, b.sd.lat / b.sd.long, 1); ring.rotation.z = Math.atan2(uy, ux); world.add(ring);
  }
  // 라운드 기록(o.trace): 샷마다 포물선(퍼트는 땅에 붙은 선), 자리마다 번호 표지 — '샷 순서대로 보기'는 이 길을 따라 공이 움직임
  if (TR.length) {
    const all = [];
    const tag = (txt, bg) => { const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d');
      x.font = '700 44px system-ui, sans-serif'; const w = Math.min(246, x.measureText(txt).width + 36);
      x.fillStyle = bg; x.beginPath(); x.roundRect ? x.roundRect((256 - w) / 2, 14, w, 68, 22) : x.rect((256 - w) / 2, 14, w, 68); x.fill();
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 128, 50, 236);
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true, sizeAttenuation: false })); sp.scale.set(0.19, 0.071, 1); sp.renderOrder = 5; return sp; };      // 화면에서 늘 같은 크기
    TR.forEach((q, i) => {
      const out = q.kind === 'out', putt = q.kind === 'putt';
      const m = new THREE.Mesh(new THREE.SphereGeometry(out ? 1.5 : 1.3, 16, 12), new THREE.MeshStandardMaterial({ color: out ? 0xff3b5c : putt ? 0xeafff2 : i === 0 ? 0xffffff : 0xffe46b, emissive: 0x222222 }));
      m.position.copy(zp(q.p[0], q.p[1], 1.3)); world.add(m);
      const nx = TR[i + 1]; let d = 0;
      if (nx) {
        d = Math.hypot(nx.p[0] - q.p[0], nx.p[1] - q.p[1]);
        const n = putt || d < 12 ? 10 : 28, top = putt || d < 12 ? 0 : Math.max(4, Math.min(34, d * 0.16)) * Math.max(1, ex * 0.6), pts = [];
        for (let j = 0; j <= n; j++) { const t = j / n, x = q.p[0] + (nx.p[0] - q.p[0]) * t, y = q.p[1] + (nx.p[1] - q.p[1]) * t;
          const a = zp(q.p[0], q.p[1]).z, b = zp(nx.p[0], nx.p[1]).z;
          pts.push(top ? new THREE.Vector3(x, y, a + (b - a) * t + top * 4 * t * (1 - t) + 1.2) : zp(x, y, 0.9)); }
        const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, putt ? 0.28 : 0.45, 6, false), new THREE.MeshBasicMaterial({ color: q.pen > 0 ? 0xff6b7f : putt ? 0xeafff2 : 0xffe46b }));
        world.add(tube); pts.forEach((v) => all.push(v));
      }
      if (!putt || out) { const sp = tag(out ? '⚑ 홀 마침' : `${q.n != null ? q.n : i + 1}${q.club ? ' ' + q.club : ''}${d >= 3 ? ' ' + Math.round(d) + 'm' : ''}`, out ? 'rgba(255,59,92,.92)' : 'rgba(6,18,43,.86)');
        sp.position.copy(zp(q.p[0], q.p[1], out ? 13 : 9)); world.add(sp); }
    });
    if (all.length > 1) ST.flyPath = all;
  }
  // 카메라: 티(또는 공) 뒤 위에서 핀 쪽으로
  const cam = ST.camera = new THREE.PerspectiveCamera(50, w / h, 1, 5000);
  const dx = -from[0], dy = -from[1], dd = Math.hypot(dx, dy) || 1;
  const eye = new THREE.Vector3(from[0] - dx / dd * 70, from[1] - dy / dd * 70, (H.zAt(from[0], from[1]) - z0) * ex + 45);
  const tgt = new THREE.Vector3(from[0] + dx * 0.55, from[1] + dy * 0.55, 0);
  const toThree = (v) => new THREE.Vector3(v.x, v.z, -v.y);
  cam.position.copy(toThree(eye)); ST.home = { eye: toThree(eye), tgt: toThree(tgt), top: new THREE.Vector3((x0 + x1) / 2, Math.max(x1 - x0, y1 - y0) * 1.1, -(y0 + y1) / 2 + 1), ttop: new THREE.Vector3((x0 + x1) / 2, 0, -(y0 + y1) / 2) };
  if (ST.controls) ST.controls.dispose();
  const ctl = ST.controls = new OrbitControls(cam, canvas); ctl.target.copy(ST.home.tgt); ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI * 0.49; ctl.update();
  ST.flying = false;
  const loop = () => {
    ST.raf = requestAnimationFrame(loop);
    if (ST.flying && ST.flyPath) {
      ST.t += 1; const i = Math.min(ST.flyPath.length - 1, Math.floor(ST.t / 2));
      ST.ballMesh.position.copy(ST.flyPath[i]); if (i >= ST.flyPath.length - 1) ST.flying = false;
    }
    ctl.update(); ST.renderer.render(scene, cam);
  };
  loop();
}
export function fly() { if (!ST.flyPath) { (window.snack || console.log)('홀 공략 화면에서 공 위치를 먼저 정해 주세요.', true); return; } ST.t = 0; ST.flying = true; }
export function top() { if (!ST.home) return; ST.camera.position.copy(ST.home.top); ST.controls.target.copy(ST.home.ttop); ST.controls.update(); }
export function stop() { cancelAnimationFrame(ST.raf); }
