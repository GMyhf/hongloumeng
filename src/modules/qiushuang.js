// qiushuang：秋爽斋（贾探春）。第四十回："探春素喜阔朗，这三间屋子并不曾隔断"；院中梧桐、芭蕉（"蕉下客"）；
// 前厅"晓翠堂"。阶段 0 体量，第 1 轮 xiaoxiang 代理（兼管秋爽斋）细化。
import { siteOf, newOut, finishOut, siteTest } from '../sites/common.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('qiushuang');
  const S = siteOf(engine, 'qiushuang', out);
  S.courtyard({
    x: 0, z: 0, w: 46, d: 38,
    main: { n: 3, bw: 4.4, depth: 9, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', porch: 1.6, platform: { height: 0.7, material: 'bluestone', steps: 'front' } },
    wings: { n: 3, bw: 3.0, depth: 5.6 },
    gate: 'chuihua', wall: 'white', slots: true, mainName: '秋爽斋', trees: ['wutong', 'wutong', 'wutong', 'wutong'],
  });
  const tris = finishOut(engine, out, 'qiushuang');
  console.log(`[qiushuang] ${out.stats.buildings} 座，${(tris / 1e3).toFixed(0)} k 三角形，${Math.round(performance.now() - t0)} ms`);
}

export async function test(engine) { return siteTest(engine, build, [9, 11]); }
