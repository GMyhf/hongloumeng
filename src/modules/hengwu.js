// hengwu：蘅芜苑（薛宝钗）。第十七回："忽见柳阴中又露出一个折带朱栏板桥来…只见一所清凉瓦舍，一色水磨砖墙，
// 清瓦花堵"；"步入门时，忽迎面突出插天的大玲珑山石来，四面群绕各式石块，竟把里面所有房屋悉皆遮住，
// 而且一株花木也无，只见许多异草…"；"两边俱是超手游廊"；匾"蘅芷清芬"。
// 阶段 0 体量，第 1 轮 hengwu 代理细化（异草藤萝、水磨砖墙、折带朱栏板桥）。
import { siteOf, newOut, finishOut, siteTest } from '../sites/common.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('hengwu');
  const S = siteOf(engine, 'hengwu', out);
  const c = S.courtyard({
    x: 0, z: 0, w: 52, d: 40,
    main: { n: 5, bw: 3.6, depth: 8.5, roof: 'juanpeng_yingshan', tiles: 'grey', painting: 'plain', porch: 1.4, platform: { height: 0.6, material: 'bluestone', steps: 'front' } },
    wings: false, gate: 'hall', gateSpec: { n: 3, bw: 3.4, roof: 'juanpeng_yingshan', tiles: 'grey', painting: 'plain' },
    wall: 'grey', pave: 'full', slots: true, mainName: '蘅芷清芬', trees: [],
  });
  // 超手游廊：正房两山接出，沿东西院墙到门
  S.corridor([[-12, c.mz], [-22, c.mz], [-22, c.gz - 3]], { seats: 'inner', wall: 'outer' });
  S.corridor([[12, c.mz], [22, c.mz], [22, c.gz - 3]], { seats: 'inner', wall: 'outer' });
  // 插天的大玲珑山石（迎门），四面群绕各式石块
  S.rock(0, c.gz - 7, 5.5, 'group');
  S.rock(-6, c.gz - 9, 2.2, 'lump');
  S.rock(6.5, c.gz - 8, 2.4, 'lump');
  const tris = finishOut(engine, out, 'hengwu');
  console.log(`[hengwu] ${out.stats.buildings} 座，${(tris / 1e3).toFixed(0)} k 三角形，${Math.round(performance.now() - t0)} ms`);
}

export async function test(engine) { return siteTest(engine, build, [5, 11]); }
