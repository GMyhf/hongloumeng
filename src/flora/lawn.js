// 近景草叶层（第 5 轮 detail）：机位周围 < 25 m 的真实草叶几何，补"草地是一整片平滑的绿"。
//
// 做法：两层（细密 / 稀疏）实例化草叶，每层是一张 N×N 的世界格网，格网随机位平移、但每片叶子的位置、朝向、高矮
// 只由它所在世界格的整数编号决定（哈希）——所以机位怎么走，叶子都钉在地上，不游动、不重新洗牌。
// 叶子的大小按到机位的三维距离连续缩放（近处全高，到半径边缘平滑缩到 0），没有分档切换，运镜里不会跳。
// 远处由地形着色器的草簇 / 叶片高频项接手（terrain/material.js r5 detail）。
//
// 在哪里长：开工时用正交相机俯视全园，渲一张"顶面高度 + 顶面是不是地形"的图（0.25 m 一格，GPU 纹理，不回读）。
// 只有顶面是地形的地方才长草（铺地、台基、建筑、叠石、桥都自动避开）；再按地形掩膜避开水岸湿泥、湖滨土路、
// 石子甬路、陡坡、裸土斑，林下土山稀一些，修剪草坪（台地）矮一些。
// 风：确定性时间 FLORA_U.uFloraTime 驱动的轻摆（叶尖位移 ∝ t²）。雪景方案（schemeOf = 'snow'）整层隐藏，可逆。
//
// 依据：第十七回"佳木茏葱，奇花闪灼"、潇湘馆"苍苔布满"，暮春草色（ART_BIBLE"暮春晴朗上午"）。
import * as THREE from 'three';
import { proceduralMaterial } from '../core/materials.js';
import { NOISE_GLSL } from '../core/glsl.js';
import { FLORA_U } from './foliage.js';
import { schemeOf } from '../world/looks.js';
import * as Lay from '../world/layout.js';

const MAP_LAYER = 27;

const MAP_VERT = /* glsl */ `
#include <common>
#include <batching_pars_vertex>
varying float vY;
void main() {
  #include <batching_vertex>
  vec4 p = vec4(position, 1.0);
  #ifdef USE_BATCHING
    p = batchingMatrix * p;
  #endif
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
  #endif
  vec4 wp = modelMatrix * p;
  vY = wp.y;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const MAP_FRAG = /* glsl */ `
varying float vY;
uniform float uIsTer;
void main() { gl_FragColor = vec4(vY, uIsTer, 1.0, 1.0); }`;

/** 俯视顶面图：R = 顶面世界 y，G = 1 表示顶面是地形，B = 1 表示有覆盖。返回 { texture, box:[x0,z0,x1,z1] } */
function renderGroundMap(engine, box, texel, exclude) {
  const { renderer, scene } = engine;
  const terMat = engine.registry.terrain?.material;
  const excluded = new Set();
  for (const e of exclude) if (e) e.traverse((c) => excluded.add(c));
  const tagged = [];
  const forced = [];
  scene.traverse((o) => {
    if (!(o.isMesh || o.isInstancedMesh || o.isBatchedMesh) || excluded.has(o)) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const isTer = !!terMat && m === terMat;
    // 地形分块可能按镜头隐藏：顶面图要整园的地形，临时全部打开（重叠的分块取最高面，差别在厘米级）
    if (isTer && !o.visible) { o.visible = true; forced.push(o); }
    let vis = true;
    for (let p = o; p; p = p.parent) if (!p.visible) { vis = false; break; }
    if (!vis || !m || m.transparent || m.alphaTest > 0 || m.userData?.isFoliage) return;
    if (!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) return;
    if (/leaf|leaves|foliage|tree|ivy|grass|water|cloud/i.test((o.name || '') + ' ' + (m.name || '')) && !isTer) return;
    o.layers.enable(MAP_LAYER);
    tagged.push([o, isTer ? 1 : 0]);
  });
  const mat = new THREE.ShaderMaterial({ vertexShader: MAP_VERT, fragmentShader: MAP_FRAG, side: THREE.DoubleSide, uniforms: { uIsTer: { value: 0 } } });
  mat.userData.noPatch = true;
  const prevOBR = tagged.map(([o]) => o.onBeforeRender);
  tagged.forEach(([o, t], i) => {
    const prev = prevOBR[i];
    o.onBeforeRender = function (...args) { if (prev) prev.apply(this, args); if (args[4] === mat) { mat.uniforms.uIsTer.value = t; mat.uniformsNeedUpdate = true; } };
  });
  const W = Math.round((box[2] - box[0]) / texel), H = Math.round((box[3] - box[1]) / texel);
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const cam = new THREE.OrthographicCamera(box[0], box[2], -box[1], -box[3], 1, 2000);
  // 相机在 y = 1000 朝下、up = -z：屏幕 x = 世界 x，屏幕 y = -世界 z → 纹理 v 从 z1（底行）到 z0（顶行）
  cam.position.set(0, 1000, 0);
  cam.up.set(0, 0, -1);
  cam.lookAt(0, 0, 0);
  cam.layers.set(MAP_LAYER);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  const sm = renderer.shadowMap, prevAuto = sm.autoUpdate, prevNeeds = sm.needsUpdate;
  const prevOverride = scene.overrideMaterial, prevBg = scene.background, prevRT = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
  sm.autoUpdate = false; sm.needsUpdate = false;
  scene.overrideMaterial = mat; scene.background = null;
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear(true, true, false);
  renderer.render(scene, cam);
  renderer.setRenderTarget(prevRT);
  renderer.setClearColor(prevClear, prevAlpha);
  scene.overrideMaterial = prevOverride; scene.background = prevBg;
  sm.autoUpdate = prevAuto; sm.needsUpdate = prevNeeds;
  tagged.forEach(([o], i) => { o.layers.disable(MAP_LAYER); o.onBeforeRender = prevOBR[i]; });
  for (const o of forced) o.visible = false;
  mat.dispose();
  return { texture: rt.texture, rt, W, H, occluders: tagged.length };
}

// 草丛模板：一簇 6 片叶，每片 3 段（根、0.42、0.78 两侧各一点 + 叶尖），5 个三角形；
// position.x = 侧向 -1..1，position.y = 沿叶长 0..1；aBl = (簇内偏移 x, z（米，按簇半径缩放前）, 朝向偏移 rad, 高度系数)
const TUFT = [
  [0.0, 0.0, 0.0, 1.0], [0.55, 0.25, 1.9, 0.82], [-0.45, 0.4, 3.6, 0.9], [0.1, -0.6, 5.0, 0.7],
  [0.7, -0.35, 2.7, 0.62], [-0.65, -0.3, 4.3, 0.76],
];
function bladeTemplate() {
  const T = [0, 0.42, 0.78];
  const pos = [], bl = [], idx = [];
  for (const b of TUFT) {
    const v0 = pos.length / 3;
    for (const t of T) { pos.push(-1, t, 0, 1, t, 0); bl.push(...b, ...b); }
    pos.push(0, 1, 0); bl.push(...b);
    for (const k of [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 4, 5, 6]) idx.push(v0 + k);
  }
  return { pos: new Float32Array(pos), bl: new Float32Array(bl), idx, tris: idx.length / 3 };
}

const VHEAD = /* glsl */ `
${NOISE_GLSL}
attribute vec2 aIJ;
attribute vec4 aBl;
uniform sampler2D uLawnMap;
uniform vec4 uLawnBox;        // x0, z0, x1, z1
uniform sampler2D uTerMask;
uniform sampler2D uTerPath;
uniform vec4 uTerBox;
uniform vec4 uLawnGrid;       // 格距 m, N, 种子, 层密度（0..1）
uniform vec4 uLawnFade;       // 淡出起点、终点（三维距离 m），近端淡入起点、终点（0 = 不淡入）
uniform vec4 uLawnSize;       // 叶高 m, 叶宽 m, 最小像素宽（倍数）, 下沉 m
uniform float uLawnPix;       // 每米距离一个像素对应的弧度（2 tan(fov/2) / 画面高）
uniform float uFloraTime;
uniform float uFloraWind;
varying float vLawnT;
varying vec4 vLawnC;
`;

const VPRE = /* glsl */ `
{
  float cell = uLawnGrid.x, N = uLawnGrid.y;
  vec2 cid = floor(cameraPosition.xz / cell) - floor(N * 0.5) + aIJ;
  vec3 hh = cgHash33(vec3(cid, uLawnGrid.z));
  vec2 xz = (cid + hh.xy) * cell;
  vec2 muv = (xz - uLawnBox.xy) / (uLawnBox.zw - uLawnBox.xy);
  vec2 mv = vec2(muv.x, 1.0 - muv.y);
  vec4 gm = textureLod(uLawnMap, mv, 0.0);
  float y = gm.r;
  float d3 = length(vec3(xz.x, y, xz.y) - cameraPosition);
  float s = 1.0 - smoothstep(uLawnFade.x, uLawnFade.y, d3);
  if (uLawnFade.w > 0.0) s *= smoothstep(uLawnFade.z, uLawnFade.w, d3);
  // 廉价剔除：超出半径、在视锥外（留 15% 余量）的叶簇直接退化成一点，不再算遮罩与噪声
  vec4 clip = projectionMatrix * viewMatrix * vec4(xz.x, y + 0.12, xz.y, 1.0);
  float inView = step(0.0, clip.w) * step(abs(clip.x), clip.w * 1.15 + 0.35) * step(abs(clip.y), clip.w * 1.15 + 0.35);
  s *= inView * step(0.985, gm.g);
  vLawnT = 0.0; vLawnC = vec4(0.0);
  transformed = vec3(xz.x, y - 0.5, xz.y);
  objectNormal = vec3(0.0, 1.0, 0.0);
  if (s > 0.0) {
  // 在哪里长：顶面是地形、园内、不在水岸 / 土路 / 甬路 / 陡坡 / 裸土斑上
  float ok = step(0.985, gm.g) * step(0.0, muv.x) * step(muv.x, 1.0) * step(0.0, muv.y) * step(muv.y, 1.0);
  float dens = uLawnGrid.w;
  vec2 tuv = (xz - uTerBox.xy) / (uTerBox.zw - uTerBox.xy);
  vec4 tm = textureLod(uTerMask, tuv, 0.0);
  float sdf = tm.r * 64.0 - 16.0, trailD = tm.b * 8.0, pad = tm.a;
  dens *= smoothstep(0.6, 1.4, sdf) * smoothstep(0.38, 0.6, y);
  dens *= smoothstep(1.25, 2.1, trailD + 0.25 * (cgVnoise2(xz * 4.0) - 0.5));
  vec4 pm = textureLod(uTerPath, tuv, 0.0);
  float pe = pm.r * 6.0 - pm.g * 3.0;
  dens *= smoothstep(0.04, 0.3, pe);
  // 坡度：顶面图上 ±0.3 m 差分
  float e = 0.3 / (uLawnBox.z - uLawnBox.x);
  float ez = 0.3 / (uLawnBox.w - uLawnBox.y);
  vec2 gr = vec2(textureLod(uLawnMap, mv + vec2(e, 0.0), 0.0).r - textureLod(uLawnMap, mv - vec2(e, 0.0), 0.0).r,
                 textureLod(uLawnMap, mv - vec2(0.0, ez), 0.0).r - textureLod(uLawnMap, mv + vec2(0.0, ez), 0.0).r) / 0.6;
  float slope = length(gr);
  dens *= 1.0 - smoothstep(0.55, 0.85, slope);
  // 与地形着色器同一公式的裸土斑；林下土山稀；草簇（约 30 cm）成团：簇心密、簇间稀
  float bare = smoothstep(0.80, 0.90, cgVfbm2(xz * 0.035 + 3.1, 4) + 0.18 * (cgVfbm2(xz * 0.9, 3) - 0.5));
  dens *= 1.0 - 0.85 * bare;
  float hillFloor = smoothstep(2.5, 7.0, y) * (1.0 - smoothstep(40.0, 120.0, y));
  dens *= 1.0 - 0.55 * hillFloor;
  float tuftN = cgVnoise2(xz * 3.3 + 1.7);
  dens *= 0.7 + 0.5 * tuftN;
  ok *= step(hh.z, dens);
  s *= ok;
  // 叶形：高矮随草簇噪声与个体哈希；修剪草坪（台地）矮；宽度至少约 uLawnSize.z 个像素（远处加宽，不闪成亚像素）
  vec3 h2 = cgHash33(vec3(cid.yx, uLawnGrid.z + 7.0));
  float H = uLawnSize.x * (0.55 + 0.6 * h2.x) * (0.7 + 0.6 * tuftN) * mix(1.0, 0.55, smoothstep(0.3, 0.7, pad)) * (1.0 - 0.35 * hillFloor);
  float Wd = max(uLawnSize.y * (0.7 + 0.6 * h2.y), uLawnSize.z * d3 * uLawnPix);
  H *= s;
  float ang = h2.z * 6.2832 + aBl.z;
  H *= aBl.w;
  vec2 bo = mat2(cos(h2.z * 6.2832), sin(h2.z * 6.2832), -sin(h2.z * 6.2832), cos(h2.z * 6.2832)) * aBl.xy * uLawnGrid.x * 0.45 * step(0.001, s);
  xz += bo;
  vec3 side = vec3(cos(ang), 0.0, sin(ang));
  vec3 face = vec3(-side.z, 0.0, side.x);
  float t = position.y;
  // 弯：静态弯向 face（个体差异）+ 风（确定性时间），叶尖位移 ∝ t²
  float lean = (0.18 + 0.4 * hh.x) * H;
  float ph = dot(xz, vec2(0.37, 0.23));
  vec3 wdir = normalize(vec3(1.0, 0.0, 0.45));
  float gust = 0.5 + 0.5 * sin(uFloraTime * 0.6 + dot(xz, vec2(0.045, 0.02)));
  ph += aBl.z;
  float sway = uFloraWind * H * (0.10 + 0.12 * gust) * (sin(uFloraTime * 2.1 + ph * 3.0) + 0.45 * sin(uFloraTime * 4.7 + ph * 7.0) + 0.6 * gust);
  vec3 root = vec3(xz.x, y - uLawnSize.w, xz.y);
  vec3 p = root + side * (position.x * Wd * 0.5 * (1.0 - 0.8 * t)) + vec3(0.0, t * H, 0.0)
         + (face * lean + wdir * sway) * t * t;
  p.y -= 0.25 * t * t * (lean + abs(sway)) * step(0.001, H);   // 弯下去的叶尖略降，叶长大致守恒
  transformed = p;
  // 法线：叶面法线朝"天"偏 65%（草地整体受光像地面，避免一片片卡片的明暗跳变）
  vec3 nf = normalize(face + vec3(0.0, 0.35, 0.0));
  vec3 nn = normalize(mix(nf, vec3(-gr.x, 1.0, -gr.y), 0.65));
  objectNormal = nn;
  vNormal = normalize(normalMatrix * nn);
  vLawnT = t;
  vLawnC = vec4(cgVfbm2(xz * 0.015 + 2.0, 3), cgVfbm2(xz * 0.0065, 4), fract(h2.x + aBl.z * 0.37), hh.x);
  }
}
`;

const FHEAD = /* glsl */ `
varying float vLawnT;
varying vec4 vLawnC;
`;
// 颜色：与地形草地同一调色（lush / fresh / dry），叶根暗（草丛内部的自遮蔽）、叶尖亮，少数枯叶尖
const COLOR = /* glsl */ `
vec3 lush = vec3(0.046, 0.084, 0.026), fresh = vec3(0.066, 0.104, 0.030), dry = vec3(0.092, 0.094, 0.042);
vec3 g = mix(lush, fresh, 0.25 + 0.5 * smoothstep(0.3, 0.7, vLawnC.x));
g = mix(g, dry, smoothstep(0.45, 0.78, vLawnC.y) * 0.32);
g *= 0.8 + 0.4 * vLawnC.z;
g = mix(g, g * vec3(0.92, 1.0, 1.05), step(0.5, vLawnC.w) * 0.6);
float t = vLawnT;
g *= mix(0.55, 1.3, smoothstep(0.0, 0.85, t));
g = mix(g, vec3(0.13, 0.115, 0.05), smoothstep(0.78, 1.0, t) * step(0.86, vLawnC.z) * 0.7);
diffuseColor.rgb = g;
`;
// 双面：背面不翻转法线（叶面法线已偏向天空，正反两面都按"朝上"受光）
const NORMAL = /* glsl */ `if (!gl_FrontFacing) cgBump = 2.0 * cgN;`;
const AO = /* glsl */ `cgAO = mix(0.45, 1.0, smoothstep(0.0, 0.9, vLawnT));`;

/**
 * 建近景草叶层。engine.registry.terrain 必须已有（地形材质的掩膜 uniforms）。
 * @param {object} engine
 * @param {object} [o] { exclude: Object3D[]（不进顶面图的根：植被、水、云……）, test: bool }
 * @returns {{ group: THREE.Group, stats: object }}
 */
export function buildLawn(engine, o = {}) {
  const t0 = performance.now();
  const reg = engine.registry.terrain;
  const tu = reg?.material?.userData?.cgUniforms;
  if (!tu || !engine.renderer) return null;
  const G = Lay.GARDEN;
  const box = [G.center[0] - G.half[0] - 2, G.center[1] - G.half[1] - 2, G.center[0] + G.half[0] + 2, G.center[1] + G.half[1] + 2];
  const map = renderGroundMap(engine, box, 0.25, o.exclude || []);
  const tmpl = bladeTemplate();
  const q = engine.quality;
  const hiQ = (q.density ?? 1) >= 1;
  // 两层：细密层（< 12 m）与稀疏层（< 28 m），每个格一簇 6 片叶。high：细密 7.1 万簇，稀疏 9.7 万簇，至多约 5 M 三角形（被剔的退化成点）
  const layers = [
    { name: 'fine', cell: hiQ ? 0.09 : 0.11, R: 12.0, fade: [8.0, 12.0, 0, 0], size: [0.22, 0.010, 1.3, 0.03], dens: 1.0, seed: 11 },
    { name: 'coarse', cell: hiQ ? 0.18 : 0.21, R: 28.0, fade: [18.0, 28.0, 0, 0], size: [0.26, 0.015, 1.4, 0.04], dens: 1.0, seed: 23 },
  ];
  const group = new THREE.Group();
  group.name = 'flora-lawn';
  const pixU = { value: 0.001 };
  const stats = { map: `${map.W}x${map.H}`, occluders: map.occluders, blades: 0, tris: 0 };
  for (const L of layers) {
    const N = Math.ceil((2 * L.R) / L.cell);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(tmpl.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(tmpl.pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geo.setAttribute('aBl', new THREE.BufferAttribute(tmpl.bl, 4));
    geo.setIndex(tmpl.idx);
    const ij = new Float32Array(N * N * 2);
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k += 2) { ij[k] = i; ij[k + 1] = j; }
    geo.setAttribute('aIJ', new THREE.InstancedBufferAttribute(ij, 2));
    geo.instanceCount = N * N;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const mat = proceduralMaterial({
      name: 'flora-lawn-' + L.name,
      params: { color: 0xffffff, roughness: 0.78, metalness: 0, side: THREE.DoubleSide },
      uniforms: {
        uLawnMap: { value: map.texture },
        uLawnBox: { value: new THREE.Vector4(...box) },
        uTerMask: tu.uTerMask, uTerPath: tu.uTerPath, uTerBox: tu.uTerBox,
        uLawnGrid: { value: new THREE.Vector4(L.cell, N, L.seed, L.dens) },
        uLawnFade: { value: new THREE.Vector4(...L.fade) },
        uLawnSize: { value: new THREE.Vector4(...L.size) },
        uLawnPix: pixU,
        uFloraTime: FLORA_U.uFloraTime,
        uFloraWind: FLORA_U.uFloraWind,
      },
      vertexHead: VHEAD,
      vertexPre: VPRE,
      head: FHEAD,
      color: COLOR,
      normal: NORMAL,
      ao: AO,
    });
    mat.userData.isFoliage = true;      // 不进 flora/surface 顶面图
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'flora-lawn-grass-' + L.name;
    mesh.frustumCulled = false;
    mesh.castShadow = false; mesh.userData.castShadow = false;
    mesh.receiveShadow = true;
    mesh.userData.snowNoOcclude = true;  // 不进积雪顶面图
    mesh.userData.instCull = false;
    mesh.raycast = () => {};
    mesh.onBeforeRender = (r, s, cam) => {
      if (cam.isPerspectiveCamera) {
        const h = r.getRenderTarget()?.height || r.domElement.height || 1080;
        pixU.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / (h / (cam.zoom || 1));
      }
    };
    group.add(mesh);
    stats.blades += N * N;
    stats.tris += N * N * tmpl.tris;
  }
  // 雪景：草叶整层藏起（积雪盖住），其余方案显示；按镜头可逆
  engine.onShot((shot) => { group.visible = schemeOf(shot?.id) !== 'snow'; });
  stats.ms = Math.round(performance.now() - t0);
  return { group, stats, map };
}
