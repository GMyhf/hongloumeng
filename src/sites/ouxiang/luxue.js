// 芦雪庵（第四十九回 琉璃世界白雪红梅 脂粉香娃割腥啖膻；第五十回 芦雪庵争联即景诗）：
//   "那芦雪庵盖在傍山临水河滩之上，一带几间，茅檐土壁，槿篱竹牖，推窗便可垂钓，四面都是芦苇掩覆，
//    一条去径逶迤穿芦度苇过去，便是藕香榭的竹桥了。"
// 构成：沿芦雪溪北岸河滩一带三座茅屋（五间 + 两座三间，顺岸线错落偏转），茅檐土壁（arch-cn tiles:'thatch'，
//   hengwu 第 1 轮追加：茅草屋面、黄泥土壁），山墙开竹牖（竹棂窗）；主屋前出一座原木钓台伸到水面（"推窗便可垂钓"）；
//   屋后槿篱（编竹篱骨 + 木槿灌丛挂点）围一小院，篱门外一条小径逶迤北去，四面芦苇（herb 挂点 kind 'reed'）。
import * as THREE from 'three';
import * as ARCH from '../../arch-cn/index.js';
import { heightAt, waterSDF, LUXUE_PATH } from '../../world/heightfield.js';
import { siteOf, spanOf, bays } from '../common.js';
import { box } from '../../arch-cn/geom.js';
import { bambooFence, culm } from './bamboo.js';
import { cmb } from './custom.js';
import { herb } from './ziling.js';
import { earthPlatform } from '../daoxiang/farm.js';

/** 局部 lx 处沿 +z 到水的距离 */
function waterAhead(S, lx, z0 = -10, maxL = 60) {
  for (let t = z0; t < maxL; t += 0.4) { const [x, z] = S.w(lx, t); if (waterSDF(x, z) < 0) return t; }
  return maxL;
}

/** 竹牖：墙面上的竹棂窗（暗底 + 原木框 + 竖竹棂 + 一道横棂）。M = 墙面局部（窗心为原点，+z 朝外） */
function bambooWindow(C, kit, M, w, h, rng) {
  const dk = kit.mb('dark');
  dk.push(); dk.apply(M); dk.quad([-w / 2, -h / 2, 0.005], [w / 2, -h / 2, 0.005], [w / 2, h / 2, 0.005], [-w / 2, h / 2, 0.005], null, [1, 0, 0, 0]); dk.pop();
  const wd = cmb(C, 'rawwood');
  wd.push(); wd.apply(M);
  const f = 0.07;
  box(wd, [-w / 2 - f, -h / 2 - f, 0], [w / 2 + f, -h / 2, 0.09]);
  box(wd, [-w / 2 - f, h / 2, 0], [w / 2 + f, h / 2 + f, 0.09]);
  box(wd, [-w / 2 - f, -h / 2, 0], [-w / 2, h / 2, 0.09]);
  box(wd, [w / 2, -h / 2, 0], [w / 2 + f, h / 2, 0.09]);
  wd.pop();
  const bm = cmb(C, 'bamboo');
  bm.push(); bm.apply(M);
  const n = Math.max(3, Math.round(w / 0.11));
  for (let i = 1; i < n; i++) { const x = -w / 2 + (i / n) * w; culm(bm, [x, -h / 2, 0.045], [x, h / 2, 0.045], 0.016, rng.random(), { segs: 4 }); }
  culm(bm, [-w / 2, h * 0.12, 0.07], [w / 2, h * 0.12, 0.07], 0.014, rng.random(), { segs: 4 });
  bm.pop();
}

export function buildLuxue(engine, out, C) {
  const S = siteOf(engine, 'luxue', out);
  const R = engine.rng('luxue');
  const det = S.detail;
  // 一带几间：主屋五间居中，东西各一座三间，顺岸线
  const units = [
    { lx: 0, n: 5, bw: 3.0, depth: 5.4, main: true },
    { lx: -16.4, n: 3, bw: 2.8, depth: 5.0, back: 1.6 },
    { lx: 15.2, n: 3, bw: 2.7, depth: 4.8, back: 2.4 },
  ];
  const fwd = [S.w(0, 1)[0] - S.w(0, 0)[0], S.w(0, 1)[1] - S.w(0, 0)[1]];
  const placed = [];
  for (const u of units) {
    const d0 = waterAhead(S, u.lx), dm = waterAhead(S, u.lx - 4), dp = waterAhead(S, u.lx + 4);
    // 岸线法向（指向水）→ 相对朝向
    const A = S.w(u.lx - 4, dm), B = S.w(u.lx + 4, dp);
    let nx = -(B[1] - A[1]), nz = B[0] - A[0];
    if (nx * fwd[0] + nz * fwd[1] < 0) { nx = -nx; nz = -nz; }
    const bearing = (Math.atan2(nx, -nz) * 180) / Math.PI;
    let rel = ((bearing - S.heading + 540) % 360) - 180;
    rel = Math.max(-22, Math.min(22, rel));
    const W = spanOf(bays(u.n, u.bw));
    const zc = Math.min(18, d0 - 2.0 - u.depth / 2 - 0.6) - (u.back || 0);
    // 第 2 轮（sites）：台基改毛石台帮 + 夯土台面（daoxiang/farm.js earthPlatform），门窗本色木（arch lattice/woodColor 'wood'）
    const PH = 0.3;
    const g = S.hall(u.lx, zc, rel, {
      n: u.n, bw: u.bw, depth: u.depth, columnHeight: 2.7, roof: 'xuanshan', tiles: 'thatch', painting: 'plain', columnColor: 'wood', porch: 0,
      lattice: 'wood', woodColor: 'wood',
      doors: { front: u.main ? 'mixed' : 'windows', back: 'wall', sides: 'wall' }, platform: { height: 0, steps: 'none' },
    }, u.main ? { slots: true, text: '芦雪庵', name: '芦雪庵', y: S.top + PH } : { name: '芦雪庵', y: S.top + PH });
    earthPlatform(out.kit, g, W / 2 + 0.5, u.depth / 2 + 0.5, PH, { steps: u.main ? 1.8 : 0 });
    placed.push({ ...u, zc, rel, W, g });
    // 村居不施朱漆：槛框、门扇的朱红改为原木色
    g.traverse((m) => { if (m.isMesh && m.userData.matKey === 'red') { m.userData.matKey = 'wood'; m.material = ARCH.materialFor('wood'); } });
    // 山墙竹牖
    g.updateMatrixWorld(true);
    for (const sx of [-1, 1]) {
      const M = g.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(sx * (W / 2 + 0.2), 1.6, 0).multiply(new THREE.Matrix4().makeRotationY(sx * Math.PI / 2)));
      bambooWindow(C, out.kit, M, 0.9, 0.8, R);
    }
    // 后檐墙竹牖（两间）
    for (const x of [-W * 0.28, W * 0.28]) {
      const M = g.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(x, 1.7, -u.depth / 2 - 0.2).multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
      bambooWindow(C, out.kit, M, 1.0, 0.7, R);
    }
  }
  // ---------------- 钓台：主屋前原木平台伸到水面上
  const main = placed[0];
  {
    const g = main.g;
    const wd = cmb(C, 'rawwood');
    // 台面世界高约 0.8（常水位 0）；从岸坡降到 0.9 以下处起铺，伸入水面约 2.6 m
    const yTop = 0.8 - g.position.y;
    const fz = (z) => { const v = new THREE.Vector3(0, 0, z).applyMatrix4(g.matrixWorld); return [v.x, v.z]; };
    let zf = main.depth / 2 + 0.9;
    for (let k = 0; k < 30 && heightAt(...fz(zf)) > 0.9; k++) zf += 0.25;
    let zw = zf; for (let k = 0; k < 60 && waterSDF(...fz(zw)) > 0; k++) zw += 0.25;
    const len = Math.max(3, zw + 2.6 - zf);
    const w = 3.4;
    const M = g.matrixWorld.clone();
    wd.push(); wd.apply(M);
    // 面板：顺向长板
    const nb = Math.round(w / 0.24);
    for (let i = 0; i < nb; i++) {
      const x0 = -w / 2 + (i / nb) * w + 0.008, x1 = -w / 2 + ((i + 1) / nb) * w - 0.008;
      box(wd, [x0, yTop - 0.06, zf], [x1, yTop + (R.random() - 0.5) * 0.01, zf + len + (R.random() - 0.5) * 0.12]);
    }
    // 托梁与木桩
    for (let k = 0; k <= Math.ceil(len / 1.6); k++) {
      const z = zf + Math.min(len - 0.15, k * 1.6 + 0.15);
      box(wd, [-w / 2 - 0.05, yTop - 0.2, z - 0.08], [w / 2 + 0.05, yTop - 0.06, z + 0.08]);
      for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) box(wd, [x - 0.08, -2.0, z - 0.08], [x + 0.08, yTop - 0.2, z + 0.08]);
    }
    wd.pop();
    // 钓台两侧矮竹栏（临水一面不设栏，便于垂钓）
    const bm = cmb(C, 'bamboo');
    const P = (x, z) => { const v = new THREE.Vector3(x, yTop, z).applyMatrix4(M); return [v.x, v.y, v.z]; };
    for (const sx of [-1, 1]) bambooFence(bm, [P(sx * (w / 2 - 0.05), zf + 0.3), P(sx * (w / 2 - 0.05), zf + len - 0.2)], { rng: R, detail: det, style: 'rail', height: 0.6, post: 1.4 });
    const [cx, cz] = S.w(0, main.zc + zf + len / 2);
    engine.footprints.addCircle(cx, cz, 2.2, 'luxue-pier');
  }
  // ---------------- 屋后槿篱小院与篱门；篱外木槿
  const zBack = Math.min(...placed.map((p) => p.zc - p.depth / 2)) - 0.5;
  const yd = (lx, lz) => { const [x, z] = S.w(lx, lz); return heightAt(x, z); };
  const fenceL = [[-21, zBack + 3], [-21.5, zBack - 6], [-13, zBack - 11], [-1.4, zBack - 12]];
  const fenceR = [[1.4, zBack - 12], [10, zBack - 11.5], [20.5, zBack - 7], [20, zBack + 2]];
  const bm = cmb(C, 'bamboo');
  for (const run of [fenceL, fenceR]) {
    const pts = run.map(([lx, lz]) => { const [x, z] = S.w(lx, lz); return [x, yd(lx, lz), z]; });
    bambooFence(bm, pts, { rng: R, detail: det, style: 'weave', height: 1.25, post: 1.8 });
    // 木槿篱：沿篱外每 2.4 m 一丛
    for (let i = 1; i < run.length; i++) {
      const [ax, az] = run[i - 1], [bx, bz] = run[i];
      const l = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.round(l / 2.4));
      const nx = -(bz - az) / l, nz = (bx - ax) / l;
      for (let k = 0; k < m; k++) {
        const t = (k + 0.5) / m;
        const lx = ax + (bx - ax) * t, lz = az + (bz - az) * t;
        // 外侧：远离院心
        const s = (nx * (lx - 0) + nz * (lz - (zBack - 4))) > 0 ? 1 : -1;
        S.tree(lx + nx * s * 0.8, lz + nz * s * 0.8, 'shrub', R.range(1.7, 2.4));
      }
    }
  }
  // 篱门：两根竹柱 + 一道竹楣
  {
    const [ax, az] = S.w(-1.4, zBack - 12), [bx, bz] = S.w(1.4, zBack - 12);
    const ya = heightAt(ax, az), yb = heightAt(bx, bz);
    culm(bm, [ax, ya - 0.3, az], [ax, ya + 2.1, az], 0.055, 0.21, { segs: 6, cap: 'top' });
    culm(bm, [bx, yb - 0.3, bz], [bx, yb + 2.1, bz], 0.055, 0.63, { segs: 6, cap: 'top' });
    culm(bm, [ax, ya + 1.95, az], [bx, yb + 1.95, bz], 0.04, 0.47, { segs: 6 });
  }
  S.clear(-21, zBack - 11, 20, zBack + 2);
  // ---------------- 去径：篱门外逶迤北去，穿芦度苇
  const pathL = [[0, zBack - 12.5], [-3, zBack - 18], [1.5, zBack - 24], [-2.5, zBack - 31], [2.5, zBack - 38], [7, zBack - 44]];
  const pathW = pathL.map(([lx, lz]) => S.w(lx, lz));
  const pg = ARCH.buildPavingPath(pathW, { width: 1.1, style: 'path', heightAt: (x, z) => heightAt(x, z), lift: 0.03, curb: false, name: '芦雪庵去径' });
  pg.name = '芦雪庵去径';
  ARCH.footprintTo(engine, pg);
  out.groups.push(pg);
  let stones = 0, luxP = [];
  // ---------------- 穿芦度苇（第 2 轮 sites）：terrain-water 给的去径（registry.terrain.luxuePath，自屋前河滩下水、
  // 斜穿芦雪溪浅处、在南岸苇滩里逶迤南去到大池北岸）。水中段一步一块踏石（顶面出水 6–12 cm），苇滩段隔一步
  // 铺一块石板；石块大小、偏转、左右摆动各不相同。
  {
    const LP = engine.registry.terrain?.luxuePath || {
      width: LUXUE_PATH.width,
      pts: LUXUE_PATH.pts.map(([x, z]) => [x, heightAt(x, z), z]),
      wet: LUXUE_PATH.pts.map(([x, z]) => (waterSDF(x, z) < 0.2 ? 1 : 0)),
    };
    const P = LP.pts, st = out.kit.mb('bluestone');
    let nStone = 0;
    for (let i = 0; i < P.length; i++) {
      const [x, y, z] = P[i];
      const q = P[Math.min(P.length - 1, i + 1)], p0 = P[Math.max(0, i - 1)];
      const tx = q[0] - p0[0], tz = q[2] - p0[2], tl = Math.hypot(tx, tz) || 1;
      const yaw = Math.atan2(-tz / tl, tx / tl) + R.range(-0.35, 0.35);
      const off = R.range(-0.18, 0.18);
      const cx = x - (tz / tl) * off, cz = z + (tx / tl) * off;
      const wet = LP.wet[i];
      if (!wet && i % 2) continue;                                   // 苇滩上隔一步一块
      const a = R.range(0.5, 0.72), b = R.range(0.38, 0.55);
      const g = heightAt(cx, cz);
      const top = wet ? Math.max(0.06, g + 0.12) + R.range(0, 0.06) : g + R.range(0.03, 0.07);
      st.push(); st.apply(new THREE.Matrix4().makeTranslation(cx, 0, cz).multiply(new THREE.Matrix4().makeRotationY(yaw)));
      box(st, [-b / 2, Math.min(g, top) - 0.25, -a / 2], [b / 2, top, a / 2], { aux: [0.25 + R.range(0, 0.2), 0.6, 0.6, 0], faces: { bottom: false } });
      st.pop();
      nStone++;
    }
    stones = nStone;
    luxP = P.map((p) => [p[0], p[2]]);
    engine.footprints.addPath(luxP.filter((_, k) => k % 2 === 0 || k === luxP.length - 1), 0.7, 'path');
  }
  // 屋前小径：主屋门前到钓台
  // ---------------- 四面芦苇：herb 挂点（flora 消费）；避开屋、院、径与深水
  const nearPath = (x, z) => {
    for (let i = 1; i < pathW.length; i++) {
      const [ax, az] = pathW[i - 1], [bx, bz] = pathW[i];
      const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)));
      if (Math.hypot(x - ax - ex * t, z - az - ez * t) < 1.9) return true;
    }
    for (let i = 1; i < luxP.length; i++) {
      const [ax, az] = luxP[i - 1], [bx, bz] = luxP[i];
      const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
      if (Math.hypot(x - ax - ex * t, z - az - ez * t) < 1.4) return true;   // 穿芦度苇：踏石两侧让出一步
    }
    return false;
  };
  let nReed = 0;
  const step = 4.6;
  for (let lx = -40; lx <= 40; lx += step) {
    for (let lz = -48; lz <= 40; lz += step) {
      const jx = lx + R.range(-1.6, 1.6), jz = lz + R.range(-1.6, 1.6);
      const r = Math.hypot(jx / 40, jz / 44);
      if (r > 1) continue;
      const [x, z] = S.w(jx, jz);
      const w = waterSDF(x, z);
      if (w < -2.2) continue;                                       // 只到浅水边
      if (jx > -22 && jx < 21 && jz > zBack - 12.5 && jz < main.zc + 6) continue;   // 院与屋
      if (Math.abs(jx) < 3 && jz > main.zc && jz < main.zc + 12) continue;          // 钓台前水面
      if (nearPath(x, z)) continue;
      if (!engine.footprints.isFree(x, z, 1.5)) continue;
      herb(engine, x, z, R.range(2.0, 3.4), 'reed');
      nReed++;
    }
  }
  // 岸边几株垂柳（河滩上的老柳），屋东西两头各一
  S.tree(-24, main.zc + 2, 'willow', 10.5);
  S.tree(23, main.zc - 1, 'willow', 9.5);
  return { site: S, reeds: nReed, stones };
}
