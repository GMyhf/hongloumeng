// 攀石藤贴合叠石面（第 2 轮 flora）。原著：蘅芜苑异草"或垂山巅，或穿石隙"（第十七回）；翠嶂"藤萝掩映"（第十七回）。
// 第 1 轮的藤片是平面单元，按挂点朝向贴在一个竖直平面上，石面起伏大处叶片悬空或埋进石里。
// 这里把 rockery 模块已建好的石头（InstancedMesh 各实例 + 合并网格）在 host:'rock' 挂点附近的三角形取出来，
// 按 1 m 的 xz 网格分桶；每个藤片单元打 5 条水平射线（中心 + 四角），用命中点拟合局部石面：
// 单元放到命中点、叶面法线对齐石面（与挂点朝向折中），四角没打中的单元（悬空）不放，起伏太大的单元缩小。
import * as THREE from 'three';

const SKIP_ROOTS = new Set(['terrain', 'water', 'vegetation', 'flora', 'clouds', 'props']);

/**
 * @param engine
 * @param slots  host:'rock' 的 vine 挂点
 * @returns {{ ok:boolean, cell(x,yc,z,nrm,tx,w,h):({x,y,z,q,k}|null), ms():number }}
 */
export function rockFitter(engine, slots, isTest = false) {
  const none = { ok: false, cell: () => null, ms: () => 0 };
  if (isTest || !slots.length) return none;
  const t0 = performance.now();
  const roots = engine.moduleRoots || {};
  // 挂点附近（8 m）的 4 m 粗格
  // 每格记挂点的高度范围（只要挂点高度附近的三角形：翠嶂这样的大石壁整面有上百万三角形）
  const near = new Map();
  const C4 = 4, PAD = 5;
  for (const s of slots) {
    const [x, y, z] = s.pos, sz = Array.isArray(s.size) ? s.size : [s.size || 1.5, s.size || 1.5];
    const r = PAD + sz[0] * 0.5, y0 = y - 2, y1 = y + (sz[1] || 1.5) + 2;
    for (let i = Math.floor((x - r) / C4); i <= Math.floor((x + r) / C4); i++) for (let j = Math.floor((z - r) / C4); j <= Math.floor((z + r) / C4); j++) {
      const k = i * 100003 + j, e = near.get(k);
      if (e) { e[0] = Math.min(e[0], y0); e[1] = Math.max(e[1], y1); } else near.set(k, [y0, y1]);
    }
  }
  const isNear = (x, z, y = null) => {
    const e = near.get(Math.floor(x / C4) * 100003 + Math.floor(z / C4));
    return !!e && (y === null || (y > e[0] && y < e[1]));
  };
  // 三角形汤（世界坐标）+ 1 m 网格分桶
  let tri = new Float32Array(9 * 65536), nT = 0;   // 每个三角形 9 个数
  const grid = new Map();  // cell → [三角形序号]
  const G = 1;
  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    const id = nT++;
    if (nT * 9 > tri.length) { const t2 = new Float32Array(tri.length * 2); t2.set(tri); tri = t2; }
    tri.set([ax, ay, az, bx, by, bz, cx, cy, cz], id * 9);
    const i0 = Math.floor(Math.min(ax, bx, cx) / G), i1 = Math.floor(Math.max(ax, bx, cx) / G);
    const j0 = Math.floor(Math.min(az, bz, cz) / G), j1 = Math.floor(Math.max(az, bz, cz) / G);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 64) return;   // 退化的大三角形（不是石面细节）
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = i * 100003 + j;
      let b = grid.get(k); if (!b) grid.set(k, (b = []));
      b.push(id);
    }
  };
  const v = new THREE.Vector3(), mw = new THREE.Matrix4(), mi = new THREE.Matrix4(), sph = new THREE.Sphere();
  const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const addGeo = (geo, m) => {
    const pos = geo.attributes.position, idx = geo.index;
    const n = idx ? idx.count : pos.count;
    for (let t = 0; t < n; t += 3) {
      for (let k = 0; k < 3; k++) { const vi = idx ? idx.getX(t + k) : t + k; P[k].fromBufferAttribute(pos, vi).applyMatrix4(m); }
      const cx = (P[0].x + P[1].x + P[2].x) / 3, cz = (P[0].z + P[1].z + P[2].z) / 3;
      if (!isNear(cx, cz, (P[0].y + P[1].y + P[2].y) / 3)) continue;
      pushTri(P[0].x, P[0].y, P[0].z, P[1].x, P[1].y, P[1].z, P[2].x, P[2].y, P[2].z);
    }
  };
  for (const name of Object.keys(roots)) {
    if (SKIP_ROOTS.has(name)) continue;
    // 只取石头：rockery 模块整组；其他模块里名字/材质带 rock / stone / 石 的网格
    const all = name === 'rockery';
    for (const r of roots[name]) r.traverse((o) => {
      if (!o.isMesh || !o.geometry?.attributes?.position) return;
      const nm = `${o.name || ''} ${o.material?.name || ''}`;
      if (!all && !/rock|stone|taihu|huangshi|石/i.test(nm)) return;
      o.updateWorldMatrix(true, false);
      const geo = o.geometry;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      if (o.isInstancedMesh) {
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, mi); mw.multiplyMatrices(o.matrixWorld, mi);
          sph.copy(geo.boundingSphere).applyMatrix4(mw);
          let hit = false;
          for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) hit = isNear(sph.center.x + a * sph.radius * 0.7, sph.center.z + b * sph.radius * 0.7);
          if (hit) addGeo(geo, mw);
        }
      } else {
        sph.copy(geo.boundingSphere).applyMatrix4(o.matrixWorld);
        let hit = false;
        for (const s of slots) if (Math.hypot(s.pos[0] - sph.center.x, s.pos[2] - sph.center.z) < sph.radius + PAD + 4) { hit = true; break; }
        if (hit) addGeo(geo, o.matrixWorld);
      }
    });
  }
  const nTri = nT;
  if (!nTri) return none;
  const stamp = new Uint32Array(nTri);
  let cur = 0, msRay = 0;
  // 水平射线（只认正面：三角形法线迎着射线）
  const ray = (ox, oy, oz, dx, dz, far) => {
    cur++;
    let best = far, bn = null;
    for (let s = 0; s <= far; s += 0.5) {
      const px = ox + dx * s, pz = oz + dz * s;
      const b = grid.get(Math.floor(px / G) * 100003 + Math.floor(pz / G));
      if (!b) continue;
      for (const id of b) {
        if (stamp[id] === cur) continue;
        stamp[id] = cur;
        const o = id * 9;
        const e1x = tri[o + 3] - tri[o], e1y = tri[o + 4] - tri[o + 1], e1z = tri[o + 5] - tri[o + 2];
        const e2x = tri[o + 6] - tri[o], e2y = tri[o + 7] - tri[o + 1], e2z = tri[o + 8] - tri[o + 2];
        // 射线方向 (dx, 0, dz)
        const px2 = -dz * e2y, py2 = dz * e2x - dx * e2z, pz2 = dx * e2y;   // d × e2
        const det = e1x * px2 + e1y * py2 + e1z * pz2;
        if (Math.abs(det) < 1e-9) continue;
        const inv = 1 / det;
        const tx = ox - tri[o], ty = oy - tri[o + 1], tz = oz - tri[o + 2];
        const u = (tx * px2 + ty * py2 + tz * pz2) * inv;
        if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const w = (dx * qx + dz * qz) * inv;
        if (w < 0 || u + w > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (t <= 0 || t >= best) continue;
        // 法线 e1 × e2；只取迎着射线的面
        let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        if (nx * dx + nz * dz > 0) { nx = -nx; ny = -ny; nz = -nz; }   // 双面：翻到迎光一侧（石头内侧命中不多，靠"最近"排除）
        best = t; bn = [nx, ny, nz];
      }
      if (bn && s > best + 0.6) break;
    }
    return bn ? { t: best, n: bn, p: [ox + dx * best, oy, oz + dz * best] } : null;
  };
  const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), rm = new THREE.Matrix4();
  /**
   * 一个藤片单元：中心 (x, yc, z)（挂点平面上），nrm 外法线 [x, z]，tx 切向 [x, z]，w × h 单元尺寸。
   * 返回单元底边中点的世界位置、朝向四元数与缩放系数；悬空（命中太少）返回 null。
   */
  const cell = (x, yc, z, nrm, tx, w, h) => {
    const t1 = performance.now();
    const BACK = 3.0, FAR = 7.0;
    const dx = -nrm[0], dz = -nrm[1];
    const pts = [];
    let nSum = [0, 0, 0];
    for (const [a, b] of [[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) {
      const ox = x + nrm[0] * BACK + tx[0] * a * w, oz = z + nrm[1] * BACK + tx[1] * a * w, oy = yc + b * h;
      const r = ray(ox, oy, oz, dx, dz, FAR);
      pts.push(r ? r.p : null);
      if (r) { nSum[0] += r.n[0]; nSum[1] += r.n[1]; nSum[2] += r.n[2]; }
    }
    msRay += performance.now() - t1;
    const hits = pts.filter(Boolean);
    // 中心与上缘至少一角必须有石面（藤片上半截悬在空中的单元不放；下缘悬空可以——"或垂山巅"）
    if (hits.length < 3 || !pts[0] || (!pts[3] && !pts[4])) return null;
    // 拟合法线：四角对角线叉积（角点齐全时），否则用命中面法线的平均
    let n;
    const [, p1, p2, p3, p4] = pts;
    if (p1 && p2 && p3 && p4) {
      const d1 = [p4[0] - p1[0], p4[1] - p1[1], p4[2] - p1[2]], d2 = [p3[0] - p2[0], p3[1] - p2[1], p3[2] - p2[2]];
      n = [d1[1] * d2[2] - d1[2] * d2[1], d1[2] * d2[0] - d1[0] * d2[2], d1[0] * d2[1] - d1[1] * d2[0]];
      if (n[0] * nrm[0] + n[2] * nrm[1] < 0) n = n.map((c) => -c);
    } else n = nSum;
    let l = Math.hypot(...n) || 1;
    // 与挂点朝向折中，避免拟合噪声把藤片翻成水平
    n = [0.6 * n[0] / l + 0.4 * nrm[0], 0.6 * n[1] / l, 0.6 * n[2] / l + 0.4 * nrm[1]];
    l = Math.hypot(...n) || 1; n = n.map((c) => c / l);
    if (n[1] > 0.75) { n[1] = 0.75; const k = Math.sqrt((1 - 0.75 * 0.75) / Math.max(1e-6, n[0] * n[0] + n[2] * n[2])); n[0] *= k; n[2] *= k; }
    // 命中点的平均位置；按法线方向的离散程度决定缩放（石面起伏太大就缩小，少悬空）
    const c = [0, 0, 0];
    for (const p of hits) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
    c[0] /= hits.length; c[1] /= hits.length; c[2] /= hits.length;
    let spread = 0;
    for (const p of hits) spread = Math.max(spread, Math.abs((p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1] + (p[2] - c[2]) * n[2]));
    const k = (spread > 0.5 ? 0.72 : spread > 0.3 ? 0.86 : 1) * (hits.length < 5 ? 0.85 : 1);
    bz.set(n[0], n[1], n[2]);
    bx.set(tx[0], 0, tx[1]).addScaledVector(bz, -(tx[0] * n[0] + tx[1] * n[2])).normalize();
    by.crossVectors(bz, bx);
    if (by.y < 0) { bx.negate(); by.negate(); }
    rm.makeBasis(bx, by, bz);
    const q = new THREE.Quaternion().setFromRotationMatrix(rm);
    // 单元局部原点在底边中点：中心沿 -by 退半个高度；略离开石面 4 cm（叶片前后错落仍有一部分埋入石隙）
    const hh = 0.5 * h * k;
    return { x: c[0] - by.x * hh + n[0] * 0.04, y: c[1] - by.y * hh + n[1] * 0.04, z: c[2] - by.z * hh + n[2] * 0.04, q, k };
  };
  const tBuild = performance.now() - t0;
  console.log(`[flora] rockFitter: ${nTri} rock tris near ${slots.length} rock-vine slots, ${grid.size} cells, ${Math.round(tBuild)} ms`);
  return { ok: true, cell, ms: () => tBuild + msRay };
}
