// 跌水（第 2 轮 terrain-water）：沁芳闸入园处，闸内一段高水在青石槛上齐齐泻下（水帘），槛下白沫翻花。
// 原著依据：第十六回"（会芳园）其中所有之水……从那墙下引入"；第十七回"清溪泻雪……"、宝玉题"沁芳闸"（水由此入园）。
// 数据：heightfield.RIFFLES 中 fall > 0 的项（layout.WATERS 沁芳溪 riffles 的 { at, len, fall }）。
//   - 闸内高水：槛上游一段溪面抬到 fall（createPoolWater，与主水面同一套着色）；
//   - 水帘：横跨溪面的一道弧形薄片（自槛顶外翻落到常水位），流动的竖向条纹 + 半透明白水；
//   - 槛下白沫：沿用主水面的石矶白沫（surface.js wRiffle，fall 项强度加大）；
//   - 石槛、承水卧石、两侧护石由 rockery（world.js weirSill）按同一项摆放。
import * as THREE from 'three';
import { proceduralMaterial } from '../core/materials.js';
import { RIFFLES, heightAt } from '../world/heightfield.js';

/** 水帘材质：竖向流动的白水条纹（半透明，不写深度） */
function curtainMaterial(time, across) {
  return proceduralMaterial({
    name: 'weirCurtain',
    params: { color: 0xffffff, roughness: 0.25, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide },
    uniforms: { uWTime: time, uAcross: { value: across } },
    head: 'uniform float uWTime; uniform vec2 uAcross;',
    color: `
      float c = dot(cgP.xz, uAcross);
      float fl = cgP.y * 2.6 + uWTime * 2.2;
      float s1 = cgVnoise2(vec2(c * 11.0, fl)), s2 = cgVnoise2(vec2(c * 29.0 + 3.0, fl * 2.3 + 1.7));
      float streak = smoothstep(0.35, 0.85, s1 * 0.6 + s2 * 0.4);
      vec3 water = vec3(0.16, 0.22, 0.20);
      vec3 white = vec3(0.70, 0.72, 0.70);
      diffuseColor.rgb = mix(water, white, 0.25 + 0.65 * streak);
      diffuseColor.a = 0.55 + 0.4 * streak;`,
  });
}

/**
 * 生成全部跌水（目前只有沁芳闸一处）。返回 { group, pools: Promise<Object3D>[] , count }
 * createPool：registry.water.createPoolWater（闸内高水）
 */
export function buildWeirs(engine, { level = 0, time, createPool }) {
  const group = new THREE.Group();
  group.name = 'weirs';
  const pools = [];
  let count = 0;
  for (const R of RIFFLES) {
    if (!(R.fall > 0)) continue;
    count++;
    const nx = -R.tz, nz = R.tx;                       // 横向
    const W = R.width + 1.6;                           // 水帘两端压进岸坡
    const top = level + R.fall + 0.03;
    // ---- 水帘：横向 nW 段 × 纵向 nA 段的弧形薄片（局部 a：顺水；y 自 top 抛物线落到 level − 0.05）
    const nW = Math.max(8, Math.round(W / 0.25)), nA = 10;
    const pos = [], idx = [];
    for (let j = 0; j <= nA; j++) {
      const t = j / nA;
      const a = -0.12 + 0.55 * t + 0.04 * Math.sin(t * Math.PI);      // 外翻（水舌）
      const y = top - (R.fall + 0.08) * t * t;
      for (let i = 0; i <= nW; i++) {
        const c = -W / 2 + (W * i) / nW;
        const wob = 0.03 * Math.sin(c * 5.3 + 1.1) * t;
        pos.push(R.x + nx * c + R.tx * (a + wob), y, R.z + nz * c + R.tz * (a + wob));
      }
    }
    for (let j = 0; j < nA; j++) for (let i = 0; i < nW; i++) {
      const k = j * (nW + 1) + i;
      idx.push(k, k + nW + 1, k + 1, k + 1, k + nW + 1, k + nW + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = curtainMaterial(time, new THREE.Vector2(nx, nz));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'weir:curtain';
    mesh.renderOrder = 2;
    group.add(mesh);
    // ---- 闸内高水：槛上游到园墙外的一段溪面（四边形，岸坡处被地形自然遮住）
    if (createPool) {
      const a0 = -0.12, a1 = -16, hw = R.width / 2 + 2.5;
      const P = (a, c) => [R.x + R.tx * a + nx * c, R.z + R.tz * a + nz * c];
      const shape = [P(a0, -hw), P(a0, hw), P(a1, hw), P(a1, -hw)];
      // 池底取槛上游最深处（名义水深加高水）
      let bed = 0;
      for (let a = -1; a > a1; a -= 2) bed = Math.min(bed, heightAt(R.x + R.tx * a, R.z + R.tz * a));
      pools.push(createPool({ shape, level: level + R.fall, depth: Math.max(0.4, R.fall - bed), calm: 0.5 }));
    }
  }
  return { group, pools, count };
}
