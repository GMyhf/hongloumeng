// 翠嶂：正门内"挡住园景"的一整座叠石假山（SDF 体 → 网格），中有"曲径通幽"的蹬道与山洞。
// 归属：terrain-water（rockery）。第 1 轮新建。
//
// 原著依据（第十七回 大观园试才题对额）：
//   "开门进去，只见一带翠嶂挡在面前。众清客都道：'好山，好山！'贾政道：'非此一山，一进来园中所有之景悉入目中，则有何趣。'"
//   "往前一望，见白石崚嶒，或如鬼怪，或如猛兽，纵横拱立，上面苔藓成斑，藤萝掩映，其中微露羊肠小径。"
//   "此处……山上有镜面白石一块，正是迎面留题处。"（宝玉题"曲径通幽"）  "说着，进入石洞来。"
// 参考：refs/ref1.png（孙温全景图正门后的青绿叠石与穿山小径）。
//
// 形体（第 3 轮重做，massifPlan）：第 2 轮的三四列直立石笋读成一片灰白尖耸的"石林"，改为整体浑厚、横向舒展的一座太湖石山——
// 横卧的圆角大石块分层叠起（每层 1.9–2.8 m，层层向后收进，越高越短），"纵横拱立"取其"横"；只有一主峰（偏西，曲径西侧）、
// 一次峰（东）、两端两座矮峰与洞顶上的一道石梁，主峰、次峰顶上一块外挑的头（"或如鬼怪，或如猛兽"）；山脚几处向南开口的洞穴，
// 山前散卧几块横石。皱取横向（水平层纹与凹槽 + 团块起伏），透漏的孔道只在少数处。顶面、层间台面与凹处由石材着色混青苔绿
// （modules/rockery.js 的 stoneCuizhang，moss 1.2，"上面苔藓成斑"）；层前缘推藤萝挂点（"藤萝掩映"）、层间台面推油松 / 灌丛挂点。
// 曲径（heightfield.CUIZHANG.path）把山体切开：cave 段留出洞顶（石洞，第 3 轮延长到山脊之后），其余是露天石峡。
// 迎门一块"镜面白石"：洞口正上方一块平整突出的石板（字面前方的乱石削平），题"曲径通幽"（engine.slots.plaque / registry.cuizhang.mirrorStone）。
//
// 陡坎（heightfield.SCARPS，如凸碧南坎）的石壁仍用第 2 轮的石笋写法（pillarPlan）：两列石笋盖住地形的土坎；
// 第 3 轮加"穿坎石径"（layout.SCARPS[].path）：石壁在石径处劈开一道露天石峡，峡底随地面。
//   rangeSpecs() → [翠嶂, 陡坎石壁…] 的规格
//   buildRangeGeometry(spec, quality) → BufferGeometry（position / normal / aCavity），世界坐标
//   rangeInfo(spec) → { vines, herbs, footprint, mirrorStone?, path?, cave? }（挂点与占地；与几何同一组参数，确定性）
import { meshRock, mulberry32, simplex, clamp, lerp, sstep, smin, smax } from './gen.js';
import * as HF from '../world/heightfield.js';
import * as L from '../world/layout.js';

export const CUIZHANG_VERSION = 'cz7';   // 第 3 轮：翠嶂改为分层横卧的整座太湖石山（massif）、镜面石重做、山芯压低、洞延长

// ------------------------------------------------------------------ 图元
function roundCone(x, y, z, ax, ay, az, bx, by, bz, ra, rb) {
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const l2 = bax * bax + bay * bay + baz * baz, rr = ra - rb, a2 = l2 - rr * rr, il2 = 1 / l2;
  const pax = x - ax, pay = y - ay, paz = z - az;
  const yv = pax * bax + pay * bay + paz * baz, zv = yv - l2;
  const cx = pax * l2 - bax * yv, cy = pay * l2 - bay * yv, cz = paz * l2 - baz * yv;
  const x2 = cx * cx + cy * cy + cz * cz, y2 = yv * yv * l2, z2 = zv * zv * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(zv) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - rb;
  if (Math.sign(yv) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - ra;
  return (Math.sqrt(x2 * a2 * il2) + yv * rr) * il2 - ra;
}

// ------------------------------------------------------------------ 规格
// 一座"叠石山"的规格（世界坐标）：沿一条直的走向线（原点 o、走向 t、正面 n）排若干列石笋。
//   half：沿走向半长；rows：[{ v(u) 横向偏移（+ 为正面）, hk 高度系数, r0 底半径, step 间距 }]；
//   crestH(u)：u 处的脊高（米，相对 baseY）；baseY(x,z)：石笋脚的参考高；skirts：[[行号, 高度系数, 半径]] 连续石基；
//   beams：横搭石梁数；path / cave / mirror：曲径、山洞与镜面石（只有翠嶂有）。
// 第 3 轮：翠嶂改用 massif 写法（见 massifPlan）——横卧的大石块分层叠起，层层向后收进；只有一主峰、一次峰、两端两座小峰，
// 不再是一排排直立的石笋（第 2 轮读成"石林"）。陡坎石壁仍用石笋写法。
function cuizhangSpec() {
  const CZ = HF.CUIZHANG, [cx, cz] = CZ.center, E = CZ.extent;
  const G = L.GROUND;
  return {
    name: 'cuizhang', seed: 0xc21a7, o: [cx, cz], t: [1, 0], n: [0, 1], half: E.hx, top: E.top,
    massif: {
      // 峰：u 沿走向（东 +），v 横向（南 +），H 峰高（地坪以上），w 峰的走向半宽（高斯）
      // 主峰偏西（曲径西侧），次峰在东，两端各一座矮峰；峰与峰之间是横卧的石块叠成的山脊
      peaks: [{ u: -9.5, v: -3.6, H: E.top, w: 5.6 }, { u: 14, v: -4.6, H: E.top * 0.86, w: 6.4 }, { u: 23.5, v: -2.4, H: 13.6, w: 3.6 }, { u: -21.5, v: -2.6, H: 12.8, w: 4.0 },
        { u: 2.5, v: -2.4, H: 14.6, w: 3.8 }],   // 末项：曲径山洞上方的石梁（洞顶上的山脊，不留豁口）
      ridgeH: 12.4,                     // 峰间山脊高（镜头 1 里正门屋脊以上要露出约 6 m 的石山，才挡得住园景）
      depth0: 9.8,                      // 底层半进深（横向）
      crestV: (u) => -2.9 + 1.4 * Math.sin(u * 0.11 + 0.7),
      // 山脚的洞穴（向南开口的凹进与小洞；曲径山洞另算）：u、y（洞心离地高）、半径 [沿走向, 高, 进深]
      caves: [{ u: -15.5, y: 1.3, r: [2.3, 1.5, 2.6] }, { u: 7.5, y: 1.2, r: [1.9, 1.35, 2.3] }, { u: 17.8, y: 1.6, r: [1.7, 1.4, 2.2] }, { u: -24, y: 1.0, r: [1.5, 1.1, 1.8] }],
      // 山前横卧的散石（u、v、长、高、进深、偏航）
      skirt: [[-19, 7.6, 4.2, 1.1, 1.9, 0.3], [-11.5, 8.3, 3.4, 0.9, 1.6, -0.25], [5.5, 7.8, 3.8, 1.0, 1.8, 0.2], [12.8, 7.2, 4.6, 1.3, 2.0, -0.12], [21, 6.4, 3.2, 0.95, 1.6, 0.35], [-26, 5.4, 2.8, 0.8, 1.4, -0.4]],
    },
    baseY: () => G,
    vRange: [E.zn - 5, E.zs + 5], yRange: [G - 1.8, G + E.top + 4.5],
    // 第 3 轮：不再用“石衬”（山芯压低后石衬在北口成了一片片薄板），曲径两侧就是叠石本身与切开的土坡
    path: CZ.path, pathW: CZ.width, cave: CZ.cave, mirror: true, lining: false,
  };
}
/** 叠山陡坎（heightfield.SCARPS）的石壁：坎脚一列、坎面一列、坎顶一列，盖住地形的土坎 */
function scarpSpec(S, i) {
  const line = HF.scarpLines().find((l) => l.name === S.name);
  const yF = line ? line.yF : L.GROUND;
  const hl = S.hl;
  const bendV = (u) => { const t = clamp(u / hl, -1, 1); return -S.bend * (1 - t * t); };
  return {
    name: 'scarp' + i, seed: 0x5ca7 + i * 97, o: S.c, t: [S.tx, S.tz], n: [S.nx, S.nz], half: hl, top: S.H * 1.2,
    // 坎面断续：两三段露头的石壁，中间是草坡（不是一道连续的石墙）
    crestH: (u) => S.H * (0.75 + 0.3 * Math.cos((u / hl) * 1.4)) * (0.35 + 0.65 * sstep(-0.15, 0.35, Math.sin(u * 0.33 + i * 1.7) + 0.25 * Math.sin(u * 0.9))) * (1 - 0.6 * sstep(0.6, 1.0, Math.abs(u / hl))),
    baseY: () => yF,
    rows: [
      { v: (u) => bendV(u) + 0.5, hk: [0.6, 1.0], r0: [0.9, 1.5], step: [2.2, 3.6], lean: [-0.05, 0.08] },
      { v: (u) => bendV(u) - 1.8, hk: [0.85, 1.2], r0: [1.1, 1.8], step: [2.6, 4.2], lean: [-0.06, 0.06] },
    ],
    skirts: [[0, 0.25, 1.4]],
    beams: 4,
    vRange: [-S.bend - 9, 5], yRange: [yF - 1.8, yF + S.H * 1.35 + 4],
    // 第 3 轮：穿坎石径（layout.SCARPS[].path）——石壁在此劈开一道露天石峡（cave 为空段）
    ...(S.path ? { path: S.path, pathW: 1.6, cave: [0, 0], floorGround: true } : {}),
  };
}
/** 本模块负责的全部叠石山规格（翠嶂 + 各陡坎石壁） */
export function rangeSpecs() {
  return [cuizhangSpec(), ...HF.SCARPS.map((S, i) => scarpSpec(S, i))];
}

/** 山体参数（确定性）。所有坐标为世界坐标。 */
function plan(spec) {
  const out = spec.massif ? massifPlan(spec) : pillarPlan(spec);
  if (!spec.path) return out;
  const [ox, oz] = spec.o;
  const G = spec.baseY(ox, oz);
  const path = spec.path;
  const lens = [0];
  for (let i = 1; i < path.length; i++) lens.push(lens[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const total = lens[lens.length - 1];
  const at = (s) => {
    let i = 1;
    while (i < path.length - 1 && lens[i] < s) i++;
    const t = clamp((s - lens[i - 1]) / (lens[i] - lens[i - 1]), 0, 1);
    return [lerp(path[i - 1][0], path[i][0], t), lerp(path[i - 1][1], path[i][1], t)];
  };
  const s0 = spec.cave[0] * total, s1 = spec.cave[1] * total;
  Object.assign(out, { total, at, s0, s1 });
  if (!spec.massif && s1 > s0) {
    // 洞顶：沿 cave 段的路线上方一道石梁（之后被洞道掏空成拱）
    const R = mulberry32(spec.seed ^ 0x51);
    let prev = null;
    for (let s = s0 - 0.8; s <= s1 + 0.8; s += 1.5) {
      const [x, z] = at(s);
      const p = [x, G + 3.7 + (R() * 0.6 - 0.2), z];
      if (prev) out.prims.push(conePrim(prev, p, 2.1, 2.1));
      prev = p;
    }
  }
  // 镜面白石（第 3 轮重做）：洞口上方迎门的一块平整立石，石面朝南、比周围石面突出约 0.35 m。
  // 几何上先把石面前方（字面范围外扩 0.3 m、前方 2.6 m）的乱石削平，再并入一块平整石板（不加皱），保证题字贴在一个平面上。
  // 背后有一块衬石（out.prims）把石板与山体连成一体。
  if (spec.mirror) {
    const [ex, ez] = at(s0 + 3.6);               // 洞内 3.6 m 处的路线中心：镜面石在洞口正上方
    const w = 3.2, h = 2.1, t = 1.3;
    const zf = ez + 1.5;                          // 石面（南面）所在 z
    const m = { x: ex + 0.3, y: G + 5.3, zf, w, h, t, z: zf - t / 2 };
    out.mirror = m;
    out.prims.push(boxPrim([m.x, m.y - 0.2, zf - t - 0.9], [w / 2 + 0.9, h / 2 + 0.9, 1.4], 0, 0.04, -0.03, 0.8));
  }
  return out;
}

// ------------------------------------------------------------------ 图元构造
const conePrim = (a, b, ra, rb) => ({ k: 0, a, b, ra, rb, x0: Math.min(a[0], b[0]) - Math.max(ra, rb), x1: Math.max(a[0], b[0]) + Math.max(ra, rb) });
/** 带旋转的圆角盒 / 椭球：c 中心；h 半尺寸 [沿 u, 高, 沿 v]；yaw 绕竖轴；pitch / roll 小倾角；rr 圆角半径（ell=true 时为椭球） */
function frame(yaw, pitch, roll) {
  const cu = Math.cos(yaw), su = Math.sin(yaw);
  const u = [cu, 0, -su], v = [su, 0, cu];
  let y = [u[0] * roll + v[0] * pitch, 1, u[2] * roll + v[2] * pitch];
  const ly = Math.hypot(...y); y = y.map((c) => c / ly);
  const du = u[0] * y[0] + u[1] * y[1] + u[2] * y[2];
  let uu = [u[0] - y[0] * du, u[1] - y[1] * du, u[2] - y[2] * du];
  const lu = Math.hypot(...uu); uu = uu.map((c) => c / lu);
  const vv = [uu[1] * y[2] - uu[2] * y[1], uu[2] * y[0] - uu[0] * y[2], uu[0] * y[1] - uu[1] * y[0]];
  return [...uu, ...y, ...vv];
}
function boxPrim(c, h, yaw, pitch, roll, rr, ell = false) {
  const br = Math.hypot(h[0], h[1], h[2]);
  return { k: ell ? 2 : 1, c, h, m: frame(yaw, pitch, roll), rr: Math.min(rr, h[0], h[1], h[2]), x0: c[0] - br, x1: c[0] + br };
}
function primSD(p, x, y, z) {
  if (p.k === 0) return roundCone(x, y, z, p.a[0], p.a[1], p.a[2], p.b[0], p.b[1], p.b[2], p.ra, p.rb);
  const dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2], m = p.m;
  const qx = dx * m[0] + dy * m[1] + dz * m[2], qy = dx * m[3] + dy * m[4] + dz * m[5], qz = dx * m[6] + dy * m[7] + dz * m[8];
  if (p.k === 2) {
    const ax = qx / p.h[0], ay = qy / p.h[1], az = qz / p.h[2];
    const k0 = Math.hypot(ax, ay, az), k1 = Math.hypot(ax / p.h[0], ay / p.h[1], az / p.h[2]);
    return k1 > 1e-6 ? (k0 * (k0 - 1)) / k1 : -Math.min(p.h[0], p.h[1], p.h[2]);
  }
  const r = p.rr;
  const ex = Math.abs(qx) - (p.h[0] - r), ey = Math.abs(qy) - (p.h[1] - r), ez = Math.abs(qz) - (p.h[2] - r);
  return Math.hypot(Math.max(ex, 0), Math.max(ey, 0), Math.max(ez, 0)) + Math.min(Math.max(ex, ey, ez), 0) - r;
}

/**
 * 第 3 轮翠嶂：横卧的太湖石块分层叠成的一座浑厚山体（第十七回"纵横拱立"取"横"）。
 * 每层 1.9–2.8 m 高，一层里沿走向排长 4–8.5 m 的圆角石块（前后 1–3 块），层层向后收进、越高越短；
 * 山体轮廓 env(u) = 峰间山脊 与 各峰高斯 的较大者，只有主峰、次峰升到顶。主峰顶上一块外挑的"头"（"或如鬼怪，或如猛兽"）。
 * 山脚另有洞穴（caves，SDF 里减去）与山前横卧的散石（skirt）。
 */
function massifPlan(spec) {
  const M = spec.massif, [ox, oz] = spec.o;
  const R = mulberry32(spec.seed);
  const r = (a, b) => a + (b - a) * R();
  const hx = spec.half, top = spec.top;
  const G = spec.baseY(ox, oz);
  const prims = [], blocks = [], tiers = [];
  const peakW = (u) => { let best = 0, pk = null; for (const p of M.peaks) { const w = Math.exp(-(((u - p.u) / p.w) ** 2)); if (w > best) { best = w; pk = p; } } return [best, pk]; };
  const env = (u) => {
    const ridge = M.ridgeH * (0.86 + 0.14 * Math.sin(u * 0.37 + 1.0)) * (1 - 0.6 * sstep(0.62, 1.02, Math.abs(u) / hx));
    let e = ridge;
    for (const p of M.peaks) e = Math.max(e, p.H * Math.exp(-(((u - p.u) / p.w) ** 2)));
    return e;
  };
  const vc = (u) => { const [w, pk] = peakW(u); return lerp(M.crestV(u), pk ? pk.v : 0, w); };
  // 半进深：底层最宽，越高越窄（峰顶 1.4 m）
  const halfDepth = (u, y) => lerp(M.depth0, 1.6, Math.pow(clamp(y / Math.max(env(u), 1), 0, 1), 1.15));
  let yb = -0.7, ti = 0;
  while (yb < top - 0.8) {
    const th = r(1.9, 2.8);
    const yc = yb + th / 2;
    const tier = { i: ti, yb, yt: yb + th, front: [] };
    let u = -hx + r(-0.5, 1.5);
    while (u < hx) {
      const len = r(4.0, 8.5) * (1 - 0.38 * clamp(yc / top, 0, 1));
      const uc = u + len / 2;
      const H = env(uc);
      if (yc + th * 0.25 > H) { u += len * r(0.55, 0.8); continue; }
      const hd = halfDepth(uc, yc);
      const nA = hd > 5.2 ? 3 : hd > 2.6 ? 2 : 1;
      const v0 = vc(uc) - hd;
      for (let k = 0; k < nA; k++) {
        const v = v0 + (k + 0.5) * (2 * hd / nA) + r(-0.6, 0.6);
        const dep = (hd / nA) * r(0.85, 1.15);
        const hy = (th / 2) * r(1.0, 1.22), hu = (len / 2) * r(0.85, 1.05);
        // 顶层的块收短，避免峰顶长出一块平板
        const hu2 = yc + th > H - 0.5 ? Math.min(hu, 0.45 * len) : hu;
        const c = [ox + uc + r(-0.5, 0.5), G + yb + hy + r(-0.25, 0.2), oz + v];
        const pr = boxPrim(c, [hu2, hy, dep], r(-0.28, 0.28), r(-0.07, 0.07), r(-0.08, 0.08), Math.min(hy, dep) * r(0.55, 0.85));
        prims.push(pr);
        const b = { c, h: [hu2, hy, dep], tier: ti, front: k === nA - 1, back: k === 0, top: c[1] + hy, u: uc, v };
        blocks.push(b);
        if (b.front) tier.front.push(b);
      }
      u += len * r(0.72, 0.92);
    }
    tiers.push(tier);
    yb += th * r(0.8, 0.9);
    ti++;
  }
  // 峰顶的"头"：主峰、次峰顶上外挑的团块
  M.peaks.slice(0, 2).forEach((p, i) => {
    const y = G + p.H - 1.2;
    const ang = i === 0 ? 0.6 : 2.3, reach = r(1.4, 2.2);
    prims.push(boxPrim([ox + p.u + Math.cos(ang) * reach, y + r(-0.3, 0.3), oz + p.v + Math.sin(ang) * reach * 0.8], [r(2.0, 2.6), r(1.2, 1.5), r(1.4, 1.8)], r(-0.4, 0.4), r(-0.15, 0.15), r(-0.2, 0.2), 0, true));
    prims.push(boxPrim([ox + p.u, y - 1.4, oz + p.v], [r(1.6, 2.0), 1.8, r(1.4, 1.7)], r(-0.3, 0.3), 0, 0, 0, true));
  });
  // 山前横卧散石
  for (const [u, v, L2, Hh, D2, yaw] of M.skirt) {
    const c = [ox + u, G + Hh * 0.5 - 0.35, oz + v];
    prims.push(boxPrim(c, [L2 / 2, Hh * 0.75, D2 / 2], yaw, r(-0.06, 0.06), r(-0.06, 0.06), Hh * 0.6));
    blocks.push({ c, h: [L2 / 2, Hh * 0.75, D2 / 2], tier: 0, front: true, skirt: true, top: c[1] + Hh * 0.75, u, v });
  }
  // 洞穴：洞口在该处底层前缘
  const caves = M.caves.map((cv) => {
    const v = vc(cv.u) + halfDepth(cv.u, cv.y) - cv.r[2] * 0.55;
    return { c: [ox + cv.u, G + cv.y, oz + v], r: cv.r };
  });
  return { prims, blocks, tiers, caves, env, vc, halfDepth, pillars: [], spec };
}

function pillarPlan(spec) {
  const [ox, oz] = spec.o, [tx, tz] = spec.t, [nx, nz] = spec.n;
  const W = (u, v) => [ox + tx * u + nx * v, oz + tz * u + nz * v];
  const R = mulberry32(spec.seed);
  const r = (a, b) => a + (b - a) * R();
  const prims = [];   // { a:[x,y,z], b:[x,y,z], ra, rb, x0, x1 }
  const add = (a, b, ra, rb) => prims.push(conePrim(a, b, ra, rb));
  const crestH = spec.crestH, E = { hx: spec.half, top: spec.top };
  const pillars = [];
  // 各列石笋：row 0 前、1 脊、2 后
  spec.rows.forEach((row, ri) => {
    let lx = -E.hx + r(0, 2);
    while (lx < E.hx - 0.5) {
      const lz = row.v(lx) + r(-1.1, 1.1);
      const H = crestH(lx) * r(row.hk[0], row.hk[1]);
      const [x, z] = W(lx, lz);
      const G = spec.baseY(x, z);
      const y0 = G - 1.0;
      const r0 = r(row.r0[0], row.r0[1]) * (0.75 + 0.25 * H / E.top);
      // 收腰（瘦）、上部外挑：节点 4 个，半径 r0 → 腰 → 肩 → 顶；lean[1] 为向正面的前倾
      const la = r(-0.12, 0.12), lf = r(row.lean[0], row.lean[1]);
      const lean = [tx * la + nx * lf, tz * la + nz * lf];
      const nodes = [];
      const prof = [1.0, r(0.55, 0.75), r(0.7, 1.05), r(0.35, 0.65)];
      for (let k = 0; k < 4; k++) {
        const t = k / 3;
        const yy = y0 + (H + 1.0) * (k === 0 ? 0 : t * r(0.92, 1.0));
        nodes.push([x + lean[0] * (yy - y0) + (k ? r(-0.35, 0.35) : 0), Math.max(y0, yy - (k === 3 ? prof[3] * r0 * 0.5 : 0)), z + lean[1] * (yy - y0) + (k ? r(-0.3, 0.3) : 0), r0 * prof[k]]);
      }
      for (let k = 0; k < 3; k++) add(nodes[k].slice(0, 3), nodes[k + 1].slice(0, 3), nodes[k][3], nodes[k + 1][3]);
      // 头：顶部外挑的团块（"鬼怪""猛兽"），偏向一侧
      if (R() < 0.62) {
        const top = nodes[3];
        const ang = r(0, Math.PI * 2), reach = r0 * r(0.6, 1.3);
        const hx = top[0] + Math.cos(ang) * reach, hz = top[2] + Math.sin(ang) * reach * 0.7, hy = top[1] + r(-0.6, 0.5);
        add([top[0], top[1] - 0.4, top[2]], [hx, hy, hz], top[3] * 1.05, r0 * r(0.4, 0.65));
      }
      pillars.push({ x, z, H, r0, G, top: nodes[3], ri });
      lx += r(row.step[0], row.step[1]);
    }
  });
  // 石基：沿各列一道连续的低石墙（把石笋连成一座山）
  for (const [ri, hk, rad] of spec.skirts) {
    let prev = null;
    for (let lx = -E.hx + 1; lx <= E.hx - 1; lx += 3.2) {
      const [x, z] = W(lx, spec.rows[ri].v(lx));
      const p = [x, spec.baseY(x, z) - 1.2 + crestH(lx) * hk * 0.5, z];
      const rr = rad * (0.85 + 0.3 * R()) * (0.7 + 0.3 * crestH(lx) / E.top);
      if (prev) add(prev.p, p, prev.r, rr);
      prev = { p, r: rr };
    }
  }
  // 石梁：相邻石笋之间斜搭的横石（纵横拱立）
  for (let i = 0; i < spec.beams; i++) {
    const a = pillars[Math.floor(R() * pillars.length)];
    let best = null, bd = 1e9;
    for (const b of pillars) {
      if (b === a) continue;
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      if (d > 2.5 && d < 6.5 && d < bd && R() < 0.8) { bd = d; best = b; }
    }
    if (!best) continue;
    const ya = a.G + a.H * r(0.5, 0.85), yb = best.G + best.H * r(0.5, 0.85);
    add([a.x, ya, a.z], [best.x, yb, best.z], r(0.6, 1.0), r(0.5, 0.9));
  }
  return { prims, pillars, crestH, spec };
}

const _plans = new Map();
const P = (spec) => { let p = _plans.get(spec.name); if (!p) { p = plan(spec); _plans.set(spec.name, p); } return p; };

/** 规格的世界包围盒 [x0, z0, x1, z1]（走向线 ± half，横向 vRange） */
function specBox(spec, pad = 0) {
  const [ox, oz] = spec.o, [tx, tz] = spec.t, [nx, nz] = spec.n;
  const xs = [], zs = [];
  for (const u of [-spec.half - 3, spec.half + 3]) for (const v of spec.vRange) { xs.push(ox + tx * u + nx * v); zs.push(oz + tz * u + nz * v); }
  return [Math.min(...xs) - pad, Math.min(...zs) - pad, Math.max(...xs) + pad, Math.max(...zs) + pad];
}

// ------------------------------------------------------------------ SDF
function makeSDF(spec) {
  const pl = P(spec);
  const { prims, mirror, caves } = pl;
  const massif = !!spec.massif;
  const box = specBox(spec, 6);
  // 主体图元按 x 分桶（2 m）
  const X0 = box[0] - 2, BW = 2, NB = Math.ceil((box[2] - box[0] + 4) / BW);
  const bins = Array.from({ length: NB }, () => []);
  for (const p of prims) {
    const i0 = clamp(Math.floor((p.x0 - 1.6 - X0) / BW), 0, NB - 1), i1 = clamp(Math.floor((p.x1 + 1.6 - X0) / BW), 0, NB - 1);
    for (let i = i0; i <= i1; i++) bins[i].push(p);
  }
  // 地面（0.5 m 栅格，双线性）
  const gx0 = box[0], gz0 = box[1], gc = 0.5;
  const gnx = Math.ceil((box[2] - box[0]) / gc) + 1, gnz = Math.ceil((box[3] - box[1]) / gc) + 1;
  const GH = new Float32Array(gnx * gnz);
  for (let j = 0; j < gnz; j++) for (let i = 0; i < gnx; i++) GH[j * gnx + i] = HF.heightAt(gx0 + i * gc, gz0 + j * gc);
  const ground = (x, z) => {
    const fx = clamp((x - gx0) / gc, 0, gnx - 1.001), fz = clamp((z - gz0) / gc, 0, gnz - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, o = j * gnx + i;
    return (GH[o] * (1 - tx) + GH[o + 1] * tx) * (1 - tz) + (GH[o + gnx] * (1 - tx) + GH[o + gnx + 1] * tx) * tz;
  };
  const path = spec.path, w2 = (spec.pathW || 2) / 2;
  const { s0, s1 } = pl;
  // 路线弧长参数（最近点）
  const pathQ = (x, z) => {
    let best = 1e9, bs = 0, acc = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i], [bx, bz] = path[i + 1];
      const ex = bx - ax, ez = bz - az, l = Math.hypot(ex, ez);
      const t = clamp(((x - ax) * ex + (z - az) * ez) / (l * l), 0, 1);
      const d = Math.hypot(x - ax - ex * t, z - az - ez * t);
      if (d < best) { best = d; bs = acc + t * l; }
      acc += l;
    }
    return [best, bs];
  };
  const sd = spec.seed & 0xffff;
  const s1x = simplex(7101 + sd), s2x = simplex(7102 + sd), s3x = simplex(7103 + sd), s4x = simplex(7104 + sd);
  const K = massif ? 1.0 : 0.7;
  const G = spec.baseY(spec.o[0], spec.o[1]);
  const yFloor = G + 0.06;
  return { ground, sdf: (x, y, z) => {
    const bi = clamp(Math.floor((x - X0) / BW), 0, NB - 1);
    let d = 1e9;
    for (const p of bins[bi]) d = smin(d, primSD(p, x, y, z), K);
    if (massif && d < 2.6) {
      // 第 3 轮：太湖石的"皱"取横向——团块起伏 + 水平的层纹与凹槽（层层横卧），少量竖向溶沟；孔洞（透、漏）只在少数处
      d += 0.5 * s1x.fbm3(x * 0.13, y * 0.13, z * 0.13, 3, 2.1, 0.5);
      const st = s2x.noise3(x * 0.16, y * 0.55, z * 0.16);
      d += 0.22 * (Math.abs(st) - 0.28);
      d += 0.1 * (Math.abs(s1x.noise3(x * 0.7 + 4.0, y * 0.25, z * 0.7)) - 0.25);
      d += 0.07 * s2x.noise3(x * 1.6, y * 1.4, z * 1.6);
      const base = sstep(G + 1.6, G + 3.2, y);
      if (base > 0 && d > -1.4) {
        const f = 0.17;
        const n1 = s3x.noise3(x * f, y * f * 0.7, z * f), n2 = s4x.noise3(x * f + 7.3, y * f * 0.7 + 9.1, z * f);
        const tun = (Math.hypot(n1, n2) - 0.11 * base) / (f * 2.6);
        d = smax(d, -tun, 0.35);
      }
    } else if (!massif && d < 2.2) {
      d += 0.4 * s1x.fbm3(x * 0.16, y * 0.09, z * 0.16, 3, 2.1, 0.5);
      // 崚嶒：竖向拉长的棱与沟（石面上的直立折痕，读成"白石崚嶒"而不是圆滚的团块）
      const gr = s2x.noise3(x * 0.62, y * 0.09, z * 0.62);
      d += 0.42 * (Math.abs(gr) - 0.22);
      const gr2 = s1x.noise3(x * 1.5 + 4.0, y * 0.22, z * 1.5);
      d += 0.12 * (Math.abs(gr2) - 0.25);
      d += 0.05 * s2x.noise3(x * 2.2, y * 1.8, z * 2.2);
      // 透 / 漏：两组噪声零值面相交的孔道（离地 1.5 m 以上；靠近外表面）
      const base = sstep(G + 1.2, G + 2.6, y);
      if (base > 0 && d > -1.6) {
        const f = 0.2;
        const n1 = s3x.noise3(x * f, y * f * 0.8, z * f), n2 = s4x.noise3(x * f + 7.3, y * f * 0.8 + 9.1, z * f);
        const tun = (Math.hypot(n1, n2) - 0.17 * base) / (f * 2.6);
        d = smax(d, -tun, 0.25);
      }
    }
    // 山脚洞穴（向南开口）
    if (caves) for (const cv of caves) {
      const ax = (x - cv.c[0]) / cv.r[0], ay = (y - cv.c[1]) / cv.r[1], az = (z - cv.c[2]) / cv.r[2];
      const k0 = Math.hypot(ax, ay, az);
      if (k0 > 2.2) continue;
      const k1 = Math.hypot(ax / cv.r[0], ay / cv.r[1], az / cv.r[2]);
      const de = (k0 * (k0 - 1)) / k1 + 0.25 * s3x.noise3(x * 0.8, y * 0.8, z * 0.8);
      d = smax(d, -de, 0.5);
    }
    // 曲径：cave 段掏成拱顶洞道（洞高 2.5–3 m），其余段为向上略张开的露天石峡
    if (path) {
      const [dp, sp] = pathQ(x, z);
      // 第 2 轮：石衬——曲径两侧被切开的土山芯一律用叠石衬起来（石峡壁是石，不再露出切口土壁）
      if (spec.lining && dp < w2 + 4.2) {
        const core = G + HF.hillsAt(x, z) + 0.35;
        if (core > G + 0.6) {
          const lin = Math.max(dp - (w2 + 3.3) + 0.5 * s2x.noise3(x * 0.5, y * 0.3, z * 0.5), y - core);
          d = smin(d, lin + 0.08 * s1x.noise3(x * 1.7, y * 1.7, z * 1.7), 0.5);
        }
      }
      if (dp < 4.5) {
        const inCave = sp > s0 && sp < s1;
        let cut;
        // 第 2 轮：洞顶、洞壁起伏（团块 + 溶蚀窝），不再是平切的顶面与光滑的壁
        const wob = (massif ? 0.5 * s1x.noise3(x * 0.32 + 1.7, y * 0.3, z * 0.32) : 0) + 0.22 * s3x.noise3(x * 0.7 + 3.1, y * 0.55, z * 0.7) + 0.09 * s4x.noise3(x * 1.9, y * 1.9, z * 1.9);
        if (inCave) {
          const hh = 2.6 + 0.45 * (1 - clamp(dp / (w2 + 0.4), 0, 1) ** 2) + 0.35 * s2x.noise3(x * 0.45 + 9.7, 0.3, z * 0.45);
          cut = smax(dp - (w2 + 0.4) - wob, y - (yFloor + hh) - wob * 0.8, 0.45);
        } else {
          cut = dp - (w2 + 0.4 + 0.16 * Math.max(0, y - (spec.floorGround ? ground(x, z) : yFloor))) - wob;
        }
        cut = Math.max(cut, (spec.floorGround ? ground(x, z) + 0.06 : yFloor) - 0.3 - y);
        d = smax(d, -cut, 0.3);
      }
    }
    // 镜面白石（第 3 轮）：先削平石面前方的乱石，再并入一块平整石板（不加皱、不被曲径切到），石面就是题字的平面
    if (mirror) {
      const mx = Math.abs(x - mirror.x), my = Math.abs(y - mirror.y);
      const cz = z - mirror.zf;
      if (mx < mirror.w / 2 + 1.2 && my < mirror.h / 2 + 1.2 && cz > -mirror.t - 1.2 && cz < 3.8) {
        const qx = mx - (mirror.w / 2 + 0.25), qy = my - (mirror.h / 2 + 0.25), qz = Math.abs(cz - 0.6) - 0.6;
        const carve = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0);
        d = smax(d, -carve, 0.15);
        const r = 0.2;
        const bx = mx - (mirror.w / 2 - r), by = my - (mirror.h / 2 - r), bz = Math.abs(cz + mirror.t / 2) - (mirror.t / 2 - r);
        const slab = Math.hypot(Math.max(bx, 0), Math.max(by, 0), Math.max(bz, 0)) + Math.min(Math.max(bx, by, bz), 0) - r;
        d = smin(d, slab, 0.12);
      }
    }
    // 埋入地面 0.6 m 以下的部分不要
    d = Math.max(d, ground(x, z) - 0.6 - y);
    return d;
  } };
}

/** 叠石山网格（世界坐标）。preview 0.24 m 体素，high 0.16 m */
export function buildRangeGeometry(spec, qualityName = 'high') {
  const { sdf } = makeSDF(spec);
  const cell = qualityName === 'preview' ? 0.22 : 0.16;   // 第 2 轮：preview 0.24 → 0.22（洞壁锯齿主要来自 mesher 越界的长三角形，已在 gen.meshRock 修掉）
  const box = specBox(spec, 0);
  return meshRock(sdf, {
    min: [box[0], spec.yRange[0], box[1]], max: [box[2], spec.yRange[1], box[3]],
    cell, smooth: 1, project: 0, aoDist: 1.6, bandScale: 1.9, keep: 0.02,
  });
}
/** 烘焙名：版本 + 规格名 + 原点（导演移动锚点、陡坎改位后自动换名，不会读到旧位置的烘焙） */
export const rangeBakeName = (spec, q) => `range-${CUIZHANG_VERSION}-${spec.name}-${spec.o.map((v) => Math.round(v)).join('_')}-${q === 'preview' ? 'p' : 'h'}`;

/** 挂点与占地（与几何同一组参数）
 *  { vines, herbs, trees, footprint, mirrorStone?, path?, cave? }
 *  第 3 轮（massif）：vines 攀在各层前缘石块的南面（少数在北面），host 'rock'；trees 是层间台面上的小树 / 灌丛挂点
 *  （specimen_tree，pos 的 y 已落在石面上，S.tree 同款字段 { pos, facing, size, tag, species, site:'cuizhang' }）；
 *  herbs 是山脚蕨草。 */
export function rangeInfo(spec) {
  const pl = P(spec);
  if (spec.massif) return massifInfo(spec, pl);
  const { pillars, mirror } = pl;
  const [nx, nz] = spec.n;
  const vines = [], herbs = [], footprint = [];
  const face = (Math.atan2(nx, -nz) * 180) / Math.PI;   // 正面罗盘角
  for (const p of pillars) {
    footprint.push({ x: p.x, z: p.z, r: p.r0 * 0.9 });
    // 藤萝：前列与脊列的正面、后列的背面，攀在石面
    const sgn = p.ri === 2 ? -1 : 1;
    if (p.ri !== 1 || p.H > 6) {
      vines.push({ pos: [p.x + nx * sgn * p.r0 * 0.85, p.G + Math.min(p.H * 0.35, 3), p.z + nz * sgn * p.r0 * 0.85], facing: (face + (sgn < 0 ? 180 : 0) + 360) % 360, size: [+(p.r0 * 1.4).toFixed(2), +Math.min(p.H * 0.7, 6).toFixed(2)], tag: 'vine', host: 'rock' });
    }
    if (p.ri === 0) herbs.push({ pos: [p.x + nx * (p.r0 + 1.0), p.G, p.z + nz * (p.r0 + 1.0)], size: 1.4, tag: 'herb', kind: 'fern' });
  }
  const out = { vines, herbs, trees: [], footprint };
  if (mirror) out.mirrorStone = mirrorSlot(mirror);
  if (spec.path) { out.path = spec.path; out.cave = spec.cave; }
  return out;
}
const mirrorSlot = (m) => ({ pos: [+m.x.toFixed(3), +m.y.toFixed(3), +(m.zf + 0.01).toFixed(3)], facing: 180, size: [+(m.w - 0.3).toFixed(2), +(m.h - 0.3).toFixed(2)], text: '曲径通幽' });

function massifInfo(spec, pl) {
  const { blocks, tiers, mirror } = pl;
  const R = mulberry32(spec.seed ^ 0x7e1);
  const r = (a, b) => a + (b - a) * R();
  const vines = [], herbs = [], trees = [], footprint = [];
  const pathD = (x, z) => (spec.path ? HF.distPolyline(x, z, spec.path).d : 1e9);
  const nearMirror = (x, y, z) => mirror && Math.abs(x - mirror.x) < mirror.w / 2 + 1.0 && Math.abs(y - mirror.y) < mirror.h / 2 + 1.5 && Math.abs(z - mirror.zf) < 3;
  for (const b of blocks) {
    // 占地：底层（与山前散石）沿长边每 2 m 一个圆
    if (b.tier === 0 || b.skirt) {
      const n = Math.max(1, Math.round(b.h[0] / 1.2));
      for (let k = 0; k < n; k++) {
        const x = b.c[0] - b.h[0] + (2 * b.h[0] * (k + 0.5)) / n;
        footprint.push({ x: +x.toFixed(2), z: +b.c[2].toFixed(2), r: +Math.max(0.8, b.h[2] * 0.85).toFixed(2) });
      }
    }
    // 藤萝：每层前缘的石块南面（隔块取一），底层到中层；后排石块北面少量
    const yMid = b.c[1];
    if (b.front && !b.skirt && b.tier <= 4 && R() < 0.6) {
      const x = b.c[0] + r(-0.4, 0.4) * b.h[0], z = b.c[2] + b.h[2] * 0.9, y = yMid + r(-0.2, 0.4);
      if (pathD(x, z) > 2.2 && !nearMirror(x, y, z)) vines.push({ pos: [+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)], facing: 180, size: [+(b.h[0] * 1.3).toFixed(2), +Math.min(b.h[1] * 2.6 + 1, 5.5).toFixed(2)], tag: 'vine', host: 'rock', site: 'cuizhang' });
    } else if (b.back && b.tier <= 3 && R() < 0.3) {
      const x = b.c[0], z = b.c[2] - b.h[2] * 0.9;
      if (pathD(x, z) > 2.2) vines.push({ pos: [+x.toFixed(2), +yMid.toFixed(2), +z.toFixed(2)], facing: 0, size: [+(b.h[0] * 1.2).toFixed(2), +Math.min(b.h[1] * 2.4 + 1, 5).toFixed(2)], tag: 'vine', host: 'rock', site: 'cuizhang' });
    }
    // 山脚蕨草
    if ((b.tier === 0 && b.front) || b.skirt) {
      const x = b.c[0] + r(-0.6, 0.6) * b.h[0], z = b.c[2] + b.h[2] + r(0.4, 1.1);
      if (pathD(x, z) > 1.8) herbs.push({ pos: [+x.toFixed(2), HF.heightAt(x, z), +z.toFixed(2)], size: 1.4, tag: 'herb', kind: R() < 0.7 ? 'fern' : 'fragrant', site: 'cuizhang' });
    }
  }
  // 小树 / 灌丛：层间台面（本层前缘石块的顶面、上一层前缘之前）；油松、灌丛（"藤萝掩映"之外点几株）
  for (let t = 1; t < tiers.length - 1; t++) {
    const up = tiers[t + 1];
    for (const b of tiers[t].front) {
      if (R() > 0.32) continue;
      const above = up.front.find((q) => Math.abs(q.c[0] - b.c[0]) < q.h[0] + 0.5);
      const vFront = b.c[2] + b.h[2] * 0.75, vBack = above ? above.c[2] + above.h[2] + 0.3 : b.c[2];
      if (vFront - vBack < 0.9) continue;
      const x = b.c[0] + r(-0.5, 0.5) * b.h[0], z = (vFront + vBack) / 2;
      if (pathD(x, z) < 2.5 || nearMirror(x, b.top, z)) continue;
      const pine = t <= 3 && R() < 0.45;
      trees.push({ pos: [+x.toFixed(2), +(b.top - 0.35).toFixed(2), +z.toFixed(2)], facing: 0, size: pine ? +r(3.5, 5.5).toFixed(2) : +r(1.3, 2.0).toFixed(2), tag: pine ? 'pine' : 'shrub', species: pine ? 'pine' : 'shrub', site: 'cuizhang', host: 'rock' });
    }
  }
  const out = { vines, herbs, trees, footprint };
  if (mirror) out.mirrorStone = mirrorSlot(mirror);
  if (spec.path) { out.path = spec.path; out.cave = spec.cave; }
  return out;
}

/** 调试 / 预览：叠石山的 SDF（node 下的剖面与轮廓检查用） */
export function rangeSDF(spec) { return makeSDF(spec).sdf; }
