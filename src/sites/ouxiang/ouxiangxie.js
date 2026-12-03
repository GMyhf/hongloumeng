// 藕香榭（第三十八回 林潇湘魁夺菊花诗 薛蘅芜讽和螃蟹咏）：
//   "原来这藕香榭盖在池中，四面有窗，左右有曲廊可通，亦是跨水接岸，后面又有曲折竹桥暗接。"
//   "众人上了竹桥，凤姐忙上来搀着贾母……" "那山坡下两棵桂花开的又好，河里的水又碧清"
//   "贾母因见柱上挂的黑漆嵌蚌的对子，命人念。湘云念道：芙蓉影破归兰桨，菱藕香深写竹桥。"
// 构成：池心三间卷棚歇山水榭（周围廊 + 金柱圈四面槛窗，绿柱苏画）；左右两道曲廊跨水接岸（青石桥墩）；
//   南廊经一座青石驳岸的小岛（竹栏围护、湖石一块，ref8 的池中小岛），自岛西沿续廊折向西南接南岸（第 2 轮，原为竹桥）；
//   榭后一道曲折竹桥（竹桩、竹梁、横铺竹面、竹栏）折向西岸紫菱洲；前檐柱挂黑漆嵌蚌对子；北岸廊口山坡下两棵桂花。
import * as THREE from 'three';
import * as ARCH from '../../arch-cn/index.js';
import * as L from '../../world/layout.js';
import { heightAt, waterSDF } from '../../world/heightfield.js';
import { siteOf, shoreFrom } from '../common.js';
import { box } from '../../arch-cn/geom.js';
import { bambooBridge, bambooFence, culm } from './bamboo.js';
import { cmb } from './custom.js';
import { coupletMaterial } from './mats.js';

const COUPLET = ['芙蓉影破归兰桨', '菱藕香深写竹桥'];
const DECK = 0.78;      // 竹桥面高（常水位 0）
const FLOOR = 1.0;      // 榭与曲廊地面

/** 世界点 → 景区局部 [lx, lz]（CSite.w 的逆） */
function toLocal(S, x, z) {
  const dx = x - S.cx, dz = z - S.cz;
  return [dx * S.c - dz * S.s, dx * S.s + dz * S.c];
}

/** 沿世界折线放青石桥墩（只在水里），桥墩横跨 width */
function piers(out, pts, width, yTop, every = 3.2) {
  const st = out.kit.mb('bluestone');
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / every));
    const ang = Math.atan2(-(bz - az), bx - ax);
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (waterSDF(x, z) > -0.3) continue;
      const bed = Math.min(heightAt(x, z), -0.4) - 0.4;
      st.push(); st.apply(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(ang)));
      box(st, [-0.32, bed, -width / 2], [0.32, yTop, width / 2], { aux: [0.25, 0.5, 0.6, 0], faces: { bottom: false } });
      // 分水：迎水面略收的盖石
      box(st, [-0.4, yTop - 0.18, -width / 2 - 0.06], [0.4, yTop, width / 2 + 0.06], { aux: [0.1, 0.7, 0.3, 0], faces: { bottom: false } });
      st.pop();
    }
  }
}

/** 青石驳岸小岛：pts 为局部多边形（逆时针），top 顶面高 */
function island(engine, S, out, C, poly, top, rng, det) {
  const W0 = poly.map(([lx, lz]) => S.w(lx, lz));
  const cx = W0.reduce((a, p) => a + p[0], 0) / W0.length, cz = W0.reduce((a, p) => a + p[1], 0) / W0.length;
  // 芯体内收 0.3 m，叠石压在外沿
  const W = W0.map(([x, z]) => { const dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz) || 1; return [x - (dx / l) * 0.3, z - (dz / l) * 0.3]; });
  const st = out.kit.mb('tiger');
  const cap = out.kit.mb('bluestone');
  // 芯体：竖直侧壁（藏在叠石后面）+ 顶面碎石子铺地
  const bedAt = (x, z) => Math.min(heightAt(x, z), -0.3) - 0.5;
  for (let i = 0; i < W.length; i++) {
    const a = W[i], b = W[(i + 1) % W.length];
    st.quad([a[0], bedAt(...a), a[1]], [b[0], bedAt(...b), b[1]], [b[0], top - 0.05, b[1]], [a[0], top - 0.05, a[1]], null, [0.3, 0.3, 0.8, 0]);
  }
  const pb = out.kit.mb('pebble');
  const c0 = pb.v(cx, top, cz, 0, 1, 0, cx, cz, [0, 0, top, 0]);
  const b0 = pb.count;
  for (const p of W) pb.v(p[0], top, p[1], 0, 1, 0, p[0], p[1], [0.1, 0, top, 0]);
  for (let i = 0; i < W.length; i++) pb.t(c0, b0 + ((i + 1) % W.length), b0 + i);
  // 叠石驳岸：沿周边两三层大小参差的条石块，顶层压面石外挑
  for (let i = 0; i < W0.length; i++) {
    const a = W0[i], b = W0[(i + 1) % W0.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    // 局部 +z（旋转后）= (-dz, dx)/l；外侧 = 远离岛心
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    const outS = ((-(b[1] - a[1])) * (mx - cx) + (b[0] - a[0]) * (mz - cz)) > 0 ? 1 : -1;
    let s = 0;
    while (s < l) {
      const w = rng.range(0.55, 1.0) * (det > 0.5 ? 1 : 1.4);
      const t = Math.min(1, (s + w / 2) / l);
      const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      const bed = bedAt(x, z);
      const yA = rng.range(-0.35, -0.15), yB = top - rng.range(0.22, 0.4);
      const courses = [[bed, yA], [yA, yB], [yB, top + rng.range(-0.04, 0.07)]];
      courses.forEach(([y0, y1], k) => {
        // 外凸：底层最外、压面石外挑，中层略收；向内 0.5 m 压进芯体
        const o2 = k === 0 ? rng.range(0.3, 0.45) : k === 1 ? rng.range(0.12, 0.3) : rng.range(0.25, 0.4);
        const jx = rng.range(-0.08, 0.08);
        st.push();
        st.apply(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(ang + rng.range(-0.1, 0.1))));
        const z0 = outS > 0 ? -0.5 : -o2, z1 = outS > 0 ? o2 : 0.5;
        const mb = k === 2 ? cap : st;
        if (k === 2) { cap.push(); cap.apply(st.m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0))); }
        box(mb, [-w / 2 + jx + 0.015, y0, z0], [w / 2 + jx - 0.015, y1, z1], { aux: [0.3, 0.6, k === 2 ? 0.7 : y0, 0], faces: { bottom: false } });
        if (k === 2) cap.pop();
        st.pop();
      });
      s += w;
    }
  }
  engine.footprints.addCircle(cx, cz, 4, 'ouxiang-island');
  return { cx, cz, W, W0 };
}

/**
 * @returns {{ backEnd: [x,z] }} 竹桥西端上岸点（世界）
 */
export function buildOuxiangxie(engine, out, C) {
  const S = siteOf(engine, 'ouxiang', out);
  const det = S.detail, R = engine.rng('ouxiangxie');
  const oc = [S.cx, S.cz];
  // ---------------- 水榭
  const PH = 0.35;                       // 台面石板厚；其下为立在池中的石墩（ref8：榭下石柱架空，水从下面过）
  const H0 = 3.1;
  const g = ARCH.buildTower({
    storeys: 1, bays: [3.6, 3.0], depth: 7.2, heights: [H0], lower: 'gallery', gallery: 1.3, seats: true, guaLuo: true, guaLuoPattern: 'bujin',
    roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', columnColor: 'green',
    doors: { front: 'doors', back: 'windows', sides: 'windows' },
    platform: { height: PH, material: 'bluestone', steps: 'none' }, platformExtra: 0.9,
    plaque: true, rng: 'hlm:ouxiangxie', detail: det, lod: S.lod,
  });
  g.name = '藕香榭';
  ARCH.placeOnSite(engine, g, [oc[0], FLOOR - PH, oc[1]], S.heading);
  for (const s of engine.slots.plaque || []) if (s.tag === '藕香榭') s.text = '藕香榭';
  out.groups.push(g);
  out.stats.buildings++;
  const W = 3.6 + 2 * 3.0, D = 7.2, px = W / 2 + 0.9, pz = D / 2 + 0.9;
  {
    // 石墩：方墩成排，上架石梁（沿台边一圈），水面在墩间穿过
    const st = out.kit.mb('bluestone');
    const M = new THREE.Matrix4().makeTranslation(oc[0], 0, oc[1]).multiply(new THREE.Matrix4().makeRotationY(L.headingToRotY(S.heading)));
    st.push(); st.apply(M);
    const nx = 6, nz = 5, yT = FLOOR - PH;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const x = -px + 0.35 + (i / (nx - 1)) * (2 * px - 0.7), z = -pz + 0.35 + (k / (nz - 1)) * (2 * pz - 0.7);
      const v = new THREE.Vector3(x, 0, z).applyMatrix4(M);
      const bed = Math.min(heightAt(v.x, v.z), -0.5) - 0.3;
      box(st, [x - 0.24, bed, z - 0.24], [x + 0.24, yT - 0.22, z + 0.24], { aux: [0.3, 0.5, 0.8, 0], faces: { bottom: false } });
    }
    // 墩顶石梁（四周与纵向）
    for (let k = 0; k < nz; k++) { const z = -pz + 0.35 + (k / (nz - 1)) * (2 * pz - 0.7); box(st, [-px + 0.1, yT - 0.24, z - 0.2], [px - 0.1, yT, z + 0.2], { aux: [0.2, 0.6, 0.5, 0] }); }
    for (const x of [-px + 0.35, px - 0.35]) box(st, [x - 0.2, yT - 0.24, -pz + 0.1], [x + 0.2, yT, pz - 0.1], { aux: [0.2, 0.6, 0.5, 0] });
    st.pop();
  }
  const b = { y: FLOOR - PH, height: PH };
  // ---------------- 黑漆嵌蚌对子：前檐明间两柱
  {
    const cm = coupletMaterial(COUPLET);
    const mb = cmb(C, 'couplet', cm.material);
    const r0 = Math.min(0.34, Math.max(0.12, H0 / 20));
    const yF = b.y + b.height;
    const M = new THREE.Matrix4().makeTranslation(oc[0], 0, oc[1]).multiply(new THREE.Matrix4().makeRotationY(L.headingToRotY(S.heading)));
    for (const [sx, rect] of [[1.8, cm.uv.right], [-1.8, cm.uv.left]]) {
      // 抱柱联：贴着柱面的弧形板（5 段），宽约 0.3、高 2.1
      const y0 = yF + 0.5, y1 = yF + 2.6, rr = r0 + 0.012, half = 0.62;   // 弧度半角
      mb.push(); mb.apply(M); mb.translate(sx, 0, D / 2);
      const n = 5;
      for (let k = 0; k < n; k++) {
        const a0 = -half + (2 * half * k) / n, a1 = -half + (2 * half * (k + 1)) / n;
        const p = (a, y) => [Math.sin(a) * rr, y, Math.cos(a) * rr];
        // 正面从左到右：a 由 -half → +half（局部 +x 向右）
        const u0 = rect[0] + (rect[2] - rect[0]) * (k / n), u1 = rect[0] + (rect[2] - rect[0]) * ((k + 1) / n);
        const base = mb.count;
        for (const [a, u] of [[a0, u0], [a1, u1]]) {
          const nx = Math.sin(a), nz = Math.cos(a);
          mb.v(...p(a, y0), nx, 0, nz, u, 0);
          mb.v(...p(a, y1), nx, 0, nz, u, 1);
        }
        mb.q(base, base + 2, base + 3, base + 1);
      }
      mb.pop();
    }
  }
  // ---------------- 左右曲廊，跨水接岸
  // 左（北）廊：S 形曲廊直达北岸；右（南）廊：短曲廊接池中小岛（ref8 的竹栏小岛），岛南再以曲桥接南岸。
  const yC = FLOOR - 0.3;
  const corOpts = (sx) => ({
    width: 2.3, height: 2.55, bay: 3.1, tiles: 'grey', painting: 'suzhi', columnColor: 'green', seats: 'both', back: true, floorH: 0.3,
    foundation: 0.08, corner: 'miter', guaLuo: true, rng: `hlm:ouxiang-cor${sx}`, detail: det, lod: S.lod,
  });
  const corridor = (P, sx) => {
    const Pw = P.map(([lx, lz]) => S.w(lx, lz));
    const cg = ARCH.buildCorridor(Pw.map(([x, z], i) => [x, P[i][2] ?? yC, z]), corOpts(sx));
    cg.name = '藕香榭曲廊';
    ARCH.footprintTo(engine, cg);
    out.groups.push(cg);
    piers(out, Pw, 2.5, yC - 0.06);
    return Pw;
  };
  let northEnd = null;
  {
    const sh = shoreFrom(oc, (S.heading + 270) % 360, 1.5);   // 局部 +x = 正面左手
    if (sh) {
      const Ls = Math.hypot(sh[0] - oc[0], sh[1] - oc[1]);
      const x0 = px - 0.6, run = Ls + 3 - x0;
      const Pw = corridor([[x0, 0], [x0 + run * 0.12, 0], [x0 + run * 0.34, 5.5], [x0 + run * 0.62, 5.5], [x0 + run * 0.8, 1.2], [x0 + run, 1.2]], 1);
      northEnd = { end: Pw[Pw.length - 1], prev: Pw[Pw.length - 2] };
    }
  }
  // 小岛（局部：榭南偏后），青石驳岸、竹栏一圈
  const isl = { x: -px - 8.2, z: -2.6, rx: 5.6, rz: 4.6 };
  const poly = [];
  for (let k = 0; k < 13; k++) {
    const a = (k / 13) * Math.PI * 2;
    const rr = 1 + 0.12 * Math.sin(a * 3 + 1.3) + 0.06 * Math.cos(a * 5);
    poly.push([isl.x + Math.cos(a) * isl.rx * rr, isl.z + Math.sin(a) * isl.rz * rr]);
  }
  const ISL_TOP = DECK + 0.04;
  const I = island(engine, S, out, C, poly, ISL_TOP, R, det);
  // 右（南）廊：榭南山面 → 小岛北沿
  const cEnd = [isl.x + isl.rx * 0.45, isl.z + 0.4];
  corridor([[-(px - 0.6), 0.7], [-(px + 2.6), 0.7], cEnd], -1);
  // 右廊第二段（第 2 轮 sites）：原文"左右有曲廊可通，亦是跨水接岸"——南廊过小岛后不再以竹桥接岸，
  // 而是从岛的西沿（背向镜头 8 一侧，岛上垂柳、湖石挡住廊头）出，折向西南接南岸。镜头 8 左半仍是"竹栏小岛"，
  // 廊在岛后远处（35–40 m）出画，不横在前景（第 1 轮 s8a 的直廊横在画面左半，已弃用）。
  const sPts = [[isl.x - 0.6, isl.z - isl.rz + 0.9], [isl.x - 3.6, isl.z - 9.9], [isl.x - 12.1, isl.z - 11.9], [isl.x - 20.1, isl.z - 16.4], [isl.x - 28.1, isl.z - 17.4]];
  const pS0 = S.w(sPts[0][0], sPts[0][1]);
  {
    const lastW = S.w(...sPts[sPts.length - 1]);
    const shS = shoreFrom(lastW, (S.heading + 90) % 360, 1.5);
    if (shS) {
      const brg = ((S.heading + 90) % 360) * Math.PI / 180;
      const ew = [shS[0] + Math.sin(brg) * 1.5, shS[1] - Math.cos(brg) * 1.5];
      const [ex, ez] = toLocal(S, ew[0], ew[1]);
      const yE = Math.max(yC, heightAt(ew[0], ew[1]) + 0.05);
      corridor([...sPts, [ex, ez, yE]], -2);
    }
  }
  // ---------------- 北岸廊口山坡下两棵桂花（"那山坡下两棵桂花开的又好"）
  if (northEnd) {
    const [ex, ez] = northEnd.end, [qx, qz] = northEnd.prev;
    const dl = Math.hypot(ex - qx, ez - qz) || 1, ux = (ex - qx) / dl, uz = (ez - qz) / dl;
    for (const side of [1, -1]) {
      const x = ex + ux * 4 - uz * side * 5.5, z = ez + uz * 4 + ux * side * 5.5;
      if (waterSDF(x, z) < 1.5) continue;
      (engine.slots.specimen_tree ||= []).push({ pos: [x, heightAt(x, z), z], facing: 0, size: 6.5 + side * 0.4, tag: 'osmanthus', species: 'osmanthus' });
      engine.footprints.addCircle(x, z, 2.2, 'ouxiang-osmanthus');
    }
  }
  // ---------------- 榭后曲折竹桥（"暗接"：偏离中轴从后檐一角下去）→ 西岸紫菱洲临水平台
  const bed = (x, z) => Math.min(heightAt(x, z), -0.2);
  const Z = L.SITES.zilingzhou;
  const zw = shoreToWater(Z.center, Z.heading);
  const hr = (Z.heading * Math.PI) / 180;
  const land = zw ? [zw[0] - Math.sin(hr) * 1.5, zw[1] + Math.cos(hr) * 1.5] : S.w(4, -52);
  const [ll, lz2] = toLocal(S, land[0], land[1]);
  const mbB = cmb(C, 'bamboo');
  const toW = (pts) => pts.map(([lx, lz, y]) => { const [x, z] = S.w(lx, lz); return [x, y ?? DECK, z]; });
  {
    const x0 = 1.6, z0 = -pz - 3.4, z1 = lz2 + 1.4;
    const pts = [[x0, -pz + 0.3, FLOOR - 0.02], [x0, z0]];
    const n = 6;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      pts.push([x0 + (ll - x0) * t + (i % 2 ? 3.4 : -2.6), z0 + (z1 - z0) * t]);
    }
    pts.push([ll, z1], [ll, lz2, Math.max(DECK, heightAt(land[0], land[1]) + 0.05)]);
    bambooBridge(mbB, toW(pts), bed, { rng: R, detail: det, width: 1.5 });
  }
  // 小岛竹栏（ref8：岛沿一圈竹栏），在廊口与桥头留口
  {
    const gaps = [S.w(...cEnd), pS0];
    const ring = I.W0.map(([x, z]) => { const dx = x - I.cx, dz = z - I.cz, l = Math.hypot(dx, dz); return [I.cx + dx * (1 - 0.45 / l), ISL_TOP, I.cz + dz * (1 - 0.45 / l)]; });
    // 从一个桥头缺口处起算，绕一圈切成若干段
    const near = (p) => gaps.some(([gx, gz]) => Math.hypot(p[0] - gx, p[2] - gz) < 2.4);
    const k0 = Math.max(0, ring.findIndex(near));
    const runs = [];
    let cur = [];
    for (let k = 0; k <= ring.length; k++) {
      const p = ring[(k0 + k) % ring.length];
      if (near(p)) { if (cur.length > 1) runs.push(cur); cur = []; } else cur.push(p);
    }
    if (cur.length > 1) runs.push(cur);
    for (const r of runs) bambooFence(mbB, r, { rng: R, detail: det, style: 'rail', height: 0.85, post: 1.5 });
    // 岛上：一块湖石、一株垂柳、几丛灌木（rockery / vegetation 消费挂点）
    const [rx, rz] = S.w(isl.x - 1.6, isl.z + 1.4);
    (engine.slots.rock ||= []).push({ pos: [rx, ISL_TOP, rz], facing: 0, size: 2.4, kind: 'peak', tag: 'rock' });
    const [wx, wz] = S.w(isl.x - 2.2, isl.z - 2.2);
    (engine.slots.specimen_tree ||= []).push({ pos: [wx, ISL_TOP, wz], facing: 0, size: 9, tag: 'willow', species: 'willow' });
    for (const [lx, lz, sz] of [[isl.x + 1.8, isl.z - 2.4, 2.0], [isl.x - 3.6, isl.z + 1.0, 1.7], [isl.x + 0.4, isl.z + 2.6, 1.6]]) {
      const [x, z] = S.w(lx, lz);
      (engine.slots.specimen_tree ||= []).push({ pos: [x, ISL_TOP, z], facing: 0, size: sz, tag: 'shrub', species: 'shrub' });
    }
  }
  // 竹桥两端系船的竹竿（藕香榭东侧水面，螃蟹宴"命人搭了竹桥"之外的点缀）：一根斜插水中的篙
  {
    const [x, z] = S.w(-px - 0.4, pz + 0.4);
    culm(mbB, [x, -1.0, z], [x + 0.6, 2.4, z + 0.3], 0.03, 0.37, { segs: 5 });
  }
  return { land, site: S };
}

/** 从陆上点沿罗盘方向走，返回第一处入水点 */
function shoreToWater(a, bearing, maxL = 80) {
  const r = (bearing * Math.PI) / 180, dx = Math.sin(r), dz = -Math.cos(r);
  for (let t = 0; t < maxL; t += 0.5) {
    const x = a[0] + dx * t, z = a[1] + dz * t;
    if (waterSDF(x, z) < 0) return [x, z];
  }
  return null;
}
export { shoreToWater };
