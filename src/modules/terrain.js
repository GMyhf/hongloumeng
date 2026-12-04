// TERRAIN：全世界的地面。移植自 yuanmingyuan 的 src/modules/terrain.js（园外远景改为京城屋顶海与西山）。
//  - 一套四叉树 LOD 地块覆盖园区到 ±65 km（不再有近景/远景两层网格叠放 → 消除与水面的穿插闪烁）；
//    格距按已知镜头（shots.js）的屏幕像素决定，岸线处不放宽，平地按曲率放宽（最细 0.5 m）；
//  - 高度来自 src/world/heightfield.js（土山、岸坡、驳岸、台地、远山）；
//  - 地面材质 src/terrain/material.js（草地、土路、湿岸、驳岸、麦田村落、远山）；
//  - 在 engine.registry.terrain 登记岸线 / 驳岸区段 / 湖滨土路 / 土山 / 远山地标，供 rockery、water、vegetation 使用。
import * as THREE from 'three';
import { planChunks, neighborFactors } from '../terrain/lod.js';
import { buildChunk } from '../terrain/chunks.js';
import { buildShores, buildTrails, buildMaskData, buildPaths, buildPathMask } from '../terrain/masks.js';
import { terrainMaterial, maskTexture } from '../terrain/material.js';
import { loadFarGrid } from '../terrain/farfield.js';
import { buildLandmarks } from '../terrain/landmarks.js';
import { installShotLOD } from '../terrain/shotlod.js'; // perf r3：按镜头的地形 LOD
import { SHOTS } from '../world/shots.js';
import * as L from '../world/layout.js';
import * as HF from '../world/heightfield.js';

/** 按 2 km 网格把地块合并成少量网格体（减少 draw call，仍保留视锥剔除） */
function mergeLeaves(leaves, chunks) {
  const buckets = new Map();
  leaves.forEach((l, i) => {
    const B = Math.max(2048, l.size);
    const key = `${Math.floor(l.x0 / B)},${Math.floor(l.z0 / B)},${B}`;
    let b = buckets.get(key);
    if (!b) { b = []; buckets.set(key, b); }
    b.push(i);
  });
  const meshes = [];
  for (const [key, ids] of buckets) {
    // 以第一个地块中心为局部原点
    const c0 = chunks[ids[0]];
    const ox = c0.ox, oz = c0.oz;
    let nv = 0, ni = 0;
    for (const i of ids) { nv += chunks[i].position.length / 3; ni += chunks[i].index.length; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = new Uint32Array(ni);
    let vo = 0, io = 0;
    let minCell = Infinity;
    for (const i of ids) {
      const c = chunks[i];
      const dx = c.ox - ox, dz = c.oz - oz;
      const p = c.position;
      for (let k = 0; k < p.length; k += 3) { pos[vo * 3 + k] = p[k] + dx; pos[vo * 3 + k + 1] = p[k + 1]; pos[vo * 3 + k + 2] = p[k + 2] + dz; }
      nor.set(c.normal, vo * 3);
      for (let k = 0; k < c.index.length; k++) idx[io + k] = c.index[k] + vo;
      vo += p.length / 3; io += c.index.length;
      minCell = Math.min(minCell, leaves[i].cell);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    meshes.push({ key, geo, ox, oz, minCell, tris: ni / 3 });
  }
  return meshes;
}

export async function buildTerrain(engine, { shots = SHOTS } = {}) {
  const t0 = performance.now();
  const q = engine.quality;
  const hi = q.terrainRes >= 1;
  // 远山侵蚀网格（西山）→ 注册给 heightfield；水体 SDF 栅格（首次调用时构建）
  HF.setFarGrid(await loadFarGrid({ cell: 160, log: (m) => console.log(m) }));
  const tf = performance.now();
  HF.waterSDF(0, 0);
  const tg = performance.now();
  const planOpts = { K: 2.5, minCell: 0.5, coarseFactor: hi ? 1 : 2, rootSize: 131072, center: [0, 0] };
  const leaves = planChunks(shots, planOpts);
  const tp = performance.now();
  const nbk = neighborFactors(leaves, 131072, [0, 0]);
  const chunks = leaves.map((l, i) => buildChunk(l, nbk[i]));
  const tc = performance.now();
  const masks = buildMaskData(hi ? 2048 : 1536);
  const tex = maskTexture(masks);
  // 园路（石子甬路）：寻路 + 掩膜（R = 到中心线距离，G = 半宽）
  const paths = buildPaths();
  const pathTex = maskTexture(buildPathMask(paths, hi ? 2048 : 1536));
  const mat = terrainMaterial(tex, masks.box, pathTex);
  const tm = performance.now();

  const root = new THREE.Group();
  root.name = 'terrain';
  let tris = 0;
  for (const m of mergeLeaves(leaves, chunks)) {
    const mesh = new THREE.Mesh(m.geo, mat);
    mesh.name = 'terrain:' + m.key;
    mesh.position.set(m.ox, 0, m.oz);
    // 远处大块不投影（阴影级联也覆盖不到）
    const near = m.minCell <= 16;
    mesh.castShadow = near; mesh.receiveShadow = true;
    mesh.userData.castShadow = near; mesh.userData.receiveShadow = true;
    mesh.userData.shadowCascades = 2; // landscape r4：只在前两级级联投影
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
    tris += m.tris;
  }
  engine.add(root);
  // perf r3：正式镜头下只画当前镜头规划的地块（并集网格保留给水面捕获与自由机位）
  if (shots === SHOTS) installShotLOD(engine, root, mat, planOpts);

  // 岸线、驳岸、土路
  const { shores, revetments } = buildShores();
  const trails = buildTrails();
  for (const t of trails) engine.footprints.addPath(t, 1.3, 'trail');
  for (const p of paths) engine.footprints.addPath(p.pts, p.width / 2 + 0.3, 'trail');
  // 第 2 轮：芦雪庵"穿芦度苇"去径（只登记路线与占地；踏石 / 木栈由景区代理做）
  const luxuePath = {
    name: HF.LUXUE_PATH.name, width: HF.LUXUE_PATH.width,
    pts: HF.LUXUE_PATH.pts.map(([x, z]) => [+x.toFixed(2), +HF.heightAt(x, z).toFixed(3), +z.toFixed(2)]),
  };
  luxuePath.wet = luxuePath.pts.map(([x, , z]) => (HF.waterSDF(x, z) < 0.2 ? 1 : 0));
  engine.footprints.addPath(HF.LUXUE_PATH.pts, HF.LUXUE_PATH.width / 2 + 0.2, 'luxue-path');
  const ts = performance.now();

  // 园外：京城府邸与民居的灰瓦屋顶海
  const lm = buildLandmarks(engine);
  engine.add(lm.group, { castShadow: false, receiveShadow: false });

  engine.registry.terrain = {
    /** 园外京城屋顶海（Group，按 400 m 分块；第 2 轮府邸远景代理可整体替换） */
    landmarks: lm.group,
    root, material: mat, maskTexture: tex, maskBox: masks.box,
    heightAt: HF.heightAt, waterSDF: HF.waterSDF, revetAt: HF.revetAt, groundAt: HF.groundAt,
    /** 岸线：[{ pts:[[x,z]…], closed, revet:[0..1 每点] }]（waterSDF = 0，2 m 栅格提取、简化到 0.35 m） */
    shores,
    /** 需要青石驳岸的区段：[{ pts:[[x, 岸顶y, z]…] }]（rockery 沿此摆驳岸石；地形着色已画出条石作兜底） */
    revetments,
    /** 湖滨土路中心线：[[x,z]…][]，路宽约 2.2 m（已登记 footprints 'trail'） */
    trails,
    /** 园路（石子甬路）：[{ pts:[[x,z]…], width, kind:'pebble', name? }]（已登记 footprints 'trail'）。
     *  端点在各景区正门外 5 m（台地边外）与桥头（沁芳亭桥、蜂腰桥 ±14 m，蘅芜苑板桥）；景区铺地从台地边接到这里即可。 */
    paths,
    /** 平整台地（建筑基地）：heightfield.PADS */
    pads: HF.PADS,
    /** 土山：layout.HILLS 的顶点位置 */
    hills: L.HILLS.map(([x, z, r, h]) => ({ center: [x, z], top: HF.heightAt(x, z), radius: r, height: h })),
    /** 叠山陡坎：[{ name, pts:[{x,z,nx,nz}…]（坎脚线，n 朝外）, yF 坎脚高, H 坎高, az }]（rockery 沿此垒黄石峭壁） */
    scarps: HF.scarpLines(),
    /** 第 2 轮：过水点（桥位，桥由景区代理做）：{ beixi: { name, center, a 西岸桥头, b 东岸桥头, heading a→b 罗盘角, water 水面宽, span } }。
     *  园路（paths）已接到 a、b 两头。 */
    crossings: HF.CROSSINGS,
    /** 第 2 轮：芦雪庵"穿芦度苇"去径：{ name, width, pts:[[x, 地面y, z]…]（约 0.8 m 间距，自芦雪庵前河滩到大池北岸）, wet:[0|1 每点，1 = 水中，做踏石/木栈] }；
     *  过水段溪床已抬到常水位下约 0.18 m；占地 tag 'luxue-path'（水生植物、芦苇按占地让开） */
    luxuePath,
    /** 第 2 轮：平台（layout.PLATEAUS）：[{ name, c, half, top, r, edge }]——'凸碧山顶'（14.2 m）；第 3 轮加 '凹晶馆台'（1.5 m，凹晶溪馆贴水） */
    plateaus: L.PLATEAUS || [],
    /** 第 2 轮：浅沟（layout.DITCHES 解析后的世界折线）：[{ name, pts, width, depth }]；heightfield.ditchAt(x,z) 给下挖量 */
    ditches: HF.DITCHES.map((D) => ({ name: D.name, pts: D.pts, width: D.width, depth: D.depth })),
    /** 各景区台地地坪（layout.SITES 的 key → { center, level }） */
    sites: Object.fromEntries(Object.entries(L.SITES).map(([k, st]) => [k, { center: st.center, level: HF.heightAt(st.center[0], st.center[1]) }])),
  };
  const ms = Math.round(performance.now() - t0);
  console.log(`[terrain] ${leaves.length} chunks → ${root.children.length} meshes, ${(tris / 1e6).toFixed(2)} M tris; ` +
    `far ${Math.round(tf - t0)} ms, sdf ${Math.round(tg - tf)} ms, plan ${Math.round(tp - tg)} ms, mesh ${Math.round(tc - tp)} ms, mask ${Math.round(tm - tc)} ms, ` +
    `shores ${shores.length}/${revetments.length} revet, trails ${trails.length}, paths ${paths.length} (${Math.round(performance.now() - ts + ts - tm)} ms); landmarks ${lm.tris} tris; total ${ms} ms`);
  return root;
}

export async function build(engine) {
  await buildTerrain(engine);
}

export async function test(engine) {
  const tg = engine.scene.getObjectByName('testGround');
  if (tg) tg.visible = false;
  const S = (id) => SHOTS.find((s) => s.id === id);
  const sun = { azimuth: L.SUN.azimuth, elevation: L.SUN.elevation };
  const v = (s) => ({ pos: s.pos, target: s.target, fov: s.fov, sun, near: 0.5, far: 60000 });
  const extra = [
    // 4 西望：京城屋顶海与西山
    { pos: [-150, 60, 120], target: [-4000, 60, 0], fov: 35, sun, near: 0.5, far: 60000 },
    // 5 驳岸近景：沁芳亭桥一带
    { pos: [18, 4, 122], target: [-6, 0.5, 104], fov: 50, sun, near: 0.3, far: 60000 },
    // 6 池畔土路：大池南岸
    { pos: [-80, 4, 82], target: [-90, 1, 50], fov: 55, sun, near: 0.3, far: 60000 },
    // 7 土山与陡坎：主山南坡（凸碧山庄）
    { pos: [10, 9, -80], target: [20, 8, -150], fov: 50, sun, near: 0.3, far: 60000 },
    // 8 全园俯视
    { pos: [0, 520, 1], target: [0, 0, 0], fov: 45, sun, near: 0.5, far: 60000 },
  ];
  await buildTerrain(engine, { shots: [...SHOTS, ...extra] });
  // 测试时一并构建水面（若存在），便于检查岸线
  try { const w = await import('./water.js'); await w.build(engine); } catch (e) { console.log('[terrain] test: water not built', String(e)); }
  return { views: [v(S(11)), v(S(1)), v(S(2)), v(S(10)), ...extra] };
}
