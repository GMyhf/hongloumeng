// 芭蕉生成器（第 1 轮 flora）。
// 原著：第十七回怡红院"一边种着数本芭蕉；那一边乃是一树西府海棠"（蕉棠两植）；潇湘馆"后院……大株梨花兼着芭蕉"；
//       第三十七回探春"我最喜芭蕉，就称'蕉下客'罢"（秋爽斋）。
// 形态（暮春）：假茎丛生 2–5 本，高 1.2–2.4 m，青绿带褐色叶鞘纹；叶片长 1.4–2.2 m、宽 0.45–0.6 m，亮绿，
//   中脉粗、平行侧脉横出，叶缘被风撕成条；新叶自假茎顶端抽出，卷成筒状直立（"新叶卷筒"）；老叶外展下垂。
//   buildBanana(seed) → { H, R, lods: [{bark, blob, card}, ...] }
//   LOD0：每片叶 12 段 × 中脉折（4 三角形/段）+ 假茎 7 边管 + 卷筒新叶
//   LOD1：6 段折叶 + 5 边假茎      LOD2：3 段平叶 + 4 边假茎 + 一个叶团      LOD3：两三个叶团
// 叶片贴图：bloomAtlas 第 9 格（BLOOM.banana），远级叶团用第 15 格密实面。材质：foliageMaterials('banana')、barkMaterial('banana')。
import { GeoBuilder, v3, clamp, lerp, smoothstep, cellRect, addBlob, addTube } from './util.js';
import { BLOOM, GRID } from './atlas.js';
import { Simplex } from '../core/noise.js';
import { RNG, hashString } from '../core/rng.js';

export function buildBanana(seed) {
  const rng = new RNG(`banana:${seed}`);
  const nz = new Simplex(hashString(`bananaN:${seed}`));
  const nStem = rng.int(2, 5);
  const stems = [];
  let H = 0, R = 0.6;
  for (let i = 0; i < nStem; i++) {
    const a = (i / nStem) * Math.PI * 2 + rng.range(-0.5, 0.5), d = i === 0 ? 0 : rng.range(0.25, 0.6);
    const h = (i === 0 ? rng.range(1.9, 2.4) : rng.range(1.2, 2.1));
    const r0 = rng.range(0.09, 0.14) * (h / 2);
    const lean = [rng.range(-0.06, 0.06) + Math.cos(a) * 0.05 * (d > 0 ? 1 : 0), rng.range(-0.06, 0.06) + Math.sin(a) * 0.05 * (d > 0 ? 1 : 0)];
    const base = [Math.cos(a) * d, -0.15, Math.sin(a) * d];
    const pts = [], rad = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      pts.push([base[0] + lean[0] * h * t, base[1] + (h + 0.15) * t, base[2] + lean[1] * h * t]);
      rad.push(r0 * (1.15 - 0.4 * t));
    }
    // 叶：螺旋着生于假茎顶端；越老（越外）越平展、下垂
    const nLeaf = rng.int(5, 8), phi0 = rng.random() * 6.28;
    const leaves = [];
    for (let k = 0; k < nLeaf; k++) {
      const age = k / Math.max(1, nLeaf - 1);         // 0 最新 → 1 最老
      const az = phi0 + k * 2.4 + rng.range(-0.3, 0.3);
      const el = lerp(1.25, 0.25, age) + rng.range(-0.15, 0.15);  // 叶柄仰角
      const len = rng.range(1.4, 2.2) * (0.8 + 0.2 * h / 2.2) * (age < 0.15 ? 0.8 : 1);
      const wid = len * rng.range(0.26, 0.32);
      const curv = lerp(0.35, 1.6, age) * rng.range(0.8, 1.2);  // 叶片向下弯的程度（每米转角，弧度）
      leaves.push({ az, el, len, wid, curv, age, sag: rng.range(0.12, 0.3), twist: rng.range(-0.25, 0.25), rnd: rng.random(), pet: rng.range(0.25, 0.45) * (1 - 0.4 * age) });
    }
    stems.push({ pts, rad, top: pts[pts.length - 1], h, leaves, roll: rng.chance(0.7) });
    H = Math.max(H, h);
  }
  const cc = [0, H * 0.9, 0];
  // 叶的中脉曲线：叶柄 + 叶片，重力使其逐段下弯
  const midrib = (st, lf, nSeg) => {
    const p0 = v3.add(st.top, [Math.cos(lf.az) * st.rad[6] * 0.6, -0.05 - lf.age * 0.25, Math.sin(lf.az) * st.rad[6] * 0.6]);
    const out = [Math.cos(lf.az), 0, Math.sin(lf.az)];
    let el = lf.el;
    // 叶柄（短直段）
    const pb = v3.add(p0, v3.mul(v3.norm([out[0] * Math.cos(el), Math.sin(el), out[2] * Math.cos(el)]), lf.pet));
    const pts = [pb], dirs = [];
    let p = pb;
    for (let i = 0; i < nSeg; i++) {
      const dl = lf.len / nSeg;
      const d = [out[0] * Math.cos(el), Math.sin(el), out[2] * Math.cos(el)];
      dirs.push(d);
      p = v3.mad(p, d, dl);
      pts.push(p);
      el -= lf.curv * dl * (0.6 + 0.8 * (i / nSeg));
      el = Math.max(el, -1.25);
    }
    dirs.push(dirs[dirs.length - 1]);
    return { p0, pb, pts, dirs, out };
  };
  for (const st of stems) for (const lf of st.leaves) {
    const m = midrib(st, lf, 8);
    for (const p of m.pts) { R = Math.max(R, Math.hypot(p[0], p[2]) + 0.1); H = Math.max(H, p[1] + 0.05); }
  }
  const rect = cellRect(BLOOM.banana, GRID, 0.0);
  const patch = cellRect(BLOOM.bananaPatch, GRID, 0.08);
  const bentAt = (p) => v3.norm([(p[0] - cc[0]) / R, (p[1] - cc[1]) / (H * 0.6) + 0.35, (p[2] - cc[2]) / R]);

  /** 一片叶：nSeg 段；fold = true 时中脉下折成 V（三列顶点），否则平面（两列） */
  function emitLeaf(gb, st, lf, nSeg, fold) {
    const m = midrib(st, lf, nSeg);
    const cols = fold ? 3 : 2;
    const ids = [];
    for (let i = 0; i <= nSeg; i++) {
      const t = i / nSeg;
      const c = m.pts[i], d = m.dirs[i];
      // 叶宽：基部收窄成楔形，叶尖圆钝
      const w = lf.wid * 0.5 * Math.min(1, Math.pow(Math.sin(Math.PI * 0.5 * Math.min(1, t / 0.12)), 0.5)) * Math.pow(Math.max(0, Math.cos(Math.PI * 0.5 * Math.max(0, (t - 0.8) / 0.2))), 0.6);
      const sc = v3.cross(d, [0, 1, 0]);
      const side = v3.len(sc) < 1e-4 ? [1, 0, 0] : v3.norm(sc);
      // 叶面绕中脉的扭转 + 两半边下垂（叶片中脉高、两缘低）
      const tw = lf.twist * t + 0.15 * nz.noise2(lf.rnd * 9 + t * 2, 3.1);
      const upN = v3.norm(v3.cross(side, d));
      const sideT = v3.norm(v3.add(v3.mul(side, Math.cos(tw)), v3.mul(upN, Math.sin(tw))));
      const nrmT = v3.norm(v3.cross(sideT, d));
      const sag = lf.sag * w * (0.6 + 0.6 * t);
      const ao = clamp(0.55 + 0.45 * smoothstep(0, 0.6, Math.hypot(c[0], c[2]) / R) - 0.15 * (1 - lf.age) * (1 - t), 0.3, 1);
      const sway = clamp(0.25 + 0.75 * t, 0, 1) * (0.7 + 0.3 * lf.age);
      const vv = lerp(rect[3], rect[1], t);
      const row = [];
      for (let j = 0; j < cols; j++) {
        const s = fold ? j - 1 : j * 2 - 1;     // -1 / 0 / 1
        const p = v3.add(v3.mad(c, sideT, s * w), v3.mul(nrmT, -Math.abs(s) * sag));
        const n = v3.norm(v3.add(v3.mul(nrmT, 0.75), v3.mul(bentAt(p), 0.45)));
        const u = lerp(rect[0], rect[2], 0.5 + 0.5 * s);
        row.push(gb.v(p[0], p[1], p[2], n[0], n[1], n[2], u, vv, ao * (0.85 + 0.15 * t), 0.25 * t, lf.rnd, sway));
      }
      ids.push(row);
    }
    for (let i = 0; i < nSeg; i++) for (let j = 0; j < cols - 1; j++) gb.quad(ids[i][j], ids[i][j + 1], ids[i + 1][j + 1], ids[i + 1][j]);
    return m;
  }
  function emitStems(gb, radial, petioles) {
    for (const st of stems) {
      addTube(gb, st.pts, st.rad, { radial, cap: true, fol: (t, p) => [0.55 + 0.45 * t, 0, 0.5, t * 0.3] });
      if (!petioles) continue;
      for (const lf of st.leaves) {
        const m = midrib(st, lf, 2);
        addTube(gb, [m.p0, m.pb, v3.mad(m.pb, m.dirs[0], 0.15)], [0.035, 0.026, 0.02], { radial: 4, fol: (t, p) => [0.8, 0, 0.5, 0.3 + 0.3 * t] });
      }
    }
  }
  function emitRolls(gb, seg) {
    // 新叶卷筒：自假茎顶端抽出的直立细长卷筒，梢头微弯
    for (const st of stems) {
      if (!st.roll) continue;
      const L = 0.5 + 0.35 * (st.h / 2.2), a = st.leaves[0].az;
      const pts = [], rad = [];
      for (let k = 0; k <= 5; k++) {
        const t = k / 5;
        pts.push(v3.add(st.top, [Math.cos(a) * 0.12 * t * t, -0.05 + L * t, Math.sin(a) * 0.12 * t * t]));
        rad.push(0.045 * (1 - 0.85 * t) + 0.004);
      }
      addTube(gb, pts, rad, { radial: seg, rect: patch, cap: true, fol: (t, p) => [1.0, 0.6 * t, 0.9, 0.3 + 0.5 * t] });
    }
  }
  function emitMass(gb, n, k) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.6;
      const c = n === 1 ? [0, H * 0.82, 0] : [Math.cos(a) * R * 0.35, H * 0.8, Math.sin(a) * R * 0.35];
      const rr = R * (n === 1 ? 0.75 : 0.55) * k;
      addBlob(gb, c, [0, 1, 0], [1, 0, 0], [0, 0, 1], H * 0.22 * k, rr, rr, {
        lon: 6, lat: 4, rect: patch, lump: 0.3, noise: nz, seed: i * 3.1,
        normalFn: (p, nl) => v3.norm(v3.add(v3.mul(nl, 0.6), v3.mul(bentAt(p), 0.5))),
        fol: (p, nl, ph) => [clamp(0.45 + 0.55 * ph, 0.2, 1), 0.2 * ph, 0.5, 0.4],
      });
    }
  }

  const lods = [];
  {
    const bark = new GeoBuilder(), blob = new GeoBuilder(), card = new GeoBuilder();
    emitStems(bark, 7, true); emitRolls(blob, 6);
    for (const st of stems) for (const lf of st.leaves) emitLeaf(card, st, lf, 12, true);
    lods.push({ bark: bark.build(), blob: blob.build(), card: card.build(), tris: bark.triangles + blob.triangles + card.triangles });
  }
  {
    const bark = new GeoBuilder(), blob = new GeoBuilder(), card = new GeoBuilder();
    emitStems(bark, 5, false); emitRolls(blob, 4);
    for (const st of stems) for (const lf of st.leaves) emitLeaf(card, st, lf, 6, true);
    lods.push({ bark: bark.build(), blob: blob.build(), card: card.build(), tris: bark.triangles + blob.triangles + card.triangles });
  }
  {
    const bark = new GeoBuilder(), blob = new GeoBuilder(), card = new GeoBuilder();
    emitStems(bark, 4, false); emitMass(blob, 1, 0.55);
    for (const st of stems) for (const lf of st.leaves) if (lf.age > 0.1) emitLeaf(card, st, lf, 3, false);
    lods.push({ bark: bark.build(), blob: blob.build(), card: card.build(), tris: bark.triangles + blob.triangles + card.triangles });
  }
  {
    const blob = new GeoBuilder();
    emitMass(blob, 3, 1.0);
    lods.push({ bark: null, blob: blob.build(), tris: blob.triangles });
  }
  return { H, R, lods };
}
