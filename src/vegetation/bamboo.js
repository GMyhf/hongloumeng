// 竹丛生成器（北京园林常见的早园竹/刚竹一类：散生，秆高 5–8 m、径 4–7 cm，院角、粉墙前、山石旁成片）。
//   buildBamboo(seed) → { H, R, lods: [{bark, blob, card}, ...] }
// 第 2 轮 flora 重写（潇湘馆镜头 4："千百竿翠竹遮映"，第十七回；ref4 里秆高叶疏、能看到成排竹竿）：
//   · 秆基直立、下部约一半只见竹秆（不出叶），秆上竹节（材质 bambooCulmMaterial 按每竿随机数分青绿 / 黄绿 / 老竿灰绿）；
//   · 叶簇（竹叶小枝卡片）集中在上部 45%，越往梢越密，梢头外弯下垂；
//   · 叶团只做上部的冠（不再从半腰起一个大竖团），远看是"一排竿 + 顶上一片叶"。
//   LOD0：全部竹秆（6 边）+ 每秆 10–16 张叶卡 + 冠内暗叶团
//   LOD1：85% 竹秆（4 边，略加粗以免亚像素消失）+ 每秆 4–6 张大卡 + 冠叶团
//   LOD2：一半竹秆（3 边、加粗）+ 冠叶团 + 少量大卡     LOD3：冠叶团 + 几根粗秆（更远由 library 换成 billboard）
import { GeoBuilder, v3, perp, rotAxis, clamp, lerp, smoothstep, cellRect, addBlob, addCard, addTube } from './util.js';
import { LEAF, GRID } from './atlas.js';
import { Simplex } from '../core/noise.js';
import { RNG, hashString } from '../core/rng.js';

export function buildBamboo(seed) {
  const rng = new RNG(`bamboo2:${seed}`);
  const nz = new Simplex(hashString(`bambooN:${seed}`));
  const spread = rng.range(1.0, 2.1);
  const n = Math.round(spread * rng.range(9, 12));
  const culms = [];
  const base = [];
  let H = 0, R = 0;
  for (let i = 0; i < n; i++) {
    // 散生：秆间至少 0.22 m（拒绝采样），成排成片而不是一束
    let bx = 0, bz = 0, q = 0;
    for (let k = 0; k < 12; k++) {
      const [dx, dz] = rng.disk();
      bx = dx * spread; bz = dz * spread; q = Math.hypot(dx, dz);
      if (base.every(([x, z]) => Math.hypot(x - bx, z - bz) > 0.22)) break;
    }
    base.push([bx, bz]);
    const h = rng.range(5.0, 7.8) * (1.04 - 0.22 * q);
    // 下部直立（倾角很小），上部外弯，梢头下垂
    const tilt = rng.range(0.01, 0.05) + 0.04 * q;
    const arch = rng.range(0.05, 0.12) + 0.1 * q;
    const la = Math.atan2(bz, bx) + rng.range(-0.5, 0.5);
    const r = rng.range(0.022, 0.033) * (h / 6.5);
    const crown = rng.range(0.5, 0.6);     // 出枝高度（占秆高）
    const pts = [], rad = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      const off = h * (tilt * t + arch * Math.pow(t, 3));
      pts.push([bx + Math.cos(la) * off, -0.15 + h * t * (1 - 0.05 * t * t * t), bz + Math.sin(la) * off]);
      rad.push(r * (1 - 0.55 * Math.pow(t, 1.3)));
    }
    culms.push({ pts, rad, la, h, crown, rnd: rng.random() });
    H = Math.max(H, pts[10][1]);
    R = Math.max(R, Math.hypot(pts[10][0], pts[10][2]) + 0.9);
  }
  const yC = H * 0.8;
  const cc = [0, yC, 0];
  const bentAt = (p) => v3.norm([(p[0] - cc[0]) / R, (p[1] - cc[1]) / (H * 0.3) + 0.25, (p[2] - cc[2]) / R]);
  // 冠内遮蔽：叶在冠外缘与梢头亮，冠心与下缘暗；竹秆下部在冠荫里偏暗
  const ao = (p) => clamp(0.3 + 0.7 * smoothstep(0.1, 1.0, Math.hypot(p[0] - cc[0], p[2] - cc[2]) / R) * (0.45 + 0.55 * smoothstep(0.45 * H, H, p[1])), 0.15, 1);
  const patch = cellRect(LEAF.bambooPatch, GRID, 0.08);
  const sway = (p) => clamp(p[1] / H, 0, 1) * 1.2;
  const at = (c, t) => {
    const k = clamp(t, 0, 1) * 10, k0 = Math.min(9, Math.floor(k));
    return v3.lerp(c.pts[k0], c.pts[k0 + 1], k - k0);
  };

  function emitCulms(gb, keep, radial, rS, thick = 1, step = 1) {
    for (const c of culms) {
      if (keep < 1 && !rS.chance(keep)) continue;
      const pts = [], rad = [];
      for (let k = 0; k <= 10; k += step) { pts.push(c.pts[k]); rad.push(c.rad[k] * thick); }
      if (pts.length < 2 || pts[pts.length - 1] !== c.pts[10]) { pts.push(c.pts[10]); rad.push(c.rad[10] * thick); }
      // vFol：x = 遮蔽，z = 每竿随机数（材质按它分青绿 / 黄绿 / 老竿），w = 风摆
      addTube(gb, pts, rad, { radial, cap: true, barkOffset: c.rnd * 0.3, fol: (t, p) => [clamp(0.55 + 0.45 * ao(p), 0, 1), 0, c.rnd, sway(p)] });
    }
  }
  function emitLeaves(gb, per, sizeK, keep, rS) {
    for (const c of culms) {
      if (keep < 1 && !rS.chance(keep)) continue;
      const m = Math.max(1, Math.round(per * (c.h / 6.5)));
      for (let i = 0; i < m; i++) {
        // 越往梢越密：t 在 [crown, 0.99] 上按平方根分布
        const u = (i + rS.random()) / m;
        const t = lerp(c.crown, 0.99, Math.sqrt(u));
        const p = at(c, t);
        const az = c.la + rS.range(-2.2, 2.2);
        // 叶枝自节上斜出：卡片"上"方向 = 外 + 略上（下部）/ 外 + 下垂（梢头）
        const out = [Math.cos(az), 0, Math.sin(az)];
        const up = v3.norm([out[0], rS.range(-0.55, 0.45) - 0.35 * smoothstep(0.75, 1, t), out[2]]);
        const side = rotAxis(perp(up), up, rS.random() * Math.PI * 2);
        const sz = rS.range(0.8, 1.25) * sizeK * (0.8 + 0.3 * t);
        const rect = cellRect(LEAF.bamboo[Math.floor(rS.random() * LEAF.bamboo.length)], GRID, 0);
        const rnd = rS.random();
        addCard(gb, v3.mad(p, up, -0.04), up, side, sz * 0.9, sz, rect,
          (q) => v3.norm(v3.add(v3.mul(bentAt(q), 0.75), v3.mul(up, 0.25))),
          (q, s) => [clamp(ao(q) * (0.65 + 0.35 * s), 0.08, 1), s * 0.7, rnd, sway(q) + 0.3 * s],
          rS.range(0.05, 0.22), rS.chance(0.5));
      }
    }
  }
  // 冠叶团：按竹梢的方位分 2–4 组，每组在梢头一带做一个扁长叶团（只在上部）
  const groups = [];
  {
    const cnt = spread > 1.5 ? 4 : spread > 1.2 ? 3 : 2;
    const a0 = rng.random() * Math.PI * 2;
    for (let g = 0; g < cnt; g++) groups.push({ a: a0 + (g / cnt) * Math.PI * 2, tops: [] });
    for (const c of culms) {
      const tp = at(c, 0.85);
      const a = Math.atan2(tp[2], tp[0]);
      let best = groups[0], bd = 9;
      for (const g of groups) { const d = Math.abs(Math.atan2(Math.sin(a - g.a), Math.cos(a - g.a))); if (d < bd) { bd = d; best = g; } }
      best.tops.push(tp);
    }
  }
  function emitMass(gb, seg, k, rS) {
    groups.forEach((g, i) => {
      if (!g.tops.length) return;
      const c = [0, 0, 0];
      for (const p of g.tops) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
      c[0] /= g.tops.length; c[1] /= g.tops.length; c[2] /= g.tops.length;
      c[1] = Math.max(c[1], H * 0.72);
      let rr = 0.5;
      for (const p of g.tops) rr = Math.max(rr, Math.hypot(p[0] - c[0], p[2] - c[2]) + 0.6);
      rr = Math.min(rr, R * 0.75) * k;
      const rv = H * 0.22 * k;
      addBlob(gb, c, [0, 1, 0], [1, 0, 0], [0, 0, 1], rv, rr, rr, {
        lon: seg[0], lat: seg[1], rect: patch, lump: 0.55, noise: nz, seed: i * 5.3, pointy: 0.15,
        normalFn: (p, nl) => v3.norm(v3.add(v3.mul(nl, 0.6), v3.mul(bentAt(p), 0.5))),
        fol: (p, nl, ph) => [clamp(ao(p) * (0.5 + 0.5 * ph), 0.08, 1), smoothstep(0.5, 1, ph) * 0.6, rS.random(), sway(p)],
      });
    });
  }

  const lods = [];
  { const bark = new GeoBuilder(), blob = new GeoBuilder(), card = new GeoBuilder(); const rS = new RNG('b0' + seed);
    emitCulms(bark, 1, 6, rS); emitMass(blob, [6, 4], 0.42, rS); emitLeaves(card, 14, 1, 1, rS);
    lods.push({ bark: bark.build(), blob: blob.build(), card: card.build(), tris: bark.triangles + blob.triangles + card.triangles }); }
  { const bark = new GeoBuilder(), blob = new GeoBuilder(), card = new GeoBuilder(); const rS = new RNG('b1' + seed);
    emitCulms(bark, 0.85, 4, rS, 1.3, 2); emitMass(blob, [6, 4], 0.8, rS); emitLeaves(card, 6, 1.4, 1, rS);
    lods.push({ bark: bark.build(), blob: blob.build(), card: card.build(), tris: bark.triangles + blob.triangles + card.triangles }); }
  { const bark = new GeoBuilder(), blob = new GeoBuilder(), card = new GeoBuilder(); const rS = new RNG('b2' + seed);
    emitCulms(bark, 0.5, 3, rS, 1.8, 5); emitMass(blob, [6, 4], 1.0, rS); emitLeaves(card, 2, 2.0, 0.8, rS);
    lods.push({ bark: bark.build(), blob: blob.build(), card: card.build(), tris: bark.triangles + blob.triangles + card.triangles }); }
  { const bark = new GeoBuilder(), blob = new GeoBuilder(); const rS = new RNG('b3' + seed);
    emitCulms(bark, 0.3, 3, rS, 2.4, 10); emitMass(blob, [5, 3], 1.08, rS);
    lods.push({ bark: bark.count ? bark.build() : null, blob: blob.build(), tris: bark.triangles + blob.triangles }); }
  return { H, R, lods };
}
