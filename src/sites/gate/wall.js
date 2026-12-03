// 园墙下段的虎皮石（第 1 轮 xingqin）。
// 第十七回：（正门）"左右一望，皆雪白粉墙，下面虎皮石，随势砌去，果然不落富丽俗套。"
// arch-cn 的 buildGardenWall（style 'white'）是粉墙 + 1 m 青砖下碱；这里沿园墙的连续段（wall.userData.runs）
// 贴一圈虎皮石墙裙（高 SK，略厚于墙身），顶上压一道青白石腰线，盖住原来的青砖下碱。
// 几何直接写世界坐标，按沿线 chunk 米分块（便于视锥剔除）。每 10 m 约 12 个三角形。
import * as ARCH from '../../arch-cn/index.js';

/**
 * @param {Array<[x,y,z]>} P 园墙中线（与 buildGardenWall 的输入同一折线，y = 地坪）
 * @param {Array<Array<[x,z]>>} runs 墙体连续段（buildGardenWall 的 userData.runs）
 * @param {object} o { height: 墙裙高 1.35, thickness: 墙底厚 0.9, chunk: 120 }
 * @returns {{ groups: THREE.Group[], triangles: number }}
 */
export function tigerSkirt(P, runs, o = {}) {
  const SK = o.height ?? 1.35, tB = o.thickness ?? 0.9, chunk = o.chunk ?? 120;
  const w = tB / 2 + 0.06, wIn = tB / 2 - 0.12, capT = 0.1, capOut = 0.035;
  // 折线上的点 → 地坪高（与园墙同一线性插值，墙裙与墙身贴合）
  const segs = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], L2 = dx * dx + dz * dz;
    if (L2 > 1e-6) segs.push({ a, b, dx, dz, L2 });
  }
  const yAt = (x, z) => {
    let best = 1e9, y = 0;
    for (const s of segs) {
      const t = Math.max(0, Math.min(1, ((x - s.a[0]) * s.dx + (z - s.a[2]) * s.dz) / s.L2));
      const px = s.a[0] + s.dx * t, pz = s.a[2] + s.dz * t, d = (px - x) ** 2 + (pz - z) ** 2;
      if (d < best) { best = d; y = s.a[1] + (s.b[1] - s.a[1]) * t; }
    }
    return y;
  };
  const kits = new Map();
  const kitOf = (s) => { const c = Math.floor(s / chunk); if (!kits.has(c)) kits.set(c, new ARCH.Kit(`tigerskirt-${c}`)); return kits.get(c); };
  let sAcc = 0;
  for (const R0 of runs) {
    const R = R0.map(([x, z]) => [x, yAt(x, z), z]);
    const n = R.length;
    if (n < 2) continue;
    const T = [];
    for (let i = 0; i < n; i++) {
      const a = R[Math.max(0, i - 1)], b = R[Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
      T.push([dx / l, dz / l]);
    }
    const off = (i, ww, y) => [R[i][0] - T[i][1] * ww, y, R[i][2] + T[i][0] * ww];
    for (let i = 0; i < n - 1; i++) {
      const L = Math.hypot(R[i + 1][0] - R[i][0], R[i + 1][2] - R[i][2]);
      const kit = kitOf(sAcc + L / 2); sAcc += L;
      const tg = kit.mb('tiger'), cap = kit.mb('bluestone');
      const ya = R[i][1], yb = R[i + 1][1];
      for (const sd of [1, -1]) {
        const q = (mb, w0, w1, y0a, y0b, y1a, y1b, aux) => {
          const A0 = off(i, sd * w0, y0a), A1 = off(i + 1, sd * w0, y0b), B1 = off(i + 1, sd * w1, y1b), B0 = off(i, sd * w1, y1a);
          if (sd < 0) mb.quad(A0, B0, B1, A1, null, aux); else mb.quad(A0, A1, B1, B0, null, aux);
        };
        // 虎皮石面（埋入地下 0.4）
        q(tg, w, w, ya - 0.4, yb - 0.4, ya + SK, yb + SK, [0, 0.2, ya, 0]);
        // 腰线石：外立面 + 顶面（向内收进墙身）
        q(cap, w + capOut, w + capOut, ya + SK - 0.02, yb + SK - 0.02, ya + SK + capT, yb + SK + capT, [0.1, 0.7, 0.2, 0]);
        const C0 = off(i, sd * (w + capOut), ya + SK + capT), C1 = off(i + 1, sd * (w + capOut), yb + SK + capT);
        const D0 = off(i, sd * wIn, ya + SK + capT), D1 = off(i + 1, sd * wIn, yb + SK + capT);
        if (sd > 0) cap.quad(C0, C1, D1, D0, null, [0.1, 0.7, 0.2, 0]); else cap.quad(C1, C0, D0, D1, null, [0.1, 0.7, 0.2, 0]);
      }
    }
    // 两端封面
    for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
      const kit = kitOf(i === 0 ? sAcc - 1 : sAcc);
      const y = R[i][1];
      const a = off(i, w, y - 0.4), b = off(i, -w, y - 0.4), c = off(i, -w, y + SK + capT), d = off(i, w, y + SK + capT);
      if (sg > 0) kit.mb('tiger').quad(a, b, c, d, null, [0, 0.2, y, 0]); else kit.mb('tiger').quad(b, a, d, c, null, [0, 0.2, y, 0]);
    }
  }
  const groups = [];
  let tris = 0;
  for (const [, kit] of [...kits].sort((a, b) => a[0] - b[0])) { const g = kit.finalize(); tris += g.userData.triangles; groups.push(g); }
  return { groups, triangles: tris };
}
