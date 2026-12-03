// 凹晶溪馆：主山山坳里近水的退居小馆，馆前临水平台（凭栏水轩），竹栏沿池岸相接。
// 第七十六回：湘云道"这山坡底下就是池沿，山凹里近水一个所在就是凹晶馆"；"原来凸碧山庄的退居，因洼而近水，故颜其额曰'凹晶溪馆'"；
// "二人遂一路……下了山坡，只一转弯就是池沿，沿上一带竹栏相接，直通着那边藕香榭的路径"；
// "可知当日盖这园子时就有学问。这山之高处，就叫凸碧；山之低洼近水处，就叫作凹晶……一上一下，一明一暗，一高一矮，一山一水"。
// 二人"便在两个湘妃竹墩上坐下……只见天上一轮皓月，池中一轮水月"。
// 名物：卷棚歇山灰瓦、绿柱、前檐槅扇（矮、暗）；青石台基伸入水中的平台（参考 ref10 凭栏水轩）；湘妃竹色竹栏；梧桐一株（ref10）、竹丛。
import * as ARCH from '../../arch-cn/index.js';
import { siteOf, bays, spanOf } from '../common.js';
import { heightAt, waterSDF } from '../../world/heightfield.js';
import { rectStats, terrace, stair, bambooRail, waterDeck } from './util.js';

export function buildAojing(engine, out, X, reg) {
  const J = siteOf(engine, 'aojing', out);
  const bw = 3.4, depth = 6.0;
  const W = spanOf(bays(3, bw));
  const wat = (lx, lz) => { const [x, z] = J.w(lx, lz); return waterSDF(x, z); };
  // 馆退入山坳，前沿落在岸顶：台基前沿距水 ≥ 2 m
  const hwP = W / 2 + 1.0, dF = depth / 2 + 1.9;
  let hz = 2;
  for (let lz = 3; lz > -14; lz -= 0.25) { hz = lz; if (Math.min(wat(0, lz + dF), wat(-hwP, lz + dF), wat(hwP, lz + dF)) >= 2.0) break; }
  const zB = hz - depth / 2 - 1.1, zF = hz + dF;
  const P0 = [-hwP, zB, hwP, zF];
  const s0 = rectStats(J, ...P0, 0.5);
  const top0 = Math.max(s0.q(0.8) + 0.12, 1.4);
  terrace(J, P0, top0, { tag: 'aojing-terrace', pave: 'paving', paveMargin: 0.45, blocks: X });
  J.hall(0, hz, 'S', {
    n: 3, bw, depth, columnHeight: 3.0, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', columnColor: 'green', lattice: 'green', porch: 1.1,
    doors: { front: 'doors', back: 'windows', sides: 'windows' }, platform: { height: 0.4, material: 'bluestone', steps: 'front' }, plaque: 'outer',
  }, { y: top0, slots: true, text: '凹晶溪馆', name: '凹晶溪馆' });
  // 临水平台（凭栏水轩，ref10）：岸坡下、伸入池中约 3.5 m，面高离水约 1.1 m；馆前石阶下到平台
  const hwW = Math.min(hwP - 0.8, 5.0);
  let zW = zF + 4;
  for (let lz = zF; lz < zF + 18; lz += 0.25) { zW = lz; if (wat(0, lz) < -3.5) break; }
  const landMax = (z0) => { let m = -Infinity; for (let lz = z0; lz <= zW; lz += 0.4) for (let lx = -hwW; lx <= hwW; lx += 0.5) { const [x, z] = J.w(lx, lz); if (waterSDF(x, z) > -0.5) m = Math.max(m, heightAt(x, z)); } return m; };
  const want = 1.1;
  let zP = zF;
  for (let lz = zF; lz < zW - 3; lz += 0.25) { zP = lz; if (landMax(lz) <= want - 0.08) break; }
  zW = Math.min(zW, zP + 7.5);
  let top1 = Math.max(landMax(zP) + 0.08, want);
  if (top1 > top0 - 0.3) top1 = top0;
  const P1 = [-hwW, zP, hwW, zW];
  const piers = waterDeck(J, P1, top1, { tag: 'aojing-terrace', pave: 'paving' });
  // 岸坡上的石阶（馆台 → 平台），两侧挡土块石
  const stairW = 3.0;
  const zS1 = Math.max(zP + 0.6, zF + ((top0 - top1) / 0.16) * 0.3);
  if (top1 < top0) {
    stair(J, [0, zF + 0.02], [0, zS1], top0, top1, stairW);
    for (const sx of [-1, 1]) terrace(J, [sx < 0 ? -stairW / 2 - 0.5 : stairW / 2, zF, sx < 0 ? -stairW / 2 : stairW / 2 + 0.5, Math.max(zP, zF + 0.5)], top0 - 0.1, { fp: false, blocks: X, sides: sx < 0 ? 'W' : 'E', bury: 0.6 });
    engine.footprints.addRect(...J.w(0, (zF + zP) / 2), stairW / 2 + 0.6, Math.max(0.5, (zP - zF) / 2), J.rotY, 'aojing-stair');
  }
  // 竹栏：平台三面临水（靠岸一侧在石阶两边也拦上）
  const railY = top1;
  const r = 0.28;
  const toW = ([lx, lz]) => { const [x, z] = J.w(lx, lz); return [x, railY, z]; };
  bambooRail(X, [[-hwW + r, zP + r], [-hwW + r, zW - r], [hwW - r, zW - r], [hwW - r, zP + r]].map(toW), { detail: J.detail });
  if (zS1 < zP + r + 0.6) {
    bambooRail(X, [[-hwW + r, zP + r], [-stairW / 2 - 0.1, zP + r]].map(toW), { detail: J.detail });
    bambooRail(X, [[stairW / 2 + 0.1, zP + r], [hwW - r, zP + r]].map(toW), { detail: J.detail });
  }
  // 池岸竹栏：馆两侧沿池（岸上 waterSDF ≈ 1.3 处），西去直通藕香榭方向的小径
  const shoreAt = (lx) => { for (let lz = zW + 6; lz > zB - 12; lz -= 0.25) if (wat(lx, lz) > 1.3) return lz; return null; };
  const shoreRail = (lxs) => {
    const P = [];
    for (const lx of lxs) {
      const lz = shoreAt(lx);
      if (lz === null) { if (P.length > 1) break; else continue; }
      const [x, z] = J.w(lx, lz);
      P.push([x, heightAt(x, z), z, lx, lz]);
    }
    return P;
  };
  const west = shoreRail(Array.from({ length: 15 }, (_, i) => -hwW - 1.6 - i * 1.7));
  let railLen = 0;
  for (const P of [west]) {
    if (P.length < 2) continue;
    bambooRail(X, P.map((p) => [p[0], p[1], p[2]]), { detail: J.detail });
    for (let i = 1; i < P.length; i++) railLen += Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]);
  }
  // 沿池小径（卵石）：竹栏内侧 1.2 m，西去
  let pathPts = null;
  if (west.length >= 3) {
    pathPts = west.map((p) => { const [x, z] = J.w(p[3], p[4] - 1.3); return [x, z]; });
    pathPts.unshift(J.w(-hwW - 0.2, zF + 0.8));
    const g = ARCH.buildPavingPath(pathPts, { width: 1.3, style: 'pebble', heightAt: (x, z) => heightAt(x, z), lift: 0.04, curb: true });
    g.name = 'aojing-path';
    out.groups.push(g);
    engine.footprints.addPath(pathPts, 1.0, 'longcui-path');
  }
  // 花木：馆东梧桐一株（ref10）、馆西竹丛、山坡松、近水柳
  const trees = [[hwP + 1.8, zB + 0.8, 'wutong', 11.5], [-hwP - 2.5, hz - 1, 'bamboo', 7], [-hwP - 3.5, hz + 2.6, 'bamboo', 6.5], [-hwP - 1.5, zB - 2, 'bamboo', 7],
    [3, zB - 4.5, 'pine', 10], [hwP + 3, zB - 2, 'bai', 9]];
  for (const [lx, lz, sp, h] of trees) J.tree(lx, lz, sp, h);
  const wl = west.length > 6 ? west[6] : null;
  if (wl) J.tree(wl[3], wl[4] - 2.6, 'willow', 9);
  // 草丛：馆后山坡蕨、岸边芦
  const herb = (lx, lz, kind, size) => { const [x, z] = J.w(lx, lz); (engine.slots.herb ||= []).push({ pos: [x, heightAt(x, z), z], size, tag: 'herb', kind, site: 'aojing' }); };
  herb(-hwP - 0.8, zB + 1, 'fern', 1.5); herb(hwP + 0.8, zB + 0.5, 'fern', 1.5); herb(-hwW - 1.2, zF + 1.5, 'reed', 1.8); herb(hwW + 1.2, zF + 1.8, 'reed', 1.6);
  const w = (lx, lz) => J.w(lx, lz);
  reg.aojing = {
    hall: [...w(0, hz)], floor: top0 + 0.4, terraceTop: top0, platformTop: top1, piers, platform: [w(-hwW, zP), w(hwW, zW)],
    // 蹬道终点（世界 [x, z]）：馆台东侧
    trailEnd: w(hwP + 0.9, (zB + zF) / 2 + 0.5), trailEndY: top0,
    // 沿池小径西端（世界 [x, z]，供 terrain-water / ouxiang 接通藕香榭方向的路）
    shorePathWest: pathPts ? pathPts[pathPts.length - 1] : null, bambooRailM: Math.round(railLen),
  };
  return J;
}
