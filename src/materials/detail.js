// 高频细节的公共 GLSL（第 5 轮 detail）：按屏幕导数做频率截断的噪声与带导数的值噪声。
// 用法：在材质 head 里拼上 DETAIL_GLSL（需要 NOISE_GLSL，proceduralMaterial 已自带）。
//   float fp = dtFoot(cgP);                 // 像素足迹（米/像素）：dFdx、dFdy 两个方向取大
//   float w  = dtBand(fp, 45.0);            // 频率 45 周/米的项在当前像素上的权重：波长 ≥ 约 4 像素为 1，≤ 约 2 像素为 0
//   vec3 nd = dtVnoiseD(p);                 // 值噪声 (v, dv/dx, dv/dy)，v ∈ [0,1]，导数解析求得，可直接做法线扰动
// 约定：每一个新加的高频项都写成"均值 + w × (项 − 均值)"，被截断时退回均值，远处颜色和明度不变、也不闪。
export const DETAIL_GLSL = /* glsl */ `
#ifndef DT_DETAIL_INCLUDED
#define DT_DETAIL_INCLUDED
float dtFoot(vec3 p){ return max(max(length(dFdx(p)), length(dFdy(p))), 1e-5); }
// freq：周/米；fp：米/像素。fp*freq = 每像素的周期数（0.25 → 4 像素一周期）
float dtBand(float fp, float freq){ return 1.0 - smoothstep(0.22, 0.5, fp * freq); }
vec3 dtVnoiseD(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = cgHash12(i), b = cgHash12(i + vec2(1.0, 0.0)), c = cgHash12(i + vec2(0.0, 1.0)), d = cgHash12(i + vec2(1.0, 1.0));
  float k1 = b - a, k2 = c - a, k4 = a - b - c + d;
  return vec3(a + k1 * u.x + k2 * u.y + k4 * u.x * u.y, du * (vec2(k1, k2) + k4 * u.yx));
}
#endif
`;
