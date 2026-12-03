// 园外府邸的平面规划（纯数据 + 纯函数，无 three.js 依赖）：荣国府、宁国府、会芳园、宁荣街、园门前空场与夹道。
// 归属：city（第 2 轮）。src/modules/mansions.js 按此建造；terrain/landmarks.js 用 ESTATES 让开京城民居、
// 用 mansionOccupied() 回答"这里有没有房子"（vegetation 在园外种树时查询）；terrain/city-ground.js 用矩形表画地面
// （砖墁院落、土路夹道、会芳园草地）。
//
// 名物依据：
//  · 第三回 黛玉进府："街北蹲着两个大石狮子，三间兽头大门……正门却不开，只有东西两角门有人出入。正门之上有一匾，
//    匾上大书'敕造宁国府'五个大字。……又往西行，不多远，照样也是三间大门，方是荣国府了"——宁府在东、荣府在西，
//    同临一条街（宁荣街）、大门朝南、门前石狮。
//  · 第三回 荣府中路："进入堂屋……五间大正房，两边厢房鹿顶耳房钻山，四通八达，轩昂壮丽，比贾母处不同"（荣禧堂）；
//    西路贾母院："正面五间上房，皆是雕梁画栋，两边穿山游廊厢房"；"穿过一个东西的穿堂""垂花门"。
//  · 第四回 梨香院（荣府东北角）："这梨香院即当日荣公暮年养静之所，小小巧巧，约有十余间房屋，前厅后舍俱全。
//    另有一门通街，西南有一角门，通一夹道，出夹道便是王夫人正房的东边了"——梨香院、夹道。
//  · 第十六回："从东边一带，借着东府里花园起，转至北边，一共丈量准了，三里半大"；"会芳园本是从北拐角墙下
//    引来一股活水，今亦无烦再引"——会芳园在园东，活水自其北拐角墙下引入，向西经沁芳闸入园。
//  · 第十一回 会芳园："黄花满地，白柳横坡。小桥通若耶之溪，曲径接天台之路。石中清流激湍，篱落飘香"；
//    "凝曦轩"；第十三回 "天香楼"、"逗蜂轩"、"登仙阁"；第七十五回 "会芳园丛绿堂"、"天香楼下箭道"。
//  · 第五十三回 贾氏宗祠（宁府西边另一个院子）："黑油栅栏内五间大门……白石甬路，两边皆是苍松翠柏"。
//
// 坐标：世界米；-Z 北、+X 东。所有院落坐北朝南（heading 180）。园墙南墙外皮 z ≈ 183，东墙外皮 x ≈ 208。
// 与 layout.MANSIONS 的关系：荣府、宁府沿用其矩形（荣府门前加一条门前空场到宁荣街）；会芳园南界由 130 收到 120，
// 让园墙东角门（z = 130）开进宁府后院（"东角门通宁府"）。

import * as L from '../../world/layout.js';

const R = (k) => { const [cx, cz, hw, hd] = L.MANSIONS[k].rect; return [cx - hw, cz - hd, cx + hw, cz + hd]; };
const RG = R('rongguo');            // [-230, 190, 110, 410]
const NG = R('ningguo');            // [120, 190, 300, 430]
const HF = R('huifang');            // [215, -210, 385, 130]

export const WALL_N = 190.5;        // 两府北墙（与园南墙之间是夹道）
export const STREET = [432, 446];   // 宁荣街 z 范围
export const HF_S = 120;            // 会芳园南墙
export const FORECOURT = [-24, 183, 24, 214];   // 园门前空场

/** 府邸地块（地面着色 + 京城民居避让）：[x0, z0, x1, z1, kind]；kind: 'pave' 砖墁院落 | 'dirt' 土路夹道 | 'court' 砖墁空场（盖过土路）| 'green' 园林草地 */
export const GROUND_RECTS = [
  [RG[0], WALL_N, RG[2], RG[3], 'pave'],                 // 荣国府
  [-104, RG[3], -16, STREET[0], 'pave'],                 // 荣府大门前空场（到宁荣街）
  [NG[0], WALL_N, NG[2], NG[3], 'pave'],                 // 宁国府
  [212, HF_S, NG[2], WALL_N, 'pave'],                    // 宁府后院（群房、箭道）
  [FORECOURT[0], FORECOURT[1], FORECOURT[2], FORECOURT[3], 'court'], // 园门前空场（盖过夹道土路）
  [-246, 183, 212, WALL_N, 'dirt'],                      // 园南墙外夹道（东西向）
  [RG[2], WALL_N, NG[0], STREET[0], 'dirt'],             // 荣宁两府之间的南北夹道
  [208, HF_S, 212, WALL_N, 'dirt'],                      // 园东墙外小夹道（东角门前）
  [-320, STREET[0], 340, STREET[1], 'dirt'],             // 宁荣街
  [222, 150, 298, 158, 'dirt'],                          // 天香楼下箭道（宁府后院）
  [-118, 290, -100, 404, 'green'],                       // 荣府西路与中路之间的小花园
  [211, HF[1], HF[2], HF_S, 'green'],                    // 会芳园
];

/** 京城民居不进入的范围（府邸、会芳园、夹道、街） */
export const ESTATE_RECTS = [
  [-246, 182, 340, STREET[1] + 2],
  [207, HF[1] - 2, HF[2] + 2, WALL_N],
];
export function inEstate(x, z, m = 0) {
  for (const r of ESTATE_RECTS) if (x > r[0] - m && x < r[2] + m && z > r[1] - m && z < r[3] + m) return true;
  return false;
}

// ------------------------------------------------------------------ 院落
// 院落 { name, x, z（院心）, w, d（外包）, main, wings, gate, wall, trees, slots }
// main / wings：{ n 开间, bw 明间宽, depth, roof, storeys }；gate：'chuihua' | 'hall' | 'none'
const H5 = (o = {}) => ({ n: 5, bw: 3.8, depth: 9, roof: 'yingshan', ...o });
const W3 = (o = {}) => ({ n: 5, bw: 3.3, depth: 6.4, roof: 'yingshan', ...o });
export const YARDS = [
  // ---- 荣国府 西路：贾母院（北为后罩房，南出穿堂）
  { name: '荣府西路后院', x: -150, z: 206.5, w: 64, d: 30, main: { n: 11, bw: 3.3, depth: 6.5, roof: 'yingshan' }, wings: false, gate: 'chuihua', wall: 'grey', trees: ['huai', 'elm'] },
  { name: '贾母院', x: -150, z: 245.5, w: 64, d: 48, main: H5({ bw: 4.0, depth: 10, roof: 'juanpeng_xieshan' }), wings: W3({ n: 5 }), gate: 'chuihua', wall: 'grey', trees: ['crabapple', 'crabapple', 'pomegranate', 'pomegranate'], corridor: true },
  { name: '荣府西路穿堂', x: -150, z: 292.5, w: 64, d: 46, main: { n: 3, bw: 4.2, depth: 7, roof: 'juanpeng_yingshan' }, wings: W3(), gate: 'chuihua', wall: 'grey', trees: ['huai'] },
  { name: '荣府西路前院', x: -150, z: 345.25, w: 64, d: 59.5, main: H5(), wings: W3({ n: 5 }), gate: 'chuihua', wall: 'grey', trees: ['bai', 'bai'] },
  { name: '荣府西路外院', x: -150, z: 392, w: 64, d: 34, main: { n: 7, bw: 3.4, depth: 6.5, roof: 'yingshan' }, wings: false, gate: 'none', wall: null, trees: [] },
  // ---- 荣国府 中路：后楼 → 王夫人院 → 荣禧堂 → 仪门 → 大门
  { name: '荣府后楼', x: -62, z: 206.5, w: 70, d: 30, main: { n: 9, bw: 3.8, depth: 8.5, roof: 'xieshan', storeys: 2 }, wings: false, gate: 'chuihua', wall: 'grey', trees: ['huai', 'huai'] },
  { name: '王夫人院', x: -62, z: 245.5, w: 70, d: 48, main: H5({ bw: 4.0, depth: 10 }), wings: W3({ n: 5 }), gate: 'chuihua', wall: 'grey', trees: ['crabapple', 'pomegranate'], corridor: true },
  { name: '荣禧堂', x: -62, z: 298.5, w: 70, d: 58, main: H5({ bw: 4.6, depth: 12, roof: 'xieshan' }), wings: W3({ n: 5, bw: 3.6, depth: 7 }), gate: 'hall', wall: 'grey', trees: ['pine', 'pine'], slots: true, text: '荣禧堂' },
  { name: '荣府仪门', x: -62, z: 350.5, w: 70, d: 46, main: H5({ bw: 4.2 }), wings: W3(), gate: 'hall', wall: 'grey', trees: ['huai', 'huai'] },
  { name: '荣府大门院', x: -62, z: 392, w: 70, d: 36, main: { n: 7, bw: 3.6, depth: 7, roof: 'yingshan' }, wings: false, gate: 'none', wall: null, trees: [] },
  // ---- 荣国府 东路（园门以南；北口即园门前空场）
  { name: '荣府东路穿堂院', x: 0, z: 238, w: 46, d: 44, main: { n: 5, bw: 3.6, depth: 8, roof: 'juanpeng_yingshan' }, wings: W3(), gate: 'chuihua', wall: 'grey', trees: ['huai', 'crabapple'] },
  { name: '荣府东院', x: 0, z: 285, w: 46, d: 50, main: H5({ bw: 3.6 }), wings: W3(), gate: 'chuihua', wall: 'grey', trees: ['elm', 'huai'] },
  { name: '荣府东路前院', x: 0, z: 340, w: 46, d: 60, main: H5({ bw: 3.6 }), wings: W3(), gate: 'chuihua', wall: 'grey', trees: ['huai'] },
  { name: '荣府东路外院', x: 0, z: 392, w: 46, d: 36, main: { n: 7, bw: 3.2, depth: 6, roof: 'yingshan' }, wings: false, gate: 'none', wall: null, trees: [] },
  // ---- 梨香院（荣府东北角）：前厅后舍，十余间
  { name: '梨香院', x: 72, z: 214, w: 64, d: 44, main: H5({ bw: 3.4, depth: 8, roof: 'juanpeng_yingshan' }), wings: W3({ bw: 3.1 }), gate: 'chuihua', wall: 'white', trees: ['pear', 'pear', 'pear', 'pear'], corridor: true },
  { name: '梨香院前厅', x: 72, z: 256, w: 64, d: 40, main: { n: 3, bw: 3.6, depth: 7, roof: 'juanpeng_yingshan' }, wings: false, gate: 'none', wall: 'white', trees: ['pear', 'huai'] },
  // ---- 宁国府 中路
  { name: '宁府内堂', x: 210, z: 214, w: 64, d: 46, main: { n: 7, bw: 3.6, depth: 9, roof: 'yingshan' }, wings: W3({ n: 5 }), gate: 'chuihua', wall: 'grey', trees: ['huai', 'crabapple'] },
  { name: '宁府上房', x: 210, z: 263, w: 64, d: 52, main: H5({ bw: 4.0, depth: 10 }), wings: W3({ n: 5 }), gate: 'chuihua', wall: 'grey', trees: ['crabapple', 'crabapple'], corridor: true },
  { name: '宁府正堂', x: 210, z: 318, w: 64, d: 58, main: H5({ bw: 4.6, depth: 12, roof: 'xieshan' }), wings: W3({ n: 5, bw: 3.6, depth: 7 }), gate: 'hall', wall: 'grey', trees: ['pine', 'pine'] },
  { name: '宁府仪门', x: 210, z: 370, w: 64, d: 46, main: H5({ bw: 4.2 }), wings: W3(), gate: 'hall', wall: 'grey', trees: ['huai', 'huai'] },
  { name: '宁府大门院', x: 210, z: 412, w: 64, d: 36, main: { n: 7, bw: 3.6, depth: 7, roof: 'yingshan' }, wings: false, gate: 'none', wall: null, trees: [] },
  // ---- 宁国府 西路：花厅（北）、贾氏宗祠（南）
  { name: '宁府花厅', x: 150, z: 216, w: 56, d: 50, main: H5({ bw: 3.6, depth: 9, roof: 'juanpeng_xieshan' }), wings: false, gate: 'chuihua', wall: 'white', trees: ['crabapple', 'peach', 'huai', 'bai'] },
  { name: '宁府西路院', x: 150, z: 268, w: 56, d: 54, main: H5({ bw: 3.6 }), wings: W3(), gate: 'chuihua', wall: 'grey', trees: ['huai'] },
  { name: '贾氏宗祠', x: 150, z: 350, w: 56, d: 96, main: H5({ bw: 4.4, depth: 12, roof: 'xieshan' }), wings: false, gate: 'hall', wall: 'grey', trees: ['pine', 'pine', 'bai', 'bai', 'pine', 'bai'], pave: 'full', slots: true, text: '贾氏宗祠' },
  // ---- 宁国府 东路
  { name: '宁府东路后院', x: 275, z: 216, w: 46, d: 50, main: H5({ bw: 3.4 }), wings: W3(), gate: 'chuihua', wall: 'grey', trees: ['elm'] },
  { name: '宁府东路中院', x: 275, z: 290, w: 46, d: 90, main: H5({ bw: 3.4 }), wings: W3(), gate: 'chuihua', wall: 'grey', trees: ['huai', 'huai'] },
  { name: '宁府东路前院', x: 275, z: 385, w: 46, d: 90, main: H5({ bw: 3.4 }), wings: W3(), gate: 'chuihua', wall: 'grey', trees: ['huai'] },
];

// 单体：群房、大门、会芳园楼阁 { kind: 'hall'|'tower'|'pav', x, z, heading, spec, name }
const ROW = (x, z, n, heading = 180, o = {}) => ({ kind: 'hall', x, z, heading, spec: { n, bw: 3.2, depth: 5.6, roof: 'yingshan', uniform: true, ...o }, name: o.name || '群房' });
export const SINGLES = [
  // 荣府西侧群房（下人房、马棚）
  ROW(-207, 200, 11), ROW(-207, 232, 11), ROW(-207, 266, 11), ROW(-207, 300, 11), ROW(-207, 334, 11), ROW(-207, 370, 11),
  // 荣府东南（梨香院以南）群房
  ROW(72, 300, 13), ROW(72, 334, 13), ROW(72, 370, 13),
  ROW(-107, 210, 3, 90, { name: '小抱厦' }),
  // 宁府后院群房（箭道两侧）
  ROW(256, 132, 19, 180), ROW(256, 178, 19, 0),
  // 两府大门（三间兽头大门，第三回）
  { kind: 'hall', x: -62, z: 410, heading: 180, name: '荣国府大门', slots: true, text: '敕造荣国府',
    spec: { n: 3, bw: 4.4, depth: 7, roof: 'yingshan', doors: { front: 'gate', back: 'open', sides: 'wall' }, platform: { height: 0.9, material: 'bluestone', steps: 'front' } } },
  { kind: 'hall', x: 210, z: 430, heading: 180, name: '宁国府大门', slots: true, text: '敕造宁国府',
    spec: { n: 3, bw: 4.4, depth: 7, roof: 'yingshan', doors: { front: 'gate', back: 'open', sides: 'wall' }, platform: { height: 0.9, material: 'bluestone', steps: 'front' } } },
  // 会芳园（宁府花园）：天香楼、丛绿堂、凝曦轩、逗蜂轩、登仙阁与两座亭
  { kind: 'tower', x: 262, z: -62, heading: 180, name: '天香楼', slots: true, text: '天香楼',
    spec: { storeys: 2, n: 5, bw: 3.6, depth: 9, roof: 'xieshan', lower: 'gallery', columnColor: 'red' } },
  { kind: 'hall', x: 246, z: 70, heading: 180, name: '丛绿堂', slots: true, text: '丛绿堂',
    spec: { n: 5, bw: 3.6, depth: 9, roof: 'juanpeng_xieshan', columnColor: 'green' } },
  { kind: 'hall', x: 268, z: -172, heading: 180, name: '凝曦轩', spec: { n: 3, bw: 3.6, depth: 7, roof: 'juanpeng_xieshan', columnColor: 'green', doors: { front: 'windows', back: 'windows', sides: 'windows' } } },
  { kind: 'hall', x: 232, z: -6, heading: 90, name: '逗蜂轩', spec: { n: 3, bw: 3.3, depth: 6.5, roof: 'juanpeng_xieshan', columnColor: 'green' } },
  { kind: 'tower', x: 340, z: 10, heading: 180, name: '登仙阁', spec: { storeys: 2, n: 3, bw: 3.6, depth: 8, roof: 'xieshan', lower: 'gallery' } },
  { kind: 'pav', x: 300, z: -112, heading: 180, name: '会芳园亭', spec: { shape: 'hex', size: 5 } },
  { kind: 'pav', x: 290, z: 40, heading: 180, name: '会芳园方亭', spec: { shape: 'square', size: 4.6 } },
];

// ------------------------------------------------------------------ 墙
// { pts:[[x,z]…], style: 'grey'|'white', h }
export const WALLS = [
  // 荣国府外墙（北墙让出园门前空场；南墙在大门处断开）
  { name: '荣府外墙', pts: [[RG[0], WALL_N], [FORECOURT[0], WALL_N], [FORECOURT[0], FORECOURT[3]], [FORECOURT[2], FORECOURT[3]], [FORECOURT[2], WALL_N], [RG[2], WALL_N], [RG[2], RG[3]], [-54.5, RG[3]]], style: 'grey', h: 4.4 },
  { name: '荣府外墙西', pts: [[-69.5, RG[3]], [RG[0], RG[3]], [RG[0], WALL_N]], style: 'grey', h: 4.4 },
  // 荣府大门前空场两侧边墙（到宁荣街）
  { name: '荣府门前东墙', pts: [[-16, RG[3]], [-16, STREET[0] - 1]], style: 'grey', h: 3.4 },
  { name: '荣府门前西墙', pts: [[-104, RG[3]], [-104, STREET[0] - 1]], style: 'grey', h: 3.4 },
  // 宁国府外墙 + 后院
  { name: '宁府外墙', pts: [[NG[0], WALL_N], [212, WALL_N], [212, HF_S], [NG[2], HF_S], [NG[2], NG[3]], [217.5, NG[3]]], style: 'grey', h: 4.4 },
  { name: '宁府外墙西', pts: [[202.5, NG[3]], [NG[0], NG[3]], [NG[0], WALL_N]], style: 'grey', h: 4.4 },
  // 会芳园粉墙（西面即大观园东墙）
  { name: '会芳园墙', pts: [[211, HF[1]], [HF[2], HF[1]], [HF[2], HF_S], [NG[2], HF_S]], style: 'white', h: 4.0 },
];

// ------------------------------------------------------------------ 会芳园水系（沁芳溪的源头）
// 活水自北拐角墙下引入（第十六回），曲折西南流，汇成一池，再西出沁芳闸入大观园。
export const HF_STREAM = { pts: [[372, -211], [362, -196], [346, -184], [330, -168], [318, -152]], widths: [4, 4.5, 5, 5.5, 6] };
export const HF_POND = { center: [296, -136], r: [28, 17] };
export const HF_OUT = { pts: [[270, -130], [256, -124], [240, -121], [228, -122], [219.5, -122]], widths: [6, 6.5, 6, 6, 6] };   // 止于 x≈220：再往西是园内沁芳溪的闸下水面（低 1 m，跌水入闸）

// 会芳园园路（"曲径接天台之路"）：土路，地形着色画（city-ground.js）
export const HF_PATHS = [
  [[211, 112], [232, 96], [246, 80], [246, 74]],
  [[246, 62], [262, 44], [290, 40], [318, 24], [340, 16]],
  [[262, 44], [248, 20], [236, 0], [242, -30], [262, -54]],
  [[262, -70], [276, -98], [300, -106]],
  [[262, -70], [240, -96], [232, -130], [248, -152], [268, -166]],
  [[340, 4], [352, -40], [350, -90], [330, -110], [318, -122]],
];

// ------------------------------------------------------------------ 石狮、上马石（门前空场）
export const GATE_SLOTS = [
  { kind: 'lion', pos: [-62 - 7.2, 414.6], facing: 180, site: 'rongguo', tag: '荣国府大门' },
  { kind: 'lion', pos: [-62 + 7.2, 414.6], facing: 180, site: 'rongguo', tag: '荣国府大门' },
  { kind: 'lion', pos: [210 - 7.2, 434.6], facing: 180, site: 'ningguo', tag: '宁国府大门' },
  { kind: 'lion', pos: [210 + 7.2, 434.6], facing: 180, site: 'ningguo', tag: '宁国府大门' },
  { kind: 'mounting_block', pos: [-62 - 13, 416], facing: 180, site: 'rongguo', tag: '上马石' },
  { kind: 'mounting_block', pos: [-62 + 13, 416], facing: 180, site: 'rongguo', tag: '上马石' },
  { kind: 'mounting_block', pos: [210 - 13, 437], facing: 180, site: 'ningguo', tag: '上马石' },
  { kind: 'mounting_block', pos: [210 + 13, 437], facing: 180, site: 'ningguo', tag: '上马石' },
  // 园门前空场：一对上马石（第十七回贾政一行自府内步行至园门，这里只作空场陈设位）
  { kind: 'mounting_block', pos: [-15, 196], facing: 180, site: 'forecourt', tag: '上马石' },
  { kind: 'mounting_block', pos: [15, 196], facing: 180, site: 'forecourt', tag: '上马石' },
];

// ------------------------------------------------------------------ 平面计算
/** 开间半列表 → 通面阔（与 sites/common.js 的 bays/spanOf 一致） */
export function spanN(n, bw, uniform = false) {
  if (uniform) return n * bw;
  const k = (n + 1) / 2; let s = 0;
  for (let i = 0; i < k; i++) s += +(bw * (1 - 0.075 * i)).toFixed(2) * (i ? 2 : 1);
  return s;
}
/** 院落 → 建筑矩形列表 { role, x, z, w（东西）, d（南北）, heading, spec } */
export function yardLayout(Y) {
  const out = [];
  const m = Y.main;
  const mW = spanN(m.n, m.bw);
  const mz = Y.z - Y.d / 2 + m.depth / 2 + 5.5;   // 正房后留 4.5 m 后夹道（上一进的垂花门开在这里）
  out.push({ role: 'main', x: Y.x, z: mz, w: mW + 1.6, d: m.depth + 2.0, heading: 180, spec: m });
  // 耳房：正房两侧各一座三间小房（院宽够时；第三回"两边厢房鹿顶耳房钻山"）
  const eS = { n: 3, bw: 2.9, depth: Math.max(5, m.depth - 2.5), roof: 'yingshan' };
  const eW = spanN(3, 2.9);
  if (Y.w / 2 - mW / 2 > eW + 3 && !m.storeys) {
    for (const sx of [-1, 1]) out.push({ role: 'ear', x: Y.x + sx * (mW / 2 + eW / 2 + 1.8), z: mz - 0.8, w: eW + 1.2, d: eS.depth + 1.6, heading: 180, spec: eS });
  }
  const front = mz + m.depth / 2 + 1.2;
  const gz = Y.z + Y.d / 2;
  if (Y.wings) {
    let wg = { ...Y.wings };
    const room = gz - front - 4.5;
    while (wg.n > 1 && spanN(wg.n, wg.bw) + 1.4 > room) wg = { ...wg, n: wg.n - 2 };
    const wl = spanN(wg.n, wg.bw);
    const wx = Y.w / 2 - wg.depth / 2 - 1.6;
    const wzc = (front + gz) / 2 - 0.6;
    out.push({ role: 'wing', x: Y.x - wx, z: wzc, w: wg.depth + 1.6, d: wl + 1.4, heading: 90, spec: wg });
    out.push({ role: 'wing', x: Y.x + wx, z: wzc, w: wg.depth + 1.6, d: wl + 1.4, heading: 270, spec: wg });
  }
  if (Y.gate === 'hall') out.push({ role: 'gate', x: Y.x, z: gz, w: spanN(3, 4.0) + 1.4, d: 7.2, heading: 180, spec: { n: 3, bw: 4.0, depth: 6 } });
  else if (Y.gate === 'chuihua') out.push({ role: 'chuihua', x: Y.x, z: gz, w: 4.4, d: 3.4, heading: 180, spec: {} });
  return out;
}
export function singleRect(S) {
  const sp = S.spec;
  if (S.kind === 'pav') return { x: S.x, z: S.z, w: sp.size + 1.6, d: sp.size + 1.6 };
  const w = spanN(sp.n, sp.bw, sp.uniform) + 1.6, d = sp.depth + 2.0;
  const rot = S.heading === 90 || S.heading === 270;
  return { x: S.x, z: S.z, w: rot ? d : w, d: rot ? w : d };
}

// ------------------------------------------------------------------ 占地查询（vegetation 园外种树时用）
const OCC = [];
for (const Y of YARDS) for (const b of yardLayout(Y)) {
  OCC.push([b.x, b.z, b.w / 2, b.d / 2]);
}
for (const S of SINGLES) { const r = singleRect(S); OCC.push([r.x, r.z, r.w / 2, r.d / 2]); }
/** 点是否压在府邸房屋上（pad = 外扩，米） */
export function mansionOccupied(x, z, pad = 0) {
  if (!inEstate(x, z, 4)) return false;
  for (const o of OCC) if (Math.abs(x - o[0]) < o[2] + pad && Math.abs(z - o[1]) < o[3] + pad) return true;
  return false;
}
