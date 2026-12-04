// ROCKERY：太湖石（孤赏石、峰石、湖岸点石）、黄石叠山（石面、蹬道、山洞）、青石驳岸。
// 归属：rockery。运行在各景区模块之后、植被之前：避让 engine.footprints 中的建筑，自己的石头也登记占地。
//
// 读取：engine.slots 中 tag === 'rock' 的挂点（或 engine.slots.rock 里的全部挂点）：
//   { pos:[x,y,z], size: 主峰高/堆高(米，默认 2.2–3.2), kind: 'peak'|'group'|'lump'|'yellow', facing, companions }
//   （tag 'yellowstone' 或 kind 'yellow' → 黄石叠石堆；其余 → 太湖石峰石组）
// 写出：engine.registry.rockery = { revetLength, counts, tris, shore: 岸线折线 }
import * as THREE from 'three';
import * as L from '../world/layout.js';
import { loadLibrary } from '../rockery/library.js';
import { RockBatch } from '../rockery/batch.js';
import { revetment, taihuGroup, yellowBand, steps, shoreCluster, yellowPile } from '../rockery/compose.js';
import { buildWorldRockery } from '../rockery/world.js';
import { proceduralMaterial } from '../core/materials.js';
import { taihuMaterial } from '../materials/stone.js';
import { loadOrBuild } from '../core/cache.js';
import { rangeSpecs, buildRangeGeometry, rangeInfo, rangeBakeName } from '../rockery/cuizhang.js';

export async function build(engine) {
  const t0 = performance.now();
  const lib = await loadLibrary(engine.quality.name);
  const t1 = performance.now();
  const batch = new RockBatch(lib);
  // 翠嶂：整座 SDF 叠石山（先登记占地，驳岸、峰石、植被都让开）
  const cz = await buildCuizhang(engine);
  const info = buildWorldRockery(engine, batch);
  batch.flush(engine, 'rockery');
  const t2 = performance.now();
  engine.registry.rockery = { ...info, instances: batch.count, tris: batch.tris + cz.tris, cuizhang: cz.info };
  console.log(`[rockery] library ${Math.round(t1 - t0)} ms, placement ${Math.round(t2 - t1)} ms; ${batch.count} stones, ${(batch.tris / 1e6).toFixed(2)} M tris; ` +
    `rock ranges ${(cz.tris / 1e3).toFixed(0)} k tris ${cz.ms} ms; riffle stones ${info.riffles || 0}; revetment ${Math.round(info.revetLength)} m, shore clusters ${info.clusters}, hill faces ${info.bands}, peaks ${info.peaks}; scarps [${(info.scarps || []).join(", ")}]; revet styles ${JSON.stringify(info.revetStyles || {})}; ` +
    `qinfang groups ${info.qinfang || 0}, main hill bands ${info.mainHillBands || 0}, south slope groups ${info.southStones || 0}, scarp path steps ${info.scarpPathSteps || 0}, shrub slots ${info.shrubs || 0}${info.skipped ? '; skipped ' + info.skipped.join('; ') : ''}`);
}

// ------------------------------------------------------------------ 翠嶂与陡坎石壁（SDF 叠石山）
// 第十七回"白石崚嶒……上面苔藓成斑，藤萝掩映"：翠嶂用灰白的太湖石（白石）、青苔加重；
// 凸碧南坎等土山陡坎用偏暖的黄石色（ART_BIBLE"土山上黄石点缀"）。
// 对外：engine.registry.cuizhang = { mirrorStone:{pos,facing,size,text}, path, cave, footprint, mesh, vines, trees }；
//       挂点 engine.slots.plaque（镜面白石"曲径通幽"，第 2 轮题额）、vine（藤萝，host 'rock'）、herb（石脚蕨草）、
//       specimen_tree（第 3 轮：层间台面上的油松 / 灌丛，site 'cuizhang'、host 'rock'）。
async function buildCuizhang(engine) {
  const t0 = performance.now();
  const q = engine.quality.name === 'preview' ? 'preview' : 'high';
  // 第 3 轮：翠嶂改为横卧叠石后顶面、层间台面多，青苔加重（moss 1.2：朝上的面与凹处混青苔绿），石色略偏青
  const white = taihuMaterial({ c0: [0.27, 0.285, 0.265], c1: [0.185, 0.2, 0.18], c2: [0.33, 0.34, 0.32], moss: 1.2, lichen: 0.45, streaks: 0.5, variation: 0 });
  white.name = 'stoneCuizhang';
  const warm = taihuMaterial({ c0: [0.215, 0.18, 0.135], c1: [0.15, 0.13, 0.10], c2: [0.25, 0.23, 0.2], moss: 0.9, lichen: 0.6, streaks: 0.7, variation: 0 });
  warm.name = 'stoneScarp';
  const fpr = engine.footprints, sl = engine.slots;
  let tris = 0, czInfo = null;
  for (const spec of rangeSpecs()) {
    const geo = await loadOrBuild(rangeBakeName(spec, q), () => buildRangeGeometry(spec, q));
    const mesh = new THREE.Mesh(geo, spec.name === 'cuizhang' ? white : warm);
    mesh.name = 'range:' + spec.name;
    engine.add(mesh, { castShadow: true, receiveShadow: true });
    tris += geo.index.count / 3;
    const info = rangeInfo(spec);
    for (const f of info.footprint) fpr.addCircle(f.x, f.z, f.r, 'rockface');
    (sl.vine ||= []).push(...info.vines);
    (sl.herb ||= []).push(...info.herbs);
    // 第 3 轮：翠嶂层间台面上的小树 / 灌丛挂点（S.tree 同款 specimen_tree，y 已落在石面上；vegetation 按挂点种）
    if (info.trees?.length) (sl.specimen_tree ||= []).push(...info.trees);
    if (info.path) fpr.addPath(info.path, 1.3, 'rockery');
    if (info.mirrorStone) (sl.plaque ||= []).push({ pos: info.mirrorStone.pos, facing: 180, size: info.mirrorStone.size, tag: 'plaque', text: '曲径通幽', kind: 'stone', site: 'cuizhang' });
    if (spec.name === 'cuizhang') { czInfo = info; engine.registry.cuizhang = { mirrorStone: info.mirrorStone, path: info.path, cave: info.cave, footprint: info.footprint, mesh, vines: info.vines, trees: info.trees }; }
  }
  return { tris, ms: Math.round(performance.now() - t0), info: czInfo };
}

// ------------------------------------------------------------------ 独立测试场景
// 一块高 1.2 m 的岸地（前缘为青石驳岸，入水），左后方一座土丘（黄石石面 + 山洞 + 蹬道），中间太湖石峰石组，右侧湖岸点石。
const shoreZ = (x) => 6 + 1.4 * Math.sin(x * 0.23) + 0.6 * Math.sin(x * 0.71 + 1.0);
function mound(x, z) { const d = Math.hypot(x + 10, z + 11); return 5.0 * Math.exp(-((d / 8) ** 2)); }
function groundT(x, z) {
  const s = shoreZ(x) - z;   // > 0 在岸上
  const land = 1.2 + mound(x, z) + 0.05 * Math.sin(x * 1.3) * Math.sin(z * 1.1);
  // x > 12：自然缓坡岸（6 m 内降到水下）；其余为驳岸直立岸
  const nat = Math.min(1, Math.max(0, (x - 11) / 2));
  const slope = -1.2 + (land + 1.2) * Math.min(1, Math.max(0, (s + 2) / 8));
  if (s < 0) return nat > 0 ? Math.max(-1.2, slope * nat - 1.2 * (1 - nat)) : -1.2;
  return land * (1 - nat) + slope * nat;
}

function testTerrain(engine) {
  const g = new THREE.PlaneGeometry(80, 70, 320, 280).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i) - 5;
    p.setXYZ(i, x, groundT(x, z), z);
  }
  g.computeVertexNormals();
  const mat = proceduralMaterial({
    name: 'rockeryTestGround', params: { color: 0xffffff, roughness: 0.95 },
    color: `float n = cgVfbm2(cgP.xz * 0.15, 4); float f = cgVnoise2(cgP.xz * 3.0);
      vec3 grass = mix(vec3(0.06, 0.09, 0.03), vec3(0.11, 0.12, 0.045), n) * (0.85 + 0.3 * f);
      vec3 soil = vec3(0.12, 0.10, 0.075);
      vec3 c = mix(soil, grass, smoothstep(0.6, 1.1, cgP.y) * smoothstep(0.2, 0.7, cgN.y));
      c = mix(vec3(0.07, 0.075, 0.07), c, smoothstep(0.25, 0.6, cgN.y));   // 直立岸（驳岸背后的兜底石色）
      diffuseColor.rgb = c;`,
  });
  engine.add(new THREE.Mesh(g, mat), { castShadow: false, receiveShadow: true });
  // 水面（简单的深绿灰水，测试用）
  const w = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ color: 0x1a2a26, roughness: 0.08, metalness: 0, ior: 1.33 }));
  w.position.set(0, 0.03, 200);
  engine.add(w, { castShadow: false, receiveShadow: true });
}

// 全园检视视角（?test=rockery&params=world=1&view=n）：在完整世界里近看叠石
const CZ0 = L.SITES.cuizhang.center, LX0 = L.SITES.luxue.center;
const WORLD_VIEWS = [
  { pos: [CZ0[0] + 6, 3.2, CZ0[1] + 26], target: [CZ0[0], 5.5, CZ0[1]], fov: 50 },              // 0 翠嶂南面（正门内看）：白石崚嶒、洞口、镜面石
  { pos: [CZ0[0] - 3.2, 2.0, CZ0[1] + 10], target: [CZ0[0] + 1, 2.4, CZ0[1]], fov: 60 },        // 1 曲径通幽：洞口近景
  { pos: [CZ0[0] - 12, 6, CZ0[1] - 22], target: [CZ0[0], 4, CZ0[1] - 4], fov: 50 },             // 2 翠嶂北面（出洞）
  { pos: [24, 3.2, 116], target: [10, 0.2, 104], fov: 50 },                                     // 3 石矶：清溪泻雪
  { pos: [-10, 9, -96], target: [14, 4, -128], fov: 50 },                                       // 4 凸碧南坎石壁与凹晶池
  { pos: [LX0[0] + 22, 4, LX0[1] + 34], target: [LX0[0], 0.6, LX0[1] + 18], fov: 50 },          // 5 芦雪庵河滩芦苇
];

export async function test(engine) {
  if (engine.params.get('world')) {
    const tg = engine.scene.getObjectByName('testGround');
    if (tg) tg.visible = false;
    const { buildWorld } = await import('../world/index.js');
    await buildWorld(engine);
    return { views: WORLD_VIEWS };
  }
  const t0 = performance.now();
  const lib = await loadLibrary(engine.quality.name);
  const batch = new RockBatch(lib);
  const rng = engine.rng('rockery-test');
  testTerrain(engine);
  const lod = () => 0;
  // 驳岸
  const shore = [];
  for (let x = -34; x <= 34; x += 0.5) shore.push([x, shoreZ(x)]);
  const toWater = (x) => { const d = 1.4 * 0.23 * Math.cos(x * 0.23) + 0.6 * 0.71 * Math.cos(x * 0.71 + 1.0); const l = Math.hypot(d, 1); return [-d / l, 1 / l]; };
  revetment(batch, rng, shore.filter((p) => p[0] < 12), { ground: groundT, toWater: (x) => toWater(x), lod });
  // 右侧自然岸：点石
  for (let x = 14; x < 30; x += rng.range(2.5, 4.5)) shoreCluster(batch, rng, x, shoreZ(x), { ground: groundT, toWater: (xx) => toWater(xx), lod, kind: 'mix' });
  // 太湖石峰石组与孤赏石
  taihuGroup(batch, rng, 3.5, -1.5, { ground: groundT, height: 3.6, lod: 0, variant: 0 });
  taihuGroup(batch, rng, 9.5, -5, { ground: groundT, height: 2.6, lod: 0, variant: 1, companions: 2 });
  taihuGroup(batch, rng, 13, 0.5, { ground: groundT, height: 1.9, lod: 0, variant: 3, companions: 1 });
  for (let i = 0; i < 4; i++) taihuGroup(batch, rng, 18 + i * 3.2, -9 + (i % 2) * 2.5, { ground: groundT, height: 2.2 + 0.9 * (i % 3), lod: 0, variant: 4 + i, companions: 1 });
  yellowPile(batch, rng, 24, -2, { ground: groundT, height: 3.2, lod: 0 });
  // 土丘：黄石石面（等高线 ~1.6 m）+ 山洞 + 蹬道
  const line = [];
  for (let a = -1.25; a <= 1.15; a += 0.12) {
    const dir = [Math.sin(a), Math.cos(a)];
    const r = 8 * Math.sqrt(Math.log(5.0 / 1.6));
    line.push({ x: -10 + dir[0] * r, z: -11 + dir[1] * r, nx: dir[0], nz: dir[1] });
  }
  yellowBand(batch, rng, line, { ground: groundT, lod, tiers: 3, cave: 0.55 });
  const path = [];
  for (let t = 0; t <= 1; t += 0.05) { const a = -1.75 + 0.35 * t, r = lerp(14, 2.5, t); path.push([-10 + Math.sin(a) * r, -11 + Math.cos(a) * r]); }
  steps(batch, rng, path, { ground: groundT, lod });
  batch.flush(engine, 'rockery-test');
  console.log(`[rockery] test built in ${Math.round(performance.now() - t0)} ms: ${batch.count} stones, ${(batch.tris / 1e6).toFixed(2)} M tris`);
  return {
    views: [
      { pos: [10, 8, 26], target: [-2, 1.2, -3], fov: 45 },
      { pos: [7.5, 3.2, 5.5], target: [3.5, 2.0, -1.5], fov: 42 },
      { pos: [1.5, 1.9, 14], target: [-4, 0.6, 6], fov: 42 },
      { pos: [-4, 4.5, 5], target: [-9, 2.2, -5], fov: 48 },
      { pos: [-19, 2.8, -4.5], target: [-17, 1.4, -12], fov: 50 },
    ],
  };
}
const lerp = (a, b, t) => a + (b - a) * t;
