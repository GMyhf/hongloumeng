// longcui 景区共用工具：山地选址（找山脊 / 平缓处）、台地（虎皮石挡土 + 青石压面）、蹬道（黄石踏步，A* 找坡度最缓的上山线）、
// 竹栏（湘妃竹色的竹栏杆）、景区局部 ↔ 世界坐标。
// 归属：longcui。只被 src/modules/longcui.js 与 src/sites/longcui/*.js 使用。
// 确定性：只用 engine.rng / 种子字符串，不用 Math.random / Date。
import * as THREE from 'three';
import * as ARCH from '../../arch-cn/index.js';
import { box } from '../../arch-cn/geom.js';
import { heightAt, waterSDF } from '../../world/heightfield.js';
import { proceduralMaterial, cached } from '../../core/materials.js';
import { huangshiMaterial, qingshiMaterial } from '../../materials/stone.js';

// ------------------------------------------------------------------ 坐标
/** 世界 → 景区局部 */
export function toLocal(S, x, z) {
  const dx = x - S.cx, dz = z - S.cz;
  return [dx * S.c - dz * S.s, dx * S.s + dz * S.c];
}
/** 景区局部 → 世界（带 y） */
export function siteMatrix(S) {
  return new THREE.Matrix4().makeTranslation(S.cx, 0, S.cz).multiply(new THREE.Matrix4().makeRotationY(S.rotY));
}

// ------------------------------------------------------------------ 培土（山顶 / 坡上台基四周的土坡）
// 台基建在尖山顶或陡坡上时，四周地面比台面低好几米，挡土墙读成"城堡"。这里在台基四周培一圈土坡
// （顶面比台面低 expose 米，向外按 slope 坡度落到原地形），用地形材质（registry.terrain.material，世界空间着色）
// 画成网格；挡土块石、蹬道、树挂点都按培土后的地面 ground() 取高。
const FILLS = [];
export function resetFills() { FILLS.length = 0; }
function fillAt(x, z) {
  let best = -Infinity;
  for (const f of FILLS) {
    const dx = x - f.cx, dz = z - f.cz;
    const lx = dx * f.c - dz * f.s, lz = dx * f.s + dz * f.c;
    const qx = Math.max(Math.abs(lx) - f.hw, 0), qz = Math.max(Math.abs(lz) - f.hd, 0);
    const d = Math.hypot(qx, qz);
    if (d > f.reach) continue;
    const a = Math.atan2(lz, lx);
    const sl = f.slope * (1 + 0.22 * Math.sin(3 * a + f.seed) + 0.12 * Math.sin(7 * a + 2 * f.seed));
    best = Math.max(best, f.top - f.expose - sl * d - 0.02 * d * d);
  }
  return best;
}
/** 培土后的地面高 */
export function ground(x, z) { return Math.max(heightAt(x, z), fillAt(x, z)); }
/** 登记一块培土：景区局部矩形 rect、台面 top；露出 expose（默认 1.0 m）、坡度 slope（默认 0.6） */
export function addFill(S, rect, top, o = {}) {
  const [x0, z0, x1, z1] = rect;
  const [cx, cz] = S.w((x0 + x1) / 2, (z0 + z1) / 2);
  const f = { cx, cz, hw: Math.abs(x1 - x0) / 2, hd: Math.abs(z1 - z0) / 2, c: S.c, s: S.s, top, expose: o.expose ?? 1.0, slope: o.slope ?? 0.6, seed: FILLS.length * 1.7 + 0.3, group: o.group ?? S.name };
  f.reach = (top - f.expose - (o.minGround ?? -2)) / (f.slope * 0.7) + 1;
  FILLS.push(f);
  return f;
}
/** 培土网格（按 group 各成一片），写入 X 的 'earth' 桶（世界坐标） */
export function buildFillMeshes(X, step = 0.6) {
  const groups = new Map();
  for (const f of FILLS) { const g = groups.get(f.group) || []; g.push(f); groups.set(f.group, g); }
  const mb = X.mb('earth');
  let n = 0;
  for (const fs of groups.values()) {
    let xa = Infinity, xb = -Infinity, za = Infinity, zb = -Infinity;
    for (const f of fs) { const r = Math.hypot(f.hw, f.hd) + Math.min(f.reach, 30); xa = Math.min(xa, f.cx - r); xb = Math.max(xb, f.cx + r); za = Math.min(za, f.cz - r); zb = Math.max(zb, f.cz + r); }
    const nx = Math.ceil((xb - xa) / step), nz = Math.ceil((zb - za) / step);
    const Y = new Float32Array((nx + 1) * (nz + 1)), on = new Uint8Array((nx + 1) * (nz + 1));
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = xa + i * step, z = za + j * step, k = j * (nx + 1) + i;
      const h = heightAt(x, z), fv = fillAt(x, z);
      Y[k] = Math.max(h - 0.06, fv);
      on[k] = fv > h + 0.01 ? 1 : 0;
    }
    const idx = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
    const vid = (i, j) => {
      const k = j * (nx + 1) + i;
      if (idx[k] >= 0) return idx[k];
      const x = xa + i * step, z = za + j * step;
      const yl = Y[j * (nx + 1) + Math.max(0, i - 1)], yr = Y[j * (nx + 1) + Math.min(nx, i + 1)];
      const yd = Y[Math.max(0, j - 1) * (nx + 1) + i], yu = Y[Math.min(nz, j + 1) * (nx + 1) + i];
      const gx = (yr - yl) / (2 * step), gz = (yu - yd) / (2 * step);
      const l = Math.hypot(gx, 1, gz);
      idx[k] = mb.v(x, Y[k], z, -gx / l, 1 / l, -gz / l, x, z, [0, 0, 0, 0]);
      return idx[k];
    };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * (nx + 1) + i;
      if (!(on[k] | on[k + 1] | on[k + nx + 1] | on[k + nx + 2])) continue;
      const a = vid(i, j), b = vid(i + 1, j), c = vid(i + 1, j + 1), d = vid(i, j + 1);
      mb.t(a, d, c); mb.t(a, c, b);
      n += 2;
    }
  }
  return n;
}

// ------------------------------------------------------------------ 地形统计
/** 景区局部矩形 [x0,z0,x1,z1] 内的地形高度分位（step 米采样）；水面点按池底计 */
export function rectStats(S, x0, z0, x1, z1, step = 0.75) {
  const hs = [];
  let wet = 0;
  const nx = Math.max(1, Math.ceil(Math.abs(x1 - x0) / step)), nz = Math.max(1, Math.ceil(Math.abs(z1 - z0) / step));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const [x, z] = S.w(x0 + ((x1 - x0) * i) / nx, z0 + ((z1 - z0) * j) / nz);
    hs.push(heightAt(x, z));
    if (waterSDF(x, z) < 0) wet++;
  }
  hs.sort((a, b) => a - b);
  const q = (p) => hs[Math.min(hs.length - 1, Math.floor(p * (hs.length - 1)))];
  return { min: hs[0], max: hs[hs.length - 1], q, wet: wet / hs.length, mean: hs.reduce((a, b) => a + b, 0) / hs.length };
}

/**
 * 在景区中心附近找一块建筑基址（局部坐标）：score = wHigh·平均高 − 高差 − wDist·离中心距离。
 * 山脊上的厅（凸碧）wHigh 大；坡上的堂（嘉荫）wHigh 小、偏平缓。返回 { lx, lz, stats }。
 */
export function findPad(S, o) {
  const R = o.radius ?? 16, hw = o.hw, hd = o.hd;
  let best = null;
  for (let lx = -R; lx <= R; lx += 1) for (let lz = -R; lz <= R; lz += 1) {
    const r = Math.hypot(lx, lz);
    if (r > R) continue;
    const hs = [];
    let wet = false;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const [x, z] = S.w(lx + (i / 3) * hw, lz + (j / 3) * hd);
      if (waterSDF(x, z) < 2) wet = true;
      hs.push(heightAt(x, z));
    }
    if (wet) continue;
    let mn = Infinity, mx = -Infinity, sum = 0;
    for (const h of hs) { mn = Math.min(mn, h); mx = Math.max(mx, h); sum += h; }
    const sc = (o.wHigh ?? 0.5) * (sum / hs.length) - (mx - mn) - (o.wDist ?? 0.05) * r;
    if (!best || sc > best.sc) best = { sc, lx, lz };
  }
  if (!best) best = { lx: 0, lz: 0 };
  return best;
}

// ------------------------------------------------------------------ 台地
/**
 * 台地：虎皮石挡土墙（下埋）+ 青石压面（顶面略出沿）+ 可选方砖铺面。局部矩形 [x0,z0,x1,z1]，顶面 top（世界高）。
 * 写入景区合并输出 S.kit（tiger / bluestone / paving），登记占地。返回 { top, bot }。
 */
export function terrace(S, rect, top, o = {}) {
  const [x0, z0, x1, z1] = rect;
  const st = rectStats(S, x0, z0, x1, z1, 1.0);
  const bot = Math.min(st.min, top) - (o.bury ?? 0.9);
  const M = siteMatrix(S);
  const capH = o.capH ?? 0.22, ov = o.overhang ?? 0.08;
  const wall = S.kit.mb(o.wall ?? 'tiger');
  wall.push(); wall.apply(M);
  box(wall, [x0, bot, z0], [x1, top - capH, z1], { aux: [0.2, 0.35, 0.4, 0], faces: { top: false, bottom: false } });
  wall.pop();
  const cap = S.kit.mb('bluestone');
  cap.push(); cap.apply(M);
  box(cap, [x0 - ov, top - capH, z0 - ov], [x1 + ov, top, z1 + ov], { aux: [0.1, 0.8, 0.3, 0], faces: { bottom: false } });
  cap.pop();
  if (o.pave) {
    const pv = S.kit.mb(o.pave === true ? 'paving' : o.pave);
    pv.push(); pv.apply(M);
    const m = o.paveMargin ?? 0.55;
    box(pv, [x0 + m, top - 0.05, z0 + m], [x1 - m, top + 0.012, z1 - m], { aux: [0.15, 0.3, 0.2, 0], faces: { bottom: false } });
    pv.pop();
  }
  if (o.fill) addFill(S, rect, top, o.fill === true ? {} : o.fill);
  // 黄石叠砌的挡土面（o.blocks = Extra）：逐层错缝的块石，越往下越外探（收分），埋入地面的块不出
  if (o.blocks) {
    const rng = S.engine.rng(`longcui-tblk-${S.name}-${x0.toFixed(1)}-${z0.toFixed(1)}`);
    const sides = o.sides || 'NESW';
    const C = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    // 局部边：N（-z）、E（+x）、S（+z）、W（-x）；外法线
    const E = { N: [C[1], C[0], [0, -1]], E: [C[2], C[1], [1, 0]], S: [C[3], C[2], [0, 1]], W: [C[0], C[3], [-1, 0]] };
    for (const k of sides) {
      const [a, b, n] = E[k];
      const A = S.w(...a), B = S.w(...b);
      const N = [n[0] * S.c + n[1] * S.s, -n[0] * S.s + n[1] * S.c];
      blockFace(o.blocks.mb('huang'), rng, A, B, N, top - capH, o);
    }
  }
  if (o.fp !== false) {
    const [x, z] = S.w((x0 + x1) / 2, (z0 + z1) / 2);
    S.engine.footprints.addRect(x, z, Math.abs(x1 - x0) / 2 + 0.3, Math.abs(z1 - z0) / 2 + 0.3, S.rotY, o.tag ?? 'longcui-terrace');
  }
  return { top, bot, stats: st };
}

/**
 * 一面块石挡土墙：世界线段 A→B，外法线 N（单位），从段内最低地面以下 0.3 m 砌到 yTop。
 * 每层 0.4–0.75 m，块长 0.7–1.6 m，错缝；外探量随深度增加（上层 0.04 m、每米 +0.1 m）。
 */
export function blockFace(mb, rng, A, B, N, yTop, o = {}) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  if (L < 0.5) return;
  const tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L;
  const yaw = Math.atan2(-tz, tx);
  let gmin = Infinity;
  for (let s = 0; s <= L; s += 0.5) gmin = Math.min(gmin, ground(A[0] + tx * s, A[1] + tz * s));
  // 从顶往下排层（顶层高度固定，底层埋入地面）
  const courses = [];
  let y = yTop;
  while (y > gmin - 0.3) { const h = Math.min(rng.range(0.42, 0.72), y - (gmin - 0.35)); courses.push([y - h, y]); y -= h; if (h < 0.12) break; }
  for (const [ya, yb] of courses) {
    let s = -rng.range(0, 0.6);
    while (s < L) {
      const len = rng.range(0.7, 1.55);
      const s0 = Math.max(0, s), s1 = Math.min(L, s + len);
      s += len;
      if (s1 - s0 < 0.25) continue;
      const sm = (s0 + s1) / 2;
      const cx = A[0] + tx * sm, cz = A[1] + tz * sm;
      const g = Math.min(ground(cx + N[0] * 0.4, cz + N[1] * 0.4), ground(cx, cz));
      if (yb < g - 0.08) continue; // 整块埋在地下
      const out = 0.04 + 0.1 * (yTop - yb) + rng.range(-0.04, 0.06);
      const d = rng.range(0.5, 0.75);
      slab(mb, cx + N[0] * (out - d / 2 + 0.25), cz + N[1] * (out - d / 2 + 0.25), yaw, s1 - s0 - 0.03, d, ya - 0.02, yb + rng.range(-0.03, 0.02), rng, { inset: 0.07, jitter: 0.05 });
    }
  }
}

/** 树挂点（按培土后的地面取高；水中跳过） */
export function treeAt(S, lx, lz, species, size) {
  const [x, z] = S.w(lx, lz);
  if (waterSDF(x, z) < 1.2) return;
  S.slot('specimen_tree', lx, lz, { tag: species, species, size, y: ground(x, z) });
}

/**
 * 临水石平台（水轩挑台，ref10）：青石板面 + 下面成排的方石墩（墩间透空见水），四周一道压面石。局部矩形，面高 top。
 */
export function waterDeck(S, rect, top, o = {}) {
  const [x0, z0, x1, z1] = rect;
  const M = siteMatrix(S);
  const st = S.kit.mb('bluestone');
  const T = o.thick ?? 0.34;
  st.push(); st.apply(M);
  box(st, [x0, top - T, z0], [x1, top, z1], { aux: [0.1, 0.8, 0.3, 0] });
  // 檐口压面石（略出沿）与其下一道枋石
  {
    const e = 0.1, w = 0.42, ya = top - 0.16, yb = top + 0.035, A = { aux: [0.1, 0.9, 0.3, 0] };
    box(st, [x0 - e, ya, z0 - e], [x1 + e, yb, z0 - e + w], A);
    box(st, [x0 - e, ya, z1 + e - w], [x1 + e, yb, z1 + e], A);
    box(st, [x0 - e, ya, z0 - e + w], [x0 - e + w, yb, z1 + e - w], A);
    box(st, [x1 + e - w, ya, z0 - e + w], [x1 + e, yb, z1 + e - w], A);
  }
  box(st, [x0 + 0.05, top - T - 0.28, z0 + 0.05], [x1 - 0.05, top - T, z1 - 0.05], { aux: [0.2, 0.6, 0.4, 0], faces: { top: false } });
  // 石墩
  const sp = o.pierSp ?? 2.4, pw = o.pierW ?? 0.55;
  const nx = Math.max(1, Math.round((x1 - x0 - 0.7) / sp)), nz = Math.max(1, Math.round((z1 - z0 - 0.7) / sp));
  let piers = 0;
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const px = x0 + 0.35 + ((x1 - x0 - 0.7) * i) / nx, pz = z0 + 0.35 + ((z1 - z0 - 0.7) * j) / nz;
    const [wx, wz] = S.w(px, pz);
    const g = heightAt(wx, wz);
    if (g > top - T - 0.3) continue;
    box(st, [px - pw / 2, g - 0.5, pz - pw / 2], [px + pw / 2, top - T - 0.28, pz + pw / 2], { aux: [0.3, 0.5, 0.6, 0], faces: { top: false, bottom: false } });
    piers++;
  }
  st.pop();
  if (o.pave) {
    const pv = S.kit.mb(o.pave === true ? 'paving' : o.pave);
    pv.push(); pv.apply(M);
    box(pv, [x0 + 0.35, top + 0.005, z0 + 0.35], [x1 - 0.35, top + 0.02, z1 - 0.35], { aux: [0.15, 0.3, 0.2, 0], faces: { bottom: false } });
    pv.pop();
  }
  const [x, z] = S.w((x0 + x1) / 2, (z0 + z1) / 2);
  S.engine.footprints.addRect(x, z, Math.abs(x1 - x0) / 2 + 0.3, Math.abs(z1 - z0) / 2 + 0.3, S.rotY, o.tag ?? 'longcui-deck');
  return piers;
}

/** 台地上的石栏杆（局部折线，y = 栏杆底） */
export function stoneRail(S, pts, top, o = {}) {
  const mb = S.kit.mb('bluestone');
  mb.push(); mb.apply(siteMatrix(S));
  ARCH.balustrade(S.kit, pts.map(([x, z]) => [x, top, z]), { matKey: 'bluestone', height: o.height ?? 0.85, postSp: o.postSp ?? 1.6, detail: S.detail, lod: S.lod, endPosts: true });
  mb.pop();
}

/** 台阶（踏跺）：局部从 a（上）到 b（下），宽 w；上端 yTop，下端 yBot；青石 */
export function stair(S, a, b, yTop, yBot, w = 2.4) {
  const mb = S.kit.mb('bluestone');
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.round((yTop - yBot) / 0.16));
  const ang = Math.atan2(b[0] - a[0], b[1] - a[1]); // 局部 +z 沿下行方向
  mb.push(); mb.apply(siteMatrix(S)); mb.translate(a[0], 0, a[1]); mb.rotateY(ang);
  for (let i = 0; i < n; i++) {
    const y = yTop - ((i + 1) * (yTop - yBot)) / n;
    const z0 = (i * L) / n, z1 = ((i + 1) * L) / n + 0.02;
    box(mb, [-w / 2, Math.min(yBot, y) - 0.6, z0], [w / 2, y, z1], { aux: [0.1, 0.8, 0.3, 0], faces: { bottom: false } });
  }
  mb.pop();
}

// ------------------------------------------------------------------ 自有材质（不进 arch-cn kit）
export function bambooMaterial() {
  return cached('longcui:bamboo', () => proceduralMaterial({
    name: 'longcui-bamboo',
    params: { color: 0xffffff, roughness: 0.55, metalness: 0 },
    // 旧竹：浅黄绿褐，竹节处略深；湘妃竹的紫褐斑点
    color: /* glsl */ `
      float bn = cgVnoise3(cgP * vec3(1.7));
      vec3 bc = mix(vec3(0.26, 0.23, 0.10), vec3(0.34, 0.30, 0.15), bn);
      float spot = smoothstep(0.66, 0.74, cgVnoise3(cgP * 7.0 + vec3(3.1, 1.7, 5.3)));
      bc = mix(bc, vec3(0.09, 0.05, 0.03), spot * 0.75);
      diffuseColor.rgb = bc;`,
  }));
}

/** 本模块自有的几何桶：黄石（蹬道）、青石（水中石墩）、竹（竹栏） */
export class Extra {
  constructor() { this.mbs = new Map(); }
  mb(k) { let b = this.mbs.get(k); if (!b) { b = new ARCH.MeshBuilder(); this.mbs.set(k, b); } return b; }
  flush(engine, name) {
    let tris = 0;
    const g = new THREE.Group(); g.name = name + '-extra';
    for (const [k, b] of this.mbs) {
      if (b.empty) continue;
      if (k === 'earth' && !engine.registry.terrain?.material) continue;
      const mat = k === 'earth' ? engine.registry.terrain.material : k === 'huang' ? huangshiMaterial() : k === 'qing' ? qingshiMaterial() : bambooMaterial();
      const m = new THREE.Mesh(b.geometry(), mat);
      m.name = `${name}:${k}`;
      g.add(m);
      tris += b.triangles;
    }
    engine.add(g, { castShadow: true, receiveShadow: true });
    return tris;
  }
}

// ------------------------------------------------------------------ 石块
/** 不规则块石：底面矩形 w×d（沿 yaw），顶面内收并随机抖动；底 y0、顶 y1（世界坐标，写入 mb） */
export function slab(mb, cx, cz, yaw, w, d, y0, y1, rng, o = {}) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const P = (lx, lz, y) => [cx + lx * c + lz * s, y, cz - lx * s + lz * c];
  const inset = o.inset ?? 0.07, j = o.jitter ?? 0.04;
  const hw = w / 2, hd = d / 2;
  const bot = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => P(x + rng.range(-j, j), z + rng.range(-j, j), y0));
  const top = [[-hw + inset, -hd + inset], [hw - inset, -hd + inset], [hw - inset, hd - inset], [-hw + inset, hd - inset]]
    .map(([x, z]) => P(x + rng.range(-j, j), z + rng.range(-j, j), y1 + rng.range(-j * 0.6, j * 0.6)));
  const aux = [0.15, 0.6, 0.3, 0];
  mb.quad(top[3], top[2], top[1], top[0], null, aux);
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) % 4;
    mb.quad(bot[k], bot[i], top[i], top[k], null, aux);
  }
}

// ------------------------------------------------------------------ 蹬道
/**
 * A* 找上山线：世界坐标 a → b，1 m 栅格，代价 = 距离 ×（1 + k·坡度²），坡度 > maxSlope 加重罚；避开水面与已登记的占地
 * （起止点附近 clearR 米内不查占地）。返回平滑后的折线 [[x,z]…]。
 */
export function findTrail(engine, a, b, o = {}) {
  const pad = o.pad ?? 16, cs = o.cell ?? 1;
  const x0 = Math.min(a[0], b[0]) - pad, z0 = Math.min(a[1], b[1]) - pad;
  const nx = Math.ceil((Math.max(a[0], b[0]) + pad - x0) / cs) + 1, nz = Math.ceil((Math.max(a[1], b[1]) + pad - z0) / cs) + 1;
  const N = nx * nz;
  const H = new Float32Array(N), block = new Uint8Array(N);
  const clearR = o.clearR ?? 3.5, ignore = o.ignoreTags || [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * cs, z = z0 + j * cs, k = j * nx + i;
    H[k] = ground(x, z);
    if (waterSDF(x, z) < 1.2) { block[k] = 1; continue; }
    const nearEnd = Math.hypot(x - a[0], z - a[1]) < clearR || Math.hypot(x - b[0], z - b[1]) < clearR;
    if (!nearEnd && !engine.footprints.isFree(x, z, 0.9, ignore)) block[k] = 1;
  }
  const idx = (p) => Math.round((p[1] - z0) / cs) * nx + Math.round((p[0] - x0) / cs);
  const s = idx(a), t = idx(b);
  block[s] = 0; block[t] = 0;
  const g = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  // 二叉堆
  const heap = [];
  const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const tx = t % nx, tz = Math.floor(t / nx);
  const hfun = (k) => Math.hypot((k % nx) - tx, Math.floor(k / nx) - tz) * cs;
  g[s] = 0; push(s, hfun(s));
  const K = o.slopeK ?? 8, maxS = o.maxSlope ?? 0.75;
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [1, 2], [-2, 1], [-1, 2], [2, -1], [1, -2], [-2, -1], [-1, -2]];
  while (heap.length) {
    const [, k] = pop();
    if (done[k]) continue;
    done[k] = 1;
    if (k === t) break;
    const i = k % nx, j = Math.floor(k / nx);
    for (const [di, dj] of NB) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
      const kk = jj * nx + ii;
      if (block[kk] || done[kk]) continue;
      const L = Math.hypot(di, dj) * cs;
      const sl = Math.abs(H[kk] - H[k]) / L;
      const c = L * (1 + K * sl * sl) + (sl > maxS ? 40 * L : 0);
      if (g[k] + c < g[kk]) { g[kk] = g[k] + c; from[kk] = k; push(kk, g[kk] + hfun(kk)); }
    }
  }
  if (from[t] < 0 && t !== s) return [a, b];
  const raw = [];
  for (let k = t; k >= 0; k = from[k]) { raw.push([x0 + (k % nx) * cs, z0 + Math.floor(k / nx) * cs]); if (k === s) break; }
  raw.reverse();
  raw[0] = a.slice(); raw[raw.length - 1] = b.slice();
  // 平滑（端点固定）
  let P = raw;
  for (let it = 0; it < 4; it++) P = P.map((p, i) => (i === 0 || i === P.length - 1 ? p : [(P[i - 1][0] + 2 * p[0] + P[i + 1][0]) / 4, (P[i - 1][1] + 2 * p[1] + P[i + 1][1]) / 4]));
  return P;
}

/** 折线按弧长重采样 → [{x,z,tx,tz}] */
export function resample(pts, step) {
  const out = [];
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-6) continue;
    const tx = (bx - ax) / L, tz = (bz - az) / L;
    while (acc <= L) { out.push({ x: ax + tx * acc, z: az + tz * acc, tx, tz }); acc += step; }
    acc -= L;
  }
  const l = pts[pts.length - 1];
  const last = out[out.length - 1];
  if (!last || Math.hypot(last.x - l[0], last.z - l[1]) > step * 0.4) out.push({ x: l[0], z: l[1], tx: last ? last.tx : 1, tz: last ? last.tz : 0 });
  return out;
}

/**
 * 蹬道：沿折线逐级铺黄石踏步。踏步进深随坡度变（陡处 0.45 m，缓处 1.0 m），每步顶面 = 本步范围内最高地面 + 5 cm
 * （缓处就是一条随山势的石板路）；两侧偶有护石。y0/y1 可钉住起止端高（接台地、接院面）。
 * 返回 { pts: [[x,y,z]…], steps }。
 */
export function stoneTrail(engine, X, pts, o = {}) {
  const rng = engine.rng(o.seed || 'longcui-trail');
  const mb = X.mb(o.stone || 'huang');
  const W = o.width ?? 1.2;
  const fine = resample(pts, 0.25);
  // 累计弧长
  const sArr = [0];
  for (let i = 1; i < fine.length; i++) sArr.push(sArr[i - 1] + Math.hypot(fine[i].x - fine[i - 1].x, fine[i].z - fine[i - 1].z));
  const total = sArr[sArr.length - 1];
  const at = (s) => {
    let i = 1; while (i < fine.length - 1 && sArr[i] < s) i++;
    const a = fine[i - 1], b = fine[i];
    const t = Math.min(1, Math.max(0, (s - sArr[i - 1]) / Math.max(1e-6, sArr[i] - sArr[i - 1])));
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: b.tx, tz: b.tz };
  };
  const gnd = (x, z) => ground(x, z);
  const out = [];
  let s = 0, n = 0;
  while (s < total - 0.2) {
    const p = at(s);
    const q = at(Math.min(total, s + 0.8));
    const slope = Math.abs(gnd(q.x, q.z) - gnd(p.x, p.z)) / 0.8;
    // 第 2 轮（sites）：踏步改小——步高 ≤ 0.18 m（进深 = 0.18 / 坡度，夹在 0.3–1.0 m），宽默认 1.2 m，
    // 读成一级级台阶而不是大块"积木"（第 1 轮踏步宽 1.5、块高最多 0.85 m）
    const rise = o.rise ?? 0.18;
    const d = Math.min(1.0, Math.max(0.3, rise / Math.max(0.01, slope)));
    const m = at(Math.min(total, s + d / 2));
    let top = -Infinity, low = Infinity;
    for (const f of [0, 0.5, 1]) for (const l of [-0.3, 0, 0.3]) {
      const pp = at(Math.min(total, s + d * f));
      const x = pp.x - pp.tz * l * W, z = pp.z + pp.tx * l * W;
      const h = gnd(x, z);
      if (l === 0) top = Math.max(top, h);
      low = Math.min(low, h);
    }
    top += 0.05;
    // 起止端接台地 / 院面：从钉住的高度按每米 dropK 下降（台地边上自然起一段砌石台阶）
    const dropK = o.dropK ?? 0.6;
    if (o.y0 !== undefined) top = Math.max(top, o.y0 - Math.min(rise, 0.18) * (n + 1));
    if (o.y1 !== undefined) top = Math.max(top, o.y1 - 0.03 - dropK * Math.max(0, total - s - d));
    const w = W * rng.range(0.9, 1.15);
    const yaw = Math.atan2(m.tx, m.tz);
    // 石板厚：前沿落到本步最低地面以下 0.15 m，但不超过 0.5 m（陡处前一级压住后一级的底，不露"墩子"）
    slab(mb, m.x, m.z, yaw, w, d + 0.1, Math.max(Math.min(low, top - 0.12) - 0.15, top - 0.5), top, rng, { inset: 0.045, jitter: 0.03 });
    out.push([m.x, top, m.z]);
    // 护石
    if (rng.chance(o.sideP ?? 0.22)) {
      const side = rng.sign();
      const off = w / 2 + rng.range(0.3, 0.55);
      const sx = m.x - m.tz * side * off, sz = m.z + m.tx * side * off;
      const hh = rng.range(0.3, 0.75), ww = rng.range(0.5, 1.0), dd = rng.range(0.45, 0.8);
      slab(mb, sx, sz, rng.range(0, Math.PI), ww, dd, gnd(sx, sz) - 0.4, gnd(sx, sz) + hh, rng, { inset: Math.min(ww, dd) * 0.22, jitter: 0.08 });
    }
    s += d; n++;
  }
  engine.footprints.addPath(pts, W / 2 + 0.4, o.tag ?? 'longcui-trail');
  return { pts: out, steps: n, length: total };
}

// ------------------------------------------------------------------ 竹栏
function tube(mb, a, b, r, segs) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const d = B.clone().sub(A); const L = d.length(); if (L < 1e-5) return;
  d.divideScalar(L);
  const up = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const u = new THREE.Vector3().crossVectors(d, up).normalize(), v = new THREE.Vector3().crossVectors(u, d).normalize();
  const base = mb.count;
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    const n = [u.x * c + v.x * s, u.y * c + v.y * s, u.z * c + v.z * s];
    mb.v(A.x + n[0] * r, A.y + n[1] * r, A.z + n[2] * r, n[0], n[1], n[2], i / segs, 0, [0.1, 0.5, 0.2, 0]);
    mb.v(B.x + n[0] * r, B.y + n[1] * r, B.z + n[2] * r, n[0], n[1], n[2], i / segs, L, [0.1, 0.5, 0.2, 0]);
  }
  for (let i = 0; i < segs; i++) { const k = base + i * 2; mb.q(k, k + 1, k + 3, k + 2); }
}

/**
 * 竹栏：世界折线 [[x,y,z]…]（y = 栏底），竹柱 + 三道横竹 + 下段竖竹。o.height（0.95）、o.ground（true：每柱落到地面）
 */
export function bambooRail(X, pts, o = {}) {
  const mb = X.mb('bamboo');
  const H = o.height ?? 0.95, ps = o.postSp ?? 1.6, det = o.detail ?? 1;
  const segs = det > 0.7 ? 6 : 4;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1];
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (L < 0.1) continue;
    const n = Math.max(1, Math.round(L / ps));
    const P = (t, dy) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + dy, a[2] + (b[2] - a[2]) * t];
    for (let i = (k === 0 ? 0 : 1); i <= n; i++) {
      const p = P(i / n, 0);
      tube(mb, [p[0], p[1] - 0.3, p[2]], [p[0], p[1] + H + 0.06, p[2]], 0.05, segs);
    }
    for (const [y, r] of [[H, 0.04], [H * 0.62, 0.032], [0.14, 0.032]]) tube(mb, P(0, y), P(1, y), r, segs);
    if (det > 0.35) {
      const m = Math.max(1, Math.round(L / 0.3));
      for (let i = 1; i < m; i++) { const p = P(i / m, 0); tube(mb, [p[0], p[1] + 0.14, p[2]], [p[0], p[1] + H * 0.62, p[2]], 0.018, 4); }
      // 上段：交叉斜竹（每档一个 X）
      for (let i = 0; i < n; i++) {
        const p0 = P(i / n, H * 0.62), p1 = P((i + 1) / n, H), p2 = P(i / n, H), p3 = P((i + 1) / n, H * 0.62);
        tube(mb, p0, p1, 0.016, 4); tube(mb, p2, p3, 0.016, 4);
      }
    }
  }
}

/**
 * 第 3 轮 sites：挑灯竹竿（月夜灯位）。世界点 base [x, 地面 y, z] 立一根竹竿（高 h），顶上向 dir（罗盘角）挑出一根短横竹，
 * 端头推一个 slots.lantern { kind:'horn' }（props 消费；pos.y = 吊钩 − 0.55，同 arch-cn 檐下灯位约定）。
 * 第七十五、七十六回中秋夜"秉着风烛"、凹晶馆"上下争辉"——池边几点暖灯，镜头 13 的月夜才有暖光。
 */
export function lanternPole(X, engine, base, dir, o = {}) {
  const mb = X.mb('bamboo');
  const h = o.height ?? 2.7, arm = o.arm ?? 0.7;
  const r = (dir * Math.PI) / 180, dx = Math.sin(r), dz = -Math.cos(r);
  const [x, y, z] = base;
  tube(mb, [x, y - 0.35, z], [x, y + h, z], 0.045, 6);
  const tip = [x + dx * arm, y + h - 0.12, z + dz * arm];
  tube(mb, [x - dx * 0.08, y + h - 0.12, z - dz * 0.08], tip, 0.028, 5);
  tube(mb, [x, y + h - 0.55, z], [x + dx * arm * 0.55, y + h - 0.14, z + dz * arm * 0.55], 0.02, 4);   // 斜撑
  (engine.slots.lantern ||= []).push({ pos: [tip[0], tip[1] - 0.04 - 0.55, tip[2]], facing: dir, kind: o.kind || 'horn', tag: o.tag || '挑灯', site: o.site });
  engine.footprints?.addCircle?.(x, z, 0.3, 'lantern-pole');
}
