// 院内小石沟（潇湘馆"开沟仅尺许"的引泉细流）：沿平滑曲线的卵石沟底 + 两侧乱石沟帮 + 细长条水面。
// 归属：xiaoxiang。第 2 轮：地形沿 layout.DITCHES 下挖 0.2 m 浅沟（terrain-water 接口），沟底、水面随挖后的地面；
// 沟帮乱石压在沟沿上（高出岸面 0.06–0.2 m），石板桥按两岸地面取高。没有浅沟时退回第 1 轮做法（水面在地面上 ~0.08 m）。水面用 water 模块的 createPoolWater（无 water 模块时退回简单深色水面）。
//
// buildBrook(engine, S, ctrl, o) → { pts（世界 [x,z] 采样点）, crossings, water（Promise<Object3D|null>）, len }
//   S: CSite（取 kit、局部 → 世界）；ctrl: 局部控制点 [[lx,lz],…]（Catmull-Rom 平滑）
//   o: { hw 半宽（默认 0.3）, step 采样步长, rng 种子, slabs: [局部折线…]（与这些折线相交处架石板）, tag }
import * as THREE from 'three';
import { box } from '../../arch-cn/geom.js';
import { heightAt } from '../../world/heightfield.js';

const AUX_STONE = [0.2, 0.5, 0.5, 0];

function segX(a, b, c, d) {
  // 线段 ab 与 cd 交点（参数 t∈[0,1] 沿 ab）；无交点返回 null
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const qp = [c[0] - a[0], c[1] - a[1]];
  const t = (qp[0] * s[1] - qp[1] * s[0]) / den, u = (qp[0] * r[1] - qp[1] * r[0]) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return t;
}

export function buildBrook(engine, S, ctrl, o = {}) {
  const hw = o.hw ?? 0.3;
  const R = engine.rng(o.rng || `hlm-brook-${S.name}`);
  const curve = new THREE.CatmullRomCurve3(ctrl.map(([lx, lz]) => { const [x, z] = S.w(lx, lz); return new THREE.Vector3(x, 0, z); }), false, 'centripetal');
  const len = curve.getLength();
  const n = Math.max(8, Math.round(len / (o.step ?? 0.4)));
  const P = curve.getSpacedPoints(n).map((v) => [v.x, v.z]);
  const T = P.map((_, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  });
  const N = T.map(([tx, tz]) => [-tz, tx]);
  const G = P.map(([x, z]) => heightAt(x, z));
  const gMax = Math.max(...G);
  const level = gMax + 0.08;

  // 与甬路相交处：石板桥（局部折线 → 世界）
  const crossings = [];
  for (const line of o.slabs || []) {
    const W = line.map(([lx, lz]) => S.w(lx, lz));
    for (let i = 0; i < P.length - 1; i++) {
      for (let j = 0; j < W.length - 1; j++) {
        const t = segX(P[i], P[i + 1], W[j], W[j + 1]);
        if (t === null) continue;
        crossings.push({ i, x: P[i][0] + (P[i + 1][0] - P[i][0]) * t, z: P[i][1] + (P[i + 1][1] - P[i][1]) * t });
      }
    }
  }
  const nearCross = (x, z, r) => crossings.some((c) => Math.hypot(c.x - x, c.z - z) < r);

  // 沟底：卵石带（比水面略宽，压在沟帮下）
  const bed = S.kit.mb('pebble');
  {
    const base = bed.count;
    let acc = 0;
    for (let i = 0; i < P.length; i++) {
      if (i > 0) acc += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      for (const s of [-1, 1]) {
        const x = P[i][0] + N[i][0] * s * (hw + 0.12), z = P[i][1] + N[i][1] * s * (hw + 0.12);
        bed.v(x, Math.max(G[i], heightAt(x, z)) + 0.012, z, 0, 1, 0, s * (hw + 0.12), acc, [0, 0, 0, 1]);
      }
    }
    for (let i = 0; i < P.length - 1; i++) { const a = base + i * 2; bed.q(a, a + 1, a + 3, a + 2); }
  }

  // 沟帮：两侧乱石（大小、高低、偏转各不相同），石板桥处让开
  const st = S.kit.mb('bluestone');
  let stones = 0;
  for (const side of [-1, 1]) {
    let t = R.range(0, 0.3);
    let i = 0;
    while (i < P.length) {
      const L = R.range(0.32, 0.58), W = R.range(0.22, 0.4), H = R.range(0.06, 0.2);
      const off = hw + W * 0.42;
      const x = P[i][0] + N[i][0] * side * off, z = P[i][1] + N[i][1] * side * off;
      if (!nearCross(x, z, 1.0)) {
        const yaw = Math.atan2(T[i][0], T[i][1]) + R.range(-0.25, 0.25);
        const g = Math.min(heightAt(x, z), G[i] + 0.12);   // 沟帮石落在沟沿坡上（浅沟时比沟心高约 0.12 m）
        st.push();
        st.apply(new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(yaw)));
        box(st, [-W / 2, g - 0.18, -L / 2], [W / 2, g + H, L / 2], { aux: AUX_STONE, faces: { bottom: false } });
        st.pop();
        stones++;
      }
      t += L * R.range(0.88, 1.05);
      i = Math.min(P.length, Math.max(i + 1, Math.round(t / (len / n))));
    }
  }
  // 石板桥：一块长条青石横跨沟上（沿甬路方向宽 1.6 m）
  for (const c of crossings) {
    const tg = T[c.i], yaw = Math.atan2(tg[0], tg[1]);
    // 板面按两侧岸上地面取高（地形沿沟下挖后，沟心比两岸低 0.2 m）
    const nn = [-tg[1], tg[0]];
    const g = Math.max(heightAt(c.x, c.z), heightAt(c.x + nn[0] * 0.95, c.z + nn[1] * 0.95), heightAt(c.x - nn[0] * 0.95, c.z - nn[1] * 0.95));
    st.push();
    st.apply(new THREE.Matrix4().makeTranslation(c.x, 0, c.z).multiply(new THREE.Matrix4().makeRotationY(yaw)));
    box(st, [-(hw + 0.55), g - 0.1, -0.8], [hw + 0.55, g + 0.13, 0.8], { aux: AUX_STONE, faces: { bottom: false } });
    st.pop();
  }

  engine.footprints.addPath(P.filter((_, k) => k % 3 === 0 || k === P.length - 1), hw + 0.3, o.tag || 'brook');

  // 水面：细长条带
  const pos = [], idx = [];
  for (let i = 0; i < P.length; i++) {
    for (const s of [-1, 1]) pos.push(P[i][0] + N[i][0] * s * (hw + 0.04), level, P[i][1] + N[i][1] * s * (hw + 0.04));
    if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // 三角形朝向：保证法线向上
  if (geo.attributes.normal.getY(0) < 0) { for (let k = 0; k < idx.length; k += 3) { const tmp = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = tmp; } geo.setIndex(idx); geo.computeVertexNormals(); }

  const water = (async () => {
    const Wm = engine.registry.water;
    if (Wm && Wm.createPoolWater) {
      try {
        // 浅而清：活水见底（卵石），略带青绿
        return await Wm.createPoolWater({ geometry: geo, level, depth: 0.22, calm: 0.12, tint: [0.012, 0.04, 0.03], absorb: [1.2, 0.6, 0.8], reflect: false });
      } catch (e) { console.warn(`[${S.name}] createPoolWater 失败，改用简易水面`, e.message); }
    }
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.02, 0.045, 0.04), roughness: 0.08, metalness: 0 });
    m.name = 'brook-simple';
    return new THREE.Mesh(geo, m);
  })();
  return { pts: P, crossings, water, len, stones, level };
}
