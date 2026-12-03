// longcui：栊翠庵（妙玉，红梅）、凸碧山庄（主山顶，中秋赏月）、凹晶溪馆（山脚临池）、嘉荫堂（主山东坡）。
// 第七十六回："凸碧山庄"在山之高脊，"凹晶溪馆"在山之凹里近水；二者"一上一下，一明一暗，一高一矮，一山一水"。
// 阶段 0 体量，第 1 轮 longcui 代理细化（山门殿宇、红梅、山路蹬道）。
import { siteOf, newOut, finishOut, siteTest } from '../sites/common.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('longcui');
  // ---- 栊翠庵：山门 + 正殿（歇山灰瓦旋子）+ 东西配房，红墙
  const A = siteOf(engine, 'longcui', out);
  A.courtyard({
    x: 0, z: 0, w: 44, d: 40,
    main: { n: 3, bw: 4.2, depth: 9, roof: 'xieshan', tiles: 'grey', painting: 'xuanzi', dougong: 'sandou', platform: { height: 0.8, material: 'bluestone', steps: 'front' } },
    wings: { n: 3, bw: 3.2, depth: 6, painting: 'xuanzi' },
    gate: 'hall', gateSpec: { n: 1, bw: 4.0, roof: 'xieshan', tiles: 'grey', painting: 'xuanzi' },
    wall: 'red', pave: 'full', slots: true, mainName: '栊翠庵', trees: ['peach', 'peach', 'peach', 'peach'],
  });
  // ---- 凸碧山庄：山顶敞轩（地坪取山顶）
  const T = siteOf(engine, 'tubi', out);
  T.hall(0, 0, 'S', { n: 3, bw: 4.0, depth: 8, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', porch: 1.4, platform: { height: 0.9, material: 'bluestone', steps: 'front' } }, { slots: true, text: '凸碧山庄', name: '凸碧山庄' });
  // ---- 凹晶溪馆：山脚临池卷棚
  const J = siteOf(engine, 'aojing', out);
  J.hall(0, 0, 'S', { n: 3, bw: 3.4, depth: 6, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', columnColor: 'green', porch: 1.2, platform: { height: 0.6, material: 'bluestone', steps: 'front' } }, { slots: true, text: '凹晶溪馆', name: '凹晶溪馆' });
  // ---- 嘉荫堂
  const H = siteOf(engine, 'jiayin', out);
  H.hall(0, 0, 'S', { n: 5, bw: 3.6, depth: 8, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', platform: { height: 0.8, material: 'bluestone', steps: 'front' } }, { slots: true, text: '嘉荫堂', name: '嘉荫堂' });
  const tris = finishOut(engine, out, 'longcui');
  console.log(`[longcui] ${out.stats.buildings} 座，${(tris / 1e3).toFixed(0)} k 三角形，${Math.round(performance.now() - t0)} ms`);
}

export async function test(engine) { return siteTest(engine, build, [10, 11]); }
