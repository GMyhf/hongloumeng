// qiushuang：秋爽斋（贾探春）。归属：xiaoxiang（兼管秋爽斋）。内容在 src/sites/qiushuang/。
// 依据原著：第四十回"探春素喜阔朗，这三间屋子并不曾隔断"；前厅"晓翠堂"（"一齐来至秋爽斋，就在晓翠堂上调开桌案"）；
// 第三十七回宝玉道"这里梧桐芭蕉尽有"，探春号"蕉下客"——院中梧桐、芭蕉。
import { siteOf, newOut, finishOut, siteTest } from '../sites/common.js';
import { buildQiushuang } from '../sites/qiushuang/index.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('qiushuang');
  const S = siteOf(engine, 'qiushuang', out);
  const { stats } = await buildQiushuang(engine, S);
  const tris = finishOut(engine, out, 'qiushuang');
  console.log(`[qiushuang] ${out.stats.buildings} 座，${(tris / 1e3).toFixed(0)} k 三角形，花木挂点 ${stats.trees}，LOD ${S.lod}/${S.detail.toFixed(2)}，${Math.round(performance.now() - t0)} ms`);
}

export async function test(engine) { return siteTest(engine, build, [9, { pos: [126, 12, -14], target: [112, 2, -50], fov: 50 }]); }
