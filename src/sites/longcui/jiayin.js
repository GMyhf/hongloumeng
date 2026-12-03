// 嘉荫堂：主山东坡上的堂，大树浓荫。
// 第七十五回：中秋夜"贾母带领众人……至园中……嘉荫堂前月台上焚着斗香，秉着风烛，陈献着瓜饼及各色果品"；
// 第七十六回："贾母因说：'赏月在山上最好。'……贾母且在嘉荫堂中吃茶少歇"，随后上山到凸碧山庄。
// 名物：五间歇山灰瓦、苏式彩画、朱柱；前有月台（石栏）；"嘉荫"——堂前后槐、榆大树浓荫（ART_BIBLE）。
// 选址：锚点 16 m 内找坡上较平处（不追最高）；台基顶面取占地 92% 分位（后檐上坡一侧个别高点埋在后墙里）。
import { siteOf, bays, spanOf } from '../common.js';
import { findPad, rectStats, terrace, stoneRail, stair } from './util.js';
import { ground as heightAt, treeAt } from './util.js';

export function buildJiayin(engine, out, X, reg) {
  const H = siteOf(engine, 'jiayin', out);
  const bw = 3.6, depth = 8;
  const W = spanOf(bays(5, bw));
  const pad = findPad(H, { radius: 16, hw: W / 2 + 1, hd: depth / 2 + 2, wHigh: 0.5, wDist: 0.05 });
  const hx = pad.lx, hz = pad.lz;
  const hwP = W / 2 + 1.3, zB = hz - depth / 2 - 1.3, zF = hz + depth / 2 + 2.4;
  const P0 = [hx - hwP, zB, hx + hwP, zF];
  const s0 = rectStats(H, ...P0, 0.6);
  const top0 = s0.q(0.92) + 0.08;
  // 月台
  const D = 6.5, hwM = 6.8;
  const P1 = [hx - hwM, zF, hx + hwM, zF + D];
  const s1 = rectStats(H, ...P1, 0.6);
  let top1 = Math.max(s1.max + 0.06, top0 - 0.75);
  if (top1 > top0 - 0.3) top1 = top0;
  const fill = { expose: 1.0, slope: 0.6, minGround: Math.min(s0.min, s1.min) };
  terrace(H, P0, top0, { tag: 'jiayin-terrace', blocks: X, sides: 'NEW', fill });
  terrace(H, P1, top1, { tag: 'jiayin-terrace', pave: true, blocks: X, sides: 'ESW', fill: { ...fill, expose: 0.8 } });
  for (const [a, b] of [[hx - hwP, hx - hwM], [hx + hwM, hx + hwP]]) terrace(H, [a, zF - 0.01, b, zF + 0.01], top0, { fp: false, blocks: X, sides: 'S' });
  if (top1 < top0) stair(H, [hx, zF + 0.02], [hx, zF + 1.4], top0, top1, 4.6);
  H.hall(hx, hz, 'S', {
    n: 5, bw, depth, columnHeight: 3.7, roof: 'xieshan', tiles: 'grey', painting: 'suzhi', columnColor: 'red', porch: 1.5,
    doors: { front: 'mixed', back: 'windows', sides: 'wall' }, platform: { height: 0.5, material: 'bluestone', steps: 'front' }, plaque: 'outer',
  }, { y: top0, slots: true, text: '嘉荫堂', name: '嘉荫堂' });
  // 月台石栏（前面正中留口下台阶）
  const xr = hwM - 0.3, zr = zF + D - 0.3;
  stoneRail(H, [[hx - xr, zF + 0.3], [hx - xr, zr], [hx - 1.6, zr]], top1);
  stoneRail(H, [[hx + 1.6, zr], [hx + xr, zr], [hx + xr, zF + 0.3]], top1);
  // 月台下的踏跺（落到坡上的地面）
  const [fx, fz] = H.w(hx, zF + D + 1.6);
  const gF = heightAt(fx, fz);
  if (top1 - gF > 0.3) stair(H, [hx, zF + D - 0.02], [hx, zF + D + Math.min(4.5, (top1 - gF) / 0.16 * 0.3)], top1, gF + 0.05, 3.0);
  // 大树浓荫：槐、榆
  // 第 2 轮（sites）：嘉荫堂原先被月台前两株 16–17 m 的大槐挡住大半（镜头 7/9/11 都从南面看）——
  // 大树移到两山外侧与堂后（"浓荫"从后、从侧罩下来），月台正前不种；东南一株退到月台外 9 m，树冠不压堂的正立面。
  const trees = [
    [hx - hwP - 5.0, hz + 0.5, 'huai', 16], [hx + hwP + 5.2, hz - 0.5, 'huai', 15.5], [hx - hwP - 3.8, zB - 2.5, 'elm', 15],
    [hx + hwP + 3.6, zB - 3.0, 'elm', 14.5], [hx - 5, zB - 5.0, 'huai', 16], [hx + 6, zB - 4.5, 'elm', 14.5], [hx + hwM + 9.5, zF + D + 3, 'huai', 13],
  ];
  for (const [lx, lz, sp, h] of trees) treeAt(H, lx, lz, sp, h);
  // 挡土墙藤萝（前面与两侧高出地面处）
  for (const [lx, lz, face, top] of [[hx - hwM, zF + D / 2, 'W', top1], [hx + hwM, zF + D / 2, 'E', top1], [hx - 3.5, zF + D, 'S', top1], [hx + 3.5, zF + D, 'S', top1], [hx - hwP, hz, 'W', top0], [hx + hwP, hz, 'E', top0]]) {
    // 挂点贴在挡土块石面外皮（块石外探约 0.15–0.3 m），不在墙中线
    const on = { W: [-0.25, 0], E: [0.25, 0], S: [0, 0.25] }[face];
    const [x, z] = H.w(lx + on[0], lz + on[1]);
    const g = heightAt(x, z);
    if (top - g < 0.8) continue;
    (engine.slots.vine ||= []).push({ pos: [x, g, z], facing: H.head(face), size: [2.6, top - g], tag: 'vine', host: 'wall', site: 'jiayin' });
  }
  const w = (lx, lz) => H.w(lx, lz);
  reg.jiayin = {
    hall: [...w(hx, hz)], floor: top0 + 0.5, terraceTop: top0, moonTerraceTop: top1,
    trailWest: w(hx - hwP - 0.9, (zB + zF) / 2), trailWestY: top0,
    trailSouth: w(hx, zF + D + Math.min(4.5, Math.max(0.6, (top1 - gF) / 0.16 * 0.3)) + 0.4), trailSouthY: gF,
  };
  return H;
}
