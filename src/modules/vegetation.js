// 植被模块：北京乡土树种——垂柳、油松、白皮松、侧柏/桧柏、国槐、榆、银杏、梧桐、桃杏、竹丛、灌木；
// 第 1 轮 flora 加大观园花木：芭蕉、西府海棠、梨、杏、梅、桂花、玉兰（原著依据见 src/vegetation/atlas.js 花木图集一节）。
// 全部几何与纹理在代码里生成（src/vegetation/*、src/materials/foliage.js），零外部素材。
//   build(engine)：按地形、水面、建筑占地（engine.footprints）与挂点（engine.slots）散布全园植被，
//                  按当前镜头逐实例分 LOD（近景真几何叶片 → 叶团 → billboard）并剔除。
//   test(engine)：原点附近的独立场景：每个树种近景一排 + 一片混交林远景。
// 移植改写自 athenaion src/modules/vegetation.js（MIT，见 NOTICE）。
import * as THREE from 'three';
import { VegSystem } from '../vegetation/instances.js';
import { buildLibrary } from '../vegetation/library.js';
import { WIND, FOL_SEASON } from '../materials/foliage.js';
import { schemeOf } from '../world/looks.js';
import { RNG } from '../core/rng.js';
import { ATMO } from '../core/atmosphere.js';

function hookSystem(engine, sys) {
  // 调试开关：?vegNoAtmo=1 关闭空气透视，?vegLod=n 强制某级 LOD
  if (engine.params.get('vegNoAtmo')) ATMO.uAtmoEnabled.value = 0;
  if (engine.params.get('vegLod')) sys.forceLod = Number(engine.params.get('vegLod'));
  engine.add(sys.group);
  // 第 3 轮：季相按镜头切换（可逆）：雪景 → 落叶树冬态、红梅开花；月夜（中秋）→ 花木去花；其余暮春。
  // 开发用：?vegSeason=snow|moon|day 强制（--test vegetation 的视角没有镜头 id）
  const force = engine.params.get('vegSeason');
  engine.onShot((shot) => {
    const sc = force || schemeOf(shot?.id);
    sys.season = sc;
    FOL_SEASON.uSeason.value = sc === 'snow' ? 1 : sc === 'moon' ? 2 : 0;
    sys.resetHistory();
    const s = sys.update(engine.camera);
    console.log(`[vegetation] shot LOD (${sc}): drawn ${s.drawn}/${s.instances} instances, ~${(s.tris / 1e6).toFixed(2)} M tris (LOD scale ${s.lodScale}), ${s.updateMs} ms`);
  });
  engine.onUpdate((t) => { WIND.uWindTime.value = t; sys.maybeUpdate(engine.camera); });
  engine.registry.vegetation = sys;
}

export async function build(engine) {
  const t0 = performance.now();
  const sys = new VegSystem(engine);
  const lib = buildLibrary(sys, engine);
  const { scatterWorld } = await import('../vegetation/scatter.js');
  const st = scatterWorld(engine, sys, lib);
  sys.finalize();
  hookSystem(engine, sys);
  console.log(`[vegetation] built ${sys.stats.instances} instances (${Object.entries(st).map(([k, v]) => `${k} ${v}`).join(', ')}) in ${Math.round(performance.now() - t0)} ms`);
}

export async function test(engine) {
  const sys = new VegSystem(engine);
  const lib = buildLibrary(sys, engine);
  const rng = new RNG('veg-test');
  const P = engine.params;
  const tint = () => [rng.range(0.92, 1.06), rng.range(0.94, 1.04), rng.range(0.9, 1.0)];
  const place = (v, x, z, s = 1, yaw = rng.random() * 6.28) => sys.add(v, x, 0, z, yaw, s, { tint: tint(), width: rng.range(0.92, 1.08) });
  // --- 视角 0：针叶 + 垂柳一排（油松三种姿态、白皮松、侧柏/桧柏、垂柳）
  const row0 = [lib.pine[0], lib.pine[1], lib.pine[2], lib.baipi[0], lib.bai[0], lib.bai[1], lib.bai[2] || lib.bai[0], lib.willow[0], lib.willow[1]];
  row0.forEach((v, i) => place(v, -48 + i * 12, -30 - (i % 2) * 5, 1, i * 0.7));
  // --- 视角 1：阔叶一排（国槐、榆、银杏、梧桐、桃杏、竹丛、灌木、灌丛）
  const row1 = [lib.huai[0], lib.huai[1], lib.elm[0], lib.ginkgo[0], lib.wutong[0], lib.peach[0], lib.peach[1], lib.bamboo[0], lib.shrub[0], lib.thicket[0]];
  row1.forEach((v, i) => place(v, 300 - 40.5 + i * 9, -30 - (i % 2) * 5, 1, i * 0.9));
  // --- 视角 8/9（第 1 轮 flora）：大观园花木一排——芭蕉、西府海棠、梨、杏、梅、桂花、玉兰
  const row2 = [lib.banana[0], lib.banana[1], lib.crabapple[0], lib.crabapple[1], lib.pear[0], lib.apricot[0], lib.apricot[1], lib.plum[0], lib.osmanthus[0], lib.magnolia[0], lib.banana[2] || lib.banana[0]];
  const x2 = [-26, -22, -16, -9, -1, 8, 15, 21, 26, 32, 37];
  row2.forEach((v, i) => place(v, -600 + x2[i], -30 - (i % 2) * 4, 1, i * 1.3));
  // --- 视角 2/5：一片混交林（土山松柏林 + 水边柳 + 槐榆杂木），从高处俯瞰（≈ 镜头 2 的距离）
  for (let i = 0; i < 3500; i++) {
    const x = rng.range(-500, 500), z = rng.range(-1400, -250);
    const r = rng.random();
    const set = r < 0.28 ? lib.pine : r < 0.42 ? lib.bai : r < 0.55 ? lib.willow : r < 0.72 ? lib.huai : r < 0.8 ? lib.elm : r < 0.85 ? lib.baipi : r < 0.88 ? lib.peach : r < 0.9 ? lib.ginkgo : r < 0.92 ? lib.bamboo : lib.shrub;
    place(set[Math.floor(rng.random() * set.length)], x, z, rng.range(0.8, 1.2));
  }
  sys.finalize();
  hookSystem(engine, sys);
  if (P.get('atlas')) {
    // 调试：把三张图集作为不受光的平面摆出来（视角 6）
    const { coniferAtlas, leafAtlas, willowAtlas } = await import('../vegetation/atlas.js');
    const mk = (tex, x) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ map: tex, transparent: false, alphaTest: 0.02, side: THREE.DoubleSide }));
      m.position.set(x, 12, -3000); m.userData.noPatch = true; m.material.userData.noPatch = true;
      engine.scene.add(m);
    };
    const { bloomAtlas } = await import('../vegetation/atlas.js');
    mk(coniferAtlas(), -21); mk(leafAtlas(), 0); mk(willowAtlas(), 21); mk(bloomAtlas(), 42);
  }
  const sun = P.get('sunEl') ? { azimuth: Number(P.get('sunAz') || 125), elevation: Number(P.get('sunEl')) } : { azimuth: 150, elevation: 38 };
  const views = [
    { pos: [0, 4, 10], target: [0, 6.5, -30], fov: 62 },            // 0 针叶 + 柳
    { pos: [300, 3, 4], target: [300, 4.5, -30], fov: 62 },         // 1 阔叶
    { pos: [0, 95, 0], target: [0, 0, -420], fov: 42 },             // 2 混交林俯瞰（镜头 2 的距离感）
    { pos: [42, 2.0, -12], target: [44, 5, -32], fov: 58 },         // 3 垂柳近景
    { pos: [-40, 3.0, -12], target: [-44, 7.5, -32], fov: 62 },     // 4 油松近景
    { pos: [0, 400, 600], target: [0, 0, -800], fov: 45 },          // 5 高空俯瞰（billboard 带）
    { pos: [0, 12, -2965], target: [0, 12, -3000], fov: 50 },       // 6 图集（?atlas=1）
    { pos: [284, 2.0, -4], target: [282, 4, -32], fov: 55 },        // 7 桃杏、竹、灌木近景
    { pos: [-594, 3.0, 4], target: [-594, 3.5, -32], fov: 64 },     // 8 大观园花木一排（芭蕉、海棠、梨、杏、梅、桂、玉兰）
    { pos: [-625, 1.8, -23], target: [-622, 1.4, -32], fov: 62 },  // 9 芭蕉近景
    { pos: [-594, 60, 140], target: [-594, 2, -30], fov: 30 },      // 10 花木远景（中远级 LOD 与 billboard）
    { pos: [10, 12, -2950], target: [10, 12, -3000], fov: 60 },     // 11 四张图集（?atlas=1）
  ];
  return { views: views.map((v) => ({ ...v, sun })) };
}
