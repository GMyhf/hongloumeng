// yihong：怡红院（贾宝玉）；沁芳溪上的沁芳亭桥、蜂腰桥，滴翠池中的滴翠亭。
// 名物依据（详见各文件头）：
//  · 怡红院（src/sites/yihong/court.js）——第十七回"粉垣环护，绿柳周垂……两边都是游廊相接，院中点衬几块山石，
//    一边种着数本芭蕉；那一边乃是一棵西府海棠，其势若伞，丝垂翠缕，葩吐丹砂"；"满架蔷薇、宝相"；
//    第十八回元妃题"怡红快绿"；第二十六回"上面小小五间抱厦，一色雕镂新鲜花样隔扇……题道是'怡红快绿'"。
//  · 沁芳亭桥（src/sites/yihong/qinfang.js）——第十七回"白石为栏，环抱池沼，石桥三港，兽面衔吐。桥上有亭"，题"沁芳"。
//  · 蜂腰桥——第二十四、二十六回（沁芳溪上小石桥）。
//  · 滴翠亭（src/sites/yihong/dicui.js）——第二十七回"这亭子四面俱是游廊曲栏，盖在池中水上，四面雕镂槅子糊着纸"。
// 挂点（给其他模块）：specimen_tree（banana / crabapple / willow / peach / pine / huai / osmanthus）、rock、
//   plaque（"怡红快绿""沁芳""滴翠亭"）、vine（蔷薇架 host 'column'，架顶 host 'wall' horizontal，墙根 host 'wall'）、herb（fern）。
import { siteOf, newOut, finishOut, siteTest } from '../sites/common.js';
import { buildYihongCourt } from '../sites/yihong/court.js';
import { buildQinfang, buildFengyao } from '../sites/yihong/qinfang.js';
import { buildDicui } from '../sites/yihong/dicui.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('yihong');
  // ---- 怡红院
  const S = siteOf(engine, 'yihong', out);
  const court = buildYihongCourt(engine, S);
  // ---- 沁芳亭桥、蜂腰桥、滴翠亭
  buildQinfang(engine, out);
  buildFengyao(engine, out);
  buildDicui(engine, out);
  const tris = finishOut(engine, out, 'yihong');
  // ---- 后院水池水面（water 模块提供的小水面；没有 water 时略去）
  let poolTris = 0;
  const W = engine.registry.water;
  if (W && W.createPoolWater && court.pool) {
    try {
      const p = court.pool;
      const g = await W.createPoolWater({ shape: p.shape, level: p.level, depth: Math.max(0.4, p.depth), calm: 0.15, tint: [0.006, 0.022, 0.015], absorb: [2.0, 1.0, 1.5], reflect: false });
      g.name = 'yihong-pool';
      engine.add(g, { castShadow: false, receiveShadow: true });
      g.traverse((m) => { if (m.isMesh && m.geometry?.index) poolTris += m.geometry.index.count / 3; });
    } catch (e) { console.warn('[yihong] 后院水池水面创建失败：', e.message); }
  }
  console.log(`[yihong] ${out.stats.buildings} 座、桥 ${out.stats.bridges}，${((tris + poolTris) / 1e3).toFixed(0)} k 三角形，${Math.round(performance.now() - t0)} ms（怡红院 detail ${S.detail.toFixed(2)}）`);
}

export async function test(engine) { return siteTest(engine, build, [3, 2]); }
