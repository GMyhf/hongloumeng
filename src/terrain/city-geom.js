// 京城与府邸远景的廉价几何（顶点色、不投影）：硬山 / 卷棚 / 悬山两坡房、院墙、树冠团。
// 归属：city（第 2 轮）。terrain/landmarks.js（京城屋顶海）与 sites/mansions（府邸中镜头看不到的部分）共用。
// 每座房子 14–30 个三角形；颜色是线性反照率（灰瓦约 0.07–0.12，ART_BIBLE 灰筒瓦 0.10）。
import * as THREE from 'three';

export class Buf {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) { this.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) this.c.push(col[0], col[1], col[2]); }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  /** 朝向 dir 的四边形（按需翻转绕向，保证正面朝外） */
  quadO(a, b, c, d, col, dir) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * dir[0] + ny * dir[1] + nz * dir[2] >= 0) this.quad(a, b, c, d, col); else this.quad(a, d, c, b, col);
  }
  triO(a, b, c, col, dir) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * dir[0] + ny * dir[1] + nz * dir[2] >= 0) this.tri(a, b, c, col); else this.tri(a, c, b, col);
  }
  get tris() { return this.p.length / 9; }
  /** → Mesh（flat 法线，不投影，接收阴影） */
  mesh(mat, name) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = false; m.receiveShadow = true;
    m.userData.castShadow = false; m.userData.receiveShadow = true;
    return m;
  }
}

let _mat = null;
/** 共享材质（顶点色） */
export function cityMaterial() {
  if (_mat) return _mat;
  _mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 });
  _mat.name = 'cityRoofs';
  return _mat;
}

// 颜色（线性反照率）
export const ROOF_TONES = [
  [0.058, 0.061, 0.066],  // 新瓦（青灰偏冷）
  [0.071, 0.072, 0.075],  // 常见灰瓦
  [0.085, 0.083, 0.08],   // 旧瓦（积尘偏暖）
  [0.052, 0.056, 0.05],   // 苔瓦（阴湿，略带绿）
  [0.097, 0.093, 0.086],  // 风化发白的旧瓦
];
export const WALL_GREY = [0.135, 0.133, 0.127]; // 清水砖墙（青砖，墙面在檐下阴影里，取略暗）
export const WALL_PLASTER = [0.36, 0.35, 0.33]; // 抹灰墙（偏灰的白灰）
export const RIDGE = [0.055, 0.056, 0.06];

/**
 * 两坡房。H = { x, z, w（东西）, d（南北）, h（檐高）, ridgeX（脊沿 x）, roof: 'ying'|'juan'|'xuan', tone:[r,g,b], wall:[r,g,b], ridge:bool }
 * y = 地坪
 */
export function house(B, H, y) {
  const roofC = H.tone, wallC = H.wall || WALL_GREY;
  const rx = H.ridgeX;
  const a = rx ? H.w : H.d, b = rx ? H.d : H.w;       // a 沿脊长，b 跨度
  const P = (u, yy, v) => (rx ? [H.x + u, y + yy, H.z + v] : [H.x - v, y + yy, H.z + u]);
  const hw = a / 2, hb = b / 2, wh = H.h, rise = b * (H.roof === 'juan' ? 0.3 : 0.36), o = Math.min(0.8, b * 0.08);
  const kind = H.roof || 'ying';
  // 墙身（不画底面）
  const q = (u0, v0, u1, v1, c) => B.quad(P(u0, 0, v0), P(u1, 0, v1), P(u1, wh, v1), P(u0, wh, v0), c);
  q(-hw, hb, hw, hb, wallC); q(hw, -hb, -hw, -hb, wallC); q(hw, hb, hw, -hb, wallC); q(-hw, -hb, -hw, hb, wallC);
  // 屋面：硬山两端齐山墙（山墙略高出瓦面），悬山出梢 0.5 m
  const ex = kind === 'xuan' ? 0.5 : kind === 'ying' ? -0.05 : 0.12;
  const e0 = wh - 0.28, hu = hw + ex;
  const dark = roofC.map((v) => v * 0.93);
  if (kind === 'juan') {
    // 卷棚：两坡在脊下 0.6 m 处转为缓坡，顶上一道圆脊（无正脊）
    const vb = 0.9, yb = wh + rise - 0.16;
    B.quad(P(-hu, e0, hb + o), P(hu, e0, hb + o), P(hu, yb, vb), P(-hu, yb, vb), roofC);
    B.quad(P(-hu, yb, vb), P(hu, yb, vb), P(hu, wh + rise, 0), P(-hu, wh + rise, 0), roofC);
    B.quad(P(hu, e0, -hb - o), P(-hu, e0, -hb - o), P(-hu, yb, -vb), P(hu, yb, -vb), dark);
    B.quad(P(hu, yb, -vb), P(-hu, yb, -vb), P(-hu, wh + rise, 0), P(hu, wh + rise, 0), dark);
  } else {
    B.quad(P(-hu, e0, hb + o), P(hu, e0, hb + o), P(hu, wh + rise, 0), P(-hu, wh + rise, 0), roofC);
    B.quad(P(hu, e0, -hb - o), P(-hu, e0, -hb - o), P(-hu, wh + rise, 0), P(hu, wh + rise, 0), dark);
  }
  // 山墙（硬山：墙顶高出瓦面 0.12 m，带博缝的暗边由屋面色压住）
  const gk = kind === 'ying' ? 0.12 : 0;
  B.tri(P(hw, wh, hb), P(hw, wh, -hb), P(hw, wh + rise + gk, 0), wallC);
  B.tri(P(-hw, wh, -hb), P(-hw, wh, hb), P(-hw, wh + rise + gk, 0), wallC);
  // 正脊（硬山、悬山；近中景）：一道 0.32 × 0.42 的暗色脊，两端微翘
  if (H.ridge && kind !== 'juan') {
    const t = 0.16, yt = wh + rise + 0.42, yb = wh + rise - 0.06, L = hu + 0.05;
    B.quad(P(-L, yt, -t), P(-L, yt, t), P(L, yt, t), P(L, yt, -t), RIDGE);
    B.quad(P(-L, yb, t), P(L, yb, t), P(L, yt, t), P(-L, yt, t), RIDGE);
    B.quad(P(L, yb, -t), P(-L, yb, -t), P(-L, yt, -t), P(L, yt, -t), RIDGE);
    // 蝎子尾 / 鼻子：两端各一小块翘起
    for (const s of [-1, 1]) {
      const u0 = s * L, u1 = s * (L + 0.35);
      if (s > 0) B.tri(P(u0, yt, -t), P(u1, yt + 0.3, 0), P(u0, yt, t), RIDGE);
      else B.tri(P(u0, yt, t), P(u1, yt + 0.3, 0), P(u0, yt, -t), RIDGE);
    }
  }
}

/** 院墙一段：沿 (x0,z0)→(x1,z1)，高 h，厚 t；顶上一道瓦帽（屋面色）。不画底面与端面 */
export function wallSeg(B, x0, z0, x1, z1, y, h, t, col, cap) {
  const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1;
  const nx = (-dz / L) * t / 2, nz = (dx / L) * t / 2;
  const A = [x0 + nx, z0 + nz], Bp = [x1 + nx, z1 + nz], C = [x1 - nx, z1 - nz], D = [x0 - nx, z0 - nz];
  B.quad([A[0], y, A[1]], [Bp[0], y, Bp[1]], [Bp[0], y + h, Bp[1]], [A[0], y + h, A[1]], col);
  B.quad([C[0], y, C[1]], [D[0], y, D[1]], [D[0], y + h, D[1]], [C[0], y + h, C[1]], col);
  // 两坡瓦帽
  const yc = y + h + 0.32, k = 1.5;
  B.quad([A[0] + nx * (k - 1), y + h, A[1] + nz * (k - 1)], [Bp[0] + nx * (k - 1), y + h, Bp[1] + nz * (k - 1)], [x1, yc, z1], [x0, yc, z0], cap);
  B.quad([C[0] - nx * (k - 1), y + h, C[1] - nz * (k - 1)], [D[0] - nx * (k - 1), y + h, D[1] - nz * (k - 1)], [x0, yc, z0], [x1, yc, z1], cap);
}

// 二十面体（单位），树冠团用
const ICO = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
    .map((p) => { const l = Math.hypot(...p); return p.map((c) => c / l); });
  const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  return { v, f };
})();
/**
 * 树冠团（院中槐、榆、枣）：压扁的二十面体，顶点按种子扰动；下半部分压暗（冠内自阴影折进顶点色）。
 * 不画树干（远景看不见）。jit(i) → 0..1 的确定性随机。
 */
export function crown(B, x, y, z, r, hgt, col, jit, fine = false) {
  const M = fine ? ICO2 : ICO;
  const V = M.v.map((p, i) => {
    const k = 0.8 + 0.36 * jit(i % 40) + (fine ? 0.08 * (jit((i * 7) % 41 + 40) - 0.5) : 0);
    return [x + p[0] * r * k, y + (p[1] * 0.5 + 0.5) * hgt * (0.9 + 0.2 * jit((i + 20) % 40)), z + p[2] * r * k];
  });
  for (const [a, b, c] of M.f) {
    const my = (M.v[a][1] + M.v[b][1] + M.v[c][1]) / 3;      // -1..1
    const s = 0.55 + 0.5 * (my * 0.5 + 0.5);
    B.tri(V[a], V[b], V[c], [col[0] * s, col[1] * s, col[2] * s]);
  }
}
// 细分一次的二十面体（80 面）：近处（< 600 m）的树冠，不显棱角
const ICO2 = (() => {
  const v = ICO.v.map((p) => p.slice()), f = [], mid = new Map();
  const m = (a, b) => {
    const k = a < b ? a * 64 + b : b * 64 + a;
    if (mid.has(k)) return mid.get(k);
    const p = [(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2, (v[a][2] + v[b][2]) / 2], l = Math.hypot(...p);
    v.push(p.map((c) => c / l)); mid.set(k, v.length - 1); return v.length - 1;
  };
  for (const [a, b, c] of ICO.f) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); f.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
  return { v, f };
})();
