// 主山蹬道：凸碧山庄 ↔ 凹晶溪馆（西坡下山，绕过凸碧南坎西端，"下了山坡，只一转弯就是池沿"）、
// 凸碧山庄 ↔ 嘉荫堂（沿山脊东去；第七十六回贾母自嘉荫堂上山）、嘉荫堂 → 东南坡脚（接园中平地）。
// 线路用 A*（坡度代价）在 heightfield 上找，踏步用黄石块（与 rockery 的土山蹬道同材质）。
// 与 terrain-water / rockery 的约定见 docs/rounds/round1/longcui.md：本模块登记占地 'longcui-trail'，
// rockery 的土山蹬道与黄石石面自动避开（world.js occupied()），蹬道端点写在 registry.longcui.trails。
import { heightAt, waterSDF } from '../../world/heightfield.js';
import * as L from '../../world/layout.js';
import { findTrail, stoneTrail } from './util.js';

const IGNORE = ['longcui-trail', 'longcui-path'];

/** 从 p 出发在 bearings（罗盘度）上找最近的坡脚平地（高 < hMax、不临水） */
/** terrain-water 园路在景区正门外的路口（masks.js siteFront 的同一公式：台地外 5 m） */
function junction(key) {
  const s = L.SITES[key];
  if (!s) return null;
  const p = L.siteToWorld(s, 0, (s.extent || [10, 10])[1] + 9);
  return waterSDF(p[0], p[1]) > 2 ? p : null;
}
function footFrom(p, bearings, hMax = 1.7, maxL = 45) {
  let best = null;
  for (const b of bearings) {
    const r = (b * Math.PI) / 180, dx = Math.sin(r), dz = -Math.cos(r);
    for (let t = 4; t < maxL; t += 1) {
      const x = p[0] + dx * t, z = p[1] + dz * t;
      if (waterSDF(x, z) < 3) break;
      if (heightAt(x, z) < hMax) { if (!best || t < best.t) best = { t, p: [x, z] }; break; }
    }
  }
  return best ? best.p : null;
}

export function buildTrails(engine, X, reg) {
  const trails = [];
  const run = (name, a, b, ya, yb, seed) => {
    if (!a || !b) return;
    const line = findTrail(engine, a, b, { ignoreTags: IGNORE, slopeK: 24, maxSlope: 0.6 });
    const r = stoneTrail(engine, X, line, { seed: 'longcui-trail-' + seed, y0: ya, y1: yb, width: 1.2, rise: 0.18 });
    trails.push({ name, from: a, to: b, pts: r.pts, steps: r.steps, length: Math.round(r.length) });
  };
  const T = reg.tubi, J = reg.aojing, H = reg.jiayin;
  if (T && J) run('凸碧—凹晶', T.trailWest, J.trailEnd, T.trailWestY, J.trailEndY, 'tj');
  if (T && H) run('凸碧—嘉荫', T.trailEast, H.trailWest, T.trailEastY, H.trailWestY, 'th');
  // 下山接园路：凸碧月台正前 → 园路凸碧路口；嘉荫堂月台前 → 园路嘉荫路口（找不到时取东南坡脚）
  const jt = junction('tubi');
  if (T && jt && Math.hypot(jt[0] - T.trailSouth[0], jt[1] - T.trailSouth[1]) > 6) run('凸碧—园路', T.trailSouth, jt, T.trailSouthY, undefined, 'ts');
  if (H) {
    let foot = junction('jiayin');
    if (!foot || Math.hypot(foot[0] - H.trailSouth[0], foot[1] - H.trailSouth[1]) < 6) foot = footFrom(H.trailSouth, [150, 165, 180, 195, 135, 120]);
    if (foot) run('嘉荫—园路', H.trailSouth, foot, H.trailSouthY, undefined, 'hf');
  }
  reg.trails = trails.map((t) => ({ name: t.name, from: t.from, to: t.to, steps: t.steps, length: t.length, ends: [t.pts[0], t.pts[t.pts.length - 1]] }));
  return trails;
}
