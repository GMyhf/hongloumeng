// 秋爽斋（贾探春）院落。归属：xiaoxiang（兼管秋爽斋）。
// 依据原著：
//  · 第四十回："探春素喜阔朗，这三间屋子并不曾隔断。当地放着一张花梨大理石大案"；
//    "一齐来至秋爽斋，就在晓翠堂上调开桌案"——晓翠堂是秋爽斋的前厅（宴客处）。
//  · 第三十七回"秋爽斋偶结海棠社"：宝玉道"这里梧桐芭蕉尽有"；探春"我最喜芭蕉，就称'蕉下客'罢"——院中梧桐、芭蕉。
// 局部坐标（siteOf）：原点 = SITES.qiushuang.center，+z = 院门方向（朝南），+x = 东。
//
// 布局（比潇湘馆开敞，院中不种竹、不密植）：粉墙 46 × 40 m，南墙正中垂花门；
// 前院（甬路两侧梧桐、芭蕉）→ 前厅晓翠堂（三间卷棚歇山，前后槅扇可穿行）→ 两侧抄手游廊 →
// 内院（方砖十字甬路，梧桐一对、芭蕉丛）→ 正房秋爽斋三间（面阔大、不隔断，歇山灰瓦，朱柱）。
// 院东、院西在游廊之外各留一片草地：东侧大梧桐一株、山石一块。
import { heightAt } from '../../world/heightfield.js';
import { linkGate } from '../gate/link.js';
import { publishSlots } from '../../arch-cn/site.js';

export async function buildQiushuang(engine, S) {
  const HW = 23, ZF = 20, ZB = -20;
  const stats = {};
  // 院内地面只登记占地：随机植被不进院（院中只有挂点种的梧桐芭蕉）——"阔朗"
  S.clear(-HW + 0.6, ZB + 0.6, HW - 0.6, ZF - 0.6);

  // ------------------------------------------------------------ 正房：秋爽斋，三间不曾隔断
  const MZ = -13.2;
  const main = S.hall(0, MZ, 'S', {
    bays: [4.8, 4.4], depth: 7.6, columnHeight: 3.9, porch: 1.5,
    roof: 'xieshan', tiles: 'grey', painting: 'suzhi', columnColor: 'red',
    doors: { front: 'mixed', back: 'windows', sides: 'windows' }, plaque: 'outer',
    platform: { height: 0.75, material: 'bluestone', steps: 'front' },
  }, { slots: true, text: '秋爽斋', name: '秋爽斋' });
  const mFP = main.userData.footprint || { hw: 8, hd: 5 };

  // ------------------------------------------------------------ 前厅：晓翠堂（穿堂，前后槅扇）
  const XZ = 7.4;
  const front = S.hall(0, XZ, 'S', {
    bays: [4.0, 3.6], depth: 6.0, columnHeight: 3.0, porch: 1.1,
    roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', columnColor: 'green', lattice: 'green',
    doors: { front: 'doors', back: 'doors', sides: 'windows' }, plaque: 'outer',
    platform: { height: 0.4, material: 'bluestone', steps: 'both' },
  }, { slots: true, text: '晓翠堂', name: '晓翠堂' });
  const fFP = front.userData.footprint || { hw: 7, hd: 4.5 };

  // ------------------------------------------------------------ 抄手游廊：晓翠堂后檐两端 → 秋爽斋两山
  const cx = 10.2;
  const zA = XZ - fFP.hd + 1.2, zB = MZ + 0.6;
  for (const s of [-1, 1]) {
    publishSlots(S.engine, S.corridor([[s * (fFP.hw - 0.6), zA], [s * cx, zA], [s * cx, zB], [s * (mFP.hw - 0.4), zB]], { width: 2.4, height: 2.7, bay: 3.0, columnColor: 'green', seats: 'inner', guaLuoPattern: s > 0 ? 'bujin' : 'deng' }));   // r3：发布廊下灯位
  }

  // ------------------------------------------------------------ 院墙、院门
  S.wall([[-1.9, ZF], [-HW, ZF], [-HW, ZB], [HW, ZB], [HW, ZF], [1.9, ZF]], 'white', {
    height: 3.3,
    openings: [
      { seg: 0, at: 9.5, type: 'window', width: 1.2, height: 0.9 },
      { seg: 3, at: 10, type: 'window', width: 1.0, height: 1.0, shape: 'round' },
      { seg: 3, at: 24, type: 'window', width: 1.2, height: 0.9 },
      { seg: 3, at: 33, type: 'moon', r: 1.1 },                         // 东墙月洞门（通往东边）
      { seg: 4, at: HW - 9.5, type: 'window', width: 1.2, height: 0.9 },
    ],
  });
  S.gate(0, ZF, 'S', { type: 'chuihua', width: 3.2, depth: 2.6, height: 3.0, tiles: 'grey' });
  linkGate(engine, S, [0, ZF + 1.5]);   // 第 2 轮：院门外甬路接园路端点

  // ------------------------------------------------------------ 铺地：前院甬路、内院十字甬路、阶前月台
  const fz0 = XZ + fFP.hd;               // 晓翠堂台明前沿
  S.court(-1.2, fz0 + 0.8, 1.2, ZF - 0.8, 'path', { fp: false });
  const iz0 = MZ + mFP.hd, iz1 = XZ - fFP.hd;   // 内院南北界（台明之间）
  S.court(-1.3, iz0 + 0.8, 1.3, iz1 - 0.6, 'path', { fp: false });
  S.court(-cx + 1.2, (iz0 + iz1) / 2 - 1.1, cx - 1.2, (iz0 + iz1) / 2 + 1.1, 'path', { fp: false });
  S.court(-5.2, iz0 - 0.2, 5.2, iz0 + 1.6, 'paving', { fp: false });

  // ------------------------------------------------------------ 梧桐、芭蕉（蕉下客）
  const im = (iz0 + iz1) / 2;
  // 内院一对梧桐：西株在院心偏西，东株贴近秋爽斋东山（让开镜头 9 看正房的视线）
  S.tree(-6.2, im + 1.2, 'wutong', 13.5);
  S.tree(8.4, iz0 + 1.4, 'wutong', 12.5);
  S.tree(-8.4, fz0 + 4.2, 'wutong', 11.5);
  S.tree(16.8, -3.5, 'wutong', 14.5);
  S.tree(-17.2, 6.5, 'wutong', 12.0);
  const bananas = [
    [5.4, iz0 + 1.0, 3.8], [6.6, iz0 + 3.0, 3.2], [-6.6, iz0 + 1.6, 3.6], // 秋爽斋阶前两侧
    [-2.6, im - 2.8, 3.0], [3.2, im + 2.6, 3.4],                         // 内院
    [7.2, fz0 + 3.0, 3.6], [8.6, fz0 + 5.6, 3.0], [-4.2, ZF - 2.8, 3.2],   // 前院
    [17.8, 9.0, 3.8], [19.2, 6.8, 3.2], [-18.6, -8.0, 3.6],              // 东西草地
  ];
  for (const [x, z, h] of bananas) S.tree(x, z, 'banana', Math.min(3.5, h));   // 第 2 轮：芭蕉 size = 高 2.5–3.5 m
  S.rock(15.6, 4.2, 1.6, 'peak');
  S.rock(-15.4, -12.0, 1.2, 'flat');
  stats.trees = 5 + bananas.length;

  // 地被：院中芭蕉下的草丛、阶前花畦（flora 消费）
  (engine.slots.field ||= []);
  for (const s of [-1, 1]) {
    const [x, z] = S.w(s * 4.6, fz0 + 2.4);
    engine.slots.field.push({ pos: [x, heightAt(x, z), z], facing: S.head('S'), size: [3.2, 1.6], tag: 'field', kind: 'flower' });
  }
  return { stats };
}
