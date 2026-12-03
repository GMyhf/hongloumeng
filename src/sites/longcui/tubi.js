// 凸碧山庄（凸碧堂）：主山高脊上的厅，前有月台石栏可眺望。
// 第七十六回："凸碧山庄"在山之高脊——"贾母因说：'赏月在山上最好。'因命在那山脊上的大厅上去"；
// 黛玉湘云"这山上赏月虽好"，转下山坡即凹晶馆。第七十五回：月台上"焚着斗香，秉着风烛"。
// 名物：歇山灰瓦、苏式彩画、朱柱、前檐全槅扇（"一明一暗"之明、"一高一矮"之高）；台基虎皮石挡土、青石压面；松柏（ART_BIBLE）。
// 山顶处理：CSite 的 y0 取范围内 85% 分位，山顶尖处会被地形顶穿——第 2 轮起落在 terrain-water 的山顶平台
// （layout.PLATEAUS '凸碧山顶'）上；没有平台时在锚点附近按"高而平"搜山脊。厅下台基顶面 = 占地内最高地面，
// 前面月台随山脊略低一级（平台上即同高），四周块石挡土、培土只露 0.5 m。
import { siteOf, bays, spanOf } from '../common.js';
import { findPad, rectStats, terrace, stoneRail, stair, toLocal } from './util.js';
import * as L from '../../world/layout.js';
import { ground as heightAt, treeAt } from './util.js';

export function buildTubi(engine, out, X, reg) {
  const T = siteOf(engine, 'tubi', out);
  const bw = 4.2, depth = 7.2;
  const W = spanOf(bays(3, bw));
  // 山脊：第 2 轮 terrain-water 在主山顶削出山顶平台（layout.PLATEAUS '凸碧山顶'）——厅 + 月台（共进深约 17 m）居中落在平台上，
  // 台基顶面 ≈ 平台面，不再"浮在"挡土台上；没有平台时退回锚点 24 m 内找"高且平"处（第 1 轮做法）
  const PL = (L.PLATEAUS || []).find((p) => p.name && p.name.includes('凸碧'));
  let hx, hz;
  if (PL) {
    const [lx, lz] = toLocal(T, PL.c[0], PL.c[1]);
    hx = lx; hz = lz - 3.9;                         // 厅台 zB = hz − 4.6，月台前沿 = hz + 12.4 → 两者合起来以平台中心为心
  } else {
    const pad = findPad(T, { radius: 24, hw: W / 2 + 1, hd: depth / 2 + 1, wHigh: 1.0, wDist: 0.02 });
    hx = pad.lx; hz = pad.lz;
  }
  // 厅的台基（挡土台）
  const hwP = W / 2 + 1.0, zB = hz - depth / 2 - 1.0, zF = hz + depth / 2 + 2.3;
  const P0 = [hx - hwP, zB, hx + hwP, zF];
  const s0 = rectStats(T, ...P0, 0.6);
  const top0 = s0.max + 0.06;
  // 月台：顺山脊向前（局部 +z），比台基低一级（地形允许时）
  const D = 6.5, hwM = Math.min(hwP - 0.7, 5.8);
  const P1 = [hx - hwM, zF, hx + hwM, zF + D];
  const s1 = rectStats(T, ...P1, 0.6);
  let top1 = Math.max(s1.max + 0.06, top0 - 1.0);
  if (top1 > top0 - 0.3) top1 = top0;
  // 培土：台帮只露 0.5 m（第 1 轮 1.1 m，镜头 10 里读成厅浮在一座块石台上）
  const fill = { expose: 0.5, slope: 0.55, minGround: Math.min(s0.min, s1.min) };
  terrace(T, P0, top0, { tag: 'tubi-terrace', blocks: X, sides: 'NEW', fill });
  terrace(T, P1, top1, { tag: 'tubi-terrace', pave: true, blocks: X, sides: 'ESW', fill: { ...fill, expose: 0.45 } });
  // 台基前沿（月台两侧露出的两段）也砌块石面
  for (const [a, b] of [[hx - hwP, hx - hwM], [hx + hwM, hx + hwP]]) terrace(T, [a, zF - 0.01, b, zF + 0.01], top0, { fp: false, blocks: X, sides: 'S' });
  if (top1 < top0) stair(T, [hx, zF + 0.02], [hx, zF + Math.max(1.0, (top0 - top1) / 0.16 * 0.3)], top0, top1, 4.2);
  // 厅：前檐全槅扇（明），后檐槛窗
  T.hall(hx, hz, 'S', {
    n: 3, bw, depth, columnHeight: 3.6, roof: 'xieshan', tiles: 'grey', painting: 'suzhi', columnColor: 'red', porch: 1.4,
    doors: { front: 'doors', back: 'windows', sides: 'windows' }, platform: { height: 0.45, material: 'bluestone', steps: 'front' }, plaque: 'outer',
  }, { y: top0, slots: true, text: '凸碧山庄', name: '凸碧山庄' });
  // 月台石栏：左、前、右三面；左（西）侧靠台基处留口下山（接凹晶馆蹬道）
  const zr = zF + D - 0.3, xr = hwM - 0.3;
  const gapZ = zF + 2.4;
  // 前面正中留口：下山接园路（terrain-water 的凸碧路口）
  stoneRail(T, [[hx - xr, gapZ], [hx - xr, zr], [hx - 1.3, zr]], top1);
  stoneRail(T, [[hx + 1.3, zr], [hx + xr, zr], [hx + xr, zF + 0.35]], top1);
  // 台基两侧与后沿也加一道矮栏（台基高出山脊时）
  if (top0 - s0.min > 1.6) {
    stoneRail(T, [[hx - hwP + 0.3, zF - 0.4], [hx - hwP + 0.3, zB + 0.3], [hx + hwP - 0.3, zB + 0.3], [hx + hwP - 0.3, zF - 0.4]], top0, { height: 0.75 });
  }
  // 挡土墙脚：黄石叠石（rockery 消费）与藤萝（flora 消费）
  const wallFaces = [
    { a: [hx - hwP, zB], b: [hx - hwP, zF], face: 'W', top: top0 },
    { a: [hx + hwP, zB], b: [hx + hwP, zF], face: 'E', top: top0 },
    { a: [hx - hwM, zF], b: [hx - hwM, zF + D], face: 'W', top: top1 },
    { a: [hx + hwM, zF], b: [hx + hwM, zF + D], face: 'E', top: top1 },
    { a: [hx - hwM, zF + D], b: [hx + hwM, zF + D], face: 'S', top: top1 },
  ];
  let vines = 0, rocks = 0;
  for (const f of wallFaces) {
    const mx = (f.a[0] + f.b[0]) / 2, mz = (f.a[1] + f.b[1]) / 2;
    const out1 = f.face === 'W' ? [-1, 0] : f.face === 'E' ? [1, 0] : [0, 1];
    const len = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
    for (const t of [0.25, 0.7]) {
      const lx = f.a[0] + (f.b[0] - f.a[0]) * t + out1[0] * 0.15, lz = f.a[1] + (f.b[1] - f.a[1]) * t + out1[1] * 0.15;
      const [x, z] = T.w(lx, lz);
      const g = heightAt(x, z);
      const hgt = f.top - g;
      if (hgt < 0.8) continue;
      (engine.slots.vine ||= []).push({ pos: [x, g, z], facing: T.head(f.face), size: [len * 0.35, hgt], tag: 'vine', host: 'wall', site: 'tubi' });
      vines++;
    }
    const [x, z] = T.w(mx + out1[0] * 1.8, mz + out1[1] * 1.8);
    const g = heightAt(x, z);
    if (f.top - g > 1.8) { T.slot('rock', mx + out1[0] * 1.8, mz + out1[1] * 1.8, { kind: 'yellow', size: Math.min(2.6, (f.top - g) * 0.6), tag: 'rock', y: g }); rocks++; }
  }
  // 松柏：山脊两侧与厅后
  const trees = [
    [hx - hwP - 3.5, hz - 2, 'pine', 12], [hx + hwP + 3.2, hz - 4, 'pine', 11], [hx - 3, zB - 3.5, 'bai', 10],
    [hx + 5, zB - 4.2, 'pine', 12.5], [hx + hwM + 4.5, zF - 2.5, 'bai', 9], [hx - hwM - 3.5, zF + D + 1, 'pine', 10.5],
  ];
  for (const [lx, lz, sp, h] of trees) treeAt(T, lx, lz, sp, h);
  // 草丛（山石间的蕨与香草）
  for (const [lx, lz, k] of [[hx - hwP - 1.5, zF + 2, 'fern'], [hx + hwP + 1.6, zB + 1, 'fern'], [hx + hwM + 1.4, zF + D - 0.5, 'fragrant']]) {
    const [x, z] = T.w(lx, lz);
    (engine.slots.herb ||= []).push({ pos: [x, heightAt(x, z), z], size: 1.6, tag: 'herb', kind: k, site: 'tubi' });
  }
  const w = (lx, lz) => T.w(lx, lz);
  reg.tubi = {
    hall: [...w(hx, hz)], floor: top0 + 0.45, terraceTop: top0, moonTerraceTop: top1,
    // 蹬道起点（世界 [x, z]）：西侧下山去凹晶馆；东侧沿山脊去嘉荫堂
    trailWest: w(hx - hwM - 0.9, (zF + gapZ) / 2 + 0.2), trailWestY: top1,
    trailEast: w(hx + hwP + 0.9, (zB + zF) / 2), trailEastY: top0,
    trailSouth: w(hx, zF + D + 0.7), trailSouthY: top1,
    vines, rocks, groundRange: [s0.min, s0.max],
  };
  return T;
}
