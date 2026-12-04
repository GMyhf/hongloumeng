// 近景花草（flora）：真实几何的小植物，补 terrain 着色与 vegetation 树木之间的那一层。
//   墙根 / 台基根杂草与苔藓、甬路与铺地缝草、草地上的野花丛与车前莲座、树下铺地的落叶；
//   planter 挂点：牡丹台（peony）、菜畦（vegetable_bed）；
//   盆栽：arch-cn 殿堂台角（urn 挂点 tag 'hall'）、九州各殿踏跺两侧、西洋楼楼前的方桶柑橘球。
// 第 1 轮（大观园）：消费景区挂点 engine.slots.vine / herb / field（见 gardenSlots）——
//   蘅芜苑异草藤萝（第十七回"或有牵藤的，或有引蔓的，或垂山巅，或穿石隙，甚至垂檐绕柱，萦砌盘阶"；"藤萝薜荔""杜若蘅芜""紫芸青芷"）、
//   稻香村田畦（第十七回"分畦列亩，佳蔬菜花，漫然无际"；第十八回"一畦春韭绿，十里稻花香"）、
//   芦雪庵与紫菱洲的芦苇（第四十九回"四面都是芦苇掩覆"；第七十九回"蓼花苇叶"）。几何见 flora/garden.js、flora/fields.js。
// 第 2 轮：蔷薇架顶水平藤（horizontal:true，带花，第十七回"满架蔷薇、宝相"）；攀石藤按射线贴合叠石面；
//   芦苇丛混入红蓼（第七十九回"蓼花苇叶"），远景抽稀；蘅芜苑院内不撒野花，异草只有叶、红果（"或实若丹砂"）、
//   小黄花（"或花如金桂"）（第十七回"一株花木也无"）；土山坡上春花灌丛（黄刺玫、野蔷薇）与山花。
// 第 3 轮：季相按镜头切换（world/looks.js schemeOf）——雪景（第四十九回"一夜大雪"）野花、牡丹、地被藏起，草与芦苇换枯黄；
//   月夜（第七十六回中秋）花去掉、山坡花灌丛换只叶的几何。翠嶂（第十七回"白石崚嶒……上面苔藓成斑，藤萝掩映"）石面藤约四成
//   换成紫藤（叶大、垂藤成帘、淡紫花序）；主山南坡（镜头 10）灌丛加密放大，空当里成丛野草。
//   叶片材质 centroid 插值：修掉第 2 轮的黄绿"萤火虫"亮点与 hs1 的 NaN 紫斑（MSAA 外插，见 flora/foliage.js）。
// 全部实例化（props/lod.js 的 InstSet），每次 applyShot 按投影像素选 LOD；构建后写 engine.registry.flora。
// 贴地：flora/surface.js 俯视渲染各模块已建好的顶面（铺地、台基、地形），按 96 m 瓦片懒加载。
import * as THREE from 'three';
import { InstSet } from '../props/lod.js';
import { Parts, M } from '../props/geo.js';
import { C } from '../props/mats.js';
import { leafMaterial, swayDepthMaterial, FLORA_U } from '../flora/foliage.js';
import { TiledSurface } from '../flora/surface.js';
import * as PL from '../flora/plants.js';
import * as GD from '../flora/garden.js';
import { buildField, fieldToWorld } from '../flora/fields.js';
import { rockFitter } from '../flora/rockfit.js';
import { heightAt, waterSDF } from '../world/heightfield.js';
import * as HF from '../world/heightfield.js';
import { headingToRotY } from '../world/layout.js';
import { SHOTS } from '../world/shots.js';
import * as Lay from '../world/layout.js';
import { RNG } from '../core/rng.js';
import { schemeOf } from '../world/looks.js';
import { buildLawn } from '../flora/lawn.js';   // 第 5 轮 detail：近景草叶层

const D2R = Math.PI / 180;
let MATS = null;

function floraMats() {
  if (MATS) return MATS;
  MATS = {
    herb: leafMaterial({ name: 'flora-herb', kind: 'grass', midrib: 0.4, top: [1, 1, 1], under: [0.9, 0.92, 0.85], trans: [0.42, 0.4, 0.12], roughTop: 0.72, roughUnder: 0.85, specTop: 0.14, specUnder: 0.08 }), // r5：细叶片侧视时掠射 Fresnel 反射蓝天，暗处读成蓝紫点 → 压低镜面
    moss: leafMaterial({ name: 'flora-moss', kind: 'moss', midrib: 0, top: [1, 1, 1], under: [1, 1, 1], trans: [0.1, 0.12, 0.02], roughTop: 0.95, roughUnder: 0.95, specTop: 0.2, specUnder: 0.2 }),
    // 第 1 轮：藤叶（薜荔、藤萝）——革质略有光泽，透光弱于草
    vine: leafMaterial({ name: 'flora-vine', kind: 'ivy', midrib: 0.5, top: [1, 1, 1], under: [0.85, 0.9, 0.8], trans: [0.3, 0.32, 0.1], roughTop: 0.5, roughUnder: 0.8, specTop: 0.3, specUnder: 0.1 }),
    depth: swayDepthMaterial(),
    // 第 3 轮：雪景枯草（第四十九、五十回）——同一批几何，顶点色的青绿换算成枯黄（芦苇、杂草、狗尾草），按镜头换材质
    herbDry: leafMaterial({ name: 'flora-herb-dry', kind: 'grass', midrib: 0.3, top: [2.3, 1.05, 1.7], under: [2.0, 1.0, 1.5], trans: [0.22, 0.18, 0.06], roughTop: 0.8, roughUnder: 0.85, specTop: 0.1, specUnder: 0.06 }),
  };
  for (const m of [MATS.herb, MATS.moss, MATS.vine, MATS.herbDry]) m.userData.isFoliage = true;
  return MATS;
}

/** 植物库：每个物种若干变体，每个变体 [近景几何, 中景几何] */
function library(q) {
  const det = q.detail;
  const R = (s) => new RNG('flora-lib-' + s);
  const L = {};
  L.grass = [0, 1, 2, 3].map((i) => [
    PL.grassTuft(R('g' + i), { blades: Math.round((26 + i * 8) * (0.6 + 0.4 * det)), height: 0.16 + i * 0.07, radius: 0.04 + i * 0.015, dry: [0.06, 0.1, 0.18, 0.12][i], detail: det }),
    PL.grassTuft(R('g' + i), { blades: 10 + i * 2, height: 0.18 + i * 0.07, radius: 0.05 + i * 0.015, dry: 0.1, detail: 0.3 }),
  ]);
  L.foxtail = [0, 1].map((i) => [PL.foxtail(R('fx' + i), { stems: 4 + i * 3, height: 0.38 + i * 0.12, detail: det }), PL.grassTuft(R('fxm' + i), { blades: 12, height: 0.35, radius: 0.05, detail: 0.3 })]);
  L.rosette = [false, true].map((d, i) => [PL.rosette(R('ro' + i), { leaves: 8 + i * 3, r: 0.1 + i * 0.03, dandelion: d }), null]);
  L.flower = ['violet', 'yellow', 'white'].map((k, i) => [PL.wildflowers(R('wf' + i), { kind: k, stems: 7 + i * 2, height: 0.1 + i * 0.05, detail: det }), null]);
  L.moss = [0, 1, 2].map((i) => [PL.mossCushion(R('m' + i), { r: 0.12 + i * 0.08, h: 0.025 + i * 0.01 }), null]);
  L.litter = [0, 1].map((i) => [PL.leafLitter(R('lt' + i), { n: 10 + i * 8, r: 0.35 + i * 0.25 }), null]);
  const PC = ['pink', 'red', 'white', 'purple', 'rose'];
  // 第 6 轮：牡丹加第三级远景粗级（detail 0.1，约为中级的 1/8），镜头 1 远处的几处牡丹台不再按中级画
  L.peony = PC.map((c, i) => [PL.peony(R('pe' + i), { color: c, h: 0.85, r: 0.5, flowers: 8 + (i % 3) * 2, detail: det }), PL.peony(R('pe' + i), { color: c, h: 0.85, r: 0.5, flowers: 6, detail: 0.3 }), PL.peony(R('pe' + i), { color: c, h: 0.85, r: 0.5, flowers: 5, detail: 0.1 })]);
  L.shaoyao = ['pink', 'rose', 'white'].map((c, i) => [PL.peony(R('sy' + i), { color: c, herb: true, h: 0.75, r: 0.4, flowers: 10, detail: det }), null]);
  L.cabbage = [0, 1].map((i) => [PL.cabbage(R('cb' + i), { r: 0.15 + i * 0.03 }), null]);
  L.scallion = [[PL.scallions(R('sc'), { len: 1.0, n: 12 }), null]];
  L.pomegranate = [0, 1].map((i) => [PL.pomegranate(R('pg' + i), { h: 1.0 + i * 0.25, r: 0.42 + i * 0.08, flowers: 14 + i * 6, detail: det }), PL.pomegranate(R('pg' + i), { h: 1.0 + i * 0.25, r: 0.42 + i * 0.08, flowers: 10, detail: 0.25 })]);
  L.citrus = [[PL.citrus(R('ct'), { h: 1.7, r: 0.55, detail: det }), PL.citrus(R('ct'), { h: 1.7, r: 0.55, fruits: 14, detail: 0.2 })]];
  // 第 1 轮：藤萝异草、芦苇、秧苗、菜花（src/flora/garden.js）。藤片为 1.5 × 1.5 m 单元，按挂点尺寸铺排
  L.vine = [0, 1, 2].map((i) => [GD.vineWall(R('vw' + i), { w: 1.5, h: 1.5, detail: det }), GD.vineWall(R('vw' + i), { w: 1.5, h: 1.5, detail: 0.3 })]);
  L.vineHang = [0, 1].map((i) => [GD.vineWall(R('vh' + i), { w: 1.5, h: 1.5, hang: 4, depth: 0.12, detail: det }), GD.vineWall(R('vh' + i), { w: 1.5, h: 1.5, hang: 4, depth: 0.12, detail: 0.3 })]);
  // 第 2 轮：蔷薇宝相（带花的藤片，架顶与架柱）
  L.vineRose = [0, 1, 2].map((i) => [GD.vineWall(R('vr' + i), { w: 1.5, h: 1.5, flowers: 0.13, detail: det }), GD.vineWall(R('vr' + i), { w: 1.5, h: 1.5, flowers: 0.13, detail: 0.3 })]);
  // 第 3 轮：翠嶂"藤萝掩映"——紫藤（叶放大 1.5 倍、主藤加密、垂藤成帘，暮春淡紫花序下垂），远看成片
  L.vineWis = [0, 1].map((i) => [GD.vineWall(R('vwis' + i), { w: 1.5, h: 1.5, leafK: 1.5, dens: 1.2, flowers: 0.05, flowerKind: 'wisteria', detail: det }), GD.vineWall(R('vwis' + i), { w: 1.5, h: 1.5, leafK: 1.5, dens: 1.2, flowers: 0.05, flowerKind: 'wisteria', detail: 0.3 })]);
  L.vineWisHang = [0, 1].map((i) => [GD.vineWall(R('vwish' + i), { w: 1.5, h: 1.5, hang: 6, hangLen: [0.8, 1.7], depth: 0.14, leafK: 1.4, flowers: 0.06, flowerKind: 'wisteria', detail: det }), GD.vineWall(R('vwish' + i), { w: 1.5, h: 1.5, hang: 6, hangLen: [0.8, 1.7], depth: 0.14, leafK: 1.4, flowers: 0.06, flowerKind: 'wisteria', detail: 0.3 })]);
  L.vineRoseHang = [0, 1].map((i) => [GD.vineWall(R('vrh' + i), { w: 1.5, h: 1.5, hang: 5, depth: 0.12, flowers: 0.1, detail: det }), GD.vineWall(R('vrh' + i), { w: 1.5, h: 1.5, hang: 5, depth: 0.12, flowers: 0.1, detail: 0.3 })]);
  L.polygonum = [0, 1].map((i) => [GD.polygonumClump(R('pg' + i), { h: 1.15 + i * 0.3, r: 0.22 + i * 0.06, stems: 5 + i * 2, detail: det }), GD.polygonumClump(R('pg' + i), { h: 1.15 + i * 0.3, r: 0.22 + i * 0.06, stems: 5 + i * 2, detail: 0.3 })]);
  // 第 3 轮：白花变体恢复原种子 'hs1'。第 2 轮镜头 10 的黑紫斑（NaN）根因是多重采样下细叶片的 varying 外插（法线外插过零），
  // 已在 flora/foliage.js 的 leafMaterial 里改为 centroid 插值修掉，不再靠换种子绕开
  L.hillShrub = ['yellow', 'white', 'leaf', 'yellow'].map((k, i) => [GD.hillShrub(R('hs' + i), { h: 1.0 + (i % 3) * 0.25, r: 0.7 + (i % 2) * 0.25, kind: k, detail: det }), GD.hillShrub(R('hs' + i), { h: 1.0 + (i % 3) * 0.25, r: 0.7 + (i % 2) * 0.25, kind: k, detail: 0.3 })]);
  // 香草：0 紫 1 白 2 金 3 红；第 2 轮加 4 红果（丹砂）、5 只叶
  const FCOL = ['purple', 'white', 'gold', 'red', 'berry', 'none'];
  L.herbF = FCOL.map((c, i) => [GD.herbFragrant(R('hf' + i), { h: 0.42 + i * 0.05, r: 0.2 + i * 0.02, flower: c, detail: det }), GD.herbFragrant(R('hf' + i), { h: 0.42 + i * 0.05, r: 0.2 + i * 0.02, flower: c, detail: 0.3 })]);
  L.fern = [0, 1].map((i) => [GD.herbFern(R('fn' + i), { h: 0.4 + i * 0.12, detail: det }), GD.herbFern(R('fn' + i), { h: 0.4 + i * 0.12, detail: 0.3 })]);
  // 第 2 轮：芦苇加第三级远景粗级（成束宽叶条，见 garden.js reedSheaf）
  L.reed = [0, 1, 2].map((i) => [GD.reedClump(R('rd' + i), { h: 1.6 + i * 0.35, r: 0.3 + i * 0.08, culms: 10 + i * 3, detail: det }), GD.reedClump(R('rd' + i), { h: 1.6 + i * 0.35, r: 0.3 + i * 0.08, culms: 10 + i * 3, detail: 0.3 }), GD.reedSheaf(R('rs' + i), { h: 1.6 + i * 0.35, r: 0.3 + i * 0.08 })]);
  L.rice = [0, 1, 2].map((i) => [GD.riceHill(R('ri' + i), { h: 0.16 + i * 0.025, detail: det }), GD.riceHill(R('ri' + i), { h: 0.16 + i * 0.025, detail: 0.3 })]);
  L.rape = [0, 1].map((i) => [GD.rapeFlower(R('rp' + i), { h: 0.6 + i * 0.12, detail: det }), GD.rapeFlower(R('rp' + i), { h: 0.6 + i * 0.12, detail: 0.3 })]);
  return L;
}

/** 花盆（props 彩绘材质）：'jar' 青花缸盆、'celadon' 豆青釉、'tub' 西洋楼方木桶（朱漆金箍） */
function potGeo(kind, lod = 0) {
  const P = new Parts();
  const B = P.get('paint');
  const seg = lod === 0 ? 28 : 12;
  if (kind === 'tub') {
    B.set({ col: [0.32, 0.06, 0.035], z: 0.45, w: 0 });
    B.boxB(0.62, 0.55, 0.62, 0, 0.08);
    B.set({ col: C.gold, z: 0.35, w: 1 });
    for (const y of [0.14, 0.56]) B.boxB(0.64, 0.035, 0.64, 0, y);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { B.boxB(0.07, 0.66, 0.07, x * 0.31, 0.0, z * 0.31); B.sphere(0.045, M(x * 0.31, 0.7, z * 0.31)); }
    B.set({ col: [0.06, 0.045, 0.03], z: 0.95, w: 0, ao: 0.6 });
    B.boxB(0.56, 0.01, 0.56, 0, 0.6);
    return { parts: P.build(), top: 0.61 };
  }
  const glaze = kind === 'celadon' ? [0.36, 0.46, 0.36] : [0.62, 0.62, 0.6];
  B.set({ col: glaze, z: 0.12, w: 0 });
  const prof = [[0.001, 0], [0.2, 0], [0.24, 0.03], [0.3, 0.2], [0.33, 0.36], [0.34, 0.42], [0.37, 0.44], [0.37, 0.47], [0.33, 0.47], [0.31, 0.43]];
  if (kind === 'jar') {
    // 青花：白釉身 + 三道钴蓝带
    B.lathe(prof, seg, null, { colFn: (x, y) => (Math.abs(y - 0.3) < 0.07 || (y > 0.4 && y < 0.445) || (y > 0.05 && y < 0.08) ? [0.04, 0.08, 0.32] : glaze) });
  } else B.lathe(prof, seg);
  B.set({ col: [0.05, 0.035, 0.025], z: 0.95, ao: 0.6 });
  B.cyl(0.31, 0.31, 0.005, seg, M(0, 0.42, 0));
  // 盆托（矮木座）
  B.set({ col: [0.12, 0.05, 0.03], z: 0.5, ao: 1 });
  B.cyl(0.22, 0.24, 0.05, Math.min(seg, 16), M(0, -0.05, 0));
  return { parts: P.build().map((p) => { p.geo.translate(0, 0.05, 0); return p; }), top: 0.47 };
}

// 地被物种（铺地缝草、墙根杂草、草地野花、落叶）：投影像素下限
const GROUND_KINDS = new Set(['grass', 'foxtail', 'rosette', 'flower', 'moss', 'litter']);
const GROUND_CULL_PX = 12; // 约 0.3 m 的草丛在 4K 下 120 m 外只剩几像素的暗点（俯视镜头 1–5 全部在此之外）
// 第 6 轮：细叶草（杂草、狗尾草）的包围盒有十几像素时，单根叶片仍远不足一像素，背光处读成成簇的黑点
// （镜头 1 金水河南岸栏杆脚下，距机位约 85 m）。细叶类提高到 20 px：4K 下 0.3 m 草丛只在约 50 m 内出现。
const THIN_CULL_PX = 20;
const THIN_KINDS = new Set(['grass', 'foxtail']);
// 第 1 轮：秧苗只是 0.2 m 的几片细叶，投影不足 5 px 时交给田面着色器的色斑
const SMALL_CULL = { rice: 7, rape: 3 };

/** 一组 InstSet 的小工厂（按物种变体） */
class Sets {
  constructor(lib, M) { this.lib = lib; this.M = M; this.sets = new Map(); }
  get(kind, v, pxNear = 14, pxMid = 2.5, mat = null, pxFar = 0) {
    const key = kind + v;
    let s = this.sets.get(key);
    if (!s) {
      const [near, mid, far] = this.lib[kind][v];
      const mm = mat || (kind === 'moss' ? this.M.moss : this.M.herb);
      const lv = [{ parts: [{ geo: near, mat: mm, depth: this.M.depth }], px: mid ? pxNear : pxMid }];
      if (mid) lv.push({ parts: [{ geo: mid, mat: mm, depth: this.M.depth }], px: pxMid });
      // 可选第三级（远景粗级）：投影介于 pxFar 与 pxMid 之间；远景粗级不投影（几像素的花丛阴影看不出）
      if (mid && far && pxFar > 0) lv.push({ parts: [{ geo: far, mat: mm, depth: this.M.depth }], px: pxFar, cast: false });
      // 第 5 轮：地被（草、苔、野花、落叶）投影小于 GROUND_CULL_PX 不画——亚像素的细叶在 4K 下只会是孤立的噪点
      const ground = GROUND_KINDS.has(kind);
      s = new InstSet('flora-' + key, lv, { cast: kind !== 'moss' && kind !== 'litter' && kind !== 'rice', cull: SMALL_CULL[kind] ?? (THIN_KINDS.has(kind) ? THIN_CULL_PX : ground ? GROUND_CULL_PX : 0) });
      // 真实尺寸（米）：近景几何包围盒的高、半宽取大者，用于按投影像素选 LOD
      near.computeBoundingBox();
      const bb = near.boundingBox;
      s.unit = Math.max(bb.max.y - bb.min.y, 0.5 * Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z), 0.02);
      this.sets.set(key, s);
    }
    return s;
  }
}

export async function build(engine) {
  const t0 = performance.now();
  const q = engine.quality;
  const S = engine.slots;
  const FM = floraMats();
  engine.onUpdate((t) => { FLORA_U.uFloraTime.value = t; });
  const lib = library(q);
  const tLib = performance.now() - t0;
  const sets = new Sets(lib, FM);
  const root = new THREE.Group();
  root.name = 'flora';
  const rng = new RNG('flora-place');
  const roots = engine.moduleRoots || {};
  const exclude = [...(roots.vegetation || []), ...(roots.water || []), ...(roots.fountains || []), ...(roots.clouds || [])];
  const surf = new TiledSurface(engine, { tile: 96, texel: 0.15, exclude });
  const F = engine.footprints;
  const stats = {};
  const bump = (k, n = 1) => { stats[k] = (stats[k] || 0) + n; };
  const dens = q.density;
  const IS_TEST = !!engine.__floraTest;
  // 离各镜头（1–10）机位的最近距离：远处稀一些（镜头 11 是千米级鸟瞰，不计）
  const cams = SHOTS.filter((s) => s.id <= 10).map((s) => s.pos);
  const camD = (x, z) => { let d = 1e9; for (const p of cams) d = Math.min(d, Math.hypot(x - p[0], z - p[2])); return d; };
  // 三维距离（含机位高度）：俯视镜头的水平距离会严重低估实际视距
  const camD3 = (x, y, z) => { let d = 1e9; for (const p of cams) d = Math.min(d, Math.hypot(x - p[0], y - p[1], z - p[2])); return d; };
  const keepFar = (x, z, near = 60, far = 420) => IS_TEST ? 1 : Math.max(0.25, 1 - Math.max(0, camD(x, z) - near) / (far - near));
  const groundOk = (x, z) => (IS_TEST ? true : waterSDF(x, z) > 0.6);
  const ignoreSoft = ['paving', 'path', 'pond', 'bridge', 'pier', 'fuhai-revet', 'trail'];
  const onBuilding = (x, z, r = 0.05) => F.query(x, z, r, ignoreSoft).length > 0;
  // 第 2 轮：不撒野花的院落（蘅芜苑：台地范围内）
  const BARE = (HF.PADS || []).filter((p) => p.name === '蘅芜苑' && p.bb).map((p) => p.bb);
  const inBare = (x, z) => BARE.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3]);
  const addPlant = (kind, v, x, y, z, s, rot, pxN, pxM, pxF = 0) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(s, s, s));
    const set = sets.get(kind, v, pxN, pxM, null, pxF);
    set.add(m, set.unit * s);
    bump(kind);
  };

  // ------------------------------------------------------------------ 1. 墙根 / 台基根：杂草、苔藓
  const hard = F.items.filter((it) => !ignoreSoft.includes(it.tag) && it.type === 'r' && !/specimen|rock|jet|pool/.test(it.tag));
  const step = 0.4 / Math.sqrt(dens);
  for (const it of String(engine.params?.get?.('floraSkip') || '').includes('hard') ? [] : hard) {
    const per = 4 * (it.hw + it.hd);
    if (per > 600) continue;
    const kf = keepFar(it.x, it.z);
    if (kf <= 0.26 && rng.random() < 0.5) continue;
    const n = Math.floor(per / step);
    for (let i = 0; i < n; i++) {
      // 沿矩形周边取点（局部坐标），外推 0.12–0.35 m
      let u = (i + rng.random()) * step, lx, lz, nx, nz;
      const W = 2 * it.hw, D = 2 * it.hd;
      if (u < W) { lx = -it.hw + u; lz = it.hd; nx = 0; nz = 1; }
      else if ((u -= W) < D) { lx = it.hw; lz = it.hd - u; nx = 1; nz = 0; }
      else if ((u -= D) < W) { lx = it.hw - u; lz = -it.hd; nx = 0; nz = -1; }
      else { u -= W; lx = -it.hw; lz = -it.hd + u; nx = -1; nz = 0; }
      const off = rng.range(0.1, 0.35);
      lx += nx * off; lz += nz * off;
      // 局部 → 世界（footprints 约定：局部 z 轴 = (sin, cos)）
      const x = it.x + lx * it.cos + lz * it.sin, z = it.z - lx * it.sin + lz * it.cos;
      // 成簇：低频噪声决定一段墙根是否长草；维护良好的宫苑总体偏稀
      const cl = 0.5 + 0.5 * Math.sin(x * 0.37 + z * 0.21) * Math.cos(x * 0.13 - z * 0.29);
      if (rng.random() > (0.22 + 0.6 * cl * cl) * kf) continue;
      if (!groundOk(x, z) || onBuilding(x, z, 0.04)) continue;
      const y = surf.h(x, z);
      if (Math.abs(y - heightAt(x, z)) > 3.5 && !IS_TEST) continue;
      const r = rng.random();
      // 苔藓垫贴地发暗，远看是黑斑：只在机位三维距离 50 m 内放（远处改成杂草；第 6 轮由水平 80 m 改为三维 50 m）
      if (r < 0.3 && (IS_TEST || camD3(x, y, z) < 50)) addPlant('moss', rng.int(0, 2), x, y, z, rng.range(0.7, 1.3), rng.range(0, 6.28), 10, 2);
      else if (r < 0.3) addPlant('grass', rng.int(1, 3), x, y, z, rng.range(0.7, 1.1), rng.range(0, 6.28), 14, 2.5);
      else if (r < 0.42) addPlant('foxtail', rng.int(0, 1), x, y, z, rng.range(0.8, 1.15), rng.range(0, 6.28), 16, 2.5);
      else if (r < 0.5) addPlant('rosette', rng.int(0, 1), x, y, z, rng.range(0.8, 1.2), rng.range(0, 6.28), 6, 2);
      else addPlant('grass', rng.int(0, 3), x, y, z, rng.range(0.7, 1.2), rng.range(0, 6.28), 14, 2.5);
    }
  }

  // ------------------------------------------------------------------ 2. 铺地 / 甬路缝草 + 树下落叶
  const pav = F.items.filter((it) => (it.tag === 'paving' || it.tag === 'path') && it.type === 'r');
  // 第 5 轮：砖缝草——只长在方砖接缝上（局部坐标吸附到 0.64 m 砖格线），且只在离机位 45 m 内；
  // 远处的海墁不再撒（俯视镜头 1–5 都在 100 m 以外，原来的孤立草点在 4K 下读成脏点）。不放苔藓垫。
  const JOINT = 0.64;
  for (const it of pav) {
    const area = 4 * it.hw * it.hd;
    if (area > 40000) continue;
    if (!IS_TEST && camD(it.x, it.z) - Math.hypot(it.hw, it.hd) > 45) continue;
    const n = Math.round(area * 0.25 * dens);
    for (let i = 0; i < n; i++) {
      let lx = rng.range(-it.hw, it.hw), lz = rng.range(-it.hd, it.hd);
      if (rng.random() < 0.5) lx = Math.round(lx / JOINT) * JOINT; else lz = Math.round(lz / JOINT) * JOINT;
      const x = it.x + lx * it.cos + lz * it.sin, z = it.z - lx * it.sin + lz * it.cos;
      const p = IS_TEST ? 0.5 : 0.5 * Math.exp(-camD(x, z) / 14);
      if (rng.random() > p) continue;
      if (onBuilding(x, z, 0.1)) continue;
      const y = surf.h(x, z);
      addPlant('grass', 0, x, y, z, rng.range(0.3, 0.5), rng.range(0, 6.28), 10, 2);
    }
  }
  for (const s of S.specimen_tree || []) {
    const [tx, , tz] = s.pos;
    const kf = keepFar(tx, tz);
    const n = Math.round(4 * dens * kf + rng.random());
    for (let i = 0; i < n; i++) {
      const [dx, dz] = rng.disk();
      const x = tx + dx * 4.5, z = tz + dz * 4.5;
      if (onBuilding(x, z, 0.3) || !groundOk(x, z)) continue;
      addPlant('litter', rng.int(0, 1), x, surf.h(x, z), z, rng.range(0.8, 1.2), rng.range(0, 6.28), 6, 2);
    }
  }

  // ------------------------------------------------------------------ 3. 草地野花（景区周边的非铺装地面）
  const anchors = [];
  // 大观园：各院落四周（layout.SITES）
  for (const st of Object.values(Lay.SITES)) anchors.push([st.center[0], st.center[1], 40]);
  if (IS_TEST) anchors.push([0, 0, 12]);
  // 调试：?floraSkip=wild,herb,hard（逗号分隔）跳过某一节
  const SKIP = String(engine.params?.get?.('floraSkip') || '').split(',');
  for (const [ax, az, R] of SKIP.includes('wild') ? [] : anchors) {
    if (!Number.isFinite(ax) || !Number.isFinite(az)) continue;
    const xi = ax >= 1200; // 西洋楼：修剪草坪，只点缀极少的小白花与三叶草状莲座
    const n = Math.round(R * R * (xi ? 0.05 : 0.4) * dens);
    for (let i = 0; i < n; i++) {
      const [dx, dz] = rng.disk();
      const x = ax + dx * R, z = az + dz * R;
      if (!groundOk(x, z) || F.query(x, z, 0.3, ['fuhai-clear']).length) continue;
      if (!IS_TEST && inBare(x, z)) continue;   // 第 2 轮：蘅芜苑院内"一株花木也无"
      const near = IS_TEST ? 1 : 0.25 + 0.75 * Math.exp(-camD(x, z) / 40);
      if (rng.random() > near) continue;
      const y = surf.h(x, z);
      if (!IS_TEST && Math.abs(y - heightAt(x, z)) > 0.25) continue; // 落在别的东西上
      // r5：没登记占地的铺地（殿前海墁、台基散水）只高出地形几厘米，上一条拦不住 → 按顶面网格判断：
      // 只有顶面属于地形时才种野花（原来紫花地丁落在正大光明殿前铺地上，4K 下是一串蓝紫点）
      if (!IS_TEST) { const o = surf.obj(x, z); if (o && !/^terrain/.test(o.name || '')) continue; }
      const nrm = surf.normal(x, z, 0.3);
      if (nrm[1] < 0.85) continue;
      // 成片：噪声控制花斑
      const patch = 0.5 + 0.5 * Math.sin(x * 0.21 + Math.sin(z * 0.17) * 2.0) * Math.sin(z * 0.19 - x * 0.07);
      if (rng.random() > 0.15 + 0.85 * patch * patch) continue;
      const r = rng.random();
      if (xi) {
        if (r < 0.6) addPlant('flower', 2, x, y, z, rng.range(0.6, 0.9), rng.range(0, 6.28), 8, 2);
        else addPlant('rosette', 0, x, y, z, rng.range(0.5, 0.8), rng.range(0, 6.28), 6, 2);
        continue;
      }
      if (r < 0.32) addPlant('flower', (Math.floor(patch * 7 + x * 0.01) % 3 + 3) % 3, x, y, z, rng.range(0.8, 1.25), rng.range(0, 6.28), 8, 2);
      else if (r < 0.5) addPlant('rosette', rng.int(0, 1), x, y, z, rng.range(0.8, 1.2), rng.range(0, 6.28), 6, 2);
      else if (r < 0.62) addPlant('foxtail', rng.int(0, 1), x, y, z, rng.range(0.8, 1.2), rng.range(0, 6.28), 16, 2.5);
      else addPlant('grass', rng.int(1, 3), x, y, z, rng.range(0.8, 1.2), rng.range(0, 6.28), 14, 2.5);
    }
  }

  // ------------------------------------------------------------------ 4. planter 挂点：牡丹台、菜畦
  const bedParts = new Parts();
  for (const s of S.planter || []) {
    const k = s.species || s.tag;
    const [x, y0, z] = s.pos;
    const y = Math.max(y0, IS_TEST ? y0 : surf.h(x, z) - 0.05);
    const rot = headingToRotY(s.facing ?? 180);
    if (k === 'peony') {
      // 牡丹台：挂点占一段花台，铺一块松土，网格错落种满；宽度取到同排相邻挂点的距离
      let dNN = 4;
      for (const o of S.planter) if (o !== s && o.tag === 'peony' && Math.abs(o.pos[1] - y0) < 0.1) dNN = Math.min(dNN, Math.hypot(o.pos[0] - x, o.pos[2] - z));
      const bw = Math.max(1.2, dNN * 0.94), bd = Math.min(2.8, Math.max(1.2, bw * 0.75));
      const B = bedParts.get('paint');
      B.set({ col: [0.085, 0.06, 0.04], z: 0.97, w: 0, ao: 0.9 });
      B.box(bw, 0.05, bd, M(x, y0 - 0.03, z, rot));
      const nx = Math.max(1, Math.round(bw / 0.8)), nz = Math.max(1, Math.round(bd / 0.8));
      const ci = rng.int(0, 4);
      for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
        if (rng.random() < 0.12) continue;
        const lx = (a - (nx - 1) / 2) * (bw / nx) + rng.range(-0.12, 0.12), lz = (b - (nz - 1) / 2) * (bd / nz) + rng.range(-0.12, 0.12);
        const px = x + lx * Math.cos(rot) + lz * Math.sin(rot), pz = z - lx * Math.sin(rot) + lz * Math.cos(rot);
        // 同一块花台以一两种颜色为主
        const v = rng.random() < 0.7 ? ci : rng.int(0, 4);
        addPlant('peony', v, px, y0 + 0.01, pz, rng.range(0.8, 1.1), rng.range(0, 6.28), 30, 12, 3);
      }
    } else if (k === 'vegetable_bed' || k === 'vegetable') {
      // 菜畦：3 × 1.3 m 的垄（土垄 + 青砖埂），垄上两行白菜或三行葱
      const len = 3 * (s.size ? s.size / 3 : 1), wid = 1.3;
      const B = bedParts.get('paint');
      const m = M(x, y, z, rot);
      B.set({ col: [0.06, 0.042, 0.03], z: 0.97, w: 0, ao: 0.85 });
      B.box(wid, 0.12, len, m.clone().multiply(M(0, 0.04, 0)));
      // 土面起伏的垄沟
      for (let r = 0; r < 3; r++) { B.set({ col: [0.075, 0.052, 0.036], z: 0.97, ao: 0.9 }); B.box(0.26, 0.05, len - 0.3, m.clone().multiply(M(-0.4 + r * 0.4, 0.1, 0))); }
      B.set({ col: [0.16, 0.17, 0.17], z: 0.8, ao: 1 });
      for (const sx of [-1, 1]) B.box(0.1, 0.14, len + 0.1, m.clone().multiply(M(sx * (wid / 2 + 0.05), 0.04, 0)));
      for (const sz of [-1, 1]) B.box(wid + 0.2, 0.14, 0.1, m.clone().multiply(M(0, 0.04, sz * (len / 2 + 0.05))));
      const useCab = (Math.round(x * 7 + z * 3) & 1) === 0;
      if (useCab) {
        for (const r of [-0.3, 0.3]) for (let i = 0; i < 7; i++) {
          const lz = -len / 2 + 0.25 + i * ((len - 0.5) / 6);
          const px = x + r * Math.cos(rot) + lz * Math.sin(rot), pz = z - r * Math.sin(rot) + lz * Math.cos(rot);
          addPlant('cabbage', rng.int(0, 1), px, y + 0.14, pz, rng.range(0.85, 1.15), rng.range(0, 6.28), 10, 2);
        }
      } else {
        for (const r of [-0.4, 0, 0.4]) for (const lz of [-len / 4, len / 4]) {
          const px = x + r * Math.cos(rot) + lz * Math.sin(rot), pz = z - r * Math.sin(rot) + lz * Math.cos(rot);
          addPlant('scallion', 0, px, y + 0.14, pz, 1, rot + rng.range(-0.02, 0.02), 10, 2);
        }
      }
      bump('vegetable_bed');
    }
  }
  if (bedParts.map.size) {
    for (const p of bedParts.build()) {
      const mesh = new THREE.Mesh(p.geo, (await import('../props/mats.js')).matFor(p.key));
      mesh.name = 'flora-vegbeds'; mesh.castShadow = true; mesh.receiveShadow = true;
      root.add(mesh);
    }
  }

  // ------------------------------------------------------------------ 5. 盆栽
  const pots = { jar: null, celadon: null, tub: null };
  const potSets = {};
  const potSet = (kind) => {
    if (!potSets[kind]) {
      const g0 = potGeo(kind, 0), g1 = potGeo(kind, 1);
      pots[kind] = g0.top;
      potSets[kind] = new InstSet('flora-pot-' + kind, [{ parts: g0.parts, px: 30 }, { parts: g1.parts, px: 3 }]);
    }
    return potSets[kind];
  };
  const placedPots = [];
  const potFree = (x, z) => placedPots.every(([px, pz]) => Math.hypot(px - x, pz - z) > 0.9);
  const addPot = (kind, plant, x, y, z, rot, s = 1, ps = s) => {
    if (!potFree(x, z)) return false;
    placedPots.push([x, z]);
    if (!IS_TEST) F.addCircle(x, z, 0.45 * s, 'flora-pot');
    const set = potSet(kind);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(s, s, s));
    set.add(m, 0.6 * s);
    addPlant(plant, plant === 'citrus' ? 0 : rng.int(0, 1), x, y + pots[kind] * s - 0.02, z, ps, rot + 0.7, 24, 3);
    bump('pot');
    return true;
  };
  // 5a. arch-cn 殿堂台角 / 景区盆花位（urn 挂点 tag 'hall'）：第 5 轮覆盖率 ≈ 90%（原约一半）。
  //     盆景以石榴为主，约四分之一换成金桔球（柑橘，缩小到盆景尺度）；同一处成对的两盆用同一种
  const pairKey = (s) => `${s.site || ''}|${Math.round(s.pos[1] * 4)}|${Math.round(Math.abs(s.pos[0] - (engine.registry.fuhai?.sites?.find((t) => t.name === s.site)?.origin?.[0] ?? s.pos[0])) * 2)}|${Math.round(s.pos[2] * 2)}`;
  const pairPlant = new Map();
  for (const s of S.urn || []) {
    if (s.tag !== 'hall' || s.kind) continue;
    if (rng.random() > 0.9) continue;
    const [x, y, z] = s.pos;
    const key = pairKey(s);
    let plant = pairPlant.get(key);
    if (!plant) { plant = rng.random() < 0.25 ? 'citrus' : 'pomegranate'; pairPlant.set(key, plant); }
    if (plant === 'citrus') addPot('celadon', 'citrus', x, y, z, rng.range(0, 6.28), 1.0, 0.62);
    else addPot(rng.chance(0.5) ? 'jar' : 'celadon', 'pomegranate', x, y, z, rng.range(0, 6.28), rng.range(1.1, 1.3));
  }
  // 5b. 九州各殿踏跺两侧（由匾额挂点找殿前沿）
  for (const s of S.plaque || []) {
    if (!s.site || !engine.registry.jiuzhou?.sites?.[s.site]) continue;
    const f = (s.facing ?? 180) * D2R, dir = [Math.sin(f), -Math.cos(f)], left = [dir[1], -dir[0]];
    let d = 0.5;
    while (d < 25 && onBuilding(s.pos[0] + dir[0] * d, s.pos[2] + dir[1] * d, 0.05)) d += 0.25;
    if (d >= 25) continue;
    const kf = keepFar(s.pos[0], s.pos[2]);
    if (rng.random() > 0.35 + 0.65 * kf) continue;
    for (const sg of [-1, 1]) {
      const lat = 2.6 + rng.range(0, 0.6);
      const x = s.pos[0] + dir[0] * (d + 0.9) + left[0] * lat * sg, z = s.pos[2] + dir[1] * (d + 0.9) + left[1] * lat * sg;
      if (onBuilding(x, z, 0.35) || !groundOk(x, z)) continue;
      const y = surf.h(x, z);
      if (Math.abs(surf.edge(x, z, 0.4)) > 0.12) continue; // 不压在台阶 / 台沿上
      addPot('jar', 'pomegranate', x, y, z, rng.range(0, 6.28), rng.range(1.25, 1.45));
    }
  }
  // 5c. 西洋楼：主要楼前成对的方桶柑橘球
  for (const [name, b] of Object.entries(engine.registry.xiyanglou?.buildings || {})) {
    if (!b.min || !b.max || /xianfa|线法|maze|黄花|huanghua/.test(name)) continue;
    const f = (b.heading ?? 180) * D2R, dir = [Math.sin(f), -Math.cos(f)], left = [dir[1], -dir[0]];
    const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
    const hx = (b.max[0] - b.min[0]) / 2, hz = (b.max[2] - b.min[2]) / 2;
    const halfDepth = Math.abs(dir[0]) * hx + Math.abs(dir[1]) * hz, halfW = Math.abs(left[0]) * hx + Math.abs(left[1]) * hz;
    for (const lat of [0.25, 0.42]) for (const sg of [-1, 1]) {
      const x = cx + dir[0] * (halfDepth + 2.5) + left[0] * halfW * lat * 2 * sg, z = cz + dir[1] * (halfDepth + 2.5) + left[1] * halfW * lat * 2 * sg;
      if (F.query(x, z, 0.6).length || !groundOk(x, z) || waterSDF(x, z) < 2) continue;
      const y = surf.h(x, z);
      if (Math.abs(y - heightAt(x, z)) > 0.4 || surf.edge(x, z, 0.5) > 0.1) continue;
      addPot('tub', 'citrus', x, y, z, headingToRotY(b.heading ?? 180), 1);
    }
  }

  // 5d. 西洋楼镜头（6–10）前景：沿视线方向成对排列的方桶柑橘（铜版画里花园甬路两侧的盆树）
  if (!IS_TEST && engine.registry.xiyanglou) {
    const asp = 1672 / 941;
    for (const sh of SHOTS.filter((t) => t.id >= 6 && t.id <= 10)) {
      const [cx, , cz] = sh.pos;
      let dx = sh.target[0] - cx, dz = sh.target[2] - cz;
      const dl = Math.hypot(dx, dz); dx /= dl; dz /= dl;
      const lx = -dz, lz = dx;
      const th = Math.tan((sh.fov * D2R) / 2) * asp * 0.85;
      const ok = (x, z) => {
        if (!groundOk(x, z) || waterSDF(x, z) < 1.5) return null;
        // 西洋楼整楼包围盒（含前庭）都登记为 'xiyanglou'，这里只靠顶面判断：平整、在地形附近、低于机位
        if (F.query(x, z, 0.8, ['paving', 'path', 'trail', 'xiyanglou']).length) return null;
        const y = surf.h(x, z), g = heightAt(x, z);
        if (y < g - 1 || y > g + 6 || y > sh.pos[1] - 1.5) return null;
        if (surf.edge(x, z, 0.6) > 0.04 || surf.edge(x, z, 1.4) > 0.08) return null;
        return y;
      };
      let best = null;
      for (const L of [5, 6.5, 8, 10, 12.5, 15]) {
        const row = [];
        for (let d = 10; d < 60 && row.length < 4; d += 0.5) {
          if (L / d > th) continue;
          if (row.length && d - row[row.length - 1].d < 7) continue;
          const xa = cx + dx * d + lx * L, za = cz + dz * d + lz * L, xb = cx + dx * d - lx * L, zb = cz + dz * d - lz * L;
          const ya = ok(xa, za), yb = ok(xb, zb);
          if (ya === null || yb === null || Math.abs(ya - yb) > 0.3) continue;
          row.push({ d, a: [xa, ya, za], b: [xb, yb, zb] });
        }
        if (row.length >= 2 && (!best || row.length > best.length)) best = row;
        if (best && best.length >= 3) break;
      }
      for (const r of best || []) for (const p of [r.a, r.b]) addPot('tub', 'citrus', p[0], p[1], p[2], Math.atan2(dx, dz), 1.15);
      if (best) bump('xiyang-row-' + sh.id, best.length);
    }
  }

  // ------------------------------------------------------------------ 6. 第 1 轮：藤萝、异草、田畦挂点
  const tG0 = performance.now(), tiles0 = surf.renders;
  await gardenSlots({ engine, S, sets, FM, root, rng: new RNG('flora-garden'), surf, IS_TEST, camD3, bump, inBare });
  const tG1 = performance.now(), tiles1 = surf.renders;
  hillShrubs({ engine, sets, rng: new RNG('flora-hill'), surf, IS_TEST, camD3, bump });
  bump('ms-garden', Math.round(tG1 - tG0)); bump('tiles-garden', tiles1 - tiles0);
  bump('ms-hill', Math.round(performance.now() - tG1)); bump('tiles-hill', surf.renders - tiles1);

  // ------------------------------------------------------------------ 收尾
  for (const s of sets.sets.values()) s.attach(engine, root);
  installSeasons(engine, sets, FM, lib);
  for (const s of Object.values(potSets)) s.attach(engine, root);
  engine.add(root);
  // 第 5 轮 detail：近景草叶层（< 25 m 的真实草叶，随机位连续淡出、世界固定，见 flora/lawn.js）；?floraSkip=lawn 关闭
  if (!IS_TEST && !SKIP.includes('lawn')) {
    const lw = buildLawn(engine, { exclude: [...exclude, root] });
    if (lw) { engine.add(lw.group, { castShadow: false }); bump('lawn-blades', lw.stats.blades); console.log(`[flora] lawn: map ${lw.stats.map} (${lw.stats.occluders} occluders), ${lw.stats.blades} blade slots, ${(lw.stats.tris / 1e6).toFixed(2)}M tris max, ${lw.stats.ms} ms`); }
  }
  let tris = 0, inst = 0;
  for (const s of [...sets.sets.values(), ...Object.values(potSets)]) { tris += s.tris(); inst += s.count; }
  const ms = Math.round(performance.now() - t0);
  engine.registry.flora = { stats, instances: inst, surfaceTiles: surf.renders, buildMs: ms, surface: surf };
  console.log(`[flora] built in ${ms} ms (${q.name}; lib ${Math.round(tLib)} ms, ${surf.renders} surface tiles); ${inst} instances ${JSON.stringify(stats)}; shot tris ${(tris / 1e6).toFixed(2)}M`);
}

// ------------------------------------------------------------------ 第 3 轮：按镜头季相切换（可逆、确定性）
// 雪景（第四十九、五十回，镜头 12）：暮春的花（野花、牡丹芍药、油菜花、秧苗、红蓼、蔷薇、香草的花）收起；
//   杂草、狗尾草、芦苇、只叶香草换成枯黄（"芦雪广"四面枯苇）；落叶、车前莲座、蕨收起；苔藓与薜荔照旧（常绿）。
// 月夜（第七十六回中秋，镜头 13）：春花收起，山坡春花灌丛换成只叶的那一种（荆条、酸枣）；芦苇、红蓼照旧（"蓼花苇叶"）。
// 实现：InstSet 的 update 外面包一层——隐藏的组计数清零、不可见；换材质 / 换几何直接改各级 InstancedMesh。
const SNOW_HIDE = /^(flower|peony|shaoyao|rape|rice|polygonum|rosette|litter|fern|vineRose|vineWis|vcolR|cabbage|scallion|herbF[0-4])/;
const SNOW_DRY = /^(grass|foxtail|reed|herbF5)/;
const MOON_HIDE = /^(flower|peony|shaoyao|rape|vineWis)/;
function installSeasons(engine, sets, FM, lib) {
  engine.patchMaterial?.(FM.herbDry);
  const all = [...sets.sets.entries()];
  const leafShrub = lib.hillShrub?.[2];
  for (const [key, s] of all) {
    const orig = s.update.bind(s);
    s.update = (cam, H) => {
      if (s.hidden) { for (const im of s.meshes) { im.count = 0; im.visible = false; } return; }
      orig(cam, H);
    };
    // 各级原材质 / 原几何，切回暮春时复原
    s.__mats = s.levels.map((L) => (L.meshes || []).map((im) => im.material));
    s.__geos = s.levels.map((L) => (L.meshes || []).map((im) => im.geometry));
  }
  const apply = (sc) => {
    for (const [key, s] of all) {
      s.hidden = (sc === 'snow' && SNOW_HIDE.test(key)) || (sc === 'moon' && MOON_HIDE.test(key));
      const dry = sc === 'snow' && SNOW_DRY.test(key);
      // 月夜：开花的山坡灌丛（hillShrub0/1/3）换成只叶灌丛的几何（近景、中景两级）
      const leafOnly = sc === 'moon' && /^hillShrub[013]$/.test(key) && leafShrub;
      s.levels.forEach((L, li) => (L.meshes || []).forEach((im, pi) => {
        im.material = dry ? FM.herbDry : s.__mats[li][pi];
        im.geometry = leafOnly && leafShrub[li] ? leafShrub[li] : s.__geos[li][pi];
      }));
    }
  };
  const force = engine.params?.get?.('vegSeason');
  // 注意：InstSet 的 onShot（props/lod.js updateAll）可能先于本钩子注册，这里设置完再按当前镜头重排一次
  engine.onShot((shot) => { apply(force || schemeOf(shot?.id)); for (const [, s] of all) s.update(engine.camera, engine.height); });
}

// ------------------------------------------------------------------ 第 1 轮：藤萝、异草、田畦
/**
 * 消费景区挂点（原著依据见 src/flora/garden.js、src/flora/fields.js 文件头）：
 *   engine.slots.vine  [{ pos:[x,y,z]：藤片下缘中点，贴在墙面 / 石面上（柱：柱脚中心）, facing：叶面朝向（墙面外法线，罗盘度），
 *                         size:[宽, 高]（柱：[柱径, 高]）, host:'wall'|'rock'|'column' }]
 *   engine.slots.herb  [{ pos, size：半径 m, kind:'fragrant'（香草：杜若蘅芜、紫芸青芷）|'fern'（蕨、苔草）|'reed'（芦苇） }]
 *   engine.slots.field [{ pos：田块中心（地坪高）, facing, size:[宽, 深], kind:'rice'（秧田）|'veg'（菜畦）|'flower'（花畦） }]
 */
const HERB_SOFT = ['paving', 'path', 'pond', 'bridge', 'pier', 'trail', 'court', 'rock', 'rockery', 'rockface', 'revetment', 'specimen_tree', 'flora-pot'];
async function gardenSlots({ engine, S, sets, FM, root, rng, surf, IS_TEST, camD3, bump, inBare = () => false }) {
  const F = engine.footprints;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  /** q：可选的完整朝向（四元数）；缺省时绕 y 转 rotY */
  const inst = (kind, v, x, y, z, rotY, sx, sy, sz, size, pxN, pxM, mat = null, q = null) => {
    if (q) _q.copy(q); else _q.setFromAxisAngle(Y, rotY);
    _p.set(x, y, z); _s.set(sx, sy, sz); _m.compose(_p, _q, _s);
    const set = sets.get(kind, v, pxN, pxM, mat);
    set.add(_m, size);
    bump(kind);
  };
  /** 带远景粗级（第三级）的实例：投影 > pxN 近景、> pxM 中景、> pxF 远景粗级 */
  const instF = (kind, v, x, y, z, rotY, sx, sy, sz, size, pxN, pxM, pxF) => {
    _q.setFromAxisAngle(Y, rotY); _p.set(x, y, z); _s.set(sx, sy, sz); _m.compose(_p, _q, _s);
    const set = sets.get(kind, v, pxN, pxM, null, pxF);
    set.add(_m, size);
    bump(kind);
  };
  const det = engine.quality.detail;
  const dens = IS_TEST ? 1 : engine.quality.density;
  // ---- 藤萝：1.5 m 单元铺满挂点范围；上缘参差（上排随机缺块），石面与上排带垂下的藤缕
  const U = 1.5;
  const fit = rockFitter(engine, (S.vine || []).filter((sl) => sl.host === 'rock'), IS_TEST);
  const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3(), _rm = new THREE.Matrix4(), _qq = new THREE.Quaternion();
  for (const sl of S.vine || []) {
    const [w, h] = Array.isArray(sl.size) ? sl.size : [sl.size || U, sl.size || U];
    const f = (sl.facing ?? 180) * D2R, rotY = Math.PI - f;
    const nrm = [Math.sin(f), -Math.cos(f)], tx = [Math.cos(rotY), -Math.sin(rotY)];
    const [x0, y0, z0] = sl.pos;
    const rose = sl.flower === 'rose';
    // 第 3 轮：翠嶂石面藤约四成是紫藤（"藤萝"），其余为常春藤类
    const wis = !rose && sl.site === 'cuizhang' && rng.chance(0.4);
    if (sl.host === 'column') {
      const r = Math.max(0.06, w / 2);
      const key = (rose ? 'vcolR' : 'vcol') + Math.round(r * 50);
      if (!sets.lib[key]) sets.lib[key] = [0, 1].map((i) => [GD.vineColumn(new RNG(key + i), { r, h: U, detail: det, flowers: rose ? 0.12 : 0 }), GD.vineColumn(new RNG(key + i), { r, h: U, detail: 0.3, flowers: rose ? 0.12 : 0 })]);
      const n = Math.max(1, Math.round(h / U)), sy = h / (n * U);
      for (let k = 0; k < n; k++) inst(key, rng.int(0, 1), x0, y0 + k * U * sy, z0, rng.range(0, 6.28), 1, sy, 1, U * sy, 40, 5, FM.vine);
      bump('vine-slot');
      continue;
    }
    const nx = Math.max(1, Math.round(w / U)), ny = Math.max(1, Math.round(h / U));
    const sx = w / (nx * U), sy = h / (ny * U);
    if (sl.horizontal) {
      // 第 2 轮：水平铺（蔷薇架顶）。pos = 架顶面中心，facing = 架的进深方向，size = [长, 进深]。
      // 藤片局部 +z（叶面）朝上、局部 +y 沿 -facing；铺满整个架顶，长边两侧每隔一段垂下一片（"满架蔷薇"）。
      _bz.set(0, 1, 0); _bx.set(tx[0], 0, tx[1]); _by.crossVectors(_bz, _bx);
      _rm.makeBasis(_bx, _by, _bz); _qq.setFromRotationMatrix(_rm);
      const dir = [-_by.x, -_by.z];   // 局部 +y 在世界里的水平方向
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const lx = -w / 2 + (i + 0.5) * (w / nx);
        // 单元底边（局部 y=0）放在进深一侧，向局部 +y 铺 U*sy
        const lz = -h / 2 + j * U * sy;
        const x = x0 + tx[0] * lx - dir[0] * lz, z = z0 + tx[1] * lx - dir[1] * lz;
        inst(rose ? 'vineRose' : 'vine', rng.int(0, 2), x, y0 + rng.range(0, 0.04), z, 0, sx * rng.sign() * rng.range(0.98, 1.04), sy * rng.range(0.98, 1.04), 1, U * Math.max(sx, sy), 40, 5, FM.vine, _qq);
        // 第二层错开半格、略高，补满单层藤片之间的空当
        if (rng.random() < 0.7) {
          const ox = (i + 1 < nx ? 0.5 : -0.5) * (w / nx);
          inst(rose ? 'vineRose' : 'vine', rng.int(0, 2), x + tx[0] * ox, y0 + 0.06 + rng.range(0, 0.04), z + tx[1] * ox, 0, sx * rng.sign() * rng.range(0.9, 1.0), sy * rng.range(0.9, 1.0), 1, U * Math.max(sx, sy), 40, 5, FM.vine, _qq);
        }
      }
      // 两条长边：垂下的藤缕（竖直藤片，顶边贴架顶外缘，叶面朝外）
      for (const sd of [-1, 1]) {
        for (let i = 0; i < nx; i++) {
          if (rng.random() < 0.35) continue;
          const lx = -w / 2 + (i + rng.range(0.2, 0.8)) * (w / nx);
          const hs = rng.range(0.35, 0.6);
          const x = x0 + tx[0] * lx + nrm[0] * sd * (h / 2 - 0.05), z = z0 + tx[1] * lx + nrm[1] * sd * (h / 2 - 0.05);
          inst(rose ? 'vineRoseHang' : 'vineHang', rng.int(0, 1), x, y0 + 0.05 - U * hs, z, sd > 0 ? rotY : rotY + Math.PI, rng.sign() * rng.range(0.7, 0.9), hs, 1, U * 0.9, 40, 5, FM.vine);
        }
      }
      bump('vine-slot-h');
      continue;
    }
    // 石面不平：第 2 轮起每个单元按射线贴合叠石面（rockFitter）；没有射线目标时退回旧做法（退进 0.1 m）
    const off = sl.host === 'rock' ? -0.1 : 0.02;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (j > 0 && rng.random() < 0.35 * (j / ny)) continue;
      const top = j === ny - 1;
      const hang = sl.host === 'rock' ? top || rng.chance(0.3) : top && rng.chance(0.35);
      const lx = -w / 2 + (i + 0.5) * (w / nx);
      const kind = wis ? (hang ? 'vineWisHang' : 'vineWis') : hang ? (rose ? 'vineRoseHang' : 'vineHang') : rose ? 'vineRose' : 'vine';
      const v = rng.int(0, hang || wis ? 1 : 2), sgn = rng.sign() * rng.range(0.95, 1.05), syy = sy * rng.range(0.9, 1.05);
      let x = x0 + tx[0] * lx + nrm[0] * off, z = z0 + tx[1] * lx + nrm[1] * off, y = y0 + j * U * sy;
      if (sl.host === 'rock' && fit.ok) {
        const r = fit.cell(x0 + tx[0] * lx, y + 0.5 * U * syy, z0 + tx[1] * lx, nrm, tx, U * sx, U * syy);
        if (!r) { bump('vine-rock-miss'); continue; }   // 单元处没有石面（悬空）：不放
        inst(kind, v, r.x, r.y, r.z, 0, sx * sgn * r.k, syy * r.k, 1, U * Math.max(sx, sy), 40, 5, FM.vine, r.q);
        bump('vine-rock-fit');
        continue;
      }
      inst(kind, v, x, y, z, rotY, sx * sgn, syy, 1, U * Math.max(sx, sy), 40, 5, FM.vine);
    }
    bump('vine-slot');
  }
  if (fit.ok) bump('vine-rock-ms', Math.round(fit.ms()));
  // ---- 异草：挂点圆内成丛
  // 第 2 轮：芦苇丛里约两成换成红蓼（"蓼花苇叶"）；离各镜头机位远处抽稀（芦雪庵一带挂点很密），留下的略放大补覆盖
  for (const sl of String(engine.params?.get?.('floraSkip') || '').includes('herb') ? [] : S.herb || []) {
    const R = Math.max(0.3, Number(Array.isArray(sl.size) ? sl.size[0] : sl.size) || 1);
    const kind = sl.kind || 'fragrant';
    const per = kind === 'reed' ? 2.2 : kind === 'fern' ? 1.6 : 2.6;
    const n = Math.min(220, Math.max(1, Math.round(Math.PI * R * R * per * dens)));
    const bare = !IS_TEST && inBare(sl.pos[0], sl.pos[2]);
    const dC = IS_TEST ? 0 : camD3(sl.pos[0], sl.pos[1], sl.pos[2]);
    const keep = kind === 'reed' ? clampN(1 - (dC - 70) / 260, 0.3, 1) : 1;
    // 红蓼的红穗只有几厘米，远处成亚像素的红点闪烁：只在离机位 55 m 内混入
    const polyOk = dC < 55;
    for (let k = 0; k < n; k++) {
      const [dx, dz] = rng.disk();
      const x = sl.pos[0] + dx * R, z = sl.pos[2] + dz * R;
      if (keep < 1 && rng.random() > keep) continue;
      // 铺地、院心、叠石上都可以长（"或穿石隙""萦砌盘阶"）；只避开房屋、墙、廊
      if (!IS_TEST && F.query(x, z, 0.15, HERB_SOFT).length) continue;
      const y = IS_TEST ? sl.pos[1] : surf.h(x, z);
      if (!IS_TEST && !(Math.abs(y - sl.pos[1]) <= 3)) continue;
      const s = rng.range(0.75, 1.2) * (keep < 1 ? 1 + 0.35 * (1 - keep) : 1), rot = rng.range(0, 6.28);
      if (kind === 'reed') {
        if (polyOk && rng.random() < 0.2) inst('polygonum', rng.int(0, 1), x, y, z, rot, s, s * rng.range(0.85, 1.1), s, 1.4 * s, 40, 6);
        else instF('reed', rng.int(0, 2), x, y, z, rot, s, s * rng.range(0.85, 1.1), s, 2.0 * s, 90, 89, 3);  // 细叶中景级基本不用：90 px 以下直接用成束宽叶条
      } else if (kind === 'fern') inst('fern', rng.int(0, 1), x, y, z, rot, s, s, s, 0.5 * s, 24, 4);
      else {
        // 蘅芜苑：只叶为主，少量红果、小黄花；别处照旧四色香草
        const r = rng.random();
        const v = bare ? (r < 0.62 ? 5 : r < 0.84 ? 4 : 2) : r < 0.55 ? 0 : rng.int(1, 3);
        inst('herbF', v, x, y, z, rot, s, s, s, 0.5 * s, 24, 4);
      }
    }
    bump('herb-slot');
  }
  // ---- 田畦
  let fi = 0;
  for (const sl of S.field || []) {
    const F = buildField(sl, { rng: new RNG('flora-field-' + fi++) });
    root.add(F.group);
    const rotF = Math.PI - (sl.facing ?? 180) * D2R;
    for (const p of F.plants) {
      const [x, z] = fieldToWorld(sl, p.x, p.z), y = sl.pos[1] + p.y;
      const rot = rng.range(0, 6.28), s = rng.range(0.85, 1.15);
      switch (p.crop) {
        case 'rice': if (IS_TEST || camD3(x, y, z) < 26) inst('rice', rng.int(0, 2), x, y, z, rot, s, s, s, 0.2, 12, 5); break;
        case 'cabbage': inst('cabbage', rng.int(0, 1), x, y, z, rot, s, s, s, 0.3, 10, 2.5); break;
        case 'scallion': inst('scallion', 0, x, y, z, rotF + rng.range(-0.03, 0.03), 1, s, 1, 0.5, 10, 2.5); break;
        case 'chive': inst('scallion', 0, x, y, z, rotF + rng.range(-0.03, 0.03), 1, 0.65 * s, 1, 0.5, 10, 2.5); break;
        case 'rape': inst('rape', rng.int(0, 1), x, y, z, rot, s, s, s, 0.7, 14, 3); break;
        case 'peony': inst('peony', rng.int(0, 4), x, y, z, rot, s, s, s, 0.9, 30, 4); break;
        case 'shaoyao': inst('shaoyao', rng.int(0, 2), x, y, z, rot, s, s, s, 0.8, 24, 4); break;
        default: inst('flower', rng.int(0, 2), x, y, z, rot, s * 1.6, s * 1.6, s * 1.6, 0.3, 8, 2.5);
      }
    }
    bump('field-' + (sl.kind || 'veg'));
  }
}

const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

// ------------------------------------------------------------------ 第 2 轮：土山坡上的春花灌丛与山花
/**
 * 主山（凸碧山庄，镜头 10）等土山坡面：黄刺玫 / 野蔷薇一类的春花灌丛（hillShrub）成团，间以只叶的荆条酸枣，
 * （试过草坡上单撒山花：几厘米的花在 40 m 外只剩彩色噪点，已去掉）。只种在离镜头 1–10 机位 160 m 内的土山上（hillsAt > 0.8），
 * 避开路、叠石、建筑与水（与 terrain-water 的山道、rockery 叠石协调）；机位 15 m 内不种（不挡镜头）。
 */
function hillShrubs({ engine, sets, rng, surf, IS_TEST, camD3, bump }) {
  if (IS_TEST || typeof HF.hillsAt !== 'function' || String(engine.params?.get?.('floraSkip') || '').includes('hill')) return;
  const F = engine.footprints;
  const dens = engine.quality.density;
  const cams = SHOTS.filter((s) => s.id <= 10).map((s) => s.pos);
  const GH = Lay.GARDEN.half, GC = Lay.GARDEN.center;
  const cell = 2.2 / Math.sqrt(Math.max(0.3, dens));
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const put = (kind, v, x, y, z, s, pxN, pxM) => {
    _q.setFromAxisAngle(Y, rng.range(0, 6.28)); _p.set(x, y, z); _s.set(s, s * rng.range(0.85, 1.1), s); _m.compose(_p, _q, _s);
    const set = sets.get(kind, v, pxN, pxM);
    set.add(_m, set.unit * s);
    bump(kind);
  };
  const blocked = (x, z, r) => F.query(x, z, r).length > 0;
  // rockery 在主山上推的灌木挂点（vegetation 种的绿灌丛）：春花灌丛离开它们 2 m，两者错落成团
  const veg = [];
  for (const k in engine.slots) for (const sl of engine.slots[k] || []) if ((k === 'specimen_tree' || sl.tag === 'specimen_tree' || sl.tag === 'shrub') && sl.pos) veg.push(sl.pos);
  const nearVeg = (x, z) => veg.some((p) => Math.abs(p[0] - x) < 2.2 && Math.abs(p[2] - z) < 2.2);
  for (let gx = GC[0] - GH[0]; gx < GC[0] + GH[0]; gx += cell) {
    for (let gz = GC[1] - GH[1]; gz < GC[1] + GH[1]; gz += cell) {
      const x = gx + rng.random() * cell, z = gz + rng.random() * cell;
      const hh = HF.hillsAt(x, z);
      if (hh < 0.8) continue;
      if (HF.gardenSD(x, z) > -5 || waterSDF(x, z) < 2) continue;
      const g = heightAt(x, z);
      const dC = camD3(x, g, z);
      if (dC > 160) continue;
      let dMin = 1e9; for (const p of cams) dMin = Math.min(dMin, Math.hypot(x - p[0], z - p[2]));
      if (dMin < 15) continue;
      // 成团：中尺度噪声（≈ 12–20 m 的灌丛团与草坡空地）
      const cl = 0.5 + 0.5 * Math.sin(x * 0.19 + Math.sin(z * 0.13) * 2.3) * Math.cos(z * 0.17 - x * 0.06);
      // 山花不再单撒（几厘米的花在 40 m 外只剩彩色噪点），春花都开在灌丛上
      // 第 3 轮：南坡（坡面朝 +z，向阳，镜头 10 正对）灌丛加密到约 3 倍、放大 1.4 倍，空当里成丛的野草（"佳木葱茏"的山脚）
      const nS = HF.heightAt(x, z - 1.5) - HF.heightAt(x, z + 1.5);
      const south = smooth01(nS / 3, 0.06, 0.25);
      const pS = (0.16 + 0.9 * cl * cl * cl) * smooth01(hh, 0.8, 2.5) * (1 + 2.0 * south);
      const kf = clampN(1.2 - dC / 140, 0.3, 1);
      const r = rng.random();
      if (r >= pS * kf && r < (pS + 0.55 * south) * kf && dC < 90) {
        // 野草丛：3–6 簇放大的草 / 狗尾草挤成一团（单簇在 40 m 外看不见）
        const y = surf.h(x, z);
        if (!Number.isFinite(y) || Math.abs(y - g) > 0.2 || blocked(x, z, 0.6)) continue;
        const n = rng.int(3, 6);
        for (let k = 0; k < n; k++) {
          const ax = x + rng.range(-0.7, 0.7), az = z + rng.range(-0.7, 0.7);
          const ay = surf.h(ax, az);
          if (!Number.isFinite(ay) || Math.abs(ay - heightAt(ax, az)) > 0.2) continue;
          if (rng.chance(0.7)) put('grass', rng.int(2, 3), ax, ay - 0.02, az, rng.range(1.5, 2.0), 14, 2.5);
          else put('foxtail', rng.int(0, 1), ax, ay - 0.02, az, rng.range(1.3, 1.6), 16, 2.5);
        }
        continue;
      }
      if (r < pS * kf) {
        if (blocked(x, z, 0.9) || nearVeg(x, z)) continue;
        const y = surf.h(x, z);
        if (!Number.isFinite(y) || Math.abs(y - g) > 0.2) continue;   // 落在石头、台阶上（NaN 也挡掉）
        if (!(surf.normal(x, z, 0.8)[1] >= 0.72)) continue;   // 太陡
        const k = rng.random();
        put('hillShrub', k < 0.36 ? 0 : k < 0.52 ? 3 : k < 0.72 ? 1 : 2, x, y - 0.04, z, rng.range(1.0, 1.5) * (1 + 0.4 * south), 30, 5);
      }
    }
  }
}
const smooth01 = (v, a, b) => { const t = clampN((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ 测试
export async function test(engine) {
  const P = engine.params;
  if (P.get('world')) return worldTest(engine);
  engine.__floraTest = true;
  // 一个小院子：一段墙 + 一块铺地 + 牡丹挂点 + 菜畦 + 台角盆
  const F = engine.footprints;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 2.5, 0.6).translate(0, 1.25, 0), new THREE.MeshStandardMaterial({ color: 0x8a8580, roughness: 0.9 }));
  wall.position.set(0, 0, -3); wall.name = 'test-wall';
  engine.scene.add(wall);
  F.addRect(0, -3, 4, 0.3, 0, 'wall');
  F.addRect(0, 1, 3, 1.2, 0, 'paving');
  const add = (k, s) => (engine.slots[k] ||= []).push(s);
  for (let i = 0; i < 4; i++) add('planter', { pos: [-4 + i * 1.6, 0, 5], facing: 180, size: 1, tag: 'peony', species: 'peony' });
  add('planter', { pos: [5, 0, 5], facing: 180, size: 3, tag: 'vegetable_bed', species: 'vegetable' });
  add('planter', { pos: [7, 0, 5], facing: 180, size: 3, tag: 'vegetable_bed', species: 'vegetable' });
  add('urn', { pos: [-5.5, 0, 1], facing: 180, tag: 'hall' });
  add('urn', { pos: [-6.6, 0, 1], facing: 180, tag: 'hall' });
  add('urn', { pos: [-7.7, 0, 1], facing: 180, tag: 'hall' });
  add('specimen_tree', { pos: [2, 0, 1], species: 'pine' });
  // 第 1 轮：藤萝（墙 / 石 / 柱）、异草、田畦挂点
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 3, 16).translate(0, 1.5, 0), new THREE.MeshStandardMaterial({ color: 0x5a1810, roughness: 0.6 }));
  col.position.set(5, 0, -1); engine.scene.add(col);
  const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 2).scale(1.2, 1.1, 0.8).translate(0, 0.9, 0), new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 0.9, flatShading: true }));
  rock.position.set(-7, 0, -1.5); engine.scene.add(rock);
  add('vine', { pos: [-1.5, 0, -2.7], facing: 180, size: [4.5, 2.5], tag: 'vine', host: 'wall' });
  add('vine', { pos: [5, 0, -1], facing: 180, size: [0.3, 3], tag: 'vine', host: 'column' });
  add('vine', { pos: [-7, 0.2, -0.6], facing: 180, size: [2.4, 1.6], tag: 'vine', host: 'rock' });
  add('herb', { pos: [-9.5, 0, 3.5], size: 1.4, tag: 'herb', kind: 'fragrant' });
  add('herb', { pos: [-5.5, 0, 2.2], size: 0.9, tag: 'herb', kind: 'fern' });
  add('herb', { pos: [11, 0, 1], size: 1.6, tag: 'herb', kind: 'reed' });
  add('field', { pos: [20, 0, 4], facing: 180, size: [8, 10], tag: 'field', kind: 'rice' });
  add('field', { pos: [29.5, 0, 4], facing: 180, size: [7, 8], tag: 'field', kind: 'veg' });
  add('field', { pos: [37.5, 0, 4], facing: 180, size: [5, 6], tag: 'field', kind: 'flower' });
  await build(engine);
  return {
    views: [
      { pos: [0, 1.6, 9], target: [0, 0.4, 0], fov: 50 },        // 0 全景
      { pos: [-2.5, 1.3, 7.5], target: [-2.5, 0.5, 5], fov: 40 }, // 1 牡丹
      { pos: [6, 1.6, 8.5], target: [6, 0.2, 5], fov: 40 },       // 2 菜畦
      { pos: [-6.6, 1.5, 4], target: [-6.6, 0.8, 1], fov: 40 },   // 3 盆栽
      { pos: [1.5, 0.6, 0.2], target: [0, 0.1, -2.5], fov: 45 },  // 4 墙根
      { pos: [-1, 1.8, 4.5], target: [-3, 1.2, -2], fov: 55 },    // 5 藤萝：攀墙、绕柱、垂石
      { pos: [-6, 1.6, 8], target: [-7, 0.4, 2.5], fov: 55 },    // 6 异草：香草、蕨；右后芦苇
      { pos: [28, 9, 20], target: [28, 0, 3], fov: 50 },         // 7 田畦俯瞰：秧田、菜畦、花畦
      { pos: [21, 1.4, 10.5], target: [20, 0.2, 5], fov: 50 },   // 8 秧田近景
      { pos: [28, 70, 80], target: [28, 0, 3], fov: 20 },        // 9 田畦远景（着色器色带）
    ],
  };
}

async function worldTest(engine) {
  for (const o of engine.scene.children) if (o.name === 'testGround') o.visible = false;
  // 第 2 轮：默认模块换成大观园的（原来是圆明园的 jiuzhou/fuhai/xiyanglou，加载失败报错）
  const mods = (engine.params.get('mods') || 'terrain,water,yihong,hengwu,ouxiang,rockery,vegetation').split(',').filter(Boolean);
  for (const name of mods) {
    const t = performance.now();
    try { const m = await import(`./${name}.js`); const before = new Set(engine.scene.children); await m.build(engine); (engine.moduleRoots ||= {})[name] = engine.scene.children.filter((c) => !before.has(c)); } catch (e) { console.error(`[flora] test: ${name} 构建失败`, e.stack || e); }
    console.log(`[flora] test: ${name} ${Math.round(performance.now() - t)} ms`);
  }
  await build(engine);
  if (engine.params.get('props')) { const m = await import('./props.js'); await m.build(engine); }
  const S = engine.slots;
  const pe = (S.planter || []).filter((s) => s.tag === 'peony');
  const vb = (S.planter || []).filter((s) => s.tag === 'vegetable_bed');
  const fwd = (s, d, h, side = 0, th = 0.5, fov = 40) => {
    const f = (s?.facing ?? 180) * D2R, dir = [Math.sin(f), -Math.cos(f)];
    const [x, y, z] = s ? s.pos : [0, 0, 0];
    return { pos: [x + dir[0] * d - dir[1] * side, y + h, z + dir[1] * d + dir[0] * side], target: [x, y + th, z], fov };
  };
  const views = [
    fwd(pe[Math.floor(pe.length / 2)], 7, 3, 2),           // 0 牡丹台
    fwd(vb[1], -6, 3, 2, 0.2),                               // 1 菜畦
    { pos: [14, 3.2, 520], target: [3, 1.3, 500], fov: 45 },  // 2 正大光明院内（铺地、墙根）
    { pos: [836, 6, -62], target: [826, 3, -72], fov: 45 },   // 3 蓬岛瑶台台角盆栽
    { pos: [1330, 2.2, -440], target: [1330, 1.5, -470], fov: 45 }, // 4 谐奇趣前（西洋楼方桶）
    { pos: [-30, 3, 40], target: [-20, 1.2, 30], fov: 45 },   // 5 九州清晏附近草地
  ];
  const pv = engine.params.get('pv');
  if (pv) { const a = pv.split(',').map(Number); views[0] = { pos: a.slice(0, 3), target: a.slice(3, 6), fov: a[6] || 40 }; }
  return { views };
}
