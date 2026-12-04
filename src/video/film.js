// 成片模式的 LOD 调度（第 5 轮 lod）：消除漫游成片里的 LOD 跳档。
//
// 问题：漫游段每帧按机位调 applyShot，植被、叠石、道具 / 花草（InstSet）、实例剔除的粗模（instcull）都按"当前机位"
// 重新选档；相机一动，对象就在相邻两帧之间突然换档（几何、叶团 / 叶卡、出现 / 消失）。
// 做法：成片模式（tools/render-video.mjs 打开页面时带 ?video=1）里，各系统的选档不再看当前相机，而是查一张
// 按整条路线预先算好的时间表：
//   1. 路线每 dt 秒取一个机位（src/video/route.js 的 TOUR），对每个对象算出各采样点上"本该选的档"（与原规则相同的
//      投影像素判据，但不看视锥——画面外的对象另由各系统逐帧视锥剔除，不影响选档）。
//   2. 时间窗内取最细：t 时刻的档 = [t − back, t + ahead] 内所需档的最细者（mode 'route' 时窗为整条路线 → 全片恒定）。
//      对象提前 ahead 秒换细、离开后再保持 back 秒；短于 ahead + back 的"变粗又变细"被填平，换档次数最少。
//   3. 每次换档做抖动淡入淡出（dither crossfade）：换档后 fade 秒内，按 α = 已过时间 / fade，每个对象在一帧的
//      spp 个子样本里有 round(α·spp) 个画新档、其余画旧档（各对象按哈希错开子样本）——累积缓冲就是两档的 α 混合。
//      不改任何着色器；子样本之间只重排有对象在淡变的系统。
// 静帧（render.mjs，不带 ?video=1）完全不经过这里：FILM.on = false，各系统走原来的按镜头选档。
//
// 构建期按镜头决定的东西（景区 S.lod / S.detail、地形镜头 LOD）在成片模式下另把路线机位当作额外视点（filmViews()）。
import { TOUR } from './sequence.js';

const PARAMS = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;

export const FILM = {
  /** 成片模式（页面由 render-video.mjs 打开，?video=1） */
  on: PARAMS?.get('video') === '1',
  /** 正在渲染漫游帧（player.js 每帧设置）：各系统按时间表选档 */
  active: false,
  t: 0,            // 当前帧中心时刻（秒，漫游段内）
  sub: 0, spp: 1,  // 当前子样本
  frame: 0,
  dt: 0.2,         // 路线采样间隔（秒）
  mode: PARAMS?.get('filmLod') || 'window',   // 'window'（时间窗 + 淡变）| 'route'（整条路线恒定）| 'off'（对比用：原按机位逐帧选档）
  ahead: Number(PARAMS?.get('filmAhead') || 2.5),
  back: Number(PARAMS?.get('filmBack') || 1.5),
  fade: Number(PARAMS?.get('filmFade') || 0.8),
  /** 选档用的画面高度：默认 = 渲染高度；?lodH=2160 时低分辨率试渲按 4K 选档（与正式成片一致） */
  H: 0,
  samples: null,   // [{ t, x, y, z, tanHalf }]
  systems: [],     // [{ name, sched, update() }]
  stats: {},
};
/** 选档用的画面高度：成片页面渲染漫游帧时为 FILM.H（?lodH），否则 = 渲染高度（静帧不变） */
export const lodHeight = (H) => (FILM.on && FILM.active && FILM.H ? FILM.H : H);
/** 成片调度是否生效 */
export const filmLodOn = () => FILM.on && FILM.active && FILM.mode !== 'off';

/** 路线采样（每 dt 秒） */
export function routeSamples() {
  if (FILM.samples) return FILM.samples;
  const out = [];
  const n = Math.ceil(TOUR.duration / FILM.dt);
  for (let k = 0; k <= n; k++) {
    const t = Math.min(TOUR.duration, k * FILM.dt), c = TOUR.at(t);
    out.push({ t, x: c.pos[0], y: c.pos[1], z: c.pos[2], tanHalf: Math.tan((c.fov * Math.PI) / 360) });
  }
  FILM.samples = out;
  return out;
}

/** 构建期：路线视点（{ pos, target, fov }，每 dt 秒），给 viewDistance / 地形规划当额外机位 */
let _views = null;
/** 构建期用到路线视点的地方（?filmBuild=sites,rock,terrain 的子集）。默认 rock,terrain：
 *  'sites'（景区 S.detail 按路线提精度）实测会挪动植被与花草的布置（布置指纹变了，挂点 / 占地随精度变），
 *  成片就和静帧、--check 的净空结论不再是同一套树，故默认不开；'rock'（叠石 1 → 0 档）与 'terrain' 不动布置。 */
const BUILD = (PARAMS?.get('filmBuild') ?? 'rock,terrain').split(',');
export function filmViews(dt = 0.5, kind = null) {
  if (!FILM.on || (kind && !BUILD.includes(kind))) return [];
  if (_views) return _views;
  _views = [];
  for (let t = 0; t <= TOUR.duration + 1e-6; t += dt) { const c = TOUR.at(t); _views.push({ id: 'tour', pos: c.pos, target: c.target, fov: c.fov }); }
  return _views;
}

const hash01 = (i, salt) => {
  let h = (i * 0x9e3779b1) ^ (salt * 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};

/**
 * 一组对象的换档时间表。
 * @param name 系统名（日志用；也用作抖动哈希的盐）
 * @param n 对象数
 * @param levelAt (i, sample) → 该采样机位下对象 i 本该选的档（0 最细；nLevels = 不画）。sample = { x, y, z, focal }
 * @param nLevels 档数（不含"不画"）
 */
export class FilmSched {
  constructor(name, n, levelAt, nLevels) {
    const t0 = performance.now();
    this.name = name; this.n = n; this.none = nLevels;
    const S = routeSamples(), K = S.length, H = FILM.H || 941;
    const smp = S.map((s) => ({ x: s.x, y: s.y, z: s.z, focal: H / (2 * s.tanHalf) }));
    const lv = new Int8Array(K);
    const A = Math.round(FILM.ahead / FILM.dt), B = Math.round(FILM.back / FILM.dt);
    const route = FILM.mode === 'route';
    const start = new Int32Array(n + 1), first = new Int8Array(n);
    const evT = [], evL = [];
    let switches = 0;
    const win = new Int8Array(K);
    for (let i = 0; i < n; i++) {
      let fin = nLevels;
      for (let k = 0; k < K; k++) { const l = levelAt(i, smp[k]); lv[k] = l; if (l < fin) fin = l; }
      start[i] = evT.length;
      if (route || fin === nLevels) { first[i] = fin; continue; }
      // 时间窗内取最细（单调队列太啰嗦：档数很少，按档逐级扫"最近一次需要 ≤ L 档"的距离）
      for (let k = 0; k < K; k++) win[k] = nLevels;
      for (let L = fin; L < nLevels; L++) {
        // need[k] = lv[k] ≤ L；win[k] ≤ L ⇔ 窗 [k − B, k + A] 内有 need
        let last = -1e9;
        for (let k = 0; k < K; k++) { if (lv[k] <= L) last = k; if (k - last <= B && win[k] > L) win[k] = L; }
        last = 1e9;
        for (let k = K - 1; k >= 0; k--) { if (lv[k] <= L) last = k; if (last - k <= A && win[k] > L) win[k] = L; }
      }
      first[i] = win[0];
      for (let k = 1; k < K; k++) if (win[k] !== win[k - 1]) { evT.push(S[k].t); evL.push(win[k]); switches++; }
    }
    start[n] = evT.length;
    this.start = start; this.first = first;
    this.evT = Float32Array.from(evT); this.evL = Int8Array.from(evL);
    this.salt = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
    this.phase = new Float32Array(n);
    for (let i = 0; i < n; i++) this.phase[i] = hash01(i, this.salt);
    // 有淡变的帧（30 fps 帧号）：子样本之间才需要重排
    this.fadeFrames = new Set();
    for (const t of this.evT) for (let f = Math.floor(t * 30); f <= Math.ceil((t + FILM.fade) * 30); f++) this.fadeFrames.add(f);
    this.ms = Math.round(performance.now() - t0);
    FILM.stats[name] = { n, switches, ms: this.ms, mode: FILM.mode };
    console.log(`[film] ${name}: ${n} 个对象，${switches} 次换档（${FILM.mode}，提前 ${FILM.ahead} s / 保持 ${FILM.back} s / 淡变 ${FILM.fade} s），${this.ms} ms`);
  }
  /** 对象 i 在当前帧、当前子样本的档（含抖动淡变） */
  level(i) {
    const t = FILM.t, a = this.start[i], b = this.start[i + 1];
    if (a === b) return this.first[i];
    // 最后一个 evT ≤ t 的事件
    let lo = a - 1, hi = b;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.evT[m] <= t) lo = m; else hi = m; }
    if (lo < a) return this.first[i];
    const cur = this.evL[lo], age = t - this.evT[lo];
    if (age >= FILM.fade) return cur;
    const prev = lo > a ? this.evL[lo - 1] : this.first[i];
    const alpha = age / FILM.fade;
    // 子样本 sub 画新档 ⇔ frac(phase + (sub + 0.5) / spp) < α：spp 个子样本里恰有 round(α·spp) 个画新档
    const u = this.phase[i] + (FILM.sub + 0.5) / FILM.spp;
    return u - Math.floor(u) < alpha ? cur : prev;
  }
  /** 对象 i 在当前时刻的目标档（不含淡变；审计用） */
  hard(i) {
    const t = FILM.t, a = this.start[i], b = this.start[i + 1];
    let lo = a - 1, hi = b;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.evT[m] <= t) lo = m; else hi = m; }
    return lo < a ? this.first[i] : this.evL[lo];
  }
  /** 当前帧有对象在淡变 */
  fading() { return this.fadeFrames.has(FILM.frame); }
}

/** 系统登记：sched 建好后，update() 按当前 FILM 状态重排实例 */
export function registerFilmSystem(name, sched, update) {
  const e = FILM.systems.find((s) => s.name === name);
  if (e) { e.sched = sched; e.update = update; return; }
  FILM.systems.push({ name, sched, update, key: '' });
}

/** player.js：每个子样本之前调用；只重排本帧有淡变的系统（applyShot 已按 sub 0 排过） */
export function filmSubSample(sub) {
  if (!filmLodOn()) return;
  FILM.sub = sub;
  for (const s of FILM.systems) {
    if (!s.sched?.fading()) continue;
    const key = FILM.frame + ':' + sub;
    if (s.key === key) continue;
    s.key = key;
    s.update();
  }
}
