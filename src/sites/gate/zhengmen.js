// 大观园正门（第 1 轮 xingqin）。
// 第十七回："只见正门五间，上面桶瓦泥鳅脊，那门栏窗槅，皆是细雕新鲜花样，并无朱粉涂饰，一色水磨群墙，
//   下面白石台阶，凿成西番草花样。"
// 做法：
//  · 五开间卷棚歇山（泥鳅脊 = 卷棚的罗锅脊），灰筒瓦，素彩（painting 'plain'）。
//  · 门在中柱缝上（门殿式：前后各半进深的廊）；明间实榻大门，两次间槅扇门，两梢间"水磨群墙"上开槛窗；
//    每间棂心花样不同（"细雕新鲜花样"）。
//  · r3：中柱缝门窗棂心改本色木（joineryColors lattice 'wood'），镜头 1 不再见朱红边框。
//  · "并无朱粉涂饰"：arch-cn 的木作默认朱红漆，这里把材质键 red → wood（本色木），redwall → brick（水磨砖）。
//  · 白石台基 + 前后宽踏跺（明间加两次间宽）；台基陡板与每级踏跺立面用汉白玉浮雕带（marble.js aux.w = 7.x：
//    7.1 卷草 = 西番草，7.0 卷草/回纹镶板），只改法线不加几何。
import * as THREE from 'three';
import * as ARCH from '../../arch-cn/index.js';
import { fillBay, joineryColors } from '../../arch-cn/hall.js';
import { RNG } from '../../core/rng.js';
import { atlasRect } from '../../materials/painted.js';

/** 把 group 里材质键按 map 换掉（red → wood 等）；mergeByMaterial 按 userData.matKey 分桶 */
export function remapKeys(group, map) {
  group.traverse((m) => {
    const k = m.isMesh && m.userData.matKey;
    if (k && map[k]) { m.userData.matKey = map[k]; m.material = ARCH.materialFor(map[k]); }
  });
}

/**
 * @param {object} o { yWorld（台基底面的世界高，浮雕带用）, detail, lod, seed }
 * @returns {THREE.Group} 局部原点 = 台基中心地面，正面 +Z；userData: footprint, slots, triangles, height, platformH
 */
export function buildZhengmen(o = {}) {
  const det = o.detail ?? 0.5, lod = o.lod || 'near';
  const seed = o.seed || 'hlm-zhengmen';
  const Y = o.yWorld ?? 0;
  const half = [4.2, 3.9, 3.6];                       // 明间 4.2、次间 3.9、梢间 3.6 → 面阔 19.2 m
  const D = 8.4, CH = 4.2, PH = 0.9, r = 0.2;
  const hall = ARCH.buildHall({
    name: '正门', bays: half, depth: D, columnHeight: CH, columnRadius: r, porch: D / 2, backPorch: D / 2,
    roof: 'juanpeng_xieshan', tiles: 'grey', dougong: 'none', painting: 'plain', columnColor: 'red',
    platform: { height: 0 }, doors: { front: 'open', back: 'open', sides: 'wall' }, plaque: 'outer',
    rng: seed, detail: det, lod,
  });
  // buildHall 内部第一次取随机数即柱高抖动：复现同一值，门窗上沿才能对齐
  const H = CH * (1 + (new RNG(seed).random() - 0.5) * 0.03);
  const facadeTop = H - 0.55;
  const bayList = [...half.slice(1).reverse(), half[0], ...half.slice(1)];
  const W = bayList.reduce((a, b) => a + b, 0);
  const xs = [-W / 2]; for (const b of bayList) xs.push(xs[xs.length - 1] + b);
  // ---- 中柱缝上的门窗：梢间 槛窗（水磨群墙）| 次间 槅扇 | 明间 实榻大门；每间棂心花样各异
  const fk = new ARCH.Kit('正门-门窗');
  // r3 sites："并无朱粉涂饰"——fillBay 自建的 Kit 不经 buildHall，需手动设本色木棂心（painted:lf-wood-paper）与本色槛框
  joineryColors(fk, { lattice: 'wood', woodColor: 'wood' }, 'plain');
  const kinds = ['windows', 'doors', 'gate', 'doors', 'windows'];
  const pats = [1, 3, 0, 2, 0];
  const frng = new RNG(seed + ':fill');
  for (let i = 0; i < 5; i++) {
    fillBay(fk, { xa: xs[i], xb: xs[i + 1], z: 0, y0: 0, y1: facadeTop, kind: kinds[i], isMid: i === 2, facing: 1, leafRect: atlasRect('leaf', pats[i], 2), rng: frng, r, det });
  }
  const fill = fk.finalize();
  // ---- 白石台基 + 前后踏跺（台基与踏跺单独造，浮雕带贴在陡板与踏跺立面上）
  const plat = Math.min(2.2, Math.max(0.8, H * 0.32));
  const px = W / 2 + plat, pz = D / 2 + plat;
  const pk = new ARCH.Kit('正门-台基');
  const stepW = half[0] + 2 * half[1];
  ARCH.platform(pk, { x0: -px, x1: px, z0: -pz, z1: pz, h: PH, material: 'marble', sumeru: false, steps: [{ side: 'front', width: stepW }, { side: 'back', width: stepW }], detail: det, lod });
  if (lod !== 'far' && det >= 0.3) {
    const mb = pk.mb('marble');
    const capH = Math.min(0.16, PH * 0.25);
    // 陡板：卷草/回纹镶板带（aux.w 7.0；aux.y 带高，aux.z 带底的世界高）
    const b0 = 0.12, b1 = PH - capH - 0.04, e = 0.03 - 0.008;
    const aux = [0, b1 - b0, Y + b0, 7.0];
    mb.quad([-px + e, b0, pz - e], [px - e, b0, pz - e], [px - e, b1, pz - e], [-px + e, b1, pz - e], null, aux);
    mb.quad([px - e, b0, -pz + e], [-px + e, b0, -pz + e], [-px + e, b1, -pz + e], [px - e, b1, -pz + e], null, aux);
    mb.quad([px - e, b0, pz - e], [px - e, b0, -pz + e], [px - e, b1, -pz + e], [px - e, b1, pz - e], null, aux);
    mb.quad([-px + e, b0, -pz + e], [-px + e, b0, pz - e], [-px + e, b1, pz - e], [-px + e, b1, -pz + e], null, aux);
    // 踏跺立面：西番草（卷草，aux.w 7.1），与 parts.steps 同一分级
    const n = Math.max(1, Math.round(PH / 0.15)), rise = PH / n, tread = 0.32;
    for (const s of [1, -1]) for (let i = 0; i < n; i++) {
      const y1 = PH - i * rise, y0 = y1 - rise + 0.015, z = s * (pz + (i + 1) * tread + 0.006);
      const a2 = [0, y1 - y0, Y + y0, 7.1];
      if (s > 0) mb.quad([-stepW / 2, y0, z], [stepW / 2, y0, z], [stepW / 2, y1, z], [-stepW / 2, y1, z], null, a2);
      else mb.quad([stepW / 2, y0, z], [-stepW / 2, y0, z], [-stepW / 2, y1, z], [stepW / 2, y1, z], null, a2);
    }
  }
  const pg = pk.finalize();
  // "并无朱粉涂饰"：木作本色、墙为水磨砖
  const MAP = { red: 'wood', redwall: 'brick' };
  remapKeys(hall, MAP); remapKeys(fill, MAP);
  hall.position.y = PH; fill.position.y = PH;
  const g = new THREE.Group();
  g.name = '正门';
  g.add(pg, hall, fill);
  // 挂点：hall 的挂点抬高到台基面
  const S = hall.userData.slots || {};
  const lift = (arr) => (arr || []).map((s) => ({ ...s, pos: [s.pos[0], s.pos[1] + PH, s.pos[2]] }));
  g.userData.slots = { plaque: lift(S.plaque), lantern: lift(S.lantern), lion: [-1, 1].map((sx) => ({ pos: [sx * (stepW / 2 + 1.5), 0, pz + n0(PH) * 0.32 + 1.2], facing: 0 })) };
  g.userData.footprint = { hw: px + 0.2, hd: pz + Math.ceil(PH / 0.15) * 0.32 + 0.2 };
  g.userData.triangles = (hall.userData.triangles || 0) + (fill.userData.triangles || 0) + (pg.userData.triangles || 0);
  g.userData.height = (hall.userData.height || 9) + PH;
  g.userData.kind = 'hall';
  g.userData.platformH = PH;
  g.userData.width = W;
  return g;
}
const n0 = (h) => Math.max(1, Math.round(h / 0.15));
