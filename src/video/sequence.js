// 成片编排（第 3 轮 director 改为大观园）：
//   · 漫游段（tour）：src/video/route.js 的连续飞行路线——按第十七回"试才题对额"的游览顺序
//     正门 → 翠嶂 → 沁芳亭桥 → 潇湘馆 → 稻香村 → 蘅芜苑 → 省亲别墅 → 收于鸟瞰，全程白天方案（暮春上午），约 2 分钟。
//     段对象 { tour: true, dur, look, lookAerial }：look = 借用哪个镜头的观感（太阳、调色），lookAerial = 高空时渐变到的大气。
//   · 镜头段（shot，沿用圆明园的结构，当前未编入）：每段一个定稿镜头 + 缓慢运镜，段中点 (u = 0.5) 正好是定稿构图。
//     move 相对镜头机位，单位米 / 度（forward = 朝 target）：
//       dolly: + 前推   truck: + 右移   crane: + 上升   pan / tilt: 度（+ 右 / + 上）   zoom: fov 相对变化
//       orbit: 绕 target 的竖轴转角   focus: [from, to] 景深对焦拉动（镜头需带 dof.aperture）
// 段与段之间交叉溶解 XFADE 秒（tools/render-video.mjs 用 ffmpeg 合成）。
import { buildTour } from './route.js';

export const FPS = 30;
export const XFADE = 0.8;      // seconds of cross-dissolve between consecutive segments
export const SHUTTER = 0.5;    // 180° shutter: motion blur over half the frame interval

export const TOUR = buildTour();

// director r3：大观园漫游（单段）。镜头 7（省亲别墅）的观感：太阳 110° / 41°（同一个暮春上午），调色曲线斜率放宽；
// 升到 40 m 以上时大气渐变到镜头 11（全园鸟瞰）的平原霾，园外京城屋顶海退成灰蓝。
export const SEQUENCE = [
  { tour: true, name: '大观园试才题对额', dur: TOUR.duration, time: 0, look: 7, lookAerial: 11 },
];

export function totalDuration() {
  return SEQUENCE.reduce((s, g) => s + g.dur, 0) - XFADE * (SEQUENCE.length - 1);
}

const easeFns = {
  linear: (u) => u,
  inout: (u) => u * u * (3 - 2 * u),
  out: (u) => 1 - (1 - u) * (1 - u),
};

/** camera {pos, target, fov, dof?} for a segment at normalised time u ∈ [0,1] */
export function cameraAt(shot, seg, u) {
  const e = (easeFns[seg.ease] || easeFns.linear)(Math.min(1, Math.max(0, u))) - 0.5; // −0.5 … +0.5, 0 = reference framing
  const m = seg.move || {};
  const P = shot.pos.slice(), T = shot.target.slice();
  let fx = T[0] - P[0], fy = T[1] - P[1], fz = T[2] - P[2];
  const dist = Math.hypot(fx, fy, fz); fx /= dist; fy /= dist; fz /= dist;
  // right = forward × up(0,1,0) ; camera up = right × forward
  let rx = -fz, rz = fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy; // (r × f)
  const add = (v, k) => { P[0] += v[0] * k; P[1] += v[1] * k; P[2] += v[2] * k; T[0] += v[0] * k; T[1] += v[1] * k; T[2] += v[2] * k; };
  if (m.orbit) {
    const a = (m.orbit * e * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const dx = P[0] - T[0], dz = P[2] - T[2];
    P[0] = T[0] + dx * c - dz * s; P[2] = T[2] + dx * s + dz * c;
  }
  if (m.dolly) add([fx, fy, fz], m.dolly * e);
  if (m.truck) add([rx, 0, rz], m.truck * e);
  if (m.crane) add([0, 1, 0], m.crane * e);
  // pan / tilt: rotate the target around the camera position
  if (m.pan || m.tilt) {
    let dx = T[0] - P[0], dy = T[1] - P[1], dz = T[2] - P[2];
    const d = Math.hypot(dx, dy, dz);
    let yaw = Math.atan2(dx, -dz), pitch = Math.asin(dy / d);
    yaw += ((m.pan || 0) * e * Math.PI) / 180;
    pitch += ((m.tilt || 0) * e * Math.PI) / 180;
    T[0] = P[0] + Math.sin(yaw) * Math.cos(pitch) * d;
    T[1] = P[1] + Math.sin(pitch) * d;
    T[2] = P[2] - Math.cos(yaw) * Math.cos(pitch) * d;
  }
  void ux; void uy; void uz;
  const fov = (shot.fov ?? 40) * (1 + (m.zoom || 0) * e * 2);
  let dof = shot.dof ? { ...shot.dof } : null;
  if (dof && m.focus) dof.focus = m.focus[0] + (m.focus[1] - m.focus[0]) * (e + 0.5);
  return { pos: P, target: T, fov, dof };
}
