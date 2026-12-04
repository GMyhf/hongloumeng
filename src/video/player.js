// In-page video frame renderer (driven by tools/render-video.mjs):
//   window.__videoInfo()                     → { fps, xfade, segments: [{ shot, frames }] }
//   window.__renderVideoFrame(seg, frame, spp) → PNG data URL of that frame
//   window.__tourCheck(opts)                 → 漫游路线净空校验（第 3 轮 director，见下）
// Each frame accumulates `spp` sub-frames spread over the shutter interval: camera, animation time,
// sub-pixel jitter, soft-shadow jitter (and DOF) all vary per sub-frame → true motion blur + AA.
//
// 漫游段（seg.tour，src/video/route.js）：每帧先用"本帧中心时刻的机位"调一次 engine.applyShot（合成镜头 id 'tour'，
// 观感取 LOOKS[seg.look]）。方案恒为白天（schemeOf('tour') === 'day'）。
// 第 5 轮 lod：成片模式（?video=1，render-video.mjs 打开页面时带上）下，植被、叠石、道具 / 花草的选档不再随机位逐帧走，
// 而是查 src/video/film.js 按整条路线预排的时间表（提前换细、换档跨 0.8 s 抖动淡变：子样本之间重排在淡变的系统）；
// instcull 的远处粗模关闭；地形用按整条路线规划的网格（terrain/shotlod.js 'tour' 集）。实例的视锥剔除仍逐帧做（画面外，不可见）。
//   ?filmLod=off 退回原来的逐帧按机位选档（对比用）；?lodH=2160 低分辨率试渲按 4K 的画面高度选档。
//   window.__lodAudit({ step, from, to })：不渲染，沿路线逐帧 applyShot，统计各系统"画面内可见对象的换档次数"。
import * as THREE from 'three';
import { FPS, XFADE, SHUTTER, SEQUENCE, TOUR, cameraAt } from './sequence.js';
import { LOOKS } from '../world/looks.js';
import { heightAt } from '../world/heightfield.js';
import { SKY } from '../core/sky.js'; // perf r3：重做帧时复原逐样本计数
import { FILM, filmSubSample } from './film.js';
import { SHADOW_CULL } from '../core/shadowcull.js';
import { allSets } from '../props/lod.js';
import { ROCK_BATCHES } from '../rockery/batch.js';

const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 漫游段在时刻 t 的合成镜头：机位来自路线，观感来自 LOOKS[seg.look]，高空时大气渐变到 LOOKS[seg.lookAerial] */
function tourShot(engine, seg, t) {
  const c = TOUR.at(t);
  const L0 = LOOKS[seg.look] || {}, L1 = LOOKS[seg.lookAerial] || null;
  const shot = {
    id: 'tour', name: seg.name, pos: c.pos, target: c.target, fov: c.fov,
    sun: { ...(L0.sun || {}) }, grade: { ...(L0.grade || {}) }, atmo: { ...(L0.atmo || {}) }, sky: { ...(L0.sky || {}) },
    envIntensity: L0.envIntensity,
  };
  // 离地 40 → 110 m：大气与曲线目标渐变到鸟瞰镜头（默认值取引擎快照，两边缺的键按默认值补）
  const k = L1 ? smooth01(40, 110, c.pos[1] - heightAt(c.pos[0], c.pos[2])) : 0;
  if (k > 0 && engine._defaults) {
    const val = (v) => (v?.toArray ? v.toArray() : Array.isArray(v) ? v : typeof v === 'number' ? v : null);
    const mix = (a, b) => (Array.isArray(a) && Array.isArray(b) && a.length === b.length ? a.map((x, i) => x + (b[i] - x) * k)
      : typeof a === 'number' && typeof b === 'number' ? a + (b - a) * k : k < 0.5 ? a : b);
    for (const key of new Set([...Object.keys(L0.atmo || {}), ...Object.keys(L1.atmo || {})])) {
      const d = val(engine._defaults.ATMO[key]);
      const a = L0.atmo?.[key] ?? d, b = L1.atmo?.[key] ?? d;
      if (a != null && b != null) shot.atmo[key] = mix(a, b);
    }
    if (L0.grade?.uLevelTarget && L1.grade?.uLevelTarget) shot.grade.uLevelTarget = mix(L0.grade.uLevelTarget, L1.grade.uLevelTarget);
  }
  return { shot, cam: c };
}

/** 成片模式：本帧的时间表状态（applyShot 之前设好，各系统的 onShot 按子样本 0 选档） */
function filmFrame(frame, spp) {
  FILM.active = FILM.on;
  FILM.frame = frame; FILM.t = frame / FPS; FILM.spp = Math.max(1, spp); FILM.sub = 0;
  for (const s of FILM.systems) s.key = frame + ':0';
}

/**
 * 成片模式：阴影低模 / 子纹素剔除用的每级联固定纹素（core/shadowcull.js SHADOW_CULL.fixedTexel）。
 * 取路线起点视场角下 three 默认级联盒子（只取决于投影，与机位无关）的纹素 × 0.7（贴合后的盒子通常约为默认的 0.6–0.8），
 * 与从哪一帧开始渲染无关（断点续渲一致）。
 */
function filmShadowTexel(engine) {
  if (SHADOW_CULL.fixedTexel || !FILM.on || FILM.mode === 'off') return;
  const cam = engine.camera, L = engine.lighting, csm = L?.csm;
  if (!csm) return;
  const fov = cam.fov, asp = cam.aspect, near = cam.near, far = cam.far;
  cam.fov = TOUR.at(0).fov; cam.aspect = engine.width / engine.height; cam.near = 0.5; cam.far = 60000; cam.updateProjectionMatrix();
  L.refreshCSM();
  SHADOW_CULL.fixedTexel = csm.lights.map((l) => (0.7 * 2 * (l.shadow.camera.userData.__defHW0 ?? 0)) / (csm.shadowMapSize || SHADOW_CULL.mapSize) || null);
  cam.fov = fov; cam.aspect = asp; cam.near = near; cam.far = far; cam.updateProjectionMatrix();
  L.refreshCSM();
  console.log(`[film] 阴影低模固定纹素：${SHADOW_CULL.fixedTexel.map((t) => (t ?? 0).toFixed(3)).join(' / ')} m`);
}

export function setupVideo(engine, SHOTS) {
  const shotById = (id) => SHOTS.find((s) => String(s.id) === String(id));
  if (FILM.on) {
    FILM.H = Number(engine.params?.get?.('lodH')) || engine.height;
    // instcull 的"远处小实例换粗模"按当前机位的投影像素选，运镜中会跳档：成片模式关闭（只保留视锥剔除）
    if (FILM.mode !== 'off' && engine.instCull) engine.instCull.lod = false;
    console.log(`[film] 成片 LOD：${FILM.mode}，选档画面高 ${FILM.H} px`);
  }
  const segs = SEQUENCE.map((g, i) => {
    const last = i === SEQUENCE.length - 1;
    // every segment except the last carries the cross-dissolve tail (already included in dur)
    return { ...g, frames: Math.round(g.dur * FPS), last };
  });
  let current = -1;

  window.__videoInfo = () => ({ fps: FPS, xfade: XFADE, segments: segs.map((s) => ({ shot: s.tour ? 'tour' : s.shot, frames: s.frames, dur: s.dur })) });

  window.__renderVideoFrame = async (si, frame, spp = 8, timeShift = 0) => {
    const seg = segs[si];
    let shot, camAt;
    if (seg.tour) {
      // 每帧按中心时刻的机位重设镜头（实例剔除、观感渐变；成片模式下 LOD 查时间表）；子帧只动相机
      filmFrame(frame, spp);
      filmShadowTexel(engine);
      const r = tourShot(engine, seg, frame / FPS);
      engine.applyShot(r.shot);
      shot = r.shot; current = -1;
      camAt = (tLocal) => TOUR.at(tLocal);
    } else {
      FILM.active = false;
      shot = shotById(seg.shot);
      if (current !== si) { engine.applyShot(shot); current = si; }
      camAt = (tLocal) => cameraAt(shot, seg, tLocal / seg.dur);
    }
    const cam = engine.camera;
    const gl = engine.renderer.getContext();
    engine.ensurePatched();
    engine.pipeline.begin();
    // perf r3（确定性）：本帧里有"着色器程序 × 渲染目标"组合是本页第一次绘制（见 engine._watchDraws）→ 整帧重做一次，
    // 断点续渲后的第一帧与连续渲染时的同一帧一致
    const watch = engine._progWatch, frame0 = SKY.uFrame.value;
    let redo = 0, fresh = false;
    for (let i = 0; i < spp; i++) {
      if (watch) watch.fresh = false;
      // sub-frame time within the shutter interval (centred on the frame time)
      const tLocal = (frame + SHUTTER * ((i + 0.5) / spp - 0.5)) / FPS;
      const c = camAt(tLocal);
      cam.fov = c.fov; cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(c.target[0], c.target[1], c.target[2]);
      if (shot.roll) cam.rotateZ((shot.roll * Math.PI) / 180);
      cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      if (c.dof) engine.shot.dof = c.dof;
      engine.setTime(seg.time + tLocal + timeShift); // timeShift: retry knob for a frame that hung the GPU
      // 成片：本帧有对象在淡变的系统按子样本 i 重排（抖动淡变）；重做（i 从 0 重来）时同样按 i 排
      if (seg.tour) filmSubSample(i);
      if (i === 0) engine.lighting.refreshCSM();
      engine.lighting.updateLens?.();
      engine.renderSample(i, { jitter: true });
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (sync) {
        for (let k = 0; k < 20000 && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED; k++) await new Promise((r) => setTimeout(r, 2));
        gl.deleteSync(sync);
      }
      fresh ||= !!watch?.fresh;
      if (fresh && i === spp - 1 && redo < 2) { redo++; fresh = false; SKY.uFrame.value = frame0; engine._resetCaches(); engine.pipeline.begin(); i = -1; }
    }
    engine.pipeline.resolve(null, si * 1000 + frame); // grain varies per frame
    // guard: a lost / broken GL context silently yields blank frames → fail loudly so the harness restarts
    if (gl.isContextLost()) throw new Error('webgl context lost');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const W = engine.canvas.width, H = engine.canvas.height, px = new Uint8Array(4);
    let lit = 0;
    for (const [fx, fy] of [[0.25, 0.3], [0.5, 0.5], [0.75, 0.7], [0.3, 0.8], [0.7, 0.2]]) {
      gl.readPixels(Math.floor(W * fx), Math.floor(H * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (px[3] > 0 && px[0] + px[1] + px[2] > 6) lit++;
    }
    if (lit < 2) throw new Error('blank frame (render produced no image)');
    return engine.canvas.toDataURL('image/png');
  };

  /**
   * LOD 跳档审计（第 5 轮 lod）：不渲染，沿路线每 step 帧调一次 applyShot（与正式渲染同一条路径），读各系统给每个对象
   * 选的档，统计"相邻两次采样都在画面内（真实视锥）、投影直径 ≥ minPx 像素、档却变了"的对象数 = 跳档次数。
   * 成片模式下读的是不含淡变的目标档：换档都跨 FILM.fade 秒淡变，单列为"淡变换档"。
   * 返回 { frames, mode, systems: { 名: { items, switches } }, total, perSecond: [每秒跳档数], worst: [{ frame, t, n, sys }] }
   */
  window.__lodAudit = async ({ step = 1, from = 0, to = Infinity, minPx = 3, si = 0 } = {}) => {
    const seg = segs[si];
    if (!seg?.tour) return { error: 'segment is not a tour' };
    const H = FILM.H || engine.height;
    const cols = [];
    // 植被：v.ctr = (x, 冠中心 y, z, 高)；档 = v.drawnLv（127 = 不画）
    for (const v of engine.registry.vegetation?.variants || []) {
      if (!v.inst.length) continue;
      cols.push({ sys: 'vegetation', n: v.inst.length, sph: (i, o) => { o[0] = v.ctr[i * 4]; o[1] = v.ctr[i * 4 + 1]; o[2] = v.ctr[i * 4 + 2]; o[3] = v.ctr[i * 4 + 3] * 0.5; }, lv: (i) => (v.drawnLv ? v.drawnLv[i] : 127) });
    }
    // 道具 / 花草（InstSet）：档 = lastLevel（levels.length = 不画）
    for (const st of allSets()) {
      if (!st.items.length) continue;
      const it = st.items;
      cols.push({ sys: 'instset', name: st.name, n: it.length, sph: (i, o) => { o[0] = it[i].x; o[1] = it[i].y + it[i].size * 0.5; o[2] = it[i].z; o[3] = it[i].size * 0.5; }, lv: (i) => (st.lastLevel ? st.lastLevel[i] : -1) });
    }
    // 叠石分档
    for (const b of ROCK_BATCHES) for (const T of b._tiers || []) {
      cols.push({ sys: 'rockery', n: T.mats.length, sph: (i, o) => { o[0] = T.sph[i * 4]; o[1] = T.sph[i * 4 + 1]; o[2] = T.sph[i * 4 + 2]; o[3] = T.sph[i * 4 + 3]; }, lv: (i) => (T.lastLevel ? T.lastLevel[i] : -1) });
    }
    const prev = cols.map((c) => new Int16Array(c.n).fill(-999));
    const res = { mode: FILM.on ? FILM.mode : 'nofilm', step, minPx, frames: 0, systems: {}, total: 0, perSecond: [], worst: [] };
    for (const c of cols) { res.systems[c.sys] ||= { items: 0, switches: 0 }; res.systems[c.sys].items += c.n; }
    const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sp = new THREE.Sphere(), o = [0, 0, 0, 0];
    const nF = Math.min(seg.frames - 1, to);
    for (let f = from; f <= nF; f += step) {
      filmFrame(f, 1);
      engine.applyShot(tourShot(engine, seg, f / FPS).shot);
      const cam = engine.camera;
      cam.updateMatrixWorld(true);
      fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const focal = H / (2 * Math.tan((cam.fov * Math.PI) / 360)), cp = cam.position;
      let nFrame = 0; const bySys = {};
      cols.forEach((c, ci) => {
        const P = prev[ci];
        for (let i = 0; i < c.n; i++) {
          c.sph(i, o);
          sp.center.set(o[0], o[1], o[2]); sp.radius = o[3];
          const d = Math.max(0.5, Math.hypot(o[0] - cp.x, o[1] - cp.y, o[2] - cp.z));
          const vis = (2 * o[3] * focal) / d >= minPx && fr.intersectsSphere(sp);
          const l = c.lv(i);
          if (vis && P[i] !== -999 && P[i] !== l) { nFrame++; bySys[c.sys] = (bySys[c.sys] || 0) + 1; res.systems[c.sys].switches++; }
          P[i] = vis ? l : -999;
        }
      });
      res.frames++; res.total += nFrame;
      const sec = Math.floor(f / FPS);
      res.perSecond[sec] = (res.perSecond[sec] || 0) + nFrame;
      if (nFrame) res.worst.push({ frame: f, t: +(f / FPS).toFixed(2), n: nFrame, sys: bySys });
      if (f % 300 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    res.worst.sort((a, b) => b.n - a.n); res.worst = res.worst.slice(0, 30);
    for (let k = 0; k < res.perSecond.length; k++) res.perSecond[k] ||= 0;
    res.film = FILM.stats;
    // 布置指纹：成片模式的构建期改动（景区精度、叠石精模组）不应挪动任何树、石、花草
    let h = 2166136261;
    const mix = (v) => { h = Math.imul(h ^ Math.round(v * 100), 16777619) >>> 0; };
    for (const v of engine.registry.vegetation?.variants || []) for (const it of v.inst) { mix(it.x); mix(it.z); mix(it.h); }
    const nVeg = h;
    for (const st of allSets()) for (const it of st.items) { mix(it.x); mix(it.z); }
    const nInst = h;
    for (const b of ROCK_BATCHES) for (const T of b._tiers || []) for (let i = 0; i < T.sph.length; i++) mix(T.sph[i]);
    res.hash = { veg: nVeg.toString(16), inst: nInst.toString(16), rock: h.toString(16), fp: engine.footprints.items?.length };
    return res;
  };

  /** 调试：(x, z) 周围 r 米内的植被实例 [{ sp, x, z, y, h, crown, d }]（导演核对框景树、遮挡用） */
  window.__nearTrees = (x, z, r = 6) => {
    const out = [];
    for (const v of engine.registry.vegetation?.variants || []) for (const it of v.inst) {
      const d = Math.hypot(it.x - x, it.z - z);
      if (d < r) out.push({ sp: v.name, x: +it.x.toFixed(1), z: +it.z.toFixed(1), y: +it.y.toFixed(1), h: +it.h.toFixed(1), crown: +((v.R || 3) * it.s).toFixed(1), d: +d.toFixed(1) });
    }
    return out.sort((a, b) => a.d - b.d);
  };

  /**
   * 漫游路线净空校验：每 dt 秒取一个机位，按该机位调 applyShot（LOD 与正式渲染一致）后放开实例剔除，
   * 用 6 个 90° 小相机（远裁剪面 = r 米、白色覆盖材质）渲染机位周围的立方体，数被几何占据的像素。
   * 任何几何（建筑、叠石、树冠、地形）进到机位 r 米内就会被数到 → 报告时刻、方向与附近的树。
   * 返回 { samples, hits: [{ t, pos, agl, faces:[+x,−x,+y,−y,+z,−z 的占据率], trees:[…] }] }
   */
  window.__tourCheck = async ({ dt = 0.25, r = 3, res = 24, si = 0 } = {}) => {
    const seg = segs[si];
    if (!seg?.tour) return { error: 'segment is not a tour' };
    const R = engine.renderer, scene = engine.scene;
    const rt = new THREE.WebGLRenderTarget(res, res, { depthBuffer: true });
    const cube = new THREE.PerspectiveCamera(90, 1, 0.05, r);
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const buf = new Uint8Array(res * res * 4);
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const ups = [[0, 1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, 1, 0]];
    const veg = engine.registry.vegetation;
    const nearTrees = (x, y, z) => {
      const out = [];
      for (const v of veg?.variants || []) for (const it of v.inst) {
        const d = Math.hypot(it.x - x, it.z - z), cr = (v.R || 3) * it.s;
        if (d < cr + r + 2 && y < it.y + it.h + r) out.push({ sp: v.name, x: +it.x.toFixed(1), z: +it.z.toFixed(1), d: +d.toFixed(1), crown: +cr.toFixed(1), top: +(it.y + it.h).toFixed(1) });
      }
      return out.sort((a, b) => a.d - b.d).slice(0, 3);
    };
    const hits = [];
    let n = 0;
    filmShadowTexel(engine);
    for (let t = 0; t <= seg.dur + 1e-6; t += dt) {
      filmFrame(Math.round(t * FPS), 1);
      const { shot, cam: c } = tourShot(engine, seg, t);
      engine.applyShot(shot);
      engine.instCull?.release();
      // 天空球（半径 1 的 BackSide 球）与不写深度的覆盖层不参与
      const hidden = [];
      scene.traverse((o) => {
        if (!o.visible || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        if (o === engine.sky || o.name === 'sky' || mats.every((m) => m.depthWrite === false)) { o.visible = false; hidden.push(o); }
      });
      const bg = scene.background; scene.background = null;
      scene.overrideMaterial = white;
      const faces = [];
      for (let f = 0; f < 6; f++) {
        cube.position.set(...c.pos); cube.up.set(...ups[f]);
        cube.lookAt(c.pos[0] + dirs[f][0], c.pos[1] + dirs[f][1], c.pos[2] + dirs[f][2]);
        cube.updateMatrixWorld(true);
        R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(true, true, true);
        R.render(scene, cube);
        R.readRenderTargetPixels(rt, 0, 0, res, res, buf);
        let k = 0; for (let p = 0; p < res * res; p++) if (buf[p * 4] > 127) k++;
        faces.push(+(k / (res * res)).toFixed(3));
      }
      R.setRenderTarget(null);
      scene.overrideMaterial = null; scene.background = bg;
      for (const o of hidden) o.visible = true;
      const agl = c.pos[1] - Math.max(0, heightAt(c.pos[0], c.pos[2]));
      if (faces.some((x) => x > 0)) hits.push({ t: +t.toFixed(2), pos: c.pos.map((v) => +v.toFixed(1)), agl: +agl.toFixed(1), faces, trees: nearTrees(...c.pos) });
      n++;
    }
    rt.dispose(); white.dispose();
    return { samples: n, radius: r, hits };
  };
}
