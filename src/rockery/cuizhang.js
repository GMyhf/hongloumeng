// 翠嶂：正门内"挡住园景"的一整座叠石假山（SDF 体 → 网格），中有"曲径通幽"的蹬道与山洞。
// 归属：terrain-water（rockery）。第 1 轮新建。
//
// 原著依据（第十七回 大观园试才题对额）：
//   "开门进去，只见一带翠嶂挡在面前。众清客都道：'好山，好山！'贾政道：'非此一山，一进来园中所有之景悉入目中，则有何趣。'"
//   "往前一望，见白石崚嶒，或如鬼怪，或如猛兽，纵横拱立，上面苔藓成斑，藤萝掩映，其中微露羊肠小径。"
//   "此处……山上有镜面白石一块，正是迎面留题处。"（宝玉题"曲径通幽"）  "说着，进入石洞来。"
// 参考：refs/ref1.png（孙温全景图正门后的青绿叠石与穿山小径）。
//
// 形体：沿东西向山脊排三列"石笋"（前列矮、脊列高、后列中），每根是一串收腰的圆锥台（"瘦"），顶上常有外挑的头
// （"鬼怪""猛兽"），相邻石笋间有横向的石梁（"纵横拱立"）；底部一道连续的石基把它们连成一座山。
// 皱：沿竖向拉长的溶蚀沟 + 团块起伏；透/漏：两组噪声零值面相交的孔道（只在离地 1.5 m 以上）。
// 曲径（heightfield.CUIZHANG.path）把山体切开：cave 段留出洞顶（石洞），其余是露天石峡。
// 迎门一块"镜面白石"：平整的立面，供第 2 轮刻"曲径通幽"（engine.slots.plaque / registry.cuizhang.mirrorStone）。
//
// 同一套写法也用于叠山陡坎（heightfield.SCARPS，如凸碧南坎）的石壁：三列石笋盖住地形的土坎。
//   rangeSpecs() → [翠嶂, 陡坎石壁…] 的规格
//   buildRangeGeometry(spec, quality) → BufferGeometry（position / normal / aCavity），世界坐标
//   rangeInfo(spec) → { vines, herbs, footprint, mirrorStone?, path?, cave? }（挂点与占地；与几何同一组参数，确定性）
import { meshRock, mulberry32, simplex, clamp, lerp, sstep, smin, smax } from './gen.js';
import * as HF from '../world/heightfield.js';
import * as L from '../world/layout.js';

export const CUIZHANG_VERSION = 'cz6';   // 第 2 轮：加宽加高、第四列石笋、曲径石衬、洞顶洞壁起伏、体素加密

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
function cuizhangSpec() {
  const CZ = HF.CUIZHANG, [cx, cz] = CZ.center, E = CZ.extent;
  const G = L.GROUND;
  return {
    name: 'cuizhang', seed: 0xc21a7, o: [cx, cz], t: [1, 0], n: [0, 1], half: E.hx, top: E.top,
    // 第 2 轮：脊线更饱满（主峰偏西、次峰偏东，中间再起一峰，不留豁口），两端才收低
    crestH: (lx) => {
      const u = lx / E.hx;
      const main = Math.exp(-(((u + 0.2) / 0.42) ** 2)), sub = 0.85 * Math.exp(-(((u - 0.52) / 0.3) ** 2)), mid = 0.8 * Math.exp(-(((u - 0.16) / 0.26) ** 2));
      return E.top * (0.55 + 0.45 * Math.max(main, sub, mid)) * (1 - 0.4 * sstep(0.78, 1.05, Math.abs(u)));
    },
    baseY: () => G,
    rows: [
      { v: (lx) => 5.0 + 1.2 * Math.sin(lx * 0.23 + 1.3), hk: [0.5, 0.85], r0: [1.0, 1.7], step: [2.0, 3.0], lean: [0.02, 0.16] },
      { v: (lx) => -1.2 + 1.6 * Math.sin(lx * 0.17 + 0.6), hk: [0.75, 1.05], r0: [1.5, 2.4], step: [1.7, 2.5], lean: [-0.08, 0.08] },
      { v: (lx) => -6.2 + 1.0 * Math.sin(lx * 0.19 + 2.1), hk: [0.6, 0.9], r0: [1.3, 2.1], step: [2.2, 3.2], lean: [-0.14, 0] },
      // 第 2 轮：第四列（最后）矮石笋，把山体加厚，从门内看不透
      { v: (lx) => -10.2 + 1.2 * Math.sin(lx * 0.15 + 0.4), hk: [0.42, 0.68], r0: [1.4, 2.2], step: [2.4, 3.6], lean: [-0.12, 0.02] },
    ],
    skirts: [[0, 0.4, 2.0], [1, 0.66, 2.9], [2, 0.5, 2.4], [1, 1.05, 2.0], [3, 0.36, 2.2], [2, 0.95, 1.8]],
    beams: 22,
    vRange: [E.zn - 5, E.zs + 5], yRange: [G - 1.8, G + E.top + 4.5],
    path: CZ.path, pathW: CZ.width, cave: CZ.cave, mirror: true, lining: true,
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
  };
}
/** 本模块负责的全部叠石山规格（翠嶂 + 各陡坎石壁） */
export function rangeSpecs() {
  return [cuizhangSpec(), ...HF.SCARPS.map((S, i) => scarpSpec(S, i))];
}

/** 山体参数（确定性）。所有坐标为世界坐标。 */
function plan(spec) {
  const [ox, oz] = spec.o, [tx, tz] = spec.t, [nx, nz] = spec.n;
  const W = (u, v) => [ox + tx * u + nx * v, oz + tz * u + nz * v];
  const R = mulberry32(spec.seed);
  const r = (a, b) => a + (b - a) * R();
  const prims = [];   // { a:[x,y,z], b:[x,y,z], ra, rb, x0, x1 }
  const add = (a, b, ra, rb) => prims.push({ a, b, ra, rb, x0: Math.min(a[0], b[0]) - Math.max(ra, rb), x1: Math.max(a[0], b[0]) + Math.max(ra, rb) });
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
  const out = { prims, pillars, crestH, spec };
  if (!spec.path) return out;
  // 洞顶：沿 cave 段的路线上方一道石梁（之后被洞道掏空成拱）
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
  let prev = null;
  for (let s = s0 - 0.8; s <= s1 + 0.8; s += 1.5) {
    const [x, z] = at(s);
    const p = [x, G + 3.7 + r(-0.2, 0.4), z];
    if (prev) add(prev, p, 2.1, 2.1);
    prev = p;
  }
  // 镜面白石：洞口上方迎门的一块平整立石（第 2 轮刻"曲径通幽"）
  if (spec.mirror) {
    const [mx, mz] = at(s0 + 0.2);
    out.mirror = { x: mx + 0.6, z: Math.max(mz, oz + 5.2) + 1.6, y: G + 4.6, w: 2.4, h: 1.7, t: 0.7 };
  }
  Object.assign(out, { total, at, s0, s1 });
  return out;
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
  const { prims, mirror } = pl;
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
  const K = 0.7;
  const G = spec.baseY(spec.o[0], spec.o[1]);
  const yFloor = G + 0.06;
  return { ground, sdf: (x, y, z) => {
    const bi = clamp(Math.floor((x - X0) / BW), 0, NB - 1);
    let d = 1e9;
    for (const p of bins[bi]) d = smin(d, roundCone(x, y, z, p.a[0], p.a[1], p.a[2], p.b[0], p.b[1], p.b[2], p.ra, p.rb), K);
    if (d < 2.2) {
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
    // 镜面白石：平整的南立面（不加皱，单独并入）
    if (mirror) {
      const qx = Math.abs(x - mirror.x) - mirror.w / 2, qy = Math.abs(y - mirror.y) - mirror.h / 2, qz = Math.abs(z - mirror.z) - mirror.t / 2;
      const db = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.12;
      d = Math.min(d, db);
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
        const wob = 0.22 * s3x.noise3(x * 0.7 + 3.1, y * 0.55, z * 0.7) + 0.09 * s4x.noise3(x * 1.9, y * 1.9, z * 1.9);
        if (inCave) {
          const hh = 2.6 + 0.45 * (1 - clamp(dp / (w2 + 0.4), 0, 1) ** 2) + 0.35 * s2x.noise3(x * 0.45 + 9.7, 0.3, z * 0.45);
          cut = smax(dp - (w2 + 0.4) - wob, y - (yFloor + hh) - wob * 0.8, 0.45);
        } else {
          cut = dp - (w2 + 0.4 + 0.16 * Math.max(0, y - yFloor)) - wob;
        }
        cut = Math.max(cut, yFloor - 0.3 - y);
        d = smax(d, -cut, 0.3);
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

/** 挂点与占地（与几何同一组参数） */
export function rangeInfo(spec) {
  const pl = P(spec);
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
  const out = { vines, herbs, footprint };
  if (mirror) out.mirrorStone = { pos: [mirror.x, mirror.y, mirror.z + mirror.t / 2 + 0.01], facing: 180, size: [mirror.w - 0.3, mirror.h - 0.3], text: '曲径通幽' };
  if (spec.path) { out.path = spec.path; out.cave = spec.cave; }
  return out;
}
