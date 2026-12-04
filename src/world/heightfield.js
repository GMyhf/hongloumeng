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
  if (Math.hypot(x - sp[0], z - sp[1]) < 13) r = Math.max(r, 0.9);      // 沁芳亭桥两岸（"白石为栏，环抱池沿"：只在桥头一带）
  if (regularNear(x, z) < 8) r = 1.5;                                      // 石砌规整河道
  r *= 1 - beachAt(x, z);                                                  // 芦雪庵河滩：不做驳岸
  return r;
}
/** 驳岸权重 0..1（1 = 青石驳岸，0 = 自然缓坡），带分段噪声 */
export function revetAt(x, z) {
  const v = revetBase(x, z) + 0.32 * nRev.fbm2(x / 40, z / 40, 3);
  return smoothstep(0.42, 0.58, v);
}

// ------------------------------------------------------------ 水体
/** 折线最近点：{ d, i（段号）, t（段内 0..1）, s（弧长）, tx, tz（切线） } */
function nearestOnPolyline(x, z, pts) {
  let best = Infinity, bi = 0, bt = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const ex = bx - ax, ez = bz - az;
    const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1);
    const dx = x - ax - ex * t, dz = z - az - ez * t;
    const d = dx * dx + dz * dz;
    if (d < best) { best = d; bi = i; bt = t; }
  }
  const [ax, az] = pts[bi], [bx, bz] = pts[bi + 1];
  const l = Math.hypot(bx - ax, bz - az) || 1;
  return { d: Math.sqrt(best), i: bi, t: bt, tx: (bx - ax) / l, tz: (bz - az) / l };
}
/** 溪在最近点处的水面宽（widths 沿折点线性插值，再叠 ±10% 的缓慢收放） */
function streamWidth(w, q) {
  const W = w.widths ? lerp(w.widths[q.i], w.widths[q.i + 1], q.t) : w.width;
  return W * (1 + 0.1 * Math.sin((q.i + q.t) * 2.1 + w.points.length));
}
function shapeSD(w, x, z) {
  if (w.type === 'ellipse') { const [cx, cz, rx, rz] = w.shape; return sdEllipse(x, z, cx, cz, rx, rz); }
  if (w.type === 'poly') return sdPolygon(x, z, w.points);
  if (w.type === 'stream') {
    const q = nearestOnPolyline(x, z, w.points);
    // 溪宽沿程收放：窄处 5–6 m（蜂腰桥），宽处 13–14 m（沁芳亭桥、入池口）
    return q.d - streamWidth(w, q) / 2;
  }
  return 1e9;
}

/** 石矶（溪中横卧的一道石，水"泻于石隙之下"）：世界坐标、流向（单位向量，顺水）、该处溪宽、沿流长度 */
export const RIFFLES = [];
for (const w of L.WATERS) {
  if (w.type !== 'stream' || !w.riffles) continue;
  for (const r of w.riffles) {
    const q = nearestOnPolyline(r.at[0], r.at[1], w.points);
    const [ax, az] = w.points[q.i];
    const cx = ax + (w.points[q.i + 1][0] - ax) * q.t, cz = az + (w.points[q.i + 1][1] - az) * q.t;
    RIFFLES.push({ water: w.name, x: cx, z: cz, tx: q.tx, tz: q.tz, width: streamWidth(w, q), len: r.len ?? 4, fall: r.fall ?? 0 });
  }
}
/** 石矶处的河床抬升：返回抬升后的床面高（不在石矶范围内返回 -Infinity） */
function riffleBed(x, z) {
  let h = -Infinity;
  for (const R of RIFFLES) {
    const dx = x - R.x, dz = z - R.z;
    const a = dx * R.tx + dz * R.tz, c = -dx * R.tz + dz * R.tx;
    if (Math.abs(a) > R.len || Math.abs(c) > R.width) continue;
    // 上游一侧缓、下游一侧陡（跌水）；横向两端接岸
    const along = a < 0 ? 1 - smoothstep(0, R.len, -a) : 1 - smoothstep(0.2 * R.len, 0.6 * R.len, a);
    const v = -0.12 + 0.06 * nBed.noise2(x / 1.3, z / 1.3) - 0.5 * (1 - along);
    h = Math.max(h, v);
  }
  return h;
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
  // 岸线摆动按水体缩放（shoreNoise 属性，缺省 1）：细渠（潇湘馆引泉）只摆一点，不被噪声打断
  const r = regularWater(x, z);
  let dmin = 1e9;
  for (let i = 0; i < L.WATERS.length; i++) {
    const w = L.WATERS[i];
    if (w.regular || !inBB(x, z, W_BB[i])) continue;
    dmin = Math.min(dmin, shapeSD(w, x, z));
  }
  for (const w of L.WATERS) for (const is of w.islands || []) dmin = Math.max(dmin, -(Math.hypot(x - is[0], z - is[1]) - is[2]));
  if (dmin > 25) return Math.min(dmin, r); // 远离岸线：噪声无关紧要
  const n = shoreNoise(x, z);
  let dn = 1e9;
  for (let i = 0; i < L.WATERS.length; i++) {
    const w = L.WATERS[i];
    if (w.regular || !inBB(x, z, W_BB[i])) continue;
    const sd = shapeSD(w, x, z);
    if (sd > dmin + 6) continue;
    dn = Math.min(dn, sd + n * (w.shoreNoise ?? 1));
  }
  for (const w of L.WATERS) for (const is of w.islands || []) dn = Math.max(dn, -(Math.hypot(x - is[0], z - is[1]) - is[2]) + n);
  return Math.min(dn, r);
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
  // 名义水深栅格（4 m）：取 SDF 最小的水体的 depth（溪 0.45–0.6 m 清浅见底，大池 1.4 m）
  const depthC = new Float32Array(cnx * cnz);
  for (let j = 0; j < cnz; j++) for (let i = 0; i < cnx; i++) {
    const x = G.x0 + i * C, z = G.z0 + j * C;
    let best = 1e9, dep = 1.2;
    for (let w = 0; w < L.WATERS.length; w++) {
      if (!inBB(x, z, W_BB[w])) continue;
      const d = shapeSD(L.WATERS[w], x, z);
      if (d < best) { best = d; dep = L.WATERS[w].depth ?? 1.2; }
    }
    depthC[j * cnx + i] = dep;
  }
  WG = { nx, nz, data, depth: { data: depthC, nx: cnx, nz: cnz, cell: C } };
  return WG;
}
/** 名义水深（米，常水位下）：按最近的水体插值 */
export function nominalDepth(x, z) {
  const G = WATER_GRID;
  const g = WG || buildWaterGrid();
  const D = g.depth;
  const fx = clamp((x - G.x0) / D.cell, 0, D.nx - 1.001), fz = clamp((z - G.z0) / D.cell, 0, D.nz - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, d = D.data, o = j * D.nx + i;
  return (d[o] * (1 - tx) + d[o + 1] * tx) * (1 - tz) + (d[o + D.nx] * (1 - tx) + d[o + D.nx + 1] * tx) * tz;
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
    let lat = 1 - smoothstep(S.hl - 6, S.hl + 2, Math.abs(u));
    if (lat <= 0 || d < -18 || d > 16) continue;
    // 第 3 轮：穿坎石径处让开一道豁口（坎面在石径两侧 1.4–3.4 m 内缓回原坡，蹬道能上去）
    if (S.path) lat *= smoothstep(1.4, 3.4, distPolyline(x, z, S.path).d);
    if (lat <= 0) continue;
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
  return [...SCARPS.map((S) => [S.c[0] - S.hl - 6, S.c[1] - S.hl - 6, S.c[0] + S.hl + 6, S.c[1] + S.hl + 6]), ...DITCHES.map((D) => D.bb)];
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
    return { name: S.name, pts, yF: L.GROUND + scarpBase(S), H: S.H, az: S.az, ...(S.path ? { path: S.path } : {}) };
  });
}

// ------------------------------------------------------------ 翠嶂"曲径通幽"
// 第十七回："只见迎面一带翠嶂挡在前面……白石崚嶒……其中微露羊肠小径"、"说着，进入石洞来"。
// 一条约 2.2 m 宽的蹬道从翠嶂南麓入口穿过叠石山芯到北麓：土山芯沿路切开到地坪，
// rockery/cuizhang.js 的叠石在 cave 段（弧长比例）合拢成洞顶，其余段是露天的石峡。
// 坐标随 SITES.cuizhang 平移（局部 +x 东、+z 南）。
const _CZC = L.SITES.cuizhang.center;
export const CUIZHANG = {
  center: _CZC,
  /** 曲径中心线（自南向北，世界坐标） */
  path: [[-4, 15], [-3, 8.5], [-0.6, 4.5], [2, 0.8], [1.6, -3], [-1.4, -6.4], [-3.2, -10], [-2.6, -16]].map(([x, z]) => [_CZC[0] + x, _CZC[1] + z]),
  width: 2.2,
  /** 山洞（有顶）段：路线弧长比例 [起, 止] */
  cave: [0.22, 0.72],   // 第 3 轮：洞延长到山脊之后（翠嶂改为整座横卧叠石，洞顶上就是山脊，北段石峡不再把山脊劈开）
  /** 叠石山体的局部范围（米）：x 半宽、南面 z、北面 z、峰顶高（地坪以上） */
  extent: { hx: 28, zs: 8, zn: -13, top: 19.5 },   // 第 2 轮：加宽加高（镜头 1 里真正挡住园景）
};
const _CZ_BB = (() => { const xs = CUIZHANG.path.map((p) => p[0]), zs = CUIZHANG.path.map((p) => p[1]); return [Math.min(...xs) - 6, Math.min(...zs) - 6, Math.max(...xs) + 6, Math.max(...zs) + 6]; })();
/** 曲径切口：返回切开后的地面上限（相对 GROUND）；远离时返回 Infinity */
function cuizhangCut(x, z) {
  if (x < _CZ_BB[0] || x > _CZ_BB[2] || z < _CZ_BB[1] || z > _CZ_BB[3]) return Infinity;
  const d = distPolyline(x, z, CUIZHANG.path).d - CUIZHANG.width / 2;
  // 切口比石峡宽 0.6 m：土壁藏在两侧叠石里，露在外面的只有平整的路面
  // 第 2 轮：切口放缓（1.2），切开的土壁由 rockery/cuizhang.js 的"石衬"盖住
  return 0.06 + Math.max(0, d - 0.6) * 1.2 + 0.04 * noiseB.noise2(x / 1.7, z / 1.7);
}

// ------------------------------------------------------------ 芦雪庵河滩
// 第四十九回："原来这芦雪庵盖在傍山临水河滩之上，一带几间，茅檐土壁，槿篱竹牖，推窗便可垂钓，四面都是芦苇掩覆"。
// 芦雪庵周围 40 m 内的溪岸改为宽而低平的河滩（滩面高出水面约 0.2–0.35 m，10 m 外才回到地坪），不做驳岸。
const _LX = L.SITES.luxue.center;
/** 河滩权重 0..1（芦雪庵一带） */
export function beachAt(x, z) {
  const d = Math.hypot(x - _LX[0], (z - _LX[1]) * 0.8);
  if (d > 52) return 0;
  return 1 - smoothstep(30, 50, d + 6 * nRev.noise2(x / 14, z / 14));
}

// ------------------------------------------------------------ 山顶平台（第 2 轮 terrain-water）
// layout.PLATEAUS：在土山顶削出 / 培出一块平顶（凸碧山庄立足处）。平台内取 top，外缘按高差放坡（约 1 : 1.3）接回原山坡。
const PLATS = (L.PLATEAUS || []).map((P) => {
  const ext = Math.max(P.half[0], P.half[1]) + 30;
  return { ...P, bb: [P.c[0] - ext, P.c[1] - ext, P.c[0] + ext, P.c[1] + ext] };
});
/** 到最近山顶平台的有符号距离（< 0 在平台内），没有时返回 1e9 */
export function plateauSD(x, z) {
  let d = 1e9;
  for (const P of PLATS) {
    if (x < P.bb[0] || x > P.bb[2] || z < P.bb[1] || z > P.bb[3]) continue;
    d = Math.min(d, sdRoundRect(x, z, P.c[0], P.c[1], P.half[0], P.half[1], P.r ?? 2));
  }
  return d;
}
function applyPlateaus(x, z, y) {
  for (const P of PLATS) {
    if (x < P.bb[0] || x > P.bb[2] || z < P.bb[1] || z > P.bb[3]) continue;
    const d = sdRoundRect(x, z, P.c[0], P.c[1], P.half[0], P.half[1], P.r ?? 2) + 0.6 * nHill.noise2(x / 6 + 3.1, z / 6);
    const top = P.top + 0.04 * noiseB.noise2(x / 3, z / 3);
    if (d <= 0) { y = top; continue; }
    const w = (P.edge ?? 2.5) + 1.3 * Math.abs(top - y);
    if (d < w) y = lerp(top, y, smoothstep(0, 1, d / w));
  }
  return y;
}

// ------------------------------------------------------------ 浅沟（第 2 轮 terrain-water：沿折线下挖，给院内石沟、细流用）
// layout.DITCHES → 世界折线（可按景区局部坐标给出、可做 centripetal Catmull-Rom 平滑，与 THREE.CatmullRomCurve3 同一曲线）。
function catmullCentripetal(P, step = 0.25) {
  if (P.length < 3) return P;
  const out = [];
  const n = P.length;
  const get = (i) => {
    if (i < 0) return [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]];
    if (i > n - 1) return [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1]];
    return P[i];
  };
  const dtp = (a, b) => { let d = Math.pow((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, 0.25); return d; };
  for (let i = 0; i < n - 1; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    let dt0 = dtp(p0, p1), dt1 = dtp(p1, p2), dt2 = dtp(p2, p3);
    if (dt1 < 1e-4) dt1 = 1.0;
    if (dt0 < 1e-4) dt0 = dt1;
    if (dt2 < 1e-4) dt2 = dt1;
    const seg = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < seg; k++) {
      const t = k / seg, q = [0, 0];
      for (let c = 0; c < 2; c++) {
        // 非均匀 Catmull-Rom（three.js CubicPoly.initNonuniformCatmullRom）
        let t1 = (p1[c] - p0[c]) / dt0 - (p2[c] - p0[c]) / (dt0 + dt1) + (p2[c] - p1[c]) / dt1;
        let t2 = (p2[c] - p1[c]) / dt1 - (p3[c] - p1[c]) / (dt1 + dt2) + (p3[c] - p2[c]) / dt2;
        t1 *= dt1; t2 *= dt1;
        const c0 = p1[c], c1 = t1, c2 = -3 * p1[c] + 3 * p2[c] - 2 * t1 - t2, c3 = 2 * p1[c] - 2 * p2[c] + t1 + t2;
        q[c] = c0 + c1 * t + c2 * t * t + c3 * t * t * t;
      }
      out.push(q);
    }
  }
  out.push(P[n - 1]);
  return out;
}
export const DITCHES = (L.DITCHES || []).map((D) => {
  const site = D.site ? L.SITES[D.site] : null;
  let pts = D.pts.map(([x, z]) => (site ? L.siteToWorld(site, x, z) : [x, z]));
  if ((D.smooth ?? 'catmull') === 'catmull') pts = catmullCentripetal(pts);
  const w = D.width ?? 0.8, m = w + 1;
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  return { name: D.name, pts, width: w, depth: D.depth ?? 0.2, bb: [Math.min(...xs) - m, Math.min(...zs) - m, Math.max(...xs) + m, Math.max(...zs) + m] };
});
/** 浅沟下挖量（米，≥ 0）：沟心 depth，沟沿（半宽外 0.3 m 内）圆缓接回地面 */
export function ditchAt(x, z) {
  let c = 0;
  for (const D of DITCHES) {
    if (x < D.bb[0] || x > D.bb[2] || z < D.bb[1] || z > D.bb[3]) continue;
    const d = distPolyline(x, z, D.pts).d, hw = D.width / 2;
    if (d > hw + 0.3) continue;
    c = Math.max(c, D.depth * (1 - smoothstep(hw * 0.55, hw + 0.3, d)));
  }
  return c;
}

// ------------------------------------------------------------ 过水点（第 2 轮 terrain-water：给桥位，桥由景区代理做）
// 北溪（大池北出口 → 凹晶池）上一座小桥：大池北岸 / 暖香坞一侧 ↔ 省亲别墅西北、主山南麓一侧的园路由此过水。
// { center:[x,z], a:[x,z]（西岸桥头）, b:[x,z]（东岸桥头）, heading: 桥轴罗盘角（a→b）, water（水面宽，米）, span（a↔b 长）}
export const CROSSINGS = (() => {
  const out = {};
  const w = L.WATERS.find((v) => v.name === '北溪');
  if (w) {
    const at = [-40.8, -66.1];
    const q = nearestOnPolyline(at[0], at[1], w.points);
    const [ax, az] = w.points[q.i];
    const cx = ax + (w.points[q.i + 1][0] - ax) * q.t, cz = az + (w.points[q.i + 1][1] - az) * q.t;
    const W = streamWidth(w, q);
    const nx = -q.tz, nz = q.tx;               // 横向（指向溪的左岸）
    const half = W / 2 + 2.6;
    const a = [cx - nx * half, cz - nz * half], b = [cx + nx * half, cz + nz * half];
    const [west, east] = a[0] < b[0] ? [a, b] : [b, a];
    const heading = ((Math.atan2(east[0] - west[0], -(east[1] - west[1])) * 180) / Math.PI + 360) % 360;
    out.beixi = { name: '北溪桥', center: [+cx.toFixed(2), +cz.toFixed(2)], a: west.map((v) => +v.toFixed(2)), b: east.map((v) => +v.toFixed(2)), heading: +heading.toFixed(1), water: +W.toFixed(2), span: +(2 * half).toFixed(2) };
  }
  return out;
})();

// ------------------------------------------------------------ 芦雪庵"穿芦度苇"去径（第 2 轮 terrain-water：只给路线与地形，踏石 / 木栈由景区代理做）
// 第四十九回："四面都是芦苇掩覆，一条去径逶迤穿芦度苇过去，便是藕香榭的竹桥了。"
// 自芦雪庵前河滩（主屋与东三间之间的空当）下水，斜穿芦雪溪浅处（溪床抬到常水位下约 0.18 m，踏石露出水面），
// 在南岸苇滩里逶迤南去，到大池北岸（藕香榭北曲廊上岸处一带）。
const _LXc = L.SITES.luxue.center;
export const LUXUE_PATH = (() => {
  const ctrl = [[9.4, 13.5], [10.2, 18.5], [8.2, 23.5], [5, 28.5], [1.6, 33], [-3, 38], [-5, 45], [-10.5, 52], [-13, 60], [-17.5, 67.5], [-19.5, 74], [-21, 79]];
  const pts = catmullCentripetal(ctrl.map(([lx, lz]) => [_LXc[0] + lx, _LXc[1] + lz]), 0.8);
  return { name: '穿芦度苇', pts, width: 1.1 };
})();
const _LP_BB = (() => { const xs = LUXUE_PATH.pts.map((p) => p[0]), zs = LUXUE_PATH.pts.map((p) => p[1]); return [Math.min(...xs) - 3, Math.min(...zs) - 3, Math.max(...xs) + 3, Math.max(...zs) + 3]; })();
/** 去径过水处的溪床抬升（返回床面高下限；不在去径附近返回 -Infinity） */
function fordBed(x, z) {
  if (x < _LP_BB[0] || x > _LP_BB[2] || z < _LP_BB[1] || z > _LP_BB[3]) return -Infinity;
  const d = distPolyline(x, z, LUXUE_PATH.pts).d;
  if (d > 2.6) return -Infinity;
  return lerp(-0.18, -0.6, smoothstep(0.9, 2.6, d)) + 0.03 * noiseB.noise2(x / 1.1, z / 1.1);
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
  land = Math.min(land, cuizhangCut(x, z));
  let y = L.GROUND + Math.max(land, hillsPart(x, z, 2)) + plainAt(x, z);
  if (PLATS.length) y = applyPlateaus(x, z, y);
  if (DITCHES.length) y -= ditchAt(x, z);
  return y;
}

/** 驳岸岸顶高度：地坪 g 不高于 GROUND + 0.9 时即 g；更高（土山临水）时限在 GROUND + 0.9 */
export function revetTop(g) { return Math.min(g, L.GROUND + 0.9); }
/** 岸坡剖面：s = waterSDF，g = 平地高度，r = 驳岸权重，b = 河滩权重 */
function bankProfile(x, z, s, g, r, b) {
  const dn = nominalDepth(x, z);
  const depth = dn * (1 + 0.28 * nBed.fbm2(x / 40, z / 40, 3)) * (1 - 0.35 * b);
  let hn, hr;
  if (s >= 0) {
    // 自然缓坡：坡宽随岸上高度增加；近水处略陡、坡顶圆缓
    const wn = 3 + 2 * (0.5 + 0.5 * nRev.noise2(x / 18, z / 18)) + 1.6 * Math.max(0, g - L.GROUND);
    const t = clamp(s / wn, 0, 1);
    hn = g * (1 - (1 - t) * (1 - t));
    if (b > 0) {
      // 河滩：水边 1.2 m 内升到 0.2–0.35 m，再平铺约 6 m，之后缓坡回到地坪
      const flat = 0.2 + 0.15 * (0.5 + 0.5 * nBed.noise2(x / 6, z / 6));
      const hb = s < 1.2 ? lerp(-0.03, flat, smoothstep(0, 1.2, s)) : lerp(flat, g, smoothstep(0.5, 1.0, s / 11));
      hn = lerp(hn, Math.min(hn, hb), b);
    }
    // 青石驳岸：0.6 m 内从水下直立到岸顶
    const top = revetTop(g);
    if (s <= 0.6) hr = lerp(-0.3, top, smoothstep(0, 0.6, s));
    else if (g <= top) hr = g;
    else { const t2 = clamp((s - 0.6) / (2 + 1.4 * (g - top)), 0, 1); hr = lerp(top, g, 1 - (1 - t2) * (1 - t2)); }
  } else {
    const ws = -s;
    // 浅溪的岸坡更短（溪心 3–5 m 内就到底），大池 10 m 才到最深
    const ramp = 3 + 7 * clamp(dn / 1.4, 0, 1);
    hn = -depth * Math.pow(smoothstep(0, ramp, ws), 0.8);
    hr = -0.3 - (depth - 0.3) * smoothstep(0, 4, ws);
    const rb = Math.max(riffleBed(x, z), fordBed(x, z));
    if (rb > -Infinity) { hn = Math.max(hn, rb); hr = Math.max(hr, rb); }
  }
  return lerp(hn, hr, r);
}

export function heightAt(x, z) {
  const g = groundAt(x, z);
  let h = g;
  const s = waterSDF(x, z);
  if (s < 25) {
    const b = beachAt(x, z);
    const wn = Math.max(3 + 2 + 1.6 * Math.max(0, g - L.GROUND), b > 0 ? 11 : 0);
    if (s < wn + 1) h = bankProfile(x, z, s, g, revetAt(x, z), b);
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
