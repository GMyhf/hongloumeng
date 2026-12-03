// 大观园地形高度场（CPU 解析函数，地形网格、水体、植被散布等模块都依赖它）。
// 归属：terrain。其他模块只读。
// 改写自 yuanmingyuan 的 src/world/heightfield.js（算法与导出签名不变，数据改读大观园 layout）。
//
// 构成：
//   园内地坪 GROUND → 叠山土阜 HILLS（翠嶂、主山等 4–12 m 的土山叠石）
//   → 平整台地 PADS（各院落基地：抹平噪声与土山，按 layout.SITES 的 extent 生成）
//   → 水体下挖（waterSDF < 0 为水：沁芳溪、大池、凹晶池…；岸线分"自然缓坡"与"青石驳岸"，revetAt() 给出驳岸权重）
//   → 园外（京城平原，府邸与民居由 terrain/landmarks.js 生成）→ 远景西山（侵蚀网格）。
//
// 性能：waterSDF 在园区范围内用 1 m 栅格缓存（首次调用时构建），双线性插值；
// 园外返回解析值。所有函数确定性（种子噪声），node 与浏览器皆可运行（不依赖 three）。
import { Simplex, noiseA, noiseB, noiseC, smoothstep, clamp, lerp, smin } from '../core/noise.js';
import * as L from './layout.js';

const nShore = new Simplex(2101);  // 岸线摆动
const nRev = new Simplex(2102);    // 驳岸/缓坡分段
const nHill = new Simplex(2103);   // 土山形体
const nBed = new Simplex(2104);    // 池底
const nMtn = new Simplex(2105);    // 远山
const nMtn2 = new Simplex(2106);

// ------------------------------------------------------------ 2D 距离工具（与 athenaion 同名同义）
export function sdPolygon(px, pz, poly) {
  let d = Infinity, s = 1;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i++) {
    const ax = poly[i][0], az = poly[i][1], bx = poly[j][0], bz = poly[j][1];
    const ex = bx - ax, ez = bz - az, wx = px - ax, wz = pz - az;
    const t = clamp((wx * ex + wz * ez) / (ex * ex + ez * ez), 0, 1);
    const dx = wx - ex * t, dz = wz - ez * t;
    const dd = dx * dx + dz * dz;
    if (dd < d) d = dd;
    const c1 = pz >= az, c2 = pz < bz, c3 = ex * wz > ez * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

/** 到折线的距离；返回 { d, t }，t∈[0,1] 为弧长参数 */
export function distPolyline(px, pz, pts) {
  let best = Infinity, bestT = 0, total = 0;
  const lens = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    lens.push(l); total += l;
  }
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const ex = bx - ax, ez = bz - az;
    const t = clamp(((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez), 0, 1);
    const dx = px - ax - ex * t, dz = pz - az - ez * t;
    const d = dx * dx + dz * dz;
    if (d < best) { best = d; bestT = (acc + t * lens[i]) / total; }
    acc += lens[i];
  }
  return { d: Math.sqrt(best), t: bestT };
}

export function sdEllipse(px, pz, cx, cz, rx, rz) {
  const qx = (px - cx) / rx, qz = (pz - cz) / rz;
  return (Math.hypot(qx, qz) - 1) * Math.min(rx, rz);
}

/** 圆角矩形（中心、半边长、圆角半径） */
export function sdRoundRect(px, pz, cx, cz, hx, hz, r) {
  const qx = Math.abs(px - cx) - hx + r, qz = Math.abs(pz - cz) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}

/** 线段胶囊 */
function sdCapsule(px, pz, ax, az, bx, bz, r) {
  const ex = bx - ax, ez = bz - az;
  const t = clamp(((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez), 0, 1);
  return Math.hypot(px - ax - ex * t, pz - az - ez * t) - r;
}


// ------------------------------------------------------------ 平整台地（建筑基地）
// 各院落台地：土山与地面起伏在此抹平到 GROUND，临水处做青石驳岸。rect: [cx, cz, 半宽, 半深]（世界轴向）
function siteRect(s, m = 4) {
  const [ex, ez] = s.extent || [12, 12];
  const rot = Math.round(((s.heading ?? 180) % 180) / 90) % 2 === 1; // 朝东/西：局部 x ↔ 世界 z
  const hx = (rot ? ez : ex) + m, hz = (rot ? ex : ez) + m;
  return [s.center[0], s.center[1], hx, hz];
}
export const PADS = Object.entries(L.SITES).filter(([, s]) => s.pad !== false).map(([key, s]) => ({ key, name: s.name, rect: siteRect(s) }));
for (const p of PADS) {
  if (p.rect) { const [cx, cz, hx, hz] = p.rect; p.bb = [cx - hx, cz - hz, cx + hx, cz + hz]; }
  else { const [cx, cz, r] = p.circle; p.bb = [cx - r, cz - r, cx + r, cz + r]; }
}

/** 到最近平整台地的有符号距离（< 0 在台地内）；超过 maxD 时返回 maxD */
export function padSD(x, z, maxD = 120) {
  let d = maxD;
  for (const p of PADS) {
    const b = p.bb;
    if (x < b[0] - d || x > b[2] + d || z < b[1] - d || z > b[3] + d) continue;
    const s = p.rect ? sdRoundRect(x, z, p.rect[0], p.rect[1], p.rect[2], p.rect[3], 4) : Math.hypot(x - p.circle[0], z - p.circle[1]) - p.circle[2];
    if (s < d) d = s;
  }
  return d;
}
/** 台地权重：台地内 1，外缘 14 m 内渐变到 0（园林尺度小，过渡比圆明园短） */
export function padMask(x, z) { return 1 - smoothstep(0, 14, padSD(x, z, 30)); }

// ------------------------------------------------------------ 驳岸
/** 驳岸基础权重：院落台地附近、正殿前、沁芳亭一带为青石驳岸，其余以自然缓坡为主 */
function revetBase(x, z) {
  let r = 0.22;
  const pd = padSD(x, z, 40);
  r = Math.max(r, 1 - smoothstep(4, 22, pd));
  const sp = L.SITES.qinfangting.center;
  if (Math.hypot(x - sp[0], z - sp[1]) < 26) r = Math.max(r, 0.9);      // 沁芳亭桥两岸
  if (regularNear(x, z) < 8) r = 1.5;                                      // 石砌规整河道
  return r;
}
/** 驳岸权重 0..1（1 = 青石驳岸，0 = 自然缓坡），带分段噪声 */
export function revetAt(x, z) {
  const v = revetBase(x, z) + 0.32 * nRev.fbm2(x / 40, z / 40, 3);
  return smoothstep(0.42, 0.58, v);
}

// ------------------------------------------------------------ 水体
function shapeSD(w, x, z) {
  if (w.type === 'ellipse') { const [cx, cz, rx, rz] = w.shape; return sdEllipse(x, z, cx, cz, rx, rz); }
  if (w.type === 'poly') return sdPolygon(x, z, w.points);
  if (w.type === 'stream') {
    const q = distPolyline(x, z, w.points);
    // 溪宽沿程收放（±18%）：溪流不是等宽的渠
    return q.d - (w.width / 2) * (1 + 0.18 * Math.sin(q.t * 23.0 + w.points.length));
  }
  return 1e9;
}
const W_BB = L.WATERS.map((w) => {
  const P = w.type === 'ellipse' ? [[w.shape[0] - w.shape[2], w.shape[1] - w.shape[3]], [w.shape[0] + w.shape[2], w.shape[1] + w.shape[3]]] : w.points;
  const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]), m = (w.width || 0) + 30;
  return [Math.min(...xs) - m, Math.min(...zs) - m, Math.max(...xs) + m, Math.max(...zs) + m];
});
const inBB = (x, z, b) => x > b[0] && x < b[2] && z > b[1] && z < b[3];

/** 未加岸线噪声的精确水体 SDF（米）：< 0 在水中 */
function waterCore(x, z) {
  let d = 1e9;
  for (let i = 0; i < L.WATERS.length; i++) {
    const w = L.WATERS[i];
    if (w.regular || !inBB(x, z, W_BB[i])) continue;
    d = Math.min(d, shapeSD(w, x, z));
  }
  // 水中的岛（若有）
  for (const w of L.WATERS) for (const is of w.islands || []) d = Math.max(d, -(Math.hypot(x - is[0], z - is[1]) - is[2]));
  return d;
}
/** 规整水体（不加岸线噪声）。远处返回 1e9 */
function regularWater(x, z) {
  let d = 1e9;
  for (let i = 0; i < L.WATERS.length; i++) {
    const w = L.WATERS[i];
    if (!w.regular || !inBB(x, z, W_BB[i])) continue;
    d = Math.min(d, shapeSD(w, x, z));
  }
  return d;
}
function regularNear(x, z) { return regularWater(x, z); }

function shoreNoise(x, z) {
  const amp = lerp(2.4, 0.6, revetAt(x, z));
  return amp * nShore.fbm2(x / 30, z / 30, 3) + 0.5 * noiseB.noise2(x / 9, z / 9) * (amp / 2.4);
}

/** 园外湖泊（大观园没有；保留接口） */
export function kunmingSD() { return 1e9; }

/** 不经缓存的精确水体 SDF */
export function waterSDFExact(x, z) {
  const d = waterCore(x, z), r = regularWater(x, z);
  if (d > 25) return Math.min(d, r); // 远离岸线：噪声无关紧要
  return Math.min(d + shoreNoise(x, z), r);
}

// ---- 1 m 栅格缓存（园区范围）
export const WATER_GRID = { x0: -300, z0: -280, x1: 300, z1: 280, cell: 1 };
let WG = null;
function buildWaterGrid() {
  const G = WATER_GRID;
  const nx = Math.round((G.x1 - G.x0) / G.cell) + 1, nz = Math.round((G.z1 - G.z0) / G.cell) + 1;
  const data = new Float32Array(nx * nz);
  // 先用 4 m 粗网格判断是否远离岸线，远处直接取粗值，近岸精确计算
  const C = 4, k = C / G.cell;
  const cnx = Math.ceil((nx - 1) / k) + 1, cnz = Math.ceil((nz - 1) / k) + 1;
  const coarse = new Float32Array(cnx * cnz);
  for (let j = 0; j < cnz; j++) for (let i = 0; i < cnx; i++) coarse[j * cnx + i] = Math.min(waterCore(G.x0 + i * C, G.z0 + j * C), regularWater(G.x0 + i * C, G.z0 + j * C));
  for (let j = 0; j < nz; j++) {
    const z = G.z0 + j * G.cell;
    for (let i = 0; i < nx; i++) {
      const x = G.x0 + i * G.cell;
      const ci = Math.min(cnx - 1, Math.round(i / k)), cj = Math.min(cnz - 1, Math.round(j / k));
      const c = coarse[cj * cnx + ci];
      data[j * nx + i] = c > 35 ? c : waterSDFExact(x, z);
    }
  }
  WG = { nx, nz, data };
  return WG;
}

/** 水体有符号距离（米）：< 0 在水中，> 0 在岸上。由 terrain 定义，water 等模块据此取形。 */
export function waterSDF(x, z) {
  const G = WATER_GRID;
  if (x <= G.x0 || x >= G.x1 || z <= G.z0 || z >= G.z1) return Math.max(Math.min(waterCore(x, z), regularWater(x, z)), 50);
  const g = WG || buildWaterGrid();
  const fx = (x - G.x0) / G.cell, fz = (z - G.z0) / G.cell;
  const i = Math.min(g.nx - 2, Math.floor(fx)), j = Math.min(g.nz - 2, Math.floor(fz));
  const tx = fx - i, tz = fz - j, d = g.data, o = j * g.nx + i;
  return (d[o] * (1 - tx) + d[o + 1] * tx) * (1 - tz) + (d[o + g.nx] * (1 - tx) + d[o + g.nx + 1] * tx) * tz;
}

export function isWater(x, z) { return waterSDF(x, z) < 0; }

/** 水体 SDF 的栅格（只读；等值线提取、掩膜纹理用）：{ x0, z0, cell, nx, nz, data } */
export function waterGrid() {
  const g = WG || buildWaterGrid();
  return { x0: WATER_GRID.x0, z0: WATER_GRID.z0, cell: WATER_GRID.cell, nx: g.nx, nz: g.nz, data: g.data };
}

// ------------------------------------------------------------ 土山
// HILLS 项：[x, z, 半径, 高, 拉长倍数=1, 走向角(罗盘度)=0, 贴台地=0]
const HILLS_N = L.HILLS.map((h, i) => {
  const [x, z, r, hh, st = 1, ang = 0, soft = 0] = h;
  const a = (ang * Math.PI) / 180;
  const ext = r * Math.max(st, 1) * 1.7;
  const exempt = padSD(x, z) < 0;
  return { x, z, r, hh, st, ux: Math.sin(a), uz: -Math.cos(a), seed: i * 13.7, bb: [x - ext, z - ext, x + ext, z + ext], exempt, soft, kind: exempt ? 2 : soft > 0 ? 1 : 0 };
});
const SOFT_MAX = Math.max(0, ...HILLS_N.map((H) => H.soft));
/** 土山高度（未经台地抹平与水体下挖）。exempt = true 时只算台地内的特例山 */
export function hillsAt(x, z, exempt = false) {
  if (exempt === true) return hillsPart(x, z, 2);
  const a = hillsPart(x, z, 0);
  if (!SOFT_MAX) return a;
  const b = hillsPart(x, z, 1);
  return b > 0 ? Math.max(0, smax0(a, b, 1.5)) : a;
}
/** kind：0 普通土山，1 贴台地土阜，2 台地内特例山 */
function hillsPart(x, z, kind) {
  let h = 0;
  for (const H of HILLS_N) {
    if (H.kind !== kind) continue;
    if (x < H.bb[0] || x > H.bb[2] || z < H.bb[1] || z > H.bb[3]) continue;
    const dx = x - H.x, dz = z - H.z;
    const u = dx * H.ux + dz * H.uz, v = -dx * H.uz + dz * H.ux;
    // 外形扭曲，避免圆锥感（园林尺度：扭曲噪声 30 m）
    const w1 = nHill.noise2(x / 30 + H.seed, z / 30), w2 = nHill.noise2(x / 30 - H.seed, z / 30 + 5.3);
    const q = Math.hypot(u / (H.r * H.st), v / H.r) + 0.22 * w1 + 0.08 * w2;
    if (q >= 1.6) continue;
    const w = 1 - q / 1.6;
    const along = H.st > 1.2 ? 0.72 + 0.28 * nHill.noise2(u / (H.r * 0.9) + H.seed, 3.7) : 1;
    let hv = H.hh * along * w * w * (3 - 2 * w) * (0.87 + 0.22 * noiseA.fbm2(x / 26, z / 26, 2));
    // 冲沟：小尺度的负向起伏
    hv -= 0.35 * Math.abs(nHill.noise2(x / 9, z / 9)) * Math.sin(Math.PI * w) * Math.min(1, H.hh / 8);
    if (hv > h) h = smax0(h, hv, 1.0);
  }
  return Math.max(0, h);
}
function smax0(a, b, k) { return -smin(-a, -b, k); }

// ------------------------------------------------------------ 园界与园外
/** 园墙矩形的有符号距离（< 0 在园内） */
export function gardenSD(x, z) {
  const G = L.GARDEN;
  return sdRoundRect(x, z, G.center[0], G.center[1], G.half[0], G.half[1], 2);
}
/**
 * "林缘"距离：园内树木最多外溢到园墙外几米（墙外是府邸夹道，不是林地）。
 * 接口沿用 yuanmingyuan：vegetation 按它决定园外是否还有树。
 */
export function gardenEdge(x, z) { return gardenSD(x, z) - 2; }

/** 远山包络 + 侵蚀纹理。单条山脉：沿 spine 折线、宽 width、峰高 height[lo,hi] */
function rangeAt(x, z, R) {
  const { d, t } = distPolyline(x, z, R.spine);
  const w = R.width;
  if (d > w * 2.6) return 0;
  const peak = lerp(R.height[0], R.height[1], 0.5 + 0.5 * nMtn.fbm2(t * R.waves, 0.37 + R.seed, 2));
  const dd = d * (1 + 0.35 * nMtn2.noise2(x / 5000 + R.seed, z / 5000));
  return peak * Math.exp(-((dd / w) ** 2));
}

/** 大山包络（西山）：farfield.js 以此为抬升场做侵蚀 */
export function mountainEnvelope(x, z) {
  const F = L.FAR;
  let env = 0;
  for (const k of ['xishan']) {
    const R = F[k];
    if (!R) continue;
    env = Math.max(env, rangeAt(x, z, { spine: R.spine, width: R.width || 3000, height: R.height, waves: R.waves || 4, seed: R.seed || 0 }));
  }
  return env * smoothstep(3000, 8000, gardenSD(x, z));
}

// ---- 侵蚀后的远山网格（terrain 模块构建后注册；未注册时用解析近似）
let FG = null;
export function setFarGrid(g) { FG = g; }
function cubic(p0, p1, p2, p3, t) {
  return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
}
function sampleFar(x, z) {
  const g = FG;
  const fx = (x - g.x0) / g.cell, fz = (z - g.z0) / g.cell;
  if (fx < 1 || fz < 1 || fx > g.nx - 3 || fz > g.nz - 3) return 0;
  const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, d = g.data, nx = g.nx;
  const row = (jj) => { const o = jj * nx; return cubic(d[o + i - 1], d[o + i], d[o + i + 1], d[o + i + 2], tx); };
  return Math.max(0, cubic(row(j - 1), row(j), row(j + 1), row(j + 2), tz));
}

/** 园外远景：西山。城内返回 0。 */
export function farLand(x, z) {
  const gs = gardenSD(x, z);
  if (gs < 3000) return 0;
  let h = 0;
  if (FG) {
    h = sampleFar(x, z);
    if (h > 5) h += h * 0.05 * (nMtn.ridged2(x / 900, z / 900, 3) - 0.45) + Math.min(h, 200) * 0.04 * nMtn2.noise2(x / 260, z / 260);
  } else {
    const env = mountainEnvelope(x, z);
    if (env > 1) h = env * clamp(0.3 + 0.55 * noiseA.ridged2(x / 5200, z / 5200, 4), 0.05, 1.1);
  }
  return h * smoothstep(3000, 8000, gs);
}

/** 园外地坪：京城平原，几乎平坦；远处向西山缓缓抬高 */
function plainAt(x, z) {
  const gs = gardenSD(x, z);
  if (gs <= 0) return 0;
  const k = smoothstep(0, 400, gs);
  return k * (0.25 + 0.6 * noiseC.fbm2(x / 1800, z / 1800, 3)) + smoothstep(6000, 18000, gs) * 25;
}

// ------------------------------------------------------------ 叠山陡坎
// 土山坡上切出近乎直立的陡坎：坎前挖出平台，坎后抬起石岗，坎面由 rockery 沿坎脚线用叠石垒成峭壁。
export const SCARPS = (L.SCARPS || []).map((S) => {
  const a = (S.az * Math.PI) / 180;
  const nx = Math.sin(a), nz = -Math.cos(a);   // 朝外（坎前）
  const tx = -nz, tz = nx;                        // 沿坎脚线
  return { ...S, nx, nz, tx, tz, bb: [S.c[0] - S.hl - 30, S.c[1] - S.hl - 30, S.c[0] + S.hl + 30, S.c[1] + S.hl + 30] };
});
function scarpBase(S) {
  if (S.yF == null) {
    S.yF = 0; // 防递归
    S.yF = hillsAt(S.c[0], S.c[1]);
  }
  return S.yF;
}
function scarpLocal(S, x, z) {
  const dx = x - S.c[0], dz = z - S.c[1];
  const u = dx * S.tx + dz * S.tz;
  const t = clamp(u / S.hl, -1.3, 1.3);
  const d = -(dx * S.nx + dz * S.nz) - S.bend * (1 - t * t) - 0.6 * nHill.noise2(u / 5 + S.c[0], 1.7);
  return { u, d };
}
function applyScarps(x, z, h) {
  for (const S of SCARPS) {
    if (x < S.bb[0] || x > S.bb[2] || z < S.bb[1] || z > S.bb[3]) continue;
    const { u, d } = scarpLocal(S, x, z);
    const lat = 1 - smoothstep(S.hl - 6, S.hl + 2, Math.abs(u));
    if (lat <= 0 || d < -18 || d > 16) continue;
    const yF = scarpBase(S);
    const crest = 0.72 + 0.2 * Math.cos(u / S.hl * 2.2) + 0.1 * nHill.noise2(u / 6 + S.c[1], 4.2);
    const top = yF + S.H * crest * (0.55 + 0.45 * lat);
    const front = Math.min(h, lerp(yF, h, smoothstep(0.5, 10, -d)));
    const back = Math.max(h, lerp(top, h, Math.sqrt(smoothstep(1.0, 7, d))));
    const k = smoothstep(-0.4, 1.0, d);
    h = lerp(h, lerp(front, back, k), lat);
  }
  return h;
}

/** 园外金鱼池之类的局部下挖（大观园暂无；保留接口） */
export function tantanPond() { return null; }

/** 需要加密地形网格的小区域（[x0,z0,x1,z1]，lod.js 用）：陡坎 */
export function detailZones() {
  return SCARPS.map((S) => [S.c[0] - S.hl - 6, S.c[1] - S.hl - 6, S.c[0] + S.hl + 6, S.c[1] + S.hl + 6]);
}
/** 陡坎描述（rockery 用）：坎脚线点列 [{x,z,nx,nz}]（n 朝外）、坎脚高 yF、坎高 H */
export function scarpLines(step = 1.0) {
  return SCARPS.map((S) => {
    const pts = [];
    const n = Math.max(4, Math.round((2 * S.hl) / step));
    for (let i = 0; i <= n; i++) {
      const u = -S.hl + (2 * S.hl * i) / n, t = u / S.hl;
      const dIn = S.bend * (1 - t * t) + 0.6 * nHill.noise2(u / 5 + S.c[0], 1.7);
      pts.push({ x: S.c[0] + S.tx * u - S.nx * dIn, z: S.c[1] + S.tz * u - S.nz * dIn, nx: S.nx, nz: S.nz });
    }
    return { name: S.name, pts, yF: L.GROUND + scarpBase(S), H: S.H, az: S.az };
  });
}

/** 平地（未下挖水体）的高度：地坪 + 起伏 + 土山（含陡坎），台地处抹平 */
export function groundAt(x, z) {
  const pad = padMask(x, z);
  const micro = 0.18 * noiseA.fbm2(x / 40, z / 40, 4) + 0.06 * noiseB.noise2(x / 11, z / 11);
  // 园墙内外各 3 m 抹平（墙基）
  const wall = 1 - smoothstep(1.5, 4, Math.abs(gardenSD(x, z)));
  let land = (1 - pad) * (1 - wall) * (micro + applyScarps(x, z, hillsPart(x, z, 0)));
  if (SOFT_MAX) {
    const sh = hillsPart(x, z, 1);
    if (sh > 0) land = Math.max(land, sh * smoothstep(-2, SOFT_MAX, padSD(x, z, SOFT_MAX + 2)) + (1 - pad) * micro);
  }
  return L.GROUND + Math.max(land, hillsPart(x, z, 2)) + plainAt(x, z);
}

/** 驳岸岸顶高度：地坪 g 不高于 GROUND + 0.9 时即 g；更高（土山临水）时限在 GROUND + 0.9 */
export function revetTop(g) { return Math.min(g, L.GROUND + 0.9); }
/** 岸坡剖面：s = waterSDF，g = 平地高度，r = 驳岸权重 */
function bankProfile(x, z, s, g, r) {
  const depth = 1.2 + 0.4 * nBed.fbm2(x / 40, z / 40, 3);
  let hn, hr;
  if (s >= 0) {
    // 自然缓坡：坡宽随岸上高度增加；近水处略陡、坡顶圆缓
    const wn = 3 + 2 * (0.5 + 0.5 * nRev.noise2(x / 18, z / 18)) + 1.6 * Math.max(0, g - L.GROUND);
    const t = clamp(s / wn, 0, 1);
    hn = g * (1 - (1 - t) * (1 - t));
    // 青石驳岸：0.6 m 内从水下直立到岸顶
    const top = revetTop(g);
    if (s <= 0.6) hr = lerp(-0.3, top, smoothstep(0, 0.6, s));
    else if (g <= top) hr = g;
    else { const t2 = clamp((s - 0.6) / (2 + 1.4 * (g - top)), 0, 1); hr = lerp(top, g, 1 - (1 - t2) * (1 - t2)); }
  } else {
    const ws = -s;
    hn = -depth * Math.pow(smoothstep(0, 10, ws), 0.8);
    hr = -0.3 - (depth - 0.3) * smoothstep(0, 4, ws);
  }
  return lerp(hn, hr, r);
}

export function heightAt(x, z) {
  const g = groundAt(x, z);
  let h = g;
  const s = waterSDF(x, z);
  if (s < 25) {
    const wn = 3 + 2 + 1.6 * Math.max(0, g - L.GROUND);
    if (s < wn + 1) h = bankProfile(x, z, s, g, revetAt(x, z));
  }
  const far = farLand(x, z);
  return far > 0 ? h + far : h;
}

export function normalAt(x, z, e = 1) {
  const hx = heightAt(x + e, z) - heightAt(x - e, z);
  const hz = heightAt(x, z + e) - heightAt(x, z - e);
  const nx = -hx, ny = 2 * e, nz = -hz;
  const l = Math.hypot(nx, ny, nz);
  return [nx / l, ny / l, nz / l];
}
export function slopeAt(x, z, e = 1) { return 1 - normalAt(x, z, e)[1]; }
