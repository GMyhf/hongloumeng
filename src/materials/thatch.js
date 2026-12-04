// 茅草屋面与黄泥墙（第 1 轮 hengwu 追加；稻香村"数楹茅屋"、"黄泥筑就矮墙，墙头皆用稻茎掩护"，芦雪庵"茅檐土壁"）。
// 归属：hengwu（追加文件，arch-cn 通过 kit.js 的材质键 'tile:thatch:*' / 'thatch' / 'mud' 引用）。
//
//   import { thatchMaterial, mudMaterial } from '../materials/thatch.js';
//   thatchMaterial()   // 茅草：沿坡向的草秆纹理 + 一层层铺草的搭接暗线 + 灰褐风化斑 + 檐口青苔
//   mudMaterial()      // 黄泥墙：夯土层理、掺草筋的浅色短纹、泥皮剥落与墙脚返潮
//
// 几何约定（与瓦面相同，见 glazed.js）：uv.x = 横向（瓦垄单位，约 0.25 m），uv.y = 沿坡向下的距离（米）；
// aux.w：0 屋面、2 脊（草脊/压脊）、4 檐口截面（草秆断头）。墙面无需 uv（世界空间坐标）。
// 反照率按 ART_BIBLE：茅草 (0.30, 0.25, 0.16)；黄泥墙 (0.38, 0.30, 0.19)。
import * as THREE from 'three';
import { proceduralMaterial, cached } from '../core/materials.js';
import { AUX_VERTEX_HEAD, AUX_VERTEX_PRE, NOISE_TEX_HEAD, noiseTexture } from './marble.js';

const VHEAD = AUX_VERTEX_HEAD + /* glsl */ `varying vec2 vCnUv;`;
const VPRE = AUX_VERTEX_PRE + /* glsl */ `vCnUv = uv;`;

// ------------------------------------------------------------------ 茅草
const T_HEAD = /* glsl */ `
${NOISE_TEX_HEAD}
varying vec4 vCgAux;
varying vec2 vCnUv;
uniform vec3 uThC;
float cnThH;
float cnThR;
`;
const T_COLOR = /* glsl */ `
  float part = vCgAux.w;
  vec3 p = cgP;
  vec4 lo = cgN4(p * 0.35), mi = cgN4(cgR1 * p * 1.7 + 2.0);
  vec3 c = uThC;
  // 草秆：横向高频、沿坡低频（拉长的纹理）；脊与檐口截面用世界坐标
  vec2 q = vCnUv * vec2(0.25, 1.0);
  if (part > 1.5) q = vec2(p.x + p.z, p.y * 0.4 + (p.x - p.z) * 0.1);
  float fib = cgN4(vec3(q.x * 38.0, q.y * 1.3, 0.5)).x * 0.6 + cgN4(vec3(q.x * 91.0, q.y * 2.9, 7.0)).y * 0.4;
  // 一层层铺草的搭接（每层约 0.32 m，下缘投影暗线），层线随横向轻微起伏
  float course = q.y / 0.32 + 0.6 * cgN4(vec3(q.x * 1.3, 3.0, 1.0)).z + 0.25 * cgN4(vec3(q.x * 7.0, 5.0, 2.0)).w;
  float fc = fract(course);
  float lap = smoothstep(0.82, 1.0, fc);
  cnThH = fib * 0.6 - lap * 0.9;
  if (part > 3.5) {
    // 檐口截面：草秆断头（点状暗孔）
    float holes = cgN4(vec3(p.x * 60.0 + p.z * 60.0, p.y * 60.0, 3.0)).x;
    cnThH = holes;
    c *= 0.62 + 0.5 * holes;
    lap = 0.0;
  }
  c *= 0.62 + 0.55 * fib;
  c *= 1.0 - 0.42 * lap;
  // 风化：灰褐旧草与较新的黄草成片相间；雨水冲刷的竖向条纹
  float aged = smoothstep(0.25, 0.7, lo.x);
  c = mix(c, vec3(0.15, 0.135, 0.115), 0.25 + aged * 0.5);
  c = mix(c, c * vec3(1.12, 1.05, 0.85), smoothstep(0.6, 0.85, mi.y) * 0.5);
  float streak = cgN4(vec3(q.x * 4.0, q.y * 0.3, 9.0)).y;
  c *= 0.9 + 0.16 * streak;
  // 青苔：靠檐口、朝北（背阴）
  float eave = part < 0.5 ? 1.0 - smoothstep(0.2, 1.6, q.y) : 0.0;
  float moss = smoothstep(0.55, 0.85, mi.z) * (0.3 + 0.7 * clamp(-cgN.z, 0.0, 1.0)) * 0.6 + eave * smoothstep(0.6, 0.9, lo.w) * 0.25;
  c = mix(c, vec3(0.06, 0.08, 0.03), clamp(moss, 0.0, 0.6));
  c = mix(c, vec3(0.03), clamp(vCgAux.x, 0.0, 1.0) * 0.5);
  diffuseColor.rgb *= c;
  cnThR = 0.92;
`;
const T_NORMAL = /* glsl */ `
  {
    float dist = length(cameraPosition - cgP);
    float k = (1.0 - smoothstep(12.0, 90.0, dist));
    vec3 dx = dFdx(cgP), dy = dFdy(cgP);
    float hx = dFdx(cnThH), hy = dFdy(cnThH);
    vec3 r1 = cross(dy, cgN), r2 = cross(cgN, dx);
    float det = dot(dx, r1);
    vec3 grad = (hx * r1 + hy * r2) / (abs(det) > 1e-12 ? det : 1e-12);
    vec3 n = -grad * 0.012 * k;
    vec4 mi = cgN4(cgP * 13.0);
    n += (mi.xyz - 0.5) * 0.22;
    cgBump = clamp(n - cgN * dot(n, cgN), -0.7, 0.7);
  }
`;
const T_AO = /* glsl */ `cgAO = (1.0 - 0.5 * clamp(vCgAux.x, 0.0, 1.0)) * (0.8 + 0.2 * clamp(cnThH + 0.5, 0.0, 1.0));`;

export function thatchMaterial(o = {}) {
  return cached(`thatch:${o.tint ?? ''}`, () => {
    const tint = new THREE.Color(o.tint ?? 0xffffff);
    return proceduralMaterial({
      name: 'thatch',
      params: { color: 0xffffff, roughness: 0.92, metalness: 0 },
      uniforms: {
        uThC: { value: new THREE.Vector3(0.30 * tint.r, 0.25 * tint.g, 0.16 * tint.b) },
        uNoise3D: { value: noiseTexture() },
      },
      vertexHead: VHEAD, vertexPre: VPRE,
      head: T_HEAD, color: T_COLOR, roughness: `roughnessFactor = cnThR;`, normal: T_NORMAL, ao: T_AO,
    });
  });
}

// ------------------------------------------------------------------ 黄泥墙
const M_HEAD = /* glsl */ `
${NOISE_TEX_HEAD}
varying vec4 vCgAux;
uniform vec3 uMudC;
float cnMH;
`;
const M_COLOR = /* glsl */ `
  vec3 N = cgN;
  bool horiz = abs(N.y) > 0.7;
  vec2 q;
  if (horiz) q = cgP.xz;
  else { vec2 t = normalize(vec2(-N.z, N.x) + 1e-5); q = vec2(dot(cgP.xz, t), cgP.y); }
  vec3 p = cgP;
  vec4 lo = cgN4(p * 0.4), mi = cgN4(cgR1 * p * 2.3 + 1.0), hi = cgN4(cgR2 * p * 11.0);
  // r5 detail：像素足迹；草筋、细裂纹、高频斑按它截断 / 抗锯齿（原来固定宽度，远处闪）
  float fpM = max(max(length(dFdx(cgP)), length(dFdy(cgP))), 1e-5);
  hi = mix(vec4(0.5), hi, 1.0 - smoothstep(0.22, 0.5, fpM * 11.0));
  vec3 c = uMudC;
  c *= 1.0 + 0.14 * (1.0 - smoothstep(0.22, 0.5, fpM * 60.0)) * (cgN4(cgR1 * p * 60.0 + 4.0).w - 0.5);   // 泥面砂粒
  c *= 0.84 + 0.26 * lo.x + 0.1 * hi.x;
  // 夯土层理：每层约 0.14 m（版筑），层缝略暗、层面微凸
  float lay = q.y / 0.14 + 0.35 * cgN4(vec3(q.x * 0.7, 0.0, 5.0)).x;
  float fl = fract(lay);
  float seam = horiz ? 0.0 : smoothstep(0.86, 1.0, fl) + smoothstep(0.06, 0.0, fl) * 0.5;
  c *= 1.0 - 0.18 * seam;
  // 草筋：浅色短纹（随机方向的细长斑）
  vec2 sq = q * vec2(26.0, 9.0);
  float straw = smoothstep(0.78, 0.92, cgN4(vec3(sq, 2.0)).y) * smoothstep(0.4, 0.7, hi.z) * (1.0 - smoothstep(0.22, 0.5, fpM * 26.0));
  c = mix(c, vec3(0.50, 0.42, 0.26), straw * 0.55);
  // 泥皮剥落：成片稍深稍红的底层
  float peel = smoothstep(0.62, 0.7, mi.x);
  c = mix(c, c * vec3(0.82, 0.74, 0.66), peel * 0.7);
  // 细裂纹
  vec3 vr = cgVoronoi2(q * 3.5);
  float cw = 0.035 + fpM * 3.5;
  float crack = (1.0 - smoothstep(0.0, cw, vr.y - vr.x)) * smoothstep(0.5, 0.8, lo.z) * (0.035 / cw);
  c *= 1.0 - 0.35 * crack;
  // 雨渍（自墙顶下流）与墙脚返潮、泥溅
  if (!horiz) {
    float drip = cgN4(vec3(q.x * 2.5, q.y * 0.22, 7.0)).x;
    c = mix(c, c * vec3(0.78, 0.76, 0.74), smoothstep(0.55, 0.9, drip) * 0.45);
    float base = 1.0 - smoothstep(0.0, 0.5 + 0.35 * lo.y, cgO.y - vCgAux.z);
    c = mix(c, vec3(0.17, 0.14, 0.10), base * 0.45);
    c = mix(c, vec3(0.06, 0.08, 0.035), base * smoothstep(0.6, 0.85, lo.w) * 0.35);
  }
  cnMH = seam * -0.6 + peel * -0.4 - crack + hi.x * 0.4;
  c = mix(c, vec3(0.03), clamp(vCgAux.x, 0.0, 1.0) * 0.5);
  diffuseColor.rgb *= c;
`;
const M_NORMAL = /* glsl */ `
  {
    float dist = length(cameraPosition - cgP);
    float k = (1.0 - smoothstep(10.0, 70.0, dist));
    vec3 dx = dFdx(cgP), dy = dFdy(cgP);
    float hx = dFdx(cnMH), hy = dFdy(cnMH);
    vec3 r1 = cross(dy, cgN), r2 = cross(cgN, dx);
    float det = dot(dx, r1);
    vec3 grad = (hx * r1 + hy * r2) / (abs(det) > 1e-12 ? det : 1e-12);
    vec3 n = -grad * 0.006 * k;
    vec4 mi = cgN4(cgP * 7.0);
    n += (mi.xyz - 0.5) * 0.16 * (1.0 - smoothstep(0.22, 0.5, max(length(dx), length(dy)) * 7.0));   // r5 detail：按足迹截断
    cgBump = clamp(n - cgN * dot(n, cgN), -0.6, 0.6);
  }
`;

export function mudMaterial(o = {}) {
  return cached(`mud:${o.tint ?? ''}`, () => {
    const tint = new THREE.Color(o.tint ?? 0xffffff);
    const m = proceduralMaterial({
      name: 'mud-wall',
      params: { color: 0xffffff, roughness: 0.95, metalness: 0 },
      uniforms: {
        uMudC: { value: new THREE.Vector3(0.38 * tint.r, 0.30 * tint.g, 0.19 * tint.b) },
        uNoise3D: { value: noiseTexture() },
      },
      vertexHead: VHEAD, vertexPre: VPRE,
      head: M_HEAD, color: M_COLOR, normal: M_NORMAL,
      ao: `cgAO = 1.0 - 0.5 * clamp(vCgAux.x, 0.0, 1.0);`,
    });
    // aux.z = 地面高度（墙脚返潮用），合并几何时平移量加到 aux.z（同 brick.js）
    m.userData.auxZGround = true;
    return m;
  });
}
