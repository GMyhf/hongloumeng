// 折带朱栏板桥（第十七回："忽见柳阴中又露出一个折带朱栏板桥来，度过桥去，诸路可通，便见一所清凉瓦舍"）。
// 归属：hengwu。木板平桥，平面折线如折叠的带子（三到四折），木桩为墩，两侧朱红栏杆（寻杖 + 腰枋 + 望柱）。
// 几何直接写进景区合并输出 out.kit（世界坐标）：材质键 'wood'（桥板、托梁、木桩）、'red'（朱栏）。
import * as THREE from 'three';
import { box, beamBetween, cylinder } from '../../arch-cn/geom.js';
import { heightAt } from '../../world/heightfield.js';
import { GROUND } from '../../world/layout.js';

/**
 * @param engine
 * @param out  newOut() 的合并输出
 * @param p0,p1 世界 [x, z]：两岸桥头（crossing() 给出的入水前 / 上岸后点）
 * @param o { rng, width 1.9, folds（折数，默认按长度 3–4）, detail, lod, name }
 * @returns { pts: 桥面中线折线 [[x,y,z]…], deckY, length }
 */
export function zheDaiBridge(engine, out, p0, p1, o = {}) {
  const R = o.rng;
  const det = o.detail ?? 1;
  const w = o.width ?? 1.9;
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const ux = (p1[0] - p0[0]) / L, uz = (p1[1] - p0[1]) / L;
  const vx = -uz, vz = ux;
  const folds = o.folds ?? (L > 15 ? 4 : 3);
  const amp = Math.min(2.2, L * 0.12);
  const deckY = Math.max(heightAt(...p0), heightAt(...p1), GROUND) + 0.14;
  // 折线：端点在桥轴上，中间折点左右交替摆
  const P = [];
  for (let i = 0; i <= folds; i++) {
    const t = i / folds;
    const off = i === 0 || i === folds ? 0 : (i % 2 ? 1 : -1) * amp * (R ? R.range(0.8, 1.1) : 1);
    P.push([p0[0] + ux * L * t + vx * off, p0[1] + uz * L * t + vz * off]);
  }
  const wood = out.kit.mb('wood'), red = out.kit.mb('red');
  const plankT = 0.09, bed = -1.7;
  // ---- 桥板（横铺木板）+ 两根托梁 + 木桩
  for (let i = 0; i < P.length - 1; i++) {
    const A = P[i], B = P[i + 1];
    const sl = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const ang = Math.atan2(-(B[1] - A[1]), B[0] - A[0]);
    const e0 = i === 0 ? 0 : w / 2, e1 = i === P.length - 2 ? 0 : w / 2;
    const M = new THREE.Matrix4().makeTranslation(A[0], deckY, A[1]).multiply(new THREE.Matrix4().makeRotationY(ang));
    wood.push(); wood.apply(M);
    const pw = det > 0.5 ? 0.28 : 0.6;
    const n = Math.max(2, Math.round((sl + e0 + e1) / pw));
    for (let k = 0; k < n; k++) {
      const xa = -e0 + ((sl + e0 + e1) * k) / n, xb = -e0 + ((sl + e0 + e1) * (k + 1)) / n - 0.015;
      const j = R ? R.range(-0.012, 0.012) : 0;
      box(wood, [xa, -plankT + j, -w / 2 - 0.04], [xb, j, w / 2 + 0.04], { aux: [0.1, 0.5, 0, 0], faces: { bottom: false } });
    }
    for (const s of [-1, 1]) box(wood, [-e0, -plankT - 0.22, s * (w / 2 - 0.25) - 0.09], [sl + e1, -plankT, s * (w / 2 - 0.25) + 0.09], { aux: [0.3, 0.3, 0, 0] });
    // 木桩：每段两端与中间，桩顶横木
    const nP = Math.max(1, Math.round(sl / 2.8));
    for (let k = 0; k <= nP; k++) {
      if (k === 0 && i > 0) continue;
      const x = (k / nP) * sl;
      for (const s of [-1, 1]) {
        wood.push(); wood.translate(x, 0, s * (w / 2 - 0.3));
        cylinder(wood, 0.12, 0.11, bed - deckY, -plankT - 0.22, det > 0.5 ? 8 : 5, { aux: [0.3, 0.2, 0, 0] });
        wood.pop();
      }
      box(wood, [x - 0.1, -plankT - 0.42, -w / 2 + 0.05], [x + 0.1, -plankT - 0.22, w / 2 - 0.05], { aux: [0.3, 0.3, 0, 0] });
    }
    wood.pop();
  }
  // ---- 朱栏：两侧沿折线（斜接偏移），望柱 + 寻杖 + 腰枋 + 地栿
  const H = 0.88, inset = w / 2 - 0.05;
  for (const s of [-1, 1]) {
    const line = offsetPolyline(P, s * inset);
    for (let i = 0; i < line.length - 1; i++) {
      const A = line[i], B = line[i + 1];
      const sl = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const n = Math.max(1, Math.round(sl / 1.35));
      for (let k = 0; k <= n; k++) {
        if (k === 0 && i > 0) continue;
        const t = k / n, x = A[0] + (B[0] - A[0]) * t, z = A[1] + (B[1] - A[1]) * t;
        const corner = (k === 0 || k === n);
        const pw = corner ? 0.12 : 0.09;
        box(red, [x - pw / 2, deckY, z - pw / 2], [x + pw / 2, deckY + H + (corner ? 0.1 : 0.04), z + pw / 2], { aux: [0.1, 0.6, 0, 0] });
      }
      const a3 = (y) => [A[0], deckY + y, A[1]], b3 = (y) => [B[0], deckY + y, B[1]];
      beamBetween(red, a3(H - 0.03), b3(H - 0.03), 0.08, 0.07, { aux: [0, 0.7, 0, 0] });   // 寻杖（扶手）
      beamBetween(red, a3(0.46), b3(0.46), 0.05, 0.06, { aux: [0.1, 0.5, 0, 0] });         // 腰枋
      beamBetween(red, a3(0.05), b3(0.05), 0.07, 0.08, { aux: [0.2, 0.5, 0, 0] });         // 地栿
      if (det > 0.5) {
        // 腰枋与寻杖之间的短直棂（每 0.3 m）
        const m = Math.max(2, Math.round(sl / 0.3));
        for (let k = 1; k < m; k++) {
          const t = k / m, x = A[0] + (B[0] - A[0]) * t, z = A[1] + (B[1] - A[1]) * t;
          box(red, [x - 0.018, deckY + 0.49, z - 0.018], [x + 0.018, deckY + H - 0.07, z + 0.018], { aux: [0.1, 0.4, 0, 0] });
        }
      }
    }
  }
  const pts3 = P.map(([x, z]) => [x, deckY, z]);
  engine.footprints.addPath(P, w / 2 + 0.6, o.name || 'hengwu-bridge');
  out.stats.bridges++;
  return { pts: pts3, deckY, length: L };
}

/** 折线按左手侧（+v）偏移 d（斜接） */
function offsetPolyline(P, d) {
  const n = P.length, out = [];
  const nrm = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
  for (let i = 0; i < n; i++) {
    const n0 = i > 0 ? nrm(P[i - 1], P[i]) : nrm(P[0], P[1]);
    const n1 = i < n - 1 ? nrm(P[i], P[i + 1]) : n0;
    let mx = n0[0] + n1[0], mz = n0[1] + n1[1];
    const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    const k = 1 / Math.max(0.35, mx * n1[0] + mz * n1[1]);
    out.push([P[i][0] + mx * d * k, P[i][1] + mz * d * k]);
  }
  return out;
}
