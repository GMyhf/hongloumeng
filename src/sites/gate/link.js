// 院门铺地接园路（第 2 轮 sites）：terrain-water 的园路（registry.terrain.paths，石子甬路由地形着色画出）
// 端点在各景区台地外 5 m（layout.siteToWorld(site, 0, extent[1] + 9)），没有进院；这里从院门（或门外已有甬路的头）
// 铺一段同式石子甬路（卵石 + 青砖牙子，arch-cn buildPavingPath 'pebble'）接到最近的园路端点。
// 用法：linkGate(engine, S, [lx, lz], { width, maxD, tag })；S 为 CSite（局部坐标），返回接上的长度（米）或 0。
import * as ARCH from '../../arch-cn/index.js';
import * as L from '../../world/layout.js';
import { heightAt, waterSDF } from '../../world/heightfield.js';

/** 园路端点（registry 没有时按 masks.js siteFront 同一公式取本景区路口） */
function endpoints(engine, S) {
  const P = engine.registry.terrain?.paths;
  const out = [];
  if (P && P.length) for (const p of P) { out.push(p.pts[0], p.pts[p.pts.length - 1]); }
  else {
    const s = Object.values(L.SITES).find((v) => v.center[0] === S.cx && v.center[1] === S.cz);
    if (s) out.push(L.siteToWorld(s, 0, (s.extent || [10, 10])[1] + 9));
  }
  return out;
}

export function linkGate(engine, S, gate, o = {}) {
  const [gx, gz] = S.w(gate[0], gate[1]);
  let best = null;
  for (const e of endpoints(engine, S)) {
    const d = Math.hypot(e[0] - gx, e[1] - gz);
    if (!best || d < best.d) best = { d, e };
  }
  if (!best || best.d < 0.8 || best.d > (o.maxD ?? 24)) return 0;
  // 直线不得过水
  for (let t = 0; t <= 1.0001; t += 0.05) if (waterSDF(gx + (best.e[0] - gx) * t, gz + (best.e[1] - gz) * t) < 0.6) return 0;
  const pts = [[gx, gz], [best.e[0], best.e[1]]];
  // 中点略向一侧摆（不走笔直的一条线）
  if (best.d > 6) {
    const nx = -(best.e[1] - gz) / best.d, nz = (best.e[0] - gx) / best.d, k = (o.bend ?? 0.6);
    pts.splice(1, 0, [(gx + best.e[0]) / 2 + nx * k, (gz + best.e[1]) / 2 + nz * k]);
  }
  const g = ARCH.buildPavingPath(pts, { width: o.width ?? 1.8, style: o.style ?? 'pebble', heightAt: (x, z) => Math.max(heightAt(x, z), o.minY ?? -Infinity), lift: 0.03, curb: o.curb ?? true, name: (S.name || '') + '门外甬路' });
  g.name = (S.name || '') + '门外甬路';
  S.out.groups.push(g);
  engine.footprints.addPath(pts, (o.width ?? 1.8) / 2 + 0.2, o.tag ?? 'path');
  return best.d;
}
