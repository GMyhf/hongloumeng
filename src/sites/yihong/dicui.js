// 滴翠亭（第二十七回"滴翠亭杨妃戏彩蝶"）。归属：yihong。
// 原文："宝钗……一直跟到池中滴翠亭上……原来这亭子四面俱是游廊曲栏，盖在池中水上，四面雕镂槅子糊着纸。"
// 形制：池心方亭（一层周围廊式：外圈檐柱 + 坐凳楣子 = 游廊曲栏；内圈金柱间四面槅扇 = 雕镂槅子糊纸），
//   卷棚歇山灰瓦、朱红柱苏式彩画；石砌台基出水；南北两道三折曲廊（带美人靠）跨水接岸，廊下石墩（第 2 轮由东西长廊改为南北短廊、亭放大）。
import * as THREE from 'three';
import * as ARCH from '../../arch-cn/index.js';
import * as L from '../../world/layout.js';
import { box } from '../../arch-cn/geom.js';
import { heightAt } from '../../world/heightfield.js';
import { shoreFrom, waterBase, viewDistance } from '../common.js';

export function buildDicui(engine, out) {
  const dc = L.SITES.dicui.center;
  const view = viewDistance(dc[0], dc[1], 25);
  const q = engine.quality.detail;
  const det = view < 80 ? q : view < 260 ? Math.min(q, 0.55) : Math.min(q, 0.35);
  const lod = view < 260 ? 'near' : 'far';
  const b = waterBase(dc[0], dc[1], 0.9);
  const yF = b.y + b.height; // 亭内地面（水面以上 0.9 m）
  // 第 2 轮（sites）：亭放大（面阔 6.6 → 8.4 m、檐柱高 3.3 → 3.6 m），曲廊改为南北两道、各三折——
  // 池东西长（岸距约 22 m）、南北短（约 15 m），廊从 ~17 m 缩到 ~9 m，亭不再被两道长廊比小（第 1 轮已知问题）。
  const BW = [4.0, 2.2], DEP = 8.2;
  const tw = ARCH.buildTower({
    storeys: 1, bays: BW, depth: DEP, heights: [3.6], lower: 'gallery', gallery: 1.55,
    doors: { front: 'doors', back: 'doors', sides: 'doors' }, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi',
    columnColor: 'red', seats: true, guaLuo: true, guaLuoPattern: 'bujin',
    platform: { height: b.height, material: 'bluestone', steps: 'none' }, plaque: true,
    rng: engine.rng('dicui'), detail: det, lod,
  });
  tw.name = '滴翠亭';
  ARCH.placeOnSite(engine, tw, [dc[0], b.y, dc[1]], 180, { slots: true });
  for (const s of engine.slots.plaque || []) if (s.tag === '滴翠亭') s.text = '滴翠亭';
  out.groups.push(tw);
  out.stats.buildings++;
  const hd = DEP / 2 + 0.8; // 台基半深（进深一半 + 台明）
  // ---- 南北曲廊（"四面俱是游廊曲栏"）：自亭台前后檐向岸三折
  const kit = out.kit;
  const st = kit.mb('bluestone');
  for (const brg of [0, 180]) {
    const sh = shoreFrom(dc, brg, 1.2);
    if (!sh) continue;
    const sz = brg === 0 ? -1 : 1;                 // 世界 z 方向（北 = -z）
    const z0 = dc[1] + sz * (hd - 0.4), z3 = sh[1] + sz * 1.5;
    const span = z3 - z0;
    const jog = (brg === 0 ? 1 : -1) * 2.0;        // 两道廊向相反方向折（俯视成"之"字）
    const pts2 = [[dc[0], z0], [dc[0], z0 + span * 0.22], [dc[0] + jog, z0 + span * 0.42], [dc[0] + jog, z0 + span * 0.7], [dc[0] - jog * 0.35, z3]];
    const ex = pts2[pts2.length - 1];
    const yEnd = Math.max(heightAt(ex[0], ex[1]), yF - 0.3);
    const pts = pts2.map(([x, z], i) => [x, i < pts2.length - 1 ? yF - 0.3 : yEnd - 0.3, z]);
    const cor = ARCH.buildCorridor(pts, { width: 2.1, height: 2.5, bay: 2.6, tiles: 'grey', painting: 'suzhi', columnColor: 'red', seats: 'both', back: true, floorH: 0.3, ends: true, rng: engine.rng('dicui-cor' + brg), detail: det, lod });
    cor.name = '滴翠亭游廊';
    ARCH.footprintTo(engine, cor);
    ARCH.publishSlots(engine, cor);   // r3 sites：廊下灯位（每 3 间一盏羊角灯）
    out.groups.push(cor);
    // 廊下石墩（每段一条整石基，自池底到廊基）
    for (let i = 0; i < pts.length - 1; i++) {
      const A = pts[i], B = pts[i + 1];
      const dx = B[0] - A[0], dz = B[2] - A[2], Ls = Math.hypot(dx, dz);
      const m = new THREE.Matrix4().makeRotationY(Math.atan2(-dz, dx)).setPosition(A[0], 0, A[2]);
      st.push(); st.apply(m);
      // 廊基：一层条石板（厚 0.35）架在石墩上，墩间透水
      const yTop = Math.min(A[1], B[1]);
      box(st, [-1.2, yTop - 0.35, -1.25], [Ls + 1.2, yTop, 1.25], { aux: [0.2, 0.6, 0.5, 0] });
      const np = Math.max(1, Math.round(Ls / 2.6));
      for (let k = 0; k <= np; k++) {
        const x = (k / np) * Ls;
        box(st, [x - 0.32, -1.6, -1.05], [x + 0.32, yTop - 0.35, 1.05], { aux: [0.3, 0.5, 0.7, 3.04] });
      }
      st.pop();
    }
  }
}
