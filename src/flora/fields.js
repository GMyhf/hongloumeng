// 田畦（第 1 轮 flora）：engine.slots.field 的地面层——稻畦（暮春秧田：灌水的田面反光 + 一穴穴嫩绿秧苗）、
// 菜畦（垄沟 + 白菜、葱、韭、油菜花）、花畦（芍药、牡丹、野花）。
// 原著：第十七回稻香村"下面分畦列亩，佳蔬菜花，漫然无际"；第十八回"杏帘在望"诗"一畦春韭绿，十里稻花香"。
//
// 每块田一个网格组（局部坐标：原点 = 挂点 pos，+x 沿宽，+z 沿深，朝向 facing 为田的"正面"），远处的秧苗 / 作物行
// 由着色器按屏幕导数画成色带（实例化的植株在近处才出现）：
//   buildField(slot, o) → { group, plants: [{ x, z, crop }]（局部坐标）, rows }
import * as THREE from 'three';
import { proceduralMaterial } from '../core/materials.js';
import { DETAIL_GLSL } from '../materials/detail.js';
import { heightAt } from '../world/heightfield.js';

const D2R = Math.PI / 180;
let MATS = null;

function fieldMats() {
  if (MATS) return MATS;
  const soil = proceduralMaterial({
    name: 'field-soil',
    params: { color: 0xffffff, roughness: 0.95, metalness: 0 },
    head: DETAIL_GLSL,
    color: /* glsl */ `
      float n = cgVnoise2(cgP.xz * 2.3) * 0.6 + cgVnoise2(cgP.xz * 9.0) * 0.4;
      vec3 c = vec3(0.085, 0.064, 0.045) * (0.8 + 0.4 * n);
      // 田埂顶面长草
      float top = smoothstep(0.6, 0.9, cgN.y);
      float g = smoothstep(0.35, 0.7, cgVnoise2(cgP.xz * 1.7 + 3.0) * 0.7 + 0.3 * n);
      c = mix(c, vec3(0.07, 0.1, 0.035) * (0.8 + 0.4 * n), top * (0.35 + 0.55 * g));
      // 第 5 轮 detail：土块颗粒（约 4 cm、1.5 cm）与顶面草簇（约 15 cm），按像素足迹截断、远处退回均值
      float fpF = dtFoot(cgP);
      float w1 = dtBand(fpF, 25.0), w2 = dtBand(fpF, 65.0), w3 = dtBand(fpF, 7.0);
      c *= 1.0 + 0.22 * w1 * (cgVnoise2(cgP.xz * 25.0 + cgP.y * 9.0) - 0.5) + 0.18 * w2 * (cgVnoise2(cgP.xz * 65.0 + 3.0 + cgP.y * 23.0) - 0.5);
      c *= mix(1.0, 0.85 + 0.3 * cgVnoise2(cgP.xz * 7.0 + 1.3), w3 * top * g);
      diffuseColor.rgb = c;`,
  });
  // 秧田：浑黄的浅水面，镜面反光；秧苗按 0.25 × 0.2 m 株行距成穴，远处按屏幕导数淡成平均覆盖色
  const paddy = proceduralMaterial({
    name: 'field-paddy',
    params: { color: 0xffffff, roughness: 0.05, metalness: 0 },
    head: /* glsl */ `float cgPaddyM = 0.0;`,
    // 天光 IBL 只有可见天空的约 1/3（core/lighting.js），平静水面的倒影要补回来：水面处镜面项放大，秧苗处不放大
    ao: /* glsl */ `reflectedLight.indirectSpecular *= mix(2.6, 1.0, cgPaddyM);`,
    color: /* glsl */ `
      vec2 q = cgO.xz;
      vec2 cell = vec2(0.25, 0.2);
      vec2 id = floor(q / cell);
      vec2 jit = vec2(cgHash12(id), cgHash12(id + 7.3)) - 0.5;
      vec2 f = (fract(q / cell) - 0.5 + jit * 0.18) * cell;
      float fw = length(fwidth(q));
      float n = cgVnoise2(cgP.xz * 0.35);
      // 近处只画秧根处一小圈湿暗的绿（秧苗由实例几何画），远处按平均覆盖率淡成绿色
      // 穴距 0.2 m：屏幕上一个像素超过约 1.5 cm 时圆点开始闪烁，此前就淡成平均覆盖率
      float farK = smoothstep(0.004, 0.015, fw);
      float r = mix(0.018, 0.05, farK);
      float m = 1.0 - smoothstep(r - fw, r + fw, length(f));
      m = mix(m * 0.6, 0.26 + 0.08 * n, smoothstep(0.006, 0.02, fw));
      vec3 water = vec3(0.05, 0.046, 0.032) * (0.85 + 0.3 * n);
      vec3 sprout = vec3(0.11, 0.18, 0.035) * (0.85 + 0.3 * cgHash12(id + 3.1));
      cgPaddyM = m;
      diffuseColor.rgb = mix(water, sprout, m);`,
    roughness: /* glsl */ `roughnessFactor = mix(0.05 + 0.05 * cgVnoise2(cgP.xz * 0.8), 0.85, cgPaddyM);`,
  });
  // 菜畦 / 花畦：垄（沿局部 z，垄距 0.6 m）与沟；远处垄上作物淡成顶点色（每垄一种作物的平均色）
  const bed = proceduralMaterial({
    name: 'field-bed',
    params: { color: 0xffffff, roughness: 0.92, metalness: 0, vertexColors: true },
    color: /* glsl */ `
      float fr = fract(cgO.x / 0.6);
      float ridge = smoothstep(0.08, 0.28, fr) * (1.0 - smoothstep(0.72, 0.92, fr));
      float n = cgVnoise2(cgP.xz * 3.0) * 0.6 + cgVnoise2(cgP.xz * 11.0) * 0.4;
      vec3 soil = vec3(0.085, 0.062, 0.044) * (0.8 + 0.4 * n) * mix(0.7, 1.0, ridge);
      float fw = length(fwidth(cgO.xz));
      float far = smoothstep(0.012, 0.05, fw);
      diffuseColor.rgb = mix(soil, mix(soil, vColor.rgb, ridge * 0.9), far);`,
  });
  MATS = { soil, paddy, bed };
  return MATS;
}

// 作物的远看平均色（线性）
const CROP_COL = {
  cabbage: [0.07, 0.15, 0.04], scallion: [0.12, 0.2, 0.07], chive: [0.05, 0.12, 0.03], rape: [0.36, 0.3, 0.03],
  peony: [0.13, 0.11, 0.07], shaoyao: [0.14, 0.11, 0.08], flower: [0.1, 0.13, 0.06],
};

/**
 * @param {{pos:number[], facing:number, size:number[], kind:string}} slot
 * @param {{ rng: import('../core/rng.js').RNG }} o
 */
export function buildField(slot, o) {
  const M = fieldMats();
  const rng = o.rng;
  const [w, d] = Array.isArray(slot.size) ? slot.size : [slot.size || 6, slot.size || 6];
  const kind = slot.kind || 'veg';
  const rot = Math.PI - (slot.facing ?? 180) * D2R;
  const [px, py, pz] = slot.pos;
  const g = new THREE.Group();
  g.name = `field-${kind}`;
  g.position.set(px, py, pz);
  g.rotation.y = rot;
  g.updateMatrixWorld(true);
  // 田块底部：取四角与中点地形最低处再往下 0.4 m（坡地上像一层台田，土坎挡住缝）
  const c = Math.cos(rot), s = Math.sin(rot);
  const toW = (lx, lz) => [px + lx * c + lz * s, pz - lx * s + lz * c];
  let lo = 0;
  for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0, 0], [0, -0.5], [0, 0.5], [-0.5, 0], [0.5, 0]]) {
    const [x, z] = toW(a * w, b * d);
    lo = Math.min(lo, heightAt(x, z) - py);
  }
  const yb = Math.max(-3, lo - 0.4);
  const mesh = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = false; m.receiveShadow = true; g.add(m); return m; };
  const box = (sx, sy, sz, x, y, z) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z);
  const plants = [];
  if (kind === 'rice') {
    const top = 0.06;
    mesh(box(w, top - yb, d, 0, (top + yb) / 2, 0), M.soil, 'field-base');
    // 水面
    mesh(new THREE.PlaneGeometry(w - 0.2, d - 0.2).rotateX(-Math.PI / 2).translate(0, top + 0.04, 0), M.paddy, 'field-water');
    // 田埂：四周 + 内部隔埂（每块 ≤ 9 × 14 m）
    const bw = 0.32, bh = 0.24;
    const parts = [box(w, bh, bw, 0, top + bh / 2 - 0.04, -d / 2 + bw / 2), box(w, bh, bw, 0, top + bh / 2 - 0.04, d / 2 - bw / 2),
      box(bw, bh, d, -w / 2 + bw / 2, top + bh / 2 - 0.04, 0), box(bw, bh, d, w / 2 - bw / 2, top + bh / 2 - 0.04, 0)];
    const nx = Math.max(1, Math.round(w / 9)), nz = Math.max(1, Math.round(d / 14));
    for (let i = 1; i < nx; i++) parts.push(box(bw * 0.8, bh * 0.85, d, -w / 2 + (i * w) / nx + rng.range(-0.3, 0.3), top + bh * 0.4, 0));
    for (let i = 1; i < nz; i++) parts.push(box(w, bh * 0.85, bw * 0.8, 0, top + bh * 0.4, -d / 2 + (i * d) / nz + rng.range(-0.3, 0.3)));
    for (const p of parts) mesh(p, M.soil, 'field-bund');
    // 秧苗穴位（局部坐标，与着色器的 0.25 × 0.2 m 网格对齐；株位抖动与着色器不同，近处实例盖住色斑即可）
    for (let x = Math.ceil((-w / 2 + 0.4) / 0.25) * 0.25; x < w / 2 - 0.4; x += 0.25) {
      for (let z = Math.ceil((-d / 2 + 0.4) / 0.2) * 0.2; z < d / 2 - 0.4; z += 0.2) plants.push({ x: x + 0.125, z: z + 0.1, crop: 'rice', y: top + 0.04 });
    }
    return { group: g, plants, rows: 0 };
  }
  // 菜畦 / 花畦
  const top = 0.12;
  mesh(box(w, top - 0.02 - yb, d, 0, (top - 0.02 + yb) / 2, 0), M.soil, 'field-base');
  // 每垄一种作物，相邻 2–4 垄成一片
  const k0 = Math.ceil((-w / 2 + 0.25) / 0.6), k1 = Math.floor((w / 2 - 0.25) / 0.6) - 1;
  const crops = kind === 'flower' ? ['shaoyao', 'peony', 'flower', 'flower'] : ['cabbage', 'scallion', 'chive', 'rape', 'rape', 'cabbage'];
  let crop = rng.pick(crops), left = 0;
  const pos = [], col = [], idx = [];
  for (let k = k0; k <= k1; k++) {
    if (left-- <= 0) { crop = rng.pick(crops); left = rng.int(1, 3); }
    const x0 = k * 0.6, x1 = x0 + 0.6;
    const cc = CROP_COL[crop];
    const b = pos.length / 3;
    for (const [x, z] of [[x0, -d / 2 + 0.2], [x1, -d / 2 + 0.2], [x1, d / 2 - 0.2], [x0, d / 2 - 0.2]]) { pos.push(x, top, z); col.push(...cc); }
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    const step = crop === 'peony' ? 0.8 : crop === 'shaoyao' ? 0.6 : crop === 'scallion' || crop === 'chive' ? 1.05 : 0.36;
    // 葱、韭的几何是 1 m 长的一行（plants.js scallions），按 1 m 一段排
    for (let z = -d / 2 + (step > 1 ? 0.75 : 0.35); z < d / 2 - (step > 1 ? 0.7 : 0.3); z += step * (step > 1 ? 1 : rng.range(0.9, 1.1))) plants.push({ x: x0 + 0.3 + rng.range(-0.04, 0.04), z, crop, y: top });
  }
  if (pos.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    mesh(geo, M.bed, 'field-bed');
  }
  // 畦埂
  const bw = 0.25, bh = 0.2;
  for (const p of [box(w, bh, bw, 0, top + bh / 2 - 0.08, -d / 2 + bw / 2), box(w, bh, bw, 0, top + bh / 2 - 0.08, d / 2 - bw / 2),
    box(bw, bh, d, -w / 2 + bw / 2, top + bh / 2 - 0.08, 0), box(bw, bh, d, w / 2 - bw / 2, top + bh / 2 - 0.08, 0)]) mesh(p, M.soil, 'field-bund');
  return { group: g, plants, rows: k1 - k0 + 1 };
}

/** 局部 → 世界（与 buildField 的放置一致） */
export function fieldToWorld(slot, lx, lz) {
  const rot = Math.PI - (slot.facing ?? 180) * D2R, c = Math.cos(rot), s = Math.sin(rot);
  return [slot.pos[0] + lx * c + lz * s, slot.pos[2] - lx * s + lz * c];
}
