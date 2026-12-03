// 滴翠亭（第二十七回"滴翠亭杨妃戏彩蝶"）。归属：yihong。
// 原文："宝钗……一直跟到池中滴翠亭上……原来这亭子四面俱是游廊曲栏，盖在池中水上，四面雕镂槅子糊着纸。"
// 形制：池心方亭（一层周围廊式：外圈檐柱 + 坐凳楣子 = 游廊曲栏；内圈金柱间四面槅扇 = 雕镂槅子糊纸），
//   卷棚歇山灰瓦、朱红柱苏式彩画；石砌台基出水；东西两道曲廊（带美人靠）跨水接岸，廊下石墩。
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
  const tw = ARCH.buildTower({
    storeys: 1, bays: [3.4, 1.6], depth: 6.6, heights: [3.3], lower: 'gallery', gallery: 1.4,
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
  const hw = (3.4 + 2 * 1.6) / 2 + 0.8; // 台基半宽（约：通面阔 6.6 m 的一半 + 台明）
  // ---- 东西曲廊（"四面俱是游廊曲栏"）：自亭台向岸三折
  const kit = out.kit;
  const st = kit.mb('bluestone');
  for (const brg of [90, 270]) {
    const sh = shoreFrom(dc, brg, 1.2);
    if (!sh) continue;
    const sx = brg === 90 ? 1 : -1;
    const x0 = dc[0] + sx * (hw - 0.4), x3 = sh[0] + sx * 1.5;
    const span = x3 - x0;
    const jog = sx * 2.2;
    const pts2 = [[x0, dc[1]], [x0 + span * 0.3, dc[1]], [x0 + span * 0.45, dc[1] + jog], [x0 + span * 0.78, dc[1] + jog], [x3, dc[1] + jog * 0.2]];
    const yEnd = Math.max(heightAt(x3, dc[1] + jog * 0.2), yF - 0.3);
    const pts = pts2.map(([x, z], i) => [x, i < pts2.length - 1 ? yF - 0.3 : yEnd - 0.3 + 0.0, z]);
    const cor = ARCH.buildCorridor(pts, { width: 2.1, height: 2.5, bay: 2.9, tiles: 'grey', painting: 'suzhi', columnColor: 'red', seats: 'both', back: true, floorH: 0.3, ends: true, rng: engine.rng('dicui-cor' + brg), detail: det, lod });
    cor.name = '滴翠亭游廊';
    ARCH.footprintTo(engine, cor);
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
      const np = Math.max(1, Math.round(Ls / 2.9));
      for (let k = 0; k <= np; k++) {
        const x = (k / np) * Ls;
        box(st, [x - 0.32, -1.6, -1.05], [x + 0.32, yTop - 0.35, 1.05], { aux: [0.3, 0.5, 0.7, 3.04] });
      }
      st.pop();
    }
  }
}
