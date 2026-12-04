// 怡红院（贾宝玉）。归属：yihong。院落局部坐标：原点 = L.SITES.yihong.center，+z = 院门（正面）方向。
// 原著依据：
//  · 第十七回："一径引入，绕着碧桃花，穿过一层竹篱花障编就的月洞门，俄见粉垣环护，绿柳周垂。"
//    "一入门，两边都是游廊相接，院中点衬几块山石，一边种着数本芭蕉；那一边乃是一棵西府海棠，
//    其势若伞，丝垂翠缕，葩吐丹砂。"（蕉棠两植，宝玉题"红香绿玉"，元妃改"怡红快绿"）
//    "出去，则见满架蔷薇、宝相……转过花障，则见青溪前阻。"（后院蔷薇架；院后是活水）
//  · 第十八回：元妃赐名"怡红快绿"，即怡红院。
//  · 第二十六回（贾芸进院）："只见院内略略有几点山石，种着芭蕉，那边有两只仙鹤在松树下剔翎。
//    一溜回廊上吊着各色笼子……上面小小五间抱厦，一色雕镂新鲜花样隔扇，上面悬着一个匾额，四个大字，题道是'怡红快绿'。"
//  · 第六十二回：怡红院群芳夜宴（院中海棠、芭蕉为背景）。
// 形制：粉垣一周（院门为垂花门）；进门东西两道抄手游廊沿墙北折，接到抱厦两山；正房五间（朱红柱、苏式彩画）
//   带东西耳房，前接五间抱厦（通面槅扇，悬"怡红快绿"）；院中西植芭蕉数本、东植西府海棠一树，点衬山石；
//   正房后为后院：蔷薇宝相满架（木架，藤蔓由 flora 消费 vine 挂点），东侧一带石砌水池；后墙开门，出门即滴翠渠（"青溪前阻"）。
//   院墙外南临沁芳溪，"绿柳周垂"；院门外甬路两侧碧桃。
import * as THREE from 'three';
import * as ARCH from '../../arch-cn/index.js';
import { box } from '../../arch-cn/geom.js';
import { heightAt } from '../../world/heightfield.js';
import { linkGate } from '../gate/link.js';

/** 院落尺寸（局部）：东西半宽、前墙 z、后墙 z、正房中心 z */
export const YH = { hw: 23, zF: 20.5, zB: -36, zMain: -14.5 };

export function buildYihongCourt(engine, S) {
  const { hw, zF, zB, zMain } = YH;
  const det = S.detail;
  const red = 'red';
  // ---------------------------------------------------------------- 院面
  S.clear(-hw + 0.6, zB + 0.6, hw - 0.6, zF - 0.6);
  // 甬路：院门 → 抱厦月台
  S.court(-1.3, -1.6, 1.3, zF - 0.4, 'path', { fp: false });
  // 抱厦前月台（方砖）
  S.court(-9.4, -5.2, 9.4, -1.6, 'paving', { fp: false });
  // 院心满铺方砖（比甬路低 1 cm，避免重叠处闪烁），留出种植池：西芭蕉、东海棠、东南松
  const beds = [[-18.5, 2.0, -7.5, 13.5], [9.0, 0.5, 17.5, 11.0], [15.5, 12.0, 19.0, 15.5]];
  paveAround(S, -hw + 3.8, -6.0, hw - 3.8, zF - 3.8, beds, 'paving');
  for (const b of beds) bedCurb(S, ...b);
  // 游廊台基外一圈散水（卵石）
  for (const sx of [-1, 1]) S.court(sx * (hw - 2.8), -6.0, sx * (hw - 3.8), zF - 2.8, 'pebble', { fp: false });
  S.court(-hw + 2.8, zF - 3.8, -2.9, zF - 2.8, 'pebble', { fp: false });
  S.court(2.9, zF - 3.8, hw - 2.8, zF - 2.8, 'pebble', { fp: false });
  // 后院：月洞门 → 蔷薇架 → 水池、后门的甬路
  S.court(-21.6, -27.0, 21.6, -25.6, 'path', { fp: false });
  S.court(-0.9, zB + 0.4, 0.9, -25.6, 'path', { fp: false });

  // ---------------------------------------------------------------- 正房 + 耳房 + 抱厦
  const main = S.hall(0, zMain, 'S', {
    n: 5, bw: 3.7, depth: 9, columnHeight: 3.5, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', columnColor: red, porch: 0,
    doors: { front: 'doors', back: 'mixed', sides: 'wall' }, platform: { height: 0.75, material: 'bluestone', steps: 'none' },
  }, { name: '怡红院正房' });
  void main;
  // 耳房（各三间，退后、矮一些）
  for (const sx of [-1, 1]) {
    S.hall(sx * 13.3, zMain - 1.2, 'S', {
      bays: [2.9, 2.5], depth: 6.6, columnHeight: 2.9, roof: 'juanpeng_yingshan', tiles: 'grey', painting: 'suzhi', columnColor: red, porch: 0,
      doors: { front: 'windows', back: 'wall', sides: 'wall' }, platform: { height: 0.5, material: 'bluestone', steps: 'none' },
    }, { name: '怡红院耳房' });
  }
  // 五间抱厦：接正房前檐，通面雕镂槅扇，悬"怡红快绿"
  const bzD = 4.6, bzZ = zMain + 9 / 2 + bzD / 2 + 0.25;
  S.hall(0, bzZ, 'S', {
    n: 5, bw: 3.4, depth: bzD, columnHeight: 3.1, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', columnColor: red, porch: 0,
    doors: { front: 'doors', back: 'open', sides: 'windows' }, plaque: 'outer',
    platform: { height: 0.75, material: 'bluestone', steps: 'front' },
  }, { slots: true, text: '怡红快绿', name: '怡红快绿' });

  // ---------------------------------------------------------------- 粉垣 + 院门
  const gw = 2.0;
  S.wall([[-gw, zF], [-hw, zF], [-hw, zB], [hw, zB], [hw, zF], [gw, zF]], 'white', {
    height: 3.3,
    // 后墙正中开一道门（出门即滴翠渠："转过花障，则见青溪前阻"）
    openings: [{ seg: 2, at: hw, type: 'door', width: 1.6, height: 2.4 }],
  });
  S.gate(0, zF, 'S', { type: 'chuihua', width: 3.2, depth: 2.6, height: 3.1, tiles: 'grey' }, { name: '怡红院门' });
  linkGate(engine, S, [0, zF + 1.5]);   // 第 2 轮：院门外甬路接园路端点
  // 前院与后院之间的隔墙：东西各一段（耳房山墙 → 院墙），西段开月洞门
  const xe = 13.3 + (2.9 + 2 * 2.5) / 2 + 0.3;
  S.wall([[-xe, zMain - 1.2], [-hw, zMain - 1.2]], 'white', { height: 3.0, openings: [{ seg: 0, at: (hw - xe) / 2, type: 'moon', r: 1.05 }] });
  S.wall([[xe, zMain - 1.2], [hw, zMain - 1.2]], 'white', { height: 3.0, openings: [{ seg: 0, at: (hw - xe) / 2, type: 'moon', r: 1.05 }] });

  // ---------------------------------------------------------------- 抄手游廊（"进门两边尽是游廊相接"）
  // 自院门两侧沿前墙、侧墙北折，再东/西折接抱厦两山；靠墙一侧单面坐凳，院内一侧坐凳楣子
  const cx = hw - 1.6, cz = zF - 1.55, bzE = 3.4 * 2.5 + 0.9;
  for (const sx of [-1, 1]) {
    ARCH.publishSlots(S.engine, S.corridor([[sx * 2.9, cz], [sx * cx, cz], [sx * cx, bzZ], [sx * bzE, bzZ]], {   // r3：发布廊下灯位
      width: 2.4, height: 2.75, bay: 3.1, columnColor: 'green', seats: 'both', painting: 'suzhi',
      guaLuoPattern: sx < 0 ? 'bujin' : 'deng', seatPattern: 'deng',
    }));
  }

  // ---------------------------------------------------------------- 院中：蕉棠两植、山石
  // 西：芭蕉数本（"一边种着数本芭蕉"）——一丛大小参差，倚着一块太湖石
  const banana = [[-13.2, 5.6, 3.5], [-10.8, 3.8, 3.3], [-15.4, 3.4, 3.1], [-12.0, 7.9, 2.9], [-14.6, 8.2, 2.7], [-9.6, 6.6, 2.5]];   // 高度 2.5–3.5 m（flora 约定）
  for (const [x, z, s] of banana) S.tree(x, z, 'banana', s);
  // 东：西府海棠一树（"其势若伞，丝垂翠缕，葩吐丹砂"）
  S.tree(12.4, 4.6, 'crabapple', 9);
  // 松树（第二十六回"两只仙鹤在松树下剔翎"）：东南角
  S.tree(17.2, 13.6, 'pine', 8.5);
  // 山石：芭蕉丛前一峰、海棠下一块卧石、院门内侧影壁位一组小石
  S.rock(-16.8, 9.8, 2.9, 'peak');
  S.rock(-8.6, 12.2, 1.5, 'lump');
  S.rock(16.4, 9.6, 1.4, 'lump');
  S.rock(5.0, 14.2, 1.9, 'peak');
  // 石下草丛
  for (const [x, z, r] of [[-17.4, 11.6, 1.4], [-7.8, 13.4, 0.9], [17.2, 10.8, 0.9], [5.8, 15.4, 1.0]]) herb(S, x, z, r, 'fern');

  // 抱厦前两方花池（石砌池沿 + 矮木栏，花草由 flora 消费 field 挂点；孙温图怡红院正房前即有栏护的花畦）
  for (const sx of [-1, 1]) flowerBed(S, sx * 3.2, sx * 8.6, -0.9, 1.9, det);

  // ---------------------------------------------------------------- 后院：蔷薇宝相架 + 一带水池
  pergola(engine, S, -20.5, 3.2, -26.3, det);
  const poolInfo = pool(engine, S, 7.0, 21.8, -33.2, -29.4);
  // 后院点景：池边山石、两株槐荫
  S.rock(5.4, -32.6, 1.6, 'lump');
  S.tree(-19.5, -32.0, 'huai', 9);
  S.tree(20.5, -19.5, 'osmanthus', 5);

  // ---------------------------------------------------------------- 院外：绿柳周垂、碧桃夹径
  // 西南墙外是镜头 3 的视线（自西南墙外斜看院内），柳只种在南墙东段、东墙外与西墙北段
  const willows = [[12.5, 29.5, 11.5], [24.5, 30.6, 10.5], [31.6, 14, 10], [31.8, -10, 10.5], [30.6, -30, 11], [-31.4, -14, 10], [-30.8, -31, 10.5]];
  for (const [x, z, s] of willows) S.tree(x, z, 'willow', s);
  for (const [x, z, s] of [[-4.4, 28.6, 5.2], [4.6, 27.8, 5.6], [-33.4, 4, 5.5], [-32.6, -4, 5.0]]) S.tree(x, z, 'peach', s);
  // 院门外甬路（南出到溪边）
  S.court(-1.3, zF + 1.2, 1.3, zF + 6.5, 'path', { fp: false });
  // 院墙外墙根藤萝（西墙南段）
  vine(S, -hw - 0.25, 14, 'W', [8, 2.6], 'wall');   // 墙外皮（粉墙厚 0.45）
  return { pool: poolInfo };
}

/** 在矩形 x0..x1 × z0..z1 内铺地（0.5 m 栅格按行合并），挖去 holes 里的种植池；顶面比 S.court 低 1 cm */
function paveAround(S, x0, z0, x1, z1, holes, mat) {
  const c = 0.5;
  const inHole = (x, z) => holes.some(([a, b, cc, d]) => x > a && x < cc && z > b && z < d);
  const top = S.y0 + 0.1 - 0.012;
  for (let z = z0; z < z1 - 1e-6; z += c) {
    const zz = Math.min(z1, z + c);
    let run = null;
    for (let x = x0; x < x1 + c - 1e-6; x += c) {
      const xx = Math.min(x1, x + c);
      const free = x < x1 - 1e-6 && !inHole((x + xx) / 2, (z + zz) / 2);
      if (free && run === null) run = x;
      if (!free && run !== null) { S.court(run, z, x, zz, mat, { fp: false, top }); run = null; }
    }
  }
}
/** 种植池青石池沿（宽 0.22，高出院面 6 cm） */
function bedCurb(S, x0, z0, x1, z1) {
  const st = S.kit.mb('bluestone');
  const M = new THREE.Matrix4().makeTranslation(S.cx, 0, S.cz).multiply(new THREE.Matrix4().makeRotationY(S.rotY));
  const y0 = S.y0 - 0.2, y1 = S.y0 + 0.16, t = 0.22;
  st.push(); st.apply(M);
  box(st, [x0, y0, z0], [x1, y1, z0 + t], { aux: [0.15, 0.8, 0.3, 0], faces: { bottom: false } });
  box(st, [x0, y0, z1 - t], [x1, y1, z1], { aux: [0.15, 0.8, 0.3, 0], faces: { bottom: false } });
  box(st, [x0, y0, z0 + t], [x0 + t, y1, z1 - t], { aux: [0.15, 0.8, 0.3, 0], faces: { bottom: false } });
  box(st, [x1 - t, y0, z0 + t], [x1, y1, z1 - t], { aux: [0.15, 0.8, 0.3, 0], faces: { bottom: false } });
  st.pop();
}

/** 花池：局部矩形 x0..x1 × z0..z1，青石池沿高 0.4 m，内填土；四周朱红矮栏；推 field 挂点（kind 'flower'） */
function flowerBed(S, xa, xb, z0, z1, det) {
  const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb);
  const st = S.kit.mb('bluestone'), soil = S.kit.mb('dark');
  const y0 = S.top - 0.1, yT = S.top + 0.32, t = 0.24;
  const M = new THREE.Matrix4().makeTranslation(S.cx, 0, S.cz).multiply(new THREE.Matrix4().makeRotationY(S.rotY));
  st.push(); st.apply(M); soil.push(); soil.apply(M);
  box(st, [x0, y0, z0], [x1, yT, z0 + t], { aux: [0.15, 0.7, 0.4, 0] });
  box(st, [x0, y0, z1 - t], [x1, yT, z1], { aux: [0.15, 0.7, 0.4, 0] });
  box(st, [x0, y0, z0 + t], [x0 + t, yT, z1 - t], { aux: [0.15, 0.7, 0.4, 0] });
  box(st, [x1 - t, y0, z0 + t], [x1, yT, z1 - t], { aux: [0.15, 0.7, 0.4, 0] });
  box(soil, [x0 + t, y0, z0 + t], [x1 - t, yT - 0.07, z1 - t], { aux: [0.8, 0.0, 0.0, 0], faces: { bottom: false } });
  soil.pop(); st.pop();
  if (det >= 0.3) {
    // kit 的几何就是世界坐标（与 S.court 相同），栏杆折线直接给世界点
    const P = [[x0 + 0.12, z0 + 0.12], [x1 - 0.12, z0 + 0.12], [x1 - 0.12, z1 - 0.12], [x0 + 0.12, z1 - 0.12], [x0 + 0.12, z0 + 0.12]].map(([a, b]) => { const [x, z] = S.w(a, b); return [x, yT, z]; });
    ARCH.woodRailing(S.kit, P, { height: 0.5, postSp: 1.2, style: 'hua', pattern: 'zhi', frame: 'red', lattice: 'red', accent: 'red', detail: det });
  }
  const [cx, cz] = S.w((x0 + x1) / 2, (z0 + z1) / 2);
  (S.engine.slots.field ||= []).push({ pos: [cx, yT - 0.07, cz], facing: S.head('S'), size: [x1 - x0 - 2 * t, z1 - z0 - 2 * t], tag: 'field', kind: 'flower' });
  S.engine.footprints.addRect(cx, cz, (x1 - x0) / 2, (z1 - z0) / 2, S.rotY, 'yihong-bed');
}

/** 地面草丛挂点（flora 消费） */
function herb(S, lx, lz, r, kind) {
  const [x, z] = S.w(lx, lz);
  (S.engine.slots.herb ||= []).push({ pos: [x, S.top, z], size: r, tag: 'herb', kind });
}
/** 攀援挂点（flora 消费）：face 为局部朝向（度，0 = 院落正面） */
function vine(S, lx, lz, face, size, host, y) {
  const [x, z] = S.w(lx, lz);
  (S.engine.slots.vine ||= []).push({ pos: [x, y ?? S.top, z], facing: S.head(face), size, tag: 'vine', host, flower: 'rose' });
}

/**
 * 蔷薇架：两排木柱、顶上纵横木条，长 x0..x1，中线 z；柱上推 vine 挂点（host 'column'），架顶推一个横向 vine（host 'wall'，朝上）
 */
function pergola(engine, S, x0, x1, z, det) {
  const mb = S.kit.mb('wood');
  const y0 = S.top, H = 2.5, d = 1.25, sp = 2.35;
  const n = Math.max(2, Math.round((x1 - x0) / sp));
  const M = new THREE.Matrix4().makeTranslation(S.cx, 0, S.cz).multiply(new THREE.Matrix4().makeRotationY(S.rotY));
  mb.push(); mb.apply(M);
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    for (const s of [-1, 1]) {
      box(mb, [x - 0.07, y0 - 0.2, z + s * d - 0.07], [x + 0.07, y0 + H, z + s * d + 0.07], { aux: [0.1, 0.5, 0.3, 0] });
      vine(S, x, z + s * d, s > 0 ? 0 : 180, [0.14, H], 'column');   // 柱：pos = 柱脚中心，size[0] = 柱径（flora 约定）
    }
    // 横梁
    box(mb, [x - 0.06, y0 + H - 0.02, z - d - 0.35], [x + 0.06, y0 + H + 0.12, z + d + 0.35], { aux: [0.1, 0.5, 0.3, 0] });
  }
  // 纵条（顶上一层细木条）
  const nl = det > 0.5 ? 6 : 3;
  for (let k = 0; k <= nl; k++) {
    const zz = z - d - 0.25 + ((2 * d + 0.5) * k) / nl;
    box(mb, [x0 - 0.4, y0 + H + 0.12, zz - 0.035], [x1 + 0.4, y0 + H + 0.2, zz + 0.035], { aux: [0.1, 0.5, 0.3, 0] });
  }
  mb.pop();
  // 架顶整片蔷薇（水平挂点，供 flora 铺满架顶）
  const [wx, wz] = S.w((x0 + x1) / 2, z);
  (engine.slots.vine ||= []).push({ pos: [wx, y0 + H + 0.2, wz], facing: S.head('S'), size: [x1 - x0 + 0.8, 2 * d + 0.7], tag: 'vine', host: 'wall', flower: 'rose', horizontal: true });
  engine.footprints.addRect(wx, wz, (x1 - x0) / 2 + 0.5, d + 0.4, S.rotY, 'yihong-pergola');
}

/**
 * 一带水池（后院东侧）：石砌池壁 + 压面石，水面用 water 模块的 createPoolWater（没有 water 模块时略去水面）。
 */
function pool(engine, S, x0, x1, z0, z1) {
  const st = S.kit.mb('bluestone');
  const yT = S.top + 0.22, yW = S.top - 0.12, yBed = Math.min(S.top - 1.0, heightAt(...S.w((x0 + x1) / 2, (z0 + z1) / 2)) - 0.9);
  const M = new THREE.Matrix4().makeTranslation(S.cx, 0, S.cz).multiply(new THREE.Matrix4().makeRotationY(S.rotY));
  st.push(); st.apply(M);
  const t = 0.45;
  // 池壁（内壁可见）+ 压面石
  box(st, [x0 - t, yBed, z0 - t], [x1 + t, yT, z0], { aux: [0.2, 0.6, 0.5, 0] });
  box(st, [x0 - t, yBed, z1], [x1 + t, yT, z1 + t], { aux: [0.2, 0.6, 0.5, 0] });
  box(st, [x0 - t, yBed, z0], [x0, yT, z1], { aux: [0.2, 0.6, 0.5, 0] });
  box(st, [x1, yBed, z0], [x1 + t, yT, z1], { aux: [0.2, 0.6, 0.5, 0] });
  // 池底（深色）
  box(st, [x0, yBed, z0], [x1, yBed + 0.05, z1], { aux: [0.9, 0.1, 0.0, 0], faces: { bottom: false } });
  st.pop();
  const [cx, cz] = S.w((x0 + x1) / 2, (z0 + z1) / 2);
  engine.footprints.addRect(cx, cz, (x1 - x0) / 2 + t, (z1 - z0) / 2 + t, S.rotY, 'yihong-pool');
  const shape = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([a, b]) => S.w(a, b));
  return { shape, level: yW, depth: yW - yBed };
}
