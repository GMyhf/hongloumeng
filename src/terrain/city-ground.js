// 园外地面着色（GLSL，注入 terrain/material.js 的园外一段）：京城胡同与院落、府邸砖墁院落与甬路、
// 园门前空场、夹道与宁荣街土路、会芳园草地与溪岸、城墙下的护城河、城外关厢。
// 归属：city（第 2 轮）。material.js 只在 HEAD 里插入 CITY_GROUND_GLSL，并在园外段调用
//   crop = cityGround(xz, dist, crop, col);
// 网格、城墙与 terrain/landmarks.js（city-plan.js）一致；府邸矩形来自 sites/mansions/plan.js。
// 颜色为线性反照率：青砖方砖 ≈ 0.15–0.17，夯土路 ≈ 0.15–0.18（ART_BIBLE 青砖 0.16）。
import * as CP from './city-plan.js';
import * as MP from '../sites/mansions/plan.js';

const f = (v) => Number(v).toFixed(2);
const v4 = (r) => `vec4(${f(r[0])}, ${f(r[1])}, ${f(r[2])}, ${f(r[3])})`;

// 府邸地块：pave / dirt / green 依次覆盖
function rectCode(kind, varName) {
  return MP.GROUND_RECTS.filter((r) => r[4] === kind)
    .map((r) => `  ${varName} = max(${varName}, 1.0 - smoothstep(-0.2 - pw, 0.2 + pw, cgRect(xz, ${v4(r)})));`).join('\n');
}
// 各院落中轴甬路（垂花门 → 正房月台）
function yardPaths() {
  const out = [];
  for (const Y of MP.YARDS) {
    const m = MP.yardLayout(Y)[0];
    const z0 = m.z + m.d / 2 - 0.4, z1 = Y.z + Y.d / 2 + (Y.gate === 'none' ? 0 : 1.5);
    const hw = Y.pave === 'full' ? 2.2 : 1.25;
    out.push([Y.x - hw, z0, Y.x + hw, z1]);
    // 正房前月台（砖面略浅）
    out.push([Y.x - m.w * 0.3, m.z + m.d / 2 - 0.6, Y.x + m.w * 0.3, m.z + m.d / 2 + 3.2]);
  }
  // 园门前空场：正门前的南北甬路由 gate 模块铺白石；这里补空场东西向一条
  out.push([MP.FORECOURT[0] + 1, 199.5, MP.FORECOURT[2] - 1, 201.5]);
  return out.map((r) => `  yong = max(yong, 1.0 - smoothstep(-0.1 - pw, 0.1 + pw, cgRect(xz, ${v4(r)})));`).join('\n');
}
// 会芳园溪池（到水边的距离）与园路
function segList(pts) {
  const s = [];
  for (let i = 0; i + 1 < pts.length; i++) s.push(`cgSeg(xz, vec2(${f(pts[i][0])}, ${f(pts[i][1])}), vec2(${f(pts[i + 1][0])}, ${f(pts[i + 1][1])}))`);
  return s;
}
function hfWaterCode() {
  const [cx, cz] = MP.HF_POND.center, [rx, rz] = MP.HF_POND.r;
  const st = segList(MP.HF_STREAM.pts).map((s) => `${s} - 2.6`);
  const ot = segList(MP.HF_OUT.pts).map((s) => `${s} - 3.0`);
  let code = `  float wd = (length((xz - vec2(${f(cx)}, ${f(cz)})) / vec2(${f(rx)}, ${f(rz)})) - 1.0) * ${f(Math.min(rx, rz))};\n`;
  for (const s of [...st, ...ot]) code += `  wd = min(wd, ${s});\n`;
  return code;
}
function hfPathCode() {
  let code = '  float pd = 1e5;\n';
  for (const p of MP.HF_PATHS) for (const s of segList(p)) code += `  pd = min(pd, ${s});\n`;
  return code;
}

const W = CP.WALL;
export const CITY_GROUND_GLSL = /* glsl */`
float cgRect(vec2 p, vec4 r){ vec2 c = 0.5 * (r.xy + r.zw), h = 0.5 * (r.zw - r.xy); vec2 q = abs(p - c) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float cgSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0); return length(pa - ba * h); }
// 方砖墁地（0.62 m 见方，对缝）：灰缝随像素足迹淡出成平均色；逐砖明暗、泛碱发白、缝里青苔
vec3 cgBricks(vec2 xz, float pw, float sz, float seed){
  vec2 q = xz / sz; vec2 id = floor(q); vec2 fq = fract(q);
  float h = cgHash12(id + seed);
  vec3 c = vec3(0.150, 0.153, 0.150) * (0.84 + 0.3 * h);
  c = mix(c, c * vec3(1.05, 1.03, 0.98), step(0.85, cgHash12(id * 1.7 + seed + 3.1)));
  vec2 e = min(fq, 1.0 - fq) * sz;
  float jf = 1.0 - smoothstep(0.02, 0.09, pw);
  float joint = (1.0 - smoothstep(0.004, 0.016 + pw * 0.6, min(e.x, e.y))) * jf;
  c = mix(c, vec3(0.085, 0.09, 0.08), joint * 0.85);
  c = mix(c, vec3(0.135, 0.138, 0.134), 1.0 - jf);  // 远处：砖与灰缝的平均
  return c;
}
// 夯土路：灰黄土、车辙、零星碎砖与积水暗斑
vec3 cgDust(vec2 xz, float pw){
  vec3 c = mix(vec3(0.155, 0.138, 0.106), vec3(0.125, 0.112, 0.09), cgVfbm2(xz * 0.07, 3));
  c *= 0.9 + 0.2 * cgVnoise2(xz * 0.9);
  c = mix(c, vec3(0.11, 0.1, 0.085), smoothstep(0.62, 0.8, cgVfbm2(xz * 0.21 + 4.0, 3)) * 0.5);
  return c;
}

vec3 cityGround(vec2 xz, float dist, vec3 crop, vec3 grass){
  float pw = max(length(dFdx(xz)), length(dFdy(xz)));
  // ---------------- 城墙、护城河、关厢（城外）
  float dW = cgRect(xz, vec4(${f(W.x0)}, ${f(W.z0)}, ${f(W.x1)}, ${f(W.z1)}));   // > 0 城外
  float inCity = 1.0 - smoothstep(-${f(W.base + 2)}, -${f(W.base)}, dW);
  // ---------------- 街坊（与 landmarks.js 同网格）
  vec2 bsz = vec2(${f(CP.BW)}, ${f(CP.BD)});
  vec2 bq = (xz - vec2(${f(CP.OX)}, ${f(CP.OZ)})) / bsz;
  vec2 bid = floor(bq);
  vec2 lp = (bq - bid) * bsz;
  // 坊四缘的半宽（与 city-plan.js halfX / halfZ 一致）：南北大街 8、南北小巷 2（随机）、否则 0.5；东西大街 7、胡同 3
  float mxW = mod(bid.x, 5.0) < 0.5 ? 8.0 : (cgHash12(bid * 0.7 + 3.3) < 0.28 ? 2.0 : 0.5);
  float mxE = mod(bid.x + 1.0, 5.0) < 0.5 ? 8.0 : (cgHash12((bid + vec2(1.0, 0.0)) * 0.7 + 3.3) < 0.28 ? 2.0 : 0.5);
  float mzN = mod(bid.y, 6.0) < 0.5 ? 7.0 : 3.0;
  float mzS = mod(bid.y + 1.0, 6.0) < 0.5 ? 7.0 : 3.0;
  float mx = mxW;
  float ld = min(min(lp.x - mxW, bsz.x - mxE - lp.x), min(lp.y - mzN, bsz.y - mzS - lp.y));
  float lane = 1.0 - smoothstep(-0.2 - pw, 0.3 + pw, ld);
  float hb = cgHash12(bid + 0.37);
  // 院子：砖墁或素土（逐院不同），屋檐下与墙根一圈暗（滴水、苔痕）
  float unitN = hb < 0.45 ? 3.0 : 2.0;
  float ux = floor((lp.x - mx) / max(1.0, (bsz.x - mxE - mx) / unitN));
  float hu = cgHash12(bid * 3.7 + ux + 1.3);
  vec3 yard = hu < 0.55 ? cgBricks(xz, pw, 0.62, hu * 40.0) : cgDust(xz, pw) * vec3(0.96, 0.97, 0.98);
  yard = mix(yard, yard * 0.78, smoothstep(0.55, 0.85, cgVfbm2(xz * 0.35 + hu * 9.0, 2)) * 0.4);
  // 空坊（landmarks 里约 1/10 的坊不盖房）：菜园、空场
  float emptyB = step(cgHash12(bid * 1.31 + 7.7), 0.1);
  vec3 garden = mix(vec3(0.05, 0.07, 0.03), vec3(0.09, 0.085, 0.06), smoothstep(0.35, 0.65, cgVfbm2(xz * 0.08 + 3.0, 3)));
  garden = mix(garden, garden * 0.75, step(0.5, fract(lp.x / 3.2)) * 0.35 * (1.0 - smoothstep(0.3, 1.0, pw)));   // 菜畦（远处不画）
  yard = mix(yard, garden, emptyB * 0.85);
  vec3 laneC = cgDust(xz, pw);
  // 胡同两边墙根的排水沟、阴影
  laneC = mix(laneC, laneC * 0.8, (1.0 - smoothstep(0.0, 1.2, abs(ld) )) * lane * 0.5);
  vec3 cityC = mix(yard, laneC, lane);
  // ---------------- 府邸（荣国府、宁国府、会芳园、夹道、宁荣街）
  float pave = 0.0, dirt = 0.0, green = 0.0, yong = 0.0, court = 0.0;
  if (xz.x > -340.0 && xz.x < 400.0 && xz.y > -230.0 && xz.y < 460.0) {
${rectCode('pave', 'pave')}
${rectCode('dirt', 'dirt')}
${rectCode('green', 'green')}
${rectCode('court', 'court')}
${yardPaths()}
    vec3 brick = cgBricks(xz, pw, 0.64, 11.0);
    // 院面：人走得多处（中轴、门前）磨亮，墙根与檐下发暗
    brick = mix(brick, brick * vec3(0.8, 0.84, 0.78), smoothstep(0.5, 0.8, cgVfbm2(xz * 0.3 + 2.0, 3)) * 0.35);
    // 大片的新旧深浅（逐院翻修过的砖面、积尘、雨后返潮），远看不是一整块平灰
    brick *= 0.84 + 0.26 * cgVfbm2(xz * 0.025 + 7.0, 3);
    brick = mix(brick, brick * vec3(0.78, 0.86, 0.74), smoothstep(0.62, 0.85, cgVfbm2(xz * 0.06 + 1.0, 3)) * 0.4);   // 苔痕
    cityC = mix(cityC, brick, pave);
    // 甬路：青白石条（长 1.2 m，比方砖浅）
    vec2 sq = xz / vec2(0.6, 1.2); vec2 sid = floor(sq); vec2 sf = min(fract(sq), 1.0 - fract(sq)) * vec2(0.6, 1.2);
    vec3 slab = vec3(0.21, 0.21, 0.2) * (0.85 + 0.25 * cgHash12(sid + 2.3));
    slab = mix(slab, vec3(0.1, 0.1, 0.095), (1.0 - smoothstep(0.004, 0.014 + pw * 0.5, min(sf.x, sf.y))) * (1.0 - smoothstep(0.02, 0.09, pw)) * 0.7);
    cityC = mix(cityC, slab, yong * max(pave, court));
    cityC = mix(cityC, cgDust(xz, pw), dirt);
    cityC = mix(cityC, mix(brick, slab, yong), court);
    // 会芳园：草地、园路、溪池岸（湿泥 + 岸石）
    if (green > 0.0) {
${hfWaterCode()}
${hfPathCode()}
      vec3 g = grass;
      float bank = 1.0 - smoothstep(0.0, 3.5 + 1.5 * cgVnoise2(xz * 0.2), wd);
      vec3 mud = mix(vec3(0.07, 0.062, 0.045), vec3(0.1, 0.09, 0.065), cgVfbm2(xz * 0.6, 2));
      vec3 sv = cgVoronoi2(xz * 0.8);
      float stone = (1.0 - smoothstep(0.25, 0.5, sv.x)) * step(0.55, sv.z) * (1.0 - smoothstep(1.0, 2.5, wd));
      g = mix(g, mud, bank * 0.75);
      g = mix(g, vec3(0.2, 0.19, 0.17) * (0.8 + 0.4 * sv.z), stone * 0.8);
      float path = 1.0 - smoothstep(0.7, 1.1 + pw, pd);
      g = mix(g, vec3(0.19, 0.155, 0.11) * (0.85 + 0.3 * cgVnoise2(xz * 1.3)), path * 0.85);
      cityC = mix(cityC, g, green);
    }
  }
  // ---------------- 城外：护城河、关厢（城门外的街市）、再往外是田野
  float moat = (1.0 - smoothstep(${f(CP.MOAT.gap + CP.MOAT.width)} - 1.0, ${f(CP.MOAT.gap + CP.MOAT.width)} + 1.0 + pw, dW)) * smoothstep(${f(CP.MOAT.gap)} - 1.0 - pw, ${f(CP.MOAT.gap)} + 1.0, dW);
  vec3 moatC = mix(vec3(0.03, 0.045, 0.045), vec3(0.06, 0.075, 0.08), cgVfbm2(xz * 0.02, 2));
  float bankM = (1.0 - smoothstep(${f(CP.MOAT.gap + CP.MOAT.width)}, ${f(CP.MOAT.gap + CP.MOAT.width + 10)}, dW)) * smoothstep(${f(CP.MOAT.gap - 10)}, ${f(CP.MOAT.gap)}, dW);
  float sub = (1.0 - smoothstep(60.0, 700.0 + 500.0 * cgVfbm2(xz * 0.003, 2), dW)) * smoothstep(0.42, 0.62, cgVfbm2(xz * 0.004 + 3.0, 3) + 0.3 * (1.0 - smoothstep(60.0, 500.0, dW)));
  // 关厢：城外的低矮房屋（画成屋顶纹理）
  vec2 uq = fract(vec2(lp.x / (bsz.x / unitN), lp.y / bsz.y));
  float roofBand = (step(0.06, uq.y) * step(uq.y, 0.3) + step(0.76, uq.y) * step(uq.y, 0.93)) * step(0.07, uq.x) * step(uq.x, 0.93);
  vec3 roofC = vec3(0.08, 0.082, 0.085) * (0.8 + 0.4 * cgHash12(bid * 3.1 + floor(uq * 3.0)));
  vec3 subC = mix(mix(yard, laneC, lane), roofC, roofBand * (1.0 - lane));
  vec3 outC = mix(crop, subC, sub * 0.85);
  outC = mix(outC, mix(crop, cgDust(xz, pw), 0.6), bankM * 0.6);
  outC = mix(outC, moatC, moat);
  return mix(outC, cityC, inCity);
}
`;
