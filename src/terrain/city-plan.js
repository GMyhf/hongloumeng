// 京城远景的平面（纯数据，无 three.js）：街坊网格、内城城墙与城门、钟鼓楼。
// 归属：city（第 2 轮）。terrain/landmarks.js（几何）与 terrain/city-ground.js（地面着色）共用，保证屋顶、胡同、城墙对齐。
//
// 依据：大观园"在京城"（第二回冷子兴"都中"；第三回黛玉"自上了岸……便知是到了京都"），书中未写方位与城门。
// 这里只取清代北京内城的格局作远景：棋盘式胡同（东西向为主），四合院灰瓦硬山、卷棚；城墙高约 11–12 m、
// 外有护城河，城门上起重檐歇山城楼；钟楼、鼓楼一对高出屋面。位置是构图上的安排（园北约 1.3 km 处），不对应真实地理。
import * as L from '../world/layout.js';
import { SHOTS } from '../world/shots.js';

const G = L.GARDEN;
// 街坊网格：东西 70 m × 南北 48 m 一坊，原点与园墙西南角对齐（与 material.js 旧网格一致）
export const BW = 70, BD = 48;
export const OX = G.center[0] - G.half[0], OZ = G.center[1] - G.half[1];
export const LANE = 3.5, STREET = 8;          // 胡同半宽、大街半宽（每 5 坊一条南北大街，每 6 坊一条东西大街）
export const streetX = (bi) => (((bi % 5) + 5) % 5 === 0);
export const streetZ = (bj) => (((bj % 6) + 6) % 6 === 0);
// 与 GLSL cgHash12 一致的哈希（city-ground.js 用同一公式，保证胡同与房屋对齐）
const fr = (v) => v - Math.floor(v);
export function glslHash12(x, y) {
  let a = fr(x * 0.1031), b = fr(y * 0.1031), c = fr(x * 0.1031);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return fr((a + b) * c);
}
/** 坊西缘（与西邻坊之间）的半宽：南北大街 8 m；偶有南北向小胡同 2 m；否则两坊只隔一道墙缝 0.5 m
 *（北京内城胡同以东西向为主，南北向只有大街与零星短巷） */
export const alleyX = (bi, bj) => glslHash12(bi * 0.7 + 3.3, bj * 0.7 + 3.3) < 0.28;
export const halfX = (bi, bj) => (streetX(bi) ? STREET : alleyX(bi, bj) ? 2.0 : 0.5);
/** 坊北缘（与北邻坊之间，东西向胡同）的半宽：东西大街 7 m，胡同 3 m */
export const halfZ = (bj) => (streetZ(bj) ? 7.0 : 3.0);

// 内城城墙（外皮矩形）与护城河
export const WALL = { x0: -1760, x1: 1660, z0: -1420, z1: 1820, h: 11.5, base: 16, top: 13 };
export const MOAT = { gap: 14, width: 34 };   // 墙外 14 m 起，宽 34 m
// 城门：[x, z, 朝向罗盘角（城门洞朝外）]
export const GATES = [
  [-620, WALL.z0, 0], [700, WALL.z0, 0],           // 北面两门
  [WALL.x0, -300, 270], [WALL.x0, 760, 270],        // 西面两门
  [WALL.x1, -120, 90], [WALL.x1, 900, 90],          // 东面两门
  [-200, WALL.z1, 180], [820, WALL.z1, 180],         // 南面
];
// 角楼（四角）
export const CORNERS = [[WALL.x0, WALL.z0], [WALL.x1, WALL.z0], [WALL.x0, WALL.z1], [WALL.x1, WALL.z1]];
// 钟楼、鼓楼（鼓楼在南、钟楼在北，同一轴线）：园北约 1 km、略偏西
export const DRUM = { x: -430, z: -930, name: '鼓楼' };
export const BELL = { x: -430, z: -1040, name: '钟楼' };
// 钟鼓楼周围一片空场（不盖民居）
export const PLAZA = [-480, -1085, -380, -880];

/** 点是否在城内（城墙内皮以内，m = 外扩） */
export function insideWall(x, z, m = 0) {
  const t = WALL.base;
  return x > WALL.x0 + t - m && x < WALL.x1 - t + m && z > WALL.z0 + t - m && z < WALL.z1 - t + m;
}

// ------------------------------------------------------------------ 镜头可见距离（按真实针孔投影，16:9）
const ASPECT = 1672 / 941;
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
let BASIS = null;
function basis() {
  // 镜头参数可能被 camN 开发参数覆盖（shots.js 在导入时已处理），第一次调用时取当前值
  if (BASIS) return BASIS;
  BASIS = SHOTS.map((s) => {
    const f = norm3(sub3(s.target, s.pos));
    const r = norm3([-f[2], 0, f[0]]);
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    return { s, f, r, u, t: Math.tan((s.fov * Math.PI) / 360) };
  });
  return BASIS;
}
/** 球（中心 x,y,z，半径 r）落在哪些镜头的画面里：返回最近的距离（都不在 → Infinity） */
export function shotView(x, y, z, r) {
  let best = Infinity;
  for (const B of basis()) {
    const d = sub3([x, y, z], B.s.pos);
    const zc = d[0] * B.f[0] + d[1] * B.f[1] + d[2] * B.f[2];
    if (zc < -r) continue;
    const xs = d[0] * B.r[0] + d[1] * B.r[1] + d[2] * B.r[2];
    const ys = d[0] * B.u[0] + d[1] * B.u[1] + d[2] * B.u[2];
    const zz = Math.max(zc, 0.5);
    if (Math.abs(xs) > zz * B.t * ASPECT + r * 1.3 || Math.abs(ys) > zz * B.t + r * 1.2) continue;
    best = Math.min(best, Math.hypot(d[0], d[1], d[2]));
  }
  return best;
}
