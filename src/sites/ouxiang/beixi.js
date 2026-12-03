// 北溪小石桥（第 2 轮 sites）：大池北出口 → 凹晶池的北溪上，园路（大池北岸 / 暖香坞一侧 ↔ 主山南麓、凹晶溪馆一侧）由此过水。
// 原著未单写此桥；第七十六回黛玉湘云自凸碧"下了山坡，只一转弯就是池沿，沿上一带竹栏相接，直通着那边藕香榭的路径"，
// 园中诸路要"诸路可通"（第十七回），故在 terrain-water 给的跨溪点（registry.terrain.crossings.beixi）架一座青白石单孔小拱桥，
// 与蜂腰桥同式而更小（桥面宽 2.4 m）。
import { bridgeBetween, viewDistance } from '../common.js';
import { CROSSINGS } from '../../world/heightfield.js';

export function buildBeixiBridge(engine, out) {
  const C = engine.registry.terrain?.crossings?.beixi || CROSSINGS.beixi;
  if (!C) return null;
  const v = viewDistance(C.center[0], C.center[1], 10);
  const q = engine.quality.detail;
  const det = v < 80 ? q : v < 260 ? Math.min(q, 0.55) : Math.min(q, 0.35);
  const g = bridgeBetween(engine, out, C.a, C.b, { width: 2.4, material: 'bluestone', detail: det, lod: v < 260 ? 'near' : 'far', name: '北溪桥' });
  return { span: C.span, det, tris: g.userData.triangles || 0 };
}
