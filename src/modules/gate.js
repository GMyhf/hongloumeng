// gate：大观园正门、园墙（粉墙灰瓦、虎皮石墙裙）、园门门楼、沁芳闸水关。归属：xingqin。
// 翠嶂叠石由 terrain-water / rockery 负责（layout.SCARPS / rockery PEAK_SITES）。
// 名物依据：
//  · 第十七回："只见正门五间，上面桶瓦泥鳅脊，那门栏窗槅，皆是细雕新鲜花样，并无朱粉涂饰，一色水磨群墙，
//    下面白石台阶，凿成西番草花样。左右一望，皆雪白粉墙，下面虎皮石，随势砌去，果然不落富丽俗套。"
//    → src/sites/gate/zhengmen.js（五间卷棚、本色木作、水磨砖群墙、白石台阶卷草浮雕）、src/sites/gate/wall.js（虎皮石墙裙）。
//  · 第十八回：元妃题"大观园"园之名 → 正门匾额挂点 text '大观园'（字由道具代理用 canvas 写）。
//  · 第十六回：会芳园"墙垣楼阁，直接入荣府东大院中"，园中活水自会芳园墙下引入；第十七回宝玉题此水闸为"沁芳闸"
//    → 园墙跨沁芳溪处的水关（arch-cn buildWaterGate）+ 闸额挂点 text '沁芳闸'。
import * as ARCH from '../arch-cn/index.js';
import * as L from '../world/layout.js';
import { gardenSD, heightAt, waterSDF } from '../world/heightfield.js';
import { siteOf, newOut, finishOut, siteTest, viewDistance } from '../sites/common.js';
import { buildZhengmen } from '../sites/gate/zhengmen.js';
import { tigerSkirt } from '../sites/gate/wall.js';

const ISO = -2.5; // 园墙中线：园界内 2.5 m

/** 园墙中线：自正门西侧起，向西→北→东→南绕一圈，回到正门东侧 */
function wallPath(gx, gw) {
  const G = L.GARDEN, hx = G.half[0] + ISO, hz = G.half[1] + ISO, [cx, cz] = G.center;
  const C = [[gx - gw, cz + hz], [cx - hx, cz + hz], [cx - hx, cz - hz], [cx + hx, cz - hz], [cx + hx, cz + hz], [gx + gw, cz + hz]];
  const pts = [];
  for (let i = 0; i < C.length - 1; i++) {
    const [ax, az] = C[i], [bx, bz] = C[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 8));
    for (let k = 0; k < n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  pts.push(C[C.length - 1]);
  return pts;
}

function buildGardenWall(engine, gateHalf) {
  const t0 = performance.now();
  const gx = L.SITES.zhengmen.center[0];
  const P = wallPath(gx, gateHalf).map(([x, z]) => [x, heightAt(x, z), z]);
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]));
  const sAt = (x, z) => { let b = 0, bd = 1e9; for (let i = 0; i < P.length; i++) { const d = Math.hypot(P[i][0] - x, P[i][2] - z); if (d < bd) { bd = d; b = i; } } return S[b]; };
  const F = engine.footprints;
  const blocked = (x, z, r) => (F ? F.query(x, z, r).some((it) => !/grove|gardenwall|trail|正门/.test(it.tag || '')) : false);
  // 门楼：后门（北墙正中）、东角门（通宁府）、西角门
  const G = L.GARDEN, hz = G.half[1] + ISO, hx = G.half[0] + ISO;
  const GATES = [
    { at: [0, -hz], heading: 0, name: '后门' },
    { at: [hx, 130], heading: 90, name: '东角门' },
    { at: [-hx, 150], heading: 270, name: '西角门' },
  ];
  const gates = [];
  for (const g of GATES) {
    const [x, z] = g.at;
    if (waterSDF(x, z) < 6 || blocked(x, z, 6)) continue;
    const vd = viewDistance(x, z, 10);
    gates.push({ at: sAt(x, z), heading: g.heading, name: g.name, bays: [3.6], tiles: 'grey', detail: vd < 200 ? 0.6 : 0.35, lod: vd < 200 ? 'near' : 'far' });
  }
  // 水关：沁芳溪自会芳园穿墙入园处（沿线连续水面 3–40 m）
  const wet = (sv) => { const i = Math.min(P.length - 2, Math.max(0, S.findIndex((v) => v >= sv) - 1)); const t = (sv - S[i]) / Math.max(1e-6, S[i + 1] - S[i]); const x = P[i][0] + (P[i + 1][0] - P[i][0]) * t, z = P[i][2] + (P[i + 1][2] - P[i][2]) * t; return waterSDF(x, z) < 1.5; };
  const total = S[S.length - 1];
  const wgSpans = [];
  { let s0 = null; for (let sv = 0; sv <= total; sv += 0.5) { const w = wet(sv); if (w && s0 === null) s0 = sv; if (!w && s0 !== null) { if (sv - s0 >= 3 && sv - s0 <= 40) wgSpans.push([s0 - 0.5, sv]); s0 = null; } } }
  const ptAt = (sv) => { let i = 1; while (i < P.length - 1 && S[i] < sv) i++; const t = Math.min(1, Math.max(0, (sv - S[i - 1]) / Math.max(1e-6, S[i] - S[i - 1]))); const x = P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, z = P[i - 1][2] + (P[i][2] - P[i - 1][2]) * t; return [x, heightAt(x, z), z]; };
  const wall = ARCH.buildGardenWall(P, {
    style: 'white', height: L.GARDEN.wall.height, thickness: L.GARDEN.wall.thickness, capTiles: 'greyDark', chunk: 120, step: 6, gates, gaps: wgSpans,
    detail: engine.quality.detail, lod: 'near', rng: engine.rng('gardenwall'),
    skip: (x, z) => waterSDF(x, z) < 1.5 || blocked(x, z, 1.4),
  });
  if (F) {
    for (const R of wall.userData.runs) F.addPath(R, 0.9, 'gardenwall');
    for (const g of wall.userData.gates) { g.group.updateMatrixWorld(true); ARCH.footprintTo(engine, g.group); }
  }
  let tris = 0;
  const gateGroups = wall.userData.gates.map((g) => g.group);
  for (const g of gateGroups) wall.remove(g);
  if (gateGroups.length) {
    const merged = ARCH.mergeByMaterial(gateGroups, { name: 'gardenwall-gates' });
    engine.add(merged, { castShadow: true, receiveShadow: true });
    tris += merged.userData.triangles;
  }
  const wgs = [];
  for (const [s0, s1] of wgSpans) {
    try {
      const g = ARCH.buildWaterGate(ptAt(s0), ptAt(s1), { height: L.GARDEN.wall.height, thickness: 0.9, style: 'white', capTiles: 'greyDark', detail: engine.quality.detail, lod: 'near', name: '沁芳闸' });
      wgs.push(g);
      if (F) F.addPath(g.userData.footprint.path, 1.2, 'gardenwall');
      // 闸额"沁芳闸"：挂在园内一侧、中券之上（字由道具代理按挂点 text 书写）
      const a = ptAt(s0), b = ptAt(s1), mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2;
      const tx = b[0] - a[0], tz = b[2] - a[2], tl = Math.hypot(tx, tz) || 1;
      let nx = -tz / tl, nz = tx / tl;                       // 指向园内（园心方向）的法线
      if (nx * (L.GARDEN.center[0] - mx) + nz * (L.GARDEN.center[1] - mz) < 0) { nx = -nx; nz = -nz; }
      const yq = 0.9 + (g.userData.span || 4) / 2 + 1.0;
      (engine.slots.plaque ||= []).push({ pos: [mx + nx * 0.62, yq, mz + nz * 0.62], facing: ((Math.atan2(nx, -nz) * 180) / Math.PI + 360) % 360, size: [1.8, 0.66], tag: '沁芳闸', text: '沁芳闸' });
    } catch (e) { console.error('[gate] 水关构建失败', e.stack || e); }
  }
  if (wgs.length) {
    const merged = ARCH.mergeByMaterial(wgs, { name: 'gardenwall-watergates' });
    engine.add(merged, { castShadow: true, receiveShadow: true });
    tris += merged.userData.triangles;
  }
  for (const c of wall.children) tris += c.userData.triangles || 0;
  engine.add(wall, { castShadow: true, receiveShadow: true });
  // 虎皮石墙裙（"雪白粉墙，下面虎皮石，随势砌去"）
  const sk = tigerSkirt(P, wall.userData.runs, { height: 1.35, thickness: L.GARDEN.wall.thickness });
  for (const g of sk.groups) { g.userData.kind = 'wall'; engine.add(g, { castShadow: true, receiveShadow: true }); }
  tris += sk.triangles;
  engine.registry.gardenWall = { length: wall.userData.length, gates: wall.userData.gates.map((g) => ({ pos: g.pos, heading: g.heading })), runs: wall.userData.runs, waterGates: wgSpans.length };
  console.log(`[gate] 园墙 ${Math.round(wall.userData.length)} m，${gateGroups.length} 座门楼，${wgs.length} 座水关，${(tris / 1e3).toFixed(0)} k 三角形，${Math.round(performance.now() - t0)} ms`);
}

export async function build(engine) {
  const t0 = performance.now();
  const out = newOut('gate');
  const S = siteOf(engine, 'zhengmen', out);
  // 正门：门洞在园墙线上（园墙中线在园界内 2.5 m）；朝向取 zhengmen 的 heading
  const wallZ = L.GARDEN.center[1] + L.GARDEN.half[1] + ISO;           // 世界 z
  const lz = (wallZ - S.cz) * S.c;                                     // 朝南（c = 1）：局部 z = 世界 z − 中心
  const [gx0, gz0] = S.w(0, lz);
  const vd = viewDistance(gx0, gz0, 12);
  const q = engine.quality.detail;
  const det = vd < 70 ? q : vd < 160 ? q * 0.75 : Math.min(q, 0.35);
  const lod = vd < 260 ? 'near' : 'far';
  const g = buildZhengmen({ yWorld: S.top, detail: det, lod, seed: 'hlm-zhengmen' });
  S._place(g, 0, lz, 'S', { slots: true, text: '大观园', name: '正门', kind: 'hall' });
  const half = (g.userData.width ?? 19.2) / 2 + 0.25;   // 园墙直抵正门两山墙
  // 正门前的白石甬路（园外）与门内到翠嶂的甬路
  const fz = g.userData.footprint.hd;
  out.groups.push(ARCH.buildPavingPath([[gx0, wallZ + 24], [gx0, wallZ + fz - 0.2]], { width: 6, style: 'slab', heightAt, detail: S.detail }));
  out.groups.push(ARCH.buildPavingPath([[gx0, wallZ - fz + 0.2], [gx0, wallZ - 18], [gx0 - 6, wallZ - 26]], { width: 2.6, style: 'pebble', heightAt, detail: S.detail }));
  const tris = finishOut(engine, out, 'gate');
  buildGardenWall(engine, half);
  console.log(`[gate] 正门 ${(tris / 1e3).toFixed(0)} k 三角形（detail ${det.toFixed(2)}），共 ${Math.round(performance.now() - t0)} ms`);
}

export async function test(engine) { return siteTest(engine, build, [1, 11]); }
