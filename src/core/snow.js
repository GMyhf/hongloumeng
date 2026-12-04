// 雪景积雪层（第 3 轮 snow）：给所有受光材质注入"积雪"——按世界法线朝上程度、噪声、顶面遮挡把反照率混向雪色。
//
// 原著依据：
//   第四十九回"琉璃世界白雪红梅"：宝玉"一夜大雪……出了院门，四顾一望，并无二色，远远的是青松翠竹，自己却如装在
//     玻璃盒内一般。于是走至山坡之下，顺着山脚刚转过去，已闻得一股寒香拂鼻。回头一看，恰是妙玉门前栊翠庵中有
//     十数株红梅如胭脂一般，映着雪色，分外显得精神"；"那雪下得正紧"，"四面粉妆银砌"。
//   第五十回"芦雪广争联即景诗"：芦雪广"盖在傍山临水河滩之上"，"一夜北风紧"，众人联句"匝地惜琼瑶"
//     "苇蓑犹泊钓"；贾母"围了大斗篷……坐着竹轿"看"山坡上""宝琴披着凫靥裘站在山坡上遥等，身后一个丫鬟
//     抱着一瓶红梅"。——青松翠竹压雪（常绿树冠上积雪团），屋面、地面、山石顶面一片白，红梅是唯一的饱和色。
//
// 做法（全部在着色器里，不加 draw call）：
//   * engine.patchMaterial 给每个受光材质（MeshStandard/Physical/Lambert/Phong，带 USE_FOG 的世界坐标 vAtmoWorldPos）
//     在 `#include <lights_*_fragment>` 之前注入 SNOW_GLSL：uSnow = 0 时整段被 uniform 分支跳过，白天镜头像素级一致。
//   * 覆盖率 = smoothstep(朝上程度 + 噪声) × 顶面暴露度 × 材质系数 × uSnow。
//     朝上程度用扰动后的法线（筒瓦垄的侧面、叶片背面不积雪 → 屋面一垄一垄的白；"垄间先积雪"）。
//   * 顶面暴露度：雪景镜头时用正交相机从上往下渲染一张"顶面高度图"（tSnowTop，R = 世界 Y）；片元低于该处顶面
//     超过 0.35–1.0 m 就算被遮挡（屋檐下的台明、廊下、树冠下的地面、叠石洞里），5 个采样点软化檐口滴水线。
//     矮的实例（草、花、小道具，实例高度 < 0.8 m）不参与遮挡，免得草叶把地面的雪"遮掉"。
//   * 材质系数（按材质名分类，或 mat.userData.snow = [amount, slopeBias, bury] 显式指定）：
//       松柏竹（foliage-bai/pine/baipi/bamboo）压雪团；落叶树冠少量；红梅更少（保留胭脂色）；
//       地被草叶（flora-herb/moss）"埋"在雪里（与法线无关的覆盖）。
//   * 雪面：反照率约 0.8 略偏蓝（SNOW.uSnowColor），粗糙度 0.78，金属度 0，自发光与叶片透光按覆盖率压掉，
//     法线往上抹平一半（积雪把瓦垄、石缝填平）。远处噪声淡出，避免远景屋顶海闪烁。
//
// 接口：
//   SNOW                    共享 uniform（uSnow、tSnowTop、uSnowBox、uSnowColor、uSnowParams）
//   snowPatch(shader, mat)  engine.patchMaterial 在 onBeforeCompile 里调用（追加式注入）
//   snowCacheKey()          程序缓存键后缀（雪景变体 '|snow3'，否则 ''）；setSnowVariant(on) 切换变体
//   installSnow(engine)     注册 onShot：schemeOf(id) === 'snow' → uSnow = 1 并重画顶面高度图；否则 uSnow = 0（可逆）
//   renderSnowTop(engine)   手动重画顶面高度图
// URL 参数：snowPatch=0 不注入（A/B 验证白天像素一致）；snowAmt=<0..1> 雪量；snowShots=1,7 把这些镜头也当雪景
//（仅开发试验：只切积雪层，不换光照，配合 lookcopyN=12 可整套套用）；snowDbg=1 显示覆盖率、=2 显示暴露度。
import * as THREE from 'three';

const TOP_LAYER = 28;
const DUMMY_TOP = (() => {
  const t = new THREE.DataTexture(new Float32Array([0, 0, 0, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
})();

export const SNOW = {
  uSnow: { value: 0 },                                    // 0 = 关（白天、月夜），1 = 满雪
  tSnowTop: { value: DUMMY_TOP },                         // 顶面高度图（R = 世界 Y）
  uSnowBox: { value: new THREE.Vector4(0, 0, 1, 0) },     // 中心 x, z, 1/边长, 有效（>0.5）
  uSnowTexel: { value: 1 / 1024 },                        // 高度图一个纹素（uv）
  uSnowColor: { value: new THREE.Vector4(0.78, 0.8, 0.845, 0.78) }, // 线性反照率（略偏蓝）、粗糙度
  // x 覆盖阈值下沿、y 上沿（世界法线 y），z 噪声幅度，w 调试（1 覆盖率 / 2 暴露度）
  uSnowParams: { value: new THREE.Vector4(0.4, 0.68, 0.32, 0) },
};

// 着色器变体按方案切换：雪景镜头时受光材质换用带积雪层的程序（缓存键后缀 |snow3），其他镜头用原程序——
// 白天与月夜镜头的着色器与不注入时逐字相同（像素级一致、零开销）。切换时把编译过的受光材质标脏，
// three 按缓存键在各材质已编译的程序间切换，来回切换不重复编译。
const STATE = { on: false };
const _compiled = new Set();
/** 程序缓存键后缀（engine.patchMaterial 的 customProgramCacheKey 调用） */
export const snowCacheKey = () => (STATE.on ? '|snow3' : '');
/** 打开 / 关闭积雪着色器变体（只在状态改变时标脏材质） */
export function setSnowVariant(on) {
  on = !!on;
  if (STATE.on === on) return;
  STATE.on = on;
  for (const m of _compiled) m.needsUpdate = true;
}

/** 按材质名给积雪系数 [amount, slopeBias（负 = 斜面也积雪）, bury（与法线无关的覆盖）] */
export function snowParamsOf(mat) {
  const u = mat.userData?.snow;
  if (Array.isArray(u)) return u;
  const n = mat.name || '';
  if (/^tile-/.test(n)) return [1.0, -0.12, 0.0];                               // 瓦面：筒瓦垄侧也挂雪，只留垄脊一线
  if (/^foliage-(bai|pine|baipi|bamboo)/.test(n)) return [1.0, -0.12, 0.08]; // 松柏竹：树冠上压雪团
  if (/^foliage-plum/.test(n)) return [0.3, 0.12, 0];                         // 红梅：只在枝顶落一点，保留胭脂色
  if (/^foliage-/.test(n)) return [0.45, 0.05, 0.0];                            // 落叶树冠：少量
  if (/^flora-(herb|moss)|grass/.test(n)) return [0.95, 0.0, 0.85];            // 地被草叶埋在雪里
  if (/^flora-vine|^leaf-/.test(n)) return [0.65, 0.0, 0.0];
  return [1, 0, 0];
}

const SNOW_PARS = /* glsl */ `
#ifdef USE_FOG
uniform float uSnow;
uniform sampler2D tSnowTop;
uniform vec4 uSnowBox;
uniform float uSnowTexel;
uniform vec4 uSnowColor;
uniform vec4 uSnowParams;
uniform vec3 uSnowMat;
float snHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float snNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(snHash(i), snHash(i + vec2(1.0, 0.0)), u.x), mix(snHash(i + vec2(0.0, 1.0)), snHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// 一个纹素：G = 1 表示有顶面，R = 顶面世界 Y，B = 1 表示顶面是树冠（透雪：遮挡只到一半、更软），B = 2 是水面
float snOpen(vec2 uv, float y) {
  vec4 t = texture2D(tSnowTop, uv);
  if (t.g < 0.5) return 1.0;
  float d = t.r - y;
  if (t.b > 1.5) return d > -0.03 ? 0.0 : 1.0;   // 顶面是水：水面以下（池底、溪床、没入水中的石脚）无雪
  return t.b > 0.5 ? 1.0 - 0.6 * smoothstep(0.5, 2.5, d) : 1.0 - smoothstep(0.3, 0.9, d);
}
// 双线性插值的暴露度（高度图是最近邻浮点纹理，先比较再插值，边缘不起方块）
float snOpenBi(vec2 uv, float y) {
  vec2 st = uv / uSnowTexel - 0.5;
  vec2 i0 = floor(st), f = st - i0;
  vec2 b = (i0 + 0.5) * uSnowTexel;
  float a00 = snOpen(b, y), a10 = snOpen(b + vec2(uSnowTexel, 0.0), y);
  float a01 = snOpen(b + vec2(0.0, uSnowTexel), y), a11 = snOpen(b + vec2(uSnowTexel), y);
  return mix(mix(a00, a10, f.x), mix(a01, a11, f.x), f.y);
}
// 顶面暴露度：1 = 头顶是天，0 = 被屋檐 / 廊顶遮住；树冠下约 0.4
float snExposure(vec3 p, float jit) {
  if (uSnowBox.w < 0.5) return 1.0;
  vec2 uv = vec2((p.x - uSnowBox.x) * uSnowBox.z + 0.5, 0.5 - (p.z - uSnowBox.y) * uSnowBox.z);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
  float r = uSnowTexel * (0.9 + 0.8 * jit);
  float e = 2.0 * snOpenBi(uv, p.y) + snOpenBi(uv + vec2(r, r), p.y) + snOpenBi(uv - vec2(r, r), p.y)
          + snOpenBi(uv + vec2(r, -r), p.y) + snOpenBi(uv + vec2(-r, r), p.y);
  return e / 6.0;
}
#endif
`;

// 注入在 lights_*_fragment 之前：diffuseColor / roughnessFactor / normal 都已就绪，光照还没算
const snowBody = (extra) => /* glsl */ `
#ifdef USE_FOG
float snCov = 0.0;
if (uSnow > 0.0) {
  vec3 snP = vAtmoWorldPos;
  vec3 snN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  float snD = length(cameraPosition - snP);
  float snFar = 1.0 - smoothstep(60.0, 400.0, snD);           // 远处噪声淡出（屋顶海不闪）
  float snNz = snNoise(snP.xz * 0.7) * 0.6 + snNoise(snP.xz * 3.1 + 7.0) * 0.4;
  float snUp = snN.y - uSnowMat.y + (snNz - 0.5) * uSnowParams.z * snFar;
  float snLo = uSnowParams.x, snHi = uSnowParams.y;
  float snSlope = smoothstep(snLo, snHi, snUp);
  snSlope = max(snSlope, uSnowMat.z * smoothstep(-0.6, 0.2, snN.y + (snNz - 0.5) * 0.4));
  float snExp = snExposure(snP, snNz);
  snCov = clamp(snSlope * snExp * uSnowMat.x * uSnow, 0.0, 1.0);
  if (uSnowParams.w > 0.5) {
    diffuseColor.rgb = uSnowParams.w > 1.5 ? vec3(snExp) : vec3(snCov, snSlope * 0.6, 0.0);
  } else {
    vec3 snCol = uSnowColor.rgb * (0.95 + 0.08 * mix(0.5, snNz, snFar));
    diffuseColor.rgb = mix(diffuseColor.rgb, snCol, snCov);
    totalEmissiveRadiance *= 1.0 - snCov;
    #ifdef STANDARD
      roughnessFactor = mix(roughnessFactor, uSnowColor.a, snCov);
      metalnessFactor = mix(metalnessFactor, 0.0, snCov);
    #endif
    normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, snCov * 0.5));
    ${extra}
  }
}
#endif
`;

const LIGHT_CHUNKS = ['#include <lights_physical_fragment>', '#include <lights_lambert_fragment>', '#include <lights_phong_fragment>'];

/** engine.patchMaterial 在 onBeforeCompile 末尾调用（只对受光材质） */
export function snowPatch(shader, mat) {
  _compiled.add(mat);
  if (!STATE.on || mat.userData.isWater || /^water/i.test(mat.name || '')) return;   // 水面归 night（雪景水色、薄冰 uIce）
  let fs = shader.fragmentShader;
  const chunk = LIGHT_CHUNKS.find((c) => fs.includes(c));
  if (!chunk || fs.includes('uSnowMat')) return;
  const extra = fs.includes('cgLeafTrans') ? 'cgLeafTrans *= 1.0 - snCov;' : '';
  fs = fs.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${SNOW_PARS}`);
  fs = fs.replace(chunk, `${snowBody(extra)}\n${chunk}`);
  // 程序化材质的缝隙 AO（瓦垄沟、叶团内部）在积雪处放松：雪把沟填平，阴天里 AO 会把屋面雪压成灰色
  fs = fs.replace('reflectedLight.indirectDiffuse *= cgAO;', '\n#ifdef USE_FOG\ncgAO = mix(cgAO, 1.0, snCov * 0.85);\n#endif\nreflectedLight.indirectDiffuse *= cgAO;');
  shader.fragmentShader = fs;
  for (const k in SNOW) shader.uniforms[k] = SNOW[k];
  if (!mat.userData.__snowU) mat.userData.__snowU = { value: new THREE.Vector3(...snowParamsOf(mat)) };
  shader.uniforms.uSnowMat = mat.userData.__snowU;
}

// ------------------------------------------------------------------ 顶面高度图
const TOP_VERT = /* glsl */ `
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
const TOP_FRAG = /* glsl */ `
varying float vY;
uniform float uPorous;
void main() { gl_FragColor = vec4(vY, 1.0, uPorous, 1.0); }`;

const _v = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
/** 实例 / 网格在世界里的大致高度（m）：几何包围盒高 × 前几个实例的最大 y 缩放 × 世界缩放 */
function approxHeight(o) {
  const g = o.geometry;
  if (!g) return 0;
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox;
  if (!bb || !isFinite(bb.max.y)) return 0;
  o.matrixWorld.decompose(_v, _q, _s);
  let k = Math.abs(_s.y);
  if (o.isInstancedMesh && o.count > 0) {
    let mx = 0;
    const n = Math.min(o.count, 24);
    for (let i = 0; i < n; i++) {
      o.getMatrixAt(Math.floor((i * o.count) / n), _m);
      _m.decompose(_v, _q, _s);
      mx = Math.max(mx, Math.abs(_s.y));
    }
    k *= mx;
  }
  return (bb.max.y - bb.min.y) * k;
}

let _rt = null, _mat = null;
/**
 * 正交相机俯视全园，把最高受光表面的世界 Y 写进 tSnowTop。opts：{ size（m）, res, cx, cz }
 * 只画受光、不透明、可见的网格（天空、水面、noPatch 网格、矮实例都不画）。
 */
export function renderSnowTop(engine, opts = {}) {
  const { renderer, scene } = engine;
  const size = opts.size ?? 720, cx = opts.cx ?? 0, cz = opts.cz ?? 0;
  const res = opts.res ?? (engine.quality?.name === 'preview' ? 2048 : 3072);
  const t0 = performance.now();
  const tagged = [];
  scene.traverseVisible((o) => {
    if (!(o.isMesh || o.isInstancedMesh || o.isBatchedMesh) || o.userData.noPatch || o.userData.snowNoOcclude) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.userData?.noPatch) return;
    // 水面也画进去（B = 2）：水下的池底、溪床不积雪
    const water = m.userData?.isWater || o.userData.isWater || /^water/i.test(m.name || '');
    if (!water && (m.transparent || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial))) return;
    if ((o.isInstancedMesh || o.isBatchedMesh) && approxHeight(o) < 0.8) return;
    if (/^flora-(herb|moss)/.test(m.name || '')) return;
    o.layers.enable(TOP_LAYER);
    tagged.push(o);
  });
  if (!_mat) _mat = new THREE.ShaderMaterial({ vertexShader: TOP_VERT, fragmentShader: TOP_FRAG, side: THREE.DoubleSide, uniforms: { uPorous: { value: 0 } } });
  // 树冠（叶片、花草）标记为"透雪"：每个网格绘制前按材质名设置 uPorous
  const prevOBR = tagged.map((o) => o.onBeforeRender);
  tagged.forEach((o, i) => {
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const porous = (m.userData?.isWater || o.userData.isWater || /^water/i.test(m.name || '')) ? 2 : /^(foliage-|leaf-|flora-)/.test(m.name || '') ? 1 : 0;
    const prev = prevOBR[i];
    o.onBeforeRender = function (...args) {
      if (prev) prev.apply(this, args);
      if (args[4] === _mat) { _mat.uniforms.uPorous.value = porous; _mat.uniformsNeedUpdate = true; }
    };
  });
  _mat.userData.noPatch = true;
  if (!_rt || _rt.width !== res) {
    _rt?.dispose();
    _rt = new THREE.WebGLRenderTarget(res, res, { type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: true,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  }
  const half = size / 2;
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 1, 1200);
  cam.position.set(cx, 600, cz);
  cam.up.set(0, 0, -1);
  cam.lookAt(cx, 0, cz);
  cam.layers.set(TOP_LAYER);
  cam.updateMatrixWorld(true);
  const sm = renderer.shadowMap, prevAuto = sm.autoUpdate, prevNeeds = sm.needsUpdate;
  const prevOverride = scene.overrideMaterial, prevBg = scene.background, prevRT = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
  sm.autoUpdate = false; sm.needsUpdate = false;
  scene.overrideMaterial = _mat; scene.background = null;
  renderer.setRenderTarget(_rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear(true, true, false);
  renderer.render(scene, cam);
  renderer.setRenderTarget(prevRT);
  renderer.setClearColor(prevClear, prevAlpha);
  scene.overrideMaterial = prevOverride; scene.background = prevBg;
  sm.autoUpdate = prevAuto; sm.needsUpdate = prevNeeds;
  tagged.forEach((o, i) => { o.layers.disable(TOP_LAYER); o.onBeforeRender = prevOBR[i]; });
  SNOW.tSnowTop.value = _rt.texture;
  SNOW.uSnowBox.value.set(cx, cz, 1 / size, 1);
  SNOW.uSnowTexel.value = 1 / res;
  const ms = Math.round(performance.now() - t0);
  console.log(`[snow] top map ${res}² over ${size} m: ${tagged.length} occluders, ${ms} ms`);
}

/** 注册按镜头切换：schemeOf(id) === 'snow' → 积雪层打开（并重画顶面图）；否则关闭。可逆、确定性。 */
export function installSnow(engine, schemeOf) {
  const P = engine.params;
  const amt = Number(P?.get?.('snowAmt') ?? 1);
  const extra = String(P?.get?.('snowShots') || '').split(',').filter(Boolean).map(Number);
  SNOW.uSnowParams.value.w = Number(P?.get?.('snowDbg') || 0);
  engine.onShot((shot) => {
    const on = schemeOf(shot.id) === 'snow' || extra.includes(Number(shot.id));
    if (on) {
      renderSnowTop(engine);
      SNOW.uSnow.value = amt;
    } else {
      SNOW.uSnow.value = 0;
    }
    setSnowVariant(on);
  });
}
