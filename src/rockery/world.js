// 叠石的全园布置：沿岸线的青石驳岸与湖岸点石、土山上的黄石石面/山洞/蹬道、峰石林、景区推送的孤赏石挂点。
// 归属：rockery。只读 heightfield / layout / shots；避让 engine.footprints 中别人的占地，并登记自己的占地。
// 移植自 yuanmingyuan 的 src/rockery/world.js（峰石、驳岸等级与土山石面按大观园改写）。
import * as HF from '../world/heightfield.js';
import * as L from '../world/layout.js';
import { SHOTS } from '../world/shots.js';
import { revetment, shoreCluster, taihuGroup, yellowBand, steps, yellowPile } from './compose.js';
import { filmViews } from '../video/film.js';

const { heightAt, waterSDF } = HF;
// 第 2 轮：'rockface'（翠嶂与陡坎 SDF 石壁的占地）也是自己的——第 1 轮漏了它，凸碧南坎的坎脚落石全被自己的石壁挡掉（0/33）
const MY_TAGS = ['rock', 'revetment', 'rockery', 'rockface'];

/** 到能大致看见 p 的最近镜头的距离（athenaion boulders.js 同款） */
export function camDist(x, y, z, shots = SHOTS) {
  let best = Infinity;
  for (const s of shots) {
    const dx = x - s.pos[0], dy = y - s.pos[1], dz = z - s.pos[2];
    const fx = s.target[0] - s.pos[0], fy = s.target[1] - s.pos[1], fz = s.target[2] - s.pos[2];
    const d = Math.hypot(dx, dy, dz);
    const cos = (dx * fx + dy * fy + dz * fz) / (d * Math.hypot(fx, fy, fz) + 1e-6);
    if (cos < 0.6 && d > 30) continue;
    if (d < best) best = d;
  }
  return best;
}

/** 驳岸权重：优先用 terrain 的 revetAt()；没有时按建筑基地距离估计 */
function revetWeight(x, z) {
  if (typeof HF.revetAt === 'function') return HF.revetAt(x, z);
  if (typeof HF.padSD === 'function') return HF.padSD(x, z, 80) < 30 ? 1 : 0;
  return 0;
}

/** 别人（建筑、桥、码头）占用的地方 */
function occupied(engine, x, z, r) {
  const hits = engine.footprints.query(x, z, r);
  for (const h of hits) if (!MY_TAGS.includes(h.tag)) return true;
  return false;
}

function toWaterFn(x, z) {
  const e = 1.0;
  const gx = waterSDF(x + e, z) - waterSDF(x - e, z), gz = waterSDF(x, z + e) - waterSDF(x, z - e);
  const l = Math.hypot(gx, gz) || 1;
  return [-gx / l, -gz / l];
}

// ------------------------------------------------------------------ 岸线追踪（marching squares，2 m 栅格）
export function traceShores(region = [-260, -240, 260, 240], cell = 1) {
  const [x0, z0, x1, z1] = region;
  const nx = Math.round((x1 - x0) / cell) + 1, nz = Math.round((z1 - z0) / cell) + 1;
  const V = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) V[j * nx + i] = waterSDF(x0 + i * cell, z0 + j * cell);
  const pt = new Map();   // 边 id → [x,z]
  const adj = new Map();  // 边 id → [另一端边 id…]
  const edgeP = (id) => {
    let p = pt.get(id);
    if (p) return p;
    const k = id >> 1, i = k % nx, j = (k - i) / nx;
    const a = V[k], b = (id & 1) ? V[k + nx] : V[k + 1];
    const t = a / (a - b);
    p = (id & 1) ? [x0 + i * cell, z0 + (j + t) * cell] : [x0 + (i + t) * cell, z0 + j * cell];
    pt.set(id, p);
    return p;
  };
  const link = (a, b) => {
    edgeP(a); edgeP(b);
    (adj.get(a) || adj.set(a, []).get(a)).push(b);
    (adj.get(b) || adj.set(b, []).get(b)).push(a);
  };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const k = j * nx + i;
    const va = V[k], vb = V[k + 1], vc = V[k + nx + 1], vd = V[k + nx];
    const m = (va < 0 ? 1 : 0) | (vb < 0 ? 2 : 0) | (vc < 0 ? 4 : 0) | (vd < 0 ? 8 : 0);
    if (m === 0 || m === 15) continue;
    const eB = k * 2, eR = (k + 1) * 2 + 1, eT = (k + nx) * 2, eL = k * 2 + 1;
    const cr = [];
    if ((va < 0) !== (vb < 0)) cr.push(eB);
    if ((vb < 0) !== (vc < 0)) cr.push(eR);
    if ((vd < 0) !== (vc < 0)) cr.push(eT);
    if ((va < 0) !== (vd < 0)) cr.push(eL);
    if (cr.length === 2) link(cr[0], cr[1]);
    else if (cr.length === 4) {
      const ctr = (va + vb + vc + vd) / 4;
      if ((ctr < 0) === (va < 0)) { link(eB, eR); link(eT, eL); } else { link(eB, eL); link(eR, eT); }
    }
  }
  // 串成折线
  const used = new Set();
  const chains = [];
  const ids = [...adj.keys()].sort((a, b) => a - b);
  const walk = (start) => {
    const out = [start];
    used.add(start);
    let cur = start;
    for (;;) {
      const nb = adj.get(cur).find((e) => !used.has(e));
      if (nb === undefined) break;
      used.add(nb); out.push(nb); cur = nb;
    }
    return out;
  };
  // 先从端点（度 1）开始，再处理闭合环
  for (const id of ids) if (!used.has(id) && adj.get(id).length === 1) chains.push(walk(id));
  for (const id of ids) if (!used.has(id)) { const c = walk(id); c.push(c[0]); chains.push(c); }
  return chains.filter((c) => c.length > 4).map((c) => {
    const p = c.map((id) => pt.get(id));
    // 轻度平滑（栅格锯齿）
    const s = p.map((q, i) => (i === 0 || i === p.length - 1) ? q : [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4]);
    return s;
  });
}

// ------------------------------------------------------------------ 土山
function hillH(x, z) { return typeof HF.hillsAt === 'function' ? HF.hillsAt(x, z) : heightAt(x, z) - L.GROUND; }

/** 沿射线找土山高度降到 frac*hh 的半径 */
function contourR(cx, cz, th, level, rMax) {
  let lo = 0, hi = rMax;
  const dx = Math.sin(th), dz = -Math.cos(th);
  if (hillH(cx + dx * hi, cz + dz * hi) > level) return null;
  if (hillH(cx, cz) < level) return null;
  for (let it = 0; it < 22; it++) { const m = (lo + hi) / 2; if (hillH(cx + dx * m, cz + dz * m) > level) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

function downhill(x, z) {
  const e = 1.5;
  const gx = hillH(x + e, z) - hillH(x - e, z), gz = hillH(x, z + e) - hillH(x, z - e);
  const l = Math.hypot(gx, gz) || 1;
  return [-gx / l, -gz / l];
}

/** 以罗盘角 th0 为中心、弧长约 arcLen 的等高线点列（中途碰到水/台地/建筑就截断，返回若干段） */
function contourLine(engine, cx, cz, th0, level, rMax, arcLen) {
  const segs = [];
  for (const dir of [-1, 1]) {
    let th = th0, acc = 0;
    const pts = [];
    while (acc < arcLen / 2) {
      const r = contourR(cx, cz, th, level, rMax);
      if (r === null) break;
      const x = cx + Math.sin(th) * r, z = cz - Math.cos(th) * r;
      if (waterSDF(x, z) < 4 || (HF.padSD && HF.padSD(x, z, 20) < 2) || occupied(engine, x, z, 2.0)) break;
      const [nx, nz] = downhill(x, z);
      pts.push({ x, z, nx, nz });
      const dth = 1.15 / Math.max(r, 4);
      th += dir * dth; acc += 1.15;
    }
    segs.push(dir < 0 ? pts.reverse() : pts);
  }
  // 两半拼起来（中心点重复，去掉一个）
  const line = [...segs[0], ...segs[1].slice(1)];
  return line;
}

// ------------------------------------------------------------------ 驳岸变体（按景区等级，r2）
const CORE_PADS = new Set(['省亲别墅', '正门']);
/** 'ashlar' 条石规整驳岸：省亲别墅前、沁芳亭桥两岸；'rubble' 虎皮石墙：其余院落台地临水；'natural' 自然叠石 */
function revetStyle(x, z) {
  const qp = L.SITES.qinfangting.center;
  if (Math.hypot(x - qp[0], z - qp[1]) < 14) return 'ashlar';         // 沁芳亭桥两岸（桥头一带）
  let best = 1e9, name = null;
  for (const p of HF.PADS || []) {
    const b = p.bb;
    if (x < b[0] - 40 || x > b[2] + 40 || z < b[1] - 40 || z > b[3] + 40) continue;
    const d = p.rect ? HF.sdRoundRect(x, z, p.rect[0], p.rect[1], p.rect[2], p.rect[3], 4) : Math.hypot(x - p.circle[0], z - p.circle[1]) - p.circle[2];
    if (d < best) { best = d; name = p.name; }
  }
  if (best < 10 && CORE_PADS.has(name)) return 'ashlar';
  // 第 1 轮（terrain-water）：近建筑处一律条石驳岸（ART_BIBLE"驳岸近建筑处条石"），稍远处偶有虎皮石墙
  if (best < 12) return 'ashlar';
  if (best < 16 && (Math.floor(x / 23) + Math.floor(z / 27)) % 3 === 0) return 'rubble';
  return 'natural';
}

// ------------------------------------------------------------------ 沁芳闸下跌水的石槛（第 2 轮）
// 第十六回会芳园活水"从那墙下引入"、第十七回宝玉题"沁芳闸"：闸内一段高水，在一道青石槛上齐齐泻下，
// 槛下几块卧石承水、两侧护石。水帘与闸内高水由 water 模块按同一 RIFFLES 项（fall > 0）生成。
function weirSill(engine, batch, rng, R, reg) {
  const nx = -R.tz, nz = R.tx;                 // 横跨溪面
  const half = R.width / 2 + 1.1;
  const yaw = Math.atan2(-nz, nx);             // 局部 +x 对齐横向
  const placed = [];
  let c = -half;
  while (c < half) {
    const Ls = rng.range(0.85, 1.35);
    const cc = Math.min(half, c + Ls / 2);
    const x = R.x + nx * cc, z = R.z + nz * cc;
    const g = heightAt(x, z);
    const top = R.fall + rng.range(0.03, 0.09);
    if (g < top + 0.25) {
      const v = batch.pick('qing', Ls, 0.6, 0.8, rng);
      const b = batch.box('qing', v);
      const yb = Math.min(g, -0.1) - 0.15;
      batch.add('qing', v, [x, yb, z], yaw + rng.range(-0.04, 0.04), [Ls / (b.max.x - b.min.x), (top - yb) / Math.max(0.05, b.max.y), 0.85 / (b.max.z - b.min.z)], [rng.range(-0.02, 0.02), rng.range(-0.02, 0.02)]);
      placed.push({ x, z, r: Ls * 0.5 });
    }
    c += Ls * rng.range(0.93, 0.99);
  }
  // 槛下承水卧石（顶面略出水）与两侧护石
  for (let i = 0; i < 7; i++) {
    const cc = rng.range(-R.width / 2 + 0.4, R.width / 2 - 0.4), a = rng.range(0.9, 2.4);
    const x = R.x + nx * cc + R.tx * a, z = R.z + nz * cc + R.tz * a;
    const v = rng.int(0, 99), set = rng.chance(0.5) ? 'taihuLump' : 'qing', b = batch.box(set, v);
    const sz = rng.range(0.45, 0.85), k = sz / Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
    const g = heightAt(x, z), top = rng.range(0.05, 0.22);
    batch.add(set, v, [x, g - 0.1, z], rng.range(0, Math.PI * 2), [k, Math.max(k * 0.6, (top - g + 0.1) / Math.max(0.1, b.max.y)), k], [rng.range(-0.1, 0.1), rng.range(-0.1, 0.1)]);
    placed.push({ x, z, r: sz * 0.5 });
  }
  for (const sgn of [-1, 1]) for (const a of [-0.6, 0.8]) {
    const cc = sgn * (R.width / 2 + 0.7), x = R.x + nx * cc + R.tx * a, z = R.z + nz * cc + R.tz * a;
    const v = batch.pick('huang', 1.6, 1.1, 1.0, rng), b = batch.box('huang', v);
    const g = Math.min(heightAt(x, z), 0.2);
    batch.add('huang', v, [x, g - 0.35, z], yaw + rng.range(-0.3, 0.3), [1.5 / (b.max.x - b.min.x), 1.5 / Math.max(0.05, b.max.y), 1.0 / (b.max.z - b.min.z)], [rng.range(-0.06, 0.06), rng.range(-0.06, 0.06)]);
    placed.push({ x, z, r: 0.8 });
  }
  reg(placed, 'rock');
}

// ------------------------------------------------------------------ 主山（凸碧山庄）石景与灌丛位（第 2 轮）
// 第七十六回"凸碧山庄……山之高脊"：主山是土山，南坡有凸碧南坎石壁；其余坡面原是光秃草坡。
// 这里沿等高线嵌入几段横纹黄石露头（顺坡埋进约一半），石脚、石端推 herb（蕨、香草）与灌丛挂点（specimen_tree 'shrub'），
// 坡上再按团块噪声撒一批灌丛位，让 vegetation / flora 在坡上长出层次。上山的蹬道是 longcui 的 4 条（这里只避让）。
const MAIN_HILL = 3;   // layout.HILLS 中主山的序号
function mainHillStones(engine, batch, info, reg, lod, ground) {
  const h = L.HILLS[MAIN_HILL];
  if (!h) return;
  const [cx, cz, r, hh, st = 1] = h;
  const rng = engine.rng('rockery-mainhill');
  const rMax = r * Math.max(1, st) * 1.7;
  const scarpPts = (HF.scarpLines ? HF.scarpLines() : []).flatMap((sc) => sc.pts);
  const nearScarpLine = (x, z, d) => scarpPts.some((p) => Math.hypot(x - p.x, z - p.z) < d);
  const onPlateau = (x, z) => (HF.plateauSD ? HF.plateauSD(x, z) < 3 : false);
  const sl = engine.slots;
  const shrub = (x, z, size) => {
    if (waterSDF(x, z) < 2 || onPlateau(x, z) || occupied(engine, x, z, 1.2) || !engine.footprints.isFree(x, z, 0.9)) return false;
    (sl.specimen_tree ||= []).push({ pos: [x, heightAt(x, z), z], facing: 0, size, tag: 'shrub', species: 'shrub' });
    info.shrubs = (info.shrubs || 0) + 1;
    return true;
  };
  // 石露头：[方位（罗盘度）, 高度比例, 弧长]
  const SPOTS = [[202, 0.34, 14], [158, 0.44, 11], [236, 0.3, 16], [128, 0.3, 13], [252, 0.58, 9], [112, 0.55, 10], [300, 0.4, 12], [62, 0.42, 12],
    [184, 0.62, 10], [196, 0.7, 9], [170, 0.66, 8], [214, 0.5, 10], [146, 0.6, 9]];
  for (const [az, lv, len] of SPOTS) {
    const line = contourLine(engine, cx, cz, (az * Math.PI) / 180 + rng.range(-0.08, 0.08), hh * lv, rMax, len).filter((p) => !nearScarpLine(p.x, p.z, 4.5) && !onPlateau(p.x, p.z));
    if (line.length < 5) continue;
    const mid = line[line.length >> 1];
    const lodB = lod(mid.x, mid.z);
    reg(yellowBand(batch, rng, line, { ground, lod: () => lodB, tiers: rng.int(1, 2), cave: null, height: [0.55, 1.05], wide: 1.45, sink: 0.45, trim: 1.4 }), 'rockface');
    info.bands++; info.mainHillBands = (info.mainHillBands || 0) + 1;
    // 石脚蕨草、石端灌丛（石露头两头与上沿各一两丛）
    for (const p of [line[0], line[line.length - 1]]) shrub(p.x + p.nx * rng.range(-0.5, 0.8) - p.nz * rng.range(-1, 1), p.z + p.nz * rng.range(-0.5, 0.8) + p.nx * rng.range(-1, 1), rng.range(1.3, 2.0));
    const up = line[rng.int(0, line.length - 1)];
    shrub(up.x - up.nx * rng.range(2.2, 3.5), up.z - up.nz * rng.range(2.2, 3.5), rng.range(1.1, 1.7));
    for (let k = 0; k < line.length; k += 4) {
      const p = line[k];
      const x = p.x + p.nx * rng.range(1.3, 2.2), z = p.z + p.nz * rng.range(1.3, 2.2);
      (sl.herb ||= []).push({ pos: [x, heightAt(x, z), z], size: rng.range(1.2, 1.8), tag: 'herb', kind: rng.chance(0.6) ? 'fern' : 'fragrant' });
    }
  }
  // 坡上零散的黄石小堆（2–3 处）
  for (let k = 0, n = 0; k < 20 && n < 3; k++) {
    const th = rng.range(0, Math.PI * 2), rr = rng.range(0.35, 0.7) * r * (Math.abs(Math.sin(th)) * (st - 1) + 1);
    const x = cx + Math.sin(th) * rr, z = cz - Math.cos(th) * rr;
    if (waterSDF(x, z) < 4 || onPlateau(x, z) || nearScarpLine(x, z, 6) || occupied(engine, x, z, 2.2)) continue;
    reg(yellowPile(batch, rng, x, z, { ground, height: rng.range(1.2, 1.9), lod: lod(x, z) }), 'rockery');
    n++;
  }
  // 第 3 轮：南坡（镜头 10 正对的坡面）补叠石——坎下坡脚、坎上山腰几组太湖石与黄石堆，石间推灌丛与蕨草挂点
  const SOUTH = [[5.8, -127.2, 2.2, 't'], [9.5, -125.2, 1.6, 'y'], [23.5, -125.8, 2.4, 't'], [29.8, -131.5, 1.5, 'y'],
    [6.5, -137.5, 2.6, 't'], [9.6, -136.1, 1.8, 'y'], [23.2, -135.8, 2.8, 't'], [25.5, -141.5, 1.6, 'y'], [-0.5, -137.8, 2.0, 't']];
  for (const [x, z, H, kind] of SOUTH) {
    if (waterSDF(x, z) < 2.5 || onPlateau(x, z) || occupied(engine, x, z, 1.4) || nearScarpLine(x, z, 2.5)) {
      const tags = engine.footprints.query(x, z, 1.4).filter((h) => !MY_TAGS.includes(h.tag)).map((h) => h.tag);
      (info.skipped ||= []).push(`south ${x},${z}: ${[...new Set(tags)].join('/') || (onPlateau(x, z) ? 'plateau' : nearScarpLine(x, z, 2.5) ? 'scarp' : 'water')}`);
      continue;
    }
    if (kind === 'y') reg(yellowPile(batch, rng, x, z, { ground, height: H, lod: lod(x, z) }), 'rockery');
    else reg(taihuGroup(batch, rng, x, z, { ground, height: H, lod: 0, companions: rng.int(2, 4), compScale: [0.22, 0.5], subPeaks: rng.int(0, 1) }), 'rockery');
    info.southStones = (info.southStones || 0) + 1;
    for (let k = 0; k < 2; k++) shrub(x + rng.range(-3, 3), z + rng.range(1.5, 3.2) * (rng.chance(0.5) ? 1 : -1), rng.range(1.1, 1.8));
    const hx = x + rng.range(-1.5, 1.5), hz = z + rng.range(1.2, 2.0);
    (sl.herb ||= []).push({ pos: [hx, heightAt(hx, hz), hz], size: rng.range(1.2, 1.7), tag: 'herb', kind: rng.chance(0.6) ? 'fern' : 'fragrant' });
  }
  // 坡面灌丛位：团块噪声决定疏密（一丛丛，不均匀撒）；坡脚与山腰多、山脊少
  const nGrid = 3.2;
  for (let gz = cz - rMax; gz <= cz + rMax; gz += nGrid) for (let gx = cx - rMax; gx <= cx + rMax; gx += nGrid) {
    const x = gx + rng.range(-1.2, 1.2), z = gz + rng.range(-1.2, 1.2);
    const hv = hillH(x, z) / hh;
    if (hv < 0.1 || hv > 0.8) { rng.random(); continue; }
    const clump = 0.5 + 0.5 * Math.sin(x * 0.21 + 1.3) * Math.cos(z * 0.17 - 0.4) + 0.25 * Math.sin((x + z) * 0.43);
    if (rng.random() > 0.38 * Math.max(0, clump - 0.35)) continue;
    if (nearScarpLine(x, z, 4)) continue;
    shrub(x, z, rng.range(1.0, 1.9));
  }
}

// ------------------------------------------------------------------ 穿坎石径（第 3 轮）
// 第七十六回"凸碧山庄……山之高脊"、"山之低洼近水处，就叫作凹晶"："一上一下"之间，自凹晶池北岸穿过凸碧南坎中的一道石峡，
// 黄石蹬道直上山顶平台南沿（layout.SCARPS[].path；地形与 SDF 石壁都在此让开）。两侧压几块太湖石、石脚推蕨草与灌丛挂点。
function scarpPath(engine, batch, rng, sc, info, reg, ground, lodB) {
  const pts = [];
  const P = sc.path;
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 1.0));
    for (let k = 0; k < n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  pts.push(P[P.length - 1]);
  const ok = pts.filter(([x, z]) => waterSDF(x, z) > 0.8 && !(HF.plateauSD && HF.plateauSD(x, z) < -0.5));
  if (ok.length < 4) return;
  reg(steps(batch, rng, ok, { ground, lod: () => lodB, tread: 0.62 }), 'rockery');
  engine.footprints.addPath(ok, 1.2, 'rockery');
  info.scarpPathSteps = ok.length;
  // 石径两侧的太湖石与灌丛、蕨草
  const sl = engine.slots;
  for (let i = 2; i < ok.length - 1; i += 3) {
    const [x0, z0] = ok[i - 1], [x1, z1] = ok[i + 1];
    let tx = x1 - x0, tz = z1 - z0; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const side = i % 2 ? 1 : -1, off = rng.range(1.8, 2.6);
    const x = ok[i][0] - tz * side * off, z = ok[i][1] + tx * side * off;
    if (waterSDF(x, z) < 1.5 || occupied(engine, x, z, 1.0)) continue;
    if (rng.chance(0.6)) reg(taihuGroup(batch, rng, x, z, { ground, height: rng.range(1.4, 2.4), lod: 0, companions: rng.int(1, 3), compScale: [0.22, 0.45] }));
    else reg(shoreCluster(batch, rng, x, z, { ground, toWater: () => [side * -tz, side * tx], lod: () => lodB, kind: 'taihu', scale: rng.range(0.9, 1.3) }));
    const hx = x - tz * side * 1.4, hz = z + tx * side * 1.4;
    (sl.herb ||= []).push({ pos: [hx, heightAt(hx, hz), hz], size: rng.range(1.2, 1.7), tag: 'herb', kind: rng.chance(0.6) ? 'fern' : 'fragrant' });
    if (rng.chance(0.5) && engine.footprints.isFree(hx + tx, hz + tz, 0.8)) (sl.specimen_tree ||= []).push({ pos: [hx + tx, heightAt(hx + tx, hz + tz), hz + tz], facing: 0, size: rng.range(1.2, 1.8), tag: 'shrub', species: 'shrub' });
  }
}

// ------------------------------------------------------------------ 主流程
export function buildWorldRockery(engine, batch) {
  const fpr = engine.footprints;
  const reg = (list, tag = 'rock') => { for (const f of list) fpr.addCircle(f.x, f.z, f.r, tag); };
  const lodHi = 120;
  // 第 5 轮 lod：成片模式（?video=1）下漫游路线 120 m 内经过的石头也用精模组（只把 1 → 0：精 / 粗组的随机数消耗相同，
  // 布置与占地不变；2 档（> 320 m）另有省下皮的分支，会改变随机数序列，不动）。静帧 filmViews() 为空，不变。
  const FV = filmViews(0.5, 'rock');
  const lod = (x, z) => { const d = camDist(x, 1, z); const l = d < lodHi ? 0 : d < 320 ? 1 : 2; return l === 1 && FV.length && camDist(x, 1, z, FV) < lodHi ? 0 : l; };
  const ground = (x, z) => heightAt(x, z);
  const info = { revetLength: 0, clusters: 0, bands: 0, peaks: 0, slots: 0 };
  const dens = engine.quality.density ?? 1;

  // ---------------- 1. 景区推送的孤赏石挂点（先放，优先级最高）
  const slotList = [];
  for (const [k, arr] of Object.entries(engine.slots)) {
    if (!Array.isArray(arr)) continue;
    for (const s of arr) if (k === 'rock' || s.tag === 'rock') slotList.push(s);
  }
  slotList.forEach((s, i) => {
    const rng = engine.rng('rockery-slot-' + i);
    const [x, , z] = s.pos;
    const H = s.size ?? rng.range(2.2, 3.2);
    const gnd = (xx, zz) => (s.pos[1] != null && Math.hypot(xx - x, zz - z) < H ? s.pos[1] : ground(xx, zz));
    const yaw = s.facing != null ? L.headingToRotY(s.facing) : undefined;
    if (s.kind === 'yellow' || s.tag === 'yellowstone' || s.stone === 'huang') {
      reg(yellowPile(batch, rng, x, z, { ground: gnd, height: H, lod: 0 }));
    } else if (s.kind === 'lump') {
      reg(shoreCluster(batch, rng, x, z, { ground: gnd, toWater: () => [1, 0], lod: () => 0, kind: 'taihu', scale: H / 1.4 }));
    } else if (H >= 5) {
      // 第 2 轮：5 m 以上的主峰用"玲珑"大峰变体（多孔透漏），四面群绕更多更大的配石与小峰（蘅芜苑"插天的大玲珑山石"）
      reg(taihuGroup(batch, rng, x, z, { ground: gnd, height: H, lod: 0, yaw, set: 'taihuGrand', variant: rng.int(0, 99),
        companions: Math.max(s.companions ?? 0, rng.int(5, 8)), compScale: [0.14, 0.3], subPeaks: H >= 7 ? rng.int(2, 3) : 1 }));
    } else if (s.kind === 'group') {
      // 第 2 轮：'group' 群石——配石更多、更大，另配一两座小峰
      reg(taihuGroup(batch, rng, x, z, { ground: gnd, height: H, lod: 0, yaw, companions: Math.max(s.companions ?? 0, rng.int(4, 7)), compScale: [0.26, 0.55], subPeaks: rng.int(1, 2) }));
    } else {
      reg(taihuGroup(batch, rng, x, z, { ground: gnd, height: H, lod: 0, yaw, companions: s.companions ?? rng.int(0, 2) }));
    }
    info.slots++;
  });

  // ---------------- 2. 峰石林：翠嶂两翼（翠嶂本体是 rockery/cuizhang.js 的整座 SDF 叠石山）
  // 第十七回"白石崚嶒，或如鬼怪，或如猛兽，纵横拱立"。c 中心、n 峰数、h 高度范围、spread 半宽；clear：峰前空地登记 'rockery'
  const CZC = L.SITES.cuizhang.center;
  const PEAK_SITES = [
    { c: [CZC[0] - 36, CZC[1] + 2], n: 3, h: [2.8, 4.6], spread: [6, 3], ring: false },   // 第 2 轮：翠嶂加宽，两翼峰石外移 5 m
    { c: [CZC[0] + 36, CZC[1] + 1], n: 3, h: [2.8, 4.8], spread: [6, 3], ring: false },
  ];
  PEAK_SITES.forEach((site, si) => {
    const rng = engine.rng('rockery-peaks-' + si);
    let placed = 0;
    for (let t = 0; t < site.n * 6 && placed < site.n; t++) {
      const x = site.c[0] + rng.range(-1, 1) * site.spread[0], z = site.c[1] + rng.range(-1, 1) * site.spread[1];
      const H = rng.range(site.h[0], site.h[1]);
      if (waterSDF(x, z) < 3 || occupied(engine, x, z, H * 0.35) || !fpr.isFree(x, z, H * 0.3)) continue;
      // r5：峰脚多压几块配石（基部不再是光秃的"雕塑底座"），并登记峰位给植被在峰间补松、峰脚种灌丛
      // ring: false → 不用扁平"板"形变体（library 里 i % 4 === 3，大透孔读成环洞石）
      let variant;
      if (site.ring === false) { const nV = batch.lib.taihuPeak.length; variant = rng.int(0, 99); if ((variant % nV) % 4 === 3) variant += 1; }
      const fpk = taihuGroup(batch, rng, x, z, { ground, height: H, lod: 0, variant, companions: si === 0 ? rng.int(2, 4) : rng.int(1, 3) });
      reg(fpk);
      (info.peakList ||= []).push({ x, z, H, r: fpk[0].r, site: si });
      placed++;
    }
    info.peaks += placed;
    // 峰石林前留出空地（植被避让），让石峰从树丛前露出来（ref1：殿后石峰在林前）
    if (placed) fpr.addRect(site.c[0], site.c[1], site.spread[0] + 3, site.spread[1] + 3, 0, 'rockery');
    if (placed && site.clear) fpr.addRect(site.clear[0], site.clear[1], site.clear[2], site.clear[3], 0, 'rockery');
  });

  // ---------------- 2b. 沁芳亭桥东侧两岸叠石（第 2 轮，镜头 2；ref2 桥右侧中景是大片叠石与桃花）
  // 第十七回"清溪泻雪，石磴穿云"：桥东北岸一组太湖石峰（镜头 2 画面中右的中景），东南岸近处几组矮峰与卧石、临水点石，
  // 后面一小堆黄石；都在桥亭右侧与前景两角，不挡桥与亭（镜头 2 的 hero 点在 x = 0 一线）
  {
    const rng = engine.rng('rockery-qinfang-se');
    const GROUPS = [
      // 东北岸（溪北，湖滨土路以北）：主峰组
      { at: [16.5, 88.4], H: 3.9, comp: 5, sub: 2 }, { at: [22, 87.4], H: 3.0, comp: 3, sub: 1 },
      { at: [27.5, 86.4], H: 2.4, comp: 3, sub: 0 }, { at: [12.5, 89.8], H: 2.0, comp: 2, sub: 0 },
      // 东南岸（溪南，水边与土路之间）：近景的矮峰
      { at: [20, 110.6], H: 1.9, comp: 2, sub: 0 }, { at: [24.6, 108.3], H: 1.6, comp: 2, sub: 0 },
    ];
    for (const G of GROUPS) {
      const [x, z] = G.at;
      if (waterSDF(x, z) < 1.0 || occupied(engine, x, z, Math.min(0.9, G.H * 0.3))) { (info.skipped ||= []).push(`qf ${x},${z}: ` + engine.footprints.query(x, z, G.H * 0.3).map((h) => h.tag).join('/')); continue; }
      reg(taihuGroup(batch, rng, x, z, { ground, height: G.H, lod: 0, companions: G.comp, compScale: [0.2, 0.42], subPeaks: G.sub }));
      info.peaks++; info.qinfang = (info.qinfang || 0) + 1;
    }
    for (const [x, z, sc] of [[22.6, 108.2, 1.0], [25.4, 107.3, 1.2], [30.5, 107.6, 0.9], [17.4, 109.6, 0.8], [15.5, 97.2, 1.1], [21, 97, 0.9], [27, 96, 1.2],
      [12.6, 112.4, 0.8], [33.6, 106.6, 1.1], [28.6, 108.6, 0.9]]) {
      if (occupied(engine, x, z, 0.8)) continue;
      reg(shoreCluster(batch, rng, x, z, { ground, toWater: toWaterFn, lod: () => 0, kind: 'taihu', scale: sc }));
    }
    if (!occupied(engine, 31, 117.5, 1.5)) reg(yellowPile(batch, rng, 31, 117.5, { ground, height: 1.6, lod: 0 }));
    // 第 3 轮（director 请求）：东南岸土路南移 3.5 m 后，溪与路之间叠一片卧石（圆浑的太湖石块成堆，不立尖峰，桥前一段压低）
    for (const [x, z, sc] of [[15.8, 113.2, 1.3], [20.8, 112.6, 1.5], [24.2, 111.2, 2.0], [27.6, 109.4, 2.3], [31.4, 109.6, 1.9], [34.4, 108.6, 1.6]]) {
      if (waterSDF(x, z) < 1.0 || occupied(engine, x, z, 1.0)) { (info.skipped ||= []).push(`qf-se ${x},${z}`); continue; }
      reg(shoreCluster(batch, rng, x, z, { ground, toWater: toWaterFn, lod: () => 0, kind: 'taihu', scale: sc }));
      info.qinfang = (info.qinfang || 0) + 1;
    }
    fpr.addRect(20, 87.5, 9, 2.5, 0, 'rockery');
    // 石间蕨草、石脚香草（flora 消费）；北岸峰后两丛灌木、一株桃（ref2 叠石间的桃花）
    for (const [x, z, sp, sz] of [[19.5, 84.6, 'shrub', 1.6], [25.5, 83.8, 'shrub', 1.3], [13.5, 85.6, 'peach', 6.5],
      [29.8, 113.8, 'peach', 5.5], [20.2, 114.2, 'shrub', 1.4], [33.2, 112.6, 'shrub', 1.5]]) {
      if (waterSDF(x, z) > 2 && fpr.isFree(x, z, 1)) (engine.slots.specimen_tree ||= []).push({ pos: [x, heightAt(x, z), z], facing: 0, size: sz, tag: sp, species: sp });
    }
    for (const [x, z] of [[22.4, 109.6], [26, 107.8], [19, 90.2], [24.5, 89.5], [14.5, 91.6], [17.5, 112.4], [29.6, 109.8], [25.8, 112.6], [32.8, 108.6]]) (engine.slots.herb ||= []).push({ pos: [x, heightAt(x, z), z], size: 1.3, tag: 'herb', kind: rng.chance(0.5) ? 'fern' : 'fragrant' });
  }

  // ---------------- 3. 岸线：青石驳岸 + 湖岸点石
  // 优先使用 terrain 登记的岸线（每点带驳岸权重，与地形着色一致）；没有时自己追踪 waterSDF = 0
  const T = engine.registry.terrain;
  let shoreLines;
  if (T && Array.isArray(T.shores) && T.shores.length) {
    shoreLines = T.shores.map((sh) => ({ pts: sh.pts, rev: sh.revet }));
  } else {
    shoreLines = traceShores().map((pts) => ({ pts, rev: null }));
  }
  // 细渠（潇湘馆引泉，名义水深 0.3 m）不摆驳岸石与点石：石块会把一两米宽的渠塞满
  const skipShore = (x, z) => occupied(engine, x, z, 0.8) || (HF.nominalDepth && HF.nominalDepth(x, z) < 0.34);
  let ci = 0;
  for (const sl of shoreLines) {
    const rng = engine.rng('rockery-shore-' + ci++);
    // 1 m 重采样（驳岸权重按线段插值）后逐点分类
    const pts = [], revs = [];
    const chain = sl.pts;
    for (let i = 0; i < chain.length - 1; i++) {
      const [ax, az] = chain[i], [bx, bz] = chain[i + 1];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az)));
      for (let k = 0; k < n; k++) {
        const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
        pts.push([x, z]);
        revs.push(sl.rev ? sl.rev[i] + (sl.rev[i + 1] - sl.rev[i]) * k / n : revetWeight(x, z));
      }
    }
    pts.push(chain[chain.length - 1]);
    revs.push(sl.rev ? sl.rev[chain.length - 1] : revetWeight(...chain[chain.length - 1]));
    let run = [], runStyle = 'natural';
    const flush = () => {
      if (run.length >= 4) {
        reg(revetment(batch, rng, run, { ground, toWater: toWaterFn, lod, style: runStyle }), 'revetment');
        info.revetLength += run.length;
        (info.revetStyles ||= {})[runStyle] = (info.revetStyles[runStyle] || 0) + run.length;
      }
      run = [];
    };
    let lastCluster = -1e9;
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i];
      if (skipShore(x, z)) { flush(); continue; }
      const r = revs[i];
      if (r > 0.5) {
        const st = revetStyle(x, z);
        if (st !== runStyle && run.length) { const last = run[run.length - 1]; flush(); run.push(last); }
        runStyle = st;
        run.push(pts[i]); continue;
      }
      flush();
      // 自然缓坡岸：疏密有致的点石（建筑附近、镜头近处更密）
      const near = (HF.padSD ? HF.padSD(x, z, 120) : 120) < 30;
      const cd = camDist(x, 1, z);
      const p = (near ? 0.06 : 0.025) * (cd < 200 ? 1.6 : 1) * dens * (0.5 + r);
      if (i - lastCluster > 6 && rng.chance(p)) {
        reg(shoreCluster(batch, rng, x, z, { ground, toWater: toWaterFn, lod, kind: rng.chance(0.65) ? 'taihu' : 'mix' }));
        lastCluster = i; info.clusters++;
      }
    }
    flush();
  }

  // ---------------- 3b. 石矶：溪中横卧的一道石（第十七回"一带清流……曲折泻于石隙之下"）
  (HF.RIFFLES || []).forEach((R, ri) => {
    const rng = engine.rng('rockery-riffle-' + ri);
    if (R.fall > 0) { weirSill(engine, batch, rng, R, reg); info.riffles = (info.riffles || 0) + 1; return; }
    const nx = -R.tz, nz = R.tx;   // 横向
    const half = R.width / 2 + 0.6;
    const placed = [];
    for (const row of [0, 1]) {
      let c = -half + rng.range(0, 0.4);
      while (c < half) {
        const big = row === 0;
        const sz = big ? rng.range(0.7, 1.35) : rng.range(0.45, 0.85);
        const a = (row === 0 ? 0 : rng.range(0.9, 1.8)) + rng.range(-0.25, 0.25);
        const x = R.x + nx * c + R.tx * a, z = R.z + nz * c + R.tz * a;
        if (!occupied(engine, x, z, 0.6)) {
          const set = rng.chance(0.6) ? 'taihuLump' : 'qing';
          const v = rng.int(0, 99);
          const b = batch.box(set, v);
          const k = sz / Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
          const g = heightAt(x, z);
          // 石顶露出水面 0.1–0.45 m（石隙之间留出过水的缺口）
          const top = (big ? rng.range(0.3, 0.62) : rng.range(0.12, 0.35));
          const hk = Math.max(k * 0.7, (top - g + 0.1) / Math.max(0.2, b.max.y));
          batch.add(set, v, [x, g - 0.12, z], rng.range(0, Math.PI * 2), [k, Math.min(hk, k * 1.6), k], [rng.range(-0.1, 0.1), rng.range(-0.1, 0.1)]);
          placed.push({ x, z, r: sz * 0.5 });
        }
        c += sz * rng.range(0.85, 1.25) + (rng.chance(0.3) ? rng.range(0.25, 0.55) : 0);   // 石隙
      }
    }
    reg(placed, 'rock');
    info.riffles = (info.riffles || 0) + placed.length;
  });

  // ---------------- 4a. 叠山陡坎（terrain r2 在土山上切出的直立坎面）：沿坎脚线垒 3–4 层黄石，成真正的叠石峭壁
  const scarps = (T && T.scarps) || (typeof HF.scarpLines === 'function' ? HF.scarpLines() : []);
  scarps.forEach((sc, si) => {
    const rng = engine.rng('rockery-scarp-' + si);
    // 第 3 轮：第 2 轮只放上 27/33——坎脚线西端 6 点压在 longcui 的"凸碧—凹晶"蹬道占地（'longcui-trail'）上被整点丢掉。
    // 坎面石壁本是 SDF 叠石山（cuizhang.js），坎脚线不再按别人的占地截断（只去掉临水点）；
    // 落石、坎脚占地逐点避让别人的占地与穿坎石径。日志里列出避让的点数与占地标签。
    const why = {};
    const onPath = (x, z, d) => sc.path && HF.distPolyline(x, z, sc.path).d < d;
    const line = sc.pts.filter((p) => waterSDF(p.x, p.z) > 3);
    const free = line.filter((p) => {
      if (onPath(p.x, p.z, 2.4)) { why['石径'] = (why['石径'] || 0) + 1; return false; }
      const hit = engine.footprints.query(p.x, p.z, 1.5).find((h) => !MY_TAGS.includes(h.tag));
      if (hit) { why[hit.tag] = (why[hit.tag] || 0) + 1; return false; }
      return true;
    });
    (info.scarps ||= []).push(`${sc.name} ${line.length}/${sc.pts.length}` + (free.length < line.length ? ' (坎脚避让 ' + Object.entries(why).map(([k, v]) => k + '×' + v).join(' ') + ')' : ''));
    if (line.length < 8) return;
    const mid = line[line.length >> 1];
    const lodB = lod(mid.x, mid.z);
    // 坎脚高：取坎前 3 m 处的实际地面（坎前平台；坎面法线全段一致，坎后的点也落回坎前）
    const fx = mid.nx * 3.0, fz = mid.nz * 3.0;
    const tiers = Math.max(3, Math.min(6, Math.ceil(sc.H / 1.15) + 1));
    // 第 1 轮（terrain-water）：坎面石壁改由 rockery/cuizhang.js 的 SDF 叠石山生成（rangeSpecs），这里只补坎脚落石
    if (!engine.params?.get?.('scarpBand')) {
      info.bands++;
      // 坎脚占地：连续的未避让段各登记一段
      let run = [];
      const flushRun = () => { if (run.length >= 2) fpr.addPath(run.map((p) => [p.x, p.z]), 2.2, 'rockface'); run = []; };
      for (const p of line) { if (free.includes(p)) run.push(p); else flushRun(); }
      flushRun();
      // 坎脚落石：6 处（第 2 轮 4 处），落点避开别人的占地与石径
      for (let k = 0, n = 0; k < 24 && n < 6; k++) {
        const p = free[rng.int(1, free.length - 2)], o = rng.range(2.5, 5);
        const x = p.x + p.nx * o, z = p.z + p.nz * o;
        if (waterSDF(x, z) < 1.5 || occupied(engine, x, z, 1.2) || onPath(x, z, 2.2)) continue;
        reg(shoreCluster(batch, rng, x, z, { ground, toWater: () => [p.nx, p.nz], lod: () => lodB, kind: 'mix', scale: rng.range(0.7, 1.2) }));
        n++;
      }
      if (sc.path) scarpPath(engine, batch, rng, sc, info, reg, ground, lodB);
      return;
    }
    // r3：坎面/山面黄石登记为 'rockface'（植被只让开树干，油松可以长在石壁上方，ref3 的松石相映）
    reg(yellowBand(batch, rng, line, {
      // r6：扁宽的横纹块石（wide），读成成层的山石而不是一摞等大的方块
      ground: (x, z) => heightAt(x + fx, z + fz), lod: () => lodB, tiers, trim: 0.5, height: [1.0, 1.6], wide: 1.5,
      cave: rng.chance(0.5) ? rng.range(0.3, 0.7) : null,
      // 下层探出坎脚（盖住地形坎面的斜坡），逐层随坎面收进 → 近乎直立的石壁
      setback: (t, r) => -1.35 + t * r.range(0.12, 0.24) + r.range(-0.2, 0.2),
    }), 'rockface');
    // 坎顶一两块压顶石、坎脚几块散落的落石
    for (let k = 0; k < 3; k++) {
      const p = line[rng.int(2, line.length - 3)];
      reg(shoreCluster(batch, rng, p.x + p.nx * rng.range(1.5, 4), p.z + p.nz * rng.range(1.5, 4), { ground, toWater: () => [p.nx, p.nz], lod: () => lodB, kind: 'mix', scale: rng.range(0.7, 1.1) }));
    }
    fpr.addPath(line.map((p) => [p.x, p.z]), 2.2, 'rockface');
    info.bands++;
  });
  const nearScarp = (x, z) => scarps.some((sc) => { const m = sc.pts[sc.pts.length >> 1]; return Math.hypot(x - m.x, z - m.z) < sc.pts.length * 0.6 + 18; });

  // ---------------- 4a'. 主山（凸碧）：多段黄石露头 + 灌丛位（第 2 轮）
  mainHillStones(engine, batch, info, reg, lod, ground);

  // ---------------- 4. 土山：黄石石面（含山洞）+ 蹬道
  const camShots = SHOTS;
  L.HILLS.forEach((h, hi) => {
    const [cx, cz, r, hh, st = 1] = h;
    if (hh < 6 || r < 14) return; // 小土阜不做石面
    if (hi === MAIN_HILL) return;  // 主山另做（mainHillStones）
    if (Math.hypot(cx - CZC[0], cz - CZC[1]) < 12) return; // 翠嶂山芯：整座叠石山另做（cuizhang.js）
    const rng = engine.rng('rockery-hill-' + hi);
    // 朝向：优先朝向看得见它的近镜头，否则朝向最近的水面
    let th0 = null, bestD = 900;
    for (const s of camShots) {
      const d = Math.hypot(s.pos[0] - cx, s.pos[2] - cz);
      if (camDist(cx, hh, cz, [s]) < bestD && d < bestD) { bestD = d; th0 = Math.atan2(s.pos[0] - cx, -(s.pos[2] - cz)); }
    }
    // r3：近镜头看不见的山不做石面（鸟瞰里只是几个像素；省下的三角形给新加高的近景土山）
    if (th0 === null) return;
    th0 += rng.range(-0.35, 0.35);
    const rMax = r * Math.max(1, st) * 1.7;
    const frac = rng.range(0.16, 0.3);
    // r6（director r6 §8：镜头 1/2/3 土山上的黄石堆读成"碎石堆"）：石面改为顺坡嵌入的横纹石层——
    // 更短、更矮、更扁宽，底层埋进坡面约 45%，最多两层，不再开山洞
    const line = contourLine(engine, cx, cz, th0, hh * frac, rMax, rng.range(16, 30));
    if (line.length < 8) return;
    if (nearScarp(line[line.length >> 1].x, line[line.length >> 1].z)) return; // 已有陡坎峭壁
    const lodB = lod(line[line.length >> 1].x, line[line.length >> 1].z);
    reg(yellowBand(batch, rng, line, { ground, lod: () => lodB, tiers: rng.int(1, 2), cave: null, height: [0.6, 1.1], wide: 1.45, sink: 0.45, trim: 1.6 }), 'rockface');
    info.bands++;
    // 上部一小段石面（山顶附近的露头）
    if (rng.chance(0.6)) {
      const l2 = contourLine(engine, cx, cz, th0 + rng.range(-0.5, 0.5), hh * rng.range(0.55, 0.7), rMax, rng.range(10, 18));
      if (l2.length >= 5) { reg(yellowBand(batch, rng, l2, { ground, lod: () => lodB, tiers: 1, height: [0.5, 0.9], wide: 1.4, sink: 0.5 }), 'rockface'); info.bands++; }
    }
    // 蹬道：从石面一端外侧上山
    const side = rng.sign();
    const thS = th0 + side * (line.length * 1.15 / 2 / Math.max(8, contourR(cx, cz, th0, hh * frac, rMax) || 20) + 0.12);
    const rFoot = contourR(cx, cz, thS, hh * 0.06, rMax), rTop = contourR(cx, cz, thS, hh * 0.85, rMax);
    if (rFoot && rTop && rFoot - rTop > 6) {
      const path = [];
      const n = Math.ceil((rFoot - rTop) / 2);
      for (let k = 0; k <= n; k++) {
        const t = k / n, rr = rFoot + (rTop - rFoot) * t;
        const th = thS + 0.12 * Math.sin(t * 5.0 + hi) * (20 / Math.max(rr, 10));
        path.push([cx + Math.sin(th) * rr, cz - Math.cos(th) * rr]);
      }
      const ok = path.every(([x, z]) => waterSDF(x, z) > 2 && !occupied(engine, x, z, 1.2));
      if (ok) reg(steps(batch, rng, path, { ground, lod: () => lodB }), 'rockery');
    }
  });
  return info;
}
