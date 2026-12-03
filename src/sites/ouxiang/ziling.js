// 紫菱洲·缀锦楼（迎春住处）与暖香坞·蓼风轩（惜春住处）。
// 第三十七回：探春"迎春住的紫菱洲……"，"缀锦楼"；第七十九回宝玉"天天到紫菱洲一带地方徘徊瞻顾，见其轩窗寂寞……
//   岸上的蓼花苇叶，池内的翠荇香菱，也都觉摇摇落落"；诗"池塘一夜秋风冷，吹散芰荷红玉影。蓼花菱叶不胜愁……"
// 第五十回：贾母"一径来至惜春处……进了门楼，入了夹道，东西两边皆是过街门，门楼上里外皆嵌着石头匾，
//   如今进的是西门，向外的匾上凿着'穿云'二字，向里的凿着'度月'两字。来至当中，进了向南的正门……
//   从里边游廊过去，便是惜春卧房，门斗上有'暖香坞'三个字。"；"蓼风轩"为惜春住所之名（第十七回后各回）。
import * as THREE from 'three';
import * as ARCH from '../../arch-cn/index.js';
import { heightAt, waterSDF } from '../../world/heightfield.js';
import { siteOf } from '../common.js';
import { woodRailing } from '../../arch-cn/joinery.js';
import { proceduralMaterial, cached } from '../../core/materials.js';

/** 从景区中心沿局部 +z（正面）找入水的距离 */
function frontWater(S, maxL = 60) {
  for (let t = 0; t < maxL; t += 0.5) { const [x, z] = S.w(0, t); if (waterSDF(x, z) < 0) return t; }
  return maxL;
}

/** 草丛挂点（flora 消费）：kind 'reed' 芦苇蓼花 | 'fragrant' | 'fern' */
export function herb(engine, x, z, r, kind = 'reed') {
  (engine.slots.herb ||= []).push({ pos: [x, Math.max(heightAt(x, z), 0), z], size: r, tag: 'herb', kind });
}

// ------------------------------------------------------------------ 菱、荇（"池内的翠荇香菱"）：水面浮叶，实例化
function lingGeometry(kind) {
  // 菱：一盘菱叶（12 片菱形叶，放射排列，叶柄膨大成气囊）；荇（莕菜）：小圆心形浮叶 3–4 片一簇
  const P = [], N = [], I = [];
  const add = (x, y, z) => { P.push(x, y, z); N.push(0, 1, 0); return P.length / 3 - 1; };
  if (kind === 'ling') {
    const n = 12;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + (k % 2) * 0.13, c = Math.cos(a), s = Math.sin(a);
      const r0 = 0.03, r1 = 0.17 + 0.03 * (k % 3), w = 0.055;
      const m = (r0 + r1) * 0.55;
      const p0 = add(c * r0, 0, s * r0), p1 = add(c * m - s * w, 0.003, s * m + c * w), p2 = add(c * r1, 0.002, s * r1), p3 = add(c * m + s * w, 0.003, s * m - c * w);
      I.push(p0, p2, p1, p0, p3, p2);
    }
  } else {
    for (let k = 0; k < 4; k++) {
      const a = k * 1.9, cx = Math.cos(a) * 0.09 * (k ? 1 : 0), cz = Math.sin(a) * 0.09 * (k ? 1 : 0), r = 0.06 + 0.015 * (k % 2);
      const c0 = add(cx, 0.002 * k, cz);
      const m = 9, b0 = P.length / 3;
      for (let i = 0; i <= m; i++) { const t = a + 0.35 + (i / m) * (Math.PI * 2 - 0.7); add(cx + Math.cos(t) * r, 0.002 * k, cz + Math.sin(t) * r); }
      for (let i = 0; i < m; i++) I.push(c0, b0 + i + 1, b0 + i);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setIndex(I);
  return g;
}
function lingMaterial() {
  return cached('ox:ling', () => proceduralMaterial({
    name: 'ox-ling',
    params: { color: 0xffffff, roughness: 0.78, side: THREE.DoubleSide },
    color: /* glsl */ `
      vec3 c = mix(vec3(0.035, 0.07, 0.02), vec3(0.07, 0.10, 0.025), cgSeed);
      c *= 0.8 + 0.4 * cgVnoise2(cgP.xz * 9.0);
      // 少数菱盘叶缘泛红（菱叶背面紫红）
      c = mix(c, vec3(0.12, 0.05, 0.03), step(0.82, fract(cgSeed * 5.7)) * smoothstep(0.1, 0.18, length(cgO.xz)) * 0.6);
      diffuseColor.rgb = c;
    `,
  }));
}
/** 在岸前水面成片铺菱荇：centers 为若干片区中心 [x, z, r]（世界） */
export function lingPatches(engine, patches, rng, q) {
  const mats = lingMaterial();
  const group = new THREE.Group();
  group.name = 'ouxiang-ling';
  let tris = 0;
  for (const kind of ['ling', 'xing']) {
    const geo = lingGeometry(kind);
    const items = [];
    for (const [cx, cz, r] of patches) {
      const n = Math.round(r * r * (kind === 'ling' ? 1.1 : 1.6) * q);
      for (let i = 0; i < n; i++) {
        const a = rng.range(0, Math.PI * 2), d = Math.sqrt(rng.random()) * r;
        const x = cx + Math.cos(a) * d * 1.3, z = cz + Math.sin(a) * d * 0.8;
        if (waterSDF(x, z) > -0.6) continue;
        items.push([x, z, rng.range(0, Math.PI * 2), rng.range(0.8, 1.35)]);
      }
    }
    if (!items.length) continue;
    const im = new THREE.InstancedMesh(geo, mats, items.length);
    const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler();
    items.forEach(([x, z, yaw, s], i) => {
      e.set(0, yaw, 0); qq.setFromEuler(e);
      m.compose(new THREE.Vector3(x, 0.012, z), qq, new THREE.Vector3(s, 1, s));
      im.setMatrixAt(i, m);
    });
    im.computeBoundingSphere();
    im.userData.castShadow = false; im.castShadow = false;
    tris += items.length * geo.index.count / 3;
    group.add(im);
  }
  engine.add(group, { castShadow: false, receiveShadow: true });
  return tris;
}

// ------------------------------------------------------------------ 紫菱洲·缀锦楼
export function buildZiling(engine, out, landing) {
  const S = siteOf(engine, 'zilingzhou', out);
  const R = engine.rng('ziling');
  const dW = frontWater(S);
  // 缀锦楼：两层五间，周围廊，上层平坐栏杆，面池；楼前青石临水平台（竹桥由此上岸）
  const zT = Math.max(-4, dW - 10.5);
  S.tower(0, zT, 'S', { storeys: 2, n: 5, bw: 3.4, depth: 8, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', columnColor: 'red', lower: 'gallery',
    balcony: { style: 'xunzhang', pattern: 'wan', frame: 'red', lattice: 'green', out: 0.2 }, platform: { height: 0.5, material: 'bluestone', steps: 'front' } },
  { slots: true, text: '缀锦楼', name: '缀锦楼' });
  const tz0 = zT + 5.6, tz1 = dW - 0.2;
  if (tz1 > tz0 + 1) {
    S.court(-8.5, tz0, 8.5, tz1, 'bluestone', { top: S.y0 + 0.12, depth: 2.4 });
    // 临水木栏杆（留出竹桥上岸口）
    const kit = out.kit, y = S.y0 + 0.12;
    const M = new THREE.Matrix4().makeTranslation(S.cx, 0, S.cz).multiply(new THREE.Matrix4().makeRotationY(S.rotY));
    const sub = new ARCH.Kit('ziling-rail');
    const edge = tz1 - 0.25;
    for (const pts of [[[-8.3, y, tz0 + 0.6], [-8.3, y, edge], [-1.4, y, edge]], [[1.4, y, edge], [8.3, y, edge], [8.3, y, tz0 + 0.6]]]) {
      woodRailing(sub, pts, { height: 0.85, postSp: 1.6, style: 'hua', pattern: 'deng', frame: 'red', lattice: 'green', detail: S.detail, lod: S.lod === 'far' ? 'far' : undefined });
    }
    kit.absorb(sub, M);
  }
  // 院：楼后粉垣小院，两厢，后墙垂花门；院中海棠、桃，墙外竹
  const zB = zT - 22;
  S.wall([[-7.6, zT - 3], [-13.5, zT - 3], [-13.5, zB], [-1.8, zB]], 'white', { height: 3.0 });
  S.wall([[1.8, zB], [13.5, zB], [13.5, zT - 3], [7.6, zT - 3]], 'white', { height: 3.0 });
  S.gate(0, zB, 'N', { type: 'chuihua', width: 3.0, depth: 2.4, height: 2.9, tiles: 'grey' });
  S.hall(-9.2, zT - 12.5, 'E', { n: 3, bw: 3.0, depth: 5, roof: 'juanpeng_yingshan', doors: { front: 'mixed', back: 'wall', sides: 'wall' } });
  S.hall(9.2, zT - 12.5, 'W', { n: 3, bw: 3.0, depth: 5, roof: 'juanpeng_yingshan', doors: { front: 'mixed', back: 'wall', sides: 'wall' } });
  S.clear(-13, zB, 13, zT - 3);
  S.court(-1.2, zB + 0.4, 1.2, zT - 4.2, 'path', { fp: false });
  S.tree(-4.5, zT - 9, 'crabapple', 6.5);
  S.tree(4.5, zT - 16, 'peach', 6);
  for (const [lx, lz] of [[-16, zT - 14], [-15.5, zT - 20], [16, zT - 18], [-12, zB - 3], [10, zB - 3.5]]) S.tree(lx, lz, 'bamboo', 7);
  // 岸柳：平台两侧
  for (const [lx, lz, s] of [[-12, dW - 2.5, 11], [13, dW - 3, 10.5], [-24, dW - 4, 12]]) S.tree(lx, lz, 'willow', s);
  // 蓼花苇叶：岸边成丛（平台与竹桥上岸口以外）
  for (let lx = -34; lx <= 34; lx += 3.6) {
    if (Math.abs(lx) < 10.5) continue;
    let t = dW - 4; while (t < dW + 6) { const [x, z] = S.w(lx, t); if (waterSDF(x, z) < 0.6) break; t += 0.5; }
    const [x, z] = S.w(lx + R.range(-1, 1), t + R.range(-1.2, 0.6));
    herb(engine, x, z, R.range(1.8, 3.0), 'reed');
  }
  // 菱荇满池：平台前与两侧的近岸水面
  const patches = [];
  for (const [lx, dz, r] of [[-14, 6, 5], [-5, 9, 4], [10, 7, 5.5], [20, 5, 4.5], [-24, 5, 4], [3, 15, 3.5]]) {
    const [x, z] = S.w(lx, dW + dz);
    patches.push([x, z, r]);
  }
  const lingTris = lingPatches(engine, patches, R, Math.max(0.5, engine.quality.density ?? 1));
  void landing;
  return { site: S, lingTris };
}

// ------------------------------------------------------------------ 暖香坞·蓼风轩
export function buildNuanxiang(engine, out) {
  const S = siteOf(engine, 'nuanxiang', out);
  const R = engine.rng('nuanxiang');
  // 局部：+z 东（正面，向池），+x 北。院：x ∈ [-8, 12]，z ∈ [-13, 13]；夹道在院南 x ∈ [-11.4, -8]
  const xs = -8, xn = 12, zw = -13, ze = 13, xj = -11.4;
  const wh = 3.2;
  // 院墙（南墙即夹道北墙，正门处留口）
  S.wall([[xs, 1.4], [xs, ze], [xn, ze], [xn, zw], [xs, zw], [xs, -1.4]], 'white', { height: wh });
  // 夹道南墙
  S.wall([[xj, zw - 1.2], [xj, ze + 1.2]], 'white', { height: wh });
  // 东西过街门（门楼），里外嵌石匾："穿云""度月"
  const gW = S.gate((xs + xj) / 2, ze + 1.2, 'S', { type: 'chuihua', width: 2.6, depth: 2.2, height: 2.8, tiles: 'grey' });
  const gE = S.gate((xs + xj) / 2, zw - 1.2, 'N', { type: 'chuihua', width: 2.6, depth: 2.2, height: 2.8, tiles: 'grey' });
  void gW; void gE;
  // 西门（局部 -z，朝西）外匾"穿云"、里匾"度月"；东门外匾也作"穿云"（入园者自东来）
  for (const [lz, face, text] of [[zw - 2.6, 'N', '穿云'], [zw + 0.2, 'S', '度月'], [ze + 2.6, 'S', '穿云'], [ze - 0.2, 'N', '度月']]) {
    S.slot('plaque', (xs + xj) / 2, lz, { face, y: S.top + 2.75, size: [1.1, 0.42], text, style: 'black', tag: '暖香坞夹道' });
  }
  // 夹道铺地
  S.court(xj + 0.25, zw - 1.2, xs - 0.25, ze + 1.2, 'path', { fp: true });
  // 向南的正门（在夹道当中）
  S.gate(xs, 0, 'W', { type: 'chuihua', width: 2.8, depth: 2.4, height: 3.0, tiles: 'grey' });
  // 蓼风轩：院北正房，面南
  S.hall(7.6, 2.5, 'W', { n: 3, bw: 3.5, depth: 6.2, roof: 'juanpeng_xieshan', tiles: 'grey', painting: 'suzhi', columnColor: 'red', porch: 1.2,
    doors: { front: 'mixed', back: 'windows', sides: 'wall' }, platform: { height: 0.5, material: 'bluestone', steps: 'front' } },
  { slots: true, text: '蓼风轩', name: '蓼风轩' });
  // 暖香坞：惜春卧房，院西，面东；门斗上"暖香坞"
  S.hall(-0.5, -9.4, 'S', { n: 3, bw: 3.0, depth: 5.0, roof: 'juanpeng_yingshan', tiles: 'grey', painting: 'suzhi', columnColor: 'red', porch: 0,
    doors: { front: 'mixed', back: 'wall', sides: 'wall' }, platform: { height: 0.45, material: 'bluestone', steps: 'front' } },
  { slots: true, text: '暖香坞', name: '暖香坞' });
  // 游廊：正门内 → 蓼风轩前；中途分一支向西到暖香坞前
  S.corridor([[xs + 1.4, 0], [-3.6, 0], [3.6, 0]], { width: 2.3, height: 2.6, bay: 3.0, seats: 'both', ends: true });
  S.corridor([[-3.6, -1.2], [-3.6, -5.6]], { width: 2.3, height: 2.6, bay: 2.8, seats: 'both', ends: true });
  S.clear(xs, zw, xn, ze);
  // 院中：梅一株（暖香坞冬景，"寒梅"）、海棠；墙根竹
  S.tree(4, 8.5, 'plum', 5.5);
  S.tree(4.5, -7.5, 'crabapple', 5.5);
  for (const [lx, lz] of [[10.5, -11], [10, 10.5], [-6.5, 11], [-6.5, -11.5]]) S.tree(lx, lz, 'bamboo', 6.5);
  for (const [lx, lz] of [[16, -6], [17, 8], [4, -18], [-4, 18]]) S.tree(lx, lz, R.chance(0.5) ? 'willow' : 'elm', 10);
  // 周围芦苇、蓼花：院外东侧到池边
  for (let k = 0; k < 18; k++) {
    const lx = R.range(-16, 18), lz = R.range(17, 30);
    const [x, z] = S.w(lx, lz);
    if (waterSDF(x, z) < -1) continue;
    herb(engine, x, z, R.range(1.8, 3.2), 'reed');
  }
  return { site: S };
}
