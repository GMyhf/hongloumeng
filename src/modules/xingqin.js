// xingqin：省亲别墅（正殿"顾恩思义"、玉石牌坊"天仙宝境"、大观楼、东飞楼"缀锦阁"、西飞楼"含芳阁"）。
// 第十七、十八回：正殿"崇阁巍峨，层楼高起，面面琳宫合抱，迢迢复道萦纡"；殿前玉石牌坊，上面龙蟠螭护，玲珑凿就。
// 园中唯一用黄琉璃、斗栱、和玺彩画的建筑群（皇家规制）。阶段 0 体量，第 1 轮 xingqin 代理细化（复道、月台陈设、匾联）。
import * as ARCH from '../arch-cn/index.js';
import { heightAt } from '../world/heightfield.js';
import { siteOf, newOut, finishOut, siteTest } from '../sites/common.js';

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('xingqin');
  const S = siteOf(engine, 'xingqin', out);
  // 正殿院落：七间歇山黄琉璃、五踩斗栱、和玺；东西配殿；前为宫门（门殿）；红墙
  const c = S.courtyard({
    x: 0, z: 8, w: 84, d: 52,
    main: { n: 7, bw: 4.6, depth: 14, roof: 'xieshan', tiles: 'yellow', dougong: 'wucai', painting: 'hexi', platform: { height: 1.4, material: 'marble', balustrade: true, steps: 'front' } },
    wings: { n: 5, bw: 3.6, depth: 8, roof: 'xieshan', tiles: 'yellow_green_edge', dougong: 'sandou', painting: 'xuanzi', platform: { height: 0.8, material: 'marble', steps: 'front' } },
    gate: 'hall', gateSpec: { n: 3, bw: 4.4, roof: 'xieshan', tiles: 'yellow', dougong: 'sandou', painting: 'xuanzi' },
    wall: 'red', pave: 'full', slots: true, mainName: '顾恩思义', trees: ['pine', 'pine', 'baipi', 'baipi'],
  });
  // 大观楼（正殿之后）与东西飞楼
  S.tower(0, -30, 'S', { storeys: 2, bays: [4.4, 4.0, 3.6], depth: 11, roof: 'xieshan', tiles: 'yellow', dougong: 'sandou', painting: 'hexi', platform: { height: 1.0, material: 'marble', balustrade: true, steps: 'front' } }, { slots: true, text: '大观楼', name: '大观楼' });
  S.tower(-27, -30, 'E', { storeys: 2, n: 3, bw: 3.6, depth: 8, roof: 'xieshan', tiles: 'yellow_green_edge', dougong: 'sandou', painting: 'xuanzi' }, { slots: true, text: '缀锦阁', name: '缀锦阁' });
  S.tower(27, -30, 'W', { storeys: 2, n: 3, bw: 3.6, depth: 8, roof: 'xieshan', tiles: 'yellow_green_edge', dougong: 'sandou', painting: 'xuanzi' }, { slots: true, text: '含芳阁', name: '含芳阁' });
  // 玉石牌坊"天仙宝境"（院门外，宫门与沁芳溪之间）
  const P = siteOf(engine, 'paifang', out);
  const pf = ARCH.buildPaifang({ bays: 3, width: 4.6, sideWidth: 3.4, height: 6.0, tiles: 'yellow', painting: 'hexi', material: 'stone', rng: engine.rng('xingqin-paifang') });
  ARCH.placeOnSite(engine, pf, [P.cx, heightAt(P.cx, P.cz), P.cz], 180);
  pf.name = '天仙宝境';
  out.groups.push(pf);
  // 宫门 → 牌坊 → 南面的白石甬路
  const [gx, gz] = S.w(0, c.gz + 3);
  out.groups.push(ARCH.buildPavingPath([[gx, gz], [P.cx, P.cz + 6], [P.cx, P.cz + 16]], { width: 5, style: 'slab', heightAt, detail: S.detail }));
  const tris = finishOut(engine, out, 'xingqin');
  console.log(`[xingqin] ${out.stats.buildings} 座，${(tris / 1e3).toFixed(0)} k 三角形，${Math.round(performance.now() - t0)} ms`);
}

export async function test(engine) { return siteTest(engine, build, [7, 11]); }
