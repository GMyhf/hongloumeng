// longcui：栊翠庵（妙玉，红梅）、凸碧山庄（主山高脊，中秋赏月）、凹晶溪馆（山坳临池）、嘉荫堂（主山东坡）、主山蹬道。
// 第七十六回："凸碧山庄"在山之高脊，"凹晶溪馆"在山之凹里近水；"这山之高处，就叫凸碧；山之低洼近水处，就叫作凹晶……
//   一上一下，一明一暗，一高一矮，一山一水"；"下了山坡，只一转弯就是池沿，沿上一带竹栏相接，直通着那边藕香榭的路径"。
// 第七十五回：嘉荫堂前月台上焚斗香；第四十一、四十九、五十回：栊翠庵、耳房、十数株红梅。
// 各景区的原文依据与名物写在 src/sites/longcui/*.js 文件头。本文件只做组织、统计与 registry。
//
// 对外（engine.registry.longcui）：
//   tubi / aojing / jiayin / an：各建筑世界坐标与台面高（floor、terraceTop…）、蹬道端点；
//   trails：[{ name, from, to, steps, length, ends:[[x,y,z],[x,y,z]] }]（主山蹬道，占地 tag 'longcui-trail'）；
//   plum：{ bloom（雪景开关：URL ?snow=1 或 ?scheme=snow 时 true）, color（线性 RGB 红梅色）, count, slots（specimen_tree 挂点引用） }。
// 挂点：specimen_tree（松、柏、槐、榆、梧桐、竹、柳、梅 plum——梅挂点带 bloom:'red'）、vine（挡土墙藤萝 host 'wall'）、
//   herb（fern / fragrant / reed）、rock（kind 'yellow' 台基脚下黄石堆）、plaque（凸碧山庄、凹晶溪馆、嘉荫堂、栊翠庵）。
import { newOut, finishOut, siteTest } from '../sites/common.js';
import { Extra, resetFills, buildFillMeshes } from '../sites/longcui/util.js';
import { buildAn } from '../sites/longcui/an.js';
import { buildTubi } from '../sites/longcui/tubi.js';
import { buildAojing } from '../sites/longcui/aojing.js';
import { buildJiayin } from '../sites/longcui/jiayin.js';
import { buildTrails } from '../sites/longcui/trails.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('longcui');
  const X = new Extra();
  const reg = (engine.registry.longcui = {});
  resetFills();
  buildAn(engine, out, reg);
  buildTubi(engine, out, X, reg);
  buildAojing(engine, out, X, reg);
  buildJiayin(engine, out, X, reg);
  buildTrails(engine, X, reg);
  reg.fillTris = buildFillMeshes(X);
  const tris = finishOut(engine, out, 'longcui');
  const xt = X.flush(engine, 'longcui');
  const ms = Math.round(performance.now() - t0);
  reg.stats = { buildings: out.stats.buildings, tris: tris + xt, ms };
  const tr = (reg.trails || []).map((t) => `${t.name} ${t.length}m/${t.steps}级`).join('，');
  console.log(`[longcui] ${out.stats.buildings} 座，${((tris + xt) / 1e3).toFixed(0)} k 三角形（蹬道竹栏 ${(xt / 1e3).toFixed(1)} k），${ms} ms；` +
    `凸碧台面 ${reg.tubi.terraceTop.toFixed(1)} m、凹晶台面 ${reg.aojing.terraceTop.toFixed(1)}/${reg.aojing.platformTop.toFixed(1)} m、嘉荫台面 ${reg.jiayin.terraceTop.toFixed(1)} m；蹬道 ${tr}`);
  const f = (p) => `(${p[0].toFixed(1)}, ${p[1].toFixed(1)})`;
  console.log(`[longcui] 位置：凸碧山庄 ${f(reg.tubi.hall)}、凹晶溪馆 ${f(reg.aojing.hall)}、嘉荫堂 ${f(reg.jiayin.hall)}、栊翠庵山门 ${f(reg.an.gate)}；培土 ${reg.fillTris} 三角形`);
}

export async function test(engine) { return siteTest(engine, build, [10, 11]); }
