// 凹晶溪馆：主山山坳里近水的退居小馆，馆前临水平台（凭栏水轩），竹栏沿池岸相接。
// 第七十六回：湘云道"这山坡底下就是池沿，山凹里近水一个所在就是凹晶馆"；"原来凸碧山庄的退居，因洼而近水，故颜其额曰'凹晶溪馆'"；
// "二人遂一路……下了山坡，只一转弯就是池沿，沿上一带竹栏相接，直通着那边藕香榭的路径"；
// "可知当日盖这园子时就有学问。这山之高处，就叫凸碧；山之低洼近水处，就叫作凹晶……一上一下，一明一暗，一高一矮，一山一水"。
// 二人"便在两个湘妃竹墩上坐下……只见天上一轮皓月，池中一轮水月"。
// 名物：卷棚歇山灰瓦、绿柱、前檐槅扇（矮、暗）；馆台前沿直落池中、台明上湘妃竹栏凭栏临水（第 2 轮按 ref10 改，原为岸上馆 + 另伸水台）；
// 梧桐一株（ref10）、竹丛。
import * as ARCH from '../../arch-cn/index.js';
import { siteOf, bays, spanOf } from '../common.js';
import { heightAt, waterSDF } from '../../world/heightfield.js';
import { terrace, stair, bambooRail, lanternPole } from './util.js';
import * as L from '../../world/layout.js';

export function buildAojing(engine, out, X, reg) {
  const J = siteOf(engine, 'aojing', out);
  const bw = 3.4, depth = 6.0;
  const W = spanOf(bays(3, bw));
  const wat = (lx, lz) => { const [x, z] = J.w(lx, lz); return waterSDF(x, z); };
  // 第 2 轮（sites）：改为临水凭栏（ref10）——馆不再退进山坳、另伸一座水台，而是整座馆台前移到池沿：
  // 台明前沿伸进池中约 1 m（块石台帮直落池底），前檐外 1.3 m 的台明上一道湘妃竹栏，凭栏即是池水（"池中一轮水月"）。
  const hwP = W / 2 + 1.0, frontM = 1.3;
  let hz = 0;
  for (let lz = -6; lz < 16; lz += 0.25) {
    hz = lz;
    const zf = lz + depth / 2 + frontM;
    if (Math.max(wat(0, zf), wat(-hwP + 0.5, zf), wat(hwP - 0.5, zf)) <= -0.9) break;
  }
  const zB = hz - depth / 2 - 0.9, zF = hz + depth / 2 + frontM;
  const P0 = [-hwP, zB, hwP, zF];
  // 台面：取台内陆地 70% 分位 + 0.15，夹在 1.45–2.6 m（"一矮"：比凸碧低十几米；后檐一角的坡地埋在后墙下）
  const land = [];
  for (let lz = zB; lz <= zF; lz += 0.5) for (let lx = -hwP; lx <= hwP; lx += 0.75) { const [x, z] = J.w(lx, lz); if (waterSDF(x, z) > 0) land.push(heightAt(x, z)); }
  land.sort((a, b) => a - b);
  const q70 = land.length ? land[Math.floor(land.length * 0.7)] : 1.2;
  // 第 3 轮（sites）：terrain-water 在凹晶加了低平台（layout.PLATEAUS 名含"凹晶"，顶面约 1.5 m）时，馆台直接落在平台上，
  // 台面 = 平台 + 0.12，不再是 2.2 m 高的实心台基——水馆贴水（"因洼而近水"）；没有平台时退回原做法
  const PLA = (L.PLATEAUS || []).find((p) => p.name && p.name.includes('凹晶'));
  const top0 = PLA ? Math.min(2.0, Math.max(1.3, PLA.top + 0.12)) : Math.min(2.6, Math.max(1.45, q70 + 0.15));
  terrace(J, P0, top0, { tag: 'aojing-terrace', pave: 'paving', paveMargin: 0.45, blocks: X });
  J.hall(0, hz, 'S', {
    n: 3, bw, depth, columnHeight: 3.0, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', columnColor: 'green', lattice: 'green', porch: 1.1,
    doors: { front: 'doors', back: 'wall', sides: 'windows' }, platform: { height: 0.22, material: 'bluestone', steps: 'none' }, plaque: 'outer',
  }, { y: top0, slots: true, text: '凹晶溪馆', name: '凹晶溪馆' });
  // 凭栏：台明前沿与两侧前段（到前檐柱列）一道竹栏
  const r = 0.3, zCol = hz + depth / 2;
  const toW = ([lx, lz]) => { const [x, z] = J.w(lx, lz); return [x, top0, z]; };
  bambooRail(X, [[-hwP + r, zCol - 0.2], [-hwP + r, zF - r], [hwP - r, zF - r], [hwP - r, zCol - 0.2]].map(toW), { detail: J.detail });
  // 西侧石阶：馆台 → 沿池小径（台面高出西侧坡地时）
  const sz = zB + 1.6;
  const [gx, gzW] = J.w(-hwP - 2.2, sz);
  const gW = heightAt(gx, gzW);
  let stairFoot = [-hwP - 0.3, sz];
  if (top0 - gW > 0.25) {
    const run = Math.max(0.6, ((top0 - gW) / 0.16) * 0.3);
    stair(J, [-hwP + 0.02, sz], [-hwP - run, sz], top0, gW + 0.04, 1.8);
    stairFoot = [-hwP - run - 0.4, sz];
    engine.footprints.addRect(...J.w(-hwP - run / 2, sz), run / 2 + 0.3, 1.2, J.rotY, 'aojing-stair');
  }
  // 池岸竹栏：馆西沿池（岸上 waterSDF ≈ 1.3 处），西去直通藕香榭方向的小径
  const shoreAt = (lx) => { for (let lz = zF + 6; lz > zB - 12; lz -= 0.25) if (wat(lx, lz) > 1.3) return lz; return null; };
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
  const west = shoreRail(Array.from({ length: 15 }, (_, i) => stairFoot[0] - 1.2 - i * 1.7));
  let railLen = 0;
  for (const P of [west]) {
    if (P.length < 2) continue;
    bambooRail(X, P.map((p) => [p[0], p[1], p[2]]), { detail: J.detail });
    for (let i = 1; i < P.length; i++) railLen += Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]);
  }
  // 沿池小径（卵石）：竹栏内侧 1.2 m，西去；起点 = 西侧石阶脚
  let pathPts = null;
  if (west.length >= 3) {
    pathPts = west.map((p) => { const [x, z] = J.w(p[3], p[4] - 1.3); return [x, z]; });
    pathPts.unshift(J.w(...stairFoot));
    const g = ARCH.buildPavingPath(pathPts, { width: 1.3, style: 'pebble', heightAt: (x, z) => heightAt(x, z), lift: 0.04, curb: true });
    g.name = 'aojing-path';
    out.groups.push(g);
    engine.footprints.addPath(pathPts, 1.0, 'longcui-path');
  }
  // 第 3 轮（sites）：月夜灯位——馆台前沿两角各一根挑灯竹竿（灯挑向池面），沿池竹栏内侧每隔约 7 m 一根（灯挑向水），
  // 加上凹晶溪馆前檐两角的羊角灯（arch-cn 檐下灯位），镜头 13 的池岸才有几点暖光
  for (const sx of [-1, 1]) {
    const [x, z] = J.w(sx * (hwP - 0.55), zF - 0.55);
    lanternPole(X, engine, [x, top0, z], J.head('S'), { tag: '凹晶溪馆挑灯', site: 'aojing', height: 2.5 });
  }
  let poles = 2;
  for (let i = 1; i < west.length - 1; i += 4) {
    const p = west[i], q = west[i + 1];
    const [x, z] = J.w(p[3], p[4] - 0.35);
    // 竹栏外法线（指向水）：栏线切向的左/右里朝 +lz（局部朝池）的一侧
    const tx = q[0] - p[0], tz = q[2] - p[2];
    let nx = -tz, nz = tx;
    const [fx, fz] = J.w(p[3], p[4] + 1);
    if (nx * (fx - p[0]) + nz * (fz - p[2]) < 0) { nx = -nx; nz = -nz; }
    lanternPole(X, engine, [x, heightAt(x, z), z], (Math.atan2(nx, -nz) * 180) / Math.PI, { tag: '凹晶池岸挑灯', site: 'aojing' });
    poles++;
  }
  // 花木：馆东梧桐一株（ref10 馆右一株大梧桐）、馆西竹丛、山坡松、近水柳
  const trees = [[hwP + 2.0, zB + 1.2, 'wutong', 11.5], [-hwP - 2.5, zB - 0.5, 'bamboo', 7], [-hwP - 4.2, zB + 2.4, 'bamboo', 6.5], [-hwP - 1.5, zB - 3, 'bamboo', 7],
    [3, zB - 4.5, 'pine', 10], [hwP + 3, zB - 2.5, 'bai', 9]];
  for (const [lx, lz, sp, h] of trees) J.tree(lx, lz, sp, h);
  const wl = west.length > 6 ? west[6] : null;
  if (wl) J.tree(wl[3], wl[4] - 2.6, 'willow', 9);
  // 草丛：馆后山坡蕨、台脚两侧水边芦
  const herb = (lx, lz, kind, size) => { const [x, z] = J.w(lx, lz); (engine.slots.herb ||= []).push({ pos: [x, heightAt(x, z), z], size, tag: 'herb', kind, site: 'aojing' }); };
  herb(-hwP - 0.8, zB - 0.6, 'fern', 1.5); herb(hwP + 0.8, zB - 0.5, 'fern', 1.5); herb(-hwP - 1.4, zF - 0.6, 'reed', 1.8); herb(hwP + 1.4, zF - 0.2, 'reed', 1.6);
  const w = (lx, lz) => J.w(lx, lz);
  reg.aojing = {
    hall: [...w(0, hz)], floor: top0 + 0.22, terraceTop: top0, platformTop: top0, piers: 0, platform: [w(-hwP, zCol), w(hwP, zF)],
    // 蹬道终点（世界 [x, z]）：馆台东侧后段（台前已临水）
    trailEnd: w(hwP + 0.9, zB + 1.4), trailEndY: top0, lanternPoles: poles, onPlateau: !!PLA,
    // 沿池小径西端（世界 [x, z]，供 terrain-water / ouxiang 接通藕香榭方向的路）
    shorePathWest: pathPts ? pathPts[pathPts.length - 1] : null, bambooRailM: Math.round(railLen),
  };
  return J;
}
