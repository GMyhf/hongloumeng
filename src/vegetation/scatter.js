// 全园植被散布。确定性、地形感知（heightAt / waterSDF / hillsAt / padSD）、占地感知（engine.footprints），
// 并保护已知镜头的画面中心（低机位镜头的视线走廊里不种树）。
// 移植自 yuanmingyuan 的 src/vegetation/scatter.js（其结构参考 athenaion scatter.js，MIT），按大观园重写：
//   1. 挂点：engine.slots.specimen_tree（以及任意 slots 中 tag 为 'specimen_tree' 的挂点）→ 院中对植/孤植
//   2. 岸线：沿 registry.terrain.shores 种垂柳与桃（沁芳溪"落红成阵"），树干距水 1.5–3.5 m，倾向水面
//   3. 园内：土山上松柏杂花；院落四周浓密环抱；水边柳桃；其余为成团的槐、榆、梧桐杂木与草坪空地；
//      院内（台地内）按原著配置（潇湘馆竹、稻香村杏、秋爽斋梧桐、栊翠庵梅、蘅芜苑不种树…）；竹丛靠粉墙；林下灌木
//   4. 园外：京城府邸、民居院落里零星的槐、榆、柳（避开 terrain/landmarks 登记的房屋占地），供鸟瞰
// 第 1 轮 flora：花木细分（原著依据见 atlas.js 花木图集一节）——稻香村杏（第十七回"几百株杏花，如喷火蒸霞"）、潇湘馆梨与芭蕉、
//   秋爽斋梧桐芭蕉、栊翠庵梅（第四十九回"十数株红梅"，暮春只有新叶）、省亲别墅玉兰（第十七回"青松拂檐，玉兰绕砌"）；
//   院落中心与铺地不种（院心只在台地边缘 7 m 环带配景）；挂点树种别名见 ALIAS（库缺时按 ALIAS_FALLBACK 顶替，芭蕉不顶替成乔木）。
// 第 3 轮：4. 园外以京城城墙为界——城内照旧，城外是田野，只沿田块长边的防护林带种一行（terrain/material.js 同一网格）；
//   镜头 2 桥东南岸点桃（第十七回入园"佳木茏葱，奇花闪灼"），第 4 轮对岸再点两株；栊翠庵墙内东南角不随机配景（第四十九回红梅要读得出）。
import * as L from '../world/layout.js';
import { heightAt, waterSDF } from '../world/heightfield.js';
import * as HF from '../world/heightfield.js';
import { noiseA, noiseB, noiseC, smoothstep, clamp } from '../core/noise.js';
import { RNG, hashString } from '../core/rng.js';
import { SHOTS } from '../world/shots.js';
import { cityOccupied } from '../terrain/landmarks.js';
import { insideWall, MOAT } from '../terrain/city-plan.js';

/** 简单的点占用网格：树干间距 */
class Occ {
  constructor(cell = 8) { this.c = cell; this.m = new Map(); }
  _k(i, j) { return i * 100003 + j; }
  add(x, z, r) {
    const k = this._k(Math.floor(x / this.c), Math.floor(z / this.c));
    let b = this.m.get(k); if (!b) this.m.set(k, (b = []));
    b.push(x, z, r);
  }
  free(x, z, r) {
    const c = this.c, i0 = Math.floor((x - r - 8) / c), i1 = Math.floor((x + r + 8) / c);
    const j0 = Math.floor((z - r - 8) / c), j1 = Math.floor((z + r + 8) / c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const b = this.m.get(this._k(i, j)); if (!b) continue;
      for (let q = 0; q < b.length; q += 3) { const dx = b[q] - x, dz = b[q + 1] - z, rr = b[q + 2] + r; if (dx * dx + dz * dz < rr * rr) return false; }
    }
    return true;
  }
}

// ---- 与地形着色器（src/terrain/material.js）一致的 GLSL 哈希，园外树带与田埂/村落对齐
const fract = (x) => x - Math.floor(x);
function hash12(x, y) {
  let a = fract(x * 0.1031), b = fract(y * 0.1031), c = fract(x * 0.1031);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return fract((a + b) * c);
}
function hash22(x, y) {
  let a = fract(x * 0.1031), b = fract(y * 0.1030), c = fract(x * 0.0973);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return [fract((a + b) * c), fract((a + c) * b)];
}

/**
 * 第 3 轮：城外田块网格（与 terrain/material.js 的"田块 / 树行"同一公式：900 m 大区随机转角、条田约 42 × 115 m，
 * hash12(fid.yx + 5) > 0.7 的田块沿长边有一行防护林）。点 (x, z) 所在田块有林带时，返回挪到该田块长边内侧 1 m 处的点，否则 null。
 */
function fieldEdge(x, z) {
  const rx = Math.floor(x / 900), rz = Math.floor(z / 900);
  const ang = (hash12(rx, rz) - 0.5) * 0.5, c = Math.cos(ang), s = Math.sin(ang);
  const qx = c * x + s * z, qz = -s * x + c * z;     // GLSL mat2(c, -s, s, c) * xz（列主序）
  const k = 0.8 + 0.5 * hash12(rx + 3.1, rz + 3.1), fx = 42 * k, fz = 115 * k;
  const ix = Math.floor(qx / fx), iz = Math.floor(qz / fz);
  if (hash12(iz + 5, ix + 5) <= 0.7) return null;
  const ex = (qx / fx - ix < 0.5 ? ix * fx + 1.0 : (ix + 1) * fx - 1.0);
  return [c * ex - s * qz, s * ex + c * qz];
}

// GLSL cgVnoise2 / cgVfbm2（src/core/glsl.js）的 JS 版：园外林地与地形着色（terrain/material.js）对齐
function vnoise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash12(ix, iy), b = hash12(ix + 1, iy), c = hash12(ix, iy + 1), d = hash12(ix + 1, iy + 1);
  return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
}
function vfbm2(x, y, oct) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise2(x, y); n += a; x = x * 2.02 + 5.3; y = y * 2.02 + 1.7; a *= 0.5; }
  return s / n;
}
/** r4：园外林地强度（0..1），与 material.js 的 wood 同一公式；gsd = gardenSD */
export function farWood(x, z, gsd) {
  const th = 0.6 + (0.5 - 0.6) * smoothstep(600, 2600, gsd);
  const w = vfbm2(x * 0.0021 + 13.1, z * 0.0021 + 4.7, 3) - th + 0.05 * (vfbm2(x * 0.03, z * 0.03, 2) - 0.5);
  return smoothstep(-0.012, 0.03, w);
}

// 挂点树种别名 → 库中的树种
const ALIAS = {
  pine: 'pine', yousong: 'pine', '油松': 'pine', cypress: 'bai', juniper: 'bai', bai: 'bai', cebai: 'bai', kuaibai: 'bai', '侧柏': 'bai', '桧柏': 'bai',
  locust: 'huai', huai: 'huai', sophora: 'huai', '国槐': 'huai', willow: 'willow', '垂柳': 'willow', peach: 'peach', apricot: 'peach', plum: 'peach', '桃': 'peach',
  ginkgo: 'ginkgo', '银杏': 'ginkgo', wutong: 'wutong', parasol: 'wutong', '梧桐': 'wutong', baipi: 'baipi', lacebark: 'baipi', whitepine: 'baipi', '白皮松': 'baipi',
  elm: 'elm', '榆': 'elm', bamboo: 'bamboo', '竹': 'bamboo', shrub: 'shrub', thicket: 'thicket',
  // 第 1 轮 flora：大观园花木（库里有专门树形的用专门树形，否则顶替为最接近的已有树形；见 ALIAS_FALLBACK）
  apricot: 'apricot', '杏': 'apricot', '杏花': 'apricot', plum: 'plum', mei: 'plum', '梅': 'plum', '红梅': 'plum',
  crabapple: 'crabapple', haitang: 'crabapple', '海棠': 'crabapple', '西府海棠': 'crabapple',
  pear: 'pear', '梨': 'pear', '梨花': 'pear', banana: 'banana', bajiao: 'banana', plantain: 'banana', '芭蕉': 'banana',
  osmanthus: 'osmanthus', guihua: 'osmanthus', '桂': 'osmanthus', '桂花': 'osmanthus',
  magnolia: 'magnolia', yulan: 'magnolia', '玉兰': 'magnolia', pomegranate: 'shrub', '石榴': 'shrub',
  jujube: 'elm', zao: 'elm', '枣': 'elm', mulberry: 'elm', '桑': 'elm',
};
/** 库里缺某树种时退回的已有树形（芭蕉不顶替成乔木：退回灌木） */
const FLOWER = new Set(['peach', 'apricot', 'plum', 'crabapple', 'pear', 'osmanthus', 'magnolia', 'banana']);
const ALIAS_FALLBACK = { apricot: 'peach', plum: 'peach', crabapple: 'peach', pear: 'peach', magnolia: 'peach', osmanthus: 'huai', banana: 'shrub' };
const resolveSp = (sp, lib) => (lib[sp]?.length ? sp : (ALIAS_FALLBACK[sp] && lib[ALIAS_FALLBACK[sp]]?.length ? ALIAS_FALLBACK[sp] : sp));
// 树干间距（米，按单位尺度）
const OCC_R = { pine: 3.0, baipi: 2.8, bai: 1.6, willow: 3.2, huai: 3.3, elm: 3.0, ginkgo: 2.4, wutong: 2.8, peach: 1.8, bamboo: 2.0, shrub: 0.9, thicket: 2.4,
  apricot: 2.0, plum: 1.8, crabapple: 1.8, pear: 2.4, magnolia: 2.0, osmanthus: 2.0, banana: 1.2 };

export function scatterWorld(engine, sys, lib) {
  const t0 = performance.now();
  const q = engine.quality;
  const P = engine.params;
  const D = clamp(Number(P?.get?.('vegDensity')) || (q.density ?? 1), 0.1, 2);
  const fp = engine.footprints;
  const occ = new Occ(8);
  let R = new RNG('hlm-veg-scatter-v1');
  /** r5：新增的定点种植用独立随机流，不打乱全园散布的随机序列 */
  const withRng = (rng, fn) => { const keep = R; R = rng; try { return fn(); } finally { R = keep; } };
  const st = Object.fromEntries(Object.keys(lib).map((k) => [k, 0]));
  const tag = { slot: 0, shore: 0, hill: 0, rim: 0, court: 0, grove: 0, under: 0, belt: 0, village: 0 };
  const rej = { water: 0, fp: 0, occ: 0, shot: 0, pad: 0 };
  // 调试：?vegDbg=x0,z0,x1,z1 → 打印该范围内被占地拒绝时命中的 footprint tag
  const DBG = P?.get?.('vegDbg') ? P.get('vegDbg').split(',').map(Number) : null, dbgTags = {};
  const archPresent = fp.items.some((it) => it.tag !== 'trail');

  // ------------------------------------------------------------ 镜头保护
  // 人眼高度镜头（6–10）：相机到主体之间的视线走廊不种树；所有镜头：相机周围 25 m 不种树
  const prot = SHOTS.map((s) => {
    const dx = s.target[0] - s.pos[0], dz = s.target[2] - s.pos[2], d = Math.hypot(dx, dz);
    const low = s.pos[1] - heightAt(s.pos[0], s.pos[2]) < 20;
    // 第 1 轮：俯视的院落镜头（3–6、9 等，机位 < 150 m）前景的中间 ~45% 画幅也不种随机树（镜头 5 右前一株大槐遮住蘅芜苑东半）
    const mid = !low && d < 150;
    return { x: s.pos[0], z: s.pos[2], ux: dx / d, uz: dz / d, d, low, mid, tan: Math.tan((s.fov * Math.PI) / 360) * (16 / 9) * (low ? 0.62 : 0.45) };
  });
  const shotBlocked = (x, z, r) => {
    for (const p of prot) {
      const dx = x - p.x, dz = z - p.z;
      if (dx * dx + dz * dz < (25 + r) ** 2) return true;
      if (!p.low && !p.mid) continue;
      const a = dx * p.ux + dz * p.uz;
      if (a < 0 || a > (p.low ? p.d - 12 : p.d * 0.6)) continue;
      const b = Math.abs(-dx * p.uz + dz * p.ux);
      if (b < a * p.tan + r) return true;
    }
    return false;
  };

  // ------------------------------------------------------------ 主体保护（r4）
  // 镜头里必须读得出的主体立面：从机位到立面采样点的视线上，树冠（球近似）不得遮挡。
  // 挂点树先逐级缩小（≥ 0.55 倍），仍挡则不种；散布树直接不种。
  // 主体保护：镜头里必须读得出的立面采样点 [{ cam, pts }]（director 按需在 registry.vegetationHero 里给出）
  const HERO = engine.registry.vegetationHero || [];
  const heroBlocked = (x, y, z, H, Rr) => {
    const cy = y + H * 0.62, rr = Rr * 0.9;
    for (const h of HERO) {
      const [cx0, cy0, cz0] = h.cam;
      for (const p of h.pts) {
        // 点到线段（机位 → 立面点）的距离
        const dx = p[0] - cx0, dy = p[1] - cy0, dz = p[2] - cz0;
        const L2 = dx * dx + dy * dy + dz * dz;
        let t = ((x - cx0) * dx + (cy - cy0) * dy + (z - cz0) * dz) / L2;
        if (t <= 0 || t >= 0.995) continue;
        const qx = cx0 + dx * t - x, qy = cy0 + dy * t - cy, qz = cz0 + dz * t - z;
        // 树冠在竖直方向更扁一些：竖向距离按 0.8 计
        if (qx * qx + qz * qz + (qy * 1.25) ** 2 < rr * rr) return true;
      }
    }
    return false;
  };
  const rej2 = { hero: 0, heroShrunk: 0 };

  // ------------------------------------------------------------ 放置
  const vary = (lo, hi, c) => { const v = R.range(lo, hi); return [v * R.range(c[0], c[1]), v * R.range(c[2], c[3]), v * R.range(c[4], c[5])]; };
  const TINT = {
    pine: () => vary(0.85, 1.08, [0.95, 1.04, 0.96, 1.03, 0.92, 1.04]),
    baipi: () => vary(0.9, 1.08, [0.95, 1.04, 0.96, 1.03, 0.92, 1.04]),
    bai: () => vary(0.82, 1.08, [0.95, 1.03, 0.96, 1.03, 0.94, 1.06]),
    willow: () => vary(0.88, 1.06, [0.96, 1.05, 0.97, 1.03, 0.9, 1.02]),   // r4：橄榄绿，少黄
    peach: () => vary(0.92, 1.08, [0.96, 1.05, 0.96, 1.04, 0.92, 1.04]),
    // 花木：偏色收窄（粉白花不被染黄、染灰）
    apricot: () => vary(0.94, 1.06, [0.97, 1.03, 0.97, 1.03, 0.96, 1.03]),
    crabapple: () => vary(0.94, 1.06, [0.97, 1.03, 0.97, 1.03, 0.96, 1.03]),
    pear: () => vary(0.94, 1.06, [0.98, 1.02, 0.98, 1.02, 0.97, 1.03]),
    banana: () => vary(0.92, 1.06, [0.96, 1.04, 0.97, 1.03, 0.92, 1.02]),
    def: () => vary(0.84, 1.12, [0.94, 1.06, 0.95, 1.04, 0.86, 1.02]),
  };
  /** 林分偏色（r2）：阔叶按 ~150 m 的斑块在黄绿 / 浓绿 / 灰绿之间变化，松柏在蓝绿 / 墨绿之间 */
  const standTint = (sp, x, z, t) => {
    const a = noiseC.noise2(x / 150 + 11.3, z / 150 - 4.1), b = noiseA.noise2(x / 60 - 7.7, z / 60 + 2.9);
    let k;
    if (sp === 'pine' || sp === 'bai' || sp === 'baipi') k = [1 - 0.05 * a, 1 + 0.02 * a, 1 + 0.07 * a];
    else if (sp === 'willow') k = [1 + 0.06 * a, 1 + 0.04 * a, 1 - 0.08 * a];
    else if (sp === 'apricot' || sp === 'crabapple' || sp === 'pear') k = [1 + 0.03 * a, 1 + 0.02 * a, 1 - 0.03 * a];
    else k = [1 + 0.1 * a + 0.05 * b, 1 + 0.05 * a, 1 - 0.12 * a - 0.04 * b];
    const l = 1 + 0.08 * b;
    return [t[0] * k[0] * l, t[1] * k[1] * l, t[2] * k[2] * l];
  };
  // r3：'rockface'（叠山坎面、山面黄石）与路、驳岸一样只让开树干——松树可以长在石壁上方
  const fpSkip = (it) => it.tag === 'trail' || it.tag === 'revetment' || it.tag === 'rockface';
  const ROCKY = new Set(['rock', 'rockery']);
  /**
   * 占地检查：树干离路/驳岸 ≥ 1 m（柳可临驳岸）；树冠离建筑（墙廊桥殿）≥ 冠幅的一部分；
   * 峰石、叠石（'rock' / 'rockery'）让出整个冠幅，峰石不被树冠遮挡（r2，rockery 请求）
   */
  const fpFree = (x, z, crownR, fullR = crownR) => {
    const hits = fp.query(x, z, Math.max(1.2, crownR, fullR));
    for (const it of hits) {
      if (fpSkip(it)) { if (fp._hit(it, x, z, 1.0)) return false; continue; }
      if (ROCKY.has(it.tag)) return false;          // 已按整冠幅查询
      if (fp._hit(it, x, z, Math.max(1.2, crownR))) return false;
    }
    return true;
  };
  /**
   * 种一棵：sp 树种，s 尺度；o: { y, yaw, force（挂点：不查占地/镜头）, crownK（占地检查用的冠幅系数）, occK, variant, tilt }
   * 返回是否成功
   */
  const plant = (sp, x, z, s, o = {}) => {
    sp = resolveSp(sp, lib);
    const set = lib[sp];
    if (!set || !set.length) return false;
    const v = o.variant ?? set[Math.floor(R.random() * set.length)];
    const occR = OCC_R[sp] * s * (o.occK ?? 1);
    if (!o.force) {
      if (waterSDF(x, z) < (sp === 'willow' ? 1.2 : 2.0)) { rej.water++; return false; }
      if (!occ.free(x, z, occR)) { rej.occ++; return false; }
      if (shotBlocked(x, z, v.R * s * 0.8)) { rej.shot++; return false; }
      if (!fpFree(x, z, v.R * s * (o.crownK ?? 0.7), v.R * s * 0.95)) {
        rej.fp++;
        if (DBG && x > DBG[0] && x < DBG[2] && z > DBG[1] && z < DBG[3]) for (const it of fp.query(x, z, v.R * s)) dbgTags[it.tag] = (dbgTags[it.tag] || 0) + 1;
        return false;
      }
    }
    const y = o.y ?? heightAt(x, z);
    if (HERO.length && Math.abs(x - HERO[0].pts[0][0]) < 260 && heroBlocked(x, y, z, v.H * s, v.R * s)) {
      if (!o.force) { rej2.hero++; return false; }
      let k = 1;
      while (k > 0.55 && heroBlocked(x, y, z, v.H * s * k, v.R * s * k)) k *= 0.88;
      if (heroBlocked(x, y, z, v.H * s * k, v.R * s * k)) { rej2.hero++; return false; }
      s *= k; rej2.heroShrunk++;
    }
    sys.add(v, x, y, z, o.yaw ?? R.random() * Math.PI * 2, s, { tint: standTint(sp, x, z, (TINT[sp] || TINT.def)()), width: R.range(0.9, 1.1), tilt: o.tilt });
    occ.add(x, z, occR);
    st[sp]++;
    return true;
  };
  const pickW = (w) => {
    let tot = 0; for (const k in w) tot += w[k];
    let r = R.random() * tot;
    for (const k in w) { r -= w[k]; if (r <= 0) return k; }
    return Object.keys(w)[0];
  };
  const sizeOf = (sp) => R.range(0.72, 1.2) * (R.chance(0.12) ? 1.2 : 1) * (sp === 'pine' || sp === 'bai' ? R.range(0.9, 1.05) : 1);

  // ------------------------------------------------------------ 1. 挂点（院中对植/孤植）
  const slotList = [];
  for (const k in engine.slots) {
    for (const s of engine.slots[k] || []) if (k === 'specimen_tree' || k === 'tree' || s.tag === 'specimen_tree') slotList.push(s);
  }
  for (const s of slotList) {
    const key = String(s.species ?? s.tag ?? 'huai').toLowerCase();
    const sp = resolveSp(ALIAS[key] || ALIAS[s.species] || (lib[key] ? key : 'huai'), lib);
    const set = lib[sp];
    const v = set[hashString(`${s.pos[0].toFixed(1)},${s.pos[2].toFixed(1)}`) % set.length];
    // size：≥ 3 视为树高（米）；< 3 视为相对尺度（jiuzhou 的挂点用 0.8–1.2 这样的倍数）
    // 芭蕉、灌木矮：size ≥ 1.2 即视为高度
    const hMin = sp === 'banana' || sp === 'shrub' ? 1.2 : 3;
    let sc = s.size ? (s.size >= hMin ? clamp(s.size / v.H, 0.35, 2.2) : clamp(s.size, 0.5, 1.6) * R.range(0.92, 1.08)) : R.range(0.9, 1.1);
    plant(sp, s.pos[0], s.pos[2], sc, { y: s.pos[1], force: true, variant: v });
    tag.slot++;
    // r2：竹挂点扩成一小片（3–6 丛，贴着挂点四周，地面高沿用挂点 y）
    if (sp === 'bamboo') {
      const n = R.int(3, 6);
      for (let k = 0; k < n; k++) {
        const a = R.random() * Math.PI * 2, d = R.range(1.6, 3.6);
        const bx = s.pos[0] + Math.cos(a) * d, bz = s.pos[2] + Math.sin(a) * d;
        if (waterSDF(bx, bz) < 1.5 || !fp.isFree(bx, bz, 0.6)) continue;
        if (plant('bamboo', bx, bz, sc * R.range(0.75, 1.05), { y: s.pos[1], force: true })) tag.slot++;
      }
    }
  }
  // ------------------------------------------------------------ 1b. 镜头框景树（定点，独立随机流）
  // director 在 registry.frameTrees 里给出 [树种, x, z, 尺度, 朝向（罗盘度，柳倾向水面）]；只查树干处占地
  const trunkFree = (x, z, r = 1.2) => {
    for (const it of fp.query(x, z, r)) if (fp._hit(it, x, z, r)) return false;
    return true;
  };
  withRng(new RNG('hlm-veg-frame'), () => {
    let nF = 0;
    for (const [sp0, x, z, sc, face] of engine.registry.frameTrees || []) {
      // 第 2 轮：先按别名解析（'杏'、'haitang'、库缺时的 ALIAS_FALLBACK），再判断库里有没有
      const k0 = String(sp0).toLowerCase();
      const sp = resolveSp(ALIAS[k0] || ALIAS[sp0] || k0, lib);
      if (!lib[sp]?.length || waterSDF(x, z) < 1.0 || !trunkFree(x, z)) continue;
      const yaw = face != null ? L.headingToRotY(face) - Math.PI / 2 + R.range(-0.3, 0.3) : undefined;
      if (plant(sp, x, z, sc * R.range(0.95, 1.05), { force: true, yaw })) nF++;
    }
    tag.frame = nF;
  });
  const tSlots = performance.now();

  // ------------------------------------------------------------ 1b. 第 3 轮：镜头 2 沁芳桥东南岸的桃花
  // 第十七回入园"佳木茏葱，奇花闪灼"；桥东南岸（机位一侧，画面左中）点两株桃。这段岸上满是 rockery 的岸石组与山道，
  // 常规占地检查找不到空地，按"叠石间的桃花"（ref2）直接种在石组间（force；英雄物遮挡检查照旧）
  for (const [x, z, s] of [[8.5, 114.6, 0.8], [19.5, 114.2, 0.7]]) plant('peach', x, z, s, { force: true });

  // ------------------------------------------------------------ 2. 岸线垂柳
  const shores = engine.registry.terrain?.shores;
  const gradW = (x, z) => {
    const e = 1.5;
    const gx = waterSDF(x + e, z) - waterSDF(x - e, z), gz = waterSDF(x, z + e) - waterSDF(x, z - e);
    const l = Math.hypot(gx, gz) || 1;
    return [gx / l, gz / l]; // 指向陆地
  };
  const shoreTree = (x, z) => {
    if (HF.gardenSD(x, z) > 0) return;
    const [nx, nz] = gradW(x, z);
    const off = R.range(1.5, 3.5);
    const px = x + nx * off, pz = z + nz * off;
    const yaw = Math.atan2(nz, -nx); // 局部 +X（倾斜方向）朝向水面
    const r = R.random();
    const sp = r < 0.7 ? 'willow' : r < 0.92 ? 'peach' : 'huai';  // 沁芳溪：柳间夹桃（第二十三回"落红成阵"）
    const o = { yaw: sp === 'willow' ? yaw + R.range(-0.5, 0.5) : undefined, crownK: 0.55, occK: 0.85 };
    if (plant(sp, px, pz, sizeOf(sp), o)) tag.shore++;
    // 第 1 轮：被占（路、院墙、邻树）时退后再试一次，岸线的柳带更连贯
    else { const off2 = R.range(3.5, 5.5); if (plant(sp, x + nx * off2, z + nz * off2, sizeOf(sp), o)) tag.shore++; }
  };
  if (shores && shores.length) {
    for (const sh of shores) {
      const pts = sh.pts;
      let acc = R.range(0, 8);
      for (let i = 1; i < pts.length; i++) {
        const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
        const l = Math.hypot(bx - ax, bz - az);
        let t = 0;
        while (acc < l - t) {
          t += acc;
          const f = t / l;
          const x = ax + (bx - ax) * f, z = az + (bz - az) * f;
          // 柳带成段出现：噪声决定这一段岸是柳荫还是开敞
          const grp = noiseB.noise2(x / 40, z / 40);
          if (grp > -0.35 && R.chance(0.85)) shoreTree(x, z);
          acc = R.range(5, 9) / Math.sqrt(D) * (grp > 0.2 ? 0.8 : 1.2);
        }
        acc -= l - t;
      }
    }
  } else {
    // 兜底：网格上找岸带
    const cs = 10 / Math.sqrt(D);
    for (let x = -L.GARDEN.half[0]; x < L.GARDEN.half[0]; x += cs) for (let z = -L.GARDEN.half[1]; z < L.GARDEN.half[1]; z += cs) {
      const jx = x + R.random() * cs, jz = z + R.random() * cs;
      const w = waterSDF(jx, jz);
      if (w > 1.5 && w < 4.5 && R.chance(0.6)) shoreTree(jx - gradW(jx, jz)[0] * w, jz - gradW(jx, jz)[1] * w);
    }
  }
  const tShore = performance.now();

  // ------------------------------------------------------------ 3. 园内
  const hasHills = typeof HF.hillsAt === 'function', hasPad = typeof HF.padSD === 'function';
  // 林木密度不随画质大幅变化（否则 preview 的树林会稀成果园）：preview 的格距只放宽 ~25%
  const cell = 5.0 / Math.pow(D, 0.3);
  const edgeSD = typeof HF.gardenEdge === 'function' ? HF.gardenEdge : HF.gardenSD;
  const GH = L.GARDEN.half, GC = L.GARDEN.center;
  // 院内（台地内）按原著配置。null = 院内不种乔木（蘅芜苑"一株花木也无"，只有异草藤萝，由 flora 负责）。
  // 库里暂缺的树种先用相近树形顶替：海棠、杏、梨、梅 → peach（桃杏类小乔木），芭蕉 → 待 flora 代理新增
  // 第 1 轮 flora：花木细分（杏、梨、梅、芭蕉、玉兰），库里有专门树形
  // 院中的孤植/对植（怡红院一树海棠、藕香榭两棵桂花等）由景区挂点给出，这里只做随机配景，不再随机种海棠
  const COURT_W = {
    '正门': { pine: 30, huai: 30, bai: 20 },
    '潇湘馆': { bamboo: 80, pear: 5, banana: 4 },               // 千百竿翠竹；后院梨花芭蕉
    '怡红院': { willow: 34, huai: 10, banana: 6, bamboo: 4 },    // 绿柳周垂（蕉棠由挂点种）
    '稻香村': { apricot: 70, elm: 10, willow: 8, huai: 4 },      // 几百株杏花，如喷火蒸霞（桑榆 → elm）
    '蘅芜苑': null,
    '秋爽斋': { wutong: 44, banana: 12, bamboo: 8 },             // 梧桐芭蕉
    '省亲别墅': { pine: 30, baipi: 22, bai: 18, magnolia: 12, huai: 8 },  // 青松拂檐，玉兰绕砌
    '栊翠庵': { plum: 55, bai: 20, pine: 12 },                   // 红梅十数株（暮春只有新叶）
    '紫菱洲': { willow: 40, peach: 12, huai: 10 },
    '暖香坞': { bamboo: 24, plum: 12, pine: 10 },
    '芦雪庵': { willow: 20, peach: 6 },
  };
  /** 院落中心留空：台地内只在离台地边缘 COURT_EDGE m 的环带里随机配景；成片栽植的院子例外 */
  const LC = L.SITES?.longcui?.center || [146, -138];
  const COURT_EDGE = 7, COURT_FILL = new Set(['潇湘馆', '稻香村']);
  const padName = (x, z) => {
    for (const p of HF.PADS || []) {
      const b = p.bb;
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
      if (p.rect ? true : Math.hypot(x - p.circle[0], z - p.circle[1]) < p.circle[2]) return p.name;
    }
    return null;
  };
  const W = {
    hill: { pine: 40, bai: 14, huai: 10, elm: 6, baipi: 6, peach: 8, apricot: 6, plum: 2, ginkgo: 2, wutong: 3 },
    rim: { huai: 22, elm: 10, willow: 12, pine: 14, bai: 10, peach: 14, wutong: 8, ginkgo: 3, bamboo: 4 },
    court: { huai: 20, pine: 14, bai: 12, peach: 20, wutong: 10, ginkgo: 4, bamboo: 6 },
    wet: { willow: 56, peach: 22, huai: 8, elm: 6, wutong: 3 },
    grove: { huai: 24, elm: 16, willow: 12, peach: 10, apricot: 4, pear: 2, pine: 12, wutong: 8, bai: 6, ginkgo: 3 },
  };
  for (let gx = GC[0] - GH[0]; gx < GC[0] + GH[0]; gx += cell) {
    for (let gz = GC[1] - GH[1]; gz < GC[1] + GH[1]; gz += cell) {
      const x = gx + R.random() * cell, z = gz + R.random() * cell;
      if (edgeSD(x, z) > -4) continue;
      const w = waterSDF(x, z);
      if (w < 2.0) continue;
      const hh = hasHills ? HF.hillsAt(x, z) : Math.max(0, heightAt(x, z) - L.GROUND - 0.6);
      const hill = smoothstep(0.8, 3.5, hh);
      const pd = hasPad ? HF.padSD(x, z, 80) : 80;
      const grove = noiseA.fbm2(x / 55 + 3.1, z / 55, 3);
      const fine = noiseC.noise2(x / 15, z / 15);
      // 成团：中尺度噪声把林子切成 10–30 m 的树团与草坪空地（私家园林，比圆明园更开敞）
      const clump = noiseB.fbm2(x / 24 + 7.7, z / 24, 2);
      let dens, zone;
      const pn = pd < 0 ? padName(x, z) : null;
      if (pd < 0) {
        // 台地（院落）内：建筑在时只在空处点植；建筑模块缺席时留空
        if (!archPresent) { rej.pad++; continue; }
        if (COURT_W[pn] === null) { rej.pad++; continue; }
        if (pd < -COURT_EDGE && !COURT_FILL.has(pn)) { rej.pad++; continue; }
        // 第 3 轮（director r3：镜头 12 栊翠庵墙内东南角配景树太挤，压住红梅）：东南角（庵心东、南各 4 m 以外）不随机配景
        if (pn === '栊翠庵' && x > LC[0] + 4 && z > LC[1] + 4) { rej.pad++; continue; }
        dens = pn === '潇湘馆' ? 0.85 : 0.45; zone = 'court';
      } else if (hill > 0.15) {
        const pc = noiseB.fbm2(x / 16 + 1.7, z / 16 - 3.1, 2) + 0.3 * clump;
        dens = hill * (0.18 + 0.85 * smoothstep(-0.18, 0.22, pc)); zone = 'hill';
        if (grove < -0.5) dens *= 0.7; // 疏林草坡
      } else if (pd < 18) {
        dens = 0.75 - 0.02 * pd + 0.25 * clump; zone = 'rim';  // 院落被树丛环抱，屋顶从树冠间露出
      } else if (w < 9) {
        dens = 0.3 + 0.5 * smoothstep(-0.2, 0.25, clump + 0.3 * grove); zone = 'wet';
      } else {
        dens = 0.04 + 0.85 * smoothstep(-0.2, 0.2, grove + 0.45 * clump) + 0.05 * fine; zone = 'grove';
        // 林窗 / 草坪：约每 60–90 m 一处
        const glade = noiseA.fbm2(x / 80 - 9.3, z / 80 + 4.7, 2) + 0.25 * clump;
        dens *= 1 - 0.9 * smoothstep(0.25, 0.45, glade);
      }
      if (!R.chance(clamp(dens, 0, 1))) continue;
      const wz = zone === 'hill' ? W.hill : zone === 'rim' ? (w < 9 ? W.wet : W.rim) : zone === 'court' ? (COURT_W[pn] || W.court) : zone === 'wet' ? W.wet : W.grove;
      let sp = pickW(wz);
      // 竹丛只在院墙/建筑旁（潇湘馆院内例外）
      if (sp === 'bamboo' && !(pd < 12)) sp = 'huai';
      let s = sizeOf(sp) * (zone === 'hill' ? (sp === 'pine' ? R.range(1.0, 1.25) : R.range(0.85, 1.05)) : 1);
      if (zone === 'grove' || zone === 'hill' || zone === 'wet') {
        const em = noiseC.fbm2(x / 40 - 2.3, z / 40 + 8.1, 2);
        if (!FLOWER.has(sp) && sp !== 'bamboo') s *= 1 + 0.35 * smoothstep(0.05, 0.45, em) - 0.12 * smoothstep(-0.1, -0.45, em);
      }
      const sc = zone === 'court' ? R.range(0.75, 1.0) : 1;
      const ck = zone === 'court' ? 0.62 : 0.6;
      if (plant(sp, x, z, s * sc, { crownK: ck })) tag[zone === 'wet' ? 'grove' : zone]++;
    }
  }
  // 粉墙前的竹丛：沿院墙两侧按噪声成段种竹（墙外 1.2–2.2 m，避开建筑与水）
  for (const it of fp.items) {
    if (it.type !== 'r' || !/wall/.test(it.tag) || /gardenwall/.test(it.tag) || it.hd < 3) continue;
    const ax = it.sin, az = it.cos;            // 墙的走向（局部 z 轴）
    const nx = az, nz = -ax;                   // 墙的法线
    for (let t = -it.hd + 1.5; t < it.hd - 1.5; t += R.range(2.0, 3.2)) {
      const cx = it.x + ax * t, cz = it.z + az * t;
      if (noiseB.noise2(cx / 16 + 5.1, cz / 16) < 0.15 || !R.chance(0.7 * Math.min(1, D * 1.6))) continue;
      const side = R.chance(0.5) ? 1 : -1, off = it.hw + R.range(1.2, 2.2);
      const bx = cx + nx * off * side, bz = cz + nz * off * side;
      if (HF.gardenSD(bx, bz) > -4 || waterSDF(bx, bz) < 2) continue;
      if (plant('bamboo', bx, bz, R.range(0.75, 1.1), { crownK: 0.3, occK: 0.7 })) tag.bamboo = (tag.bamboo || 0) + 1;
    }
  }
  const tGarden = performance.now();
  // 林下层：灌木、灌丛（林缘、山脚、院落外缘）
  const cellU = 6 / Math.sqrt(D);
  for (let gx = GC[0] - GH[0]; gx < GC[0] + GH[0]; gx += cellU) {
    for (let gz = GC[1] - GH[1]; gz < GC[1] + GH[1]; gz += cellU) {
      const x = gx + R.random() * cellU, z = gz + R.random() * cellU;
      if (edgeSD(x, z) > -4 || waterSDF(x, z) < 2.5) continue;
      const pd = hasPad ? HF.padSD(x, z, 80) : 80;
      if (pd < 0 && !archPresent) continue;
      // 第 2 轮：蘅芜苑院内"一株花木也无"，灌木也不种（异草藤萝由 flora 的 herb/vine 挂点负责）
      if (pd < 0 && COURT_W[padName(x, z)] === null) continue;
      const hh = hasHills ? HF.hillsAt(x, z) : 0;
      const grove = noiseA.fbm2(x / 55 + 3.1, z / 55, 3);
      const clump = noiseB.fbm2(x / 24 + 7.7, z / 24, 2);
      const dens = (pd < 0 ? 0.05 : 0.02) + 0.35 * smoothstep(0.4, 2, hh) * (1 - smoothstep(6, 11, hh)) + 0.4 * smoothstep(0.05, 0.4, grove + 0.45 * clump) + (pd > 0 && pd < 15 ? 0.2 : 0);
      if (!R.chance(clamp(dens, 0, 0.9))) continue;
      const sp = R.chance(0.6) ? 'shrub' : 'thicket';
      if (plant(sp, x, z, R.range(0.7, 1.3), { crownK: 0.5, occK: 0.8 })) tag.under++;
    }
  }
  const tUnder = performance.now();

  // ------------------------------------------------------------ 4. 园外：京城府邸、民居院落里的零星大树
  // 房屋由 terrain/landmarks.js 按街坊网格确定性生成（cityOccupied 查询）；树只种在空处（院子、胡同），越远越稀
  const RMAX = (L.FAR.city?.outer ?? 1500) * (P?.get?.('vegFar') ? Number(P.get('vegFar')) : 1);
  const stepC = 14 / Math.sqrt(D);
  for (let x = GC[0] - GH[0] - RMAX; x < GC[0] + GH[0] + RMAX; x += stepC) {
    for (let z = GC[1] - GH[1] - RMAX; z < GC[1] + GH[1] + RMAX; z += stepC) {
      let jx = x + R.random() * stepC, jz = z + R.random() * stepC;
      const gs = HF.gardenSD(jx, jz);
      if (gs < 6 || gs > RMAX) continue;
      // 树团：府邸花园、寺庙里成片，胡同里零星
      const wood = noiseA.fbm2(jx / 160 + 4.4, jz / 160 - 1.9, 3);
      let p = (wood > 0.35 ? 0.55 : 0.12) * (1 - 0.6 * smoothstep(200, RMAX, gs));
      // 第 3 轮：城墙（terrain/city-plan.js 的 WALL）以内照旧；城墙、护城河上不种；城外是田野，
      // 只在地形着色器画出"防护林带"的田块长边上稀疏种一行（与 terrain/material.js 的田块网格同一公式）
      if (!insideWall(jx, jz, -6)) {
        if (insideWall(jx, jz, MOAT.gap + MOAT.width + 6)) continue;
        const fe = fieldEdge(jx, jz);
        if (!fe) continue;
        [jx, jz] = fe;
        p = 0.3;
      }
      if (!R.chance(p)) continue;
      const r = R.random();
      const sp = r < 0.45 ? 'huai' : r < 0.7 ? 'elm' : r < 0.88 ? 'willow' : r < 0.95 ? 'bai' : 'peach';
      const set = lib[sp];
      const v = set[Math.floor(R.random() * set.length)];
      const s = R.range(0.85, 1.3);
      if (waterSDF(jx, jz) < 3 || shotBlocked(jx, jz, v.R * s)) continue;
      if (cityOccupied(jx, jz, 1.0)) continue;
      sys.add(v, jx, heightAt(jx, jz), jz, R.random() * Math.PI * 2, s, { tint: (TINT[sp] || TINT.def)(), width: R.range(0.9, 1.15) });
      st[sp]++; tag.city = (tag.city || 0) + 1;
    }
  }
  // ------------------------------------------------------------ 5. 第 4 轮：镜头 2 桥北岸再点两株桃（"奇花闪灼"）
  // 第 3 轮东南岸的第二株（19.5, 114.2）在镜头 2 里正好落在第一株身后，被岸石组挡住。改在对岸（溪北、山道与水之间，
  // 画面中右、桥北端以东），背后是草坪，粉花读得出，也不挡桥。放在全部散布之后：只在随机数流的末尾取数，前面各树不变
  for (const [x, z, s] of [[15.5, 95.0, 1.0], [18.6, 95.9, 0.85]]) if (plant('peach', x, z, s, { force: true })) tag.peach2 = (tag.peach2 || 0) + 1;
  const tFar = performance.now();
  console.log(`[vegetation] scatter: slots ${Math.round(tSlots - t0)} ms, shore ${Math.round(tShore - tSlots)} ms, garden ${Math.round(tGarden - tShore)} ms, under ${Math.round(tUnder - tGarden)} ms, city ${Math.round(tFar - tUnder)} ms; ` +
    `placed ${Object.entries(tag).map(([k, v]) => `${k} ${v}`).join(', ')}; rejected ${Object.entries(rej).map(([k, v]) => `${k} ${v}`).join(', ')}, hero ${rej2.hero} (shrunk ${rej2.heroShrunk}); arch ${archPresent ? 'yes' : 'no'}`);
  if (DBG) console.log('[vegetation] vegDbg fp tags', JSON.stringify(dbgTags));
  return st;
}
