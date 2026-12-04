// 潇湘馆（林黛玉）院落。归属：xiaoxiang。
// 依据原著：
//  · 第十七回："忽抬头看见前面一带粉垣，里面数楹修舍，有千百竿翠竹遮映"；"入门便是曲折游廊，阶下石子漫成甬路。
//    上面小小两三间房舍，一明两暗"；"从里间房内又得一小门，出去则是后院，有大株梨花兼着芭蕉。又有两间小小退步。
//    后院墙下忽开一隙，得泉一派，开沟仅尺许，灌入墙内，绕阶缘屋至前院，盘旋竹下而出"；题"有凤来仪"。
//  · 第二十六回："凤尾森森，龙吟细细"（竹）；"湘帘垂地，悄无人声"。
//  · 第三十五回："进了院门，只见满地下竹影参差，苔痕浓淡"；"那鹦哥见林黛玉来了，便嘎的一声扑了下来"
//    （廊上鹦鹉架）；第四十回窗糊霞影纱（"软烟罗"）。
// 局部坐标（siteOf）：原点 = SITES.xiaoxiang.center，+z = 院门方向（朝南），+x = 东。
//
// 布局：粉垣 42 × 38 m；南墙正中垂花门；门内曲折游廊沿西侧折向正房西端；正房三间（一明两暗，绿柱绿槅扇，
// 卷棚硬山）；石子甬路由院门曲折至阶下；院墙内外千竿翠竹成片（竹挂点 × ~80，每个由 vegetation 扩成 3–6 丛）；
// 正房之后一道隔墙（月洞门）分出后院：大株梨花、芭蕉、两间小小退步；
// 小石沟：后墙东段墙下开隙入院 → 沿东侧南流 → 穿隔墙 → 缘正房东山 → 绕阶前 → 前院竹下盘旋 → 南墙东段墙下流出。
import * as THREE from 'three';
import * as ARCH from '../../arch-cn/index.js';
import { box } from '../../arch-cn/geom.js';
import { heightAt } from '../../world/heightfield.js';
import { buildBrook } from './brook.js';
import * as L from '../../world/layout.js';
import { linkGate } from '../gate/link.js';

/** 点到折线距离（局部坐标） */
function distPoly(x, z, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

export async function buildXiaoxiang(engine, S) {
  const R = engine.rng('hlm-xiaoxiang-layout');
  const HW = 21, ZF = 19, ZB = -19, ZP = -9.5; // 院墙半宽、南墙、北墙、后院隔墙
  const stats = {};

  // ------------------------------------------------------------ 正房：小小三间，一明两暗
  const MZ = -4.2;
  const main = S.hall(0, MZ, 'S', {
    bays: [3.3, 2.9], depth: 6.0, columnHeight: 3.0, porch: 1.1,
    roof: 'juanpeng_yingshan', tiles: 'grey', painting: 'suzhi', columnColor: 'green', lattice: 'green',
    // 第 2 轮（sites）：一明两暗——明间槅扇门、两次间槛窗（arch 逐间 doors）；窗糊霞影纱（第四十回"软烟罗"银红，arch gauze 'rose'）
    gauze: 'rose',
    doors: { front: ['windows', 'doors', 'windows'], back: 'windows', sides: 'wall' }, plaque: 'outer',
    platform: { height: 0.45, material: 'bluestone', steps: 'front' },
  }, { slots: true, text: '有凤来仪', name: '有凤来仪' });
  const mHW = main.userData.footprint?.hw ?? 5.6, mHD = main.userData.footprint?.hd ?? 4;
  const zFront = MZ + mHD; // 台明前沿（局部）

  // ------------------------------------------------------------ 院墙：一带粉垣（南墙、东墙开漏窗；沟水墙下开隙出入）
  S.wall([[-1.75, ZF], [-HW, ZF], [-HW, ZB], [HW, ZB], [HW, ZF], [1.75, ZF]], 'white', {
    height: 3.2,
    openings: [
      { seg: 0, at: 7.2, type: 'window', width: 1.0, height: 1.0, shape: 'round' },
      { seg: 0, at: 13.5, type: 'window', width: 1.1, height: 0.8 },
      { seg: 3, at: 11, type: 'window', width: 1.1, height: 0.8 },
      { seg: 3, at: 25, type: 'window', width: 1.0, height: 1.0, shape: 'round' },
      { seg: 4, at: HW - 8.5, type: 'window', width: 1.0, height: 1.0, shape: 'round' },
    ],
  });
  // 后院隔墙：西段月洞门；东段墙下过水
  S.wall([[-HW, ZP], [-mHW - 0.2, ZP]], 'white', { height: 2.9, openings: [{ seg: 0, at: 6.5, type: 'moon', r: 1.05 }] });
  S.wall([[mHW + 0.2, ZP], [HW, ZP]], 'white', { height: 2.9 });
  // 院门：垂花门
  S.gate(0, ZF, 'S', { type: 'chuihua', width: 3.0, depth: 2.4, height: 2.9, tiles: 'grey' });
  linkGate(engine, S, [0, ZF + 1.4]);   // 第 2 轮：院门外甬路接园路端点

  // ------------------------------------------------------------ 入门便是曲折游廊（沿西侧折向正房西山）
  const corPts = [[-2.4, ZF - 1.4], [-7.5, ZF - 1.4], [-7.5, 12.5], [-12.5, 8.5], [-12.5, zFront - 1.6], [-mHW - 0.1, zFront - 1.6]];
  ARCH.publishSlots(S.engine, S.corridor(corPts, { width: 2.2, height: 2.6, bay: 2.8, columnColor: 'green', seats: 'outer', guaLuoPattern: 'bujin' }));   // r3：发布廊下灯位

  // ------------------------------------------------------------ 阶下石子漫成甬路（院门 → 阶下，略曲）
  const pathPts = [[0, ZF - 1.2], [0.7, 14.5], [-0.5, 10.5], [0.6, 6.5], [0, zFront + 0.9]];
  const hAt = (x, z) => Math.max(heightAt(x, z), S.y0 - 0.06);
  const toW = (pts) => pts.map(([lx, lz]) => S.w(lx, lz));
  const pg = ARCH.buildPavingPath(toW(pathPts), { width: 1.5, style: 'pebble', heightAt: hAt, lift: 0.03, curb: true, name: '潇湘馆甬路' });
  S.out.groups.push(pg);
  engine.footprints.addPath(toW(pathPts), 0.85, 'path');
  // 支路：甬路 → 东侧竹下小径（到沟边）
  const sidePts = [[0.5, 8.6], [4.5, 7.4], [8.2, 4.6]];
  const sg = ARCH.buildPavingPath(toW(sidePts), { width: 0.9, style: 'pebble', heightAt: hAt, lift: 0.025, curb: false, name: '潇湘馆小径' });
  S.out.groups.push(sg);
  engine.footprints.addPath(toW(sidePts), 0.5, 'path');
  // 后院：退步前一小片方砖地
  S.court(-14.5, -15.2, -7.5, -12.6, 'path', { fp: true });

  // ------------------------------------------------------------ 后院：两间小小退步
  // 第 2 轮（sites）：arch 支持偶数开间（bays 偶数 + bayWidth）后，改为一座两开间小屋（第 1 轮是两座单间并排）
  S.hall(-12.8, -16.3, 'S', {
    bays: 2, bayWidth: 2.75, depth: 3.8, columnHeight: 2.6, porch: 0, roof: 'juanpeng_yingshan', painting: 'plain', columnColor: 'green', lattice: 'green', gauze: 'rose',
    doors: { front: ['doors', 'windows'], back: 'wall', sides: 'wall' }, platform: { height: 0.3, material: 'bluestone', steps: 'front' },
  }, { name: '潇湘馆退步' });

  // ------------------------------------------------------------ 引泉小石沟
  // 第 2 轮（sites）：沟的中线登记在 layout.DITCHES '潇湘馆引泉'（terrain-water 的浅沟接口，地形沿线下挖 0.2 m），
  // 这里直接读那一项作控制点（同一条 centripetal Catmull-Rom 曲线），沟底、水面落进挖出的浅沟，不再架在地面上。
  const DIT = (L.DITCHES || []).find((d) => d.name === '潇湘馆引泉' && d.site === 'xiaoxiang');
  const brookCtrl = DIT ? DIT.pts.map(([x, z]) => [x, z]) : [
    [13.2, ZB - 1.8], [13, ZB + 0.2], [12.4, -15], [12.8, -12], [11.8, ZP], [9.6, -7.2], [mHW + 1.3, -5.4],
    [mHW + 1.1, zFront - 0.6], [4.2, zFront + 1.4], [0.4, zFront + 2.3], [-3.6, zFront + 2.6], [-6.2, 5.6],
    [-5.2, 8.8], [-1.5, 10.6], [3.4, 11.2], [7.8, 10.2], [11.6, 11.4], [12.6, 14.8], [14.4, 16.4],
    [15.2, 17.6], [15.2, ZF + 0.4], [15.6, ZF + 2.6],
  ];
  const brook = buildBrook(engine, S, brookCtrl, { hw: 0.3, slabs: [pathPts, sidePts], rng: 'hlm-xiaoxiang-brook', tag: 'brook' });
  stats.brook = `${brook.len.toFixed(0)} m，${brook.stones} 块沟石，${brook.crossings.length} 处石板`;
  // 墙下"忽开一隙"：沟穿后墙、隔墙、南墙处各开一个低矮水洞（墙身不开缺口：暗色洞口 + 青石过梁 + 两侧立石）
  const brookLocal = brook.pts.map(([x, z]) => [x - S.cx, z - S.cz]);
  for (const zl of [ZB, ZP, ZF]) {
    for (let i = 0; i < brookLocal.length - 1; i++) {
      const [ax, az] = brookLocal[i], [bx, bz] = brookLocal[i + 1];
      if ((az - zl) * (bz - zl) > 0 || az === bz) continue;
      const x = ax + ((zl - az) / (bz - az)) * (bx - ax);
      const [wx, wz] = S.w(x, zl);
      const g = heightAt(wx, wz);
      const dk = S.kit.mb('dark'), st = S.kit.mb('bluestone');
      const aux = [0.2, 0.5, 0.5, 0];
      dk.push(); dk.apply(new THREE.Matrix4().makeTranslation(wx, 0, wz));
      box(dk, [-0.36, g - 0.05, -0.3], [0.36, g + 0.36, 0.3], { faces: { bottom: false } });
      dk.pop();
      st.push(); st.apply(new THREE.Matrix4().makeTranslation(wx, 0, wz));
      box(st, [-0.62, g + 0.36, -0.4], [0.62, g + 0.5, 0.4], { aux, faces: { bottom: false } });
      box(st, [-0.62, g - 0.1, -0.4], [-0.36, g + 0.36, 0.4], { aux, faces: { bottom: false } });
      box(st, [0.36, g - 0.1, -0.4], [0.62, g + 0.36, 0.4], { aux, faces: { bottom: false } });
      st.pop();
      break;
    }
  }
  // 泉眼：后墙外一块山石；出水口外一块
  S.rock(14.4, ZB - 2.6, 1.4, 'peak');
  S.rock(16.6, ZF + 3.0, 0.9, 'flat');

  // ------------------------------------------------------------ 后院：大株梨花兼着芭蕉
  S.tree(2.2, -14.6, 'pear', 9.5);
  S.tree(-4.6, -13.2, 'pear', 7.5);
  for (const [x, z, h] of [[6.4, -11.4, 3.4], [7.6, -13.4, 3.0], [-1.6, -17.0, 3.5], [5.4, -17.2, 3.2], [-7.2, -11.2, 2.8], [16.8, -14.0, 3.3]]) S.tree(x, z, 'banana', h);

  // ------------------------------------------------------------ 千百竿翠竹
  // 整个台地登记为 'court'：随机散布与墙根竹丛不进来，每个竹挂点只种一丛（不再被 vegetation 扩成 3–6 丛），
  // 竹的疏密、高低全由下面的成片布置控制——竹林里要留出甬路、沟、阶前和几处林间空地（"竹影参差"）。
  S.clear(-HW - 5, ZB - 3, HW + 5, ZF + 3);
  const brookL = brookLocal; // heading 180：局部 = 世界偏移
  const clearOf = (x, z) => {
    if (distPoly(x, z, pathPts) < 1.9 || distPoly(x, z, sidePts) < 1.4) return false;
    if (distPoly(x, z, brookL) < 1.2) return false;
    if (distPoly(x, z, corPts) < 2.2) return false;
    if (Math.abs(x) < mHW + 1.0 && z > MZ - mHD - 0.5 && z < zFront + 2.4) return false; // 正房与阶前
    if (Math.abs(x) < 3.2 && z > ZF - 3.5) return false;                                   // 院门内
    if (Math.abs(x) > HW - 1.1 || Math.abs(z - ZP) < 1.1 || z > ZF - 1.0 || z < ZB + 1.0) return Math.abs(x) > HW + 1.2 || z < ZB - 1.2; // 墙根
    return true;
  };
  // 林间空地（局部圆）：前院东南一片、西侧游廊折角处一片
  const glades = [[9.5, 15.5, 2.6], [-9.8, 10.0, 1.8], [4.5, 4.2, 1.6]];
  let nb = 0;
  const grove = (x0, z0, x1, z1, sp, sz0, sz1, keep = clearOf, p = 0.88) => {
    for (let x = x0; x <= x1 + 1e-6; x += sp) for (let z = z0; z <= z1 + 1e-6; z += sp) {
      const jx = x + R.range(-0.42, 0.42) * sp, jz = z + R.range(-0.42, 0.42) * sp;
      if (!R.chance(p) || !keep(jx, jz)) continue;
      if (glades.some(([gx, gz, gr]) => Math.hypot(jx - gx, jz - gz) < gr)) continue;
      S.tree(jx, jz, 'bamboo', R.range(sz0, sz1));
      nb++;
    }
  };
  // 前院东（近镜头，矮一些，让正房屋面从竹梢间露出）
  grove(2.6, 1.5, HW - 1.4, ZF - 1.6, 2.5, 0.78, 1.0);
  // 前院西（甬路与游廊之间）
  grove(-11, 1.5, -2.4, ZF - 1.6, 2.4, 0.85, 1.1);
  // 游廊以西沿西墙、正房东侧（成片、高）
  grove(-HW + 1.3, ZP + 1.3, -14.6, ZF - 1.4, 2.3, 1.05, 1.3);
  grove(mHW + 1.0, ZP + 1.3, HW - 1.3, 1.5, 2.4, 0.95, 1.2);
  grove(-11.6, ZP + 1.3, -mHW - 1.0, 1.5, 2.4, 0.95, 1.2, clearOf, 0.6);
  // 后院边角（东北、西北角竹，梨与芭蕉处留空）
  grove(-HW + 1.3, ZB + 1.3, HW - 1.3, ZP - 1.3, 2.6, 0.95, 1.2, (x, z) => clearOf(x, z) && (x > 14.4 || (x < -17 && z > -14.5)));
  // 院外：北墙、西墙外成片（高，作背景）；东墙外北半段；南墙外只在两角点几丛（粉垣要露出来）
  const out1 = (x, z) => Math.hypot(x - 14.4, z - (ZB - 2.6)) > 2.4;
  grove(-HW - 4.4, ZB - 4.6, HW + 4.4, ZB - 1.7, 2.6, 1.15, 1.45, out1);
  grove(-HW - 4.4, ZB - 1.7, -HW - 1.7, ZF + 1.0, 2.6, 1.15, 1.45, () => true);
  grove(HW + 1.8, ZB - 1.7, HW + 4.4, -4, 2.7, 1.0, 1.3, () => true, 0.75);
  for (const [x, z] of [[-HW - 1.2, ZF + 2.2], [-HW + 2.6, ZF + 2.3], [HW + 2.2, ZF + 1.9]]) { S.tree(x, z, 'bamboo', R.range(0.95, 1.15)); nb++; }
  stats.bamboo = nb;

  // ------------------------------------------------------------ 挂点：鹦鹉架（廊上）、苔痕蕨草、藤萝
  const yPorch = S.top + 0.45;
  S.slot('parrot', 3.1, zFront - 1.2, { y: yPorch + 2.15, tag: 'parrot', kind: 'stand', size: 1 });   // 正房前廊东次间檐下
  S.slot('parrot', -12.5, 4.2, { y: S.top + 0.3 + 2.0, tag: 'parrot', kind: 'cage', size: 0.8 });     // 游廊上挂笼
  (engine.slots.herb ||= []);
  for (let i = 0; i < brook.pts.length; i += 9) {
    const [x, z] = brook.pts[i];
    const k = i % 2 ? 1 : -1;
    const nx = brook.pts[Math.min(brook.pts.length - 1, i + 1)][1] - z, nz = -(brook.pts[Math.min(brook.pts.length - 1, i + 1)][0] - x);
    const l = Math.hypot(nx, nz) || 1;
    const px = x + (nx / l) * k * 0.9, pz = z + (nz / l) * k * 0.9;
    engine.slots.herb.push({ pos: [px, heightAt(px, pz), pz], size: R.range(0.5, 0.9), tag: 'herb', kind: 'fern' });
  }
  (engine.slots.vine ||= []);
  // 后墙泉眼两侧的藤萝（攀墙）、月洞门边
  for (const [lx, lz, f] of [[10.6, ZB + 0.25, 'S'], [15.6, ZB + 0.25, 'S'], [-HW + 4.5, ZP - 0.25, 'N']]) {   // 墙面外皮（粉墙厚 0.45）
    const [x, z] = S.w(lx, lz);
    engine.slots.vine.push({ pos: [x, S.y0, z], facing: S.head(f), size: [2.2, 2.6], tag: 'vine', host: 'wall' });
  }

  return { stats, water: brook.water };
}
