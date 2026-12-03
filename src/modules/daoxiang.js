// daoxiang：稻香村（李纨）。第十七回："一带黄泥筑就矮墙，墙头皆用稻茎掩护。有几百株杏花，如喷火蒸霞一般。
// 里面数楹茅屋。外面却是桑、榆、槿、柘，各色树稚新条，随其曲折，编就两溜青篱。篱外山坡之下，有一土井，
// 旁有桔槔辘轳之属。下面分畦列亩，佳蔬菜花，漫然无际"；酒幌"杏帘在望"。
// 阶段 0 体量：灰瓦卷棚悬山 + 低矮青砖墙代替。第 1 轮 hengwu 代理（兼管稻香村）做茅草屋面、黄泥墙、青篱、
// 土井桔槔、菜畦（与 flora 配合）。
import { siteOf, newOut, finishOut, siteTest } from '../sites/common.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('daoxiang');
  const S = siteOf(engine, 'daoxiang', out);
  const c = S.courtyard({
    x: 0, z: -2, w: 44, d: 34,
    main: { n: 5, bw: 3.2, depth: 6.5, roof: 'juanpeng_xuanshan', tiles: 'grey', painting: 'plain', porch: 0, platform: { height: 0.3, material: 'brick', steps: 'front' } },
    wings: { n: 3, bw: 3.0, depth: 5, roof: 'juanpeng_xuanshan', painting: 'plain', platform: { height: 0.25, material: 'brick', steps: 'front' } },
    gate: 'none', wall: 'grey', wallOpts: { height: 1.6 }, slots: true, mainName: '杏帘在望', trees: ['peach', 'peach', 'peach', 'peach'],
  });
  // 几百株杏花：院外成片
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + 0.3, r = 22 + (i % 4) * 3;
    S.tree(Math.cos(a) * r, -2 + Math.sin(a) * r * 0.8, 'peach', 0.85 + (i % 5) * 0.06);
  }
  void c;
  const tris = finishOut(engine, out, 'daoxiang');
  console.log(`[daoxiang] ${out.stats.buildings} 座，${(tris / 1e3).toFixed(0)} k 三角形，${Math.round(performance.now() - t0)} ms`);
}

export async function test(engine) { return siteTest(engine, build, [6, 11]); }
